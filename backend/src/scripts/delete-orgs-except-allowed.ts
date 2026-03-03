/**
 * Elimina TODAS las organizaciones excepto CMadrid, Demo y Formación.
 * Operación destructiva e irreversible.
 *
 * Uso:
 *   cd backend && npx ts-node -r tsconfig-paths/register src/scripts/delete-orgs-except-allowed.ts
 */

import { prisma } from '../lib/prisma';
import { logger } from '../utils/logger';
import { cleanAllOrgData } from './clean-all-org-data';

const ALLOWED_API_KEYS = ['demo-key', 'demo-org-key', 'formacion-key'];

async function main() {
    logger.warn('🔍 Buscando organizaciones a eliminar (solo se mantienen: CMadrid, Demo, Formación)');

    // FUSE: abortar si BD está vacía
    const [orgCount, sessionCount] = await Promise.all([
        prisma.organization.count(),
        prisma.session.count()
    ]);
    logger.info(`📊 Recuento: ${orgCount} organizaciones, ${sessionCount} sesiones`);
    if (orgCount === 0 || sessionCount === 0) {
        logger.error('❌ FUSE: Abortando. Organization.count=0 o Session.count=0.');
        process.exit(1);
    }

    const allOrgs = await prisma.organization.findMany({
        select: { id: true, name: true, apiKey: true }
    });

    const toDelete = allOrgs.filter((o) => !ALLOWED_API_KEYS.includes(o.apiKey));
    const toKeep = allOrgs.filter((o) => ALLOWED_API_KEYS.includes(o.apiKey));

    if (toDelete.length === 0) {
        logger.info('✅ No hay organizaciones que eliminar. Solo existen: ' + toKeep.map((o) => o.name).join(', '));
        return;
    }

    logger.warn(`🗑️ Se eliminarán ${toDelete.length} organizaciones:`, toDelete.map((o) => o.name));

    for (const org of toDelete) {
        logger.info(`Borrando: ${org.name} (${org.id})`);
        await cleanAllOrgData(org.id);
    }

    const remaining = await prisma.organization.findMany({
        select: { name: true, apiKey: true }
    });
    logger.info('✅ Organizaciones restantes:', remaining.map((o) => o.name).join(', '));
}

main()
    .catch((err) => {
        logger.error('Error:', err);
        process.exit(1);
    })
    .finally(() => prisma.$disconnect());
