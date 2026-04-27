/**
 * Preflight para post-import-regenerar.ps1
 *
 * Verifica que la org existe y tiene sesiones antes de regenerar.
 * Si Organization.count=0 o Session.count=0 → exit 1 (FUSE).
 *
 * Uso: npx ts-node src/scripts/preflight-org.ts <organizationId>
 */

import { prisma } from '../lib/prisma';
import { logger } from '../utils/logger';

const orgId = process.argv[2];
if (!orgId) {
    logger.error('❌ Se requiere organizationId como argumento');
    process.exit(1);
}

const GUID_REGEX = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;
if (!GUID_REGEX.test(orgId)) {
    logger.error(`❌ organizationId no tiene formato GUID válido: ${orgId}`);
    process.exit(1);
}

async function preflight(): Promise<void> {
    const orgCount = await prisma.organization.count({ where: { id: orgId } });
    const sessionCount = await prisma.session.count({ where: { organizationId: orgId } });
    const vehicleCount = await prisma.vehicle.count({ where: { organizationId: orgId } });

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

    logger.info('📋 Preflight counts:');
    logger.info(`   Organization: ${orgCount}`);
    logger.info(`   Session: ${sessionCount}`);
    logger.info(`   Vehicle: ${vehicleCount}`);
    logger.info(`   GpsMeasurement (aprox): ${gpsCount}`);

    if (orgCount === 0) {
        logger.error('❌ FUSE: Organization.count=0. No existe la organización. Abortando.');
        process.exit(1);
    }
    if (sessionCount === 0) {
        logger.error('❌ FUSE: Session.count=0. No hay sesiones. Abortando.');
        process.exit(1);
    }

    logger.info('✅ Preflight OK');
}

preflight()
    .then(() => process.exit(0))
    .catch((err) => {
        logger.error('❌ Preflight falló:', err);
        process.exit(1);
    })
    .finally(() => prisma.$disconnect());
