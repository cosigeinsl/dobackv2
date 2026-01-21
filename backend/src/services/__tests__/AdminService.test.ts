import { AdminService } from '../AdminService';
import { UserRole } from '@prisma/client';

// Mock de prisma
jest.mock('../../lib/prisma', () => ({
    prisma: {
        user: {
            findUnique: jest.fn(),
            findMany: jest.fn(),
            create: jest.fn(),
            update: jest.fn(),
            delete: jest.fn(),
            count: jest.fn()
        },
        organization: {
            findUnique: jest.fn(),
            findMany: jest.fn(),
            create: jest.fn(),
            update: jest.fn(),
            delete: jest.fn(),
            count: jest.fn()
        },
        vehicle: {
            count: jest.fn()
        },
        session: {
            count: jest.fn()
        }
    }
}));

// Mock del logger
jest.mock('../../utils/logger', () => ({
    logger: {
        info: jest.fn(),
        error: jest.fn(),
        warn: jest.fn(),
        debug: jest.fn()
    }
}));

import { prisma } from '../../lib/prisma';

describe('AdminService', () => {
    let adminService: AdminService;

    beforeEach(() => {
        adminService = new AdminService();
        jest.clearAllMocks();
    });

    describe('createUser', () => {
        it('debe crear usuario exitosamente', async () => {
            // Arrange
            const userData = {
                email: 'admin@example.com',
                name: 'Admin User',
                role: UserRole.ADMIN,
                organizationId: 'org-1',
                password: 'hashedPassword'
            };
            const expectedUser = {
                id: 'user-1',
                ...userData,
                status: 'ACTIVE',
                createdAt: new Date(),
                updatedAt: new Date()
            };

            (prisma.user.create as jest.Mock).mockResolvedValue(expectedUser);

            // Act
            const result = await adminService.createUser(userData);

            // Assert
            expect(prisma.user.create).toHaveBeenCalledWith({
                data: userData
            });
            expect(result).toEqual(expectedUser);
        });

        it('debe manejar error al crear usuario', async () => {
            // Arrange
            const userData = {
                email: 'admin@example.com',
                name: 'Admin User',
                role: UserRole.ADMIN,
                organizationId: 'org-1',
                password: 'hashedPassword'
            };

            (prisma.user.create as jest.Mock).mockRejectedValue(new Error('Email ya existe'));

            // Act & Assert
            await expect(adminService.createUser(userData)).rejects.toThrow('Email ya existe');
        });
    });

    describe('getUsersByOrganization', () => {
        it('debe obtener usuarios de una organización', async () => {
            // Arrange
            const organizationId = 'org-1';
            const expectedUsers = [
                {
                    id: 'user-1',
                    email: 'user1@example.com',
                    name: 'User 1',
                    role: UserRole.OPERATOR,
                    organizationId: 'org-1'
                }
            ];

            (prisma.user.findMany as jest.Mock).mockResolvedValue(expectedUsers);

            // Act
            const result = await adminService.getUsersByOrganization(organizationId);

            // Assert
            expect(prisma.user.findMany).toHaveBeenCalledWith({
                where: { organizationId }
            });
            expect(result).toEqual(expectedUsers);
        });
    });

    describe('createOrganization', () => {
        it('debe crear organización exitosamente', async () => {
            // Arrange
            const orgData = {
                name: 'Nueva Organización',
                description: 'Descripción',
                apiKey: 'api-key-123'
            };
            const expectedOrg = {
                id: 'org-1',
                ...orgData,
                createdAt: new Date(),
                updatedAt: new Date()
            };

            (prisma.organization.create as jest.Mock).mockResolvedValue(expectedOrg);

            // Act
            const result = await adminService.createOrganization(orgData);

            // Assert
            expect(prisma.organization.create).toHaveBeenCalledWith({
                data: orgData
            });
            expect(result).toEqual(expectedOrg);
        });
    });

    describe('getOrganizationById', () => {
        it('debe obtener organización por ID', async () => {
            // Arrange
            const orgId = 'org-1';
            const expectedOrg = {
                id: orgId,
                name: 'Organización 1',
                description: 'Descripción',
                apiKey: 'api-key-123'
            };

            (prisma.organization.findUnique as jest.Mock).mockResolvedValue(expectedOrg);

            // Act
            const result = await adminService.getOrganizationById(orgId);

            // Assert
            expect(prisma.organization.findUnique).toHaveBeenCalledWith({
                where: { id: orgId }
            });
            expect(result).toEqual(expectedOrg);
        });

        it('debe retornar null si organización no existe', async () => {
            // Arrange
            const orgId = 'org-999';
            (prisma.organization.findUnique as jest.Mock).mockResolvedValue(null);

            // Act
            const result = await adminService.getOrganizationById(orgId);

            // Assert
            expect(result).toBeNull();
        });
    });
});
