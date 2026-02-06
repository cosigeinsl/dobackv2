import compression from 'compression';
import cors from 'cors';
import express, { Request, Response } from 'express';
import { createServer } from 'http';
import { config } from './config/env';
import { prisma } from './lib/prisma';
import { apiLimiter, attackDetector, authLimiter, requestSizeLimiter, securityHeaders, uploadLimiter } from './middleware/security';
import { DatabaseOptimizationService } from './services/DatabaseOptimizationService';
import { realTimeGPSService } from './services/realTimeGPSService';
import { WebSocketService } from './services/WebSocketService';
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

// Rate limiting
app.use('/api/auth/login', authLimiter);
app.use('/api/upload', uploadLimiter);
app.use('/api', apiLimiter);

// Límite de tamaño de request
app.use(requestSizeLimiter('50MB'));

// Parsing
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));

// Logging de requests
app.use((req, res, next) => {
    logger.info('Request recibido', {
        method: req.method,
        url: req.url,
        ip: req.ip,
        userAgent: req.get('User-Agent'),
    });
    next();
});

// Ruta explícita para eliminar todos los datos de un vehículo (evita 404 por orden de rutas en /api)
import { authenticate } from './middleware/auth';
import { requireOrg } from './middleware/requireOrg';
import { deleteAllVehicleData } from './services/VehicleDataDeletionService';

app.post('/api/ingestion/delete-vehicle-all-data', authenticate, requireOrg, async (req: any, res: any) => {
    try {
        const user = req.user;
        const orgId = req.orgId;
        const { vehicleId } = req.body || {};
        const isAdmin = user?.role === 'ADMIN';
        const isManager = user?.role === 'MANAGER';
        const isAllowedEmail = user?.email === 'ahermoso@rugexport.de';
        if (!isAdmin && !(isManager && isAllowedEmail)) {
            return res.status(403).json({ success: false, error: 'No tienes permisos para eliminar datos de vehículos' });
        }
        if (!vehicleId || typeof vehicleId !== 'string') {
            return res.status(400).json({ success: false, error: 'vehicleId es obligatorio' });
        }
        if (!orgId) {
            return res.status(400).json({ success: false, error: 'Organization ID requerido' });
        }
        const result = await deleteAllVehicleData(vehicleId.trim(), orgId);
        if (!result.success) {
            return res.status(400).json({ success: false, error: result.message });
        }
        return res.json({
            success: true,
            message: result.message,
            vehicleName: result.vehicleName,
            vehicleIdentifier: result.vehicleIdentifier,
        });
    } catch (error: any) {
        logger.error('Error eliminando datos del vehículo', error);
        return res.status(500).json({ success: false, error: error?.message || 'Error al eliminar datos del vehículo' });
    }
});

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

// Error handling
app.use((err: any, req: express.Request, res: express.Response, next: express.NextFunction) => {
    logger.error('Error no manejado', { error: err.message, stack: err.stack });
    res.status(500).json({ error: 'Error interno del servidor' });
});

// 404 handler
app.use('*', (req, res) => {
    res.status(404).json({ error: 'Endpoint no encontrado' });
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