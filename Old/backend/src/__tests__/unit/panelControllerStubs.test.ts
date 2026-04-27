/**
 * Regression guard for audit v15-KARPATHY FINDING-T10-NEW-03.
 *
 * Before the fix, PanelController.getTimeStats / getSpeedStats / getGeofenceStats
 * returned `Math.random()` values to authenticated tenants as if they were real KPIs.
 * The fix retires these endpoints behind 501 Not Implemented until real logic
 * (OperationalKeyCalculator + geofenceService + SpeedViolation) is wired in.
 *
 * These tests lock the contract so a future "I'll just fill it in for the demo" never
 * reopens the wound.
 */
import type { Request, Response } from 'express';
import { PanelController } from '../../controllers/PanelController';

function mockRes(): Response & { _status?: number; _body?: unknown } {
    const res: Partial<Response> & { _status?: number; _body?: unknown } = {};
    res.status = jest.fn((code: number) => {
        res._status = code;
        return res as Response;
    }) as unknown as Response['status'];
    res.json = jest.fn((body: unknown) => {
        res._body = body;
        return res as Response;
    }) as unknown as Response['json'];
    return res as Response & { _status?: number; _body?: unknown };
}

function mockReq(): Request {
    return { orgId: 'org-test', query: {}, params: {} } as unknown as Request;
}

describe('PanelController — retired random endpoints (T10-NEW-03)', () => {
    const controller = new PanelController();

    it.each([
        ['getTimeStats'],
        ['getSpeedStats'],
        ['getGeofenceStats'],
    ])('%s returns 501 Not Implemented with implemented:false', async (method) => {
        const res = mockRes();
        await (controller as unknown as Record<string, (req: Request, res: Response) => Promise<unknown>>)[method](mockReq(), res);
        expect(res._status).toBe(501);
        expect(res._body).toMatchObject({
            success: false,
            error: 'Not implemented',
            implemented: false,
        });
    });

    it('no Math.random() leak in response body of retired endpoints', async () => {
        const res = mockRes();
        await controller.getSpeedStats(mockReq(), res);
        // Historical shape included numeric fields like totalViolations / avgViolationSpeed
        // generated with Math.random(). The 501 body must NOT carry any of them.
        const body = res._body as Record<string, unknown>;
        expect(body).not.toHaveProperty('totalViolations');
        expect(body).not.toHaveProperty('avgViolationSpeed');
        expect(body).not.toHaveProperty('maxViolationSpeed');
        expect(body).not.toHaveProperty('topViolationZones');
    });
});
