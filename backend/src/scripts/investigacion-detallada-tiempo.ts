/**
 * 🔬 INVESTIGACIÓN DETALLADA: TIEMPO FUERA DE PARQUE
 * 
 * Analiza por qué hay diferencia en segundos (125,393.6 vs 86,400)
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

function formatearTiempo(segundos: number): string {
    const dias = Math.floor(segundos / 86400);
    const horas = Math.floor((segundos % 86400) / 3600);
    const minutos = Math.floor((segundos % 3600) / 60);
    const segs = Math.floor(segundos % 60);
    return `${dias}d:${horas}h:${minutos}m:${segs}s`;
}

async function investigarTiempo() {
    logger.info('\n🔬 ========================================');
    logger.info('🔬 INVESTIGACIÓN DETALLADA: TIEMPO FUERA DE PARQUE');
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

    // Obtener segmentos operacionales
    const segmentos = await prisma.$queryRaw<any[]>`
        SELECT clave, "startTime", "endTime",
               EXTRACT(EPOCH FROM ("endTime" - "startTime")) as duracion_segundos
        FROM operational_state_segments 
        WHERE "sessionId"::text = ANY(${sessionIds}::text[])
        AND "startTime" >= ${PERIOD_START}::timestamp
        AND "startTime" <= ${PERIOD_END}::timestamp
        ORDER BY "startTime" ASC
    `;

    logger.info(`📊 Total segmentos: ${segmentos.length}\n`);

    // Analizar por clave
    const porClave: Record<number, { count: number; totalSegundos: number; segmentos: any[] }> = {};
    segmentos.forEach((seg: any) => {
        const clave = Number(seg.clave);
        if (!porClave[clave]) {
            porClave[clave] = { count: 0, totalSegundos: 0, segmentos: [] };
        }
        porClave[clave].count++;
        porClave[clave].totalSegundos += parseFloat(seg.duracion_segundos);
        porClave[clave].segmentos.push(seg);
    });

    logger.info(`📊 SEGMENTOS POR CLAVE:`);
    Object.entries(porClave).forEach(([clave, datos]) => {
        const horas = datos.totalSegundos / 3600;
        logger.info(`   Clave ${clave}: ${datos.count} segmentos, ${horas.toFixed(2)} horas (${formatearTiempo(datos.totalSegundos)})`);
    });
    logger.info('');

    // Calcular tiempo fuera de parque (claves 2 + 3 + 5)
    const tiempoClave2 = porClave[2]?.totalSegundos || 0;
    const tiempoClave3 = porClave[3]?.totalSegundos || 0;
    const tiempoClave5 = porClave[5]?.totalSegundos || 0;
    const tiempoTotal = tiempoClave2 + tiempoClave3 + tiempoClave5;

    logger.info(`🏢 TIEMPO FUERA DE PARQUE:`);
    logger.info(`   Clave 2: ${formatearTiempo(tiempoClave2)} (${tiempoClave2.toFixed(0)} segundos)`);
    logger.info(`   Clave 3: ${formatearTiempo(tiempoClave3)} (${tiempoClave3.toFixed(0)} segundos)`);
    logger.info(`   Clave 5: ${formatearTiempo(tiempoClave5)} (${tiempoClave5.toFixed(0)} segundos)`);
    logger.info(`   Total (2+3+5): ${formatearTiempo(tiempoTotal)} (${tiempoTotal.toFixed(0)} segundos)`);
    logger.info(`   Reporte: 1d:10h:49m (86,400 segundos = 1 día)\n`);

    // Analizar si el reporte usa 1 día exacto
    const unDiaSegundos = 86400;
    const diferencia = Math.abs(tiempoTotal - unDiaSegundos);
    
    logger.info(`🔍 ANÁLISIS:`);
    logger.info(`   Calculado: ${tiempoTotal.toFixed(0)} segundos`);
    logger.info(`   Reporte: ${unDiaSegundos} segundos (1 día exacto)`);
    logger.info(`   Diferencia: ${diferencia.toFixed(0)} segundos (${(diferencia / 3600).toFixed(2)} horas)\n`);

    // Verificar si hay solapamientos
    const segmentosOrdenados = segmentos.sort((a: any, b: any) => 
        a.startTime.getTime() - b.startTime.getTime()
    );
    
    let solapamientos = 0;
    const solapamientosDetalles: Array<{ seg1: any; seg2: any; solapamiento: number }> = [];
    
    for (let i = 0; i < segmentosOrdenados.length - 1; i++) {
        for (let j = i + 1; j < segmentosOrdenados.length; j++) {
            const seg1 = segmentosOrdenados[i];
            const seg2 = segmentosOrdenados[j];
            
            // Verificar si se solapan
            const seg1Start = seg1.startTime.getTime();
            const seg1End = seg1.endTime.getTime();
            const seg2Start = seg2.startTime.getTime();
            const seg2End = seg2.endTime.getTime();
            
            if (seg1End > seg2Start && seg1Start < seg2End) {
                const solapamiento = Math.min(seg1End, seg2End) - Math.max(seg1Start, seg2Start);
                solapamientos++;
                solapamientosDetalles.push({
                    seg1,
                    seg2,
                    solapamiento: solapamiento / 1000 // convertir a segundos
                });
            }
        }
    }

    logger.info(`⚠️ Solapamientos detectados: ${solapamientos}`);
    if (solapamientosDetalles.length > 0) {
        const totalSolapamiento = solapamientosDetalles.reduce((sum, s) => sum + s.solapamiento, 0);
        logger.info(`   Total tiempo solapado: ${formatearTiempo(totalSolapamiento)} (${totalSolapamiento.toFixed(0)} segundos)\n`);
        
        if (solapamientosDetalles.length <= 10) {
            logger.info(`📋 DETALLES DE SOLAPAMIENTOS:`);
            solapamientosDetalles.forEach((sol, idx) => {
                logger.info(`   ${idx + 1}. Clave ${sol.seg1.clave} y Clave ${sol.seg2.clave}: ${formatearTiempo(sol.solapamiento)}`);
            });
            logger.info('');
        }
    } else {
        logger.info('');
    }

    // Analizar distribución por día
    logger.info(`📅 DISTRIBUCIÓN POR DÍA:`);
    const porDia: Record<string, { clave2: number; clave3: number; clave5: number; total: number }> = {};
    
    segmentos.forEach((seg: any) => {
        const clave = Number(seg.clave);
        if (clave === 2 || clave === 3 || clave === 5) {
            const dia = seg.startTime.toISOString().split('T')[0];
            if (!porDia[dia]) {
                porDia[dia] = { clave2: 0, clave3: 0, clave5: 0, total: 0 };
            }
            const duracion = parseFloat(seg.duracion_segundos);
            if (clave === 2) porDia[dia].clave2 += duracion;
            if (clave === 3) porDia[dia].clave3 += duracion;
            if (clave === 5) porDia[dia].clave5 += duracion;
            porDia[dia].total += duracion;
        }
    });

    const diasConTiempo = Object.entries(porDia).sort((a, b) => b[1].total - a[1].total);
    logger.info(`   Días con tiempo fuera de parque: ${diasConTiempo.length}`);
    diasConTiempo.slice(0, 10).forEach(([dia, datos]) => {
        logger.info(`   ${dia}: ${formatearTiempo(datos.total)} (C2:${formatearTiempo(datos.clave2)} C3:${formatearTiempo(datos.clave3)} C5:${formatearTiempo(datos.clave5)})`);
    });
    logger.info('');

    // Verificar si el reporte puede estar usando un promedio o límite
    const tiempoPromedioPorDia = tiempoTotal / 31; // 31 días en octubre
    logger.info(`📊 ANÁLISIS ALTERNATIVO:`);
    logger.info(`   Tiempo total: ${formatearTiempo(tiempoTotal)}`);
    logger.info(`   Tiempo promedio por día: ${formatearTiempo(tiempoPromedioPorDia)} (${tiempoPromedioPorDia.toFixed(0)} segundos)`);
    logger.info(`   Si el reporte muestra 1 día, puede ser:`);
    logger.info(`     - Un promedio diario`);
    logger.info(`     - Un límite máximo`);
    logger.info(`     - Un error de conversión\n`);

    // Resumen
    logger.info(`\n📊 RESUMEN:`);
    logger.info(`   Tiempo calculado: ${formatearTiempo(tiempoTotal)} (${tiempoTotal.toFixed(0)} segundos)`);
    logger.info(`   Tiempo reporte: 1d:10h:49m (86,400 segundos)`);
    logger.info(`   Diferencia: ${formatearTiempo(diferencia)} (${diferencia.toFixed(0)} segundos)\n`);

    logger.info(`💡 CONCLUSIÓN:`);
    if (Math.abs(tiempoTotal - unDiaSegundos) < 1000) {
        logger.info(`   ✅ El tiempo calculado coincide con el reporte (dentro de 1000 segundos)`);
    } else {
        logger.info(`   ⚠️ Hay una diferencia significativa de ${(diferencia / 3600).toFixed(2)} horas`);
        logger.info(`   💡 Posibles causas:`);
        logger.info(`      - El reporte puede usar un promedio o límite`);
        logger.info(`      - El reporte puede tener un error de conversión`);
        logger.info(`      - El reporte puede usar una definición diferente de "tiempo fuera de parque"`);
    }
}

async function main() {
    try {
        await investigarTiempo();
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

