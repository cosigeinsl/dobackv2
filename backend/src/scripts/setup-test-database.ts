/**
 * ✅ PLASMA: Script de Setup de Base de Datos de Pruebas
 * 
 * Crea y configura la base de datos de pruebas para tests automatizados.
 * 
 * Ejecutar:
 * npx ts-node backend/src/scripts/setup-test-database.ts
 */

import { PrismaClient } from '@prisma/client';
import { createLogger } from '../utils/logger';
import * as bcrypt from 'bcrypt';

const logger = createLogger('SetupTestDatabase');

// Usar BD de pruebas
const testDatabaseUrl = process.env.DATABASE_URL || 'postgresql://postgres:cosigein@localhost:5432/dobacksoft_test';
const prisma = new PrismaClient({
    datasources: {
        db: {
            url: testDatabaseUrl
        }
    }
});

interface TestData {
    organizationId: string;
    userId: string;
    vehicleId: string;
    sessionId: string;
    lensId: string;
}

/**
 * Crea organización de prueba
 */
async function createTestOrganization(): Promise<string> {
    logger.info('Creando organización de prueba...');
    
    const org = await prisma.organization.upsert({
        where: { apiKey: 'test-org-api-key' },
        update: {},
        create: {
            name: 'Organización de Prueba PLASMA',
            apiKey: 'test-org-api-key'
        }
    });
    
    logger.info(`✅ Organización creada: ${org.id}`);
    return org.id;
}

/**
 * Crea usuario de prueba
 */
async function createTestUser(organizationId: string): Promise<string> {
    logger.info('Creando usuario de prueba...');
    
    const hashedPassword = await bcrypt.hash('test-password', 10);
    
    const user = await prisma.user.upsert({
        where: { email: 'test@plasma.test' },
        update: {},
        create: {
            email: 'test@plasma.test',
            password: hashedPassword,
            name: 'Usuario de Prueba PLASMA',
            role: 'ADMIN',
            organizationId
        }
    });
    
    logger.info(`✅ Usuario creado: ${user.id}`);
    return user.id;
}

/**
 * Crea vehículo de prueba
 */
async function createTestVehicle(organizationId: string): Promise<string> {
    logger.info('Creando vehículo de prueba...');
    
    const vehicle = await prisma.vehicle.upsert({
        where: {
            organizationId_identifier: {
                organizationId,
                identifier: 'TEST-VEHICLE-001'
            }
        },
        update: {},
        create: {
            identifier: 'TEST-VEHICLE-001',
            name: 'Vehículo de Prueba PLASMA',
            type: 'EMERGENCY',
            organizationId
        }
    });
    
    logger.info(`✅ Vehículo creado: ${vehicle.id}`);
    return vehicle.id;
}

/**
 * Crea sesión de prueba
 */
async function createTestSession(
    organizationId: string,
    userId: string,
    vehicleId: string
): Promise<string> {
    logger.info('Creando sesión de prueba...');
    
    const now = new Date();
    const startTime = new Date(now.getTime() - 3600000); // 1 hora atrás
    const endTime = now;
    
    const session = await prisma.session.create({
        data: {
            vehicleId,
            userId,
            organizationId,
            startTime,
            endTime,
            sequence: 1,
            sessionNumber: 1,
            status: 'ACTIVE',
            type: 'ROUTINE',
            source: 'TEST'
        }
    });
    
    logger.info(`✅ Sesión creada: ${session.id}`);
    return session.id;
}

/**
 * Crea lente de prueba
 */
async function createTestLens(organizationId?: string): Promise<string> {
    logger.info('Creando lente de prueba...');
    
    const { createLens } = await import('../services/LensService');
    
    const lens = await createLens({
        name: 'TEST_LENS',
        version: '1.0',
        description: 'Lente de prueba para tests automatizados',
        config: {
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
        isDefault: false
    });
    
    logger.info(`✅ Lente creado: ${lens.id}`);
    return lens.id;
}

/**
 * Limpia datos de prueba anteriores
 */
async function cleanTestData(): Promise<void> {
    logger.info('Limpiando datos de prueba anteriores...');
    
    try {
        // Eliminar en orden de dependencias
        await prisma.auditLog.deleteMany({
            where: {
                OR: [
                    { who: 'TEST_USER' },
                    { what: { path: ['sessionId'], string_contains: 'test' } }
                ]
            }
        });
        
        await prisma.evidence.deleteMany({
            where: {
                Session: {
                    source: 'TEST'
                }
            }
        });
        
        await prisma.stability_events.deleteMany({
            where: {
                Session: {
                    source: 'TEST'
                }
            }
        });
        
        await prisma.session.deleteMany({
            where: { source: 'TEST' }
        });
        
        await prisma.vehicle.deleteMany({
            where: { identifier: 'TEST-VEHICLE-001' }
        });
        
        await prisma.user.deleteMany({
            where: { email: 'test@plasma.test' }
        });
        
        await prisma.organization.deleteMany({
            where: { apiKey: 'test-org-api-key' }
        });
        
        await prisma.lens.deleteMany({
            where: { name: 'TEST_LENS' }
        });
        
        logger.info('✅ Datos de prueba limpiados');
    } catch (error: unknown) {
        const message = error instanceof Error ? error.message : String(error);
        logger.warn(`⚠️ Error limpiando datos (puede que no existan): ${message}`);
    }
}

/**
 * Función principal
 */
async function main() {
    try {
        logger.info('🔧 Iniciando setup de base de datos de pruebas...');
        
        // 1. Limpiar datos anteriores
        await cleanTestData();
        
        // 2. Crear datos de prueba
        const organizationId = await createTestOrganization();
        const userId = await createTestUser(organizationId);
        const vehicleId = await createTestVehicle(organizationId);
        const sessionId = await createTestSession(organizationId, userId, vehicleId);
        const lensId = await createTestLens(organizationId);
        
        logger.info('');
        logger.info('✅ Setup de base de datos de pruebas completado');
        logger.info('');
        logger.info('Datos creados:');
        logger.info(`  - Organización: ${organizationId}`);
        logger.info(`  - Usuario: ${userId}`);
        logger.info(`  - Vehículo: ${vehicleId}`);
        logger.info(`  - Sesión: ${sessionId}`);
        logger.info(`  - Lente: ${lensId}`);
        logger.info('');
        logger.info('Credenciales de prueba:');
        logger.info('  Email: test@plasma.test');
        logger.info('  Password: test-password');
        
        return {
            organizationId,
            userId,
            vehicleId,
            sessionId,
            lensId
        };
        
    } catch (error: unknown) {
        const message = error instanceof Error ? error.message : String(error);
        const stack = error instanceof Error ? error.stack : undefined;
        logger.error(`❌ Error en setup de BD de pruebas: ${message}`, {
            error: stack
        });
        process.exit(1);
    } finally {
        await prisma.$disconnect();
    }
}

// Ejecutar si se llama directamente
if (require.main === module) {
    main();
}

export { main as setupTestDatabase, cleanTestData, createTestOrganization, createTestUser, createTestVehicle, createTestSession, createTestLens };
