/**
 * Routes: Students (Estudiantes/Conductores)
 * 
 * Endpoints para gestionar estudiantes en formación:
 * - CRUD de estudiantes
 * - Progreso y badges
 * - Estadísticas
 * 
 * @version 2.0 - SEGURIDAD: Añadido middleware de autenticación
 * @date 2026-01-13
 */

import express, { Request, Response } from 'express';
import { Pool } from 'pg';
import { authenticate } from '../middleware/auth';
import { requireOrg } from '../middleware/requireOrg';
import { StudentService } from '../services/StudentService';
import { logger } from '../utils/logger';

const router = express.Router();

// Obtener instancia del pool desde app.locals
const getService = (req: Request): StudentService => {
    const pool: Pool = req.app.locals.pool;
    return new StudentService(pool);
};

// Middleware de autenticación y validación de organización para todas las rutas
router.use(authenticate);
router.use(requireOrg);

// ====================================
// CRUD ESTUDIANTES
// ====================================

/**
 * GET /api/students - Listar estudiantes
 */
router.get('/', async (req: Request, res: Response) => {
    try {
        const organizationId = (req as any).orgId || (req as any).user?.organizationId;
        if (!organizationId) {
            return res.status(401).json({ success: false, message: 'organizationId requerido' });
        }

        const service = getService(req);
        const { students, total } = await service.listStudents({
            organizationId,
            status: req.query.status as string,
            level: req.query.level as string,
            instructorId: req.query.instructorId as string,
            searchQuery: req.query.search as string,
            limit: req.query.limit ? parseInt(req.query.limit as string) : undefined,
            offset: req.query.offset ? parseInt(req.query.offset as string) : undefined
        });

        logger.info('📋 Estudiantes listados:', { count: students.length, total });

        res.json({
            success: true,
            data: students,
            total,
            message: 'Estudiantes obtenidos correctamente'
        });
    } catch (error: any) {
        logger.error('❌ Error listando estudiantes:', error);
        res.status(500).json({ success: false, message: error.message });
    }
});

/**
 * GET /api/students/stats - Estadísticas de estudiantes
 */
router.get('/stats', async (req: Request, res: Response) => {
    try {
        const organizationId = (req as any).orgId || (req as any).user?.organizationId;
        if (!organizationId) {
            return res.status(401).json({ success: false, message: 'organizationId requerido' });
        }

        const service = getService(req);
        const stats = await service.getStatistics(organizationId);

        res.json({
            success: true,
            data: stats,
            message: 'Estadísticas obtenidas correctamente'
        });
    } catch (error: any) {
        logger.error('❌ Error obteniendo estadísticas:', error);
        res.status(500).json({ success: false, message: error.message });
    }
});

/**
 * GET /api/students/:id - Obtener estudiante por ID
 */
router.get('/:id', async (req: Request, res: Response) => {
    try {
        const { id } = req.params;
        const organizationId = (req as any).orgId || (req as any).user?.organizationId;

        if (!organizationId) {
            return res.status(401).json({ success: false, message: 'organizationId requerido' });
        }

        const service = getService(req);
        const student = await service.getStudentById(id, organizationId);

        if (!student) {
            return res.status(404).json({ success: false, message: 'Estudiante no encontrado' });
        }

        res.json({
            success: true,
            data: student,
            message: 'Estudiante obtenido correctamente'
        });
    } catch (error: any) {
        logger.error('❌ Error obteniendo estudiante:', error);
        res.status(500).json({ success: false, message: error.message });
    }
});

/**
 * POST /api/students - Crear estudiante
 */
router.post('/', async (req: Request, res: Response) => {
    try {
        const organizationId = (req as any).orgId || (req as any).user?.organizationId;
        if (!organizationId) {
            return res.status(401).json({ success: false, message: 'organizationId requerido' });
        }

        const { name, email, phone, dni, licenseType, licenseNumber, licenseExpiry, notes, instructorId } = req.body;

        if (!name?.trim()) {
            return res.status(400).json({ success: false, message: 'El nombre es obligatorio' });
        }

        const service = getService(req);
        const student = await service.createStudent({
            name: name.trim(),
            email: email?.trim() || undefined,
            phone: phone?.trim() || undefined,
            dni: dni?.trim() || undefined,
            licenseType: licenseType || undefined,
            licenseNumber: licenseNumber || undefined,
            licenseExpiry: licenseExpiry ? new Date(licenseExpiry) : undefined,
            notes: notes?.trim() || undefined,
            organizationId,
            instructorId: instructorId || undefined
        });

        logger.info('✅ Estudiante creado:', { id: student.id, name: student.name });

        res.status(201).json({
            success: true,
            data: student,
            message: 'Estudiante creado correctamente'
        });
    } catch (error: any) {
        logger.error('❌ Error creando estudiante:', error);
        res.status(500).json({ success: false, message: error.message });
    }
});

/**
 * PUT /api/students/:id - Actualizar estudiante
 */
router.put('/:id', async (req: Request, res: Response) => {
    try {
        const { id } = req.params;
        const organizationId = (req as any).orgId || (req as any).user?.organizationId;

        if (!organizationId) {
            return res.status(401).json({ success: false, message: 'organizationId requerido' });
        }

        const service = getService(req);
        const student = await service.updateStudent(id, organizationId, req.body);

        logger.info('✅ Estudiante actualizado:', { id });

        res.json({
            success: true,
            data: student,
            message: 'Estudiante actualizado correctamente'
        });
    } catch (error: any) {
        logger.error('❌ Error actualizando estudiante:', error);
        res.status(500).json({ success: false, message: error.message });
    }
});

/**
 * DELETE /api/students/:id - Eliminar estudiante (solo ADMIN)
 */
router.delete('/:id', async (req: Request, res: Response) => {
    try {
        const { id } = req.params;
        const organizationId = (req as any).orgId || (req as any).user?.organizationId;
        const userRole = (req as any).user?.role;

        if (!organizationId) {
            return res.status(401).json({ success: false, message: 'organizationId requerido' });
        }

        // Solo ADMIN puede eliminar estudiantes
        if (userRole !== 'ADMIN') {
            return res.status(403).json({
                success: false,
                message: 'Solo administradores pueden eliminar estudiantes'
            });
        }

        const service = getService(req);
        await service.deleteStudent(id, organizationId);

        logger.info('✅ Estudiante eliminado:', { id });

        res.json({
            success: true,
            message: 'Estudiante eliminado correctamente'
        });
    } catch (error: any) {
        logger.error('❌ Error eliminando estudiante:', error);
        res.status(500).json({ success: false, message: error.message });
    }
});

// ====================================
// PROGRESO Y BADGES
// ====================================

/**
 * GET /api/students/:id/progress - Obtener progreso del estudiante
 */
router.get('/:id/progress', async (req: Request, res: Response) => {
    try {
        const { id } = req.params;
        const service = getService(req);
        const progress = await service.getStudentProgress(id);

        res.json({
            success: true,
            data: progress,
            message: 'Progreso obtenido correctamente'
        });
    } catch (error: any) {
        logger.error('❌ Error obteniendo progreso:', error);
        res.status(500).json({ success: false, message: error.message });
    }
});

/**
 * GET /api/students/:id/badges - Obtener badges del estudiante
 */
router.get('/:id/badges', async (req: Request, res: Response) => {
    try {
        const { id } = req.params;
        const service = getService(req);
        const badges = await service.getStudentBadges(id);

        res.json({
            success: true,
            data: badges,
            total: badges.length,
            message: 'Badges obtenidos correctamente'
        });
    } catch (error: any) {
        logger.error('❌ Error obteniendo badges:', error);
        res.status(500).json({ success: false, message: error.message });
    }
});

/**
 * POST /api/students/:id/badges - Otorgar badge manualmente
 */
router.post('/:id/badges', async (req: Request, res: Response) => {
    try {
        const { id } = req.params;
        const { badgeCode, sessionId } = req.body;

        if (!badgeCode) {
            return res.status(400).json({ success: false, message: 'badgeCode requerido' });
        }

        const service = getService(req);
        const badge = await service.awardBadge(id, badgeCode, sessionId);

        if (!badge) {
            return res.status(400).json({ success: false, message: 'No se pudo otorgar el badge (puede que ya lo tenga)' });
        }

        res.json({
            success: true,
            data: badge,
            message: 'Badge otorgado correctamente'
        });
    } catch (error: any) {
        logger.error('❌ Error otorgando badge:', error);
        res.status(500).json({ success: false, message: error.message });
    }
});

export default router;
