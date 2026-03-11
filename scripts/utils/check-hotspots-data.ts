/**
 * Script de diagnóstico para verificar eventos de estabilidad en la base de datos
 * Uso: npx ts-node scripts/utils/check-hotspots-data.ts <organizationId> [startDate] [endDate]
 */

import { Prisma, PrismaClient } from '@prisma/client';

const { logger } = require('./logger');
const prisma = new PrismaClient();

async function checkHotspotsData() {
    const organizationId = process.argv[2];
    const startDate = process.argv[3] ? new Date(process.argv[3]) : undefined;
    const endDate = process.argv[4] ? new Date(process.argv[4]) : undefined;

    if (!organizationId) {
        logger.error('❌ Uso: npx ts-node scripts/utils/check-hotspots-data.ts <organizationId> [startDate] [endDate]');
        logger.error('   Ejemplo: npx ts-node scripts/utils/check-hotspots-data.ts a5dfb0b4-c608-4a9e-b47b-d57a2e4d8c26 2025-10-01 2026-01-15');
        process.exit(1);
    }

    logger.info('\n🔍 DIAGNÓSTICO DE EVENTOS DE ESTABILIDAD\n');
    logger.info('Parámetros:');
    logger.info(`  Organization ID: ${organizationId}`);
    logger.info(`  Start Date: ${startDate?.toISOString() || 'No especificada'}`);
    logger.info(`  End Date: ${endDate?.toISOString() || 'No especificada'}`);
    logger.info('');

    try {
        // 1. Contar eventos totales (sin filtros de coordenadas)
        const totalEvents = await prisma.$queryRaw<Array<{ count: bigint }>>`
            SELECT COUNT(*)::bigint as count
            FROM stability_events se
            JOIN "Session" s ON se."session_id" = s.id
            WHERE s."organizationId" = ${organizationId}
            ${startDate ? Prisma.sql`AND se.timestamp >= ${startDate}` : Prisma.empty}
            ${endDate ? Prisma.sql`AND se.timestamp <= ${endDate}` : Prisma.empty}
        `;

        const total = totalEvents && totalEvents.length > 0 ? Number(totalEvents[0].count) : 0;
        logger.info(`📊 Total de eventos (sin filtro de coordenadas): ${total}`);

        // 2. Contar eventos con coordenadas válidas
        const eventsWithCoords = await prisma.$queryRaw<Array<{ count: bigint }>>`
            SELECT COUNT(*)::bigint as count
            FROM stability_events se
            JOIN "Session" s ON se."session_id" = s.id
            WHERE s."organizationId" = ${organizationId}
            AND se.geog IS NOT NULL
            AND se.lat != 0 AND se.lon != 0
            ${startDate ? Prisma.sql`AND se.timestamp >= ${startDate}` : Prisma.empty}
            ${endDate ? Prisma.sql`AND se.timestamp <= ${endDate}` : Prisma.empty}
        `;

        const withCoords = eventsWithCoords && eventsWithCoords.length > 0 ? Number(eventsWithCoords[0].count) : 0;
        logger.info(`📍 Eventos con coordenadas válidas (geog IS NOT NULL y lat/lon != 0): ${withCoords}`);

        // 3. Contar eventos sin coordenadas
        const eventsWithoutCoords = total - withCoords;
        logger.info(`❌ Eventos sin coordenadas válidas: ${eventsWithoutCoords}`);

        // 4. Mostrar rango de fechas de eventos
        const dateRange = await prisma.$queryRaw<Array<{ min_date: Date; max_date: Date }>>`
            SELECT 
                MIN(se.timestamp) as min_date,
                MAX(se.timestamp) as max_date
            FROM stability_events se
            JOIN "Session" s ON se."session_id" = s.id
            WHERE s."organizationId" = ${organizationId}
        `;

        if (dateRange && dateRange.length > 0 && dateRange[0].min_date) {
            logger.info(`\n📅 Rango de fechas en la base de datos:`);
            logger.info(`   Desde: ${dateRange[0].min_date.toISOString()}`);
            logger.info(`   Hasta: ${dateRange[0].max_date.toISOString()}`);
        }

        // 5. Mostrar eventos por severidad
        const eventsBySeverity = await prisma.$queryRaw<Array<{ severity: string; count: bigint }>>`
            SELECT 
                COALESCE(se.severity, 'SIN SEVERIDAD') as severity,
                COUNT(*)::bigint as count
            FROM stability_events se
            JOIN "Session" s ON se."session_id" = s.id
            WHERE s."organizationId" = ${organizationId}
            AND se.geog IS NOT NULL
            AND se.lat != 0 AND se.lon != 0
            ${startDate ? Prisma.sql`AND se.timestamp >= ${startDate}` : Prisma.empty}
            ${endDate ? Prisma.sql`AND se.timestamp <= ${endDate}` : Prisma.empty}
            GROUP BY se.severity
            ORDER BY count DESC
        `;

        if (eventsBySeverity && eventsBySeverity.length > 0) {
            logger.info(`\n📊 Eventos por severidad (con coordenadas):`);
            eventsBySeverity.forEach(row => {
                logger.info(`   ${row.severity}: ${Number(row.count)}`);
            });
        }

        // 6. Mostrar muestra de eventos recientes
        const sampleEvents = await prisma.$queryRaw<Array<{
            id: string;
            timestamp: Date;
            lat: number;
            lon: number;
            severity: string;
            type: string;
            has_geog: boolean;
        }>>`
            SELECT 
                se.id,
                se.timestamp,
                se.lat,
                se.lon,
                se.severity,
                se.type,
                (se.geog IS NOT NULL)::boolean as has_geog
            FROM stability_events se
            JOIN "Session" s ON se."session_id" = s.id
            WHERE s."organizationId" = ${organizationId}
            ${startDate ? Prisma.sql`AND se.timestamp >= ${startDate}` : Prisma.empty}
            ${endDate ? Prisma.sql`AND se.timestamp <= ${endDate}` : Prisma.empty}
            ORDER BY se.timestamp DESC
            LIMIT 10
        `;

        if (sampleEvents && sampleEvents.length > 0) {
            logger.info(`\n🔍 Muestra de eventos (últimos 10):`);
            sampleEvents.forEach((event, index) => {
                logger.info(`   ${index + 1}. ${event.timestamp.toISOString()} - ${event.severity || 'N/A'} - lat: ${event.lat}, lon: ${event.lon}, geog: ${event.has_geog ? 'SÍ' : 'NO'}`);
            });
        }

        // 7. Diagnóstico final
        logger.info(`\n✅ DIAGNÓSTICO:`);
        if (total === 0) {
            logger.info(`   ❌ No hay eventos en la base de datos para esta organización en el rango de fechas especificado`);
        } else if (withCoords === 0) {
            logger.info(`   ⚠️  Hay ${total} eventos pero NINGUNO tiene coordenadas válidas`);
            logger.info(`   💡 Los eventos necesitan tener geog IS NOT NULL y lat/lon != 0 para aparecer en puntos negros`);
        } else {
            logger.info(`   ✅ Hay ${withCoords} eventos con coordenadas válidas que deberían aparecer en puntos negros`);
            if (withCoords < total) {
                logger.info(`   ⚠️  ${eventsWithoutCoords} eventos no tienen coordenadas válidas y no aparecerán en el mapa`);
            }
        }

    } catch (error) {
        logger.error('❌ Error:', error);
    } finally {
        await prisma.$disconnect();
    }
}

checkHotspotsData();
