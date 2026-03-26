import compression from 'compression';
import cors from 'cors';
import express, { Request, Response } from 'express';
import { createServer } from 'http';
import { config } from './config/env';
import { prisma } from './lib/prisma';
import { apiLimiter, attackDetector, authLimiter, requestSizeLimiter, securityHeaders } from './middleware/security';
import { DatabaseOptimizationService } from './services/DatabaseOptimizationService';
import { WebSocketService } from './services/WebSocketService';
import { sendError } from './utils/apiResponse';
import { logger } from './utils/logger';

const app = express();
const server = createServer(app);
const webSocketService = new WebSocketService(server);

// ℹ️ Passport se configura en server.ts ANTES de importar rutas

// Middleware de seguridad
app.use(securityHeaders);
app.use(attackDetector);

// Compresión
app.use(compression({
    level: 6,
    threshold: 1024,
    filter: (req: Request, res: Response) => {
        if (req.headers['x-no-compression']) {
            return false;
        }
        return compression.filter(req, res);
    },
}));

// CORS
app.use(cors(config.cors));

// Rate limiting (M6-2: login y register bajo el mismo límite)
app.use('/api/auth', authLimiter);
app.use('/api', apiLimiter);

// Límite de tamaño de request
app.use(requestSizeLimiter('50MB'));

// Parsing
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));

// Rutas
import routes from './routes';
app.use('/api', routes);

// Health check
app.get('/health', (req, res) => {
    res.json({
        status: 'OK',
        timestamp: new Date().toISOString(),
        message: 'Backend funcionando correctamente'
    });
});

// Error handling (unificado: formato api-response con requestId/path/method; logging por severidad)
app.use((err: { statusCode?: number; status?: number; code?: string; name?: string; message?: string; details?: unknown; stack?: string }, req: express.Request, res: express.Response, _next: express.NextFunction) => {
    if (res.headersSent) return;
    const statusCode = err?.statusCode ?? err?.status ?? 500;
    const code = err?.code ?? err?.name ?? 'INTERNAL_ERROR';
    const message = statusCode >= 500 && process.env.NODE_ENV === 'production'
        ? 'Error interno del servidor'
        : (err?.message || 'Error interno del servidor');
    const requestId = req.requestId ?? (req.headers['x-request-id'] as string) ?? undefined;
    const context = { requestId, path: req.path, method: req.method, details: err?.details as import('./utils/apiResponse').ErrorDetail[] | undefined };
    if (statusCode >= 500) {
        logger.error('Error no manejado', { error: err?.message, stack: err?.stack, path: req.path, method: req.method, requestId });
    } else {
        logger.warn('Error cliente', { error: err?.message, code, statusCode, path: req.path, requestId });
    }
    sendError(res, message, statusCode, code, context);
});

// 404 handler (formato estándar con requestId/path/method)
app.use('*', (req, res) => {
    const requestId = req.requestId ?? (req.headers['x-request-id'] as string) ?? undefined;
    sendError(res, 'Endpoint no encontrado', 404, 'NOT_FOUND', { requestId, path: req.path, method: req.method });
});

// ❌ DESACTIVADO: Servicio GPS en tiempo real para Bomberos Madrid
// Este servicio no se utiliza según las reglas del proyecto (Emergencias NO es módulo)
// app.use((req, res, next) => {
//     // Inicializar el servicio GPS si no está activo
//     if (!realTimeGPSService.isMonitoring()) {
//         logger.info('🚒 Iniciando servicio GPS en tiempo real para Bomberos Madrid');
//         realTimeGPSService.startMonitoring();
//     }
//     next();
// });

// Nota: Servicios de geocercas inicializados en config/server.ts antes de cargar rutas

// Inicializar servicio de optimización de base de datos
let dbOptimizationService: DatabaseOptimizationService;
try {
    dbOptimizationService = new DatabaseOptimizationService(prisma, {
        enableIndexing: true,
        enableQueryCaching: true,
        maxQueryTime: 3000,
        enableQueryLogging: true
    });
    logger.info('✅ Servicio de optimización de base de datos inicializado');
} catch (error) {
    logger.error('❌ Error inicializando servicio de optimización de base de datos:', error);
}

// ✅ La conexión de Prisma se maneja en server.ts para asegurar que se conecte antes de iniciar el servidor

// Exportar app, server, prisma y webSocketService
export { app, prisma, server, webSocketService };
export default app;