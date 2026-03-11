/**
 * 🔬 ANÁLISIS CRÍTICO EXHAUSTIVO - DOBACK028 OCTUBRE 2025
 * 
 * Análisis detallado y crítico de cada discrepancia encontrada:
 * 1. Kilómetros recorridos - verificar saltos GPS, duplicados, filtros
 * 2. Porcentaje rotativo - verificar muestras ON/OFF, tiempo total
 * 3. Tiempo fuera de parque - verificar claves 2+5, duración
 * 4. Eventos de estabilidad - verificar detección, duplicados, filtros
 * 
 * @version 1.0
 * @date 2025-11-17
 */

import { PrismaClient } from '@prisma/client';
import * as fs from 'fs';
import * as path from 'path';
import * as dotenv from 'dotenv';
import { haversineDistance } from '../services/parsers/gpsUtils';
import { logger } from '../utils/logger';

// Cargar variables de entorno
dotenv.config({ path: path.join(__dirname, '../../.env') });

const prisma = new PrismaClient();

const VEHICLE_ID = '57fb462e-129a-4d4b-b6d2-414deadc5ba6';
const PERIOD_START = new Date('2025-10-01T00:00:00.000Z');
const PERIOD_END = new Date('2025-10-31T23:59:59.999Z');

// ============================================================================
// ANÁLISIS 1: KILÓMETROS RECORRIDOS
// ============================================================================

async function analizarKilometros(sessionIds: string[]) {
    logger.info('\n🔬 ========================================');
    logger.info('🔬 ANÁLISIS CRÍTICO: KILÓMETROS RECORRIDOS');
    logger.info('🔬 ========================================\n');

    const gpsData = await prisma.gpsMeasurement.findMany({
        where: { sessionId: { in: sessionIds } },
        orderBy: { timestamp: 'asc' }
    });

    logger.info(`📊 Total puntos GPS: ${gpsData.length.toLocaleString()}`);

    // Filtrar GPS válidos
    const gpsValidos = gpsData.filter(g => {
        const coordenadasValidas = g.latitude && g.longitude &&
            g.latitude !== 0 && g.longitude !== 0 &&
            g.latitude > 35 && g.latitude < 45 &&
            g.longitude > -5 && g.longitude < -1;
        const satelitesSuficientes = g.satellites >= 4;
        return coordenadasValidas && satelitesSuficientes;
    });

    logger.info(`✅ GPS válidos: ${gpsValidos.length.toLocaleString()}`);
    logger.info(`❌ GPS inválidos: ${(gpsData.length - gpsValidos.length).toLocaleString()}\n`);

    // Analizar saltos GPS
    let saltosGrandes = 0;
    let saltosImposibles = 0;
    let distanciaTotal = 0;
    let distanciaConSaltos = 0;
    const saltos: Array<{ distancia: number; velocidad: number; tiempo: number; lat1: number; lon1: number; lat2: number; lon2: number }> = [];

    for (let i = 1; i < gpsValidos.length; i++) {
        const anterior = gpsValidos[i - 1];
        const actual = gpsValidos[i];

        const distancia = haversineDistance(
            anterior.latitude,
            anterior.longitude,
            actual.latitude,
            actual.longitude
        );

        const tiempoSegundos = (actual.timestamp.getTime() - anterior.timestamp.getTime()) / 1000;
        const velocidadKmh = tiempoSegundos > 0 ? (distancia / 1000) / (tiempoSegundos / 3600) : Infinity;

        distanciaConSaltos += distancia / 1000;

        // Detectar saltos
        if (distancia > 100) { // > 100m
            saltosGrandes++;
            if (velocidadKmh > 200) { // Velocidad imposible
                saltosImposibles++;
                saltos.push({
                    distancia: distancia / 1000,
                    velocidad: velocidadKmh,
                    tiempo: tiempoSegundos,
                    lat1: anterior.latitude,
                    lon1: anterior.longitude,
                    lat2: actual.latitude,
                    lon2: actual.longitude
                });
            }
        }

        // Sumar solo distancias razonables
        if (distancia < 100 && tiempoSegundos > 0 && tiempoSegundos < 300) {
            distanciaTotal += distancia / 1000;
        }
    }

    logger.info(`📏 DISTANCIA TOTAL:`);
    logger.info(`   Sin filtros: ${distanciaConSaltos.toFixed(2)} km`);
    logger.info(`   Con filtros: ${distanciaTotal.toFixed(2)} km`);
    logger.info(`   Saltos grandes (>100m): ${saltosGrandes}`);
    logger.info(`   Saltos imposibles (>200 km/h): ${saltosImposibles}\n`);

    if (saltos.length > 0) {
        logger.info(`⚠️ PRIMEROS 10 SALTOS IMPOSIBLES:`);
        saltos.slice(0, 10).forEach((salto, idx) => {
            logger.info(`   ${idx + 1}. ${salto.distancia.toFixed(2)} km en ${salto.tiempo.toFixed(1)}s = ${salto.velocidad.toFixed(1)} km/h`);
            logger.info(`      Desde: ${salto.lat1.toFixed(6)}, ${salto.lon1.toFixed(6)}`);
            logger.info(`      Hasta: ${salto.lat2.toFixed(6)}, ${salto.lon2.toFixed(6)}`);
        });
        logger.info('');
    }

    // Verificar duplicados
    const coordenadasUnicas = new Set<string>();
    let duplicados = 0;
    gpsValidos.forEach(g => {
        const key = `${g.latitude.toFixed(6)},${g.longitude.toFixed(6)}`;
        if (coordenadasUnicas.has(key)) {
            duplicados++;
        } else {
            coordenadasUnicas.add(key);
        }
    });

    logger.info(`🔄 Duplicados GPS: ${duplicados.toLocaleString()} puntos\n`);

    // Analizar por sesión
    const sesiones = await prisma.session.findMany({
        where: { id: { in: sessionIds } },
        select: { id: true, startTime: true, endTime: true }
    });

    logger.info(`📋 DISTANCIA POR SESIÓN (primeras 10):`);
    for (const sesion of sesiones.slice(0, 10)) {
        const gpsSesion = gpsValidos.filter(g => g.sessionId === sesion.id);
        let distSesion = 0;
        for (let i = 1; i < gpsSesion.length; i++) {
            const dist = haversineDistance(
                gpsSesion[i - 1].latitude,
                gpsSesion[i - 1].longitude,
                gpsSesion[i].latitude,
                gpsSesion[i].longitude
            );
            if (dist < 100) {
                distSesion += dist / 1000;
            }
        }
        logger.info(`   Sesión ${sesion.id.substring(0, 8)}...: ${distSesion.toFixed(2)} km (${gpsSesion.length} puntos)`);
    }
    logger.info('');

    return { distanciaTotal, distanciaConSaltos, saltosImposibles, duplicados };
}

// ============================================================================
// ANÁLISIS 2: PORCENTAJE ROTATIVO
// ============================================================================

async function analizarRotativo(sessionIds: string[]) {
    logger.info('\n🔬 ========================================');
    logger.info('🔬 ANÁLISIS CRÍTICO: PORCENTAJE ROTATIVO');
    logger.info('🔬 ========================================\n');

    const rotativoData = await prisma.rotativoMeasurement.findMany({
        where: { sessionId: { in: sessionIds } },
        orderBy: { timestamp: 'asc' }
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
    const muestrasON_2 = rotativoData.filter(r => r.state === '2').length;
    const muestrasON_5 = rotativoData.filter(r => r.state === '5').length;

    logger.info(`🔍 INTERPRETACIONES:`);
    logger.info(`   ON (estado 1 o 2): ${muestrasON_1.toLocaleString()}`);
    logger.info(`   ON (solo estado 2): ${muestrasON_2.toLocaleString()}`);
    logger.info(`   OFF (estado 0): ${muestrasOFF_0.toLocaleString()}`);
    logger.info(`   Estado 5: ${muestrasON_5.toLocaleString()}\n`);

    // Calcular porcentajes
    const totalMuestras = rotativoData.length;
    const porcentaje1 = totalMuestras > 0 ? (muestrasON_1 / totalMuestras) * 100 : 0;
    const porcentaje2 = totalMuestras > 0 ? (muestrasON_2 / totalMuestras) * 100 : 0;

    logger.info(`📊 PORCENTAJES:`);
    logger.info(`   ON (1 o 2) / Total: ${porcentaje1.toFixed(2)}%`);
    logger.info(`   ON (solo 2) / Total: ${porcentaje2.toFixed(2)}%`);
    logger.info(`   Reporte: 10.2%\n`);

    // Analizar intervalo de muestreo
    if (rotativoData.length > 1) {
        const intervalos: number[] = [];
        for (let i = 1; i < Math.min(100, rotativoData.length); i++) {
            const intervalo = (rotativoData[i].timestamp.getTime() - rotativoData[i - 1].timestamp.getTime()) / 1000;
            if (intervalo > 0 && intervalo < 300) {
                intervalos.push(intervalo);
            }
        }
        const intervaloPromedio = intervalos.reduce((a, b) => a + b, 0) / intervalos.length;
        logger.info(`⏱️ Intervalo promedio entre muestras: ${intervaloPromedio.toFixed(1)} segundos\n`);
    }

    // Verificar duplicados
    const timestampsUnicos = new Set<string>();
    let duplicados = 0;
    rotativoData.forEach(r => {
        const key = r.timestamp.toISOString();
        if (timestampsUnicos.has(key)) {
            duplicados++;
        } else {
            timestampsUnicos.add(key);
        }
    });

    logger.info(`🔄 Duplicados rotativo: ${duplicados.toLocaleString()} muestras\n`);

    return { porcentaje1, porcentaje2, muestrasON_1, muestrasOFF_0, duplicados };
}

// ============================================================================
// ANÁLISIS 3: TIEMPO FUERA DE PARQUE
// ============================================================================

async function analizarTiempoFueraParque(sessionIds: string[]) {
    logger.info('\n🔬 ========================================');
    logger.info('🔬 ANÁLISIS CRÍTICO: TIEMPO FUERA DE PARQUE');
    logger.info('🔬 ========================================\n');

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

    // Calcular tiempo fuera de parque (claves 2 + 5)
    const tiempoClave2 = porClave[2]?.totalSegundos || 0;
    const tiempoClave5 = porClave[5]?.totalSegundos || 0;
    const tiempoTotal = tiempoClave2 + tiempoClave5;

    logger.info(`🏢 TIEMPO FUERA DE PARQUE:`);
    logger.info(`   Clave 2: ${formatearTiempo(tiempoClave2)} (${(tiempoClave2 / 3600).toFixed(2)} horas)`);
    logger.info(`   Clave 5: ${formatearTiempo(tiempoClave5)} (${(tiempoClave5 / 3600).toFixed(2)} horas)`);
    logger.info(`   Total (2+5): ${formatearTiempo(tiempoTotal)} (${(tiempoTotal / 3600).toFixed(2)} horas)`);
    logger.info(`   Reporte: 1d:10h:49m (34.82 horas)\n`);

    // Verificar solapamientos
    const segmentosOrdenados = segmentos.sort((a: any, b: any) => 
        a.startTime.getTime() - b.startTime.getTime()
    );
    let solapamientos = 0;
    for (let i = 1; i < segmentosOrdenados.length; i++) {
        const prev = segmentosOrdenados[i - 1];
        const curr = segmentosOrdenados[i];
        if (curr.startTime < prev.endTime) {
            solapamientos++;
        }
    }

    logger.info(`⚠️ Solapamientos detectados: ${solapamientos}\n`);

    return { tiempoClave2, tiempoClave5, tiempoTotal, solapamientos };
}

// ============================================================================
// ANÁLISIS 4: EVENTOS DE ESTABILIDAD
// ============================================================================

async function analizarEventos(sessionIds: string[]) {
    logger.info('\n🔬 ========================================');
    logger.info('🔬 ANÁLISIS CRÍTICO: EVENTOS DE ESTABILIDAD');
    logger.info('🔬 ========================================\n');

    const eventos = await prisma.stability_events.findMany({
        where: { session_id: { in: sessionIds } },
        orderBy: { timestamp: 'asc' }
    });

    logger.info(`📊 Total eventos: ${eventos.length}\n`);

    // Agrupar por tipo
    const porTipo: Record<string, any[]> = {};
    eventos.forEach(e => {
        const tipo = e.type || 'DESCONOCIDO';
        if (!porTipo[tipo]) porTipo[tipo] = [];
        porTipo[tipo].push(e);
    });

    logger.info(`📊 EVENTOS POR TIPO:`);
    Object.entries(porTipo).forEach(([tipo, lista]) => {
        logger.info(`   ${tipo}: ${lista.length} eventos`);
    });
    logger.info('');

    // Verificar duplicados (mismo timestamp y tipo)
    const eventosUnicos = new Map<string, any>();
    let duplicados = 0;
    eventos.forEach(e => {
        const key = `${e.timestamp.toISOString()}_${e.type}_${e.session_id}`;
        if (eventosUnicos.has(key)) {
            duplicados++;
        } else {
            eventosUnicos.set(key, e);
        }
    });

    logger.info(`🔄 Duplicados (mismo timestamp+tipo+sesión): ${duplicados}\n`);

    // Analizar eventos muy cercanos en el tiempo (posibles duplicados)
    const eventosCercanos: Array<{ evento1: any; evento2: any; diferencia: number }> = [];
    for (let i = 0; i < eventos.length - 1; i++) {
        for (let j = i + 1; j < Math.min(i + 10, eventos.length); j++) {
            const diff = Math.abs(eventos[j].timestamp.getTime() - eventos[i].timestamp.getTime());
            if (diff < 1000 && eventos[i].type === eventos[j].type) { // < 1 segundo
                eventosCercanos.push({
                    evento1: eventos[i],
                    evento2: eventos[j],
                    diferencia: diff
                });
            }
        }
    }

    logger.info(`⚠️ Eventos muy cercanos (<1s, mismo tipo): ${eventosCercanos.length}\n`);

    // Analizar por severidad
    const porSeveridad: Record<string, number> = {};
    eventos.forEach(e => {
        const sev = e.severity || 'DESCONOCIDA';
        porSeveridad[sev] = (porSeveridad[sev] || 0) + 1;
    });

    logger.info(`📊 EVENTOS POR SEVERIDAD:`);
    Object.entries(porSeveridad).forEach(([sev, count]) => {
        logger.info(`   ${sev}: ${count}`);
    });
    logger.info('');

    // Verificar si hay eventos fuera del período
    const eventosFueraPeriodo = eventos.filter(e => 
        e.timestamp < PERIOD_START || e.timestamp > PERIOD_END
    );

    if (eventosFueraPeriodo.length > 0) {
        logger.info(`⚠️ Eventos fuera del período: ${eventosFueraPeriodo.length}\n`);
    }

    return { total: eventos.length, duplicados, eventosCercanos: eventosCercanos.length };
}

// ============================================================================
// UTILIDADES
// ============================================================================

function formatearTiempo(segundos: number): string {
    const horas = Math.floor(segundos / 3600);
    const minutos = Math.floor((segundos % 3600) / 60);
    const segs = Math.floor(segundos % 60);
    return `${horas}h:${minutos}m:${segs}s`;
}

// ============================================================================
// FUNCIÓN PRINCIPAL
// ============================================================================

async function main() {
    logger.info('🔬 ========================================');
    logger.info('🔬 ANÁLISIS CRÍTICO EXHAUSTIVO');
    logger.info('🔬 DOBACK028 - OCTUBRE 2025');
    logger.info('🔬 ========================================\n');

    try {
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
        logger.info(`📋 Sesiones encontradas: ${sessionIds.length}\n`);

        // Ejecutar análisis
        await analizarKilometros(sessionIds);
        await analizarRotativo(sessionIds);
        await analizarTiempoFueraParque(sessionIds);
        await analizarEventos(sessionIds);

        logger.info('\n✅ Análisis crítico completado\n');

    } catch (error) {
        logger.error('\n❌ Error durante el análisis:', error);
        if (error instanceof Error) {
            logger.error('Stack:', error.stack);
        }
    } finally {
        await prisma.$disconnect();
    }
}

// Ejecutar
main()
    .then(() => {
        logger.info('\n✅ Script finalizado exitosamente');
        process.exit(0);
    })
    .catch((error) => {
        logger.error('\n❌ Error fatal:', error);
        if (error instanceof Error) {
            logger.error('Stack:', error.stack);
        }
        process.exit(1);
    });

