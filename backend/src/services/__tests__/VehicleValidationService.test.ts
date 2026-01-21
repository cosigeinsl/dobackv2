import { VehicleValidationService } from '../VehicleValidationService';

// Mock de prisma
jest.mock('../../lib/prisma', () => ({
    prisma: {
        vehicle: {
            findFirst: jest.fn()
        },
        session: {
            findFirst: jest.fn()
        },
        maintenanceRequest: {
            findFirst: jest.fn()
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

describe('VehicleValidationService', () => {
    let service: VehicleValidationService;

    beforeEach(() => {
        service = new VehicleValidationService();
        jest.clearAllMocks();
    });

    describe('validateVehicle', () => {
        it('should validate a vehicle with valid ID', async () => {
            // Arrange
            const vehicleId = 'test-123';
            const organizationId = 'org-1';
            const expectedVehicle = {
                id: 'vehicle-1'
            };

            (prisma.vehicle.findFirst as jest.Mock).mockResolvedValue(expectedVehicle);

            // Act
            const result = await service.validateVehicle(vehicleId, organizationId);

            // Assert
            expect(prisma.vehicle.findFirst).toHaveBeenCalledWith({
                where: {
                    name: vehicleId,
                    organizationId: organizationId
                },
                select: {
                    id: true
                }
            });
            expect(result).toEqual(expectedVehicle);
        });

        it('should throw error for vehicle not found', async () => {
            // Arrange
            const vehicleId = 'test-123';
            const organizationId = 'org-1';

            (prisma.vehicle.findFirst as jest.Mock).mockResolvedValue(null);

            // Act & Assert
            await expect(service.validateVehicle(vehicleId, organizationId)).rejects.toThrow(
                'Vehículo no encontrado'
            );
        });
    });

    describe('validateVehicleForSession', () => {
        it('should allow session for valid vehicle without active session or maintenance', async () => {
            // Arrange
            const vehicleId = 'test-123';
            const organizationId = 'org-1';
            const expectedVehicle = {
                id: 'vehicle-1'
            };

            (prisma.vehicle.findFirst as jest.Mock).mockResolvedValue(expectedVehicle);
            (prisma.session.findFirst as jest.Mock).mockResolvedValue(null);
            (prisma.maintenanceRequest.findFirst as jest.Mock).mockResolvedValue(null);

            // Act
            const result = await service.validateVehicleForSession(vehicleId, organizationId);

            // Assert
            expect(result.canStartSession).toBe(true);
            expect(result.vehicle).toEqual(expectedVehicle);
        });

        it('should not allow session for vehicle with active session', async () => {
            // Arrange
            const vehicleId = 'test-123';
            const organizationId = 'org-1';
            const expectedVehicle = {
                id: 'vehicle-1'
            };
            const activeSession = {
                id: 'session-1',
                vehicleId: 'vehicle-1',
                startTime: new Date(),
                endTime: null
            };

            (prisma.vehicle.findFirst as jest.Mock).mockResolvedValue(expectedVehicle);
            (prisma.session.findFirst as jest.Mock).mockResolvedValue(activeSession);
            (prisma.maintenanceRequest.findFirst as jest.Mock).mockResolvedValue(null);

            // Act
            const result = await service.validateVehicleForSession(vehicleId, organizationId);

            // Assert
            expect(result.canStartSession).toBe(false);
            expect(result.reason).toBeDefined();
        });

        it('should not allow session for vehicle with pending maintenance', async () => {
            // Arrange
            const vehicleId = 'test-123';
            const organizationId = 'org-1';
            const expectedVehicle = {
                id: 'vehicle-1'
            };
            const maintenanceRequest = {
                id: 'maintenance-1',
                vehicleId: 'vehicle-1',
                status: 'pending'
            };

            (prisma.vehicle.findFirst as jest.Mock).mockResolvedValue(expectedVehicle);
            (prisma.session.findFirst as jest.Mock).mockResolvedValue(null);
            (prisma.maintenanceRequest.findFirst as jest.Mock).mockResolvedValue(maintenanceRequest);

            // Act
            const result = await service.validateVehicleForSession(vehicleId, organizationId);

            // Assert
            expect(result.canStartSession).toBe(false);
            expect(result.reason).toBeDefined();
        });

        it('should throw error for vehicle not found', async () => {
            // Arrange
            const vehicleId = 'test-123';
            const organizationId = 'org-1';

            (prisma.vehicle.findFirst as jest.Mock).mockResolvedValue(null);

            // Act & Assert
            await expect(
                service.validateVehicleForSession(vehicleId, organizationId)
            ).rejects.toThrow('Vehículo no encontrado');
        });
    });
});
