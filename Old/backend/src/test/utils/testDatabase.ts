/**
 * ✅ PLASMA: Utilidades de Base de Datos para Tests
 * 
 * Funciones para setup/teardown de BD de pruebas y creación de datos de prueba.
 */

import { PrismaClient } from '@prisma/client';
import { createLogger } from '../../utils/logger';
import * as bcrypt from 'bcrypt';

const logger = createLogger('TestDatabase');

// Instancia de Prisma para tests
let testPrisma: PrismaClient | null = null;

/**
 * Obtiene instancia de Prisma para tests
 */
export function getTestPrisma(): PrismaClient {
    if (!testPrisma) {
        const testDatabaseUrl = process.env.TEST_DATABASE_URL || process.env.DATABASE_URL;
        if (!testDatabaseUrl) {
            throw new Error('TEST_DATABASE_URL environment variable is required for integration tests');
        }

        testPrisma = new PrismaClient({
            datasources: {
                db: {
                    url: testDatabaseUrl
                }
            },
            log: process.env.DEBUG ? ['query', 'error', 'warn'] : ['error']
        });
    }
    return testPrisma;
}

/**
 * Conecta a BD de pruebas
 */
export async function connectTestDatabase(): Promise<void> {
    const prisma = getTestPrisma();
    try {
        await prisma.$connect();
        logger.debug('Conectado a BD de pruebas');
    } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        logger.error(`Error conectando a BD de pruebas: ${message}`);
        throw error;
    }
}

/**
 * Desconecta de BD de pruebas
 */
export async function disconnectTestDatabase(): Promise<void> {
    if (testPrisma) {
        try {
            await testPrisma.$disconnect();
            testPrisma = null;
            logger.debug('Desconectado de BD de pruebas');
        } catch (error) {
            const message = error instanceof Error ? error.message : String(error);
            logger.error(`Error desconectando de BD de pruebas: ${message}`);
        }
    }
}

// Track created organization IDs per test run for targeted cleanup
const createdOrgIds: Set<string> = new Set();

/**
 * Register an organization ID for cleanup tracking
 */
export function trackOrgForCleanup(orgId: string): void {
    createdOrgIds.add(orgId);
}

/**
 * Limpia BD de pruebas (elimina SOLO datos creados por este test run)
 */
export async function cleanTestDatabase(): Promise<void> {
    const prisma = getTestPrisma();
    try {
        if (createdOrgIds.size === 0) {
            logger.debug('No hay organizaciones de prueba para limpiar');
            return;
        }

        const orgIds = Array.from(createdOrgIds);

        // Eliminar en orden de dependencias (solo de las orgs que creamos)
        await prisma.auditLog.deleteMany({
            where: { organizationId: { in: orgIds } }
        }).catch(() => {});

        // Delete evidence, events, measurements via sessions of tracked orgs
        await prisma.evidence.deleteMany({
            where: { Session: { organizationId: { in: orgIds } } }
        }).catch(() => {});

        await prisma.stability_events.deleteMany({
            where: { Session: { organizationId: { in: orgIds } } }
        }).catch(() => {});

        await prisma.gpsMeasurement.deleteMany({
            where: { Session: { organizationId: { in: orgIds } } }
        }).catch(() => {});

        await prisma.stabilityMeasurement.deleteMany({
            where: { Session: { organizationId: { in: orgIds } } }
        }).catch(() => {});

        await prisma.dataQualityMetrics.deleteMany({
            where: { Session: { organizationId: { in: orgIds } } }
        }).catch(() => {});

        await prisma.session.deleteMany({
            where: { organizationId: { in: orgIds } }
        }).catch(() => {});

        await prisma.vehicle.deleteMany({
            where: { organizationId: { in: orgIds } }
        }).catch(() => {});

        await prisma.user.deleteMany({
            where: { organizationId: { in: orgIds } }
        }).catch(() => {});

        await prisma.lens.deleteMany({
            where: { organizationId: { in: orgIds } }
        }).catch(() => {});

        // Also delete global lenses (no org) created by tests
        await prisma.lens.deleteMany({
            where: { name: { startsWith: 'TEST_' }, organizationId: null }
        }).catch(() => {});

        await prisma.organization.deleteMany({
            where: { id: { in: orgIds } }
        }).catch(() => {});

        createdOrgIds.clear();

        logger.debug('BD de pruebas limpiada');
    } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        logger.warn(`Error limpiando BD (puede que no existan datos): ${message}`);
    }
}

/**
 * Configura BD de pruebas (conecta y limpia)
 */
export async function setupTestDatabase(): Promise<void> {
    await connectTestDatabase();
    await cleanTestDatabase();
    logger.debug('BD de pruebas configurada');
}

/**
 * Cierra BD de pruebas (limpia y desconecta)
 */
export async function teardownTestDatabase(): Promise<void> {
    await cleanTestDatabase();
    await disconnectTestDatabase();
    logger.debug('BD de pruebas cerrada');
}

/**
 * Crea organización de prueba
 */
export async function createTestOrganization(data?: {
    name?: string;
    apiKey?: string;
}): Promise<{ id: string; apiKey: string }> {
    const prisma = getTestPrisma();
    const apiKey = data?.apiKey || `test-org-${Date.now()}`;
    
    const org = await prisma.organization.upsert({
        where: { apiKey },
        update: {},
        create: {
            name: data?.name || 'Organización de Prueba PLASMA',
            apiKey,
            updatedAt: new Date()
        }
    });

    trackOrgForCleanup(org.id);

    return { id: org.id, apiKey: org.apiKey };
}

/**
 * Crea usuario de prueba
 */
export async function createTestUser(
    organizationId: string,
    data?: {
        email?: string;
        password?: string;
        name?: string;
        role?: 'ADMIN' | 'MANAGER';
    }
): Promise<{ id: string; email: string }> {
    const prisma = getTestPrisma();
    const email = data?.email || `test-${Date.now()}@plasma.test`;
    const hashedPassword = await bcrypt.hash(data?.password || 'test-password', 10);
    
    const user = await prisma.user.upsert({
        where: { email },
        update: {},
        create: {
            email,
            password: hashedPassword,
            name: data?.name || 'Usuario de Prueba PLASMA',
            role: data?.role || 'ADMIN',
            organizationId,
            updatedAt: new Date()
        }
    });
    
    return { id: user.id, email: user.email };
}

/**
 * Crea vehículo de prueba
 */
export async function createTestVehicle(
    organizationId: string,
    data?: {
        identifier?: string;
        name?: string;
        type?: string;
    }
): Promise<{ id: string; identifier: string }> {
    const prisma = getTestPrisma();
    const identifier = data?.identifier || `TEST-VEHICLE-${Date.now()}`;
    
    const vehicle = await prisma.vehicle.upsert({
        where: {
            identifier
        },
        update: {},
        create: {
            identifier,
            name: data?.name || 'Vehículo de Prueba PLASMA',
            model: 'Test Model',
            licensePlate: `TST-${Date.now()}`,
            type: data?.type || 'TRUCK',
            organizationId,
            updatedAt: new Date()
        }
    });
    
    return { id: vehicle.id, identifier: vehicle.identifier };
}

/**
 * Crea sesión de prueba
 */
export async function createTestSession(
    organizationId: string,
    userId: string,
    vehicleId: string,
    data?: {
        startTime?: Date;
        endTime?: Date;
        sessionNumber?: number;
    }
): Promise<{ id: string }> {
    const prisma = getTestPrisma();
    const now = new Date();
    const startTime = data?.startTime || new Date(now.getTime() - 3600000); // 1 hora atrás
    const endTime = data?.endTime || now;
    
    const session = await prisma.session.create({
        data: {
            vehicleId,
            userId,
            organizationId,
            startTime,
            endTime,
            sequence: 1,
            sessionNumber: data?.sessionNumber || 1,
            status: 'ACTIVE',
            type: 'ROUTINE',
            source: 'TEST',
            updatedAt: new Date()
        }
    });
    
    return { id: session.id };
}

/**
 * Crea lente de prueba
 */
export async function createTestLens(
    organizationId?: string,
    data?: {
        name?: string;
        version?: string;
        config?: Record<string, unknown>;
        isDefault?: boolean;
    }
): Promise<{ id: string; name: string }> {
    const prisma = getTestPrisma();
    const name = data?.name || `TEST_LENS_${Date.now()}`;
    
    const version = data?.version || `1.0.${Date.now()}`;
    const lens = await prisma.lens.create({
        data: {
            name,
            version,
            description: 'Lente de prueba para tests automatizados',
            config: data?.config || {
                thresholds: {
                    event: 0.50,
                    grave: 0.20,
                    moderada: 0.35,
                    leve: 0.50
                },
                rules: {
                    episodeGapMs: 700,
                    maxEpisodeMs: 30000
                }
            },
            organizationId,
            isDefault: data?.isDefault || false,
            isActive: true
        }
    });
    
    return { id: lens.id, name: lens.name };
}

/**
 * Crea datos completos de prueba (organización, usuario, vehículo, sesión, lente)
 */
export async function createCompleteTestData(): Promise<{
    organizationId: string;
    userId: string;
    vehicleId: string;
    sessionId: string;
    lensId: string;
}> {
    const org = await createTestOrganization();
    const user = await createTestUser(org.id);
    const vehicle = await createTestVehicle(org.id);
    const session = await createTestSession(org.id, user.id, vehicle.id);
    const lens = await createTestLens(org.id);
    
    return {
        organizationId: org.id,
        userId: user.id,
        vehicleId: vehicle.id,
        sessionId: session.id,
        lensId: lens.id
    };
}
