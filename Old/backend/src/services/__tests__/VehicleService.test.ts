import { VehicleService } from '../VehicleService';

// Mock de prisma
jest.mock('../../lib/prisma', () => ({
    prisma: {
        vehicle: {
            findMany: jest.fn(),
            findUnique: jest.fn(),
            create: jest.fn(),
            update: jest.fn(),
            delete: jest.fn(),
            count: jest.fn()
        },
        session: {
            count: jest.fn()
        }
    }
}));

import { prisma } from '../../lib/prisma';

describe('VehicleService', () => {
    let vehicleService: VehicleService;

    beforeEach(() => {
        vehicleService = new VehicleService();
        jest.clearAllMocks();
    });

    describe('getVehicles', () => {
        it('debe obtener todos los vehículos de una organización', async () => {
            // Arrange
            const organizationId = '1';
            const expectedVehicles = [
                {
                    id: '1',
                    name: 'Vehículo 1',
                    identifier: 'VH001',
                    type: 'AMBULANCE',
                    organizationId: '1',
                    createdAt: new Date(),
                    updatedAt: new Date()
                },
                {
                    id: '2',
                    name: 'Vehículo 2',
                    identifier: 'VH002',
                    type: 'FIRE_TRUCK',
                    organizationId: '1',
                    createdAt: new Date(),
                    updatedAt: new Date()
                }
            ];

            (prisma.vehicle.findMany as jest.Mock).mockResolvedValue(expectedVehicles);

            // Act
            const result = await vehicleService.getVehicles(organizationId);

            // Assert
            expect(prisma.vehicle.findMany).toHaveBeenCalledWith({
                where: { organizationId }
            });
            expect(result).toEqual(expectedVehicles);
        });

        it('debe manejar error de base de datos', async () => {
            // Arrange
            const organizationId = '1';
            (prisma.vehicle.findMany as jest.Mock).mockRejectedValue(new Error('Error de conexión'));

            // Act & Assert
            await expect(vehicleService.getVehicles(organizationId)).rejects.toThrow('Error de conexión');
        });
    });

    describe('getVehicleDetails', () => {
        it('debe obtener vehículo por ID', async () => {
            // Arrange
            const vehicleId = '1';
            const expectedVehicle = {
                id: '1',
                name: 'Vehículo 1',
                identifier: 'VH001',
                type: 'AMBULANCE',
                organizationId: '1',
                createdAt: new Date(),
                updatedAt: new Date()
            };

            (prisma.vehicle.findUnique as jest.Mock).mockResolvedValue(expectedVehicle);

            // Act
            const result = await vehicleService.getVehicleDetails(vehicleId);

            // Assert
            expect(prisma.vehicle.findUnique).toHaveBeenCalledWith({
                where: { id: vehicleId }
            });
            expect(result).toEqual(expectedVehicle);
        });

        it('debe retornar null si vehículo no existe', async () => {
            // Arrange
            const vehicleId = '999';
            (prisma.vehicle.findUnique as jest.Mock).mockResolvedValue(null);

            // Act
            const result = await vehicleService.getVehicleDetails(vehicleId);

            // Assert
            expect(result).toBeNull();
        });
    });

    describe('createVehicle', () => {
        it('debe crear vehículo exitosamente', async () => {
            // Arrange
            const vehicleData = {
                name: 'Nuevo Vehículo',
                model: 'Modelo X',
                licensePlate: 'ABC123',
                brand: 'Marca Y',
                type: 'AMBULANCE' as const,
                organizationId: '1'
            };
            const expectedVehicle = {
                id: '3',
                ...vehicleData,
                identifier: 'ABC123-1234567890',
                status: 'ACTIVE',
                createdAt: new Date(),
                updatedAt: new Date()
            };

            (prisma.vehicle.create as jest.Mock).mockResolvedValue(expectedVehicle);

            // Act
            const result = await vehicleService.createVehicle(vehicleData);

            // Assert
            expect(prisma.vehicle.create).toHaveBeenCalledWith({
                data: {
                    name: vehicleData.name,
                    model: vehicleData.model,
                    licensePlate: vehicleData.licensePlate,
                    brand: vehicleData.brand,
                    type: vehicleData.type,
                    status: 'ACTIVE',
                    Organization: { connect: { id: vehicleData.organizationId } },
                    identifier: expect.stringContaining(vehicleData.licensePlate),
                    updatedAt: expect.any(Date)
                }
            });
            expect(result).toEqual(expectedVehicle);
        });

        it('debe manejar error de datos inválidos', async () => {
            // Arrange
            const vehicleData = {
                name: '',
                model: '',
                licensePlate: '',
                brand: '',
                type: 'AMBULANCE' as const,
                organizationId: '1'
            };

            (prisma.vehicle.create as jest.Mock).mockRejectedValue(new Error('Invalid input'));

            // Act & Assert
            await expect(vehicleService.createVehicle(vehicleData)).rejects.toThrow('Invalid input');
        });
    });

    describe('updateVehicle', () => {
        it('debe actualizar vehículo exitosamente', async () => {
            // Arrange
            const vehicleId = '1';
            const updateData = {
                name: 'Vehículo Actualizado',
                model: 'Modelo Nuevo'
            };
            const expectedVehicle = {
                id: '1',
                name: 'Vehículo Actualizado',
                model: 'Modelo Nuevo',
                identifier: 'VH001',
                type: 'AMBULANCE',
                organizationId: '1',
                updatedAt: new Date()
            };

            (prisma.vehicle.update as jest.Mock).mockResolvedValue(expectedVehicle);

            // Act
            const result = await vehicleService.updateVehicle(vehicleId, updateData);

            // Assert
            expect(prisma.vehicle.update).toHaveBeenCalledWith({
                where: { id: vehicleId },
                data: {
                    ...updateData,
                    updatedAt: expect.any(Date)
                }
            });
            expect(result).toEqual(expectedVehicle);
        });

        it('debe manejar vehículo no encontrado', async () => {
            // Arrange
            const vehicleId = '999';
            const updateData = { name: 'Nuevo Nombre' };

            (prisma.vehicle.update as jest.Mock).mockRejectedValue(
                new Error('Record to update not found')
            );

            // Act & Assert
            await expect(vehicleService.updateVehicle(vehicleId, updateData)).rejects.toThrow(
                'Record to update not found'
            );
        });
    });

    describe('deleteVehicle', () => {
        it('debe eliminar vehículo exitosamente', async () => {
            // Arrange
            const vehicleId = '1';
            const expectedVehicle = {
                id: '1',
                name: 'Vehículo Eliminado',
                identifier: 'VH001',
                type: 'AMBULANCE',
                organizationId: '1'
            };

            (prisma.session.count as jest.Mock).mockResolvedValue(0);
            (prisma.vehicle.delete as jest.Mock).mockResolvedValue(expectedVehicle);

            // Act
            await vehicleService.deleteVehicle(vehicleId);

            // Assert
            expect(prisma.session.count).toHaveBeenCalledWith({
                where: { vehicleId }
            });
            expect(prisma.vehicle.delete).toHaveBeenCalledWith({
                where: { id: vehicleId }
            });
        });

        it('debe bloquear eliminación si vehículo tiene sesiones', async () => {
            // Arrange
            const vehicleId = '1';

            (prisma.session.count as jest.Mock).mockResolvedValue(3);

            // Act & Assert
            await expect(vehicleService.deleteVehicle(vehicleId)).rejects.toThrow(
                /Root delete blocked/
            );
        });

        it('debe manejar vehículo no encontrado para eliminación', async () => {
            // Arrange
            const vehicleId = '999';

            (prisma.session.count as jest.Mock).mockResolvedValue(0);
            (prisma.vehicle.delete as jest.Mock).mockRejectedValue(
                new Error('Record to delete does not exist')
            );

            // Act & Assert
            await expect(vehicleService.deleteVehicle(vehicleId)).rejects.toThrow(
                'Record to delete does not exist'
            );
        });
    });

    describe('getVehicleStatus', () => {
        it('debe obtener estado del vehículo', async () => {
            // Arrange
            const vehicleId = '1';
            const expectedVehicle = {
                status: 'ACTIVE'
            };

            (prisma.vehicle.findUnique as jest.Mock).mockResolvedValue(expectedVehicle);

            // Act
            const result = await vehicleService.getVehicleStatus(vehicleId);

            // Assert
            expect(prisma.vehicle.findUnique).toHaveBeenCalledWith({
                where: { id: vehicleId },
                select: { status: true }
            });
            expect(result).toBe('ACTIVE');
        });

        it('debe retornar INACTIVE si vehículo no existe', async () => {
            // Arrange
            const vehicleId = '999';
            (prisma.vehicle.findUnique as jest.Mock).mockResolvedValue(null);

            // Act
            const result = await vehicleService.getVehicleStatus(vehicleId);

            // Assert
            expect(result).toBe('INACTIVE');
        });
    });

    describe('getVehicleTelemetry', () => {
        it('debe retornar mensaje de no implementado', async () => {
            // Arrange
            const vehicleId = '1';

            // Act
            const result = await vehicleService.getVehicleTelemetry(vehicleId);

            // Assert
            expect(result).toEqual({ message: 'Telemetría no implementada aún' });
        });
    });

    describe('getVehicleStability', () => {
        it('debe retornar mensaje de no implementado', async () => {
            // Arrange
            const vehicleId = '1';

            // Act
            const result = await vehicleService.getVehicleStability(vehicleId);

            // Assert
            expect(result).toEqual({ message: 'Estabilidad no implementada aún' });
        });
    });
});
