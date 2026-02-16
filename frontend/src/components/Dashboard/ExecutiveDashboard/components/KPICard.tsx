import React from 'react';
import { shadows, transitions } from '../../../../theme/designTokens';

export interface KPICardProps {
    title: string;
    value: string | number;
    unit?: string;
    icon: React.ReactNode;
    colorClass?: string;
    description?: string;
    subtitle?: string;
    formula?: string;
    onClick?: () => void;
    children?: React.ReactNode;
    subtitleInline?: boolean;
    /** Indicador de tendencia (flecha arriba/abajo) si hay datos históricos */
    trend?: 'up' | 'down' | 'stable';
    trendValue?: string;
}

/**
 * Tarjeta KPI reutilizable para el dashboard ejecutivo
 */
export const KPICard: React.FC<KPICardProps> = ({
    title,
    value,
    unit,
    icon,
    colorClass = 'text-slate-800',
    description,
    subtitle,
    formula,
    onClick,
    children,
    subtitleInline = true,
    trend,
    trendValue
}) => {
    const getBackgroundClass = (color: string): string => {
        if (color.includes('red')) return 'bg-red-50 text-red-600';
        if (color.includes('green')) return 'bg-green-50 text-green-600';
        if (color.includes('purple')) return 'bg-purple-50 text-purple-600';
        if (color.includes('sky')) return 'bg-sky-50 text-sky-600';
        if (color.includes('cyan')) return 'bg-cyan-50 text-cyan-600';
        if (color.includes('indigo')) return 'bg-indigo-50 text-indigo-600';
        if (color.includes('blue')) return 'bg-blue-50 text-blue-600';
        if (color.includes('orange')) return 'bg-orange-50 text-orange-600';
        return 'bg-slate-50 text-slate-600';
    };

    // ✅ Función para obtener el fondo pastel de la tarjeta según el color (más marcado)
    const getCardBackgroundClass = (color: string): string => {
        if (color.includes('red')) return 'bg-red-100';
        if (color.includes('green')) return 'bg-green-100';
        if (color.includes('purple')) return 'bg-purple-100';
        if (color.includes('sky')) return 'bg-sky-100';
        if (color.includes('cyan')) return 'bg-cyan-100';
        if (color.includes('indigo')) return 'bg-indigo-100';
        if (color.includes('blue')) return 'bg-blue-100';
        if (color.includes('orange')) return 'bg-orange-100';
        if (color.includes('slate')) return 'bg-slate-100';
        return 'bg-slate-100';
    };

    // ✅ Función para obtener el color del borde según el color del icono
    const getBorderColor = (color: string): string => {
        if (color.includes('red')) return 'rgba(220, 38, 38, 0.3)';
        if (color.includes('green')) return 'rgba(34, 197, 94, 0.3)';
        if (color.includes('purple')) return 'rgba(139, 92, 246, 0.3)';
        if (color.includes('sky')) return 'rgba(14, 165, 233, 0.3)';
        if (color.includes('cyan')) return 'rgba(6, 182, 212, 0.3)';
        if (color.includes('indigo')) return 'rgba(99, 102, 241, 0.3)';
        if (color.includes('blue')) return 'rgba(37, 99, 235, 0.3)';
        if (color.includes('orange')) return 'rgba(249, 115, 22, 0.3)';
        return 'rgba(100, 116, 139, 0.3)';
    };

    // ✅ Función para obtener estilos de borde 3D según el color del icono
    const getBorder3DStyles = (color: string): string => {
        if (color.includes('red')) {
            return 'border-[3px] border-t-red-300 border-r-red-600 border-b-red-800 border-l-red-500 shadow-[inset_0_2px_4px_rgba(220,38,38,0.1),0_4px_8px_rgba(220,38,38,0.3)]';
        }
        if (color.includes('green')) {
            return 'border-[3px] border-t-green-300 border-r-green-600 border-b-green-800 border-l-green-500 shadow-[inset_0_2px_4px_rgba(34,197,94,0.1),0_4px_8px_rgba(34,197,94,0.3)]';
        }
        if (color.includes('purple')) {
            return 'border-[3px] border-t-purple-300 border-r-purple-600 border-b-purple-800 border-l-purple-500 shadow-[inset_0_2px_4px_rgba(139,92,246,0.1),0_4px_8px_rgba(139,92,246,0.3)]';
        }
        if (color.includes('sky')) {
            return 'border-[3px] border-t-sky-300 border-r-sky-600 border-b-sky-800 border-l-sky-500 shadow-[inset_0_2px_4px_rgba(14,165,233,0.1),0_4px_8px_rgba(14,165,233,0.3)]';
        }
        if (color.includes('cyan')) {
            return 'border-[3px] border-t-cyan-300 border-r-cyan-600 border-b-cyan-800 border-l-cyan-500 shadow-[inset_0_2px_4px_rgba(6,182,212,0.1),0_4px_8px_rgba(6,182,212,0.3)]';
        }
        if (color.includes('indigo')) {
            return 'border-[3px] border-t-indigo-300 border-r-indigo-600 border-b-indigo-800 border-l-indigo-500 shadow-[inset_0_2px_4px_rgba(99,102,241,0.1),0_4px_8px_rgba(99,102,241,0.3)]';
        }
        if (color.includes('blue')) {
            return 'border-[3px] border-t-blue-300 border-r-blue-600 border-b-blue-800 border-l-blue-500 shadow-[inset_0_2px_4px_rgba(37,99,235,0.1),0_4px_8px_rgba(37,99,235,0.3)]';
        }
        if (color.includes('orange')) {
            return 'border-[3px] border-t-orange-300 border-r-orange-600 border-b-orange-800 border-l-orange-500 shadow-[inset_0_2px_4px_rgba(249,115,22,0.1),0_4px_8px_rgba(249,115,22,0.3)]';
        }
        return 'border-[3px] border-t-slate-300 border-r-slate-600 border-b-slate-800 border-l-slate-500 shadow-[inset_0_2px_4px_rgba(100,116,139,0.1),0_4px_8px_rgba(100,116,139,0.3)]';
    };

    const trendIcon = trend === 'up' ? '↑' : trend === 'down' ? '↓' : trend === 'stable' ? '→' : null;
    const trendColor = trend === 'up' ? 'text-green-600' : trend === 'down' ? 'text-red-600' : 'text-slate-500';

    return (
        <div
            className={`${getCardBackgroundClass(colorClass)} p-2.5 rounded-xl ${getBorder3DStyles(colorClass)} min-h-[115px] flex flex-col justify-between ${onClick ? 'cursor-pointer hover:-translate-y-0.5' : ''}`}
            style={{
                border: `2px solid ${getBorderColor(colorClass)}`,
                boxShadow: shadows.card,
                transition: `all ${transitions.card}`,
            }}
            onMouseEnter={(e) => { e.currentTarget.style.boxShadow = shadows.cardHover; }}
            onMouseLeave={(e) => { e.currentTarget.style.boxShadow = shadows.card; }}
            onClick={onClick}
        >
            <div className="flex items-center justify-between mb-2">
                <div className={`p-1.5 rounded-lg ${getBackgroundClass(colorClass)}`}>
                    {icon}
                </div>
                <div className="text-right">
                    <p className={`text-2xl font-bold ${colorClass}`} style={{ transition: `opacity ${transitions.default}` }}>
                        {value}
                    </p>
                    {unit && <span className="text-sm text-slate-500 ml-1">{unit}</span>}
                    {trendIcon && (
                        <span className={`block text-xs font-medium mt-0.5 ${trendColor}`}>
                            {trendIcon} {trendValue}
                        </span>
                    )}
                </div>
            </div>
            <h3 className="text-sm font-semibold text-slate-700">
                {title}
                {subtitleInline && subtitle && <span className="text-xs font-normal text-slate-500 ml-2">{subtitle}</span>}
            </h3>
            {!subtitleInline && subtitle && (
                <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>
            )}
            {formula && (
                <p className="text-[11px] font-mono italic text-slate-400 mt-0.5">
                    {formula}
                </p>
            )}
            {description && <p className="text-xs text-slate-500 mt-0.5">{description}</p>}
            {children}
        </div>
    );
};

