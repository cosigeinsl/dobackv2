import type { Response } from 'express';
import { z } from 'zod';

export const SESION_UPLOAD_ERROR_CODES = {
    INVALID_BODY: 'SESION_UPLOAD_INVALID_BODY',
    INVALID_FILES: 'SESION_UPLOAD_INVALID_FILES',
    MULTER_LIMIT: 'SESION_UPLOAD_MULTER_LIMIT',
    FILE_REJECTED: 'SESION_UPLOAD_FILE_REJECTED',
    ORG_REQUIRED: 'SESION_UPLOAD_ORG_REQUIRED',
    USER_REQUIRED: 'SESION_UPLOAD_USER_REQUIRED',
    VEHICLE_NOT_FOUND: 'SESION_UPLOAD_VEHICLE_NOT_FOUND',
    NO_VALID_DATA: 'SESION_UPLOAD_NO_VALID_DATA',
    PROCESSING_FAILED: 'SESION_UPLOAD_PROCESSING_FAILED',
} as const;

export type SesionUploadErrorCode =
    (typeof SESION_UPLOAD_ERROR_CODES)[keyof typeof SESION_UPLOAD_ERROR_CODES];

const diskFileSchema = z
    .object({
        path: z.string().min(1),
        originalname: z.string().min(1),
        size: z.number().int().nonnegative(),
    })
    .passthrough();

export const sesionUploadBodySchema = z.object({
    vehicleId: z.string().min(1, 'El ID del vehículo es requerido'),
});

export const sesionUploadFilesSchema = z
    .object({
        stabilityFile: z.array(diskFileSchema).max(1).optional(),
        canFile: z.array(diskFileSchema).max(1).optional(),
        gpsFile: z.array(diskFileSchema).max(1).optional(),
        rotativoFile: z.array(diskFileSchema).max(1).optional(),
    })
    .strict()
    .superRefine((data, ctx) => {
        const count = [data.stabilityFile, data.canFile, data.gpsFile, data.rotativoFile].filter(
            (a) => Array.isArray(a) && a.length > 0
        ).length;
        if (count < 1) {
            ctx.addIssue({
                code: z.ZodIssueCode.custom,
                message: 'Envíe al menos uno de: stabilityFile, canFile, gpsFile, rotativoFile',
            });
        }
    });

function buildSesionErrorPayload(
    code: string,
    message: string,
    details?: Record<string, unknown>
): Record<string, unknown> {
    const payload: Record<string, unknown> = {
        success: false,
        message,
        code,
        error: message,
    };
    if (details !== undefined && Object.keys(details).length > 0) {
        payload.details = details;
    }
    return payload;
}

export function sendSesionUploadError(
    res: Response,
    status: number,
    code: SesionUploadErrorCode,
    message: string,
    details?: Record<string, unknown>
): Response {
    return res.status(status).json(buildSesionErrorPayload(code, message, details));
}

export const SESION_DELETE_ERROR_CODES = {
    INVALID_SESSION_ID: 'SESION_DELETE_INVALID_SESSION_ID',
    ORG_REQUIRED: 'SESION_DELETE_ORG_REQUIRED',
    NOT_FOUND: 'SESION_DELETE_NOT_FOUND',
    FAILED: 'SESION_DELETE_FAILED',
} as const;

/** Params `DELETE /api/sesion/:sessionId` — alineado con `Session.id` (UUID). */
export const sesionDeleteParamsSchema = z.object({
    sessionId: z.string().uuid('Identificador de sesión no válido'),
});

export type SesionDeleteErrorCode =
    (typeof SESION_DELETE_ERROR_CODES)[keyof typeof SESION_DELETE_ERROR_CODES];

export function sendSesionDeleteError(
    res: Response,
    status: number,
    code: SesionDeleteErrorCode,
    message: string,
    details?: Record<string, unknown>
): Response {
    return res.status(status).json(buildSesionErrorPayload(code, message, details));
}
