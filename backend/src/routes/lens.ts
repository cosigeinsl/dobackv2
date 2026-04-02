/**
 * Lens CRUD + Versioning endpoints
 * GET  /api/lens          — Get active lens for org
 * GET  /api/lens/history  — Get all lens versions for org
 * GET  /api/lens/at-date  — Get lens active at a specific date
 * PUT  /api/lens          — Update lens config (creates new version, deprecates old)
 */
import { Router, Request, Response } from 'express';
import { authenticate } from '../middleware/auth';
import { requireOrg } from '../middleware/requireOrg';
import { prisma } from '../lib/prisma';
import { createLensVersion, getLensAtDate, getLensHistory } from '../services/LensVersioningService';
import { createLogger } from '../utils/logger';
const logger = createLogger('LensRoutes');

const router = Router();

router.use(authenticate);
router.use(requireOrg);

// GET /api/lens — active lens for org
router.get('/', async (req: Request, res: Response) => {
    try {
        const orgId = req.orgId!;
        const lens = await prisma.lens.findFirst({
            where: { organizationId: orgId, isDefault: true, isActive: true, deprecated: false },
            orderBy: { effectiveDate: 'desc' },
        });

        if (!lens) {
            return res.json({ success: true, data: null, message: 'No lens configured for this organization' });
        }

        res.json({ success: true, data: lens });
    } catch (error: unknown) {
        logger.error('Error fetching lens', { error: error instanceof Error ? error.message : String(error) });
        res.status(500).json({ success: false, error: 'Error fetching lens' });
    }
});

// GET /api/lens/history — all versions for org
router.get('/history', async (req: Request, res: Response) => {
    try {
        const orgId = req.orgId!;
        const history = await getLensHistory(orgId);
        res.json({ success: true, data: history });
    } catch (error: unknown) {
        logger.error('Error fetching lens history', { error: error instanceof Error ? error.message : String(error) });
        res.status(500).json({ success: false, error: 'Error fetching lens history' });
    }
});

// GET /api/lens/at-date?date=2026-03-15 — lens active at specific date
router.get('/at-date', async (req: Request, res: Response) => {
    try {
        const orgId = req.orgId!;
        const dateStr = req.query.date as string;
        if (!dateStr) return res.status(400).json({ success: false, error: 'date parameter required (YYYY-MM-DD)' });

        const date = new Date(dateStr);
        if (isNaN(date.getTime())) return res.status(400).json({ success: false, error: 'Invalid date' });

        const lens = await getLensAtDate(orgId, date);
        if (!lens) return res.status(404).json({ success: false, error: 'No lens active at that date' });

        res.json({ success: true, data: lens });
    } catch (error: unknown) {
        logger.error('Error fetching lens at date', { error: error instanceof Error ? error.message : String(error) });
        res.status(500).json({ success: false, error: 'Error fetching lens at date' });
    }
});

// PUT /api/lens — update lens config (creates new version)
router.put('/', async (req: Request, res: Response) => {
    try {
        const orgId = req.orgId!;
        const userId = (req as any).user?.id ?? 'SYSTEM';
        const { config, description } = req.body;

        if (!config || !config.thresholds) {
            return res.status(400).json({ success: false, error: 'config.thresholds required' });
        }

        const newLens = await createLensVersion(orgId, config, userId, description);

        logger.info('Lens version created', {
            organizationId: orgId,
            lensId: newLens.id,
            version: newLens.version,
            createdBy: userId,
        });

        res.json({ success: true, data: newLens });
    } catch (error: unknown) {
        logger.error('Error updating lens', { error: error instanceof Error ? error.message : String(error) });
        res.status(500).json({ success: false, error: 'Error updating lens' });
    }
});

export default router;
