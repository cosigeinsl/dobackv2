import { NextFunction, Request, Response } from 'express';
import { logger } from '../utils/logger';
import { normalizeResponse, sendError, sendSuccess } from '../utils/apiResponse';

interface ResponseConfig {
    transform?: boolean;
    pagination?: boolean;
    metadata?: boolean;
    cache?: boolean;
}

interface PaginationData {
    page: number;
    limit: number;
    total: number;
    pages: number;
}

interface ResponseMetadata {
    timestamp: string;
    path: string;
    method: string;
    duration: number;
    cache?: {
        hit: boolean;
        key: string;
    };
}

// Transformar respuesta
const transformResponse = (data: unknown, pagination?: PaginationData, metadata?: ResponseMetadata) => {
    const response: Record<string, unknown> = {
        success: true,
        data
    };

    if (pagination) {
        response.pagination = pagination;
    }

    if (metadata) {
        response.metadata = metadata;
    }

    return response;
};

// Middleware para transformar respuestas
export const responseMiddleware = (config: ResponseConfig = {}) => {
    return (req: Request, res: Response, next: NextFunction) => {
        const startTime = Date.now();

        // Capturar métodos originales
        const originalJson = res.json;
        const originalSend = res.send;

        // Sobreescribir método json
        res.json = function (body: unknown): Response {
            // ✅ MEJORA P1: Normalizar respuesta si no está en formato estándar
            if (config.transform) {
                const metadata: ResponseMetadata = {
                    timestamp: new Date().toISOString(),
                    path: req.path,
                    method: req.method,
                    duration: Date.now() - startTime
                };

                const reqCache = (req as Request & { cache?: { key: string } }).cache;
                if (config.cache && reqCache) {
                    metadata.cache = {
                        hit: true,
                        key: reqCache.key
                    };
                }

                let pagination: PaginationData | undefined;
                if (config.pagination && Array.isArray(body)) {
                    const page = parseInt(req.query.page as string) || 1;
                    const limit = parseInt(req.query.limit as string) || 10;
                    const total = body.length;
                    const pages = Math.ceil(total / limit);

                    pagination = { page, limit, total, pages };
                    body = body.slice((page - 1) * limit, page * limit);
                }

                body = transformResponse(body, pagination, config.metadata ? metadata : undefined);
            } else {
                // ✅ MEJORA P1: Normalizar respuesta aunque no se use transform
                // Solo si no está ya en formato estándar
                if (body && typeof body === 'object' && !('success' in body)) {
                    body = normalizeResponse(body);
                }
            }

            return originalJson.call(this, body);
        };

        // Sobreescribir método send
        res.send = function (body: unknown): Response {
            if (typeof body === 'object') {
                return res.json(body);
            }
            return originalSend.call(this, body);
        };

        next();
    };
};

// Middleware para respuestas de error
export const errorResponseMiddleware = (config: ResponseConfig = {}) => {
    return (error: Error, req: Request, res: Response, next: NextFunction) => {
        const metadata: ResponseMetadata = {
            timestamp: new Date().toISOString(),
            path: req.path,
            method: req.method,
            duration: Date.now() - ((req as Request & { startTime?: number }).startTime ?? 0)
        };

        const appError = error as Error & { statusCode?: number };
        const response: Record<string, unknown> = {
            success: false,
            error: {
                message: error.message,
                code: appError.statusCode || 500,
                type: error.name
            }
        };

        if (config.metadata) {
            response.metadata = metadata;
        }

        if (process.env.NODE_ENV === 'development') {
            (response.error as Record<string, unknown>).stack = error.stack;
        }

        res.status(appError.statusCode || 500).json(response);
    };
};

// Middleware para respuestas de éxito
export const successResponseMiddleware = (message: string) => {
    return (req: Request, res: Response) => {
        res.json({
            success: true,
            message
        });
    };
};

// Middleware para respuestas de redirección
export const redirectResponseMiddleware = (url: string, statusCode = 302) => {
    return (req: Request, res: Response) => {
        res.redirect(statusCode, url);
    };
};

// Middleware para respuestas de archivo
export const fileResponseMiddleware = (config: ResponseConfig = {}) => {
    return (req: Request, res: Response, next: NextFunction) => {
        const originalDownload = res.download;
        const originalSendFile = res.sendFile;

        res.download = function (path: string, filename?: string, fn?: (err?: Error) => void): Response {
            const startTime = Date.now();
            const cb =
                typeof filename === 'function' ? filename : fn;
            const wrappedCb = cb
                ? (err?: Error) => {
                      if (err) return next(err);
                      if (config.metadata) {
                          logger.info('Archivo descargado', {
                              path,
                              filename: typeof filename === 'string' ? filename : undefined,
                              duration: Date.now() - startTime
                          });
                      }
                      (cb as (err?: Error) => void)(err);
                  }
                : undefined;
            if (typeof filename === 'string') {
                return originalDownload.call(this, path, filename, wrappedCb!);
            }
            return originalDownload.call(this, path, filename ?? wrappedCb!);
        } as unknown as typeof res.download;

        res.sendFile = function (path: string): void {
            const startTime = Date.now();

            originalSendFile.call(this, path, (error: Error) => {
                if (error) {
                    return next(error);
                }

                if (config.metadata) {
                    logger.info('Archivo enviado', {
                        path,
                        duration: Date.now() - startTime
                    });
                }
            });
        };

        next();
    };
};
