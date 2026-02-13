import fs from 'fs';
import path from 'path';
import winston from 'winston';
import { debugLog, isDebugModeEnabled } from './debugLogger';

// ✅ FASE 3: NO importar prisma aquí - evita ciclo logger↔prisma (prisma importa logger).
// El transporte DB usa import dinámico dentro del callback.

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
// ✅ FIX ROBUSTO: Manejar splat y metadata para logs de correlación GPS
const SPLAT = Symbol.for('splat');

const consoleFormat = winston.format.combine(
    winston.format.timestamp({ format: 'HH:mm:ss' }),
    winston.format.colorize(),
    winston.format.printf(({ timestamp, level, message, ...meta }) => {
            // ✅ CORRECCIÓN: Asegurar encoding UTF-8 correcto
        const utf8Message = typeof message === 'string' ? message : String(message);

        // ✅ DETECCIÓN: Logs de correlación/diagnóstico/eventos que necesitan mostrar objeto completo
        const isCorrelationLog = utf8Message.includes('[CORRELACIÓN GPS]') || 
                                  utf8Message.includes('[DIAGNÓSTICO SI]') || 
                                  utf8Message.includes('[EVENTOS ESTABILIDAD]');

        // ✅ FIX: Recuperar args pasados como splat (por format.splat)
        const splatArgs = (meta as any)[SPLAT];
        let splatObj: any = null;

        // Normalmente splatArgs es array: [ { ...payload } ]
        if (Array.isArray(splatArgs)) {
            splatObj = splatArgs.find(v => v && typeof v === 'object' && !Array.isArray(v)) ?? null;
        }

        // ✅ Meta efectivo: primero el objeto splat si existe, si no, el meta plano
        const effectiveMeta = splatObj ?? meta;

        let msg = `${level}: ${utf8Message}`;

        if (isCorrelationLog) {
            // ✅ Para correlación/diagnóstico: imprimir TODO el objeto
            const cleaned = { ...effectiveMeta };
            delete (cleaned as any)[SPLAT];
            // Eliminar otros símbolos que puedan estar presentes
            Object.getOwnPropertySymbols(cleaned).forEach(sym => {
                delete (cleaned as any)[sym];
            });
            if (Object.keys(cleaned).length > 0) {
                msg += `\n${JSON.stringify(cleaned, null, 2)}`;
            }
            return msg;
        }

        // ✅ Logs normales: filtrar solo campos relevantes
        const relevantMeta = Object.entries(effectiveMeta).reduce((acc, [key, value]) => {
            // Ignorar símbolos y campos internos de Winston
            if (typeof key === 'symbol') return acc;
            // SPLAT es un símbolo, así que nunca será igual a un string key
                if (['method', 'url', 'status', 'duration', 'error', 'timestamp'].includes(key)) {
                acc[key] = value instanceof Error ? value.message : value;
                }
                return acc;
            }, {} as Record<string, any>);

            if (Object.keys(relevantMeta).length > 0) {
                msg += ` ${JSON.stringify(relevantMeta)}`;
            }
            return msg;
    })
);

// M3-3: LOG_JSON=true → consola en una línea JSON por log (para agregadores)
const consoleTransportFormat = process.env.LOG_JSON === 'true'
    ? winston.format.combine(winston.format.timestamp(), winston.format.json())
    : consoleFormat;

// Configuración de los transportes
const logTransports: winston.transport[] = [
    // Consola - ✅ CORRECCIÓN: Solo un transporte de consola con encoding UTF-8
    new winston.transports.Console({
        format: consoleTransportFormat,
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
            format: logFormat
        })
    );
}

// Transporte personalizado a BD (solo si está habilitado)
if (process.env.ENABLE_DB_LOGGING === 'true') {
    // #region agent log - DB logging transport setup
    // Crear transporte de BD de forma asíncrona y no bloqueante
    const dbTransport = new winston.transports.Stream({
        stream: {
            write: (log: string) => {
                // Ejecutar de forma asíncrona sin bloquear
                setImmediate(async () => {
                    try {
                        const logData = JSON.parse(log);
                        
                        // Filtrar solo logs importantes (no debug en producción)
                        if (process.env.NODE_ENV === 'production' && logData.level === 'debug') {
                            return;
                        }
                        
                        // Extraer información del contexto
                        const context = logData.context || {};
                        const requestId = logData.requestId || context.requestId;
                        const userId = logData.userId || context.userId;
                        const organizationId = logData.organizationId || context.organizationId;
                        const route = logData.route || context.route;
                        const method = logData.method || context.method;
                        const statusCode = logData.statusCode || context.statusCode;
                        const duration = logData.duration || context.duration;

                        // Limpiar el mensaje (puede contener [context] prefix)
                        let cleanMessage = logData.message || '';
                        if (cleanMessage.includes(']')) {
                            cleanMessage = cleanMessage.split(']').slice(1).join(']').trim();
                        }

                        // ✅ IMPLEMENTADO: Guardar log en base de datos
                        // application_logs existe en el schema de Prisma (actualizado después de db pull)
                        // ✅ CRÍTICO: Generar ID único para application_logs (requerido, no tiene default)
                        // Import dinámico para evitar ciclo logger↔prisma
                        const { prisma } = await import('../lib/prisma');
                        const crypto = await import('crypto');
                        await prisma.application_logs.create({
                            data: {
                                id: crypto.randomUUID(),
                                level: logData.level,
                                message: cleanMessage,
                                context: logData.context || logData,
                                requestId: requestId || undefined,
                                userId: userId || undefined,
                                organizationId: organizationId || undefined,
                                route: route || undefined,
                                method: method || undefined,
                                statusCode: statusCode || undefined,
                                duration: duration || undefined,
                                timestamp: logData.timestamp ? new Date(logData.timestamp) : new Date()
                            }
                        });
                    } catch (error: any) {
                        // Fallback silencioso - no bloquear logging principal
                        // Solo loguear errores críticos de BD (no de parsing)
                        if (error.code && error.code !== 'P2002') { // P2002 = unique constraint (ignorar)
                            console.error('[Logger] Error guardando log en BD:', error.message);
                        }
                    }
                });
                return true;
            }
        } as any,
        // Solo loguear niveles importantes en BD
        level: process.env.DB_LOG_LEVEL || 'info'
    });

    logTransports.push(dbTransport);
    // #endregion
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
            
            // ✅ DEBUG MODE: Integrar con debug logger si está habilitado
            if (isDebugModeEnabled()) {
                debugLog({
                    location: `${context}:error`,
                    message: utf8Message,
                    data: args[0] || {}
                });
            }
        },
        warn: (message: string, ...args: any[]) => {
            const utf8Message = typeof message === 'string' ? message : String(message);
            logger.warn(`[${context}] ${utf8Message}`, ...args);
            
            // ✅ DEBUG MODE: Integrar con debug logger si está habilitado
            if (isDebugModeEnabled()) {
                debugLog({
                    location: `${context}:warn`,
                    message: utf8Message,
                    data: args[0] || {}
                });
            }
        },
        info: (message: string, ...args: any[]) => {
            // Solo loguear info si no es una petición OPTIONS o GET a rutas comunes
            const isCommonRequest = args[0]?.method === 'OPTIONS' ||
                (args[0]?.method === 'GET' &&
                    ['/api/auth/verify', '/api/dashboard/stats', '/api/vehicles'].includes(args[0]?.url));
            if (!isCommonRequest) {
                const utf8Message = typeof message === 'string' ? message : String(message);
                logger.info(`[${context}] ${utf8Message}`, ...args);
                
                // ✅ DEBUG MODE: Integrar con debug logger si está habilitado (solo para requests no comunes)
                if (isDebugModeEnabled()) {
                    debugLog({
                        location: `${context}:info`,
                        message: utf8Message,
                        data: args[0] || {}
                    });
                }
            }
        },
        debug: (message: string, ...args: any[]) => {
            // ✅ CORRECCIÓN: Permitir debug en desarrollo sin restricciones
            if (process.env.NODE_ENV !== 'production') {
                const utf8Message = typeof message === 'string' ? message : String(message);
                logger.debug(`[${context}] ${utf8Message}`, ...args);
                
                // ✅ DEBUG MODE: Integrar con debug logger si está habilitado
                if (isDebugModeEnabled()) {
                    debugLog({
                        location: `${context}:debug`,
                        message: utf8Message,
                        data: args[0] || {}
                    });
                }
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
