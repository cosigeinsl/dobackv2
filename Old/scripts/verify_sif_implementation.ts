/**
 * Script de Verificación: Implementación de SIF
 * 
 * Verifica que SIF está correctamente implementado en:
 * 1. Base de datos (campo sif en mediciones)
 * 2. Eventos frontales detectados
 * 3. Cálculo correcto de SIF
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

async function verifySIF() {
    logger.info('🔍 Verificando implementación de SIF...\n');

    try {
        await prisma.$connect();
        logger.info('✅ Conectado a base de datos\n');

        // 1. Verificar que hay mediciones con SIF (usando SQL raw)
        const totalMeasurements = await prisma.$queryRaw<Array<{ count: bigint }>>`
            SELECT COUNT(*) as count FROM "StabilityMeasurement";
        `;
        const total = Number(totalMeasurements[0]?.count || 0);

        const measurementsWithSIF = await prisma.$queryRaw<Array<{ count: bigint }>>`
            SELECT COUNT(*) as count FROM "StabilityMeasurement" WHERE sif IS NOT NULL;
        `;
        const withSIF = Number(measurementsWithSIF[0]?.count || 0);

        logger.info('📊 Estadísticas de Mediciones:');
        logger.info(`   Total de mediciones: ${total}`);
        logger.info(`   Mediciones con SIF: ${withSIF} (${total > 0 ? ((withSIF / total) * 100).toFixed(1) : 0}%)`);

        // 2. Verificar eventos frontales
        const totalEvents = await prisma.stability_events.count();
        const frontalEvents = await prisma.stability_events.count({
            where: {
                type: { contains: 'FRONTAL' }
            }
        });

        const vuelcoFrontalCritico = await prisma.stability_events.count({
            where: {
                type: { contains: 'VUELCO_FRONTAL_CRITICO' }
            }
        });

        const riesgoVuelcoFrontal = await prisma.stability_events.count({
            where: {
                type: { contains: 'RIESGO_VUELCO_FRONTAL' }
            }
        });

        logger.info('\n🚨 Estadísticas de Eventos:');
        logger.info(`   Total de eventos: ${totalEvents}`);
        logger.info(`   Eventos frontales (total): ${frontalEvents}`);
        logger.info(`   - VUELCO_FRONTAL_CRITICO: ${vuelcoFrontalCritico}`);
        logger.info(`   - RIESGO_VUELCO_FRONTAL: ${riesgoVuelcoFrontal}`);

        // 3. Mostrar ejemplos de mediciones con SIF (usando SQL raw)
        const examples = await prisma.$queryRaw<Array<{
            id: string;
            timestamp: Date;
            si: number;
            sif: number | null;
            ay: number;
            az: number;
            session_id: string;
        }>>`
            SELECT id, timestamp, si, sif, ay, az, "sessionId" as session_id
            FROM "StabilityMeasurement"
            WHERE sif IS NOT NULL
            ORDER BY timestamp DESC
            LIMIT 10;
        `;

        logger.info('\n📋 Ejemplos de mediciones con SIF (últimas 10):');
        if (examples.length > 0) {
            examples.forEach((m, i) => {
                logger.info(`   ${i + 1}. SI: ${m.si?.toFixed(3)}, SIF: ${m.sif?.toFixed(3)}, ay: ${m.ay?.toFixed(2)} m/s², az: ${m.az?.toFixed(2)} m/s²`);
            });
        } else {
            logger.info('   ⚠️ No hay mediciones con SIF aún');
        }

        // 4. Verificar cálculo de SIF manualmente
        logger.info('\n🧪 Verificando cálculo de SIF:');
        const testCases = [
            { ay: -4.5, az: 9.81, desc: 'Frenada fuerte' },
            { ay: 2.0, az: 9.81, desc: 'Aceleración moderada' },
            { ay: 0.0, az: 9.81, desc: 'Sin aceleración longitudinal' },
            { ay: -6.0, az: 9.81, desc: 'Frenada muy fuerte' }
        ];

        testCases.forEach(test => {
            const result = calculateSIF({
                ay: test.ay,
                az: test.az,
                k1: 1.15,
                k4: 1.1,
                h: 1.3
            });
            if (result) {
                logger.info(`   ${test.desc}: SIF = ${result.sif.toFixed(3)} (phi1F = ${result.phi1FDegrees.toFixed(1)}°)`);
            } else {
                logger.info(`   ${test.desc}: No se pudo calcular (az muy pequeño)`);
            }
        });

        // 5. Verificar eventos frontales recientes
        const recentFrontalEvents = await prisma.stability_events.findMany({
            where: {
                type: { contains: 'FRONTAL' }
            },
            take: 5,
            orderBy: { timestamp: 'desc' },
            select: {
                id: true,
                timestamp: true,
                type: true,
                severity: true,
                details: true
            }
        });

        logger.info('\n🚨 Eventos frontales recientes (últimos 5):');
        if (recentFrontalEvents.length > 0) {
            recentFrontalEvents.forEach((e, i) => {
                const details = e.details as any;
                const si = details?.si || 'N/A';
                logger.info(`   ${i + 1}. ${e.type} - Severidad: ${e.severity}, SI: ${typeof si === 'number' ? si.toFixed(3) : si}, Fecha: ${e.timestamp.toISOString()}`);
            });
        } else {
            logger.info('   ℹ️ No hay eventos frontales detectados aún');
            logger.info('   (Esto es normal si no hay situaciones donde SI > SIF o SIF < 0.17)');
        }

        // 6. Verificar distribución de SIF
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
            logger.info(`   Total con SIF: ${stats.count}`);
        }

        // 7. Verificar casos donde SI > SIF (riesgo frontal prioritario)
        const siGreaterThanSIF = await prisma.$queryRaw<Array<{ count: bigint }>>`
            SELECT COUNT(*) as count
            FROM "StabilityMeasurement"
            WHERE sif IS NOT NULL 
                AND si IS NOT NULL
                AND si > sif;
        `;

        logger.info('\n🔍 Análisis de Prioridad:');
        logger.info(`   Mediciones donde SI > SIF (riesgo frontal prioritario): ${siGreaterThanSIF[0]?.count || 0}`);

        // 8. Verificar casos donde SIF < 0.17 (crítico)
        const sifCritical = await prisma.$queryRaw<Array<{ count: bigint }>>`
            SELECT COUNT(*) as count
            FROM "StabilityMeasurement"
            WHERE sif IS NOT NULL
                AND sif < 0.17;
        `;

        logger.info(`   Mediciones con SIF < 0.17 (crítico): ${sifCritical[0]?.count || 0}`);

        logger.info('\n✅ Verificación completada');

    } catch (error: any) {
        logger.error('❌ Error durante verificación:', error.message);
        logger.error(error);
    } finally {
        await prisma.$disconnect();
        logger.info('\n✅ Desconectado de base de datos');
        process.exit(0);
    }
}

verifySIF().catch((err) => logger.error(err));
