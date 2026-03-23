import type { Response } from 'express';
import { z } from 'zod';

export const MASS_UPLOAD_ERROR_CODES = {
    INVALID_FILES: 'MASS_UPLOAD_INVALID_FILES',
    TOTAL_SIZE_EXCEEDED: 'MASS_UPLOAD_TOTAL_SIZE_EXCEEDED',
    MULTER_LIMIT: 'MASS_UPLOAD_MULTER_LIMIT',
    ORG_REQUIRED: 'MASS_UPLOAD_ORG_REQUIRED',
    USER_REQUIRED: 'MASS_UPLOAD_USER_REQUIRED',
    PROCESSING_FAILED: 'MASS_UPLOAD_PROCESSING_FAILED',
} as const;

export type MassUploadErrorCode =
    (typeof MASS_UPLOAD_ERROR_CODES)[keyof typeof MASS_UPLOAD_ERROR_CODES];

export const MASS_UPLOAD_MAX_FILES = 20;
export const MASS_UPLOAD_MAX_FILE_BYTES = 100 * 1024 * 1024;
export const MASS_UPLOAD_MAX_TOTAL_BYTES = 500 * 1024 * 1024;

const multerFileSchema = z
    .object({
        originalname: z.string().min(1).max(512),
        size: z.number().int().min(0).max(MASS_UPLOAD_MAX_FILE_BYTES),
        buffer: z.instanceof(Buffer),
    })
    .passthrough();

const fieldArray = z.array(multerFileSchema).max(MASS_UPLOAD_MAX_FILES);

export const massUploadFilesSchema = z
    .object({
        CAN: fieldArray.optional(),
        GPS: fieldArray.optional(),
        ESTABILIDAD: fieldArray.optional(),
        ROTATIVO: fieldArray.optional(),
    })
    .strict()
    .superRefine((data, ctx) => {
        const groups = [data.CAN, data.GPS, data.ESTABILIDAD, data.ROTATIVO].filter(
            (g): g is z.infer<typeof multerFileSchema>[] => Array.isArray(g) && g.length > 0
        );
        if (groups.length === 0) {
            ctx.addIssue({
                code: z.ZodIssueCode.custom,
                message: 'Envíe al menos un archivo en CAN, GPS, ESTABILIDAD o ROTATIVO',
            });
            return;
        }
        const total = groups.reduce((s, arr) => s + arr.length, 0);
        if (total < 1 || total > MASS_UPLOAD_MAX_FILES) {
            ctx.addIssue({
                code: z.ZodIssueCode.custom,
                message: `Entre 1 y ${MASS_UPLOAD_MAX_FILES} archivos en total (recibidos: ${total})`,
            });
        }
    });

export function sendMassUploadError(
    res: Response,
    status: number,
    code: MassUploadErrorCode,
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

export function massUploadTotalBytes(data: z.infer<typeof massUploadFilesSchema>): number {
    let sum = 0;
    for (const key of ['CAN', 'GPS', 'ESTABILIDAD', 'ROTATIVO'] as const) {
        const arr = data[key];
        if (arr) {
            for (const f of arr) {
                sum += f.size;
            }
        }
    }
    return sum;
}
