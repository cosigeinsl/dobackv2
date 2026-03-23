import type { Response } from 'express';
import { z } from 'zod';

/** Códigos estables para cliente (3.16 plan auditoría) */
export const UPLOAD_UNIFIED_ERROR_CODES = {
    NO_FILES: 'UPLOAD_UNIFIED_NO_FILES',
    INVALID_FILES: 'UPLOAD_UNIFIED_INVALID_FILES',
    TOTAL_SIZE_EXCEEDED: 'UPLOAD_UNIFIED_TOTAL_SIZE_EXCEEDED',
    AUTH_REQUIRED: 'UPLOAD_UNIFIED_AUTH_REQUIRED',
    MULTER_LIMIT: 'UPLOAD_UNIFIED_MULTER_LIMIT',
    FILE_REJECTED: 'UPLOAD_UNIFIED_FILE_REJECTED',
    PROCESSING_FAILED: 'UPLOAD_UNIFIED_PROCESSING_FAILED',
} as const;

export type UploadUnifiedErrorCode =
    (typeof UPLOAD_UNIFIED_ERROR_CODES)[keyof typeof UPLOAD_UNIFIED_ERROR_CODES];

const fileSchema = z
    .object({
        originalname: z.string().min(1).max(512),
        size: z.number().int().min(0).max(200 * 1024 * 1024),
        buffer: z.instanceof(Buffer),
    })
    .passthrough();

export const UPLOAD_UNIFIED_MAX_FILES = 20;
export const UPLOAD_UNIFIED_MAX_TOTAL_BYTES = 500 * 1024 * 1024;

export const uploadUnifiedFilesSchema = z
    .array(fileSchema)
    .min(1, 'Se requiere al menos un archivo')
    .max(UPLOAD_UNIFIED_MAX_FILES, `Máximo ${UPLOAD_UNIFIED_MAX_FILES} archivos`);

export function sendUploadUnifiedError(
    res: Response,
    status: number,
    code: UploadUnifiedErrorCode,
    message: string,
    details?: Record<string, unknown>
): Response {
    const payload: Record<string, unknown> = {
        success: false,
        message,
        code,
        error: message,
    };
    if (details !== undefined && Object.keys(details).length > 0) {
        payload.details = details;
    }
    return res.status(status).json(payload);
}
