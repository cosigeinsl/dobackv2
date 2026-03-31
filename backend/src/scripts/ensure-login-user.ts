/**
 * Asegura que exista un usuario con el que hacer login (admin@demo.com / admin123).
 * Carga el mismo .env que el backend para usar la misma BD.
 * Ejecutar desde backend: cd backend && npx ts-node src/scripts/ensure-login-user.ts
 */
import * as path from 'path';
// Mismo orden que backend/src/config/env.ts: raíz del proyecto y luego backend
require('dotenv').config({ path: path.join(__dirname, '../../../.env') });
require('dotenv').config({ path: path.join(__dirname, '../../.env') });

import bcrypt from 'bcrypt';
import { PrismaClient } from '@prisma/client';
import { logger } from '../utils/logger';

const prisma = new PrismaClient();

const ADMIN_DEMO_EMAIL = 'admin@demo.com';
const ADMIN_DEMO_PASSWORD = process.env.DEV_ADMIN_PASSWORD ?? 'admin123';
const BCRYPT_ROUNDS = 10; // mismo que backend config.security.bcryptRounds
const DEMO_ORG_NAME = 'Demo';

async function main() {
    const passwordHash = await bcrypt.hash(ADMIN_DEMO_PASSWORD, BCRYPT_ROUNDS);

    let org = await prisma.organization.findFirst({
        where: { name: { equals: DEMO_ORG_NAME, mode: 'insensitive' } }
    });
    if (!org) {
        org = await prisma.organization.create({
            data: {
                name: DEMO_ORG_NAME,
                apiKey: `demo-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
                updatedAt: new Date()
            }
        });
        logger.info('Organización "%s" creada:', DEMO_ORG_NAME, org.id);
    }

    const existing = await prisma.user.findUnique({
        where: { email: ADMIN_DEMO_EMAIL }
    });

    if (existing) {
        await prisma.user.update({
            where: { id: existing.id },
            data: {
                password: passwordHash,
                organizationId: org.id,
                updatedAt: new Date()
            }
        });
        logger.info('Usuario %s actualizado (contraseña restablecida a admin123)', ADMIN_DEMO_EMAIL);
    } else {
        await prisma.user.create({
            data: {
                email: ADMIN_DEMO_EMAIL,
                name: 'Admin Demo',
                password: passwordHash,
                role: 'ADMIN',
                organizationId: org.id,
                updatedAt: new Date()
            }
        });
        logger.info('Usuario %s creado. Contraseña: admin123', ADMIN_DEMO_EMAIL);
    }
    logger.info('Puedes hacer login con: %s / admin123', ADMIN_DEMO_EMAIL);
}

main()
    .catch((e) => {
        logger.error(e);
        process.exit(1);
    })
    .finally(() => prisma.$disconnect());
