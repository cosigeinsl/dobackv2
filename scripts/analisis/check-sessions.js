// Script rápido para verificar sesiones en BD
const { PrismaClient } = require('@prisma/client');
const { logger } = require('../utils/logger');

const prisma = new PrismaClient();

async function main() {
    try {
        const sessionCount = await prisma.session.count();
        const measurementCount = await prisma.measurement.count();
        
        logger.info(`\n=== ESTADO DE LA BASE DE DATOS ===`);
        logger.info(`Sesiones: ${sessionCount}`);
        logger.info(`Mediciones: ${measurementCount}`);
        
        if (sessionCount > 0) {
            // Buscar DOBACK024 del 30/09/2025
            const doback024 = await prisma.session.findMany({
                where: {
                    vehicle: {
                        vehicleIdentifier: 'DOBACK024'
                    },
                    startTime: {
                        gte: new Date('2025-09-30T00:00:00Z'),
                        lt: new Date('2025-10-01T00:00:00Z')
                    }
                },
                include: {
                    vehicle: { select: { vehicleIdentifier: true } },
                    _count: { select: { measurements: true } }
                },
                orderBy: { sessionNumber: 'asc' }
            });
            
            logger.info(`\nDOBACK024 - 30/09/2025:`);
            logger.info(`  Sesiones encontradas: ${doback024.length}`);
            logger.info(`  Sesiones esperadas: 2`);
            
            if (doback024.length > 0) {
                logger.info(`\n  Detalle:`);
                doback024.forEach(s => {
                    const start = s.startTime.toISOString().substr(11, 8);
                    const end = s.endTime.toISOString().substr(11, 8);
                    logger.info(`    Sesion ${s.sessionNumber}: ${start} - ${end} (${s._count.measurements} mediciones)`);
                });
            }
            
            if (doback024.length === 2) {
                logger.info(`\n[EXITO] Sistema funciona correctamente!`);
            } else {
                logger.info(`\n[FALLO] Se esperaban 2 sesiones, se encontraron ${doback024.length}`);
            }
        }
        
        logger.info(`===================================\n`);
        
    } catch (error) {
        logger.error('Error:', error.message);
    } finally {
        await prisma.$disconnect();
    }
}

main();

