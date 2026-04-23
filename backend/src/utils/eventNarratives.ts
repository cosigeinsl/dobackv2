/**
 * Event Narratives Generator (alineado con modelo M4).
 *
 * Tres familias operativas: MANIOBRA_BRUSCA, INCLINACION_LATERAL_EXCESIVA,
 * CURVA_EXIGENTE (+ variantes severas). Los tipos legacy persistidos en BD
 * se traducen via `humanizeEventType` del canonicalizer antes de renderizar.
 */

import { humanizeEventType, mapLegacyType } from './eventTypeCanonicalizer';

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
    _severity?: string
): string {
    const primaryType = type.split(',')[0].trim();

    // humanizeEventType aplica LEGACY_TYPE_MAP y devuelve el label de la
    // taxonomía final (español).
    let description = humanizeEventType(primaryType);

    // Dirección: solo tiene sentido en CARGA_LATERAL_ELEVADA y
    // MANIOBRA_BRUSCA. INCLINACION_LATERAL_EXCESIVA es postura (no giro),
    // RIESGO_COMPUESTO_DE_VUELCO es síntesis (sin lado).
    if (turnDirection && turnDirection !== 'recto') {
        const family = mapLegacyType(primaryType);
        const acceptsDirection =
            family?.startsWith('CARGA_LATERAL_ELEVADA') ||
            family?.startsWith('MANIOBRA_BRUSCA');
        if (acceptsDirection) {
            if (turnDirection === 'derecha') description += ' a la derecha';
            else if (turnDirection === 'izquierda') description += ' a la izquierda';
            else if (turnDirection === 'frontal') description += ' frontal';
        }
    }

    return description;
}

/**
 * Genera narrativa corta (para tooltips, popups).
 * Delega el label al canonicalizer M4 (traduce legacy automáticamente).
 */
export function generateShortNarrative(data: EventNarrativeData): string {
    const type = data.type.split(',')[0];
    const direction = data.turnDirection && data.turnDirection !== 'recto'
        ? ` (${data.turnDirection})`
        : '';
    return `${humanizeEventType(type)}${direction}`;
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
