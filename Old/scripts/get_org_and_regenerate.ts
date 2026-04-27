/**
 * Script helper: Obtiene organizationId y regenera eventos
 */

import { PrismaClient } from '@prisma/client';

const { logger } = require('./utils/logger');
const prisma = new PrismaClient();

async function main() {
    try {
        await prisma.$connect();

        // Obtener primera organización
        const org = await prisma.organization.findFirst({
            select: { id: true }
        });

        if (!org) {
            logger.error('❌ No se encontró organización');
            process.exit(1);
        }

        logger.info(org.id);

    } catch (error) {
        logger.error('Error:', error);
        process.exit(1);
    } finally {
        await prisma.$disconnect();
    }
}

main();
