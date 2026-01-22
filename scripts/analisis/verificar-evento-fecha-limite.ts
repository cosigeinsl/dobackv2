/**
 * Script para verificar el evento con fecha límite
 * 
 * Uso: npx ts-node --esm scripts/analisis/verificar-evento-fecha-limite.ts
 */

import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function verificarEventoFechaLimite() {
    console.log('\n🔍 Verificando evento con fecha límite...\n');

    try {
        await prisma.$connect();

        // Buscar el evento con la fecha mínima
        const eventoMin = await prisma.$queryRaw<Array<{
            id: string;
            timestamp: Date;
            type: string;
            session_id: string;
            date_utc: string;
            date_local: string;
        }>>`
            SELECT 
                id,
                timestamp,
                type,
                session_id,
                timestamp::date as date_utc,
                (timestamp AT TIME ZONE 'UTC' AT TIME ZONE 'Europe/Madrid')::date as date_local
            FROM stability_events
            ORDER BY timestamp ASC
            LIMIT 1
        `;

        if (eventoMin.length > 0) {
            const evento = eventoMin[0];
            console.log('   Evento con fecha mínima:');
            console.log(`   - ID: ${evento.id}`);
            console.log(`   - Timestamp (UTC): ${new Date(evento.timestamp).toISOString()}`);
            console.log(`   - Date UTC: ${evento.date_utc}`);
            console.log(`   - Date Local (Madrid): ${evento.date_local}`);
            console.log(`   - Tipo: ${evento.type}`);
            console.log(`   - Sesión: ${evento.session_id.substring(0, 8)}...`);
        }

        // Verificar todos los eventos cerca de la medianoche
        const eventosMedianoche = await prisma.$queryRaw<Array<{
            id: string;
            timestamp: Date;
            date_utc: string;
            date_local: string;
        }>>`
            SELECT 
                id,
                timestamp,
                timestamp::date as date_utc,
                (timestamp AT TIME ZONE 'UTC' AT TIME ZONE 'Europe/Madrid')::date as date_local
            FROM stability_events
            WHERE timestamp < '2025-12-07T01:00:00Z'::timestamptz
            ORDER BY timestamp ASC
            LIMIT 10
        `;

        console.log(`\n   Eventos antes de las 01:00 UTC (primeros 10):`);
        eventosMedianoche.forEach((evento, idx) => {
            console.log(`   ${idx + 1}. ${new Date(evento.timestamp).toISOString()} | UTC: ${evento.date_utc} | Local: ${evento.date_local}`);
        });

        // Verificar distribución por DATE (lo que usa PostgreSQL por defecto)
        const distribucion = await prisma.$queryRaw<Array<{ fecha: string; count: bigint }>>`
            SELECT 
                DATE(timestamp) as fecha,
                COUNT(*) as count
            FROM stability_events
            GROUP BY DATE(timestamp)
            ORDER BY fecha
        `;

        console.log(`\n   Distribución por DATE(timestamp):`);
        distribucion.forEach(item => {
            console.log(`   - ${item.fecha}: ${item.count} eventos`);
        });

    } catch (error: any) {
        console.error('\n❌ Error:', error.message);
        process.exit(1);
    } finally {
        await prisma.$disconnect();
    }
}

verificarEventoFechaLimite();
