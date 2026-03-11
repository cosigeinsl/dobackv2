/**
 * CALCULAR CLAVES OPERACIONALES PARA SESIONES EXISTENTES
 */

const { PrismaClient } = require('@prisma/client');
const { OperationalKeyCalculator } = require('./dist/services/OperationalKeyCalculator');

const { logger } = require('./scripts/utils/logger');
const prisma = new PrismaClient();
async function calcularClavesParaSesiones() {
    logger.info('\n🔑 CALCULANDO CLAVES OPERACIONALES PARA SESIONES EXISTENTES\n');
    
    try {
        // Obtener sesiones del último mes sin claves calculadas
        const sesiones = await prisma.session.findMany({
            where: {
                organizationId: 'a5dfb0b4-c608-4a9e-b47b-d57a2e4d8c26',
                startTime: {
                    gte: new Date('2025-10-01')
                }
            },
            include: {
                vehicle: true
            },
            take: 20
        });
        
        logger.info(`📊 Sesiones encontradas: ${sesiones.length}\n`);
        
        let clavesCalculadas = 0;
        
        for (const sesion of sesiones) {
            logger.info(`\n📍 Procesando sesión ${sesion.id.substring(0, 8)}...`);
            logger.info(`   Vehículo: ${sesion.vehicle.name}`);
            logger.info(`   Fecha: ${sesion.startTime.toISOString()}`);
            
            try {
                // Usar OperationalKeyCalculator para calcular claves
                const calculator = new OperationalKeyCalculator();
                const claves = await calculator.calcularClavesOperacionales(sesion.id);
                
                logger.info(`   ✅ ${claves.length} claves calculadas`);
                clavesCalculadas += claves.length;
                
                // Mostrar resumen de claves
                const resumen = {};
                claves.forEach(c => {
                    if (!resumen[c.keyType]) resumen[c.keyType] = 0;
                    resumen[c.keyType]++;
                });
                logger.info(`   📋 Resumen:`, resumen);
                
            } catch (error) {
                logger.info(`   ⚠️  Error: ${error.message}`);
            }
        }
        
        logger.info(`\n========================================`);
        logger.info(`✅ COMPLETADO`);
        logger.info(`   Total sesiones procesadas: ${sesiones.length}`);
        logger.info(`   Total claves calculadas: ${clavesCalculadas}`);
        logger.info(`========================================\n`);
        
    } catch (error) {
        logger.error('❌ Error:', error.message);
        logger.error('   Stack:', error.stack);
    } finally {
        await prisma.$disconnect();
    }
}

calcularClavesParaSesiones().catch((e) => logger.error(e));

