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
        // eslint-disable-next-line no-console -- script CLI
        console.log('Usuario "comercial" ya existe:', existing.id);
        return;
    }

    let organizationId: string;
    const firstOrg = await prisma.organization.findFirst({
        orderBy: { id: 'asc' }
    });

    if (firstOrg) {
        organizationId = firstOrg.id;
        // eslint-disable-next-line no-console -- script CLI
        console.log('Usando organización existente:', firstOrg.name, firstOrg.id);
    } else {
        const org = await prisma.organization.create({
            data: {
                name: 'Equipo Comercial',
                apiKey: 'comercial-' + Date.now(),
                updatedAt: new Date()
            }
        });
        organizationId = org.id;
        // eslint-disable-next-line no-console -- script CLI
        console.log('Organización creada:', org.name, org.id);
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

    // eslint-disable-next-line no-console -- script CLI
    console.log('Usuario comercial creado:', {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
        organizationId: user.organizationId
    });
    // eslint-disable-next-line no-console -- script CLI
    console.log('Credenciales: email = comercial@dobacksoft.com, contraseña = comercial');
}

main()
    .catch((e) => {
        // eslint-disable-next-line no-console -- script CLI
        console.error('Error creando usuario comercial:', e);
        process.exit(1);
    })
    .finally(async () => {
        await prisma.$disconnect();
    });
