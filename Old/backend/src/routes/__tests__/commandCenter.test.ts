import express from 'express';
import request from 'supertest';

// --- Mocks (must be before import of router) ---

jest.mock('../../middleware/apiKeyAuth', () => ({
    authenticateApiKeyOrJwt: (req: any, _res: any, next: any) => {
        req.orgId = req.headers['x-org-id'] || undefined;
        next();
    },
    commandCenterRateLimit: (_req: any, _res: any, next: any) => next(),
}));

jest.mock('../../services/CommandCenterService', () => ({
    commandCenterService: {
        getFleetOverview: jest.fn(),
        getOrgPositions: jest.fn(),
        getVehicleDetail: jest.fn(),
    },
}));

jest.mock('../../websocket/commandCenterWebSocket', () => ({
    CommandCenterWebSocket: {
        getStats: jest.fn().mockReturnValue({ totalClients: 0, clientsByOrg: {} }),
    },
}));

jest.mock('../../utils/logger', () => ({
    createLogger: jest.fn(() => ({
        info: jest.fn(),
        warn: jest.fn(),
        error: jest.fn(),
        debug: jest.fn(),
    })),
}));

import commandCenterRouter from '../commandCenter';
import { commandCenterService } from '../../services/CommandCenterService';
import { CommandCenterWebSocket } from '../../websocket/commandCenterWebSocket';

const mockService = commandCenterService as jest.Mocked<typeof commandCenterService>;
const mockWs = CommandCenterWebSocket as jest.Mocked<typeof CommandCenterWebSocket>;

describe('Command Center Routes', () => {
    let app: express.Express;

    beforeAll(() => {
        app = express();
        app.use(express.json());
        app.use('/api/command-center', commandCenterRouter);
    });

    afterEach(() => {
        jest.clearAllMocks();
    });

    // -------------------------------------------------------
    // GET /api/command-center/fleet
    // -------------------------------------------------------
    describe('GET /api/command-center/fleet', () => {
        it('should return 200 with fleet overview when orgId is present', async () => {
            const mockOverview = {
                totalVehicles: 5,
                activeVehicles: 3,
                alerts: [],
            };
            mockService.getFleetOverview.mockResolvedValue(mockOverview as any);

            const res = await request(app)
                .get('/api/command-center/fleet')
                .set('x-org-id', 'org-123');

            expect(res.status).toBe(200);
            expect(res.body).toEqual({ success: true, data: mockOverview });
            expect(mockService.getFleetOverview).toHaveBeenCalledWith('org-123');
        });

        it('should return 400 when orgId is missing', async () => {
            const res = await request(app)
                .get('/api/command-center/fleet');

            expect(res.status).toBe(400);
            expect(res.body).toEqual({
                success: false,
                error: 'Organization ID requerido',
            });
            expect(mockService.getFleetOverview).not.toHaveBeenCalled();
        });

        it('should return 500 when service throws an error', async () => {
            mockService.getFleetOverview.mockRejectedValue(new Error('DB down'));

            const res = await request(app)
                .get('/api/command-center/fleet')
                .set('x-org-id', 'org-123');

            expect(res.status).toBe(500);
            expect(res.body).toEqual({ success: false, error: 'Error interno' });
        });

        it('should return 500 when service throws a non-Error value', async () => {
            mockService.getFleetOverview.mockRejectedValue('unexpected string error');

            const res = await request(app)
                .get('/api/command-center/fleet')
                .set('x-org-id', 'org-123');

            expect(res.status).toBe(500);
            expect(res.body).toEqual({ success: false, error: 'Error interno' });
        });
    });

    // -------------------------------------------------------
    // GET /api/command-center/positions
    // -------------------------------------------------------
    describe('GET /api/command-center/positions', () => {
        it('should return 200 with positions array and count', async () => {
            const mockPositions = [
                { vehicleId: 'v1', lat: 40.4168, lng: -3.7038 },
                { vehicleId: 'v2', lat: 40.4530, lng: -3.6883 },
            ];
            mockService.getOrgPositions.mockReturnValue(mockPositions as any);

            const res = await request(app)
                .get('/api/command-center/positions')
                .set('x-org-id', 'org-456');

            expect(res.status).toBe(200);
            expect(res.body).toEqual({
                success: true,
                data: mockPositions,
                count: 2,
            });
            expect(mockService.getOrgPositions).toHaveBeenCalledWith('org-456');
        });

        it('should return 200 with empty array when no positions exist', async () => {
            mockService.getOrgPositions.mockReturnValue([] as any);

            const res = await request(app)
                .get('/api/command-center/positions')
                .set('x-org-id', 'org-456');

            expect(res.status).toBe(200);
            expect(res.body).toEqual({
                success: true,
                data: [],
                count: 0,
            });
        });

        it('should return 400 when orgId is missing', async () => {
            const res = await request(app)
                .get('/api/command-center/positions');

            expect(res.status).toBe(400);
            expect(res.body).toEqual({
                success: false,
                error: 'Organization ID requerido',
            });
            expect(mockService.getOrgPositions).not.toHaveBeenCalled();
        });

        it('should return 500 when service throws', async () => {
            mockService.getOrgPositions.mockImplementation(() => {
                throw new Error('Redis unavailable');
            });

            const res = await request(app)
                .get('/api/command-center/positions')
                .set('x-org-id', 'org-456');

            expect(res.status).toBe(500);
            expect(res.body).toEqual({ success: false, error: 'Error interno' });
        });
    });

    // -------------------------------------------------------
    // GET /api/command-center/vehicle/:id
    // -------------------------------------------------------
    describe('GET /api/command-center/vehicle/:id', () => {
        it('should return 200 with vehicle detail', async () => {
            const mockDetail = {
                id: 'v-abc',
                plate: 'ABC-1234',
                status: 'active',
                lastPosition: { lat: 40.4168, lng: -3.7038 },
            };
            mockService.getVehicleDetail.mockResolvedValue(mockDetail as any);

            const res = await request(app)
                .get('/api/command-center/vehicle/v-abc')
                .set('x-org-id', 'org-789');

            expect(res.status).toBe(200);
            expect(res.body).toEqual({ success: true, data: mockDetail });
            expect(mockService.getVehicleDetail).toHaveBeenCalledWith('v-abc', 'org-789');
        });

        it('should return 400 when orgId is missing', async () => {
            const res = await request(app)
                .get('/api/command-center/vehicle/v-abc');

            expect(res.status).toBe(400);
            expect(res.body).toEqual({
                success: false,
                error: 'Organization ID requerido',
            });
            expect(mockService.getVehicleDetail).not.toHaveBeenCalled();
        });

        it('should return 404 when vehicle is not found', async () => {
            mockService.getVehicleDetail.mockResolvedValue(null);

            const res = await request(app)
                .get('/api/command-center/vehicle/nonexistent')
                .set('x-org-id', 'org-789');

            expect(res.status).toBe(404);
            expect(res.body).toEqual({
                success: false,
                error: 'Vehículo no encontrado',
            });
        });

        it('should return 500 when service throws an Error', async () => {
            mockService.getVehicleDetail.mockRejectedValue(new Error('Timeout'));

            const res = await request(app)
                .get('/api/command-center/vehicle/v-abc')
                .set('x-org-id', 'org-789');

            expect(res.status).toBe(500);
            expect(res.body).toEqual({ success: false, error: 'Error interno' });
        });

        it('should return 500 when service throws a non-Error value', async () => {
            mockService.getVehicleDetail.mockRejectedValue(42);

            const res = await request(app)
                .get('/api/command-center/vehicle/v-abc')
                .set('x-org-id', 'org-789');

            expect(res.status).toBe(500);
            expect(res.body).toEqual({ success: false, error: 'Error interno' });
        });
    });

    // -------------------------------------------------------
    // GET /api/command-center/status
    // -------------------------------------------------------
    describe('GET /api/command-center/status', () => {
        it('should return 200 with websocket stats', async () => {
            const mockStats = { totalClients: 3, clientsByOrg: { 'org-1': 2, 'org-2': 1 } };
            mockWs.getStats.mockReturnValue(mockStats);

            const res = await request(app)
                .get('/api/command-center/status');

            expect(res.status).toBe(200);
            expect(res.body.success).toBe(true);
            expect(res.body.data.websocket).toEqual(mockStats);
        });

        it('should include a valid ISO timestamp in the response', async () => {
            const res = await request(app)
                .get('/api/command-center/status');

            expect(res.status).toBe(200);
            expect(res.body.data.timestamp).toBeDefined();
            const parsed = new Date(res.body.data.timestamp);
            expect(parsed.toISOString()).toBe(res.body.data.timestamp);
        });

        it('should not require orgId (no 400 even without header)', async () => {
            const res = await request(app)
                .get('/api/command-center/status');

            expect(res.status).toBe(200);
            expect(res.body.success).toBe(true);
        });
    });
});
