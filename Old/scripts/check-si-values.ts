/**
 * Script temporal para analizar valores de SI y eventos generados
 */

import { PrismaClient } from '@prisma/client';

const { logger } = require('./utils/logger');
const prisma = new PrismaClient();

async function main() {
    logger.info('\n🔍 ANÁLISIS DE EVENTOS Y SI\n');

    // 1. Contar eventos generados
    const totalEvents = await prisma.$queryRaw<Array<{ count: bigint }>>`
        SELECT COUNT(*) as count
        FROM stability_events
        WHERE session_id IN (
            SELECT id FROM "Session" 
            WHERE "organizationId" = 'a5dfb0b4-c608-4a9e-b47b-d57a2e4d8c26'
        )
    `;
    logger.info(`✅ Eventos generados: ${totalEvents[0]?.count || 0}`);

    // 2. Analizar valores de SI
    const siStats = await prisma.$queryRaw<Array<{
        min_si: number;
        max_si: number;
        avg_si: number;
        total_measurements: bigint;
        count_below_threshold: bigint;
        count_grave: bigint;
    }>>`
        SELECT 
            MIN(si) as min_si,
            MAX(si) as max_si,
            AVG(si)::numeric(10,6) as avg_si,
            COUNT(*) as total_measurements,
            COUNT(CASE WHEN si < 0.5 THEN 1 END) as count_below_threshold,
            COUNT(CASE WHEN si < 0.2 THEN 1 END) as count_grave
        FROM "StabilityMeasurement"
        WHERE si IS NOT NULL AND si > 0
    `;

    const stats = siStats[0];
    logger.info('\n📊 ESTADÍSTICAS DE SI:');
    logger.info(`   Total mediciones: ${stats.total_measurements}`);
    logger.info(`   SI mínimo: ${stats.min_si}`);
    logger.info(`   SI máximo: ${stats.max_si}`);
    logger.info(`   SI promedio: ${Number(stats.avg_si).toFixed(6)}`);
    logger.info(`   Con SI < 0.5 (umbral eventos): ${stats.count_below_threshold} (${(Number(stats.count_below_threshold) / Number(stats.total_measurements) * 100).toFixed(2)}%)`);
    logger.info(`   Con SI < 0.2 (graves): ${stats.count_grave} (${(Number(stats.count_grave) / Number(stats.total_measurements) * 100).toFixed(2)}%)`);

    // 3. Verificar muestra de valores bajos de SI
    if (Number(stats.count_below_threshold) > 0) {
        const sampleLowSI = await prisma.$queryRaw<Array<{
            si: number;
            ax: number;
            ay: number;
            roll: number;
            pitch: number;
            timestamp: Date;
        }>>`
            SELECT si, ax, ay, roll, pitch, timestamp
            FROM "StabilityMeasurement"
            WHERE si < 0.5
            ORDER BY si ASC
            LIMIT 10
        `;
        
        logger.info('\n🔍 MUESTRA DE 10 MEDICIONES CON SI BAJO:');
        sampleLowSI.forEach((m, i) => {
            logger.info(`   ${i+1}. SI=${m.si.toFixed(4)} | ax=${m.ax.toFixed(2)} | ay=${m.ay.toFixed(2)} | roll=${m.roll.toFixed(2)}° | ${m.timestamp.toISOString()}`);
        });
    }

    // 4. Distribución de SI
    const distribution = await prisma.$queryRaw<Array<{ range: string; count: bigint }>>`
        SELECT 
            CASE 
                WHEN si < 0.2 THEN '0.00-0.20 (GRAVE)'
                WHEN si < 0.35 THEN '0.20-0.35 (MODERADA)'
                WHEN si < 0.50 THEN '0.35-0.50 (LEVE)'
                WHEN si < 0.70 THEN '0.50-0.70 (NORMAL-BAJO)'
                WHEN si < 0.85 THEN '0.70-0.85 (NORMAL-MEDIO)'
                ELSE '0.85-1.00 (NORMAL-ALTO)'
            END as range,
            COUNT(*) as count
        FROM "StabilityMeasurement"
        WHERE si IS NOT NULL AND si > 0
        GROUP BY range
        ORDER BY range
    `;

    logger.info('\n📊 DISTRIBUCIÓN DE SI:');
    distribution.forEach(d => {
        const percent = (Number(d.count) / Number(stats.total_measurements) * 100).toFixed(2);
        logger.info(`   ${d.range}: ${d.count} (${percent}%)`);
    });

    await prisma.$disconnect();
}

main().catch((err) => logger.error(err));
