import { PrismaClient } from '@prisma/client';
import { Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { EventSeverity, EventType, UserRole } from '../types/enums';

interface MockRequestData {
    body?: Record<string, unknown>;
    query?: Record<string, unknown>;
    params?: Record<string, unknown>;
    headers?: Record<string, unknown>;
    user?: unknown;
    [key: string]: unknown;
}

export const mockRequest = (data: MockRequestData = {}): Partial<Request> => ({
    body: data.body || {},
    query: data.query || {},
    params: data.params || {},
    headers: data.headers || {},
    user: data.user || null,
    ...data
});

export const mockResponse = (): Partial<Response> => {
    const res: Partial<Response> = {};
    res.status = jest.fn().mockReturnValue(res);
    res.json = jest.fn().mockReturnValue(res);
    res.send = jest.fn().mockReturnValue(res);
    return res;
};

export const generateTestToken = (userId = 1, role: UserRole = UserRole.OPERATOR): string => {
    return jwt.sign({ userId, role }, process.env.JWT_SECRET || 'test-secret', { expiresIn: '1h' });
};

export const mockStabilityData = {
    id: '1',
    vehicleId: 'test-vehicle-id',
    sessionId: 'test-session-id',
    timestamp: new Date().toISOString(),
    roll: 15,
    pitch: 10,
    yaw: 5,
    lateralAcc: 0.8,
    longitudinalAcc: 0.7,
    verticalAcc: 0.9,
    loadDistribution: {
        frontLeft: 0.25,
        frontRight: 0.25,
        rearLeft: 0.25,
        rearRight: 0.25
    }
};

export const mockEvent = {
    id: 1,
    type: EventType.STABILITY_WARNING,
    severity: EventSeverity.HIGH,
    description: 'Test event',
    vehicleId: 1,
    organizationId: 1,
    status: 'ACTIVE',
    createdAt: new Date(),
    updatedAt: new Date()
};

// Mock de PrismaClient para tests
export const createMockPrisma = () => {
    return {
        user: {
            findUnique: jest.fn(),
            findMany: jest.fn(),
            create: jest.fn(),
            update: jest.fn(),
            delete: jest.fn()
        },
        organization: {
            findUnique: jest.fn(),
            findMany: jest.fn(),
            create: jest.fn(),
            update: jest.fn(),
            delete: jest.fn()
        },
        vehicle: {
            findUnique: jest.fn(),
            findFirst: jest.fn(),
            findMany: jest.fn(),
            count: jest.fn(),
            create: jest.fn(),
            update: jest.fn(),
            delete: jest.fn()
        },
        alert: {
            findUnique: jest.fn(),
            findFirst: jest.fn(),
            findMany: jest.fn(),
            count: jest.fn(),
            create: jest.fn(),
            update: jest.fn(),
            delete: jest.fn()
        },
        session: {
            findUnique: jest.fn(),
            findMany: jest.fn(),
            create: jest.fn(),
            update: jest.fn(),
            delete: jest.fn()
        },
        event: {
            findUnique: jest.fn(),
            findMany: jest.fn(),
            create: jest.fn(),
            update: jest.fn(),
            delete: jest.fn()
        },
        eventVehicle: {
            findUnique: jest.fn(),
            findMany: jest.fn(),
            create: jest.fn(),
            update: jest.fn(),
            delete: jest.fn(),
            deleteMany: jest.fn()
        },
        telemetry: {
            findUnique: jest.fn(),
            findMany: jest.fn(),
            create: jest.fn(),
            update: jest.fn(),
            delete: jest.fn()
        },
        rule: {
            findUnique: jest.fn(),
            findMany: jest.fn(),
            create: jest.fn(),
            update: jest.fn(),
            delete: jest.fn()
        },
        alarm: {
            findUnique: jest.fn(),
            findMany: jest.fn(),
            create: jest.fn(),
            update: jest.fn(),
            delete: jest.fn()
        },
        maintenanceRequest: {
            findUnique: jest.fn(),
            findMany: jest.fn(),
            create: jest.fn(),
            update: jest.fn(),
            delete: jest.fn()
        },
        auditLog: {
            findUnique: jest.fn(),
            findMany: jest.fn(),
            create: jest.fn(),
            update: jest.fn(),
            delete: jest.fn()
        },
        $disconnect: jest.fn(),
        $connect: jest.fn(),
        $executeRaw: jest.fn(),
        $queryRaw: jest.fn(),
        $transaction: jest.fn()
    } as unknown as PrismaClient;
};

// Mock de logger para tests
export const createMockLogger = () => ({
    error: jest.fn(),
    warn: jest.fn(),
    info: jest.fn(),
    debug: jest.fn(),
    verbose: jest.fn()
});

// Funciones auxiliares para tests
export const testUtils = {
    // Funciones de limpieza
    clearDatabase: async (prisma: PrismaClient) => {
        const tables = [
            'users',
            'organizations',
            'vehicles',
            'sessions',
            'events',
            'telemetry',
            'rules',
            'alarms',
            'maintenance_requests',
            'audit_logs'
        ];

        for (const table of tables) {
            await prisma.$executeRaw`TRUNCATE TABLE ${table} CASCADE;`;
        }
    },

    // Funciones de validación
    isValidUUID: (uuid: string) => {
        const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
        return uuidRegex.test(uuid);
    },
    isValidEmail: (email: string) => {
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        return emailRegex.test(email);
    },
    isValidDate: (date: Date) => {
        return date instanceof Date && !isNaN(date.getTime());
    }
};

export default {
    createMockPrisma,
    createMockLogger,
    testUtils
};
