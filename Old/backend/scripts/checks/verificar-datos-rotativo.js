const { PrismaClient } = require('@prisma/client');
const { logger } = require('./scripts/utils/logger');
const prisma = new PrismaClient();
async function verificarRotativo() {
    logger.info('\n🔄 VERIFICANDO DATOS DE ROTATIVO\n');
    
    try {
        const sesion = await prisma.session.findFirst({
            where: {
                organizationId: 'a5dfb0b4-c608-4a9e-b47b-d57a2e4d8c26',
                startTime: {
                    gte: new Date('2025-10-01')
                }
            },
            include: {
                vehicle: true
            }
        });
        
        if (!sesion) {
            logger.info('❌ No hay sesiones');
            return;
        }
        
        logger.info(`📊 Sesión: ${sesion.id.substring(0, 8)}`);
        logger.info(`   Vehículo: ${sesion.vehicle.name}`);
        logger.info(`   Fecha: ${sesion.startTime.toISOString()}\n`);
        
        const rotativoData = await prisma.rotativoMeasurement.findMany({
            where: {
                sessionId: sesion.id
            },
            orderBy: {
                timestamp: 'asc'
            },
            take: 100
        });
        
        logger.info(`📍 Datos de rotativo encontrados: ${rotativoData.length}\n`);
        
        if (rotativoData.length > 0) {
            logger.info('📋 Primeros 10 registros:');
            rotativoData.slice(0, 10).forEach((r, i) => {
                logger.info(`   ${i+1}. ${r.timestamp.toISOString()} - Estado: ${r.state} - Clave: ${r.key}`);
            });
            
            // Contar cambios de estado
            let cambios = 0;
            for (let i = 1; i < rotativoData.length; i++) {
                if (rotativoData[i].state !== rotativoData[i-1].state) {
                    cambios++;
                }
            }
            logger.info(`\n   📊 Cambios de estado detectados: ${cambios}`);
            
            // Contar cambios de clave
            let cambiosClav = 0;
            for (let i = 1; i < rotativoData.length; i++) {
                if (rotativoData[i].key !== rotativoData[i-1].key) {
                    cambiosClav++;
                }
            }
            logger.info(`   🔑 Cambios de clave detectados: ${cambiosClav}\n`);
        } else {
            logger.info('⚠️  No hay datos de rotativo para esta sesión\n');
        }
        
    } catch (error) {
        logger.error('❌ Error:', error.message);
    } finally {
        await prisma.$disconnect();
    }
}

verificarRotativo().catch((e) => logger.error(e));

