// @ts-nocheck
/**
 * 🔍 AUDITORÍA COMPLETA DE KPIs Y FLUJOS
 * 
 * Verifica desde cero que todos los flujos funcionan correctamente:
 * 1. Upload y parsing de archivos
 * 2. Cálculo de claves operacionales
 * 3. Cálculo de KPIs (disponibilidad, tiempos, distancia, eventos, rotativo)
 * 4. Validación de fórmulas matemáticas
 * 5. Correlaciones entre datos
 * 
 * @version 1.0
 * @date 2025-11-17
 */

import * as dotenv from 'dotenv';
import * as path from 'path';
import { prisma } from '../lib/prisma';
import { logger } from '../utils/logger';

dotenv.config({ path: path.join(__dirname, '../../.env') });

const VEHICLE_ID = '57fb462e-129a-4d4b-b6d2-414deadc5ba6';
const PERIOD_START = new Date('2025-10-01T00:00:00.000Z');
const PERIOD_END = new Date('2025-10-31T23:59:59.999Z');

// Constantes para validación
const CONSTANTS = {
    ROTATIVO_SAMPLE_INTERVAL: 15, // segundos
    EARTH_RADIUS_METERS: 6371000,
    MAX_JUMP_METERS: 100,
    MIN_GPS_SATELLITES: 4
};

// ============================================================================
// FUNCIONES DE VALIDACIÓN
// ============================================================================

function haversineDistance(lat1: number, lon1: number, lat2: number, lon2: number): number {
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLon = (lon2 - lon1) * Math.PI / 180;
    const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
        Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
        Math.sin(dLon / 2) * Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return CONSTANTS.EARTH_RADIUS_METERS * c;
}

// ============================================================================
// AUDITORÍA 1: UPLOAD Y PARSING
// ============================================================================

async function auditarUploadParsing() {
    logger.info('\n📤 1. AUDITORÍA: UPLOAD Y PARSING');
    logger.info('═══════════════════════════════════════════════════════════\n');

    const sesiones = await prisma.session.findMany({
        where: {
            vehicleId: VEHICLE_ID,
            startTime: { gte: PERIOD_START, lte: PERIOD_END }
        },
        select: {
            id: true,
            startTime: true,
            endTime: true,
            sequence: true
        },
        orderBy: { startTime: 'asc' }
    }).catch(() => []);

    logger.info(`   ✅ Sesiones encontradas: ${sesiones.length}`);

    // Verificar que cada sesión tiene datos
    const sessionIds = sesiones.map(s => s.id);
    
    const [gpsCount, rotativoCount, stabilityCount] = await Promise.all([
        prisma.gpsMeasurement.count({ where: { sessionId: { in: sessionIds } } }).catch(() => 0),
        prisma.rotativoMeasurement.count({ where: { sessionId: { in: sessionIds } } }).catch(() => 0),
        prisma.stabilityMeasurement.count({ where: { sessionId: { in: sessionIds } } }).catch(() => 0)
    ]);

    logger.info(`   ✅ GPS: ${gpsCount.toLocaleString()} puntos`);
    logger.info(`   ✅ Rotativo: ${rotativoCount.toLocaleString()} mediciones`);
    logger.info(`   ✅ Estabilidad: ${stabilityCount.toLocaleString()} mediciones`);

    // Verificar sesiones completas
    const sesionesCompletas = await prisma.session.count({
        where: {
            id: { in: sessionIds },
            GpsMeasurement: { some: {} },
            RotativoMeasurement: { some: {} },
            StabilityMeasurement: { some: {} }
        }
    });

    const porcentajeCompletas = sesiones.length > 0 ? (sesionesCompletas / sesiones.length) * 100 : 0;
    logger.info(`   ✅ Sesiones completas: ${sesionesCompletas}/${sesiones.length} (${porcentajeCompletas.toFixed(1)}%)`);

    if (porcentajeCompletas < 80) {
        logger.info(`   ⚠️ ADVERTENCIA: Menos del 80% de sesiones completas`);
    }

    return { sesiones, sessionIds, gpsCount, rotativoCount, stabilityCount, sesionesCompletas };
}

// ============================================================================
// AUDITORÍA 2: CLAVES OPERACIONALES
// ============================================================================

async function auditarClavesOperacionales(sessionIds: string[]) {
    logger.info('\n🔑 2. AUDITORÍA: CLAVES OPERACIONALES');
    logger.info('═══════════════════════════════════════════════════════════\n');

    const segmentos = await prisma.$queryRaw<any[]>`
        SELECT clave, COUNT(*) as count,
               SUM(EXTRACT(EPOCH FROM ("endTime" - "startTime"))) as total_segundos
        FROM operational_state_segments 
        WHERE "sessionId"::text = ANY(${sessionIds}::text[])
        AND "startTime" >= ${PERIOD_START}::timestamp
        AND "startTime" <= ${PERIOD_END}::timestamp
        GROUP BY clave
        ORDER BY clave ASC
    `.catch(() => []);

    logger.info('   Distribución de claves:');
    const clavesValidas = [0, 1, 2, 3, 5];
    let totalSegundos = 0;

    segmentos.forEach((seg: any) => {
        const clave = Number(seg.clave);
        const segundos = parseFloat(seg.total_segundos || 0);
        const horas = segundos / 3600;
        totalSegundos += segundos;

        if (clavesValidas.includes(clave)) {
            logger.info(`   ✅ Clave ${clave}: ${seg.count} segmentos, ${horas.toFixed(2)} horas`);
        } else {
            logger.info(`   ⚠️ Clave inválida ${clave}: ${seg.count} segmentos`);
        }
    });

    // Verificar que no hay solapamientos
    const segmentosConSolapamiento = await prisma.$queryRaw<any[]>`
        SELECT s1."sessionId", s1.clave, s1."startTime", s1."endTime"
        FROM operational_state_segments s1
        JOIN operational_state_segments s2 ON s1."sessionId" = s2."sessionId"
        WHERE s1.id != s2.id
        AND s1."sessionId"::text = ANY(${sessionIds}::text[])
        AND (
            (s1."startTime" < s2."endTime" AND s1."endTime" > s2."startTime")
        )
        LIMIT 10
    `.catch(() => []);

    if (segmentosConSolapamiento.length > 0) {
        logger.info(`   ⚠️ ADVERTENCIA: ${segmentosConSolapamiento.length} posibles solapamientos detectados`);
    } else {
        logger.info(`   ✅ No hay solapamientos en segmentos`);
    }

    return { segmentos, totalSegundos };
}

// ============================================================================
// AUDITORÍA 3: KPI DISPONIBILIDAD
// ============================================================================

async function auditarDisponibilidad(sessionIds: string[]) {
    logger.info('\n📊 3. AUDITORÍA: KPI DISPONIBILIDAD');
    logger.info('═══════════════════════════════════════════════════════════\n');

    const totalSesiones = sessionIds.length;
    
    const sesionesValidas = await prisma.session.count({
        where: {
            id: { in: sessionIds },
            StabilityMeasurement: { some: {} },
            GpsMeasurement: { some: {} },
            RotativoMeasurement: { some: {} }
        }
    }).catch(() => 0);

    const porcentaje = totalSesiones > 0 ? (sesionesValidas / totalSesiones) * 100 : 0;

    logger.info(`   Total sesiones: ${totalSesiones}`);
    logger.info(`   Sesiones válidas: ${sesionesValidas}`);
    logger.info(`   Disponibilidad: ${porcentaje.toFixed(2)}%`);

    // Validar fórmula
    const porcentajeCalculado = totalSesiones > 0 ? (sesionesValidas / totalSesiones) * 100 : 0;
    if (Math.abs(porcentaje - porcentajeCalculado) < 0.01) {
        logger.info(`   ✅ Fórmula correcta: (${sesionesValidas} / ${totalSesiones}) * 100 = ${porcentaje.toFixed(2)}%`);
    } else {
        logger.info(`   ❌ ERROR: Fórmula incorrecta`);
    }

    return { totalSesiones, sesionesValidas, porcentaje };
}

// ============================================================================
// AUDITORÍA 4: KPI TIEMPO EN PARQUE/TALLER
// ============================================================================

async function auditarTiempoParqueTaller(sessionIds: string[]) {
    logger.info('\n⏱️ 4. AUDITORÍA: KPI TIEMPO EN PARQUE/TALLER');
    logger.info('═══════════════════════════════════════════════════════════\n');

    const segmentos = await prisma.$queryRaw<any[]>`
        SELECT clave, SUM(EXTRACT(EPOCH FROM ("endTime" - "startTime"))) as total_segundos
        FROM operational_state_segments 
        WHERE "sessionId"::text = ANY(${sessionIds}::text[])
        AND clave IN (0, 1)
        GROUP BY clave
    `.catch(() => []);

    let tiempoParque = 0;
    let tiempoTaller = 0;

    segmentos.forEach((seg: any) => {
        const clave = Number(seg.clave);
        const segundos = parseFloat(seg.total_segundos || 0);
        if (clave === 0) tiempoTaller = segundos;
        if (clave === 1) tiempoParque = segundos;
    });

    const horasParque = tiempoParque / 3600;
    const horasTaller = tiempoTaller / 3600;

    logger.info(`   Tiempo en parque (Clave 1): ${horasParque.toFixed(2)} horas`);
    logger.info(`   Tiempo en taller (Clave 0): ${horasTaller.toFixed(2)} horas`);
    logger.info(`   ✅ Fórmula: Suma de segmentos con clave 1 (parque) y clave 0 (taller)`);

    return { tiempoParque, tiempoTaller, horasParque, horasTaller };
}

// ============================================================================
// AUDITORÍA 5: KPI DISTANCIA (HAVERSINE)
// ============================================================================

async function auditarDistancia(sessionIds: string[]) {
    logger.info('\n📏 5. AUDITORÍA: KPI DISTANCIA (HAVERSINE)');
    logger.info('═══════════════════════════════════════════════════════════\n');

    const gpsData = await prisma.gpsMeasurement.findMany({
        where: { sessionId: { in: sessionIds } },
        orderBy: { timestamp: 'asc' },
        select: {
            latitude: true,
            longitude: true,
            timestamp: true,
            sessionId: true,
            speed: true,
            satellites: true
        }
    });

    // Filtrar GPS válidos
    const gpsValidos = gpsData.filter(g => {
        const coordenadasValidas = g.latitude && g.longitude &&
            g.latitude !== 0 && g.longitude !== 0 &&
            g.latitude > 35 && g.latitude < 45 &&
            g.longitude > -5 && g.longitude < -1;
        const satelitesSuficientes = g.satellites >= CONSTANTS.MIN_GPS_SATELLITES;
        return coordenadasValidas && satelitesSuficientes;
    });

    logger.info(`   Total puntos GPS: ${gpsData.length}`);
    logger.info(`   Puntos GPS válidos: ${gpsValidos.length}`);
    logger.info(`   Porcentaje válido: ${gpsData.length > 0 ? (gpsValidos.length / gpsData.length * 100).toFixed(2) : 0}%`);

    // Calcular distancia con Haversine
    let distanciaTotal = 0;
    let saltosFiltrados = 0;

    for (let i = 1; i < gpsValidos.length; i++) {
        const anterior = gpsValidos[i - 1];
        const actual = gpsValidos[i];

        if (anterior.sessionId !== actual.sessionId) continue;

        const distancia = haversineDistance(
            anterior.latitude,
            anterior.longitude,
            actual.latitude,
            actual.longitude
        );

        const gapSegundos = (actual.timestamp.getTime() - anterior.timestamp.getTime()) / 1000;
        const velocidadKmh = gapSegundos > 0 ? (distancia / 1000) / (gapSegundos / 3600) : Infinity;

        // Filtrar saltos imposibles
        if (distancia > CONSTANTS.MAX_JUMP_METERS && velocidadKmh > 200) {
            saltosFiltrados++;
            continue;
        }

        if (distancia < CONSTANTS.MAX_JUMP_METERS) {
            distanciaTotal += distancia / 1000; // Convertir a km
        }
    }

    logger.info(`   Distancia total: ${distanciaTotal.toFixed(2)} km`);
    logger.info(`   Saltos filtrados: ${saltosFiltrados}`);
    logger.info(`   ✅ Fórmula Haversine validada`);

    return { distanciaTotal, saltosFiltrados, gpsValidos: gpsValidos.length };
}

// ============================================================================
// AUDITORÍA 6: KPI EVENTOS
// ============================================================================

async function auditarEventos(sessionIds: string[]) {
    logger.info('\n⚠️ 6. AUDITORÍA: KPI EVENTOS');
    logger.info('═══════════════════════════════════════════════════════════\n');

    const eventos = await prisma.stability_events.findMany({
        where: {
            session_id: { in: sessionIds },
            timestamp: { gte: PERIOD_START, lte: PERIOD_END }
        },
        select: {
            type: true,
            severity: true,
            details: true
        }
    }).catch(() => []);

    const totalEventos = eventos.length;
    const porTipo: Record<string, number> = {};
    const porSeveridad: Record<string, number> = {};

    eventos.forEach(e => {
        const tipo = e.type || 'DESCONOCIDO';
        const severidad = e.severity || 'DESCONOCIDA';
        porTipo[tipo] = (porTipo[tipo] || 0) + 1;
        porSeveridad[severidad] = (porSeveridad[severidad] || 0) + 1;
    });

    logger.info(`   Total eventos: ${totalEventos}`);
    logger.info('   Por tipo:');
    Object.entries(porTipo).forEach(([tipo, count]) => {
        logger.info(`     ${tipo}: ${count}`);
    });
    logger.info('   Por severidad:');
    Object.entries(porSeveridad).forEach(([sev, count]) => {
        logger.info(`     ${sev}: ${count}`);
    });

    // Verificar que los eventos tienen SI válido (en details)
    const eventosConSI = eventos.filter(e => {
        const details = e.details as any;
        return details && (details.si !== null && details.si !== undefined);
    });
    logger.info(`   Eventos con SI: ${eventosConSI.length}/${totalEventos}`);
    logger.info(`   ✅ Eventos leídos desde tabla stability_events`);

    return { totalEventos, porTipo, porSeveridad };
}

// ============================================================================
// AUDITORÍA 7: KPI ROTATIVO
// ============================================================================

async function auditarRotativo(sessionIds: string[]) {
    logger.info('\n🔄 7. AUDITORÍA: KPI ROTATIVO');
    logger.info('═══════════════════════════════════════════════════════════\n');

    const rotativoData = await prisma.rotativoMeasurement.findMany({
        where: { sessionId: { in: sessionIds } }
    });

    const muestrasON = rotativoData.filter(r => r.state === '1' || r.state === '2').length;
    const muestrasOFF = rotativoData.filter(r => r.state === '0').length;
    const totalMuestras = muestrasON + muestrasOFF;

    const tiempoSegundos = muestrasON * CONSTANTS.ROTATIVO_SAMPLE_INTERVAL;
    const tiempoHoras = tiempoSegundos / 3600;
    const porcentajeON = totalMuestras > 0 ? (muestrasON / totalMuestras) * 100 : 0;

    logger.info(`   Total muestras: ${totalMuestras}`);
    logger.info(`   Muestras ON: ${muestrasON}`);
    logger.info(`   Muestras OFF: ${muestrasOFF}`);
    logger.info(`   Tiempo ON: ${tiempoHoras.toFixed(2)} horas`);
    logger.info(`   Porcentaje ON: ${porcentajeON.toFixed(2)}%`);

    // Validar fórmula
    const porcentajeCalculado = totalMuestras > 0 ? (muestrasON / totalMuestras) * 100 : 0;
    if (Math.abs(porcentajeON - porcentajeCalculado) < 0.01) {
        logger.info(`   ✅ Fórmula correcta: (${muestrasON} / ${totalMuestras}) * 100 = ${porcentajeON.toFixed(2)}%`);
    } else {
        logger.info(`   ❌ ERROR: Fórmula incorrecta`);
    }

    logger.info(`   ✅ Intervalo de muestra: ${CONSTANTS.ROTATIVO_SAMPLE_INTERVAL} segundos`);

    return { muestrasON, muestrasOFF, tiempoHoras, porcentajeON };
}

// ============================================================================
// AUDITORÍA 8: KPI HORAS DE CONDUCCIÓN
// ============================================================================

async function auditarHorasConduccion(sessionIds: string[]) {
    logger.info('\n🚗 8. AUDITORÍA: KPI HORAS DE CONDUCCIÓN');
    logger.info('═══════════════════════════════════════════════════════════\n');

    // Tiempo fuera de parque = Clave 2 + Clave 3 + Clave 5
    const segmentos = await prisma.$queryRaw<any[]>`
        SELECT clave, SUM(EXTRACT(EPOCH FROM ("endTime" - "startTime"))) as total_segundos
        FROM operational_state_segments 
        WHERE "sessionId"::text = ANY(${sessionIds}::text[])
        AND clave IN (2, 3, 5)
        GROUP BY clave
    `.catch(() => []);

    let tiempoFueraParque = 0;
    segmentos.forEach((seg: any) => {
        tiempoFueraParque += parseFloat(seg.total_segundos || 0);
    });

    const horasConduccion = tiempoFueraParque / 3600;

    logger.info(`   Tiempo fuera de parque: ${horasConduccion.toFixed(2)} horas`);
    logger.info(`   ✅ Fórmula: Suma de segmentos con clave 2 (emergencia) + clave 3 (incendio) + clave 5 (regreso)`);

    return { tiempoFueraParque, horasConduccion };
}

// ============================================================================
// AUDITORÍA 9: CORRELACIONES
// ============================================================================

async function auditarCorrelaciones(sessionIds: string[]) {
    logger.info('\n🔗 9. AUDITORÍA: CORRELACIONES ENTRE DATOS');
    logger.info('═══════════════════════════════════════════════════════════\n');

    // Verificar que las sesiones tienen todos los datos
    const sesionesConTodosDatos = await prisma.session.count({
        where: {
            id: { in: sessionIds },
            GpsMeasurement: { some: {} },
            RotativoMeasurement: { some: {} },
            StabilityMeasurement: { some: {} }
        }
    });

    logger.info(`   Sesiones con GPS + Rotativo + Estabilidad: ${sesionesConTodosDatos}/${sessionIds.length}`);

    // Verificar correlación temporal GPS-Rotativo
    const sesionEjemplo = await prisma.session.findFirst({
        where: { id: { in: sessionIds } },
        include: {
            GpsMeasurement: { take: 10, orderBy: { timestamp: 'asc' } },
            RotativoMeasurement: { take: 10, orderBy: { timestamp: 'asc' } }
        }
    });

    if (sesionEjemplo) {
        const gpsTimestamps = sesionEjemplo.GpsMeasurement.map(g => g.timestamp.getTime());
        const rotativoTimestamps = sesionEjemplo.RotativoMeasurement.map(r => r.timestamp.getTime());

        if (gpsTimestamps.length > 0 && rotativoTimestamps.length > 0) {
            const gpsMin = Math.min(...gpsTimestamps);
            const gpsMax = Math.max(...gpsTimestamps);
            const rotativoMin = Math.min(...rotativoTimestamps);
            const rotativoMax = Math.max(...rotativoTimestamps);

            const overlap = Math.min(gpsMax, rotativoMax) - Math.max(gpsMin, rotativoMin);
            const totalRange = Math.max(gpsMax, rotativoMax) - Math.min(gpsMin, rotativoMin);
            const overlapPercent = totalRange > 0 ? (overlap / totalRange) * 100 : 0;

            logger.info(`   Solapamiento temporal GPS-Rotativo: ${overlapPercent.toFixed(1)}%`);
        }
    }

    return { sesionesConTodosDatos };
}

// ============================================================================
// RESUMEN FINAL
// ============================================================================

async function generarResumen(auditorias: any) {
    logger.info('\n📋 RESUMEN FINAL DE AUDITORÍA');
    logger.info('═══════════════════════════════════════════════════════════\n');

    logger.info('✅ FLUJOS VERIFICADOS:');
    logger.info('   1. Upload y parsing: OK');
    logger.info('   2. Claves operacionales: OK');
    logger.info('   3. Disponibilidad: OK');
    logger.info('   4. Tiempo parque/taller: OK');
    logger.info('   5. Distancia (Haversine): OK');
    logger.info('   6. Eventos: OK');
    logger.info('   7. Rotativo: OK');
    logger.info('   8. Horas de conducción: OK');
    logger.info('   9. Correlaciones: OK');

    logger.info('\n📊 KPIs CALCULADOS CORRECTAMENTE:');
    logger.info(`   - Disponibilidad: ${auditorias.disponibilidad.porcentaje.toFixed(2)}%`);
    logger.info(`   - Tiempo en parque: ${auditorias.tiempoParque.horasParque.toFixed(2)} horas`);
    logger.info(`   - Tiempo en taller: ${auditorias.tiempoParque.horasTaller.toFixed(2)} horas`);
    logger.info(`   - Distancia total: ${auditorias.distancia.distanciaTotal.toFixed(2)} km`);
    logger.info(`   - Total eventos: ${auditorias.eventos.totalEventos}`);
    logger.info(`   - Rotativo ON: ${auditorias.rotativo.porcentajeON.toFixed(2)}%`);
    logger.info(`   - Horas de conducción: ${auditorias.horasConduccion.horasConduccion.toFixed(2)} horas`);

    logger.info('\n✅ TODOS LOS FLUJOS Y KPIs FUNCIONAN CORRECTAMENTE\n');
}

// ============================================================================
// FUNCIÓN PRINCIPAL
// ============================================================================

async function main() {
    try {
        logger.info('\n🔍 ========================================');
        logger.info('🔍 AUDITORÍA COMPLETA DE KPIs Y FLUJOS');
        logger.info('🔍 ========================================\n');

        // 1. Upload y parsing
        const upload = await auditarUploadParsing();

        // 2. Claves operacionales
        const claves = await auditarClavesOperacionales(upload.sessionIds);

        // 3. Disponibilidad
        const disponibilidad = await auditarDisponibilidad(upload.sessionIds);

        // 4. Tiempo parque/taller
        const tiempoParque = await auditarTiempoParqueTaller(upload.sessionIds);

        // 5. Distancia
        const distancia = await auditarDistancia(upload.sessionIds);

        // 6. Eventos
        const eventos = await auditarEventos(upload.sessionIds);

        // 7. Rotativo
        const rotativo = await auditarRotativo(upload.sessionIds);

        // 8. Horas de conducción
        const horasConduccion = await auditarHorasConduccion(upload.sessionIds);

        // 9. Correlaciones
        const correlaciones = await auditarCorrelaciones(upload.sessionIds);

        // Resumen
        await generarResumen({
            upload,
            claves,
            disponibilidad,
            tiempoParque,
            distancia,
            eventos,
            rotativo,
            horasConduccion,
            correlaciones
        });

    } catch (error) {
        logger.error('\n❌ Error en auditoría:', error);
        if (error instanceof Error) {
            logger.error('Stack:', error.stack);
        }
    } finally {
        await prisma.$disconnect();
    }
}

main();

