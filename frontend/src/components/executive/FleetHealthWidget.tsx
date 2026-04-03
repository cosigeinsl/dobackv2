import React, { useEffect, useState } from 'react';
import { TrendingUp, TrendingDown, Minus, Truck, Clock as _Clock, CheckCircle as _CheckCircle } from 'lucide-react';
import { apiService } from '../../services/api';
import { logger } from '../../utils/logger';

interface FleetMetrics {
  today: {
    active: number;
    total: number;
    availability: number;
    avgResponseTime: number; // minutes
  };
  yesterday: {
    active: number;
    availability: number;
    avgResponseTime: number;
  };
  lastWeek: {
    active: number;
    availability: number;
    avgResponseTime: number;
  };
  target: {
    active: number;
    availability: number;
    avgResponseTime: number;
  };
}

interface FleetHealthWidgetProps {
  organizationId: string;
}

const FleetHealthWidget: React.FC<FleetHealthWidgetProps> = ({ organizationId }) => {
  const [metrics, setMetrics] = useState<FleetMetrics | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadFleetMetrics();
    const interval = setInterval(loadFleetMetrics, 5 * 60 * 1000);
    return () => clearInterval(interval);
  }, [organizationId]);

  const loadFleetMetrics = async () => {
    try {
      setLoading(true);
      const response = await apiService.get<{ data?: FleetMetrics }>('/api/dashboard/executive/fleet-health');
      const payload = response.data && typeof response.data === 'object' && 'data' in response.data ? (response.data as { data: FleetMetrics }).data : (response.data as FleetMetrics | undefined);
      setMetrics(payload ?? null);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Error desconocido';
      logger.error('Error loading fleet metrics', { error: msg });
      // Mock data for development
      setMetrics({
        today: { active: 12, total: 15, availability: 94.2, avgResponseTime: 23 },
        yesterday: { active: 10, availability: 92.4, avgResponseTime: 27 },
        lastWeek: { active: 13, availability: 97.4, avgResponseTime: 25 },
        target: { active: 13, availability: 95.0, avgResponseTime: 25 }
      });
    } finally {
      setLoading(false);
    }
  };

  const getTrendIcon = (current: number, previous: number, lowerIsBetter = false) => {
    const diff = lowerIsBetter ? previous - current : current - previous;
    if (diff > 0.5) return <TrendingUp className="text-green-600" size={16} />;
    if (diff < -0.5) return <TrendingDown className="text-red-600" size={16} />;
    return <Minus className="text-gray-400" size={16} />;
  };

  const getTrendColor = (current: number, previous: number, lowerIsBetter = false) => {
    const diff = lowerIsBetter ? previous - current : current - previous;
    if (diff > 0.5) return 'text-green-600';
    if (diff < -0.5) return 'text-red-600';
    return 'text-gray-600';
  };

  const formatDiff = (current: number, previous: number) => {
    const diff = current - previous;
    return `${diff > 0 ? '+' : ''}${diff.toFixed(1)}`;
  };

  if (loading) {
    return <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6 animate-pulse">
      <div className="h-8 bg-gray-200 rounded w-1/2 mb-4"></div>
      <div className="h-32 bg-gray-100 rounded"></div>
    </div>;
  }

  if (!metrics) return null;

  return (
    <div className="bg-white rounded-lg shadow-sm border border-gray-200">
      <div className="px-6 py-4 border-b border-gray-200">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-blue-100 rounded-lg flex items-center justify-center">
            <Truck className="text-blue-600" size={20} />
          </div>
          <div>
            <h3 className="text-lg font-semibold text-gray-900">Salud de Flota</h3>
            <p className="text-sm text-gray-500">Métricas clave en tiempo real</p>
          </div>
        </div>
      </div>

      <div className="p-6">
        <div className="grid grid-cols-4 gap-4 text-center mb-4 pb-4 border-b border-gray-200">
          <div className="text-sm font-medium text-gray-600">FLOTA HOY</div>
          <div className="text-sm font-medium text-gray-600">vs AYER</div>
          <div className="text-sm font-medium text-gray-600">vs SEMANA</div>
          <div className="text-sm font-medium text-gray-600">OBJETIVO</div>
        </div>

        {/* Vehículos Activos */}
        <div className="grid grid-cols-4 gap-4 items-center py-3 border-b border-gray-100">
          <div>
            <div className="text-2xl font-bold text-gray-900">
              {metrics.today.active}/{metrics.today.total}
            </div>
            <div className="text-xs text-gray-500">Vehículos Activos</div>
          </div>
          <div className="flex items-center justify-center gap-2">
            {getTrendIcon(metrics.today.active, metrics.yesterday.active)}
            <span className={getTrendColor(metrics.today.active, metrics.yesterday.active)}>
              {formatDiff(metrics.today.active, metrics.yesterday.active)}
            </span>
          </div>
          <div className="flex items-center justify-center gap-2">
            {getTrendIcon(metrics.today.active, metrics.lastWeek.active)}
            <span className={getTrendColor(metrics.today.active, metrics.lastWeek.active)}>
              {formatDiff(metrics.today.active, metrics.lastWeek.active)}
            </span>
          </div>
          <div className="text-center">
            <span className="text-sm font-medium text-gray-700">{metrics.target.active}</span>
          </div>
        </div>

        {/* Disponibilidad */}
        <div className="grid grid-cols-4 gap-4 items-center py-3 border-b border-gray-100">
          <div>
            <div className="text-2xl font-bold text-gray-900">{metrics.today.availability}%</div>
            <div className="text-xs text-gray-500">Disponibilidad</div>
          </div>
          <div className="flex items-center justify-center gap-2">
            {getTrendIcon(metrics.today.availability, metrics.yesterday.availability)}
            <span className={getTrendColor(metrics.today.availability, metrics.yesterday.availability)}>
              {formatDiff(metrics.today.availability, metrics.yesterday.availability)}%
            </span>
          </div>
          <div className="flex items-center justify-center gap-2">
            {getTrendIcon(metrics.today.availability, metrics.lastWeek.availability)}
            <span className={getTrendColor(metrics.today.availability, metrics.lastWeek.availability)}>
              {formatDiff(metrics.today.availability, metrics.lastWeek.availability)}%
            </span>
          </div>
          <div className="text-center">
            <span className="text-sm font-medium text-gray-700">{metrics.target.availability}%</span>
          </div>
        </div>

        {/* Tiempo de Respuesta */}
        <div className="grid grid-cols-4 gap-4 items-center py-3">
          <div>
            <div className="text-2xl font-bold text-gray-900">{metrics.today.avgResponseTime} min</div>
            <div className="text-xs text-gray-500">Tiempo Respuesta</div>
          </div>
          <div className="flex items-center justify-center gap-2">
            {getTrendIcon(metrics.today.avgResponseTime, metrics.yesterday.avgResponseTime, true)}
            <span className={getTrendColor(metrics.yesterday.avgResponseTime, metrics.today.avgResponseTime)}>
              {formatDiff(metrics.today.avgResponseTime, metrics.yesterday.avgResponseTime)} min
            </span>
          </div>
          <div className="flex items-center justify-center gap-2">
            {getTrendIcon(metrics.today.avgResponseTime, metrics.lastWeek.avgResponseTime, true)}
            <span className={getTrendColor(metrics.lastWeek.avgResponseTime, metrics.today.avgResponseTime)}>
              {formatDiff(metrics.today.avgResponseTime, metrics.lastWeek.avgResponseTime)} min
            </span>
          </div>
          <div className="text-center">
            <span className="text-sm font-medium text-gray-700">{'<'}{metrics.target.avgResponseTime} min</span>
          </div>
        </div>
      </div>
    </div>
  );
};

export default FleetHealthWidget;
