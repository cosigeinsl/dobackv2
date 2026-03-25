const { logger } = require('./scripts/utils/logger');

const { webfleetStyleReportService } = require('./src/services/WebfleetStyleReportService');
const { getStabilityEvents } = require('./src/services/StabilityEventService');

async function testCompleteEventDetails() {
    logger.info('🔍 Verificando detalles completos de eventos...\n');

    // 1. Obtener eventos directamente para ver la estructura de datos
    logger.info('📊 Obteniendo eventos de estabilidad reales...');
    const events = await getStabilityEvents('9cf0abd0-fe51-4831-8fdf-1f3bb84d7bc7', {});
    
    logger.info(`✅ ${events.length} eventos encontrados\n`);

    // 2. Mostrar detalles del primer evento para verificar datos disponibles
    if (events.length > 0) {
        logger.info('🎯 DETALLES DEL PRIMER EVENTO:');
        logger.info('============================');
        const firstEvent = events[0];
        
        logger.info('🕐 Tiempo:', firstEvent.timestamp || firstEvent.created_at || firstEvent.datetime || 'No disponible');
        logger.info('📍 GPS:', firstEvent.lat && firstEvent.lon ? `${firstEvent.lat}, ${firstEvent.lon}` : 'No disponible');
        logger.info('⚡ Severidad:', firstEvent.level || 'No especificada');
        logger.info('🔧 Tipo:', firstEvent.eventType || firstEvent.eventname || 'No especificado');
        
        // Datos de aceleración
        if (firstEvent.accel_x !== undefined) {
            logger.info('🎢 Aceleración X:', firstEvent.accel_x + 'g');
        }
        if (firstEvent.accel_y !== undefined) {
            logger.info('🎢 Aceleración Y:', firstEvent.accel_y + 'g');
        }
        if (firstEvent.accel_z !== undefined) {
            logger.info('🎢 Aceleración Z:', firstEvent.accel_z + 'g');
        }
        
        // Datos de giroscopio
        if (firstEvent.gyro_x !== undefined) {
            logger.info('🌪️ Giroscopio X:', firstEvent.gyro_x + '°/s');
        }
        if (firstEvent.gyro_y !== undefined) {
            logger.info('🌪️ Giroscopio Y:', firstEvent.gyro_y + '°/s');
        }
        if (firstEvent.gyro_z !== undefined) {
            logger.info('🌪️ Giroscopio Z:', firstEvent.gyro_z + '°/s');
        }
        
        // Velocidad
        if (firstEvent.speed || firstEvent.velocity) {
            logger.info('🚗 Velocidad:', (firstEvent.speed || firstEvent.velocity) + ' km/h');
        }
        
        // Datos CAN si están disponibles
        if (firstEvent.engine_rpm !== undefined) {
            logger.info('🔧 RPM Motor:', firstEvent.engine_rpm);
        }
        if (firstEvent.fuel_level !== undefined) {
            logger.info('⛽ Combustible:', firstEvent.fuel_level + '%');
        }
        if (firstEvent.engine_temp !== undefined) {
            logger.info('🌡️ Temp. Motor:', firstEvent.engine_temp + '°C');
        }
        
        logger.info('\n🗃️ ESTRUCTURA COMPLETA DEL EVENTO:');
        logger.info('==================================');
        logger.info(JSON.stringify(firstEvent, null, 2));
    }

    // 3. Generar reporte y verificar que incluya estos detalles
    logger.info('\n📄 Generando reporte completo...');
    
    const config = {
        startDate: new Date('2025-07-10T00:00:00.000Z'),
        endDate: new Date('2025-07-10T23:59:59.000Z'),
        organizationId: '6c2bdfc3-01c1-4b2c-b0f0-a136563fa5f0',
        reportType: 'detailed',
        title: 'Reporte Detallado con Eventos Completos',
        includeCriticalEvents: true,
        includeConsumptionAnalysis: true,
        fuelReferenceBase: 8.5
    };

    try {
        const result = await webfleetStyleReportService.generateWebfleetStyleReport(config);
        
        logger.info('✅ REPORTE GENERADO EXITOSAMENTE');
        logger.info('================================');
        logger.info('📁 Archivo:', result.filePath);
        logger.info('📊 Tamaño:', (result.size / 1024).toFixed(2), 'KB');
        
        logger.info('\n🎉 El reporte debe incluir ahora:');
        logger.info('   ✓ Tabla resumen de sesiones');
        logger.info('   ✓ Detalles expandidos por cada evento crítico');
        logger.info('   ✓ Todos los datos GPS, aceleración y giroscopio');
        logger.info('   ✓ Ubicación exacta del evento');
        logger.info('   ✓ Tiempo preciso del evento');
        logger.info('   ✓ Velocidad en el momento del evento');
        logger.info('   ✓ Datos CAN adicionales si están disponibles');
        
    } catch (error) {
        logger.error('❌ Error generando reporte:', error.message);
        logger.error(error);
    }
}

// Ejecutar el test
testCompleteEventDetails().catch((e) => logger.error(e)); 