/**
 * FASE 1: Event Narratives Generator
 * 
 * Genera narrativas descriptivas para eventos de estabilidad
 * incluyendo dirección de maniobra (turnDirection)
 */

export interface EventNarrativeData {
    type: string;
    severity: string;
    turnDirection?: 'derecha' | 'izquierda' | 'frontal' | 'recto';
    speed?: number;
    lateralAccel?: number;
    longitudinalAccel?: number;
    verticalAccel?: number;
    roll?: number;
    pitch?: number;
    si?: number;
    rotativo?: boolean;
}

/**
 * Genera narrativa descriptiva para un evento de estabilidad
 * 
 * @example
 * generateEventNarrative({
 *   type: 'CURVA_PELIGROSA,RIESGO_VUELCO',
 *   severity: 'GRAVE',
 *   turnDirection: 'derecha',
 *   speed: 65,
 *   lateralAccel: 8.5,
 *   si: 0.18
 * })
 * // → "Curva peligrosa a la derecha con riesgo de vuelco. Velocidad: 65 km/h, aceleración lateral: 8.5 m/s²."
 */
export function generateEventNarrative(data: EventNarrativeData): string {
    const parts: string[] = [];
    
    // 1. Descripción principal con dirección
    const mainDescription = getMainDescription(data.type, data.turnDirection, data.severity);
    parts.push(mainDescription);
    
    // 2. Métricas relevantes
    if (data.speed !== undefined && data.speed > 0) {
        parts.push(`Velocidad: ${data.speed} km/h`);
    }
    
    if (data.turnDirection && data.turnDirection !== 'recto') {
        // Añadir aceleración lateral si es giro
        if (data.lateralAccel !== undefined && Math.abs(data.lateralAccel) > 0.5) {
            parts.push(`aceleración lateral: ${Math.abs(data.lateralAccel).toFixed(1)} m/s²`);
        }
    }
    
    // 3. Información de inclinación si es significativa
    if (data.roll !== undefined && Math.abs(data.roll) > 5) {
        parts.push(`inclinación: ${Math.abs(data.roll).toFixed(1)}°`);
    }
    
    // 4. SI si es muy bajo
    if (data.si !== undefined && data.si < 0.20) {
        parts.push(`índice estabilidad crítico: ${data.si.toFixed(2)}`);
    }
    
    // 5. Estado rotativo
    if (data.rotativo) {
        parts.push('en emergencia');
    }
    
    return parts.join(', ') + '.';
}

/**
 * Descripción principal del evento con dirección
 */
function getMainDescription(
    type: string,
    turnDirection?: string,
    severity?: string
): string {
    const types = type.split(',').map(t => t.trim());
    const primaryType = types[0];
    
    // Mapeo de tipos a descripciones
    const typeDescriptions: Record<string, string> = {
        'CURVA_PELIGROSA': 'Curva peligrosa',
        'RIESGO_VUELCO': 'Riesgo de vuelco',
        'VUELCO_INMINENTE': 'Vuelco inminente',
        'FRENADA_BRUSCA': 'Frenada brusca',
        'FRENADA_SEVERA': 'Frenada severa',
        'ACELERACION_FUERTE': 'Aceleración fuerte',
        'ACELERACION_SEVERA': 'Aceleración severa',
        'DERIVA_PELIGROSA': 'Deriva peligrosa',
        'DERIVA_LATERAL_SIGNIFICATIVA': 'Deriva lateral',
        'ZONA_INESTABLE': 'Zona inestable',
        'MANIOBRA_BRUSCA': 'Maniobra brusca',
        'CAMBIO_CARGA': 'Cambio de carga',
        'ESTABILIDAD_BAJA': 'Estabilidad baja'
    };
    
    let description = typeDescriptions[primaryType] || 'Evento de estabilidad';
    
    // Añadir dirección si es relevante
    if (turnDirection && turnDirection !== 'recto') {
        const directionText = getDirectionText(turnDirection, primaryType);
        if (directionText) {
            description += ` ${directionText}`;
        }
    }
    
    // Añadir tipos secundarios importantes
    if (types.includes('RIESGO_VUELCO') && primaryType !== 'RIESGO_VUELCO') {
        description += ' con riesgo de vuelco';
    }
    
    // Añadir severidad si es crítica
    if (severity === 'GRAVE' || severity === 'CRÍTICA') {
        description = description.replace(/^([A-Z])/, (match) => match);  // Capitalizar
    }
    
    return description;
}

/**
 * Texto de dirección apropiado para el tipo de evento
 */
function getDirectionText(turnDirection: string, eventType: string): string {
    // Frenadas/aceleraciones frontales
    if (eventType.includes('FRENADA') || eventType.includes('ACELERACION')) {
        return '';  // No añadir dirección para eventos frontales
    }
    
    // Curvas y maniobras laterales
    if (turnDirection === 'derecha') {
        return 'a la derecha';
    } else if (turnDirection === 'izquierda') {
        return 'a la izquierda';
    } else if (turnDirection === 'frontal') {
        return 'frontal';
    }
    
    return '';
}

/**
 * Genera narrativa corta (para tooltips, popups)
 */
export function generateShortNarrative(data: EventNarrativeData): string {
    const type = data.type.split(',')[0];
    const direction = data.turnDirection && data.turnDirection !== 'recto' 
        ? ` (${data.turnDirection})` 
        : '';
    
    const typeNames: Record<string, string> = {
        'CURVA_PELIGROSA': 'Curva peligrosa',
        'RIESGO_VUELCO': 'Riesgo vuelco',
        'VUELCO_INMINENTE': 'Vuelco inminente',
        'FRENADA_BRUSCA': 'Frenada brusca',
        'FRENADA_SEVERA': 'Frenada severa',
        'ACELERACION_FUERTE': 'Aceleración',
        'ACELERACION_SEVERA': 'Aceleración severa',
        'DERIVA_PELIGROSA': 'Deriva peligrosa',
        'DERIVA_LATERAL_SIGNIFICATIVA': 'Deriva lateral',
        'MANIOBRA_BRUSCA': 'Maniobra brusca',
        'CAMBIO_CARGA': 'Cambio de carga'
    };
    
    const typeName = typeNames[type] || type;
    
    return `${typeName}${direction}`;
}

/**
 * Genera resumen de eventos agrupados por dirección
 * 
 * @example
 * generateDirectionSummary(events)
 * // → "15 eventos a la derecha (8 graves), 12 a la izquierda (5 graves), 3 frontales"
 */
export function generateDirectionSummary(events: EventNarrativeData[]): string {
    const byDirection: Record<string, { total: number; graves: number }> = {
        derecha: { total: 0, graves: 0 },
        izquierda: { total: 0, graves: 0 },
        frontal: { total: 0, graves: 0 },
        recto: { total: 0, graves: 0 }
    };
    
    for (const event of events) {
        const dir = event.turnDirection || 'recto';
        byDirection[dir].total++;
        if (event.severity === 'GRAVE' || event.severity === 'CRÍTICA') {
            byDirection[dir].graves++;
        }
    }
    
    const parts: string[] = [];
    
    if (byDirection.derecha.total > 0) {
        const gravesText = byDirection.derecha.graves > 0 ? ` (${byDirection.derecha.graves} graves)` : '';
        parts.push(`${byDirection.derecha.total} eventos a la derecha${gravesText}`);
    }
    
    if (byDirection.izquierda.total > 0) {
        const gravesText = byDirection.izquierda.graves > 0 ? ` (${byDirection.izquierda.graves} graves)` : '';
        parts.push(`${byDirection.izquierda.total} a la izquierda${gravesText}`);
    }
    
    if (byDirection.frontal.total > 0) {
        const gravesText = byDirection.frontal.graves > 0 ? ` (${byDirection.frontal.graves} graves)` : '';
        parts.push(`${byDirection.frontal.total} frontales${gravesText}`);
    }
    
    if (parts.length === 0) {
        return 'Sin eventos direccionales significativos';
    }
    
    return parts.join(', ');
}

/**
 * Iconos sugeridos para dirección (para frontend)
 */
export function getDirectionIcon(turnDirection?: string): string {
    switch (turnDirection) {
        case 'derecha':
            return 'arrow-turn-right';
        case 'izquierda':
            return 'arrow-turn-left';
        case 'frontal':
            return 'arrow-up';
        case 'recto':
            return 'arrow-right';
        default:
            return 'minus';
    }
}

/**
 * Emoji para dirección (alternativa)
 */
export function getDirectionEmoji(turnDirection?: string): string {
    switch (turnDirection) {
        case 'derecha':
            return '↗️';
        case 'izquierda':
            return '↖️';
        case 'frontal':
            return '⬆️';
        case 'recto':
            return '➡️';
        default:
            return '—';
    }
}
