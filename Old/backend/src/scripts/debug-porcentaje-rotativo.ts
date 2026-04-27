/**
 * 🔬 DEBUG: PORCENTAJE ROTATIVO
 * 
 * Analiza por qué el porcentaje rotativo muestra 63.2% en lugar de ~40%
 * 
 * @version 1.0
 * @date 2025-11-17
 */

import { PrismaClient } from '@prisma/client';
import * as dotenv from 'dotenv';
import path from 'path';
import { logger } from '../utils/logger';

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const prisma = new PrismaClient();

const VEHICLE_ID = '57fb462e-129a-4d4b-b6d2-414deadc5ba6'; // DOBACK028
const PERIOD_START = new Date('2025-10-01T00:00:00.000Z');
const PERIOD_END = new Date('2025-10-31T23:59:59.999Z');

async function debugPorcentajeRotativo() {
    logger.info('\n🔬 DEBUG: PORCENTAJE ROTATIVO');
    logger.info('═══════════════════════════════════════════════════════════\n');

    // 1. Obtener sesiones del vehículo en el período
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
    logger.info(`📊 Sesiones encontradas: ${sessionIds.length}\n`);

    if (sessionIds.length === 0) {
        logger.info('❌ No se encontraron sesiones');
        return;
    }

    // 2. Obtener segmentos operacionales
    const segmentos = await prisma.operationalStateSegment.findMany({
        where: {
            sessionId: { in: sessionIds }
        },
        select: {
            clave: true,
            startTime: true,
            endTime: true
        }
    });

    logger.info(`📊 Segmentos operacionales: ${segmentos.length}\n`);

    // 3. Calcular duraciones por clave
    const durations: Record<number, number> = { 0: 0, 1: 0, 2: 0, 3: 0, 5: 0 };

    segmentos.forEach(seg => {
        const start = new Date(seg.startTime);
        const end = seg.endTime ? new Date(seg.endTime) : start;
        const duracionSegundos = (end.getTime() - start.getTime()) / 1000;
        
        if (seg.clave === 0 || seg.clave === 1 || seg.clave === 2 || seg.clave === 3 || seg.clave === 5) {
            durations[seg.clave] += duracionSegundos;
        }
    });

    logger.info('📊 DURACIONES POR CLAVE:');
    logger.info(`   Clave 0 (Taller): ${formatearTiempo(durations[0])}`);
    logger.info(`   Clave 1 (Parque): ${formatearTiempo(durations[1])}`);
    logger.info(`   Clave 2 (Emergencia): ${formatearTiempo(durations[2])}`);
    logger.info(`   Clave 3 (Incendio): ${formatearTiempo(durations[3])}`);
    logger.info(`   Clave 5 (Regreso): ${formatearTiempo(durations[5])}`);
    logger.info('');

    // 4. Calcular tiempo fuera de parque y rotativo
    const tiempoFueraParque = durations[2] + durations[3] + durations[5];
    const rotativoSeconds = durations[2] + durations[3];
    const rotativoPercentage = tiempoFueraParque > 0 ? (rotativoSeconds / tiempoFueraParque) * 100 : 0;

    logger.info('📊 CÁLCULO DE PORCENTAJE ROTATIVO:');
    logger.info(`   Tiempo fuera de parque (claves 2+3+5): ${formatearTiempo(tiempoFueraParque)}`);
    logger.info(`   Rotativo ON (claves 2+3): ${formatearTiempo(rotativoSeconds)}`);
    logger.info(`   Rotativo OFF (clave 5): ${formatearTiempo(durations[5])}`);
    logger.info(`   Porcentaje rotativo: ${rotativoPercentage.toFixed(2)}%`);
    logger.info('');

    // 5. Verificar si hay problema con clave 5
    const porcentajeClave5 = tiempoFueraParque > 0 ? (durations[5] / tiempoFueraParque) * 100 : 0;
    logger.info('📊 ANÁLISIS:');
    logger.info(`   Clave 2: ${(durations[2] / tiempoFueraParque * 100).toFixed(2)}% del tiempo fuera de parque`);
    logger.info(`   Clave 3: ${(durations[3] / tiempoFueraParque * 100).toFixed(2)}% del tiempo fuera de parque`);
    logger.info(`   Clave 5: ${porcentajeClave5.toFixed(2)}% del tiempo fuera de parque`);
    logger.info('');

    // 6. Verificar datos de rotativo directamente
    const rotativoData = await prisma.rotativoMeasurement.findMany({
        where: { sessionId: { in: sessionIds } }
    });

    const muestrasON = rotativoData.filter(r => r.state === '1' || r.state === '2').length;
    const muestrasOFF = rotativoData.filter(r => r.state === '0').length;
    const totalMuestras = muestrasON + muestrasOFF;
    const porcentajeRotativoMuestras = totalMuestras > 0 ? (muestrasON / totalMuestras) * 100 : 0;

    logger.info('📊 DATOS ROTATIVO DIRECTOS:');
    logger.info(`   Total muestras: ${totalMuestras.toLocaleString()}`);
    logger.info(`   Muestras ON: ${muestrasON.toLocaleString()} (${porcentajeRotativoMuestras.toFixed(2)}%)`);
    logger.info(`   Muestras OFF: ${muestrasOFF.toLocaleString()} (${(100 - porcentajeRotativoMuestras).toFixed(2)}%)`);
    logger.info('');

    // 7. Comparar
    logger.info('📊 COMPARACIÓN:');
    logger.info(`   Porcentaje desde segmentos: ${rotativoPercentage.toFixed(2)}%`);
    logger.info(`   Porcentaje desde muestras: ${porcentajeRotativoMuestras.toFixed(2)}%`);
    logger.info(`   Diferencia: ${Math.abs(rotativoPercentage - porcentajeRotativoMuestras).toFixed(2)} puntos porcentuales`);
    logger.info('');

    if (Math.abs(rotativoPercentage - porcentajeRotativoMuestras) > 5) {
        logger.info('⚠️ HAY DISCREPANCIA ENTRE SEGMENTOS Y MUESTRAS ROTATIVO');
        logger.info('   Esto puede indicar que los segmentos no reflejan correctamente el estado del rotativo');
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
        await debugPorcentajeRotativo();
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

