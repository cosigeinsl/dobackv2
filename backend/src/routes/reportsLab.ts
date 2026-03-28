/**
 * Rutas de laboratorio para reportes (pruebas de métodos alternativos)
 * Endpoints protegidos con authenticate + requireOrg
 */

import { Router } from 'express';
import { authenticate } from '../middleware/auth';
import { requireOrg } from '../middleware/requireOrg';
import { logger } from '../utils/logger';
import { generateOrgVehiclesIncidentsLabReport } from '../services/OrgVehiclesIncidentsReportLabService';

const router = Router();

router.use(authenticate, requireOrg);

/**
 * GET /api/reports-lab/org-vehicles-incidents?from=2025-10-01&to=2026-03-01
 * Reporte organizacional de vehículos e incidencias con 5 métodos de cálculo de duración de velocidad
 */
router.get('/org-vehicles-incidents', async (req, res) => {
    try {
        const orgId = req.orgId;
        if (!orgId) {
            return res.status(400).json({
                success: false,
                error: 'Organización no especificada',
            });
        }
        const { from, to, pointByPoint } = req.query;
        if (!from || !to || typeof from !== 'string' || typeof to !== 'string') {
            return res.status(400).json({
                success: false,
                error: 'Los parámetros from y to son obligatorios (formato YYYY-MM-DD)',
            });
        }
        const report = await generateOrgVehiclesIncidentsLabReport(orgId, from, to, {
            pointByPoint: pointByPoint === 'true' || pointByPoint === '1',
        });
        res.json(report);
    } catch (error: unknown) {
        const message = error instanceof Error ? error.message : String(error);
        if (message.includes('from') || message.includes('to')) {
            return res.status(400).json({
                success: false,
                error: message,
            });
        }
        logger.error('Error generando reporte lab org-vehicles-incidents:', error);
        res.status(500).json({
            success: false,
            error: 'Error interno del servidor',
        });
    }
});

export default router;
