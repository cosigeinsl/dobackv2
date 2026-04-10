/**
 * Utilidades para respuestas API estandarizadas
 * 
 * Formato estándar de respuesta:
 * - Éxito: { success: true, data: T }
 * - Error: { success: false, error: string, code?: string }
 */

import { Response } from 'express';
import { logger } from './logger';

/**
 * Formato estándar de respuesta exitosa
 */
export interface SuccessResponse<T = unknown> {
    success: true;
    data: T;
    timestamp?: string;
}

/** Detalle de error por campo (validación) */
export interface ErrorDetail {
    field?: string;
    message: string;
    code?: string;
}

/** Contexto opcional para enriquecer la respuesta de error (trazabilidad y detalles) */
export interface ErrorContext {
    requestId?: string;
    path?: string;
    method?: string;
    traceId?: string;
    details?: ErrorDetail[];
}

/**
 * Formato estándar de respuesta de error (alineado con api-error-handling)
 * Incluye requestId/path/method para trazabilidad; details para validación.
 */
export interface ErrorResponse {
    success: false;
    error: string;
    code?: string;
    timestamp?: string;
    requestId?: string;
    path?: string;
    method?: string;
    traceId?: string;
    details?: ErrorDetail[];
}

/**
 * Tipo de respuesta API
 */
export type ApiResponse<T = unknown> = SuccessResponse<T> | ErrorResponse;

/**
 * Envía una respuesta exitosa estandarizada
 */
export function sendSuccess<T>(res: Response, data: T, statusCode: number = 200): void {
    const response: SuccessResponse<T> = {
        success: true,
        data,
        timestamp: new Date().toISOString()
    };

    res.status(statusCode).json(response);
}

/**
 * Envía una respuesta de error estandarizada (formato api-error-handling).
 * Incluye requestId, path, method y opcionalmente details para trazabilidad y validación.
 */
export function sendError(
    res: Response,
    error: string | Error,
    statusCode: number = 500,
    code?: string,
    context?: ErrorContext
): void {
    const errorMessage = error instanceof Error ? error.message : error;
    const effectiveCode = code || `ERR_${statusCode}`;

    const response: ErrorResponse = {
        success: false,
        error: errorMessage,
        code: effectiveCode,
        timestamp: new Date().toISOString(),
        ...(context?.requestId && { requestId: context.requestId }),
        ...(context?.path && { path: context.path }),
        ...(context?.method && { method: context.method }),
        ...(context?.traceId && { traceId: context.traceId }),
        ...(context?.details && context.details.length > 0 && { details: context.details }),
    };

    // Log por severidad: 5xx → error, 4xx → warn (nunca exponer stack al cliente)
    if (statusCode >= 500) {
        // Console.error para garantizar visibilidad del stack en Docker logs
        if (error instanceof Error) {
            console.error(`[API_ERROR_500] ${context?.method} ${context?.path}:`, error.message, '\n', error.stack);
        }
        logger.error('Error en API', {
            error: errorMessage,
            code: effectiveCode,
            statusCode,
            requestId: context?.requestId,
            path: context?.path,
            method: context?.method,
            stack: error instanceof Error ? error.stack : undefined,
        });
    } else if (statusCode >= 400) {
        logger.warn('Error cliente API', {
            error: errorMessage,
            code: effectiveCode,
            statusCode,
            requestId: context?.requestId,
            path: context?.path,
        });
    }

    res.status(statusCode).json(response);
}

/**
 * Envía una respuesta de error de validación (400)
 */
export function sendValidationError(res: Response, error: string): void {
    sendError(res, error, 400, 'VALIDATION_ERROR');
}

/**
 * Envía una respuesta de error de autenticación (401)
 */
export function sendUnauthorizedError(res: Response, error: string = 'No autorizado'): void {
    sendError(res, error, 401, 'UNAUTHORIZED');
}

/**
 * Envía una respuesta de error de autorización (403)
 */
export function sendForbiddenError(res: Response, error: string = 'Acceso prohibido'): void {
    sendError(res, error, 403, 'FORBIDDEN');
}

/**
 * Envía una respuesta de error de no encontrado (404)
 */
export function sendNotFoundError(res: Response, resource: string = 'Recurso'): void {
    sendError(res, `${resource} no encontrado`, 404, 'NOT_FOUND');
}

/**
 * Normaliza una respuesta para asegurar formato estándar
 * Si ya está en formato estándar, la retorna tal cual
 * Si no, la envuelve en formato estándar
 */
export function normalizeResponse<T>(data: unknown): SuccessResponse<T> {
    // Si ya está en formato estándar
    if (data && typeof data === 'object' && 'success' in data && 'data' in data) {
        return data as SuccessResponse<T>;
    }

    // Si es un array o objeto directo, envolverlo
    return {
        success: true,
        data: data as T,
        timestamp: new Date().toISOString()
    };
}

/**
 * Middleware helper para envolver respuestas automáticamente
 */
export function wrapResponse<T>(handler: (req: import('express').Request, res: Response) => Promise<T> | T) {
    return async (req: import('express').Request, res: Response, next: import('express').NextFunction) => {
        try {
            const result = await handler(req, res);

            // Si la respuesta ya fue enviada, no hacer nada
            if (res.headersSent) {
                return;
            }

            // Normalizar y enviar respuesta
            const normalized = normalizeResponse(result);
            sendSuccess(res, normalized.data);
        } catch (error: unknown) {
            if (res.headersSent) {
                return next(error);
            }

            const err = error as { statusCode?: number; status?: number; code?: string; name?: string };
            const statusCode = err.statusCode || err.status || 500;
            const code = err.code || err.name;
            sendError(res, error instanceof Error ? error : String(error), statusCode, code);
        }
    };
}
