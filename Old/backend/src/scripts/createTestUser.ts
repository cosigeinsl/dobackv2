import bcrypt from 'bcrypt';
import { prisma } from '../lib/prisma';
import { logger } from '../utils/logger';

if (!process.env.SEED_PASSWORD) {
    console.error('ERROR: SEED_PASSWORD env var required');
    process.exit(1);
}

async function createTestUser() {
    try {
        // Primero crear una organización de prueba
        const organization = await prisma.organization.create({
            data: {
                name: 'Test Organization',
                apiKey: 'test-api-key-' + Date.now(),
                updatedAt: new Date()
            }
        });

        // Crear el usuario de prueba
        const hashedPassword = await bcrypt.hash(process.env.SEED_PASSWORD as string, 10);
        const user = await prisma.user.create({
            data: {
                email: 'admin@DobackSoft.com',
                name: 'Admin User',
                password: hashedPassword,
                role: 'ADMIN',
                status: 'ACTIVE',
                updatedAt: new Date(),
                Organization: {
                    connect: { id: organization.id }
                }
            }
        });

        logger.info('Usuario de prueba creado', {
            id: user.id,
            email: user.email,
            role: user.role,
            organizationId: user.organizationId
        });

        await prisma.$disconnect();
    } catch (error) {
        logger.error('Error creando usuario de prueba:', error);
        await prisma.$disconnect();
        process.exit(1);
    }
}

createTestUser();
