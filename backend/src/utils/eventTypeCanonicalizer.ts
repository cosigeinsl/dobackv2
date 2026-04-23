/**
 * Canonicalizador de Tipos de Eventos de Estabilidad
 * 
 * Este módulo implementa reglas estrictas para eliminar redundancias y contradicciones
 * en los tipos de eventos, manteniendo solo tipos válidos y coherentes.
 * 
 * REGLAS:
 * 1. Un solo nivel por familia (SEVERA elimina BRUSCA)
 * 2. Manejo de contradicciones (LATERAL_DERECHA vs IZQUIERDA → elegir dominante)
 * 3. Coexistencia válida entre familias distintas
 * 
 * Versión: 2.0 (Event-Based)
 */

export type StabilityEventType =
    | 'VUELCO_INMINENTE'
    | 'VUELCO_CRITICO'
    | 'VUELCO_FRONTAL_CRITICO'
    | 'VUELCO_FRONTAL'
    | 'VUELCO_LATERAL_DERECHA'
    | 'VUELCO_LATERAL_IZQUIERDA'
    | 'VUELCO_LATERAL'
    | 'DERIVA_PELIGROSA'
    | 'DERIVA_PELIGROSA_DERECHA'
    | 'DERIVA_PELIGROSA_IZQUIERDA'
    | 'DERIVA_LATERAL_SIGNIFICATIVA'
    | 'FRENADA_SEVERA'
    | 'FRENADA_BRUSCA'
    | 'ACELERACION_SEVERA'
    | 'ACELERACION_FUERTE'
    | 'MANIOBRA_BRUSCA'
    | 'CAMBIO_CARGA'
    | 'RIESGO_VUELCO'
    | 'ZONA_INESTABLE'
    | 'CURVA_RAPIDA_DERECHA'
    | 'CURVA_RAPIDA_IZQUIERDA'
    | 'ESTABILIDAD_BAJA';

/**
 * Familias de tipos de eventos
 * Tipos dentro de la misma familia no pueden coexistir (solo el de mayor nivel)
 */
export const TYPE_FAMILIES: Record<string, StabilityEventType[]> = {
    // Familia FRENADA: solo el nivel más alto
    FRENADA: ['FRENADA_SEVERA', 'FRENADA_BRUSCA'],
    
    // Familia ACELERACION: solo el nivel más alto
    ACELERACION: ['ACELERACION_SEVERA', 'ACELERACION_FUERTE'],
    
    // Familia VUELCO_FRONTAL: solo el nivel más alto
    VUELCO_FRONTAL: ['VUELCO_FRONTAL_CRITICO', 'VUELCO_FRONTAL'],
    
    // Familia VUELCO_CRITICO: solo el nivel más alto
    VUELCO_CRITICO: ['VUELCO_INMINENTE', 'VUELCO_CRITICO', 'RIESGO_VUELCO'],
    
    // Familia DERIVA: solo el más específico
    DERIVA: ['DERIVA_PELIGROSA_DERECHA', 'DERIVA_PELIGROSA_IZQUIERDA', 'DERIVA_PELIGROSA'],
    
    // Familia VUELCO_LATERAL: solo el más específico
    VUELCO_LATERAL: ['VUELCO_LATERAL_DERECHA', 'VUELCO_LATERAL_IZQUIERDA', 'VUELCO_LATERAL'],
};

/**
 * Niveles de severidad dentro de cada familia (mayor número = más severo)
 */
export const SEVERITY_LEVELS: Record<StabilityEventType, number> = {
    // VUELCO_INMINENTE: máximo nivel
    VUELCO_INMINENTE: 100,
    
    // VUELCO_CRITICO: nivel alto
    VUELCO_CRITICO: 90,
    VUELCO_FRONTAL_CRITICO: 85,
    
    // VUELCO_FRONTAL: nivel medio-alto
    VUELCO_FRONTAL: 80,
    
    // VUELCO_LATERAL: nivel medio-alto
    VUELCO_LATERAL_DERECHA: 75,
    VUELCO_LATERAL_IZQUIERDA: 75,
    VUELCO_LATERAL: 70,
    
    // DERIVA: nivel medio
    DERIVA_PELIGROSA_DERECHA: 65,
    DERIVA_PELIGROSA_IZQUIERDA: 65,
    DERIVA_PELIGROSA: 60,

    // DERIVA LATERAL (modelo bicicleta): pérdida de adherencia detectada
    // como diferencia yaw_rate vs yaw esperado. No-direccional, emite M3.
    DERIVA_LATERAL_SIGNIFICATIVA: 58,

    // ACELERACION/FRENADA: nivel medio
    FRENADA_SEVERA: 55,
    ACELERACION_SEVERA: 55,

    // RIESGO_VUELCO: nivel medio-bajo
    RIESGO_VUELCO: 50,

    // CAMBIO_CARGA: desplazamiento súbito de carga detectado por deltas
    // roll/SI entre muestras consecutivas. Específico, emite M3.
    CAMBIO_CARGA: 48,

    // CURVA: nivel bajo
    CURVA_RAPIDA_DERECHA: 45,
    CURVA_RAPIDA_IZQUIERDA: 45,

    // FRENADA/ACELERACION: nivel bajo
    FRENADA_BRUSCA: 40,
    ACELERACION_FUERTE: 40,

    // MANIOBRA: nivel bajo
    MANIOBRA_BRUSCA: 35,
    
    // ZONA_INESTABLE: nivel muy bajo
    ZONA_INESTABLE: 30,
    
    // ESTABILIDAD_BAJA: fallback
    ESTABILIDAD_BAJA: 10,
};

/**
 * Grupos de contradicción
 * Tipos que no pueden coexistir porque son mutuamente excluyentes
 */
export const CONTRADICTION_GROUPS: Array<StabilityEventType[]> = [
    // VUELCO_LATERAL_DERECHA y VUELCO_LATERAL_IZQUIERDA son contradictorios
    ['VUELCO_LATERAL_DERECHA', 'VUELCO_LATERAL_IZQUIERDA'],

    // DERIVA_PELIGROSA_DERECHA y DERIVA_PELIGROSA_IZQUIERDA son contradictorios
    ['DERIVA_PELIGROSA_DERECHA', 'DERIVA_PELIGROSA_IZQUIERDA'],

    // CURVA_RAPIDA_DERECHA y CURVA_RAPIDA_IZQUIERDA son contradictorios
    ['CURVA_RAPIDA_DERECHA', 'CURVA_RAPIDA_IZQUIERDA'],

    // FRONTAL vs LATERAL: físicamente excluyentes (el vehículo no puede estar en riesgo de ambos simultáneamente)
    ['VUELCO_FRONTAL_CRITICO', 'VUELCO_FRONTAL', 'VUELCO_LATERAL_DERECHA', 'VUELCO_LATERAL_IZQUIERDA', 'VUELCO_LATERAL'],

    // Vuelco lateral + deriva en direcciones opuestas: físicamente imposible.
    // Un vehículo no puede volcar hacia un lado y derivar hacia el otro simultáneamente
    // (el eje de rotación del chasis es el mismo). INCONS-06 detectada en producción
    // 2026-04-20 en eventos BD DOBACK024/16-abr 23:54-55.
    ['VUELCO_LATERAL_IZQUIERDA', 'DERIVA_PELIGROSA_DERECHA'],
    ['VUELCO_LATERAL_DERECHA', 'DERIVA_PELIGROSA_IZQUIERDA'],

    // Vuelco lateral + curva rápida en direcciones opuestas: misma razón.
    ['VUELCO_LATERAL_IZQUIERDA', 'CURVA_RAPIDA_DERECHA'],
    ['VUELCO_LATERAL_DERECHA', 'CURVA_RAPIDA_IZQUIERDA'],
];

/**
 * Canonicaliza un array de tipos de eventos
 * 
 * Reglas aplicadas:
 * 1. Elimina duplicados
 * 2. Aplica reglas de familia (un solo nivel por familia)
 * 3. Resuelve contradicciones (elige dominante)
 * 4. Mantiene tipos válidos de familias distintas
 * 
 * @param types Array de tipos de eventos detectados
 * @param siValues Map opcional de tipo -> SI para resolver contradicciones por severidad
 * @returns Array de tipos canónicos (sin redundancias ni contradicciones)
 */
export function canonicalizeTypes(
    types: string[],
    siValues?: Map<string, number>
): string[] {
    if (types.length === 0) {
        return ['ESTABILIDAD_BAJA'];
    }

    // 1. Normalizar y eliminar duplicados
    const normalizedTypes = new Set<string>();
    for (const type of types) {
        const normalized = type.trim().toUpperCase();
        if (isValidEventType(normalized)) {
            normalizedTypes.add(normalized);
        }
    }

    if (normalizedTypes.size === 0) {
        return ['ESTABILIDAD_BAJA'];
    }

    const uniqueTypes = Array.from(normalizedTypes) as StabilityEventType[];

    // 2. Aplicar reglas de familia (un solo nivel por familia)
    const familyFiltered = applyFamilyRules(uniqueTypes);

    // 3. Resolver contradicciones
    const contradictionResolved = resolveContradictions(familyFiltered, siValues);

    // 4. Ordenar por severidad (opcional, para consistencia)
    const sorted = contradictionResolved.sort((a, b) => {
        const severityA = SEVERITY_LEVELS[a] || 0;
        const severityB = SEVERITY_LEVELS[b] || 0;
        return severityB - severityA; // Mayor severidad primero
    });

    return sorted.length > 0 ? sorted : ['ESTABILIDAD_BAJA'];
}

/**
 * Aplica reglas de familia: solo el tipo de mayor nivel por familia
 */
function applyFamilyRules(types: StabilityEventType[]): StabilityEventType[] {
    const result: StabilityEventType[] = [];
    const processedFamilies = new Set<string>();

    for (const [familyName, familyTypes] of Object.entries(TYPE_FAMILIES)) {
        // Encontrar tipos de esta familia presentes
        const presentTypes = types.filter(t => familyTypes.includes(t));

        if (presentTypes.length > 0) {
            // Mantener solo el de mayor severidad
            const highestSeverity = presentTypes.reduce((max, current) => {
                const maxSeverity = SEVERITY_LEVELS[max] || 0;
                const currentSeverity = SEVERITY_LEVELS[current] || 0;
                return currentSeverity > maxSeverity ? current : max;
            });

            result.push(highestSeverity);
            processedFamilies.add(familyName);
        }
    }

    // Añadir tipos que no pertenecen a ninguna familia
    for (const type of types) {
        let belongsToFamily = false;
        for (const familyTypes of Object.values(TYPE_FAMILIES)) {
            if (familyTypes.includes(type)) {
                belongsToFamily = true;
                break;
            }
        }
        if (!belongsToFamily) {
            result.push(type);
        }
    }

    return [...new Set(result)]; // Eliminar duplicados finales
}

/**
 * Resuelve contradicciones eligiendo el tipo dominante
 * 
 * Si hay contradicciones, elige el de mayor severidad o el que tenga menor SI (más crítico)
 */
function resolveContradictions(
    types: StabilityEventType[],
    siValues?: Map<string, number>
): StabilityEventType[] {
    const result: StabilityEventType[] = [...types];

    for (const contradictionGroup of CONTRADICTION_GROUPS) {
        const presentTypes = result.filter(t => contradictionGroup.includes(t));

        if (presentTypes.length > 1) {
            // Elegir dominante
            let dominant: StabilityEventType;

            if (siValues) {
                // Si tenemos valores de SI, elegir el más crítico (menor SI)
                dominant = presentTypes.reduce((min, current) => {
                    const minSi = siValues.get(min) ?? Infinity;
                    const currentSi = siValues.get(current) ?? Infinity;
                    return currentSi < minSi ? current : min;
                });
            } else {
                // Si no hay SI, elegir por severidad
                dominant = presentTypes.reduce((max, current) => {
                    const maxSeverity = SEVERITY_LEVELS[max] || 0;
                    const currentSeverity = SEVERITY_LEVELS[current] || 0;
                    return currentSeverity > maxSeverity ? current : max;
                });
            }

            // Eliminar los otros tipos contradictorios
            const typesToRemove = presentTypes.filter(t => t !== dominant);
            for (const typeToRemove of typesToRemove) {
                const index = result.indexOf(typeToRemove);
                if (index !== -1) {
                    result.splice(index, 1);
                }
            }
        }
    }

    return result;
}

/**
 * Selecciona el tipo principal para orden y filtros
 * 
 * @param types Array de tipos canónicos
 * @returns Tipo principal (el de mayor severidad)
 */
export function pickPrimaryType(types: string[]): string {
    if (types.length === 0) {
        return 'ESTABILIDAD_BAJA';
    }

    const normalized = types.map(t => t.trim().toUpperCase()) as StabilityEventType[];
    
    // Elegir el de mayor severidad
    const primary = normalized.reduce((max, current) => {
        const maxSeverity = SEVERITY_LEVELS[max] || 0;
        const currentSeverity = SEVERITY_LEVELS[current] || 0;
        return currentSeverity > maxSeverity ? current : max;
    });

    return primary;
}

/**
 * Valida si un tipo de evento es válido
 */
export function isValidEventType(type: string): boolean {
    const normalized = type.trim().toUpperCase() as StabilityEventType;
    return normalized in SEVERITY_LEVELS;
}

/**
 * Obtiene la severidad de un tipo de evento
 */
export function getTypeSeverity(type: string): number {
    const normalized = type.trim().toUpperCase() as StabilityEventType;
    return SEVERITY_LEVELS[normalized] || 0;
}

/**
 * Labels legibles para PDF/UI. Abreviados para caber en columnas de reporte.
 */
export const EVENT_TYPE_LABELS: Record<string, string> = {
    VUELCO_INMINENTE: 'Vuelco Inminente',
    VUELCO_CRITICO: 'Vuelco Crítico',
    VUELCO_FRONTAL_CRITICO: 'Vuelco Front. Crít.',
    VUELCO_FRONTAL: 'Vuelco Frontal',
    VUELCO_LATERAL_DERECHA: 'Vuelco Lat. Der.',
    VUELCO_LATERAL_IZQUIERDA: 'Vuelco Lat. Izq.',
    VUELCO_LATERAL: 'Vuelco Lateral',
    DERIVA_PELIGROSA: 'Deriva Peligrosa',
    DERIVA_PELIGROSA_DERECHA: 'Deriva Der.',
    DERIVA_PELIGROSA_IZQUIERDA: 'Deriva Izq.',
    DERIVA_LATERAL_SIGNIFICATIVA: 'Deriva Lateral',
    FRENADA_SEVERA: 'Frenada Severa',
    FRENADA_BRUSCA: 'Frenada Brusca',
    ACELERACION_SEVERA: 'Aceleración Severa',
    ACELERACION_FUERTE: 'Aceleración Fuerte',
    MANIOBRA_BRUSCA: 'Maniobra Brusca',
    CAMBIO_CARGA: 'Cambio de Carga',
    RIESGO_VUELCO: 'Riesgo Vuelco',
    ZONA_INESTABLE: 'Zona Inestable',
    CURVA_RAPIDA_DERECHA: 'Curva Rápida Der.',
    CURVA_RAPIDA_IZQUIERDA: 'Curva Rápida Izq.',
    ESTABILIDAD_BAJA: 'Estabilidad Baja',
};

/**
 * Convierte un tipo de evento crudo a label legible para reportes.
 * Soporta tipos v2.1 canónicos y legacy (SEVERIDAD:TIPO).
 */
export function humanizeEventType(raw: string): string {
    const upper = raw.trim().toUpperCase();
    // Legacy format: "MODERADA:DERIVA_PELIGROSA" → extract type after ":"
    const cleaned = upper.includes(':') ? upper.split(':').pop()! : upper;
    // Compound types: "VUELCO_LATERAL_IZQUIERDA,DERIVA_PELIGROSA,ZONA_INESTABLE"
    if (cleaned.includes(',')) {
        return cleaned.split(',')
            .map(t => EVENT_TYPE_LABELS[t.trim()] ?? t.trim().replace(/_/g, ' '))
            .join(', ');
    }
    return EVENT_TYPE_LABELS[cleaned] ?? cleaned.replace(/_/g, ' ');
}
