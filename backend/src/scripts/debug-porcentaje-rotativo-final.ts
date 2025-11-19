/**
 * 🔬 DEBUG: PORCENTAJE ROTATIVO FINAL
 * 
 * Verifica el cálculo del porcentaje rotativo después de las correcciones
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

async function debugPorcentajeRotativoFinal() {
    console.log('\n🔬 DEBUG: PORCENTAJE ROTATIVO FINAL');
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

    // 2. Obtener segmentos fuera de parque
    const segmentosFueraParque = await prisma.operational_state_segments.findMany({
        where: {
            sessionId: { in: sessionIds },
            clave: { in: [2, 3, 5] }
        },
        select: {
            sessionId: true,
            clave: true,
            startTime: true,
            endTime: true
        }
    });

    console.log(`📊 Segmentos fuera de parque: ${segmentosFueraParque.length}\n`);

    // 3. Calcular tiempo fuera de parque desde segmentos
    let tiempoFueraParqueSegundos = 0;
    const duracionesPorClave: Record<number, number> = { 2: 0, 3: 0, 5: 0 };

    segmentosFueraParque.forEach(seg => {
        const start = new Date(seg.startTime);
        const end = seg.endTime ? new Date(seg.endTime) : start;
        const duracionSegundos = (end.getTime() - start.getTime()) / 1000;
        tiempoFueraParqueSegundos += duracionSegundos;
        duracionesPorClave[seg.clave] += duracionSegundos;
    });

    console.log('📊 TIEMPO FUERA DE PARQUE (desde segmentos):');
    console.log(`   Clave 2: ${formatearTiempo(duracionesPorClave[2])}`);
    console.log(`   Clave 3: ${formatearTiempo(duracionesPorClave[3])}`);
    console.log(`   Clave 5: ${formatearTiempo(duracionesPorClave[5])}`);
    console.log(`   Total: ${formatearTiempo(tiempoFueraParqueSegundos)}`);
    console.log('');

    // 4. Obtener todas las muestras rotativo
    const rotativoData = await prisma.rotativoMeasurement.findMany({
        where: { sessionId: { in: sessionIds } },
        orderBy: { timestamp: 'asc' }
    });

    console.log(`📊 Total muestras rotativo: ${rotativoData.length.toLocaleString()}\n`);

    // 5. Filtrar muestras ON fuera de parque
    let muestrasONFueraParque = 0;
    let muestrasOFFFueraParque = 0;
    let muestrasONEnParque = 0;
    let muestrasOFFEnParque = 0;
    const ROTATIVO_SAMPLE_INTERVAL = 15; // segundos por muestra

    for (const muestra of rotativoData) {
        // Verificar si la muestra está dentro de algún segmento fuera de parque
        const estaFueraParque = segmentosFueraParque.some(seg => {
            if (seg.sessionId !== muestra.sessionId) {
                return false;
            }
            const muestraTime = muestra.timestamp.getTime();
            const segStart = seg.startTime.getTime();
            const segEnd = seg.endTime ? seg.endTime.getTime() : segStart;
            return muestraTime >= segStart && muestraTime <= segEnd;
        });

        const estaON = muestra.state === '1' || muestra.state === '2';

        if (estaFueraParque) {
            if (estaON) {
                muestrasONFueraParque++;
            } else {
                muestrasOFFFueraParque++;
            }
        } else {
            if (estaON) {
                muestrasONEnParque++;
            } else {
                muestrasOFFEnParque++;
            }
        }
    }

    console.log('📊 MUESTRAS ROTATIVO:');
    console.log(`   ON fuera de parque: ${muestrasONFueraParque.toLocaleString()}`);
    console.log(`   OFF fuera de parque: ${muestrasOFFFueraParque.toLocaleString()}`);
    console.log(`   ON en parque: ${muestrasONEnParque.toLocaleString()}`);
    console.log(`   OFF en parque: ${muestrasOFFEnParque.toLocaleString()}`);
    console.log('');

    // 6. Calcular tiempo rotativo
    const rotativoSeconds = muestrasONFueraParque * ROTATIVO_SAMPLE_INTERVAL;
    const rotativoPercentage = tiempoFueraParqueSegundos > 0 
        ? (rotativoSeconds / tiempoFueraParqueSegundos) * 100 
        : 0;

    console.log('📊 CÁLCULO DE PORCENTAJE ROTATIVO:');
    console.log(`   Tiempo rotativo ON: ${formatearTiempo(rotativoSeconds)}`);
    console.log(`   Tiempo fuera de parque: ${formatearTiempo(tiempoFueraParqueSegundos)}`);
    console.log(`   Porcentaje: ${rotativoPercentage.toFixed(2)}%`);
    console.log('');

    // 7. Comparar con cálculo desde todas las muestras
    const totalMuestrasON = rotativoData.filter(r => r.state === '1' || r.state === '2').length;
    const totalMuestras = rotativoData.length;
    const porcentajeMuestrasON = totalMuestras > 0 ? (totalMuestrasON / totalMuestras) * 100 : 0;

    console.log('📊 COMPARACIÓN:');
    console.log(`   Porcentaje desde muestras fuera de parque: ${rotativoPercentage.toFixed(2)}%`);
    console.log(`   Porcentaje desde todas las muestras: ${porcentajeMuestrasON.toFixed(2)}%`);
    console.log(`   Diferencia: ${Math.abs(rotativoPercentage - porcentajeMuestrasON).toFixed(2)} puntos porcentuales`);
    console.log('');

    // 8. Verificar si hay problema con el cálculo
    if (rotativoPercentage > 100) {
        console.log('⚠️ PROBLEMA: Porcentaje > 100%');
        console.log(`   Esto indica que rotativoSeconds (${rotativoSeconds}s) > tiempoFueraParque (${tiempoFueraParqueSegundos}s)`);
    } else if (rotativoPercentage > 60) {
        console.log('⚠️ Porcentaje alto (>60%)');
        console.log(`   Esto puede indicar que se están contando muestras incorrectamente`);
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
        await debugPorcentajeRotativoFinal();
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

