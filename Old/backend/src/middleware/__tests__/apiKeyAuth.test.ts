import { NextFunction, Request, Response } from 'express';
import { mockRequest, mockResponse } from '../../test/utils';

// --- Mocks ---

jest.mock('../../lib/prisma', () => ({
    prisma: {
        organization: { findUnique: jest.fn() }
    }
}));

jest.mock('../auth', () => ({
    authenticate: jest.fn()
}));

jest.mock('../requireOrg', () => ({
    requireOrg: jest.fn()
}));

jest.mock('../../config/env', () => ({
    config: {
        commandCenter: { apiRateLimit: 1000 },
        jwt: { secret: 'test-secret' }
    }
}));

jest.mock('../../utils/logger', () => ({
    createLogger: jest.fn(() => ({
        info: jest.fn(),
        warn: jest.fn(),
        error: jest.fn(),
        debug: jest.fn()
    }))
}));

// --- Imports (after mocks) ---

import { prisma } from '../../lib/prisma';
import { authenticate } from '../auth';
import { apiKeyAuth, authenticateApiKeyOrJwt } from '../apiKeyAuth';
import { requireOrg } from '../requireOrg';

const mockedFindUnique = prisma.organization.findUnique as jest.Mock;
const mockedAuthenticate = authenticate as jest.Mock;
const mockedRequireOrg = requireOrg as jest.Mock;

describe('apiKeyAuth middleware', () => {
    let req: Partial<Request>;
    let res: Partial<Response>;
    let next: jest.Mock;

    beforeEach(() => {
        jest.clearAllMocks();
        req = mockRequest();
        res = mockResponse();
        next = jest.fn();
    });

    describe('apiKeyAuth', () => {
        it('returns 401 when no X-API-Key header is present', async () => {
            await apiKeyAuth(req as Request, res as Response, next);

            expect(res.status).toHaveBeenCalledWith(401);
            expect(res.json).toHaveBeenCalledWith(
                expect.objectContaining({ success: false, error: 'Autenticación requerida' })
            );
            expect(next).not.toHaveBeenCalled();
        });

        it('returns 401 when key is too short (< 16 chars)', async () => {
            req.headers = { 'x-api-key': 'short' };

            await apiKeyAuth(req as Request, res as Response, next);

            expect(res.status).toHaveBeenCalledWith(401);
            expect(res.json).toHaveBeenCalledWith(
                expect.objectContaining({ success: false, error: 'Autenticación requerida' })
            );
            expect(next).not.toHaveBeenCalled();
        });

        it('returns 401 when key is too long (> 128 chars)', async () => {
            req.headers = { 'x-api-key': 'a'.repeat(129) };

            await apiKeyAuth(req as Request, res as Response, next);

            expect(res.status).toHaveBeenCalledWith(401);
            expect(next).not.toHaveBeenCalled();
        });

        it('returns 401 when key is not found in the database', async () => {
            const validKey = 'a'.repeat(32);
            req.headers = { 'x-api-key': validKey };
            mockedFindUnique.mockResolvedValue(null);

            await apiKeyAuth(req as Request, res as Response, next);

            expect(mockedFindUnique).toHaveBeenCalledWith({ where: { apiKey: validKey } });
            expect(res.status).toHaveBeenCalledWith(401);
            expect(next).not.toHaveBeenCalled();
        });

        it('sets req.user with apikey: prefix and VIEWER role on valid key', async () => {
            const validKey = 'a'.repeat(32);
            const org = { id: 42 };
            req.headers = { 'x-api-key': validKey };
            mockedFindUnique.mockResolvedValue(org);

            await apiKeyAuth(req as Request, res as Response, next);

            expect((req as Request).user).toEqual(
                expect.objectContaining({
                    id: 'apikey:42',
                    email: 'apikey-42@system.internal',
                    role: 'VIEWER',
                    organizationId: 42
                })
            );
        });

        it('sets req.orgId and req.org on valid key', async () => {
            const validKey = 'a'.repeat(32);
            const org = { id: 7 };
            req.headers = { 'x-api-key': validKey };
            mockedFindUnique.mockResolvedValue(org);

            await apiKeyAuth(req as Request, res as Response, next);

            expect((req as Request).orgId).toBe(7);
            expect((req as Request).org).toEqual({ id: 7, fromToken: false });
        });

        it('sets req.authType to "apikey" on valid key', async () => {
            const validKey = 'a'.repeat(32);
            req.headers = { 'x-api-key': validKey };
            mockedFindUnique.mockResolvedValue({ id: 1 });

            await apiKeyAuth(req as Request, res as Response, next);

            expect((req as Request).authType).toBe('apikey');
        });

        it('calls next() on valid key', async () => {
            const validKey = 'a'.repeat(32);
            req.headers = { 'x-api-key': validKey };
            mockedFindUnique.mockResolvedValue({ id: 1 });

            await apiKeyAuth(req as Request, res as Response, next);

            expect(next).toHaveBeenCalledTimes(1);
            expect(next).toHaveBeenCalledWith();
        });

        it('returns 500 when Prisma throws an error', async () => {
            const validKey = 'a'.repeat(32);
            req.headers = { 'x-api-key': validKey };
            mockedFindUnique.mockRejectedValue(new Error('DB connection lost'));

            await apiKeyAuth(req as Request, res as Response, next);

            expect(res.status).toHaveBeenCalledWith(500);
            expect(res.json).toHaveBeenCalledWith(
                expect.objectContaining({ success: false, error: 'Error interno' })
            );
            expect(next).not.toHaveBeenCalled();
        });

        it('handles array X-API-Key header by using the first value', async () => {
            const firstKey = 'a'.repeat(32);
            const secondKey = 'b'.repeat(32);
            req.headers = { 'x-api-key': [firstKey, secondKey] };
            mockedFindUnique.mockResolvedValue({ id: 5 });

            await apiKeyAuth(req as Request, res as Response, next);

            expect(mockedFindUnique).toHaveBeenCalledWith({ where: { apiKey: firstKey } });
            expect(next).toHaveBeenCalled();
        });

        it('accepts a key with exactly 16 characters (boundary)', async () => {
            const boundaryKey = 'a'.repeat(16);
            req.headers = { 'x-api-key': boundaryKey };
            mockedFindUnique.mockResolvedValue({ id: 1 });

            await apiKeyAuth(req as Request, res as Response, next);

            expect(mockedFindUnique).toHaveBeenCalledWith({ where: { apiKey: boundaryKey } });
            expect(next).toHaveBeenCalled();
        });

        it('accepts a key with exactly 128 characters (boundary)', async () => {
            const boundaryKey = 'a'.repeat(128);
            req.headers = { 'x-api-key': boundaryKey };
            mockedFindUnique.mockResolvedValue({ id: 1 });

            await apiKeyAuth(req as Request, res as Response, next);

            expect(mockedFindUnique).toHaveBeenCalledWith({ where: { apiKey: boundaryKey } });
            expect(next).toHaveBeenCalled();
        });
    });

    describe('authenticateApiKeyOrJwt', () => {
        it('routes to apiKeyAuth when X-API-Key header is present', async () => {
            const validKey = 'a'.repeat(32);
            req.headers = { 'x-api-key': validKey };
            mockedFindUnique.mockResolvedValue({ id: 1 });

            authenticateApiKeyOrJwt(req as Request, res as Response, next);

            // Give the async apiKeyAuth a tick to resolve
            await Promise.resolve();

            expect(mockedFindUnique).toHaveBeenCalledWith({ where: { apiKey: validKey } });
            expect(mockedAuthenticate).not.toHaveBeenCalled();
        });

        it('routes to authenticate + requireOrg when no API key is present', () => {
            req.headers = {};
            mockedAuthenticate.mockImplementation(
                (_req: Request, _res: Response, cb: NextFunction) => cb()
            );
            mockedRequireOrg.mockImplementation(
                (_req: Request, _res: Response, cb: NextFunction) => cb()
            );

            authenticateApiKeyOrJwt(req as Request, res as Response, next);

            expect(mockedAuthenticate).toHaveBeenCalled();
        });

        it('sets req.authType to "jwt" before calling requireOrg', () => {
            req.headers = {};
            mockedAuthenticate.mockImplementation(
                (_req: Request, _res: Response, cb: NextFunction) => cb()
            );
            mockedRequireOrg.mockImplementation(
                (r: Request, _res: Response, cb: NextFunction) => {
                    expect(r.authType).toBe('jwt');
                    cb();
                }
            );

            authenticateApiKeyOrJwt(req as Request, res as Response, next);

            expect(mockedRequireOrg).toHaveBeenCalled();
        });

        it('passes auth errors to next()', () => {
            req.headers = {};
            const authError = new Error('auth failed');
            mockedAuthenticate.mockImplementation(
                (_req: Request, _res: Response, cb: (err?: unknown) => void) => cb(authError)
            );

            authenticateApiKeyOrJwt(req as Request, res as Response, next);

            expect(next).toHaveBeenCalledWith(authError);
            expect(mockedRequireOrg).not.toHaveBeenCalled();
        });
    });
});
