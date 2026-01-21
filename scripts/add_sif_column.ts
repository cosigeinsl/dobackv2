/**
 * Script para añadir columna SIF a la tabla StabilityMeasurement
 */

import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function addSIFColumn() {
    console.log('🔄 Añadiendo columna SIF a StabilityMeasurement...\n');

    try {
        await prisma.$connect();
        console.log('✅ Conectado a base de datos\n');

        // Verificar si la columna ya existe
        const checkColumn = await prisma.$queryRaw<Array<{ exists: boolean }>>`
            SELECT EXISTS (
                SELECT 1 
                FROM information_schema.columns 
                WHERE table_name = 'StabilityMeasurement' 
                AND column_name = 'sif'
            ) as exists;
        `;

        if (checkColumn[0]?.exists) {
            console.log('ℹ️ La columna sif ya existe en StabilityMeasurement');
        } else {
            // Añadir la columna
            await prisma.$executeRaw`
                ALTER TABLE "StabilityMeasurement" 
                ADD COLUMN sif FLOAT NULL;
            `;

            await prisma.$executeRaw`
                COMMENT ON COLUMN "StabilityMeasurement".sif IS 'Índice de Estabilidad Frontal (SIF) - calculado: 1 - k1 * (phi1F / phi1critF). Rango: 0-1, donde 1 = estable, 0 = vuelco frontal inminente';
            `;

            console.log('✅ Columna sif añadida exitosamente');
        }

        // Verificar que se añadió correctamente
        const verify = await prisma.$queryRaw<Array<{ column_name: string; data_type: string }>>`
            SELECT column_name, data_type
            FROM information_schema.columns
            WHERE table_name = 'StabilityMeasurement' 
            AND column_name = 'sif';
        `;

        if (verify.length > 0) {
            console.log(`\n✅ Verificación: Columna ${verify[0].column_name} existe (tipo: ${verify[0].data_type})`);
        }

    } catch (error: any) {
        console.error('❌ Error:', error.message);
        console.error(error);
    } finally {
        await prisma.$disconnect();
        console.log('\n✅ Desconectado de base de datos');
        process.exit(0);
    }
}

addSIFColumn().catch(console.error);
