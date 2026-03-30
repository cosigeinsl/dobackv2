import { Router, Request, Response, NextFunction } from 'express';
import { FleetMindController } from '../controllers/FleetMindController';
import { authenticate } from '../middleware/auth';
import { requireOrg } from '../middleware/requireOrg';
import { isFleetMindEnabled } from '../config/env';
import { logger } from '../utils/logger';
import rateLimit from 'express-rate-limit';

const router = Router();
const controller = new FleetMindController();

// Feature flag middleware — returns 503 when FleetMind is disabled
function requireFleetMind(_req: Request, res: Response, next: NextFunction): void {
    if (!isFleetMindEnabled()) {
        res.status(503).json({ error: 'FleetMind is not enabled' });
        return;
    }
    next();
}

// Rate limiter for chat endpoint (20 req/min per user)
const chatRateLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 20,
    keyGenerator: (req: Request) => `fleetmind-chat-${req.user?.id ?? req.ip}`,
    message: { error: 'Too many requests. Please wait before sending another message.' }
});

// All routes: feature flag → auth → org isolation
router.use(requireFleetMind);
router.use(authenticate);
router.use(requireOrg);

// Chat
router.post('/chat', chatRateLimiter, (req, res) => controller.sendMessage(req, res));
router.get('/conversations', (req, res) => controller.getConversations(req, res));
router.get('/conversations/:conversationId', (req, res) => controller.getConversation(req, res));
router.delete('/conversations/:conversationId', (req, res) => controller.deleteConversation(req, res));

// Alert ranking
router.get('/alerts/ranked', (req, res) => controller.getAlertRanking(req, res));

// Admin only
router.put('/config/alert-weights', (req, res) => controller.updateAlertWeights(req, res));
router.post('/admin/reindex', (req, res) => controller.triggerIndexing(req, res));

export default router;
