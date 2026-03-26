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
} catch (error: unknown) {
    logger.debug('⚠️ Error importando report worker', { error: error instanceof Error ? error.message : String(error) });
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

// Shutdown graceful (SIGTERM/SIGINT): cerrar servidor HTTP y Redis antes de salir
function gracefulShutdown(signal: string) {
    logger.info(`Recibida señal ${signal}; cerrando servidor y conexiones...`);
    server.close(() => {
        redisService.disconnect()
            .then(() => {
                logger.info('Cierre graceful completado');
                process.exit(0);
            })
            .catch((err) => {
                logger.error('Error cerrando Redis en shutdown', { error: err?.message });
                process.exit(1);
            });
    });
    setTimeout(() => {
        logger.warn('Shutdown forzado tras timeout');
        process.exit(1);
    }, 15000);
}
process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.on('SIGINT', () => gracefulShutdown('SIGINT'));

