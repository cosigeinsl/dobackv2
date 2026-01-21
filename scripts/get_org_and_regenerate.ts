/**
 * Script helper: Obtiene organizationId y regenera eventos
 */

import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
    try {
        await prisma.$connect();
        
        // Obtener primera organización
        const org = await prisma.organization.findFirst({
            select: { id: true }
        });

        if (!org) {
            console.error('❌ No se encontró organización');
            process.exit(1);
        }

        console.log(org.id);
        
    } catch (error) {
        console.error('Error:', error);
        process.exit(1);
    } finally {
        await prisma.$disconnect();
    }
}

main();
