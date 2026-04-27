/**
 * Diagnóstico: muestra qué base de datos usa el pipeline de regeneración.
 * Importa regenerar-env (mismo orden de carga que los scripts de producción)
 * y hace SELECT current_database() para confirmar la BD activa.
 *
 * Uso: cd backend && npm run check:db-activa
 */
import './regenerar-env';
import { Client } from 'pg';

async function main() {
    const url = process.env.DATABASE_URL;
    if (!url) {
        process.stderr.write('❌ DATABASE_URL no definida\n');
        process.exit(1);
    }

    const client = new Client({ connectionString: url });
    try {
        await client.connect();
        const res = await client.query<{ current_database: string; inet_server_addr: string; inet_server_port: string }>(
            `SELECT current_database(), inet_server_addr()::text, inet_server_port()::text`
        );
        const row = res.rows[0];
        // Imprimir por partes para que npm no enmascare nada
        process.stdout.write('=== BD ACTIVA (script regeneracion) ===\n');
        process.stdout.write('Nombre BD : ' + row.current_database + '\n');
        process.stdout.write('Host      : ' + row.inet_server_addr + '\n');
        process.stdout.write('Puerto    : ' + row.inet_server_port + '\n');
        process.stdout.write('=======================================\n');
    } finally {
        await client.end();
    }
}

main().catch(e => {
    process.stderr.write('Error: ' + String(e?.message ?? e) + '\n');
    process.exit(1);
});
