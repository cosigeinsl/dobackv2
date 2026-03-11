import { PrismaClient } from '@prisma/client';
import { logger } from '../src/utils/logger';

const prisma = new PrismaClient();

async function getBomberosOrgId() {
    try {
        const organization = await prisma.organization.findFirst({
            where: {
                name: {
                    contains: 'Bomberos',
                    mode: 'insensitive'
                }
            }
        });

        if (organization) {
            logger.info('✅ Organización encontrada:');
            logger.info(`   ID: ${organization.id}`);
            logger.info(`   Nombre: ${organization.name}`);
            logger.info(`\n📋 Para usar en el código:`);
            logger.info(`   const BOMBEROS_MADRID_ORG_ID = '${organization.id}';`);
        } else {
            logger.info('❌ No se encontró la organización de Bomberos Madrid');
        }
    } catch (error) {
        logger.error('Error:', error);
    } finally {
        await prisma.$disconnect();
    }
}

getBomberosOrgId();

