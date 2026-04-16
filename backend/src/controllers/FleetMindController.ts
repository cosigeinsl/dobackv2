import { Request, Response } from 'express';
import { logger } from '../utils/logger';
import { chat } from '../services/fleetmind/FleetMindService';
import * as ConversationService from '../services/fleetmind/ConversationService';
import { getRankedAlerts } from '../services/fleetmind/AlertScoringService';
import { enqueueReindexOrg } from '../services/fleetmind/FleetMindQueueService';
import { organizationService } from '../services/OrganizationService';

export class FleetMindController {
    async sendMessage(req: Request, res: Response): Promise<void> {
        try {
            const orgId = req.orgId!;
            const userId = req.user?.id;
            if (!userId) { res.status(401).json({ error: 'Unauthorized' }); return; }

            const { message, conversationId } = req.body;
            if (!message || typeof message !== 'string' || message.trim().length === 0) {
                res.status(400).json({ error: 'Message is required' });
                return;
            }
            if (message.length > 2000) {
                res.status(400).json({ error: 'Message must be 2000 characters or less' });
                return;
            }

            const response = await chat(orgId, userId, message.trim(), conversationId);
            res.json({ success: true, data: response });
        } catch (error) {
            // T7-01: respetar statusCode 400 de prompt injection u otros errores de validación
            const statusCode = (error as Error & { statusCode?: number })?.statusCode;
            if (statusCode === 400) {
                logger.warn('[FleetMind] Chat rejected', { reason: error instanceof Error ? error.message : String(error) });
                res.status(400).json({ error: error instanceof Error ? error.message : 'Invalid request' });
                return;
            }
            logger.error('[FleetMind] Chat error', { error: error instanceof Error ? error.message : String(error) });
            res.status(503).json({ error: 'FleetMind service temporarily unavailable' });
        }
    }

    async getConversations(req: Request, res: Response): Promise<void> {
        try {
            const orgId = req.orgId!;
            const userId = req.user?.id;
            if (!userId) { res.status(401).json({ error: 'Unauthorized' }); return; }

            const conversations = await ConversationService.listConversations(orgId, userId);
            res.json({ success: true, data: conversations });
        } catch (error) {
            logger.error('[FleetMind] List conversations error', { error: error instanceof Error ? error.message : String(error) });
            res.status(500).json({ error: 'Internal server error' });
        }
    }

    async getConversation(req: Request, res: Response): Promise<void> {
        try {
            const orgId = req.orgId!;
            const { conversationId } = req.params;

            const conv = await ConversationService.findByIdAndOrg(conversationId, orgId);
            if (!conv) { res.status(404).json({ error: 'Conversation not found' }); return; }

            const messages = await ConversationService.getHistory(conversationId, 50);
            res.json({ success: true, data: { ...conv, messages } });
        } catch (error) {
            logger.error('[FleetMind] Get conversation error', { error: error instanceof Error ? error.message : String(error) });
            res.status(500).json({ error: 'Internal server error' });
        }
    }

    async deleteConversation(req: Request, res: Response): Promise<void> {
        try {
            const orgId = req.orgId!;
            const { conversationId } = req.params;

            const deleted = await ConversationService.deleteConversation(conversationId, orgId);
            if (!deleted) { res.status(404).json({ error: 'Conversation not found' }); return; }

            res.json({ success: true });
        } catch (error) {
            logger.error('[FleetMind] Delete conversation error', { error: error instanceof Error ? error.message : String(error) });
            res.status(500).json({ error: 'Internal server error' });
        }
    }

    async getAlertRanking(req: Request, res: Response): Promise<void> {
        try {
            const orgId = req.orgId!;
            const limit = req.query.limit ? parseInt(req.query.limit as string, 10) : 50;
            const acknowledged = req.query.acknowledged === 'true' ? true : req.query.acknowledged === 'false' ? false : undefined;

            const alerts = await getRankedAlerts(orgId, { limit, acknowledged });
            res.json({ success: true, data: alerts });
        } catch (error) {
            logger.error('[FleetMind] Alert ranking error', { error: error instanceof Error ? error.message : String(error) });
            res.status(500).json({ error: 'Internal server error' });
        }
    }

    async updateAlertWeights(req: Request, res: Response): Promise<void> {
        try {
            const orgId = req.orgId!;
            const { weights } = req.body;

            if (!weights || typeof weights !== 'object') {
                res.status(400).json({ error: 'Weights object is required' });
                return;
            }

            await organizationService.updateOrganizationConfig(orgId, { fleetmindWeights: weights });

            res.json({ success: true });
        } catch (error) {
            logger.error('[FleetMind] Update weights error', { error: error instanceof Error ? error.message : String(error) });
            res.status(500).json({ error: 'Internal server error' });
        }
    }

    async triggerIndexing(req: Request, res: Response): Promise<void> {
        try {
            const orgId = req.orgId!;
            await enqueueReindexOrg(orgId);
            res.json({ success: true, message: 'Re-indexing enqueued' });
        } catch (error) {
            logger.error('[FleetMind] Trigger indexing error', { error: error instanceof Error ? error.message : String(error) });
            res.status(500).json({ error: 'Internal server error' });
        }
    }
}
