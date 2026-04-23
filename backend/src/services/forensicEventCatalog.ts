/**
 * Forensic Event Catalog — serializa la taxonomía completa de eventos de
 * estabilidad en un único objeto consumible por la UI (Forensics → Catálogo).
 *
 * FUENTE ÚNICA DE VERDAD:
 *   · Umbrales físicos → `backend/src/config/thresholds.ts`
 *   · Taxonomía canónica → `backend/src/utils/eventTypeCanonicalizer.ts`
 *   · Reglas de detección M3 → `backend/src/services/stabilityDetectionRules.ts`
 *     (metadata y predicate viajan juntos: el detector y este catálogo leen
 *     el MISMO array — imposible que se desincronicen).
 *   · Inconsistencias conocidas → listado auditado en este mismo archivo.
 */

import {
    SIF_THRESHOLDS,
    SEVERITY_THRESHOLDS,
    GPS_SPEEDS,
    GPS_QUALITY,
    SAMPLE_INTERVALS,
    STABILITY_PARAMS,
    STABILITY_INDEX_KPIS,
} from '../config/thresholds';
import {
    TYPE_FAMILIES,
    CONTRADICTION_GROUPS,
    SEVERITY_LEVELS,
    EVENT_TYPE_LABELS,
} from '../utils/eventTypeCanonicalizer';
import { STABILITY_DETECTION_RULES } from './stabilityDetectionRules';

export interface DetectionRule {
    /** Nombre canónico (mismo literal que emite el detector) */
    type: string;
    /** Etiqueta humana para UI */
    label: string;
    /** Expresión matemática legible (condición que dispara el tipo) */
    condition: string;
    /** Variables físicas involucradas */
    variables: string[];
    /** Descripción operativa de qué representa físicamente */
    description: string;
    /** Archivo:línea donde se implementa la regla */
    source: string;
}

export interface EnumDefinition {
    name: string;
    values: string[];
    description: string;
    source: string;
}

export interface SeverityBand {
    label: 'GRAVE' | 'MODERADA' | 'LEVE';
    condition: string;
    meaning: string;
}

export interface ThresholdEntry {
    key: string;
    value: number | string;
    unit: string;
    description: string;
}

export interface ThresholdGroup {
    title: string;
    source: string;
    entries: ThresholdEntry[];
}

export interface AntiNoiseFilter {
    name: string;
    description: string;
    source: string;
}

export interface LogicalInconsistency {
    id: string;
    title: string;
    explanation: string;
    triggeringTypes: string[][];
    reference: string;
}

export interface EventCatalog {
    generatedAt: string;
    enums: EnumDefinition[];
    severity: {
        bands: SeverityBand[];
        sustainedSamplesRequired: number;
        note: string;
    };
    detectionRules: DetectionRule[];
    canonicalTypes: {
        /** Todos los tipos canónicos con severidad numérica y label humano */
        types: Array<{ type: string; label: string; severity: number }>;
        families: Array<{ family: string; types: string[] }>;
        contradictions: Array<{ types: string[]; reason: string }>;
        source: string;
    };
    thresholds: ThresholdGroup[];
    antiNoiseFilters: AntiNoiseFilter[];
    inconsistencies: LogicalInconsistency[];
}

/**
 * Inconsistencias lógicas detectadas en la taxonomía del detector de eventos.
 * Cada entrada documenta una combinación de tipos físicamente imposible en
 * un camión de bomberos, con su referencia al código o al caso empírico.
 */
export const LOGICAL_INCONSISTENCIES: LogicalInconsistency[] = [
    {
        id: 'INCONS-01',
        title: 'CURVA_RAPIDA + VUELCO_FRONTAL pueden coexistir',
        explanation:
            'Una curva produce aceleración lateral → riesgo de vuelco LATERAL (roll). Vuelco frontal implica pitch por frenada/aceleración longitudinal, no curva. La combinación es físicamente imposible.',
        triggeringTypes: [
            ['CURVA_RAPIDA_DERECHA', 'VUELCO_FRONTAL'],
            ['CURVA_RAPIDA_DERECHA', 'VUELCO_FRONTAL_CRITICO'],
            ['CURVA_RAPIDA_IZQUIERDA', 'VUELCO_FRONTAL'],
            ['CURVA_RAPIDA_IZQUIERDA', 'VUELCO_FRONTAL_CRITICO'],
        ],
        reference: 'backend/src/utils/eventTypeCanonicalizer.ts:114-126 — falta en CONTRADICTION_GROUPS',
    },
    {
        id: 'INCONS-02',
        title: 'FRENADA_SEVERA + VUELCO_LATERAL pueden coexistir',
        explanation:
            'Frenada fuerte produce pitch (cabeceo hacia adelante) → riesgo FRONTAL, no lateral. El vuelco lateral requiere roll por curva, no frenada.',
        triggeringTypes: [
            ['FRENADA_SEVERA', 'VUELCO_LATERAL_DERECHA'],
            ['FRENADA_SEVERA', 'VUELCO_LATERAL_IZQUIERDA'],
            ['FRENADA_BRUSCA', 'VUELCO_LATERAL_DERECHA'],
            ['FRENADA_BRUSCA', 'VUELCO_LATERAL_IZQUIERDA'],
        ],
        reference: 'backend/src/utils/eventTypeCanonicalizer.ts:41-59',
    },
    {
        id: 'INCONS-03',
        title: 'MANIOBRA_BRUSCA sin eje definido',
        explanation:
            'Es un fallback sin especificar si la maniobra es longitudinal o lateral. Ambiguo para diagnóstico forense.',
        triggeringTypes: [['MANIOBRA_BRUSCA']],
        reference: 'backend/src/services/EventDetectorWithGPS.ts:485-488',
    },
    {
        id: 'INCONS-04',
        title: 'Umbral SIF=0.17 diseñado para turismos, no camiones de bomberos',
        explanation:
            'El umbral crítico SIF=0.17 fue calibrado para vehículos livianos. Un camión de bomberos nunca alcanza valores tan bajos en operación normal, lo que hace que el umbral sea inútil o falso positivo.',
        triggeringTypes: [],
        reference: 'backend/src/config/thresholds.ts:13-14',
    },
    {
        id: 'INCONS-05',
        title: 'Etiqueta VUELCO_FRONTAL en camión de bomberos',
        explanation:
            'Un camión de bomberos no vuelca frontalmente (físicamente improbable dada su geometría). La métrica SIF detecta PITCH crítico por frenada, no riesgo de vuelco frontal real. La etiqueta induce a error al operario.',
        triggeringTypes: [['VUELCO_FRONTAL'], ['VUELCO_FRONTAL_CRITICO']],
        reference: 'backend/src/services/EventDetectorWithGPS.ts:1260-1272, sifCalculator.ts:17,89',
    },
    {
        id: 'INCONS-06',
        title: 'VUELCO_LATERAL + DERIVA_PELIGROSA en direcciones opuestas',
        explanation:
            'Un vehículo no puede volcar lateralmente hacia un lado y simultáneamente derivar hacia el contrario. El mismo eje de rotación (roll+yaw) debería compartir dirección.',
        triggeringTypes: [
            ['VUELCO_LATERAL_IZQUIERDA', 'DERIVA_PELIGROSA_DERECHA'],
            ['VUELCO_LATERAL_DERECHA', 'DERIVA_PELIGROSA_IZQUIERDA'],
        ],
        reference: 'detectado empíricamente 2026-04-20 en DOBACK024/16-abr eventos 23:54-55',
    },
    {
        id: 'INCONS-07',
        title: 'Evento combina dos lados a la vez',
        explanation:
            'Cualquier combinación de _DERECHA y _IZQUIERDA en el mismo evento es físicamente imposible. El canonicalizador debería excluir estas combinaciones de raíz.',
        triggeringTypes: [
            ['VUELCO_LATERAL_DERECHA', 'VUELCO_LATERAL_IZQUIERDA'],
            ['DERIVA_PELIGROSA_DERECHA', 'DERIVA_PELIGROSA_IZQUIERDA'],
            ['CURVA_RAPIDA_DERECHA', 'CURVA_RAPIDA_IZQUIERDA'],
        ],
        reference: 'backend/src/utils/eventTypeCanonicalizer.ts:114-126 CONTRADICTION_GROUPS (verificar cumplimiento)',
    },
    {
        id: 'INCONS-08',
        title: 'Artefacto de sensor (cluster < 1s con extremos físicos)',
        explanation:
            'Ráfaga corta (< 1s) con |roll| > 20° y |pitch| > 30° y |gy| > 150°/s es compatible con arranque del dispositivo, impacto sobre la carcasa o reinicialización del IMU — no una maniobra real del vehículo. El sistema no los filtra y genera eventos GRAVES falsos.',
        triggeringTypes: [],
        reference: 'caso 2026-04-16 09:42:42.700 → 09:42:44.700 (15 muestras consecutivas con pitch 29°→47°)',
    },
    {
        id: 'INCONS-09',
        title: 'Velocidad GPS imposible en camión de bomberos',
        explanation:
            'GPS speed > 150 km/h en un camión de bomberos es dato corrupto (glitch del módulo GPS o corrupción del archivo). Debe filtrarse antes de alimentar cualquier cálculo derivado de velocidad.',
        triggeringTypes: [],
        reference: 'backend/src/config/thresholds.ts GPS_SPEEDS.MAX_VALID=200 demasiado permisivo para camión',
    },
];

/**
 * Enums globales definidos en Prisma schema.
 * Se documentan acá para evitar que el frontend consulte Prisma directamente.
 */
const PRISMA_ENUMS: EnumDefinition[] = [
    {
        name: 'EventType',
        values: ['STABILITY', 'CAN', 'COMBINED', 'GPS', 'SYSTEM', 'MAINTENANCE', 'CUSTOM'],
        description: 'Canal de origen del evento.',
        source: 'prisma/schema.prisma enum EventType',
    },
    {
        name: 'EventSeverity',
        values: ['GRAVE', 'MODERADA', 'LEVE'],
        description: 'Severidad según valor de SI (Stability Index).',
        source: 'prisma/schema.prisma enum EventSeverity',
    },
    {
        name: 'EventStatus',
        values: ['ACTIVE', 'ACKNOWLEDGED', 'RESOLVED', 'EXPIRED', 'ARCHIVED'],
        description: 'Ciclo de vida del evento tras su detección.',
        source: 'prisma/schema.prisma enum EventStatus',
    },
    {
        name: 'EventConditionType',
        values: ['STABILITY', 'CAN', 'GPS', 'COMBINED'],
        description: 'Tipo de condición usada en reglas de alerta.',
        source: 'prisma/schema.prisma enum EventConditionType',
    },
    {
        name: 'GeofenceEventType',
        values: ['ENTER', 'EXIT', 'INSIDE', 'OUTSIDE'],
        description: 'Transición detectada para una geocerca.',
        source: 'prisma/schema.prisma enum GeofenceEventType',
    },
];

/**
 * Metadata de reglas de detección — se deriva del MISMO array que usa el
 * detector (`STABILITY_DETECTION_RULES`). La función `predicate` (no
 * serializable) se descarta; el resto viaja a la UI.
 */
function buildDetectionRules(): DetectionRule[] {
    return STABILITY_DETECTION_RULES.map(({ predicate: _, ...meta }) => ({ ...meta }));
}

function toEntries(obj: Record<string, number | string>, unit: string): ThresholdEntry[] {
    return Object.entries(obj).map(([key, value]) => ({
        key,
        value,
        unit,
        description: '',
    }));
}

/**
 * Ensambla el catálogo completo. Cada llamada lee `thresholds.ts` y el
 * canonicalizador en vivo, así que el resultado siempre refleja lo que el
 * backend está usando en runtime.
 */
export function buildEventCatalog(): EventCatalog {
    const canonicalTypes = Object.entries(SEVERITY_LEVELS).map(([type, severity]) => ({
        type,
        label: EVENT_TYPE_LABELS[type] ?? type,
        severity,
    }));

    const families = Object.entries(TYPE_FAMILIES).map(([family, types]) => ({
        family,
        types: [...types],
    }));

    const contradictions = CONTRADICTION_GROUPS.map((types) => ({
        types: [...types],
        reason:
            types.length === 2
                ? 'Par mutuamente excluyente — no pueden coexistir en el mismo evento.'
                : 'Grupo mutuamente excluyente — como máximo uno puede estar presente en un evento.',
    }));

    const thresholds: ThresholdGroup[] = [
        {
            title: 'SIF (Stability Index Frontal)',
            source: 'backend/src/config/thresholds.ts SIF_THRESHOLDS',
            entries: [
                {
                    key: 'CRITICAL',
                    value: SIF_THRESHOLDS.CRITICAL,
                    unit: '',
                    description: 'Por debajo de este valor se marca riesgo crítico de vuelco frontal.',
                },
                {
                    key: 'STABLE',
                    value: SIF_THRESHOLDS.STABLE,
                    unit: '',
                    description: 'Umbral para considerar el vehículo estable.',
                },
            ],
        },
        {
            title: 'Velocidad y saltos GPS',
            source: 'backend/src/config/thresholds.ts GPS_SPEEDS',
            entries: [
                {
                    key: 'MAX_VALID',
                    value: GPS_SPEEDS.MAX_VALID,
                    unit: 'km/h',
                    description: 'Velocidad máxima aceptada como válida; por encima se considera glitch.',
                },
                {
                    key: 'MAX_VALID_FIRE_TRUCK',
                    value: GPS_SPEEDS.MAX_VALID_FIRE_TRUCK,
                    unit: 'km/h',
                    description:
                        'Tope realista para camión de bomberos incluso en emergencia. Por encima se filtra en ingesta.',
                },
                {
                    key: 'MAX_REASONABLE_MS',
                    value: GPS_SPEEDS.MAX_REASONABLE_MS,
                    unit: 'm/s',
                    description: 'Velocidad máxima razonable para interpolación.',
                },
                {
                    key: 'MAX_JUMP_METERS',
                    value: GPS_SPEEDS.MAX_JUMP_METERS,
                    unit: 'm',
                    description: 'Distancia máxima para considerar un salto GPS válido.',
                },
                {
                    key: 'MAX_INTERPOLATION_METERS',
                    value: GPS_SPEEDS.MAX_INTERPOLATION_METERS,
                    unit: 'm',
                    description: 'Distancia máxima sobre la que se interpolan gaps.',
                },
                {
                    key: 'GPS_INTERPOLATION_THRESHOLD',
                    value: GPS_SPEEDS.GPS_INTERPOLATION_THRESHOLD,
                    unit: 's',
                    description: 'Gap GPS por encima del cual se aplica interpolación.',
                },
            ],
        },
        {
            title: 'Calidad GPS',
            source: 'backend/src/config/thresholds.ts GPS_QUALITY',
            entries: [
                { key: 'MIN_SATELLITES', value: GPS_QUALITY.MIN_SATELLITES, unit: 'sat', description: 'Satélites mínimos para fix válido.' },
                { key: 'HDOP_EXCELLENT', value: GPS_QUALITY.HDOP_EXCELLENT, unit: '', description: 'HDOP por debajo de este valor es excelente.' },
                { key: 'HDOP_GOOD', value: GPS_QUALITY.HDOP_GOOD, unit: '', description: 'HDOP bueno.' },
                { key: 'HDOP_ACCEPTABLE', value: GPS_QUALITY.HDOP_ACCEPTABLE, unit: '', description: 'HDOP aceptable.' },
                { key: 'HDOP_POOR', value: GPS_QUALITY.HDOP_POOR, unit: '', description: 'HDOP a partir del cual se considera malo.' },
                { key: 'MIN_COVERAGE_PERCENT', value: GPS_QUALITY.MIN_COVERAGE_PERCENT, unit: '%', description: 'Cobertura GPS mínima antes de alerta.' },
                { key: 'CRITICAL_COVERAGE_PERCENT', value: GPS_QUALITY.CRITICAL_COVERAGE_PERCENT, unit: '%', description: 'Cobertura GPS crítica.' },
            ],
        },
        {
            title: 'Frecuencias de muestreo',
            source: 'backend/src/config/thresholds.ts SAMPLE_INTERVALS',
            entries: [
                { key: 'ROTATIVO', value: SAMPLE_INTERVALS.ROTATIVO, unit: 's', description: 'Intervalo entre muestras de rotativo.' },
                { key: 'GPS', value: SAMPLE_INTERVALS.GPS, unit: 's', description: 'Intervalo aproximado entre muestras GPS.' },
                { key: 'STABILITY_HZ', value: SAMPLE_INTERVALS.STABILITY_HZ, unit: 'Hz', description: 'Frecuencia de muestreo de estabilidad.' },
                { key: 'STABILITY_MS_PER_SAMPLE', value: SAMPLE_INTERVALS.STABILITY_MS_PER_SAMPLE, unit: 'ms', description: 'Milisegundos por muestra de estabilidad.' },
            ],
        },
        {
            title: 'Parámetros físicos del vehículo',
            source: 'backend/src/config/thresholds.ts STABILITY_PARAMS',
            entries: toEntries(STABILITY_PARAMS as unknown as Record<string, number>, '').map((e) => {
                const notes: Record<string, { unit: string; description: string }> = {
                    K1: { unit: '', description: 'Factor de peso para inclinación frontal.' },
                    K4: { unit: 'm', description: 'Distancia entre ejes frontales.' },
                    H: { unit: 'm', description: 'Altura del centro de gravedad.' },
                    ACCEL_SCALE_FACTOR: { unit: '', description: 'Factor de escala para convertir RAW → m/s².' },
                    ACCMAG_MIN: { unit: 'mg', description: 'Rango válido mínimo de accmag.' },
                    ACCMAG_MAX: { unit: 'mg', description: 'Rango válido máximo de accmag.' },
                };
                const meta = notes[e.key] ?? { unit: e.unit, description: '' };
                return { ...e, unit: meta.unit, description: meta.description };
            }),
        },
        {
            title: 'KPIs de estabilidad por sesión',
            source: 'backend/src/config/thresholds.ts STABILITY_INDEX_KPIS',
            entries: [
                { key: 'EXCELENTE', value: STABILITY_INDEX_KPIS.EXCELENTE, unit: '', description: 'SI medio ≥ EXCELENTE → ⭐⭐⭐.' },
                { key: 'BUENA', value: STABILITY_INDEX_KPIS.BUENA, unit: '', description: 'SI medio ≥ BUENA → ⭐⭐.' },
                { key: 'ACEPTABLE', value: STABILITY_INDEX_KPIS.ACEPTABLE, unit: '', description: 'SI medio ≥ ACEPTABLE → ⭐.' },
            ],
        },
    ];

    // Severidad en M4: se deriva del SUFIJO del tipo emitido por el detector.
    // SI permanece en el contexto del evento, pero no es gate de disparo.
    const severityBands: SeverityBand[] = [
        {
            label: 'GRAVE',
            condition: 'tipo con sufijo _SEVERA / _CRITICA / _ESTRICTA',
            meaning: 'Variante severa de la familia: umbrales más estrictos del detector.',
        },
        {
            label: 'MODERADA',
            condition: 'tipo base (sin sufijo severo)',
            meaning: 'Variante base: regla operativa dispara, riesgo relevante pero sin criterios extremos.',
        },
        {
            label: 'LEVE',
            condition: '(no utilizado en M4 — reservado para futuros matices)',
            meaning: 'No se emite hoy. Se mantiene como posible banda auxiliar.',
        },
    ];

    const antiNoiseFilters: AntiNoiseFilter[] = [
        {
            name: 'Sustained samples',
            description:
                'Exige al menos 5 muestras consecutivas con alguna regla M4 activa (≈500 ms a 10 Hz) antes de emitir un evento. Evita que un pico de sensor se registre como evento.',
            source: 'backend/src/services/StabilityEventService.ts (MIN_SUSTAINED_SAMPLES=5)',
        },
        {
            name: 'Clustering temporal y espacial',
            description:
                'Agrupa eventos dentro de una ventana de 5 s y un radio de 1 km (con tolerancia por velocidad) en un único evento representativo.',
            source: 'backend/src/services/StabilityEventService.ts (clustering de eventos)',
        },
        {
            name: 'Interpolación GPS',
            description:
                'Cuando no hay fix GPS exacto para el instante del evento, interpola entre puntos previos y siguientes.',
            source: 'backend/src/services/StabilityEventService.ts (interpolación GPS)',
        },
    ];

    return {
        generatedAt: new Date().toISOString(),
        enums: PRISMA_ENUMS,
        severity: {
            bands: severityBands,
            sustainedSamplesRequired: 5,
            note:
                'M4: el gate del detector NO es SI. Se dispara cuando alguna regla (MANIOBRA_BRUSCA / INCLINACION_LATERAL_EXCESIVA / CURVA_EXIGENTE) se cumple durante ≥ 5 muestras consecutivas. SI se conserva como contexto/enriquecimiento del evento.',
        },
        detectionRules: buildDetectionRules(),
        canonicalTypes: {
            types: canonicalTypes,
            families,
            contradictions,
            source: 'backend/src/utils/eventTypeCanonicalizer.ts',
        },
        thresholds,
        antiNoiseFilters,
        inconsistencies: LOGICAL_INCONSISTENCIES,
    };
}
