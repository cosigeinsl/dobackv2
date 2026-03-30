/**
 * @deprecated ⚠️ LEGACY - NO USAR EN NUEVO CÓDIGO
 * 
 * Este detector es LEGACY y solo debe usarse para:
 * - Análisis de informes offline
 * - Procesamiento histórico
 * 
 * Para generación de eventos en producción, usar SIEMPRE:
 * ```typescript
 * import { EventDetectorWithGPS } from './EventDetectorWithGPS';
 * const detector = new EventDetectorWithGPS();
 * await detector.detectarYGuardarEventos(sessionId);
 * ```
 * 
 * DETECTOR CANÓNICO: EventDetectorWithGPS
 * - Correlaciona estabilidad + GPS + CAN
 * - Usa siValidator (sin si_normalized)
 * - Previene duplicados con constraint único
 * - Usado en todas las rutas y servicios activos
 * 
 * 🚨 SERVICIO DE DETECCIÓN DE EVENTOS DE ESTABILIDAD (LEGACY)
 * Basado en tabla de eventos con índice SI
 * Última actualización: 06/Nov/2025 - Enum severidades centralizado (ChatGPT P3-11)
 * 
 * ⚠️ ACTUALIZACIÓN 2025-01-XX: Todos los servicios han sido migrados a EventDetectorWithGPS.
 * Este archivo se mantiene solo para compatibilidad con código histórico.
 */

import { prisma } from '../lib/prisma';
import type { StabilityMeasurement } from '@prisma/client';
import { Severity, NormalizedSeverity, clasificarSeveridadPorSI, normalizeSI, classifySeverityFromSI } from '../utils/severity';
import { createLogger } from '../utils/logger';

const logger = createLogger('EventDetector');

// ============================================================================
// MANDAMIENTOS M3: UMBRALES Y CONFIGURACIÓN
// ============================================================================

/**
 * MANDAMIENTO M3.1: Solo generar eventos si SI < 0.50
 * MANDAMIENTO M3.2: Umbrales de severidad en [0,1]
 * 
 * ✅ ACTUALIZADO: Ahora usa enum centralizado (types/severity.ts)
 */
const UMBRALES = {
    EVENTO_MAXIMO: 0.50,    // Solo generar eventos si SI < 0.50
    GRAVE: 0.20,            // SI < 0.20
    MODERADA: 0.35,         // 0.20 ≤ SI < 0.35
    LEVE: 0.50              // 0.35 ≤ SI < 0.50
};

/**
 * Normaliza el SI a rango [0, 1]
 * 
 * ✅ REGLA CRÍTICA: El SI ya viene normalizado del parser (RobustStabilityParser)
 * Esta función solo asegura que esté en [0, 1] y maneja casos edge.
 * 
 * Lógica:
 * - Si value > 1 y <= 120: asumir porcentaje (0-100) y dividir por 100
 * - Si value está en [0, 1]: usar directamente (ya está normalizado)
 * - Si value < 0: retornar 0
 * - Si value > 120: retornar 1 (valor inválido, asumir máximo)
 */
function normalizeMeasurementSi(rawSi: unknown): number {
    if (rawSi === null || rawSi === undefined) return 0;
    const value = Number(rawSi);
    if (!Number.isFinite(value)) {
        return 0;
    }

    // Si es porcentaje (1-120), convertir a decimal
    if (value > 1 && value <= 120) {
        return Math.min(Math.max(value / 100, 0), 1);
    }

    // Si es > 120, valor inválido, retornar máximo
    if (value > 120) {
        return 1;
    }

    // Si está en [0, 1], ya está normalizado, usar directamente
    // ✅ NO aplicar lógica de "multiplicar por 100" porque el parser ya normalizó
    if (value >= 0 && value <= 1) {
        return value;
    }

    // Si es negativo, retornar 0
    if (value < 0) {
        return 0;
    }

    // Fallback: clamp a [0, 1]
    return Math.min(Math.max(value, 0), 1);
}

// ============================================================================
// TIPOS (Actualizados según Generador de Informes)
// ============================================================================

export type TipoEvento =
    | 'INCLINACION_LATERAL_EXCESIVA'      // roll > 20° (tipo_vuelco) o roll > 15° (causa_clasica)
    | 'CURVA_ALTA_VELOCIDAD'              // ay > 0.3g, roll < 20°, roll_rate < 10°/s
    | 'MANIOBRA_LATERAL_BRUSCA'          // roll_rate > 15°/s, roll < 10°
    | 'IMPACTO_O_BACHE'                  // az > 1300 mg
    | 'PENDIENTE_O_CABECEO_BRUSCO'       // pitch > 12°
    | 'CARGA_DINAMICA_ELEVADA'           // accmag > 1300 mg
    | 'RIESGO_VUELCO_GENERAL'            // SI < 0.50 pero no cumple otros criterios
    | 'RIESGO_VUELCO' | 'VUELCO_INMINENTE' | 'DERIVA_PELIGROSA' | 'MANIOBRA_BRUSCA'
    | 'CURVA_ESTABLE' | 'CAMBIO_CARGA' | 'DERIVA_LATERAL_SIGNIFICATIVA' | 'ZONA_INESTABLE';

export type Severidad = Severity;
export type SeveridadConNormal = Severity | 'NORMAL';

export interface EventoDetectado {
    tipo: TipoEvento;
    severidad: SeveridadConNormal;
    timestamp: Date;
    sessionId?: string;
    vehicleId?: string;
    lat?: number;
    lon?: number;
    valores: {
        si?: number;
        ax?: number;
        ay?: number;
        az?: number;
        gx?: number;
        gy?: number;
        gz?: number;
        roll?: number;
        pitch?: number;
        velocity?: number;
        cambioGx?: number;
        // Extended metrics added by detector
        duracionS?: number;
        tiempoBajo60?: number;
        tiempoBajo50?: number;
        tiempoBajo30?: number;
        rollMaxAbs?: number;
        ayMaxAbsG?: number;
        rollRateMaxAbs?: number;
        azMax?: number;
        accmagMax?: number;
        timestampMinus?: Date;
        timestampPlus?: Date;
        samplingHz?: number;
    };
    descripcion: string;
    rotativo?: boolean;
    /** Set during GPS correlation pass */
    interpolatedGPS?: boolean;
    /** Rotativo state at event time: 0 = off, 1 = on */
    rotativoState?: 0 | 1;
}

// ============================================================================
// FUNCIONES AUXILIARES (Generador de Informes)
// ============================================================================

/**
 * Encuentra regiones contiguas donde mask == true
 * Basado en doback_detection.py:find_contiguous_regions
 */
function findContiguousRegions(mask: boolean[]): Array<[number, number]> {
    const regions: Array<[number, number]> = [];
    let i = 0;
    const n = mask.length;

    while (i < n) {
        if (mask[i]) {
            let j = i;
            while (j < n && mask[j]) {
                j++;
            }
            regions.push([i, j]);
            i = j;
        } else {
            i++;
        }
    }

    return regions;
}

/**
 * Encuentra mínimos locales en una serie de SI
 * Basado en doback_detection.py:find_local_minima
 * @param siValues - Array de valores SI
 * @param indices - Array de índices originales correspondientes a siValues
 * @param minProminence - Prominencia mínima (0.05 = 5%)
 * @param minDistance - Distancia mínima entre mínimos (en muestras)
 */
function findLocalMinima(
    siValues: number[],
    indices: number[],
    minProminence: number = 0.05,
    minDistance: number = 50
): number[] {
    if (siValues.length < 3 || indices.length !== siValues.length) {
        return [];
    }

    const minima: number[] = [];

    // Buscar mínimos locales
    for (let i = 1; i < siValues.length - 1; i++) {
        // Verificar si es un mínimo local
        if (siValues[i] < siValues[i - 1] && siValues[i] < siValues[i + 1]) {
            // Verificar prominencia: debe haber una subida significativa después
            let prominenceLeft = 0;
            let prominenceRight = 0;

            // Buscar hacia la izquierda
            for (let j = i - 1; j >= 0; j--) {
                if (siValues[j] > siValues[i]) {
                    prominenceLeft = siValues[j] - siValues[i];
                    break;
                }
            }

            // Buscar hacia la derecha
            for (let j = i + 1; j < siValues.length; j++) {
                if (siValues[j] > siValues[i]) {
                    prominenceRight = siValues[j] - siValues[i];
                    break;
                }
            }

            // Si tiene prominencia suficiente en algún lado
            const maxProminence = Math.max(prominenceLeft, prominenceRight);
            if (maxProminence >= minProminence) {
                minima.push(indices[i]);
            }
        }
    }

    // Filtrar mínimos que están muy cerca entre sí (mantener el más bajo)
    if (minima.length <= 1) {
        return minima;
    }

    // Crear mapa de índice original -> valor SI para búsqueda rápida
    const indexToValue = new Map<number, number>();
    for (let i = 0; i < indices.length; i++) {
        indexToValue.set(indices[i], siValues[i]);
    }

    const filteredMinima: number[] = [];
    let i = 0;
    while (i < minima.length) {
        // Buscar grupo de mínimos cercanos
        const group: number[] = [minima[i]];
        let j = i + 1;
        while (j < minima.length && (minima[j] - minima[j - 1]) < minDistance) {
            group.push(minima[j]);
            j++;
        }

        // Mantener el más bajo del grupo
        const groupValues = group.map(idx => indexToValue.get(idx) ?? Infinity);
        const minValue = Math.min(...groupValues);
        const minIdx = group[groupValues.indexOf(minValue)];
        filteredMinima.push(minIdx);

        i = j;
    }

    return filteredMinima;
}

/**
 * Diagnostica el tipo de vuelco según criterios físicos
 * Basado en doback_detection.py:diagnosticar_tipo_vuelco
 */
function diagnosticarTipoVuelco(
    rollMaxAbs: number,
    ayMaxAbsG: number,
    rollRateMaxAbs: number
): TipoEvento {
    const umbrales = {
        roll_critico: 20.0,           // grados
        roll_moderado: 10.0,          // grados
        ay_g_curva: 0.3,              // g
        roll_rate_brusco: 15.0,       // °/s
        roll_rate_curva_max: 10.0     // °/s
    };

    // Regla 1: Inclinación lateral excesiva (estático/cuasiestático)
    if (rollMaxAbs > umbrales.roll_critico) {
        return 'INCLINACION_LATERAL_EXCESIVA';
    }

    // Regla 2: Curva a alta velocidad (dinámico)
    if (ayMaxAbsG > umbrales.ay_g_curva &&
        rollMaxAbs < umbrales.roll_critico &&
        rollRateMaxAbs < umbrales.roll_rate_curva_max) {
        return 'CURVA_ALTA_VELOCIDAD';
    }

    // Regla 3: Maniobra brusca (giro violento)
    if (rollRateMaxAbs > umbrales.roll_rate_brusco &&
        rollMaxAbs < umbrales.roll_moderado) {
        return 'MANIOBRA_LATERAL_BRUSCA';
    }

    // Regla 4: No determinada → RIESGO_VUELCO_GENERAL
    return 'RIESGO_VUELCO_GENERAL';
}

/**
 * Diagnostica la causa clásica (compatibilidad)
 * Basado en doback_detection.py:diagnosticar_causa_clasica
 */
function diagnosticarCausaClasica(
    rollMax: number | null,
    gyMax: number | null,
    azMax: number | null,
    pitchMax: number | null,
    accmagMax: number | null
): TipoEvento {
    const umbrales = {
        roll_clasico: 15.0,      // grados
        gy_clasico: 45.0,        // °/s
        az_bache: 1300.0,        // mg
        pitch_clasico: 12.0,     // grados
        accmag_clasico: 1300.0   // mg
    };

    const safeAbs = (x: number | null): number => {
        if (x === null || isNaN(x)) return 0.0;
        return Math.abs(x);
    };

    // Regla 1
    if (safeAbs(rollMax) > umbrales.roll_clasico) {
        return 'INCLINACION_LATERAL_EXCESIVA';
    }

    // Regla 2
    if (safeAbs(gyMax) > umbrales.gy_clasico) {
        return 'MANIOBRA_LATERAL_BRUSCA';
    }

    // Regla 3
    if (azMax !== null && !isNaN(azMax) && azMax > umbrales.az_bache) {
        return 'IMPACTO_O_BACHE';
    }

    // Regla 4
    if (safeAbs(pitchMax) > umbrales.pitch_clasico) {
        return 'PENDIENTE_O_CABECEO_BRUSCO';
    }

    // Regla 5
    if (accmagMax !== null && !isNaN(accmagMax) && accmagMax > umbrales.accmag_clasico) {
        return 'CARGA_DINAMICA_ELEVADA';
    }

    // Regla 6: No determinada
    return 'RIESGO_VUELCO_GENERAL';
}

/**
 * Clasifica severidad considerando SI mínimo y duración
 * ✅ HÍBRIDO: Umbrales DobackSoft (20/35/50) + Lógica de duración del Generador
 * 
 * Nota: El Generador usa 30% para GRAVE, pero DobackSoft usa 20%.
 * Mantenemos 20% según especificación del usuario.
 */
function clasificarSeveridadConDuracion(
    siMin: number,
    duracionS: number,
    tiempoBajo60: number,
    tiempoBajo50: number,
    tiempoBajo30: number
): Severity {
    // 🔴 GRAVE: SI < 0.20 (DobackSoft) O SI < 0.60 mantenido > 4s (Generador)
    if (siMin < 0.20 || tiempoBajo60 > 4.0) {
        return Severity.GRAVE;
    }

    // 🟡 MODERADA: SI 0.20-0.35 (DobackSoft) durante > 1s bajo 0.50 (Generador)
    if (siMin >= 0.20 && siMin < 0.35) {
        if (tiempoBajo50 > 1.0) {
            return Severity.MODERADA;
        }
        return Severity.MODERADA;
    }

    // 🟢 LEVE: SI 0.35-0.50 (DobackSoft) durante > 1s (Generador)
    if (siMin >= 0.35 && siMin < 0.50) {
        if (duracionS > 1.0) {
            return Severity.LEVE;
        }
        return Severity.LEVE;
    }

    if (siMin < 0.20) return Severity.GRAVE;
    if (siMin < 0.35) return Severity.MODERADA;
    return Severity.LEVE;
}

// ============================================================================
// DETECCIÓN DE EVENTOS SEGÚN TABLA (LEGACY - Mantener por compatibilidad)
// ============================================================================

/**
 * Detectar evento: Riesgo de vuelco
 * Condición: SI < 0.50 (pérdida general de estabilidad)
 * Criticidad: 🔴 < 0.20 | 🟠 0.20-0.35 | 🟡 0.35-0.50 | 🟢 ≥ 0.50
 * MANDAMIENTO M3
 */
function detectarRiesgoVuelco(measurement: StabilityMeasurement): EventoDetectado | null {
    const si = normalizeMeasurementSi(measurement.si);
    measurement.si = si;

    const severidad = clasificarSeveridadPorSI(si);
    if (!severidad) return null; // SI ≥ 0.50 → sin evento

    return {
        tipo: 'RIESGO_VUELCO',
        severidad,
        timestamp: measurement.timestamp,
        valores: { si },
        descripcion: `Pérdida general de estabilidad (SI=${(si * 100).toFixed(1)}%)`
    };
}

/**
 * Detectar evento: Vuelco inminente
 * Condición: SI < 0.10 AND (roll > 10° OR gx > 30°/s)
 * Criticidad: 🔴 Grave (forzado independiente de SI)
 * MANDAMIENTO M3.5
 */
function detectarVuelcoInminente(measurement: StabilityMeasurement): EventoDetectado | null {
    const si = normalizeMeasurementSi(measurement.si);
    measurement.si = si;
    const roll = measurement.roll || 0;
    const gx = measurement.gx || 0;

    if (si < 0.10 && (Math.abs(roll) > 10 || Math.abs(gx) > 30)) {
        return {
            tipo: 'VUELCO_INMINENTE',
            severidad: Severity.GRAVE,
            timestamp: measurement.timestamp,
            valores: { si, roll, gx },
            descripcion: `⚠️ VUELCO INMINENTE: SI=${(si * 100).toFixed(1)}%, Roll=${roll.toFixed(1)}°, gx=${gx.toFixed(1)}°/s`
        };
    }

    return null;
}

/**
 * Detectar evento: Deriva peligrosa
 * Condición: abs(gx) > 45°/s AND SI < 0.50
 * Criticidad: Por SI (M3.2) o GRAVE si sostenido >2s (M3.5)
 * MANDAMIENTO M3
 */
function detectarDerivaPeligrosa(measurement: StabilityMeasurement, sostenido: boolean = false): EventoDetectado | null {
    const gx = measurement.gx || 0;
    const si = normalizeMeasurementSi(measurement.si);
    measurement.si = si;

    // DERIVA PELIGROSA: giro lateral fuerte + estabilidad BAJA
    if (Math.abs(gx) > 45) {
        let severidad: Severity | null = sostenido ? Severity.GRAVE : clasificarSeveridadPorSI(si);
        if (!severidad) return null; // SI ≥ 0.50 → sin evento

        return {
            tipo: 'DERIVA_PELIGROSA',
            severidad,
            timestamp: measurement.timestamp,
            valores: { gx, si },
            descripcion: `Sobreviraje o pérdida de tracción: gx=${gx.toFixed(1)}°/s, SI=${(si * 100).toFixed(1)}%`
        };
    }

    return null;
}

/**
 * Detectar evento: Maniobra brusca
 * Condición: d(gx)/dt > 100°/s² OR |ay| > 3 m/s² (300 mg)
 * Criticidad: Por SI según M3.2
 * MANDAMIENTO M3
 */
function detectarManiobraBrusca(measurement: StabilityMeasurement, gxAnterior?: number): EventoDetectado | null {
    const ay = measurement.ay || 0;
    const gx = measurement.gx || 0;
    const si = normalizeMeasurementSi(measurement.si);
    measurement.si = si;

    // Cambio brusco en giroscopio o aceleración alta
    const cambioGx = gxAnterior !== undefined ? Math.abs(gx - gxAnterior) : 0;
    // ✅ CORRECCIÓN: Umbrales actualizados después de fix escala 100x
    // Ahora ay viene en m/s², no en mg
    const aceleracionAlta = Math.abs(ay) > 3.0; // 3.0 m/s² (antes 300 mg)

    if (cambioGx > 100 || aceleracionAlta) {
        const severidad = clasificarSeveridadPorSI(si);
        if (!severidad) return null; // SI ≥ 0.50 → sin evento

        return {
            tipo: 'MANIOBRA_BRUSCA',
            severidad,
            timestamp: measurement.timestamp,
            valores: { ay, gx, si },
            descripcion: `Frenazo o cambio violento: ay=${ay.toFixed(0)}mg, Δgx=${cambioGx.toFixed(0)}°/s², SI=${si.toFixed(1)}%`
        };
    }

    return null;
}

/**
 * Detectar evento: Curva estable
 * Condición: ay > 2 m/s² (200mg) AND si > 60% AND roll < 8°
 * Criticidad: 🟢 Normal (maniobra controlada y segura)
 */
function detectarCurvaEstable(measurement: StabilityMeasurement): EventoDetectado | null {
    const ay = measurement.ay || 0;
    const siRatio = normalizeMeasurementSi(measurement.si);
    measurement.si = siRatio;
    const si = siRatio * 100;
    const roll = measurement.roll || 0;

    // ✅ CORRECCIÓN: Umbrales actualizados después de fix escala 100x
    if (Math.abs(ay) > 2.0 && si > 60 && Math.abs(roll) < 8) { // 2.0 m/s² (antes 200 mg)
        return {
            tipo: 'CURVA_ESTABLE',
            severidad: 'NORMAL',
            timestamp: measurement.timestamp,
            valores: { ay, si: siRatio, roll },
            descripcion: `✅ Curva controlada: ay=${ay.toFixed(0)}mg, SI=${si.toFixed(1)}%, Roll=${roll.toFixed(1)}°`
        };
    }

    return null;
}

/**
 * Detectar evento: Cambio de carga
 * Condición: Δroll > 10% AND Δsi > 10% AND si < 50%
 * Criticidad: 🟡 Leve | 🟠 Moderada si afecta al SI
 * REGLA: Solo detectar cuando SI resultante < 50%
 */
function detectarCambioCarga(measurement: StabilityMeasurement, anterior: StabilityMeasurement): EventoDetectado | null {
    if (!anterior) return null;

    const roll = measurement.roll || 0;
    const rollAnterior = anterior.roll || 0;
    const si = (measurement.si || 0) * 100;
    const siAnterior = (anterior.si || 0) * 100;

    // FILTRO GLOBAL: Solo detectar cuando SI < 50%
    if (si >= 50) return null;

    const cambioRoll = Math.abs((roll - rollAnterior) / (rollAnterior || 1)) * 100;
    const cambioSI = Math.abs((si - siAnterior) / (siAnterior || 1)) * 100;

    if (cambioRoll > 10 && cambioSI > 10) {
        const severidad: Severity = cambioSI > 20 ? Severity.MODERADA : Severity.LEVE;

        return {
            tipo: 'CAMBIO_CARGA',
            severidad,
            timestamp: measurement.timestamp,
            valores: { roll, si: measurement.si },
            descripcion: `Modificación centro de gravedad: ΔRoll=${cambioRoll.toFixed(1)}%, ΔSI=${cambioSI.toFixed(1)}%`
        };
    }

    return null;
}

/**
 * Detectar evento: Deriva lateral significativa
 * Condición: abs(yaw_rate - ay/v) > 0.15 AND si < 50%
 * Criticidad: 🔴 < 20% | 🟠 20-35% | 🟡 35-50%
 * REGLA: Solo detectar cuando SI < 50%
 */
function detectarDerivaLateral(measurement: StabilityMeasurement, velocity: number = 0): EventoDetectado | null {
    const ay = measurement.ay || 0;
    const gz = measurement.gz || 0; // yaw_rate (velocidad angular en Z)
    const si = (measurement.si || 0) * 100; // Convertir a porcentaje

    // FILTRO GLOBAL: Solo detectar eventos cuando SI < 50%
    if (si >= 50 || velocity < 5) return null;

    // ✅ CORRECCIÓN: ay ya viene en m/s² después de fix escala 100x
    const ay_ms2 = ay; // Ya no necesita conversión

    // Convertir velocidad de km/h a m/s
    const v_ms = velocity / 3.6;

    // Calcular diferencia entre yaw_rate real y esperado
    const yaw_esperado = ay_ms2 / (v_ms || 1);
    const diferencia = Math.abs(gz - yaw_esperado);

    if (diferencia > 0.15) {
        let severidad: Severity;
        if (si < 20) severidad = Severity.GRAVE;
        else if (si >= 20 && si < 35) severidad = Severity.MODERADA;
        else severidad = Severity.LEVE;

        return {
            tipo: 'DERIVA_LATERAL_SIGNIFICATIVA',
            severidad,
            timestamp: measurement.timestamp,
            valores: { ay, gz, velocity, si: measurement.si },
            descripcion: `Deslizamiento lateral: Δ=${diferencia.toFixed(3)}, SI=${si.toFixed(1)}%`
        };
    }

    return null;
}

/**
 * Detectar evento: Zona inestable
 * Condición: Variaciones rápidas en gz y picos en gx AND si < 50%
 * Criticidad: 🟡 Leve (aviso de terreno irregular)
 * REGLA: Solo detectar cuando SI < 50%
 */
function detectarZonaInestable(measurements: StabilityMeasurement[]): EventoDetectado | null {
    if (measurements.length < 5) return null;

    // Analizar últimos 5 puntos
    const ultimos5 = measurements.slice(-5);
    const ultimaMedicion = measurements[measurements.length - 1];
    const si = (ultimaMedicion.si || 0) * 100;

    // FILTRO GLOBAL: Solo detectar cuando SI < 50%
    if (si >= 50) return null;

    const variacionesGz = ultimos5.map((m, i) =>
        i > 0 ? Math.abs(m.gz - ultimos5[i - 1].gz) : 0
    );
    const maxVariacionGz = Math.max(...variacionesGz);
    const picosGx = ultimos5.filter(m => Math.abs(m.gx) > 20).length;

    if (maxVariacionGz > 50 && picosGx >= 3) {
        return {
            tipo: 'ZONA_INESTABLE',
            severidad: Severity.LEVE,
            timestamp: ultimaMedicion.timestamp,
            valores: { gz: ultimaMedicion.gz, gx: ultimaMedicion.gx, si: ultimaMedicion.si },
            descripcion: `Terreno irregular o vibraciones intensas (Δgz=${maxVariacionGz.toFixed(1)}°/s, SI=${si.toFixed(1)}%)`
        };
    }

    return null;
}

// ============================================================================
// DETECTOR PRINCIPAL
// ============================================================================

/**
 * Detecta todos los eventos en un conjunto de mediciones
 * ACTUALIZADO: Incluye lat/lon y metadata de sesión
 */
export async function detectarEventosSesion(sessionId: string): Promise<EventoDetectado[]> {
    // Obtener información de la sesión
    const session = await prisma.session.findUnique({
        where: { id: sessionId },
        select: { vehicleId: true }
    });

    if (!session) {
        logger.warn(`Sesión no encontrada: ${sessionId}`);
        return [];
    }

    const measurements = await prisma.stabilityMeasurement.findMany({
        where: { sessionId },
        orderBy: { timestamp: 'asc' }
    });

    // Obtener mediciones de rotativo para correlacionar
    const rotativoMeasurements = await prisma.rotativoMeasurement.findMany({
        where: { sessionId },
        select: { timestamp: true, state: true }
    });

    const eventos: EventoDetectado[] = [];
    const buffer: StabilityMeasurement[] = [];
    // Para deduplicación: mantener último evento por tipo
    const ultimoEventoPorTipo: Record<string, EventoDetectado | undefined> = {};

    for (let i = 0; i < measurements.length; i++) {
        const m = measurements[i];
        const anterior = i > 0 ? measurements[i - 1] : null;

        buffer.push(m);
        if (buffer.length > 5) buffer.shift();

        // Buscar estado de rotativo más cercano temporalmente
        const rotativoState = rotativoMeasurements.find(
            r => Math.abs(r.timestamp.getTime() - m.timestamp.getTime()) < 5000
        );

        // Detectar cada tipo de evento
        const eventoVuelcoInminente = detectarVuelcoInminente(m);
        const eventoRiesgoVuelco = detectarRiesgoVuelco(m);
        const eventoDerivaPeligrosa = detectarDerivaPeligrosa(m);
        const eventoManiobraBrusca = detectarManiobraBrusca(m, anterior?.gx);
        const eventoCurvaEstable = detectarCurvaEstable(m);
        const eventoCambioCarga = anterior ? detectarCambioCarga(m, anterior) : null;
        const eventoZonaInestable = buffer.length === 5 ? detectarZonaInestable(buffer) : null;

        // Función helper para enriquecer eventos con datos de sesión
        // NOTA: lat/lon se añadirán después mediante correlación con GPS
        const enriquecerEvento = (evento: EventoDetectado | null): EventoDetectado | null => {
            if (!evento) return null;
            return {
                ...evento,
                sessionId,
                vehicleId: session.vehicleId,
                rotativo: rotativoState ? parseInt(rotativoState.state.toString()) > 0 : false
            };
        };

        // Helper para deduplicar por tipo en ventana temporal
        const pushDeduplicado = (ev: EventoDetectado | null) => {
            const enriquecido = enriquecerEvento(ev);
            if (!enriquecido) return;
            const prev = ultimoEventoPorTipo[enriquecido.tipo];
            if (!prev) {
                ultimoEventoPorTipo[enriquecido.tipo] = enriquecido;
                eventos.push(enriquecido);
                return;
            }
            const dt = Math.abs(enriquecido.timestamp.getTime() - prev.timestamp.getTime());
            if (dt <= 3000) {
                // 3s: reemplazar si severidad es mayor
                const orden: Record<SeveridadConNormal, number> = { GRAVE: 3, MODERADA: 2, LEVE: 1, NORMAL: 0 };
                if (orden[enriquecido.severidad] > orden[prev.severidad]) {
                    // sustituir el último del mismo tipo
                    const idx = eventos.lastIndexOf(prev);
                    if (idx >= 0) eventos[idx] = enriquecido;
                    ultimoEventoPorTipo[enriquecido.tipo] = enriquecido;
                }
            } else {
                ultimoEventoPorTipo[enriquecido.tipo] = enriquecido;
                eventos.push(enriquecido);
            }
        };

        // Prioridad: vuelco inminente > otros graves; aplicar deduplicación
        if (eventoVuelcoInminente) pushDeduplicado(eventoVuelcoInminente);
        else if (eventoRiesgoVuelco && eventoRiesgoVuelco.severidad === Severity.GRAVE) pushDeduplicado(eventoRiesgoVuelco);
        else if (eventoDerivaPeligrosa) pushDeduplicado(eventoDerivaPeligrosa);
        else if (eventoManiobraBrusca && eventoManiobraBrusca.severidad !== 'NORMAL') pushDeduplicado(eventoManiobraBrusca);
        else if (eventoCambioCarga) pushDeduplicado(eventoCambioCarga);
        else if (eventoZonaInestable) pushDeduplicado(eventoZonaInestable);
        // eventoCurvaEstable omitido para no saturar
    }

    logger.info(`Eventos detectados en sesión ${sessionId}: ${eventos.length}`);

    // Correlacionar eventos con coordenadas GPS y velocidad
    if (eventos.length > 0) {
        const gpsData = await prisma.gpsMeasurement.findMany({
            where: { sessionId },
            orderBy: { timestamp: 'asc' }
        });

        // Añadir lat/lon a cada evento buscando el GPS MÁS CERCANO en tiempo
        for (const evento of eventos) {
            const timestamp = evento.timestamp.getTime();

            // Buscar GPS MÁS CERCANO (no solo el primero dentro del rango)
            let gpsMatch = null;
            let minDiff = Infinity;

            for (const gps of gpsData) {
                const diff = Math.abs(gps.timestamp.getTime() - timestamp);
                if (diff < 30000 && diff < minDiff) { // Ventana de ±30 segundos
                    minDiff = diff;
                    gpsMatch = gps;
                }
            }

            if (gpsMatch) {
                evento.lat = gpsMatch.latitude;
                evento.lon = gpsMatch.longitude;
                // Velocidad en km/h (datos vienen en km/h)
                evento.valores.velocity = gpsMatch.speed || 0;
                logger.debug(`GPS correlacionado para evento: diff=${minDiff}ms`);
            } else {
                logger.warn(`⚠️ No se encontró GPS para evento en ${evento.timestamp}`);
            }
        }

        // Filtro: descartar eventos que no tengan GPS correlacionado
        const antes = eventos.length;
        for (let i = eventos.length - 1; i >= 0; i--) {
            if (eventos[i].lat === undefined || eventos[i].lon === undefined) {
                logger.warn(`⚠️ Descartando evento ${eventos[i].tipo} sin GPS`);
                eventos.splice(i, 1);
            }
        }
        logger.info(`Eventos con GPS: ${eventos.length}/${antes} (descartados: ${antes - eventos.length})`);
    }

    return eventos;
}

/**
 * Detecta eventos en múltiples sesiones
 */
export async function detectarEventosMasivo(sessionIds: string[]): Promise<{
    total: number;
    por_tipo: Record<TipoEvento, number>;
    por_severidad: Record<SeveridadConNormal, number>;
    eventos: EventoDetectado[];
}> {
    const todosEventos: EventoDetectado[] = [];

    for (const sessionId of sessionIds) {
        const eventos = await detectarEventosSesion(sessionId);
        todosEventos.push(...eventos);
    }

    // Agrupar por tipo
    const porTipo: Record<string, number> = {};
    const porSeveridad: Record<SeveridadConNormal, number> = { GRAVE: 0, MODERADA: 0, LEVE: 0, NORMAL: 0 };

    todosEventos.forEach(e => {
        porTipo[e.tipo] = (porTipo[e.tipo] || 0) + 1;
        porSeveridad[e.severidad]++;
    });

    return {
        total: todosEventos.length,
        por_tipo: porTipo,
        por_severidad: porSeveridad,
        eventos: todosEventos
    };
}

// ============================================================================
// EXPORTAR
// ============================================================================

/**
 * ✅ HELPER: Verificar si un punto está dentro de alguna geocerca (parque o taller)
 * Usa PostGIS para verificación eficiente
 */
async function estaDentroDeGeocerca(
    lat: number,
    lon: number,
    organizationId: string
): Promise<boolean> {
    try {
        // Verificar si el punto está dentro de alguna geocerca activa (parque o taller)
        // Usar PostGIS para verificación eficiente
        const result = await prisma.$queryRaw<Array<{ count: bigint }>>`
            SELECT COUNT(*)::bigint as count
            FROM "Geofence"
            WHERE "organizationId" = ${organizationId}
              AND enabled = true
              AND (
                (type = 'CIRCLE' AND "geometryCenter" IS NOT NULL AND "geometryRadius" IS NOT NULL
                 AND ST_DWithin(
                     ST_SetSRID(ST_MakePoint(${lon}, ${lat}), 4326)::geography,
                     ST_SetSRID(ST_MakePoint((("geometryCenter"->>'lng')::text)::float, (("geometryCenter"->>'lat')::text)::float), 4326)::geography,
                     ("geometryRadius"::float)::int
                 ))
                OR
                (type = 'POLYGON' AND geometry_postgis IS NOT NULL
                 AND ST_IsValid(geometry_postgis)
                 AND ST_Within(
                     ST_SetSRID(ST_MakePoint(${lon}, ${lat}), 4326),
                     geometry_postgis
                 ))
              )
        `;

        const count = result[0]?.count ? Number(result[0].count) : 0;
        return count > 0;
    } catch (error: unknown) {
        logger.warn(`⚠️ Error verificando geocercas para punto (${lat}, ${lon}): ${error instanceof Error ? error.message : String(error)}`);
        // En caso de error, no filtrar (mejor guardar que perder datos)
        return false;
    }
}

/**
 * Detecta y GUARDA eventos en la BD para una sesión
 */
async function detectarYGuardarEventos(sessionId: string): Promise<{ total: number; guardados: number }> {
    try {
        logger.info(`Detectando y guardando eventos para sesión ${sessionId}`);

        // Obtener información de la sesión para organizationId
        const session = await prisma.session.findUnique({
            where: { id: sessionId },
            select: { organizationId: true }
        });

        if (!session) {
            logger.error(`Sesión ${sessionId} no encontrada`);
            return { total: 0, guardados: 0 };
        }

        // Detectar eventos
        const eventos = await detectarEventosSesion(sessionId);

        if (eventos.length === 0) {
            logger.info(`No se detectaron eventos para sesión ${sessionId}`);
            return { total: 0, guardados: 0 };
        }

        // Guardar en BD (modelo correcto: stabilityEvent)
        // MANDAMIENTO M3.6: Persistir details.si SIEMPRE
        let guardados = 0;
        let descartadosPorGeocerca = 0;
        for (const evento of eventos) {
            // ✅ Validar que SI existe antes de guardar
            if (!evento.valores.si && evento.valores.si !== 0) {
                logger.warn(`⚠️ Evento sin SI, no se guardará: ${evento.tipo} en ${evento.timestamp}`);
                continue;
            }

            // ✅ CRÍTICO: NO guardar eventos con SI > 0.50
            const siNormalizado = normalizeSI(evento.valores.si);
            if (siNormalizado === null || siNormalizado > 0.50) {
                logger.debug(`⚠️ Evento con SI > 0.50, no se guardará: SI=${siNormalizado} en ${evento.timestamp}`);
                continue; // NO guardar eventos con SI > 0.50
            }

            // ✅ CRÍTICO: NO guardar eventos sin coordenadas GPS válidas
            if (!evento.lat || !evento.lon || evento.lat === 0 || evento.lon === 0) {
                logger.warn(`⚠️ Evento sin GPS válido, no se guardará: ${evento.tipo} en ${evento.timestamp}`);
                continue;
            }

            // ✅ NUEVO: NO guardar eventos dentro de geocercas (parques o talleres)
            const dentroGeocerca = await estaDentroDeGeocerca(
                evento.lat,
                evento.lon,
                session.organizationId
            );

            if (dentroGeocerca) {
                logger.debug(`🚫 Evento descartado (dentro de geocerca): ${evento.tipo} en (${evento.lat}, ${evento.lon})`);
                descartadosPorGeocerca++;
                continue;
            }

            try {
                // ✅ CORRECCIÓN: Clasificar severidad desde SI usando función canónica
                const severidad = classifySeverityFromSI(siNormalizado);
                if (!severidad) {
                    // SI >= 0.50, no guardar (ya filtrado arriba, pero doble verificación)
                    continue;
                }
                
                // Convertir a minúsculas para guardar en BD
                const finalSeverity = severidad.toLowerCase() as 'grave' | 'moderada' | 'leve';
                
                await prisma.stability_events.create({
                    data: {
                        session_id: sessionId,
                        timestamp: evento.timestamp,
                        type: evento.tipo,
                        severity: finalSeverity, // ✅ CRÍTICO: Guardar severidad en BD
                        lat: evento.lat,
                        lon: evento.lon,
                        speed: evento.valores.velocity || 0,
                        rotativoState: evento.rotativo ? 1 : 0,
                        // ✅ MANDAMIENTO M3.6: details SIEMPRE incluye si
                        details: {
                            si: evento.valores.si,          // ✅ OBLIGATORIO
                            ax: evento.valores.ax,
                            ay: evento.valores.ay,
                            az: evento.valores.az,
                            gx: evento.valores.gx,
                            gy: evento.valores.gy,
                            gz: evento.valores.gz,
                            roll: evento.valores.roll,
                            pitch: evento.valores.pitch,
                            // yaw: evento.valores.yaw, // Campo no disponible en el modelo
                            velocity: evento.valores.velocity,
                            cambioGx: evento.valores.cambioGx
                        }
                    }
                });
                guardados++;
            } catch (error: unknown) {
                // Ignorar duplicados
                const prismaErr = error as { code?: string; message?: string };
                if (!prismaErr.code || prismaErr.code !== 'P2002') {
                    logger.error(`Error guardando evento: ${prismaErr.message}`);
                }
            }
        }

        logger.info(`Guardados ${guardados} eventos de ${eventos.length} detectados para sesión ${sessionId} (${descartadosPorGeocerca} descartados por estar en geocercas)`);
        return { total: eventos.length, guardados };

    } catch (error: unknown) {
        logger.error(`Error en detectarYGuardarEventos: ${error instanceof Error ? error.message : String(error)}`);
        throw error;
    }
}

/**
 * Genera eventos de estabilidad para una sesión completa
 * ✅ SISTEMA HÍBRIDO: Lógica del Generador de Informes + Datos DobackSoft
 * 
 * Características:
 * - Umbral SI < 0.50 (DobackSoft)
 * - Lógica de regiones contiguas y mínimos locales (Generador)
 * - Tipos de eventos del Generador (unificados)
 * - Severidad con duración (DobackSoft + Generador)
 * - Enriquecimiento GPS/rotativo/CAN (DobackSoft)
 * 
 * @param sessionId - ID de la sesión
 * @returns Lista de eventos detectados y guardados
 * 
 * @deprecated Esta función es LEGACY. Usar EventDetectorWithGPS (canónico) en su lugar.
 * - EventDetectorWithGPS es el detector canónico usado en producción
 * - Esta función se mantiene solo para compatibilidad con scripts antiguos
 * - Todos los servicios principales (UploadPostProcessor, AutoSessionProcessor, BulkProcessingService) ya usan EventDetectorWithGPS
 * 
 * @see EventDetectorWithGPS - Detector canónico recomendado
 */
export async function generateStabilityEventsForSession(
    sessionId: string,
    options?: { force?: boolean }
): Promise<EventoDetectado[]> {
    logger.warn('⚠️ [DEPRECATED] generateStabilityEventsForSession está deprecado. Usar EventDetectorWithGPS en su lugar.', { sessionId });
    logger.info('🚨 Generando eventos de estabilidad (Sistema Híbrido - LEGACY)', { sessionId });

    try {
        // 1. Obtener mediciones de estabilidad
        const measurements = await prisma.stabilityMeasurement.findMany({
            where: { sessionId },
            orderBy: { timestamp: 'asc' }
        });

        if (measurements.length === 0) {
            logger.warn('⚠️ Sin mediciones de estabilidad para generar eventos', { sessionId });
            return [];
        }

        logger.info(`📊 Analizando ${measurements.length} mediciones`);

        // ✅ BUG FIX: Filtrar outliers (líneas mal formadas) antes de procesar eventos
        // Agrupar mediciones por timestamp (mismo milisegundo)
        const medicionesPorTimestamp = new Map<number, typeof measurements>();
        for (const m of measurements) {
            const ts = m.timestamp.getTime();
            if (!medicionesPorTimestamp.has(ts)) {
                medicionesPorTimestamp.set(ts, []);
            }
            medicionesPorTimestamp.get(ts)!.push(m);
        }

        // Filtrar mediciones con valores anómalos
        const medicionesValidas: typeof measurements = [];
        for (const [ts, grupo] of medicionesPorTimestamp.entries()) {
            if (grupo.length === 1) {
                // Si solo hay una medición, validar valores básicos
                if (esMedicionValida(grupo[0])) {
                    medicionesValidas.push(grupo[0]);
                }
            } else {
                // Si hay múltiples mediciones en el mismo timestamp, detectar outliers
                const valores = grupo.map(m => ({
                    ax: Math.abs(Number(m.ax) || 0),
                    ay: Math.abs(Number(m.ay) || 0),
                    gx: Math.abs(Number(m.gx) || 0),
                    roll: Math.abs(Number(m.roll) || 0)
                }));

                // Calcular medianas para detectar outliers
                const medianas = {
                    ax: valores.map(v => v.ax).sort((a, b) => a - b)[Math.floor(valores.length / 2)],
                    ay: valores.map(v => v.ay).sort((a, b) => a - b)[Math.floor(valores.length / 2)],
                    gx: valores.map(v => v.gx).sort((a, b) => a - b)[Math.floor(valores.length / 2)],
                    roll: valores.map(v => v.roll).sort((a, b) => a - b)[Math.floor(valores.length / 2)]
                };

                // Descartar mediciones con valores > 3x la mediana (outliers claros)
                for (const m of grupo) {
                    const ax = Math.abs(Number(m.ax) || 0);
                    const ay = Math.abs(Number(m.ay) || 0);
                    const gx = Math.abs(Number(m.gx) || 0);
                    const roll = Math.abs(Number(m.roll) || 0);

                    const esOutlier =
                        (medianas.ax > 0 && ax > medianas.ax * 3) ||
                        (medianas.ay > 0 && ay > medianas.ay * 3) ||
                        (medianas.gx > 0 && gx > medianas.gx * 3) ||
                        (medianas.roll > 0 && roll > medianas.roll * 3);

                    if (!esOutlier && esMedicionValida(m)) {
                        medicionesValidas.push(m);
                    }
                }
            }
        }

        // Función auxiliar para validar valores básicos
        function esMedicionValida(m: typeof measurements[0]): boolean {
            const ax = Math.abs(Number(m.ax) || 0);
            const ay = Math.abs(Number(m.ay) || 0);
            const gx = Math.abs(Number(m.gx) || 0);
            const roll = Math.abs(Number(m.roll) || 0);

            // Valores razonables: ax/ay < 20 m/s², gx < 10000°/s, roll < 90°
            return ax < 20 && ay < 20 && gx < 10000 && roll < 90;
        }

        logger.info(`📊 ${medicionesValidas.length} mediciones válidas (${measurements.length - medicionesValidas.length} outliers descartados)`);

        // 2. ✅ NUEVA LÓGICA: Detección por regiones contiguas (Generador de Informes)
        // Umbral SI < 0.50 (DobackSoft)
        const SI_THRESHOLD = 0.50;
        const MIN_DURATION_S = 0.10; // Duración mínima en segundos
        const VENTANA_DIAGNOSTICO = 5; // ±N muestras alrededor del mínimo
        const MIN_PROMINENCE = 0.05; // 5%

        // ✅ MEJORA: Detectar frecuencia de muestreo real y ajustar MIN_DISTANCE
        let samplingHz = 100; // Default
        if (medicionesValidas.length >= 2) {
            const firstTs = medicionesValidas[0].timestamp.getTime();
            const lastTs = medicionesValidas[medicionesValidas.length - 1].timestamp.getTime();
            const durationTotalS = (lastTs - firstTs) / 1000;
            if (durationTotalS > 0) {
                samplingHz = medicionesValidas.length / durationTotalS;
                // Limitar a rango razonable (10-200 Hz)
                samplingHz = Math.max(10, Math.min(200, samplingHz));
            }
        }
        // MIN_DISTANCE ajustado: 0.5s a la frecuencia detectada
        const MIN_DISTANCE = Math.max(10, Math.round(samplingHz * 0.5));
        logger.info(`📊 Frecuencia de muestreo detectada: ${samplingHz.toFixed(1)} Hz, MIN_DISTANCE: ${MIN_DISTANCE} muestras`);

        // Crear máscara donde SI < threshold
        const mask: boolean[] = medicionesValidas.map(m => {
            const si = normalizeMeasurementSi(m.si);
            return si < SI_THRESHOLD;
        });

        // Encontrar regiones contiguas
        const regions = findContiguousRegions(mask);
        logger.info(`📍 Encontradas ${regions.length} regiones contiguas con SI < ${SI_THRESHOLD}`);

        const eventos: EventoDetectado[] = [];

        // ✅ MEJORA: Función auxiliar para procesar una región
        const procesarRegion = (
            iStart: number,
            iEnd: number,
            durationS: number,
            samplingHz: number,
            minDistance: number
        ): void => {

            // Extraer serie de SI de la región
            const siSegment = medicionesValidas.slice(iStart, iEnd).map(m => normalizeMeasurementSi(m.si));
            const indicesSegment = medicionesValidas.slice(iStart, iEnd).map((_, idx) => iStart + idx);

            // Limpiar NaN
            const validIndices: number[] = [];
            const validSi: number[] = [];
            for (let i = 0; i < siSegment.length; i++) {
                if (!isNaN(siSegment[i]) && siSegment[i] > 0) {
                    validIndices.push(indicesSegment[i]);
                    validSi.push(siSegment[i]);
                }
            }

            if (validSi.length === 0) {
                return; // Cambiar continue por return en función
            }

            // Encontrar mínimos locales
            let localMinimaIndices = findLocalMinima(validSi, validIndices, MIN_PROMINENCE, MIN_DISTANCE);

            // Si no se encuentran mínimos locales, usar el mínimo global
            if (localMinimaIndices.length === 0) {
                const minValue = Math.min(...validSi);
                const minIdx = validSi.indexOf(minValue);
                if (minIdx >= 0) {
                    localMinimaIndices = [validIndices[minIdx]];
                }
            }

            // Procesar cada mínimo local como un evento separado
            for (const idxMin of localMinimaIndices) {
                const measurement = medicionesValidas[idxMin];
                let siMinValue = normalizeMeasurementSi(measurement.si);

                // Validar que si_min no es NaN ni 0
                if (isNaN(siMinValue) || siMinValue === 0) {
                    // Buscar en ventana de ±10 muestras
                    const windowStart = Math.max(iStart, idxMin - 10);
                    const windowEnd = Math.min(iEnd, idxMin + 10);
                    const siWindow = medicionesValidas.slice(windowStart, windowEnd)
                        .map(m => normalizeMeasurementSi(m.si))
                        .filter(si => !isNaN(si) && si > 0);

                    if (siWindow.length > 0) {
                        const minWindowValue = Math.min(...siWindow);
                        const minWindowIdx = siWindow.indexOf(minWindowValue);
                        siMinValue = minWindowValue;
                        // Actualizar idxMin si encontramos mejor valor
                        if (windowStart + minWindowIdx !== idxMin) {
                            continue; // Usar el nuevo índice en la siguiente iteración
                        }
                    } else {
                        continue; // Saltar este mínimo
                    }
                }

                const siMin = siMinValue;
                const tMin = measurement.timestamp;

                // Definir ventana de diagnóstico ±N
                const idxVentanaStart = Math.max(0, idxMin - VENTANA_DIAGNOSTICO);
                const idxVentanaEnd = Math.min(medicionesValidas.length, idxMin + VENTANA_DIAGNOSTICO + 1);
                const ventanaMeasurements = medicionesValidas.slice(idxVentanaStart, idxVentanaEnd);

                // ✅ MEJORA: Guardar timestamps de la ventana para visualización
                const tMinus = medicionesValidas[idxVentanaStart].timestamp;
                const tPlus = medicionesValidas[Math.min(idxVentanaEnd - 1, medicionesValidas.length - 1)].timestamp;

                // ✅ MEJORA: Validación de datos faltantes - usar valores del mínimo si faltan en ventana
                const rollValues = ventanaMeasurements.length > 0
                    ? ventanaMeasurements.map(m => Number(m.roll) || 0)
                    : [Number(measurement.roll) || 0];
                const ayValuesMs2 = ventanaMeasurements.length > 0
                    ? ventanaMeasurements.map(m => Number(m.ay) || 0)
                    : [Number(measurement.ay) || 0];
                const gyValues = ventanaMeasurements.length > 0
                    ? ventanaMeasurements.map(m => Number(m.gy) || 0)
                    : [Number(measurement.gy) || 0];
                const pitchValues = ventanaMeasurements.length > 0
                    ? ventanaMeasurements.map(m => Number(m.pitch) || 0)
                    : [Number(measurement.pitch) || 0];

                // Calcular métricas en la ventana (ya validadas arriba)
                const rollAbsValues = rollValues.map(Math.abs);
                const rollMaxAbs = Math.max(...rollAbsValues);
                // ✅ FIX: Encontrar índice del máximo absoluto y obtener valor con signo
                const idxRollMax = rollAbsValues.indexOf(rollMaxAbs);
                const rollMaxSigned = idxRollMax >= 0 ? rollValues[idxRollMax] : 0;

                // ay: convertir de m/s² a g (backend usa m/s², generador espera g)
                const ayAbsValues = ayValuesMs2.map(Math.abs);
                const ayMaxAbsMs2 = Math.max(...ayAbsValues);
                const ayMaxAbsG = ayMaxAbsMs2 / 9.81; // Convertir m/s² a g

                // gy = roll_rate (°/s)
                const gyAbsValues = gyValues.map(Math.abs);
                const rollRateMaxAbs = Math.max(...gyAbsValues);
                // ✅ FIX: Encontrar índice del máximo absoluto y obtener valor con signo
                const idxGyMax = gyAbsValues.indexOf(rollRateMaxAbs);
                const gyMaxSigned = idxGyMax >= 0 ? gyValues[idxGyMax] : 0;

                // pitch (grados)
                const pitchAtMin = Number(measurement.pitch) || 0;
                const pitchMaxAbs = Math.max(...pitchValues.map(Math.abs));

                // az (mg) - Backend puede estar en m/s², convertir si es necesario
                // ✅ MEJORA: Validar datos faltantes
                const azValues = ventanaMeasurements.length > 0
                    ? ventanaMeasurements.map(m => {
                        const az = Number(m.az) || 0;
                        // Si az < 100, probablemente está en m/s², convertir a mg
                        return Math.abs(az) < 100 ? az * 1000 : az;
                    })
                    : [Math.abs(Number(measurement.az) || 0) < 100
                        ? (Number(measurement.az) || 0) * 1000
                        : (Number(measurement.az) || 0)];
                const azMax = azValues.length > 0 ? Math.max(...azValues) : null;

                // accmag (mg) - Similar a az
                // ✅ MEJORA: Validar datos faltantes
                const accmagValues = ventanaMeasurements.length > 0
                    ? ventanaMeasurements.map(m => {
                        // accmag puede no estar en measurement, calcular si es necesario
                        const ax = Number(m.ax) || 0;
                        const ay = Number(m.ay) || 0;
                        const az = Number(m.az) || 0;
                        const accmag = Math.sqrt(ax * ax + ay * ay + az * az);
                        // Si accmag < 100, probablemente está en m/s², convertir a mg
                        return accmag < 100 ? accmag * 1000 : accmag;
                    })
                    : (() => {
                        const ax = Number(measurement.ax) || 0;
                        const ay = Number(measurement.ay) || 0;
                        const az = Number(measurement.az) || 0;
                        const accmag = Math.sqrt(ax * ax + ay * ay + az * az);
                        return [accmag < 100 ? accmag * 1000 : accmag];
                    })();
                const accmagMax = accmagValues.length > 0 ? Math.max(...accmagValues) : null;

                // Calcular tiempos bajo diferentes umbrales
                // ✅ FIX: Usar segmento completo de la región, no solo validSi
                const siSegmentCompleto = medicionesValidas.slice(iStart, iEnd).map(m => normalizeMeasurementSi(m.si));
                const siSegmentCompletoValido = siSegmentCompleto.filter(si => !isNaN(si) && si > 0);

                // Calcular dt_mean basado en duración real y número de muestras
                const nMuestras = siSegmentCompletoValido.length;
                const dtMean = nMuestras > 1 ? durationS / (nMuestras - 1) : durationS / Math.max(nMuestras, 1);

                const tiempoBajo70 = siSegmentCompletoValido.filter(si => si < 0.70).length * dtMean;
                const tiempoBajo60 = siSegmentCompletoValido.filter(si => si < 0.60).length * dtMean;
                const tiempoBajo50 = siSegmentCompletoValido.filter(si => si < 0.50).length * dtMean;
                const tiempoBajo30 = siSegmentCompletoValido.filter(si => si < 0.30).length * dtMean;

                // Diagnóstico de tipo de vuelco (nuevo)
                const tipoVuelco = diagnosticarTipoVuelco(rollMaxAbs, ayMaxAbsG, rollRateMaxAbs);

                // Diagnóstico clásico (compatibilidad)
                const causaClasica = diagnosticarCausaClasica(
                    rollMaxSigned,
                    gyMaxSigned,
                    azMax,
                    pitchAtMin,
                    accmagMax
                );

                // Usar tipo_vuelco como tipo principal, fallback a causa_clasica si es "No determinada"
                const tipoEvento: TipoEvento = tipoVuelco === 'RIESGO_VUELCO_GENERAL'
                    ? causaClasica
                    : tipoVuelco;

                // Clasificar severidad con duración
                const severidad = clasificarSeveridadConDuracion(
                    siMin,
                    durationS,
                    tiempoBajo60,
                    tiempoBajo50,
                    tiempoBajo30
                );

                // Crear evento
                const evento: EventoDetectado = {
                    tipo: tipoEvento,
                    severidad,
                    timestamp: tMin,
                    sessionId,
                    valores: {
                        si: siMin,
                        roll: rollMaxSigned,
                        ay: ayMaxAbsMs2, // Guardar en m/s²
                        gy: gyMaxSigned,
                        pitch: pitchAtMin,
                        az: azMax ? azMax / 1000 : undefined, // Convertir mg a m/s² para guardar
                        gx: ventanaMeasurements.length > 0
                            ? ventanaMeasurements.map(m => Number(m.gx) || 0)[0]
                            : (Number(measurement.gx) || 0),
                        gz: ventanaMeasurements.length > 0
                            ? ventanaMeasurements.map(m => Number(m.gz) || 0)[0]
                            : (Number(measurement.gz) || 0),
                        ax: ventanaMeasurements.length > 0
                            ? ventanaMeasurements.map(m => Number(m.ax) || 0)[0]
                            : (Number(measurement.ax) || 0),
                        // ✅ MEJORA: Guardar métricas adicionales para análisis
                        duracionS: durationS,
                        tiempoBajo60: tiempoBajo60,
                        tiempoBajo50: tiempoBajo50,
                        tiempoBajo30: tiempoBajo30,
                        rollMaxAbs: rollMaxAbs,
                        ayMaxAbsG: ayMaxAbsG,
                        rollRateMaxAbs: rollRateMaxAbs,
                        azMax: azMax,
                        accmagMax: accmagMax,
                        // ✅ MEJORA: Timestamps de ventana para visualización
                        timestampMinus: tMinus,
                        timestampPlus: tPlus,
                        // ✅ MEJORA: Información de frecuencia detectada
                        samplingHz: samplingHz
                    },
                    descripcion: `Evento detectado: ${tipoEvento}, SI=${(siMin * 100).toFixed(1)}%, Duración=${durationS.toFixed(2)}s, Severidad=${severidad}`
                };

                eventos.push(evento);
            }
        };

        // Procesar cada región
        for (const [iStart, iEnd] of regions) {
            // Verificar duración
            const tStart = medicionesValidas[iStart].timestamp;
            const tEnd = medicionesValidas[iEnd - 1].timestamp;
            const durationS = (tEnd.getTime() - tStart.getTime()) / 1000;

            if (durationS < MIN_DURATION_S) {
                continue;
            }

            // ✅ MEJORA: Manejar eventos muy largos (>30s) - dividir en sub-regiones
            const MAX_REGION_DURATION_S = 30.0;
            if (durationS > MAX_REGION_DURATION_S) {
                logger.warn(`⚠️ Región muy larga detectada (${durationS.toFixed(1)}s), dividiendo en sub-regiones...`, {
                    iStart,
                    iEnd,
                    durationS
                });

                // Dividir en sub-regiones de máximo MAX_REGION_DURATION_S
                const nSubRegions = Math.ceil(durationS / MAX_REGION_DURATION_S);
                const samplesPerSubRegion = Math.floor((iEnd - iStart) / nSubRegions);

                for (let subIdx = 0; subIdx < nSubRegions; subIdx++) {
                    const subStart = iStart + (subIdx * samplesPerSubRegion);
                    const subEnd = subIdx === nSubRegions - 1 ? iEnd : subStart + samplesPerSubRegion;

                    if (subEnd <= subStart) continue;

                    // Procesar sub-región
                    const subTStart = medicionesValidas[subStart].timestamp;
                    const subTEnd = medicionesValidas[subEnd - 1].timestamp;
                    const subDurationS = (subTEnd.getTime() - subTStart.getTime()) / 1000;

                    if (subDurationS < MIN_DURATION_S) continue;

                    // Procesar esta sub-región
                    procesarRegion(subStart, subEnd, subDurationS, samplingHz, MIN_DISTANCE);
                }
                continue; // Saltar procesamiento normal de esta región
            }

            // Procesar región normal
            procesarRegion(iStart, iEnd, durationS, samplingHz, MIN_DISTANCE);
        }

        logger.info(`✅ ${eventos.length} eventos detectados con sistema híbrido`);

        if (eventos.length === 0) {
            return [];
        }

        // 3. Cargar TODOS los datos de GPS y rotativo de la sesión (optimización)
        logger.info(`📡 Cargando datos GPS y rotativo para correlación...`);
        const [allGpsPoints, allRotativoPoints] = await Promise.all([
            prisma.gpsMeasurement.findMany({
                where: { sessionId },
                select: {
                    timestamp: true,
                    latitude: true,
                    longitude: true,
                    speed: true  // ✅ CRÍTICO: Incluir campo speed
                },
                orderBy: { timestamp: 'asc' }
            }),
            prisma.rotativoMeasurement.findMany({
                where: { sessionId },
                orderBy: { timestamp: 'asc' }
            })
        ]);

        logger.info(`📡 Datos cargados: ${allGpsPoints.length} GPS, ${allRotativoPoints.length} Rotativo`);

        // ✅ DIAGNÓSTICO: Verificar si los puntos GPS tienen velocidad
        const gpsWithSpeed = allGpsPoints.filter(gps => gps.speed && gps.speed > 0);
        logger.info(`📊 GPS con velocidad válida: ${gpsWithSpeed.length}/${allGpsPoints.length}`);
        if (gpsWithSpeed.length === 0 && allGpsPoints.length > 0) {
            logger.warn(`⚠️ ADVERTENCIA: Los puntos GPS no tienen velocidad almacenada. Primeros 3 puntos:`,
                allGpsPoints.slice(0, 3).map(gps => ({
                    timestamp: gps.timestamp,
                    speed: gps.speed,
                    lat: gps.latitude,
                    lon: gps.longitude
                }))
            );
        }

        /**
         * FASE 2: Búsqueda binaria optimizada para puntos GPS ordenados
         * Complejidad: O(log n) vs O(n) anterior
         * Asume que points está ordenado por timestamp (ascending)
         */
        function findClosestPoint<T extends { timestamp: Date }>(
            points: T[],
            targetTime: Date,
            maxDiffMs: number
        ): T | null {
            if (points.length === 0) return null;

            const targetMs = targetTime.getTime();

            // Búsqueda binaria para encontrar el índice más cercano
            let left = 0;
            let right = points.length - 1;
            let closestIdx = 0;
            let minDiff = Infinity;

            // Encontrar el punto más cercano usando binary search
            while (left <= right) {
                const mid = Math.floor((left + right) / 2);
                const midMs = points[mid].timestamp.getTime();
                const diff = Math.abs(midMs - targetMs);

                if (diff < minDiff) {
                    minDiff = diff;
                    closestIdx = mid;
                }

                if (midMs < targetMs) {
                    left = mid + 1;
                } else if (midMs > targetMs) {
                    right = mid - 1;
                } else {
                    // Coincidencia exacta
                    break;
                }
            }

            // Verificar vecinos inmediatos del punto encontrado
            // (podría haber un punto más cercano en ±1 posición)
            for (let offset = -1; offset <= 1; offset++) {
                const idx = closestIdx + offset;
                if (idx >= 0 && idx < points.length) {
                    const diff = Math.abs(points[idx].timestamp.getTime() - targetMs);
                    if (diff < minDiff) {
                        minDiff = diff;
                        closestIdx = idx;
                    }
                }
            }

            // Retornar solo si está dentro de la ventana temporal
            return minDiff <= maxDiffMs ? points[closestIdx] : null;
        }

        // 4. Correlacionar con GPS y obtener velocidad (max ±30 segundos)
        // ✅ NUEVO: Detectar si GPS es exacto o interpolado
        let gpsCorrelated = 0;
        let speedCorrelated = 0;
        let eventosSinGPS = 0;
        let gpsExactos = 0;
        let gpsInterpolados = 0;

        /**
         * Función auxiliar para interpolar GPS entre dos puntos
         */
        function interpolarGPS(
            targetTime: Date,
            prevGps: { timestamp: Date; latitude: number; longitude: number; speed: number | null },
            nextGps: { timestamp: Date; latitude: number; longitude: number; speed: number | null }
        ): { lat: number; lon: number; speed: number | null } {
            const targetMs = targetTime.getTime();
            const prevMs = prevGps.timestamp.getTime();
            const nextMs = nextGps.timestamp.getTime();

            if (nextMs <= prevMs) {
                // Si no hay diferencia temporal, usar el punto anterior
                return { lat: prevGps.latitude, lon: prevGps.longitude, speed: prevGps.speed };
            }

            const ratio = (targetMs - prevMs) / (nextMs - prevMs);

            return {
                lat: prevGps.latitude + (nextGps.latitude - prevGps.latitude) * ratio,
                lon: prevGps.longitude + (nextGps.longitude - prevGps.longitude) * ratio,
                speed: prevGps.speed !== null && nextGps.speed !== null
                    ? prevGps.speed + (nextGps.speed - prevGps.speed) * ratio
                    : prevGps.speed ?? nextGps.speed
            };
        }

        for (const evento of eventos) {
            const targetTime = evento.timestamp;
            const targetMs = targetTime.getTime();

            // ✅ CORRECCIÓN: Buscar GPS exacto (diferencia < 100ms para considerar "exacto")
            // Si la diferencia es mayor, se considera interpolado
            let exactGps = allGpsPoints.find(gps =>
                Math.abs(gps.timestamp.getTime() - targetMs) < 100 &&
                gps.latitude !== 0 && gps.longitude !== 0
            );

            if (exactGps) {
                // ✅ GPS exacto encontrado (diferencia < 100ms)
                evento.lat = exactGps.latitude;
                evento.lon = exactGps.longitude;
                evento.interpolatedGPS = false;

                if (exactGps.speed !== null && exactGps.speed !== undefined && exactGps.speed > 0) {
                    const speedKmh = exactGps.speed < 100 ? exactGps.speed * 3.6 : exactGps.speed;
                    evento.valores.velocity = speedKmh;
                    speedCorrelated++;
                } else {
                    evento.valores.velocity = undefined;
                }
                gpsCorrelated++;
                gpsExactos++;
            } else {
                // ✅ No hay GPS exacto, buscar puntos antes y después para interpolar
                let prevGps: typeof allGpsPoints[0] | null = null;
                let nextGps: typeof allGpsPoints[0] | null = null;

                for (const gps of allGpsPoints) {
                    const gpsMs = gps.timestamp.getTime();
                    if (gps.latitude === 0 || gps.longitude === 0) continue;

                    if (gpsMs <= targetMs && (!prevGps || gpsMs > prevGps.timestamp.getTime())) {
                        prevGps = gps;
                    }
                    if (gpsMs > targetMs && (!nextGps || gpsMs < nextGps.timestamp.getTime())) {
                        nextGps = gps;
                    }
                }

                // Interpolar si tenemos puntos antes y después (máximo ±30 segundos)
                if (prevGps && nextGps) {
                    const diffPrev = Math.abs(targetMs - prevGps.timestamp.getTime());
                    const diffNext = Math.abs(nextGps.timestamp.getTime() - targetMs);

                    if (diffPrev <= 30000 && diffNext <= 30000) {
                        const interpolated = interpolarGPS(targetTime, prevGps, nextGps);
                        evento.lat = interpolated.lat;
                        evento.lon = interpolated.lon;
                        evento.interpolatedGPS = true;

                        if (interpolated.speed !== null && interpolated.speed > 0) {
                            const speedKmh = interpolated.speed < 100 ? interpolated.speed * 3.6 : interpolated.speed;
                            evento.valores.velocity = speedKmh;
                            speedCorrelated++;
                        } else {
                            evento.valores.velocity = undefined;
                        }
                        gpsCorrelated++;
                        gpsInterpolados++;
                    } else {
                        // ✅ Usar el GPS más cercano si está dentro de ±30 segundos
                        const closest = findClosestPoint<typeof allGpsPoints[number]>(allGpsPoints, evento.timestamp, 30000);
                        if (closest && closest.latitude !== 0 && closest.longitude !== 0) {
                            evento.lat = closest.latitude;
                            evento.lon = closest.longitude;
                            // ✅ CORRECCIÓN: Marcar como interpolado si la diferencia es > 100ms
                            const timeDiff = Math.abs(closest.timestamp.getTime() - targetMs);
                            evento.interpolatedGPS = timeDiff >= 100;

                            if (closest.speed !== null && closest.speed !== undefined && closest.speed > 0) {
                                const speedKmh = closest.speed < 100 ? closest.speed * 3.6 : closest.speed;
                                evento.valores.velocity = speedKmh;
                                speedCorrelated++;
                            } else {
                                evento.valores.velocity = undefined;
                            }
                            gpsCorrelated++;
                            if (timeDiff < 100) {
                                gpsExactos++;
                            } else {
                                gpsInterpolados++;
                            }
                        } else {
                            evento.lat = undefined;
                            evento.lon = undefined;
                            eventosSinGPS++;
                        }
                    }
                } else if (prevGps) {
                    // Solo hay GPS anterior (usar el más cercano)
                    const diffPrev = Math.abs(targetMs - prevGps.timestamp.getTime());
                    if (diffPrev <= 30000) {
                        evento.lat = prevGps.latitude;
                        evento.lon = prevGps.longitude;
                        // ✅ CORRECCIÓN: Marcar como interpolado si la diferencia es > 100ms
                        evento.interpolatedGPS = diffPrev >= 100;

                        if (prevGps.speed !== null && prevGps.speed !== undefined && prevGps.speed > 0) {
                            const speedKmh = prevGps.speed < 100 ? prevGps.speed * 3.6 : prevGps.speed;
                            evento.valores.velocity = speedKmh;
                            speedCorrelated++;
                        } else {
                            evento.valores.velocity = undefined;
                        }
                        gpsCorrelated++;
                        if (diffPrev < 100) {
                            gpsExactos++;
                        } else {
                            gpsInterpolados++;
                        }
                    } else {
                        evento.lat = undefined;
                        evento.lon = undefined;
                        eventosSinGPS++;
                    }
                } else if (nextGps) {
                    // Solo hay GPS posterior (usar el más cercano)
                    const diffNext = Math.abs(nextGps.timestamp.getTime() - targetMs);
                    if (diffNext <= 30000) {
                        evento.lat = nextGps.latitude;
                        evento.lon = nextGps.longitude;
                        // ✅ CORRECCIÓN: Marcar como interpolado si la diferencia es > 100ms
                        evento.interpolatedGPS = diffNext >= 100;

                        if (nextGps.speed !== null && nextGps.speed !== undefined && nextGps.speed > 0) {
                            const speedKmh = nextGps.speed < 100 ? nextGps.speed * 3.6 : nextGps.speed;
                            evento.valores.velocity = speedKmh;
                            speedCorrelated++;
                        } else {
                            evento.valores.velocity = undefined;
                        }
                        gpsCorrelated++;
                        if (diffNext < 100) {
                            gpsExactos++;
                        } else {
                            gpsInterpolados++;
                        }
                    } else {
                        evento.lat = undefined;
                        evento.lon = undefined;
                        eventosSinGPS++;
                    }
                } else {
                    // No hay GPS válido
                    evento.lat = undefined;
                    evento.lon = undefined;
                    eventosSinGPS++;
                }
            }
        }
        logger.info(`📍 GPS correlacionado en ${gpsCorrelated}/${eventos.length} eventos (exactos: ${gpsExactos}, interpolados: ${gpsInterpolados}, velocidad: ${speedCorrelated}, sin GPS: ${eventosSinGPS})`);

        // 5. Correlacionar con estado del rotativo (max ±60 segundos)
        // ✅ ACLARACIÓN: El rotativo solo tiene 2 estados:
        //    - 0 = apagado
        //    - 1 = encendido
        const stateMap: Record<string, number> = {
            'apagado': 0,
            '0': 0,
            'encendido': 1,
            '1': 1
        };

        let rotativoCorrelated = 0;
        for (const evento of eventos) {
            const closest = findClosestPoint<typeof allRotativoPoints[number]>(allRotativoPoints, evento.timestamp, 60000);
            if (closest) {
                const stateStr = closest.state.toString().toLowerCase().trim();
                // ✅ CORRECCIÓN: rotativo = true solo si está encendido (1)
                evento.rotativo = stateStr === 'encendido' || stateStr === '1';
                // ✅ CORRECCIÓN: Mapear correctamente el estado del rotativo (solo 0 o 1)
                const mappedState = stateMap[stateStr];
                if (mappedState !== undefined) {
                    evento.rotativoState = mappedState as 0 | 1;
                } else {
                    // Si no está en el mapa, intentar parsear como número (0 o 1)
                    const parsed = parseInt(stateStr);
                    evento.rotativoState = (parsed === 1) ? 1 : 0;
                }
                rotativoCorrelated++;
            } else {
                // ✅ CORRECCIÓN: Si no se encuentra rotativo, usar 0 (apagado) como default
                evento.rotativo = false;
                evento.rotativoState = 0;
            }
        }
        logger.info(`🔄 Rotativo correlacionado en ${rotativoCorrelated}/${eventos.length} eventos (resto con default 0)`);

        // 6. Obtener información de la sesión y segmentos operacionales
        const session = await prisma.session.findUnique({
            where: { id: sessionId },
            select: { vehicleId: true, organizationId: true }
        });

        if (!session) {
            throw new Error(`Sesión no encontrada: ${sessionId}`);
        }

        // ✅ NUEVO: Obtener segmentos operacionales para calcular keyType
        const operationalSegments = await prisma.operationalStateSegment.findMany({
            where: { sessionId },
            select: {
                clave: true,
                startTime: true,
                endTime: true
            },
            orderBy: { startTime: 'asc' }
        });

        logger.info(`🔑 Segmentos operacionales cargados: ${operationalSegments.length} para sesión ${sessionId}`);

        /**
         * Función auxiliar para encontrar la clave operacional en un timestamp
         */
        function findKeyTypeForTimestamp(timestamp: Date): number {
            for (const segment of operationalSegments) {
                if (timestamp >= segment.startTime && timestamp <= segment.endTime) {
                    return segment.clave;
                }
            }
            return 0; // Default: Taller/Parque si no hay segmento
        }

        // 7. Verificar si ya existen eventos para esta sesión (usar snake_case)
        // ✅ CORRECCIÓN: Solo saltar si NO se fuerza la regeneración
        if (!options?.force) {
            const existingCount = await prisma.$queryRaw<Array<{ count: string | number }>>`
                SELECT COUNT(*) as count
                FROM stability_events
                WHERE session_id = ${sessionId}
            `;

            const count = parseInt(String(existingCount[0].count));

            if (count > 0) {
                logger.warn('⚠️ Eventos ya existen para esta sesión, saltando creación (usar force=true para regenerar)', {
                    sessionId,
                    existingCount: count
                });
                return eventos;
            }
        } else {
            // Si se fuerza, eliminar eventos existentes primero
            logger.info('🔄 Forzando regeneración de eventos, eliminando eventos existentes...', { sessionId });
            await prisma.stability_events.deleteMany({
                where: { session_id: sessionId }
            });
        }

        // 8. Guardar eventos en BD con TODOS los campos
        // ✅ CRÍTICO: Filtrar eventos sin GPS válido ANTES de guardar
        const eventosConGPS = eventos.filter(e =>
            e.lat !== null && e.lat !== undefined && e.lat !== 0 &&
            e.lon !== null && e.lon !== undefined && e.lon !== 0
        );

        logger.info(`📍 Filtrando eventos: ${eventos.length} total, ${eventosConGPS.length} con GPS válido`);

        // ✅ NUEVO: Filtrar eventos dentro de geocercas (parques o talleres)
        const eventosFueraGeocercas: typeof eventosConGPS = [];
        let descartadosPorGeocerca = 0;

        for (const e of eventosConGPS) {
            const dentroGeocerca = await estaDentroDeGeocerca(
                e.lat!,
                e.lon!,
                session.organizationId
            );

            if (dentroGeocerca) {
                logger.debug(`🚫 Evento descartado (dentro de geocerca): ${e.tipo} en (${e.lat}, ${e.lon})`);
                descartadosPorGeocerca++;
                continue;
            }

            eventosFueraGeocercas.push(e);
        }

        logger.info(`🚫 Eventos filtrados: ${eventosConGPS.length} con GPS, ${eventosFueraGeocercas.length} fuera de geocercas (${descartadosPorGeocerca} descartados)`);

        // ✅ CRÍTICO: Filtrar eventos con SI > 0.50 ANTES de guardar
        const eventosValidos = eventosFueraGeocercas.filter(e => {
            const si = normalizeSI(e.valores?.si);
            if (si === null || si > 0.50) {
                return false; // Filtrar SI > 0.50
            }
            return true;
        });

        logger.info(`📊 Eventos filtrados por SI: ${eventosFueraGeocercas.length} total, ${eventosValidos.length} con SI <= 0.50`);

        for (const e of eventosValidos) {
            // ✅ CORRECCIÓN: rotativoState solo tiene 2 estados: 0 (apagado) o 1 (encendido)
            // Si no se encontró correlación, usar 0 (apagado) como default
            const rotativoState = e.rotativoState ?? 0;
            // ✅ Validar que rotativoState sea 0 o 1 (nunca otro valor)
            const rotativoStateValidado = (rotativoState === 1) ? 1 : 0;

            // ✅ IMPLEMENTADO: keyType busca el segmento operacional que contiene el timestamp del evento
            const keyType = findKeyTypeForTimestamp(e.timestamp);

            // ✅ CORRECCIÓN: Solo guardar velocidad si es válida (> 0)
            // Si no hay velocidad, guardar null (no 0)
            const speed = (e.valores.velocity && e.valores.velocity > 0) ? e.valores.velocity : null;

            // ✅ IMPLEMENTADO: interpolatedGPS es true si realmente se interpoló GPS
            const interpolatedGPS = e.interpolatedGPS ?? false;

            await prisma.$executeRaw`
                INSERT INTO stability_events (
                    id, session_id, timestamp, type, severity, details, 
                    lat, lon, speed, "rotativoState", "keyType", "interpolatedGPS"
                )
                VALUES (
                    (gen_random_uuid())::text,
                    ${sessionId},
                    ${e.timestamp},
                    ${e.tipo},
                    ${e.severidad},
                    ${JSON.stringify({
                ...e.valores,
                description: e.descripcion,
                rotativo: e.rotativo
            })}::jsonb,
                    ${parseFloat(e.lat.toString())},
                    ${parseFloat(e.lon.toString())},
                    ${speed},
                    ${rotativoStateValidado},
                    ${keyType},
                    ${interpolatedGPS}
                )
            `;
        }

        logger.info('✅ Eventos de estabilidad guardados en BD', {
            sessionId,
            count: eventosConGPS.length,
            totalDetectados: eventos.length,
            descartadosSinGPS: eventos.length - eventosConGPS.length,
            breakdown: {
                critical: eventosConGPS.filter(e => e.severidad === Severity.GRAVE).length,
                moderate: eventosConGPS.filter(e => e.severidad === Severity.MODERADA).length,
                light: eventosConGPS.filter(e => e.severidad === Severity.LEVE).length
            }
        });

        return eventos;

    } catch (error: unknown) {
        logger.error('❌ Error generando eventos para sesión:', { sessionId, error: error instanceof Error ? error.message : String(error) });
        throw error;
    }
}

export const eventDetector = {
    detectarEventosSesion,
    detectarEventosMasivo,
    detectarYGuardarEventos,
    generateStabilityEventsForSession // Nueva función para post-processing
};

