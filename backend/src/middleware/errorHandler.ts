import { NextFunction, Request, Response } from 'express';
import { logger } from '../utils/logger';
import { sendError } from '../utils/apiResponse';

export const errorHandler = (err: Error, req: Request, res: Response, next: NextFunction) => {
    logger.error('Error no manejado:', {
        error: err,
        stack: err.stack,
        path: req.path,
        method: req.method
    });

    // ✅ MEJORA P1: Usar formato estandarizado de error
    const statusCode = (err as any).statusCode || (err as any).status || 500;
    const code = (err as any).code || err.name || 'INTERNAL_ERROR';
    const errorMessage = process.env.NODE_ENV === 'production' 
        ? 'Error interno del servidor' 
        : err.message;

    sendError(res, errorMessage, statusCode, code);
};
