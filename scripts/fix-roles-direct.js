/**
 * Script directo para corregir roles usando ALTER TYPE
 */

const { Client } = require('pg');
const { logger } = require('./utils/logger');

// Configuración de conexión directa a PostgreSQL
const client = new Client({
    host: 'localhost',
    port: 5432,
    database: 'dobacksoft',
    user: 'postgres',
    password: 'cosigein',
});

async function fixRolesDirectly() {
    try {
        logger.info('🔧 Conectando a PostgreSQL...');
        await client.connect();

        logger.info('📊 Verificando estado actual de roles...');

        // Verificar usuarios con rol USER (usando CAST para evitar error de enum)
        try {
            const userCountResult = await client.query(`
                SELECT COUNT(*) as count FROM "User" WHERE role::text = 'USER'
            `);
            logger.info(`   Usuarios con rol 'USER': ${userCountResult.rows[0].count}`);
        } catch (error) {
            logger.info(`   No se pudo contar usuarios con rol 'USER': ${error.message}`);
        }

        // Verificar valores únicos de rol
        const rolesResult = await client.query(`
            SELECT role, COUNT(*) as count FROM "User" GROUP BY role ORDER BY role
        `);
        logger.info('   Distribución actual de roles:');
        rolesResult.rows.forEach(row => {
            logger.info(`     ${row.role}: ${row.count}`);
        });

        // Agregar 'USER' al enum si no existe
        try {
            await client.query(`
                ALTER TYPE "UserRole" ADD VALUE 'USER'
            `);
            logger.info('✅ Agregado valor USER al enum UserRole');
        } catch (error) {
            if (error.message.includes('already exists')) {
                logger.info('ℹ️ El valor USER ya existe en el enum');
            } else {
                throw error;
            }
        }

        // Ahora podemos actualizar los roles
        logger.info('🔄 Actualizando roles...');

        // Cambiar USER a VIEWER usando IDs específicos para evitar problemas de enum
        try {
            // Obtener IDs de usuarios con rol USER usando una consulta que funcione
            const userIdsResult = await client.query(`
                SELECT id FROM "User" WHERE role::text = 'USER'
            `);

            if (userIdsResult.rows.length > 0) {
                const userIds = userIdsResult.rows.map(row => row.id);
                const updateResult = await client.query(`
                    UPDATE "User" SET role = 'VIEWER' WHERE id = ANY($1)
                `, [userIds]);
                logger.info(`✅ Convertidos ${updateResult.rowCount} usuarios de USER a VIEWER`);
            } else {
                logger.info('ℹ️ No hay usuarios con rol USER para actualizar');
            }
        } catch (error) {
            logger.info(`⚠️ Error actualizando usuarios USER: ${error.message}`);
        }

        // Asignar ADMIN al primer usuario
        const adminResult = await client.query(`
            UPDATE "User"
            SET role = 'ADMIN'
            WHERE id = (
                SELECT id FROM "User"
                ORDER BY "createdAt" ASC
                LIMIT 1
            )
        `);
        logger.info(`👑 Asignado rol ADMIN al primer usuario`);

        // Verificar resultado final
        const finalRolesResult = await client.query(`
            SELECT role, COUNT(*) as count FROM "User" GROUP BY role ORDER BY role
        `);
        logger.info('\n📈 Distribución final de roles:');
        finalRolesResult.rows.forEach(row => {
            logger.info(`   ${row.role}: ${row.count}`);
        });

        logger.info('\n🎉 Corrección de roles completada exitosamente!');

    } catch (error) {
        logger.error('❌ Error:', error.message);
        process.exit(1);
    } finally {
        await client.end();
    }
}

fixRolesDirectly();