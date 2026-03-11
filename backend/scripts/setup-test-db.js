const { execSync } = require('child_process');
const path = require('path');
const { logger } = require('./utils/logger');

logger.info('🔧 Configurando base de datos de pruebas...');

try {
    // Verificar si PostgreSQL está ejecutándose
    execSync('pg_isready -h localhost -p 5432', { stdio: 'pipe' });
    logger.info('✅ PostgreSQL está ejecutándose');

    // Crear base de datos de pruebas si no existe
    try {
        execSync('createdb dobacksoft_test', { stdio: 'pipe' });
        logger.info('✅ Base de datos de pruebas creada');
    } catch (error) {
        if (error.message.includes('already exists')) {
            logger.info('ℹ️  Base de datos de pruebas ya existe');
        } else {
            throw error;
        }
    }

    // Ejecutar migraciones en la base de datos de pruebas
    logger.info('🔄 Ejecutando migraciones...');
    execSync('npx prisma migrate deploy --env-file env.test', { stdio: 'inherit' });
    
    logger.info('✅ Base de datos de pruebas configurada correctamente');
} catch (error) {
    logger.error('❌ Error configurando base de datos de pruebas:', error.message);
    logger.info('\n📋 Instrucciones para configurar manualmente:');
    logger.info('1. Asegúrate de que PostgreSQL esté ejecutándose');
    logger.info('2. Crea un usuario de prueba: CREATE USER test WITH PASSWORD \'test\';');
    logger.info('3. Crea la base de datos: CREATE DATABASE dobacksoft_test OWNER test;');
    logger.info('4. Ejecuta: npx prisma migrate deploy --env-file env.test');
    process.exit(1);
}