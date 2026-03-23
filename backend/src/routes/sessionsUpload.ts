import { PrismaClient } from '@prisma/client';
import { Request, Response, Router } from 'express';
import fs from 'fs';
import multer, { MulterError } from 'multer';
import path from 'path';
import { SessionsUploadController } from '../controllers/SessionsUploadController';
import { authenticate } from '../middleware/auth';
import { requireOrg } from '../middleware/requireOrg';
import { logger } from '../utils/logger';
import {
    SESION_DELETE_ERROR_CODES,
    SESION_UPLOAD_ERROR_CODES,
    sendSesionDeleteError,
    sendSesionUploadError,
    sesionUploadBodySchema,
    sesionUploadFilesSchema,
    sesionDeleteParamsSchema,
} from '../validation/sesionUploadSchemas';

// Importar funciones del nuevo controlador
import {
    downloadFile,
    readFileHeader,
    searchRelatedFiles,
    testEndpoint
} from '../controllers/fileSearchController';

const router = Router();
const prisma = new PrismaClient();

// Configuración de multer
const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        const uploadDir = path.join(process.cwd(), 'uploads', 'sessions');
        fs.mkdirSync(uploadDir, { recursive: true });
        cb(null, uploadDir);
    },
    filename: (req, file, cb) => {
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9);
        cb(null, file.fieldname + '-' + uniqueSuffix + path.extname(file.originalname));
    }
});
const upload = multer({
    storage,
    fileFilter: (req, file, cb) => {
        // Aceptar archivos .txt y .csv
        if (
            file.mimetype === 'text/plain' ||
            file.mimetype === 'text/csv' ||
            file.originalname.endsWith('.txt') ||
            file.originalname.endsWith('.csv')
        ) {
            cb(null, true);
        } else {
            cb(new Error('Solo se permiten archivos .txt y .csv'));
        }
    },
    limits: {
        fileSize: 500 * 1024 * 1024 // 500MB
    }
});

const controller = new SessionsUploadController();

// Middleware de logging
router.use((req, res, next) => {
    logger.info('Acceso a ruta de subida de sesión:', {
        method: req.method,
        path: req.path,
        files: req.files,
        body: req.body
    });
    next();
});

// Todas las rutas requieren autenticación y organización (PR-1.3 2026-03)
router.use(authenticate);
router.use(requireOrg);

router.get('/test', testEndpoint);
router.post('/search-related-files', searchRelatedFiles);
router.get('/read-file-header', readFileHeader);
router.get('/download-file', downloadFile);

router.post(
    '/upload',
    (req: Request, res: Response, next) => {
        upload.fields([
            { name: 'stabilityFile', maxCount: 1 },
            { name: 'canFile', maxCount: 1 },
            { name: 'gpsFile', maxCount: 1 },
            { name: 'rotativoFile', maxCount: 1 },
        ])(req, res, (err: unknown) => {
            if (err instanceof MulterError) {
                return sendSesionUploadError(
                    res,
                    400,
                    SESION_UPLOAD_ERROR_CODES.MULTER_LIMIT,
                    err.message,
                    { multerCode: err.code, field: err.field }
                );
            }
            if (err instanceof Error) {
                return sendSesionUploadError(
                    res,
                    400,
                    SESION_UPLOAD_ERROR_CODES.FILE_REJECTED,
                    err.message
                );
            }
            next();
        });
    },
    (req: Request, res: Response, next) => {
        const body = sesionUploadBodySchema.safeParse(req.body);
        if (!body.success) {
            return sendSesionUploadError(
                res,
                400,
                SESION_UPLOAD_ERROR_CODES.INVALID_BODY,
                'Datos de formulario no válidos',
                { issues: body.error.flatten() }
            );
        }
        const filesParsed = sesionUploadFilesSchema.safeParse(req.files ?? {});
        if (!filesParsed.success) {
            return sendSesionUploadError(
                res,
                400,
                SESION_UPLOAD_ERROR_CODES.INVALID_FILES,
                'Archivos no válidos o falta al menos un archivo',
                { issues: filesParsed.error.flatten() }
            );
        }
        next();
    },
    controller.uploadSessionData.bind(controller)
);

router.delete('/:sessionId', async (req, res) => {
    try {
        const paramsParsed = sesionDeleteParamsSchema.safeParse(req.params);
        if (!paramsParsed.success) {
            return sendSesionDeleteError(
                res,
                400,
                SESION_DELETE_ERROR_CODES.INVALID_SESSION_ID,
                'Identificador de sesión no válido',
                { issues: paramsParsed.error.flatten() }
            );
        }
        const { sessionId } = paramsParsed.data;
        const organizationId = (req as Request & { orgId?: string }).orgId;

        if (!organizationId) {
            return sendSesionDeleteError(
                res,
                401,
                SESION_DELETE_ERROR_CODES.ORG_REQUIRED,
                'Organización no determinada'
            );
        }

        const session = await prisma.session.findFirst({
            where: {
                id: sessionId,
                organizationId
            }
        });

        if (!session) {
            return sendSesionDeleteError(
                res,
                404,
                SESION_DELETE_ERROR_CODES.NOT_FOUND,
                'Sesión no encontrada o no autorizada'
            );
        }

        await prisma.$transaction([
            prisma.stabilityMeasurement.deleteMany({ where: { sessionId } }),
            prisma.canMeasurement.deleteMany({ where: { sessionId } }),
            prisma.gpsMeasurement.deleteMany({ where: { sessionId } }),
            prisma.stability_events.deleteMany({ where: { session_id: sessionId } }),
            prisma.session.delete({ where: { id: sessionId } })
        ]);

        logger.info(`Sesión eliminada: ${sessionId}`);
        return res.status(200).json({
            success: true,
            message: 'Sesión eliminada correctamente',
            code: 'SESION_DELETE_OK',
            data: { sessionId }
        });
    } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : 'Error desconocido';
        logger.error('Error eliminando sesión:', { error: msg });
        return sendSesionDeleteError(
            res,
            500,
            SESION_DELETE_ERROR_CODES.FAILED,
            'Error interno del servidor',
            process.env.NODE_ENV === 'production' ? undefined : { cause: msg }
        );
    }
});

export default router;
