/**
 * Script de Recálculo: SIF para Mediciones Existentes
 * 
 * Recalcula SIF para todas las mediciones que no lo tienen,
 * usando los valores de ay y az almacenados.
 * 
 * Uso: npx ts-node scripts/recalculate_sif_for_existing_measurements.ts
 */

import { PrismaClient } from '@prisma/client';

const { logger } = require('./utils/logger');
const prisma = new PrismaClient();

// Función de cálculo de SIF (copiada para evitar problemas de importación)
function calculateSIF(params: { ay: number; az: number; k1?: number; k4?: number; h?: number }) {
    const { ay, az, k1 = 1.15, k4 = 1.1, h = 1.3 } = params;
    if (Math.abs(az) < 0.01) return null;
    const phi1F = Math.abs(Math.atan(ay / az));
    const phi1FDegrees = (phi1F * 180) / Math.PI;
    const phi1critF = Math.atan((k4 / 2) / h);
    const phi1critFDegrees = (phi1critF * 180) / Math.PI;
    const sif = 1 - k1 * (phi1F / phi1critF);
    const sifClamped = Math.max(0, Math.min(1, sif));
    return { sif: sifClamped, phi1F, phi1FDegrees, phi1critF, phi1critFDegrees };
}

// Parámetros por defecto del firmware
const DEFAULT_K1 = 1.15;
const DEFAULT_K4 = 1.1;  // metros (1100mm)
const DEFAULT_H = 1.3;   // metros (1300mm)

async function recalculateSIF() {
    logger.info('🔄 Recalculando SIF para mediciones existentes...\n');

    try {
        await prisma.$connect();
        logger.info('✅ Conectado a base de datos\n');

        // 1. Contar mediciones sin SIF
        const withoutSIF = await prisma.$queryRaw<Array<{ count: bigint }>>`
            SELECT COUNT(*) as count
            FROM "StabilityMeasurement"
            WHERE sif IS NULL
                AND ay IS NOT NULL
                AND az IS NOT NULL
                AND ABS(az) > 0.01;
        `;

        const totalToProcess = Number(withoutSIF[0]?.count || 0);
        logger.info(`📊 Mediciones a procesar: ${totalToProcess.toLocaleString()}\n`);

        if (totalToProcess === 0) {
            logger.info('✅ Todas las mediciones ya tienen SIF calculado');
            return;
        }

        // 2. Procesar en lotes para evitar sobrecarga
        const BATCH_SIZE = 1000;
        let processed = 0;
        let updated = 0;
        let errors = 0;

        logger.info(`🔄 Procesando en lotes de ${BATCH_SIZE}...\n`);

        let offset = 0;
        while (offset < totalToProcess) {
            // Obtener lote de mediciones
            const batch = await prisma.$queryRaw<Array<{
                id: string;
                ay: number;
                az: number;
            }>>`
                SELECT id, ay, az
                FROM "StabilityMeasurement"
                WHERE sif IS NULL
                    AND ay IS NOT NULL
                    AND az IS NOT NULL
                    AND ABS(az) > 0.01
                ORDER BY timestamp ASC
                LIMIT ${BATCH_SIZE}
                OFFSET ${offset};
            `;

            if (batch.length === 0) {
                break;
            }

            // Calcular SIF para cada medición del lote
            const updates: Array<{ id: string; sif: number }> = [];

            for (const measurement of batch) {
                try {
                    const sifResult = calculateSIF({
                        ay: measurement.ay,
                        az: measurement.az,
                        k1: DEFAULT_K1,
                        k4: DEFAULT_K4,
                        h: DEFAULT_H
                    });

                    if (sifResult) {
                        updates.push({
                            id: measurement.id,
                            sif: sifResult.sif
                        });
                    }
                } catch (error) {
                    errors++;
                }
            }

            // Actualizar en lote usando CASE WHEN (más eficiente)
            if (updates.length > 0) {
                // Construir query con CASE WHEN para actualización masiva
                const caseWhen = updates
                    .map((u, idx) => `WHEN '${u.id}' THEN ${u.sif}`)
                    .join(' ');
                
                const ids = updates.map(u => `'${u.id}'`).join(',');

                await prisma.$executeRawUnsafe(`
                    UPDATE "StabilityMeasurement"
                    SET sif = CASE id
                        ${caseWhen}
                    END
                    WHERE id IN (${ids})
                `);

                updated += updates.length;
            }

            processed += batch.length;
            offset += BATCH_SIZE;

            // Mostrar progreso cada 10 lotes
            if (processed % (BATCH_SIZE * 10) === 0 || processed >= totalToProcess) {
                const progress = ((processed / totalToProcess) * 100).toFixed(1);
                logger.info(`   Progreso: ${processed.toLocaleString()} / ${totalToProcess.toLocaleString()} (${progress}%) - Actualizados: ${updated.toLocaleString()}`);
            }
        }

        logger.info('\n📊 Resumen del recálculo:');
        logger.info(`   Total procesadas: ${processed.toLocaleString()}`);
        logger.info(`   Actualizadas con SIF: ${updated.toLocaleString()}`);
        logger.info(`   Errores: ${errors}`);

        // 3. Verificar resultados
        const finalCount = await prisma.$queryRaw<Array<{ count: bigint }>>`
            SELECT COUNT(*) as count
            FROM "StabilityMeasurement"
            WHERE sif IS NOT NULL;
        `;

        const finalWithSIF = Number(finalCount[0]?.count || 0);
        logger.info(`\n✅ Total de mediciones con SIF: ${finalWithSIF.toLocaleString()}`);

        // 4. Estadísticas de SIF calculado
        const sifStats = await prisma.$queryRaw<Array<{
            min: number;
            max: number;
            avg: number;
            count: bigint;
        }>>`
            SELECT 
                MIN(sif) as min,
                MAX(sif) as max,
                AVG(sif) as avg,
                COUNT(*) as count
            FROM "StabilityMeasurement"
            WHERE sif IS NOT NULL;
        `;

        if (sifStats.length > 0 && sifStats[0].count > 0) {
            const stats = sifStats[0];
            logger.info('\n📈 Estadísticas de SIF:');
            logger.info(`   Mínimo: ${stats.min?.toFixed(3)}`);
            logger.info(`   Máximo: ${stats.max?.toFixed(3)}`);
            logger.info(`   Promedio: ${stats.avg?.toFixed(3)}`);
        }

        // 5. Verificar casos críticos
        const criticalCases = await prisma.$queryRaw<Array<{ count: bigint }>>`
            SELECT COUNT(*) as count
            FROM "StabilityMeasurement"
            WHERE sif IS NOT NULL
                AND sif < 0.17;
        `;

        logger.info(`\n🚨 Mediciones con SIF < 0.17 (crítico): ${Number(criticalCases[0]?.count || 0).toLocaleString()}`);

        // 6. Verificar casos donde SI > SIF (riesgo frontal prioritario)
        const siGreaterThanSIF = await prisma.$queryRaw<Array<{ count: bigint }>>`
            SELECT COUNT(*) as count
            FROM "StabilityMeasurement"
            WHERE sif IS NOT NULL
                AND si IS NOT NULL
                AND si > sif;
        `;

        logger.info(`   Mediciones donde SI > SIF (riesgo frontal prioritario): ${Number(siGreaterThanSIF[0]?.count || 0).toLocaleString()}`);

        logger.info('\n✅ Recálculo completado exitosamente');

    } catch (error: any) {
        logger.error('❌ Error durante recálculo:', error.message);
        logger.error(error);
    } finally {
        await prisma.$disconnect();
        logger.info('\n✅ Desconectado de base de datos');
        process.exit(0);
    }
}

// Ejecutar
recalculateSIF().catch((err) => logger.error(err));
