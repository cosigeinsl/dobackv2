/**
 * Script para corregir roles de usuarios existentes
 *
 * Cambia todos los usuarios con rol 'USER' a 'VIEWER'
 * y asigna rol 'ADMIN' al primer usuario encontrado (para testing)
 */

const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();

async function fixUserRoles() {
    try {
        console.log('🔧 Iniciando corrección de roles de usuario...');

        // 1. Cambiar todos los usuarios con rol 'USER' a 'VIEWER'
        const usersWithUserRole = await prisma.user.findMany({
            where: { role: 'USER' }
        });

        console.log(`📊 Encontrados ${usersWithUserRole.length} usuarios con rol 'USER'`);

        if (usersWithUserRole.length > 0) {
            const updateResult = await prisma.user.updateMany({
                where: { role: 'USER' },
                data: { role: 'VIEWER' }
            });

            console.log(`✅ Actualizados ${updateResult.count} usuarios de 'USER' a 'VIEWER'`);
        }

        // 2. Asignar rol ADMIN al primer usuario (para testing)
        const firstUser = await prisma.user.findFirst({
            orderBy: { createdAt: 'asc' }
        });

        if (firstUser) {
            await prisma.user.update({
                where: { id: firstUser.id },
                data: { role: 'ADMIN' }
            });

            console.log(`👑 Asignado rol ADMIN al usuario: ${firstUser.email}`);
        }

        // 3. Mostrar resumen de roles
        const roleSummary = await prisma.user.groupBy({
            by: ['role'],
            _count: {
                role: true
            }
        });

        console.log('\n📈 Resumen de roles después de la corrección:');
        roleSummary.forEach(summary => {
            console.log(`   ${summary.role}: ${summary._count.role} usuarios`);
        });

        console.log('\n🎉 Corrección de roles completada exitosamente');

    } catch (error) {
        console.error('❌ Error durante la corrección de roles:', error);
        process.exit(1);
    } finally {
        await prisma.$disconnect();
    }
}

// Ejecutar el script
fixUserRoles();