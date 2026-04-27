/**
 * CRUD /api/alert-rules
 * Filtro por organizationId.
 */

import { Request, Response, Router } from 'express';
import { z } from 'zod';
import { alertsDatabaseService } from '../services/alertsDatabaseService';
import { authenticate } from '../middleware/auth';
import { requireOrg } from '../middleware/requireOrg';
import { validateBody } from '../middleware/validate';
import { logger } from '../utils/logger';

const createAlertRuleSchema = z.object({
    name: z.string().min(1),
    description: z.string().optional(),
    type: z.string().min(1),
    conditions: z.record(z.unknown()).optional(),
    severity: z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']).optional(),
    enabled: z.boolean().optional(),
    escalationConfig: z.record(z.unknown()).optional(),
    notificationConfig: z.record(z.unknown()).optional(),
});

const updateAlertRuleSchema = createAlertRuleSchema.partial();

const router = Router();
router.use(authenticate);
router.use(requireOrg);

/** GET /api/alert-rules */
router.get('/', async (req: Request, res: Response) => {
    try {
        const orgId = req.orgId;
        if (!orgId) return res.status(400).json({ success: false, error: 'Organization ID requerido' });
        const enabled = req.query.enabled === 'true' ? true : req.query.enabled === 'false' ? false : undefined;
        const rules = await alertsDatabaseService.getAlertRules(orgId, enabled);
        res.json({ success: true, data: rules });
    } catch (e) {
        logger.error('[AlertRules] GET /', e);
        res.status(500).json({ success: false, error: e instanceof Error ? e.message : 'Error interno' });
    }
});

/** GET /api/alert-rules/:id */
router.get('/:id', async (req: Request, res: Response) => {
    try {
        const orgId = req.orgId;
        const id = req.params.id;
        if (!orgId) return res.status(400).json({ success: false, error: 'Organization ID requerido' });
        const rule = await alertsDatabaseService.getAlertRuleById(id, orgId);
        if (!rule) return res.status(404).json({ success: false, error: 'Regla no encontrada' });
        res.json({ success: true, data: rule });
    } catch (e) {
        logger.error('[AlertRules] GET /:id', e);
        res.status(500).json({ success: false, error: e instanceof Error ? e.message : 'Error interno' });
    }
});

/** POST /api/alert-rules */
router.post('/', validateBody(createAlertRuleSchema), async (req: Request, res: Response) => {
    try {
        const orgId = req.orgId;
        if (!orgId) return res.status(400).json({ success: false, error: 'Organization ID requerido' });
        const { name, description, type, conditions, severity, enabled, escalationConfig, notificationConfig } = req.body;
        if (!name || !type) return res.status(400).json({ success: false, error: 'name y type requeridos' });
        const rule = await alertsDatabaseService.createAlertRule({
            name,
            description,
            type,
            conditions: conditions ?? {},
            severity: severity ?? 'MEDIUM',
            enabled: enabled !== false,
            organizationId: orgId,
            escalationConfig,
            notificationConfig
        });
        res.status(201).json({ success: true, data: rule });
    } catch (e) {
        logger.error('[AlertRules] POST /', e);
        res.status(500).json({ success: false, error: e instanceof Error ? e.message : 'Error interno' });
    }
});

/** PUT /api/alert-rules/:id */
router.put('/:id', validateBody(updateAlertRuleSchema), async (req: Request, res: Response) => {
    try {
        const orgId = req.orgId;
        const id = req.params.id;
        if (!orgId) return res.status(400).json({ success: false, error: 'Organization ID requerido' });
        const { name, description, type, conditions, severity, enabled, escalationConfig, notificationConfig } = req.body;
        const rule = await alertsDatabaseService.updateAlertRule(id, orgId, {
            name,
            description,
            type,
            conditions,
            severity,
            enabled,
            escalationConfig,
            notificationConfig
        });
        if (!rule) return res.status(404).json({ success: false, error: 'Regla no encontrada' });
        res.json({ success: true, data: rule });
    } catch (e) {
        logger.error('[AlertRules] PUT /:id', e);
        res.status(500).json({ success: false, error: e instanceof Error ? e.message : 'Error interno' });
    }
});

/** PATCH /api/alert-rules/:id/toggle - alternar enabled */
router.patch('/:id/toggle', async (req: Request, res: Response) => {
    try {
        const orgId = req.orgId;
        const id = req.params.id;
        if (!orgId) return res.status(400).json({ success: false, error: 'Organization ID requerido' });
        const existing = await alertsDatabaseService.getAlertRuleById(id, orgId) as { enabled: boolean } | null;
        if (!existing) return res.status(404).json({ success: false, error: 'Regla no encontrada' });
        const rule = await alertsDatabaseService.updateAlertRule(id, orgId, { enabled: !existing.enabled });
        res.json({ success: true, data: rule });
    } catch (e) {
        logger.error('[AlertRules] PATCH /:id/toggle', e);
        res.status(500).json({ success: false, error: e instanceof Error ? e.message : 'Error interno' });
    }
});

/** DELETE /api/alert-rules/:id */
router.delete('/:id', async (req: Request, res: Response) => {
    try {
        const orgId = req.orgId;
        const id = req.params.id;
        if (!orgId) return res.status(400).json({ success: false, error: 'Organization ID requerido' });
        const deleted = await alertsDatabaseService.deleteAlertRule(id, orgId);
        if (!deleted) return res.status(404).json({ success: false, error: 'Regla no encontrada' });
        res.status(204).send();
    } catch (e) {
        logger.error('[AlertRules] DELETE /:id', e);
        res.status(500).json({ success: false, error: e instanceof Error ? e.message : 'Error interno' });
    }
});

export default router;
