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
    console.log('\n🔬 ========================================');
    console.log('🔬 INVESTIGACIÓN DETALLADA: TIEMPO FUERA DE PARQUE');
    console.log('🔬 ========================================\n');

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
    console.log(`📋 Sesiones: ${sessionIds.length}\n`);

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

    console.log(`📊 Total segmentos: ${segmentos.length}\n`);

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

    console.log(`📊 SEGMENTOS POR CLAVE:`);
    Object.entries(porClave).forEach(([clave, datos]) => {
        const horas = datos.totalSegundos / 3600;
        console.log(`   Clave ${clave}: ${datos.count} segmentos, ${horas.toFixed(2)} horas (${formatearTiempo(datos.totalSegundos)})`);
    });
    console.log('');

    // Calcular tiempo fuera de parque (claves 2 + 3 + 5)
    const tiempoClave2 = porClave[2]?.totalSegundos || 0;
    const tiempoClave3 = porClave[3]?.totalSegundos || 0;
    const tiempoClave5 = porClave[5]?.totalSegundos || 0;
    const tiempoTotal = tiempoClave2 + tiempoClave3 + tiempoClave5;

    console.log(`🏢 TIEMPO FUERA DE PARQUE:`);
    console.log(`   Clave 2: ${formatearTiempo(tiempoClave2)} (${tiempoClave2.toFixed(0)} segundos)`);
    console.log(`   Clave 3: ${formatearTiempo(tiempoClave3)} (${tiempoClave3.toFixed(0)} segundos)`);
    console.log(`   Clave 5: ${formatearTiempo(tiempoClave5)} (${tiempoClave5.toFixed(0)} segundos)`);
    console.log(`   Total (2+3+5): ${formatearTiempo(tiempoTotal)} (${tiempoTotal.toFixed(0)} segundos)`);
    console.log(`   Reporte: 1d:10h:49m (86,400 segundos = 1 día)\n`);

    // Analizar si el reporte usa 1 día exacto
    const unDiaSegundos = 86400;
    const diferencia = Math.abs(tiempoTotal - unDiaSegundos);
    
    console.log(`🔍 ANÁLISIS:`);
    console.log(`   Calculado: ${tiempoTotal.toFixed(0)} segundos`);
    console.log(`   Reporte: ${unDiaSegundos} segundos (1 día exacto)`);
    console.log(`   Diferencia: ${diferencia.toFixed(0)} segundos (${(diferencia / 3600).toFixed(2)} horas)\n`);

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

    console.log(`⚠️ Solapamientos detectados: ${solapamientos}`);
    if (solapamientosDetalles.length > 0) {
        const totalSolapamiento = solapamientosDetalles.reduce((sum, s) => sum + s.solapamiento, 0);
        console.log(`   Total tiempo solapado: ${formatearTiempo(totalSolapamiento)} (${totalSolapamiento.toFixed(0)} segundos)\n`);
        
        if (solapamientosDetalles.length <= 10) {
            console.log(`📋 DETALLES DE SOLAPAMIENTOS:`);
            solapamientosDetalles.forEach((sol, idx) => {
                console.log(`   ${idx + 1}. Clave ${sol.seg1.clave} y Clave ${sol.seg2.clave}: ${formatearTiempo(sol.solapamiento)}`);
            });
            console.log('');
        }
    } else {
        console.log('');
    }

    // Analizar distribución por día
    console.log(`📅 DISTRIBUCIÓN POR DÍA:`);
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
    console.log(`   Días con tiempo fuera de parque: ${diasConTiempo.length}`);
    diasConTiempo.slice(0, 10).forEach(([dia, datos]) => {
        console.log(`   ${dia}: ${formatearTiempo(datos.total)} (C2:${formatearTiempo(datos.clave2)} C3:${formatearTiempo(datos.clave3)} C5:${formatearTiempo(datos.clave5)})`);
    });
    console.log('');

    // Verificar si el reporte puede estar usando un promedio o límite
    const tiempoPromedioPorDia = tiempoTotal / 31; // 31 días en octubre
    console.log(`📊 ANÁLISIS ALTERNATIVO:`);
    console.log(`   Tiempo total: ${formatearTiempo(tiempoTotal)}`);
    console.log(`   Tiempo promedio por día: ${formatearTiempo(tiempoPromedioPorDia)} (${tiempoPromedioPorDia.toFixed(0)} segundos)`);
    console.log(`   Si el reporte muestra 1 día, puede ser:`);
    console.log(`     - Un promedio diario`);
    console.log(`     - Un límite máximo`);
    console.log(`     - Un error de conversión\n`);

    // Resumen
    console.log(`\n📊 RESUMEN:`);
    console.log(`   Tiempo calculado: ${formatearTiempo(tiempoTotal)} (${tiempoTotal.toFixed(0)} segundos)`);
    console.log(`   Tiempo reporte: 1d:10h:49m (86,400 segundos)`);
    console.log(`   Diferencia: ${formatearTiempo(diferencia)} (${diferencia.toFixed(0)} segundos)\n`);

    console.log(`💡 CONCLUSIÓN:`);
    if (Math.abs(tiempoTotal - unDiaSegundos) < 1000) {
        console.log(`   ✅ El tiempo calculado coincide con el reporte (dentro de 1000 segundos)`);
    } else {
        console.log(`   ⚠️ Hay una diferencia significativa de ${(diferencia / 3600).toFixed(2)} horas`);
        console.log(`   💡 Posibles causas:`);
        console.log(`      - El reporte puede usar un promedio o límite`);
        console.log(`      - El reporte puede tener un error de conversión`);
        console.log(`      - El reporte puede usar una definición diferente de "tiempo fuera de parque"`);
    }
}

async function main() {
    try {
        await investigarTiempo();
    } catch (error) {
        console.error('\n❌ Error:', error);
        if (error instanceof Error) {
            console.error('Stack:', error.stack);
        }
    } finally {
        await prisma.$disconnect();
    }
}

main();

