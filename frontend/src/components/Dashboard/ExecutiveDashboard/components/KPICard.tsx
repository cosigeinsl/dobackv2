import React from 'react';

export interface KPICardProps {
    title: string;
    value: string | number;
    unit?: string;
    icon: React.ReactNode;
    colorClass?: string;
    description?: string;
    subtitle?: string;
    onClick?: () => void;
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
    onClick
}) => {
    const getBackgroundClass = (color: string): string => {
        if (color.includes('red')) return 'bg-red-50 text-red-600';
        if (color.includes('green')) return 'bg-green-50 text-green-600';
        if (color.includes('blue')) return 'bg-blue-50 text-blue-600';
        if (color.includes('orange')) return 'bg-orange-50 text-orange-600';
        return 'bg-slate-50 text-slate-600';
    };

    // ✅ Función para obtener estilos de borde 3D según el color del icono
    const getBorder3DStyles = (color: string): string => {
        if (color.includes('red')) {
            return 'border-[3px] border-t-red-300 border-r-red-600 border-b-red-800 border-l-red-500 shadow-[inset_0_2px_4px_rgba(220,38,38,0.1),0_4px_8px_rgba(220,38,38,0.3)]';
        }
        if (color.includes('green')) {
            return 'border-[3px] border-t-green-300 border-r-green-600 border-b-green-800 border-l-green-500 shadow-[inset_0_2px_4px_rgba(34,197,94,0.1),0_4px_8px_rgba(34,197,94,0.3)]';
        }
        if (color.includes('blue')) {
            return 'border-[3px] border-t-blue-300 border-r-blue-600 border-b-blue-800 border-l-blue-500 shadow-[inset_0_2px_4px_rgba(37,99,235,0.1),0_4px_8px_rgba(37,99,235,0.3)]';
        }
        if (color.includes('orange')) {
            return 'border-[3px] border-t-orange-300 border-r-orange-600 border-b-orange-800 border-l-orange-500 shadow-[inset_0_2px_4px_rgba(249,115,22,0.1),0_4px_8px_rgba(249,115,22,0.3)]';
        }
        return 'border-[3px] border-t-slate-300 border-r-slate-600 border-b-slate-800 border-l-slate-500 shadow-[inset_0_2px_4px_rgba(100,116,139,0.1),0_4px_8px_rgba(100,116,139,0.3)]';
    };

    return (
        <div
            className={`bg-white p-3 rounded-xl ${getBorder3DStyles(colorClass)} hover:shadow-xl transition-all duration-200 min-h-[140px] flex flex-col justify-between ${onClick ? 'cursor-pointer' : ''}`}
            onClick={onClick}
        >
            <div className="flex items-center justify-between mb-3">
                <div className={`p-2 rounded-lg ${getBackgroundClass(colorClass)}`}>
                    {icon}
                </div>
                <div className="text-right">
                    <p className={`text-2xl font-bold ${colorClass}`}>
                        {value}
                    </p>
                    {unit && <span className="text-sm text-slate-500 ml-1">{unit}</span>}
                </div>
            </div>
            <h3 className="text-sm font-semibold text-slate-700">{title}</h3>
            {subtitle && <p className="text-xs text-slate-500 mt-1">{subtitle}</p>}
            {description && <p className="text-xs text-slate-500 mt-1">{description}</p>}
        </div>
    );
};

