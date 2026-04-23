/**
 * Canonicalizador de Tipos de Eventos de Estabilidad — taxonomía final (español).
 *
 * 4 eventos operativos:
 *   1. MANIOBRA_BRUSCA              (+ MANIOBRA_BRUSCA_SEVERA)
 *   2. CARGA_LATERAL_ELEVADA        (+ CARGA_LATERAL_ELEVADA_ESTRICTA)
 *   3. INCLINACION_LATERAL_EXCESIVA (+ INCLINACION_LATERAL_EXCESIVA_CRITICA)
 *   4. RIESGO_COMPUESTO_DE_VUELCO   (evento de síntesis)
 *   + ESTABILIDAD_BAJA              (fallback — no es evento real)
 *
 * Convivencia histórica: la BD contiene eventos de dos modelos anteriores:
 *   · M3 legacy (VUELCO_*, DERIVA_*, FRENADA_*, ACELERACION_*, CURVA_RAPIDA_*, …)
 *   · M4 español intermedio (CURVA_EXIGENTE, algunas variantes)
 *
 * Ambos se traducen a la taxonomía final vía `LEGACY_TYPE_MAP` — flat, sin
 * encadenamiento. Los eventos históricos NO se reescriben en BD; solo se
 * muestran con la nueva etiqueta.
 *
 * La prioridad/severidad ya NO se deriva del sufijo — lee `EVENT_PRIORITY`
 * de `config/eventDetection.ts`.
 */

import { EVENT_PRIORITY, type CanonicalEventType, type EventPriority } from '../config/eventDetection';

export type StabilityEventType = CanonicalEventType;

/** Orden numérico para comparar severidad. Mayor = más severo. */
const PRIORITY_ORDER: Record<EventPriority, number> = {
    MEDIA: 10,
    MEDIA_ALTA: 20,
    ALTA: 30,
    MUY_ALTA: 40,
};

/** Prioridad numérica por tipo (derivada de EVENT_PRIORITY). */
export const SEVERITY_LEVELS: Record<StabilityEventType, number> = Object.fromEntries(
    Object.entries(EVENT_PRIORITY).map(([type, prio]) => [type, PRIORITY_ORDER[prio]]),
) as Record<StabilityEventType, number>;

/**
 * Familias: dentro de cada una, solo el tipo de mayor severidad sobrevive.
 * El evento compuesto y el fallback son familias de un solo tipo.
 */
export const TYPE_FAMILIES: Record<string, StabilityEventType[]> = {
    MANIOBRA_BRUSCA: ['MANIOBRA_BRUSCA_SEVERA', 'MANIOBRA_BRUSCA'],
    CARGA_LATERAL_ELEVADA: ['CARGA_LATERAL_ELEVADA_ESTRICTA', 'CARGA_LATERAL_ELEVADA'],
    INCLINACION_LATERAL_EXCESIVA: [
        'INCLINACION_LATERAL_EXCESIVA_CRITICA',
        'INCLINACION_LATERAL_EXCESIVA',
    ],
};

/**
 * Grupos de contradicción (mutuamente excluyentes).
 * En la taxonomía final las 3 primarias son ortogonales por diseño de sus
 * umbrales. El evento compuesto puede coexistir con ellas (es su síntesis).
 */
export const CONTRADICTION_GROUPS: StabilityEventType[][] = [];

/** Labels en español para UI / PDF / narrativa. */
export const EVENT_TYPE_LABELS: Record<StabilityEventType, string> = {
    MANIOBRA_BRUSCA: 'Maniobra brusca',
    MANIOBRA_BRUSCA_SEVERA: 'Maniobra brusca severa',
    CARGA_LATERAL_ELEVADA: 'Carga lateral elevada',
    CARGA_LATERAL_ELEVADA_ESTRICTA: 'Carga lateral elevada (estricta)',
    INCLINACION_LATERAL_EXCESIVA: 'Inclinación lateral excesiva',
    INCLINACION_LATERAL_EXCESIVA_CRITICA: 'Inclinación lateral crítica',
    RIESGO_COMPUESTO_DE_VUELCO: 'Riesgo compuesto de vuelco',
    ESTABILIDAD_BAJA: 'Estabilidad baja',
};

// ═══════════════════════════════════════════════════════════════════════════
// LEGACY TYPE MAP — convivencia con M3 y M4
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Flat map de tipos persistidos en BD → taxonomía final.
 *
 * Cubre DOS legados:
 *   · M3 (español, producción histórica — emitido por EventDetectorWithGPS)
 *   · M4 (español intermedio — emitido brevemente por StabilityEventService
 *          en Fase 1 antes de este round)
 *
 * El mapeo es APROXIMADO: los modelos físicos no son equivalentes 1:1.
 * Usar SOLO para presentación y agrupación en UI/reportes; NO para
 * recalcular métricas.
 */
export const LEGACY_TYPE_MAP: Record<string, StabilityEventType> = {
    // ── M3 LEGACY: familia VUELCO (roll/inclinación) → INCLINACION_LATERAL_EXCESIVA
    VUELCO_INMINENTE: 'INCLINACION_LATERAL_EXCESIVA_CRITICA',
    VUELCO_CRITICO: 'INCLINACION_LATERAL_EXCESIVA_CRITICA',
    VUELCO_LATERAL: 'INCLINACION_LATERAL_EXCESIVA_CRITICA',
    VUELCO_LATERAL_DERECHA: 'INCLINACION_LATERAL_EXCESIVA_CRITICA',
    VUELCO_LATERAL_IZQUIERDA: 'INCLINACION_LATERAL_EXCESIVA_CRITICA',
    RIESGO_VUELCO: 'INCLINACION_LATERAL_EXCESIVA',
    CAMBIO_CARGA: 'INCLINACION_LATERAL_EXCESIVA',
    ZONA_INESTABLE: 'INCLINACION_LATERAL_EXCESIVA',

    // ── M3 LEGACY: VUELCO frontal (pitch-based) → MANIOBRA severa (aproximación)
    VUELCO_FRONTAL: 'MANIOBRA_BRUSCA_SEVERA',
    VUELCO_FRONTAL_CRITICO: 'MANIOBRA_BRUSCA_SEVERA',

    // ── M3 LEGACY: familia DERIVA (yaw rate alto) → MANIOBRA
    DERIVA_PELIGROSA: 'MANIOBRA_BRUSCA_SEVERA',
    DERIVA_PELIGROSA_DERECHA: 'MANIOBRA_BRUSCA_SEVERA',
    DERIVA_PELIGROSA_IZQUIERDA: 'MANIOBRA_BRUSCA_SEVERA',

    // ── M3 LEGACY: deriva lateral (modelo bicicleta) → CARGA_LATERAL
    DERIVA_LATERAL_SIGNIFICATIVA: 'CARGA_LATERAL_ELEVADA',

    // ── M3 LEGACY: FRENADA / ACELERACION (longitudinal) → MANIOBRA (aproximación)
    FRENADA_SEVERA: 'MANIOBRA_BRUSCA_SEVERA',
    FRENADA_BRUSCA: 'MANIOBRA_BRUSCA',
    ACELERACION_SEVERA: 'MANIOBRA_BRUSCA_SEVERA',
    ACELERACION_FUERTE: 'MANIOBRA_BRUSCA',

    // ── M3 LEGACY: CURVA_RAPIDA direccional → CARGA_LATERAL (se pierde lado)
    CURVA_RAPIDA_DERECHA: 'CARGA_LATERAL_ELEVADA',
    CURVA_RAPIDA_IZQUIERDA: 'CARGA_LATERAL_ELEVADA',

    // ── M4 INTERMEDIO (español — Fase 1 M4, antes de la taxonomía final)
    //    Algunos nombres coinciden literalmente con la taxonomía final (identidad).
    CURVA_EXIGENTE: 'CARGA_LATERAL_ELEVADA',
    CURVA_EXIGENTE_ESTRICTA: 'CARGA_LATERAL_ELEVADA_ESTRICTA',

    // ── ALIAS EN INGLÉS que aparecen en otros detectores / utilidades
    ABRUPT_MANEUVER: 'MANIOBRA_BRUSCA',
    HARSH_MANEUVER: 'MANIOBRA_BRUSCA',
    ROLLOVER_IMMINENT: 'INCLINACION_LATERAL_EXCESIVA_CRITICA',
    ROLLOVER_RISK: 'INCLINACION_LATERAL_EXCESIVA',
    DANGEROUS_DRIFT: 'MANIOBRA_BRUSCA_SEVERA',

    // ── IDENTIDADES (el mismo literal que en la taxonomía final)
    MANIOBRA_BRUSCA: 'MANIOBRA_BRUSCA',
    MANIOBRA_BRUSCA_SEVERA: 'MANIOBRA_BRUSCA_SEVERA',
    CARGA_LATERAL_ELEVADA: 'CARGA_LATERAL_ELEVADA',
    CARGA_LATERAL_ELEVADA_ESTRICTA: 'CARGA_LATERAL_ELEVADA_ESTRICTA',
    INCLINACION_LATERAL_EXCESIVA: 'INCLINACION_LATERAL_EXCESIVA',
    INCLINACION_LATERAL_EXCESIVA_CRITICA: 'INCLINACION_LATERAL_EXCESIVA_CRITICA',
    RIESGO_COMPUESTO_DE_VUELCO: 'RIESGO_COMPUESTO_DE_VUELCO',
    ESTABILIDAD_BAJA: 'ESTABILIDAD_BAJA',
};

// ═══════════════════════════════════════════════════════════════════════════
// API PÚBLICA (compatibilidad con consumidores existentes)
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Aplica LEGACY_TYPE_MAP. Si el tipo ya es canónico, lo retorna tal cual.
 * Si es desconocido (ni canónico ni legacy), retorna null.
 */
export function mapLegacyType(raw: string): StabilityEventType | null {
    const t = raw.trim().toUpperCase();
    if (t in SEVERITY_LEVELS) return t as StabilityEventType;
    return LEGACY_TYPE_MAP[t] ?? null;
}

/**
 * Canonicaliza una lista de tipos (posiblemente mixta legacy/final):
 *   1. Traduce cada tipo vía mapLegacyType
 *   2. Deduplica
 *   3. Colapsa familias (solo la variante más severa por familia)
 *   4. Ordena por severidad descendente
 *
 * Si el input queda vacío tras la traducción → `['ESTABILIDAD_BAJA']`.
 */
export function canonicalizeTypes(types: string[], _siValues?: Map<string, number>): string[] {
    const translated = new Set<StabilityEventType>();
    for (const raw of types) {
        const mapped = mapLegacyType(raw);
        if (mapped) translated.add(mapped);
    }
    if (translated.size === 0) return ['ESTABILIDAD_BAJA'];

    const collapsed = applyFamilyCollapse(Array.from(translated));
    return collapsed.sort((a, b) => (SEVERITY_LEVELS[b] ?? 0) - (SEVERITY_LEVELS[a] ?? 0));
}

function applyFamilyCollapse(types: StabilityEventType[]): StabilityEventType[] {
    const result: StabilityEventType[] = [];

    for (const members of Object.values(TYPE_FAMILIES)) {
        const present = types.filter(t => members.includes(t));
        if (present.length > 0) {
            const top = present.reduce((a, b) =>
                (SEVERITY_LEVELS[a] ?? 0) >= (SEVERITY_LEVELS[b] ?? 0) ? a : b);
            result.push(top);
        }
    }

    // Tipos fuera de familia (RIESGO_COMPUESTO_DE_VUELCO, ESTABILIDAD_BAJA)
    for (const t of types) {
        const belongsToFamily = Object.values(TYPE_FAMILIES).some(m => m.includes(t));
        if (!belongsToFamily) result.push(t);
    }

    return Array.from(new Set(result));
}

/** Tipo principal (mayor severidad) para filtros/orden. */
export function pickPrimaryType(types: string[]): string {
    if (types.length === 0) return 'ESTABILIDAD_BAJA';
    return canonicalizeTypes(types)[0] ?? 'ESTABILIDAD_BAJA';
}

/** Un tipo es válido si es canónico o tiene mapping legacy. */
export function isValidEventType(type: string): boolean {
    const t = type.trim().toUpperCase();
    return t in SEVERITY_LEVELS || t in LEGACY_TYPE_MAP;
}

/** Severidad numérica de un tipo (con fallback a 0). */
export function getTypeSeverity(type: string): number {
    const mapped = mapLegacyType(type);
    if (!mapped) return 0;
    return SEVERITY_LEVELS[mapped] ?? 0;
}

/**
 * Convierte un tipo (posiblemente legacy) a label humano para UI/PDF.
 * Soporta compuestos ("T1,T2") y prefijos de severidad legacy ("MODERADA:TIPO").
 */
export function humanizeEventType(raw: string): string {
    const upper = raw.trim().toUpperCase();
    const cleaned = upper.includes(':') ? upper.split(':').pop()! : upper;

    const translateOne = (token: string): string => {
        const mapped = mapLegacyType(token);
        if (mapped) return EVENT_TYPE_LABELS[mapped];
        return token.replace(/_/g, ' '); // fallback estético
    };

    if (cleaned.includes(',')) {
        return cleaned.split(',').map(t => translateOne(t.trim())).join(', ');
    }
    return translateOne(cleaned);
}

/**
 * Dado un label humano (o tipo canónico), devuelve TODOS los tipos físicos
 * (legacy + canónico) que le corresponden — útil para queries SQL que
 * filtren el histórico completo.
 *
 * Ejemplo:
 *   getPhysicalTypesForCanonical('MANIOBRA_BRUSCA_SEVERA')
 *   → ['MANIOBRA_BRUSCA_SEVERA', 'DERIVA_PELIGROSA', 'DERIVA_PELIGROSA_DERECHA',
 *      'DERIVA_PELIGROSA_IZQUIERDA', 'FRENADA_SEVERA', 'ACELERACION_SEVERA',
 *      'VUELCO_FRONTAL', 'VUELCO_FRONTAL_CRITICO', 'DANGEROUS_DRIFT']
 */
export function getPhysicalTypesForCanonical(canonical: StabilityEventType): string[] {
    const result: string[] = [canonical];
    for (const [legacy, target] of Object.entries(LEGACY_TYPE_MAP)) {
        if (target === canonical && legacy !== canonical) result.push(legacy);
    }
    return result;
}
