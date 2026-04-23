/**
 * Reglas declarativas de detección M3 de tipos de evento de estabilidad.
 *
 * FUENTE ÚNICA: cada regla combina su predicado (lógica real) con su
 * metadata (condición legible, descripción, variables, etiqueta). El
 * catálogo forense serializa la misma estructura → no existe forma de
 * que la UI muestre una regla distinta a la que el detector aplica.
 *
 * Orden importa: `detectStabilityEventType` retorna el PRIMER tipo cuya
 * `predicate` se cumple. Si ninguna matchea, retorna `FALLBACK_TYPE`.
 */

/** Subconjunto de campos de estabilidad que las reglas necesitan. */
export interface StabilityDetectionPoint {
    si: number;
    roll: number | null;
    ay: number;
    gz: number;
}

export interface DetectionContext {
    curr: StabilityDetectionPoint;
    prev?: StabilityDetectionPoint;
    /** Velocidad del vehículo en el instante (km/h). Se usa en el modelo bicicleta. */
    vehicleSpeed: number;
}

export interface StabilityDetectionRule {
    /** Nombre canónico (mismo literal que emite el detector y consume el canonicalizador). */
    type: string;
    /** Etiqueta humana para UI. */
    label: string;
    /** Condición matemática legible. */
    condition: string;
    /** Variables físicas involucradas. */
    variables: string[];
    /** Descripción operativa. */
    description: string;
    /** Archivo:línea donde vive la implementación (se actualiza si el archivo se mueve). */
    source: string;
    /** Lógica real. Recibe el contexto y retorna si la regla dispara. */
    predicate: (ctx: DetectionContext) => boolean;
}

const abs = Math.abs;

/** Tipo devuelto cuando ninguna regla dispara (SI ≥ 0.50 sin otras señales). */
export const FALLBACK_TYPE = 'RIESGO_VUELCO';

export const STABILITY_DETECTION_RULES: StabilityDetectionRule[] = [
    {
        type: 'VUELCO_INMINENTE',
        label: 'Vuelco Inminente',
        condition: 'SI < 0.10 AND (|roll| > 10° OR |gz| > 30°/s)',
        variables: ['SI', 'roll', 'gz (yaw rate)'],
        description:
            'Riesgo extremo de vuelco: SI en zona crítica junto con inclinación real o rotación rápida del eje Z.',
        source: 'backend/src/services/stabilityDetectionRules.ts',
        predicate: ({ curr }) => {
            const roll = abs(curr.roll ?? 0);
            const gz = abs(curr.gz);
            return curr.si < 0.10 && (roll > 10 || gz > 30);
        },
    },
    {
        type: 'DERIVA_PELIGROSA',
        label: 'Deriva Peligrosa',
        condition: '|gz| > 45°/s AND SI < 0.50',
        variables: ['gz (yaw rate)', 'SI'],
        description:
            'Giro muy rápido del vehículo alrededor del eje vertical con SI ya comprometido — deriva no controlada.',
        source: 'backend/src/services/stabilityDetectionRules.ts',
        predicate: ({ curr }) => abs(curr.gz) > 45 && curr.si < 0.50,
    },
    {
        type: 'MANIOBRA_BRUSCA',
        label: 'Maniobra Brusca',
        condition: '|ay| > 3 m/s²',
        variables: ['ay (aceleración lateral)'],
        description:
            'Aceleración lateral alta — típicamente una curva tomada con demasiada velocidad o cambio de carril agresivo.',
        source: 'backend/src/services/stabilityDetectionRules.ts',
        predicate: ({ curr }) => abs(curr.ay) > 3,
    },
    {
        type: 'DERIVA_LATERAL_SIGNIFICATIVA',
        label: 'Deriva Lateral Significativa',
        condition: '|yaw_rate − ay/max(v,1)| > 0.15 rad/s',
        variables: ['gz (yaw rate)', 'ay', 'velocidad vehículo'],
        description:
            'Modelo bicicleta: diferencia entre el yaw medido y el esperado por la aceleración lateral. Un delta alto indica pérdida de adherencia.',
        source: 'backend/src/services/stabilityDetectionRules.ts',
        predicate: ({ curr, vehicleSpeed }) => {
            const yawRate = abs(curr.gz);
            const ay = abs(curr.ay);
            const expected = ay / Math.max(vehicleSpeed, 1);
            return abs(yawRate - expected) > 0.15;
        },
    },
    {
        type: 'CAMBIO_CARGA',
        label: 'Cambio de Carga',
        condition: 'Δ|roll| > 10° AND Δ|SI| > 0.10 AND SI < 0.50',
        variables: ['roll (muestra previa)', 'SI (muestra previa)'],
        description:
            'Salto abrupto de roll y SI respecto a la muestra anterior — compatible con desplazamiento súbito de carga en el vehículo.',
        source: 'backend/src/services/stabilityDetectionRules.ts',
        predicate: ({ curr, prev }) => {
            if (!prev) return false;
            const roll = abs(curr.roll ?? 0);
            const prevRoll = abs(prev.roll ?? 0);
            const deltaRoll = abs(roll - prevRoll);
            const deltaSi = abs(curr.si - prev.si);
            return deltaRoll > 10 && deltaSi > 0.10 && curr.si < 0.50;
        },
    },
    {
        type: 'RIESGO_VUELCO',
        label: 'Riesgo Vuelco',
        condition: 'SI < 0.50 (fallback específico)',
        variables: ['SI'],
        description:
            'Caso general cuando el SI está en zona de evento pero ninguna regla específica aplica. Actúa como clasificación por defecto.',
        source: 'backend/src/services/stabilityDetectionRules.ts',
        predicate: ({ curr }) => curr.si < 0.50,
    },
];

/**
 * Ejecuta las reglas en orden. Retorna el tipo de la primera que dispara, o
 * `FALLBACK_TYPE` si ninguna cumple (preserva el comportamiento legacy donde
 * la función siempre devolvía `RIESGO_VUELCO` como último recurso).
 */
export function detectStabilityEventType(ctx: DetectionContext): string {
    for (const rule of STABILITY_DETECTION_RULES) {
        if (rule.predicate(ctx)) return rule.type;
    }
    return FALLBACK_TYPE;
}
