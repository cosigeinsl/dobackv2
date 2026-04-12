import { createServer } from 'http';
import { app } from './config/server';
import { initializeCronJobs, stopAllCronJobs } from './cron';
import { installGlobalErrorHandlers } from './middleware/errorHandler';
import { initDailyProcessingService, stopDailyProcessingService } from './scripts/init-daily-processing';
import { redisService } from './services/redisService';
import { WebSocketService } from './services/WebSocketService';
import { commandCenterService } from './services/CommandCenterService';
import { sessionBufferService } from './services/realtime/SessionBufferService';
import { redisPubSub } from './services/RedisPubSubService';
import { logger } from './utils/logger';

// Catch unhandled rejections and uncaught exceptions globally (Express 4 doesn't)
installGlobalErrorHandlers();
import { AlertWebSocket } from './websocket/alertWebSocket';
import { CommandCenterWebSocket } from './websocket/commandCenterWebSocket';
import { VehicleWebSocket } from './websocket/vehicleWebSocket';
import { PuppeteerMapService } from './services/puppeteerMapService';

// ✅ Inicializar worker de reportes BullMQ; si Redis conecta antes, se aplica noeviction y se evita el aviso de BullMQ
// Las referencias se guardan en módulo-scope para poder cerrarlos en gracefulShutdown
let reportWorkerRef: { close(): Promise<void> } | null = null;
let fleetmindWorkerRef: { close(): Promise<void> } | null = null;

try {
    redisService
        .connect()
        .then(() => import('./workers/reportWorker'))
        .catch(() => import('./workers/reportWorker'))
        .then((mod) => { reportWorkerRef = mod.reportWorker; return mod; })
        .then(() => import('./workers/fleetmindIndexingWorker').catch(() => { logger.debug('FleetMind worker: skipped (Redis or config unavailable)'); return null; }))
        .then((mod) => { if (mod) fleetmindWorkerRef = mod.fleetmindIndexingWorker; })
        .then(() => logger.debug('✅ Workers iniciados (report + fleetmind)'))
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

// Inicializar WebSockets (noServer: true — el router de upgrade central los conecta)
const wsService = new WebSocketService();
AlertWebSocket.init();
CommandCenterWebSocket.init();
VehicleWebSocket.init();

// Router central de upgrade — necesario cuando hay múltiples WSS en el mismo server
// (ws v8+ llama abortHandshake(400) si el path no coincide, matando la conexión
// antes de que otros WSS puedan procesarla)
server.on('upgrade', (request, socket, head) => {
    const { pathname } = new URL(request.url ?? '/', `http://${request.headers.host}`);

    switch (pathname) {
        case '/ws':
            wsService.handleUpgrade(request, socket, head);
            break;
        case '/ws/alerts':
            AlertWebSocket.handleUpgrade(request, socket, head);
            break;
        case '/ws/command-center':
            CommandCenterWebSocket.handleUpgrade(request, socket, head);
            break;
        case '/ws/vehicle':
            VehicleWebSocket.handleUpgrade(request, socket, head);
            break;
        default:
            socket.destroy();
    }
});

// Iniciar servidor
const PORT = parseInt(process.env.PORT || '9998');
const HOST = process.env.HOST || '0.0.0.0';
server.listen(PORT, HOST, async () => {
    logger.info(`🚀 Servidor iniciado en ${HOST}:${PORT}`);
    initializeCronJobs();

    // LEGACY: DailyProcessingService está hardcodeado a la org "CMadrid" y a
    // un path del filesystem fijo (`backend/data/datosDoback/CMadrid`). Usa
    // IndependentDataProcessor (legacy), no UnifiedFileProcessorV2. Si la org
    // o el path no existen, sale silenciosamente con un warn. Wire-up
    // intencional para activar el sistema existente sin reescribir; el cron
    // moderno (cron/index.ts cada 6h) ya cubre la ingesta general.
    // TODO(pipeline-audit): hacerlo multi-tenant o eliminar a favor de cron general.
    initDailyProcessingService().catch((err) => {
        logger.warn('DailyProcessingService no se pudo iniciar (legacy, no bloqueante)', {
            error: err instanceof Error ? err.message : String(err)
        });
    });

    // Start Command Center (GPS pipeline + Redis subscriptions)
    commandCenterService.start().catch((err) => {
        logger.error('Error iniciando Command Center', {
            error: err instanceof Error ? err.message : String(err)
        });
    });

    // Start SessionBuffer (persistence para telemetry WebSocket)
    sessionBufferService.start();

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

// Unhandled rejections: log but don't crash unless they spike (>5 in 60s)
const rejectionTimestamps: number[] = [];
const REJECTION_THRESHOLD = 5;
const REJECTION_WINDOW_MS = 60_000;

process.on('unhandledRejection', (error) => {
    logger.error('Promesa rechazada no manejada:', error);

    const now = Date.now();
    rejectionTimestamps.push(now);
    // Purge entries older than the window
    while (rejectionTimestamps.length > 0 && rejectionTimestamps[0] < now - REJECTION_WINDOW_MS) {
        rejectionTimestamps.shift();
    }

    if (rejectionTimestamps.length >= REJECTION_THRESHOLD) {
        logger.error(
            `${REJECTION_THRESHOLD}+ unhandled rejections en ${REJECTION_WINDOW_MS / 1000}s — terminando proceso`
        );
        process.exit(1);
    }
});

// Shutdown graceful (SIGTERM/SIGINT): cerrar servidor HTTP y Redis antes de salir
async function gracefulShutdown(signal: string) {
    logger.info(`Recibida señal ${signal}; cerrando servidor y conexiones...`);

    // 1. Stop accepting new WS connections (todos los servidores WS)
    CommandCenterWebSocket.shutdown();
    AlertWebSocket.close(); // Cierra /ws/alerts y desconecta clientes de alertas
    VehicleWebSocket.shutdown(); // Cierra /ws/vehicle
    wsService.close();      // Cierra /ws (base) y limpia el ping interval

    // 2. Stop cron jobs so no new work is scheduled
    stopAllCronJobs();
    await stopDailyProcessingService().catch((err) => {
        logger.warn('Error deteniendo DailyProcessingService (no bloqueante)', {
            error: err instanceof Error ? err.message : String(err)
        });
    });

    // 3. Close BullMQ workers so in-flight jobs finish and queues drain
    await Promise.all([
        reportWorkerRef?.close() ?? Promise.resolve(),
        fleetmindWorkerRef?.close() ?? Promise.resolve(),
    ]);

    // 4. Stop command center pipeline
    await commandCenterService.stop();

    // 5. Stop session buffer
    sessionBufferService.stop();

    // 5. Close HTTP server (stops new requests)
    server.close(async () => {
        try {
            await PuppeteerMapService.closeBrowser();
            await redisPubSub.shutdown();
            await redisService.disconnect();
            logger.info('Cierre graceful completado');
            process.exit(0);
        } catch (err) {
            logger.error('Error en shutdown', {
                error: err instanceof Error ? err.message : String(err)
            });
            process.exit(1);
        }
    });

    setTimeout(() => {
        logger.warn('Shutdown forzado tras timeout');
        process.exit(1);
    }, 15000);
}
process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.on('SIGINT', () => gracefulShutdown('SIGINT'));

