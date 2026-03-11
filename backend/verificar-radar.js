/**
 * SCRIPT DE VERIFICACIÓN RÁPIDA - RADAR.COM
 * 
 * Verifica que la integración con Radar.com funcione correctamente
 */

const { logger } = require('./scripts/utils/logger');
const axios = require('axios');
require('dotenv').config({ path: './config.env' });

const RADAR_SECRET_KEY = process.env.RADAR_SECRET_KEY;
const RADAR_BASE_URL = 'https://api.radar.io/v1';

// Coordenadas de test
const TEST_POINTS = [
    { name: 'Dentro Parque Central', lat: 40.42, lon: -3.70 },
    { name: 'Fuera de Parques', lat: 40.50, lon: -3.60 }
];

async function testRadarAPI() {
    logger.info('\n🔍 VERIFICACIÓN RADAR.COM\n');
    logger.info('='.repeat(50));
    
    // 1. Verificar credenciales
    logger.info('\n1. Verificando credenciales...');
    if (!RADAR_SECRET_KEY) {
        logger.error('❌ RADAR_SECRET_KEY no configurado');
        return;
    }
    logger.info('   ✅ RADAR_SECRET_KEY configurado');
    
    // 2. Listar geocercas
    logger.info('\n2. Listando geocercas configuradas...');
    try {
        const geofencesResponse = await axios.get(`${RADAR_BASE_URL}/geofences`, {
            headers: { 'Authorization': RADAR_SECRET_KEY }
        });
        
        const geofences = geofencesResponse.data.geofences || [];
        logger.info(`   ✅ ${geofences.length} geocercas encontradas:`);
        geofences.forEach(g => {
            logger.info(`      - ${g.description} (tag: ${g.tag})`);
        });
    } catch (error) {
        logger.error('   ❌ Error listando geocercas:', error.response?.data || error.message);
        return;
    }
    
    // 3. Probar Context API con puntos de test
    logger.info('\n3. Probando Context API...');
    for (const point of TEST_POINTS) {
        logger.info(`\n   📍 ${point.name} (${point.lat}, ${point.lon})`);
        try {
            const contextResponse = await axios.get(
                `${RADAR_BASE_URL}/context?coordinates=${point.lat},${point.lon}`,
                {
                    headers: { 'Authorization': RADAR_SECRET_KEY }
                }
            );
            
            const geofences = contextResponse.data.context?.geofences || [];
            
            if (geofences.length > 0) {
                logger.info(`      ✅ Dentro de geocerca: ${geofences[0].description}`);
                logger.info(`         Tag: ${geofences[0].tag}`);
            } else {
                logger.info(`      ℹ️  No está dentro de ninguna geocerca`);
            }
        } catch (error) {
            logger.error(`      ❌ Error en Context API:`, error.response?.data || error.message);
        }
    }
    
    logger.info('\n' + '='.repeat(50));
    logger.info('✅ Verificación completada\n');
}

testRadarAPI().catch((e) => logger.error(e));
