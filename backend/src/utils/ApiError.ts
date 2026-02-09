/** Detalle de error por campo (validación) */
export interface ApiErrorDetail {
    field?: string;
    message: string;
    code?: string;
}

/**
 * Clase para errores de API (formato estándar: code, statusCode, details).
 * toJSON() devuelve formato compatible con ErrorResponse (success, error, code, details).
 */
export class ApiError extends Error {
    statusCode: number;
    isOperational: boolean;
    /** Código de error estándar (VALIDATION_ERROR, NOT_FOUND, UNAUTHORIZED, etc.) */
    code: string;
    /** Detalles por campo para errores de validación */
    details?: ApiErrorDetail[];

    constructor(
        statusCode: number,
        message: string,
        isOperational = true,
        stack = '',
        code?: string,
        details?: ApiErrorDetail[]
    ) {
        super(message);
        this.statusCode = statusCode;
        this.isOperational = isOperational;
        this.code = code ?? statusCodeToDefaultCode(statusCode);
        this.details = details;

        if (stack) {
            this.stack = stack;
        } else {
            Error.captureStackTrace(this, this.constructor);
        }
    }

    static badRequest(message: string, details?: ApiErrorDetail[]) {
        return new ApiError(400, message, true, '', 'BAD_REQUEST', details);
    }

    static unauthorized(message: string) {
        return new ApiError(401, message, true, '', 'UNAUTHORIZED');
    }

    static forbidden(message: string) {
        return new ApiError(403, message, true, '', 'FORBIDDEN');
    }

    static notFound(message: string) {
        return new ApiError(404, message, true, '', 'NOT_FOUND');
    }

    static conflict(message: string) {
        return new ApiError(409, message, true, '', 'CONFLICT');
    }

    static validationError(message: string, code = 'VALIDATION_ERROR', details?: ApiErrorDetail[]): ApiError {
        return new ApiError(422, message, true, '', code, details);
    }

    static tooManyRequests(message = 'Too Many Requests', code = 'TOO_MANY_REQUESTS'): ApiError {
        return new ApiError(429, message, true, '', code);
    }

    static internal(message: string) {
        return new ApiError(500, message, false, '', 'INTERNAL_ERROR');
    }

    static notImplemented(message = 'Not Implemented', code = 'NOT_IMPLEMENTED'): ApiError {
        return new ApiError(501, message, true, '', code);
    }

    static serviceUnavailable(
        message = 'Service Unavailable',
        code = 'SERVICE_UNAVAILABLE'
    ): ApiError {
        return new ApiError(503, message, true, '', code);
    }

    /** Respuesta JSON estándar (compatible con frontend: success, error, code; opcional details) */
    toJSON() {
        const body: { success: false; error: string; code: string; details?: ApiErrorDetail[] } = {
            success: false,
            error: this.message,
            code: this.code,
        };
        if (this.details && this.details.length > 0) {
            body.details = this.details;
        }
        return body;
    }
}

function statusCodeToDefaultCode(status: number): string {
    const map: Record<number, string> = {
        400: 'BAD_REQUEST',
        401: 'UNAUTHORIZED',
        403: 'FORBIDDEN',
        404: 'NOT_FOUND',
        409: 'CONFLICT',
        422: 'VALIDATION_ERROR',
        429: 'RATE_LIMITED',
        500: 'INTERNAL_ERROR',
        501: 'NOT_IMPLEMENTED',
        503: 'SERVICE_UNAVAILABLE',
    };
    return map[status] ?? 'INTERNAL_ERROR';
}
