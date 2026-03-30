import { Request, Response } from 'express';
import { AuthService } from '../../services/AuthService';
import { NotificationService } from '../../services/NotificationService';
import { AuthController } from '../AuthController';

// Mock de AuthService
jest.mock('../../services/AuthService');
jest.mock('../../services/NotificationService');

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

// Mock de lib/prisma (needed by AuthService transitive deps)
jest.mock('../../lib/prisma', () => ({
    prisma: {
        user: { findUnique: jest.fn(), findMany: jest.fn(), create: jest.fn(), update: jest.fn(), delete: jest.fn() },
        organization: { findUnique: jest.fn(), findMany: jest.fn(), create: jest.fn(), update: jest.fn() },
        $disconnect: jest.fn(), $connect: jest.fn()
    },
    withPrismaReconnect: jest.fn((fn: () => unknown) => fn())
}));

// Mock de ApiError
jest.mock('../../utils/ApiError', () => ({
    ApiError: class ApiError extends Error {
        statusCode: number;
        details: unknown;
        constructor(statusCode: number, message: string, details?: unknown) {
            super(message);
            this.statusCode = statusCode;
            this.details = details;
            this.name = 'ApiError';
        }
    }
}));

// Mock de middleware/error
jest.mock('../../middleware/error', () => ({
    AppError: class AppError extends Error {
        statusCode: number;
        details: unknown;
        constructor(message: string, statusCode: number, details?: unknown) {
            super(message);
            this.statusCode = statusCode;
            this.details = details;
            this.name = 'AppError';
        }
    }
}));

describe('AuthController', () => {
    let authController: AuthController;
    let mockAuthService: jest.Mocked<Partial<InstanceType<typeof AuthService>>>;
    let mockNotificationService: jest.Mocked<Partial<InstanceType<typeof NotificationService>>>;
    let mockRequest: Partial<Request>;
    let mockResponse: Partial<Response>;

    beforeEach(() => {
        mockNotificationService = {
            sendEmail: jest.fn(),
            sendSMS: jest.fn()
        };

        mockAuthService = {
            login: jest.fn(),
            register: jest.fn(),
            verifyToken: jest.fn(),
            changePassword: jest.fn(),
            resetPassword: jest.fn(),
            forgotPassword: jest.fn(),
            refreshToken: jest.fn(),
            logout: jest.fn(),
            getCurrentUser: jest.fn(),
            verifyEmail: jest.fn()
        };

        (AuthService as jest.Mock).mockImplementation(() => mockAuthService);
        (NotificationService as jest.Mock).mockImplementation(() => mockNotificationService);

        authController = new AuthController();

        mockRequest = {
            body: {},
            headers: {},
            user: undefined
        };

        mockResponse = {
            status: jest.fn().mockReturnThis(),
            json: jest.fn().mockReturnThis(),
            cookie: jest.fn().mockReturnThis()
        };

        jest.clearAllMocks();
    });

    describe('login', () => {
        it('debe hacer login exitoso con credenciales válidas', async () => {
            // Arrange
            const loginData = {
                email: 'test@example.com',
                password: 'password123'
            };
            const expectedResult = {
                success: true,
                data: {
                    token: 'jwt-token',
                    user: {
                        id: 1,
                        email: 'test@example.com',
                        name: 'Test User',
                        role: 'OPERATOR',
                        organizationId: 1
                    }
                }
            };

            mockRequest.body = loginData;
            mockAuthService.login!.mockResolvedValue(expectedResult);

            // Act
            await authController.login(mockRequest as Request, mockResponse as Response);

            // Assert
            expect(mockAuthService.login).toHaveBeenCalledWith({
                email: loginData.email,
                password: loginData.password
            });
            expect(mockResponse.json).toHaveBeenCalledWith(expectedResult);
        });

        it('debe manejar error de credenciales inválidas', async () => {
            // Arrange
            const loginData = {
                email: 'test@example.com',
                password: 'wrongpassword'
            };

            mockRequest.body = loginData;

            // Create an ApiError-like instance
            const apiError = new Error('Credenciales inválidas') as any;
            apiError.statusCode = 401;
            apiError.name = 'ApiError';
            // Make it match instanceof check by using the mocked class
            const { ApiError } = require('../../utils/ApiError');
            const error = new ApiError(401, 'Credenciales inválidas');
            mockAuthService.login!.mockRejectedValue(error);

            // Act
            await authController.login(mockRequest as Request, mockResponse as Response);

            // Assert
            expect(mockResponse.status).toHaveBeenCalledWith(401);
            expect(mockResponse.json).toHaveBeenCalledWith({
                success: false,
                error: expect.stringContaining('Credenciales')
            });
        });
    });

    describe('register', () => {
        it('debe registrar usuario exitosamente', async () => {
            // Arrange
            const registerData = {
                email: 'newuser@example.com',
                name: 'New User',
                password: 'password123',
                role: 'OPERATOR',
                organizationId: 1
            };
            const expectedResult = {
                success: true,
                data: {
                    id: 2,
                    email: 'newuser@example.com',
                    name: 'New User',
                    role: 'OPERATOR',
                    organizationId: 1
                }
            };

            mockRequest.body = registerData;
            mockAuthService.register!.mockResolvedValue(expectedResult);

            // Act
            await authController.register(mockRequest as Request, mockResponse as Response);

            // Assert
            expect(mockAuthService.register).toHaveBeenCalledWith({
                email: registerData.email,
                password: registerData.password,
                name: registerData.name,
                role: registerData.role,
                organizationId: registerData.organizationId
            });
            expect(mockResponse.status).toHaveBeenCalledWith(201);
            expect(mockResponse.json).toHaveBeenCalledWith(expectedResult);
        });

        it('debe manejar error de campos faltantes', async () => {
            // Arrange - missing required fields
            mockRequest.body = {
                email: 'newuser@example.com'
                // missing: password, name, role, organizationId
            };

            // Act
            await authController.register(mockRequest as Request, mockResponse as Response);

            // Assert
            // The controller checks for missing fields and throws ApiError(400)
            expect(mockResponse.status).toHaveBeenCalledWith(400);
        });
    });

    describe('resetPassword', () => {
        it('debe resetear contraseña exitosamente', async () => {
            // Arrange - current API takes { token, password } from body
            const resetData = {
                token: 'reset-token-123',
                password: 'newSecurePassword123'
            };

            mockRequest.body = resetData;
            mockAuthService.resetPassword!.mockResolvedValue(undefined);

            // Act
            await authController.resetPassword(mockRequest as Request, mockResponse as Response);

            // Assert
            expect(mockAuthService.resetPassword).toHaveBeenCalledWith(resetData.token, resetData.password);
            expect(mockResponse.json).toHaveBeenCalledWith({
                success: true,
                message: 'Password reset successfully'
            });
        });
    });

    describe('logout', () => {
        it('debe hacer logout exitosamente', async () => {
            // Arrange
            mockRequest.headers = { authorization: 'Bearer some-token' };
            mockAuthService.logout!.mockResolvedValue(undefined);

            // Act
            await authController.logout(mockRequest as Request, mockResponse as Response);

            // Assert
            expect(mockAuthService.logout).toHaveBeenCalledWith('some-token');
            expect(mockResponse.json).toHaveBeenCalledWith({
                success: true
            });
        });

        it('debe hacer logout sin token', async () => {
            // Arrange
            mockRequest.headers = {};
            mockAuthService.logout!.mockResolvedValue(undefined);

            // Act
            await authController.logout(mockRequest as Request, mockResponse as Response);

            // Assert
            expect(mockAuthService.logout).toHaveBeenCalledWith('');
            expect(mockResponse.json).toHaveBeenCalledWith({
                success: true
            });
        });
    });

    describe('verifyToken', () => {
        it('debe verificar token exitosamente', async () => {
            // Arrange
            mockRequest.headers = { authorization: 'Bearer valid-token' };
            mockAuthService.verifyToken!.mockResolvedValue(true);

            // Act
            await authController.verifyToken(mockRequest as Request, mockResponse as Response);

            // Assert
            expect(mockAuthService.verifyToken).toHaveBeenCalledWith('valid-token');
            expect(mockResponse.json).toHaveBeenCalledWith({
                success: true,
                data: { valid: true }
            });
        });

        it('debe manejar token no proporcionado', async () => {
            // Arrange
            mockRequest.headers = {};

            // Act
            await authController.verifyToken(mockRequest as Request, mockResponse as Response);

            // Assert
            // Without token, controller throws ApiError(401, 'Token no proporcionado')
            expect(mockResponse.status).toHaveBeenCalledWith(401);
            expect(mockResponse.json).toHaveBeenCalledWith(
                expect.objectContaining({
                    success: false,
                    error: expect.any(String)
                })
            );
        });
    });

    describe('verify', () => {
        it('debe verificar token mediante endpoint verify', async () => {
            // Arrange
            mockRequest.headers = { authorization: 'Bearer valid-token' };
            mockAuthService.verifyToken!.mockResolvedValue(true);

            // Act
            await authController.verify(mockRequest as Request, mockResponse as Response);

            // Assert
            expect(mockAuthService.verifyToken).toHaveBeenCalledWith('valid-token');
            expect(mockResponse.json).toHaveBeenCalledWith({
                success: true,
                data: { valid: true }
            });
        });
    });

    describe('refreshToken', () => {
        it('debe refrescar token exitosamente', async () => {
            // Arrange
            const refreshData = { refresh_token: 'refresh-token-123' };
            const expectedResult = {
                data: {
                    access_token: 'new-access-token',
                    refresh_token: 'new-refresh-token'
                }
            };

            mockRequest.body = refreshData;
            mockAuthService.refreshToken!.mockResolvedValue(expectedResult);

            // Act
            await authController.refreshToken(mockRequest as Request, mockResponse as Response);

            // Assert
            expect(mockAuthService.refreshToken).toHaveBeenCalledWith('refresh-token-123');
            expect(mockResponse.json).toHaveBeenCalledWith({
                success: true,
                data: expectedResult.data
            });
        });
    });
});
