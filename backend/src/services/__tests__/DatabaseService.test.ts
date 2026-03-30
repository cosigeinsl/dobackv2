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
            (prisma.$connect as jest.Mock).mockResolvedValue(undefined);
            await service.connect();
            expect(prisma.$connect).toHaveBeenCalled();
        });

        it('should handle connection errors', async () => {
            const error = new Error('Connection failed');
            (prisma.$connect as jest.Mock).mockRejectedValue(error);
            await expect(service.connect()).rejects.toThrow('Connection failed');
        });
    });

    describe('disconnect', () => {
        it('should disconnect successfully from the database', async () => {
            (prisma.$disconnect as jest.Mock).mockResolvedValue(undefined);
            await service.disconnect();
            expect(prisma.$disconnect).toHaveBeenCalled();
        });

        it('should handle disconnection errors', async () => {
            const error = new Error('Disconnection failed');
            (prisma.$disconnect as jest.Mock).mockRejectedValue(error);
            await expect(service.disconnect()).rejects.toThrow('Disconnection failed');
        });
    });

    describe('transaction', () => {
        it('should execute transaction successfully', async () => {
            const mockCallback = jest.fn().mockResolvedValue({ id: 1 });
            (prisma.$transaction as jest.Mock).mockImplementation((callback) => callback(prisma));

            const result = await service.transaction(mockCallback);

            expect(result).toEqual({ id: 1 });
            expect(prisma.$transaction).toHaveBeenCalled();
            expect(mockCallback).toHaveBeenCalledWith(prisma);
        });

        it('should rollback transaction on error', async () => {
            const error = new Error('Transaction failed');
            const mockCallback = jest.fn().mockRejectedValue(error);
            (prisma.$transaction as jest.Mock).mockImplementation((callback) => callback(prisma));
            await expect(service.transaction(mockCallback)).rejects.toThrow('Transaction failed');
        });
    });

    describe('healthCheck', () => {
        it('should return healthy status when database is connected', async () => {
            (prisma.$queryRaw as jest.Mock).mockResolvedValue([{ now: new Date() }]);
            const result = await service.healthCheck();
            expect(result.status).toBe('healthy');
            expect(result.latency).toBeDefined();
            expect(result.lastChecked).toBeDefined();
        });

        it('should return unhealthy status when database check fails', async () => {
            const error = new Error('Database check failed');
            (prisma.$queryRaw as jest.Mock).mockRejectedValue(error);
            const result = await service.healthCheck();
            expect(result.status).toBe('unhealthy');
            expect(result.error).toBeDefined();
            expect(result.lastChecked).toBeDefined();
        });
    });

    describe('backup', () => {
        it('should create database backup successfully', async () => {
            // backup() first queries tables list, then queries each table's records
            const mockTables = [{ table_name: 'users' }, { table_name: 'vehicles' }];
            const mockUsersRecords = [{ id: 1, name: 'User 1' }];
            const mockVehiclesRecords = [{ id: 1, plate: 'ABC' }];

            (prisma.$queryRaw as jest.Mock)
                .mockResolvedValueOnce(mockTables)
                .mockResolvedValueOnce(mockUsersRecords)
                .mockResolvedValueOnce(mockVehiclesRecords);

            const result = await service.backup();

            expect(result.success).toBe(true);
            expect(result.timestamp).toBeDefined();
            expect(result.data).toBeDefined();
            expect(result.data!.users).toEqual(mockUsersRecords);
            expect(result.data!.vehicles).toEqual(mockVehiclesRecords);
        });

        it('should handle backup failures', async () => {
            const error = new Error('Backup failed');
            (prisma.$queryRaw as jest.Mock).mockRejectedValue(error);
            const result = await service.backup();
            expect(result.success).toBe(false);
            expect(result.error).toBeDefined();
            expect(result.timestamp).toBeDefined();
        });
    });

    describe('restore', () => {
        it('should restore database from backup successfully', async () => {
            // restore uses this.transaction -> prisma.$transaction with callback
            const backupData = {
                users: [{ id: 1, name: 'User 1' }],
                vehicles: [{ id: 1, plate: 'ABC' }]
            };

            (prisma.$transaction as jest.Mock).mockImplementation(async (callback) => {
                return callback(prisma);
            });
            (prisma.$executeRaw as jest.Mock).mockResolvedValue(undefined);

            const result = await service.restore(backupData as unknown as Record<string, unknown[]>);

            expect(result.success).toBe(true);
            expect(result.timestamp).toBeDefined();
            expect(result.restoredTables).toEqual(['users', 'vehicles']);
        });

        it('should handle restore failures', async () => {
            const error = new Error('Restore failed');
            const backupData = {
                users: [{ id: 1, name: 'User 1' }]
            };

            (prisma.$transaction as jest.Mock).mockImplementation(async (callback) => {
                return callback(prisma);
            });
            (prisma.$executeRaw as jest.Mock).mockRejectedValue(error);

            const result = await service.restore(backupData as unknown as Record<string, unknown[]>);

            expect(result.success).toBe(false);
            expect(result.error).toBeDefined();
            expect(result.timestamp).toBeDefined();
        });
    });
});
