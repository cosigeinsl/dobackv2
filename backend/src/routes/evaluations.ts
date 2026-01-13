/**
 * Evaluations Routes - Endpoints para evaluaciones de sesiones
 * 
 * @version 1.0
 * @date 2026-01-13
 */

import { Router, Request, Response } from 'express';
import { authenticate } from '../middleware/auth';
import EvaluationService from '../services/EvaluationService';
import { logger } from '../utils/logger';

const router = Router();

// Middleware de autenticación para todas las rutas
router.use(authenticate);

/**
 * GET /api/evaluations
 * Listar evaluaciones con filtros
 */
router.get('/', async (req: Request, res: Response) => {
    try {
        const user = (req as any).user;
        const organizationId = user?.organizationId;

        if (!organizationId) {
            return res.status(401).json({
                success: false,
                message: 'Organization ID requerido'
            });
        }

        const filters = {
            organizationId,
            instructorId: req.query.instructorId as string,
            studentId: req.query.studentId as string,
            status: req.query.status as 'aprobado' | 'mejorable' | 'suspendido' | undefined,
            minScore: req.query.minScore ? Number(req.query.minScore) : undefined,
            maxScore: req.query.maxScore ? Number(req.query.maxScore) : undefined,
            startDate: req.query.startDate as string,
            endDate: req.query.endDate as string,
            limit: req.query.limit ? Number(req.query.limit) : 20,
            offset: req.query.offset ? Number(req.query.offset) : 0
        };

        const result = await EvaluationService.listEvaluations(filters);

        res.json({
            success: true,
            data: result.evaluations,
            total: result.total,
            page: Math.floor(filters.offset / filters.limit) + 1,
            pageSize: filters.limit
        });
    } catch (error: any) {
        logger.error('Error listando evaluaciones:', error);
        res.status(500).json({
            success: false,
            message: 'Error listando evaluaciones',
            error: process.env.NODE_ENV === 'development' ? error.message : undefined
        });
    }
});

/**
 * GET /api/evaluations/stats
 * Obtener estadísticas de evaluaciones
 */
router.get('/stats', async (req: Request, res: Response) => {
    try {
        const user = (req as any).user;
        const organizationId = user?.organizationId;

        if (!organizationId) {
            return res.status(401).json({
                success: false,
                message: 'Organization ID requerido'
            });
        }

        const stats = await EvaluationService.getStatistics(organizationId);

        res.json({
            success: true,
            data: stats
        });
    } catch (error: any) {
        logger.error('Error obteniendo estadísticas:', error);
        res.status(500).json({
            success: false,
            message: 'Error obteniendo estadísticas',
            error: process.env.NODE_ENV === 'development' ? error.message : undefined
        });
    }
});

/**
 * GET /api/evaluations/student/:studentId/progress
 * Obtener progreso de un estudiante
 */
router.get('/student/:studentId/progress', async (req: Request, res: Response) => {
    try {
        const user = (req as any).user;
        const organizationId = user?.organizationId;
        const { studentId } = req.params;

        if (!organizationId) {
            return res.status(401).json({
                success: false,
                message: 'Organization ID requerido'
            });
        }

        if (!studentId) {
            return res.status(400).json({
                success: false,
                message: 'Student ID requerido'
            });
        }

        const progress = await EvaluationService.getStudentProgress(studentId, organizationId);

        res.json({
            success: true,
            data: progress
        });
    } catch (error: any) {
        logger.error('Error obteniendo progreso:', error);
        res.status(500).json({
            success: false,
            message: 'Error obteniendo progreso del estudiante',
            error: process.env.NODE_ENV === 'development' ? error.message : undefined
        });
    }
});

/**
 * GET /api/evaluations/:id
 * Obtener evaluación específica
 */
router.get('/:id', async (req: Request, res: Response) => {
    try {
        const user = (req as any).user;
        const organizationId = user?.organizationId;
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

        const evaluation = await EvaluationService.getEvaluationById(id, organizationId);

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
    } catch (error: any) {
        logger.error('Error obteniendo evaluación:', error);
        res.status(500).json({
            success: false,
            message: 'Error obteniendo evaluación',
            error: process.env.NODE_ENV === 'development' ? error.message : undefined
        });
    }
});

/**
 * POST /api/evaluations
 * Crear nueva evaluación
 */
router.post('/', async (req: Request, res: Response) => {
    try {
        const user = (req as any).user;
        const organizationId = user?.organizationId;
        const userId = user?.id;

        logger.info('📥 POST /api/evaluations - Datos recibidos:', {
            body: req.body,
            organizationId,
            userId,
            hasUser: !!user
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
            studentId: req.body.studentId,
            studentName: req.body.studentName,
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

        const evaluation = await EvaluationService.createEvaluation(evaluationData);

        res.status(201).json({
            success: true,
            data: evaluation,
            message: 'Evaluación creada exitosamente'
        });
    } catch (error: any) {
        logger.error('Error creando evaluación:', error);
        res.status(500).json({
            success: false,
            message: 'Error creando evaluación',
            error: process.env.NODE_ENV === 'development' ? error.message : undefined
        });
    }
});

/**
 * PUT /api/evaluations/:id
 * Actualizar evaluación
 */
router.put('/:id', async (req: Request, res: Response) => {
    try {
        const user = (req as any).user;
        const organizationId = user?.organizationId;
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

        const updateData: any = {};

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

        const evaluation = await EvaluationService.updateEvaluation(id, organizationId, updateData);

        res.json({
            success: true,
            data: evaluation,
            message: 'Evaluación actualizada exitosamente'
        });
    } catch (error: any) {
        logger.error('Error actualizando evaluación:', error);
        res.status(500).json({
            success: false,
            message: 'Error actualizando evaluación',
            error: process.env.NODE_ENV === 'development' ? error.message : undefined
        });
    }
});

/**
 * DELETE /api/evaluations/:id
 * Eliminar evaluación (solo ADMIN)
 */
router.delete('/:id', async (req: Request, res: Response) => {
    try {
        const user = (req as any).user;
        const organizationId = user?.organizationId;
        const userRole = user?.role;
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

        await EvaluationService.deleteEvaluation(id, organizationId);

        res.json({
            success: true,
            message: 'Evaluación eliminada exitosamente'
        });
    } catch (error: any) {
        logger.error('Error eliminando evaluación:', error);
        res.status(500).json({
            success: false,
            message: 'Error eliminando evaluación',
            error: process.env.NODE_ENV === 'development' ? error.message : undefined
        });
    }
});

export default router;
