import React, { useCallback, useEffect } from 'react';
import { COMMAND_CENTER_ENDPOINTS, createAuthHeaders } from '../../config/api';
import { useCommandCenterWS } from '../../hooks/useCommandCenterWS';
import { authService } from '../../services/auth';
import { useCommandCenterStore } from '../../store/commandCenterStore';
import type { FleetOverview } from '../../types/commandCenter';
import { logger } from '../../utils/logger';
import { FleetMap } from './FleetMap';
import { FleetOverviewCards } from './FleetOverviewCards';
import { VehicleListSidebar } from './VehicleListSidebar';
import useMediaQuery from '@mui/material/useMediaQuery';
import { useTheme } from '@mui/material/styles';

const CommandCenterPage: React.FC = () => {
    const theme = useTheme();
    const isMobile = useMediaQuery(theme.breakpoints.down('md'));
    
    // WebSocket lifecycle
    useCommandCenterWS();

    const positions = useCommandCenterStore((s) => s.positions);
    const fleetOverview = useCommandCenterStore((s) => s.fleetOverview);
    const connected = useCommandCenterStore((s) => s.connected);
    const selectedVehicleId = useCommandCenterStore((s) => s.selectedVehicleId);
    const selectVehicle = useCommandCenterStore((s) => s.selectVehicle);
    const setFleetOverview = useCommandCenterStore((s) => s.setFleetOverview);

    // Fetch fleet overview on mount (REST fallback / initial data)
    const fetchFleetOverview = useCallback(async () => {
        const token = authService.getToken();
        if (!token) return;
        try {
            const res = await fetch(COMMAND_CENTER_ENDPOINTS.FLEET, {
                headers: createAuthHeaders(token),
            });
            if (res.ok) {
                const json = (await res.json()) as { data?: FleetOverview };
                if (json.data) {
                    setFleetOverview(json.data);
                }
            }
        } catch (err) {
            logger.error('[CommandCenter] Failed to fetch fleet overview', { error: err });
        }
    }, [setFleetOverview]);

    useEffect(() => {
        fetchFleetOverview();
    }, [fetchFleetOverview]);

    return (
        <div className="flex h-[calc(100vh-64px)] flex-col overflow-hidden">
            {/* Header */}
            <header className="border-b bg-white px-6 py-3">
                <div className="flex items-center justify-between">
                    <div>
                        <h1 className="text-lg font-bold text-gray-800">
                            Centro de Mando
                        </h1>
                        <p className="text-xs text-gray-500">
                            Seguimiento en tiempo real de la flota
                        </p>
                    </div>
                    <div className="flex items-center gap-2">
                        <span
                            className={`inline-block h-2.5 w-2.5 rounded-full ${
                                connected ? 'bg-green-500' : 'bg-red-500'
                            }`}
                        />
                        <span className="text-xs text-gray-500">
                            {connected ? 'En vivo' : 'Desconectado'}
                        </span>
                    </div>
                </div>
            </header>

            {/* Overview cards */}
            <section className="border-b bg-gray-50 px-6 py-3">
                <FleetOverviewCards
                    overview={fleetOverview}
                    connected={connected}
                    vehicleCount={positions.size}
                />
            </section>

            {/* Map + sidebar */}
            <div className="flex flex-1 overflow-hidden">
                <div className="flex-1">
                    <FleetMap
                        positions={positions}
                        selectedVehicleId={selectedVehicleId}
                        onSelectVehicle={selectVehicle}
                    />
                </div>
                <VehicleListSidebar
                    positions={positions}
                    selectedVehicleId={selectedVehicleId}
                    onSelectVehicle={selectVehicle}
                />
            </div>
        </div>
    );
};

export default CommandCenterPage;
