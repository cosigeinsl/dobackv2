import { FleetMindController } from '../../controllers/FleetMindController';

// Mock all FleetMind services
jest.mock('../../services/fleetmind/FleetMindService', () => ({
    chat: jest.fn()
}));

jest.mock('../../services/fleetmind/ConversationService', () => ({
    listConversations: jest.fn().mockResolvedValue([]),
    findByIdAndOrg: jest.fn(),
    getHistory: jest.fn().mockResolvedValue([]),
    deleteConversation: jest.fn()
}));

jest.mock('../../services/fleetmind/AlertScoringService', () => ({
    getRankedAlerts: jest.fn().mockResolvedValue([])
}));

jest.mock('../../services/fleetmind/FleetMindQueueService', () => ({
    enqueueReindexOrg: jest.fn()
}));

import { chat } from '../../services/fleetmind/FleetMindService';

const mockChat = chat as jest.Mock;

describe('FleetMindController', () => {
    let controller: FleetMindController;
    let mockReq: Record<string, unknown>;
    let mockRes: { status: jest.Mock; json: jest.Mock };

    beforeEach(() => {
        controller = new FleetMindController();
        mockRes = {
            status: jest.fn().mockReturnThis(),
            json: jest.fn()
        };
        mockReq = {
            orgId: 'org-test-1',
            user: { id: 'user-1' },
            body: {},
            params: {},
            query: {}
        };
    });

    describe('sendMessage', () => {
        it('should return 400 for empty message', async () => {
            mockReq.body = { message: '' };

            await controller.sendMessage(mockReq as any, mockRes as any);

            expect(mockRes.status).toHaveBeenCalledWith(400);
            expect(mockRes.json).toHaveBeenCalledWith(expect.objectContaining({ error: 'Message is required' }));
        });

        it('should return 400 for message over 2000 chars', async () => {
            mockReq.body = { message: 'x'.repeat(2001) };

            await controller.sendMessage(mockReq as any, mockRes as any);

            expect(mockRes.status).toHaveBeenCalledWith(400);
        });

        it('should return 401 if no user', async () => {
            mockReq.user = undefined;
            mockReq.body = { message: 'test' };

            await controller.sendMessage(mockReq as any, mockRes as any);

            expect(mockRes.status).toHaveBeenCalledWith(401);
        });

        it('should call chat service and return response', async () => {
            mockReq.body = { message: 'How are my vehicles?' };
            mockChat.mockResolvedValueOnce({
                conversationId: 'conv-1',
                messageId: 'msg-1',
                content: 'Your fleet is doing well.',
                confidence: 'high',
                citations: [],
                tokensUsed: 100
            });

            await controller.sendMessage(mockReq as any, mockRes as any);

            expect(mockChat).toHaveBeenCalledWith('org-test-1', 'user-1', 'How are my vehicles?', undefined);
            expect(mockRes.json).toHaveBeenCalledWith(expect.objectContaining({
                success: true,
                data: expect.objectContaining({ confidence: 'high' })
            }));
        });

        it('should return 503 on LLM failure', async () => {
            mockReq.body = { message: 'test' };
            mockChat.mockRejectedValueOnce(new Error('OpenAI timeout'));

            await controller.sendMessage(mockReq as any, mockRes as any);

            expect(mockRes.status).toHaveBeenCalledWith(503);
        });
    });
});
