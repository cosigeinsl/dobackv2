/**
 * Rutas para generación de informes de formación
 */

import * as fs from 'fs/promises';
import * as path from 'path';
import { Router, Request, Response } from 'express';
import { authenticate } from '../middleware/auth';
import { requireFormacion } from '../middleware/requireFormacion';
import { requireOrg } from '../middleware/requireOrg';
import { FormacionReportService, FormacionReportConfig } from '../services/FormacionReportService';
import { logger } from '../utils/logger';

const router = Router();

// Aplicar middleware de autenticación, organización y formación habilitada
router.use(authenticate);
router.use(requireOrg);
router.use(requireFormacion);

/**
 * GET /api/formacion/reports/download/:fileName
 * Descarga un informe generado (PDF o Word)
 */
router.get('/download/:fileName', async (req: Request, res: Response) => {
    try {
        const { fileName } = req.params;
        if (!fileName || fileName.includes('..') || fileName.includes('/') || fileName.includes('\\')) {
            return res.status(400).json({ success: false, error: 'Nombre de archivo inválido' });
        }
        const reportsDir = process.env.REPORTS_DIR || path.resolve('./reports');
        const filePath = path.join(reportsDir, fileName);
        const resolvedPath = path.resolve(filePath);
        const resolvedDir = path.resolve(reportsDir);
        if (!resolvedPath.startsWith(resolvedDir)) {
            return res.status(403).json({ success: false, error: 'Acceso denegado' });
        }
        try {
            await fs.access(resolvedPath);
        } catch {
            return res.status(404).json({ success: false, error: 'Archivo no encontrado' });
        }
        res.download(resolvedPath, fileName, (err) => {
            if (err) {
                logger.error('Error descargando informe formación', { error: err, fileName });
                if (!res.headersSent) {
                    res.status(500).json({ success: false, error: 'Error descargando archivo' });
                }
            }
        });
    } catch (error: unknown) {
        logger.error('Error en descarga de informe formación', { error: error instanceof Error ? error.message : error, fileName: req.params.fileName });
        res.status(500).json({ success: false, error: 'Error interno del servidor' });
    }
});

/**
 * POST /api/formacion/reports/generate
 * Genera un informe avanzado para formación (PDF o Word)
 */
router.post('/generate', async (req: Request, res: Response) => {
    try {
        const orgId = req.orgId;
        if (!orgId) return res.status(401).json({ success: false, error: 'Organization context required' });
        const { type, sessionIds, format, options } = req.body;

        // Validar parámetros
        if (!type || !['visor', 'comparison'].includes(type)) {
            return res.status(400).json({
                success: false,
                error: 'Tipo de informe inválido. Debe ser "visor" o "comparison"'
            });
        }

        if (!sessionIds || !Array.isArray(sessionIds) || sessionIds.length === 0) {
            return res.status(400).json({
                success: false,
                error: 'Se requiere al menos un sessionId'
            });
        }

        if (type === 'comparison' && sessionIds.length !== 2) {
            return res.status(400).json({
                success: false,
                error: 'El tipo "comparison" requiere exactamente 2 sessionIds'
            });
        }

        if (!format || !['pdf', 'word'].includes(format)) {
            return res.status(400).json({
                success: false,
                error: 'Formato inválido. Debe ser "pdf" o "word"'
            });
        }

        logger.info('Generando informe de formación', {
            type,
            sessionIds,
            format,
            organizationId: orgId
        });

        const config: FormacionReportConfig = {
            type,
            sessionIds,
            format,
            organizationId: orgId,
            options: {
                includeMetrics: true,
                includeEvents: true,
                includeCharts: true,
                includeMaps: true,
                includeNarratives: true,
                includeAnalysis: true,
                includeComparison: type === 'comparison',
                ...options
            }
        };

        const result = await FormacionReportService.generateReport(config);

        logger.info('Informe de formación generado exitosamente', {
            filePath: result.filePath,
            size: result.size,
            type,
            format
        });

        res.json({
            success: true,
            data: result
        });
    } catch (error: unknown) {
        logger.error('Error generando informe de formación', {
            error: error instanceof Error ? error.message : error,
            stack: error instanceof Error ? error.stack : undefined,
            body: req.body
        });

        res.status(500).json({
            success: false,
            error: 'Error interno del servidor',
            message: error instanceof Error ? error.message : 'Error desconocido'
        });
    }
});

export default router;
