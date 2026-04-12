import React from 'react';
import { Brain } from 'lucide-react';

interface AIPredictionsWidgetProps {
  organizationId: string;
}

const AIPredictionsWidget: React.FC<AIPredictionsWidgetProps> = ({ organizationId: _organizationId }) => {
  return (
    <div className="bg-white rounded-lg shadow-sm border border-gray-200">
      <div className="px-6 py-4 border-b border-gray-200">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-purple-100 rounded-lg flex items-center justify-center">
            <Brain className="text-purple-600" size={20} />
          </div>
          <div>
            <h3 className="text-lg font-semibold text-gray-900">Predicciones IA</h3>
            <p className="text-sm text-gray-500">FleetMind RAG</p>
          </div>
        </div>
      </div>

      <div className="p-6 text-center text-gray-500">
        <Brain size={40} className="mx-auto mb-3 text-gray-300" />
        <p className="text-sm font-medium">FleetMind no está activo</p>
        <p className="text-xs mt-1">Configura <code className="bg-gray-100 px-1 rounded">ENABLE_FLEETMIND=true</code> y <code className="bg-gray-100 px-1 rounded">OPENAI_API_KEY</code> en el servidor para activar predicciones IA.</p>
      </div>

      <div className="px-6 py-3 bg-gray-50 border-t border-gray-200">
        <a href="/ai" className="text-sm font-medium text-purple-600 hover:text-purple-700">
          Ir a FleetMind Chat →
        </a>
      </div>
    </div>
  );
};

export default AIPredictionsWidget;
