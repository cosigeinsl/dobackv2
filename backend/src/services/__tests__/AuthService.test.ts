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
jest.mock('jsonwebtoken', () => ({
    sign: jest.fn(),
    verify: jest.fn()
}));

import { prisma } from '../../lib/prisma';

describe('AuthService', () => {
    let service: AuthService;
    let mockLogger: any;
    let mockPrismaClient: any;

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
        
        service = new AuthService(mockNotificationService as any);
    });

    describe('login', () => {
        it('should successfully login with valid credentials', async () => {
            // Arrange
            (prisma.user.findUnique as jest.Mock).mockResolvedValue(mockUser);
            (bcrypt.compare as any).mockResolvedValue(true);
            (jwt.sign as any).mockReturnValue('test-token');

            // Act
            const result = await service.login('test@example.com', 'password123');

            // Assert
            expect(result.success).toBe(true);
            expect(result.data).toHaveProperty('user');
            expect(result.data).toHaveProperty('access_token');
            expect(result.data.user.email).toBe(mockUser.email);
            expect(prisma.user.findUnique).toHaveBeenCalledWith({
                where: { email: 'test@example.com' }
            });
            expect(bcrypt.compare).toHaveBeenCalledWith('password123', mockUser.password);
        });

        it('should throw error when user is not found', async () => {
            // Arrange
            (prisma.user.findUnique as jest.Mock).mockResolvedValue(null);

            // Act & Assert
            await expect(service.login('nonexistent@example.com', 'password123')).rejects.toThrow(
                /Credenciales inv/
            );
        });

        it('should throw error with invalid password', async () => {
            // Arrange
            (prisma.user.findUnique as jest.Mock).mockResolvedValue(mockUser);
            (bcrypt.compare as any).mockResolvedValue(false);

            // Act & Assert
            await expect(service.login('test@example.com', 'wrongpassword')).rejects.toThrow(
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
            (bcrypt.hash as any).mockResolvedValue('hashedPassword123');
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
            (jwt.verify as any).mockReturnValue(decodedToken);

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
            (jwt.verify as any).mockImplementation(() => {
                throw new Error('Token inválido');
            });

            // Act & Assert
            await expect(service.validateToken('invalid-token')).rejects.toThrow('Token inválido');
        });
    });

    describe('changePassword', () => {
        it('should successfully change password', async () => {
            // Arrange
            (prisma.user.findUnique as jest.Mock).mockResolvedValue(mockUser);
            (bcrypt.compare as any).mockResolvedValue(true);
            (bcrypt.hash as any).mockResolvedValue('newHashedPassword');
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
            (bcrypt.compare as any).mockResolvedValue(false);

            // Act & Assert
            await expect(service.changePassword('1', 'wrongPassword', 'newPassword')).rejects.toThrow(
                /Contraseña actual incorrecta|Contrasea actual incorrecta/
            );
        });
    });

    describe('resetPassword', () => {
        it('should successfully reset password with valid token', async () => {
            // Arrange
            const mockToken = 'valid-reset-token';
            const mockVerification = [{ userId: '1' }];
            
            // Mock Prisma queryRaw
            (prisma.$queryRaw as any) = jest.fn().mockResolvedValue(mockVerification);
            (prisma.$executeRaw as any) = jest.fn().mockResolvedValue(1);

            // Act
            await service.resetPassword(mockToken);

            // Assert
            expect(prisma.$queryRaw).toHaveBeenCalled();
            expect(prisma.$executeRaw).toHaveBeenCalled();
        });

        it('should throw error for invalid or expired token', async () => {
            // Arrange
            const mockToken = 'invalid-token';
            
            // Mock Prisma queryRaw to return empty array
            (prisma.$queryRaw as any) = jest.fn().mockResolvedValue([]);

            // Act & Assert
            await expect(service.resetPassword(mockToken)).rejects.toThrow(
                /Token de verificación inválido o expirado/
            );
        });
    });
});
