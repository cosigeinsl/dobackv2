/**
 * Carga .env y ajusta DATABASE_URL para el script de regeneración.
 * Debe importarse PRIMERO (antes de prisma) para que Prisma use el pool reducido.
 *
 * Evita "Timed out fetching a new connection from the connection pool" al
 * procesar muchas consultas OSM espaciales en paralelo.
 *
 * ORDEN ALINEADO CON env.ts (API):
 * dotenv.config NO sobreescribe variables ya definidas — la primera carga gana.
 * El orden debe ser idéntico al de env.ts para garantizar que scripts y API
 * usen el mismo DATABASE_URL (evita regenerar en una BD diferente a la del API).
 *   1. backend/config.env  (raramente tiene DATABASE_URL)
 *   2. root/.env           ← DATABASE_URL efectiva en desarrollo/producción local
 *   3. backend/.env        ← overrides opcionales de backend (ignorados si ya está en root)
 */
import * as path from 'path';
import * as dotenv from 'dotenv';

// __dirname = backend/src/scripts → ajustar rutas relativas al layout del repo
dotenv.config({ path: path.join(__dirname, '../../config.env') });   // backend/config.env
dotenv.config({ path: path.join(__dirname, '../../../.env') });       // root/.env  ← API usa este
dotenv.config({ path: path.join(__dirname, '../../.env') });          // backend/.env (override)

const url = process.env.DATABASE_URL || '';
if (!url) {
    // process.stderr intencional: este módulo se importa ANTES de que Winston esté
    // disponible (es el primer import de regenerar-datos-sesiones.ts, anterior a
    // cualquier import de logger). Excepción documentada — no agravar la deuda de
    // console.log del resto del backend.
    process.stderr.write('[regenerar-env] ❌ DATABASE_URL no definida. Verificar root/.env o backend/.env\n');
    process.exit(1);
}
// process.stdout intencional por el mismo motivo: bootstrap previo a Winston.
// Muestra el host de BD activo (sin credenciales) para verificar alineación API↔script.
const dbHost = url.replace(/\/\/[^@]+@/, '//***@');
process.stdout.write(`[regenerar-env] DATABASE_URL activa: ${dbHost}\n`);

if (!url.includes('connection_limit')) {
    const sep = url.includes('?') ? '&' : '?';
    // Pool algo mayor que el default: Fase 2 puede usar --event-concurrency hasta 16 sesiones en paralelo
    process.env.DATABASE_URL = `${url}${sep}connection_limit=16&pool_timeout=60&connect_timeout=30`;
}
