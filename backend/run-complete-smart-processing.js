const { SmartDataProcessor } = require('./dist/services/SmartDataProcessor');
const { PrismaClient } = require('@prisma/client');
const { logger } = require('./scripts/utils/logger');
const path = require('path');
const prisma = new PrismaClient();

async function runCompleteSmartProcessing() {
    try {
        logger.info('🧠 Iniciando PROCESAMIENTO INTELIGENTE COMPLETO...');

        // Buscar organización CMadrid
        const organization = await prisma.organization.findFirst({
            where: {
                name: { contains: 'CMadrid', mode: 'insensitive' }
            }
        });

        if (!organization) {
            logger.info('❌ No se encontró la organización CMadrid');
            return;
        }

        logger.info(`✅ Organización encontrada: ${organization.name}`);

        // Obtener todos los vehículos de CMadrid
        const vehicles = await prisma.vehicle.findMany({
            where: {
                organizationId: organization.id
            }
        });

        logger.info(`🚗 Vehículos encontrados: ${vehicles.length}`);
        vehicles.forEach(vehicle => {
            logger.info(`  - ${vehicle.name} (${vehicle.id})`);
        });

        const basePath = path.join(process.cwd(), 'data/datosDoback/CMadrid');
        
        // Procesar cada vehículo con el sistema inteligente
        for (const vehicle of vehicles) {
            logger.info(`\n🔧 Procesando vehículo: ${vehicle.name}`);
            
            try {
                const processor = new SmartDataProcessor();
                
                const config = {
                    organizationId: organization.id,
                    vehicleId: vehicle.id,
                    date: new Date().toISOString().split('T')[0].replace(/-/g, ''),
                    basePath: basePath,
                    reprocessCompleted: false,
                    reprocessFailed: true,
                    decodeCANFiles: true
                };

                const result = await processor.processVehicleSmart(config);
                
                logger.info(`✅ ${vehicle.name} procesado:`);
                logger.info(`  - Archivos nuevos: ${result.newFiles}`);
                logger.info(`  - Archivos reprocesados: ${result.reprocessedFiles}`);
                logger.info(`  - Archivos omitidos: ${result.skippedFiles}`);
                logger.info(`  - Archivos fallidos: ${result.failedFiles}`);
                logger.info(`  - Puntos de datos: ${result.totalDataPoints}`);
                logger.info(`  - Tiempo: ${result.processingTime}ms`);
                
            } catch (error) {
                logger.error(`❌ Error procesando ${vehicle.name}:`, error.message);
            }
        }

        logger.info('\n🎉 Procesamiento inteligente completo finalizado');

    } catch (error) {
        logger.error('❌ Error:', error);
    } finally {
        await prisma.$disconnect();
    }
}

runCompleteSmartProcessing();
