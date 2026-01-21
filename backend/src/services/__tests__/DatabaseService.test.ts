import { PrismaClient } from '@prisma/client';
import { DatabaseService } from '../DatabaseService';

// Mock de prisma
jest.mock('../../lib/prisma', () => ({
    prisma: {
        $connect: jest.fn(),
        $disconnect: jest.fn(),
        $transaction: jest.fn(),
        $queryRaw: jest.fn(),
        $executeRaw: jest.fn()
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

describe('DatabaseService', () => {
    let service: DatabaseService;

    beforeEach(() => {
        service = new DatabaseService({} as PrismaClient);
        jest.clearAllMocks();
    });

    describe('connect', () => {
        it('should connect successfully to the database', async () => {
            // Arrange
            (prisma.$connect as jest.Mock).mockResolvedValue(undefined);

            // Act
            await service.connect();

            // Assert
            expect(prisma.$connect).toHaveBeenCalled();
        });

        it('should handle connection errors', async () => {
            // Arrange
            const error = new Error('Connection failed');
            (prisma.$connect as jest.Mock).mockRejectedValue(error);

            // Act & Assert
            await expect(service.connect()).rejects.toThrow('Connection failed');
        });
    });

    describe('disconnect', () => {
        it('should disconnect successfully from the database', async () => {
            // Arrange
            (prisma.$disconnect as jest.Mock).mockResolvedValue(undefined);

            // Act
            await service.disconnect();

            // Assert
            expect(prisma.$disconnect).toHaveBeenCalled();
        });

        it('should handle disconnection errors', async () => {
            // Arrange
            const error = new Error('Disconnection failed');
            (prisma.$disconnect as jest.Mock).mockRejectedValue(error);

            // Act & Assert
            await expect(service.disconnect()).rejects.toThrow('Disconnection failed');
        });
    });

    describe('transaction', () => {
        it('should execute transaction successfully', async () => {
            // Arrange
            const mockCallback = jest.fn().mockResolvedValue({ id: 1 });
            (prisma.$transaction as jest.Mock).mockImplementation((callback) => callback(prisma));

            // Act
            const result = await service.transaction(mockCallback);

            // Assert
            expect(result).toEqual({ id: 1 });
            expect(prisma.$transaction).toHaveBeenCalled();
            expect(mockCallback).toHaveBeenCalledWith(prisma);
        });

        it('should rollback transaction on error', async () => {
            // Arrange
            const error = new Error('Transaction failed');
            const mockCallback = jest.fn().mockRejectedValue(error);
            (prisma.$transaction as jest.Mock).mockImplementation((callback) => callback(prisma));

            // Act & Assert
            await expect(service.transaction(mockCallback)).rejects.toThrow('Transaction failed');
        });
    });

    describe('healthCheck', () => {
        it('should return healthy status when database is connected', async () => {
            // Arrange
            (prisma.$queryRaw as jest.Mock).mockResolvedValue([{ now: new Date() }]);

            // Act
            const result = await service.healthCheck();

            // Assert
            expect(result.status).toBe('healthy');
            expect(result.latency).toBeDefined();
            expect(result.lastChecked).toBeDefined();
        });

        it('should return unhealthy status when database check fails', async () => {
            // Arrange
            const error = new Error('Database check failed');
            (prisma.$queryRaw as jest.Mock).mockRejectedValue(error);

            // Act
            const result = await service.healthCheck();

            // Assert
            expect(result.status).toBe('unhealthy');
            expect(result.error).toBeDefined();
            expect(result.lastChecked).toBeDefined();
        });
    });

    describe('backup', () => {
        it('should create database backup successfully', async () => {
            // Arrange
            const mockData = { tables: ['users', 'vehicles'], records: 100 };
            (prisma.$queryRaw as jest.Mock).mockResolvedValue(mockData);

            // Act
            const result = await service.backup();

            // Assert
            expect(result.success).toBe(true);
            expect(result.timestamp).toBeDefined();
            expect(result.data).toEqual(mockData);
        });

        it('should handle backup failures', async () => {
            // Arrange
            const error = new Error('Backup failed');
            (prisma.$queryRaw as jest.Mock).mockRejectedValue(error);

            // Act
            const result = await service.backup();

            // Assert
            expect(result.success).toBe(false);
            expect(result.error).toBeDefined();
            expect(result.timestamp).toBeDefined();
        });
    });

    describe('restore', () => {
        it('should restore database from backup successfully', async () => {
            // Arrange
            const backupData = { tables: ['users', 'vehicles'], records: 100 };
            (prisma.$executeRaw as jest.Mock).mockResolvedValue(undefined);

            // Act
            const result = await service.restore(backupData);

            // Assert
            expect(result.success).toBe(true);
            expect(result.timestamp).toBeDefined();
            expect(result.restoredTables).toEqual(backupData.tables);
        });

        it('should handle restore failures', async () => {
            // Arrange
            const error = new Error('Restore failed');
            const backupData = { tables: ['users', 'vehicles'], records: 100 };
            (prisma.$executeRaw as jest.Mock).mockRejectedValue(error);

            // Act
            const result = await service.restore(backupData);

            // Assert
            expect(result.success).toBe(false);
            expect(result.error).toBeDefined();
            expect(result.timestamp).toBeDefined();
        });
    });
});
