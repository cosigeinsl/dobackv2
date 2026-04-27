import React from 'react';
import { Brain, TrendingUp, AlertTriangle, Wrench } from 'lucide-react';

interface AIPredictionsWidgetProps {
  organizationId: string;
}

const AIPredictionsWidget: React.FC<AIPredictionsWidgetProps> = ({ organizationId: _organizationId }) => {
  // Mock predictions - will be connected to AI service
  const predictions = [
    {
      id: '1',
      probability: 78,
      prediction: 'V-003 necesitará frenos',
      timeframe: 'próximos 12 días',
      type: 'maintenance'
    },
    {
      id: '2',
      probability: 65,
      prediction: 'Pico de emergencias domingo 18h',
      timeframe: 'este fin de semana',
      type: 'operational'
    },
    {
      id: '3',
      probability: 72,
      prediction: 'Ruta alternativa disponible',
      timeframe: 'ahora',
      type: 'optimization',
      detail: 'Ahorro estimado: 8 min promedio'
    }
  ];

  const getTypeIcon = (type: string) => {
    switch (type) {
      case 'maintenance':
        return <Wrench size={16} className="text-orange-600" />;
      case 'operational':
        return <AlertTriangle size={16} className="text-yellow-600" />;
      case 'optimization':
        return <TrendingUp size={16} className="text-green-600" />;
      default:
        return null;
    }
  };

  return (
    <div className="bg-white rounded-lg shadow-sm border border-gray-200">
      <div className="px-6 py-4 border-b border-gray-200">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-purple-100 rounded-lg flex items-center justify-center">
            <Brain className="text-purple-600" size={20} />
          </div>
          <div>
            <h3 className="text-lg font-semibold text-gray-900">Predicciones IA</h3>
            <p className="text-sm text-gray-500">Próximas 72 horas</p>
          </div>
        </div>
      </div>

      <div className="p-6 space-y-4">
        {predictions.map((pred) => (
          <div key={pred.id} className="flex items-start gap-4 p-4 bg-gray-50 rounded-lg hover:bg-gray-100 transition-colors">
            <div className="flex-shrink-0 mt-1">
              {getTypeIcon(pred.type)}
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 mb-1">
                <span className="font-medium text-gray-900">{pred.prediction}</span>
                <span className="px-2 py-0.5 bg-purple-100 text-purple-700 text-xs font-medium rounded">
                  {pred.probability}%
                </span>
              </div>
              <p className="text-sm text-gray-600">{pred.timeframe}</p>
              {pred.detail && (
                <p className="text-sm text-green-600 font-medium mt-1">{pred.detail}</p>
              )}
            </div>
          </div>
        ))}
      </div>

      <div className="px-6 py-3 bg-gray-50 border-t border-gray-200">
        <button className="text-sm font-medium text-purple-600 hover:text-purple-700">
          Ver análisis completo →
        </button>
      </div>
    </div>
  );
};

export default AIPredictionsWidget;
