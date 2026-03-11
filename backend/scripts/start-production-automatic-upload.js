const { spawn } = require('child_process');
const { logger } = require('./utils/logger');
const path = require('path');
logger.info('🚀 Iniciando servicio automático de subida de datos en producción...');

// Configurar variables de entorno
process.env.NODE_ENV = 'production';

// Iniciar el servicio automático
const serviceProcess = spawn('npx', ['ts-node', 'scripts/start-automatic-upload.ts'], {
    cwd: process.cwd(),
    stdio: 'inherit',
    env: {
        ...process.env,
        NODE_ENV: 'production'
    }
});

// Manejar señales del sistema
process.on('SIGINT', () => {
    logger.info('\n🛑 Recibida señal SIGINT, deteniendo servicio...');
    serviceProcess.kill('SIGINT');
    process.exit(0);
});

process.on('SIGTERM', () => {
    logger.info('\n🛑 Recibida señal SIGTERM, deteniendo servicio...');
    serviceProcess.kill('SIGTERM');
    process.exit(0);
});

// Manejar errores del proceso hijo
serviceProcess.on('error', (error) => {
    logger.error('❌ Error en el proceso del servicio:', error);
    process.exit(1);
});

serviceProcess.on('exit', (code, signal) => {
    if (code !== 0) {
        logger.error(`❌ El servicio terminó con código ${code} y señal ${signal}`);
        process.exit(1);
    } else {
        logger.info('✅ Servicio terminado exitosamente');
        process.exit(0);
    }
});

logger.info('✅ Servicio automático iniciado en modo producción');
logger.info('📊 Monitoreando archivos en:', path.join(process.cwd(), 'data', 'datosDoback'));
logger.info('🛑 Presiona Ctrl+C para detener el servicio');