/**
 * FASE 3A: Impact Badge Component
 * 
 * Componente para mostrar badges de impactos (baches)
 * con severidad visual
 */

import React from 'react';
import { ExclamationTriangleIcon } from '@heroicons/react/24/outline';

export interface ImpactBadgeProps {
    verticalAccel: number;  // az en m/s²
    verticalAccelGs?: number;  // az en g (opcional)
    type?: 'IMPACTO_BACHE_LEVE' | 'IMPACTO_BACHE_MODERADO' | 'IMPACTO_BACHE_SEVERO';
    severity?: 'LEVE' | 'MODERADA' | 'GRAVE';
    showAccel?: boolean;  // Mostrar valor de aceleración
    className?: string;
}

/**
 * Clasifica impacto basándose en az (m/s²)
 */
function classifyImpact(verticalAccel: number): {
    severity: 'LEVE' | 'MODERADA' | 'GRAVE';
    label: string;
    colorClass: string;
} {
    const absAccel = Math.abs(verticalAccel);
    
    if (absAccel >= 24.5) {  // >= 2.5g
        return {
            severity: 'GRAVE',
            label: 'Severo',
            colorClass: 'bg-red-100 text-red-700 border-red-300 dark:bg-red-900/30 dark:text-red-400 dark:border-red-700'
        };
    } else if (absAccel >= 19.6) {  // >= 2.0g
        return {
            severity: 'MODERADA',
            label: 'Moderado',
            colorClass: 'bg-orange-100 text-orange-700 border-orange-300 dark:bg-orange-900/30 dark:text-orange-400 dark:border-orange-700'
        };
    } else if (absAccel >= 14.7) {  // >= 1.5g
        return {
            severity: 'LEVE',
            label: 'Leve',
            colorClass: 'bg-yellow-100 text-yellow-700 border-yellow-300 dark:bg-yellow-900/30 dark:text-yellow-400 dark:border-yellow-700'
        };
    }
    
    // No es un impacto significativo
    return {
        severity: 'LEVE',
        label: 'Normal',
        colorClass: 'bg-gray-100 text-gray-600 border-gray-300 dark:bg-gray-800 dark:text-gray-400 dark:border-gray-600'
    };
}

/**
 * Badge de impacto para listas/tablas
 */
export function ImpactBadge({
    verticalAccel,
    verticalAccelGs,
    type: _type,
    severity,
    showAccel = false,
    className = ''
}: ImpactBadgeProps) {
    const classification = classifyImpact(verticalAccel);
    const _actualSeverity = severity || classification.severity;
    const label = classification.label;
    
    // Calcular gs si no se proporciona
    const gs = verticalAccelGs || (Math.abs(verticalAccel) / 9.81);
    
    return (
        <span className={`
            inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium border
            ${classification.colorClass}
            ${className}
        `}>
            <ExclamationTriangleIcon className="h-3 w-3" />
            <span>Impacto {label}</span>
            {showAccel && (
                <span className="font-mono text-[10px]">
                    {gs.toFixed(1)}g
                </span>
            )}
        </span>
    );
}

/**
 * Badge compacto solo con icono y valor
 */
export function ImpactBadgeCompact({
    verticalAccel,
    verticalAccelGs
}: ImpactBadgeProps) {
    const classification = classifyImpact(verticalAccel);
    const gs = verticalAccelGs || (Math.abs(verticalAccel) / 9.81);
    
    const iconColorClass = classification.severity === 'GRAVE'
        ? 'text-red-600 dark:text-red-400'
        : classification.severity === 'MODERADA'
        ? 'text-orange-600 dark:text-orange-400'
        : 'text-yellow-600 dark:text-yellow-400';
    
    return (
        <div className="flex items-center gap-1 text-xs">
            <ExclamationTriangleIcon className={`h-3.5 w-3.5 ${iconColorClass}`} />
            <span className={`font-mono ${iconColorClass}`}>
                {gs.toFixed(1)}g
            </span>
        </div>
    );
}

/**
 * Alerta de impacto completa (para detalles)
 */
export function ImpactAlert({
    verticalAccel,
    verticalAccelGs,
    speed,
    description
}: ImpactBadgeProps & { speed?: number; description?: string }) {
    const classification = classifyImpact(verticalAccel);
    const gs = verticalAccelGs || (Math.abs(verticalAccel) / 9.81);
    
    const bgColorClass = classification.severity === 'GRAVE'
        ? 'bg-red-50 border-red-200 dark:bg-red-900/20 dark:border-red-700'
        : classification.severity === 'MODERADA'
        ? 'bg-orange-50 border-orange-200 dark:bg-orange-900/20 dark:border-orange-700'
        : 'bg-yellow-50 border-yellow-200 dark:bg-yellow-900/20 dark:border-yellow-700';
    
    const textColorClass = classification.severity === 'GRAVE'
        ? 'text-red-800 dark:text-red-300'
        : classification.severity === 'MODERADA'
        ? 'text-orange-800 dark:text-orange-300'
        : 'text-yellow-800 dark:text-yellow-300';
    
    return (
        <div className={`flex items-start gap-3 p-3 rounded-lg border ${bgColorClass}`}>
            <ExclamationTriangleIcon className={`h-5 w-5 flex-shrink-0 mt-0.5 ${textColorClass}`} />
            
            <div className="flex-1 min-w-0">
                <p className={`text-sm font-medium ${textColorClass}`}>
                    {description || `Impacto ${classification.label} detectado`}
                </p>
                
                <div className={`mt-1 text-xs space-y-0.5 ${textColorClass} opacity-80`}>
                    <p>Aceleración vertical: {gs.toFixed(2)}g ({Math.abs(verticalAccel).toFixed(1)} m/s²)</p>
                    {speed !== undefined && (
                        <p>Velocidad: {speed.toFixed(0)} km/h</p>
                    )}
                </div>
            </div>
        </div>
    );
}

/**
 * Hook para clasificar impactos
 */
export function useImpactClassification(verticalAccel?: number) {
    if (verticalAccel === undefined) {
        return {
            hasImpact: false,
            severity: null,
            label: '',
            gs: 0
        };
    }
    
    const classification = classifyImpact(verticalAccel);
    const absAccel = Math.abs(verticalAccel);
    
    return {
        hasImpact: absAccel >= 14.7,
        severity: classification.severity,
        label: classification.label,
        gs: absAccel / 9.81
    };
}

export default ImpactBadge;
