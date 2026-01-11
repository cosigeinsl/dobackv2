#!/usr/bin/env node

/**
 * Script para verificar el rol de un usuario
 * Uso: node scripts/check-user-role.js <email>
 */

const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function checkUserRole(email) {
    if (!email) {
        console.error('❌ Error: Debes proporcionar un email como parámetro');
        console.log('Uso: node scripts/check-user-role.js usuario@email.com');
        process.exit(1);
    }

    try {
        console.log(`🔍 Buscando usuario: ${email}`);

        const user = await prisma.user.findUnique({
            where: { email: email },
            select: {
                id: true,
                email: true,
                name: true,
                role: true,
                status: true,
                organizationId: true
            }
        });

        if (!user) {
            console.error('❌ Usuario no encontrado');
            process.exit(1);
        }

        console.log('✅ Usuario encontrado:');
        console.log(`   ID: ${user.id}`);
        console.log(`   Email: ${user.email}`);
        console.log(`   Nombre: ${user.name}`);
        console.log(`   Rol: ${user.role}`);
        console.log(`   Estado: ${user.status}`);
        console.log(`   Organización: ${user.organizationId || 'N/A'}`);

        if (user.role === 'ADMIN') {
            console.log('\n🎉 El usuario tiene rol ADMIN - debería ver la opción de Reportes Automatizados');
        } else {
            console.log(`\n⚠️ El usuario tiene rol ${user.role} - no verá la opción de Reportes Automatizados`);
            console.log('   Para dar acceso, ejecuta:');
            console.log(`   UPDATE users SET role = 'ADMIN' WHERE email = '${email}';`);
        }

    } catch (error) {
        console.error('❌ Error consultando la base de datos:', error.message);
        process.exit(1);
    } finally {
        await prisma.$disconnect();
    }
}

// Obtener email desde argumentos de línea de comandos
const email = process.argv[2];
checkUserRole(email);