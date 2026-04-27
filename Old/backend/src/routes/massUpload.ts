import { Request, Response, Router } from 'express';
import multer, { MulterError } from 'multer';
import {
    MassUploadController,
    type MassUploadAuthenticatedRequest,
} from '../controllers/MassUploadController';
import { authenticate } from '../middleware/auth';
import { requireOrg } from '../middleware/requireOrg';
import {
    MASS_UPLOAD_ERROR_CODES,
    MASS_UPLOAD_MAX_FILES,
    MASS_UPLOAD_MAX_TOTAL_BYTES,
    massUploadFilesSchema,
    massUploadTotalBytes,
    sendMassUploadError,
} from '../validation/massUploadSchemas';

const router = Router();

router.use(authenticate);
router.use(requireOrg);

const upload = multer({
    storage: multer.memoryStorage(),
    limits: {
        fileSize: 100 * 1024 * 1024,
        files: MASS_UPLOAD_MAX_FILES,
    },
});
const controller = new MassUploadController();

router.post(
    '/upload-multiple',
    (req: Request, res: Response, next) => {
        upload.fields([
            { name: 'CAN', maxCount: MASS_UPLOAD_MAX_FILES },
            { name: 'GPS', maxCount: MASS_UPLOAD_MAX_FILES },
            { name: 'ESTABILIDAD', maxCount: MASS_UPLOAD_MAX_FILES },
            { name: 'ROTATIVO', maxCount: MASS_UPLOAD_MAX_FILES },
        ])(req, res, (err: unknown) => {
            if (err) {
                if (err instanceof MulterError) {
                    return sendMassUploadError(
                        res,
                        400,
                        MASS_UPLOAD_ERROR_CODES.MULTER_LIMIT,
                        err.message,
                        { multerCode: err.code, field: err.field }
                    );
                }
                const msg = err instanceof Error ? err.message : 'Error en subida';
                return sendMassUploadError(res, 400, MASS_UPLOAD_ERROR_CODES.MULTER_LIMIT, msg);
            }
            next();
        });
    },
    (req: Request, res: Response) => {
        const parsed = massUploadFilesSchema.safeParse(req.files ?? {});
        if (!parsed.success) {
            return sendMassUploadError(
                res,
                400,
                MASS_UPLOAD_ERROR_CODES.INVALID_FILES,
                'Archivos no válidos',
                { issues: parsed.error.flatten() }
            );
        }
        const total = massUploadTotalBytes(parsed.data);
        if (total > MASS_UPLOAD_MAX_TOTAL_BYTES) {
            return sendMassUploadError(
                res,
                400,
                MASS_UPLOAD_ERROR_CODES.TOTAL_SIZE_EXCEEDED,
                `Tamaño total supera ${MASS_UPLOAD_MAX_TOTAL_BYTES / 1024 / 1024} MB`,
                { totalMb: Number((total / 1024 / 1024).toFixed(2)) }
            );
        }
        const out: Record<string, Express.Multer.File[]> = {};
        for (const k of ['CAN', 'GPS', 'ESTABILIDAD', 'ROTATIVO'] as const) {
            const arr = parsed.data[k];
            if (arr?.length) {
                out[k] = arr as unknown as Express.Multer.File[];
            }
        }
        const r = req as MassUploadAuthenticatedRequest & {
            files: Record<string, Express.Multer.File[]>;
        };
        r.files = out;
        return controller.uploadMultipleFiles(r, res);
    }
);

export default router;
