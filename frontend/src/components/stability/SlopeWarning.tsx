/**
 * FASE 2: Slope Warning Component
 * 
 * Muestra alertas visuales sobre pendientes pronunciadas
 * y situaciones peligrosas relacionadas (frenada en bajada, etc.)
 */

import React from 'react';
import { 
    ExclamationTriangleIcon,
    ArrowTrendingDownIcon,
    ArrowTrendingUpIcon
} from '@heroicons/react/24/outline';

export interface SlopeWarningProps {
    pitch: number;                 // Ángulo pitch en grados
    longitudinalAccel?: number;    // Aceleración longitudinal en m/s²
    speed?: number;                // Velocidad en km/h
    showDetails?: boolean;         // Mostrar detalles técnicos
    className?: string;
}

/**
 * Determina el tipo de alerta basándose en pitch y aceleración
 */
function getSlopeWarningType(
    pitch: number,
    longitudinalAccel?: number
): {
    type: 'none' | 'steep-uphill' | 'steep-downhill' | 'dangerous-downhill-braking';
    severity: 'none' | 'info' | 'warning' | 'danger';
    message: string;
} {
    const absPitch = Math.abs(pitch);
    
    // Frenada peligrosa en bajada (pitch < -8° y frenada fuerte)
    if (pitch < -8 && longitudinalAccel && longitudinalAccel < -3.0) {
        return {
            type: 'dangerous-downhill-braking',
            severity: 'danger',
            message: `Frenada peligrosa en bajada de ${absPitch.toFixed(1)}°`
        };
    }
    
    // Pendiente pronunciada de bajada (> 12°)
    if (pitch < -12) {
        return {
            type: 'steep-downhill',
            severity: 'danger',
            message: `Pendiente extrema de bajada: ${absPitch.toFixed(1)}°`
        };
    } else if (pitch < -8) {
        return {
            type: 'steep-downhill',
            severity: 'warning',
            message: `Pendiente pronunciada de bajada: ${absPitch.toFixed(1)}°`
        };
    }
    
    // Pendiente pronunciada de subida (> 12°)
    if (pitch > 18) {
        return {
            type: 'steep-uphill',
            severity: 'danger',
            message: `Pendiente extrema de subida: ${pitch.toFixed(1)}°`
        };
    } else if (pitch > 12) {
        return {
            type: 'steep-uphill',
            severity: 'warning',
            message: `Pendiente pronunciada de subida: ${pitch.toFixed(1)}°`
        };
    }
    
    return {
        type: 'none',
        severity: 'none',
        message: ''
    };
}

/**
 * Componente de alerta de pendiente
 */
export function SlopeWarning({
    pitch,
    longitudinalAccel,
    speed,
    showDetails = false,
    className = ''
}: SlopeWarningProps) {
    const warning = getSlopeWarningType(pitch, longitudinalAccel);
    
    // No mostrar si no hay alerta
    if (warning.severity === 'none') {
        return null;
    }
    
    // Colores según severidad
    const severityColors = {
        info: 'bg-blue-50 border-blue-200 text-blue-800 dark:bg-blue-900/20 dark:border-blue-700 dark:text-blue-300',
        warning: 'bg-yellow-50 border-yellow-200 text-yellow-800 dark:bg-yellow-900/20 dark:border-yellow-700 dark:text-yellow-300',
        danger: 'bg-red-50 border-red-200 text-red-800 dark:bg-red-900/20 dark:border-red-700 dark:text-red-300'
    };
    
    const iconColors = {
        info: 'text-blue-600 dark:text-blue-400',
        warning: 'text-yellow-600 dark:text-yellow-400',
        danger: 'text-red-600 dark:text-red-400'
    };
    
    // Icono según tipo
    const Icon = warning.type === 'steep-downhill' || warning.type === 'dangerous-downhill-braking'
        ? ArrowTrendingDownIcon
        : ArrowTrendingUpIcon;
    
    return (
        <div 
            className={`
                flex items-start gap-3 p-3 rounded-lg border
                ${severityColors[warning.severity]}
                ${className}
            `}
        >
            <Icon className={`h-5 w-5 flex-shrink-0 mt-0.5 ${iconColors[warning.severity]}`} />
            
            <div className="flex-1 min-w-0">
                <p className="text-sm font-medium">
                    {warning.message}
                </p>
                
                {showDetails && (
                    <div className="mt-1 text-xs space-y-0.5 opacity-80">
                        <p>Pitch: {pitch.toFixed(1)}°</p>
                        {longitudinalAccel !== undefined && (
                            <p>Aceleración: {longitudinalAccel.toFixed(1)} m/s²</p>
                        )}
                        {speed !== undefined && (
                            <p>Velocidad: {speed.toFixed(0)} km/h</p>
                        )}
                    </div>
                )}
            </div>
        </div>
    );
}

/**
 * Versión compacta para mostrar en tooltips o popups
 */
export function SlopeWarningCompact({ pitch, longitudinalAccel }: SlopeWarningProps) {
    const warning = getSlopeWarningType(pitch, longitudinalAccel);
    
    if (warning.severity === 'none') {
        return null;
    }
    
    const Icon = warning.type === 'steep-downhill' || warning.type === 'dangerous-downhill-braking'
        ? ArrowTrendingDownIcon
        : warning.type === 'steep-uphill'
        ? ArrowTrendingUpIcon
        : ExclamationTriangleIcon;
    
    const colorClass = warning.severity === 'danger' 
        ? 'text-red-600 dark:text-red-400'
        : 'text-yellow-600 dark:text-yellow-400';
    
    return (
        <div className="flex items-center gap-1.5 text-xs">
            <Icon className={`h-4 w-4 ${colorClass}`} />
            <span className={colorClass}>
                {Math.abs(pitch).toFixed(1)}°
            </span>
        </div>
    );
}

/**
 * Badge de pendiente para listas
 */
export function SlopeBadge({ pitch }: { pitch: number }) {
    const absPitch = Math.abs(pitch);
    
    if (absPitch < 8) {
        return null;  // No mostrar badge para pendientes leves
    }
    
    const isDanger = absPitch >= 12;
    const bgColor = isDanger 
        ? 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400'
        : 'bg-yellow-100 text-yellow-700 dark:bg-yellow-900/30 dark:text-yellow-400';
    
    const Icon = pitch > 0 ? ArrowTrendingUpIcon : ArrowTrendingDownIcon;
    
    return (
        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium ${bgColor}`}>
            <Icon className="h-3 w-3" />
            {absPitch.toFixed(0)}°
        </span>
    );
}

/**
 * Hook para obtener información de pendiente
 */
export function useSlopeWarning(pitch?: number, longitudinalAccel?: number) {
    if (pitch === undefined) {
        return {
            hasWarning: false,
            type: 'none' as const,
            severity: 'none' as const,
            message: ''
        };
    }
    
    const warning = getSlopeWarningType(pitch, longitudinalAccel);
    
    return {
        hasWarning: warning.severity !== 'none',
        ...warning
    };
}

export default SlopeWarning;
