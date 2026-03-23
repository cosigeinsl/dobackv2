/**
 * Diagnóstico: columna "existe" en TrainingUser
 * Ejecutar: npx ts-node scripts/diagnose-training-existe.ts
 *
 * Si los tests fallan con "The column 'existe' does not exist", este script
 * verifica el estado del schema Prisma y de la BD.
 */
import { PrismaClient } from '@prisma/client';
import { Pool } from 'pg';

const dbUrl = process.env.DATABASE_URL || process.env.TEST_DATABASE_URL || 'postgresql://postgres:cosigein@localhost:5432/dobacksoft';

async function main() {
    console.log('Diagnóstico columna existe en TrainingUser\n');
    console.log('DATABASE_URL:', dbUrl.replace(/:[^:@]+@/, ':****@'));

    const pool = new Pool({ connectionString: dbUrl });

    try {
        const cols = await pool.query(`
            SELECT column_name, data_type
            FROM information_schema.columns
            WHERE table_schema = 'public' AND table_name = 'TrainingUser'
            ORDER BY ordinal_position;
        `);

        console.log('\nColumnas en BD (TrainingUser):');
        cols.rows.forEach((r: { column_name: string; data_type: string }) => {
            console.log(`  - ${r.column_name}: ${r.data_type}`);
        });

        const tieneExiste = cols.rows.some((r: { column_name: string }) => r.column_name === 'existe');
        console.log(`\nColumna "existe": ${tieneExiste ? 'SÍ (no debería estar en schema)' : 'NO'}`);

        if (!tieneExiste) {
            console.log('\nLa BD no tiene "existe". Si Prisma la referencia, regenerar cliente:');
            console.log('  cd backend && npx prisma generate --schema=../prisma/schema.prisma');
        }

        const prisma = new PrismaClient();
        try {
            const org = await prisma.organization.findFirst();
            if (!org) {
                console.log('\nNo hay organización en la BD, saltando prueba Prisma create.');
            } else {
                const user = await prisma.trainingUser.create({
                    data: {
                        organizationId: org.id,
                        role: 'ALUMNO',
                        displayName: 'TestDiagnose',
                        identifier: `diag-${Date.now()}`,
                    },
                });
                console.log('\nPrisma create OK, id:', user.id);
                await prisma.trainingUser.delete({ where: { id: user.id } });
            }
        } catch (e: unknown) {
            console.log('\nPrisma create falló:', (e as Error).message);
        } finally {
            await prisma.$disconnect();
        }
    } finally {
        await pool.end();
    }
}

main().catch(console.error);
