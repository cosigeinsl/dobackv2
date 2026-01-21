import { createServer } from 'http';
import { app } from './config/server';
import { initializeCronJobs } from './cron';
import { WebSocketService } from './services/WebSocketService';
import { logger } from './utils/logger';
import { AlertWebSocket } from './websocket/alertWebSocket';
import { AutomaticDataUploadService } from './services/AutomaticDataUploadService';

// ✅ Inicializar worker de reportes BullMQ
try {
    import('./workers/reportWorker').then(() => {
        // ✅ Reducir log - solo en modo debug
        logger.debug('✅ Report worker iniciado y listo para procesar trabajos');
    }).catch((error) => {
        // ✅ Solo loggear si realmente hay un error crítico
        logger.debug('⚠️ No se pudo iniciar report worker (Redis puede no estar disponible)', {
            error: error.message
        });
    });
} catch (error: any) {
    logger.debug('⚠️ Error importando report worker', { error: error.message });
}
// Reload trigger - corrección de cálculos de sesiones duplicadas
// eslint-disable-next-line @typescript-eslint/ban-ts-comment
// @ts-ignore dependencias internas

// Importar el emparejador mejorado de sesiones
import { spawn } from 'child_process';
import { join } from 'path';

// Función para ejecutar el emparejador de sesiones
async function runSessionMatcher() {
    try {
        logger.info('🔄 Iniciando emparejador de sesiones mejorado...');

        // Ruta al script del emparejador
        const sessionMatcherPath = join(__dirname, '..', 'agrupar_sesiones.py');

        // Ejecutar el emparejador como proceso separado
        const sessionMatcher = spawn(
            'python',
            [
                sessionMatcherPath,
                '--base-path',
                'data/datosDoback/CMadrid',
                '--gps-offset',
                '2',
                '--tolerance',
                '30'
            ],
            {
                cwd: join(__dirname, '..'),
                stdio: ['pipe', 'pipe', 'pipe']
            }
        );

        // Capturar salida
        sessionMatcher.stdout.on('data', (data) => {
            logger.info(`📋 Emparejador: ${data.toString().trim()}`);
        });

        sessionMatcher.stderr.on('data', (data) => {
            logger.warn(`⚠️ Emparejador: ${data.toString().trim()}`);
        });

        // Manejar finalización
        sessionMatcher.on('close', (code) => {
            if (code === 0) {
                logger.info('✅ Emparejador de sesiones completado exitosamente');
            } else {
                logger.error(`❌ Emparejador de sesiones falló con código: ${code}`);
            }
        });

        sessionMatcher.on('error', (error) => {
            logger.error(`❌ Error ejecutando emparejador: ${error.message}`);
        });
    } catch (error) {
        logger.error(`❌ Error iniciando emparejador: ${error}`);
    }
}

// Crear servidor HTTP
const server = createServer(app);

// Inicializar WebSocket
const wsService = new WebSocketService(server);
AlertWebSocket.init(server);

// Iniciar servidor
const PORT = parseInt(process.env.PORT || '9998');
const HOST = process.env.HOST || '0.0.0.0';
server.listen(PORT, HOST, async () => {
    // ✅ Reducir logs de inicio - solo información esencial
    logger.info(`🚀 Servidor iniciado en ${HOST}:${PORT}`);
    // Iniciar cron jobs (ingesta automática, verificaciones, etc.)
    initializeCronJobs();

    // ✅ INGESTA MANUAL: El usuario iniciará la ingesta manualmente cuando lo desee
    // Para iniciar la ingesta, usar: POST /api/ingestion/start-watcher
    // No se inicia automáticamente al arrancar el servidor

    // ⚠️ DEPRECADO: AutomaticDataUploadService
    // Mantener comentado por compatibilidad temporal
    // const automaticUploadService = new AutomaticDataUploadService();
    // automaticUploadService.start().catch((error) => {
    //     logger.error('Error iniciando servicio automático de subida:', error);
    // });

    // Ejecutar emparejador de sesiones al iniciar
    // await runSessionMatcher();

    // Procesador de reportes deshabilitado temporalmente
    // processPendingReports().catch((e) => logger.error('Error procesando reportes', e));
});

// Manejar errores no capturados
process.on('uncaughtException', (error) => {
    logger.error('Error no capturado:', error);
    process.exit(1);
});

process.on('unhandledRejection', (error) => {
    logger.error('Promesa rechazada no manejada:', error);
    process.exit(1);
});

