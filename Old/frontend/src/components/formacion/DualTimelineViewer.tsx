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

import CloseIcon from '@mui/icons-material/Close';
import VehicleIcon from '@mui/icons-material/DirectionsCar';
import MapIcon from '@mui/icons-material/Map';
import SyncIcon from '@mui/icons-material/Sync';
import SyncDisabledIcon from '@mui/icons-material/SyncDisabled';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import CircularProgress from '@mui/material/CircularProgress';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import IconButton from '@mui/material/IconButton';
import List from '@mui/material/List';
import ListItem from '@mui/material/ListItem';
import ListItemButton from '@mui/material/ListItemButton';
import ListItemIcon from '@mui/material/ListItemIcon';
import ListItemText from '@mui/material/ListItemText';
import Paper from '@mui/material/Paper';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import React, { useCallback, useMemo, useRef, useState } from 'react';
import { useSessionsData, useSessionsTimeline } from '../../hooks/useUnifiedDataLoader';
import { formatDateForAPI } from '../../utils/dateFormatters';
import { logger } from '../../utils/logger';
import { OperationalTimelinePlayer, OperationalTimelinePlayerRef } from '../debug/OperationalTimelinePlayer';
import { ComparisonOverlay } from './ComparisonOverlay';

/** Forma del payload de timeline (backend envía en raíz o en .data) */
interface TimelineData {
    timeline: unknown[];
    siSeries?: unknown[];
    maxGapMsUsed?: number;
    segments?: unknown[];
    stabilityEvents?: unknown[];
    speedViolations?: unknown[];
    geofenceEvents?: unknown[];
    geofences?: unknown[];
    ruta?: {
        puntos?: unknown[];
        bounds?: { north: number; south: number; east: number; west: number };
        eventosEstabilidad?: unknown[];
        eventosVelocidad?: unknown[];
        eventosGeocerca?: unknown[];
        geocercas?: unknown[];
    };
}

/** Fila de sesión en listados / selector (API puede usar id o sessionId). */
interface SessionListRow {
    id?: string;
    sessionId?: string;
    vehicleId?: string;
    vehicleName?: string;
    startTime?: string;
    startDateIso?: string;
    dateKey?: string;
    duration?: string | number;
}

function isSessionListRow(x: unknown): x is SessionListRow {
    return typeof x === 'object' && x !== null;
}

function extractSessionsList(raw: unknown): SessionListRow[] {
    if (Array.isArray(raw)) {
        return raw.filter(isSessionListRow);
    }
    if (raw && typeof raw === 'object' && 'sessions' in raw) {
        const inner = (raw as { sessions?: unknown }).sessions;
        if (Array.isArray(inner)) return inner.filter(isSessionListRow);
    }
    return [];
}

type DualOTPProps = React.ComponentPropsWithoutRef<typeof OperationalTimelinePlayer>;
type ComparisonOverlayTimelineProp = React.ComponentProps<typeof ComparisonOverlay>['primaryTimeline'];

interface DualTimelineViewerProps {
    mode: 'single' | 'dual' | 'overlay';
    primaryVehicleId: string;
    primaryDate: string;
    primarySessionId?: string; // ✅ ID de sesión directo (tiene prioridad sobre búsqueda por fecha/vehículo)
    comparisonSessionId: string | null;
    onComparisonSelect: (sessionId: string | null) => void;
    /** Callback con el índice actual del timeline principal (para sincronizar HUD 3D en vista avanzada) */
    onPrimaryCurrentIdxChange?: (currentIdx: number) => void;
    /** En vista avanzada: dar más espacio al mapa (40% timeline / 60% mapa) */
    preferMapWidth?: boolean;
}

export const DualTimelineViewer: React.FC<DualTimelineViewerProps> = ({
    mode,
    primaryVehicleId,
    primaryDate,
    primarySessionId,
    comparisonSessionId,
    onComparisonSelect,
    onPrimaryCurrentIdxChange,
    preferMapWidth = false
}) => {
    const primaryTimelineRef = useRef<OperationalTimelinePlayerRef>(null);
    const comparisonTimelineRef = useRef<OperationalTimelinePlayerRef>(null);

    const [syncPlayback, setSyncPlayback] = useState(true);
    const [sessionSelectorOpen, setSessionSelectorOpen] = useState(false);

    // Obtener datos de sesiones para el selector
    // ✅ CORRECCIÓN: Usar utilidad centralizada para normalizar fechas
    const normalizedPrimaryDate = formatDateForAPI(primaryDate);

    const { data: sessionsDataRaw, isLoading: sessionsLoading } = useSessionsData({
        page: 1,
        limit: 100, // Aumentar límite para asegurar que se carguen todas las sesiones
        enabled: true,
        // ✅ IMPORTANTE: Sobrescribir fechas Y vehículo para usar solo los valores seleccionados
        additionalParams: (normalizedPrimaryDate && primaryVehicleId) ? {
            startDate: normalizedPrimaryDate,
            endDate: normalizedPrimaryDate,
            vehicleId: primaryVehicleId // ✅ Asegurar que se envíe el vehicleId correcto
        } : undefined
    });

    const sessionsData = useMemo(() => extractSessionsList(sessionsDataRaw), [sessionsDataRaw]);

    // Calcular sessionIds del día seleccionado (principal)
    const primarySessionIds = useMemo(() => {
        // ✅ Si se proporciona primarySessionId directamente, usarlo (modo dual del comparador)
        if (primarySessionId) {
            logger.debug('✅ DualTimelineViewer: Usando primarySessionId directo', { primarySessionId });
            return [primarySessionId];
        }

        // Si no hay primarySessionId, buscar por fecha y vehículo (modo normal)
        if (!primaryVehicleId || !primaryDate) {
            logger.debug('⚠️ DualTimelineViewer: Faltan primaryVehicleId o primaryDate', {
                primaryVehicleId,
                primaryDate
            });
            return [];
        }

        // Normalizar fecha seleccionada a formato YYYY-MM-DD usando utilidad centralizada
        const normalizedSelectedDate = formatDateForAPI(primaryDate) || '';

        // Filtrar sesiones que coincidan con vehículo y fecha
        const matchingSessions = sessionsData.filter((s) => {
            const vehicleMatch = s.vehicleId === primaryVehicleId;

            // Normalizar fecha de la sesión
            let sessionDate = '';
            if (s.startTime) {
                try {
                    sessionDate = new Date(s.startTime).toISOString().split('T')[0];
                } catch (e) {
                    logger.warn('Error parseando startTime en DualTimelineViewer', { startTime: s.startTime, error: e });
                }
            } else if (s.startDateIso) {
                sessionDate = s.startDateIso;
            } else if (s.dateKey) {
                sessionDate = s.dateKey;
            }

            return vehicleMatch && sessionDate === normalizedSelectedDate;
        });

        const sessionIds = matchingSessions
            .map((s) => s.id ?? s.sessionId)
            .filter((id): id is string => typeof id === 'string' && id.length > 0);

        if (process.env.NODE_ENV === 'development') {
            logger.debug('🔍 DualTimelineViewer: primarySessionIds calculados', {
                primaryVehicleId,
                primaryDate,
                normalizedSelectedDate,
                sessionsDataCount: sessionsData.length,
                matchingSessionsCount: matchingSessions.length,
                sessionIds
            });
        }

        return sessionIds;
    }, [sessionsData, primaryVehicleId, primaryDate, primarySessionId]);

    // Cargar timeline principal
    const {
        data: primaryTimelineDataRaw,
        isLoading: primaryLoading,
        error: primaryError
    } = useSessionsTimeline({
        sessionIds: primarySessionIds,
        enabled: primarySessionIds.length > 0
    });
    const primaryTimelineData = primaryTimelineDataRaw as TimelineData | null | undefined;

    // Cargar timeline de comparación
    const {
        data: comparisonTimelineDataRaw,
        isLoading: _comparisonLoading
    } = useSessionsTimeline({
        sessionIds: comparisonSessionId ? [comparisonSessionId] : [],
        enabled: !!comparisonSessionId && mode !== 'single'
    });
    const comparisonTimelineData = comparisonTimelineDataRaw as TimelineData | null | undefined;

    // Control de reproducción sincronizada
    const _handlePlay = useCallback(() => {
        primaryTimelineRef.current?.play();
        if (syncPlayback && comparisonTimelineRef.current) {
            comparisonTimelineRef.current.play();
        }
    }, [syncPlayback]);

    const _handlePause = useCallback(() => {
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
                <Typography variant="caption" color="text.secondary" sx={{ opacity: 0.8 }}>
                    Cargando datos… Esto puede tardar unos segundos.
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
        // Verificar si hay sesiones pero no timeline
        const hasSessions = primarySessionIds.length > 0;
        const hasSessionsData = sessionsData.length > 0;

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
                    {hasSessions
                        ? `Se encontraron ${primarySessionIds.length} sesión(es) pero no hay datos de timeline disponibles. Esto puede deberse a que las sesiones no tienen puntos GPS o hay un problema al cargar los datos.`
                        : hasSessionsData
                            ? `No se encontraron sesiones para el vehículo "${primaryVehicleId}" en la fecha "${primaryDate}". Hay ${sessionsData.length} sesión(es) disponibles en total.`
                            : 'No hay datos disponibles para la fecha y vehículo seleccionados. Verifica que los filtros sean correctos y que haya sesiones disponibles.'
                    }
                </Alert>
                {process.env.NODE_ENV === 'development' && (
                    <Box sx={{ mt: 2, p: 2, bgcolor: 'background.paper', borderRadius: 1, maxWidth: '600px' }}>
                        <Typography variant="caption" component="pre" sx={{ fontSize: '0.75rem', whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>
                            Debug Info:{'\n'}
                            - primaryVehicleId: {primaryVehicleId}{'\n'}
                            - primaryDate: {primaryDate}{'\n'}
                            - primarySessionIds: {JSON.stringify(primarySessionIds)}{'\n'}
                            - sessionsData count: {sessionsData.length}{'\n'}
                            - sessionsLoading: {sessionsLoading ? 'true' : 'false'}{'\n'}
                            - primaryLoading: {primaryLoading ? 'true' : 'false'}{'\n'}
                            - primaryError: {primaryError && 'message' in primaryError ? String((primaryError as Error).message) : 'null'}{'\n'}
                            - primaryTimelineData: {primaryTimelineData ? 'exists' : 'null'}{'\n'}
                            {sessionsData.length > 0 && (
                                <>
                                    - Sample sessions:{'\n'}
                                    {sessionsData.slice(0, 3).map((s, idx) =>
                                        `  [${idx}] id: ${s.id ?? s.sessionId}, vehicleId: ${s.vehicleId}, date: ${s.startTime ? new Date(s.startTime).toISOString().split('T')[0] : 'N/A'}${'\n'}`
                                    ).join('')}
                                </>
                            )}
                        </Typography>
                    </Box>
                )}
            </Box>
        );
    }

    return (
        <Box sx={{
            flex: 1,
            display: 'flex',
            flexDirection: 'column',
            minHeight: 0,
            overflow: 'hidden' // ✅ Solo overflow hidden en el contenedor principal
        }}>
            {/* Controles de sincronización (solo en modo dual/overlay) - MUY Compacto */}
            {mode !== 'single' && (
                <Paper
                    elevation={0}
                    sx={{
                        p: 0.5,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        borderBottom: '1px solid',
                        borderColor: 'divider',
                        bgcolor: 'background.default',
                        flexShrink: 0,
                        minHeight: 'auto' // ✅ Altura mínima automática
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

            {/* Área del visor - SIN OVERFLOW ANIDADO */}
            <Box sx={{
                flex: 1,
                display: 'flex',
                minHeight: 0,
                overflow: 'hidden' // ✅ Solo overflow hidden aquí
            }}>
                {mode === 'overlay' && comparisonSessionId && comparisonTimelineData ? (
                    // Modo overlay: un solo mapa con dos rutas
                    <ComparisonOverlay
                        primaryTimeline={primaryTimelineData as ComparisonOverlayTimelineProp}
                        comparisonTimeline={comparisonTimelineData as ComparisonOverlayTimelineProp}
                        primaryLabel={`${primaryVehicleId} - ${primaryDate}`}
                        comparisonLabel="Sesión comparada"
                    />
                ) : mode === 'dual' && comparisonSessionId && comparisonTimelineData ? (
                    // Modo dual: dos timelines lado a lado - MÁXIMO ESPACIO VERTICAL
                    <Box sx={{
                        flex: 1,
                        display: 'flex',
                        gap: 0.5,
                        p: 0.25,
                        minHeight: 0,
                        minWidth: 0,
                        overflow: 'hidden',
                        width: '100%',
                        maxWidth: '100%',
                        height: '100%' // ✅ Forzar altura completa
                    }}>
                        {/* Timeline principal */}
                        <Box sx={{
                            flex: 1,
                            display: 'flex',
                            flexDirection: 'column',
                            minHeight: 0,
                            minWidth: 0,
                            overflow: 'hidden',
                            border: '3px solid',
                            borderColor: 'primary.main',
                            borderRadius: 2,
                            height: '100%' // ✅ Forzar altura completa
                        }}>
                            <Box sx={{ p: 0.5, bgcolor: 'primary.main', color: 'white', flexShrink: 0 }}>
                                <Typography variant="caption" fontWeight="bold" sx={{ fontSize: '0.7rem' }}>
                                    PRINCIPAL: {primaryVehicleId} · {primaryDate}
                                </Typography>
                            </Box>
                            <Box sx={{
                                flex: 1,
                                minHeight: 0,
                                minWidth: 0,
                                overflow: 'hidden',
                                display: 'flex',
                                flexDirection: 'column',
                                height: '100%' // ✅ Forzar altura completa
                            }}>
                                <Box sx={{
                                    flex: 1,
                                    minHeight: 0,
                                    minWidth: 0,
                                    overflow: 'auto',
                                    width: '100%',
                                    maxWidth: '100%',
                                    height: '100%' // ✅ Forzar altura completa
                                }}>
                                    <OperationalTimelinePlayer
                                        ref={primaryTimelineRef}
                                        timeline={(primaryTimelineData?.timeline ?? []) as DualOTPProps['timeline']}
                                        siSeries={(primaryTimelineData?.siSeries ?? []) as DualOTPProps['siSeries']}
                                        maxGapMsUsed={primaryTimelineData?.maxGapMsUsed}
                                        segments={(primaryTimelineData?.segments ?? []) as DualOTPProps['segments']}
                                        stabilityEvents={(primaryTimelineData?.stabilityEvents ?? []) as DualOTPProps['stabilityEvents']}
                                        speedViolations={(primaryTimelineData?.speedViolations ?? []) as DualOTPProps['speedViolations']}
                                        geofenceEvents={(primaryTimelineData?.geofenceEvents ?? []) as DualOTPProps['geofenceEvents']}
                                        geofences={(primaryTimelineData?.geofences ?? primaryTimelineData?.ruta?.geocercas ?? []) as DualOTPProps['geofences']}
                                        ruta={{
                                            puntos: (primaryTimelineData?.ruta?.puntos ?? []) as DualOTPProps['ruta']['puntos'],
                                            bounds: primaryTimelineData?.ruta?.bounds ?? { north: 0, south: 0, east: 0, west: 0 },
                                            eventosEstabilidad: (primaryTimelineData?.ruta?.eventosEstabilidad ?? []) as DualOTPProps['ruta']['eventosEstabilidad'],
                                            eventosVelocidad: (primaryTimelineData?.ruta?.eventosVelocidad ?? []) as DualOTPProps['ruta']['eventosVelocidad'],
                                            eventosGeocerca: (primaryTimelineData?.ruta?.eventosGeocerca ?? []) as DualOTPProps['ruta']['eventosGeocerca'],
                                            geocercas: (primaryTimelineData?.ruta?.geocercas ?? primaryTimelineData?.geofences ?? []) as DualOTPProps['ruta']['geocercas']
                                        }}
                                        onCurrentIdxChange={onPrimaryCurrentIdxChange}
                                    />
                                </Box>
                            </Box>
                        </Box>

                        {/* Timeline comparación */}
                        <Box sx={{
                            flex: 1,
                            display: 'flex',
                            flexDirection: 'column',
                            minHeight: 0,
                            minWidth: 0,
                            overflow: 'hidden',
                            border: '3px solid',
                            borderColor: 'secondary.main',
                            borderRadius: 2,
                            height: '100%' // ✅ Forzar altura completa
                        }}>
                            <Box sx={{ p: 0.5, bgcolor: 'secondary.main', color: 'white', flexShrink: 0 }}>
                                <Typography variant="caption" fontWeight="bold" sx={{ fontSize: '0.7rem' }}>
                                    COMPARACIÓN: {comparisonSessionId.slice(0, 12)}...
                                </Typography>
                            </Box>
                            <Box sx={{
                                flex: 1,
                                minHeight: 0,
                                minWidth: 0,
                                overflow: 'hidden',
                                display: 'flex',
                                flexDirection: 'column',
                                height: '100%' // ✅ Forzar altura completa
                            }}>
                                <Box sx={{
                                    flex: 1,
                                    minHeight: 0,
                                    minWidth: 0,
                                    overflow: 'auto',
                                    width: '100%',
                                    maxWidth: '100%',
                                    height: '100%' // ✅ Forzar altura completa
                                }}>
                                    <OperationalTimelinePlayer
                                        ref={comparisonTimelineRef}
                                        timeline={(comparisonTimelineData?.timeline ?? []) as DualOTPProps['timeline']}
                                        siSeries={(comparisonTimelineData?.siSeries ?? []) as DualOTPProps['siSeries']}
                                        maxGapMsUsed={comparisonTimelineData?.maxGapMsUsed}
                                        segments={(comparisonTimelineData?.segments ?? []) as DualOTPProps['segments']}
                                        stabilityEvents={(comparisonTimelineData?.stabilityEvents ?? []) as DualOTPProps['stabilityEvents']}
                                        speedViolations={(comparisonTimelineData?.speedViolations ?? []) as DualOTPProps['speedViolations']}
                                        geofenceEvents={(comparisonTimelineData?.geofenceEvents ?? []) as DualOTPProps['geofenceEvents']}
                                        geofences={(comparisonTimelineData?.geofences ?? comparisonTimelineData?.ruta?.geocercas ?? []) as DualOTPProps['geofences']}
                                        ruta={{
                                            puntos: (comparisonTimelineData?.ruta?.puntos ?? []) as DualOTPProps['ruta']['puntos'],
                                            bounds: comparisonTimelineData?.ruta?.bounds ?? { north: 0, south: 0, east: 0, west: 0 },
                                            eventosEstabilidad: (comparisonTimelineData?.ruta?.eventosEstabilidad ?? []) as DualOTPProps['ruta']['eventosEstabilidad'],
                                            eventosVelocidad: (comparisonTimelineData?.ruta?.eventosVelocidad ?? []) as DualOTPProps['ruta']['eventosVelocidad'],
                                            eventosGeocerca: (comparisonTimelineData?.ruta?.eventosGeocerca ?? []) as DualOTPProps['ruta']['eventosGeocerca'],
                                            geocercas: (comparisonTimelineData?.ruta?.geocercas ?? comparisonTimelineData?.geofences ?? []) as DualOTPProps['ruta']['geocercas']
                                        }}
                                    />
                                </Box>
                            </Box>
                        </Box>
                    </Box>
                ) : (
                    // Modo single: estructura compacta y estable en zoom 100%/125%
                    <Box sx={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: { xs: 560, lg: 640 }, overflow: 'visible' }}>
                        <Box sx={{ flex: 1, minHeight: { xs: 560, lg: 640 }, overflow: 'hidden' }}>
                            <OperationalTimelinePlayer
                                ref={primaryTimelineRef}
                                timeline={(primaryTimelineData?.timeline ?? []) as DualOTPProps['timeline']}
                                siSeries={(primaryTimelineData?.siSeries ?? []) as DualOTPProps['siSeries']}
                                maxGapMsUsed={primaryTimelineData?.maxGapMsUsed}
                                segments={(primaryTimelineData?.segments ?? []) as DualOTPProps['segments']}
                                stabilityEvents={(primaryTimelineData?.stabilityEvents ?? []) as DualOTPProps['stabilityEvents']}
                                speedViolations={(primaryTimelineData?.speedViolations ?? []) as DualOTPProps['speedViolations']}
                                geofenceEvents={(primaryTimelineData?.geofenceEvents ?? []) as DualOTPProps['geofenceEvents']}
                                geofences={(primaryTimelineData?.geofences ?? primaryTimelineData?.ruta?.geocercas ?? []) as DualOTPProps['geofences']}
                                ruta={{
                                    puntos: (primaryTimelineData?.ruta?.puntos ?? []) as DualOTPProps['ruta']['puntos'],
                                    bounds: primaryTimelineData?.ruta?.bounds ?? { north: 0, south: 0, east: 0, west: 0 },
                                    eventosEstabilidad: (primaryTimelineData?.ruta?.eventosEstabilidad ?? []) as DualOTPProps['ruta']['eventosEstabilidad'],
                                    eventosVelocidad: (primaryTimelineData?.ruta?.eventosVelocidad ?? []) as DualOTPProps['ruta']['eventosVelocidad'],
                                    eventosGeocerca: (primaryTimelineData?.ruta?.eventosGeocerca ?? []) as DualOTPProps['ruta']['eventosGeocerca'],
                                    geocercas: (primaryTimelineData?.ruta?.geocercas ?? primaryTimelineData?.geofences ?? []) as DualOTPProps['ruta']['geocercas']
                                }}
                                onCurrentIdxChange={onPrimaryCurrentIdxChange}
                                noRootScroll
                                preferMapWidth={preferMapWidth}
                            />
                        </Box>

                        {/* Narrativas: no se muestran aquí para evitar duplicado; solo en el acordeón "Reporte Narrativo del Día" (SessionsAndRoutesView) */}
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
                                .filter((s) => {
                                    const sid = s.id ?? s.sessionId;
                                    return typeof sid === 'string' && !primarySessionIds.includes(sid);
                                })
                                .slice(0, 20)
                                .map((session, idx) => {
                                    const rowKey = session.id ?? session.sessionId ?? `row-${idx}`;
                                    const selectId = session.id ?? session.sessionId;
                                    return (
                                    <ListItem key={rowKey} disablePadding>
                                        <ListItemButton
                                            onClick={() => {
                                                if (typeof selectId === 'string') {
                                                    onComparisonSelect(selectId);
                                                }
                                                setSessionSelectorOpen(false);
                                            }}
                                        >
                                            <ListItemIcon>
                                                <VehicleIcon />
                                            </ListItemIcon>
                                            <ListItemText
                                                primary={session.vehicleName ?? session.vehicleId ?? 'Sesión'}
                                                secondary={`${session.startTime ? new Date(session.startTime).toLocaleDateString() : '—'} · ${session.duration ?? 'N/A'}`}
                                            />
                                        </ListItemButton>
                                    </ListItem>
                                    );
                                })}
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
