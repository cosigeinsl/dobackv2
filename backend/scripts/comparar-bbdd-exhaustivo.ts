const { logger } = require('./utils/logger');

/**
 * Comparación exhaustiva de BBDD: dobacksoft (actual) vs dobacksoft_prod_1 (producción).
 *
 * Compara: extensiones, tablas, columnas, índices, constraints, secuencias, vistas,
 * triggers, enums y conteos de filas.
 *
 * Uso:
 *   cd backend && npm run compare:bbdd
 *
 * Configuración:
 *   - BBDD A: DATABASE_URL (ej. dobacksoft)
 *   - BBDD B: DATABASE_URL_PROD_COMPARE o se infiere cambiando el nombre a dobacksoft_prod_1
 */

import { readFileSync, existsSync } from 'fs';
import { join } from 'path';
import { Client } from 'pg';

// Cargar .env (desde backend/ o raíz)
function loadEnv(): void {
  const base = join(__dirname, '..');
  const paths = [join(base, '.env'), join(base, '..', '.env')];
  for (const envPath of paths) {
    if (existsSync(envPath)) {
      const content = readFileSync(envPath, 'utf8');
      for (const line of content.split('\n')) {
        const m = line.match(/^([^#=]+)=(.*)$/);
        if (m) {
          const key = m[1].trim();
          const val = m[2].trim().replace(/^["']|["']$/g, '');
          if (!process.env[key]) process.env[key] = val;
        }
      }
    }
  }
}

loadEnv();

function buildProdCompareUrl(baseUrl: string): string {
  return baseUrl.replace(/\/[^/?#]+(\?|#|$)/, '/dobacksoft_prod_1$1');
}

function escapeIdent(str: string): string {
  return '"' + str.replace(/"/g, '""') + '"';
}

interface DbSchema {
  extensions: Array<{ extname: string; extversion: string }>;
  tables: string[];
  columns: Array<{
    table_name: string;
    column_name: string;
    data_type: string;
    udt_name: string;
    is_nullable: string;
    column_default: string | null;
    character_maximum_length: number | null;
  }>;
  indexes: Array<{
    schemaname: string;
    tablename: string;
    indexname: string;
    indexdef: string;
  }>;
  constraints: Array<{
    table_name: string;
    constraint_name: string;
    constraint_type: string;
    column_name: string | null;
  }>;
  sequences: string[];
  views: string[];
  triggers: Array<{
    event_object_table: string;
    trigger_name: string;
    event_manipulation: string;
    action_statement: string;
  }>;
  enums: Array<{ typname: string; enumlabel: string }>;
  counts: Record<string, number>;
}

async function extractSchema(client: Client): Promise<DbSchema> {
  const schema: DbSchema = {
    extensions: [],
    tables: [],
    columns: [],
    indexes: [],
    constraints: [],
    sequences: [],
    views: [],
    triggers: [],
    enums: [],
    counts: {},
  };

  const ext = await client.query<{ extname: string; extversion: string }>(
    `SELECT extname, extversion FROM pg_extension WHERE extname != 'plpgsql' ORDER BY extname`
  );
  schema.extensions = ext.rows;

  const tabs = await client.query<{ tablename: string }>(
    `SELECT tablename FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename`
  );
  schema.tables = tabs.rows.map((r) => r.tablename);

  const cols = await client.query<{
    table_name: string;
    column_name: string;
    data_type: string;
    udt_name: string;
    is_nullable: string;
    column_default: string | null;
    character_maximum_length: number | null;
  }>(
    `SELECT table_name, column_name, data_type, udt_name, is_nullable, column_default, character_maximum_length
     FROM information_schema.columns
     WHERE table_schema = 'public'
     ORDER BY table_name, ordinal_position`
  );
  schema.columns = cols.rows;

  const idx = await client.query<{
    schemaname: string;
    tablename: string;
    indexname: string;
    indexdef: string;
  }>(
    `SELECT schemaname, tablename, indexname, indexdef
     FROM pg_indexes WHERE schemaname = 'public'
     ORDER BY tablename, indexname`
  );
  schema.indexes = idx.rows;

  const cons = await client.query<{
    table_name: string;
    constraint_name: string;
    constraint_type: string;
    column_name: string | null;
  }>(
    `SELECT tc.table_name, tc.constraint_name, tc.constraint_type, kcu.column_name
     FROM information_schema.table_constraints tc
     LEFT JOIN information_schema.key_column_usage kcu
       ON tc.constraint_name = kcu.constraint_name AND tc.table_schema = kcu.table_schema
     WHERE tc.table_schema = 'public'
     ORDER BY tc.table_name, tc.constraint_name, kcu.ordinal_position`
  );
  schema.constraints = cons.rows;

  const seq = await client.query<{ sequencename: string }>(
    `SELECT sequencename FROM pg_sequences WHERE schemaname = 'public' ORDER BY sequencename`
  );
  schema.sequences = seq.rows.map((r) => r.sequencename);

  const vws = await client.query<{ viewname: string }>(
    `SELECT viewname FROM pg_views WHERE schemaname = 'public' ORDER BY viewname`
  );
  schema.views = vws.rows.map((r) => r.viewname);

  const trg = await client.query<{
    event_object_table: string;
    trigger_name: string;
    event_manipulation: string;
    action_statement: string;
  }>(
    `SELECT event_object_table, trigger_name, event_manipulation, action_statement
     FROM information_schema.triggers
     WHERE trigger_schema = 'public'
     ORDER BY event_object_table, trigger_name`
  );
  schema.triggers = trg.rows;

  const enm = await client.query<{ typname: string; enumlabel: string }>(
    `SELECT t.typname, e.enumlabel
     FROM pg_type t
     JOIN pg_enum e ON t.oid = e.enumtypid
     WHERE t.typtype = 'e'
     ORDER BY t.typname, e.enumsortorder`
  );
  schema.enums = enm.rows;

  for (const { tablename } of tabs.rows) {
    try {
      const r = await client.query<{ c: string }>(
        `SELECT count(*) as c FROM public.${escapeIdent(tablename)}`
      );
      schema.counts[tablename] = parseInt(r.rows[0].c, 10);
    } catch {
      schema.counts[tablename] = -1;
    }
  }

  return schema;
}

function colKey(c: { table_name: string; column_name: string }): string {
  return `${c.table_name}.${c.column_name}`;
}

function colSig(c: DbSchema['columns'][0]): string {
  return `${c.data_type}|${c.udt_name}|${c.is_nullable}|${c.column_default ?? ''}|${c.character_maximum_length ?? ''}`;
}

function mainReport(
  nameA: string,
  nameB: string,
  schemaA: DbSchema,
  schemaB: DbSchema,
  lines: string[]
): void {
  lines.push('=== COMPARACIÓN EXHAUSTIVA BBDD ===');
  lines.push(`BBDD A: ${nameA} (actual)`);
  lines.push(`BBDD B: ${nameB} (producción)`);
  lines.push(`Ejecutado: ${new Date().toISOString()}`);
  lines.push('');

  // Extensiones
  const extA = new Set(schemaA.extensions.map((e) => `${e.extname}@${e.extversion}`));
  const extB = new Set(schemaB.extensions.map((e) => `${e.extname}@${e.extversion}`));
  const onlyA = [...extA].filter((x) => !extB.has(x));
  const onlyB = [...extB].filter((x) => !extA.has(x));
  lines.push('--- EXTENSIONES ---');
  if (onlyA.length === 0 && onlyB.length === 0) {
    lines.push(`[OK] Iguales: ${schemaA.extensions.map((e) => e.extname).join(', ') || '(ninguna extra)'}`);
  } else {
    if (onlyA.length) lines.push(`[DIF] Solo en ${nameA}: ${onlyA.join(', ')}`);
    if (onlyB.length) lines.push(`[DIF] Solo en ${nameB}: ${onlyB.join(', ')}`);
  }
  lines.push('');

  // Tablas
  const tabA = new Set(schemaA.tables);
  const tabB = new Set(schemaB.tables);
  const tabOnlyA = schemaA.tables.filter((t) => !tabB.has(t));
  const tabOnlyB = schemaB.tables.filter((t) => !tabA.has(t));
  lines.push('--- TABLAS ---');
  if (tabOnlyA.length === 0 && tabOnlyB.length === 0) {
    lines.push(`[OK] Ambas tienen ${schemaA.tables.length} tablas`);
  } else {
    if (tabOnlyA.length) lines.push(`[DIF] Solo en ${nameA}: ${tabOnlyA.join(', ')}`);
    if (tabOnlyB.length) lines.push(`[DIF] Solo en ${nameB}: ${tabOnlyB.join(', ')}`);
  }
  lines.push('');

  // Columnas
  const colMapA = new Map(schemaA.columns.map((c) => [colKey(c), c]));
  const colMapB = new Map(schemaB.columns.map((c) => [colKey(c), c]));
  const allColKeys = new Set([...colMapA.keys(), ...colMapB.keys()]);
  const colDiffs: string[] = [];
  for (const k of [...allColKeys].sort()) {
    const ca = colMapA.get(k);
    const cb = colMapB.get(k);
    if (!ca) colDiffs.push(`[DIF] ${k}: solo en ${nameB}`);
    else if (!cb) colDiffs.push(`[DIF] ${k}: solo en ${nameA}`);
    else if (colSig(ca) !== colSig(cb)) {
      colDiffs.push(
        `[DIF] ${k}: tipo/nullable/default diferente (A: ${colSig(ca)} vs B: ${colSig(cb)})`
      );
    }
  }
  lines.push('--- COLUMNAS ---');
  if (colDiffs.length === 0) lines.push('[OK] Todas las columnas coinciden');
  else colDiffs.forEach((d) => lines.push(d));
  lines.push('');

  // Índices
  const idxA = new Set(schemaA.indexes.map((i) => `${i.tablename}.${i.indexname}`));
  const idxB = new Set(schemaB.indexes.map((i) => `${i.tablename}.${i.indexname}`));
  const idxOnlyA = schemaA.indexes.filter((i) => !idxB.has(`${i.tablename}.${i.indexname}`));
  const idxOnlyB = schemaB.indexes.filter((i) => !idxA.has(`${i.tablename}.${i.indexname}`));
  const idxDefDiff: string[] = [];
  for (const ia of schemaA.indexes) {
    const ib = schemaB.indexes.find(
      (x) => x.tablename === ia.tablename && x.indexname === ia.indexname
    );
    if (ib && ia.indexdef !== ib.indexdef) {
      idxDefDiff.push(`[DIF] ${ia.tablename}.${ia.indexname}: indexdef diferente`);
    }
  }
  lines.push('--- ÍNDICES ---');
  if (idxOnlyA.length === 0 && idxOnlyB.length === 0 && idxDefDiff.length === 0) {
    lines.push(`[OK] ${schemaA.indexes.length} índices coinciden`);
  } else {
    idxOnlyA.forEach((i) => lines.push(`[DIF] ${i.tablename}.${i.indexname}: solo en ${nameA}`));
    idxOnlyB.forEach((i) => lines.push(`[DIF] ${i.tablename}.${i.indexname}: solo en ${nameB}`));
    idxDefDiff.forEach((d) => lines.push(d));
  }
  lines.push('');

  // Constraints
  const conKey = (c: DbSchema['constraints'][0]) =>
    `${c.table_name}.${c.constraint_name}.${c.constraint_type}.${c.column_name ?? ''}`;
  const conA = new Map(schemaA.constraints.map((c) => [conKey(c), c]));
  const conB = new Map(schemaB.constraints.map((c) => [conKey(c), c]));
  const conOnlyA = schemaA.constraints.filter((c) => !conB.has(conKey(c)));
  const conOnlyB = schemaB.constraints.filter((c) => !conA.has(conKey(c)));
  lines.push('--- CONSTRAINTS ---');
  if (conOnlyA.length === 0 && conOnlyB.length === 0) {
    lines.push(`[OK] ${schemaA.constraints.length} constraints coinciden`);
  } else {
    conOnlyA.forEach((c) =>
      lines.push(`[DIF] ${c.table_name}.${c.constraint_name}: solo en ${nameA}`)
    );
    conOnlyB.forEach((c) =>
      lines.push(`[DIF] ${c.table_name}.${c.constraint_name}: solo en ${nameB}`)
    );
  }
  lines.push('');

  // Secuencias
  const seqA = new Set(schemaA.sequences);
  const seqB = new Set(schemaB.sequences);
  const seqOnlyA = schemaA.sequences.filter((s) => !seqB.has(s));
  const seqOnlyB = schemaB.sequences.filter((s) => !seqA.has(s));
  lines.push('--- SECUENCIAS ---');
  if (seqOnlyA.length === 0 && seqOnlyB.length === 0) {
    lines.push(`[OK] ${schemaA.sequences.length} secuencias coinciden`);
  } else {
    if (seqOnlyA.length) lines.push(`[DIF] Solo en ${nameA}: ${seqOnlyA.join(', ')}`);
    if (seqOnlyB.length) lines.push(`[DIF] Solo en ${nameB}: ${seqOnlyB.join(', ')}`);
  }
  lines.push('');

  // Vistas
  const viewA = new Set(schemaA.views);
  const viewB = new Set(schemaB.views);
  const viewOnlyA = schemaA.views.filter((v) => !viewB.has(v));
  const viewOnlyB = schemaB.views.filter((v) => !viewA.has(v));
  lines.push('--- VISTAS ---');
  if (viewOnlyA.length === 0 && viewOnlyB.length === 0) {
    lines.push(`[OK] ${schemaA.views.length} vistas coinciden`);
  } else {
    if (viewOnlyA.length) lines.push(`[DIF] Solo en ${nameA}: ${viewOnlyA.join(', ')}`);
    if (viewOnlyB.length) lines.push(`[DIF] Solo en ${nameB}: ${viewOnlyB.join(', ')}`);
  }
  lines.push('');

  // Triggers (key: table.trigger_name para unicidad)
  const trgKey = (t: DbSchema['triggers'][0]) => `${t.event_object_table}.${t.trigger_name}`;
  const trgA = new Map(schemaA.triggers.map((t) => [trgKey(t), t]));
  const trgB = new Map(schemaB.triggers.map((t) => [trgKey(t), t]));
  const trgOnlyA = schemaA.triggers.filter((t) => !trgB.has(trgKey(t)));
  const trgOnlyB = schemaB.triggers.filter((t) => !trgA.has(trgKey(t)));
  lines.push('--- TRIGGERS ---');
  if (trgOnlyA.length === 0 && trgOnlyB.length === 0) {
    lines.push(`[OK] ${schemaA.triggers.length} triggers coinciden`);
  } else {
    trgOnlyA.forEach((t) => lines.push(`[DIF] ${t.event_object_table}.${t.trigger_name}: solo en ${nameA}`));
    trgOnlyB.forEach((t) => lines.push(`[DIF] ${t.event_object_table}.${t.trigger_name}: solo en ${nameB}`));
  }
  lines.push('');

  // Enums
  const enumA = new Set(schemaA.enums.map((e) => `${e.typname}.${e.enumlabel}`));
  const enumB = new Set(schemaB.enums.map((e) => `${e.typname}.${e.enumlabel}`));
  const enumOnlyA = schemaA.enums.filter((e) => !enumB.has(`${e.typname}.${e.enumlabel}`));
  const enumOnlyB = schemaB.enums.filter((e) => !enumA.has(`${e.typname}.${e.enumlabel}`));
  lines.push('--- ENUMS ---');
  if (enumOnlyA.length === 0 && enumOnlyB.length === 0) {
    const typNames = [...new Set(schemaA.enums.map((e) => e.typname))];
    lines.push(`[OK] Enums coinciden: ${typNames.join(', ') || '(ninguno)'}`);
  } else {
    if (enumOnlyA.length)
      lines.push(`[DIF] Solo en ${nameA}: ${enumOnlyA.map((e) => `${e.typname}.${e.enumlabel}`).join(', ')}`);
    if (enumOnlyB.length)
      lines.push(`[DIF] Solo en ${nameB}: ${enumOnlyB.map((e) => `${e.typname}.${e.enumlabel}`).join(', ')}`);
  }
  lines.push('');

  // Conteos
  const commonTables = schemaA.tables.filter((t) => tabB.has(t));
  const countDiffs: string[] = [];
  for (const t of commonTables) {
    const ca = schemaA.counts[t] ?? -1;
    const cb = schemaB.counts[t] ?? -1;
    if (ca !== cb) countDiffs.push(`[DIF] ${t}: A=${ca} vs B=${cb}`);
  }
  lines.push('--- CONTEOS (filas por tabla) ---');
  if (countDiffs.length === 0) {
    lines.push('[OK] Todas las tablas comunes tienen el mismo número de filas');
  } else {
    countDiffs.forEach((d) => lines.push(d));
  }
  lines.push('');

  // Resumen
  const totalDiffs =
    onlyA.length +
    onlyB.length +
    tabOnlyA.length +
    tabOnlyB.length +
    colDiffs.length +
    idxOnlyA.length +
    idxOnlyB.length +
    idxDefDiff.length +
    conOnlyA.length +
    conOnlyB.length +
    seqOnlyA.length +
    seqOnlyB.length +
    viewOnlyA.length +
    viewOnlyB.length +
    trgOnlyA.length +
    trgOnlyB.length +
    enumOnlyA.length +
    enumOnlyB.length +
    countDiffs.length;

  lines.push('--- RESUMEN ---');
  lines.push(`Extensiones: ${onlyA.length + onlyB.length === 0 ? 'OK' : `${onlyA.length + onlyB.length} diferencias`}`);
  lines.push(`Tablas: ${tabOnlyA.length + tabOnlyB.length === 0 ? 'OK' : `${tabOnlyA.length + tabOnlyB.length} diferencias`}`);
  lines.push(`Columnas: ${colDiffs.length === 0 ? 'OK' : `${colDiffs.length} diferencias`}`);
  lines.push(`Índices: ${idxOnlyA.length + idxOnlyB.length + idxDefDiff.length === 0 ? 'OK' : 'diferencias'}`);
  lines.push(`Constraints: ${conOnlyA.length + conOnlyB.length === 0 ? 'OK' : 'diferencias'}`);
  lines.push(`Secuencias: ${seqOnlyA.length + seqOnlyB.length === 0 ? 'OK' : 'diferencias'}`);
  lines.push(`Vistas: ${viewOnlyA.length + viewOnlyB.length === 0 ? 'OK' : 'diferencias'}`);
  lines.push(`Triggers: ${trgOnlyA.length + trgOnlyB.length === 0 ? 'OK' : 'diferencias'}`);
  lines.push(`Enums: ${enumOnlyA.length + enumOnlyB.length === 0 ? 'OK' : 'diferencias'}`);
  lines.push(`Conteos: ${countDiffs.length === 0 ? 'OK' : `${countDiffs.length} tablas con distinto número de filas`}`);
  lines.push('');
  lines.push(`Total diferencias detectadas: ${totalDiffs}`);
}

async function main(): Promise<void> {
  const urlA = process.env.DATABASE_URL;
  if (!urlA) {
    logger.error('DATABASE_URL no configurado. Añádela a .env o backend/.env');
    process.exit(1);
  }

  const urlB =
    process.env.DATABASE_URL_PROD_COMPARE || buildProdCompareUrl(urlA);

  const nameA = (() => {
    try {
      return new URL(urlA.replace(/^postgresql:\/\//, 'https://')).pathname.split('/').filter(Boolean).pop() || 'dobacksoft';
    } catch {
      return 'dobacksoft';
    }
  })();
  const nameB = (() => {
    try {
      return new URL(urlB.replace(/^postgresql:\/\//, 'https://')).pathname.split('/').filter(Boolean).pop() || 'dobacksoft_prod_1';
    } catch {
      return 'dobacksoft_prod_1';
    }
  })();

  const clientA = new Client({ connectionString: urlA, connectionTimeoutMillis: 10000 });
  const clientB = new Client({ connectionString: urlB, connectionTimeoutMillis: 10000 });

  logger.error('Conectando a ambas BBDD...');
  try {
    await Promise.all([clientA.connect(), clientB.connect()]);
    logger.error('Conectado. Extrayendo esquema (puede tardar varios minutos en BBDD grandes)...');
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    logger.error('Error conectando a las BBDD:', msg);
    process.exit(1);
  }

  let schemaA: DbSchema;
  let schemaB: DbSchema;

  try {
    [schemaA, schemaB] = await Promise.all([
      extractSchema(clientA),
      extractSchema(clientB),
    ]);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    logger.error('Error extrayendo esquema:', msg);
    process.exit(1);
  } finally {
    await Promise.all([clientA.end(), clientB.end()]);
  }

  const lines: string[] = [];
  mainReport(nameA, nameB, schemaA, schemaB, lines);
  logger.info(lines.join('\n'));
}

main();
