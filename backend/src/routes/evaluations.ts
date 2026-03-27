/**
 * Evaluations Routes - Endpoints para evaluaciones de sesiones
 * 
 * @version 2.0 - SEGURO con Pool
 * @date 2026-01-13
 */

import { Router, Request, Response } from 'express';
import { Pool } from 'pg';
import { authenticate } from '../middleware/auth';
import { requireFormacionCompleta } from '../middleware/requireFormacionCompleta';
import { requireOrg } from '../middleware/requireOrg';
import { EvaluationService } from '../services/EvaluationService';
import { ConductorService } from '../services/ConductorService';
import { prisma } from '../lib/prisma';
import { logger } from '../utils/logger';

const router = Router();

// Obtener instancia del pool desde app.locals
const getService = (req: Request): EvaluationService => {
    const pool: Pool = req.app.locals.pool;
    return new EvaluationService(pool);
};

const getConductorService = (req: Request): ConductorService => {
    const pool: Pool = req.app.locals.pool;
    return new ConductorService(pool);
};

// Middleware: solo org Formación (no Demo)
router.use(authenticate);
router.use(requireOrg);
router.use(requireFormacionCompleta);

/**
 * GET /api/evaluations
 * Listar evaluaciones con filtros
 */
router.get('/', async (req: Request, res: Response) => {
    try {
        const organizationId = req.orgId;

        if (!organizationId) {
            return res.status(401).json({
                success: false,
                message: 'Organization ID requerido'
            });
        }

        const filters = {
            organizationId,
            instructorId: req.query.instructorId as string,
            conductorId: req.query.conductorId as string,
            status: req.query.status as 'aprobado' | 'mejorable' | 'suspendido' | undefined,
            minScore: req.query.minScore ? Number(req.query.minScore) : undefined,
            maxScore: req.query.maxScore ? Number(req.query.maxScore) : undefined,
            startDate: req.query.startDate as string,
            endDate: req.query.endDate as string,
            limit: req.query.limit ? Number(req.query.limit) : 20,
            offset: req.query.offset ? Number(req.query.offset) : 0
        };

        const service = getService(req);
        const result = await service.listEvaluations(filters);

        res.json({
            success: true,
            data: result.evaluations,
            total: result.total,
            page: Math.floor(filters.offset / filters.limit) + 1,
            pageSize: filters.limit
        });
    } catch (error: unknown) {
        logger.error('Error listando evaluaciones:', error);
        res.status(500).json({
            success: false,
            message: 'Error listando evaluaciones',
            error: process.env.NODE_ENV === 'development' ? (error instanceof Error ? error.message : String(error)) : undefined
        });
    }
});

/**
 * GET /api/evaluations/stats
 * Obtener estadísticas de evaluaciones
 */
router.get('/stats', async (req: Request, res: Response) => {
    try {
        const organizationId = req.orgId;

        if (!organizationId) {
            return res.status(401).json({
                success: false,
                message: 'Organization ID requerido'
            });
        }

        const service = getService(req);
        const stats = await service.getStatistics(organizationId);

        res.json({
            success: true,
            data: stats
        });
    } catch (error: unknown) {
        logger.error('Error obteniendo estadísticas:', error);
        res.status(500).json({
            success: false,
            message: 'Error obteniendo estadísticas',
            error: process.env.NODE_ENV === 'development' ? (error instanceof Error ? error.message : String(error)) : undefined
        });
    }
});

/**
 * GET /api/evaluations/conductor/:conductorId/progress
 * Obtener progreso de un conductor
 */
router.get('/conductor/:conductorId/progress', async (req: Request, res: Response) => {
    try {
        const organizationId = req.orgId;
        const { conductorId } = req.params;

        if (!organizationId) {
            return res.status(401).json({
                success: false,
                message: 'Organization ID requerido'
            });
        }

        if (!conductorId) {
            return res.status(400).json({
                success: false,
                message: 'Conductor ID requerido'
            });
        }

        const service = getService(req);
        const progress = await service.getConductorProgress(conductorId, organizationId);

        res.json({
            success: true,
            data: progress
        });
    } catch (error: unknown) {
        logger.error('Error obteniendo progreso:', error);
        res.status(500).json({
            success: false,
            message: 'Error obteniendo progreso del conductor',
            error: process.env.NODE_ENV === 'development' ? (error instanceof Error ? error.message : String(error)) : undefined
        });
    }
});

/**
 * GET /api/evaluations/:id
 * Obtener evaluación específica
 */
router.get('/:id', async (req: Request, res: Response) => {
    try {
        const organizationId = req.orgId;
        const { id } = req.params;

        if (!organizationId) {
            return res.status(401).json({
                success: false,
                message: 'Organization ID requerido'
            });
        }

        if (!id) {
            return res.status(400).json({
                success: false,
                message: 'ID requerido'
            });
        }

        const service = getService(req);
        const evaluation = await service.getEvaluationById(id, organizationId);

        if (!evaluation) {
            return res.status(404).json({
                success: false,
                message: 'Evaluación no encontrada'
            });
        }

        res.json({
            success: true,
            data: evaluation
        });
    } catch (error: unknown) {
        logger.error('Error obteniendo evaluación:', error);
        res.status(500).json({
            success: false,
            message: 'Error obteniendo evaluación',
            error: process.env.NODE_ENV === 'development' ? (error instanceof Error ? error.message : String(error)) : undefined
        });
    }
});

/**
 * POST /api/evaluations
 * Crear nueva evaluación
 */
router.post('/', async (req: Request, res: Response) => {
    try {
        const organizationId = req.orgId;
        const userId = req.user?.id;

        logger.info('📥 POST /api/evaluations - Datos recibidos:', {
            body: req.body,
            organizationId,
            userId,
            hasUser: !!req.user
        });

        if (!organizationId || !userId) {
            logger.warn('⚠️ Organization ID o User ID faltante', { organizationId, userId });
            return res.status(401).json({
                success: false,
                message: 'Organization ID y User ID requeridos'
            });
        }

        // Validar campos obligatorios
        const { sessionId, score, status } = req.body;

        if (!sessionId || score === undefined || !status) {
            logger.warn('❌ Campos obligatorios faltantes:', { sessionId, score, status });
            return res.status(400).json({
                success: false,
                message: 'Campos obligatorios: sessionId, score, status',
                received: { sessionId, score, status }
            });
        }

        // Validar score (0-100)
        if (typeof score !== 'number' || score < 0 || score > 100) {
            logger.warn('❌ Score inválido:', { score, type: typeof score });
            return res.status(400).json({
                success: false,
                message: 'Score debe ser un número entre 0 y 100',
                received: { score, type: typeof score }
            });
        }

        // Validar status
        if (!['aprobado', 'mejorable', 'suspendido'].includes(status)) {
            logger.warn('❌ Status inválido:', { status });
            return res.status(400).json({
                success: false,
                message: 'Status debe ser: aprobado, mejorable o suspendido',
                received: { status }
            });
        }

        // Validar rating si se proporciona
        if (req.body.rating !== undefined) {
            const rating = Number(req.body.rating);
            if (isNaN(rating) || rating < 1 || rating > 5) {
                logger.warn('❌ Rating inválido:', { rating, original: req.body.rating });
                return res.status(400).json({
                    success: false,
                    message: 'Rating debe ser un número entre 1 y 5',
                    received: { rating: req.body.rating }
                });
            }
        }

        const evaluationData = {
            sessionId,
            instructorId: userId, // El instructor es el usuario actual
            conductorId: req.body.conductorId || req.body.studentId,
            conductorName: req.body.conductorName || req.body.studentName,
            score,
            status,
            eventCount: req.body.eventCount,
            duration: req.body.duration,
            notes: req.body.notes,
            rating: req.body.rating,
            strongPoints: req.body.strongPoints,
            improvementAreas: req.body.improvementAreas,
            vehicleId: req.body.vehicleId,
            vehicleName: req.body.vehicleName,
            sessionDate: req.body.sessionDate ? new Date(req.body.sessionDate) : undefined,
            organizationId
        };

        const service = getService(req);
        const evaluation = await service.createEvaluation(evaluationData);

        // ✅ Actualizar progreso del conductor si hay conductorId y duration
        if (evaluation.conductorId && evaluation.duration) {
            try {
                const conductorService = getConductorService(req);
                
                // Obtener distancia de la sesión si no se proporcionó
                let distance = req.body.distance;
                if (!distance && evaluation.sessionId) {
                    try {
                        // Intentar obtener distancia desde la sesión (matcheddistance en metros)
                        const session = await prisma.session.findUnique({
                            where: { id: evaluation.sessionId },
                            select: { matcheddistance: true }
                        });
                        
                        if (session?.matcheddistance) {
                            distance = session.matcheddistance / 1000; // Convertir metros a km
                        } else {
                            distance = 0;
                        }
                    } catch (sessionError: unknown) {
                        logger.warn('⚠️ No se pudo obtener distancia de la sesión:', {
                            sessionId: evaluation.sessionId,
                            error: sessionError instanceof Error ? sessionError.message : String(sessionError)
                        });
                        distance = 0;
                    }
                }

                await conductorService.updateConductorProgress(evaluation.conductorId, {
                    duration: evaluation.duration, // en segundos
                    distance: distance || 0, // en km
                    score: evaluation.score,
                    approved: evaluation.status === 'aprobado'
                });

                logger.info('✅ Progreso del conductor actualizado', {
                    conductorId: evaluation.conductorId,
                    duration: evaluation.duration,
                    distance: distance || 0,
                    hours: (evaluation.duration / 3600).toFixed(2)
                });
            } catch (progressError: unknown) {
                // No fallar la creación de la evaluación si falla la actualización del progreso
                logger.warn('⚠️ Error actualizando progreso del conductor (no crítico):', {
                    error: progressError instanceof Error ? progressError.message : String(progressError),
                    conductorId: evaluation.conductorId
                });
            }
        }

        res.status(201).json({
            success: true,
            data: evaluation,
            message: 'Evaluación creada exitosamente'
        });
    } catch (error: unknown) {
        logger.error('Error creando evaluación:', error);
        res.status(500).json({
            success: false,
            message: 'Error creando evaluación',
            error: process.env.NODE_ENV === 'development' ? (error instanceof Error ? error.message : String(error)) : undefined
        });
    }
});

/**
 * PUT /api/evaluations/:id
 * Actualizar evaluación
 */
router.put('/:id', async (req: Request, res: Response) => {
    try {
        const organizationId = req.orgId;
        const { id } = req.params;

        if (!organizationId) {
            return res.status(401).json({
                success: false,
                message: 'Organization ID requerido'
            });
        }

        if (!id) {
            return res.status(400).json({
                success: false,
                message: 'ID requerido'
            });
        }

        // Validar que haya al menos un campo para actualizar
        const { score, status, notes, rating, strongPoints, improvementAreas } = req.body;

        if (
            score === undefined &&
            !status &&
            notes === undefined &&
            rating === undefined &&
            !strongPoints &&
            !improvementAreas
        ) {
            return res.status(400).json({
                success: false,
                message: 'Debe proporcionar al menos un campo para actualizar'
            });
        }

        const updateData: Record<string, unknown> = {};

        if (score !== undefined) {
            if (typeof score !== 'number' || score < 0 || score > 100) {
                return res.status(400).json({
                    success: false,
                    message: 'Score debe ser un número entre 0 y 100'
                });
            }
            updateData.score = score;
        }

        if (status) {
            if (!['aprobado', 'mejorable', 'suspendido'].includes(status)) {
                return res.status(400).json({
                    success: false,
                    message: 'Status debe ser: aprobado, mejorable o suspendido'
                });
            }
            updateData.status = status;
        }

        if (notes !== undefined) updateData.notes = notes;
        if (rating !== undefined) updateData.rating = rating;
        if (strongPoints) updateData.strongPoints = strongPoints;
        if (improvementAreas) updateData.improvementAreas = improvementAreas;

        const evaluation = await getService(req).updateEvaluation(id, organizationId, updateData);

        res.json({
            success: true,
            data: evaluation,
            message: 'Evaluación actualizada exitosamente'
        });
    } catch (error: unknown) {
        logger.error('Error actualizando evaluación:', error);
        res.status(500).json({
            success: false,
            message: 'Error actualizando evaluación',
            error: process.env.NODE_ENV === 'development' ? (error instanceof Error ? error.message : String(error)) : undefined
        });
    }
});

/**
 * DELETE /api/evaluations/:id
 * Eliminar evaluación (solo ADMIN)
 */
router.delete('/:id', async (req: Request, res: Response) => {
    try {
        const organizationId = req.orgId;
        const userRole = req.user?.role;
        const { id } = req.params;

        if (!organizationId) {
            return res.status(401).json({
                success: false,
                message: 'Organization ID requerido'
            });
        }

        // Solo ADMIN puede eliminar evaluaciones
        if (userRole !== 'ADMIN') {
            return res.status(403).json({
                success: false,
                message: 'Solo ADMIN puede eliminar evaluaciones'
            });
        }

        if (!id) {
            return res.status(400).json({
                success: false,
                message: 'ID requerido'
            });
        }

        const service = getService(req);
        await service.deleteEvaluation(id, organizationId);

        res.json({
            success: true,
            message: 'Evaluación eliminada exitosamente'
        });
    } catch (error: unknown) {
        logger.error('Error eliminando evaluación:', error);
        res.status(500).json({
            success: false,
            message: 'Error eliminando evaluación',
            error: process.env.NODE_ENV === 'development' ? (error instanceof Error ? error.message : String(error)) : undefined
        });
    }
});

export default router;
