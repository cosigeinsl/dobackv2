/**
 * Servicio de cálculo de KPIs — LEGACY (usado por PDFExportController)
 *
 * @deprecated Este módulo calcula KPIs desde mediciones raw con queries pesados.
 * El sistema AdvancedKPICalculationService ya precomputa estos datos en la ingesta.
 *
 * MIGRACIÓN PENDIENTE:
 * - PDFExportController.ts usa calcularKPIsCompletos() para generar reportes PDF
 * - El output shape es muy específico (states, activity, stability, quality, etc.)
 * - Para migrar: leer de advancedVehicleKPI + formatear al shape esperado por PDFs
 * - Mantener hasta que el sistema de PDF lea de advancedVehicleKPI directamente
 *
 * Consumidores:
 * - controllers/PDFExportController.ts → calcularKPIsCompletos()
 * - scripts/analisis-profundo-doback028-octubre.ts (script de análisis)
 *
 * Calcula KPIs basándose en análisis de 93 archivos reales (sin estimaciones arbitrarias).
 * Cache + cálculos paralelos (~25s para 62 sesiones)
 */

// import { prisma } from '../config/prisma'; // Comentado para usar importación dinámica
import { prisma } from '../lib/prisma';
import { createLogger } from '../utils/logger';
import { calcularTiemposPorClave } from './keyCalculator';
import { kpiCacheService } from './KPICacheService';
import { speedAnalyzer } from './speedAnalyzer';

// Importar configs centralizadas
import { haversineDistance } from '../utils/geo';
import { MADRID_BOUNDS } from '../config/geoBounds';
import { SAMPLE_INTERVALS, GPS_SPEEDS, GPS_QUALITY } from '../config/thresholds';

const logger = createLogger('KPICalculator');

// ============================================================================
// CONSTANTES (Legacy - mantener para compatibilidad, usar configs en su lugar)
// ============================================================================

const CONSTANTS = {
    ROTATIVO_SAMPLE_INTERVAL: SAMPLE_INTERVALS.ROTATIVO,
    GPS_SAMPLE_INTERVAL: SAMPLE_INTERVALS.GPS,
    EARTH_RADIUS_METERS: 6371000, // Legacy
    MAX_JUMP_METERS: GPS_SPEEDS.MAX_JUMP_METERS,
    MIN_GPS_SATELLITES: GPS_QUALITY.MIN_SATELLITES,
    GPS_INTERPOLATION_THRESHOLD: 30 // Legacy - NO en configs
};

// ============================================================================
// UTILIDADES GEOGRÁFICAS
// ============================================================================

/**
 * @deprecated Usar haversineDistance de src/utils/geo.ts
 */
export function haversineDistanceLegacy(
    lat1: number,
    lon1: number,
    lat2: number,
    lon2: number
): number {
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLon = (lon2 - lon1) * Math.PI / 180;

    const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
        Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
        Math.sin(dLon / 2) * Math.sin(dLon / 2);

    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

    return CONSTANTS.EARTH_RADIUS_METERS * c;
}

// ============================================================================
// KPI 1: TIEMPO CON ROTATIVO ENCENDIDO
// ============================================================================

export async function calcularTiempoRotativo(sessionIds: string[]): Promise<{
    tiempo_minutos: number;
    tiempo_horas: number;
    tiempo_formateado: string;
    muestras_on: number;
    muestras_off: number;
    porcentaje_on: number;
}> {

    const rotativoData = await prisma.rotativoMeasurement.findMany({
        where: { sessionId: { in: sessionIds } }
    });

    const muestrasON = rotativoData.filter(r => r.state === '1' || r.state === '2').length;
    const muestrasOFF = rotativoData.filter(r => r.state === '0').length;
    const totalMuestras = muestrasON + muestrasOFF;

    // Cada muestra = 15 segundos
    const tiempoMinutos = (muestrasON * CONSTANTS.ROTATIVO_SAMPLE_INTERVAL) / 60;
    const tiempoHoras = tiempoMinutos / 60;
    const porcentajeON = totalMuestras > 0 ? (muestrasON / totalMuestras) * 100 : 0;

    const h = Math.floor(tiempoHoras);
    const m = Math.floor((tiempoHoras - h) * 60);
    const s = Math.floor(((tiempoHoras - h) * 60 - m) * 60);
    const tiempoFormateado = `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;

    return {
        tiempo_minutos: tiempoMinutos,
        tiempo_horas: tiempoHoras,
        tiempo_formateado: tiempoFormateado,
        muestras_on: muestrasON,
        muestras_off: muestrasOFF,
        porcentaje_on: porcentajeON
    };
}

// ============================================================================
// KPI 2: KILÓMETROS RECORRIDOS
// ============================================================================

export async function calcularKilometrosRecorridos(sessionIds: string[]): Promise<{
    km_total: number;
    km_con_gps: number;
    km_estimados: number;
    puntos_gps_validos: number;
    puntos_gps_invalidos: number;
    porcentaje_cobertura: number;
    gps_quality_alert?: string; // ✅ MODO DIOS: Alerta cuando GPS < 30%
}> {

    const gpsData = await prisma.gpsMeasurement.findMany({
        where: { sessionId: { in: sessionIds } },
        orderBy: { timestamp: 'asc' }
    });

    // Detectar si no hay GPS
    if (gpsData.length === 0) {
        logger.warn('⚠️ Sin datos GPS - KM no calculables');
        return {
            km_total: 0,
            km_con_gps: 0,
            km_estimados: 0,
            puntos_gps_validos: 0,
            puntos_gps_invalidos: 0,
            porcentaje_cobertura: 0,
            gps_quality_alert: 'SIN_GPS'
        };
    }

    // ✅ CORRECCIÓN CRÍTICA: Rechazar GPS fuera de Madrid
    // Solo aceptar GPS dentro de Madrid y alrededores (Comunidad de Madrid)
    // Usar MADRID_BOUNDS desde config centralizada
    const gpsValidos = gpsData.filter(g => {
        const lat = Number(g.latitude);
        const lon = Number(g.longitude);

        // Rechazar coordenadas inválidas o (0,0)
        if (!lat || !lon || lat === 0 || lon === 0 ||
            lat < -90 || lat > 90 || lon < -180 || lon > 180) {
            return false;
        }

        // ✅ SOLO GPS dentro de Madrid: Usar MADRID_BOUNDS desde config
        const dentroMadrid = lat >= MADRID_BOUNDS.minLat && lat <= MADRID_BOUNDS.maxLat && 
                            lon >= MADRID_BOUNDS.minLon && lon <= MADRID_BOUNDS.maxLon;
        if (!dentroMadrid) {
            // Rechazar GPS fuera de Madrid
            return false;
        }

        // GPS dentro de Madrid: Requerir satélites >= 4 o sin info
        const satelites = g.satellites || 0;
        return satelites >= GPS_QUALITY.MIN_SATELLITES || satelites === 0;
    });
    const gpsInvalidos = gpsData.length - gpsValidos.length;

    // Calcular calidad GPS y alertar si es baja
    // Usar thresholds desde config centralizada
    const porcentajeCobertura = gpsData.length > 0 ? (gpsValidos.length / gpsData.length) * 100 : 0;
    let gpsQualityAlert: string | undefined;

    if (porcentajeCobertura < GPS_QUALITY.CRITICAL_COVERAGE_PERCENT) {
        gpsQualityAlert = 'GPS_CRITICO';
        logger.error(`🚨 GPS CRÍTICO: ${porcentajeCobertura.toFixed(1)}% válido (< ${GPS_QUALITY.CRITICAL_COVERAGE_PERCENT}%)`);
    } else if (porcentajeCobertura < GPS_QUALITY.MIN_COVERAGE_PERCENT) {
        gpsQualityAlert = 'GPS_BAJO';
        logger.warn(`⚠️ GPS BAJO: ${porcentajeCobertura.toFixed(1)}% válido (< ${GPS_QUALITY.MIN_COVERAGE_PERCENT}%)`);
    }

    // ✅ CORRECCIÓN CRÍTICA: Eliminar duplicados GPS antes de calcular
    const gpsUnicos = new Map<string, typeof gpsValidos[0]>();
    gpsValidos.forEach(gps => {
        const key = `${gps.sessionId}_${gps.timestamp.toISOString()}_${gps.latitude.toFixed(6)}_${gps.longitude.toFixed(6)}`;
        if (!gpsUnicos.has(key)) {
            gpsUnicos.set(key, gps);
        }
    });
    const gpsSinDuplicados = Array.from(gpsUnicos.values()).sort((a, b) => {
        // Ordenar por sesión y luego por timestamp
        if (a.sessionId !== b.sessionId) {
            return a.sessionId.localeCompare(b.sessionId);
        }
        return a.timestamp.getTime() - b.timestamp.getTime();
    });

    let kmConGPS = 0;
    let kmEstimados = 0;
    let velocidadPromedio = 0;
    let saltosFiltrados = 0;

    for (let i = 1; i < gpsSinDuplicados.length; i++) {
        const anterior = gpsSinDuplicados[i - 1];
        const actual = gpsSinDuplicados[i];

        // ✅ CORRECCIÓN CRÍTICA: Verificar que puntos consecutivos sean de la misma sesión
        if (anterior.sessionId !== actual.sessionId) {
            // Cambio de sesión - no calcular distancia entre sesiones diferentes
            velocidadPromedio = 0; // Resetear velocidad promedio
            continue;
        }

        const distancia = haversineDistance(
            anterior.latitude,
            anterior.longitude,
            actual.latitude,
            actual.longitude
        );

        // Calcular gap temporal
        const gapSegundos = (actual.timestamp.getTime() - anterior.timestamp.getTime()) / 1000;

        // ✅ CORRECCIÓN CRÍTICA: Filtrar saltos imposibles
        // Usar GPS_SPEEDS desde config centralizada
        const velocidadKmh = gapSegundos > 0 ? (distancia / 1000) / (gapSegundos / 3600) : Infinity;
        const esSaltoImposible = distancia > GPS_SPEEDS.MAX_JUMP_METERS && velocidadKmh > GPS_SPEEDS.MAX_VALID;

        if (esSaltoImposible) {
            saltosFiltrados++;
            // No sumar distancia ni interpolar en saltos imposibles
            continue;
        }

        // Filtrar saltos razonables
        if (distancia < GPS_SPEEDS.MAX_JUMP_METERS) {
            kmConGPS += distancia / 1000;

            // Actualizar velocidad promedio solo con velocidades razonables
            if (actual.speed > 0 && actual.speed <= GPS_SPEEDS.MAX_VALID) {
                velocidadPromedio = velocidadPromedio === 0
                    ? actual.speed
                    : (velocidadPromedio + actual.speed) / 2;
            }
        } else if (gapSegundos > CONSTANTS.GPS_INTERPOLATION_THRESHOLD && velocidadPromedio > 0 && velocidadPromedio <= GPS_SPEEDS.MAX_VALID) {
            // Gap largo - interpolar solo si velocidad promedio es razonable
            const kmInterpolados = velocidadPromedio * (gapSegundos / 3600);
            // Limitar interpolación a máximo 5 km por gap
            kmEstimados += Math.min(kmInterpolados, 5);
        }
    }

    if (saltosFiltrados > 0) {
        logger.warn(`⚠️ Filtrados ${saltosFiltrados} saltos GPS imposibles (>{GPS_SPEEDS.MAX_JUMP_METERS}m y >{GPS_SPEEDS.MAX_VALID} km/h)`);
    }

    const kmTotal = kmConGPS + kmEstimados;

    return {
        km_total: Math.round(kmTotal * 100) / 100,
        km_con_gps: Math.round(kmConGPS * 100) / 100,
        km_estimados: Math.round(kmEstimados * 100) / 100,
        puntos_gps_validos: gpsValidos.length,
        puntos_gps_invalidos: gpsInvalidos,
        porcentaje_cobertura: Math.round(porcentajeCobertura * 100) / 100,
        gps_quality_alert: gpsQualityAlert
    };
}

// ============================================================================
// KPI 3: ÍNDICE DE ESTABILIDAD
// ============================================================================

export async function calcularIndiceEstabilidad(sessionIds: string[]): Promise<{
    indice_promedio: number;
    calificacion: string;
    estrellas: string;
    total_muestras: number;
}> {

    const result = await prisma.stabilityMeasurement.aggregate({
        where: { sessionId: { in: sessionIds } },
        _avg: { si: true },
        _count: { si: true }
    });

    const indicePromedio = result._avg.si || 0;
    const totalMuestras = result._count.si || 0;

    let calificacion: string;
    let estrellas: string;

    if (indicePromedio >= 0.90) {
        calificacion = 'EXCELENTE';
        estrellas = '⭐⭐⭐';
    } else if (indicePromedio >= 0.88) {
        calificacion = 'BUENA';
        estrellas = '⭐⭐';
    } else if (indicePromedio >= 0.85) {
        calificacion = 'ACEPTABLE';
        estrellas = '⭐';
    } else {
        calificacion = 'DEFICIENTE';
        estrellas = '⚠️';
    }

    return {
        indice_promedio: Math.round(indicePromedio * 1000) / 1000,
        calificacion,
        estrellas,
        total_muestras: totalMuestras
    };
}

// ============================================================================
// KPI 4: NÚMERO DE INCIDENCIAS
// Movido a eventDetector.ts - usa tabla completa con índice SI
// ============================================================================

// ============================================================================
// KPI 5: VELOCIDADES
// ============================================================================

export async function calcularVelocidades(sessionIds: string[]): Promise<{
    velocidad_maxima: number;
    velocidad_promedio: number;
    total_muestras: number;
}> {

    const gpsData = await prisma.gpsMeasurement.findMany({
        where: {
            sessionId: { in: sessionIds },
            fix: '1',
            speed: { gt: 0 }
        },
        select: { speed: true }
    });

    if (gpsData.length === 0) {
        return {
            velocidad_maxima: 0,
            velocidad_promedio: 0,
            total_muestras: 0
        };
    }

    const velocidades = gpsData.map(g => g.speed);
    const velocidadMaxima = Math.max(...velocidades);
    const velocidadPromedio = velocidades.reduce((a, b) => a + b, 0) / velocidades.length;

    return {
        velocidad_maxima: Math.round(velocidadMaxima * 10) / 10,
        velocidad_promedio: Math.round(velocidadPromedio * 10) / 10,
        total_muestras: gpsData.length
    };
}

// ============================================================================
// KPI 6: HORAS DE CONDUCCIÓN
// ============================================================================

export async function calcularHorasConduccion(sessionIds: string[]): Promise<{
    horas: number;
    horas_formateado: string;
    sesiones_con_movimiento: number;
}> {

    const sessions = await prisma.session.findMany({
        where: { id: { in: sessionIds } },
        include: {
            GpsMeasurement: {
                where: { speed: { gt: 5 } }, // Velocidad > 5 km/h = en movimiento
                select: { id: true, timestamp: true }
            }
        }
    });

    let horasTotales = 0;
    let sesionesConMovimiento = 0;

    for (const session of sessions) {
        if (!session.startTime || !session.endTime) continue;

        const muestrasMovimiento = session.GpsMeasurement.length;

        // ✅ CORRECCIÓN: Calcular tiempo REAL en movimiento basado en muestras GPS
        // Cada muestra GPS = 5 segundos (CONSTANTS.GPS_SAMPLE_INTERVAL)
        // Solo contamos muestras con velocidad > 5 km/h (ya filtradas en el query)
        const tiempoEnMovimientoHoras = (muestrasMovimiento * CONSTANTS.GPS_SAMPLE_INTERVAL) / 3600;

        // Solo contar sesiones con movimiento significativo (>1 minuto)
        if (tiempoEnMovimientoHoras > 0.0167) { // 1 minuto = 0.0167 horas
            horasTotales += tiempoEnMovimientoHoras;
            sesionesConMovimiento++;
        }
    }

    const h = Math.floor(horasTotales);
    const m = Math.floor((horasTotales - h) * 60);
    const s = Math.floor(((horasTotales - h) * 60 - m) * 60);
    const formateado = `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;

    return {
        horas: Math.round(horasTotales * 100) / 100,
        horas_formateado: formateado,
        sesiones_con_movimiento: sesionesConMovimiento
    };
}

// ============================================================================
// KPI 7: DISPONIBILIDAD
// ============================================================================

export async function calcularDisponibilidad(sessionIds: string[]): Promise<{
    porcentaje: number;
    sesiones_validas: number;
    sesiones_totales: number;
}> {
    const totalSesiones = sessionIds.length;

    if (totalSesiones === 0) {
        return {
            porcentaje: 0,
            sesiones_validas: 0,
            sesiones_totales: 0
        };
    }

    // Una sesión es válida si tiene datos de los 3 tipos

    const sesionesValidas = await prisma.session.count({
        where: {
            id: { in: sessionIds },
            StabilityMeasurement: { some: {} },
            GpsMeasurement: { some: {} },
            RotativoMeasurement: { some: {} }
        }
    });

    const porcentaje = (sesionesValidas / totalSesiones) * 100;

    return {
        porcentaje: Math.round(porcentaje * 100) / 100,
        sesiones_validas: sesionesValidas,
        sesiones_totales: totalSesiones
    };
}

// ============================================================================
// KPI 8: CLAVES OPERACIONALES REALES (DESDE BD)
// ============================================================================

export async function calcularClavesOperacionalesReales(sessionIds: string[]): Promise<{
    total_claves: number;
    por_tipo: Record<number, { cantidad: number; duracion_total: number; duracion_promedio: number }>;
    claves_recientes: { id: string; sessionId: string; keyType: number; startTime: Date; endTime: Date; duration: number | null; startLat: null; startLon: null; endLat: null; endLon: null; rotativoState: null; geofenceId: null }[];
}> {
    try {
        if (!sessionIds || sessionIds.length === 0) {
            return {
                total_claves: 0,
                por_tipo: {},
                claves_recientes: []
            };
        }

        // ✅ Obtener claves operacionales de las sesiones (usando operational_state_segments)

        const claves = await prisma.operationalStateSegment.findMany({
            where: {
                sessionId: { in: sessionIds }
            },
            orderBy: {
                startTime: 'desc'
            },
            take: 100 // Últimas 100 claves
        });

        // Calcular estadísticas por tipo
        const por_tipo: Record<number, { cantidad: number; duracion_total: number; duracion_promedio: number }> = {};

        claves.forEach(clave => {
            if (!por_tipo[clave.clave]) {  // ✅ Cambiado keyType → clave
                por_tipo[clave.clave] = {
                    cantidad: 0,
                    duracion_total: 0,
                    duracion_promedio: 0
                };
            }

            por_tipo[clave.clave].cantidad++;  // ✅ Cambiado
            if (clave.durationSeconds) {  // ✅ Cambiado duration → durationSeconds
                por_tipo[clave.clave].duracion_total += clave.durationSeconds;
            }
        });

        // Calcular promedios
        Object.keys(por_tipo).forEach(tipo => {
            const tipoNum = parseInt(tipo);
            if (por_tipo[tipoNum].cantidad > 0) {
                por_tipo[tipoNum].duracion_promedio =
                    por_tipo[tipoNum].duracion_total / por_tipo[tipoNum].cantidad;
            }
        });

        // Claves recientes (últimas 10)
        const claves_recientes = claves.slice(0, 10).map(clave => ({
            id: clave.id,
            sessionId: clave.sessionId,
            keyType: clave.clave,  // ✅ Cambiado
            startTime: clave.startTime,
            endTime: clave.endTime,
            duration: clave.durationSeconds,  // ✅ Cambiado
            startLat: null,  // ✅ No existe en operational_state_segments
            startLon: null,  // ✅ No existe en operational_state_segments
            endLat: null,  // ✅ No existe en operational_state_segments
            endLon: null,  // ✅ No existe en operational_state_segments
            rotativoState: null,  // ✅ No existe en operational_state_segments
            geofenceId: null  // ✅ No existe en operational_state_segments
        }));

        return {
            total_claves: claves.length,
            por_tipo,
            claves_recientes
        };
    } catch (error: unknown) {
        const message = error instanceof Error ? error.message : String(error);
        logger.error('Error calculando claves operacionales', { error: message });
        return {
            total_claves: 0,
            por_tipo: {},
            claves_recientes: []
        };
    }
}

// ============================================================================
// RESUMEN COMPLETO
// ============================================================================

export async function calcularKPIsCompletos(filters: {
    organizationId: string;
    from?: Date;
    to?: Date;
    vehicleIds?: string[];
}): Promise<any> {
    try {
        // ✅ OPTIMIZACIÓN: Verificar cache primero
        const cached = await kpiCacheService.get(filters);
        if (cached) {
            logger.info('KPIs obtenidos desde cache', filters);
            return cached;
        }

        logger.info('Calculando KPIs completos (sin cache)', filters);

        // Construir filtro de sesiones
        const sessionFilter: { organizationId: string; type: { not: 'TRAINING' }; vehicleId?: { in: string[] }; startTime?: { gte?: Date | string; lte?: Date | string } } = {
            organizationId: filters.organizationId,
            type: { not: 'TRAINING' }
        };

        if (filters.vehicleIds && filters.vehicleIds.length > 0) {
            sessionFilter.vehicleId = { in: filters.vehicleIds };
        }

        if (filters.from || filters.to) {
            sessionFilter.startTime = {};
            if (filters.from) sessionFilter.startTime.gte = filters.from;
            if (filters.to) sessionFilter.startTime.lte = filters.to;
        }

        // 🔍 DEBUG: Log del filtro completo
        logger.info('🔍 Filtro de sesiones construido:', {
            organizationId: sessionFilter.organizationId,
            vehicleIds: filters.vehicleIds,
            from: filters.from,
            to: filters.to,
            sessionFilter: JSON.stringify(sessionFilter)
        });

        // Importar prisma dinámicamente

        logger.info('🔍 Prisma importado dinámicamente:', {
            prismaType: typeof prisma,
            prismaExists: !!prisma
        });

        // Obtener sesiones
        const sessions = await prisma.session.findMany({
            where: sessionFilter,
            select: { id: true, startTime: true, endTime: true, vehicleId: true }
        });

        const sessionIds = sessions.map(s => s.id);
        logger.info(`Sesiones encontradas: ${sessionIds.length}`, {
            organizationIdBuscado: sessionFilter.organizationId,
            sessionIds: sessionIds.slice(0, 3)
        });

        if (sessionIds.length === 0) {
            return {
                states: { states: [], total_time_seconds: 0, total_time_formatted: '00:00:00' },
                activity: { km_total: 0, driving_hours: 0, rotativo_on_seconds: 0, rotativo_on_percentage: 0 },
                stability: { total_incidents: 0, critical: 0, moderate: 0, light: 0 },
                quality: { indice_promedio: 0, calificacion: 'SIN DATOS', estrellas: '-' }
            };
        }

        // ✅ LEER EVENTOS DESDE BD (NO calcular en tiempo real)
        // IMPORTANTE: Filtrar eventos solo de las sesiones que pasaron el filtro
        const eventosDB = await prisma.stability_events.findMany({
            where: { session_id: { in: sessionIds } },
            select: { type: true, session_id: true }
        });

        logger.info(`📊 Eventos encontrados en BD para ${sessionIds.length} sesiones: ${eventosDB.length}`);

        // Agrupar eventos por tipo
        const eventosPorTipo: Record<string, number> = {};
        for (const evento of eventosDB) {
            eventosPorTipo[evento.type] = (eventosPorTipo[evento.type] || 0) + 1;
        }

        const eventosDetectados = {
            total: eventosDB.length,
            por_tipo: eventosPorTipo,
            por_severidad: {} // BD no tiene severidad, se calcula en frontend si es necesario
        };

        // Calcular todos los otros KPIs en paralelo
        const [
            tiempoRotativo,
            kilometros,
            velocidades,
            horasConduccion,
            disponibilidad,
            indiceEstabilidad,
            analisisVelocidad,
            clavesOperacionales // ✅ NUEVO: Claves desde BD
        ] = await Promise.all([
            calcularTiempoRotativo(sessionIds),
            calcularKilometrosRecorridos(sessionIds),
            calcularVelocidades(sessionIds),
            calcularHorasConduccion(sessionIds),
            calcularDisponibilidad(sessionIds),
            calcularIndiceEstabilidad(sessionIds),
            speedAnalyzer.analizarVelocidades(sessionIds),
            calcularClavesOperacionalesReales(sessionIds) // ✅ NUEVO
        ]);

        // Calcular duración total de sesiones
        let duracionTotalHoras = 0;
        sessions.forEach(s => {
            if (s.startTime && s.endTime) {
                duracionTotalHoras += (s.endTime.getTime() - s.startTime.getTime()) / (1000 * 60 * 60);
            }
        });

        // Formatear tiempo total
        const formatTime = (hours: number): string => {
            const h = Math.floor(hours);
            const m = Math.floor((hours - h) * 60);
            const s = Math.floor(((hours - h) * 60 - m) * 60);
            return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
        };

        // Calcular tiempos por clave (usando geocercas)
        const tiemposPorClave = await calcularTiemposPorClave(sessionIds);

        const states = {
            states: [
                {
                    key: 0,
                    name: 'Taller',
                    duration_seconds: tiemposPorClave.clave0_segundos,
                    duration_formatted: tiemposPorClave.clave0_formateado,
                    count: Math.floor(tiemposPorClave.clave0_segundos / 60)
                },
                {
                    key: 1,
                    name: 'Operativo en Parque',
                    duration_seconds: tiemposPorClave.clave1_segundos,
                    duration_formatted: tiemposPorClave.clave1_formateado,
                    count: Math.floor(tiemposPorClave.clave1_segundos / 60)
                },
                {
                    key: 2,
                    name: 'Salida en Emergencia',
                    duration_seconds: tiemposPorClave.clave2_segundos,
                    duration_formatted: tiemposPorClave.clave2_formateado,
                    count: Math.floor(tiemposPorClave.clave2_segundos / 60)
                },
                {
                    key: 3,
                    name: 'En Incendio/Emergencia',
                    duration_seconds: tiemposPorClave.clave3_segundos,
                    duration_formatted: tiemposPorClave.clave3_formateado,
                    count: Math.floor(tiemposPorClave.clave3_segundos / 60)
                },
                {
                    key: 5,
                    name: 'Regreso al Parque',
                    duration_seconds: tiemposPorClave.clave5_segundos,
                    duration_formatted: tiemposPorClave.clave5_formateado,
                    count: Math.floor(tiemposPorClave.clave5_segundos / 60)
                }
            ],
            total_time_seconds: tiemposPorClave.total_segundos,
            total_time_formatted: tiemposPorClave.total_formateado,
            time_outside_station: tiemposPorClave.clave2_segundos + tiemposPorClave.clave3_segundos + tiemposPorClave.clave5_segundos,
            time_outside_formatted: formatTime((tiemposPorClave.clave2_segundos + tiemposPorClave.clave3_segundos + tiemposPorClave.clave5_segundos) / 3600)
        };

        // ✅ CORRECCIÓN: Calcular porcentaje de rotativo sobre tiempo FUERA DE PARQUE (claves 2+3+5)
        // No sobre tiempo total, porque el rotativo solo tiene sentido cuando está fuera de parque
        // Fórmula correcta: (Tiempo con rotativo ON) / (Tiempo fuera de parque) * 100
        // Tiempo con rotativo ON = Clave 2 (Emergencia en movimiento) + Clave 3 (Emergencia parado)
        // Tiempo fuera de parque = Clave 2 + Clave 3 + Clave 5 (Fuera de parque sin rotativo)
        const tiempoConRotativo = tiemposPorClave.clave2_segundos + tiemposPorClave.clave3_segundos; // Claves con rotativo encendido
        const tiempoFueraParque = tiemposPorClave.clave2_segundos + tiemposPorClave.clave3_segundos + tiemposPorClave.clave5_segundos; // Tiempo fuera de parque

        let porcentajeRotativoCorrecto = 0;
        if (tiempoFueraParque > 0) {
            porcentajeRotativoCorrecto = (tiempoConRotativo / tiempoFueraParque) * 100;
            // ✅ Asegurar que esté en rango [0, 100]
            porcentajeRotativoCorrecto = Math.min(100, Math.max(0, porcentajeRotativoCorrecto));
        } else if (tiempoConRotativo > 0) {
            // Si hay tiempo con rotativo pero no hay tiempo fuera de parque, es un error de datos
            logger.warn('⚠️ Tiempo con rotativo > 0 pero tiempo fuera de parque = 0. Datos inconsistentes.');
            porcentajeRotativoCorrecto = 0;
        }

        // ✅ LOGGING PARA DEBUG
        logger.info('🔍 DEBUG Porcentaje Rotativo:', {
            clave2_segundos: tiemposPorClave.clave2_segundos,
            clave3_segundos: tiemposPorClave.clave3_segundos,
            clave5_segundos: tiemposPorClave.clave5_segundos,
            tiempoConRotativo_segundos: tiempoConRotativo,
            tiempoFueraParque_segundos: tiempoFueraParque,
            tiempoConRotativo_minutos: Math.round(tiempoConRotativo / 60),
            tiempoFueraParque_minutos: Math.round(tiempoFueraParque / 60),
            porcentajeCalculado: porcentajeRotativoCorrecto.toFixed(2),
            porcentajeAnterior: tiempoRotativo.porcentaje_on,
            formula: `(${Math.round(tiempoConRotativo / 60)} min / ${Math.round(tiempoFueraParque / 60)} min) * 100`,
            sessionIds_count: sessionIds.length
        });

        // ✅ VALIDACIÓN ADICIONAL: Si el porcentaje es 100% pero hay tiempo en clave 5, es un error
        if (porcentajeRotativoCorrecto >= 99.9 && tiemposPorClave.clave5_segundos > 0) {
            logger.warn('⚠️ Porcentaje rotativo = 100% pero hay tiempo en Clave 5. Posible error de cálculo.', {
                porcentaje: porcentajeRotativoCorrecto,
                clave5_segundos: tiemposPorClave.clave5_segundos,
                tiempoConRotativo,
                tiempoFueraParque
            });
        }

        const resultado = {
            states,
            activity: {
                km_total: kilometros.km_total,
                km_con_gps: kilometros.km_con_gps,
                km_estimados: kilometros.km_estimados,
                driving_hours: horasConduccion.horas,
                driving_hours_formatted: horasConduccion.horas_formateado,
                rotativo_on_seconds: Math.round(tiempoRotativo.tiempo_horas * 3600),
                rotativo_on_percentage: Math.round(porcentajeRotativoCorrecto * 10) / 10, // ✅ CORREGIDO: Usar porcentaje sobre tiempo fuera de parque
                rotativo_on_formatted: tiempoRotativo.tiempo_formateado,
                emergency_departures: horasConduccion.sesiones_con_movimiento // Aproximado por ahora
            },
            stability: {
                total_incidents: eventosDetectados.total,
                critical: 0, // TODO: Calcular desde BD si se añade severidad
                high: 0,
                moderate: 0,
                light: 0,
                por_tipo: eventosDetectados.por_tipo
            },
            quality: {
                indice_promedio: indiceEstabilidad.indice_promedio,
                calificacion: indiceEstabilidad.calificacion,
                estrellas: indiceEstabilidad.estrellas,
                total_muestras: indiceEstabilidad.total_muestras
            },
            velocidades: {
                maxima: analisisVelocidad.velocidad_maxima,
                promedio: analisisVelocidad.velocidad_promedio,
                excesos_totales: analisisVelocidad.excesos_totales,
                excesos_graves: analisisVelocidad.excesos_graves,
                excesos_justificados: analisisVelocidad.excesos_justificados
            },
            disponibilidad: {
                porcentaje: disponibilidad.porcentaje,
                sesiones_validas: disponibilidad.sesiones_validas,
                sesiones_totales: disponibilidad.sesiones_totales
            },
            metadata: {
                sesiones_analizadas: sessionIds.length,
                cobertura_gps: kilometros.porcentaje_cobertura,
                puntos_gps_validos: kilometros.puntos_gps_validos,
                puntos_gps_invalidos: kilometros.puntos_gps_invalidos
            },
            // ✅ NUEVO: Claves operacionales reales desde BD
            operationalKeys: {
                total: clavesOperacionales.total_claves,
                porTipo: clavesOperacionales.por_tipo,
                recientes: clavesOperacionales.claves_recientes
            }
        };

        // ✅ OPTIMIZACIÓN: Guardar en cache
        await kpiCacheService.set(filters, resultado);

        return resultado;
    } catch (error) {
        logger.error('Error calculando KPIs completos', error);
        throw error;
    }
}

// ============================================================================
// EXPORTAR FUNCIONES
// ============================================================================

export const kpiCalculator = {
    calcularTiempoRotativo,
    calcularKilometrosRecorridos,
    calcularIndiceEstabilidad,
    calcularVelocidades,
    calcularHorasConduccion,
    calcularDisponibilidad,
    calcularKPIsCompletos
};

