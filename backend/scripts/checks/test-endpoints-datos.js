/**
 * TEST DIRECTO DE ENDPOINTS CON DATOS
 */

const { logger } = require('./scripts/utils/logger');
const axios = require('axios');
const BACKEND_URL = 'http://localhost:9998';
const ORG_ID = 'a5dfb0b4-c608-4a9e-b47b-d57a2e4d8c26';

async function testEndpoints() {
    logger.info('\n🔍 TEST DE ENDPOINTS CON DATOS\n');
    
    try {
        // Login
        logger.info('🔐 Obteniendo token...');
        const loginRes = await axios.post(`${BACKEND_URL}/api/auth/login`, {
            email: 'antoniohermoso92@gmail.com',
            password: 'admin123'
        });
        
        const token = loginRes.data.access_token;
        logger.info(`   ✅ Token obtenido\n`);
        
        const headers = { 'Authorization': `Bearer ${token}` };
        
        // TEST 1: PUNTOS NEGROS
        logger.info('='.repeat(80));
        logger.info('🗺️  TEST 1: PUNTOS NEGROS (Hotspots)');
        logger.info('='.repeat(80) + '\n');
        
        const hotspotsUrl = `${BACKEND_URL}/api/hotspots/critical-points?organizationId=${ORG_ID}&severity=all&minFrequency=1&clusterRadius=20&rotativoOn=all`;
        logger.info(`URL: ${hotspotsUrl}\n`);
        
        const hotspotsRes = await axios.get(hotspotsUrl, { headers });
        logger.info(`   Status: ${hotspotsRes.status}`);
        logger.info(`   Success: ${hotspotsRes.data.success}`);
        logger.info(`   Total eventos: ${hotspotsRes.data.data?.total_events || 0}`);
        logger.info(`   Total clusters: ${hotspotsRes.data.data?.totalClusters || 0}`);
        
        if (hotspotsRes.data.data?.clusters && hotspotsRes.data.data.clusters.length > 0) {
            logger.info(`\n   ✅ CLUSTERS ENCONTRADOS: ${hotspotsRes.data.data.clusters.length}`);
            logger.info('\n   Primeros 3:');
            hotspotsRes.data.data.clusters.slice(0, 3).forEach((c, i) => {
                logger.info(`      ${i+1}. (${c.lat.toFixed(4)}, ${c.lng.toFixed(4)}) - Frecuencia: ${c.frequency}`);
                logger.info(`         Graves: ${c.severity_counts.grave}, Moderadas: ${c.severity_counts.moderada}, Leves: ${c.severity_counts.leve}`);
            });
        } else {
            logger.info('\n   ⚠️  0 CLUSTERS DEVUELTOS');
            logger.info(`   Eventos totales: ${hotspotsRes.data.data?.total_events || 0}`);
        }
        
        // TEST 2: VELOCIDAD
        logger.info('\n' + '='.repeat(80));
        logger.info('🚗 TEST 2: ANÁLISIS DE VELOCIDAD');
        logger.info('='.repeat(80) + '\n');
        
        const speedUrl = `${BACKEND_URL}/api/speed/violations?organizationId=${ORG_ID}&rotativoOn=all&inPark=all&violationType=all&minSpeed=0`;
        logger.info(`URL: ${speedUrl}\n`);
        
        const speedRes = await axios.get(speedUrl, { headers });
        logger.info(`   Status: ${speedRes.status}`);
        logger.info(`   Success: ${speedRes.data.success}`);
        logger.info(`   Total puntos analizados: ${speedRes.data.data?.total || 0}`);
        logger.info(`   Graves: ${speedRes.data.data?.grave || 0}`);
        logger.info(`   Leves: ${speedRes.data.data?.leve || 0}`);
        logger.info(`   Correctos: ${speedRes.data.data?.correcto || 0}`);
        
        if (speedRes.data.data?.violations && speedRes.data.data.violations.length > 0) {
            logger.info(`\n   ✅ VIOLACIONES ENCONTRADAS: ${speedRes.data.data.violations.length}`);
            logger.info('\n   Primeras 3:');
            speedRes.data.data.violations.slice(0, 3).forEach((v, i) => {
                logger.info(`      ${i+1}. ${v.speed} km/h (límite: ${v.speedLimit}) - Exceso: ${v.excess} km/h`);
            });
        } else {
            logger.info('\n   ⚠️  0 VIOLACIONES DEVUELTAS');
        }
        
        // TEST 3: CLAVES OPERACIONALES  
        logger.info('\n' + '='.repeat(80));
        logger.info('🔑 TEST 3: CLAVES OPERACIONALES');
        logger.info('='.repeat(80) + '\n');
        
        const clavesUrl = `${BACKEND_URL}/api/operational-keys/summary?from=2025-10-01&to=2025-10-11`;
        logger.info(`URL: ${clavesUrl}\n`);
        
        const clavesRes = await axios.get(clavesUrl, { headers });
        logger.info(`   Status: ${clavesRes.status}`);
        logger.info(`   Total claves: ${clavesRes.data.totalClaves || 0}`);
        logger.info(`   Duración total: ${clavesRes.data.duracionTotalMinutos || 0} minutos`);
        
        if (clavesRes.data.porTipo && clavesRes.data.porTipo.length > 0) {
            logger.info('\n   ✅ CLAVES POR TIPO:');
            clavesRes.data.porTipo.forEach(t => {
                logger.info(`      Clave ${t.tipo}: ${t.cantidad} (${t.duracionTotalMinutos} min)`);
            });
        } else {
            logger.info('\n   ⚠️  0 CLAVES DEVUELTAS');
        }
        
        logger.info('\n' + '='.repeat(80));
        logger.info('📊 RESUMEN');
        logger.info('='.repeat(80) + '\n');
        
    } catch (error) {
        logger.error('❌ Error:', error.message);
        if (error.response) {
            logger.error('   Status:', error.response.status);
            logger.error('   Data:', JSON.stringify(error.response.data, null, 2));
        }
    }
}

testEndpoints().catch((e) => logger.error(e));

