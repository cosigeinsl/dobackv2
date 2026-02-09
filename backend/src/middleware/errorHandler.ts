import { NextFunction, Request, Response } from 'express';
import { sendError } from '../utils/apiResponse';
import { logger } from '../utils/logger';

export const errorHandler = (err: Error, req: Request, res: Response, _next: NextFunction) => {
    if (res.headersSent) return;
    const statusCode = (err as any).statusCode || (err as any).status || 500;
    const code = (err as any).code || err.name || 'INTERNAL_ERROR';
    const errorMessage = process.env.NODE_ENV === 'production' && statusCode >= 500
        ? 'Error interno del servidor'
        : err.message;
    const requestId = (req as any).requestId ?? (req.headers['x-request-id'] as string) ?? undefined;
    const context = { requestId, path: req.path, method: req.method, details: (err as any).details };
    if (statusCode >= 500) {
        logger.error('Error no manejado', { error: err.message, stack: err.stack, path: req.path, method: req.method, requestId });
    } else {
        logger.warn('Error cliente', { error: err.message, code, statusCode, path: req.path, requestId });
    }
    sendError(res, errorMessage, statusCode, code, context);
};
