/**
 * @deprecated ⚠️ LEGACY - NO USAR EN NUEVO CÓDIGO
 *
 * Este servicio no está importado en ningún lugar del código de producción.
 * Excluido de compilación en tsconfig.json.
 *
 * Para detección de eventos en producción, usar SIEMPRE:
 * ```typescript
 * import { EventDetectorWithGPS } from './EventDetectorWithGPS';
 * ```
 *
 * DETECTOR CANÓNICO: EventDetectorWithGPS
 *
 * Servicio de detección mejorada de eventos (legacy)
 * Adaptado de doback_detection.py para TypeScript
 *
 * Funcionalidades:
 * - Encontrar mínimos locales con prominencia
 * - Clasificar eventos por riesgo
 * - Diagnosticar tipo de vuelco
 */

export interface EventData {
    timestamp: Date;
    si?: number;
    roll?: number;
    ay?: number;
    gy?: number;
    pitch?: number;
    az?: number;
    accmag?: number;
    [key: string]: number | Date | undefined;
}

export interface DetectedEvent {
    index: number;
    timestamp: Date;
    si_min: number;
    duration_s: number;
    category: string;
    categoryDescription: string;
    eventType: string;
    probableCause: string;
    metrics: {
        roll_max_abs: number;
        roll_max_signed: number;
        ay_max_abs_g: number;
        roll_rate_max_abs: number;
        pitch_max_abs: number;
        az_max?: number;
        accmag_max?: number;
    };
    window_start: number;
    window_end: number;
}

export interface DetectionOptions {
    siThreshold?: number;
    minDurationS?: number;
    diagnosticWindow?: number;
    minProminence?: number;
    minDistance?: number;
}

/**
 * Encuentra regiones contiguas donde mask == true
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
 */
function findLocalMinima(
    siValues: number[],
    indices: number[],
    minProminence: number = 0.05,
    minDistance: number = 50
): number[] {
    if (siValues.length < 3) {
        return [];
    }

    const minima: number[] = [];

    // Buscar mínimos locales usando una ventana deslizante
    for (let i = 1; i < siValues.length - 1; i++) {
        // Verificar si es un mínimo local (menor que vecinos inmediatos)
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

    const filteredMinima: number[] = [];
    let i = 0;

    while (i < minima.length) {
        // Buscar grupo de mínimos cercanos
        const group = [minima[i]];
        let j = i + 1;
        while (j < minima.length && (minima[j] - minima[j - 1]) < minDistance) {
            group.push(minima[j]);
            j++;
        }

        // Mantener el más bajo del grupo
        const groupValues = group.map(idx => {
            const arrayIdx = indices.indexOf(idx);
            return arrayIdx >= 0 ? siValues[arrayIdx] : Infinity;
        });
        const minGroupIdx = groupValues.indexOf(Math.min(...groupValues));
        filteredMinima.push(group[minGroupIdx]);

        i = j;
    }

    return filteredMinima;
}

/**
 * Determina el tipo de vuelco según criterios físicos
 */
function diagnoseEventType(
    rollMaxAbs: number,
    ayMaxAbsG: number,
    rollRateMaxAbs: number,
    thresholds?: {
        roll_critico?: number;
        roll_moderado?: number;
        ay_g_curva?: number;
        roll_rate_brusco?: number;
        roll_rate_curva_max?: number;
    }
): string {
    const defaultThresholds = {
        roll_critico: 20.0,
        roll_moderado: 10.0,
        ay_g_curva: 0.3,
        roll_rate_brusco: 15.0,
        roll_rate_curva_max: 10.0
    };

    const u = { ...defaultThresholds, ...thresholds };

    // Regla 1: Inclinación lateral excesiva
    if (rollMaxAbs > u.roll_critico) {
        return `Inclinación lateral excesiva (>${u.roll_critico}°)`;
    }

    // Regla 2: Curva a alta velocidad
    if (
        ayMaxAbsG > u.ay_g_curva &&
        rollMaxAbs < u.roll_critico &&
        rollRateMaxAbs < u.roll_rate_curva_max
    ) {
        return `Curva a alta velocidad (ay>${u.ay_g_curva}g)`;
    }

    // Regla 3: Maniobra brusca
    if (rollRateMaxAbs > u.roll_rate_brusco && rollMaxAbs < u.roll_moderado) {
        return `Maniobra lateral brusca (ω>${u.roll_rate_brusco}°/s)`;
    }

    // Regla 4: No determinada
    return 'No determinada';
}

/**
 * Diagnóstico clásico por prioridad
 */
function diagnoseClassicCause(
    rollMax: number | undefined,
    gyMax: number | undefined,
    azMax: number | undefined,
    pitchMax: number | undefined,
    accmagMax: number | undefined,
    thresholds?: {
        roll_clasico?: number;
        gy_clasico?: number;
        az_bache?: number;
        pitch_clasico?: number;
        accmag_clasico?: number;
    }
): string {
    const defaultThresholds = {
        roll_clasico: 15.0,
        gy_clasico: 45.0,
        az_bache: 1300.0,
        pitch_clasico: 12.0,
        accmag_clasico: 1300.0
    };

    const u = { ...defaultThresholds, ...thresholds };

    const safeAbs = (x: number | undefined): number => {
        if (x === undefined || isNaN(x)) {
            return 0.0;
        }
        return Math.abs(x);
    };

    // Regla 1
    if (safeAbs(rollMax) > u.roll_clasico) {
        return 'Inclinación lateral excesiva';
    }

    // Regla 2
    if (safeAbs(gyMax) > u.gy_clasico) {
        return 'Maniobra lateral brusca';
    }

    // Regla 3
    if (azMax !== undefined && !isNaN(azMax) && azMax > u.az_bache) {
        return 'Impacto o bache';
    }

    // Regla 4
    if (safeAbs(pitchMax) > u.pitch_clasico) {
        return 'Pendiente o cabeceo brusco';
    }

    // Regla 5
    if (accmagMax !== undefined && !isNaN(accmagMax) && accmagMax > u.accmag_clasico) {
        return 'Carga dinámica elevada';
    }

    // Regla 6
    return 'No determinada';
}

/**
 * Clasifica el evento según el nivel de riesgo
 */
function classifyEventByRisk(
    eventData: EventData[],
    siMin: number
): [string, string] {
    if (eventData.length === 0) {
        return ['Moderado', 'Datos insuficientes para clasificación'];
    }

    // Calcular duración total del evento
    const startTime = eventData[0].timestamp.getTime();
    const endTime = eventData[eventData.length - 1].timestamp.getTime();
    const durationTotal = (endTime - startTime) / 1000;

    // Calcular tiempo bajo diferentes umbrales
    const siValues = eventData.map(d => d.si || 1.0).filter(si => !isNaN(si));
    const dtMean = durationTotal / Math.max(siValues.length - 1, 1);

    const tiempoBajo70 = siValues.filter(si => si < 0.70).length * dtMean;
    const tiempoBajo60 = siValues.filter(si => si < 0.60).length * dtMean;
    const tiempoBajo50 = siValues.filter(si => si < 0.50).length * dtMean;
    const tiempoBajo30 = siValues.filter(si => si < 0.30).length * dtMean;

    // Grave: SI < 30% O SI < 60% mantenido > 4s
    if (siMin < 0.30) {
        return [
            '🔴 Grave',
            `Índice crítico < 30% (mín: ${(siMin * 100).toFixed(1)}%). Riesgo muy alto de vuelco.`
        ];
    }

    if (tiempoBajo60 > 4.0) {
        return [
            '🔴 Grave',
            `Índice < 60% mantenido durante ${tiempoBajo60.toFixed(1)}s. Situación prolongada de alto riesgo.`
        ];
    }

    // Moderado: SI entre 30-50%, duración > 1s
    if (siMin >= 0.30 && siMin < 0.50) {
        if (tiempoBajo50 > 1.0) {
            return [
                '🟡 Moderado',
                `Índice entre 30-50% (mín: ${(siMin * 100).toFixed(1)}%) durante ${tiempoBajo50.toFixed(1)}s. Requiere atención.`
            ];
        } else {
            return [
                '🟡 Moderado',
                `Índice entre 30-50% (mín: ${(siMin * 100).toFixed(1)}%). Evento breve pero significativo.`
            ];
        }
    }

    // Leve: SI entre 50-70%, duración > 1s bajo 70%
    if (siMin >= 0.50 && siMin < 0.70) {
        if (tiempoBajo70 > 1.0) {
            return [
                '🟢 Leve',
                `Índice entre 50-70% (mín: ${(siMin * 100).toFixed(1)}%) durante ${tiempoBajo70.toFixed(1)}s. Estado transitorio.`
            ];
        } else {
            return [
                '🟢 Leve',
                `Índice entre 50-70% (mín: ${(siMin * 100).toFixed(1)}%). Evento momentáneo.`
            ];
        }
    }

    // SI >= 70%: Leve
    if (siMin >= 0.70) {
        return [
            '🟢 Leve',
            `Índice > 70% (mín: ${(siMin * 100).toFixed(1)}%). Evento de bajo riesgo.`
        ];
    }

    // Caso por defecto
    return [
        '🟡 Moderado',
        `Clasificación por defecto (SI mín: ${(siMin * 100).toFixed(1)}%).`
    ];
}

/**
 * Detecta eventos de bajo SI y los diagnostica
 */
export function detectEvents(
    data: EventData[],
    options: DetectionOptions = {}
): DetectedEvent[] {
    const {
        siThreshold = 0.30,
        minDurationS = 0.10,
        diagnosticWindow = 5,
        minProminence = 0.05,
        minDistance = 50
    } = options;

    if (data.length === 0) {
        return [];
    }

    // Ordenar por timestamp
    const sorted = [...data].sort((a, b) => 
        a.timestamp.getTime() - b.timestamp.getTime()
    );

    // Crear máscara de evento
    const mask = sorted.map(d => (d.si || 1.0) < siThreshold);

    // Encontrar regiones contiguas
    const regions = findContiguousRegions(mask);

    const events: DetectedEvent[] = [];

    for (const [iStart, iEnd] of regions) {
        // Verificar duración
        const tStart = sorted[iStart].timestamp;
        const tEnd = sorted[iEnd - 1].timestamp;
        const durationS = (tEnd.getTime() - tStart.getTime()) / 1000;

        if (durationS < minDurationS) {
            continue;
        }

        // Encontrar mínimos locales en la región
        const siSegment = sorted.slice(iStart, iEnd).map(d => d.si || 1.0);
        const indices = Array.from({ length: siSegment.length }, (_, i) => iStart + i);

        // Limpiar NaN
        const validIndices: number[] = [];
        const validValues: number[] = [];
        for (let i = 0; i < siSegment.length; i++) {
            if (!isNaN(siSegment[i]) && siSegment[i] > 0) {
                validIndices.push(indices[i]);
                validValues.push(siSegment[i]);
            }
        }

        if (validValues.length === 0) {
            continue;
        }

        // Encontrar mínimos locales con prominencia
        const localMinimaIndices = findLocalMinima(
            validValues,
            validIndices,
            minProminence,
            minDistance
        );

        // Si no se encuentran mínimos locales, usar el mínimo global
        let minimaToProcess = localMinimaIndices;
        if (minimaToProcess.length === 0) {
            const minValue = Math.min(...validValues);
            const minIdx = validValues.indexOf(minValue);
            if (minIdx >= 0) {
                minimaToProcess = [validIndices[minIdx]];
            }
        }

        // Procesar cada mínimo local como un evento separado
        for (const idxMin of minimaToProcess) {
            const siMinValue = sorted[idxMin].si || 0;

            if (isNaN(siMinValue) || siMinValue === 0) {
                continue;
            }

            const siMin = siMinValue;
            const tMin = sorted[idxMin].timestamp;

            // Definir ventana de diagnóstico ±N
            const idxWindowStart = Math.max(0, idxMin - diagnosticWindow);
            const idxWindowEnd = Math.min(sorted.length, idxMin + diagnosticWindow + 1);

            const windowData = sorted.slice(idxWindowStart, idxWindowEnd);

            // Calcular métricas en la ventana
            const rollValues = windowData.map(d => d.roll || 0).filter(v => !isNaN(v));
            const rollMaxAbs = rollValues.length > 0
                ? Math.max(...rollValues.map(Math.abs))
                : 0;

            const rollMaxSigned = rollValues.length > 0
                ? rollValues[Math.abs(rollValues.map(Math.abs).indexOf(rollMaxAbs))]
                : 0;

            // ay (convertir mg → g)
            const ayValuesMg = windowData.map(d => d.ay || 0).filter(v => !isNaN(v));
            const ayValuesG = ayValuesMg.map(v => v / 1000.0);
            const ayMaxAbsG = ayValuesG.length > 0
                ? Math.max(...ayValuesG.map(Math.abs))
                : 0;

            // gy = ω_roll (°/s)
            const gyValues = windowData.map(d => d.gy || 0).filter(v => !isNaN(v));
            const rollRateMaxAbs = gyValues.length > 0
                ? Math.max(...gyValues.map(Math.abs))
                : 0;

            const gyMaxSigned = gyValues.length > 0
                ? gyValues[Math.abs(gyValues.map(Math.abs).indexOf(rollRateMaxAbs))]
                : 0;

            // pitch
            const pitchValues = windowData.map(d => d.pitch || 0).filter(v => !isNaN(v));
            const pitchAtMin = sorted[idxMin].pitch || 0;
            const pitchMaxAbs = pitchValues.length > 0
                ? Math.max(...pitchValues.map(Math.abs))
                : 0;

            // az
            const azValues = windowData.map(d => d.az).filter(v => v !== undefined && !isNaN(v as number)) as number[];
            const azMax = azValues.length > 0 ? Math.max(...azValues) : undefined;

            // accmag
            const accmagValues = windowData.map(d => d.accmag).filter(v => v !== undefined && !isNaN(v as number)) as number[];
            const accmagMax = accmagValues.length > 0 ? Math.max(...accmagValues) : undefined;

            // Diagnóstico de tipo de vuelco
            const eventType = diagnoseEventType(rollMaxAbs, ayMaxAbsG, rollRateMaxAbs);

            // Diagnóstico clásico
            const probableCause = diagnoseClassicCause(
                rollMaxSigned,
                gyMaxSigned,
                azMax,
                pitchAtMin,
                accmagMax
            );

            // Clasificar por riesgo
            const [category, categoryDescription] = classifyEventByRisk(windowData, siMin);

            // Crear registro del evento
            const event: DetectedEvent = {
                index: idxMin,
                timestamp: tMin,
                si_min: siMin,
                duration_s: durationS,
                category,
                categoryDescription,
                eventType,
                probableCause,
                metrics: {
                    roll_max_abs: rollMaxAbs,
                    roll_max_signed: rollMaxSigned,
                    ay_max_abs_g: ayMaxAbsG,
                    roll_rate_max_abs: rollRateMaxAbs,
                    pitch_max_abs: pitchMaxAbs,
                    az_max: azMax,
                    accmag_max: accmagMax
                },
                window_start: idxWindowStart,
                window_end: idxWindowEnd - 1
            };

            events.push(event);
        }
    }

    return events;
}

/**
 * Servicio principal exportado
 */
export const EventDetectionService = {
    detectEvents,
    classifyEventByRisk,
    diagnoseEventType,
    diagnoseClassicCause
};

