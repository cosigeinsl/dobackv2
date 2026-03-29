import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { UserRole } from '../../types/enums';
import { AuthService } from '../AuthService';

// Mock de prisma
jest.mock('../../lib/prisma', () => ({
    prisma: {
        user: {
            findUnique: jest.fn(),
            create: jest.fn(),
            update: jest.fn()
        },
        $queryRaw: jest.fn(),
        $executeRaw: jest.fn()
    }
}));

// Mock de bcrypt
jest.mock('bcrypt', () => ({
    hash: jest.fn(),
    compare: jest.fn()
}));

// Mock de jsonwebtoken
jest.mock('jsonwebtoken', () => {
    class TokenExpiredError extends Error {
        constructor(message: string) {
            super(message);
            this.name = 'TokenExpiredError';
        }
    }
    class JsonWebTokenError extends Error {
        constructor(message: string) {
            super(message);
            this.name = 'JsonWebTokenError';
        }
    }
    return {
        sign: jest.fn(),
        verify: jest.fn(),
        TokenExpiredError,
        JsonWebTokenError
    };
});

import { prisma } from '../../lib/prisma';

describe('AuthService', () => {
    let service: AuthService;
    let mockLogger: { info: jest.Mock; error: jest.Mock; warn: jest.Mock; debug: jest.Mock };
    let mockPrismaClient: jest.Mocked<Partial<PrismaClient>>;

    const mockUser = {
        id: '1',
        email: 'test@example.com',
        name: 'Test User',
        password: 'hashedPassword123',
        role: UserRole.OPERATOR,
        organizationId: '1',
        status: 'ACTIVE',
        createdAt: new Date(),
        updatedAt: new Date()
    };

    beforeEach(() => {
        mockLogger = {
            info: jest.fn(),
            error: jest.fn(),
            warn: jest.fn(),
            debug: jest.fn()
        };
        
        // Reset mocks
        jest.clearAllMocks();
        
        const mockNotificationService = {
            sendPasswordChangeNotification: jest.fn(),
            sendPasswordResetEmail: jest.fn()
        };
        
        service = new AuthService(mockNotificationService as unknown as ConstructorParameters<typeof AuthService>[0]);
    });

    describe('login', () => {
        it('should successfully login with valid credentials', async () => {
            // Arrange
            (prisma.user.findUnique as jest.Mock).mockResolvedValue(mockUser);
            (bcrypt.compare as jest.Mock).mockResolvedValue(true);
            (jwt.sign as jest.Mock).mockReturnValue('test-token');

            // Act
            const result = await service.login({ email: 'test@example.com', password: 'password123' });

            // Assert
            expect(result.success).toBe(true);
            expect(result.data).toHaveProperty('user');
            expect(result.data).toHaveProperty('access_token');
            expect(result.data.user.email).toBe(mockUser.email);
            expect(prisma.user.findUnique).toHaveBeenCalledWith({
                where: { email: 'test@example.com' },
                select: expect.objectContaining({
                    id: true,
                    email: true,
                    name: true,
                    password: true
                })
            });
            expect(bcrypt.compare).toHaveBeenCalledWith('password123', mockUser.password);
        });

        it('should throw error when user is not found', async () => {
            // Arrange
            (prisma.user.findUnique as jest.Mock).mockResolvedValue(null);

            // Act & Assert
            await expect(service.login({ email: 'nonexistent@example.com', password: 'password123' })).rejects.toThrow(
                /Credenciales inv/
            );
        });

        it('should throw error with invalid password', async () => {
            // Arrange
            (prisma.user.findUnique as jest.Mock).mockResolvedValue(mockUser);
            (bcrypt.compare as jest.Mock).mockResolvedValue(false);

            // Act & Assert
            await expect(service.login({ email: 'test@example.com', password: 'wrongpassword' })).rejects.toThrow(
                /Credenciales inv/
            );
        });
    });

    describe('register', () => {
        it('should successfully register a new user', async () => {
            // Arrange
            const registerData = {
                email: 'newuser@example.com',
                name: 'New User',
                password: 'password123',
                role: UserRole.OPERATOR,
                organizationId: '1'
            };

            (prisma.user.findUnique as jest.Mock).mockResolvedValue(null); // Email no existe
            (bcrypt.hash as jest.Mock).mockResolvedValue('hashedPassword123');
            (prisma.user.create as jest.Mock).mockResolvedValue({
                id: '2',
                ...registerData,
                password: 'hashedPassword123',
                status: 'ACTIVE',
                createdAt: new Date(),
                updatedAt: new Date()
            });

            // Act
            const result = await service.register(registerData);

            // Assert
            expect(result.success).toBe(true);
            expect(result.data).toHaveProperty('user');
            expect(result.data.user.email).toBe(registerData.email);
            expect(bcrypt.hash).toHaveBeenCalledWith(registerData.password, expect.any(Number));
            expect(prisma.user.create).toHaveBeenCalled();
        });

        it('should throw error when email already exists', async () => {
            // Arrange
            const registerData = {
                email: 'test@example.com',
                name: 'Test User',
                password: 'password123',
                role: UserRole.OPERATOR,
                organizationId: '1'
            };

            (prisma.user.findUnique as jest.Mock).mockResolvedValue(mockUser); // Email ya existe

            // Act & Assert
            await expect(service.register(registerData)).rejects.toThrow(
                /El email ya está registrado|El email ya est/
            );
        });
    });

    describe('validateToken', () => {
        it('should successfully validate a valid token', async () => {
            // Arrange
            const decodedToken = {
                id: mockUser.id,
                email: mockUser.email,
                role: mockUser.role,
                organizationId: mockUser.organizationId
            };
            (jwt.verify as jest.Mock).mockReturnValue(decodedToken);

            (prisma.user.findUnique as jest.Mock).mockResolvedValue(mockUser);
            
            // Act
            const result = await service.validateToken('valid-token');

            // Assert
            expect(result).toHaveProperty('id');
            expect(result).toHaveProperty('email');
            expect(jwt.verify).toHaveBeenCalledWith('valid-token', expect.any(String));
            expect(prisma.user.findUnique).toHaveBeenCalled();
        });

        it('should throw error with invalid token', async () => {
            // Arrange
            (jwt.verify as jest.Mock).mockImplementation(() => {
                throw new jwt.JsonWebTokenError('invalid token');
            });

            // Act & Assert
            await expect(service.validateToken('invalid-token')).rejects.toThrow(/Token inv/);
        });
    });

    describe('changePassword', () => {
        it('should successfully change password', async () => {
            // Arrange
            (prisma.user.findUnique as jest.Mock).mockResolvedValue(mockUser);
            (bcrypt.compare as jest.Mock).mockResolvedValue(true);
            (bcrypt.hash as jest.Mock).mockResolvedValue('newHashedPassword');
            (prisma.user.update as jest.Mock).mockResolvedValue({
                ...mockUser,
                password: 'newHashedPassword'
            });

            // Act
            await service.changePassword('1', 'currentPassword', 'newPassword');

            // Assert
            expect(prisma.user.findUnique).toHaveBeenCalledWith({
                where: { id: '1' }
            });
            expect(bcrypt.compare).toHaveBeenCalledWith('currentPassword', mockUser.password);
            expect(bcrypt.hash).toHaveBeenCalledWith('newPassword', expect.any(Number));
            expect(prisma.user.update).toHaveBeenCalled();
        });

        it('should throw error with incorrect current password', async () => {
            // Arrange
            (prisma.user.findUnique as jest.Mock).mockResolvedValue(mockUser);
            (bcrypt.compare as jest.Mock).mockResolvedValue(false);

            // Act & Assert
            await expect(service.changePassword('1', 'wrongPassword', 'newPassword')).rejects.toThrow(
                /Contrase.*a actual incorrecta/
            );
        });
    });

    describe('resetPassword', () => {
        it('should successfully reset password with valid token', async () => {
            // Arrange
            const mockToken = 'valid-reset-token';
            const mockVerification = [{ userId: '1' }];

            // Mock Prisma queryRaw
            (prisma as unknown as Record<string, jest.Mock>).$queryRaw = jest.fn().mockResolvedValue(mockVerification);
            (prisma as unknown as Record<string, jest.Mock>).$executeRaw = jest.fn().mockResolvedValue(1);
            (bcrypt.hash as jest.Mock).mockResolvedValue('newHashedPassword');
            (prisma.user.update as jest.Mock).mockResolvedValue({ id: '1' });

            // Act
            await service.resetPassword(mockToken, 'newPassword123');

            // Assert
            expect(prisma.$queryRaw).toHaveBeenCalled();
            expect(prisma.$executeRaw).toHaveBeenCalled();
        });

        it('should throw error for invalid or expired token', async () => {
            // Arrange
            const mockToken = 'invalid-token';

            // Mock Prisma queryRaw to return empty array
            (prisma as unknown as Record<string, jest.Mock>).$queryRaw = jest.fn().mockResolvedValue([]);

            // Act & Assert
            await expect(service.resetPassword(mockToken, 'newPassword123')).rejects.toThrow(
                /Token de verificaci.*n inv.*lido o expirado/
            );
        });
    });
});
