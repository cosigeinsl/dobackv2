import { NextFunction, Request, Response } from 'express';
import { sendError, ErrorDetail } from '../utils/apiResponse';
import { logger } from '../utils/logger';

interface HttpError extends Error {
    statusCode?: number;
    status?: number;
    code?: string;
    details?: unknown;
}

export const errorHandler = (err: Error, req: Request, res: Response, _next: NextFunction) => {
    if (res.headersSent) return;
    const httpErr = err as HttpError;
    const statusCode = httpErr.statusCode || httpErr.status || 500;
    const code = httpErr.code || err.name || 'INTERNAL_ERROR';
    const errorMessage = process.env.NODE_ENV === 'production' && statusCode >= 500
        ? 'Error interno del servidor'
        : err.message;
    const requestId = req.requestId ?? (req.headers['x-request-id'] as string) ?? undefined;
    const context: { requestId?: string; path?: string; method?: string; details?: ErrorDetail[] } = { 
        requestId, 
        path: req.path, 
        method: req.method 
    };
    if (httpErr.details) {
        context.details = Array.isArray(httpErr.details) ? httpErr.details as ErrorDetail[] : [httpErr.details as ErrorDetail];
    }
    if (statusCode >= 500) {
        logger.error('Error no manejado', { error: err.message, stack: err.stack, path: req.path, method: req.method, requestId });
    } else {
        logger.warn('Error cliente', { error: err.message, code, statusCode, path: req.path, requestId });
    }
    sendError(res, errorMessage, statusCode, code, context);
};
