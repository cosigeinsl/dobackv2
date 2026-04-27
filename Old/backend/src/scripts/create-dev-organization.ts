/**
 * Crea la organización "DEV" totalmente separada, con un único vehículo DEV001.
 * Ejecutar desde backend: npx ts-node src/scripts/create-dev-organization.ts
 *
 * Credenciales: admin@dev.com / admin123
 */

import { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { logger } from '../utils/logger';

const prisma = new PrismaClient();

const DEV_ORG_NAME = 'DEV';
const DEV_ADMIN_EMAIL = 'admin@dev.com';
const DEV_ADMIN_NAME = 'Admin DEV';
const DEV_VEHICLE_IDENTIFIER = 'DEV001';

// Validar variables de entorno requeridas (M-002 fix)
const DEV_ORG_API_KEY = process.env.DEV_ORG_API_KEY as string;
const DEV_ADMIN_PASSWORD = process.env.DEV_ADMIN_PASSWORD as string;

if (!DEV_ORG_API_KEY) {
    throw new Error('DEV_ORG_API_KEY environment variable is required');
}
if (!DEV_ADMIN_PASSWORD) {
    throw new Error('DEV_ADMIN_PASSWORD environment variable is required');
}

async function main() {
    const existingOrg = await prisma.organization.findFirst({
        where: { apiKey: DEV_ORG_API_KEY }
    });

    if (existingOrg) {
        logger.info('La organización DEV ya existe:', existingOrg.id);
        const vehicle = await prisma.vehicle.findFirst({
            where: { identifier: DEV_VEHICLE_IDENTIFIER, organizationId: existingOrg.id }
        });
        logger.info('Vehículo DEV001:', vehicle ? 'ya existe' : 'no encontrado');
        logger.info('Credenciales: admin@dev.com / admin123');
        return;
    }

    const organization = await prisma.organization.create({
        data: {
            name: DEV_ORG_NAME,
            apiKey: DEV_ORG_API_KEY,
            formacionHabilitada: false,
            updatedAt: new Date()
        }
    });
    logger.info('Organización DEV creada:', organization.id);

    const password = await bcrypt.hash(DEV_ADMIN_PASSWORD, 10);
    await prisma.user.create({
        data: {
            email: DEV_ADMIN_EMAIL,
            name: DEV_ADMIN_NAME,
            password,
            role: 'ADMIN',
            organizationId: organization.id,
            status: 'ACTIVE',
            updatedAt: new Date()
        }
    });
    logger.info('Usuario admin creado:', DEV_ADMIN_EMAIL);

    await prisma.vehicle.create({
        data: {
            name: 'DEV001',
            identifier: DEV_VEHICLE_IDENTIFIER,
            model: 'Doback',
            licensePlate: 'DEV001',
            type: 'TRUCK',
            status: 'ACTIVE',
            organizationId: organization.id,
            parkId: null,
            updatedAt: new Date()
        }
    });
    logger.info('Vehículo DEV001 creado');

    logger.info('\n--- Organización DEV lista ---');
    logger.info('Login: admin@dev.com / admin123');
    logger.info('Vehículo único: DEV001');
}

main()
    .catch((e) => {
        logger.error('Error creando organización DEV:', e);
        process.exit(1);
    })
    .finally(async () => {
        await prisma.$disconnect();
    });
