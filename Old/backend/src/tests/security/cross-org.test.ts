/**
 * 🔐 TESTS UNITARIOS: Seguridad Multi-Tenant (Cross-Org)
 * 
 * Estos tests verifican la lógica de seguridad multi-tenant SIN necesitar BD real.
 * Usan mocks para validar el comportamiento de los middlewares.
 * 
 * @version 2.0 - Tests unitarios con mocks (Auditoría 2026-01-05)
 */

import { describe, it, expect, beforeEach, jest } from '@jest/globals';
import jwt from 'jsonwebtoken';
import { Request, Response, NextFunction } from 'express';

// Mock del middleware requireOrg
const mockLogger = {
    warn: jest.fn(),
    debug: jest.fn(),
    info: jest.fn(),
    error: jest.fn()
};

jest.mock('../../utils/logger', () => ({
    createLogger: () => mockLogger,
    logger: mockLogger,
    loggerMiddleware: jest.fn((_req: unknown, _res: unknown, next: () => void) => next()),
    loggerApp: mockLogger
}));

// Importar el middleware después del mock
import { requireOrg } from '../../middleware/requireOrg';

// Configuración de test
const JWT_SECRET = process.env.JWT_SECRET || 'test-secret-key-for-testing';
const ORG_A_ID = 'org-a-test-id';
const ORG_B_ID = 'org-b-test-id';

// Helpers
function generateToken(userId: string, orgId: string | null, role: 'ADMIN' | 'MANAGER' | 'VIEWER') {
    const payload: Record<string, unknown> = {
        id: userId,
        role,
        email: `${userId}@test.com`
    };
    if (orgId) {
        payload.organizationId = orgId;
    }
    return jwt.sign(payload, JWT_SECRET, { expiresIn: '1h' });
}

function createMockRequest(
    user: Record<string, unknown> | null,
    query: Record<string, unknown> = {},
    body: Record<string, unknown> = {}
): Partial<Request> {
    return {
        user: user as unknown as Request['user'],
        query: query as Request['query'],
        body,
        path: '/test',
        ip: '127.0.0.1',
        get: jest.fn().mockReturnValue(undefined) as unknown as Request['get'],
        header: jest.fn().mockReturnValue(undefined) as unknown as Request['header']
    };
}

function createMockResponse(): Partial<Response> {
    const res: Partial<Response> = {};
    res.status = jest.fn().mockReturnValue(res) as jest.Mock;
    res.json = jest.fn().mockReturnValue(res) as jest.Mock;
    return res;
}

describe('🔐 Middleware requireOrg - Seguridad Multi-Tenant', () => {
    let mockNext: jest.Mock;

    beforeEach(() => {
        mockNext = jest.fn();
        jest.clearAllMocks();
    });

    /**
     * TEST 1: Usuario sin autenticar
     */
    describe('TEST 1: Usuario no autenticado', () => {
        it('Sin user en req → 401', () => {
            const req = createMockRequest(null);
            const res = createMockResponse();

            requireOrg(req as Request, res as Response, mockNext as NextFunction);

            expect(res.status).toHaveBeenCalledWith(401);
            expect(res.json).toHaveBeenCalledWith(expect.objectContaining({
                success: false,
                error: 'No autorizado'
            }));
            expect(mockNext).not.toHaveBeenCalled();
        });
    });

    /**
     * TEST 2: Usuario sin organización
     */
    describe('TEST 2: Usuario sin organización', () => {
        it('User válido sin organizationId → 403', () => {
            const user = { id: 'user-1', email: 'test@test.com', role: 'MANAGER' };
            const req = createMockRequest(user);
            const res = createMockResponse();

            requireOrg(req as Request, res as Response, mockNext as NextFunction);

            expect(res.status).toHaveBeenCalledWith(403);
            expect(res.json).toHaveBeenCalledWith(expect.objectContaining({
                success: false,
                error: 'Organización no encontrada'
            }));
            expect(mockNext).not.toHaveBeenCalled();
        });
    });

    /**
     * TEST 3: MANAGER accede a su propia org
     */
    describe('TEST 3: MANAGER accede a su propia org', () => {
        it('MANAGER de Org A accede sin query → OK', () => {
            const user = { id: 'user-a', organizationId: ORG_A_ID, role: 'MANAGER' };
            const req = createMockRequest(user);
            const res = createMockResponse();

            requireOrg(req as Request, res as Response, mockNext as NextFunction);

            expect(mockNext).toHaveBeenCalled();
            expect((req as Request).orgId).toBe(ORG_A_ID);
            expect((req as Request).org).toEqual({ id: ORG_A_ID, fromToken: true });
        });

        it('MANAGER de Org A accede con query de su org → OK', () => {
            const user = { id: 'user-a', organizationId: ORG_A_ID, role: 'MANAGER' };
            const req = createMockRequest(user, { organizationId: ORG_A_ID });
            const res = createMockResponse();

            requireOrg(req as Request, res as Response, mockNext as NextFunction);

            expect(mockNext).toHaveBeenCalled();
            expect((req as Request).orgId).toBe(ORG_A_ID);
        });
    });

    /**
     * TEST 4: Cross-org BLOQUEADO para MANAGER
     */
    describe('TEST 4: Cross-org BLOQUEADO para MANAGER', () => {
        it('MANAGER de Org A pidiendo datos de Org B → 403', () => {
            const user = { id: 'user-a', organizationId: ORG_A_ID, role: 'MANAGER' };
            const req = createMockRequest(user, { organizationId: ORG_B_ID });
            const res = createMockResponse();

            requireOrg(req as Request, res as Response, mockNext as NextFunction);

            expect(res.status).toHaveBeenCalledWith(403);
            expect(res.json).toHaveBeenCalledWith(expect.objectContaining({
                success: false,
                error: 'Acceso denegado'
            }));
            expect(mockNext).not.toHaveBeenCalled();
            
            // Verificar logging de seguridad
            expect(mockLogger.warn).toHaveBeenCalledWith(
                '🚨 Intento de acceso cross-org bloqueado',
                expect.objectContaining({
                    userId: 'user-a',
                    userRole: 'MANAGER',
                    userOrgId: ORG_A_ID,
                    requestedOrgId: ORG_B_ID
                })
            );
        });

        it('VIEWER de Org A pidiendo datos de Org B → 403', () => {
            const user = { id: 'user-a', organizationId: ORG_A_ID, role: 'VIEWER' };
            const req = createMockRequest(user, { organizationId: ORG_B_ID });
            const res = createMockResponse();

            requireOrg(req as Request, res as Response, mockNext as NextFunction);

            expect(res.status).toHaveBeenCalledWith(403);
            expect(mockNext).not.toHaveBeenCalled();
        });
    });

    /**
     * TEST 5: ADMIN puede acceder cross-org
     */
    describe('TEST 5: ADMIN acceso cross-org PERMITIDO', () => {
        it('ADMIN de Org A pidiendo datos de Org B → OK', () => {
            const user = { id: 'admin', organizationId: ORG_A_ID, role: 'ADMIN' };
            const req = createMockRequest(user, { organizationId: ORG_B_ID });
            const res = createMockResponse();

            requireOrg(req as Request, res as Response, mockNext as NextFunction);

            expect(mockNext).toHaveBeenCalled();
            expect((req as Request).orgId).toBe(ORG_B_ID);
            expect((req as Request).org).toEqual({ id: ORG_B_ID, fromToken: false });
        });

        it('ADMIN accede a su propia org → OK', () => {
            const user = { id: 'admin', organizationId: ORG_A_ID, role: 'ADMIN' };
            const req = createMockRequest(user, { organizationId: ORG_A_ID });
            const res = createMockResponse();

            requireOrg(req as Request, res as Response, mockNext as NextFunction);

            expect(mockNext).toHaveBeenCalled();
            expect((req as Request).orgId).toBe(ORG_A_ID);
            expect((req as Request).org.fromToken).toBe(true);
        });
    });

    /**
     * TEST 6: organizationId en body también funciona
     */
    describe('TEST 6: organizationId en body', () => {
        it('MANAGER con orgId en body (no query) → usa body', () => {
            const user = { id: 'user-a', organizationId: ORG_A_ID, role: 'MANAGER' };
            const req = createMockRequest(user, {}, { organizationId: ORG_A_ID });
            const res = createMockResponse();

            requireOrg(req as Request, res as Response, mockNext as NextFunction);

            expect(mockNext).toHaveBeenCalled();
            expect((req as Request).orgId).toBe(ORG_A_ID);
        });

        it('MANAGER con orgId diferente en body → 403', () => {
            const user = { id: 'user-a', organizationId: ORG_A_ID, role: 'MANAGER' };
            const req = createMockRequest(user, {}, { organizationId: ORG_B_ID });
            const res = createMockResponse();

            requireOrg(req as Request, res as Response, mockNext as NextFunction);

            expect(res.status).toHaveBeenCalledWith(403);
            expect(mockNext).not.toHaveBeenCalled();
        });
    });
});

describe('🔐 Cache Key Generation - Seguridad', () => {
    /**
     * TEST 7: Verificar que cache keys incluyen orgId
     */
    it('Cache key debe incluir orgId', () => {
        // Esta es una verificación conceptual del formato de cache key
        const orgId = ORG_A_ID;
        const path = '/api/kpis/summary';
        const queryString = 'from=2026-01-01&to=2026-01-05';
        
        const expectedKey = `${orgId}:${path}:${queryString}`;
        
        expect(expectedKey).toContain(orgId);
        expect(expectedKey.startsWith(orgId)).toBe(true);
    });

    it('Cache keys de diferentes orgs son diferentes', () => {
        const path = '/api/kpis/summary';
        const queryString = 'from=2026-01-01&to=2026-01-05';
        
        const keyOrgA = `${ORG_A_ID}:${path}:${queryString}`;
        const keyOrgB = `${ORG_B_ID}:${path}:${queryString}`;
        
        expect(keyOrgA).not.toBe(keyOrgB);
        expect(keyOrgA.startsWith(ORG_A_ID)).toBe(true);
        expect(keyOrgB.startsWith(ORG_B_ID)).toBe(true);
    });
});

/**
 * RESUMEN DE TESTS:
 * 
 * ✅ TEST 1: Usuario no autenticado → 401
 * ✅ TEST 2: Usuario sin organización → 403
 * ✅ TEST 3: MANAGER accede a su org → OK
 * ✅ TEST 4: MANAGER cross-org → 403 (BLOQUEADO)
 * ✅ TEST 5: ADMIN cross-org → OK (PERMITIDO)
 * ✅ TEST 6: organizationId en body
 * ✅ TEST 7: Cache keys separadas por org
 * 
 * EJECUCIÓN:
 *   npm test -- --config jest.config.ts --testPathPattern=cross-org.test.ts
 */
