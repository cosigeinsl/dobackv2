/**
 * Post-check para post-import-regenerar.ps1
 *
 * Valida que tras la regeneración existan datos esperados.
 * Imprime WARN muy visible si algo crítico da 0 (no rompe la ejecución).
 *
 * Uso: npx ts-node src/scripts/postcheck-org.ts <organizationId>
 */

import { prisma } from '../lib/prisma';
import { logger } from '../utils/logger';

const orgId = process.argv[2];
if (!orgId) {
    logger.error('❌ Se requiere organizationId como argumento');
    process.exit(1);
}

async function postcheck(): Promise<void> {
    const sessionCount = await prisma.session.count({ where: { organizationId: orgId } });
    const sessionIds = await prisma.session.findMany({
        where: { organizationId: orgId },
        select: { id: true }
    });
    const gpsCount =
        sessionIds.length > 0
            ? await prisma.gpsMeasurement.count({
                  where: { sessionId: { in: sessionIds.map((s) => s.id) } }
              })
            : 0;

    const speedViolationCount = await prisma.speedViolation.count({
        where: { organizationId: orgId }
    });
    const kpiCount = await prisma.advancedVehicleKPI.count({
        where: { organizationId: orgId }
    });

    const sessionsWithDistance = await prisma.session.count({
        where: {
            organizationId: orgId,
            matcheddistance: { not: null }
        }
    });
    const distanceRatio =
        sessionCount > 0 ? ((sessionsWithDistance / sessionCount) * 100).toFixed(1) : '0';

    logger.info('📋 Post-check:');
    logger.info(`   speedViolation.count: ${speedViolationCount}`);
    logger.info(`   advancedVehicleKPI.count: ${kpiCount}`);
    logger.info(`   Session con matcheddistance no null: ${sessionsWithDistance}/${sessionCount} (${distanceRatio}%)`);

    if (gpsCount > 0 && speedViolationCount === 0) {
        logger.warn('');
        logger.warn('⚠️ WARN: Hay GpsMeasurement pero speedViolation.count=0. Revisar motor de violaciones.');
        logger.warn('');
    }
    if (kpiCount === 0) {
        logger.warn('');
        logger.warn('⚠️ WARN: advancedVehicleKPI.count=0. Revisar recálculo de KPIs.');
        logger.warn('');
    }
    const ratioNum = parseFloat(distanceRatio);
    if (sessionCount > 0 && ratioNum < 50) {
        logger.warn('');
        logger.warn(`⚠️ WARN: Solo ${distanceRatio}% de sesiones tienen matcheddistance. Revisar cálculo de distancia.`);
        logger.warn('');
    }

    logger.info('✅ Post-check completado');
}

postcheck()
    .then(() => process.exit(0))
    .catch((err) => {
        logger.error('❌ Post-check falló:', err);
        process.exit(1);
    })
    .finally(() => prisma.$disconnect());
