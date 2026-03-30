import bcrypt from 'bcrypt';
import { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';

// Mock de lib/prisma (singleton pattern used in source) - must be before import
const mockUserFindUnique = jest.fn();
const mockOrgFindUnique = jest.fn();
const mockOrgFindFirst = jest.fn();

jest.mock('../../lib/prisma', () => ({
    prisma: {
        user: {
            findUnique: mockUserFindUnique,
            findMany: jest.fn(),
            create: jest.fn(),
            update: jest.fn(),
            delete: jest.fn()
        },
        organization: {
            findUnique: mockOrgFindUnique,
            findFirst: mockOrgFindFirst,
            findMany: jest.fn(),
            create: jest.fn(),
            update: jest.fn(),
            delete: jest.fn()
        }
    },
    withPrismaReconnect: jest.fn((fn: () => unknown) => fn())
}));

import { authenticate, authorize, hashPassword, comparePassword, requireAdmin } from '../auth';

// Mock de bcrypt
jest.mock('bcrypt', () => ({
    hash: jest.fn(),
    compare: jest.fn()
}));

// Mock de jsonwebtoken
jest.mock('jsonwebtoken', () => ({
    sign: jest.fn(),
    verify: jest.fn()
}));

// Mock de logger
jest.mock('../../utils/logger', () => ({
    logger: {
        info: jest.fn(),
        error: jest.fn(),
        warn: jest.fn(),
        debug: jest.fn()
    },
    createLogger: jest.fn(() => ({
        info: jest.fn(),
        error: jest.fn(),
        warn: jest.fn(),
        debug: jest.fn()
    }))
}));

// Mock de config
jest.mock('../../config/env', () => ({
    config: {
        jwt: {
            secret: 'test-secret',
            expiresIn: '1h',
            refreshExpiresIn: '7d'
        }
    }
}));

// Mock de ApiError
jest.mock('../../utils/ApiError', () => ({
    ApiError: class ApiError extends Error {
        statusCode: number;
        constructor(statusCode: number, message: string) {
            super(message);
            this.statusCode = statusCode;
            this.name = 'ApiError';
        }
    }
}));

// Mock de middleware/error
jest.mock('../error', () => ({
    AppError: class AppError extends Error {
        statusCode: number;
        constructor(message: string, statusCode: number) {
            super(message);
            this.statusCode = statusCode;
            this.name = 'AppError';
        }
    }
}));

// Mock functions
const mockRequestFn = (data: Partial<Request> = {}): Partial<Request> => ({
    body: data.body || {},
    query: data.query || {},
    params: data.params || {},
    headers: data.headers || {},
    user: data.user || null,
    method: data.method || 'GET',
    path: data.path || '/test',
    ...data
});

const mockResponseFn = (): Partial<Response> => {
    const res: Partial<Response> = {};
    res.status = jest.fn().mockReturnValue(res);
    res.json = jest.fn().mockReturnValue(res);
    res.send = jest.fn().mockReturnValue(res);
    return res;
};

describe('Auth Middleware', () => {
    let req: Partial<Request>;
    let res: Partial<Response>;
    let next: NextFunction;

    beforeEach(() => {
        req = mockRequestFn();
        res = mockResponseFn();
        next = jest.fn();
        jest.clearAllMocks();
        // Re-set withPrismaReconnect after clearAllMocks (it gets cleared)
        const { withPrismaReconnect } = require('../../lib/prisma');
        withPrismaReconnect.mockImplementation((fn: () => unknown) => fn());
    });

    describe('authenticate', () => {
        it('should authenticate valid token successfully', async () => {
            // Arrange
            const mockUser = {
                id: 'user-123',
                email: 'test@example.com',
                role: 'ADMIN',
                organizationId: 'org-123',
                name: 'Test User',
                password: 'hashedPassword',
                status: 'ACTIVE',
                createdAt: new Date(),
                updatedAt: new Date(),
                Organization: {
                    id: 'org-123',
                    name: 'Test Organization'
                }
            };

            const decodedToken = {
                id: 'user-123',
                email: 'test@example.com',
                role: 'ADMIN',
                organizationId: 'org-123'
            };

            (jwt.verify as jest.Mock).mockReturnValue(decodedToken);
            mockUserFindUnique.mockResolvedValue(mockUser);

            req.headers = {
                authorization: 'Bearer valid-token'
            };

            // Act
            await authenticate(req as Request, res as Response, next);

            // Assert
            expect(jwt.verify).toHaveBeenCalledWith('valid-token', 'test-secret');
            expect(req.user).toEqual(expect.objectContaining({
                id: mockUser.id,
                email: mockUser.email,
                role: mockUser.role,
                organizationId: mockUser.organizationId
            }));
            expect(req.organization).toEqual({
                id: mockUser.Organization.id,
                name: mockUser.Organization.name
            });
            expect(next).toHaveBeenCalled();
        });

        it('should reject request with missing token', async () => {
            // Arrange
            req.headers = {};

            // Act
            await authenticate(req as Request, res as Response, next);

            // Assert
            expect(res.status).toHaveBeenCalledWith(401);
            expect(res.json).toHaveBeenCalledWith(
                expect.objectContaining({
                    error: expect.stringMatching(/[Tt]oken/)
                })
            );
            expect(next).not.toHaveBeenCalled();
        });

        it('should reject request with invalid token format', async () => {
            // Arrange
            req.headers = {
                authorization: 'InvalidFormat'
            };

            // Act
            await authenticate(req as Request, res as Response, next);

            // Assert
            expect(res.status).toHaveBeenCalledWith(401);
            expect(res.json).toHaveBeenCalledWith(
                expect.objectContaining({
                    error: expect.stringMatching(/[Tt]oken|[Aa]utoriz/)
                })
            );
            expect(next).not.toHaveBeenCalled();
        });

        it('should reject request with invalid token', async () => {
            // Arrange
            (jwt.verify as jest.Mock).mockImplementation(() => {
                throw new Error('Invalid token');
            });

            req.headers = {
                authorization: 'Bearer invalid-token'
            };

            // Act
            await authenticate(req as Request, res as Response, next);

            // Assert
            expect(res.status).toHaveBeenCalledWith(401);
            expect(next).not.toHaveBeenCalled();
        });

        it('should reject request when user not found', async () => {
            // Arrange
            const decodedToken = {
                id: 'user-123',
                email: 'test@example.com',
                role: 'ADMIN',
                organizationId: 'org-123'
            };

            (jwt.verify as jest.Mock).mockReturnValue(decodedToken);
            mockUserFindUnique.mockResolvedValue(null);

            req.headers = {
                authorization: 'Bearer valid-token'
            };

            // Act
            await authenticate(req as Request, res as Response, next);

            // Assert
            expect(res.status).toHaveBeenCalledWith(401);
            expect(next).not.toHaveBeenCalled();
        });

        it('should allow OPTIONS requests without authentication', async () => {
            // Arrange
            req.method = 'OPTIONS';

            // Act
            await authenticate(req as Request, res as Response, next);

            // Assert
            expect(next).toHaveBeenCalled();
        });
    });

    describe('authorize', () => {
        beforeEach(() => {
            req.user = {
                id: 'user-123',
                email: 'test@example.com',
                role: 'ADMIN',
                organizationId: 'org-123'
            };
        });

        it('should allow access for required role', () => {
            // Arrange
            const requiredRoles = ['ADMIN', 'MANAGER'] as any[];

            // Act & Assert - authorize throws AppError, so we wrap in try/catch
            try {
                authorize(requiredRoles)(req as Request, res as Response, next);
                expect(next).toHaveBeenCalled();
            } catch {
                // If it throws, that's wrong
                fail('Should not throw for valid role');
            }
        });

        it('should deny access for insufficient role', () => {
            // Arrange
            req.user!.role = 'OPERATOR';
            const requiredRoles = ['ADMIN', 'MANAGER'] as any[];

            // Act & Assert - authorize throws AppError
            expect(() => {
                authorize(requiredRoles)(req as Request, res as Response, next);
            }).toThrow();
            expect(next).not.toHaveBeenCalled();
        });

        it('should deny access when user not authenticated', () => {
            // Arrange
            delete req.user;
            const requiredRoles = ['ADMIN'] as any[];

            // Act & Assert
            expect(() => {
                authorize(requiredRoles)(req as Request, res as Response, next);
            }).toThrow();
            expect(next).not.toHaveBeenCalled();
        });
    });

    describe('requireAdmin', () => {
        it('should allow access for ADMIN role', () => {
            // Arrange
            req.user = {
                id: 'user-123',
                email: 'test@example.com',
                role: 'ADMIN',
                organizationId: 'org-123'
            };

            // Act
            requireAdmin(req as Request, res as Response, next);

            // Assert
            expect(next).toHaveBeenCalled();
        });

        it('should deny access for non-ADMIN role', () => {
            // Arrange
            req.user = {
                id: 'user-123',
                email: 'test@example.com',
                role: 'OPERATOR',
                organizationId: 'org-123'
            };

            // Act
            requireAdmin(req as Request, res as Response, next);

            // Assert
            expect(res.status).toHaveBeenCalledWith(403);
            expect(next).not.toHaveBeenCalled();
        });
    });

    describe('hashPassword', () => {
        it('should hash password successfully', async () => {
            // Arrange
            const password = 'plainPassword123';
            const hashedPassword = 'hashedPassword123';
            (bcrypt.hash as jest.Mock).mockResolvedValue(hashedPassword);

            // Act
            const result = await hashPassword(password);

            // Assert
            expect(result).toBe(hashedPassword);
            expect(bcrypt.hash).toHaveBeenCalledWith(password, 10);
        });

        it('should handle hashing errors', async () => {
            // Arrange
            const password = 'plainPassword123';
            const error = new Error('Hashing failed');
            (bcrypt.hash as jest.Mock).mockRejectedValue(error);

            // Act & Assert
            await expect(hashPassword(password)).rejects.toThrow('Hashing failed');
        });
    });

    describe('comparePassword', () => {
        it('should verify correct password successfully', async () => {
            // Arrange
            const password = 'plainPassword123';
            const hashedPassword = 'hashedPassword123';
            (bcrypt.compare as jest.Mock).mockResolvedValue(true);

            // Act
            const result = await comparePassword(password, hashedPassword);

            // Assert
            expect(result).toBe(true);
            expect(bcrypt.compare).toHaveBeenCalledWith(password, hashedPassword);
        });

        it('should reject incorrect password', async () => {
            // Arrange
            const password = 'wrongPassword';
            const hashedPassword = 'hashedPassword123';
            (bcrypt.compare as jest.Mock).mockResolvedValue(false);

            // Act
            const result = await comparePassword(password, hashedPassword);

            // Assert
            expect(result).toBe(false);
            expect(bcrypt.compare).toHaveBeenCalledWith(password, hashedPassword);
        });

        it('should handle verification errors', async () => {
            // Arrange
            const password = 'plainPassword123';
            const hashedPassword = 'hashedPassword123';
            const error = new Error('Verification failed');
            (bcrypt.compare as jest.Mock).mockRejectedValue(error);

            // Act & Assert
            await expect(comparePassword(password, hashedPassword)).rejects.toThrow('Verification failed');
        });
    });

    describe('authenticate integration', () => {
        it('should handle complete authentication flow', async () => {
            // Arrange
            const mockUser = {
                id: 'user-123',
                email: 'test@example.com',
                role: 'ADMIN',
                organizationId: 'org-123',
                name: 'Test User',
                password: 'hashedPassword',
                status: 'ACTIVE',
                createdAt: new Date(),
                updatedAt: new Date(),
                Organization: {
                    id: 'org-123',
                    name: 'Test Organization'
                }
            };

            const decodedToken = {
                id: 'user-123',
                email: 'test@example.com',
                role: 'ADMIN',
                organizationId: 'org-123'
            };

            (jwt.verify as jest.Mock).mockReturnValue(decodedToken);
            mockUserFindUnique.mockResolvedValue(mockUser);

            req.headers = {
                authorization: 'Bearer valid-token'
            };

            // Act
            await authenticate(req as Request, res as Response, next);

            // Assert
            expect(req.user).toBeDefined();
            expect(req.organization).toBeDefined();
            expect(next).toHaveBeenCalled();
        });

        it('should handle authentication errors gracefully', async () => {
            // Arrange
            (jwt.verify as jest.Mock).mockImplementation(() => {
                throw new Error('Token expired');
            });

            req.headers = {
                authorization: 'Bearer expired-token'
            };

            // Act
            await authenticate(req as Request, res as Response, next);

            // Assert
            expect(res.status).toHaveBeenCalledWith(401);
            expect(next).not.toHaveBeenCalled();
        });
    });
});
