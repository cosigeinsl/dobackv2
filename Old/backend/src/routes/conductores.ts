/**
 * Routes: Conductores
 *
 * Endpoints para gestionar conductores en formación:
 * - CRUD de conductores
 * - Progreso y badges
 * - Estadísticas
 *
 * @version 2.0 - SEGURIDAD: Añadido middleware de autenticación
 * @date 2026-01-13
 */

import express, { Request, Response } from 'express';
import { Pool } from 'pg';
import { authenticate } from '../middleware/auth';
import { requireFormacionCompleta } from '../middleware/requireFormacionCompleta';
import { requireOrg } from '../middleware/requireOrg';
import { validateBody } from '../middleware/validate';
import { updateConductorSchema } from '../middleware/schemas';
import { ConductorService } from '../services/ConductorService';
import { logger } from '../utils/logger';

const router = express.Router();

// Obtener instancia del pool desde app.locals
const getService = (req: Request): ConductorService => {
    const pool: Pool = req.app.locals.pool;
    return new ConductorService(pool);
};

// Middleware: solo org Formación (no Demo)
router.use(authenticate);
router.use(requireOrg);
router.use(requireFormacionCompleta);

// ====================================
// CRUD CONDUCTORES
// ====================================

/**
 * GET /api/conductores - Listar conductores
 */
router.get('/', async (req: Request, res: Response) => {
    try {
        const organizationId = req.orgId;
        if (!organizationId) {
            return res.status(401).json({ success: false, message: 'organizationId requerido' });
        }

        const service = getService(req);
        const { conductores, total } = await service.listConductores({
            organizationId,
            status: req.query.status as string,
            level: req.query.level as string,
            instructorId: req.query.instructorId as string,
            searchQuery: req.query.search as string,
            limit: req.query.limit ? parseInt(req.query.limit as string) : undefined,
            offset: req.query.offset ? parseInt(req.query.offset as string) : undefined
        });

        logger.info('📋 Conductores listados:', { count: conductores.length, total });

        res.json({
            success: true,
            data: conductores,
            total,
            message: 'Conductores obtenidos correctamente'
        });
    } catch (error: unknown) {
        logger.error('❌ Error listando conductores:', error);
        res.status(500).json({ success: false, message: error instanceof Error ? error.message : String(error) });
    }
});

/**
 * GET /api/conductores/stats - Estadísticas de conductores
 */
router.get('/stats', async (req: Request, res: Response) => {
    try {
        const organizationId = req.orgId;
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
    } catch (error: unknown) {
        logger.error('❌ Error obteniendo estadísticas:', error);
        res.status(500).json({ success: false, message: error instanceof Error ? error.message : String(error) });
    }
});

/**
 * GET /api/conductores/:id - Obtener conductor por ID
 */
router.get('/:id', async (req: Request, res: Response) => {
    try {
        const { id } = req.params;
        const organizationId = req.orgId;

        if (!organizationId) {
            return res.status(401).json({ success: false, message: 'organizationId requerido' });
        }

        const service = getService(req);
        const conductor = await service.getConductorById(id, organizationId);

        if (!conductor) {
            return res.status(404).json({ success: false, message: 'Conductor no encontrado' });
        }

        res.json({
            success: true,
            data: conductor,
            message: 'Conductor obtenido correctamente'
        });
    } catch (error: unknown) {
        logger.error('❌ Error obteniendo conductor:', error);
        res.status(500).json({ success: false, message: error instanceof Error ? error.message : String(error) });
    }
});

/**
 * POST /api/conductores - Crear conductor
 */
router.post('/', validateBody(updateConductorSchema), async (req: Request, res: Response) => {
    try {
        const organizationId = req.orgId;
        if (!organizationId) {
            return res.status(401).json({ success: false, message: 'organizationId requerido' });
        }

        const { name, email, phone, dni, licenseType, licenseNumber, licenseExpiry, notes, instructorId } = req.body;

        if (!name?.trim()) {
            return res.status(400).json({ success: false, message: 'El nombre es obligatorio' });
        }

        const service = getService(req);
        const conductor = await service.createConductor({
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

        logger.info('✅ Conductor creado:', { id: conductor.id, name: conductor.name });

        res.status(201).json({
            success: true,
            data: conductor,
            message: 'Conductor creado correctamente'
        });
    } catch (error: unknown) {
        logger.error('❌ Error creando conductor:', error);
        res.status(500).json({ success: false, message: error instanceof Error ? error.message : String(error) });
    }
});

/**
 * PUT /api/conductores/:id - Actualizar conductor
 */
router.put('/:id', validateBody(updateConductorSchema), async (req: Request, res: Response) => {
    try {
        const { id } = req.params;
        const organizationId = req.orgId;

        if (!organizationId) {
            return res.status(401).json({ success: false, message: 'organizationId requerido' });
        }

        const service = getService(req);
        const conductor = await service.updateConductor(id, organizationId, req.body);

        logger.info('✅ Conductor actualizado:', { id });

        res.json({
            success: true,
            data: conductor,
            message: 'Conductor actualizado correctamente'
        });
    } catch (error: unknown) {
        logger.error('❌ Error actualizando conductor:', error);
        res.status(500).json({ success: false, message: error instanceof Error ? error.message : String(error) });
    }
});

/**
 * DELETE /api/conductores/:id - Eliminar conductor (solo ADMIN)
 */
router.delete('/:id', async (req: Request, res: Response) => {
    try {
        const { id } = req.params;
        const organizationId = req.orgId;
        const userRole = req.user?.role;

        if (!organizationId) {
            return res.status(401).json({ success: false, message: 'organizationId requerido' });
        }

        // Solo ADMIN puede eliminar conductores
        if (userRole !== 'ADMIN') {
            return res.status(403).json({
                success: false,
                message: 'Solo administradores pueden eliminar conductores'
            });
        }

        const service = getService(req);
        await service.deleteConductor(id, organizationId);

        logger.info('✅ Conductor eliminado:', { id });

        res.json({
            success: true,
            message: 'Conductor eliminado correctamente'
        });
    } catch (error: unknown) {
        logger.error('❌ Error eliminando conductor:', error);
        res.status(500).json({ success: false, message: error instanceof Error ? error.message : String(error) });
    }
});

// ====================================
// PROGRESO Y BADGES
// ====================================

/**
 * GET /api/conductores/:id/progress - Obtener progreso del conductor
 */
router.get('/:id/progress', async (req: Request, res: Response) => {
    try {
        const { id } = req.params;
        const organizationId = req.orgId;
        const service = getService(req);
        const progress = await service.getConductorProgress(id, organizationId);

        res.json({
            success: true,
            data: progress,
            message: 'Progreso obtenido correctamente'
        });
    } catch (error: unknown) {
        logger.error('❌ Error obteniendo progreso:', error);
        res.status(500).json({ success: false, message: error instanceof Error ? error.message : String(error) });
    }
});

/**
 * GET /api/conductores/:id/badges - Obtener badges del conductor
 */
router.get('/:id/badges', async (req: Request, res: Response) => {
    try {
        const { id } = req.params;
        const organizationId = req.orgId;
        const service = getService(req);
        const badges = await service.getConductorBadges(id, organizationId);

        res.json({
            success: true,
            data: badges,
            total: badges.length,
            message: 'Badges obtenidos correctamente'
        });
    } catch (error: unknown) {
        logger.error('❌ Error obteniendo badges:', error);
        res.status(500).json({ success: false, message: error instanceof Error ? error.message : String(error) });
    }
});

/**
 * POST /api/conductores/:id/badges - Otorgar badge manualmente
 */
router.post('/:id/badges', async (req: Request, res: Response) => {
    try {
        const { id } = req.params;
        const { badgeCode, sessionId } = req.body;

        if (!badgeCode) {
            return res.status(400).json({ success: false, message: 'badgeCode requerido' });
        }

        const organizationId = req.orgId;
        const service = getService(req);
        const badge = await service.awardBadge(id, badgeCode, sessionId, organizationId);

        if (!badge) {
            return res.status(400).json({ success: false, message: 'No se pudo otorgar el badge (puede que ya lo tenga)' });
        }

        res.json({
            success: true,
            data: badge,
            message: 'Badge otorgado correctamente'
        });
    } catch (error: unknown) {
        logger.error('❌ Error otorgando badge:', error);
        res.status(500).json({ success: false, message: error instanceof Error ? error.message : String(error) });
    }
});

export default router;
