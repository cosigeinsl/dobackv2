/**
 * Script para verificar qué tablas existen en la base de datos
 */

const { PrismaClient } = require('@prisma/client');
const { logger } = require('./utils/logger');
const prisma = new PrismaClient();

async function checkDatabaseTables() {
    logger.info('🔍 VERIFICANDO TABLAS EN LA BASE DE DATOS');
    logger.info('========================================\n');

    try {
        // Conectar a la base de datos
        await prisma.$connect();
        logger.info('✅ Conexión exitosa\n');

        // Lista de tablas que esperamos encontrar
        const expectedTables = [
            'Session',
            'GpsMeasurement', 
            'RotativoMeasurement',
            'StabilityEvent',
            'StabilityMeasurement',
            'Vehicle',
            'Organization',
            'User'
        ];

        logger.info('📋 Verificando tablas esperadas:');
        
        for (const tableName of expectedTables) {
            try {
                // Intentar hacer una consulta count a cada tabla
                const result = await prisma[tableName].count();
                logger.info(`✅ ${tableName}: ${result} registros`);
            } catch (error) {
                logger.info(`❌ ${tableName}: Error - ${error.message}`);
            }
        }

        logger.info('\n🔍 Verificando estructura de la tabla Session:');
        try {
            const sampleSession = await prisma.session.findFirst({
                select: {
                    id: true,
                    startTime: true,
                    endTime: true,
                    vehicleId: true,
                    organizationId: true
                }
            });
            
            if (sampleSession) {
                logger.info('✅ Estructura de Session:');
                logger.info(JSON.stringify(sampleSession, null, 2));
            } else {
                logger.info('⚠️ No hay sesiones en la tabla');
            }
        } catch (error) {
            logger.info(`❌ Error accediendo a Session: ${error.message}`);
        }

        logger.info('\n🔍 Verificando estructura de la tabla GpsMeasurement:');
        try {
            const sampleGPS = await prisma.gpsMeasurement.findFirst({
                select: {
                    id: true,
                    sessionId: true,
                    timestamp: true,
                    latitude: true,
                    longitude: true,
                    speed: true
                }
            });
            
            if (sampleGPS) {
                logger.info('✅ Estructura de GpsMeasurement:');
                logger.info(JSON.stringify(sampleGPS, null, 2));
            } else {
                logger.info('⚠️ No hay mediciones GPS en la tabla');
            }
        } catch (error) {
            logger.info(`❌ Error accediendo a GpsMeasurement: ${error.message}`);
        }

        logger.info('\n🔍 Verificando estructura de la tabla RotativoMeasurement:');
        try {
            const sampleRotativo = await prisma.rotativoMeasurement.findFirst({
                select: {
                    id: true,
                    sessionId: true,
                    timestamp: true,
                    state: true
                }
            });
            
            if (sampleRotativo) {
                logger.info('✅ Estructura de RotativoMeasurement:');
                logger.info(JSON.stringify(sampleRotativo, null, 2));
            } else {
                logger.info('⚠️ No hay mediciones de rotativo en la tabla');
            }
        } catch (error) {
            logger.info(`❌ Error accediendo a RotativoMeasurement: ${error.message}`);
        }

        // Intentar diferentes nombres para la tabla de eventos de estabilidad
        logger.info('\n🔍 Buscando tabla de eventos de estabilidad:');
        const stabilityTableNames = [
            'StabilityEvent',
            'stabilityEvent', 
            'stability_events',
            'StabilityEvents',
            'Event',
            'Events'
        ];

        for (const tableName of stabilityTableNames) {
            try {
                const result = await prisma[tableName].count();
                logger.info(`✅ ${tableName}: ${result} registros`);
                
                // Si encontramos la tabla, mostrar una muestra
                if (result > 0) {
                    const sample = await prisma[tableName].findFirst();
                    logger.info(`   Muestra: ${JSON.stringify(sample, null, 2)}`);
                }
            } catch (error) {
                logger.info(`❌ ${tableName}: No existe o error - ${error.message}`);
            }
        }

    } catch (error) {
        logger.error('❌ Error durante la verificación:', error);
    } finally {
        await prisma.$disconnect();
    }
}

// Ejecutar verificación
checkDatabaseTables().catch((err) => logger.error(err));
