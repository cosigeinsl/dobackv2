/**
 * Verifica que las organizaciones y usuarios del seed existen en BD
 */
import { PrismaClient } from '@prisma/client';

const { logger } = require('./utils/logger');
const prisma = new PrismaClient();
async function verify() {
    const allOrgs = await prisma.organization.findMany({
        select: { id: true, name: true, apiKey: true, formacionHabilitada: true },
        orderBy: { name: 'asc' },
    });
    logger.info('\n=== TODAS LAS ORGANIZACIONES ===');
    allOrgs.forEach((o) => logger.info(`  ${o.name} | apiKey: ${o.apiKey} | formacion: ${o.formacionHabilitada}`));

    const targetEmails = [
        'admin@cmadrid.com',
        'manager@cmadrid.com',
        'admin@demo.com',
        'manager@demo.com',
        'admin@formacion.com',
        'manager@formacion.com',
    ];
    const users = await prisma.user.findMany({
        where: { email: { in: targetEmails } },
        select: { email: true, name: true, role: true, organizationId: true },
        orderBy: { email: 'asc' },
    });
    logger.info('\n=== USUARIOS ESPERADOS ===');
    for (const u of users) {
        const org = allOrgs.find((o) => o.id === u.organizationId);
        logger.info(`  ${u.email} | ${u.role} | Org: ${org?.name ?? u.organizationId}`);
    }
    const missing = targetEmails.filter((e) => !users.some((u) => u.email === e));
    if (missing.length > 0) {
        logger.info('\n⚠️ Usuarios NO encontrados:', missing.join(', '));
    }
    logger.info('\nTotal orgs:', allOrgs.length, '| Usuarios esperados:', users.length, '/ 6');
}

verify()
    .catch((e) => {
        logger.error(e);
        process.exit(1);
    })
    .finally(() => prisma.$disconnect());
