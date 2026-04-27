/**
 * 📊 DailyTimelineContainer
 * 
 * Contenedor para el timeline operativo diario.
 * Maneja la carga y visualización del timeline para un día específico.
 * 
 * Responsabilidades:
 * - Cargar datos de timeline desde el backend
 * - Mostrar OperationalTimelinePlayer
 * - Manejar estados de carga/error
 * - Integrar narrativas y panel de resumen diario
 * 
 * @version 1.0
 * @date 2026-01-09
 */

import { MapIcon } from '@heroicons/react/24/outline';
import FilterList from '@mui/icons-material/FilterList';
import Box from '@mui/material/Box';
import CircularProgress from '@mui/material/CircularProgress';
import FormControl from '@mui/material/FormControl';
import InputLabel from '@mui/material/InputLabel';
import MenuItem from '@mui/material/MenuItem';
import Select from '@mui/material/Select';
import Typography from '@mui/material/Typography';
import React, { useMemo, useRef, useState } from 'react';
import type { Vehicle } from '../../hooks/useVehicles';
import { useSessionsTimeline, type MinSeverityFilter } from '../../hooks/useUnifiedDataLoader';
import { logger } from '../../utils/logger';
import {
    OperationalTimelinePlayer,
    OperationalTimelinePlayerRef,
    type OperationalTimelinePlayerProps
} from '../debug/OperationalTimelinePlayer';
import { DailySummaryPanel } from './DailySummaryPanel';
import type { DailySummary } from './sessionsAndRoutesTypes';

/** Payload devuelto por useSessionsTimeline (backend envía timeline, segments, etc. en la raíz) */
interface TimelinePayload {
    timeline?: unknown[];
    siSeries?: unknown[];
    segments?: unknown[];
    maxGapMsUsed?: number;
    stabilityEvents?: unknown[];
    speedViolations?: unknown[];
    geofenceEvents?: unknown[];
    geofences?: unknown[];
    ruta?: {
        puntos?: unknown[];
        eventosEstabilidad?: unknown[];
        eventosVelocidad?: unknown[];
        eventosGeocerca?: unknown[];
        geocercas?: unknown[];
        bounds?: { north: number; south: number; east: number; west: number };
    };
}

interface DailyTimelineContainerProps {
    selectedVehicleId: string;
    selectedDay: string;
    currentDailySummary?: DailySummary | null;
    vehicles: Vehicle[];
    onSessionSelect?: (sessionId: string) => void;
    selectedSessionId?: string;
}

export const DailyTimelineContainer: React.FC<DailyTimelineContainerProps> = ({
    selectedVehicleId,
    selectedDay,
    currentDailySummary,
    vehicles,
    onSessionSelect: _onSessionSelect,
    selectedSessionId: _selectedSessionId
}) => {
    const timelinePlayerRef = useRef<OperationalTimelinePlayerRef>(null);
    const [minSeverity, setMinSeverity] = useState<MinSeverityFilter>('leve');

    // ✅ Calcular sessionIds para el timeline
    const timelineSessionIds = useMemo(() => {
        if (!currentDailySummary || !currentDailySummary.sessionIds) {
            return [];
        }
        return currentDailySummary.sessionIds;
    }, [currentDailySummary]);

    // ✅ Cargar timeline
    const {
        data: timelineDataRaw,
        isLoading: loadingTimeline,
        error: timelineError
    } = useSessionsTimeline({
        sessionIds: timelineSessionIds,
        enabled: timelineSessionIds.length > 0,
        minSeverity
    });
    const timelineData = timelineDataRaw as TimelinePayload | null | undefined;

    // ✅ Log de debug
    useMemo(() => {
        if (timelineData) {
            logger.info('✅ Timeline data received in DailyTimelineContainer', {
                hasTimeline: !!timelineData.timeline,
                timelineLength: timelineData.timeline?.length || 0,
                hasSiSeries: !!timelineData.siSeries,
                siSeriesLength: timelineData.siSeries?.length || 0,
                hasSegments: !!timelineData.segments,
                segmentsCount: timelineData.segments?.length || 0
            });
        }
    }, [timelineData]);

    // ✅ Renderizar estados
    if (!selectedVehicleId || !selectedDay) {
        return (
            <Box sx={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: 1,
                p: 2,
                bgcolor: 'background.paper',
                borderRadius: 2
            }}>
                <MapIcon className="h-12 w-12 text-slate-400" />
                <Typography variant="h6" color="text.secondary">
                    Selecciona un vehículo y fecha
                </Typography>
                <Typography variant="body2" color="text.secondary">
                    Usa los filtros superiores para elegir qué día visualizar
                </Typography>
            </Box>
        );
    }

    if (loadingTimeline || (timelineSessionIds.length === 0 && !currentDailySummary)) {
        return (
            <div className="flex items-center justify-center p-2">
                <div className="flex items-center gap-1">
                    <CircularProgress size={24} />
                    <span className="text-slate-600">
                        {!currentDailySummary ? 'Cargando resúmenes diarios...' : 'Cargando timeline operativo...'}
                    </span>
                </div>
            </div>
        );
    }

    if (timelineSessionIds.length === 0 && currentDailySummary) {
        // ✅ NUEVO: Mensaje cuando hay dailySummaries pero ninguno para el vehículo/día seleccionado
        const vehicleName = currentDailySummary?.vehicleName ||
            vehicles.find((v) => v.id === selectedVehicleId)?.name ||
            'seleccionado';

        const displayDate = new Date(selectedDay).toLocaleDateString('es-ES', {
            day: '2-digit',
            month: '2-digit',
            year: 'numeric'
        });

        return (
            <Box sx={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: 2,
                p: 4,
                bgcolor: '#fff3cd',
                borderRadius: 2,
                border: '1px solid #ffc107',
                m: 2
            }}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                    <svg
                        xmlns="http://www.w3.org/2000/svg"
                        width="24"
                        height="24"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="#ff9800"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                    >
                        <circle cx="12" cy="12" r="10"></circle>
                        <line x1="12" y1="8" x2="12" y2="12"></line>
                        <line x1="12" y1="16" x2="12.01" y2="16"></line>
                    </svg>
                    <Typography variant="h6" color="text.primary" fontWeight={600}>
                        Sin datos para esta selección
                    </Typography>
                </Box>
                <Typography variant="body1" color="text.secondary" textAlign="center">
                    No hay sesiones disponibles para el vehículo <strong>{vehicleName}</strong> en la fecha <strong>{displayDate}</strong>.
                </Typography>
                <Typography variant="body2" color="text.secondary" textAlign="center">
                    Prueba seleccionando otro vehículo o fecha con el buscador de los filtros superiores.
                </Typography>
            </Box>
        );
    }

    if (timelineError) {
        return (
            <Box sx={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: 2,
                p: 4,
                bgcolor: '#fee',
                borderRadius: 2,
                border: '1px solid #fcc',
                m: 2
            }}>
                <Typography variant="h6" color="error">
                    Error cargando timeline
                </Typography>
                <Typography variant="body2" color="text.secondary">
                    {String(timelineError)}
                </Typography>
            </Box>
        );
    }

    if (!timelineData) {
        return (
            <Box sx={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: 2,
                p: 4
            }}>
                <CircularProgress />
                <Typography variant="body2" color="text.secondary">
                    Preparando timeline...
                </Typography>
            </Box>
        );
    }

    // ✅ Renderizar timeline operativo
    return (
        <>
            <div className="flex items-center justify-between gap-2" style={{ backgroundColor: '#1e3a8a', padding: '4px 8px', borderRadius: '2px', marginBottom: '2px' }}>
                <div className="flex items-center gap-1">
                    <MapIcon className="h-3 w-3 text-white" />
                    <h3 className="text-xs font-semibold text-white" style={{ margin: 0, fontSize: '0.65rem' }}>
                        {currentDailySummary?.vehicleName || ''} · {currentDailySummary?.displayDate || selectedDay || 'Selecciona un día'}
                    </h3>
                </div>
                <FormControl size="small" sx={{ minWidth: 140 }}>
                    <InputLabel id="min-severity-label" sx={{ color: 'rgba(255,255,255,0.9)', '&.Mui-focused': { color: 'white' } }}>
                        <FilterList sx={{ fontSize: 14, mr: 0.5, verticalAlign: 'middle' }} /> Eventos
                    </InputLabel>
                    <Select
                        labelId="min-severity-label"
                        value={minSeverity}
                        label="Eventos"
                        onChange={(e) => setMinSeverity(e.target.value as MinSeverityFilter)}
                        sx={{
                            color: 'white',
                            '.MuiOutlinedInput-notchedOutline': { borderColor: 'rgba(255,255,255,0.5)' },
                            '&:hover .MuiOutlinedInput-notchedOutline': { borderColor: 'rgba(255,255,255,0.8)' }
                        }}
                    >
                        <MenuItem value="moderada">Solo importantes</MenuItem>
                        <MenuItem value="grave">Solo graves</MenuItem>
                        <MenuItem value="leve">Incl. leves</MenuItem>
                        <MenuItem value="all">Todos</MenuItem>
                    </Select>
                </FormControl>
            </div>

            <Box data-timeline-player>
                <OperationalTimelinePlayer
                    ref={timelinePlayerRef}
                    key={`timeline-${selectedVehicleId}-${selectedDay}`}
                    timeline={(timelineData.timeline || []) as OperationalTimelinePlayerProps['timeline']}
                    siSeries={(timelineData.siSeries || []) as OperationalTimelinePlayerProps['siSeries']}
                    maxGapMsUsed={timelineData.maxGapMsUsed}
                    officialMetrics={currentDailySummary ? {
                        totalDistanceKm: currentDailySummary.totalDistanceKm,
                        totalDurationSeconds: currentDailySummary.totalDurationSeconds,
                        avgSpeed: currentDailySummary.avgSpeed,
                        maxSpeed: currentDailySummary.maxSpeed
                    } : undefined}
                    segments={(timelineData.segments || []) as OperationalTimelinePlayerProps['segments']}
                    stabilityEvents={(timelineData.stabilityEvents || []) as OperationalTimelinePlayerProps['stabilityEvents']}
                    speedViolations={(timelineData.speedViolations || []) as OperationalTimelinePlayerProps['speedViolations']}
                    geofenceEvents={(timelineData.geofenceEvents || []) as OperationalTimelinePlayerProps['geofenceEvents']}
                    geofences={(timelineData.geofences || []) as OperationalTimelinePlayerProps['geofences']}
                    ruta={{
                        puntos: (timelineData.ruta?.puntos || []) as OperationalTimelinePlayerProps['ruta']['puntos'],
                        eventosEstabilidad: (timelineData.ruta?.eventosEstabilidad || []) as NonNullable<OperationalTimelinePlayerProps['ruta']['eventosEstabilidad']>,
                        eventosVelocidad: (timelineData.ruta?.eventosVelocidad || []) as NonNullable<OperationalTimelinePlayerProps['ruta']['eventosVelocidad']>,
                        eventosGeocerca: (timelineData.ruta?.eventosGeocerca || []) as NonNullable<OperationalTimelinePlayerProps['ruta']['eventosGeocerca']>,
                        geocercas: (timelineData.ruta?.geocercas || timelineData.geofences || []) as NonNullable<OperationalTimelinePlayerProps['ruta']['geocercas']>,
                        bounds: timelineData.ruta?.bounds || { north: 0, south: 0, east: 0, west: 0 }
                    }}
                />
            </Box>

            {/* ✅ Panel de resumen diario (si existe) */}
            {currentDailySummary && (
                <Box sx={{ mt: 0.5 }}>
                    <DailySummaryPanel summary={currentDailySummary} />
                </Box>
            )}

            {/* ✅ Narrativas: no aquí (van en el acordeón "Reporte Narrativo del Día" después de las gráficas en SessionsAndRoutesView) */}
        </>
    );
};
