/**
 * Script optimizado para recalcular SIF masivamente usando SQL directo
 * Mucho más rápido que procesar registro por registro
 */

import { PrismaClient } from '@prisma/client';

const { logger } = require('./utils/logger');
const prisma = new PrismaClient();

async function recalculateSIFFast() {
    logger.info('🚀 Recalculando SIF masivamente (método rápido)...\n');

    try {
        await prisma.$connect();
        logger.info('✅ Conectado a base de datos\n');

        // 1. Crear función SQL para calcular SIF
        logger.info('📝 Creando función SQL para cálculo de SIF...');
        await prisma.$executeRawUnsafe(`
            CREATE OR REPLACE FUNCTION calculate_sif(ay_val FLOAT, az_val FLOAT)
            RETURNS FLOAT AS $$
            DECLARE
                k1 FLOAT := 1.15;
                k4 FLOAT := 1.1;
                h FLOAT := 1.3;
                phi1F FLOAT;
                phi1critF FLOAT;
                sif_result FLOAT;
            BEGIN
                IF ABS(az_val) < 0.01 THEN
                    RETURN NULL;
                END IF;
                phi1F := ABS(ATAN(ay_val / az_val));
                phi1critF := ATAN((k4 / 2) / h);
                sif_result := 1 - k1 * (phi1F / phi1critF);
                RETURN GREATEST(0, LEAST(1, sif_result));
            END;
            $$ LANGUAGE plpgsql IMMUTABLE;
        `);
        logger.info('✅ Función creada\n');

        // 2. Contar mediciones a actualizar
        const countBefore = await prisma.$queryRaw<Array<{ count: bigint }>>`
            SELECT COUNT(*) as count
            FROM "StabilityMeasurement"
            WHERE sif IS NULL
                AND ay IS NOT NULL
                AND az IS NOT NULL
                AND ABS(az) > 0.01;
        `;
        const totalToUpdate = Number(countBefore[0]?.count || 0);
        logger.info(`📊 Mediciones a actualizar: ${totalToUpdate.toLocaleString()}\n`);

        if (totalToUpdate === 0) {
            logger.info('✅ Todas las mediciones ya tienen SIF calculado');
            return;
        }

        // 3. Actualizar masivamente
        logger.info('🔄 Actualizando mediciones (esto puede tomar varios minutos)...');
        const startTime = Date.now();
        
        const result = await prisma.$executeRawUnsafe(`
            UPDATE "StabilityMeasurement"
            SET sif = calculate_sif(ay, az)
            WHERE sif IS NULL
                AND ay IS NOT NULL
                AND az IS NOT NULL
                AND ABS(az) > 0.01;
        `);

        const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
        logger.info(`✅ Actualización completada en ${elapsed} segundos`);
        logger.info(`   Filas actualizadas: ${result}\n`);

        // 4. Mostrar estadísticas
        logger.info('📈 Estadísticas finales:');
        const stats = await prisma.$queryRaw<Array<{
            total_mediciones: bigint;
            con_sif: bigint;
            sif_min: number;
            sif_max: number;
            sif_promedio: number;
            sif_critico: bigint;
        }>>`
            SELECT 
                COUNT(*) as total_mediciones,
                COUNT(sif) as con_sif,
                MIN(sif) as sif_min,
                MAX(sif) as sif_max,
                AVG(sif) as sif_promedio,
                COUNT(CASE WHEN sif < 0.17 THEN 1 END) as sif_critico
            FROM "StabilityMeasurement"
            WHERE sif IS NOT NULL;
        `;

        if (stats.length > 0) {
            const s = stats[0];
            logger.info(`   Total con SIF: ${Number(s.con_sif).toLocaleString()}`);
            logger.info(`   Mínimo: ${s.sif_min?.toFixed(3)}`);
            logger.info(`   Máximo: ${s.sif_max?.toFixed(3)}`);
            logger.info(`   Promedio: ${s.sif_promedio?.toFixed(3)}`);
            logger.info(`   Críticos (SIF < 0.17): ${Number(s.sif_critico).toLocaleString()}`);
        }

        // 5. Verificar casos donde SI > SIF
        const siGreaterThanSIF = await prisma.$queryRaw<Array<{ count: bigint }>>`
            SELECT COUNT(*) as count
            FROM "StabilityMeasurement"
            WHERE sif IS NOT NULL
                AND si IS NOT NULL
                AND si > sif;
        `;
        logger.info(`   Casos SI > SIF (riesgo frontal prioritario): ${Number(siGreaterThanSIF[0]?.count || 0).toLocaleString()}\n`);

        logger.info('✅ Recálculo masivo completado exitosamente');

    } catch (error: any) {
        logger.error('❌ Error durante recálculo:', error.message);
        logger.error(error);
    } finally {
        await prisma.$disconnect();
        logger.info('\n✅ Desconectado de base de datos');
        process.exit(0);
    }
}

recalculateSIFFast().catch((err) => logger.error(err));
