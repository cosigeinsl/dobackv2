/**
 * Genera un informe de la BBDD actual (tablas + conteos) para comparar
 * local vs Docker. Ejecuta dos veces (una con .env local, otra con Docker)
 * y compara los archivos con diff.
 *
 * Uso:
 *   # Con BBDD local (o la que tengas en DATABASE_URL)
 *   npx ts-node scripts/verificar_bbdd_comparar.ts > reporte_local.txt
 *
 *   # Con BBDD en Docker (misma DATABASE_URL apuntando al contenedor)
 *   npx ts-node scripts/verificar_bbdd_comparar.ts > reporte_docker.txt
 *
 *   # Comparar
 *   diff reporte_local.txt reporte_docker.txt
 *
 * Si no hay diferencias, las dos BBDD tienen las mismas tablas y conteos.
 */

import { readFileSync, existsSync } from 'fs';
import { join } from 'path';
import { Client } from 'pg';

const { logger } = require('./utils/logger');

// Cargar .env de la raíz del proyecto si DATABASE_URL no está definido (ejecutar desde raíz)
if (!process.env.DATABASE_URL) {
  const envPath = join(process.cwd(), '.env');
  if (existsSync(envPath)) {
    const content = readFileSync(envPath, 'utf8');
    for (const line of content.split('\n')) {
      const m = line.match(/^([^#=]+)=(.*)$/);
      if (m) process.env[m[1].trim()] = m[2].trim().replace(/^["']|["']$/g, '');
    }
  }
}

function escapeIdent(str: string): string {
  return '"' + str.replace(/"/g, '""') + '"';
}

async function main() {
  const dbUrl = process.env.DATABASE_URL;
  if (!dbUrl) {
    logger.error('DATABASE_URL no configurado');
    process.exit(1);
  }

  const urlOculta = dbUrl.replace(/:([^:@]+)@/, ':****@');
  const isLocal = dbUrl.includes('localhost') || dbUrl.includes('127.0.0.1');
  const label = isLocal ? 'LOCAL' : 'DOCKER';

  const client = new Client({ connectionString: dbUrl });

  try {
    await client.connect();

    const dbInfo = await client.query<{
      current_database: string;
      inet_server_addr: string | null;
    }>('SELECT current_database(), inet_server_addr()::text as inet_server_addr');
    const dbName = dbInfo.rows[0].current_database;
    const serverAddr = dbInfo.rows[0].inet_server_addr ?? 'localhost';

    // Cabecera del reporte (una línea por dato para poder diff)
    logger.info('# REPORTE COMPARACION BBDD');
    logger.info('# Ejecutado:', new Date().toISOString());
    logger.info('# Origen:', label);
    logger.info('# URL:', urlOculta);
    logger.info('# Base de datos:', dbName);
    logger.info('# Servidor:', serverAddr);

    const tablesResult = await client.query<{ tablename: string }>(
      `SELECT tablename FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename`
    );
    const tables = tablesResult.rows;

    logger.info('# Total tablas:', tables.length);
    logger.info('# --- CONTEOS (tabla\\tcount) ---');

    let totalRows = 0;
    const lines: Array<{ tablename: string; count: string }> = [];

    for (const { tablename } of tables) {
      try {
        const result = await client.query<{ c: string }>(
          `SELECT count(*) as c FROM public.${escapeIdent(tablename)}`
        );
        const count = Number(result.rows[0].c);
        totalRows += count;
        lines.push({ tablename, count: String(count) });
      } catch (e: unknown) {
        const msg = e instanceof Error ? e.message : String(e);
        lines.push({ tablename, count: `ERROR: ${msg}` });
      }
    }

    for (const { tablename, count } of lines) {
      logger.info(`${tablename}\t${count}`);
    }

    logger.info('# --- TOTAL FILAS ---');
    logger.info('TOTAL_FILAS\t' + totalRows);
  } catch (error) {
    logger.error('# Error:', error);
    process.exit(1);
  } finally {
    await client.end();
  }
}

main();
