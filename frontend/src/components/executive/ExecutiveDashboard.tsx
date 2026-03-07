import React, { useState } from 'react';
import { Bell, TrendingUp, TrendingDown as _TrendingDown, Minus as _Minus, DollarSign, AlertTriangle as _AlertTriangle, CheckCircle } from 'lucide-react';
import CriticalAlertsWidget from './CriticalAlertsWidget';
import FleetHealthWidget from './FleetHealthWidget';
import AIPredictionsWidget from './AIPredictionsWidget';
import ROIWidget from './ROIWidget';

interface ExecutiveDashboardProps {
  organizationId: string;
}

/**
 * Dashboard Ejecutivo - Nivel 1
 * 
 * Panel principal diseñado para toma de decisiones rápidas.
 * Muestra solo la información más crítica en formato accionable.
 */
const ExecutiveDashboard: React.FC<ExecutiveDashboardProps> = ({ organizationId }) => {
  const [viewMode, setViewMode] = useState<'standard' | 'tvwall'>('standard');

  return (
    <div className={`executive-dashboard ${viewMode === 'tvwall' ? 'tv-wall-mode' : ''}`}>
      {/* Header */}
      <div className="dashboard-header bg-white border-b border-gray-200 px-6 py-4">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Panel de Control Ejecutivo</h1>
            <p className="text-sm text-gray-500 mt-1">
              Vista estratégica de toda la flota en tiempo real
            </p>
          </div>
          
          <div className="flex items-center gap-4">
            {/* Selector de vista */}
            <div className="flex items-center gap-2 bg-gray-100 rounded-lg p-1">
              <button
                onClick={() => setViewMode('standard')}
                className={`px-4 py-2 rounded-md text-sm font-medium transition-colors ${
                  viewMode === 'standard'
                    ? 'bg-white text-gray-900 shadow-sm'
                    : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                Vista Estándar
              </button>
              <button
                onClick={() => setViewMode('tvwall')}
                className={`px-4 py-2 rounded-md text-sm font-medium transition-colors ${
                  viewMode === 'tvwall'
                    ? 'bg-white text-gray-900 shadow-sm'
                    : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                Modo TV Wall
              </button>
            </div>

            {/* Indicador de última actualización */}
            <div className="flex items-center gap-2 text-sm text-gray-500">
              <div className="w-2 h-2 bg-green-500 rounded-full animate-pulse"></div>
              <span>Actualizado ahora</span>
            </div>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="dashboard-content p-6 bg-gray-50 min-h-screen">
        <div className="max-w-7xl mx-auto space-y-6">
          
          {/* Alertas Críticas - Siempre visible arriba */}
          <CriticalAlertsWidget organizationId={organizationId} />

          {/* Grid de Widgets Principales */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            
            {/* Salud de Flota */}
            <FleetHealthWidget organizationId={organizationId} />

            {/* Predicciones IA */}
            <AIPredictionsWidget organizationId={organizationId} />

          </div>

          {/* ROI y Económico */}
          <ROIWidget organizationId={organizationId} />

          {/* Quick Actions Bar */}
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
            <h3 className="text-lg font-semibold text-gray-900 mb-4">
              Acciones Rápidas
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              <button className="flex items-center justify-center gap-2 px-4 py-3 bg-blue-50 hover:bg-blue-100 text-blue-700 rounded-lg font-medium transition-colors">
                <Bell size={20} />
                Ver Todas las Alertas
              </button>
              <button className="flex items-center justify-center gap-2 px-4 py-3 bg-green-50 hover:bg-green-100 text-green-700 rounded-lg font-medium transition-colors">
                <CheckCircle size={20} />
                Revisar Mantenimientos
              </button>
              <button className="flex items-center justify-center gap-2 px-4 py-3 bg-purple-50 hover:bg-purple-100 text-purple-700 rounded-lg font-medium transition-colors">
                <TrendingUp size={20} />
                Análisis Detallado
              </button>
              <button className="flex items-center justify-center gap-2 px-4 py-3 bg-gray-50 hover:bg-gray-100 text-gray-700 rounded-lg font-medium transition-colors">
                <DollarSign size={20} />
                Descargar Informe
              </button>
            </div>
          </div>

          {/* Footer Info */}
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
            <div className="flex items-center justify-between text-sm text-gray-600">
              <div className="flex items-center gap-6">
                <span>🚗 Sistema de Análisis Inteligente para Vehículos de Emergencia</span>
                <span>•</span>
                <span>Datos actualizados en tiempo real</span>
              </div>
              <button className="text-blue-600 hover:text-blue-700 font-medium">
                ¿Necesitas ayuda? →
              </button>
            </div>
          </div>

        </div>
      </div>
    </div>
  );
};

export default ExecutiveDashboard;
