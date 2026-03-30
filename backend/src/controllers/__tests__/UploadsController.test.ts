import { Request, Response } from 'express';
import { UploadsController } from '../UploadsController';

// Mock de logger
jest.mock('../../utils/logger', () => ({
    logger: {
        info: jest.fn(),
        error: jest.fn(),
        warn: jest.fn(),
        debug: jest.fn()
    }
}));

// Mock de prisma
jest.mock('../../lib/prisma', () => ({
    prisma: {
        $disconnect: jest.fn(),
        $connect: jest.fn()
    }
}));

// Mock uuid
jest.mock('uuid', () => ({
    v4: jest.fn(() => 'mock-uuid-1234')
}));

describe('UploadsController', () => {
    let uploadsController: UploadsController;
    let mockRequest: Partial<Request>;
    let mockResponse: Partial<Response>;

    beforeEach(() => {
        // Re-set uuid mock after clearAllMocks
        const { v4 } = require('uuid');
        v4.mockReturnValue('mock-uuid-1234');

        uploadsController = new UploadsController();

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

    describe('getBatches', () => {
        it('debe obtener lotes de subida exitosamente', async () => {
            // Act
            await uploadsController.getBatches(mockRequest as Request, mockResponse as Response);

            // Assert
            expect(mockResponse.json).toHaveBeenCalledWith(
                expect.objectContaining({
                    success: true,
                    data: expect.any(Array),
                    meta: expect.objectContaining({
                        total: expect.any(Number),
                        limit: expect.any(Number),
                        offset: expect.any(Number)
                    })
                })
            );
        });

        it('debe aplicar filtros de query', async () => {
            // Arrange
            mockRequest.query = { status: 'completed', limit: '10', offset: '0' };

            // Act
            await uploadsController.getBatches(mockRequest as Request, mockResponse as Response);

            // Assert
            expect(mockResponse.json).toHaveBeenCalledWith(
                expect.objectContaining({
                    success: true,
                    data: expect.any(Array)
                })
            );
        });

        it('debe aplicar filtro de source', async () => {
            // Arrange
            mockRequest.query = { source: 'ftp' };

            // Act
            await uploadsController.getBatches(mockRequest as Request, mockResponse as Response);

            // Assert
            const response = (mockResponse.json as jest.Mock).mock.calls[0][0];
            expect(response.success).toBe(true);
            response.data.forEach((batch: any) => {
                expect(batch.source).toBe('ftp');
            });
        });
    });

    describe('getBatch', () => {
        it('debe obtener lote espec\u00edfico exitosamente', async () => {
            // Arrange
            mockRequest.params = { id: 'batch-1' };

            // Act
            await uploadsController.getBatch(mockRequest as Request, mockResponse as Response);

            // Assert
            expect(mockResponse.json).toHaveBeenCalledWith(
                expect.objectContaining({
                    success: true,
                    data: expect.objectContaining({
                        id: 'batch-1',
                        status: expect.any(String),
                        source: expect.any(String)
                    })
                })
            );
        });
    });

    describe('createBatch', () => {
        it('debe crear lote de subida exitosamente', async () => {
            // Arrange
            mockRequest.body = {
                source: 'ftp',
                filePatterns: [{ id: 'p1', pattern: '*.csv' }],
                processingOptions: {
                    autoCreateVehicles: true,
                    skipDuplicates: true,
                    validateData: true,
                    normalizeData: true,
                    linkToSessions: true,
                    maxFileSize: 100,
                    allowedExtensions: ['.csv'],
                    timezone: 'UTC'
                }
            };

            // Act
            await uploadsController.createBatch(mockRequest as Request, mockResponse as Response);

            // Assert
            expect(mockResponse.json).toHaveBeenCalledWith(
                expect.objectContaining({
                    success: true,
                    data: expect.objectContaining({
                        id: expect.any(String),
                        status: 'scanning',
                        source: 'ftp'
                    })
                })
            );
        });

        it('debe rechazar configuración incompleta', async () => {
            // Arrange - missing required fields
            mockRequest.body = {
                source: 'ftp'
                // missing filePatterns and processingOptions
            };

            // Act
            await uploadsController.createBatch(mockRequest as Request, mockResponse as Response);

            // Assert
            expect(mockResponse.status).toHaveBeenCalledWith(400);
            expect(mockResponse.json).toHaveBeenCalledWith(
                expect.objectContaining({
                    success: false,
                    error: expect.stringContaining('incompleta')
                })
            );
        });
    });

    describe('startBatch', () => {
        it('debe iniciar procesamiento de lote exitosamente', async () => {
            // Arrange
            mockRequest.params = { id: 'batch-1' };

            // Act
            await uploadsController.startBatch(mockRequest as Request, mockResponse as Response);

            // Assert
            expect(mockResponse.json).toHaveBeenCalledWith(
                expect.objectContaining({
                    success: true,
                    data: expect.objectContaining({
                        id: 'batch-1',
                        status: 'processing'
                    })
                })
            );
        });
    });

    describe('cancelBatch', () => {
        it('debe cancelar lote exitosamente', async () => {
            // Arrange
            mockRequest.params = { id: 'batch-1' };

            // Act
            await uploadsController.cancelBatch(mockRequest as Request, mockResponse as Response);

            // Assert
            expect(mockResponse.json).toHaveBeenCalledWith(
                expect.objectContaining({
                    success: true,
                    data: expect.objectContaining({
                        id: 'batch-1',
                        status: 'cancelled'
                    })
                })
            );
        });
    });

    describe('getBatchProgress', () => {
        it('debe obtener progreso del lote exitosamente', async () => {
            // Arrange
            mockRequest.params = { id: 'batch-1' };

            // Act
            await uploadsController.getBatchProgress(mockRequest as Request, mockResponse as Response);

            // Assert
            expect(mockResponse.json).toHaveBeenCalledWith(
                expect.objectContaining({
                    success: true,
                    data: expect.objectContaining({
                        batchId: 'batch-1',
                        progress: expect.any(Number)
                    })
                })
            );
        });
    });

    describe('retryFile', () => {
        it('debe reintentar archivo exitosamente', async () => {
            // Arrange
            mockRequest.params = { batchId: 'batch-1', fileId: 'file-1' };

            // Act
            await uploadsController.retryFile(mockRequest as Request, mockResponse as Response);

            // Assert
            expect(mockResponse.json).toHaveBeenCalledWith(
                expect.objectContaining({
                    success: true,
                    data: expect.objectContaining({
                        batchId: 'batch-1',
                        fileId: 'file-1',
                        status: 'retrying'
                    })
                })
            );
        });
    });

    describe('discardFile', () => {
        it('debe descartar archivo exitosamente', async () => {
            // Arrange
            mockRequest.params = { batchId: 'batch-1', fileId: 'file-1' };

            // Act
            await uploadsController.discardFile(mockRequest as Request, mockResponse as Response);

            // Assert
            expect(mockResponse.json).toHaveBeenCalledWith(
                expect.objectContaining({
                    success: true,
                    data: expect.objectContaining({
                        batchId: 'batch-1',
                        fileId: 'file-1',
                        status: 'discarded'
                    })
                })
            );
        });
    });

    describe('getUploadStats', () => {
        it('debe obtener estadísticas de subidas exitosamente', async () => {
            // Act
            await uploadsController.getUploadStats(mockRequest as Request, mockResponse as Response);

            // Assert
            expect(mockResponse.json).toHaveBeenCalledWith(
                expect.objectContaining({
                    success: true,
                    data: expect.objectContaining({
                        totalBatches: expect.any(Number),
                        totalFiles: expect.any(Number),
                        successRate: expect.any(Number)
                    })
                })
            );
        });
    });

    describe('getUploadSettings', () => {
        it('debe obtener configuración de subidas exitosamente', async () => {
            // Act
            await uploadsController.getUploadSettings(mockRequest as Request, mockResponse as Response);

            // Assert
            expect(mockResponse.json).toHaveBeenCalledWith(
                expect.objectContaining({
                    success: true,
                    data: expect.objectContaining({
                        ftp: expect.any(Object),
                        local: expect.any(Object),
                        processing: expect.any(Object)
                    })
                })
            );
        });
    });

    describe('getFilePatterns', () => {
        it('debe obtener patrones de archivo exitosamente', async () => {
            // Act
            await uploadsController.getFilePatterns(mockRequest as Request, mockResponse as Response);

            // Assert
            expect(mockResponse.json).toHaveBeenCalledWith(
                expect.objectContaining({
                    success: true,
                    data: expect.any(Array)
                })
            );
        });
    });

    describe('testFTPConnection', () => {
        it('debe probar conexión FTP exitosamente', async () => {
            // Arrange
            mockRequest.body = {
                host: 'ftp.example.com',
                port: 21,
                username: 'user',
                password: 'pass'
            };

            // Act
            await uploadsController.testFTPConnection(mockRequest as Request, mockResponse as Response);

            // Assert
            expect(mockResponse.json).toHaveBeenCalledWith(
                expect.objectContaining({
                    success: true
                })
            );
        });
    });
});
