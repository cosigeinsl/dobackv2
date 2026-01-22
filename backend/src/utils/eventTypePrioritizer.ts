/**
 * Sistema de Priorización de Tipos de Eventos de Estabilidad
 * 
 * Este módulo implementa una jerarquía clara de prioridades para los tipos de eventos,
 * asegurando que cada evento tenga un solo tipo principal y eliminando redundancias.
 * 
 * REGLAS:
 * 1. Solo se selecciona el tipo de mayor prioridad
 * 2. Tipos con exclusión mutua (ej: VUELCO_FRONTAL_CRITICO excluye VUELCO_FRONTAL)
 * 3. Prioridades basadas en severidad física y riesgo real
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
    | 'FRENADA_SEVERA'
    | 'FRENADA_BRUSCA'
    | 'ACELERACION_SEVERA'
    | 'ACELERACION_FUERTE'
    | 'MANIOBRA_BRUSCA'
    | 'RIESGO_VUELCO'
    | 'ZONA_INESTABLE'
    | 'CURVA_RAPIDA_DERECHA'
    | 'CURVA_RAPIDA_IZQUIERDA'
    | 'ESTABILIDAD_BAJA';

/**
 * Prioridades de tipos de eventos (mayor número = mayor prioridad)
 * 
 * Orden basado en:
 * 1. Severidad física del riesgo
 * 2. Inminencia del peligro
 * 3. Especificidad del tipo
 */
const EVENT_TYPE_PRIORITIES: Record<StabilityEventType, number> = {
    // Prioridad máxima: Vuelco inminente (SI < 0.10 + condiciones extremas)
    VUELCO_INMINENTE: 100,

    // Crítico: Vuelco crítico general (SI < 0.17)
    VUELCO_CRITICO: 90,

    // Crítico específico: Vuelco frontal crítico (SIF < 0.17)
    VUELCO_FRONTAL_CRITICO: 85,

    // Alto riesgo: Vuelco frontal (SI > SIF)
    VUELCO_FRONTAL: 80,

    // Alto riesgo lateral: Vuelco lateral con dirección
    VUELCO_LATERAL_DERECHA: 75,
    VUELCO_LATERAL_IZQUIERDA: 75,

    // Vuelco lateral genérico (menor prioridad que con dirección)
    VUELCO_LATERAL: 70,

    // Deriva peligrosa con dirección
    DERIVA_PELIGROSA_DERECHA: 65,
    DERIVA_PELIGROSA_IZQUIERDA: 65,

    // Deriva peligrosa genérica
    DERIVA_PELIGROSA: 60,

    // Aceleraciones y frenadas severas
    FRENADA_SEVERA: 55,
    ACELERACION_SEVERA: 55,

    // Riesgo de vuelco general (SI < 0.30)
    RIESGO_VUELCO: 50,

    // Curvas rápidas con dirección
    CURVA_RAPIDA_DERECHA: 45,
    CURVA_RAPIDA_IZQUIERDA: 45,

    // Frenadas y aceleraciones moderadas
    FRENADA_BRUSCA: 40,
    ACELERACION_FUERTE: 40,

    // Maniobra brusca genérica
    MANIOBRA_BRUSCA: 35,

    // Zona inestable
    ZONA_INESTABLE: 30,

    // Fallback: Estabilidad baja sin tipo específico
    ESTABILIDAD_BAJA: 10,
};

/**
 * Grupos de exclusión mutua
 * Si un tipo del grupo está presente, se excluyen los otros del mismo grupo
 */
const EXCLUSION_GROUPS: Array<StabilityEventType[]> = [
    // VUELCO_FRONTAL_CRITICO excluye VUELCO_FRONTAL
    ['VUELCO_FRONTAL_CRITICO', 'VUELCO_FRONTAL'],
    
    // VUELCO_CRITICO excluye RIESGO_VUELCO
    ['VUELCO_CRITICO', 'RIESGO_VUELCO'],
    
    // VUELCO_INMINENTE excluye VUELCO_CRITICO y RIESGO_VUELCO
    ['VUELCO_INMINENTE', 'VUELCO_CRITICO', 'RIESGO_VUELCO'],
    
    // FRENADA_SEVERA excluye FRENADA_BRUSCA
    ['FRENADA_SEVERA', 'FRENADA_BRUSCA'],
    
    // ACELERACION_SEVERA excluye ACELERACION_FUERTE
    ['ACELERACION_SEVERA', 'ACELERACION_FUERTE'],
    
    // DERIVA_PELIGROSA con dirección excluye DERIVA_PELIGROSA genérica
    ['DERIVA_PELIGROSA_DERECHA', 'DERIVA_PELIGROSA_IZQUIERDA', 'DERIVA_PELIGROSA'],
    
    // VUELCO_LATERAL con dirección excluye VUELCO_LATERAL genérico
    ['VUELCO_LATERAL_DERECHA', 'VUELCO_LATERAL_IZQUIERDA', 'VUELCO_LATERAL'],
];

/**
 * Selecciona el tipo de evento principal de mayor prioridad
 * 
 * @param tipos Array de tipos de eventos detectados
 * @returns Tipo principal de mayor prioridad, o null si no hay tipos válidos
 */
export function selectPrimaryEventType(tipos: string[]): StabilityEventType | null {
    if (tipos.length === 0) {
        return null;
    }

    // Filtrar y normalizar tipos válidos
    const validTypes = tipos
        .map(t => t.trim().toUpperCase())
        .filter(t => t in EVENT_TYPE_PRIORITIES) as StabilityEventType[];

    if (validTypes.length === 0) {
        return 'ESTABILIDAD_BAJA';
    }

    // Aplicar exclusión mutua
    const filteredTypes = applyExclusionRules(validTypes);

    // Seleccionar el tipo de mayor prioridad
    let maxPriority = -1;
    let selectedType: StabilityEventType | null = null;

    for (const tipo of filteredTypes) {
        const priority = EVENT_TYPE_PRIORITIES[tipo];
        if (priority > maxPriority) {
            maxPriority = priority;
            selectedType = tipo;
        }
    }

    return selectedType || 'ESTABILIDAD_BAJA';
}

/**
 * Aplica reglas de exclusión mutua entre tipos de eventos
 * 
 * @param tipos Array de tipos de eventos
 * @returns Array filtrado con exclusión mutua aplicada
 */
function applyExclusionRules(tipos: StabilityEventType[]): StabilityEventType[] {
    const result: StabilityEventType[] = [...tipos];

    // Para cada grupo de exclusión
    for (const group of EXCLUSION_GROUPS) {
        // Encontrar tipos del grupo presentes
        const presentTypes = result.filter(t => group.includes(t));

        if (presentTypes.length > 1) {
            // Mantener solo el de mayor prioridad del grupo
            const highestPriorityType = presentTypes.reduce((max, current) => {
                const maxPriority = EVENT_TYPE_PRIORITIES[max];
                const currentPriority = EVENT_TYPE_PRIORITIES[current];
                return currentPriority > maxPriority ? current : max;
            });

            // Eliminar los otros tipos del grupo
            const typesToRemove = presentTypes.filter(t => t !== highestPriorityType);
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
 * Obtiene la prioridad de un tipo de evento
 * 
 * @param tipo Tipo de evento
 * @returns Prioridad numérica (mayor = más prioritario)
 */
export function getEventTypePriority(tipo: string): number {
    const normalizedType = tipo.trim().toUpperCase() as StabilityEventType;
    return EVENT_TYPE_PRIORITIES[normalizedType] || 0;
}

/**
 * Valida si un tipo de evento es válido
 * 
 * @param tipo Tipo de evento a validar
 * @returns true si el tipo es válido
 */
export function isValidEventType(tipo: string): boolean {
    const normalizedType = tipo.trim().toUpperCase() as StabilityEventType;
    return normalizedType in EVENT_TYPE_PRIORITIES;
}

/**
 * Obtiene todos los tipos secundarios (excluyendo el principal)
 * Útil para guardar información adicional en details
 * 
 * @param tipos Array completo de tipos detectados
 * @param tipoPrincipal Tipo principal seleccionado
 * @returns Array de tipos secundarios
 */
export function getSecondaryEventTypes(
    tipos: string[],
    tipoPrincipal: StabilityEventType
): string[] {
    return tipos
        .map(t => t.trim().toUpperCase())
        .filter(t => t !== tipoPrincipal && isValidEventType(t));
}
