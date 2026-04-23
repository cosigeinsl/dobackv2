/**
 * Canonicalizador de Tipos de Eventos de Estabilidad (modelo M4).
 *
 * Modelo operativo (reemplaza la taxonomía anterior):
 *   · MANIOBRA_BRUSCA                  + MANIOBRA_BRUSCA_SEVERA
 *   · INCLINACION_LATERAL_EXCESIVA     + INCLINACION_LATERAL_EXCESIVA_CRITICA
 *   · CURVA_EXIGENTE                   + CURVA_EXIGENTE_ESTRICTA
 *   · ESTABILIDAD_BAJA (fallback para eventos históricos sin mapeo válido)
 *
 * Dentro de cada familia la variante severa y la base son mutuamente
 * excluyentes (solo la severa sobrevive). Las familias entre sí pueden
 * coexistir porque capturan fenómenos físicos distintos.
 *
 * Los eventos persistidos antes del switch a M4 llevan tipos legacy
 * (VUELCO_INMINENTE, DERIVA_PELIGROSA, FRENADA_SEVERA, …). Se traducen al
 * modelo nuevo vía `LEGACY_TYPE_MAP` — la traducción es APROXIMADA y está
 * documentada en cada entrada.
 */

export type StabilityEventType =
    | 'MANIOBRA_BRUSCA'
    | 'MANIOBRA_BRUSCA_SEVERA'
    | 'INCLINACION_LATERAL_EXCESIVA'
    | 'INCLINACION_LATERAL_EXCESIVA_CRITICA'
    | 'CURVA_EXIGENTE'
    | 'CURVA_EXIGENTE_ESTRICTA'
    | 'ESTABILIDAD_BAJA';

/**
 * Prioridad numérica del tipo (mayor = más severo).
 * La usamos para resolver familias (solo la severa de cada familia sobrevive)
 * y para ordenar los tipos en UI/reportes.
 */
export const SEVERITY_LEVELS: Record<StabilityEventType, number> = {
    INCLINACION_LATERAL_EXCESIVA_CRITICA: 90,
    CURVA_EXIGENTE_ESTRICTA: 80,
    MANIOBRA_BRUSCA_SEVERA: 70,
    INCLINACION_LATERAL_EXCESIVA: 60,
    CURVA_EXIGENTE: 55,
    MANIOBRA_BRUSCA: 50,
    ESTABILIDAD_BAJA: 10,
};

/**
 * Familias: dentro de cada familia solo puede coexistir el tipo de mayor
 * severidad (severo sustituye a base).
 */
export const TYPE_FAMILIES: Record<string, StabilityEventType[]> = {
    MANIOBRA_BRUSCA: ['MANIOBRA_BRUSCA_SEVERA', 'MANIOBRA_BRUSCA'],
    INCLINACION_LATERAL_EXCESIVA: [
        'INCLINACION_LATERAL_EXCESIVA_CRITICA',
        'INCLINACION_LATERAL_EXCESIVA',
    ],
    CURVA_EXIGENTE: ['CURVA_EXIGENTE_ESTRICTA', 'CURVA_EXIGENTE'],
};

/**
 * Grupos de contradicción (tipos mutuamente excluyentes).
 * En M4 no hay direccionalidad (izq/der) ni pares físicamente imposibles:
 * las 3 familias son ortogonales por diseño de sus umbrales.
 */
export const CONTRADICTION_GROUPS: StabilityEventType[][] = [];

/** Labels humanos para UI / PDF / narrativa. */
export const EVENT_TYPE_LABELS: Record<string, string> = {
    MANIOBRA_BRUSCA: 'Maniobra Brusca',
    MANIOBRA_BRUSCA_SEVERA: 'Maniobra Brusca (severa)',
    INCLINACION_LATERAL_EXCESIVA: 'Inclinación Lateral Excesiva',
    INCLINACION_LATERAL_EXCESIVA_CRITICA: 'Inclinación Lateral Crítica',
    CURVA_EXIGENTE: 'Curva Exigente',
    CURVA_EXIGENTE_ESTRICTA: 'Curva Exigente (estricta)',
    ESTABILIDAD_BAJA: 'Estabilidad Baja',
};

/**
 * Mapeo de tipos LEGACY (pre-M4) al modelo M4.
 *
 * Criterio:
 *   · Los tipos laterales basados en roll → familia INCLINACION.
 *   · Los tipos yaw/direccionales → familia MANIOBRA.
 *   · Los tipos basados en aceleración lateral o curva → familia CURVA.
 *   · Los tipos longitudinales (FRENADA/ACELERACION) se mapean a MANIOBRA
 *     como aproximación: capturan "cambio súbito" aunque en M4 no se emiten.
 *
 * LIMITACIÓN: los modelos no son equivalentes 1:1. Este mapping existe solo
 * para que eventos históricos se muestren con labels nuevas; NO debe usarse
 * para recalcular métricas finas.
 */
export const LEGACY_TYPE_MAP: Record<string, StabilityEventType> = {
    // Familia VUELCO (roll/inclinación) → INCLINACION_LATERAL_EXCESIVA
    VUELCO_INMINENTE: 'INCLINACION_LATERAL_EXCESIVA_CRITICA',
    VUELCO_CRITICO: 'INCLINACION_LATERAL_EXCESIVA_CRITICA',
    VUELCO_LATERAL: 'INCLINACION_LATERAL_EXCESIVA_CRITICA',
    VUELCO_LATERAL_DERECHA: 'INCLINACION_LATERAL_EXCESIVA_CRITICA',
    VUELCO_LATERAL_IZQUIERDA: 'INCLINACION_LATERAL_EXCESIVA_CRITICA',
    RIESGO_VUELCO: 'INCLINACION_LATERAL_EXCESIVA',
    CAMBIO_CARGA: 'INCLINACION_LATERAL_EXCESIVA',
    ZONA_INESTABLE: 'INCLINACION_LATERAL_EXCESIVA',

    // Vuelco frontal (pitch-based, categoría discutible en bomberos) → MANIOBRA severa
    VUELCO_FRONTAL: 'MANIOBRA_BRUSCA_SEVERA',
    VUELCO_FRONTAL_CRITICO: 'MANIOBRA_BRUSCA_SEVERA',

    // Familia DERIVA (yaw rate alto) → MANIOBRA
    DERIVA_PELIGROSA: 'MANIOBRA_BRUSCA_SEVERA',
    DERIVA_PELIGROSA_DERECHA: 'MANIOBRA_BRUSCA_SEVERA',
    DERIVA_PELIGROSA_IZQUIERDA: 'MANIOBRA_BRUSCA_SEVERA',

    // Deriva lateral (modelo bicicleta ay/v) → CURVA
    DERIVA_LATERAL_SIGNIFICATIVA: 'CURVA_EXIGENTE',

    // Familia FRENADA/ACELERACION (longitudinal) → MANIOBRA (aproximado)
    FRENADA_SEVERA: 'MANIOBRA_BRUSCA_SEVERA',
    FRENADA_BRUSCA: 'MANIOBRA_BRUSCA',
    ACELERACION_SEVERA: 'MANIOBRA_BRUSCA_SEVERA',
    ACELERACION_FUERTE: 'MANIOBRA_BRUSCA',

    // Curvas rápidas direccionales → CURVA (se pierde lado)
    CURVA_RAPIDA_DERECHA: 'CURVA_EXIGENTE',
    CURVA_RAPIDA_IZQUIERDA: 'CURVA_EXIGENTE',

    // Identidades (nombres que coinciden literalmente entre legacy y M4)
    MANIOBRA_BRUSCA: 'MANIOBRA_BRUSCA',
    ESTABILIDAD_BAJA: 'ESTABILIDAD_BAJA',
};

/**
 * Aplica el mapping legacy. Si el tipo ya es M4 válido, lo retorna tal cual.
 * Si no existe ni en M4 ni en el mapping, retorna null (desconocido).
 */
export function mapLegacyType(raw: string): StabilityEventType | null {
    const t = raw.trim().toUpperCase();
    if (t in SEVERITY_LEVELS) return t as StabilityEventType;
    return LEGACY_TYPE_MAP[t] ?? null;
}

/**
 * Canonicaliza una lista de tipos (posiblemente legacy) al modelo M4.
 * Pasos:
 *   1. Traducir cada tipo vía `mapLegacyType`.
 *   2. Deduplicar.
 *   3. Colapsar familias (solo la variante de mayor severidad por familia).
 *   4. Ordenar por severidad descendente.
 *
 * Si el input queda vacío tras la traducción, devuelve `['ESTABILIDAD_BAJA']`.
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
    const processed = new Set<string>();

    for (const [family, members] of Object.entries(TYPE_FAMILIES)) {
        const present = types.filter(t => members.includes(t));
        if (present.length > 0) {
            const top = present.reduce((a, b) =>
                (SEVERITY_LEVELS[a] ?? 0) >= (SEVERITY_LEVELS[b] ?? 0) ? a : b);
            result.push(top);
            processed.add(family);
        }
    }

    // Tipos fuera de familia (p. ej. ESTABILIDAD_BAJA)
    for (const t of types) {
        const belongsToFamily = Object.values(TYPE_FAMILIES).some(m => m.includes(t));
        if (!belongsToFamily) result.push(t);
    }

    return Array.from(new Set(result));
}

/** Tipo principal (el de mayor severidad) para filtros/orden. */
export function pickPrimaryType(types: string[]): string {
    if (types.length === 0) return 'ESTABILIDAD_BAJA';
    const canonical = canonicalizeTypes(types);
    return canonical[0] ?? 'ESTABILIDAD_BAJA';
}

export function isValidEventType(type: string): boolean {
    const t = type.trim().toUpperCase();
    return t in SEVERITY_LEVELS || t in LEGACY_TYPE_MAP;
}

export function getTypeSeverity(type: string): number {
    const mapped = mapLegacyType(type);
    if (!mapped) return 0;
    return SEVERITY_LEVELS[mapped] ?? 0;
}

/**
 * Convierte un tipo (posiblemente legacy) a label humano para UI/PDF.
 * Soporta formatos compuestos ("TIPO1,TIPO2") y legacy con severidad prefija
 * ("MODERADA:TIPO"). Después del split, cada elemento pasa por el mapping.
 */
export function humanizeEventType(raw: string): string {
    const upper = raw.trim().toUpperCase();
    const cleaned = upper.includes(':') ? upper.split(':').pop()! : upper;

    const translateOne = (token: string) => {
        const mapped = mapLegacyType(token);
        if (mapped) return EVENT_TYPE_LABELS[mapped];
        // Fallback estético si el tipo es completamente desconocido
        return token.replace(/_/g, ' ');
    };

    if (cleaned.includes(',')) {
        return cleaned.split(',').map(t => translateOne(t.trim())).join(', ');
    }
    return translateOne(cleaned);
}
