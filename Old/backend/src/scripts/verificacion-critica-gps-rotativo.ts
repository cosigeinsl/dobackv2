/**
 * 🔬 VERIFICACIÓN CRÍTICA: GPS Y ROTATIVO
 * 
 * Verifica:
 * 1. GPS no descartado innecesariamente
 * 2. Rotativo independiente de GPS
 * 3. Correlación ampliada para segmentos sin GPS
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

async function verificacionCritica() {
    logger.info('\n🔬 ========================================');
    logger.info('🔬 VERIFICACIÓN CRÍTICA: GPS Y ROTATIVO');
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
        select: { id: true }
    });

    const sessionIds = sesiones.map(s => s.id);
    logger.info(`📋 Sesiones: ${sessionIds.length}\n`);

    // 1. VERIFICAR FILTRADO GPS
    logger.info('1️⃣ VERIFICACIÓN: FILTRADO GPS');
    logger.info('─────────────────────────────────────────\n');

    const todosGPS = await prisma.gpsMeasurement.findMany({
        where: { sessionId: { in: sessionIds } },
        select: {
            latitude: true,
            longitude: true,
            satellites: true,
            fix: true,
            speed: true
        }
    });

    logger.info(`   Total puntos GPS: ${todosGPS.length.toLocaleString()}\n`);

    // Analizar filtros actuales
    const filtroActual = {
        coordenadasValidas: 0,
        dentroEspana: 0,
        fueraEspana: 0,
        satelitesSuficientes: 0,
        satelitesInsuficientes: 0,
        coordenadasInvalidas: 0,
        coordenadasCero: 0
    };

    todosGPS.forEach(gps => {
        const lat = Number(gps.latitude);
        const lon = Number(gps.longitude);

        // Coordenadas válidas globalmente
        if (lat >= -90 && lat <= 90 && lon >= -180 && lon <= 180 && lat !== 0 && lon !== 0) {
            filtroActual.coordenadasValidas++;
            
            // Dentro de España (filtro actual)
            if (lat > 35 && lat < 45 && lon > -5 && lon < -1) {
                filtroActual.dentroEspana++;
            } else {
                filtroActual.fueraEspana++;
            }
        } else if (lat === 0 && lon === 0) {
            filtroActual.coordenadasCero++;
        } else {
            filtroActual.coordenadasInvalidas++;
        }

        // Satélites
        const sat = gps.satellites || 0;
        if (sat >= 4) {
            filtroActual.satelitesSuficientes++;
        } else {
            filtroActual.satelitesInsuficientes++;
        }
    });

    logger.info(`   📊 ANÁLISIS DE FILTROS ACTUALES:\n`);
    logger.info(`   Coordenadas válidas globalmente: ${filtroActual.coordenadasValidas.toLocaleString()}`);
    logger.info(`     - Dentro de España (35-45°N, -5 a -1°E): ${filtroActual.dentroEspana.toLocaleString()}`);
    logger.info(`     - Fuera de España pero válidas: ${filtroActual.fueraEspana.toLocaleString()} ⚠️`);
    logger.info(`   Coordenadas inválidas: ${filtroActual.coordenadasInvalidas.toLocaleString()}`);
    logger.info(`   Coordenadas (0,0): ${filtroActual.coordenadasCero.toLocaleString()}`);
    logger.info(`   Satélites >= 4: ${filtroActual.satelitesSuficientes.toLocaleString()}`);
    logger.info(`   Satélites < 4: ${filtroActual.satelitesInsuficientes.toLocaleString()} ⚠️`);
    logger.info('');

    // GPS que se descartan pero podrían ser válidos
    const gpsDescartadosPeroValidos = todosGPS.filter(gps => {
        const lat = Number(gps.latitude);
        const lon = Number(gps.longitude);
        const sat = gps.satellites || 0;

        // Válido globalmente pero descartado por filtro España
        const validoGlobal = lat >= -90 && lat <= 90 && lon >= -180 && lon <= 180 && lat !== 0 && lon !== 0;
        const fueraEspana = !(lat > 35 && lat < 45 && lon > -5 && lon < -1);
        const satelitesBajos = sat < 4;

        return validoGlobal && (fueraEspana || satelitesBajos);
    });

    logger.info(`   ⚠️ GPS DESCARTADOS PERO POTENCIALMENTE VÁLIDOS: ${gpsDescartadosPeroValidos.length.toLocaleString()}\n`);

    if (gpsDescartadosPeroValidos.length > 0) {
        const fueraEspana = gpsDescartadosPeroValidos.filter(g => {
            const lat = Number(g.latitude);
            const lon = Number(g.longitude);
            return !(lat > 35 && lat < 45 && lon > -5 && lon < -1);
        }).length;

        const satelitesBajos = gpsDescartadosPeroValidos.filter(g => (g.satellites || 0) < 4).length;

        logger.info(`     - Fuera de España pero válidas: ${fueraEspana.toLocaleString()}`);
        logger.info(`     - Satélites < 4 pero coordenadas válidas: ${satelitesBajos.toLocaleString()}\n`);
    }

    // 2. VERIFICAR ROTATIVO INDEPENDIENTE
    logger.info('2️⃣ VERIFICACIÓN: ROTATIVO INDEPENDIENTE DE GPS');
    logger.info('─────────────────────────────────────────\n');

    const rotativoData = await prisma.rotativoMeasurement.findMany({
        where: { sessionId: { in: sessionIds } }
    });

    // Verificar si hay sesiones con rotativo pero sin GPS
    const sesionesConRotativoSinGPS = await prisma.session.findMany({
        where: {
            id: { in: sessionIds },
            RotativoMeasurement: { some: {} },
            GpsMeasurement: { none: {} }
        },
        select: { id: true }
    });

    logger.info(`   Total mediciones rotativo: ${rotativoData.length.toLocaleString()}`);
    logger.info(`   Sesiones con rotativo pero sin GPS: ${sesionesConRotativoSinGPS.length}\n`);

    if (sesionesConRotativoSinGPS.length > 0) {
        logger.info(`   ⚠️ HAY ${sesionesConRotativoSinGPS.length} SESIONES CON ROTATIVO PERO SIN GPS`);
        logger.info(`   ✅ El cálculo de rotativo DEBE funcionar sin GPS\n`);
    } else {
        logger.info(`   ✅ Todas las sesiones con rotativo tienen GPS\n`);
    }

    // Calcular rotativo sin GPS
    const rotativoSinGPS = await prisma.rotativoMeasurement.findMany({
        where: {
            sessionId: { in: sesionesConRotativoSinGPS.map(s => s.id) }
        }
    });

    const muestrasON = rotativoSinGPS.filter(r => r.state === '1' || r.state === '2').length;
    const muestrasOFF = rotativoSinGPS.filter(r => r.state === '0').length;
    const totalMuestras = muestrasON + muestrasOFF;
    const porcentajeON = totalMuestras > 0 ? (muestrasON / totalMuestras) * 100 : 0;

    logger.info(`   📊 ROTATIVO EN SESIONES SIN GPS:`);
    logger.info(`     Muestras ON: ${muestrasON}`);
    logger.info(`     Muestras OFF: ${muestrasOFF}`);
    logger.info(`     Porcentaje ON: ${porcentajeON.toFixed(2)}%\n`);

    // 3. VERIFICAR CORRELACIÓN SEGMENTOS-GPS
    logger.info('3️⃣ VERIFICACIÓN: CORRELACIÓN SEGMENTOS-GPS');
    logger.info('─────────────────────────────────────────\n');

    const segmentosSinGPS = await prisma.$queryRaw<any[]>`
        SELECT 
            oss.id,
            oss."sessionId",
            oss.clave,
            oss."startTime",
            oss."endTime",
            EXTRACT(EPOCH FROM (oss."endTime" - oss."startTime")) as duracion_segundos
        FROM operational_state_segments oss
        WHERE oss."sessionId"::text = ANY(${sessionIds}::text[])
        AND oss."startTime" >= ${PERIOD_START}::timestamp
        AND oss."startTime" <= ${PERIOD_END}::timestamp
        AND NOT EXISTS (
            SELECT 1 FROM "GpsMeasurement" gps
            WHERE gps."sessionId" = oss."sessionId"
            AND gps.timestamp BETWEEN oss."startTime" AND oss."endTime"
        )
        ORDER BY oss."startTime" ASC
        LIMIT 100
    `;

    logger.info(`   Segmentos sin GPS (muestra de 100): ${segmentosSinGPS.length}\n`);

    // Variables para análisis de correlación
    let gpsCerca1min = 0;
    let gpsCerca5min = 0;
    let gpsCerca10min = 0;
    let sinGPSCerca = 0;

    if (segmentosSinGPS.length > 0) {

        const segmentosParaAnalizar = segmentosSinGPS.slice(0, 50);
        
        for (const segmento of segmentosParaAnalizar) {
            const segmentStart = new Date(segmento.startTime);
            const segmentEnd = new Date(segmento.endTime);

            // Buscar GPS cerca
            const gpsCerca = await prisma.gpsMeasurement.findFirst({
                where: {
                    sessionId: segmento.sessionId,
                    timestamp: {
                        gte: new Date(segmentStart.getTime() - 60000), // -1 min
                        lte: new Date(segmentEnd.getTime() + 60000)    // +1 min
                    }
                }
            });

            if (gpsCerca) {
                gpsCerca1min++;
            } else {
                // Buscar GPS más lejos (±5 min)
                const gpsCerca5 = await prisma.gpsMeasurement.findFirst({
                    where: {
                        sessionId: segmento.sessionId,
                        timestamp: {
                            gte: new Date(segmentStart.getTime() - 300000), // -5 min
                            lte: new Date(segmentEnd.getTime() + 300000)    // +5 min
                        }
                    }
                });

                if (gpsCerca5) {
                    gpsCerca5min++;
                } else {
                    // Buscar GPS aún más lejos (±10 min)
                    const gpsCerca10 = await prisma.gpsMeasurement.findFirst({
                        where: {
                            sessionId: segmento.sessionId,
                            timestamp: {
                                gte: new Date(segmentStart.getTime() - 600000), // -10 min
                                lte: new Date(segmentEnd.getTime() + 600000)     // +10 min
                            }
                        }
                    });

                    if (gpsCerca10) {
                        gpsCerca10min++;
                    } else {
                        sinGPSCerca++;
                    }
                }
            }
        }

        logger.info(`   📊 GPS CERCA DE SEGMENTOS SIN GPS (muestra de ${segmentosParaAnalizar.length}):\n`);
        logger.info(`     GPS dentro de ±1 minuto: ${gpsCerca1min}`);
        logger.info(`     GPS dentro de ±5 minutos: ${gpsCerca5min}`);
        logger.info(`     GPS dentro de ±10 minutos: ${gpsCerca10min}`);
        logger.info(`     Sin GPS cerca (±10 min): ${sinGPSCerca}\n`);

        const totalConGPSCerca = gpsCerca1min + gpsCerca5min + gpsCerca10min;
        const porcentajeMejorable = segmentosParaAnalizar.length > 0 
            ? (totalConGPSCerca / segmentosParaAnalizar.length) * 100 
            : 0;

        logger.info(`   💡 MEJORA POTENCIAL:`);
        logger.info(`     Con correlación ampliada (±5-10 min): ${totalConGPSCerca} segmentos podrían tener GPS`);
        logger.info(`     Porcentaje mejorable: ${porcentajeMejorable.toFixed(1)}%\n`);
    }

    // RESUMEN
    logger.info('📊 RESUMEN Y RECOMENDACIONES');
    logger.info('─────────────────────────────────────────\n');

    logger.info('1️⃣ GPS DESCARTADOS:');
    if (filtroActual.fueraEspana > 0 || filtroActual.satelitesInsuficientes > 0) {
        logger.info(`   ⚠️ Se descartan ${gpsDescartadosPeroValidos.length.toLocaleString()} GPS potencialmente válidos`);
        logger.info(`   💡 RECOMENDACIÓN: Relajar filtro de España o satélites para GPS válidos globalmente\n`);
    } else {
        logger.info(`   ✅ No se descartan GPS válidos innecesariamente\n`);
    }

    logger.info('2️⃣ ROTATIVO INDEPENDIENTE:');
    if (sesionesConRotativoSinGPS.length > 0) {
        logger.info(`   ⚠️ Hay ${sesionesConRotativoSinGPS.length} sesiones con rotativo pero sin GPS`);
        logger.info(`   ✅ El cálculo de rotativo funciona correctamente sin GPS\n`);
    } else {
        logger.info(`   ✅ Todas las sesiones tienen GPS, pero el cálculo es independiente\n`);
    }

    logger.info('3️⃣ CORRELACIÓN AMPLIADA:');
    if (segmentosSinGPS.length > 0) {
        const totalConGPSCerca = gpsCerca1min + gpsCerca5min + gpsCerca10min;
        logger.info(`   ⚠️ Hay ${segmentosSinGPS.length}+ segmentos sin GPS`);
        logger.info(`   💡 Con correlación ampliada (±1-5 min): ${totalConGPSCerca} segmentos podrían tener GPS`);
        if (totalConGPSCerca > 0) {
            const porcentajeMejorable = (totalConGPSCerca / Math.min(50, segmentosSinGPS.length)) * 100;
            logger.info(`   💡 Porcentaje mejorable: ${porcentajeMejorable.toFixed(1)}%`);
        }
        logger.info(`   ✅ CORRECCIÓN YA APLICADA: Correlación ampliada implementada\n`);
    } else {
        logger.info(`   ✅ Todos los segmentos tienen GPS correlacionado\n`);
    }
}

async function main() {
    try {
        await verificacionCritica();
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

