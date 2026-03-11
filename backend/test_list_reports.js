const { logger } = require('./scripts/utils/logger');
const http = require('http');
// Simular una petición para listar reportes
const options = {
  hostname: 'localhost',
  port: 9998,
  path: '/api/reports/webfleet',
  method: 'GET',
  headers: {
    'Authorization': 'Bearer dummy_token' // Token dummy para prueba
  }
};

logger.info('🧪 Listando reportes Webfleet...');

const req = http.request(options, (res) => {
  logger.info(`📡 Status: ${res.statusCode}`);
  logger.info(`📋 Headers:`, res.headers);
  
  let body = '';
  res.on('data', chunk => body += chunk);
  res.on('end', () => {
    try {
      if (res.statusCode === 200) {
        const reports = JSON.parse(body);
        logger.info('✅ Reportes encontrados:');
        logger.info(JSON.stringify(reports, null, 2));
        
        if (reports.length > 0) {
          const latestReport = reports[0];
          logger.info('📄 Reporte más reciente:', latestReport);
          logger.info('🆔 ID para descarga:', latestReport.id);
        }
      } else {
        logger.info('❌ Error:', body);
      }
    } catch (e) {
      logger.info('📝 Respuesta no JSON:', body);
    }
  });
});

req.on('error', (e) => {
  logger.error('🚨 Error de conexión:', e.message);
});

req.end(); 