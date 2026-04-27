import React from 'react';
import type { FleetOverview } from '../../types/commandCenter';

interface FleetOverviewCardsProps {
    overview: FleetOverview | null;
    connected: boolean;
    vehicleCount: number;
}

interface StatCardProps {
    label: string;
    value: number | string;
    color: string;
    icon: string;
}

const StatCard: React.FC<StatCardProps> = ({ label, value, color, icon }) => (
    <div className={`rounded-xl border bg-white p-4 shadow-sm ${color}`}>
        <div className="flex items-center justify-between">
            <div>
                <p className="text-sm font-medium text-gray-500">{label}</p>
                <p className="mt-1 text-2xl font-bold">{value}</p>
            </div>
            <span className="text-3xl">{icon}</span>
        </div>
    </div>
);

export const FleetOverviewCards: React.FC<FleetOverviewCardsProps> = ({
    overview,
    connected,
    vehicleCount,
}) => {
    const totalAlerts = overview
        ? overview.alertCount.critical +
          overview.alertCount.high +
          overview.alertCount.medium +
          overview.alertCount.low
        : 0;

    return (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
            <StatCard
                label="Total Vehiculos"
                value={overview?.totalVehicles ?? vehicleCount}
                color="border-l-4 border-l-blue-500"
                icon="🚛"
            />
            <StatCard
                label="Activos"
                value={overview?.activeVehicles ?? vehicleCount}
                color="border-l-4 border-l-emerald-500"
                icon="📡"
            />
            <StatCard
                label="En movimiento"
                value={overview?.movingVehicles ?? 0}
                color="border-l-4 border-l-green-500"
                icon="🟢"
            />
            <StatCard
                label="Ralenti"
                value={overview?.idleVehicles ?? 0}
                color="border-l-4 border-l-yellow-500"
                icon="🟡"
            />
            <StatCard
                label="Alertas"
                value={totalAlerts}
                color={totalAlerts > 0 ? 'border-l-4 border-l-red-500' : 'border-l-4 border-l-gray-300'}
                icon="⚠️"
            />
            {!connected && (
                <div className="col-span-full rounded-lg bg-red-50 p-2 text-center text-sm text-red-600">
                    Sin conexion en tiempo real — reconectando...
                </div>
            )}
        </div>
    );
};
