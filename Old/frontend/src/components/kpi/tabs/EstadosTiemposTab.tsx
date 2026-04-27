import {
    ChartBarIcon,
    ClockIcon,
    ExclamationTriangleIcon,
    KeyIcon,
    MapIcon,
    TruckIcon
} from '@heroicons/react/24/outline';
import React from 'react';
import { KPICard } from '../KPICard';

interface StateInterval {
    key: number;
    duration_seconds?: number;
}

interface ActivityData {
    km_total?: number;
    driving_hours?: number;
    rotativo_on_seconds?: number;
    rotativo_on_percentage?: number;
}

interface StabilityData {
    stability_score?: number;
    critical_events?: number;
    total_incidents?: number;
    critical?: number;
    moderate?: number;
    light?: number;
    por_tipo?: Record<string, number>;
}

interface QualityData {
    avg_response_time?: number;
    indice_promedio?: number;
    calificacion?: string;
    estrellas?: number;
}

interface EstadosTiemposTabProps {
    states?: { states?: StateInterval[]; time_outside_formatted?: string };
    activity?: ActivityData;
    stability?: StabilityData;
    quality?: QualityData;
    getStateDuration: (key: number) => string;
}

/**
 * Pestaña de Estados & Tiempos
 * Extraída de NewExecutiveKPIDashboard.tsx para modularidad
 */
export const EstadosTiemposTab: React.FC<EstadosTiemposTabProps> = ({
    states,
    activity,
    stability,
    quality,
    getStateDuration
}) => {
    // Calcular velocidad promedio
    const avgSpeed = activity?.km_total && activity?.driving_hours && activity.driving_hours > 0.1
        ? Math.round(activity.km_total / activity.driving_hours)
        : 0;

    return (
        <div className="h-full w-full bg-white p-2 overflow-auto" id="estados-tiempos-content">
            <div className="grid grid-cols-3 gap-3 min-h-full" id="estados-tiempos-kpis">
                {/* COLUMNA 1: MÉTRICAS GENERALES */}
                <div className="bg-slate-50/50 rounded-lg p-3 border-l-4 border-blue-500 shadow-sm">
                    <h3 className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2 flex items-center gap-1">
                        <ChartBarIcon className="h-4 w-4" />
                        Métricas Generales
                    </h3>
                    <div className="grid grid-cols-1 gap-2">
                        {(() => {
                            const stateIntervals = states?.states ?? [];
                            const clave2Interval = stateIntervals.find((s: StateInterval) => s.key === 2);
                            const clave5Interval = stateIntervals.find((s: StateInterval) => s.key === 5);
                            const segundosPorClaves = (clave2Interval?.duration_seconds || 0) + (clave5Interval?.duration_seconds || 0);

                            const formatDuration = (seconds: number): string => {
                                if (seconds < 0) seconds = 0;
                                const totalMinutes = Math.floor(seconds / 60);
                                const days = Math.floor(totalMinutes / (24 * 60));
                                const hours = Math.floor((totalMinutes % (24 * 60)) / 60);
                                const minutes = totalMinutes % 60;
                                return `${days}d:${hours.toString().padStart(2, '0')}h:${minutes.toString().padStart(2, '0')}m`;
                            };

                            return (
                                <KPICard
                                    title="Horas de Conducción"
                                    value={formatDuration(segundosPorClaves)}
                                    icon={<ClockIcon className="h-5 w-5" />}
                                    colorClass="text-blue-600"
                                    subtitle="Tiempo total de conducción"
                                    subtitleInline={false}
                                    description="Suma del tiempo en movimiento (claves 2 y 5). Calculado desde segmentos GPS con velocidad > 1 km/h y distancia Haversine."
                                />
                            );
                        })()}
                        <KPICard
                            title="Kilómetros Recorridos"
                            value={`${activity?.km_total || 0} km`}
                            icon={<TruckIcon className="h-5 w-5" />}
                            colorClass="text-green-600"
                            subtitle="Distancia total recorrida"
                            subtitleInline={false}
                            description="Distancia total calculada sumando distancias Haversine entre puntos GPS consecutivos. Filtra velocidades > 200 km/h y coordenadas fuera de España."
                        />
                        <KPICard
                            title="Velocidad Promedio"
                            value={`${avgSpeed} km/h`}
                            icon={<ChartBarIcon className="h-5 w-5" />}
                            colorClass="text-blue-600"
                            subtitle="Velocidad media de la flota"
                            subtitleInline={false}
                            description="Velocidad promedio calculada como distancia total / tiempo en movimiento (solo muestras con velocidad_kmh > 0 y telemetría válida)."
                        />
                        <KPICard
                            title="% Tiempo rotativo encendido"
                            value={`${(activity?.rotativo_on_percentage || 0).toFixed(1)}%`}
                            icon={<ClockIcon className="h-5 w-5" />}
                            colorClass="text-orange-600"
                            subtitle="Porcentaje del tiempo total"
                            subtitleInline={false}
                            description="Porcentaje de tiempo con rotativo encendido sobre tiempo fuera de parque. Fórmula: (Clave 2 + Clave 3) / (Clave 2 + Clave 3 + Clave 5) × 100."
                        />
                        <KPICard
                            title="Índice de Estabilidad"
                            value={`${(((quality?.indice_promedio || 0)) * 100).toFixed(1)}%`}
                            icon={<ChartBarIcon className="h-5 w-5" />}
                            colorClass={
                                (quality?.indice_promedio || 0) >= 0.90 ? "text-green-600" :
                                    (quality?.indice_promedio || 0) >= 0.88 ? "text-yellow-600" :
                                        "text-red-600"
                            }
                            subtitle={`${quality?.calificacion || 'N/A'} ${quality?.estrellas || ''}`}
                            description="Índice de estabilidad promedio de la flota. Calculado desde eventos de estabilidad (SI). 90%+ = Excelente, 88-90% = Buena, <88% = Regular."
                        />
                    </div>
                </div>

                {/* COLUMNA 2: CLAVES OPERACIONALES */}
                <div className="bg-slate-50/50 rounded-lg p-3 border-l-4 border-orange-500 shadow-sm">
                    <h3 className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2 flex items-center gap-1">
                        <KeyIcon className="h-4 w-4" />
                        Claves Operacionales
                    </h3>
                    <div className="grid grid-cols-1 gap-2">
                        <KPICard
                            title="Clave 0"
                            value={getStateDuration(0)}
                            icon={<ExclamationTriangleIcon className="h-5 w-5" />}
                            colorClass="text-red-600"
                            subtitle="Taller"
                            subtitleInline={false}
                            description="Tiempo detectado dentro de la geocerca Taller. Vehículo fuera de servicio por mantenimiento."
                        />
                        <KPICard
                            title="Clave 1"
                            value={getStateDuration(1)}
                            icon={<MapIcon className="h-5 w-5" />}
                            colorClass="text-slate-600"
                            subtitle="Parque"
                            subtitleInline={false}
                            description="Tiempo detectado dentro de la geocerca del parque (velocidad irrelevante)."
                        />
                        <KPICard
                            title="Clave 2"
                            value={getStateDuration(2)}
                            icon={<ExclamationTriangleIcon className="h-5 w-5" />}
                            colorClass="text-red-600"
                            subtitle="Emergencia en movimiento"
                            subtitleInline={false}
                            description="Tiempo en emergencia con rotativo encendido y vehículo en movimiento. Salida prioritaria con señalización activa."
                        />
                        <KPICard
                            title="Clave 3"
                            value={getStateDuration(3)}
                            icon={<ExclamationTriangleIcon className="h-5 w-5" />}
                            colorClass="text-orange-600"
                            subtitle="Emergencia parado"
                            subtitleInline={false}
                            description="Intervención fija. Consideramos detenido si la telemetría se mantiene <5 km/h durante ≥60s aunque existan micro-variaciones."
                        />
                        <KPICard
                            title="Clave 5"
                            value={getStateDuration(5)}
                            icon={<ClockIcon className="h-5 w-5" />}
                            colorClass="text-orange-600"
                            subtitle="Fuera de parque sin rotativo"
                            subtitleInline={false}
                            description="Servicios o traslados fuera de parque sin prioridad."
                        />
                        <KPICard
                            title="Tiempo Fuera Parque"
                            value={states?.time_outside_formatted || '0m'}
                            icon={<TruckIcon className="h-5 w-5" />}
                            colorClass="text-orange-600"
                            subtitle="Total en servicio externo"
                            description="Suma de tiempo fuera del parque: Clave 2 + Clave 3 + Clave 5. Tiempo total en servicio externo (emergencias y servicios regulares)."
                        />
                    </div>
                </div>

                {/* COLUMNA 3: INCIDENCIAS */}
                <div className="bg-slate-50/50 rounded-lg p-3 border-l-4 border-red-500 shadow-sm">
                    <h3 className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2 flex items-center gap-1">
                        <ExclamationTriangleIcon className="h-4 w-4" />
                        Incidencias de Estabilidad
                    </h3>
                    <div className="grid grid-cols-1 gap-2">
                        <KPICard
                            title="Total Incidencias"
                            value={stability?.total_incidents || 0}
                            icon={<ExclamationTriangleIcon className="h-5 w-5" />}
                            colorClass="text-slate-600"
                            subtitle="Total eventos registrados"
                            subtitleInline={false}
                            description="Total de eventos de inestabilidad detectados. Incluye aceleraciones bruscas, frenazos, giros cerrados y pérdidas de estabilidad."
                        />
                        <KPICard
                            title="Graves (SI < 0.20)"
                            value={stability?.critical || 0}
                            icon={<ExclamationTriangleIcon className="h-5 w-5" />}
                            colorClass="text-red-600"
                            subtitle="Alta severidad (clic para ver)"
                            subtitleInline={false}
                            description="Eventos con índice de estabilidad (SI) entre 0% y 20%. Requieren atención inmediata: revisar condiciones del vehículo, formación del conductor y rutas utilizadas."
                        />
                        <KPICard
                            title="Moderadas (0.20-0.35)"
                            value={stability?.moderate || 0}
                            icon={<ExclamationTriangleIcon className="h-5 w-5" />}
                            colorClass="text-orange-600"
                            subtitle="Severidad media (clic para ver)"
                            subtitleInline={false}
                            description="Eventos con índice de estabilidad (SI) entre 20% y 35%. Situaciones de riesgo medio que deben monitorearse para evitar escalada a gravedad."
                        />
                        <KPICard
                            title="Leves (0.35-0.50)"
                            value={stability?.light || 0}
                            icon={<ExclamationTriangleIcon className="h-5 w-5" />}
                            colorClass="text-green-600"
                            subtitle="Baja severidad (clic para ver)"
                            subtitleInline={false}
                            description="Eventos con índice de estabilidad (SI) entre 35% y 50%. Situaciones menores que forman parte de la conducción normal en emergencias."
                        />
                    </div>
                </div>
            </div>

            {/* Tabla de eventos por tipo */}
            {stability?.por_tipo && Object.keys(stability.por_tipo).length > 0 && (
                <div className="mt-6">
                    <h3 className="text-lg font-semibold text-slate-800 mb-4">Detalle de Eventos por Tipo</h3>
                    <div className="overflow-x-auto">
                        <table className="min-w-full divide-y divide-slate-200">
                            <thead className="bg-slate-50">
                                <tr>
                                    <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">
                                        Tipo de Evento
                                    </th>
                                    <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">
                                        Cantidad
                                    </th>
                                    <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">
                                        Frecuencia
                                    </th>
                                </tr>
                            </thead>
                            <tbody className="bg-white divide-y divide-slate-200">
                                {Object.entries(stability.por_tipo)
                                    .sort(([tipoA], [tipoB]) => tipoA.localeCompare(tipoB))
                                    .map(([tipo, cantidad]) => (
                                        <tr key={tipo}>
                                            <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-slate-900">
                                                {tipo.replace(/_/g, ' ')}
                                            </td>
                                            <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-500">
                                                {cantidad as number}
                                            </td>
                                            <td className="px-6 py-4 whitespace-nowrap">
                                                <span className={`px-2 inline-flex text-xs leading-5 font-semibold rounded-full ${(cantidad as number) > 10 ? 'bg-red-100 text-red-800' :
                                                    (cantidad as number) > 5 ? 'bg-yellow-100 text-yellow-800' :
                                                        'bg-green-100 text-green-800'
                                                    }`}>
                                                    {(cantidad as number) > 10 ? 'Alta' : (cantidad as number) > 5 ? 'Media' : 'Baja'}
                                                </span>
                                            </td>
                                        </tr>
                                    ))}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}
        </div>
    );
};
