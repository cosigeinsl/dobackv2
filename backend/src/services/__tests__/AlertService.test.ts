import { AlertService } from '../AlertService';
import { AlertSeverity, AlertStatus } from '@prisma/client';

// Mock de prisma
jest.mock('../../lib/prisma', () => ({
    prisma: {
        vehicle: {
            findMany: jest.fn()
        },
        archivoSubido: {
            findMany: jest.fn()
        },
        missingFileAlert: {
            findMany: jest.fn(),
            findFirst: jest.fn(),
            create: jest.fn(),
            update: jest.fn(),
            count: jest.fn(),
            groupBy: jest.fn()
        },
        user: {
            findMany: jest.fn()
        },
        notification: {
            create: jest.fn()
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

describe('AlertService', () => {
    beforeEach(() => {
        jest.clearAllMocks();
    });

    describe('checkMissingFiles', () => {
        it('debe verificar archivos faltantes del día anterior', async () => {
            // Arrange
            const mockVehicles = [
                {
                    id: 'vehicle-1',
                    name: 'Vehículo 1',
                    active: true,
                    status: 'ACTIVE',
                    Organization: {
                        id: 'org-1',
                        name: 'Organización 1'
                    }
                }
            ];

            const mockUploadedFiles = [
                {
                    id: 'file-1',
                    vehiculoId: 'vehicle-1',
                    tipoArchivo: 'ROTATIVO',
                    fechaSubida: new Date()
                }
            ];

            (prisma.vehicle.findMany as jest.Mock).mockResolvedValue(mockVehicles);
            (prisma.archivoSubido.findMany as jest.Mock).mockResolvedValue(mockUploadedFiles);
            (prisma.missingFileAlert.findFirst as jest.Mock).mockResolvedValue(null);

            // Act
            const result = await AlertService.checkMissingFiles();

            // Assert
            expect(prisma.vehicle.findMany).toHaveBeenCalled();
            expect(Array.isArray(result)).toBe(true);
        });

        it('debe manejar error de base de datos', async () => {
            // Arrange
            (prisma.vehicle.findMany as jest.Mock).mockRejectedValue(new Error('Error de conexión'));

            // Act & Assert
            await expect(AlertService.checkMissingFiles()).rejects.toThrow('Error de conexión');
        });
    });

    describe('checkMissingFilesForDate', () => {
        it('debe verificar archivos faltantes para una fecha específica', async () => {
            // Arrange
            const targetDate = new Date('2024-01-15');
            const mockVehicles = [
                {
                    id: 'vehicle-1',
                    name: 'Vehículo 1',
                    active: true,
                    status: 'ACTIVE',
                    Organization: {
                        id: 'org-1',
                        name: 'Organización 1'
                    }
                }
            ];

            const mockUploadedFiles = [
                {
                    id: 'file-1',
                    vehiculoId: 'vehicle-1',
                    tipoArchivo: 'ROTATIVO',
                    fechaSubida: targetDate
                }
            ];

            (prisma.vehicle.findMany as jest.Mock).mockResolvedValue(mockVehicles);
            (prisma.archivoSubido.findMany as jest.Mock).mockResolvedValue(mockUploadedFiles);
            (prisma.missingFileAlert.findFirst as jest.Mock).mockResolvedValue(null);

            // Act
            const result = await AlertService.checkMissingFilesForDate(targetDate);

            // Assert
            expect(prisma.vehicle.findMany).toHaveBeenCalled();
            expect(Array.isArray(result)).toBe(true);
        });
    });

    describe('getAlerts', () => {
        it('debe obtener alertas de una organización', async () => {
            // Arrange
            const organizationId = 'org-1';
            const expectedAlerts = [
                {
                    id: 'alert-1',
                    organizationId: 'org-1',
                    vehicleId: 'vehicle-1',
                    status: AlertStatus.PENDING,
                    severity: AlertSeverity.CRITICAL,
                    date: new Date(),
                    missingFiles: ['ROTATIVO'],
                    Vehicle: {
                        id: 'vehicle-1',
                        name: 'Vehículo 1'
                    }
                }
            ];

            (prisma.missingFileAlert.findMany as jest.Mock).mockResolvedValue(expectedAlerts);

            // Act
            const result = await AlertService.getAlerts(organizationId);

            // Assert
            expect(prisma.missingFileAlert.findMany).toHaveBeenCalledWith({
                where: {
                    organizationId
                },
                include: {
                    Vehicle: {
                        select: {
                            id: true,
                            name: true,
                            identifier: true
                        }
                    }
                },
                orderBy: {
                    date: 'desc'
                }
            });
            expect(result).toEqual(expectedAlerts);
        });

        it('debe filtrar alertas por estado', async () => {
            // Arrange
            const organizationId = 'org-1';
            const filters = {
                status: AlertStatus.PENDING
            };

            (prisma.missingFileAlert.findMany as jest.Mock).mockResolvedValue([]);

            // Act
            await AlertService.getAlerts(organizationId, filters);

            // Assert
            expect(prisma.missingFileAlert.findMany).toHaveBeenCalledWith({
                where: {
                    organizationId,
                    status: AlertStatus.PENDING
                },
                include: {
                    Vehicle: {
                        select: {
                            id: true,
                            name: true,
                            identifier: true
                        }
                    }
                },
                orderBy: {
                    date: 'desc'
                }
            });
        });

        it('debe filtrar alertas por severidad', async () => {
            // Arrange
            const organizationId = 'org-1';
            const filters = {
                severity: AlertSeverity.CRITICAL
            };

            (prisma.missingFileAlert.findMany as jest.Mock).mockResolvedValue([]);

            // Act
            await AlertService.getAlerts(organizationId, filters);

            // Assert
            expect(prisma.missingFileAlert.findMany).toHaveBeenCalledWith({
                where: {
                    organizationId,
                    severity: AlertSeverity.CRITICAL
                },
                include: {
                    Vehicle: {
                        select: {
                            id: true,
                            name: true,
                            identifier: true
                        }
                    }
                },
                orderBy: {
                    date: 'desc'
                }
            });
        });
    });

    describe('resolveAlert', () => {
        it('debe resolver una alerta exitosamente', async () => {
            // Arrange
            const alertId = 'alert-1';
            const userId = 'user-1';
            const notes = 'Archivos subidos manualmente';
            const expectedAlert = {
                id: alertId,
                status: AlertStatus.RESOLVED,
                resolutionNotes: notes,
                resolvedAt: new Date(),
                resolvedBy: userId,
                vehicleId: 'vehicle-1',
                Vehicle: {},
                Organization: {},
                User: {
                    id: userId,
                    name: 'Usuario',
                    email: 'user@example.com'
                }
            };

            (prisma.missingFileAlert.update as jest.Mock).mockResolvedValue(expectedAlert);

            // Act
            const result = await AlertService.resolveAlert(alertId, userId, notes);

            // Assert
            expect(prisma.missingFileAlert.update).toHaveBeenCalledWith({
                where: { id: alertId },
                data: {
                    status: AlertStatus.RESOLVED,
                    resolvedAt: expect.any(Date),
                    resolvedBy: userId,
                    resolutionNotes: notes
                },
                include: {
                    Vehicle: true,
                    Organization: true,
                    User: {
                        select: {
                            id: true,
                            name: true,
                            email: true
                        }
                    }
                }
            });
            expect(result).toBeDefined();
        });

        it('debe manejar error al resolver alerta', async () => {
            // Arrange
            const alertId = 'alert-999';
            const userId = 'user-1';
            const notes = 'Notas de resolución';

            (prisma.missingFileAlert.update as jest.Mock).mockRejectedValue(
                new Error('Alerta no encontrada')
            );

            // Act & Assert
            await expect(AlertService.resolveAlert(alertId, userId, notes)).rejects.toThrow(
                'Alerta no encontrada'
            );
        });
    });
});
