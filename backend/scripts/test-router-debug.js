const express = require('express');
const { logger } = require('./utils/logger');

logger.info('🔍 DIAGNÓSTICO DEL ROUTER\n');

// Simular el problema
const app = express();

// Middleware básico
app.use(express.json());

// Crear un router simple
const router = express.Router();

// Intentar usar middleware en el router
try {
    logger.info('1. Probando router.use() con middleware válido...');
    router.use((req, res, next) => {
        logger.info('Middleware ejecutado');
        next();
    });
    logger.info('✅ router.use() con middleware válido funciona\n');
} catch (error) {
    logger.info('❌ Error con middleware válido:', error.message);
}

// Intentar usar middleware inválido
try {
    logger.info('2. Probando router.use() con middleware inválido...');
    router.use(null);
    logger.info('❌ No debería llegar aquí');
} catch (error) {
    logger.info('✅ Error capturado correctamente:', error.message);
}

// Intentar usar middleware undefined
try {
    logger.info('3. Probando router.use() con middleware undefined...');
    router.use(undefined);
    logger.info('❌ No debería llegar aquí');
} catch (error) {
    logger.info('✅ Error capturado correctamente:', error.message);
}

logger.info('\n🎯 CONCLUSIÓN:');
logger.info('El problema está en que se está pasando un middleware inválido a router.use()');
logger.info('Posiblemente el controlador no está inicializado correctamente'); 