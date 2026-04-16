import { useState, useEffect, useCallback } from 'react';
import { deliverablesApi } from '@/api/deliverables';
import { logger } from '@/utils/logger';

interface Vehicle {
  id: string;
  name: string;
  licensePlate: string;
  identifier: string;
  active: boolean;
}

interface DailyReview {
  id: string;
  reviewDate: string;
  fileUploaded: 'OK' | 'REVISAR' | 'ERROR';
  fileSizeStatus: 'OK' | 'REVISAR' | 'ERROR';
  stabilityStatus: 'OK' | 'REVISAR' | 'ERROR';
  eventsStatus: 'OK' | 'REVISAR' | 'ERROR';
  gpsStatus: 'OK' | 'REVISAR' | 'ERROR';
  rotativeStatus: 'OK' | 'REVISAR' | 'ERROR';
  canStatus: 'OK' | 'REVISAR' | 'ERROR';
  overallStatus: 'OK' | 'REVISAR' | 'ERROR';
  incidentsText: string | null;
  actionsText: string | null;
  reviewedAt: string | null;
  DeliverableVehicle: Vehicle;
}

interface DashboardData {
  totalVehicles: number;
  okCount: number;
  revisarCount: number;
  errorCount: number;
  pendingCount: number;
  openIncidents: number;
  isDeadlinePassed: boolean;
  deadlineTime: string;
  vehicles: (Vehicle & { review: DailyReview | null })[];
}

interface Incident {
  id: string;
  vehicleId: string;
  date: string;
  severity: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  description: string;
  action: string | null;
  status: 'OPEN' | 'IN_PROGRESS' | 'CLOSED';
  DeliverableVehicle: Vehicle;
}

const statusColors = {
  OK: 'bg-green-100 text-green-800',
  REVISAR: 'bg-yellow-100 text-yellow-800',
  ERROR: 'bg-red-100 text-red-800',
};

const severityColors = {
  LOW: 'bg-gray-100 text-gray-800',
  MEDIUM: 'bg-blue-100 text-blue-800',
  HIGH: 'bg-orange-100 text-orange-800',
  CRITICAL: 'bg-red-100 text-red-800',
};

export default function DeliverablesDashboard() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedVehicle, setSelectedVehicle] = useState<string | null>(null);
  const [reviewDate, setReviewDate] = useState(new Date().toISOString().split('T')[0]);
  const [showIncidents, setShowIncidents] = useState(false);
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [saving, setSaving] = useState(false);

  const fetchDashboard = useCallback(async () => {
    setLoading(true);
    try {
      const res = await deliverablesApi.getDashboard(reviewDate);
      if (res.data.success) {
        setData(res.data.data);
      }
    } catch (err) {
      logger.error('Error fetching dashboard', err);
    } finally {
      setLoading(false);
    }
  }, [reviewDate]);

  const fetchIncidents = async () => {
    try {
      const res = await deliverablesApi.getIncidents({ status: 'OPEN' });
      if (res.data.success) {
        setIncidents(res.data.data);
      }
    } catch (err) {
      logger.error('Error fetching incidents', err);
    }
  };

  useEffect(() => {
    fetchDashboard();
    fetchIncidents();
  }, [fetchDashboard]);

  const handleReviewSave = async (vehicleId: string, review: Partial<DailyReview>) => {
    setSaving(true);
    try {
      await deliverablesApi.createReview({
        vehicleId,
        reviewDate,
        fileUploaded: review.fileUploaded,
        fileSizeStatus: review.fileSizeStatus,
        stabilityStatus: review.stabilityStatus,
        eventsStatus: review.eventsStatus,
        gpsStatus: review.gpsStatus,
        rotativeStatus: review.rotativeStatus,
        canStatus: review.canStatus,
        incidentsText: review.incidentsText,
        actionsText: review.actionsText,
      });
      fetchDashboard();
      setSelectedVehicle(null);
    } catch (err) {
      logger.error('Error saving review', err);
    } finally {
      setSaving(false);
    }
  };

  const getOverallStatus = (review: Partial<DailyReview>): 'OK' | 'REVISAR' | 'ERROR' => {
    const statuses = [review.fileUploaded, review.fileSizeStatus, review.stabilityStatus, review.eventsStatus, review.gpsStatus, review.rotativeStatus, review.canStatus];
    if (statuses.every(s => s === 'OK')) return 'OK';
    if (statuses.some(s => s === 'ERROR')) return 'ERROR';
    return 'REVISAR';
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  return (
    <div className="p-6 max-w-7xl mx-auto">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Control de Entregables</h1>
          <p className="text-sm text-gray-500 mt-1">
            Revisión diaria de vehículos - Límite: {data?.deadlineTime || '13:00'}
            {data?.isDeadlinePassed && (
              <span className="ml-2 px-2 py-1 bg-red-100 text-red-800 rounded text-xs font-medium">
                ⚠️ fuera de plazo
              </span>
            )}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <input
            type="date"
            value={reviewDate}
            onChange={(e) => setReviewDate(e.target.value)}
            className="px-3 py-2 border border-gray-300 rounded-lg"
          />
          <button
            onClick={() => setShowIncidents(!showIncidents)}
            className="px-4 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200"
          >
            Incidencias ({incidents.length})
          </button>
        </div>
      </div>

      <div className="grid grid-cols-6 gap-4 mb-6">
        <div className="bg-white p-4 rounded-lg shadow border">
          <div className="text-2xl font-bold">{data?.totalVehicles || 0}</div>
          <div className="text-sm text-gray-500">Total</div>
        </div>
        <div className="bg-white p-4 rounded-lg shadow border border-green-200">
          <div className="text-2xl font-bold text-green-600">{data?.okCount || 0}</div>
          <div className="text-sm text-gray-500">OK</div>
        </div>
        <div className="bg-white p-4 rounded-lg shadow border border-yellow-200">
          <div className="text-2xl font-bold text-yellow-600">{data?.revisarCount || 0}</div>
          <div className="text-sm text-gray-500">Revisar</div>
        </div>
        <div className="bg-white p-4 rounded-lg shadow border border-red-200">
          <div className="text-2xl font-bold text-red-600">{data?.errorCount || 0}</div>
          <div className="text-sm text-gray-500">Error</div>
        </div>
        <div className="bg-white p-4 rounded-lg shadow border">
          <div className="text-2xl font-bold text-gray-600">{data?.pendingCount || 0}</div>
          <div className="text-sm text-gray-500">Pendientes</div>
        </div>
        <div className="bg-white p-4 rounded-lg shadow border">
          <div className="text-2xl font-bold text-orange-600">{data?.openIncidents || 0}</div>
          <div className="text-sm text-gray-500">Incidencias abiertas</div>
        </div>
      </div>

      {showIncidents && (
        <div className="mb-6 bg-white rounded-lg shadow border p-4">
          <h2 className="text-lg font-semibold mb-4">Incidencias Abiertas</h2>
          {incidents.length === 0 ? (
            <p className="text-gray-500">No hay incidencias abiertas</p>
          ) : (
            <div className="space-y-2">
              {incidents.map((inc) => (
                <div key={inc.id} className="flex items-center justify-between p-3 bg-gray-50 rounded">
                  <div>
                    <span className="font-medium">{inc.DeliverableVehicle.name}</span>
                    <span className={`ml-2 px-2 py-0.5 rounded text-xs ${severityColors[inc.severity]}`}>
                      {inc.severity}
                    </span>
                    <p className="text-sm text-gray-600 mt-1">{inc.description}</p>
                  </div>
                  <span className={`px-2 py-1 rounded text-xs ${inc.status === 'OPEN' ? 'bg-red-100 text-red-800' : 'bg-blue-100 text-blue-800'}`}>
                    {inc.status}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <div className="bg-white rounded-lg shadow border overflow-hidden">
        <table className="min-w-full divide-y divide-gray-200">
          <thead className="bg-gray-50">
            <tr>
              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Vehículo</th>
              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Estado</th>
              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Archivo</th>
              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Tamaño</th>
              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Estabilidad</th>
              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Eventos</th>
              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">GPS</th>
              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Rotativo</th>
              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">CAN</th>
              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Acciones</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-200">
            {data?.vehicles.map((vehicle) => (
              <VehicleRow
                key={vehicle.id}
                vehicle={vehicle}
                selected={selectedVehicle === vehicle.id}
                onSelect={() => setSelectedVehicle(selectedVehicle === vehicle.id ? null : vehicle.id)}
                onSave={(review) => handleReviewSave(vehicle.id, review)}
                saving={saving && selectedVehicle === vehicle.id}
              />
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function VehicleRow({
  vehicle,
  selected,
  onSelect,
  onSave,
  saving,
}: {
  vehicle: Vehicle & { review: DailyReview | null };
  selected: boolean;
  onSelect: () => void;
  onSave: (review: Partial<DailyReview>) => void;
  saving: boolean;
}) {
  const [review, setReview] = useState<Partial<DailyReview>>({
    fileUploaded: vehicle.review?.fileUploaded || 'REVISAR',
    fileSizeStatus: vehicle.review?.fileSizeStatus || 'REVISAR',
    stabilityStatus: vehicle.review?.stabilityStatus || 'REVISAR',
    eventsStatus: vehicle.review?.eventsStatus || 'REVISAR',
    gpsStatus: vehicle.review?.gpsStatus || 'REVISAR',
    rotativeStatus: vehicle.review?.rotativeStatus || 'REVISAR',
    canStatus: vehicle.review?.canStatus || 'REVISAR',
    incidentsText: vehicle.review?.incidentsText || '',
    actionsText: vehicle.review?.actionsText || '',
  });

  const getOverallStatus = (r: Partial<DailyReview>): 'OK' | 'REVISAR' | 'ERROR' => {
    const statuses = [r.fileUploaded, r.fileSizeStatus, r.stabilityStatus, r.eventsStatus, r.gpsStatus, r.rotativeStatus, r.canStatus];
    if (statuses.every(s => s === 'OK')) return 'OK';
    if (statuses.some(s => s === 'ERROR')) return 'ERROR';
    return 'REVISAR';
  };

  const handleStatusChange = (field: keyof typeof review, value: 'OK' | 'REVISAR' | 'ERROR') => {
    const newReview = { ...review, [field]: value };
    setReview(newReview);
    onSave(newReview);
  };

  return (
    <>
      <tr
        onClick={onSelect}
        className={`cursor-pointer hover:bg-gray-50 ${vehicle.review ? '' : 'bg-yellow-50'}`}
      >
        <td className="px-4 py-3">
          <div className="font-medium text-gray-900">{vehicle.name}</div>
          <div className="text-sm text-gray-500">{vehicle.licensePlate}</div>
        </td>
        <td className="px-4 py-3">
          <span className={`px-2 py-1 rounded text-xs font-medium ${statusColors[vehicle.review?.overallStatus || 'REVISAR']}`}>
            {vehicle.review?.overallStatus || 'PENDIENTE'}
          </span>
        </td>
        {(['fileUploaded', 'fileSizeStatus', 'stabilityStatus', 'eventsStatus', 'gpsStatus', 'rotativeStatus', 'canStatus'] as const).map((field) => (
          <td key={field} className="px-2 py-3">
            <select
              value={review[field]}
              onChange={(e) => handleStatusChange(field, e.target.value as 'OK' | 'REVISAR' | 'ERROR')}
              onClick={(e) => e.stopPropagation()}
              className={`text-xs rounded border-0 cursor-pointer ${statusColors[review[field] || 'REVISAR']}`}
            >
              <option value="OK">OK</option>
              <option value="REVISAR">Revisar</option>
              <option value="ERROR">Error</option>
            </select>
          </td>
        ))}
        <td className="px-4 py-3">
          {vehicle.review?.reviewedAt && (
            <span className="text-xs text-gray-500">
              {new Date(vehicle.review.reviewedAt).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })}
            </span>
          )}
        </td>
      </tr>
      {selected && (
        <tr className="bg-gray-50">
          <td colSpan={10} className="px-4 py-4">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Incidencias</label>
                <textarea
                  value={review.incidentsText}
                  onChange={(e) => setReview({ ...review, incidentsText: e.target.value })}
                  onBlur={() => onSave(review)}
                  placeholder="Incidencias detectadas..."
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
                  rows={2}
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Acciones</label>
                <textarea
                  value={review.actionsText}
                  onChange={(e) => setReview({ ...review, actionsText: e.target.value })}
                  onBlur={() => onSave(review)}
                  placeholder="Acciones realizadas o propuestas..."
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
                  rows={2}
                />
              </div>
            </div>
          </td>
        </tr>
      )}
    </>
  );
}
