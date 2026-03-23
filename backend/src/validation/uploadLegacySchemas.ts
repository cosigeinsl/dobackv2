import type { Response } from 'express';
import { z } from 'zod';

export const UPLOAD_LEGACY_ERROR_CODES = {
    INVALID_BODY: 'UPLOAD_LEGACY_INVALID_BODY',
} as const;

/** POST /api/admin/regenerate-all-events — sin propiedades en el JSON (rechaza cuerpo con claves extra). */
export const uploadLegacyEmptyJsonBodySchema = z.object({}).strict();

/**
 * POST /api/admin/process-all-cmadrid — solo `config` opcional (objeto clave→valor JSON-serializable).
 */
export const uploadLegacyProcessAllCmadridBodySchema = z
    .object({
        config: z.record(z.string(), z.unknown()).optional(),
    })
    .strict();

export function sendUploadLegacyError(
    res: Response,
    status: number,
    code: (typeof UPLOAD_LEGACY_ERROR_CODES)[keyof typeof UPLOAD_LEGACY_ERROR_CODES],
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
