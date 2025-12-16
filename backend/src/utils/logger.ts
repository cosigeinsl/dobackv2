import fs from 'fs';
import path from 'path';
import winston from 'winston';

// Configuración por defecto para tests
const defaultConfig = {
    log: {
        level: process.env.LOG_LEVEL || 'info',
        file: process.env.LOG_FILE || 'logs/test.log'
    }
};

// Crear directorio de logs si no existe
const logDir = path.dirname(defaultConfig.log.file);
if (!fs.existsSync(logDir)) {
    fs.mkdirSync(logDir, { recursive: true });
}

// Formato personalizado para los logs
const logFormat = winston.format.combine(
    winston.format.timestamp({ format: 'HH:mm:ss' }),
    winston.format.errors({ stack: true }),
    winston.format.splat(),
    winston.format.json()
);

// Niveles de log personalizados
const levels = {
    error: 0,
    warn: 1,
    info: 2,
    http: 3,
    debug: 4
};

// Colores para los niveles de log
const colors = {
    error: 'red',
    warn: 'yellow',
    info: 'green',
    http: 'magenta',
    debug: 'white'
};

// Asignar colores a Winston
winston.addColors(colors);

// ✅ CORRECCIÓN: Formato de consola con encoding UTF-8 correcto
const consoleFormat = winston.format.combine(
    winston.format.timestamp({ format: 'HH:mm:ss' }),
    winston.format.colorize(),
    winston.format.printf(
        ({ timestamp, level, message, ...metadata }) => {
            // ✅ CORRECCIÓN: Asegurar encoding UTF-8 correcto
            // No usar Buffer.from/to porque puede corromper caracteres especiales
            // En su lugar, asegurar que el mensaje se trata como UTF-8
            let utf8Message = typeof message === 'string' ? message : String(message);
            
            // Filtrar solo información relevante y reducir verbosidad
            const relevantMeta = Object.entries(metadata).reduce((acc, [key, value]) => {
                if (['method', 'url', 'status', 'duration', 'error', 'timestamp'].includes(key)) {
                    if (key === 'error' && value instanceof Error) {
                        acc[key] = value.message;
                    } else {
                        acc[key] = value;
                    }
                }
                return acc;
            }, {} as Record<string, any>);

            let msg = `${level}: ${utf8Message}`;
            if (Object.keys(relevantMeta).length > 0) {
                msg += ` ${JSON.stringify(relevantMeta)}`;
            }
            return msg;
        }
    )
);

// Configuración de los transportes
const logTransports: winston.transport[] = [
    // Consola - ✅ CORRECCIÓN: Solo un transporte de consola con encoding UTF-8
    new winston.transports.Console({
        format: consoleFormat,
        handleExceptions: true,
        handleRejections: true,
        // ✅ CORRECCIÓN: Asegurar que la consola use UTF-8
        stderrLevels: ['error']
    })
];

// ✅ CORRECCIÓN: Agregar transporte de archivo solo si se especifica LOG_FILE
if (process.env.LOG_FILE) {
    // Resolver la ruta del log relativa al directorio del backend
    const logFilePath = path.isAbsolute(process.env.LOG_FILE) 
        ? process.env.LOG_FILE 
        : path.join(process.cwd(), process.env.LOG_FILE);
    
    // Crear directorio si no existe
    const logFileDir = path.dirname(logFilePath);
    if (!fs.existsSync(logFileDir)) {
        fs.mkdirSync(logFileDir, { recursive: true });
    }
    
    logTransports.push(
        new winston.transports.File({
            filename: logFilePath,
            format: logFormat,
            encoding: 'utf8' // ✅ Asegurar encoding UTF-8
        })
    );
}

// Crear el logger
const logger = winston.createLogger({
    level: process.env.NODE_ENV === 'production' ? 'info' : 'debug',
    levels,
    format: winston.format.combine(
        winston.format.timestamp({ format: 'HH:mm:ss' }),
        winston.format.errors({ stack: true }),
        winston.format.splat()
    ),
    transports: logTransports,
    // Manejar excepciones no capturadas
    exceptionHandlers: [
        new winston.transports.File({
            filename: path.join(logDir, 'exceptions.log'),
            format: logFormat
        })
    ],
    // Manejar rechazos de promesas no capturados
    rejectionHandlers: [
        new winston.transports.File({
            filename: path.join(logDir, 'rejections.log'),
            format: logFormat
        })
    ]
});

// ✅ CORRECCIÓN: Función para crear logger con contexto y encoding UTF-8
export const createLogger = (context: string) => {
    return {
        error: (message: string, ...args: any[]) => {
            // ✅ Asegurar que el mensaje se trata como UTF-8
            const utf8Message = typeof message === 'string' ? message : String(message);
            logger.error(`[${context}] ${utf8Message}`, ...args);
        },
        warn: (message: string, ...args: any[]) => {
            const utf8Message = typeof message === 'string' ? message : String(message);
            logger.warn(`[${context}] ${utf8Message}`, ...args);
        },
        info: (message: string, ...args: any[]) => {
            // Solo loguear info si no es una petición OPTIONS o GET a rutas comunes
            const isCommonRequest = args[0]?.method === 'OPTIONS' ||
                (args[0]?.method === 'GET' &&
                    ['/api/auth/verify', '/api/dashboard/stats', '/api/vehicles'].includes(args[0]?.url));
            if (!isCommonRequest) {
                const utf8Message = typeof message === 'string' ? message : String(message);
                logger.info(`[${context}] ${utf8Message}`, ...args);
            }
        },
        debug: (message: string, ...args: any[]) => {
            // ✅ CORRECCIÓN: Permitir debug en desarrollo sin restricciones
            if (process.env.NODE_ENV !== 'production') {
                const utf8Message = typeof message === 'string' ? message : String(message);
                logger.debug(`[${context}] ${utf8Message}`, ...args);
            }
        }
    };
};

// Middleware de logging para Express
export const loggerMiddleware = (req: any, res: any, next: any) => {
    // Solo loguear peticiones no GET o con errores
    if (req.method !== 'GET' || res.statusCode >= 400) {
        logger.http(`${req.method} ${req.url}`);
    }
    next();
};

// Función para log de errores con contexto
export const logError = (message: string, error: any, context?: Record<string, any>) => {
    logger.error(message, {
        error: error instanceof Error ? error.message : error,
        ...context
    });
};

// Función para log de rendimiento
export const logPerformance = (
    operation: string,
    startTime: number,
    context?: Record<string, any>
) => {
    const duration = Date.now() - startTime;
    logger.info(`Performance: ${operation} took ${duration}ms`, context);
};

// Función para log de auditoría
export const logAudit = (
    userId: string,
    action: string,
    resource: string,
    details?: Record<string, any>
) => {
    logger.info('Audit Log', {
        userId,
        action,
        resource,
        timestamp: new Date().toISOString(),
        ...details
    });
};

// ✅ CORRECCIÓN: Removido transporte duplicado de consola que causaba logs duplicados
// El transporte de consola ya está configurado en logTransports

export { logger };

// Logger para la aplicación

export const loggerApp = {
    info: (message: string, meta?: any) => {
        console.log(`[INFO] ${message}`, meta ? meta : '');
    },

    error: (message: string, meta?: any) => {
        console.error(`[ERROR] ${message}`, meta ? meta : '');
    },

    warn: (message: string, meta?: any) => {
        console.warn(`[WARN] ${message}`, meta ? meta : '');
    },

    debug: (message: string, meta?: any) => {
        if (process.env.NODE_ENV !== 'production') {
            console.debug(`[DEBUG] ${message}`, meta ? meta : '');
        }
    }
};
