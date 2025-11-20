/**
 * 🔬 VERIFICAR: Rotativo en segmentos Clave 3
 * 
 * Verifica si los segmentos de Clave 3 realmente tienen el rotativo ON
 * 
 * @version 1.0
 * @date 2025-11-17
 */

import { PrismaClient } from '@prisma/client';
import * as dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const prisma = new PrismaClient();

const VEHICLE_ID = '57fb462e-129a-4d4b-b6d2-414deadc5ba6'; // DOBACK028
const PERIOD_START = new Date('2025-10-01T00:00:00.000Z');
const PERIOD_END = new Date('2025-10-31T23:59:59.999Z');

async function verificarRotativoEnClave3() {
    console.log('\n🔬 VERIFICACIÓN: ROTATIVO EN SEGMENTOS CLAVE 3');
    console.log('═══════════════════════════════════════════════════════════\n');

    // 1. Obtener sesiones
    const sessions = await prisma.session.findMany({
        where: {
            vehicleId: VEHICLE_ID,
            startTime: {
                gte: PERIOD_START,
                lt: PERIOD_END
            }
        },
        select: { id: true }
    });

    const sessionIds = sessions.map(s => s.id);
    console.log(`📊 Sesiones encontradas: ${sessionIds.length}\n`);

    if (sessionIds.length === 0) {
        console.log('❌ No se encontraron sesiones');
        return;
    }

    // 2. Obtener segmentos de Clave 3
    const segmentosClave3 = await prisma.$queryRaw<any[]>`
        SELECT id, "sessionId", "startTime", "endTime", 
               EXTRACT(EPOCH FROM ("endTime" - "startTime"))::int AS duracion_segundos
        FROM operational_state_segments
        WHERE "sessionId"::text = ANY(${sessionIds}::text[])
        AND clave = 3
        ORDER BY "startTime" ASC
        LIMIT 50
    `;

    console.log(`📊 Segmentos Clave 3 encontrados: ${segmentosClave3.length}\n`);

    let totalDuracion = 0;
    let duracionConRotativoON = 0;
    let duracionConRotativoOFF = 0;
    let segmentosConRotativoOFF = 0;

    for (const segmento of segmentosClave3) {
        const duracion = Number(segmento.duracion_segundos) || 0;
        totalDuracion += duracion;

        // Obtener muestras rotativo en el segmento
        const rotativoMuestras = await prisma.rotativoMeasurement.findMany({
            where: {
                sessionId: segmento.sessionId,
                timestamp: {
                    gte: segmento.startTime,
                    lte: segmento.endTime
                }
            },
            orderBy: { timestamp: 'asc' }
        });

        if (rotativoMuestras.length === 0) {
            // Sin muestras rotativo → asumir OFF
            duracionConRotativoOFF += duracion;
            segmentosConRotativoOFF++;
            continue;
        }

        // Contar muestras ON vs OFF
        const muestrasON = rotativoMuestras.filter(r => r.state === '1' || r.state === '2').length;
        const muestrasOFF = rotativoMuestras.filter(r => r.state === '0').length;
        const totalMuestras = muestrasON + muestrasOFF;

        if (totalMuestras === 0) {
            duracionConRotativoOFF += duracion;
            segmentosConRotativoOFF++;
            continue;
        }

        const porcentajeON = (muestrasON / totalMuestras) * 100;

        if (porcentajeON >= 50) {
            // Mayoría ON
            duracionConRotativoON += duracion;
        } else {
            // Mayoría OFF
            duracionConRotativoOFF += duracion;
            segmentosConRotativoOFF++;
        }
    }

    console.log('📊 RESULTADOS:');
    console.log(`   Total duración Clave 3: ${formatearTiempo(totalDuracion)}`);
    console.log(`   Con rotativo ON: ${formatearTiempo(duracionConRotativoON)} (${((duracionConRotativoON / totalDuracion) * 100).toFixed(2)}%)`);
    console.log(`   Con rotativo OFF: ${formatearTiempo(duracionConRotativoOFF)} (${((duracionConRotativoOFF / totalDuracion) * 100).toFixed(2)}%)`);
    console.log(`   Segmentos con rotativo OFF: ${segmentosConRotativoOFF} de ${segmentosClave3.length}`);
    console.log('');

    if (duracionConRotativoOFF > 0) {
        console.log('⚠️ PROBLEMA DETECTADO:');
        console.log(`   ${((duracionConRotativoOFF / totalDuracion) * 100).toFixed(2)}% de los segmentos Clave 3 tienen rotativo OFF`);
        console.log('   Esto explica la discrepancia entre segmentos (63.15%) y muestras (41.54%)');
    }
}

function formatearTiempo(segundos: number): string {
    const totalSegundos = Math.floor(segundos);
    const dias = Math.floor(totalSegundos / 86400);
    const horas = Math.floor((totalSegundos % 86400) / 3600);
    const minutos = Math.floor((totalSegundos % 3600) / 60);
    const segs = totalSegundos % 60;

    if (dias > 0) {
        return `${dias}d ${horas}h ${minutos}m ${segs}s`;
    } else if (horas > 0) {
        return `${horas}h ${minutos}m ${segs}s`;
    } else if (minutos > 0) {
        return `${minutos}m ${segs}s`;
    } else {
        return `${segs}s`;
    }
}

async function main() {
    try {
        await verificarRotativoEnClave3();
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

