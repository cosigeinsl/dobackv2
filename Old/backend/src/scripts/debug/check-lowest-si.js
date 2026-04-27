const { PrismaClient } = require('@prisma/client');
const { logger } = require('../../utils/logger');
const prisma = new PrismaClient();

async function checkLowestSI() {
    try {
        const events = await prisma.$queryRaw`
            SELECT 
                se.id,
                se.details->>'si' as si_direct,
                se.details#>>'{valores,si}' as si_valores,
                COALESCE(
                    NULLIF(se.details->>'si', '')::numeric,
                    NULLIF(se.details#>>'{valores,si}', '')::numeric
                ) AS raw_si,
                se."timestamp",
                se.type,
                se.severity
            FROM stability_events se
            JOIN "Session" s ON se."session_id" = s.id
            WHERE s."organizationId" = 'a5dfb0b4-c608-4a9e-b47b-d57a2e4d8c26'
                AND s."vehicleId" = '57fb462e-129a-4d4b-b6d2-414deadc5ba6'
                AND se."timestamp" >= '2025-12-07'
                AND se."timestamp" < '2025-12-08'
            ORDER BY COALESCE(
                NULLIF(se.details->>'si', '')::numeric,
                NULLIF(se.details#>>'{valores,si}', '')::numeric
            ) ASC
            LIMIT 25
        `;

        logger.info('\n📊 Eventos con SI más bajo (primeros 25):\n');
        events.forEach((e, i) => {
            logger.info(`${i + 1}. SI: ${e.raw_si}`);
            logger.info(`   Direct: ${e.si_direct}, Valores: ${e.si_valores}`);
            logger.info(`   Type: ${e.type}, Severity: ${e.severity}`);
            logger.info(`   Timestamp: ${e.timestamp}`);
            logger.info('');
        });

        // Estadísticas
        const stats = await prisma.$queryRaw`
            SELECT 
                MIN(COALESCE(
                    NULLIF(se.details->>'si', '')::numeric,
                    NULLIF(se.details#>>'{valores,si}', '')::numeric
                )) as min_si,
                MAX(COALESCE(
                    NULLIF(se.details->>'si', '')::numeric,
                    NULLIF(se.details#>>'{valores,si}', '')::numeric
                )) as max_si,
                AVG(COALESCE(
                    NULLIF(se.details->>'si', '')::numeric,
                    NULLIF(se.details#>>'{valores,si}', '')::numeric
                )) as avg_si,
                COUNT(*) as total
            FROM stability_events se
            JOIN "Session" s ON se."session_id" = s.id
            WHERE s."organizationId" = 'a5dfb0b4-c608-4a9e-b47b-d57a2e4d8c26'
                AND s."vehicleId" = '57fb462e-129a-4d4b-b6d2-414deadc5ba6'
                AND se."timestamp" >= '2025-12-07'
                AND se."timestamp" < '2025-12-08'
        `;

        logger.info('📈 Estadísticas:');
        logger.info(`   Total eventos: ${stats[0].total}`);
        logger.info(`   SI mínimo: ${stats[0].min_si}`);
        logger.info(`   SI máximo: ${stats[0].max_si}`);
        logger.info(`   SI promedio: ${Number(stats[0].avg_si).toFixed(4)}\n`);

    } catch (error) {
        logger.error('❌ Error:', error);
    } finally {
        await prisma.$disconnect();
    }
}

checkLowestSI();
