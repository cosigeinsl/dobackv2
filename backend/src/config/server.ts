import cors from 'cors';
import express from 'express';
import compression from 'compression';
import passport from 'passport';
import { prisma } from '../lib/prisma';
import { AppError } from '../middleware/error';
import { logger } from '../utils/logger';
import { config } from './env';
import { configurePassport } from './passport';
// ⚠️ IMPORT DINÁMICO: geofenceServices se importa dinámicamente para evitar dependencia circular
// No importar aquí, se importará dinámicamente en el IIFE

const app = express();

// ✅ FIX: Configurar trust proxy para Apache2 reverse proxy
// Esto permite que express-rate-limit funcione correctamente con X-Forwarded-For
app.set('trust proxy', true);

// 🆕 CONFIGURAR PASSPORT ANTES DE IMPORTAR RUTAS
configurePassport();
app.use(passport.initialize());

// ⚡ IMPORTANTE: Inicializar servicios de geocercas ANTES de importar rutas
// Usar IIFE async para manejar la inicialización asíncrona con import dinámico
// No esperar para no bloquear el inicio del servidor
(async () => {
    try {
        console.log('[SERVER] Iniciando inicialización de geocercas...');
        logger.info('[SERVER] Iniciando inicialización de geocercas...');
        
        // Importar dinámicamente para evitar dependencia circular
        const { initializeGeofenceServices } = await import('./geofenceServices');
        console.log('[SERVER] Módulo geofenceServices importado correctamente');
        
        const result = await initializeGeofenceServices(prisma);
        if (result) {
            console.log('[SERVER] ✅ Servicios de geocercas inicializados correctamente');
            logger.info('✅ Servicios de geocercas inicializados correctamente');
        } else {
            console.log('[SERVER] ⚠️ Servicios de geocercas no se pudieron inicializar');
            logger.warn('⚠️ Servicios de geocercas no se pudieron inicializar (continuando sin ellos)');
        }
    } catch (error: any) {
        console.error('[SERVER] ❌ ERROR CAPTURADO EN IIFE:', error);
        console.error('[SERVER] Mensaje:', error?.message);
        console.error('[SERVER] Stack:', error?.stack);
        console.error('[SERVER] Tipo:', typeof error);
        console.error('[SERVER] String:', String(error));
        console.error('[SERVER] JSON:', JSON.stringify(error, Object.getOwnPropertyNames(error)));
        
        // Logging detallado con logger
        logger.error('❌ Error inicializando servicios de geocercas');
        logger.error(`   Tipo: ${typeof error}`);
        logger.error(`   Mensaje: ${error?.message || '(sin mensaje)'}`);
        logger.error(`   Nombre: ${error?.name || '(sin nombre)'}`);
        logger.error(`   String: ${String(error)}`);
        if (error?.stack) {
            const stackLines = error.stack.split('\n');
            stackLines.slice(0, 20).forEach((line: string) => {
                logger.error(`   ${line}`);
            });
        } else {
            logger.error('   (sin stack trace)');
        }
        if (error?.code) logger.error(`   Código: ${error.code}`);
        if (error?.errno) logger.error(`   Errno: ${error.errno}`);
        if (error?.syscall) logger.error(`   Syscall: ${error.syscall}`);
        if (error?.path) logger.error(`   Path: ${error.path}`);
        
        logger.warn('⚠️ Continuando sin servicios de geocercas para permitir inicio del servidor');
    }
})().catch((error: any) => {
    console.error('[SERVER] ❌ ERROR NO CAPTURADO EN IIFE:', error);
    logger.error('❌ Error no capturado en inicialización de geocercas:', error);
});

// Importar rutas DESPUÉS de inicializar servicios
import routes from '../routes';

// Configuración de CORS (DEBE IR PRIMERO)
app.use(cors(config.cors));

// ✅ OPTIMIZACIÓN: Compresión gzip para responses >1KB (60-80% reducción payload)
app.use(compression({
    filter: (req, res) => {
        // No comprimir si el cliente lo solicita explícitamente
        if (req.headers['x-no-compression']) {
            return false;
        }
        // Usar filtro por defecto de compression
        return compression.filter(req, res);
    },
    threshold: 1024, // Solo comprimir responses >1KB
    level: 6 // Balance entre velocidad y ratio de compresión
}));

// Configuración de body-parser
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Configuración de timeouts
app.use((req, res, next) => {
    req.setTimeout(config.server.timeout);
    res.setTimeout(config.server.timeout);
    next();
});

// Logging middleware
app.use((req, res, next) => {
    const start = Date.now();
    const requestId = Math.random().toString(36).substring(7);

    req.headers['x-request-id'] = requestId;

    // Log al inicio de la solicitud
    logger.debug(`Iniciando solicitud ${req.method} ${req.url}`, {
        requestId,
        method: req.method,
        url: req.url,
        ip: req.ip,
        userAgent: req.get('user-agent'),
        body: req.body,
        query: req.query
    });

    res.on('finish', () => {
        const duration = Date.now() - start;
        logger.info(`${req.method} ${req.url}`, {
            requestId,
            method: req.method,
            url: req.url,
            ip: req.ip,
            userAgent: req.get('user-agent'),
            duration,
            status: res.statusCode,
            responseBody: res.locals.responseBody
        });
    });
    next();
});

// Rutas de la API
app.use('/api', routes);

// Health check endpoints (disponible en ambas rutas)
const healthCheck = (req: express.Request, res: express.Response) => {
    res.status(200).json({ status: 'ok', timestamp: new Date().toISOString() });
};

app.get('/health', healthCheck);
app.get('/api/health', healthCheck);

// Error handling middleware
app.use((err: Error, req: express.Request, res: express.Response, next: express.NextFunction) => {
    const requestId = req.headers['x-request-id'] || 'unknown';

    // Log detallado del error
    logger.error('Error en la aplicación', {
        requestId,
        error: err.message,
        stack: err.stack,
        method: req.method,
        url: req.url,
        body: req.body,
        query: req.query,
        params: req.params,
        headers: req.headers,
        duration: Date.now() - (req as any).startTime
    });

    // Manejar errores de parsing JSON
    if (err instanceof SyntaxError && 'body' in err) {
        return res.status(400).json({
            success: false,
            error: 'Error en el formato JSON',
            details: 'El cuerpo de la solicitud debe ser un objeto JSON válido',
            requestId
        });
    }

    // Manejar errores específicos
    if (err instanceof AppError) {
        return res.status(err.statusCode).json({
            success: false,
            error: err.message,
            requestId
        });
    }

    // Manejar errores de validación
    if (err.name === 'ValidationError') {
        return res.status(400).json({
            success: false,
            error: 'Error de validación',
            details: err.message,
            requestId
        });
    }

    // Manejar errores de JWT
    if (err.name === 'JsonWebTokenError' || err.name === 'TokenExpiredError') {
        return res.status(401).json({
            success: false,
            error: 'Token inválido o expirado',
            requestId
        });
    }

    // Manejar errores de base de datos
    if (err.name === 'PrismaClientKnownRequestError') {
        return res.status(400).json({
            success: false,
            error: 'Error en la base de datos',
            details: err.message,
            requestId
        });
    }

    // Error por defecto
    res.status(500).json({
        success: false,
        error: 'Error interno del servidor',
        requestId,
        message: config.app.env === 'development' ? err.message : undefined,
        stack: config.app.env === 'development' ? err.stack : undefined
    });
});

export { app };
