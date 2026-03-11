/**
 * Script de Verificación: Unidades en Migración 009
 * 
 * Verifica en qué unidades están almacenados los valores de ax/ay en details JSON
 * para corregir la migración 009 que usa umbrales incorrectos.
 * 
 * Uso: npx ts-node scripts/verify_turn_direction_units.ts
 */

import { PrismaClient } from '@prisma/client';

const { logger } = require('./utils/logger');
const prisma = new PrismaClient();

interface EventAnalysis {
    id: string;
    turn_direction: string | null;
    lateral_accel: number | null;
    ax_details: number | null;
    ay_details: number | null;
    unidad_probable: string;
}

async function verifyUnits() {
    logger.info('🔍 Verificando unidades en stability_events...\n');

    try {
        // Conectar a BD
        await prisma.$connect();
        logger.info('✅ Conectado a base de datos\n');

        // Query para analizar unidades
        const events = await prisma.$queryRaw<EventAnalysis[]>`
            SELECT 
                id,
                turn_direction,
                lateral_accel,
                (details->>'ax')::FLOAT as ax_details,
                (details->>'ay')::FLOAT as ay_details,
                CASE 
                    WHEN ABS((details->>'ax')::FLOAT) > 50 THEN 'probable_mg'
                    WHEN ABS((details->>'ax')::FLOAT) <= 10 THEN 'probable_ms2'
                    ELSE 'indeterminado'
                END as unidad_probable
            FROM stability_events
            WHERE details ? 'ax'
            ORDER BY timestamp DESC
            LIMIT 1000;
        `;

        if (events.length === 0) {
            logger.info('⚠️ No se encontraron eventos con campo ax en details');
            return;
        }

        // Estadísticas
        const stats = {
            probable_mg: 0,
            probable_ms2: 0,
            indeterminado: 0
        };

        events.forEach(e => {
            stats[e.unidad_probable as keyof typeof stats]++;
        });

        logger.info('📊 Análisis de unidades:');
        logger.info(`   Probable mg: ${stats.probable_mg} (${((stats.probable_mg / events.length) * 100).toFixed(1)}%)`);
        logger.info(`   Probable m/s²: ${stats.probable_ms2} (${((stats.probable_ms2 / events.length) * 100).toFixed(1)}%)`);
        logger.info(`   Indeterminado: ${stats.indeterminado} (${((stats.indeterminado / events.length) * 100).toFixed(1)}%)\n`);

        // Análisis de valores
        const axValues = events
            .map(e => e.ax_details)
            .filter((v): v is number => v !== null && !isNaN(v))
            .map(v => Math.abs(v));

        if (axValues.length > 0) {
            const minAx = Math.min(...axValues);
            const maxAx = Math.max(...axValues);
            const avgAx = axValues.reduce((a, b) => a + b, 0) / axValues.length;
            const medianAx = axValues.sort((a, b) => a - b)[Math.floor(axValues.length / 2)];

            logger.info('📈 Estadísticas de ax:');
            logger.info(`   Mínimo: ${minAx.toFixed(2)}`);
            logger.info(`   Máximo: ${maxAx.toFixed(2)}`);
            logger.info(`   Promedio: ${avgAx.toFixed(2)}`);
            logger.info(`   Mediana: ${medianAx.toFixed(2)}\n`);

            // Determinar unidad más probable
            if (maxAx > 50) {
                logger.info('✅ CONCLUSIÓN: Los valores están en mg (mili-g)');
                logger.info('   → La migración 009 necesita convertir mg a m/s² (dividir por 100)\n');
            } else if (maxAx <= 10) {
                logger.info('✅ CONCLUSIÓN: Los valores están en m/s²');
                logger.info('   → La migración 009 necesita usar umbrales en m/s² (0.5, 2.0)\n');
            } else {
                logger.info('⚠️ CONCLUSIÓN: No se puede determinar con certeza');
                logger.info('   → Revisar ejemplos individuales\n');
            }
        }

        // Mostrar ejemplos
        logger.info('📋 Ejemplos (primeros 10):');
        logger.info('─'.repeat(100));
        events.slice(0, 10).forEach((e, idx) => {
            logger.info(`${idx + 1}. ID: ${e.id.substring(0, 8)}...`);
            logger.info(`   ax_details: ${e.ax_details?.toFixed(2) ?? 'N/A'}, unidad: ${e.unidad_probable}`);
            logger.info(`   lateral_accel: ${e.lateral_accel?.toFixed(2) ?? 'N/A'}`);
            logger.info(`   turn_direction: ${e.turn_direction ?? 'N/A'}`);
            logger.info('');
        });

        // Comparar lateral_accel vs ax_details
        const withBoth = events.filter(e => e.lateral_accel !== null && e.ax_details !== null);
        if (withBoth.length > 0) {
            logger.info('🔗 Comparación lateral_accel vs ax_details:');
            const differences = withBoth.map(e => ({
                id: e.id,
                lateral_accel: e.lateral_accel!,
                ax_details: e.ax_details!,
                diff: Math.abs(e.lateral_accel! - e.ax_details!),
                ratio: e.lateral_accel! / e.ax_details!
            }));

            const avgRatio = differences.reduce((sum, d) => sum + d.ratio, 0) / differences.length;
            logger.info(`   Promedio ratio (lateral_accel / ax_details): ${avgRatio.toFixed(3)}`);

            if (Math.abs(avgRatio - 0.01) < 0.001) {
                logger.info('   → lateral_accel está en m/s², ax_details está en mg (ratio ~0.01 = /100)\n');
            } else if (Math.abs(avgRatio - 1.0) < 0.1) {
                logger.info('   → Ambos están en la misma unidad (ratio ~1.0)\n');
            } else {
                logger.info(`   → Relación no estándar, necesita análisis adicional\n`);
            }
        }

    } catch (error: any) {
        logger.error('❌ Error:', error.message);
        logger.error(error);
    } finally {
        await prisma.$disconnect();
        logger.info('✅ Desconectado de base de datos');
        process.exit(0);
    }
}

// Ejecutar
verifyUnits().catch(logger.error);
