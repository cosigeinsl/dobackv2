import React, { useMemo, useState } from 'react';
import type { VehiclePosition, VehicleStatus } from '../../types/commandCenter';

interface VehicleListSidebarProps {
    positions: Map<string, VehiclePosition>;
    selectedVehicleId: string | null;
    onSelectVehicle: (vehicleId: string | null) => void;
}

const STATUS_CONFIG: Record<VehicleStatus, { label: string; dot: string }> = {
    moving: { label: 'En movimiento', dot: 'bg-green-500' },
    idle: { label: 'Ralenti', dot: 'bg-yellow-500' },
    stopped: { label: 'Detenido', dot: 'bg-gray-400' },
    alert: { label: 'Alerta', dot: 'bg-red-500' },
    offline: { label: 'Sin conexion', dot: 'bg-gray-300' },
};

export const VehicleListSidebar: React.FC<VehicleListSidebarProps> = ({
    positions,
    selectedVehicleId,
    onSelectVehicle,
}) => {
    const [filter, setFilter] = useState('');

    const vehicles = useMemo(() => {
        const list = Array.from(positions.values());
        if (!filter) return list;
        const lower = filter.toLowerCase();
        return list.filter(
            (v) =>
                (v.vehicleName ?? v.vehicleId).toLowerCase().includes(lower) ||
                v.vehicleId.toLowerCase().includes(lower),
        );
    }, [positions, filter]);

    return (
        <aside className="flex h-full w-80 flex-col border-l bg-white">
            {/* Header */}
            <div className="border-b px-4 py-3">
                <h2 className="text-sm font-semibold text-gray-700">
                    Vehiculos ({positions.size})
                </h2>
                <input
                    type="text"
                    placeholder="Buscar vehiculo..."
                    value={filter}
                    onChange={(e) => setFilter(e.target.value)}
                    className="mt-2 w-full rounded-md border border-gray-300 px-3 py-1.5 text-sm outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                />
            </div>

            {/* List */}
            <ul className="flex-1 overflow-y-auto">
                {vehicles.length === 0 && (
                    <li className="px-4 py-8 text-center text-sm text-gray-400">
                        {positions.size === 0
                            ? 'Esperando datos...'
                            : 'Sin resultados'}
                    </li>
                )}
                {vehicles.map((v) => {
                    const cfg = STATUS_CONFIG[v.status] ?? STATUS_CONFIG.offline;
                    const isSelected = v.vehicleId === selectedVehicleId;
                    return (
                        <li key={v.vehicleId}>
                            <button
                                type="button"
                                onClick={() =>
                                    onSelectVehicle(isSelected ? null : v.vehicleId)
                                }
                                className={`flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-gray-50 ${
                                    isSelected ? 'bg-blue-50' : ''
                                }`}
                            >
                                <span
                                    className={`h-2.5 w-2.5 shrink-0 rounded-full ${cfg.dot}`}
                                />
                                <div className="min-w-0 flex-1">
                                    <p className="truncate text-sm font-medium text-gray-800">
                                        {v.vehicleName ?? v.vehicleId}
                                    </p>
                                    <p className="text-xs text-gray-500">
                                        {cfg.label} &middot;{' '}
                                        {v.speed.toFixed(0)} km/h
                                    </p>
                                </div>
                            </button>
                        </li>
                    );
                })}
            </ul>
        </aside>
    );
};
