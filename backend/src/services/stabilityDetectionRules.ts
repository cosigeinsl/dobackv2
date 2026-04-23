/**
 * Reglas declarativas de los detectores primarios (taxonomía final, español).
 *
 * FUENTE ÚNICA DE REGLAS:
 *   · Eje de guiñada     → `config/eventDetection.ts::DYNAMIC_ROTATION_AXIS`
 *   · Umbrales físicos   → `config/eventDetection.ts::EVENT_THRESHOLDS`
 *   · Anti-ruido         → `config/eventDetection.ts::MIN_SUSTAINED_SAMPLES`
 *   · Prioridad/severidad → `config/eventDetection.ts::EVENT_PRIORITY`
 *
 * El predicado y su metadata viajan juntos — el catálogo forense y el
 * detector no pueden desincronizarse.
 *
 * Los 3 detectores primarios viven acá. El detector compuesto
 * (`RIESGO_COMPUESTO_DE_VUELCO`) vive aparte en `compoundEventDetector.ts`
 * porque opera sobre ventanas de eventos ya detectados, no sobre muestras
 * instantáneas.
 */

import {
    DYNAMIC_ROTATION_AXIS,
    EVENT_THRESHOLDS,
    AY_SCALE_CURRENT,
    CALIBRATION_STATUS,
    type CanonicalEventType,
} from '../config/eventDetection';

/**
 * Subconjunto de campos de estabilidad que las reglas necesitan.
 * Incluye `gy` Y `gz` porque el eje dinámico se elige por config
 * (`DYNAMIC_ROTATION_AXIS`). Código que antes leía `gz` como yaw debe
 * migrarse a leer `pt[DYNAMIC_ROTATION_AXIS]`.
 */
export interface StabilityDetectionPoint {
    /** Stability index 0-1. Contexto/apoyo. NO es gate. */
    si: number;
    /** Inclinación lateral en grados. */
    roll: number | null;
    /** Aceleración lateral en la escala definida por AY_SCALE_CURRENT. */
    ay: number;
    /** Velocidad angular en el eje Y. Configurable como yaw rate vía DYNAMIC_ROTATION_AXIS. */
    gy: number;
    /** Velocidad angular en el eje Z. Ídem. */
    gz: number;
    /** Pitch en grados — reservado para futuras reglas. */
    pitch?: number | null;
}

export interface DetectionContext {
    curr: StabilityDetectionPoint;
    prev?: StabilityDetectionPoint;
    /** Velocidad del vehículo (km/h) — contexto, no usado por las reglas actuales. */
    vehicleSpeed?: number;
}

export interface StabilityDetectionRule {
    type: CanonicalEventType;
    label: string;
    condition: string;
    variables: string[];
    description: string;
    source: string;
    predicate: (ctx: DetectionContext) => boolean;
}

const abs = Math.abs;
const rollOf = (p: StabilityDetectionPoint) => abs(p.roll ?? 0);
/** Lee el yaw rate vigente según config (hoy `gy`, configurable). */
const yawOf = (p: StabilityDetectionPoint) => abs(p[DYNAMIC_ROTATION_AXIS]);

const T = EVENT_THRESHOLDS;

export const STABILITY_DETECTION_RULES: StabilityDetectionRule[] = [
    // ── INCLINACION_LATERAL_EXCESIVA (prioridad ALTA / MUY_ALTA) ───────────
    {
        type: 'INCLINACION_LATERAL_EXCESIVA_CRITICA',
        label: 'Inclinación Lateral Crítica',
        condition: `|roll| >= ${T.INCLINACION_LATERAL_EXCESIVA.roll_critica} AND |ay| < ${T.INCLINACION_LATERAL_EXCESIVA.ay_max} AND |yaw| < ${T.INCLINACION_LATERAL_EXCESIVA.yaw_rate_max}`,
        variables: ['roll (°)', 'ay', 'yaw rate (gy)'],
        description:
            'Inclinación lateral muy alta con dinámica baja. Compatible con postura anómala, desnivel o pérdida de verticalidad con riesgo de vuelco si se mantiene.',
        source: 'backend/src/services/stabilityDetectionRules.ts',
        predicate: ({ curr }) =>
            rollOf(curr) >= T.INCLINACION_LATERAL_EXCESIVA.roll_critica &&
            abs(curr.ay) < T.INCLINACION_LATERAL_EXCESIVA.ay_max &&
            yawOf(curr) < T.INCLINACION_LATERAL_EXCESIVA.yaw_rate_max,
    },
    {
        type: 'INCLINACION_LATERAL_EXCESIVA',
        label: 'Inclinación Lateral Excesiva',
        condition: `|roll| > ${T.INCLINACION_LATERAL_EXCESIVA.roll_base} AND |ay| < ${T.INCLINACION_LATERAL_EXCESIVA.ay_max} AND |yaw| < ${T.INCLINACION_LATERAL_EXCESIVA.yaw_rate_max}`,
        variables: ['roll (°)', 'ay', 'yaw rate (gy)'],
        description:
            'Inclinación lateral elevada en baja dinámica. Riesgo operativo por postura.',
        source: 'backend/src/services/stabilityDetectionRules.ts',
        predicate: ({ curr }) =>
            rollOf(curr) > T.INCLINACION_LATERAL_EXCESIVA.roll_base &&
            abs(curr.ay) < T.INCLINACION_LATERAL_EXCESIVA.ay_max &&
            yawOf(curr) < T.INCLINACION_LATERAL_EXCESIVA.yaw_rate_max,
    },

    // ── CARGA_LATERAL_ELEVADA (prioridad MEDIA_ALTA / ALTA) ────────────────
    {
        type: 'CARGA_LATERAL_ELEVADA_ESTRICTA',
        label: 'Carga Lateral Elevada (estricta)',
        condition: `|ay| > ${T.CARGA_LATERAL_ELEVADA.ay_estricta} AND |roll| < ${T.CARGA_LATERAL_ELEVADA.roll_max} AND |yaw| < ${T.CARGA_LATERAL_ELEVADA.yaw_rate_max}`,
        variables: [`ay (${AY_SCALE_CURRENT})`, 'roll (°)', 'yaw rate (gy)'],
        description:
            'Aceleración lateral muy alta sin inclinación extrema ni rotación dominante. Compatible con curva tomada cerca del límite operativo.',
        source: 'backend/src/services/stabilityDetectionRules.ts',
        predicate: ({ curr }) =>
            abs(curr.ay) > T.CARGA_LATERAL_ELEVADA.ay_estricta &&
            rollOf(curr) < T.CARGA_LATERAL_ELEVADA.roll_max &&
            yawOf(curr) < T.CARGA_LATERAL_ELEVADA.yaw_rate_max,
    },
    {
        type: 'CARGA_LATERAL_ELEVADA',
        label: 'Carga Lateral Elevada',
        condition: `|ay| > ${T.CARGA_LATERAL_ELEVADA.ay_base} AND |roll| < ${T.CARGA_LATERAL_ELEVADA.roll_max} AND |yaw| < ${T.CARGA_LATERAL_ELEVADA.yaw_rate_max}`,
        variables: [`ay (${AY_SCALE_CURRENT})`, 'roll (°)', 'yaw rate (gy)'],
        description:
            'Aceleración lateral alta sin inclinación extrema. Carga lateral relevante sobre el vehículo; no implica vuelco consumado.',
        source: 'backend/src/services/stabilityDetectionRules.ts',
        predicate: ({ curr }) =>
            abs(curr.ay) > T.CARGA_LATERAL_ELEVADA.ay_base &&
            rollOf(curr) < T.CARGA_LATERAL_ELEVADA.roll_max &&
            yawOf(curr) < T.CARGA_LATERAL_ELEVADA.yaw_rate_max,
    },

    // ── MANIOBRA_BRUSCA (prioridad MEDIA / MEDIA_ALTA) ─────────────────────
    {
        type: 'MANIOBRA_BRUSCA_SEVERA',
        label: 'Maniobra Brusca (severa)',
        condition: `|yaw| >= ${T.MANIOBRA_BRUSCA.yaw_rate_severa} AND |roll| < ${T.MANIOBRA_BRUSCA.roll_max}`,
        variables: ['yaw rate (gy)', 'roll (°)'],
        description:
            'Rotación muy rápida sin inclinación consolidada. Compatible con volantazo o corrección violenta de trayectoria.',
        source: 'backend/src/services/stabilityDetectionRules.ts',
        predicate: ({ curr }) =>
            yawOf(curr) >= T.MANIOBRA_BRUSCA.yaw_rate_severa &&
            rollOf(curr) < T.MANIOBRA_BRUSCA.roll_max,
    },
    {
        type: 'MANIOBRA_BRUSCA',
        label: 'Maniobra Brusca',
        condition: `|yaw| > ${T.MANIOBRA_BRUSCA.yaw_rate_base} AND |roll| < ${T.MANIOBRA_BRUSCA.roll_max}`,
        variables: ['yaw rate (gy)', 'roll (°)'],
        description:
            'Giro agresivo sin inclinación lateral elevada. Compatible con giro rápido o corrección brusca de trayectoria.',
        source: 'backend/src/services/stabilityDetectionRules.ts',
        predicate: ({ curr }) =>
            yawOf(curr) > T.MANIOBRA_BRUSCA.yaw_rate_base &&
            rollOf(curr) < T.MANIOBRA_BRUSCA.roll_max,
    },
];

/**
 * Ejecuta las reglas en orden (severa antes de base por familia) y retorna
 * el tipo de la primera que dispara. Si ninguna cumple, retorna `null` —
 * no hay evento detectable.
 *
 * NOTA: SI no se consulta acá. Es contexto, no gate. El caller puede usarlo
 * para enriquecer la severidad, pero nunca como trigger.
 */
export function detectStabilityEventType(ctx: DetectionContext): CanonicalEventType | null {
    for (const rule of STABILITY_DETECTION_RULES) {
        if (rule.predicate(ctx)) return rule.type;
    }
    return null;
}

/** Familia a la que pertenece un tipo emitido. */
export function getEventFamily(type: string): CanonicalEventType | null {
    if (type === 'MANIOBRA_BRUSCA' || type === 'MANIOBRA_BRUSCA_SEVERA') return 'MANIOBRA_BRUSCA';
    if (type === 'CARGA_LATERAL_ELEVADA' || type === 'CARGA_LATERAL_ELEVADA_ESTRICTA') return 'CARGA_LATERAL_ELEVADA';
    if (type === 'INCLINACION_LATERAL_EXCESIVA' || type === 'INCLINACION_LATERAL_EXCESIVA_CRITICA') return 'INCLINACION_LATERAL_EXCESIVA';
    if (type === 'RIESGO_COMPUESTO_DE_VUELCO') return 'RIESGO_COMPUESTO_DE_VUELCO';
    return null;
}

/** Metadata de calibración re-exportada para el catálogo forense. */
export { CALIBRATION_STATUS };
