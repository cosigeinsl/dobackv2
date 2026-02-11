/**
 * Verifica que las organizaciones y usuarios del seed existen en BD
 */
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function verify() {
    const allOrgs = await prisma.organization.findMany({
        select: { id: true, name: true, apiKey: true, formacionHabilitada: true },
        orderBy: { name: 'asc' },
    });
    console.log('\n=== TODAS LAS ORGANIZACIONES ===');
    allOrgs.forEach((o) => console.log(`  ${o.name} | apiKey: ${o.apiKey} | formacion: ${o.formacionHabilitada}`));

    const targetEmails = [
        'admin@cmadrid.com',
        'manager@cmadrid.com',
        'admin@demo.com',
        'manager@demo.com',
        'admin@formacion.com',
        'manager@formacion.com',
    ];
    const users = await prisma.user.findMany({
        where: { email: { in: targetEmails } },
        select: { email: true, name: true, role: true, organizationId: true },
        orderBy: { email: 'asc' },
    });
    console.log('\n=== USUARIOS ESPERADOS ===');
    for (const u of users) {
        const org = allOrgs.find((o) => o.id === u.organizationId);
        console.log(`  ${u.email} | ${u.role} | Org: ${org?.name ?? u.organizationId}`);
    }
    const missing = targetEmails.filter((e) => !users.some((u) => u.email === e));
    if (missing.length > 0) {
        console.log('\n⚠️ Usuarios NO encontrados:', missing.join(', '));
    }
    console.log('\nTotal orgs:', allOrgs.length, '| Usuarios esperados:', users.length, '/ 6');
}

verify()
    .catch((e) => {
        console.error(e);
        process.exit(1);
    })
    .finally(() => prisma.$disconnect());
