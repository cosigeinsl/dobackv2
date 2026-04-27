import { osrmService } from '../services/geoprocessing/OSRMService';
import { routeProcessorService } from '../services/geoprocessing/RouteProcessorService';
import { logger } from '../utils/logger';

async function testGeoprocessing() {
    logger.info('🧪 Iniciando pruebas de geoprocesamiento...\n');

    // 1. Test OSRM health
    logger.info('1️⃣ Verificando OSRM...');
    const osrmHealthy = await osrmService.healthCheck();
    logger.info(osrmHealthy ? '✅ OSRM funcionando' : '❌ OSRM no disponible');

    if (!osrmHealthy) {
        logger.warn('❌ OSRM no disponible. Ejecuta: docker-compose up -d osrm');
        return;
    }

    // 2. Test con sesión real
    logger.info('2️⃣ Procesando sesión de prueba...');
    const testSessionId = '5894090f-156c-4816-92c6-4632e7dd666f';

    try {
        const result = await routeProcessorService.processSession(testSessionId);

        logger.info('✅ Resultados:');
        logger.info(`   📏 Distancia: ${result.distance.toFixed(2)}m (${(result.distance / 1000).toFixed(2)} km)`);
        logger.info(`   ⏱️  Duración: ${result.duration.toFixed(0)}s (${(result.duration / 60).toFixed(1)} min)`);
        logger.info(`   🎯 Confianza: ${(result.confidence * 100).toFixed(1)}%`);
        logger.info(`   🗺️  Eventos geocerca: ${result.geofenceEvents}`);

    } catch (error: unknown) {
        logger.error('❌ Error:', error instanceof Error ? error.message : error);
    }
}

testGeoprocessing();
















