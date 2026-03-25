const { logger } = require('./scripts/utils/logger');

logger.info('Iniciando servidor de prueba...');
logger.info('Presiona Ctrl+C para detener el servidor');
logger.info('---------------------------------------------');

// Ejecutar el servidor
require('./test-server.js'); 