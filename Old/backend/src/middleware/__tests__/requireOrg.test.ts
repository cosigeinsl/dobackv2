import { NextFunction, Request, Response } from 'express';
import { requireOrg, attachOrg, validateOrganization } from '../requireOrg';

// Mock createLogger (requireOrg uses createLogger, not the bare logger export)
jest.mock('../../utils/logger', () => ({
    createLogger: jest.fn(() => ({
        info: jest.fn(),
        warn: jest.fn(),
        error: jest.fn(),
        debug: jest.fn()
    })),
    logger: {
        info: jest.fn(),
        warn: jest.fn(),
        error: jest.fn(),
        debug: jest.fn()
    }
}));

// --- helpers ---
interface MockUser {
    id: string;
    email: string;
    role: string;
    organizationId: string | null;
    name: string;
}

const makeUser = (overrides: Partial<MockUser> = {}): MockUser => ({
    id: 'user-1',
    email: 'user@test.com',
    role: 'MANAGER',
    organizationId: 'org-100',
    name: 'Test User',
    ...overrides
});

const mockRequest = (overrides: Partial<Request> = {}): Partial<Request> => ({
    path: '/api/test',
    method: 'GET',
    ip: '127.0.0.1',
    headers: {},
    query: {},
    body: {},
    get: jest.fn().mockReturnValue(undefined),
    user: undefined,
    ...overrides
});

const mockResponse = (): Partial<Response> => {
    const res: Partial<Response> = {};
    res.status = jest.fn().mockReturnValue(res);
    res.json = jest.fn().mockReturnValue(res);
    return res;
};

describe('requireOrg middleware', () => {
    let req: Partial<Request>;
    let res: Partial<Response>;
    let next: NextFunction;

    beforeEach(() => {
        req = mockRequest();
        res = mockResponse();
        next = jest.fn();
        jest.clearAllMocks();
    });

    // -------------------------------------------------------
    // 1. No authenticated user → 401
    // -------------------------------------------------------
    describe('unauthenticated request', () => {
        it('should return 401 when req.user is undefined', () => {
            requireOrg(req as Request, res as Response, next);

            expect(res.status).toHaveBeenCalledWith(401);
            expect(res.json).toHaveBeenCalledWith(
                expect.objectContaining({ success: false, error: 'No autorizado' })
            );
            expect(next).not.toHaveBeenCalled();
        });

        it('should return 401 when req.user is null', () => {
            req.user = null as unknown as Express.User;

            requireOrg(req as Request, res as Response, next);

            expect(res.status).toHaveBeenCalledWith(401);
            expect(next).not.toHaveBeenCalled();
        });
    });

    // -------------------------------------------------------
    // 2. User without organizationId (non-ADMIN) → 403
    // -------------------------------------------------------
    describe('user without organization', () => {
        it('should return 403 for MANAGER with no organizationId', () => {
            req.user = makeUser({ organizationId: null, role: 'MANAGER' }) as unknown as Express.User;

            requireOrg(req as Request, res as Response, next);

            expect(res.status).toHaveBeenCalledWith(403);
            expect(res.json).toHaveBeenCalledWith(
                expect.objectContaining({ success: false, error: 'Organización no encontrada' })
            );
            expect(next).not.toHaveBeenCalled();
        });

        it('should return 403 for USER role with no organizationId', () => {
            req.user = makeUser({ organizationId: null, role: 'USER' }) as unknown as Express.User;

            requireOrg(req as Request, res as Response, next);

            expect(res.status).toHaveBeenCalledWith(403);
            expect(next).not.toHaveBeenCalled();
        });
    });

    // -------------------------------------------------------
    // 3. ADMIN without organizationId → allowed (pass-through)
    // -------------------------------------------------------
    describe('ADMIN without organization', () => {
        it('should call next and set orgId to undefined', () => {
            req.user = makeUser({ organizationId: null, role: 'ADMIN' }) as unknown as Express.User;

            requireOrg(req as Request, res as Response, next);

            expect(next).toHaveBeenCalled();
            expect(req.orgId).toBeUndefined();
            expect(req.org).toEqual({ id: '', fromToken: true });
        });
    });

    // -------------------------------------------------------
    // 4. Normal user with orgId → sets req.orgId
    // -------------------------------------------------------
    describe('user with own organization', () => {
        it('should set req.orgId to user organizationId and call next', () => {
            req.user = makeUser({ organizationId: 'org-100', role: 'MANAGER' }) as unknown as Express.User;

            requireOrg(req as Request, res as Response, next);

            expect(next).toHaveBeenCalled();
            expect(req.orgId).toBe('org-100');
            expect(req.org).toEqual({ id: 'org-100', fromToken: true });
        });

        it('should set req.user.organizationId for backward compat', () => {
            const user = makeUser({ organizationId: 'org-200' });
            req.user = user as unknown as Express.User;

            requireOrg(req as Request, res as Response, next);

            expect((req.user as unknown as MockUser).organizationId).toBe('org-200');
        });
    });

    // -------------------------------------------------------
    // 5. ADMIN overriding organization via query
    // -------------------------------------------------------
    describe('ADMIN cross-org access', () => {
        it('should allow ADMIN to access another org via query param', () => {
            req.user = makeUser({ organizationId: 'org-admin', role: 'ADMIN' }) as unknown as Express.User;
            req.query = { organizationId: 'org-other' };

            requireOrg(req as Request, res as Response, next);

            expect(next).toHaveBeenCalled();
            expect(req.orgId).toBe('org-other');
            expect(req.org).toEqual({ id: 'org-other', fromToken: false });
        });

        it('should allow ADMIN to access another org via body', () => {
            req.user = makeUser({ organizationId: 'org-admin', role: 'ADMIN' }) as unknown as Express.User;
            req.body = { organizationId: 'org-body' };

            requireOrg(req as Request, res as Response, next);

            expect(next).toHaveBeenCalled();
            expect(req.orgId).toBe('org-body');
        });

        it('should allow ADMIN to access another org via X-Organization-ID header', () => {
            req.user = makeUser({ organizationId: 'org-admin', role: 'ADMIN' }) as unknown as Express.User;
            req.get = jest.fn((header: string) =>
                header.toLowerCase() === 'x-organization-id' ? 'org-header' : undefined
            ) as Request['get'];

            requireOrg(req as Request, res as Response, next);

            expect(next).toHaveBeenCalled();
            expect(req.orgId).toBe('org-header');
        });

        it('should use own org when ADMIN requests same org', () => {
            req.user = makeUser({ organizationId: 'org-same', role: 'ADMIN' }) as unknown as Express.User;
            req.query = { organizationId: 'org-same' };

            requireOrg(req as Request, res as Response, next);

            expect(next).toHaveBeenCalled();
            expect(req.orgId).toBe('org-same');
            expect(req.org).toEqual({ id: 'org-same', fromToken: true });
        });
    });

    // -------------------------------------------------------
    // 6. Non-ADMIN cross-org → 403
    // -------------------------------------------------------
    describe('non-ADMIN cross-org access blocked', () => {
        it('should return 403 for MANAGER requesting different org via query', () => {
            req.user = makeUser({ organizationId: 'org-100', role: 'MANAGER' }) as unknown as Express.User;
            req.query = { organizationId: 'org-other' };

            requireOrg(req as Request, res as Response, next);

            expect(res.status).toHaveBeenCalledWith(403);
            expect(res.json).toHaveBeenCalledWith(
                expect.objectContaining({ success: false, error: 'Acceso denegado' })
            );
            expect(next).not.toHaveBeenCalled();
        });

        it('should return 403 for USER requesting different org via body', () => {
            req.user = makeUser({ organizationId: 'org-100', role: 'USER' }) as unknown as Express.User;
            req.body = { organizationId: 'org-other' };

            requireOrg(req as Request, res as Response, next);

            expect(res.status).toHaveBeenCalledWith(403);
            expect(next).not.toHaveBeenCalled();
        });

        it('should allow non-ADMIN when requested org matches own org', () => {
            req.user = makeUser({ organizationId: 'org-100', role: 'MANAGER' }) as unknown as Express.User;
            req.query = { organizationId: 'org-100' };

            requireOrg(req as Request, res as Response, next);

            expect(next).toHaveBeenCalled();
            expect(req.orgId).toBe('org-100');
        });
    });

    // -------------------------------------------------------
    // 7. Internal error handling → 500
    // -------------------------------------------------------
    describe('internal error handling', () => {
        it('should return 500 when an unexpected error occurs', () => {
            // Force an error by making req.user a getter that throws
            const badReq = mockRequest();
            Object.defineProperty(badReq, 'user', {
                get() { throw new Error('Unexpected crash'); },
                configurable: true
            });

            requireOrg(badReq as Request, res as Response, next);

            expect(res.status).toHaveBeenCalledWith(500);
            expect(res.json).toHaveBeenCalledWith(
                expect.objectContaining({ success: false, error: 'Error interno' })
            );
            expect(next).not.toHaveBeenCalled();
        });
    });

    // -------------------------------------------------------
    // 8. Backward-compatible aliases
    // -------------------------------------------------------
    describe('aliases', () => {
        it('attachOrg should be the same function as requireOrg', () => {
            expect(attachOrg).toBe(requireOrg);
        });

        it('validateOrganization should be the same function as requireOrg', () => {
            expect(validateOrganization).toBe(requireOrg);
        });
    });
});
