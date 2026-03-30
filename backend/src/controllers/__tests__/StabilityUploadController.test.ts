import { Request, Response } from 'express';
import { StabilityAnalysisService } from '../../services/StabilityAnalysisService';
import { VehicleValidationService } from '../../services/VehicleValidationService';
import { mockRequest, mockResponse } from '../../test/utils';
import { EventSeverity, UserRole } from '../../types/enums';
import { StabilityUploadController } from '../StabilityUploadController';

// Mock de repositorios
jest.mock('../../repositories/StabilityMeasurementRepository');
jest.mock('../../repositories/StabilitySessionRepository');
jest.mock('../../lib/prisma', () => ({
    prisma: {
        vehicle: {
            findFirst: jest.fn()
        },
        session: {
            findFirst: jest.fn()
        }
    }
}));

describe('StabilityUploadController', () => {
    let controller: StabilityUploadController;
    let mockStabilityService: jest.Mocked<StabilityAnalysisService>;
    let mockVehicleService: jest.Mocked<VehicleValidationService>;
    let mockMeasurementRepository: { createMeasurements: jest.Mock };
    let mockSessionRepository: { createSession: jest.Mock };

    beforeEach(() => {
        mockStabilityService = {
            analyzeData: jest.fn(),
            createOrUpdateSession: jest.fn(),
            parseStabilityFile: jest.fn()
        } as unknown as jest.Mocked<StabilityAnalysisService>;

        mockVehicleService = {
            validateVehicle: jest.fn(),
            validateVehicleForSession: jest.fn()
        } as unknown as jest.Mocked<VehicleValidationService>;

        mockMeasurementRepository = {
            createMeasurements: jest.fn()
        };

        mockSessionRepository = {
            createSession: jest.fn()
        };

        const { prisma } = require('../../lib/prisma');
        prisma.vehicle.findFirst = jest.fn();
        prisma.session.findFirst = jest.fn();

        controller = new StabilityUploadController(
            mockStabilityService,
            mockMeasurementRepository,
            mockSessionRepository,
            mockVehicleService
        );
    });

    describe('uploadStabilityData', () => {
        it('should successfully upload stability data', async () => {
            // Arrange
            const fileContent = 'ESTABILIDAD;2025-01-15T10:00:00Z;TEST-VEHICLE\n' +
                '2025-01-15T10:00:00Z;0.5;0.3;0.2;9.81;10;20;5;5;2;0;11.0;40.416775;-3.703790;50';
            
            const mockFile = {
                buffer: Buffer.from(fileContent),
                originalname: 'test.csv',
                size: fileContent.length
            };

            const mockMeasurements = [{
                timestamp: new Date('2025-01-15T10:00:00Z'),
                roll: 5,
                pitch: 2,
                yaw: 0,
                lateralAcc: 0.5,
                longitudinalAcc: 0.3,
                verticalAcc: 0.2
            }];

            const mockVehicle = {
                id: 'vehicle-1',
                name: 'TEST-VEHICLE',
                organizationId: 1
            };

            const mockSession = {
                id: 'session-1',
                vehicleId: 'vehicle-1',
                sessionNumber: 1
            };

            const mockReq = mockRequest({
                file: mockFile,
                body: {},
                user: {
                    id: 1,
                    role: UserRole.OPERATOR,
                    organizationId: 1
                }
            });

            const mockRes = mockResponse();

            const { prisma } = require('../../lib/prisma');
            prisma.vehicle.findFirst.mockResolvedValue(mockVehicle);
            prisma.session.findFirst.mockResolvedValue(null);
            
            mockStabilityService.parseStabilityFile.mockReturnValue(mockMeasurements);
            mockStabilityService.analyzeData.mockResolvedValue({
                metrics: {},
                events: []
            });
            mockStabilityService.createOrUpdateSession.mockResolvedValue(mockSession);
            mockVehicleService.validateVehicle.mockResolvedValue(mockVehicle);

            // Act
            await controller.uploadStabilityData(
                mockReq as Request,
                mockRes as Response
            );

            // Assert
            expect(mockRes.status).toHaveBeenCalledWith(200);
            expect(mockRes.json).toHaveBeenCalledWith(
                expect.objectContaining({
                    success: true
                })
            );
        });

        it('should return 400 if no file is provided', async () => {
            // Arrange
            const mockReq = mockRequest({
                body: {
                    vehicleId: 'test-vehicle'
                },
                user: {
                    id: 1,
                    role: UserRole.OPERATOR,
                    organizationId: 1
                }
            });

            const mockRes = mockResponse();

            // Act
            await controller.uploadStabilityData(
                mockReq as Request,
                mockRes as Response,
                jest.fn()
            );

            // Assert
            expect(mockRes.status).toHaveBeenCalledWith(400);
            expect(mockRes.json).toHaveBeenCalledWith(
                expect.objectContaining({
                    success: false,
                    error: 'No se ha proporcionado ningún archivo'
                })
            );
        });

        it('should return 401 if no token is provided', async () => {
            // Arrange
            const mockReq = mockRequest({
                file: {
                    buffer: Buffer.from('test data'),
                    originalname: 'test.csv'
                },
                body: {
                    vehicleId: 'test-vehicle'
                }
            });

            const mockRes = mockResponse();

            // Act
            await controller.uploadStabilityData(
                mockReq as Request,
                mockRes as Response,
                jest.fn()
            );

            // Assert
            expect(mockRes.status).toHaveBeenCalledWith(401);
            expect(mockRes.json).toHaveBeenCalledWith(
                expect.objectContaining({
                    success: false,
                    error: 'Usuario no autenticado'
                })
            );
        });

        it('should return 400 if file format is invalid', async () => {
            // Arrange
            const mockFile = {
                buffer: Buffer.from('test data'),
                originalname: 'test.pdf', // Formato no permitido
                size: 100
            };

            const mockReq = mockRequest({
                file: mockFile,
                body: {},
                user: {
                    id: 1,
                    role: UserRole.OPERATOR,
                    organizationId: 1
                }
            });

            const mockRes = mockResponse();

            // Act
            await controller.uploadStabilityData(
                mockReq as Request,
                mockRes as Response
            );

            // Assert
            expect(mockRes.status).toHaveBeenCalledWith(400);
            expect(mockRes.json).toHaveBeenCalledWith(
                expect.objectContaining({
                    success: false,
                    error: 'Solo se permiten archivos .txt y .csv'
                })
            );
        });

        it('should handle file processing errors', async () => {
            // Arrange
            const fileContent = 'ESTABILIDAD;2025-01-15T10:00:00Z;TEST-VEHICLE\n';
            
            const mockFile = {
                buffer: Buffer.from(fileContent),
                originalname: 'test.csv',
                size: fileContent.length
            };

            const mockVehicle = {
                id: 'vehicle-1',
                name: 'TEST-VEHICLE',
                organizationId: 1
            };

            const mockReq = mockRequest({
                file: mockFile,
                body: {},
                user: {
                    id: 1,
                    role: UserRole.OPERATOR,
                    organizationId: 1
                }
            });

            const mockRes = mockResponse();

            const { prisma } = require('../../lib/prisma');
            prisma.vehicle.findFirst.mockResolvedValue(mockVehicle);
            
            mockStabilityService.parseStabilityFile.mockReturnValue([]); // Sin mediciones válidas
            mockVehicleService.validateVehicle.mockResolvedValue(mockVehicle);

            // Act
            await controller.uploadStabilityData(
                mockReq as Request,
                mockRes as Response
            );

            // Assert
            expect(mockRes.status).toHaveBeenCalledWith(400);
            expect(mockRes.json).toHaveBeenCalledWith(
                expect.objectContaining({
                    success: false,
                    error: 'No se encontraron mediciones válidas en el archivo'
                })
            );
        });
    });
});
