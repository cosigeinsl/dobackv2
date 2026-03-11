// Script para probar los endpoints de ranking
const http = require('http');
const { logger } = require('../utils/logger');

const testEndpoint = (path, description) => {
    return new Promise((resolve) => {
        const options = {
            hostname: 'localhost',
            port: 9998,
            path: path,
            method: 'GET'
        };

        const req = http.request(options, (res) => {
            let data = '';
            res.on('data', (chunk) => {
                data += chunk;
            });
            res.on('end', () => {
                try {
                    const json = JSON.parse(data);
                    logger.info(`\n✅ ${description}`);
                    logger.info(`Status: ${res.statusCode}`);
                    logger.info(`Data:`, JSON.stringify(json, null, 2));
                    resolve({ success: true, data: json });
                } catch (e) {
                    logger.info(`\n❌ ${description}`);
                    logger.info(`Status: ${res.statusCode}`);
                    logger.info(`Error parsing JSON:`, data);
                    resolve({ success: false, error: data });
                }
            });
        });

        req.on('error', (err) => {
            logger.info(`\n❌ ${description}`);
            logger.info(`Connection error:`, err.message);
            resolve({ success: false, error: err.message });
        });

        req.setTimeout(5000, () => {
            logger.info(`\n❌ ${description}`);
            logger.info(`Timeout`);
            req.destroy();
            resolve({ success: false, error: 'Timeout' });
        });

        req.end();
    });
};

async function testRankings() {
    logger.info('🧪 Probando endpoints de ranking...\n');

    // Probar endpoints de ranking
    await testEndpoint('/api/hotspots/ranking?organizationId=default-org&limit=3', 'Puntos Negros - Ranking');
    await testEndpoint('/api/speed/critical-zones?organizationId=default-org&limit=3', 'Velocidad - Zonas Críticas');
    await testEndpoint('/api/sessions/ranking?organizationId=default-org&limit=3', 'Sesiones - Ranking');
    
    logger.info('\n🏁 Pruebas completadas');
}

testRankings().catch((err) => logger.error(err));





