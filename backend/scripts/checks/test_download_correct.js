const { logger } = require('./scripts/utils/logger');
const http = require('http');
const fs = require('fs');

// Usar el reportId más reciente de la base de datos
const reportId = 'a3a0c946-8ca6-4e5a-9e01-4a60ad45a2b5';

const options = {
  hostname: 'localhost',
  port: 9998,
  path: `/api/reports/webfleet/download/${reportId}`,
  method: 'GET',
  headers: {
    'Authorization': 'Bearer test_token' // Token dummy
  }
};

logger.info('🧪 Probando descarga con reportId correcto...');
logger.info('📄 ReportId:', reportId);
logger.info('🌐 URL:', `http://localhost:9998${options.path}`);

const req = http.request(options, (res) => {
  logger.info(`📡 Status: ${res.statusCode}`);
  logger.info(`📋 Headers:`, JSON.stringify(res.headers, null, 2));
  
  if (res.statusCode === 200) {
    let data = Buffer.alloc(0);
    
    res.on('data', (chunk) => {
      data = Buffer.concat([data, chunk]);
      logger.info(`📥 Recibido chunk: ${chunk.length} bytes`);
    });
    
    res.on('end', () => {
      logger.info(`📊 Tamaño total recibido: ${data.length} bytes`);
      
      // Verificar si es un PDF válido
      const header = data.slice(0, 10).toString();
      logger.info(`🔍 Cabecera: "${header}"`);
      
      if (header.startsWith('%PDF')) {
        logger.info('✅ PDF válido recibido');
        fs.writeFileSync('test_downloaded_correct.pdf', data);
        logger.info('💾 PDF guardado como test_downloaded_correct.pdf');
        
        // Verificar que se puede leer
        try {
          const stats = fs.statSync('test_downloaded_correct.pdf');
          logger.info(`📁 Archivo guardado: ${stats.size} bytes`);
        } catch (e) {
          logger.info('❌ Error verificando archivo:', e.message);
        }
      } else {
        logger.info('❌ No es un PDF válido');
        logger.info('📝 Contenido (primeros 200 chars):', data.toString().substring(0, 200));
      }
    });
  } else {
    let body = '';
    res.on('data', chunk => body += chunk);
    res.on('end', () => {
      logger.info('❌ Error en descarga:');
      logger.info('Status:', res.statusCode);
      logger.info('Body:', body);
    });
  }
});

req.on('error', (e) => {
  logger.error('🚨 Error de conexión:', e.message);
});

req.setTimeout(10000, () => {
  logger.info('⏰ Timeout - cancelando petición');
  req.destroy();
});

logger.info('📤 Enviando petición...');
req.end(); 