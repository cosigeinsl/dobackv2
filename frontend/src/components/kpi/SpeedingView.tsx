import { useEffect, useState } from 'react';
import { toast } from 'react-hot-toast';
import { KpiMapQueryParams, SpeedingEvent, getSpeedingEvents } from '../../api/kpi';

export function SpeedingView() {
    const [events, setEvents] = useState<SpeedingEvent[]>([]);
    const [preset, setPreset] = useState<KpiMapQueryParams['timePreset']>('week');

    useEffect(() => {
        getSpeedingEvents({ timePreset: preset })
            .then(setEvents)
            .catch((error) => toast.error(error instanceof Error ? error.message : 'Error cargando excesos de velocidad'));
    }, [preset]);

    return (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
            <div className="flex flex-wrap gap-2 border-b border-slate-100 bg-slate-50 px-3 py-2">
                <span className="self-center text-xs text-slate-500">Período:</span>
                {(['day', 'week', 'month'] as const).map((p) => (
                    <button
                        key={p}
                        type="button"
                        onClick={() => setPreset(p)}
                        className={`rounded-md px-2 py-1 text-xs font-medium ${
                            preset === p ? 'bg-blue-600 text-white' : 'bg-white text-slate-600 ring-1 ring-slate-200'
                        }`}
                    >
                        {p === 'day' ? '24 h' : p === 'week' ? '7 días' : '30 días'}
                    </button>
                ))}
            </div>
            {!events.length ? (
                <p className="p-4 text-sm text-slate-600">No hay excesos de velocidad en el período seleccionado.</p>
            ) : null}
            {events.length ? (
            <table className="w-full table-fixed border-collapse text-sm">
                <thead className="bg-slate-100 text-left uppercase tracking-wide text-slate-500">
                    <tr>
                        <th className="px-4 py-3">Vehículo</th>
                        <th className="px-4 py-3">Velocidad</th>
                        <th className="px-4 py-3">Límite</th>
                        <th className="px-4 py-3">Fecha</th>
                    </tr>
                </thead>
                <tbody>
                    {events.map((event) => (
                        <tr key={event.id} className="border-t border-slate-100">
                            <td className="px-4 py-2">{event.vehicle || event.vehicleId}</td>
                            <td className="px-4 py-2 font-medium text-red-500">{event.speed} km/h</td>
                            <td className="px-4 py-2">{event.limit} km/h</td>
                            <td className="px-4 py-2">{new Date(event.occurredAt).toLocaleString('es-ES')}</td>
                        </tr>
                    ))}
                </tbody>
            </table>
            ) : null}
        </div>
    );
}


