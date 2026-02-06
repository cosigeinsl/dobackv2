import { PrismaClient } from '@prisma/client';
import { Router } from 'express';
import { DashboardController } from '../controllers/DashboardController';
import { authenticate } from '../middleware/auth';
import { requireOrg } from '../middleware/requireOrg';
import { logger } from '../utils/logger';

const router = Router();
const dashboardController = new DashboardController();
const prisma = new PrismaClient();

// ✅ SEGURIDAD: Middleware unificado de autenticación + validación org
// Reemplazado attachOrg por requireOrg para consistencia y seguridad cross-org
router.use(authenticate);
router.use(requireOrg);

// Middleware de logging para todas las rutas del dashboard
router.use((req, res, next) => {
    logger.info(`[Dashboard] ${req.method} ${req.path}`, {
        query: req.query,
        params: req.params,
        user: req.user
    });
    next();
});

// ⚠️ DEPRECATED: Endpoint legacy no usado por el frontend actual.
// Pendiente de eliminación en una fase futura.
// Solo accesible por ADMIN si tiene algún uso residual interno del equipo.
router.get('/metrics/vehicles-ids', async (req, res) => {
    try {
        const kpis = await prisma.vehicleKPI.findMany({ select: { vehicleId: true } });
        const vehicleIds = kpis.map(kpi => kpi.vehicleId);
        res.json({ vehicleIds });
    } catch (error) {
        res.status(500).json({ error: 'Error al obtener vehicleIds', details: error });
    }
});

// ⚠️ DEPRECATED: Endpoint legacy no usado por el frontend actual.
// Pendiente de eliminación en una fase futura.
// Solo accesible por ADMIN si tiene algún uso residual interno del equipo.
router.get('/metrics/vehicles/:vehicleId', async (req, res) => {
    try {
        const { vehicleId } = req.params;
        const kpi = await prisma.vehicleKPI.findFirst({
            where: { vehicleId },
            orderBy: { date: 'desc' }
        });
        if (!kpi) {
            return res.status(404).json({ error: 'No KPI found' });
        }
        res.json(kpi);
    } catch (error) {
        res.status(500).json({ error: 'Error al obtener KPI', details: error });
    }
});

// ✅ FASE 4 - PUNTO 9: Endurecer endpoint OFICIAL
// Ruta para obtener estadísticas generales con filtros globales
router.get('/stats', async (req, res) => {
    const tStart = Date.now();
    try {
        // ✅ CORRECCIÓN P9: Eliminar req.query.organizationId - el controlador usa req.user.organizationId
        // Aplicar filtros globales si están presentes
        const filters = {
            vehicles: req.query.vehicles ? (req.query.vehicles as string).split(',') : [],
            startDate: req.query.startDate as string,
            endDate: req.query.endDate as string,
            rotativo: req.query.rotativo as string,
            clave: req.query.clave ? (req.query.clave as string).split(',') : [],
            severity: req.query.severity ? (req.query.severity as string).split(',') : [],
            roadType: req.query.roadType ? (req.query.roadType as string).split(',') : [],
            sessionType: req.query.sessionType as string
        };

        logger.info('Dashboard stats with filters:', filters);
        await dashboardController.getStats(req, res);
        const totalMs = Date.now() - tStart;
        logger.info('⏱️ /api/dashboard/stats', { totalMs });
    } catch (error) {
        logger.error('Error en ruta /stats:', error);
        res.status(500).json({
            success: false,
            message: 'Error interno del servidor',
            error: process.env.NODE_ENV === 'development' ? error : undefined
        });
    }
});

// Ruta para obtener estadísticas de vehículos
router.get('/vehicles', async (req, res) => {
    const tStart = Date.now();
    try {
        await dashboardController.getVehicleStats(req, res);
        const totalMs = Date.now() - tStart;
        logger.info('⏱️ /api/dashboard/vehicles', { totalMs });
    } catch (error) {
        logger.error('Error en ruta /vehicles:', error);
        res.status(500).json({
            success: false,
            message: 'Error interno del servidor',
            error: process.env.NODE_ENV === 'development' ? error : undefined
        });
    }
});

// Ruta para obtener sesiones recientes
router.get('/sessions', async (req, res) => {
    try {
        await dashboardController.getRecentSessions(req, res);
    } catch (error) {
        logger.error('Error en ruta /sessions:', error);
        res.status(500).json({
            success: false,
            message: 'Error interno del servidor',
            error: process.env.NODE_ENV === 'development' ? error : undefined
        });
    }
});

// Ruta para obtener alarmas por tipo
router.get('/alarms', async (req, res) => {
    try {
        await dashboardController.getAlarmsByType(req, res);
    } catch (error) {
        logger.error('Error en ruta /alarms:', error);
        res.status(500).json({
            success: false,
            message: 'Error interno del servidor',
            error: process.env.NODE_ENV === 'development' ? error : undefined
        });
    }
});

export default router;
