/**
 * Reglas declarativas de detección M4 de tipos de evento de estabilidad.
 *
 * MODELO OPERATIVO (reemplaza el anterior M3 basado en SI):
 * Tres familias de eventos de riesgo de vuelco, claras y defendibles:
 *   1. MANIOBRA_BRUSCA            — rotación rápida sin inclinación aún
 *   2. INCLINACION_LATERAL_EXCESIVA — roll alto con baja dinámica
 *   3. CURVA_EXIGENTE             — aceleración lateral alta sin inclinación extrema
 *
 * Cada familia puede tener un nivel severo con umbrales más estrictos.
 *
 * CONTEXTO FÍSICO (no renombrar sin validar contra datos reales):
 *   · gy  → yaw rate operativo del sistema (NO gz — validado 2026-04-23).
 *   · ay  → aceleración lateral en escala raw del CSV (tipo mg). Los umbrales
 *           numéricos (100 / 300 / 350 / 400) son calibración provisional y
 *           NO deben interpretarse como m/s².
 *   · roll → inclinación lateral en grados.
 *   · si  → stability index 0-1. Se conserva en el contexto para enriquecer
 *           severidad/explicación, NO como gate de disparo.
 *
 * ORDEN DE EVALUACIÓN: severo antes de base en cada familia. Las familias son
 * mutuamente excluyentes por diseño (los umbrales de "otras variables" en cada
 * regla las hacen no coincidir en la misma muestra). Si ninguna regla dispara,
 * `detectStabilityEventType` devuelve `null` → no hay evento.
 *
 * ANTI-RUIDO: este módulo evalúa una muestra por vez; la duración mínima
 * (≥ 3–5 muestras consecutivas a 10 Hz) la impone el caller vía `sustainedMask`.
 */

export interface StabilityDetectionPoint {
    /** Stability index 0-1. Contexto; no se usa como gate. */
    si: number;
    /** Inclinación lateral en grados; nullable cuando el sensor falla. */
    roll: number | null;
    /** Aceleración lateral en escala raw del CSV (≈ mg). */
    ay: number;
    /** Yaw rate operativo — campo `gy` del CSV validado 2026-04-23. */
    gy: number;
    /** Pitch en grados; se mantiene en contexto para futuras reglas de frenada. */
    pitch?: number | null;
}

export interface DetectionContext {
    curr: StabilityDetectionPoint;
    prev?: StabilityDetectionPoint;
    /** Velocidad del vehículo (km/h) — contexto para corroboración, no usado por las reglas actuales. */
    vehicleSpeed?: number;
}

export interface StabilityDetectionRule {
    /** Nombre canónico emitido; consumido por canonicalizador y catálogo. */
    type: string;
    /** Etiqueta humana para UI. */
    label: string;
    /** Condición matemática legible. */
    condition: string;
    /** Variables físicas involucradas. */
    variables: string[];
    /** Descripción operativa. */
    description: string;
    /** Archivo:línea del predicado. */
    source: string;
    /** Lógica real. */
    predicate: (ctx: DetectionContext) => boolean;
}

const abs = Math.abs;
const rollOf = (p: StabilityDetectionPoint) => abs(p.roll ?? 0);

export const STABILITY_DETECTION_RULES: StabilityDetectionRule[] = [
    // ── CURVA_EXIGENTE (familia 3) ────────────────────────────────────────
    {
        type: 'CURVA_EXIGENTE_ESTRICTA',
        label: 'Curva Exigente (estricta)',
        condition: '|ay| > 350 AND |roll| < 20 AND |gy| < 10',
        variables: ['ay (raw ≈ mg)', 'roll (°)', 'gy (yaw rate)'],
        description:
            'Aceleración lateral muy alta sin inclinación extrema ni rotación dominante. Compatible con curva tomada cerca del límite operativo.',
        source: 'backend/src/services/stabilityDetectionRules.ts',
        predicate: ({ curr }) =>
            abs(curr.ay) > 350 && rollOf(curr) < 20 && abs(curr.gy) < 10,
    },
    {
        type: 'CURVA_EXIGENTE',
        label: 'Curva Exigente',
        condition: '|ay| > 300 AND |roll| < 20 AND |gy| < 10',
        variables: ['ay (raw ≈ mg)', 'roll (°)', 'gy (yaw rate)'],
        description:
            'Aceleración lateral alta sin inclinación extrema. Curva de exigencia dinámica relevante; no implica vuelco consumado.',
        source: 'backend/src/services/stabilityDetectionRules.ts',
        predicate: ({ curr }) =>
            abs(curr.ay) > 300 && rollOf(curr) < 20 && abs(curr.gy) < 10,
    },

    // ── INCLINACION_LATERAL_EXCESIVA (familia 2) ──────────────────────────
    {
        type: 'INCLINACION_LATERAL_EXCESIVA_CRITICA',
        label: 'Inclinación Lateral Crítica',
        condition: '|roll| >= 30 AND |ay| < 100 AND |gy| < 3',
        variables: ['roll (°)', 'ay (raw ≈ mg)', 'gy (yaw rate)'],
        description:
            'Inclinación lateral muy alta con dinámica baja. Compatible con postura anómala, desnivel o pérdida de verticalidad con riesgo de vuelco si se mantiene.',
        source: 'backend/src/services/stabilityDetectionRules.ts',
        predicate: ({ curr }) =>
            rollOf(curr) >= 30 && abs(curr.ay) < 100 && abs(curr.gy) < 3,
    },
    {
        type: 'INCLINACION_LATERAL_EXCESIVA',
        label: 'Inclinación Lateral Excesiva',
        condition: '|roll| > 20 AND |ay| < 100 AND |gy| < 3',
        variables: ['roll (°)', 'ay (raw ≈ mg)', 'gy (yaw rate)'],
        description:
            'Inclinación lateral elevada en baja dinámica (sin aceleración lateral ni rotación). Riesgo operativo por postura.',
        source: 'backend/src/services/stabilityDetectionRules.ts',
        predicate: ({ curr }) =>
            rollOf(curr) > 20 && abs(curr.ay) < 100 && abs(curr.gy) < 3,
    },

    // ── MANIOBRA_BRUSCA (familia 1) ───────────────────────────────────────
    {
        type: 'MANIOBRA_BRUSCA_SEVERA',
        label: 'Maniobra Brusca (severa)',
        condition: '|gy| >= 25 AND |roll| < 10',
        variables: ['gy (yaw rate)', 'roll (°)'],
        description:
            'Rotación muy rápida sin inclinación consolidada. Compatible con volantazo o corrección violenta de trayectoria.',
        source: 'backend/src/services/stabilityDetectionRules.ts',
        predicate: ({ curr }) => abs(curr.gy) >= 25 && rollOf(curr) < 10,
    },
    {
        type: 'MANIOBRA_BRUSCA',
        label: 'Maniobra Brusca',
        condition: '|gy| > 15 AND |roll| < 10',
        variables: ['gy (yaw rate)', 'roll (°)'],
        description:
            'Giro agresivo sin inclinación lateral elevada. Compatible con giro rápido o corrección brusca de trayectoria.',
        source: 'backend/src/services/stabilityDetectionRules.ts',
        predicate: ({ curr }) => abs(curr.gy) > 15 && rollOf(curr) < 10,
    },
];

/**
 * Evalúa las reglas en orden y retorna el tipo de la primera que dispara, o
 * `null` si ninguna cumple → no hay evento detectable en esta muestra.
 *
 * Contrato respecto al detector anterior (M3): ahora retorna `null` en vez de
 * devolver un fallback genérico. El caller decide si persiste el evento según
 * el resultado + el filtro anti-ruido temporal (sustained samples).
 */
export function detectStabilityEventType(ctx: DetectionContext): string | null {
    for (const rule of STABILITY_DETECTION_RULES) {
        if (rule.predicate(ctx)) return rule.type;
    }
    return null;
}

/** Familia base a la que pertenece un tipo emitido (para narratives y UI). */
export function getEventFamily(type: string): 'MANIOBRA_BRUSCA' | 'INCLINACION_LATERAL_EXCESIVA' | 'CURVA_EXIGENTE' | null {
    if (type === 'MANIOBRA_BRUSCA' || type === 'MANIOBRA_BRUSCA_SEVERA') return 'MANIOBRA_BRUSCA';
    if (type === 'INCLINACION_LATERAL_EXCESIVA' || type === 'INCLINACION_LATERAL_EXCESIVA_CRITICA') return 'INCLINACION_LATERAL_EXCESIVA';
    if (type === 'CURVA_EXIGENTE' || type === 'CURVA_EXIGENTE_ESTRICTA') return 'CURVA_EXIGENTE';
    return null;
}
