import { NextFunction, Request, Response } from 'express';
import { Prisma } from '@prisma/client';
import { sendError, ErrorDetail } from '../utils/apiResponse';
import { logger } from '../utils/logger';

interface HttpError extends Error {
    statusCode?: number;
    status?: number;
    code?: string;
    details?: unknown;
}

// Prisma error → HTTP status + user-friendly message
function handlePrismaError(err: Prisma.PrismaClientKnownRequestError): { status: number; code: string; message: string } {
    switch (err.code) {
        case 'P2002': return { status: 409, code: 'UNIQUE_CONSTRAINT', message: `Ya existe un registro con ese valor (${(err.meta?.target as string[])?.join(', ') ?? 'campo único'})` };
        case 'P2003': return { status: 400, code: 'FOREIGN_KEY_CONSTRAINT', message: 'Referencia a un registro que no existe' };
        case 'P2025': return { status: 404, code: 'NOT_FOUND', message: 'Registro no encontrado' };
        default: return { status: 500, code: `PRISMA_${err.code}`, message: 'Error de base de datos' };
    }
}

export const errorHandler = (err: Error, req: Request, res: Response, _next: NextFunction) => {
    if (res.headersSent) return;

    const requestId = req.requestId ?? (req.headers['x-request-id'] as string) ?? undefined;

    // Handle Prisma errors with structured responses
    if (err instanceof Prisma.PrismaClientKnownRequestError) {
        const { status, code, message } = handlePrismaError(err);
        logger.warn(`[Prisma ${err.code}] ${req.method} ${req.path}`, { prismaCode: err.code, meta: err.meta, requestId });
        return sendError(res, message, status, code, { requestId, path: req.path, method: req.method });
    }

    if (err instanceof Prisma.PrismaClientValidationError) {
        logger.warn(`[Prisma Validation] ${req.method} ${req.path}`, { error: err.message.slice(0, 200), requestId });
        return sendError(res, 'Datos inválidos para la operación', 400, 'VALIDATION_ERROR', { requestId, path: req.path, method: req.method });
    }

    const httpErr = err as HttpError;
    const statusCode = httpErr.statusCode || httpErr.status || 500;
    const code = httpErr.code || err.name || 'INTERNAL_ERROR';
    const errorMessage = process.env.NODE_ENV === 'production' && statusCode >= 500
        ? 'Error interno del servidor'
        : err.message;
    const context = { requestId, path: req.path, method: req.method, details: httpErr.details as ErrorDetail[] | undefined };
    if (statusCode >= 500) {
        logger.error('Error no manejado', { error: err.message, stack: err.stack, path: req.path, method: req.method, requestId });
    } else {
        logger.warn('Error cliente', { error: err.message, code, statusCode, path: req.path, requestId });
    }
    sendError(res, errorMessage, statusCode, code, context);
};

// Global unhandled rejection trap — Express 4 does NOT catch async rejections
export function installGlobalErrorHandlers() {
    process.on('unhandledRejection', (reason: unknown) => {
        logger.error('Unhandled Promise Rejection', { reason: reason instanceof Error ? reason.message : String(reason), stack: reason instanceof Error ? reason.stack : undefined });
    });
    process.on('uncaughtException', (err: Error) => {
        logger.error('Uncaught Exception — process will exit', { error: err.message, stack: err.stack });
        process.exit(1);
    });
}
