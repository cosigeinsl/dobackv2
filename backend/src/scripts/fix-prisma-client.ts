/**
 * Script para regenerar Prisma Client y verificar sincronización
 */

import { execSync } from 'child_process';
import { existsSync } from 'fs';
import { join } from 'path';

console.log('🔧 Regenerando Prisma Client...\n');

try {
    // Verificar que el schema existe
    const schemaPath = join(__dirname, '../../prisma/schema.prisma');
    if (!existsSync(schemaPath)) {
        console.error('❌ No se encontró el schema de Prisma en:', schemaPath);
        process.exit(1);
    }

    console.log('✅ Schema encontrado:', schemaPath);

    // Regenerar Prisma Client
    console.log('\n🔄 Regenerando Prisma Client...');
    execSync('npx prisma generate', {
        cwd: join(__dirname, '../..'),
        stdio: 'inherit'
    });

    console.log('\n✅ Prisma Client regenerado exitosamente');
    console.log('\n📋 Próximos pasos:');
    console.log('   1. Reiniciar el backend');
    console.log('   2. Verificar que los errores de "existe" desaparecen');
    console.log('   3. Verificar que los errores de "undefined findMany" desaparecen');

} catch (error: any) {
    console.error('\n❌ Error al regenerar Prisma Client:', error.message);
    process.exit(1);
}
