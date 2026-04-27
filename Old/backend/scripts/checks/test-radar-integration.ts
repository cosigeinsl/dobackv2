/**
 * TEST DE INTEGRACIÓN RADAR.COM
 * Verificar que la API funciona correctamente
 */

import { radarIntegration } from './src/services/radarIntegration';
import { createLogger } from './src/utils/logger';

const logger = createLogger('TestRadar');

async function testRadarIntegration() {
    logger.info('\n' + '='.repeat(80));
    logger.info('🗺️  TEST DE INTEGRACIÓN RADAR.COM');
    logger.info('='.repeat(80) + '\n');

    try {
        // Coordenadas de prueba (Parque Alcobendas según tus datos)
        const testPoints = [
            { name: 'Dentro Parque Alcobendas', lat: 40.5353, lon: -3.6183 },
            { name: 'Dentro Parque Las Rozas', lat: 40.5202, lon: -3.8841 },
            { name: 'Fuera de parques (Madrid centro)', lat: 40.4168, lon: -3.7038 },
            { name: 'Coordenada aleatoria', lat: 40.5000, lon: -3.7000 }
        ];

        logger.info('📍 PROBANDO PUNTOS:\n');

        for (const point of testPoints) {
            logger.info(`   Testing: ${point.name}`);
            logger.info(`   Coordenadas: ${point.lat}, ${point.lon}`);

            try {
                const resultado = await radarIntegration.verificarEnParque(point.lat, point.lon);

                logger.info(`   Resultado: ${resultado.enParque ? '✅ EN PARQUE' : '❌ FUERA'}`);
                if (resultado.enParque) {
                    logger.info(`   Parque: ${resultado.nombreParque}`);
                }
                logger.info('');

            } catch (error: any) {
                logger.info(`   ❌ ERROR: ${error.message}\n`);
            }
        }

        logger.info('-'.repeat(80));
        logger.info('\n📊 OBTENIENDO TODAS LAS GEOCERCAS:\n');

        const geocercas = await radarIntegration.obtenerGeocercasRadar();
        logger.info(`   Total geocercas: ${geocercas.length}\n`);

        if (geocercas.length > 0) {
            geocercas.forEach((g: any, i: number) => {
                logger.info(`   ${i + 1}. ${g.description} (${g.externalId})`);
                logger.info(`      Tag: ${g.tag}`);
                logger.info(`      Tipo: ${g.type}`);
                logger.info(`      Centro: ${g.geometryCenter?.coordinates || 'N/A'}`);
                logger.info('');
            });
        } else {
            logger.info('   ⚠️  No se encontraron geocercas');
        }

        logger.info('='.repeat(80));
        logger.info('✅ TEST COMPLETADO');
        logger.info('='.repeat(80) + '\n');

        logger.info('💡 NEXT STEPS:');
        logger.info('   1. Si ves geocercas listadas → Radar.com funciona ✅');
        logger.info('   2. Si ves errores de autenticación → Verifica RADAR_SECRET_KEY');
        logger.info('   3. Ve a https://radar.com/dashboard/usage para ver uso de API\n');

    } catch (error: any) {
        logger.error('\n❌ ERROR FATAL:', error.message);
        logger.error('Stack:', error.stack);

        if (error.message.includes('secret key')) {
            logger.info('\n⚠️  RADAR_SECRET_KEY no configurada correctamente');
            logger.info('   Verifica backend/config.env línea 30\n');
        }
    }
}

testRadarIntegration();

