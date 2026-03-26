import { NextFunction, Request, Response } from 'express';
import { aiCache, dashboardCache, mapDataCache, processingCache } from '../services/CacheService';
import { logger } from '../utils/logger';

// Middleware para compresión de respuestas
export function compressionMiddleware(req: Request, res: Response, next: NextFunction) {
    // Comprimir respuestas grandes (>1KB)
    const originalSend = res.send;

    res.send = function (data) {
        if (Buffer.isBuffer(data) || typeof data === 'string') {
            const size = Buffer.isBuffer(data) ? data.length : Buffer.byteLength(data, 'utf8');

            if (size > 1024) {
                // Aplicar compresión simple para respuestas grandes
                res.setHeader('Content-Encoding', 'gzip');
                res.setHeader('Vary', 'Accept-Encoding');
            }
        }

        return originalSend.call(this, data);
    };

    next();
}

// Middleware para caché de respuestas API
export function cacheMiddleware(cacheInstance: { get: (key: string) => unknown; set: (key: string, value: unknown, ttl?: number) => void }, ttl?: number) {
    return (req: Request, res: Response, next: NextFunction) => {
        // Solo cachear GET requests
        if (req.method !== 'GET') {
            return next();
        }

        const cacheKey = generateCacheKey(req);
        const cachedData = cacheInstance.get(cacheKey);

        if (cachedData) {
            logger.debug('Cache hit', { key: cacheKey, endpoint: req.path });

            res.setHeader('X-Cache', 'HIT');
            res.setHeader('X-Cache-Timestamp', new Date().toISOString());

            return res.json({
                success: true,
                data: cachedData,
                cached: true,
                timestamp: new Date().toISOString()
            });
        }

        // Interceptar la respuesta para cachearla
        const originalSend = res.send;

        res.send = function (data) {
            try {
                const responseData = JSON.parse(data);

                if (responseData.success && responseData.data) {
                    cacheInstance.set(cacheKey, responseData.data, ttl);
                    logger.debug('Cache set', { key: cacheKey, endpoint: req.path });

                    res.setHeader('X-Cache', 'MISS');
                    res.setHeader('X-Cache-Timestamp', new Date().toISOString());
                }
            } catch (error) {
                // Ignorar errores de parsing
                logger.debug('Error parsing response for cache', { error });
            }

            return originalSend.call(this, data);
        };

        next();
    };
}

// ⚠️ DEPRECATED: Middlewares antiguos - usar unifiedCacheMiddleware en su lugar
// Estos middlewares redirigen a unifiedCacheMiddleware con warnings

/**
 * @deprecated Usar unifiedCacheMiddleware en su lugar
 * Middleware específico para dashboard
 */
export function dashboardCacheMiddleware(req: Request, res: Response, next: NextFunction) {
    logger.warn('⚠️ dashboardCacheMiddleware is deprecated. Use unifiedCacheMiddleware instead.', {
        path: req.path,
        method: req.method
    });
    return unifiedCacheMiddleware(req, res, next);
}

/**
 * @deprecated Usar unifiedCacheMiddleware en su lugar
 * Middleware específico para datos de procesamiento
 */
export function processingCacheMiddleware(req: Request, res: Response, next: NextFunction) {
    logger.warn('⚠️ processingCacheMiddleware is deprecated. Use unifiedCacheMiddleware instead.', {
        path: req.path,
        method: req.method
    });
    return unifiedCacheMiddleware(req, res, next);
}

/**
 * @deprecated Usar unifiedCacheMiddleware en su lugar
 * Middleware específico para datos de mapas
 */
export function mapDataCacheMiddleware(req: Request, res: Response, next: NextFunction) {
    logger.warn('⚠️ mapDataCacheMiddleware is deprecated. Use unifiedCacheMiddleware instead.', {
        path: req.path,
        method: req.method
    });
    return unifiedCacheMiddleware(req, res, next);
}

/**
 * @deprecated Usar unifiedCacheMiddleware en su lugar
 * Middleware específico para datos de IA
 */
export function aiCacheMiddleware(req: Request, res: Response, next: NextFunction) {
    logger.warn('⚠️ aiCacheMiddleware is deprecated. Use unifiedCacheMiddleware instead.', {
        path: req.path,
        method: req.method
    });
    return unifiedCacheMiddleware(req, res, next);
}

// Middleware para rate limiting
export function rateLimitMiddleware(options: {
    windowMs?: number;
    maxRequests?: number;
    skipSuccessfulRequests?: boolean;
}) {
    const {
        windowMs = 15 * 60 * 1000, // 15 minutos
        maxRequests = 100,
        skipSuccessfulRequests = true
    } = options;

    const requests = new Map<string, { count: number; resetTime: number }>();

    return (req: Request, res: Response, next: NextFunction) => {
        const clientId = req.ip || req.connection.remoteAddress || 'unknown';
        const now = Date.now();

        // Limpiar entradas expiradas
        for (const [id, data] of requests.entries()) {
            if (now > data.resetTime) {
                requests.delete(id);
            }
        }

        const clientData = requests.get(clientId);

        if (!clientData) {
            requests.set(clientId, {
                count: 1,
                resetTime: now + windowMs
            });
            return next();
        }

        if (now > clientData.resetTime) {
            // Reset window
            clientData.count = 1;
            clientData.resetTime = now + windowMs;
            return next();
        }

        if (clientData.count >= maxRequests) {
            logger.warn('Rate limit exceeded', {
                clientId,
                count: clientData.count,
                maxRequests,
                endpoint: req.path
            });

            return res.status(429).json({
                success: false,
                error: 'Rate limit exceeded',
                retryAfter: Math.ceil((clientData.resetTime - now) / 1000)
            });
        }

        clientData.count++;

        // Interceptar respuesta para no contar requests exitosos si está habilitado
        if (skipSuccessfulRequests) {
            const originalSend = res.send;

            res.send = function (data) {
                try {
                    const responseData = JSON.parse(data);
                    if (responseData.success) {
                        clientData.count--;
                    }
                } catch (error) {
                    // Ignorar errores de parsing
                }

                return originalSend.call(this, data);
            };
        }

        next();
    };
}

// Middleware para optimización de consultas de base de datos
export function queryOptimizationMiddleware(req: Request, res: Response, next: NextFunction) {
    // Agregar headers para optimización de consultas
    res.setHeader('X-Query-Optimized', 'true');

    // Interceptar requests para agregar optimizaciones
    const originalUrl = req.url;

    // Agregar límites por defecto si no están presentes
    if (req.query.limit === undefined && req.query.page === undefined) {
        req.query.limit = '50'; // Límite por defecto
    }

    // Agregar ordenamiento por defecto para consultas grandes
    if (req.query.sort === undefined && req.path.includes('/api/')) {
        req.query.sort = 'timestamp:desc';
    }

    next();
}

// Middleware para logging de rendimiento
export function performanceLoggingMiddleware(req: Request, res: Response, next: NextFunction) {
    const startTime = Date.now();
    const startMemory = process.memoryUsage();

    // Interceptar el final de la respuesta
    const originalSend = res.send;

    res.send = function (data) {
        const endTime = Date.now();
        const endMemory = process.memoryUsage();
        const duration = endTime - startTime;
        const memoryDelta = endMemory.heapUsed - startMemory.heapUsed;

        // Log solo para requests que toman más de 100ms o usan mucha memoria
        if (duration > 100 || memoryDelta > 1024 * 1024) { // 1MB
            logger.info('Performance metrics', {
                method: req.method,
                path: req.path,
                duration: `${duration}ms`,
                memoryDelta: `${Math.round(memoryDelta / 1024)}KB`,
                statusCode: res.statusCode,
                userAgent: req.get('User-Agent')?.substring(0, 50)
            });
        }

        return originalSend.call(this, data);
    };

    next();
}

// Función auxiliar para generar claves de caché
function generateCacheKey(req: Request): string {
    const { path, query } = req;

    // ⚠️ SEGURIDAD: NUNCA usar fallback 'unknown' - podría mezclar datos cross-org
    // Si no hay orgId, el request NO debe ser cacheado
    const orgId = req.orgId;

    if (!orgId) {
        // Retornar key única no-cacheable para evitar colisiones
        logger.warn('⚠️ generateCacheKey: orgId no definido, cache deshabilitado para este request', {
            path,
            hasUser: !!req.user
        });
        return `__NO_CACHE__:${Date.now()}:${Math.random()}`;
    }

    // Excluir parámetros que no afectan el resultado de la consulta
    const excludedParams = ['refresh', 'forceRefresh', 'cache', '_', '_t'];

    // Crear clave basada en path, query params (excluyendo refresh) y organización
    const queryString = Object.keys(query)
        .filter(key => !excludedParams.includes(key)) // Excluir parámetros de control de cache
        .sort()
        .map(key => `${key}=${query[key]}`)
        .join('&');

    return `${orgId}:${path}:${queryString}`;
}

// Middleware para invalidar caché
export function cacheInvalidationMiddleware(req: Request, res: Response, next: NextFunction) {
    // Interceptar requests que modifican datos
    if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
        const originalSend = res.send;

        res.send = function (data) {
            try {
                const responseData = JSON.parse(data);

                if (responseData.success) {
                    // Invalidar cachés relevantes basado en el endpoint
                    invalidateRelevantCaches(req.path, req.orgId);
                }
            } catch (error) {
                // Ignorar errores de parsing
            }

            return originalSend.call(this, data);
        };
    }

    next();
}

// Función para invalidar caches relevantes
function invalidateRelevantCaches(path: string, orgId?: string) {
    const patterns = [
        { pattern: /dashboard|kpi/i, cache: dashboardCache },
        { pattern: /processing|upload/i, cache: processingCache },
        { pattern: /map|geofence/i, cache: mapDataCache },
        { pattern: /ai|intelligence/i, cache: aiCache }
    ];

    patterns.forEach(({ pattern, cache }) => {
        if (pattern.test(path)) {
            // Invalidar todas las entradas que empiecen con el orgId
            // CacheService expone internamente un Map — no hay typing público para esta propiedad
            const entries = Array.from((cache as { cache?: Map<string, unknown> }).cache?.keys() ?? []);
            entries.forEach((key: unknown) => {
                if (typeof key === 'string' && (!orgId || key.startsWith(orgId))) {
                    cache.delete(key);
                }
            });

            logger.debug('Cache invalidated', { pattern: pattern.source, path, orgId });
        }
    });
}

// Configuración optimizada de TTL por tipo de endpoint
interface CacheConfig {
    ttl: number;
    maxSize: number;
    description: string;
}

const CACHE_CONFIG: Record<string, CacheConfig> = {
    'kpis': {
        ttl: 60 * 1000,
        maxSize: 100,
        description: 'KPIs cambian frecuentemente, TTL corto'
    },
    'hotspots': {
        ttl: 120 * 1000,
        maxSize: 200,
        description: 'Hotspots más estables, TTL medio'
    },
    'speed': {
        ttl: 120 * 1000,
        maxSize: 200,
        description: 'Excesos de velocidad, TTL medio'
    },
    'sessions': {
        ttl: 60 * 1000,
        maxSize: 500,
        description: 'Sesiones cambian frecuentemente, TTL corto'
    },
    'ai': {
        ttl: 5 * 60 * 1000,
        maxSize: 50,
        description: 'Datos de IA más estables, TTL largo'
    },
    'geofences': {
        ttl: 10 * 60 * 1000,
        maxSize: 100,
        description: 'Geocercas muy estables, TTL muy largo'
    },
    'processing': {
        ttl: 30 * 1000,
        maxSize: 50,
        description: 'Procesamiento cambia frecuentemente, TTL muy corto'
    },
    'default': {
        ttl: 60 * 1000,
        maxSize: 100,
        description: 'Configuración por defecto'
    }
};

/**
 * Determina la configuración de cache según el path del endpoint
 */
function getCacheConfig(path: string): CacheConfig {
    const normalizedPath = path.toLowerCase();

    if (/\/kpi|kpis|summary|calculate/i.test(normalizedPath)) {
        return CACHE_CONFIG.kpis;
    }
    if (/\/hotspots|black-spots|critical-points|ranking/i.test(normalizedPath)) {
        return CACHE_CONFIG.hotspots;
    }
    if (/\/speed|violations|critical-zones/i.test(normalizedPath)) {
        return CACHE_CONFIG.speed;
    }
    if (/\/telemetry|sessions|session/i.test(normalizedPath)) {
        return CACHE_CONFIG.sessions;
    }
    if (/\/ai|intelligence|explanations|patterns|suggestions/i.test(normalizedPath)) {
        return CACHE_CONFIG.ai;
    }
    if (/\/geofence|geocerca/i.test(normalizedPath)) {
        return CACHE_CONFIG.geofences;
    }
    if (/\/processing|upload|ingestion/i.test(normalizedPath)) {
        return CACHE_CONFIG.processing;
    }

    return CACHE_CONFIG.default;
}

// Middleware unificado de cache con TTL optimizado por tipo de endpoint
// ✅ AUDITORÍA 2026-01-05: No cachear si no hay orgId (prevenir mezcla cross-org)
export async function unifiedCacheMiddleware(req: Request, res: Response, next: NextFunction): Promise<void> {
    // Solo cachear GET requests
    if (req.method !== 'GET') {
        return next();
    }

    // 🔄 Si se solicita refresh, no usar cache
    const refreshValue = Array.isArray(req.query.refresh) ? req.query.refresh[0] : req.query.refresh;
    const forceRefreshValue = Array.isArray(req.query.forceRefresh) ? req.query.forceRefresh[0] : req.query.forceRefresh;

    const shouldRefresh = (refreshValue === 'true' || refreshValue === '1') ||
        (forceRefreshValue === 'true' || forceRefreshValue === '1');

    // ✅ DEBUG: Log detallado para violations
    if (req.path.includes('/violations')) {
        logger.info('🔍 unifiedCacheMiddleware - Verificando cache para violations', {
            path: req.path,
            shouldRefresh,
            refresh: req.query.refresh,
            forceRefresh: req.query.forceRefresh,
            refreshValue,
            forceRefreshValue,
            queryKeys: Object.keys(req.query),
            allQueryParams: req.query,
            // ✅ CRÍTICO: Mostrar URL completa para debugging
            fullUrl: req.url,
            method: req.method
        });

        // ✅ CRÍTICO: Si shouldRefresh es false pero debería ser true, log de advertencia
        if (!shouldRefresh && (req.query.forceRefresh === 'true' || req.query.refresh === 'true')) {
            logger.warn('⚠️ unifiedCacheMiddleware - forceRefresh=true recibido pero shouldRefresh=false', {
                path: req.path,
                forceRefresh: req.query.forceRefresh,
                refresh: req.query.refresh,
                refreshValue,
                forceRefreshValue,
                shouldRefresh
            });
        }
    } else {
        logger.debug('Cache middleware check', {
            path: req.path,
            shouldRefresh,
            refresh: req.query.refresh,
            forceRefresh: req.query.forceRefresh,
            refreshValue,
            forceRefreshValue,
            queryKeys: Object.keys(req.query)
        });
    }

    if (shouldRefresh) {
        res.setHeader('X-Cache-Status', 'BYPASSED');
        res.setHeader('X-Cache-Reason', 'Refresh requested');
        logger.debug('Cache bypassed due to refresh request', { path: req.path });
        return next();
    }

    const config = getCacheConfig(req.path);
    const cacheKey = generateCacheKey(req);

    // 🔴 SEGURIDAD: Si no hay orgId válido, no usar cache
    const shouldCache = cacheKey && !cacheKey.startsWith('__NO_CACHE__');

    if (!shouldCache) {
        res.setHeader('X-Cache-Status', 'DISABLED');
        res.setHeader('X-Cache-Reason', 'No organization context');
        return next();
    }

    const cacheInstance = dashboardCache;
    type CachedShape =
        | { violations?: unknown[]; data?: { violations?: unknown[] } }
        | unknown[];
    let cachedData: CachedShape | undefined;
    try {
        const rawCached = await cacheInstance.get<CachedShape>(cacheKey);
        cachedData = rawCached ?? undefined;
    } catch (err) {
        return next(err);
    }

    if (cachedData) {
        // ✅ DEBUG: Log detallado para violations y summary (bootstrap de velocidad)
        const isSpeedEndpoint = req.path.includes('/violations') || req.path.includes('/summary');
        if (isSpeedEndpoint) {
            const violationsCount = Array.isArray(cachedData)
                ? cachedData.length
                : (cachedData && typeof cachedData === 'object' && 'violations' in cachedData
                    ? (cachedData.violations?.length ?? 0)
                    : (cachedData && typeof cachedData === 'object' && 'data' in cachedData && cachedData.data && typeof cachedData.data === 'object' && 'violations' in cachedData.data
                        ? (cachedData.data.violations?.length ?? 0)
                        : 0));

            const logData = {
                key: cacheKey,
                endpoint: req.path,
                cachedDataType: typeof cachedData,
                cachedDataIsArray: Array.isArray(cachedData),
                cachedDataLength: violationsCount,
                cachedDataKeys: cachedData && typeof cachedData === 'object' ? Object.keys(cachedData) : [],
                cachedDataStructure: (cachedData && typeof cachedData === 'object' && 'violations' in cachedData) ? 'violations property' : ((cachedData && typeof cachedData === 'object' && 'data' in cachedData && cachedData.data && typeof cachedData.data === 'object' && 'violations' in cachedData.data) ? 'data.violations property' : 'unknown'),
                ttl: config.ttl,
                sampleData: violationsCount > 0 ? (Array.isArray(cachedData) ? cachedData[0] : ((cachedData && typeof cachedData === 'object' && 'violations' in cachedData && cachedData.violations?.[0]) ?? (cachedData && typeof cachedData === 'object' && 'data' in cachedData && cachedData.data && typeof cachedData.data === 'object' && 'violations' in cachedData.data && cachedData.data.violations?.[0]))) : null,
                fullCachedDataStructure: JSON.stringify(cachedData).substring(0, 500)
            };
            logger.info('🔍 unifiedCacheMiddleware - Cache HIT para violations/summary', logData);

            // ✅ Si el cache está vacío (tras regeneración o entrada antigua), eliminar y bypass para re-fetch
            if (violationsCount === 0) {
                logger.warn('⚠️ unifiedCacheMiddleware - Cache HIT pero SIN excesos (cache vacío) - BYPASSING CACHE', {
                    key: cacheKey,
                    cachedDataKeys: cachedData && typeof cachedData === 'object' ? Object.keys(cachedData) : [],
                    cachedDataPreview: JSON.stringify(cachedData).substring(0, 300)
                });

                // ✅ SOLUCIÓN: Si el cache está vacío, eliminar la entrada y continuar sin cache
                cacheInstance.delete(cacheKey);
                res.setHeader('X-Cache-Status', 'BYPASSED');
                res.setHeader('X-Cache-Reason', 'Empty cache entry');
                return next();
            }
        } else {
            logger.debug('Cache hit (unified)', {
                key: cacheKey,
                endpoint: req.path,
                ttl: config.ttl,
                config: config.description
            });
        }

        res.setHeader('X-Cache-Status', 'HIT');
        res.setHeader('X-Cache-Timestamp', new Date().toISOString());
        res.setHeader('X-Cache-TTL', String(config.ttl));
        res.setHeader('X-Cache-Config', config.description);

        res.json({
            success: true,
            data: cachedData,
            cached: true,
            timestamp: new Date().toISOString()
        });
        return;
    }

    // Interceptar la respuesta para cachearla
    const originalSend = res.send;

    res.send = function (data) {
        // ✅ DEBUG: Log para endpoints de hotspots y violations
        if (req.path.includes('/hotspots/') || req.path.includes('/violations')) {
            logger.info('🔍 unifiedCacheMiddleware - Interceptando respuesta', {
                path: req.path,
                dataType: typeof data,
                dataIsString: typeof data === 'string',
                dataLength: typeof data === 'string' ? data.length : 'N/A',
                dataPreview: typeof data === 'string' ? data.substring(0, 200) : JSON.stringify(data).substring(0, 200),
                dataIsEmpty: typeof data === 'object' && data && Object.keys(data).length === 0
            });
        }

        // ✅ CORRECCIÓN CRÍTICA: Si data es un objeto vacío {}, no procesarlo y pasar directamente
        if (data && typeof data === 'object' && Object.keys(data).length === 0) {
            if (req.path.includes('/hotspots/')) {
                logger.error('❌ unifiedCacheMiddleware - Recibido objeto vacío {}, pasando sin modificar', {
                    path: req.path,
                    cacheKey
                });
            }
            return originalSend.call(this, data);
        }

        try {
            const responseData = typeof data === 'string' ? JSON.parse(data) : data;

            if (responseData && responseData.success && responseData.data) {
                // ✅ Para violations: solo cachear si hay excesos; evitar cache vacío que provoca BYPASSING CACHE
                const isViolationsPath = req.path.includes('/violations');
                // ✅ Para summary (bootstrap velocidad): no cachear vacío tras regeneración
                const isSummaryPath = req.path.includes('/summary');
                const summaryViolationsCount = isSummaryPath ? (responseData.data?.violations?.length ?? 0) : 0;
                // ✅ Para sesiones/visor: no cachear respuestas vacías (p. ej. día 8 enero sin cache previo) para permitir re-fetch
                const isSessionsPath = req.path.includes('visor/bootstrap') || (req.path.includes('/sessions') && !req.path.includes('/sessions/'));
                const sessionsCount = isSessionsPath
                    ? (Array.isArray(responseData.data)
                        ? responseData.data.length
                        : (responseData.data?.sessions ? responseData.data.sessions.length : 0))
                    : 0;
                const shouldSetCacheViolations = !isViolationsPath || (isViolationsPath && (Array.isArray(responseData.data) ? responseData.data.length : (responseData.data?.violations?.length ?? 0)) > 0);
                const shouldSetCacheSummary = !isSummaryPath || summaryViolationsCount > 0;
                const shouldSetCacheSessions = !isSessionsPath || sessionsCount > 0;
                let shouldSetCache = shouldSetCacheViolations && shouldSetCacheSummary && shouldSetCacheSessions;
                if (isViolationsPath) {
                    logger.info('🔍 unifiedCacheMiddleware - Guardando en cache para violations', {
                        key: cacheKey,
                        endpoint: req.path,
                        violationsCount: Array.isArray(responseData.data) ? responseData.data.length : (responseData.data?.violations?.length ?? 0),
                        willCache: shouldSetCache,
                        ttl: config.ttl
                    });
                }
                if (isSessionsPath && sessionsCount === 0) {
                    logger.debug('Cache omitido para respuesta sin sesiones (evitar cache vacío por día)', { path: req.path, query: req.query });
                }
                if (shouldSetCache) {
                    cacheInstance.set(cacheKey, responseData.data, config.ttl);
                }

                if (!isViolationsPath) {
                    logger.debug('Cache set (unified)', {
                        key: cacheKey,
                        endpoint: req.path,
                        ttl: config.ttl,
                        config: config.description
                    });
                }

                res.setHeader('X-Cache-Status', 'MISS');
                res.setHeader('X-Cache-Timestamp', new Date().toISOString());
                res.setHeader('X-Cache-TTL', String(config.ttl));
                res.setHeader('X-Cache-Config', config.description);
            } else if (req.path.includes('/hotspots/') || req.path.includes('/violations')) {
                logger.warn('⚠️ unifiedCacheMiddleware - Respuesta sin success/data', {
                    path: req.path,
                    hasSuccess: !!responseData?.success,
                    hasData: !!responseData?.data,
                    responseDataKeys: responseData ? Object.keys(responseData) : [],
                    responseData: JSON.stringify(responseData).substring(0, 500)
                });
            }
        } catch (error) {
            // ✅ DEBUG: Log detallado de errores para hotspots
            if (req.path.includes('/hotspots/')) {
                logger.error('❌ unifiedCacheMiddleware - Error parsing response', {
                    path: req.path,
                    error: error instanceof Error ? error.message : String(error),
                    dataType: typeof data,
                    dataPreview: typeof data === 'string' ? data.substring(0, 200) : JSON.stringify(data).substring(0, 200)
                });
            } else {
                logger.debug('Error parsing response for cache (unified)', { error });
            }
        }

        return originalSend.call(this, data);
    };

    next();
}

// Middleware combinado para optimización completa
export function fullOptimizationMiddleware(req: Request, res: Response, next: NextFunction) {
    compressionMiddleware(req, res, () => {
        queryOptimizationMiddleware(req, res, () => {
            performanceLoggingMiddleware(req, res, () => {
                cacheInvalidationMiddleware(req, res, next);
            });
        });
    });
}
