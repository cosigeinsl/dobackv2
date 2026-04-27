/**
 * FASE 1: Turn Direction Filter Component
 * 
 * Filtro de dirección de maniobra para eventos de estabilidad
 */

import React from 'react';
import { 
    ArrowUturnRightIcon, 
    ArrowUturnLeftIcon, 
    ArrowUpIcon,
    ArrowRightIcon
} from '@heroicons/react/24/outline';

interface TurnDirectionFilterProps {
    value: 'all' | 'derecha' | 'izquierda' | 'frontal' | 'recto';
    onChange: (direction: 'all' | 'derecha' | 'izquierda' | 'frontal' | 'recto') => void;
    className?: string;
}

/**
 * Filtro de dirección de curva/maniobra
 */
export function TurnDirectionFilter({ value, onChange, className = '' }: TurnDirectionFilterProps) {
    const options: Array<{
        value: 'all' | 'derecha' | 'izquierda' | 'frontal' | 'recto';
        label: string;
        icon: React.ComponentType<{ className?: string }>;
    }> = [
        { value: 'all', label: 'Todas', icon: ArrowRightIcon },
        { value: 'derecha', label: 'Derecha', icon: ArrowUturnRightIcon },
        { value: 'izquierda', label: 'Izquierda', icon: ArrowUturnLeftIcon },
        { value: 'frontal', label: 'Frontal', icon: ArrowUpIcon },
        { value: 'recto', label: 'Recto', icon: ArrowRightIcon }
    ];
    
    return (
        <div className={`flex flex-col gap-1 ${className}`}>
            <label className="text-xs font-medium text-gray-700 dark:text-gray-300">
                Dirección
            </label>
            <div className="flex gap-1">
                {options.map((option) => {
                    const Icon = option.icon;
                    const isActive = value === option.value;
                    
                    return (
                        <button
                            key={option.value}
                            onClick={() => onChange(option.value)}
                            className={`
                                px-3 py-2 rounded-lg text-sm font-medium
                                flex items-center gap-1.5
                                transition-all duration-200
                                ${isActive 
                                    ? 'bg-blue-600 text-white shadow-sm' 
                                    : 'bg-gray-100 text-gray-700 hover:bg-gray-200 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700'
                                }
                            `}
                            title={option.label}
                        >
                            <Icon className="h-4 w-4" />
                            <span className="hidden sm:inline">{option.label}</span>
                        </button>
                    );
                })}
            </div>
        </div>
    );
}

/**
 * Versión compacta del filtro (solo iconos)
 */
export function TurnDirectionFilterCompact({ value, onChange }: TurnDirectionFilterProps) {
    const options = [
        { value: 'all' as const, icon: ArrowRightIcon, title: 'Todas las direcciones' },
        { value: 'derecha' as const, icon: ArrowUturnRightIcon, title: 'Solo derecha' },
        { value: 'izquierda' as const, icon: ArrowUturnLeftIcon, title: 'Solo izquierda' },
        { value: 'frontal' as const, icon: ArrowUpIcon, title: 'Solo frontal' }
    ];
    
    return (
        <div className="flex gap-1">
            {options.map((option) => {
                const Icon = option.icon;
                const isActive = value === option.value;
                
                return (
                    <button
                        key={option.value}
                        onClick={() => onChange(option.value)}
                        className={`
                            p-2 rounded-md
                            transition-all duration-200
                            ${isActive 
                                ? 'bg-blue-600 text-white' 
                                : 'bg-gray-100 text-gray-600 hover:bg-gray-200 dark:bg-gray-800 dark:text-gray-400'
                            }
                        `}
                        title={option.title}
                    >
                        <Icon className="h-4 w-4" />
                    </button>
                );
            })}
        </div>
    );
}

export default TurnDirectionFilter;
