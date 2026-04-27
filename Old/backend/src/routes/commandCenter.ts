/**
 * Command Center REST routes
 *
 * All endpoints require authentication (API Key or JWT) and are org-scoped.
 * Rate limited via commandCenterRateLimit.
 *
 * GET /api/command-center/fleet          → FleetOverview
 * GET /api/command-center/positions      → VehiclePosition[]
 * GET /api/command-center/vehicle/:id    → VehicleDetail
 * GET /api/command-center/status         → Service health/stats
 */

import { Router, Request, Response } from 'express';
import { commandCenterService } from '../services/CommandCenterService';
import { authenticateApiKeyOrJwt, commandCenterRateLimit } from '../middleware/apiKeyAuth';
import { CommandCenterWebSocket, issueWsTicket } from '../websocket/commandCenterWebSocket';
import { createLogger } from '../utils/logger';

const logger = createLogger('CommandCenterRoutes');
const router = Router();

// All routes require auth + rate limiting
router.use(authenticateApiKeyOrJwt);
router.use(commandCenterRateLimit);

// -----------------------------------------------------------------------
// GET /fleet — Fleet overview with aggregated metrics
// -----------------------------------------------------------------------

router.get('/fleet', async (req: Request, res: Response) => {
    try {
        const orgId = req.orgId;
        if (!orgId) {
            res.status(400).json({ success: false, error: 'Organization ID requerido' });
            return;
        }

        const overview = await commandCenterService.getFleetOverview(orgId);
        res.json({ success: true, data: overview });
    } catch (err) {
        logger.error('Error en GET /fleet', {
            error: err instanceof Error ? err.message : String(err),
            orgId: req.orgId
        });
        res.status(500).json({ success: false, error: 'Error interno' });
    }
});

// -----------------------------------------------------------------------
// GET /positions — All current vehicle positions for the org
// -----------------------------------------------------------------------

router.get('/positions', (req: Request, res: Response) => {
    try {
        const orgId = req.orgId;
        if (!orgId) {
            res.status(400).json({ success: false, error: 'Organization ID requerido' });
            return;
        }

        const positions = commandCenterService.getOrgPositions(orgId);
        res.json({ success: true, data: positions, count: positions.length });
    } catch (err) {
        logger.error('Error en GET /positions', {
            error: err instanceof Error ? err.message : String(err),
            orgId: req.orgId
        });
        res.status(500).json({ success: false, error: 'Error interno' });
    }
});

// -----------------------------------------------------------------------
// GET /vehicle/:id — Full vehicle detail
// -----------------------------------------------------------------------

router.get('/vehicle/:id', async (req: Request, res: Response) => {
    try {
        const orgId = req.orgId;
        if (!orgId) {
            res.status(400).json({ success: false, error: 'Organization ID requerido' });
            return;
        }

        const detail = await commandCenterService.getVehicleDetail(req.params.id, orgId);
        if (!detail) {
            res.status(404).json({ success: false, error: 'Vehículo no encontrado' });
            return;
        }

        res.json({ success: true, data: detail });
    } catch (err) {
        logger.error('Error en GET /vehicle/:id', {
            error: err instanceof Error ? err.message : String(err),
            orgId: req.orgId,
            vehicleId: req.params.id
        });
        res.status(500).json({ success: false, error: 'Error interno' });
    }
});

// -----------------------------------------------------------------------
// POST /ws-ticket — Issue a short-lived ticket for WebSocket auth (T3-03)
//
// Clients call this REST endpoint first (JWT via cookie/header), then open
// the WebSocket with ?ticket=<uuid> instead of ?token=<jwt>.
// The ticket is single-use and expires in 10 seconds.
// -----------------------------------------------------------------------

router.post('/ws-ticket', (req: Request, res: Response) => {
    const userId = req.user?.id;
    const orgId = req.orgId;
    if (!userId || !orgId) {
        res.status(401).json({ success: false, error: 'Autenticación requerida' });
        return;
    }
    const ticket = issueWsTicket(userId, orgId);
    res.json({ success: true, ticket });
});

// -----------------------------------------------------------------------
// GET /status — Command center service health
// -----------------------------------------------------------------------

router.get('/status', (_req: Request, res: Response) => {
    const wsStats = CommandCenterWebSocket.getStats();
    res.json({
        success: true,
        data: {
            websocket: wsStats,
            timestamp: new Date().toISOString()
        }
    });
});

export default router;
