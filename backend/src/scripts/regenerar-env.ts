/**
 * Carga .env y ajusta DATABASE_URL para el script de regeneración.
 * Debe importarse PRIMERO (antes de prisma) para que Prisma use el pool reducido.
 *
 * Evita "Timed out fetching a new connection from the connection pool" al
 * procesar muchas consultas OSM espaciales en paralelo.
 */
import * as path from 'path';
import * as dotenv from 'dotenv';

dotenv.config({ path: path.join(__dirname, '../.env') });
dotenv.config({ path: path.join(__dirname, '../../.env') });
dotenv.config({ path: path.join(__dirname, '../../../.env') });

const url = process.env.DATABASE_URL || '';
if (url && !url.includes('connection_limit')) {
    const sep = url.includes('?') ? '&' : '?';
    // Pool algo mayor que el default: Fase 2 puede usar --event-concurrency hasta 16 sesiones en paralelo
    process.env.DATABASE_URL = `${url}${sep}connection_limit=16&pool_timeout=60&connect_timeout=30`;
}
