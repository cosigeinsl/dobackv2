/**
 * Aplica migraciones a la base de datos de test antes de ejecutar integration tests.
 *
 * ¿Por qué la BD de test?
 * - Los integration tests (jest.setup.ts) usan DATABASE_URL = dobacksoft (distinta a la BD de desarrollo,
 *   típicamente dobacksoft_prod_1 en .env).
 * - La BD de test no recibe automáticamente las migraciones: `prisma migrate dev` suele ejecutarse
 *   contra la BD de desarrollo, no contra dobacksoft.
 * - Sin migraciones aplicadas, los tests fallan con errores como "column X does not exist".
 * - Este script asegura que dobacksoft tenga el schema actualizado antes de lanzar los tests.
 *
 * Se ejecuta automáticamente vía pretest:training antes de test:training.
 */
const { execSync } = require('child_process');
const path = require('path');

const testDbUrl = process.env.TEST_DATABASE_URL
    || process.env.DATABASE_URL
    || 'postgresql://postgres:cosigein@localhost:5432/dobacksoft?schema=public';

process.env.DATABASE_URL = testDbUrl;

const schemaPath = path.resolve(__dirname, '../../prisma/schema.prisma');

try {
    const schemaArg = path.resolve(schemaPath);
    execSync(`npx prisma migrate deploy --schema="${schemaArg}"`, {
        stdio: 'inherit',
        env: { ...process.env, DATABASE_URL: testDbUrl },
        cwd: path.join(__dirname, '..'),
        shell: true,
    });
    console.log('✅ Migraciones aplicadas a BD de test');
} catch (err) {
    console.error('❌ Error aplicando migraciones:', err.message);
    process.exit(1);
}
