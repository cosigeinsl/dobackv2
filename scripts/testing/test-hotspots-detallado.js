/**
 * TEST DETALLADO DE /api/hotspots/critical-points
 * Verificar estructura exacta de la respuesta
 */

const http = require('http');
const { logger } = require('../utils/logger');

function makeRequest(path) {
    return new Promise((resolve, reject) => {
        const options = {
            hostname: 'localhost',
            port: 9998,
            path: path,
            method: 'GET',
            headers: {
                'Content-Type': 'application/json'
            }
        };

        const req = http.request(options, (res) => {
            let data = '';
            res.on('data', (chunk) => { data += chunk; });
            res.on('end', () => {
                try {
                    resolve({ statusCode: res.statusCode, data: JSON.parse(data) });
                } catch (e) {
                    resolve({ statusCode: res.statusCode, data: data });
                }
            });
        });

        req.on('error', reject);
        req.end();
    });
}

async function testHotspots() {
    logger.info('\n' + '='.repeat(80));
    logger.info('🔍 TEST DETALLADO DE /api/hotspots/critical-points');
    logger.info('='.repeat(80) + '\n');

    try {
        const orgId = 'a5dfb0b4-c608-4a9e-b47b-d57a2e4d8c26';
        const path = `/api/hotspots/critical-points?organizationId=${orgId}&severity=all`;

        logger.info(`📍 Llamando a: ${path}\n`);

        const result = await makeRequest(path);

        logger.info(`✅ Status: ${result.statusCode}\n`);

        if (result.data.success) {
            const { clusters, totalEvents, totalClusters, eventosDetectados } = result.data.data;

            logger.info(`📊 RESPUESTA:\n`);
            logger.info(`   Total clusters: ${totalClusters}`);
            logger.info(`   Total eventos: ${totalEvents}`);

            if (eventosDetectados) {
                logger.info(`\n   📊 eventosDetectados:`);
                logger.info(`      total: ${eventosDetectados.total}`);
                logger.info(`      por_tipo:`, JSON.stringify(eventosDetectados.por_tipo, null, 2));
                logger.info(`      por_severidad:`, JSON.stringify(eventosDetectados.por_severidad, null, 2));
            }

            logger.info(`\n   🗺️  CLUSTERS (${clusters.length}):\n`);
            
            if (clusters.length === 0) {
                logger.info(`   ❌ NO HAY CLUSTERS - El mapa estará vacío\n`);
                logger.info(`   Causas posibles:`);
                logger.info(`      1. eventDetector no devuelve eventos con lat/lng`);
                logger.info(`      2. Clustering filtra todos los eventos`);
                logger.info(`      3. No hay eventos en las sesiones`);
            } else {
                clusters.slice(0, 3).forEach((cluster, i) => {
                    logger.info(`   Cluster #${i + 1}:`);
                    logger.info(`      id: ${cluster.id}`);
                    logger.info(`      lat: ${cluster.lat}`);
                    logger.info(`      lng: ${cluster.lng}`);
                    logger.info(`      location: ${cluster.location}`);
                    logger.info(`      frequency: ${cluster.frequency}`);
                    logger.info(`      dominantSeverity: ${cluster.dominantSeverity}`);
                    logger.info(`      severity_counts:`, cluster.severity_counts);
                    logger.info(`      events: ${cluster.events?.length || 0} eventos`);
                    
                    if (cluster.events && cluster.events.length > 0) {
                        logger.info(`      Ejemplo evento:`, {
                            lat: cluster.events[0].lat,
                            lng: cluster.events[0].lng,
                            eventType: cluster.events[0].eventType,
                            severity: cluster.events[0].severity,
                            si: cluster.events[0].si
                        });
                    }
                    logger.info('');
                });
            }

            // Verificar si los clusters tienen lat/lng válidos
            const clustersConCoordenadas = clusters.filter(c => c.lat && c.lng);
            logger.info(`   ✅ Clusters con lat/lng: ${clustersConCoordenadas.length} de ${clusters.length}`);
            
            if (clustersConCoordenadas.length === 0) {
                logger.info(`   ❌ NINGÚN CLUSTER TIENE LAT/LNG - Por eso el mapa está vacío`);
            }

        } else {
            logger.info(`   ❌ Error en respuesta:`, result.data);
        }

    } catch (error) {
        logger.error('\n❌ ERROR:', error.message);
    }

    logger.info('\n' + '='.repeat(80));
    logger.info('✅ TEST COMPLETADO');
    logger.info('='.repeat(80) + '\n');
}

testHotspots();

