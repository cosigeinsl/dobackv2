/**
 * FASE 4: Contextual Badge Component
 * 
 * Componente para mostrar ajustes contextuales de severidad
 * y factores de riesgo adicionales
 */

import React from 'react';
import {
    ArrowTrendingUpIcon,
    ArrowTrendingDownIcon,
    InformationCircleIcon,
    ExclamationTriangleIcon
} from '@heroicons/react/24/outline';

export interface ContextualAdjustment {
    factor: string;
    reason: string;
    impact: 'increase' | 'decrease';
    magnitude: number;
}

export interface ContextualBadgeProps {
    baseSeverity: 'LEVE' | 'MODERADA' | 'GRAVE';
    adjustedSeverity: 'LEVE' | 'MODERADA' | 'GRAVE';
    adjustments: ContextualAdjustment[];
    totalAdjustment: number;
    riskFactors?: {
        slope?: number;
        fatigue?: number;
        overall: number;
    };
    recommendations?: string[];
    showDetails?: boolean;
    className?: string;
}

/**
 * Badge mostrando ajuste contextual de severidad
 */
export function ContextualBadge({
    baseSeverity,
    adjustedSeverity,
    adjustments,
    totalAdjustment: _totalAdjustment,
    riskFactors,
    recommendations,
    showDetails = false,
    className = ''
}: ContextualBadgeProps) {
    // Si no hay ajuste, no mostrar badge
    if (baseSeverity === adjustedSeverity || adjustments.length === 0) {
        return null;
    }
    
    const increased = adjustedSeverity > baseSeverity;  // Comparación simple de strings funciona con LEVE/MODERADA/GRAVE
    
    const Icon = increased ? ArrowTrendingUpIcon : ArrowTrendingDownIcon;
    const colorClass = increased
        ? 'bg-orange-50 border-orange-200 text-orange-700 dark:bg-orange-900/20 dark:border-orange-700 dark:text-orange-300'
        : 'bg-blue-50 border-blue-200 text-blue-700 dark:bg-blue-900/20 dark:border-blue-700 dark:text-blue-300';
    
    return (
        <div className={`inline-flex flex-col gap-1 ${className}`}>
            {/* Badge principal */}
            <div className={`flex items-center gap-2 px-3 py-1.5 rounded-lg border ${colorClass}`}>
                <Icon className="h-4 w-4" />
                <div className="flex flex-col">
                    <span className="text-xs font-medium">
                        Ajuste contextual: {baseSeverity} → {adjustedSeverity}
                    </span>
                    {showDetails && adjustments.length > 0 && (
                        <span className="text-[10px] opacity-75">
                            {adjustments.length} factor(es) aplicado(s)
                        </span>
                    )}
                </div>
            </div>
            
            {/* Detalles de ajustes */}
            {showDetails && adjustments.length > 0 && (
                <div className="flex flex-col gap-1 ml-6">
                    {adjustments.map((adj, idx) => (
                        <div key={idx} className="flex items-start gap-1.5 text-xs text-gray-600 dark:text-gray-400">
                            <span className="mt-0.5">•</span>
                            <span>{adj.reason}</span>
                        </div>
                    ))}
                </div>
            )}
            
            {/* Factores de riesgo */}
            {showDetails && riskFactors && riskFactors.overall > 0 && (
                <div className={`flex items-center gap-2 px-3 py-1 rounded text-xs ${
                    riskFactors.overall > 0.7
                        ? 'bg-red-50 text-red-700 dark:bg-red-900/20 dark:text-red-300'
                        : riskFactors.overall > 0.4
                        ? 'bg-yellow-50 text-yellow-700 dark:bg-yellow-900/20 dark:text-yellow-300'
                        : 'bg-gray-50 text-gray-700 dark:bg-gray-800 dark:text-gray-300'
                }`}>
                    <ExclamationTriangleIcon className="h-3.5 w-3.5" />
                    <span>Riesgo adicional: {(riskFactors.overall * 100).toFixed(0)}%</span>
                </div>
            )}
            
            {/* Recomendaciones */}
            {showDetails && recommendations && recommendations.length > 0 && (
                <div className="flex flex-col gap-1 ml-6">
                    <span className="text-xs font-medium text-gray-700 dark:text-gray-300">
                        Recomendaciones:
                    </span>
                    {recommendations.map((rec, idx) => (
                        <div key={idx} className="flex items-start gap-1.5 text-xs text-gray-600 dark:text-gray-400">
                            <InformationCircleIcon className="h-3.5 w-3.5 mt-0.5 flex-shrink-0" />
                            <span>{rec}</span>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}

/**
 * Badge compacto solo mostrando cambio de severidad
 */
export function ContextualBadgeCompact({
    baseSeverity,
    adjustedSeverity,
    adjustments
}: Pick<ContextualBadgeProps, 'baseSeverity' | 'adjustedSeverity' | 'adjustments'>) {
    if (baseSeverity === adjustedSeverity || adjustments.length === 0) {
        return null;
    }
    
    const increased = adjustedSeverity > baseSeverity;
    const Icon = increased ? ArrowTrendingUpIcon : ArrowTrendingDownIcon;
    
    return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-gray-100 text-gray-700 text-xs dark:bg-gray-800 dark:text-gray-300">
            <Icon className="h-3 w-3" />
            <span>{baseSeverity} → {adjustedSeverity}</span>
        </span>
    );
}

/**
 * Tooltip de ajuste contextual
 */
export function ContextualTooltip({
    adjustments,
    riskFactors
}: Pick<ContextualBadgeProps, 'adjustments' | 'riskFactors'>) {
    if (adjustments.length === 0) {
        return <span className="text-xs text-gray-500">Sin ajustes contextuales</span>;
    }
    
    return (
        <div className="flex flex-col gap-2 text-xs">
            <div className="font-medium">Ajustes aplicados:</div>
            {adjustments.map((adj, idx) => (
                <div key={idx} className="flex items-start gap-1.5">
                    <span>•</span>
                    <span className="flex-1">{adj.reason}</span>
                </div>
            ))}
            
            {riskFactors && riskFactors.overall > 0 && (
                <div className="pt-2 border-t border-gray-200 dark:border-gray-700">
                    <div className="font-medium mb-1">Riesgo adicional:</div>
                    {riskFactors.slope !== undefined && (
                        <div>Pendiente: {(riskFactors.slope * 100).toFixed(0)}%</div>
                    )}
                    {riskFactors.fatigue !== undefined && (
                        <div>Fatiga: {(riskFactors.fatigue * 100).toFixed(0)}%</div>
                    )}
                    <div className="font-medium mt-1">
                        Total: {(riskFactors.overall * 100).toFixed(0)}%
                    </div>
                </div>
            )}
        </div>
    );
}

/**
 * Indicador visual de factor de riesgo
 */
export function RiskIndicator({ riskLevel }: { riskLevel: number }) {
    const percentage = Math.round(riskLevel * 100);
    
    const colorClass = riskLevel > 0.7
        ? 'bg-red-500'
        : riskLevel > 0.4
        ? 'bg-yellow-500'
        : 'bg-green-500';
    
    return (
        <div className="flex items-center gap-2">
            <div className="w-20 h-2 bg-gray-200 rounded-full overflow-hidden dark:bg-gray-700">
                <div 
                    className={`h-full ${colorClass} transition-all duration-300`}
                    style={{ width: `${percentage}%` }}
                />
            </div>
            <span className="text-xs font-medium text-gray-700 dark:text-gray-300">
                {percentage}%
            </span>
        </div>
    );
}

/**
 * Hook para formatear ajustes contextuales
 */
export function useContextualAdjustments(
    baseSeverity?: string,
    adjustedSeverity?: string,
    adjustments?: ContextualAdjustment[]
) {
    if (!baseSeverity || !adjustedSeverity || !adjustments) {
        return {
            hasAdjustments: false,
            increased: false,
            adjustmentCount: 0
        };
    }
    
    return {
        hasAdjustments: baseSeverity !== adjustedSeverity && adjustments.length > 0,
        increased: adjustedSeverity > baseSeverity,
        adjustmentCount: adjustments.length
    };
}

export default ContextualBadge;
