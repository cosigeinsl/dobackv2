/**
 * Crea el usuario "comercial" con contraseña "comercial" y rol MANAGER.
 * Si ya existe un usuario con ese email, no hace nada.
 *
 * Ejecutar desde la raíz del backend:
 * npx ts-node src/scripts/createUserComercial.ts
 * o: npx tsx src/scripts/createUserComercial.ts
 */

import { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { logger } from '../utils/logger';

const prisma = new PrismaClient();

const COMERCIAL_EMAIL = 'comercial@dobacksoft.com';
const COMERCIAL_NAME = 'comercial';
const COMERCIAL_PASSWORD = 'comercial';
const COMERCIAL_ROLE = 'MANAGER' as const;

async function main() {
    const existing = await prisma.user.findUnique({
        where: { email: COMERCIAL_EMAIL }
    });

    if (existing) {
        logger.info('Usuario "comercial" ya existe', { id: existing.id });
        return;
    }

    let organizationId: string;
    const firstOrg = await prisma.organization.findFirst({
        orderBy: { id: 'asc' }
    });

    if (firstOrg) {
        organizationId = firstOrg.id;
        logger.info('Usando organización existente:', firstOrg.name, firstOrg.id);
    } else {
        const org = await prisma.organization.create({
            data: {
                name: 'Equipo Comercial',
                apiKey: 'comercial-' + Date.now(),
                updatedAt: new Date()
            }
        });
        organizationId = org.id;
        logger.info('Organización creada:', org.name, org.id);
    }

    const hashedPassword = await bcrypt.hash(COMERCIAL_PASSWORD, 10);
    const user = await prisma.user.create({
        data: {
            email: COMERCIAL_EMAIL,
            name: COMERCIAL_NAME,
            password: hashedPassword,
            role: COMERCIAL_ROLE,
            status: 'ACTIVE',
            Organization: { connect: { id: organizationId } },
            updatedAt: new Date()
        }
    });

    logger.info('Usuario comercial creado:', {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
        organizationId: user.organizationId
    });
    logger.info('Credenciales: email = comercial@dobacksoft.com, contraseña = comercial');
}

main()
    .catch((e) => {
        logger.error('Error creando usuario comercial:', e);
        process.exit(1);
    })
    .finally(async () => {
        await prisma.$disconnect();
    });
