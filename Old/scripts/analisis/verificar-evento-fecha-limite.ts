/**
 * Script para verificar el evento con fecha límite
 * 
 * Uso: npx ts-node --esm scripts/analisis/verificar-evento-fecha-limite.ts
 */

import { PrismaClient } from '@prisma/client';

const { logger } = require('../utils/logger');
const prisma = new PrismaClient();

async function verificarEventoFechaLimite() {
    logger.info('\n🔍 Verificando evento con fecha límite...\n');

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
            logger.info('   Evento con fecha mínima:');
            logger.info(`   - ID: ${evento.id}`);
            logger.info(`   - Timestamp (UTC): ${new Date(evento.timestamp).toISOString()}`);
            logger.info(`   - Date UTC: ${evento.date_utc}`);
            logger.info(`   - Date Local (Madrid): ${evento.date_local}`);
            logger.info(`   - Tipo: ${evento.type}`);
            logger.info(`   - Sesión: ${evento.session_id.substring(0, 8)}...`);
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

        logger.info(`\n   Eventos antes de las 01:00 UTC (primeros 10):`);
        eventosMedianoche.forEach((evento, idx) => {
            logger.info(`   ${idx + 1}. ${new Date(evento.timestamp).toISOString()} | UTC: ${evento.date_utc} | Local: ${evento.date_local}`);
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

        logger.info(`\n   Distribución por DATE(timestamp):`);
        distribucion.forEach(item => {
            logger.info(`   - ${item.fecha}: ${item.count} eventos`);
        });

    } catch (error: any) {
        logger.error('\n❌ Error:', error.message);
        process.exit(1);
    } finally {
        await prisma.$disconnect();
    }
}

verificarEventoFechaLimite();
