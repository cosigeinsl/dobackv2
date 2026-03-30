/**
 * 🔬 INVESTIGACIÓN DETALLADA: PORCENTAJE ROTATIVO
 * 
 * Analiza por qué hay 41.54% calculado vs 10.2% del reporte
 * 
 * @version 1.0
 * @date 2025-11-17
 */

import { PrismaClient } from '@prisma/client';
import * as dotenv from 'dotenv';
import * as path from 'path';
import { logger } from '../utils/logger';

dotenv.config({ path: path.join(__dirname, '../../.env') });

const prisma = new PrismaClient();

const VEHICLE_ID = '57fb462e-129a-4d4b-b6d2-414deadc5ba6';
const PERIOD_START = new Date('2025-10-01T00:00:00.000Z');
const PERIOD_END = new Date('2025-10-31T23:59:59.999Z');

async function investigarRotativo() {
    logger.info('\n🔬 ========================================');
    logger.info('🔬 INVESTIGACIÓN DETALLADA: ROTATIVO');
    logger.info('🔬 ========================================\n');

    // Obtener sesiones
    const sesiones = await prisma.session.findMany({
        where: {
            vehicleId: VEHICLE_ID,
            startTime: {
                gte: PERIOD_START,
                lte: PERIOD_END
            }
        },
        select: { id: true, startTime: true, endTime: true }
    });

    const sessionIds = sesiones.map(s => s.id);
    logger.info(`📋 Sesiones: ${sessionIds.length}\n`);

    // Obtener todas las muestras de rotativo
    const rotativoData = await prisma.rotativoMeasurement.findMany({
        where: {
            sessionId: { in: sessionIds },
            timestamp: {
                gte: PERIOD_START,
                lte: PERIOD_END
            }
        },
        orderBy: { timestamp: 'asc' },
        include: {
            Session: {
                select: {
                    id: true,
                    startTime: true,
                    endTime: true,
                    vehicleId: true
                }
            }
        }
    });

    logger.info(`📊 Total muestras rotativo: ${rotativoData.length.toLocaleString()}\n`);

    // Analizar estados
    const estados: Record<string, number> = {};
    rotativoData.forEach(r => {
        const estado = String(r.state || 'null');
        estados[estado] = (estados[estado] || 0) + 1;
    });

    logger.info(`📊 DISTRIBUCIÓN DE ESTADOS:`);
    Object.entries(estados).forEach(([estado, count]) => {
        const porcentaje = (count / rotativoData.length) * 100;
        logger.info(`   Estado "${estado}": ${count.toLocaleString()} (${porcentaje.toFixed(2)}%)`);
    });
    logger.info('');

    // Calcular según diferentes interpretaciones
    const muestrasON_1 = rotativoData.filter(r => r.state === '1' || r.state === '2').length;
    const muestrasOFF_0 = rotativoData.filter(r => r.state === '0').length;
    const muestrasON_solo1 = rotativoData.filter(r => r.state === '1').length;
    const muestrasON_solo2 = rotativoData.filter(r => r.state === '2').length;
    const muestrasEstado5 = rotativoData.filter(r => r.state === '5').length;

    logger.info(`🔍 INTERPRETACIONES:`);
    logger.info(`   ON (estado 1 o 2): ${muestrasON_1.toLocaleString()}`);
    logger.info(`   ON (solo estado 1): ${muestrasON_solo1.toLocaleString()}`);
    logger.info(`   ON (solo estado 2): ${muestrasON_solo2.toLocaleString()}`);
    logger.info(`   OFF (estado 0): ${muestrasOFF_0.toLocaleString()}`);
    logger.info(`   Estado 5: ${muestrasEstado5.toLocaleString()}\n`);

    // Calcular porcentajes
    const totalMuestras = rotativoData.length;
    const porcentaje1 = totalMuestras > 0 ? (muestrasON_1 / totalMuestras) * 100 : 0;
    const porcentajeSolo1 = totalMuestras > 0 ? (muestrasON_solo1 / totalMuestras) * 100 : 0;
    const porcentajeSolo2 = totalMuestras > 0 ? (muestrasON_solo2 / totalMuestras) * 100 : 0;

    logger.info(`📊 PORCENTAJES:`);
    logger.info(`   ON (1 o 2) / Total: ${porcentaje1.toFixed(2)}%`);
    logger.info(`   ON (solo 1) / Total: ${porcentajeSolo1.toFixed(2)}%`);
    logger.info(`   ON (solo 2) / Total: ${porcentajeSolo2.toFixed(2)}%`);
    logger.info(`   Reporte: 10.2%\n`);

    // Analizar rotativo durante conducción (claves 2 y 3)
    const segmentosOperacionales = await prisma.$queryRaw<any[]>`
        SELECT clave, "startTime", "endTime",
               EXTRACT(EPOCH FROM ("endTime" - "startTime")) as duracion_segundos
        FROM operational_state_segments 
        WHERE "sessionId"::text = ANY(${sessionIds}::text[])
        AND "startTime" >= ${PERIOD_START}::timestamp
        AND "startTime" <= ${PERIOD_END}::timestamp
        AND clave IN (2, 3)
        ORDER BY "startTime" ASC
    `;

    const tiempoConduccionSegundos = segmentosOperacionales.reduce((total, seg) => {
        return total + parseFloat(seg.duracion_segundos);
    }, 0);

    logger.info(`🚗 TIEMPO DE CONDUCCIÓN (claves 2+3):`);
    logger.info(`   Segundos: ${tiempoConduccionSegundos.toFixed(0)}`);
    logger.info(`   Horas: ${(tiempoConduccionSegundos / 3600).toFixed(2)}`);
    logger.info(`   Muestras estimadas (15s c/u): ${Math.round(tiempoConduccionSegundos / 15)}\n`);

    // Obtener rotativo durante conducción
    type RotativoItem = (typeof rotativoData)[number];
    const rotativoDuranteConduccion: RotativoItem[] = [];
    for (const segmento of segmentosOperacionales) {
        const rotativoEnSegmento = rotativoData.filter(r => {
            const rTime = r.timestamp.getTime();
            const sStart = segmento.startTime.getTime();
            const sEnd = segmento.endTime.getTime();
            return rTime >= sStart && rTime <= sEnd;
        });
        rotativoDuranteConduccion.push(...rotativoEnSegmento);
    }

    const rotativoONDuranteConduccion = rotativoDuranteConduccion.filter(r => r.state === '1' || r.state === '2').length;
    const rotativoTotalDuranteConduccion = rotativoDuranteConduccion.length;
    const porcentajeRotativoDuranteConduccion = rotativoTotalDuranteConduccion > 0 
        ? (rotativoONDuranteConduccion / rotativoTotalDuranteConduccion) * 100 
        : 0;

    logger.info(`🚗 ROTATIVO DURANTE CONDUCCIÓN:`);
    logger.info(`   Muestras totales: ${rotativoTotalDuranteConduccion.toLocaleString()}`);
    logger.info(`   Muestras ON: ${rotativoONDuranteConduccion.toLocaleString()}`);
    logger.info(`   Porcentaje ON: ${porcentajeRotativoDuranteConduccion.toFixed(2)}%\n`);

    // Analizar rotativo por sesión
    logger.info(`📋 ROTATIVO POR SESIÓN (primeras 10):`);
    const sesionesConRotativo = new Map<string, { total: number; on: number; off: number }>();
    
    rotativoData.forEach(r => {
        const sessionId = r.sessionId;
        if (!sesionesConRotativo.has(sessionId)) {
            sesionesConRotativo.set(sessionId, { total: 0, on: 0, off: 0 });
        }
        const datos = sesionesConRotativo.get(sessionId)!;
        datos.total++;
        if (r.state === '1' || r.state === '2') {
            datos.on++;
        } else if (r.state === '0') {
            datos.off++;
        }
    });

    Array.from(sesionesConRotativo.entries()).slice(0, 10).forEach(([sessionId, datos]) => {
        const porcentaje = datos.total > 0 ? (datos.on / datos.total) * 100 : 0;
        logger.info(`   Sesión ${sessionId.substring(0, 8)}...: ${datos.on}/${datos.total} ON (${porcentaje.toFixed(1)}%)`);
    });
    logger.info('');

    // Analizar distribución temporal
    logger.info(`📅 DISTRIBUCIÓN TEMPORAL:`);
    const porDia: Record<string, { total: number; on: number; off: number }> = {};
    
    rotativoData.forEach(r => {
        const dia = r.timestamp.toISOString().split('T')[0];
        if (!porDia[dia]) {
            porDia[dia] = { total: 0, on: 0, off: 0 };
        }
        porDia[dia].total++;
        if (r.state === '1' || r.state === '2') {
            porDia[dia].on++;
        } else if (r.state === '0') {
            porDia[dia].off++;
        }
    });

    const diasConRotativo = Object.entries(porDia).sort((a, b) => b[1].on - a[1].on);
    logger.info(`   Días con datos: ${diasConRotativo.length}`);
    diasConRotativo.slice(0, 10).forEach(([dia, datos]) => {
        const porcentaje = datos.total > 0 ? (datos.on / datos.total) * 100 : 0;
        logger.info(`   ${dia}: ${datos.on}/${datos.total} ON (${porcentaje.toFixed(1)}%)`);
    });
    logger.info('');

    // Analizar intervalo de muestreo
    if (rotativoData.length > 1) {
        const intervalos: number[] = [];
        for (let i = 1; i < Math.min(1000, rotativoData.length); i++) {
            const intervalo = (rotativoData[i].timestamp.getTime() - rotativoData[i - 1].timestamp.getTime()) / 1000;
            if (intervalo > 0 && intervalo < 300) {
                intervalos.push(intervalo);
            }
        }
        const intervaloPromedio = intervalos.reduce((a, b) => a + b, 0) / intervalos.length;
        const intervaloMin = Math.min(...intervalos);
        const intervaloMax = Math.max(...intervalos);
        
        logger.info(`⏱️ INTERVALO DE MUESTREO:`);
        logger.info(`   Promedio: ${intervaloPromedio.toFixed(1)} segundos`);
        logger.info(`   Mínimo: ${intervaloMin.toFixed(1)} segundos`);
        logger.info(`   Máximo: ${intervaloMax.toFixed(1)} segundos\n`);
    }

    // Resumen
    logger.info(`\n📊 RESUMEN:`);
    logger.info(`   Total muestras: ${rotativoData.length.toLocaleString()}`);
    logger.info(`   ON (1 o 2): ${muestrasON_1.toLocaleString()} (${porcentaje1.toFixed(2)}%)`);
    logger.info(`   ON durante conducción: ${rotativoONDuranteConduccion.toLocaleString()} (${porcentajeRotativoDuranteConduccion.toFixed(2)}%)`);
    logger.info(`   Reporte: 10.2%\n`);

    logger.info(`💡 CONCLUSIÓN:`);
    if (Math.abs(porcentajeRotativoDuranteConduccion - 10.2) < 5) {
        logger.info(`   ✅ El porcentaje durante conducción (${porcentajeRotativoDuranteConduccion.toFixed(2)}%) se acerca al reporte (10.2%)`);
        logger.info(`   💡 El reporte probablemente cuenta solo rotativo durante conducción, no el total`);
    } else {
        logger.info(`   ⚠️ Incluso durante conducción el porcentaje es ${porcentajeRotativoDuranteConduccion.toFixed(2)}%`);
        logger.info(`   💡 El reporte puede usar otra definición o tener un error en el cálculo`);
    }
}

async function main() {
    try {
        await investigarRotativo();
    } catch (error) {
        logger.error('\n❌ Error:', error);
        if (error instanceof Error) {
            logger.error('Stack:', error.stack);
        }
    } finally {
        await prisma.$disconnect();
    }
}

main();

