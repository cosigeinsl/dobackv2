/**
 * Script para regenerar Prisma Client y verificar sincronización
 */

import { execSync } from 'child_process';
import { existsSync } from 'fs';
import { join } from 'path';
import { logger } from '../utils/logger';

logger.info('🔧 Regenerando Prisma Client...\n');

try {
    // Verificar que el schema existe
    const schemaPath = join(__dirname, '../../prisma/schema.prisma');
    if (!existsSync(schemaPath)) {
        logger.error('❌ No se encontró el schema de Prisma en:', schemaPath);
        process.exit(1);
    }

    logger.info('✅ Schema encontrado:', schemaPath);

    // Regenerar Prisma Client
    logger.info('\n🔄 Regenerando Prisma Client...');
    execSync('npx prisma generate', {
        cwd: join(__dirname, '../..'),
        stdio: 'inherit'
    });

    logger.info('\n✅ Prisma Client regenerado exitosamente');
    logger.info('\n📋 Próximos pasos:');
    logger.info('   1. Reiniciar el backend');
    logger.info('   2. Verificar que los errores de "existe" desaparecen');
    logger.info('   3. Verificar que los errores de "undefined findMany" desaparecen');

} catch (error: unknown) {
    logger.error('\n❌ Error al regenerar Prisma Client:', error instanceof Error ? error.message : String(error));
    process.exit(1);
}
