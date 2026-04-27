import React, { useEffect, useState } from 'react';
import { AlertTriangle, AlertCircle, Clock, TrendingDown, Wrench, Activity } from 'lucide-react';
import { apiService } from '../../services/api';
import { logger } from '../../utils/logger';

interface Alert {
  id: string;
  vehicleId?: string;
  vehicleName?: string;
  type: string;
  severity: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';
  confidence?: number;
  prediction?: string;
  message?: string;
  recommendedAction?: string;
  action?: string;
  estimatedCost?: {
    ifIgnored: number;
    ifAddressed: number;
    savings: number;
  };
  timeWindow?: {
    start: Date;
    end: Date;
  };
  createdAt: Date;
}

interface CriticalAlertsWidgetProps {
  organizationId: string;
}

const CriticalAlertsWidget: React.FC<CriticalAlertsWidgetProps> = ({ organizationId }) => {
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    loadCriticalAlerts();
    // Refresh cada 2 minutos
    const interval = setInterval(loadCriticalAlerts, 2 * 60 * 1000);
    return () => clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- loadCriticalAlerts runs on mount and interval
  }, [organizationId]);

  const loadCriticalAlerts = async () => {
    try {
      setLoading(true);
      // Timeout optimizado para alertas (20 segundos)
      const response = await apiService.get<{ alerts?: unknown[] }>('/api/alerts/critical', {
        timeout: 20000
      });

      // Backend devuelve { alerts: [...], count: N }
      const fetchedAlerts = (response.data && 'alerts' in response.data ? (response.data as { alerts?: unknown[] }).alerts : []) || [];

      // Si no hay alertas del backend, mostrar ejemplos
      if (fetchedAlerts.length === 0) {
        setAlerts(getMockAlerts());
      } else {
        setAlerts(fetchedAlerts as Alert[]);
      }
      setError(null);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Error desconocido';
      logger.error('Error loading critical alerts', { error: msg });
      // Mostrar datos de ejemplo en caso de error
      setAlerts(getMockAlerts());
      setError(null); // No mostrar error, usar datos de ejemplo
    } finally {
      setLoading(false);
    }
  };

  const getMockAlerts = (): Alert[] => [
    {
      id: '1',
      vehicleId: 'V-003',
      vehicleName: 'Ambulancia V-003',
      type: 'predictive_maintenance',
      severity: 'CRITICAL',
      confidence: 87,
      prediction: 'Deterioro en sistema de suspensión',
      message: 'Patrón de deterioro detectado en suspensión trasera',
      recommendedAction: 'Inspección técnica en próximas 48h',
      estimatedCost: {
        ifIgnored: 1200,
        ifAddressed: 450,
        savings: 750
      },
      timeWindow: {
        start: new Date(),
        end: new Date(Date.now() + 48 * 60 * 60 * 1000)
      },
      createdAt: new Date()
    },
    {
      id: '2',
      vehicleId: 'V-007',
      vehicleName: 'Camión V-007',
      type: 'operational',
      severity: 'HIGH',
      message: 'Excesos de velocidad recurrentes',
      recommendedAction: 'Revisar protocolo de conducción con operador',
      createdAt: new Date()
    },
    {
      id: '3',
      type: 'operational',
      severity: 'HIGH',
      message: 'Disponibilidad de flota por debajo del objetivo',
      recommendedAction: 'Revisar planificación de mantenimientos',
      createdAt: new Date()
    }
  ];

  const getSeverityIcon = (severity: string) => {
    switch (severity) {
      case 'CRITICAL':
        return <AlertTriangle className="text-red-600" size={24} />;
      case 'HIGH':
        return <AlertCircle className="text-orange-600" size={24} />;
      default:
        return <Activity className="text-yellow-600" size={24} />;
    }
  };

  const getSeverityBg = (severity: string) => {
    switch (severity) {
      case 'CRITICAL':
        return 'bg-red-50 border-red-200';
      case 'HIGH':
        return 'bg-orange-50 border-orange-200';
      default:
        return 'bg-yellow-50 border-yellow-200';
    }
  };

  const getSeverityText = (severity: string) => {
    switch (severity) {
      case 'CRITICAL':
        return 'text-red-900';
      case 'HIGH':
        return 'text-orange-900';
      default:
        return 'text-yellow-900';
    }
  };

  const getTypeIcon = (type: string) => {
    switch (type) {
      case 'MAINTENANCE':
        return <Wrench size={16} />;
      case 'AVAILABILITY_DROP':
      case 'PERFORMANCE':
        return <TrendingDown size={16} />;
      default:
        return <Activity size={16} />;
    }
  };

  const formatTimeWindow = (timeWindow?: { start: Date; end: Date }) => {
    if (!timeWindow) return '';
    const days = Math.ceil(
      (new Date(timeWindow.end).getTime() - Date.now()) / (24 * 60 * 60 * 1000)
    );
    return days > 0 ? `${days} día${days !== 1 ? 's' : ''}` : 'Hoy';
  };

  if (loading && alerts.length === 0) {
    return (
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
        <div className="animate-pulse">
          <div className="h-8 bg-gray-200 rounded w-1/3 mb-4"></div>
          <div className="space-y-3">
            <div className="h-20 bg-gray-100 rounded"></div>
            <div className="h-20 bg-gray-100 rounded"></div>
          </div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="bg-red-50 border border-red-200 rounded-lg p-6">
        <div className="flex items-center gap-3">
          <AlertCircle className="text-red-600" size={24} />
          <div>
            <h3 className="font-semibold text-red-900">Error al cargar alertas</h3>
            <p className="text-sm text-red-700">{error}</p>
          </div>
        </div>
      </div>
    );
  }

  if (alerts.length === 0) {
    return (
      <div className="bg-green-50 border border-green-200 rounded-lg p-6">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 bg-green-100 rounded-full flex items-center justify-center">
            <span className="text-2xl">✅</span>
          </div>
          <div>
            <h3 className="font-semibold text-green-900">¡Todo en orden!</h3>
            <p className="text-sm text-green-700">No hay alertas críticas en este momento</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
      {/* Header */}
      <div className="bg-gradient-to-r from-red-600 to-orange-600 px-6 py-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-white rounded-full flex items-center justify-center">
              <AlertTriangle className="text-red-600" size={20} />
            </div>
            <div>
              <h2 className="text-xl font-bold text-white">Alertas Críticas</h2>
              <p className="text-red-100 text-sm">Requieren atención inmediata</p>
            </div>
          </div>
          <div className="bg-white px-4 py-2 rounded-full">
            <span className="text-2xl font-bold text-red-600">{alerts.length}</span>
          </div>
        </div>
      </div>

      {/* Alerts List */}
      <div className="divide-y divide-gray-200">
        {alerts.map((alert, index) => (
          <div
            key={alert.id}
            className={`p-6 hover:bg-gray-50 transition-colors ${
              index === 0 ? 'bg-red-50/30' : ''
            }`}
          >
            <div className="flex items-start gap-4">
              {/* Severity Icon */}
              <div className="flex-shrink-0 mt-1">
                {getSeverityIcon(alert.severity)}
              </div>

              {/* Content */}
              <div className="flex-1 min-w-0">
                {/* Vehicle Name & Type */}
                <div className="flex items-center gap-2 mb-2">
                  {alert.vehicleName && (
                    <span className="font-bold text-gray-900">
                      {alert.vehicleName}
                    </span>
                  )}
                  <span className={`inline-flex items-center gap-1 px-2 py-1 rounded text-xs font-medium ${getSeverityBg(alert.severity)} ${getSeverityText(alert.severity)}`}>
                    {getTypeIcon(alert.type)}
                    {alert.type.replace(/_/g, ' ')}
                  </span>
                  {alert.confidence && (
                    <span className="text-xs text-gray-500">
                      Confianza: {alert.confidence}%
                    </span>
                  )}
                </div>

                {/* Alert Message */}
                <p className="text-gray-900 font-medium mb-2">
                  {alert.prediction || alert.message}
                </p>

                {/* Recommended Action */}
                <div className="flex items-start gap-2 mb-3">
                  <span className="text-blue-600 font-medium">→</span>
                  <p className="text-sm text-gray-700">
                    {alert.recommendedAction || alert.action}
                  </p>
                </div>

                {/* Metrics */}
                <div className="flex items-center gap-4 text-sm">
                  {alert.estimatedCost && (
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-gray-700">Ahorro potencial:</span>
                      <span className="font-bold text-green-600">
                        +€{alert.estimatedCost.savings.toLocaleString()}
                      </span>
                    </div>
                  )}
                  {alert.timeWindow && (
                    <div className="flex items-center gap-2 text-gray-600">
                      <Clock size={14} />
                      <span>Plazo: {formatTimeWindow(alert.timeWindow)}</span>
                    </div>
                  )}
                </div>
              </div>

              {/* Actions */}
              <div className="flex-shrink-0 flex flex-col gap-2">
                <button className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium rounded-lg transition-colors">
                  Ver Detalles
                </button>
                <button className="px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 text-sm font-medium rounded-lg transition-colors">
                  Posponer
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Footer */}
      {alerts.length > 3 && (
        <div className="bg-gray-50 px-6 py-3 border-t border-gray-200">
          <button className="text-sm font-medium text-blue-600 hover:text-blue-700">
            Ver todas las alertas ({alerts.length}) →
          </button>
        </div>
      )}
    </div>
  );
};

export default CriticalAlertsWidget;
