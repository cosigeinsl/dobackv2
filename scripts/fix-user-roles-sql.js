/**
 * Script para corregir roles de usuarios usando SQL directo
 * Evita problemas con el enum de Prisma
 */

const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();

async function fixUserRolesWithSQL() {
    try {
        console.log('🔧 Iniciando corrección de roles usando SQL directo...');

        // 1. Actualizar usuarios con rol 'USER' a 'VIEWER' usando SQL directo
        const updateUserResult = await prisma.$executeRaw`
            UPDATE "User" SET role = 'VIEWER' WHERE role = 'USER'
        `;

        console.log(`✅ Actualizados ${updateUserResult} usuarios de 'USER' a 'VIEWER'`);

        // 2. Asignar rol ADMIN al primer usuario creado (para testing)
        const adminResult = await prisma.$executeRaw`
            UPDATE "User"
            SET role = 'ADMIN'
            WHERE id = (
                SELECT id FROM "User"
                ORDER BY "createdAt" ASC
                LIMIT 1
            )
        `;

        console.log(`👑 Asignado rol ADMIN al primer usuario registrado`);

        // 3. Mostrar resumen usando SQL
        const roleSummary = await prisma.$queryRaw`
            SELECT role, COUNT(*) as count
            FROM "User"
            GROUP BY role
            ORDER BY role
        `;

        console.log('\n📈 Resumen de roles después de la corrección:');
        roleSummary.forEach(row => {
            console.log(`   ${row.role}: ${row.count} usuarios`);
        });

        console.log('\n🎉 Corrección de roles completada exitosamente');

    } catch (error) {
        console.error('❌ Error durante la corrección de roles:', error);
        console.error('Detalle del error:', error.message);
        process.exit(1);
    } finally {
        await prisma.$disconnect();
    }
}

// Ejecutar el script
fixUserRolesWithSQL();