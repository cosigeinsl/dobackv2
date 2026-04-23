/**
 * FASE 1: Event Narrative Component
 * 
 * Muestra narrativa descriptiva de eventos de estabilidad
 * con soporte para turnDirection
 */

import React from 'react';
import { 
    ArrowUturnRightIcon, 
    ArrowUturnLeftIcon, 
    ArrowUpIcon,
    ArrowRightIcon,
    MinusIcon
} from '@heroicons/react/24/outline';

interface EventNarrativeProps {
    type: string;
    severity: string;
    turnDirection?: 'derecha' | 'izquierda' | 'frontal' | 'recto';
    speed?: number;
    lateralAccel?: number;
    longitudinalAccel?: number;
    roll?: number;
    si?: number;
    rotativo?: boolean;
    // ✅ FASE 5: Campos de episodio
    episodeStartTs?: number;
    episodeEndTs?: number;
    siMinTs?: number;
    // Modo de visualización
    mode?: 'full' | 'short';
}

export type EventNarrativeData = EventNarrativeProps;

/**
 * Icono de dirección según turnDirection
 */
function DirectionIcon({ direction }: { direction?: string }) {
    const iconClass = "h-4 w-4 inline-block";
    
    switch (direction) {
        case 'derecha':
            return <ArrowUturnRightIcon className={iconClass} title="Giro a la derecha" />;
        case 'izquierda':
            return <ArrowUturnLeftIcon className={iconClass} title="Giro a la izquierda" />;
        case 'frontal':
            return <ArrowUpIcon className={iconClass} title="Movimiento frontal" />;
        case 'recto':
            return <ArrowRightIcon className={iconClass} title="Movimiento recto" />;
        default:
            return <MinusIcon className={iconClass} title="Sin dirección" />;
    }
}

/**
 * Componente de narrativa de evento
 */
export function EventNarrative({ 
    type, 
    severity, 
    turnDirection, 
    speed, 
    lateralAccel, 
    roll, 
    si, 
    rotativo,
    episodeStartTs,
    episodeEndTs,
    siMinTs: _siMinTs,
    mode = 'full'
}: EventNarrativeProps) {
    
    // Generar narrativa según modo
    if (mode === 'short') {
        return (
            <div className="flex items-center gap-2 text-sm">
                <DirectionIcon direction={turnDirection} />
                <span>{getShortNarrative(type, turnDirection)}</span>
            </div>
        );
    }
    
    // Modo full
    const narrative = getFullNarrative({
        type,
        severity,
        turnDirection,
        speed,
        lateralAccel,
        roll,
        si,
        rotativo
    });
    
    // ✅ FASE 5: Calcular duración del episodio si está disponible
    const episodeDuration = episodeStartTs && episodeEndTs 
        ? ((episodeEndTs - episodeStartTs) / 1000).toFixed(1) 
        : null;
    
    // ✅ FASE 5: Mostrar todos los tipos, no solo el primero
    const allTypes = type.split(',').map(t => t.trim()).filter(t => t);
    const hasMultipleTypes = allTypes.length > 1;
    
    return (
        <div className="space-y-1">
            <div className="flex items-center gap-2">
                <DirectionIcon direction={turnDirection} />
                <p className="text-sm text-gray-700 dark:text-gray-300">
                    {narrative}
                </p>
            </div>
            
            {/* ✅ FASE 5: Mostrar todos los tipos si hay múltiples */}
            {hasMultipleTypes && (
                <div className="ml-6 mt-1">
                    <p className="text-xs text-gray-500 dark:text-gray-400">
                        Tipos: {allTypes.join(', ')}
                    </p>
                </div>
            )}
            
            {/* ✅ FASE 5: Mostrar duración del episodio si está disponible */}
            {episodeDuration && (
                <div className="ml-6 mt-1">
                    <p className="text-xs text-gray-500 dark:text-gray-400">
                        Duración: {episodeDuration}s
                    </p>
                </div>
            )}
        </div>
    );
}

/**
 * Genera narrativa corta (para tooltips, lista)
 */
function getShortNarrative(type: string, turnDirection?: string): string {
    const types = type.split(',').map(t => t.trim());
    const primaryType = types[0];
    
    // Taxonomía final (español) + tabla de compatibilidad para eventos
    // persistidos con los modelos anteriores (M3 / M4). Idealmente esta tabla
    // debería consumirse del endpoint /api/admin/forensics/event-catalog.
    const typeNames: Record<string, string> = {
        // Taxonomía final
        MANIOBRA_BRUSCA: 'Maniobra brusca',
        MANIOBRA_BRUSCA_SEVERA: 'Maniobra severa',
        CARGA_LATERAL_ELEVADA: 'Carga lateral',
        CARGA_LATERAL_ELEVADA_ESTRICTA: 'Carga lateral (estricta)',
        INCLINACION_LATERAL_EXCESIVA: 'Inclinación lateral',
        INCLINACION_LATERAL_EXCESIVA_CRITICA: 'Inclinación crítica',
        RIESGO_COMPUESTO_DE_VUELCO: 'Riesgo compuesto',
        ESTABILIDAD_BAJA: 'Estabilidad baja',
        // Legacy M3 (eventos históricos en BD pre-taxonomía final)
        VUELCO_INMINENTE: 'Inclinación crítica',
        VUELCO_LATERAL: 'Inclinación crítica',
        VUELCO_LATERAL_DERECHA: 'Inclinación crítica',
        VUELCO_LATERAL_IZQUIERDA: 'Inclinación crítica',
        VUELCO_FRONTAL: 'Maniobra severa',
        VUELCO_FRONTAL_CRITICO: 'Maniobra severa',
        RIESGO_VUELCO: 'Inclinación lateral',
        DERIVA_PELIGROSA: 'Maniobra severa',
        DERIVA_LATERAL_SIGNIFICATIVA: 'Carga lateral',
        FRENADA_BRUSCA: 'Maniobra brusca',
        FRENADA_SEVERA: 'Maniobra severa',
        ACELERACION_FUERTE: 'Maniobra brusca',
        ACELERACION_SEVERA: 'Maniobra severa',
        CAMBIO_CARGA: 'Inclinación lateral',
        CURVA_PELIGROSA: 'Carga lateral',
        ZONA_INESTABLE: 'Inclinación lateral',
        // Legacy M4 intermedio (taxonomía fugaz que renombró curva → carga)
        CURVA_EXIGENTE: 'Carga lateral',
        CURVA_EXIGENTE_ESTRICTA: 'Carga lateral (estricta)',
    };
    
    const typeName = typeNames[primaryType] || primaryType.toLowerCase().replace(/_/g, ' ');
    
    const direction = turnDirection && turnDirection !== 'recto' 
        ? ` (${turnDirection})` 
        : '';
    
    return `${typeName}${direction}`;
}

/**
 * Genera narrativa completa
 */
function getFullNarrative(data: EventNarrativeData): string {
    const parts: string[] = [];
    
    // 1. Descripción principal
    const mainDescription = getMainDescription(data.type, data.turnDirection, data.severity);
    parts.push(mainDescription);
    
    // 2. Métricas relevantes
    const metrics: string[] = [];
    
    if (data.speed !== undefined && data.speed > 0) {
        metrics.push(`${data.speed} km/h`);
    }
    
    if (data.turnDirection && data.turnDirection !== 'recto') {
        if (data.lateralAccel !== undefined && Math.abs(data.lateralAccel) > 0.5) {
            metrics.push(`${Math.abs(data.lateralAccel).toFixed(1)} m/s² lateral`);
        }
    }
    
    if (data.roll !== undefined && Math.abs(data.roll) > 5) {
        metrics.push(`${Math.abs(data.roll).toFixed(1)}° inclinación`);
    }
    
    if (data.si !== undefined && data.si < 0.20) {
        metrics.push(`SI=${data.si.toFixed(2)} crítico`);
    }
    
    if (data.rotativo) {
        metrics.push('en emergencia');
    }
    
    if (metrics.length > 0) {
        parts.push(metrics.join(', '));
    }
    
    return parts.join('. ') + '.';
}

/**
 * Descripción principal con dirección
 */
function getMainDescription(
    type: string,
    turnDirection?: string,
    _severity?: string
): string {
    const types = type.split(',').map(t => t.trim());
    const primaryType = types[0];
    
    // Taxonomía final (4 eventos operativos) + compat con tipos legacy (M3/M4).
    const typeDescriptions: Record<string, string> = {
        // Taxonomía final
        MANIOBRA_BRUSCA: 'Maniobra brusca',
        MANIOBRA_BRUSCA_SEVERA: 'Maniobra brusca severa',
        CARGA_LATERAL_ELEVADA: 'Carga lateral elevada',
        CARGA_LATERAL_ELEVADA_ESTRICTA: 'Carga lateral elevada (estricta)',
        INCLINACION_LATERAL_EXCESIVA: 'Inclinación lateral excesiva',
        INCLINACION_LATERAL_EXCESIVA_CRITICA: 'Inclinación lateral crítica',
        RIESGO_COMPUESTO_DE_VUELCO: 'Riesgo compuesto de vuelco',
        ESTABILIDAD_BAJA: 'Estabilidad baja',
        // Legacy M3 (BD histórica)
        VUELCO_INMINENTE: 'Inclinación lateral crítica',
        VUELCO_LATERAL: 'Inclinación lateral crítica',
        VUELCO_LATERAL_DERECHA: 'Inclinación lateral crítica',
        VUELCO_LATERAL_IZQUIERDA: 'Inclinación lateral crítica',
        VUELCO_FRONTAL: 'Maniobra brusca severa',
        VUELCO_FRONTAL_CRITICO: 'Maniobra brusca severa',
        RIESGO_VUELCO: 'Inclinación lateral excesiva',
        DERIVA_PELIGROSA: 'Maniobra brusca severa',
        DERIVA_LATERAL_SIGNIFICATIVA: 'Carga lateral elevada',
        FRENADA_BRUSCA: 'Maniobra brusca',
        FRENADA_SEVERA: 'Maniobra brusca severa',
        ACELERACION_FUERTE: 'Maniobra brusca',
        ACELERACION_SEVERA: 'Maniobra brusca severa',
        CAMBIO_CARGA: 'Inclinación lateral excesiva',
        CURVA_PELIGROSA: 'Carga lateral elevada',
        ZONA_INESTABLE: 'Inclinación lateral excesiva',
        // Legacy M4 intermedio
        CURVA_EXIGENTE: 'Carga lateral elevada',
        CURVA_EXIGENTE_ESTRICTA: 'Carga lateral elevada (estricta)',
    };
    
    let description = typeDescriptions[primaryType] || 'Evento de estabilidad';
    
    // Añadir dirección si es relevante
    if (turnDirection && turnDirection !== 'recto') {
        if (primaryType.includes('CURVA') || primaryType.includes('VUELCO') || primaryType.includes('MANIOBRA')) {
            description += ` a la ${turnDirection}`;
        }
    }
    
    // ✅ FASE 5: Añadir todos los tipos secundarios si hay múltiples
    if (types.length > 1) {
        const secondaryTypes = types.slice(1);
        if (secondaryTypes.length > 0) {
            description += ` (${secondaryTypes.join(', ')})`;
        }
    }
    
    return description;
}

/**
 * Hook para generar narrativas de eventos
 */
export function useEventNarrative(event: EventNarrativeData | null) {
    if (!event) {
        return { full: '', short: '' };
    }
    
    return {
        full: getFullNarrative(event),
        short: getShortNarrative(event.type, event.turnDirection)
    };
}

export default EventNarrative;
