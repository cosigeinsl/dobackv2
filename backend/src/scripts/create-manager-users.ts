/**
 * Crea o actualiza los usuarios MANAGER: cmadrid@dobacksoft.com y cosigein@dobacksoft.com
 * con contraseña "password123". Asigna la organización CMadrid.
 *
 * Ejecutar desde backend: npx ts-node src/scripts/create-manager-users.ts
 * o: npx tsx src/scripts/create-manager-users.ts
 */

import { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcrypt';

const prisma = new PrismaClient();

const MANAGER_USERS = [
    { email: 'cmadrid@dobacksoft.com', name: 'C. Madrid' },
    { email: 'cosigein@dobacksoft.com', name: 'Cosigein' }
] as const;
const PASSWORD = 'password123';
const ROLE = 'MANAGER' as const;
const ORG_NAME_CMADRID = 'CMadrid';

async function main() {
    let organizationId: string | null = null;
    const cmadridOrg = await prisma.organization.findFirst({
        where: {
            OR: [
                { name: { contains: ORG_NAME_CMADRID, mode: 'insensitive' } },
                { name: { contains: 'Bomberos Madrid', mode: 'insensitive' } }
            ]
        },
        orderBy: { id: 'asc' }
    });

    if (cmadridOrg) {
        organizationId = cmadridOrg.id;
        // eslint-disable-next-line no-console -- script CLI
        console.log('Usando organización CMadrid:', cmadridOrg.name, cmadridOrg.id);
    } else {
        const org = await prisma.organization.create({
            data: {
                name: ORG_NAME_CMADRID,
                apiKey: 'org-cmadrid-' + Date.now() + '-' + Math.random().toString(36).slice(2, 9),
                updatedAt: new Date()
            }
        });
        organizationId = org.id;
        // eslint-disable-next-line no-console -- script CLI
        console.log('Organización CMadrid creada:', org.name, org.id);
    }

    const hashedPassword = await bcrypt.hash(PASSWORD, 10);

    for (const { email, name } of MANAGER_USERS) {
        const user = await prisma.user.upsert({
            where: { email },
            update: {
                name,
                password: hashedPassword,
                role: ROLE,
                status: 'ACTIVE',
                ...(organizationId && { organizationId }),
                updatedAt: new Date()
            },
            create: {
                email,
                name,
                password: hashedPassword,
                role: ROLE,
                status: 'ACTIVE',
                ...(organizationId && { Organization: { connect: { id: organizationId } } }),
                updatedAt: new Date()
            }
        });
        // eslint-disable-next-line no-console -- script CLI
        console.log('Usuario MANAGER listo:', user.email, '(org:', user.organizationId ?? '—', ')');
    }

    // eslint-disable-next-line no-console -- script CLI
    console.log('\nCredenciales:');
    for (const { email } of MANAGER_USERS) {
        // eslint-disable-next-line no-console -- script CLI
        console.log('  ', email, '→ password123');
    }
}

main()
    .catch((e) => {
        // eslint-disable-next-line no-console -- script CLI
        console.error('Error:', e);
        process.exit(1);
    })
    .finally(async () => {
        await prisma.$disconnect();
    });
