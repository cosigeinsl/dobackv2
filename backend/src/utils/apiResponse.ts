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
export interface SuccessResponse<T = any> {
    success: true;
    data: T;
    timestamp?: string;
}

/**
 * Formato estándar de respuesta de error
 */
export interface ErrorResponse {
    success: false;
    error: string;
    code?: string;
    timestamp?: string;
}

/**
 * Tipo de respuesta API
 */
export type ApiResponse<T = any> = SuccessResponse<T> | ErrorResponse;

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
 * Envía una respuesta de error estandarizada
 */
export function sendError(
    res: Response,
    error: string | Error,
    statusCode: number = 500,
    code?: string
): void {
    const errorMessage = error instanceof Error ? error.message : error;
    
    const response: ErrorResponse = {
        success: false,
        error: errorMessage,
        code: code || `ERR_${statusCode}`,
        timestamp: new Date().toISOString()
    };
    
    // Log error para debugging
    if (statusCode >= 500) {
        logger.error('Error en API', {
            error: errorMessage,
            code: response.code,
            statusCode,
            stack: error instanceof Error ? error.stack : undefined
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
export function normalizeResponse<T>(data: any): SuccessResponse<T> {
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
export function wrapResponse<T>(handler: (req: any, res: Response) => Promise<T> | T) {
    return async (req: any, res: Response, next: any) => {
        try {
            const result = await handler(req, res);
            
            // Si la respuesta ya fue enviada, no hacer nada
            if (res.headersSent) {
                return;
            }
            
            // Normalizar y enviar respuesta
            const normalized = normalizeResponse(result);
            sendSuccess(res, normalized.data);
        } catch (error: any) {
            if (res.headersSent) {
                return next(error);
            }
            
            const statusCode = error.statusCode || error.status || 500;
            const code = error.code || error.name;
            sendError(res, error, statusCode, code);
        }
    };
}
