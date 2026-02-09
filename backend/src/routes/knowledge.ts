/**
 * Rutas de Base de Conocimiento: listar, subir, descargar y eliminar documentos PDF por organización.
 */

import express, { Request, Response } from 'express';
import fs from 'fs';
import multer from 'multer';
import path from 'path';
import { authenticate } from '../middleware/auth';
import { requireOrg } from '../middleware/requireOrg';
import { knowledgeService } from '../services/KnowledgeService';
import { sendError, sendNotFoundError, sendValidationError } from '../utils/apiResponse';
import { logger } from '../utils/logger';

const router = express.Router();

router.use(authenticate);
router.use(requireOrg);

const UPLOAD_DIR = path.join(__dirname, '../../uploads/knowledge');

function ensureUploadDir(): void {
    if (!fs.existsSync(UPLOAD_DIR)) {
        fs.mkdirSync(UPLOAD_DIR, { recursive: true });
    }
}

const storage = multer.diskStorage({
    destination: (_req, _file, cb) => {
        ensureUploadDir();
        cb(null, UPLOAD_DIR);
    },
    filename: (_req, file, cb) => {
        const safe = Buffer.from(file.originalname, 'latin1').toString('utf8').replace(/[^a-zA-Z0-9._-]/g, '_');
        cb(null, `${Date.now()}-${safe}`);
    },
});

const upload = multer({
    storage,
    limits: { fileSize: 20 * 1024 * 1024 }, // 20 MB
    fileFilter: (_req, file, cb) => {
        const ext = (path.extname(file.originalname) || '').toLowerCase();
        const ok = file.mimetype === 'application/pdf' || ext === '.pdf';
        if (ok) {
            cb(null, true);
        } else {
            cb(new Error('Solo se permiten archivos PDF') as any, false);
        }
    },
});

/**
 * GET /api/knowledge
 * Listar documentos de la organización.
 */
router.get('/', async (req: Request, res: Response) => {
    try {
        const organizationId = (req as any).user?.organizationId ?? (req as any).orgId;
        if (!organizationId) {
            return sendValidationError(res, 'Organización no definida');
        }
        const documents = await knowledgeService.listDocuments(organizationId);
        res.json({ success: true, data: documents });
    } catch (error: any) {
        logger.error('[KnowledgeAPI] Error listando documentos', { error: error.message });
        sendError(res, 'Error al listar documentos', 500);
    }
});

/**
 * POST /api/knowledge/upload
 * Subir un documento PDF (multipart: file, name, type).
 */
router.post('/upload', upload.single('file'), async (req: Request, res: Response) => {
    try {
        const organizationId = (req as any).user?.organizationId ?? (req as any).orgId;
        if (!organizationId) {
            if ((req as any).file?.path && fs.existsSync((req as any).file.path)) {
                fs.unlinkSync((req as any).file.path);
            }
            return sendValidationError(res, 'Organización no definida');
        }
        const file = (req as any).file;
        if (!file) {
            return sendValidationError(res, 'No se proporcionó archivo');
        }
        const name = (req.body?.name as string) || file.originalname;
        const type = (req.body?.type as string) || 'Todos';
        const doc = await knowledgeService.createDocument(organizationId, name, type, file);
        res.status(201).json({ success: true, data: doc, message: 'Documento subido correctamente' });
    } catch (error: any) {
        const file = (req as any).file;
        if (file?.path && fs.existsSync(file.path)) {
            try {
                fs.unlinkSync(file.path);
            } catch (unlinkErr) {
                logger.warn('[KnowledgeAPI] No se pudo eliminar archivo temporal tras error', { path: file.path, error: (unlinkErr as Error).message });
            }
        }
        logger.error('[KnowledgeAPI] Error subiendo documento', { error: error.message });
        sendError(res, error.message || 'Error al subir documento', 500);
    }
});

/**
 * GET /api/knowledge/documents/:id/download
 * Descargar un documento (verificando organización).
 */
router.get('/documents/:id/download', async (req: Request, res: Response) => {
    try {
        const organizationId = (req as any).user?.organizationId ?? (req as any).orgId;
        if (!organizationId) {
            return sendValidationError(res, 'Organización no definida');
        }
        const { id } = req.params;
        const result = await knowledgeService.getDocumentById(id, organizationId);
        if (!result) {
            return sendNotFoundError(res, 'Documento');
        }
        res.setHeader('Content-Type', result.mimeType || 'application/pdf');
        res.setHeader('Content-Disposition', `inline; filename="${encodeURIComponent(result.name)}"`);
        res.sendFile(result.filePath);
    } catch (error: any) {
        logger.error('[KnowledgeAPI] Error descargando documento', { id: req.params.id, error: error.message });
        sendError(res, 'Error al descargar documento', 500);
    }
});

/**
 * DELETE /api/knowledge/documents/:id
 * Eliminar un documento.
 */
router.delete('/documents/:id', async (req: Request, res: Response) => {
    try {
        const organizationId = (req as any).user?.organizationId ?? (req as any).orgId;
        if (!organizationId) {
            return sendValidationError(res, 'Organización no definida');
        }
        const { id } = req.params;
        const deleted = await knowledgeService.deleteDocument(id, organizationId);
        if (!deleted) {
            return sendNotFoundError(res, 'Documento');
        }
        res.json({ success: true, message: 'Documento eliminado' });
    } catch (error: any) {
        logger.error('[KnowledgeAPI] Error eliminando documento', { id: req.params.id, error: error.message });
        sendError(res, 'Error al eliminar documento', 500);
    }
});

export default router;
