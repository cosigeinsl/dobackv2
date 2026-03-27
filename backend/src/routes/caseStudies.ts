/**
 * Case Studies Routes - Endpoints para Casos de Estudio
 * 
 * @routes
 * GET    /api/case-studies          - Listar casos de estudio con filtros
 * GET    /api/case-studies/stats    - Estadísticas de casos
 * GET    /api/case-studies/:id      - Obtener caso específico
 * POST   /api/case-studies          - Crear nuevo caso
 * PUT    /api/case-studies/:id      - Actualizar caso
 * DELETE /api/case-studies/:id      - Eliminar caso
 * POST   /api/case-studies/:id/favorite - Toggle favorito
 * 
 * @date 2026-01-13
 */

import { Request, Response, Router } from 'express';
import pool from '../config/database';
import { authenticate } from '../middleware/auth';
import { requireFormacion } from '../middleware/requireFormacion';
import { requireOrg } from '../middleware/requireOrg';
import { CaseStudyService } from '../services/CaseStudyService';
import { logger } from '../utils/logger';

const router = Router();
const caseStudyService = new CaseStudyService(pool);

// Middleware de autenticación, organización y formación habilitada
router.use(authenticate);
router.use(requireOrg);
router.use(requireFormacion);

/**
 * GET /api/case-studies/stats
 * Obtener estadísticas de casos de estudio
 */
router.get('/stats', async (req: Request, res: Response) => {
    try {
        const organizationId = req.orgId;

        if (!organizationId) {
            return res.status(400).json({
                success: false,
                error: 'Organization ID requerido'
            });
        }

        const stats = await caseStudyService.getStatistics(organizationId);

        res.json({
            success: true,
            data: stats
        });
    } catch (error: unknown) {
        logger.error('❌ Error obteniendo estadísticas de casos:', error);
        res.status(500).json({
            success: false,
            error: 'Error obteniendo estadísticas',
            details: error instanceof Error ? error.message : String(error)
        });
    }
});

/**
 * GET /api/case-studies
 * Listar casos de estudio con filtros
 * 
 * Query params:
 * - type: string (buena-practica | error-comun | caso-critico)
 * - vehicleId: string
 * - isFavorite: boolean
 * - tags: string[] (comma separated)
 * - searchQuery: string
 * - minScore: number
 * - maxScore: number
 * - limit: number (default: 20)
 * - offset: number (default: 0)
 */
router.get('/', async (req: Request, res: Response) => {
    try {
        const organizationId = req.orgId;

        if (!organizationId) {
            return res.status(400).json({
                success: false,
                error: 'Organization ID requerido'
            });
        }

        // Parsear filtros desde query params
        const filters: {
            organizationId: string;
            type?: string;
            vehicleId?: string;
            isFavorite?: boolean;
            tags?: string[];
            searchQuery?: string;
            minScore?: number;
            maxScore?: number;
            limit: number;
            offset: number;
        } = {
            organizationId,
            type: req.query.type as string | undefined,
            vehicleId: req.query.vehicleId as string | undefined,
            isFavorite: req.query.isFavorite === 'true' ? true : req.query.isFavorite === 'false' ? false : undefined,
            searchQuery: req.query.searchQuery as string | undefined,
            minScore: req.query.minScore ? parseInt(req.query.minScore as string, 10) : undefined,
            maxScore: req.query.maxScore ? parseInt(req.query.maxScore as string, 10) : undefined,
            limit: req.query.limit ? parseInt(req.query.limit as string, 10) : 20,
            offset: req.query.offset ? parseInt(req.query.offset as string, 10) : 0
        };

        // Parsear tags (puede venir como string separado por comas)
        if (req.query.tags) {
            filters.tags = typeof req.query.tags === 'string'
                ? req.query.tags.split(',').map(t => t.trim())
                : (req.query.tags as string[]);
        }

        const result = await caseStudyService.listCaseStudies(filters);

        res.json({
            success: true,
            data: result.cases,
            pagination: {
                total: result.total,
                limit: filters.limit,
                offset: filters.offset,
                hasMore: (filters.offset + filters.limit) < result.total
            }
        });
    } catch (error: unknown) {
        logger.error('❌ Error listando casos de estudio:', error);
        res.status(500).json({
            success: false,
            error: 'Error listando casos',
            details: error instanceof Error ? error.message : String(error)
        });
    }
});

/**
 * GET /api/case-studies/:id
 * Obtener caso de estudio específico
 */
router.get('/:id', async (req: Request, res: Response) => {
    try {
        const { id } = req.params;
        const organizationId = req.orgId;

        if (!organizationId) {
            return res.status(400).json({
                success: false,
                error: 'Organization ID requerido'
            });
        }

        const caseStudy = await caseStudyService.getCaseStudyById(id, organizationId);

        if (!caseStudy) {
            return res.status(404).json({
                success: false,
                error: 'Caso de estudio no encontrado'
            });
        }

        res.json({
            success: true,
            data: caseStudy
        });
    } catch (error: unknown) {
        logger.error('❌ Error obteniendo caso de estudio:', error);
        res.status(500).json({
            success: false,
            error: 'Error obteniendo caso',
            details: error instanceof Error ? error.message : String(error)
        });
    }
});

/**
 * POST /api/case-studies
 * Crear nuevo caso de estudio
 * 
 * Body:
 * - title: string (requerido)
 * - description: string
 * - type: 'buena-practica' | 'error-comun' | 'caso-critico' (requerido)
 * - tags: string[]
 * - score: number (0-100)
 * - sessionId: string (UUID de sesión)
 * - vehicleId: string (requerido)
 * - vehicleName: string
 * - eventCount: number
 * - duration: number (segundos)
 * - distance: number (km)
 * - avgSpeed: number
 * - maxSpeed: number
 * - rotativoTime: number (segundos)
 * - sessionDate: ISO date string
 * - thumbnailUrl: string
 * - isFavorite: boolean
 */
router.post('/', async (req: Request, res: Response) => {
    try {
        const user = req.user;
        const organizationId = req.orgId;
        const userId = user?.id;

        if (!organizationId) {
            return res.status(400).json({
                success: false,
                error: 'Organization ID requerido'
            });
        }

        // Validar campos requeridos
        const { title, type, vehicleId } = req.body;

        if (!title || !type || !vehicleId) {
            return res.status(400).json({
                success: false,
                error: 'Faltan campos requeridos: title, type, vehicleId'
            });
        }

        // Validar tipo
        const validTypes = ['buena-practica', 'error-comun', 'caso-critico'];
        if (!validTypes.includes(type)) {
            return res.status(400).json({
                success: false,
                error: `Tipo inválido. Debe ser uno de: ${validTypes.join(', ')}`
            });
        }

        // Convertir sessionDate de string ISO a Date si viene como string
        let sessionDate = req.body.sessionDate;
        if (sessionDate && typeof sessionDate === 'string') {
            try {
                sessionDate = new Date(sessionDate);
                // Validar que la fecha sea válida
                if (isNaN(sessionDate.getTime())) {
                    logger.warn('⚠️ Fecha de sesión inválida, usando null:', req.body.sessionDate);
                    sessionDate = null;
                }
            } catch (error) {
                logger.warn('⚠️ Error parseando fecha de sesión, usando null:', error);
                sessionDate = null;
            }
        }

        const params = {
            ...req.body,
            sessionDate: sessionDate || undefined,
            createdBy: userId,
            organizationId
        };

        const caseStudy = await caseStudyService.createCaseStudy(params);

        res.status(201).json({
            success: true,
            data: caseStudy,
            message: 'Caso de estudio creado correctamente'
        });
    } catch (error: unknown) {
        logger.error('❌ Error creando caso de estudio:', error);
        res.status(500).json({
            success: false,
            error: 'Error creando caso',
            details: error instanceof Error ? error.message : String(error)
        });
    }
});

/**
 * PUT /api/case-studies/:id
 * Actualizar caso de estudio
 */
router.put('/:id', async (req: Request, res: Response) => {
    try {
        const { id } = req.params;
        const organizationId = req.orgId;

        if (!organizationId) {
            return res.status(400).json({
                success: false,
                error: 'Organization ID requerido'
            });
        }

        // Validar que el caso exista
        const existing = await caseStudyService.getCaseStudyById(id, organizationId);
        if (!existing) {
            return res.status(404).json({
                success: false,
                error: 'Caso de estudio no encontrado'
            });
        }

        const updates = req.body;
        const updated = await caseStudyService.updateCaseStudy(id, organizationId, updates);

        res.json({
            success: true,
            data: updated,
            message: 'Caso de estudio actualizado correctamente'
        });
    } catch (error: unknown) {
        logger.error('❌ Error actualizando caso de estudio:', error);
        res.status(500).json({
            success: false,
            error: 'Error actualizando caso',
            details: error instanceof Error ? error.message : String(error)
        });
    }
});

/**
 * DELETE /api/case-studies/:id
 * Eliminar caso de estudio
 */
router.delete('/:id', async (req: Request, res: Response) => {
    try {
        const { id } = req.params;
        const user = req.user;
        const organizationId = req.orgId;
        const userRole = user?.role;

        if (!organizationId) {
            return res.status(400).json({
                success: false,
                error: 'Organization ID requerido'
            });
        }

        // ADMIN o MANAGER de la organización pueden eliminar (el caso ya está filtrado por org)
        const canDelete = userRole === 'ADMIN' || userRole === 'MANAGER';
        if (!canDelete) {
            return res.status(403).json({
                success: false,
                error: 'No tienes permiso para eliminar casos de estudio'
            });
        }

        // Validar que el caso exista
        const existing = await caseStudyService.getCaseStudyById(id, organizationId);
        if (!existing) {
            return res.status(404).json({
                success: false,
                error: 'Caso de estudio no encontrado'
            });
        }

        await caseStudyService.deleteCaseStudy(id, organizationId);

        res.json({
            success: true,
            message: 'Caso de estudio eliminado correctamente'
        });
    } catch (error: unknown) {
        logger.error('❌ Error eliminando caso de estudio:', error);
        res.status(500).json({
            success: false,
            error: 'Error eliminando caso',
            details: error instanceof Error ? error.message : String(error)
        });
    }
});

/**
 * POST /api/case-studies/:id/favorite
 * Toggle favorito en caso de estudio
 */
router.post('/:id/favorite', async (req: Request, res: Response) => {
    try {
        const { id } = req.params;
        const organizationId = req.orgId;

        if (!organizationId) {
            return res.status(400).json({
                success: false,
                error: 'Organization ID requerido'
            });
        }

        const updated = await caseStudyService.toggleFavorite(id, organizationId);

        res.json({
            success: true,
            data: updated,
            message: updated.isFavorite ? 'Añadido a favoritos' : 'Eliminado de favoritos'
        });
    } catch (error: unknown) {
        logger.error('❌ Error toggleando favorito:', error);
        res.status(500).json({
            success: false,
            error: 'Error actualizando favorito',
            details: error instanceof Error ? error.message : String(error)
        });
    }
});

export default router;
