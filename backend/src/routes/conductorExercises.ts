/**
 * Conductor Exercises Routes - Endpoints para Ejercicios de Conductores
 *
 * @routes
 * GET    /api/conductor-exercises              - Listar ejercicios con filtros
 * GET    /api/conductor-exercises/pending      - Obtener ejercicios pendientes
 * GET    /api/conductor-exercises/:id           - Obtener ejercicio específico
 * GET    /api/conductor-exercises/:id/compare   - Comparar con respuestas correctas
 * POST   /api/conductor-exercises               - Crear nuevo ejercicio
 * POST   /api/conductor-exercises/:id/review    - Revisar y calificar ejercicio
 *
 * @date 2026-01-13
 */

import { Router, Request, Response } from 'express';
import { authenticate } from '../middleware/auth';
import { requireFormacionCompleta } from '../middleware/requireFormacionCompleta';
import { requireOrg } from '../middleware/requireOrg';
import { ConductorExerciseService } from '../services/ConductorExerciseService';
import { EvaluationService } from '../services/EvaluationService';
import pool from '../config/database';
import { logger } from '../utils/logger';

const router = Router();
const exerciseService = new ConductorExerciseService(pool);
const evaluationService = new EvaluationService(pool);

// Middleware: solo org Formación (ejercicios de conductores)
router.use(authenticate);
router.use(requireOrg);
router.use(requireFormacionCompleta);

/**
 * GET /api/conductor-exercises
 * Listar ejercicios con filtros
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

        const filters: {
            organizationId: string;
            caseStudyId?: string;
            conductorId?: string;
            status?: 'pending' | 'reviewed' | 'graded';
            limit: number;
            offset: number;
        } = {
            organizationId,
            caseStudyId: req.query.caseStudyId as string | undefined,
            conductorId: req.query.conductorId as string | undefined,
            status: req.query.status as 'pending' | 'reviewed' | 'graded' | undefined,
            limit: req.query.limit ? parseInt(req.query.limit as string, 10) : 20,
            offset: req.query.offset ? parseInt(req.query.offset as string, 10) : 0
        };

        const result = await exerciseService.listExercises(filters);

        res.json({
            success: true,
            data: result.exercises,
            total: result.total
        });
    } catch (error: unknown) {
        logger.error('❌ Error listando ejercicios:', error);
        res.status(500).json({
            success: false,
            error: 'Error listando ejercicios',
            details: error instanceof Error ? error.message : String(error)
        });
    }
});

/**
 * GET /api/conductor-exercises/pending
 * Obtener ejercicios pendientes de revisión
 */
router.get('/pending', async (req: Request, res: Response) => {
    try {
        const organizationId = req.orgId;

        if (!organizationId) {
            return res.status(400).json({
                success: false,
                error: 'Organization ID requerido'
            });
        }

        const exercises = await exerciseService.getPendingExercises(organizationId);

        res.json({
            success: true,
            data: exercises
        });
    } catch (error: unknown) {
        logger.error('❌ Error obteniendo ejercicios pendientes:', error);
        res.status(500).json({
            success: false,
            error: 'Error obteniendo ejercicios pendientes',
            details: error instanceof Error ? error.message : String(error)
        });
    }
});

/**
 * GET /api/conductor-exercises/:id
 * Obtener ejercicio específico
 */
router.get('/:id', async (req: Request, res: Response) => {
    try {
        const organizationId = req.orgId;
        const { id } = req.params;

        if (!organizationId) {
            return res.status(400).json({
                success: false,
                error: 'Organization ID requerido'
            });
        }

        const exercise = await exerciseService.getExerciseById(id, organizationId);

        if (!exercise) {
            return res.status(404).json({
                success: false,
                error: 'Ejercicio no encontrado'
            });
        }

        res.json({
            success: true,
            data: exercise
        });
    } catch (error: unknown) {
        logger.error('❌ Error obteniendo ejercicio:', error);
        res.status(500).json({
            success: false,
            error: 'Error obteniendo ejercicio',
            details: error instanceof Error ? error.message : String(error)
        });
    }
});

/**
 * GET /api/conductor-exercises/:id/compare
 * Comparar ejercicio con respuestas correctas
 */
router.get('/:id/compare', async (req: Request, res: Response) => {
    try {
        const organizationId = req.orgId;
        const { id } = req.params;

        if (!organizationId) {
            return res.status(400).json({
                success: false,
                error: 'Organization ID requerido'
            });
        }

        const comparison = await exerciseService.compareWithCorrectAnswers(id, organizationId);

        res.json({
            success: true,
            data: comparison
        });
    } catch (error: unknown) {
        logger.error('❌ Error comparando ejercicio:', error);
        res.status(500).json({
            success: false,
            error: 'Error comparando ejercicio',
            details: error instanceof Error ? error.message : String(error)
        });
    }
});

/**
 * POST /api/conductor-exercises
 * Crear nuevo ejercicio de conductor
 */
router.post('/', async (req: Request, res: Response) => {
    try {
        const organizationId = req.orgId;
        const userId = req.user?.id;

        if (!organizationId) {
            return res.status(400).json({
                success: false,
                error: 'Organization ID requerido'
            });
        }

        const { caseStudyId, conductorId, conductorName, identifiedEvents, identifiedIssues } = req.body;

        if (!caseStudyId) {
            return res.status(400).json({
                success: false,
                error: 'caseStudyId es requerido'
            });
        }

        if (!identifiedEvents || !Array.isArray(identifiedEvents)) {
            return res.status(400).json({
                success: false,
                error: 'identifiedEvents debe ser un array'
            });
        }

        if (!identifiedIssues || !Array.isArray(identifiedIssues)) {
            return res.status(400).json({
                success: false,
                error: 'identifiedIssues debe ser un array'
            });
        }

        const exercise = await exerciseService.createExercise({
            caseStudyId,
            conductorId: conductorId || userId,
            conductorName,
            identifiedEvents,
            identifiedIssues,
            organizationId
        });

        res.status(201).json({
            success: true,
            data: exercise
        });
    } catch (error: unknown) {
        logger.error('❌ Error creando ejercicio:', error);
        res.status(500).json({
            success: false,
            error: 'Error creando ejercicio',
            details: error instanceof Error ? error.message : String(error)
        });
    }
});

/**
 * POST /api/conductor-exercises/:id/review
 * Revisar y calificar ejercicio (crea evaluación)
 */
router.post('/:id/review', async (req: Request, res: Response) => {
    try {
        const organizationId = req.orgId;
        const instructorId = req.user?.id;
        const { id } = req.params;

        if (!organizationId || !instructorId) {
            return res.status(400).json({
                success: false,
                error: 'Organization ID e Instructor ID requeridos'
            });
        }

        const { score, status, notes, rating, strongPoints, improvementAreas } = req.body;

        if (!score || !status || !notes) {
            return res.status(400).json({
                success: false,
                error: 'score, status y notes son requeridos'
            });
        }

        // Obtener ejercicio
        const exercise = await exerciseService.getExerciseById(id, organizationId);
        if (!exercise) {
            return res.status(404).json({
                success: false,
                error: 'Ejercicio no encontrado'
            });
        }

        // Obtener caso de estudio para obtener sessionId
        const caseStudyResult = await pool.query(
            'SELECT session_id, vehicle_id, vehicle_name, session_date FROM case_studies WHERE id = $1',
            [exercise.caseStudyId]
        );

        if (caseStudyResult.rows.length === 0) {
            return res.status(404).json({
                success: false,
                error: 'Caso de estudio no encontrado'
            });
        }

        const caseStudy = caseStudyResult.rows[0];

        // Crear evaluación
        const evaluation = await evaluationService.createEvaluation({
            sessionId: caseStudy.session_id || '',
            instructorId,
            conductorId: exercise.conductorId,
            conductorName: exercise.conductorName,
            score,
            status,
            notes,
            rating,
            strongPoints,
            improvementAreas,
            vehicleId: caseStudy.vehicle_id,
            vehicleName: caseStudy.vehicle_name,
            sessionDate: caseStudy.session_date,
            exerciseId: exercise.id,
            organizationId
        });

        // Marcar ejercicio como calificado
        await exerciseService.markAsGraded(id, organizationId);

        res.status(201).json({
            success: true,
            data: {
                exercise: await exerciseService.getExerciseById(id, organizationId),
                evaluation
            }
        });
    } catch (error: unknown) {
        logger.error('❌ Error revisando ejercicio:', error);
        res.status(500).json({
            success: false,
            error: 'Error revisando ejercicio',
            details: error instanceof Error ? error.message : String(error)
        });
    }
});

export default router;
