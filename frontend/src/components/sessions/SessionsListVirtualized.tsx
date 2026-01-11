/**
 * Lista virtualizada de sesiones
 * Componente modularizado extraído de SessionsAndRoutesView
 * Usa react-window para performance con muchas sesiones
 */

import { Chip, Typography } from '@mui/material';
import React from 'react';
import { FixedSizeList } from 'react-window';
import { formatDuration } from '../../utils/formatters';

interface Session {
    id: string;
    vehicleId: string;
    vehicleName: string;
    startTime: string;
    endTime: string;
    dateKey: string;
    duration: string;
    durationSeconds: number;
    distance: number;
    status: 'completed' | 'active' | 'interrupted';
    avgSpeed: number;
    maxSpeed: number;
}

interface SessionsListVirtualizedProps {
    sessions: Session[];
    selectedSessionId: string;
    onSessionClick: (session: Session) => void;
    height?: number;
}

export const SessionsListVirtualized: React.FC<SessionsListVirtualizedProps> = ({
    sessions,
    selectedSessionId,
    onSessionClick,
    height = 600
}) => {
    if (sessions.length === 0) {
        return (
            <div className="text-center py-8 text-slate-500">
                <p className="font-semibold">No hay sesiones para mostrar</p>
                <p className="text-sm mt-2">Selecciona un vehículo y rango de fechas para ver sesiones</p>
            </div>
        );
    }

    const Row = ({ index, style }: { index: number; style: React.CSSProperties }) => {
        const session = sessions[index];
        const isSelected = selectedSessionId === session.id;

        return (
            <div style={{ ...style, padding: '0 8px 8px 0' }}>
                <div
                    className={`border rounded-lg p-4 cursor-pointer transition-all ${
                        isSelected
                            ? 'border-blue-500 bg-blue-50 shadow-md'
                            : 'border-slate-200 bg-white hover:shadow-md hover:border-blue-300'
                    }`}
                    style={{ height: '116px' }}
                    onClick={() => onSessionClick(session)}
                >
                    <div className="flex items-start justify-between mb-2">
                        <div className="flex-1">
                            <Typography variant="subtitle2" fontWeight="bold" className="text-slate-800">
                                {session.vehicleName}
                            </Typography>
                            <Typography variant="caption" color="text.secondary" className="text-xs">
                                {new Date(session.startTime).toLocaleString('es-ES', {
                                    day: '2-digit',
                                    month: '2-digit',
                                    year: 'numeric',
                                    hour: '2-digit',
                                    minute: '2-digit'
                                })}
                            </Typography>
                        </div>
                        <Chip
                            label={session.status === 'completed' ? 'Completada' : 'Activa'}
                            size="small"
                            color={session.status === 'completed' ? 'success' : 'warning'}
                            sx={{ fontSize: '0.65rem', height: '20px' }}
                        />
                    </div>

                    <div className="grid grid-cols-3 gap-2 text-xs">
                        <div>
                            <span className="text-slate-500">Duración:</span>
                            <div className="font-semibold text-slate-700">{session.duration}</div>
                        </div>
                        <div>
                            <span className="text-slate-500">Distancia:</span>
                            <div className="font-semibold text-slate-700">{session.distance.toFixed(1)} km</div>
                        </div>
                        <div>
                            <span className="text-slate-500">Velocidad media:</span>
                            <div className="font-semibold text-slate-700">{session.avgSpeed.toFixed(1)} km/h</div>
                        </div>
                    </div>
                </div>
            </div>
        );
    };

    return (
        <FixedSizeList
            height={height}
            itemCount={sessions.length}
            itemSize={124}
            width="100%"
        >
            {Row}
        </FixedSizeList>
    );
};
