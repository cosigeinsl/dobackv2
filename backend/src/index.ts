import { createServer } from 'http';
import { app } from './config/server';
import { initializeCronJobs } from './cron';
import { redisService } from './services/redisService';
import { WebSocketService } from './services/WebSocketService';
import { logger } from './utils/logger';
import { AlertWebSocket } from './websocket/alertWebSocket';

// ✅ Inicializar worker de reportes BullMQ; si Redis conecta antes, se aplica noeviction y se evita el aviso de BullMQ
try {
    redisService
        .connect()
        .then(() => import('./workers/reportWorker'))
        .catch(() => import('./workers/reportWorker')) // Si Redis no está, cargar worker igual (intentará conectar)
        .then(() => logger.debug('✅ Report worker iniciado y listo para procesar trabajos'))
        .catch((error) => {
            logger.debug('⚠️ No se pudo iniciar report worker (Redis puede no estar disponible)', {
                error: error?.message ?? String(error)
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

    // Avisar si Redis no está corriendo (tras dar tiempo a la conexión inicial)
    setTimeout(() => {
        if (!redisService.isConnected()) {
            logger.warn(
                '⚠️ Redis NO está corriendo - caché y colas deshabilitados. Para habilitar: iniciar Redis en localhost:6379 (ej. docker-compose -f frontend/frontend/docker-compose.redis.yml up -d).'
            );
        }
    }, 3500);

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

