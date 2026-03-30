import { Request, Response } from 'express';
import { VehicleService } from '../../services/VehicleService';
import { VehicleController } from '../VehicleController';

// Mock de VehicleService
jest.mock('../../services/VehicleService');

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

// Mock de lib/prisma
jest.mock('../../lib/prisma', () => ({
    prisma: {
        vehicle: { findUnique: jest.fn(), findFirst: jest.fn(), findMany: jest.fn(), create: jest.fn(), update: jest.fn(), delete: jest.fn() },
        $disconnect: jest.fn(), $connect: jest.fn(), $transaction: jest.fn()
    },
    withPrismaReconnect: jest.fn((fn: () => unknown) => fn())
}));

describe('VehicleController', () => {
    let vehicleController: VehicleController;
    let mockVehicleService: jest.Mocked<Partial<InstanceType<typeof VehicleService>>>;
    let mockRequest: Partial<Request>;
    let mockResponse: Partial<Response>;

    beforeEach(() => {
        mockVehicleService = {
            getVehicles: jest.fn(),
            getVehicleDetails: jest.fn(),
            createVehicle: jest.fn(),
            updateVehicle: jest.fn(),
            deleteVehicle: jest.fn(),
            getVehicleStatus: jest.fn(),
            getVehicleTelemetry: jest.fn(),
            getVehicleStability: jest.fn(),
            getVehicleEvents: jest.fn(),
            getVehicleSessions: jest.fn(),
            activateVehicle: jest.fn(),
            deactivateVehicle: jest.fn()
        };

        (VehicleService as jest.Mock).mockImplementation(() => mockVehicleService);

        vehicleController = new VehicleController();

        mockRequest = {
            body: {},
            params: {},
            query: {},
            user: { id: 'user-1', organizationId: 'org-1', role: 'ADMIN' },
            orgId: 'org-1'
        };

        mockResponse = {
            status: jest.fn().mockReturnThis(),
            json: jest.fn().mockReturnThis()
        };

        jest.clearAllMocks();
    });

    describe('getVehicles', () => {
        it('debe obtener todos los vehículos exitosamente', async () => {
            // Arrange
            const expectedVehicles = [
                {
                    id: '1',
                    name: 'Vehículo 1',
                    licensePlate: 'ABC-123',
                    type: 'TRUCK',
                    organizationId: 'org-1'
                },
                {
                    id: '2',
                    name: 'Vehículo 2',
                    licensePlate: 'DEF-456',
                    type: 'CAR',
                    organizationId: 'org-1'
                }
            ];

            mockVehicleService.getVehicles!.mockResolvedValue(expectedVehicles as any);

            // Act
            await vehicleController.getVehicles(mockRequest as Request, mockResponse as Response);

            // Assert
            expect(mockVehicleService.getVehicles).toHaveBeenCalledWith('org-1');
            expect(mockResponse.json).toHaveBeenCalledWith(
                expect.objectContaining({
                    success: true,
                    data: expect.any(Array)
                })
            );
        });

        it('debe manejar error al obtener vehículos', async () => {
            // Arrange
            mockVehicleService.getVehicles!.mockRejectedValue(new Error('Error de base de datos'));

            // Act
            await vehicleController.getVehicles(mockRequest as Request, mockResponse as Response);

            // Assert
            expect(mockResponse.status).toHaveBeenCalledWith(500);
            expect(mockResponse.json).toHaveBeenCalledWith(
                expect.objectContaining({
                    success: false
                })
            );
        });

        it('debe manejar falta de organizationId', async () => {
            // Arrange
            mockRequest.orgId = undefined;

            // Act
            await vehicleController.getVehicles(mockRequest as Request, mockResponse as Response);

            // Assert
            expect(mockResponse.status).toHaveBeenCalledWith(400);
            expect(mockResponse.json).toHaveBeenCalledWith(
                expect.objectContaining({
                    success: false
                })
            );
        });
    });

    describe('getVehicleById', () => {
        it('debe obtener vehículo por ID exitosamente', async () => {
            // Arrange
            const vehicleId = 'vehicle-1';
            const expectedVehicle = {
                id: vehicleId,
                name: 'Vehículo 1',
                licensePlate: 'ABC-123',
                type: 'TRUCK',
                organizationId: 'org-1'
            };

            mockRequest.params = { id: vehicleId };
            mockVehicleService.getVehicleDetails!.mockResolvedValue(expectedVehicle as any);

            // Act
            await vehicleController.getVehicleById(mockRequest as Request, mockResponse as Response);

            // Assert
            expect(mockVehicleService.getVehicleDetails).toHaveBeenCalledWith(vehicleId);
            expect(mockResponse.json).toHaveBeenCalledWith({
                success: true,
                data: expectedVehicle
            });
        });

        it('debe manejar vehículo no encontrado', async () => {
            // Arrange
            const vehicleId = 'vehicle-999';
            mockRequest.params = { id: vehicleId };
            mockVehicleService.getVehicleDetails!.mockResolvedValue(null);

            // Act
            await vehicleController.getVehicleById(mockRequest as Request, mockResponse as Response);

            // Assert
            expect(mockResponse.status).toHaveBeenCalledWith(404);
            expect(mockResponse.json).toHaveBeenCalledWith(
                expect.objectContaining({
                    success: false
                })
            );
        });

        it('debe rechazar acceso a vehículo de otra organización', async () => {
            // Arrange
            const vehicleId = 'vehicle-1';
            const vehicle = {
                id: vehicleId,
                name: 'Vehículo 1',
                organizationId: 'other-org'
            };

            mockRequest.params = { id: vehicleId };
            mockVehicleService.getVehicleDetails!.mockResolvedValue(vehicle as any);

            // Act
            await vehicleController.getVehicleById(mockRequest as Request, mockResponse as Response);

            // Assert
            expect(mockResponse.status).toHaveBeenCalledWith(403);
        });
    });

    describe('createVehicle', () => {
        it('debe crear vehículo exitosamente', async () => {
            // Arrange
            const vehicleData = {
                name: 'Nuevo Vehículo',
                model: 'Model X',
                licensePlate: 'ABC-123',
                brand: 'Brand',
                type: 'TRUCK'
            };
            const expectedVehicle = {
                id: '3',
                ...vehicleData,
                organizationId: 'org-1',
                createdAt: new Date(),
                updatedAt: new Date()
            };

            mockRequest.body = vehicleData;
            mockVehicleService.createVehicle!.mockResolvedValue(expectedVehicle as any);

            // Act
            await vehicleController.createVehicle(mockRequest as Request, mockResponse as Response);

            // Assert
            expect(mockVehicleService.createVehicle).toHaveBeenCalledWith(
                expect.objectContaining({
                    name: vehicleData.name,
                    organizationId: 'org-1'
                })
            );
            expect(mockResponse.status).toHaveBeenCalledWith(201);
            expect(mockResponse.json).toHaveBeenCalledWith(
                expect.objectContaining({
                    success: true,
                    data: expectedVehicle
                })
            );
        });

        it('debe manejar falta de organizationId', async () => {
            // Arrange
            mockRequest.orgId = undefined;
            mockRequest.body = { name: 'Test', model: 'X', licensePlate: 'ABC', brand: 'B', type: 'CAR' };

            // Act
            await vehicleController.createVehicle(mockRequest as Request, mockResponse as Response);

            // Assert
            expect(mockResponse.status).toHaveBeenCalledWith(400);
        });

        it('debe manejar error al crear vehículo', async () => {
            // Arrange
            const vehicleData = {
                name: 'Vehículo Duplicado',
                model: 'Model X',
                licensePlate: 'ABC-123',
                brand: 'Brand',
                type: 'TRUCK'
            };

            mockRequest.body = vehicleData;
            mockVehicleService.createVehicle!.mockRejectedValue(new Error('Identificador ya existe'));

            // Act
            await vehicleController.createVehicle(mockRequest as Request, mockResponse as Response);

            // Assert
            expect(mockResponse.status).toHaveBeenCalledWith(500);
            expect(mockResponse.json).toHaveBeenCalledWith(
                expect.objectContaining({
                    success: false
                })
            );
        });
    });

    describe('updateVehicle', () => {
        it('debe actualizar vehículo exitosamente', async () => {
            // Arrange
            const vehicleId = 'vehicle-1';
            const updateData = {
                name: 'Vehículo Actualizado'
            };
            const existingVehicle = {
                id: vehicleId,
                name: 'Vehículo Original',
                organizationId: 'org-1'
            };
            const expectedVehicle = {
                id: vehicleId,
                name: 'Vehículo Actualizado',
                organizationId: 'org-1'
            };

            mockRequest.params = { id: vehicleId };
            mockRequest.body = updateData;
            mockVehicleService.getVehicleDetails!.mockResolvedValue(existingVehicle as any);
            mockVehicleService.updateVehicle!.mockResolvedValue(expectedVehicle as any);

            // Act
            await vehicleController.updateVehicle(mockRequest as Request, mockResponse as Response);

            // Assert
            expect(mockVehicleService.updateVehicle).toHaveBeenCalledWith(
                vehicleId,
                expect.any(Object)
            );
            expect(mockResponse.json).toHaveBeenCalledWith({
                success: true,
                data: expectedVehicle
            });
        });

        it('debe manejar vehículo no encontrado para actualización', async () => {
            // Arrange
            const vehicleId = 'vehicle-999';
            mockRequest.params = { id: vehicleId };
            mockRequest.body = { name: 'Nuevo Nombre' };
            mockVehicleService.getVehicleDetails!.mockResolvedValue(null);

            // Act
            await vehicleController.updateVehicle(mockRequest as Request, mockResponse as Response);

            // Assert
            expect(mockResponse.status).toHaveBeenCalledWith(404);
        });
    });

    describe('deleteVehicle', () => {
        it('debe eliminar vehículo exitosamente', async () => {
            // Arrange
            const vehicleId = 'vehicle-1';
            const existingVehicle = {
                id: vehicleId,
                name: 'Vehículo 1',
                organizationId: 'org-1'
            };

            mockRequest.params = { id: vehicleId };
            mockVehicleService.getVehicleDetails!.mockResolvedValue(existingVehicle as any);
            mockVehicleService.deleteVehicle!.mockResolvedValue(undefined as any);

            // Act
            await vehicleController.deleteVehicle(mockRequest as Request, mockResponse as Response);

            // Assert
            expect(mockVehicleService.deleteVehicle).toHaveBeenCalledWith(vehicleId);
            expect(mockResponse.json).toHaveBeenCalledWith({
                success: true,
                message: 'Vehículo eliminado correctamente'
            });
        });

        it('debe manejar vehículo no encontrado para eliminación', async () => {
            // Arrange
            const vehicleId = 'vehicle-999';
            mockRequest.params = { id: vehicleId };
            mockVehicleService.getVehicleDetails!.mockResolvedValue(null);

            // Act
            await vehicleController.deleteVehicle(mockRequest as Request, mockResponse as Response);

            // Assert
            expect(mockResponse.status).toHaveBeenCalledWith(404);
            expect(mockResponse.json).toHaveBeenCalledWith(
                expect.objectContaining({
                    success: false
                })
            );
        });
    });

    describe('getVehicleStatus', () => {
        it('debe obtener estado del vehículo exitosamente', async () => {
            // Arrange
            const vehicleId = 'vehicle-1';
            const vehicle = { id: vehicleId, organizationId: 'org-1' };
            const expectedStatus = { status: 'ACTIVE', lastSeen: new Date() };

            mockRequest.params = { id: vehicleId };
            mockVehicleService.getVehicleDetails!.mockResolvedValue(vehicle as any);
            mockVehicleService.getVehicleStatus!.mockResolvedValue(expectedStatus as any);

            // Act
            await vehicleController.getVehicleStatus(mockRequest as Request, mockResponse as Response);

            // Assert
            expect(mockVehicleService.getVehicleStatus).toHaveBeenCalledWith(vehicleId);
            expect(mockResponse.json).toHaveBeenCalledWith({
                success: true,
                data: expectedStatus
            });
        });
    });
});
