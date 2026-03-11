const { logger } = require('./scripts/utils/logger');
const http = require('http');
const fs = require('fs');

// Simular una petición de descarga directa
const options = {
  hostname: 'localhost',
  port: 9998,
  path: '/api/reports/webfleet/download/webfleet-style-report-1752765827620.pdf',
  method: 'GET',
  headers: {
    'Authorization': 'Bearer dummy_token' // Token dummy para prueba
  }
};

logger.info('🧪 Probando descarga directa del PDF...');
logger.info('📄 Archivo objetivo: webfleet-style-report-1752765827620.pdf');

const req = http.request(options, (res) => {
  logger.info(`📡 Status: ${res.statusCode}`);
  logger.info(`📋 Headers:`, res.headers);
  
  if (res.statusCode === 200) {
    let data = Buffer.alloc(0);
    
    res.on('data', (chunk) => {
      data = Buffer.concat([data, chunk]);
    });
    
    res.on('end', () => {
      logger.info(`📊 Tamaño recibido: ${data.length} bytes`);
      logger.info(`🔍 Primeros 10 bytes: ${data.slice(0, 10).toString()}`);
      
      // Verificar si es un PDF válido
      if (data.slice(0, 4).toString() === '%PDF') {
        logger.info('✅ PDF válido recibido');
        fs.writeFileSync('test_downloaded.pdf', data);
        logger.info('💾 PDF guardado como test_downloaded.pdf');
      } else {
        logger.info('❌ No es un PDF válido');
        logger.info('📝 Contenido:', data.toString().substring(0, 200));
      }
    });
  } else {
    let body = '';
    res.on('data', chunk => body += chunk);
    res.on('end', () => {
      logger.info('❌ Error en descarga:', body);
    });
  }
});

req.on('error', (e) => {
  logger.error('🚨 Error de conexión:', e.message);
});

req.end(); 