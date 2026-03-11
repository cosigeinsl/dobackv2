// Test simple del endpoint de KPIs
const http = require('http');
const { logger } = require('../utils/logger');

const options = {
    hostname: 'localhost',
    port: 9998,
    path: '/api/kpis/summary',
    method: 'GET',
    headers: {
        'Content-Type': 'application/json'
    }
};

logger.info('\n🔍 Consultando endpoint: http://localhost:9998/api/kpis/summary\n');

const req = http.request(options, (res) => {
    let data = '';

    res.on('data', (chunk) => {
        data += chunk;
    });

    res.on('end', () => {
        logger.info(`Status: ${res.statusCode}\n`);
        
        try {
            const json = JSON.parse(data);
            logger.info('📊 RESPUESTA DEL BACKEND:\n');
            logger.info(JSON.stringify(json, null, 2));
        } catch (error) {
            logger.info('Raw response:', data);
        }
    });
});

req.on('error', (error) => {
    logger.error('❌ Error:', error.message);
    logger.info('\n⚠️  El backend NO está corriendo en puerto 9998');
    logger.info('   Ejecuta: .\\iniciar.ps1\n');
});

req.end();

