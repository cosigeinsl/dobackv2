import { PrismaClient } from '@prisma/client';
import { logger } from '../../utils/logger';

export async function createInitialMigrations(prisma: PrismaClient) {
    try {
        // Crear organización por defecto
        const defaultOrg = await prisma.organization.create({
            data: {
                name: 'Default Organization',
                apiKey: `default-${Date.now()}`,
                updatedAt: new Date()
            }
        });

        // Crear usuario administrador
        await prisma.user.create({
            data: {
                email: 'admin@example.com',
                name: 'Admin User',
                password: '$2b$10$K7L1OJ45/4Y2nIvhRVpCe.FSmhDdWoXehVzJptJ/op0lSsvqNu9Uu', // 'admin123'
                role: 'ADMIN',
                Organization: { connect: { id: defaultOrg.id } },
                updatedAt: new Date()
            }
        });

        // Crear vehículo de prueba
        await prisma.vehicle.create({
            data: {
                name: 'Test Vehicle',
                model: 'Test Model',
                licensePlate: 'TEST-001',
                identifier: 'TEST-001',
                type: 'OTHER',
                status: 'ACTIVE',
                Organization: { connect: { id: defaultOrg.id } },
                updatedAt: new Date()
            }
        });

        logger.info('Initial migrations completed successfully');
    } catch (error) {
        logger.error('Error running initial migrations', { error });
        throw error;
    }
}
