/**
 * 📊 DualTimelineViewer - Visor dual/comparativo de timelines
 * 
 * Permite visualizar:
 * - Modo single: Un solo timeline (comportamiento normal)
 * - Modo dual: Dos timelines lado a lado sincronizados
 * - Modo overlay: Un mapa con dos rutas superpuestas
 * 
 * Reutiliza los componentes existentes:
 * - OperationalTimelinePlayer
 * - RouteMap
 * - StabilometreHUD
 * 
 * @version 1.0
 * @date 2026-01-12
 */

import React, { useRef, useMemo, useState, useCallback } from 'react';
import {
    Box,
    Typography,
    CircularProgress,
    Alert,
    Paper,
    IconButton,
    Tooltip,
    Chip,
    Button,
    Dialog,
    DialogTitle,
    DialogContent,
    DialogActions,
    List,
    ListItem,
    ListItemButton,
    ListItemText,
    ListItemIcon
} from '@mui/material';
import {
    PlayArrow as PlayIcon,
    Pause as PauseIcon,
    Sync as SyncIcon,
    SyncDisabled as SyncDisabledIcon,
    DirectionsCar as VehicleIcon,
    Close as CloseIcon,
    Map as MapIcon
} from '@mui/icons-material';
import { useSessionsTimeline, useSessionsData } from '../../hooks/useUnifiedDataLoader';
import { useNarratives } from '../../hooks/useNarratives';
import { logger } from '../../utils/logger';
import { OperationalTimelinePlayer, OperationalTimelinePlayerRef } from '../debug/OperationalTimelinePlayer';
import { NarrativeViewer } from '../debug/NarrativeViewer';
import { ComparisonOverlay } from './ComparisonOverlay';

interface DualTimelineViewerProps {
    mode: 'single' | 'dual' | 'overlay';
    primaryVehicleId: string;
    primaryDate: string;
    comparisonSessionId: string | null;
    onComparisonSelect: (sessionId: string | null) => void;
}

export const DualTimelineViewer: React.FC<DualTimelineViewerProps> = ({
    mode,
    primaryVehicleId,
    primaryDate,
    comparisonSessionId,
    onComparisonSelect
}) => {
    const primaryTimelineRef = useRef<OperationalTimelinePlayerRef>(null);
    const comparisonTimelineRef = useRef<OperationalTimelinePlayerRef>(null);

    const [syncPlayback, setSyncPlayback] = useState(true);
    const [sessionSelectorOpen, setSessionSelectorOpen] = useState(false);

    // Obtener datos de sesiones para el selector
    const { data: sessionsDataRaw, isLoading: sessionsLoading } = useSessionsData({
        page: 1,
        limit: 50,
        enabled: true
    });

    // Asegurar que sessionsData sea siempre un array
    const sessionsData = useMemo(() => {
        if (Array.isArray(sessionsDataRaw)) return sessionsDataRaw;
        if (sessionsDataRaw && Array.isArray((sessionsDataRaw as any).sessions)) {
            return (sessionsDataRaw as any).sessions;
        }
        return [];
    }, [sessionsDataRaw]);

    // Calcular sessionIds del día seleccionado (principal)
    const primarySessionIds = useMemo(() => {
        if (!primaryVehicleId || !primaryDate) return [];
        // Filtrar sesiones que coincidan con vehículo y fecha
        const matchingSessions = sessionsData.filter((s: any) => {
            const sessionDate = s.startTime ? new Date(s.startTime).toISOString().split('T')[0] : '';
            return s.vehicleId === primaryVehicleId && sessionDate === primaryDate;
        });
        return matchingSessions.map((s: any) => s.id || s.sessionId);
    }, [sessionsData, primaryVehicleId, primaryDate]);

    // Cargar timeline principal
    const {
        data: primaryTimelineData,
        isLoading: primaryLoading,
        error: primaryError
    } = useSessionsTimeline({
        sessionIds: primarySessionIds,
        enabled: primarySessionIds.length > 0
    });

    // Cargar narrativas principales
    const {
        data: primaryNarratives,
        isLoading: narrativesLoading
    } = useNarratives({
        sessionIds: primarySessionIds,
        enabled: primarySessionIds.length > 0
    });

    // Cargar timeline de comparación
    const {
        data: comparisonTimelineData,
        isLoading: comparisonLoading
    } = useSessionsTimeline({
        sessionIds: comparisonSessionId ? [comparisonSessionId] : [],
        enabled: !!comparisonSessionId && mode !== 'single'
    });

    // Control de reproducción sincronizada
    const handlePlay = useCallback(() => {
        primaryTimelineRef.current?.play();
        if (syncPlayback && comparisonTimelineRef.current) {
            comparisonTimelineRef.current.play();
        }
    }, [syncPlayback]);

    const handlePause = useCallback(() => {
        primaryTimelineRef.current?.pause();
        if (comparisonTimelineRef.current) {
            comparisonTimelineRef.current.pause();
        }
    }, []);

    // Renderizar estado vacío
    if (!primaryVehicleId || !primaryDate) {
        return (
            <Box
                sx={{
                    flex: 1,
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 2,
                    p: 4,
                    color: 'text.secondary'
                }}
            >
                <MapIcon sx={{ fontSize: 64, opacity: 0.5, color: 'text.secondary' }} />
                <Typography variant="h6">
                    Selecciona vehículo y fecha
                </Typography>
                <Typography variant="body2" color="text.secondary">
                    Usa los filtros superiores para elegir qué jornada visualizar
                </Typography>
            </Box>
        );
    }

    // Renderizar estado de carga
    if (primaryLoading) {
        return (
            <Box
                sx={{
                    flex: 1,
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 2
                }}
            >
                <CircularProgress sx={{ color: 'primary.main' }} />
                <Typography variant="body2" color="text.secondary">
                    Cargando datos del timeline...
                </Typography>
            </Box>
        );
    }

    // Renderizar error
    if (primaryError) {
        return (
            <Alert severity="error" sx={{ m: 2 }}>
                Error al cargar los datos: {primaryError.message}
            </Alert>
        );
    }

    // Renderizar sin datos
    if (!primaryTimelineData || !primaryTimelineData.timeline || primaryTimelineData.timeline.length === 0) {
        return (
            <Box
                sx={{
                    flex: 1,
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 2,
                    p: 4
                }}
            >
                <Alert severity="info">
                    No hay datos disponibles para la fecha y vehículo seleccionados.
                </Alert>
            </Box>
        );
    }

    return (
        <Box sx={{ flex: 1, display: 'flex', flexDirection: 'column', height: '100%', overflow: 'hidden' }}>
            {/* Controles de sincronización (solo en modo dual/overlay) */}
            {mode !== 'single' && (
                <Paper
                    elevation={0}
                    sx={{
                        p: 1,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        borderBottom: '1px solid',
                        borderColor: 'divider',
                        bgcolor: 'background.default'
                    }}
                >
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                        <Tooltip title={syncPlayback ? 'Desincronizar' : 'Sincronizar reproducción'}>
                            <IconButton
                                size="small"
                                onClick={() => setSyncPlayback(!syncPlayback)}
                                color={syncPlayback ? 'primary' : 'default'}
                            >
                                {syncPlayback ? <SyncIcon /> : <SyncDisabledIcon />}
                            </IconButton>
                        </Tooltip>
                        <Typography variant="caption" color="text.secondary">
                            {syncPlayback ? 'Reproducción sincronizada' : 'Reproducción independiente'}
                        </Typography>
                    </Box>

                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                        {comparisonSessionId ? (
                            <Chip
                                label={`Comparando: ${comparisonSessionId.slice(0, 8)}...`}
                                onDelete={() => onComparisonSelect(null)}
                                size="small"
                                color="primary"
                            />
                        ) : (
                            <Button
                                size="small"
                                variant="outlined"
                                onClick={() => setSessionSelectorOpen(true)}
                            >
                                Seleccionar sesión a comparar
                            </Button>
                        )}
                    </Box>
                </Paper>
            )}

            {/* Área del visor */}
            <Box sx={{ flex: 1, display: 'flex', overflow: 'hidden' }}>
                {mode === 'overlay' && comparisonSessionId && comparisonTimelineData ? (
                    // Modo overlay: un solo mapa con dos rutas
                    <ComparisonOverlay
                        primaryTimeline={primaryTimelineData}
                        comparisonTimeline={comparisonTimelineData}
                        primaryLabel={`${primaryVehicleId} - ${primaryDate}`}
                        comparisonLabel="Sesión comparada"
                    />
                ) : mode === 'dual' && comparisonSessionId && comparisonTimelineData ? (
                    // Modo dual: dos timelines lado a lado
                    <Box sx={{ flex: 1, display: 'flex', gap: 1, p: 1, overflow: 'hidden' }}>
                        {/* Timeline principal */}
                        <Box sx={{ flex: 1, overflow: 'auto', border: '2px solid', borderColor: 'primary.main', borderRadius: 2 }}>
                            <Box sx={{ p: 1, bgcolor: 'primary.main', color: 'white' }}>
                                <Typography variant="caption" fontWeight="bold">
                                    PRINCIPAL: {primaryVehicleId} · {primaryDate}
                                </Typography>
                            </Box>
                            <OperationalTimelinePlayer
                                ref={primaryTimelineRef}
                                timeline={primaryTimelineData.timeline || []}
                                siSeries={primaryTimelineData.siSeries || []}
                                maxGapMsUsed={primaryTimelineData.maxGapMsUsed}
                                segments={primaryTimelineData.segments || []}
                                stabilityEvents={primaryTimelineData.stabilityEvents || []}
                                speedViolations={primaryTimelineData.speedViolations || []}
                                geofenceEvents={primaryTimelineData.geofenceEvents || []}
                                geofences={primaryTimelineData.geofences || []}
                                ruta={{
                                    puntos: primaryTimelineData.ruta?.puntos || [],
                                    bounds: primaryTimelineData.ruta?.bounds || { north: 0, south: 0, east: 0, west: 0 }
                                }}
                            />
                        </Box>

                        {/* Timeline comparación */}
                        <Box sx={{ flex: 1, overflow: 'auto', border: '2px solid', borderColor: 'secondary.main', borderRadius: 2 }}>
                            <Box sx={{ p: 1, bgcolor: 'secondary.main', color: 'white' }}>
                                <Typography variant="caption" fontWeight="bold">
                                    COMPARACIÓN: {comparisonSessionId.slice(0, 12)}...
                                </Typography>
                            </Box>
                            <OperationalTimelinePlayer
                                ref={comparisonTimelineRef}
                                timeline={comparisonTimelineData.timeline || []}
                                siSeries={comparisonTimelineData.siSeries || []}
                                maxGapMsUsed={comparisonTimelineData.maxGapMsUsed}
                                segments={comparisonTimelineData.segments || []}
                                stabilityEvents={comparisonTimelineData.stabilityEvents || []}
                                speedViolations={comparisonTimelineData.speedViolations || []}
                                geofenceEvents={comparisonTimelineData.geofenceEvents || []}
                                geofences={comparisonTimelineData.geofences || []}
                                ruta={{
                                    puntos: comparisonTimelineData.ruta?.puntos || [],
                                    bounds: comparisonTimelineData.ruta?.bounds || { north: 0, south: 0, east: 0, west: 0 }
                                }}
                            />
                        </Box>
                    </Box>
                ) : (
                    // Modo single: un solo timeline
                    <Box sx={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
                        <Box sx={{ flex: 1, overflow: 'auto' }}>
                            <OperationalTimelinePlayer
                                ref={primaryTimelineRef}
                                timeline={primaryTimelineData.timeline || []}
                                siSeries={primaryTimelineData.siSeries || []}
                                maxGapMsUsed={primaryTimelineData.maxGapMsUsed}
                                segments={primaryTimelineData.segments || []}
                                stabilityEvents={primaryTimelineData.stabilityEvents || []}
                                speedViolations={primaryTimelineData.speedViolations || []}
                                geofenceEvents={primaryTimelineData.geofenceEvents || []}
                                geofences={primaryTimelineData.geofences || []}
                                ruta={{
                                    puntos: primaryTimelineData.ruta?.puntos || [],
                                    bounds: primaryTimelineData.ruta?.bounds || { north: 0, south: 0, east: 0, west: 0 }
                                }}
                            />
                        </Box>

                        {/* Narrativas (solo en modo single) */}
                        {primaryNarratives && (
                            <Box sx={{ maxHeight: 200, overflow: 'auto', borderTop: '1px solid', borderColor: 'divider' }}>
                                <NarrativeViewer
                                    narrativas={primaryNarratives}
                                    isLoading={narrativesLoading}
                                />
                            </Box>
                        )}
                    </Box>
                )}
            </Box>

            {/* Dialog selector de sesión para comparar */}
            <Dialog
                open={sessionSelectorOpen}
                onClose={() => setSessionSelectorOpen(false)}
                maxWidth="sm"
                fullWidth
            >
                <DialogTitle sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <Typography variant="h6">Seleccionar sesión a comparar</Typography>
                    <IconButton onClick={() => setSessionSelectorOpen(false)}>
                        <CloseIcon />
                    </IconButton>
                </DialogTitle>
                <DialogContent>
                    {sessionsLoading ? (
                        <Box sx={{ display: 'flex', justifyContent: 'center', p: 4 }}>
                            <CircularProgress />
                        </Box>
                    ) : (
                        <List>
                            {sessionsData
                                .filter((s: any) => !primarySessionIds.includes(s.id || s.sessionId))
                                .slice(0, 20)
                                .map((session: any) => (
                                    <ListItem key={session.id || session.sessionId} disablePadding>
                                        <ListItemButton
                                            onClick={() => {
                                                onComparisonSelect(session.id || session.sessionId);
                                                setSessionSelectorOpen(false);
                                            }}
                                        >
                                            <ListItemIcon>
                                                <VehicleIcon />
                                            </ListItemIcon>
                                            <ListItemText
                                                primary={session.vehicleName || session.vehicleId}
                                                secondary={`${new Date(session.startTime).toLocaleDateString()} · ${session.duration || 'N/A'}`}
                                            />
                                        </ListItemButton>
                                    </ListItem>
                                ))}
                        </List>
                    )}
                </DialogContent>
                <DialogActions>
                    <Button onClick={() => setSessionSelectorOpen(false)}>Cancelar</Button>
                </DialogActions>
            </Dialog>
        </Box>
    );
};

export default DualTimelineViewer;
