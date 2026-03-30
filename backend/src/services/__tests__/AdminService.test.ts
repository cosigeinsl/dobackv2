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

            // Assert - service uses Organization connect instead of flat organizationId
            expect(prisma.user.create).toHaveBeenCalledWith({
                data: expect.objectContaining({
                    email: userData.email,
                    name: userData.name,
                    role: userData.role,
                    password: userData.password,
                    Organization: { connect: { id: userData.organizationId } },
                })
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
        it('debe obtener usuarios de una organizacion', async () => {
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
        it('debe crear organizacion exitosamente', async () => {
            // Arrange
            const orgData = {
                name: 'Nueva Organizacion',
                description: 'Descripcion',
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

            // Assert - service only passes name + apiKey + updatedAt (ignores description)
            expect(prisma.organization.create).toHaveBeenCalledWith({
                data: expect.objectContaining({
                    name: orgData.name,
                    apiKey: orgData.apiKey,
                })
            });
            expect(result).toEqual(expectedOrg);
        });
    });

    describe('getOrganizationById', () => {
        it('debe obtener organizacion por ID', async () => {
            // Arrange
            const orgId = 'org-1';
            const expectedOrg = {
                id: orgId,
                name: 'Organizacion 1',
                description: 'Descripcion',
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

        it('debe retornar null si organizacion no existe', async () => {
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
