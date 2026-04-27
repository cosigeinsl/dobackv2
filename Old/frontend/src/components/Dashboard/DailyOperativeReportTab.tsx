import Assessment from '@mui/icons-material/Assessment';
import CompareArrows from '@mui/icons-material/CompareArrows';
import Description from '@mui/icons-material/Description';
import Download from '@mui/icons-material/Download';
import MapIcon from '@mui/icons-material/Map';
import Timeline from '@mui/icons-material/Timeline';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Chip from '@mui/material/Chip';
import CircularProgress from '@mui/material/CircularProgress';
import Divider from '@mui/material/Divider';
import FormControl from '@mui/material/FormControl';
import FormControlLabel from '@mui/material/FormControlLabel';
import Grid from '@mui/material/Grid';
import InputLabel from '@mui/material/InputLabel';
import MenuItem from '@mui/material/MenuItem';
import Paper from '@mui/material/Paper';
import Select from '@mui/material/Select';
import Switch from '@mui/material/Switch';
import Tab from '@mui/material/Tab';
import Tabs from '@mui/material/Tabs';
import Typography from '@mui/material/Typography';
import { useTheme } from '@mui/material/styles';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { usePDFExportContext } from '../../contexts/PDFExportContext';
import { usePDFExportOptions } from '../../contexts/PDFExportOptionsContext';
import { useGlobalFilters } from '../../hooks/useGlobalFilters';
import { usePDFExport } from '../../hooks/usePDFExport';
import { useVehicles } from '../../hooks/useVehicles';
import { apiService } from '../../services/api';
import type { EnhancedTabExportData } from '../../services/enhancedPDFExportService';
import { formatDistance, formatDuration, formatTimestamp } from '../../utils/formatters';
import { logger } from '../../utils/logger';
import RouteMapComponent from '../maps/RouteMapComponent';

interface Mission {
    id: string;
    sessionId: string;
    type: string;
    startTime: string;
    endTime: string;
    duration: number;
    distance: number;
    narrative: string;
    timeline: Array<{
        timestamp: string;
        type: string;
        description: string;
        location?: string;
    }>;
    route: Array<{
        lat: number;
        lng: number;
        speed: number;
        timestamp: string;
    }>;
    events: Array<{
        id: string;
        timestamp: string;
        type: string;
        severity: string;
        lat: number;
        lng: number;
        speed?: number;
    }>;
}

interface DailyKPIs {
    totalDistanceKm: number;
    totalDurationSeconds: number;
    avgSpeed: number;
    maxSpeed: number;
    totalEvents: number;
    severity: {
        grave: number;
        moderada: number;
        leve: number;
    };
    timeWithRotativo: number;
    timeWithKey2: number;
    timeWithKey5: number;
    stabilityPercentage: number;
    rotativoPercentage?: number;
}

interface DailyComparison {
    isAnomalous: boolean;
    comparisonDays: number;
    differences: {
        distance: number;
        events: number;
        avgSpeed: number;
    };
    message: string;
}

interface AIAnalysis {
    summary: string;
    insights: Array<{
        type: string;
        title: string;
        description: string;
        confidence: number;
    }>;
    recommendations: Array<{
        priority: string;
        action: string;
        impact: string;
    }>;
}

type MapEventFilter = 'all' | 'critical' | 'moderate' | 'light';

/** Respuesta `/api/kpis/summary` (subset usado por informe diario). */
interface KpiSummaryStateInterval {
    key: number;
    duration_seconds?: number;
}

interface KpiSummaryData {
    activity?: {
        rotativo_on_seconds?: number;
        km_total?: number;
        average_speed?: number;
    };
    states?: {
        states?: KpiSummaryStateInterval[];
    };
    stability?: {
        total_events?: number;
    };
    km_total?: number;
    totalEvents?: number;
    avgSpeed?: number;
}

/** Cuerpo `data` de `/api/session-route/:sessionId`. */
interface SessionRoutePointRaw {
    lat?: number;
    lng?: number;
    lon?: number;
    speed?: number;
    timestamp?: string | number | Date;
}

interface SessionRouteEventRaw {
    id?: string;
    lat?: number;
    lng?: number;
    lon?: number;
    type?: string;
    severity?: string;
    timestamp?: string | number | Date;
    speed?: number;
}

interface SessionRouteApiData {
    route?: SessionRoutePointRaw[];
    events?: SessionRouteEventRaw[];
}

type MissionEvent = Mission['events'][number];

/** API IA puede devolver `explanation` en lugar de `summary`. */
type AIAnalysisApiPayload = AIAnalysis & { explanation?: string };

/** Leaflet en `window` para captura PDF (instancias no tipadas en @types). */
interface PdfCaptureLeafletBounds {
    isValid: () => boolean;
    pad: (padding: number) => PdfCaptureLeafletBounds;
}

interface PdfCaptureLeafletMap {
    getContainer: () => HTMLElement;
    fitBounds: (bounds: PdfCaptureLeafletBounds, options?: Record<string, unknown>) => void;
    invalidateSize: () => void;
}

type WindowWithSessionsMap = Window &
    typeof globalThis & {
        sessionsRouteMap?: PdfCaptureLeafletMap;
        L?: {
            latLngBounds: (latlngs: [number, number][]) => PdfCaptureLeafletBounds;
            map?: { _instances?: PdfCaptureLeafletMap[] };
        };
    };

function getSessionsMapWindow(): WindowWithSessionsMap {
    return window as WindowWithSessionsMap;
}

export const DailyOperativeReportTab: React.FC = () => {
    const theme = useTheme();
    const { filters, updateFilters: _updateFilters, vehicles: _vehicles } = useGlobalFilters();
    const { data: vehiclesList = [] } = useVehicles();
    const { exportEnhancedTabToPDF } = usePDFExport();
    const { registerExportFunction: _registerExportFunction, unregisterExportFunction: _unregisterExportFunction } = usePDFExportContext();
    const { getOptions } = usePDFExportOptions();

    const [activeSection, setActiveSection] = useState<number>(0);
    const [loading, setLoading] = useState(false);
    const [missions, setMissions] = useState<Mission[]>([]);
    const [dailyKPIs, setDailyKPIs] = useState<DailyKPIs | null>(null);
    const [comparison, setComparison] = useState<DailyComparison | null>(null);
    const [aiAnalysis, setAiAnalysis] = useState<AIAnalysis | null>(null);
    const [error, setError] = useState<string | null>(null);

    // Filtros del mapa
    const [mapEventFilter, setMapEventFilter] = useState<MapEventFilter>('all');
    const [mapShowRoute, setMapShowRoute] = useState(true);

    // Obtener vehículo y fecha desde filtros globales
    const selectedVehicleId = useMemo(() => {
        return filters.vehicles && filters.vehicles.length > 0 ? filters.vehicles[0] : '';
    }, [filters.vehicles]);

    const selectedDate = useMemo(() => {
        if (!filters.dateRange?.start || filters.dateRange.start === '') return null;
        try {
            const date = new Date(filters.dateRange.start + 'T00:00:00');
            return isNaN(date.getTime()) ? null : date;
        } catch {
            return null;
        }
    }, [filters.dateRange?.start]);

    // Obtener nombre del vehículo
    const vehicleName = useMemo(() => {
        return vehiclesList.find(v => v.id === selectedVehicleId)?.name || 'Vehículo Desconocido';
    }, [vehiclesList, selectedVehicleId]);

    // Cargar datos del día automáticamente cuando cambian los filtros
    const loadDailyReport = useCallback(async () => {
        if (!selectedVehicleId || !selectedDate) {
            // No mostrar error si no hay filtros, solo limpiar datos
            setMissions([]);
            setDailyKPIs(null);
            setComparison(null);
            setAiAnalysis(null);
            setError(null);
            return;
        }

        setLoading(true);
        setError(null);
        setMissions([]);
        setDailyKPIs(null);
        setComparison(null);
        setAiAnalysis(null);

        try {
            const dateStr = selectedDate.toISOString().split('T')[0];
            logger.info('Cargando informe diario operativo', {
                vehicleId: selectedVehicleId,
                date: dateStr
            });

            // 1. Cargar misiones del día
            const missionsResponse = await apiService.get<{ success: boolean; data: { missions: Mission[] } }>(
                '/api/sessions/daily-report',
                {
                    params: {
                        vehicleId: selectedVehicleId,
                        date: dateStr
                    }
                }
            );

            if (!missionsResponse.success || !missionsResponse.data) {
                throw new Error('No se pudieron cargar las misiones del día');
            }

            const responseData = missionsResponse.data as unknown as { missions: Mission[] };
            const loadedMissions = responseData.missions;
            setMissions(loadedMissions);

            // 2. Calcular KPIs del día
            const allEvents = loadedMissions.flatMap(m => m.events || []);
            const allRoutes = loadedMissions.flatMap(m => m.route || []);

            const totalDistance = loadedMissions.reduce((sum, m) => sum + (m.distance || 0), 0);
            const totalDuration = loadedMissions.reduce((sum, m) => sum + (m.duration || 0), 0);

            const speeds = allRoutes.map(r => r.speed).filter(s => s && s > 0 && s < 200);
            const avgSpeed = speeds.length > 0 ? speeds.reduce((a, b) => a + b, 0) / speeds.length : 0;
            const maxSpeed = speeds.length > 0 ? Math.max(...speeds) : 0;

            const severityCounts = {
                grave: allEvents.filter(e => e.severity?.toLowerCase() === 'grave' || e.severity?.toLowerCase() === 'critical').length,
                moderada: allEvents.filter(e => e.severity?.toLowerCase() === 'moderada' || e.severity?.toLowerCase() === 'medium').length,
                leve: allEvents.filter(e => e.severity?.toLowerCase() === 'leve' || e.severity?.toLowerCase() === 'low').length
            };

            // 2.1. Obtener métricas de claves operacionales
            let timeWithRotativo = 0;
            let timeWithKey2 = 0;
            let timeWithKey5 = 0;
            let rotativoPercentage = 0;

            try {
                const sessionIds = loadedMissions.map(m => m.sessionId);
                if (sessionIds.length > 0) {
                    // Obtener KPIs del día desde el endpoint de KPIs
                    const kpisResponse = await apiService.get<KpiSummaryData>(
                        '/api/kpis/summary',
                        {
                            params: {
                                from: `${dateStr}T00:00:00Z`,
                                to: `${dateStr}T23:59:59Z`,
                                vehicleIds: [selectedVehicleId]
                            }
                        }
                    );

                    if (kpisResponse.success && kpisResponse.data) {
                        const kpisData = kpisResponse.data;
                        const activity = kpisData.activity || {};
                        const states = kpisData.states || {};

                        // ✅ CORRECCIÓN: states.states es un array, no un objeto
                        // Buscar por clave usando find en lugar de acceso por índice
                        const stateIntervals = Array.isArray(states.states) ? states.states : [];
                        const clave2State = stateIntervals.find((s) => s.key === 2);
                        const clave3State = stateIntervals.find((s) => s.key === 3);
                        const clave5State = stateIntervals.find((s) => s.key === 5);

                        // Obtener tiempos de claves operacionales
                        timeWithKey2 = clave2State?.duration_seconds || 0;
                        timeWithKey5 = clave5State?.duration_seconds || 0;
                        timeWithRotativo = (activity.rotativo_on_seconds || 0);

                        // Calcular porcentaje de rotativo
                        const tiempoFueraParque = timeWithKey2 + timeWithKey5 + (clave3State?.duration_seconds || 0);
                        if (tiempoFueraParque > 0) {
                            rotativoPercentage = (timeWithRotativo / tiempoFueraParque) * 100;
                        }
                    }
                }
            } catch (kpisError) {
                logger.warn('Error obteniendo métricas de claves operacionales', { error: kpisError });
                // Continuar sin estas métricas
            }

            const stabilityPercentage = totalDuration > 0
                ? Math.max(0, Math.min(100, 100 - (severityCounts.grave * 12 + severityCounts.moderada * 6 + severityCounts.leve * 2)))
                : 0;

            const kpis: DailyKPIs = {
                totalDistanceKm: totalDistance,
                totalDurationSeconds: totalDuration,
                avgSpeed,
                maxSpeed,
                totalEvents: allEvents.length,
                severity: severityCounts,
                timeWithRotativo,
                timeWithKey2,
                timeWithKey5,
                stabilityPercentage,
                rotativoPercentage
            };

            setDailyKPIs(kpis);

            // 3. Comparar con días anteriores
            try {
                const comparisonResponse = await apiService.get<KpiSummaryData>(
                    '/api/kpis/summary',
                    {
                        params: {
                            from: new Date(selectedDate.getTime() - 7 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
                            to: new Date(selectedDate.getTime() - 1 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
                            vehicleIds: [selectedVehicleId]
                        }
                    }
                );

                if (comparisonResponse.success && comparisonResponse.data) {
                    const prev = comparisonResponse.data;
                    const comparisonDays = 7;
                    const prevKm = prev?.activity?.km_total ?? prev?.km_total ?? 0;
                    const prevEvents = prev?.stability?.total_events ?? prev?.totalEvents ?? 0;
                    const prevSpeed = prev?.activity?.average_speed ?? prev?.avgSpeed ?? 0;
                    const avgDistance = typeof prevKm === 'number' && comparisonDays > 0 ? prevKm / comparisonDays : totalDistance;
                    const avgEvents = typeof prevEvents === 'number' && comparisonDays > 0 ? prevEvents / comparisonDays : allEvents.length;
                    const avgSpeedPeriod = typeof prevSpeed === 'number' ? prevSpeed : avgSpeed;

                    const isAnomalous =
                        (avgDistance > 0 && (totalDistance > avgDistance * 1.5 || totalDistance < avgDistance * 0.5)) ||
                        (avgEvents > 0 && allEvents.length > avgEvents * 2);

                    setComparison({
                        isAnomalous,
                        comparisonDays,
                        differences: {
                            distance: totalDistance - avgDistance,
                            events: allEvents.length - avgEvents,
                            avgSpeed: avgSpeed - avgSpeedPeriod
                        },
                        message: isAnomalous
                            ? 'Este día presenta actividad inusual comparado con los últimos 7 días'
                            : 'Actividad normal comparada con los últimos 7 días'
                    });
                }
            } catch (comparisonError) {
                logger.warn('Error cargando comparación', { error: comparisonError });
                // No es crítico, continuar sin comparación
            }

            // 2.2. Cargar rutas y eventos de cada sesión y calcular métricas reales
            const missionsWithRoutes: Mission[] = [];
            for (const mission of loadedMissions) {
                try {
                    const routeResponse = await apiService.get<SessionRouteApiData>(
                        `/api/session-route/${mission.sessionId}`
                    );

                    if (routeResponse && routeResponse.success && routeResponse.data) {
                        const data = routeResponse.data;
                        const routePoints = (data.route || [])
                            .map((point) => {
                                const lat = point.lat;
                                const lng = point.lng ?? point.lon;
                                if (lat == null || lng == null || Number.isNaN(lat) || Number.isNaN(lng)) {
                                    return null;
                                }
                                return {
                                    lat,
                                    lng,
                                    speed: point.speed || 0,
                                    timestamp: point.timestamp
                                        ? new Date(point.timestamp).toISOString()
                                        : new Date().toISOString()
                                };
                            })
                            .filter((p): p is Mission['route'][number] => p !== null);

                        const events = (data.events || [])
                            .map((event, i): MissionEvent | null => {
                                const lat = event.lat;
                                const lng = event.lng ?? event.lon;
                                if (lat == null || lng == null || Number.isNaN(lat) || Number.isNaN(lng)) {
                                    return null;
                                }
                                return {
                                    id: event.id || `event-${mission.sessionId}-${i}`,
                                    lat,
                                    lng,
                                    type: event.type || 'unknown',
                                    severity: event.severity || 'leve',
                                    timestamp: event.timestamp
                                        ? new Date(event.timestamp).toISOString()
                                        : new Date().toISOString(),
                                    speed: event.speed
                                };
                            })
                            .filter((e): e is MissionEvent => e !== null);

                        // Calcular distancia desde GPS
                        let calculatedDistance = 0;
                        if (routePoints.length > 1) {
                            for (let i = 1; i < routePoints.length; i++) {
                                const prev = routePoints[i - 1];
                                const curr = routePoints[i];
                                if (prev.lat && prev.lng && curr.lat && curr.lng) {
                                    const R = 6371; // Radio de la Tierra en km
                                    const dLat = (curr.lat - prev.lat) * Math.PI / 180;
                                    const dLon = (curr.lng - prev.lng) * Math.PI / 180;
                                    const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
                                        Math.cos(prev.lat * Math.PI / 180) * Math.cos(curr.lat * Math.PI / 180) *
                                        Math.sin(dLon / 2) * Math.sin(dLon / 2);
                                    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
                                    calculatedDistance += R * c;
                                }
                            }
                        }

                        // Calcular duración desde timestamps
                        let calculatedDuration = mission.duration || 0;
                        if (routePoints.length > 0) {
                            const firstPoint = routePoints[0];
                            const lastPoint = routePoints[routePoints.length - 1];
                            if (firstPoint.timestamp && lastPoint.timestamp) {
                                const startTime = new Date(firstPoint.timestamp);
                                const endTime = new Date(lastPoint.timestamp);
                                calculatedDuration = Math.max(0, Math.floor((endTime.getTime() - startTime.getTime()) / 1000));
                            }
                        }

                        missionsWithRoutes.push({
                            ...mission,
                            distance: calculatedDistance > 0 ? calculatedDistance : (mission.distance || 0),
                            duration: calculatedDuration > 0 ? calculatedDuration : (mission.duration || 0),
                            route: routePoints,
                            events: events
                        });
                    } else {
                        // Si no hay ruta, usar la misión sin ruta
                        missionsWithRoutes.push(mission);
                    }
                } catch (routeError) {
                    logger.warn('Error cargando ruta de sesión', { sessionId: mission.sessionId, error: routeError });
                    // Continuar con la misión sin ruta
                    missionsWithRoutes.push(mission);
                }
            }

            // Recalcular KPIs con datos reales de rutas
            const allEventsReal = missionsWithRoutes.flatMap(m => m.events || []).filter(e => e.lat && e.lng);
            const allRoutesReal = missionsWithRoutes.flatMap(m => m.route || []);

            // Calcular distancia total desde las misiones (ya calculadas)
            const totalDistanceReal = missionsWithRoutes.reduce((sum, m) => sum + (m.distance || 0), 0);
            const totalDurationReal = missionsWithRoutes.reduce((sum, m) => sum + (m.duration || 0), 0);

            const speedsReal = allRoutesReal.map(r => r.speed).filter(s => s && s > 0 && s < 200);
            const avgSpeedReal = speedsReal.length > 0 ? speedsReal.reduce((a, b) => a + b, 0) / speedsReal.length : avgSpeed;
            const maxSpeedReal = speedsReal.length > 0 ? Math.max(...speedsReal) : maxSpeed;

            const severityCountsReal = {
                grave: allEventsReal.filter(e => e.severity?.toLowerCase() === 'grave' || e.severity?.toLowerCase() === 'critical').length,
                moderada: allEventsReal.filter(e => e.severity?.toLowerCase() === 'moderada' || e.severity?.toLowerCase() === 'medium').length,
                leve: allEventsReal.filter(e => e.severity?.toLowerCase() === 'leve' || e.severity?.toLowerCase() === 'low').length
            };

            // Actualizar KPIs con datos reales
            const kpisReal: DailyKPIs = {
                ...kpis,
                totalDistanceKm: totalDistanceReal,
                totalDurationSeconds: totalDurationReal,
                avgSpeed: avgSpeedReal,
                maxSpeed: maxSpeedReal,
                totalEvents: allEventsReal.length,
                severity: severityCountsReal
            };

            setMissions(missionsWithRoutes);
            setDailyKPIs(kpisReal);

            // 4. Generar análisis de IA
            try {
                const aiResponse = await apiService.post<{ success: boolean; data: AIAnalysis }>(
                    '/api/ai/analyze',
                    {
                        module: 'daily-report',
                        context: `Análisis del día ${dateStr} para vehículo ${selectedVehicleId}`,
                        data: {
                            missions: missionsWithRoutes,
                            kpis: kpisReal,
                            events: allEventsReal
                        },
                        analysisType: 'comprehensive',
                        depth: 'medium',
                        language: 'es'
                    }
                );

                if (aiResponse.success && aiResponse.data) {
                    const aiData = aiResponse.data as unknown as AIAnalysisApiPayload;
                    setAiAnalysis({
                        summary: aiData.explanation || aiData.summary || 'Análisis no disponible',
                        insights: aiData.insights || [],
                        recommendations: aiData.recommendations || []
                    });
                }
            } catch (aiError) {
                logger.warn('Error generando análisis de IA', { error: aiError });
                // Generar resumen mejorado si la IA falla
                const currentVehicleName = vehiclesList.find(v => v.id === selectedVehicleId)?.name || 'Vehículo Desconocido';

                // Análisis detallado sin IA
                const insights: Array<{ type: string; title: string; description: string; confidence: number }> = [];
                const recommendations: Array<{ priority: string; action: string; impact: string }> = [];

                // Analizar eventos críticos
                if (severityCountsReal.grave > 0) {
                    insights.push({
                        type: 'critical',
                        title: 'Eventos Críticos Detectados',
                        description: `Se detectaron ${severityCountsReal.grave} eventos críticos durante el día que requieren atención inmediata.`,
                        confidence: 1.0
                    });
                    recommendations.push({
                        priority: 'high',
                        action: 'Revisar eventos críticos en detalle',
                        impact: 'Identificar patrones de riesgo y tomar medidas correctivas'
                    });
                }

                // Analizar velocidad
                if (maxSpeedReal > 80) {
                    insights.push({
                        type: 'warning',
                        title: 'Velocidad Máxima Elevada',
                        description: `Se registró una velocidad máxima de ${maxSpeedReal.toFixed(1)} km/h.`,
                        confidence: 0.9
                    });
                }

                // Analizar uso de rotativo
                if (rotativoPercentage > 0) {
                    insights.push({
                        type: 'info',
                        title: 'Uso de Rotativo',
                        description: `El rotativo estuvo encendido ${formatDuration(timeWithRotativo)} (${rotativoPercentage.toFixed(1)}% del tiempo fuera de parque).`,
                        confidence: 0.95
                    });
                }

                // Analizar distancia
                if (totalDistanceReal > 100) {
                    insights.push({
                        type: 'info',
                        title: 'Alta Actividad',
                        description: `El vehículo recorrió ${formatDistance(totalDistanceReal)}, indicando un día de alta actividad operativa.`,
                        confidence: 0.9
                    });
                }

                const basicSummary = `El vehículo ${currentVehicleName} realizó ${missionsWithRoutes.length} ${missionsWithRoutes.length === 1 ? 'misión' : 'misiones'} el día ${dateStr}. ` +
                    `Recorrió ${formatDistance(totalDistanceReal)} en ${formatDuration(totalDurationReal)}. ` +
                    `Velocidad promedio: ${avgSpeedReal.toFixed(1)} km/h, máxima: ${maxSpeedReal.toFixed(1)} km/h. ` +
                    `Se detectaron ${allEventsReal.length} eventos: ${severityCountsReal.grave} graves, ${severityCountsReal.moderada} moderadas y ${severityCountsReal.leve} leves. ` +
                    (timeWithRotativo > 0 ? `Tiempo con rotativo: ${formatDuration(timeWithRotativo)}. ` : '') +
                    (timeWithKey2 > 0 ? `Tiempo en emergencia (Clave 2): ${formatDuration(timeWithKey2)}. ` : '');

                setAiAnalysis({
                    summary: basicSummary,
                    insights: insights,
                    recommendations: recommendations
                });
            }

            logger.info('Informe diario cargado exitosamente', {
                missions: missionsWithRoutes.length,
                events: allEventsReal.length,
                routes: allRoutesReal.length,
                kpis: kpisReal
            });

        } catch (err: unknown) {
            const errorMessage = err instanceof Error ? err.message : 'Error cargando informe diario';
            logger.error('Error cargando informe diario', { error: err, vehicleId: selectedVehicleId, date: selectedDate });
            setError(errorMessage);
        } finally {
            setLoading(false);
        }
    }, [selectedVehicleId, selectedDate, vehiclesList]);

    // Cargar automáticamente cuando cambian los filtros
    useEffect(() => {
        if (selectedVehicleId && selectedDate) {
            loadDailyReport();
        }
    }, [selectedVehicleId, selectedDate, loadDailyReport]);

    // Calcular centro del mapa desde todas las rutas
    const mapCenter = useMemo(() => {
        const allPoints = missions.flatMap(m => m.route || []);
        if (allPoints.length === 0) return [40.4168, -3.7038] as [number, number]; // Madrid por defecto

        const avgLat = allPoints.reduce((sum, p) => sum + p.lat, 0) / allPoints.length;
        const avgLng = allPoints.reduce((sum, p) => sum + p.lng, 0) / allPoints.length;
        return [avgLat, avgLng] as [number, number];
    }, [missions]);

    // Agregar todas las rutas y eventos para el mapa
    const allRoutePoints = useMemo(() => {
        return missions.flatMap((mission, index) =>
            (mission.route || []).map(point => ({
                ...point,
                sessionId: mission.sessionId,
                missionIndex: index
            }))
        );
    }, [missions]);

    const allEventPoints = useMemo(() => {
        const allEvents = missions.flatMap(mission => mission.events || [])
            .filter(event => event.lat && event.lng && !isNaN(event.lat) && !isNaN(event.lng));

        // Aplicar filtro de severidad
        if (mapEventFilter === 'all') {
            return allEvents;
        }

        return allEvents.filter(event => {
            const severity = (event.severity || '').toLowerCase();
            switch (mapEventFilter) {
                case 'critical':
                    return severity === 'grave' || severity === 'critical';
                case 'moderate':
                    return severity === 'moderada' || severity === 'medium';
                case 'light':
                    return severity === 'leve' || severity === 'low';
                default:
                    return true;
            }
        });
    }, [missions, mapEventFilter]);

    // Exportar a PDF
    const handleExportPDF = useCallback(async () => {
        if (!selectedVehicleId || !selectedDate || !dailyKPIs) {
            return;
        }

        const exportOptions = getOptions();
        try {
            logger.info('Exportando informe diario a PDF', {
                vehicleId: selectedVehicleId,
                date: selectedDate.toISOString().split('T')[0]
            });

            const vehicleName = vehiclesList.find(v => v.id === selectedVehicleId)?.name || 'Vehículo Desconocido';
            const dateStr = selectedDate.toISOString().split('T')[0];

            // Capturar mapa (similar a useRouteExportFunction)
            let mapImage: string | null = null;
            try {
                const mapElement = document.querySelector('.leaflet-container');
                if (mapElement && allRoutePoints.length > 0) {
                    const win = getSessionsMapWindow();
                    let leafletMap: PdfCaptureLeafletMap | undefined = win.sessionsRouteMap;
                    if (!leafletMap && win.L?.map?._instances) {
                        const allMaps = win.L.map._instances;
                        for (const map of allMaps) {
                            const container = map.getContainer();
                            if (mapElement && (container === mapElement || container.contains(mapElement as Node))) {
                                leafletMap = map;
                                break;
                            }
                        }
                    }

                    // Ajustar mapa a los bounds
                    if (leafletMap && win.L) {
                        const validPoints = allRoutePoints.filter(
                            (p) =>
                                p.lat &&
                                p.lng &&
                                !isNaN(p.lat) &&
                                !isNaN(p.lng) &&
                                p.lat >= -90 &&
                                p.lat <= 90 &&
                                p.lng >= -180 &&
                                p.lng <= 180
                        );

                        if (validPoints.length > 0) {
                            const bounds = win.L.latLngBounds(
                                validPoints.map((p) => [p.lat, p.lng] as [number, number])
                            );
                            if (bounds.isValid()) {
                                leafletMap.fitBounds(bounds.pad(0.1), {
                                    padding: [50, 50],
                                    animate: false,
                                    maxZoom: 15
                                });
                                leafletMap.invalidateSize();
                                await new Promise(resolve => setTimeout(resolve, 1000));
                            }
                        }
                    }

                    // Capturar usando el sistema de múltiples métodos
                    const { captureWithAllMethods } = await import('../../utils/mapCaptureMethods');
                    const routePoints = allRoutePoints.map((p) => ({
                        lat: p.lat,
                        lng: p.lng
                    }));
                    const events = allEventPoints
                        .map((e) => ({
                            lat: e.lat,
                            lng: e.lng,
                            type: e.type,
                            severity: e.severity
                        }))
                        .filter((e) => e.lat && e.lng);

                    mapImage = await captureWithAllMethods(
                        routePoints,
                        events,
                        {
                            width: 1200,
                            height: 800,
                            padding: 50,
                            mapElement: mapElement as HTMLElement || null,
                            leafletMap: (leafletMap || null) as import('leaflet').Map | null
                        }
                    );

                    if (mapImage) {
                        logger.info('Mapa capturado exitosamente para PDF');
                    }
                }
            } catch (mapError) {
                logger.warn('Error capturando mapa para PDF', { error: mapError });
                // Continuar sin mapa
            }

            // Preparar KPIs para exportación
            const kpisForExport = [
                {
                    title: 'Distancia Total',
                    value: `${formatDistance(dailyKPIs.totalDistanceKm)}`,
                    category: 'info' as const,
                    description: 'Distancia total recorrida durante el día'
                },
                {
                    title: 'Tiempo Operativo',
                    value: formatDuration(dailyKPIs.totalDurationSeconds),
                    category: 'info' as const,
                    description: 'Tiempo total de operación del vehículo'
                },
                {
                    title: 'Velocidad Promedio',
                    value: `${dailyKPIs.avgSpeed.toFixed(1)} km/h`,
                    category: 'info' as const,
                    description: 'Velocidad promedio durante el día'
                },
                {
                    title: 'Velocidad Máxima',
                    value: `${dailyKPIs.maxSpeed.toFixed(1)} km/h`,
                    category: 'warning' as const,
                    description: 'Velocidad máxima registrada'
                },
                {
                    title: 'Tiempo con Rotativo',
                    value: formatDuration(dailyKPIs.timeWithRotativo),
                    category: 'info' as const,
                    description: `Tiempo con rotativo encendido (${dailyKPIs.rotativoPercentage?.toFixed(1) || 0}% del tiempo fuera de parque)`
                },
                {
                    title: 'Tiempo Clave 2 (Emergencia)',
                    value: formatDuration(dailyKPIs.timeWithKey2),
                    category: 'warning' as const,
                    description: 'Tiempo en emergencia con rotativo'
                },
                {
                    title: 'Tiempo Clave 5 (Fuera sin Rotativo)',
                    value: formatDuration(dailyKPIs.timeWithKey5),
                    category: 'info' as const,
                    description: 'Tiempo fuera de parque sin rotativo'
                },
                {
                    title: 'Eventos Totales',
                    value: dailyKPIs.totalEvents.toString(),
                    category: dailyKPIs.totalEvents > 0 ? 'danger' as const : 'success' as const,
                    description: `Graves: ${dailyKPIs.severity.grave}, Moderadas: ${dailyKPIs.severity.moderada}, Leves: ${dailyKPIs.severity.leve}`
                }
            ];

            // Preparar secciones
            const sections = [];

            if (aiAnalysis?.summary) {
                sections.push({
                    title: 'Resumen Inteligente',
                    content: aiAnalysis.summary,
                    type: 'text' as const
                });
            }

            if (missions.length > 0) {
                const missionsText = missions.map((m, idx) => {
                    const missionEvents = m.events || [];
                    const eventsBySeverity = {
                        grave: missionEvents.filter(
                            (e) => e.severity?.toLowerCase() === 'grave' || e.severity?.toLowerCase() === 'critical'
                        ).length,
                        moderada: missionEvents.filter(
                            (e) => e.severity?.toLowerCase() === 'moderada' || e.severity?.toLowerCase() === 'medium'
                        ).length,
                        leve: missionEvents.filter(
                            (e) => e.severity?.toLowerCase() === 'leve' || e.severity?.toLowerCase() === 'low'
                        ).length
                    };
                    return `Misión ${idx + 1}:\n` +
                        `Período: ${formatTimestamp(m.startTime)} - ${formatTimestamp(m.endTime)}\n` +
                        `Duración: ${formatDuration(m.duration)}\n` +
                        `Distancia: ${formatDistance(m.distance)}\n` +
                        `Eventos: ${missionEvents.length} (${eventsBySeverity.grave} graves, ${eventsBySeverity.moderada} moderadas, ${eventsBySeverity.leve} leves)\n` +
                        (m.narrative ? `Descripción: ${m.narrative}` : '');
                }).join('\n\n');

                sections.push({
                    title: 'Misiones del Día',
                    content: missionsText,
                    type: 'text' as const
                });
            }

            // Añadir detalles de eventos si hay
            const allEventsForPDF = missions.flatMap(m => m.events || []);
            if (allEventsForPDF.length > 0) {
                const eventsText = allEventsForPDF.map((e, idx: number) =>
                    `Evento ${idx + 1}:\n` +
                    `Tipo: ${e.type || 'Desconocido'}\n` +
                    `Severidad: ${e.severity || 'leve'}\n` +
                    `Fecha: ${formatTimestamp(e.timestamp)}\n` +
                    (e.speed ? `Velocidad: ${e.speed.toFixed(1)} km/h\n` : '')
                ).join('\n\n');

                sections.push({
                    title: 'Detalle de Eventos',
                    content: eventsText,
                    type: 'text' as const
                });
            }

interface ExportData {
    tabName: string;
    tabIndex: number;
    subtitle: string;
    description: string;
    kpis: typeof kpisForExport;
    sections: { title: string; content: string; type: 'text' }[];
    mapData?: {
        image: string;
        title: string;
        description: string;
    };
    exportOptions: ReturnType<typeof getOptions>;
    filters: {
        vehicle: string;
        date: string;
    };
}

            // Preparar datos de exportación (respetar opciones de Exportación Avanzada)
            const exportData: EnhancedTabExportData = {
                tabName: 'Informe Diario Operativo',
                tabIndex: 7,
                subtitle: `${vehicleName} - ${dateStr}`,
                description: `Informe operativo completo del día ${dateStr} para el vehículo ${vehicleName}`,
                kpis: exportOptions.includeKPIs !== false ? kpisForExport : [],
                sections: sections,
                mapData: exportOptions.includeMaps !== false && mapImage ? {
                    image: mapImage,
                    title: 'Mapa Unificado del Día',
                    description: 'Recorridos y eventos del día'
                } as unknown as import('../../services/enhancedPDFExportService').MapExportData : undefined,
                exportOptions,
                filters: {
                    vehicle: vehicleName,
                    date: dateStr
                } as unknown as import('../../services/enhancedPDFExportService').FilterData
            };

            await exportEnhancedTabToPDF(exportData);

            logger.info('Informe diario exportado exitosamente');
        } catch (err) {
            logger.error('Error exportando informe diario', { error: err });
        }
    }, [selectedVehicleId, selectedDate, dailyKPIs, missions, aiAnalysis, vehiclesList, exportEnhancedTabToPDF, getOptions, allRoutePoints, allEventPoints]);

    return (
        <Box sx={{ p: 0 }}>
            {/* La barra de filtros ahora viene del MainLayout centralizado */}
            {/* Contenido del informe */}
            <Box sx={{ p: 3, pt: 1 }}>
                {/* Botón de exportar PDF si hay datos */}
                {dailyKPIs && (
                    <Box sx={{ mb: 2, display: 'flex', justifyContent: 'flex-end' }}>
                        <Button
                            variant="contained"
                            onClick={handleExportPDF}
                            startIcon={<Download />}
                            disabled={loading}
                        >
                            Exportar Informe PDF
                        </Button>
                    </Box>
                )}

                {/* Error */}
                {error && (
                    <Alert severity="error" sx={{ mb: 3 }} onClose={() => setError(null)}>
                        {error}
                    </Alert>
                )}

                {/* Contenido del informe */}
                {loading && (
                    <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', p: 4, gap: 2 }}>
                        <CircularProgress />
                        <Typography variant="body1" fontWeight={600} color="text.secondary" sx={{ textAlign: 'center', maxWidth: '100%', whiteSpace: 'normal' }}>
                            Preparando informe diario operativo
                        </Typography>
                        <Typography variant="body2" color="text.secondary" sx={{ textAlign: 'center', maxWidth: '100%' }}>
                            KPIs, mapa y resumen…
                        </Typography>
                    </Box>
                )}

                {!loading && dailyKPIs && (
                    <>
                        {/* Tabs de secciones */}
                        <Paper sx={{ mb: 3 }}>
                            <Tabs
                                value={activeSection}
                                onChange={(_, newValue) => setActiveSection(newValue)}
                                variant="scrollable"
                                scrollButtons="auto"
                            >
                                <Tab icon={<Timeline />} label="Línea de Tiempo" iconPosition="start" />
                                <Tab icon={<MapIcon />} label="Mapa Unificado" iconPosition="start" />
                                <Tab icon={<Assessment />} label="KPIs del Día" iconPosition="start" />
                                <Tab icon={<Description />} label="Resumen Inteligente" iconPosition="start" />
                            </Tabs>
                        </Paper>

                        {/* Sección: Línea de Tiempo */}
                        {activeSection === 0 && (
                            <Card>
                                <CardContent>
                                    <Typography variant="h6" gutterBottom>
                                        Línea de Tiempo del Día
                                    </Typography>
                                    <Divider sx={{ my: 2 }} />
                                    {missions.length === 0 ? (
                                        <Alert severity="info">No hay misiones registradas para este día</Alert>
                                    ) : (
                                        missions.map((mission, index) => (
                                            <Box key={mission.id} sx={{ mb: 3 }}>
                                                <Box sx={{ display: 'flex', alignItems: 'center', mb: 1 }}>
                                                    <Chip
                                                        label={`Misión ${index + 1}`}
                                                        color="primary"
                                                        size="small"
                                                        sx={{ mr: 1 }}
                                                    />
                                                    <Typography variant="subtitle2" color="text.secondary">
                                                        {formatTimestamp(mission.startTime)} - {formatTimestamp(mission.endTime)}
                                                    </Typography>
                                                </Box>
                                                <Typography variant="body2" sx={{ mb: 1, fontStyle: 'italic' }}>
                                                    {mission.narrative}
                                                </Typography>
                                                <Box sx={{ display: 'flex', gap: 1, mb: 1 }}>
                                                    <Chip
                                                        label={`${formatDistance(mission.distance)}`}
                                                        size="small"
                                                        variant="outlined"
                                                    />
                                                    <Chip
                                                        label={`${formatDuration(mission.duration)}`}
                                                        size="small"
                                                        variant="outlined"
                                                    />
                                                    <Chip
                                                        label={`${mission.events?.length || 0} eventos`}
                                                        size="small"
                                                        variant="outlined"
                                                        color={mission.events?.length > 0 ? 'error' : 'default'}
                                                    />
                                                </Box>
                                                {mission.timeline && mission.timeline.length > 0 && (
                                                    <Box sx={{ pl: 2, borderLeft: `2px solid ${theme.palette.divider}` }}>
                                                        {mission.timeline.map((item, idx) => (
                                                            <Box key={`timeline-${mission.id}-${idx}`} sx={{ mb: 1 }}>
                                                                <Typography variant="caption" color="text.secondary">
                                                                    {formatTimestamp(item.timestamp)}
                                                                </Typography>
                                                                <Typography variant="body2">
                                                                    {item.description}
                                                                </Typography>
                                                            </Box>
                                                        ))}
                                                    </Box>
                                                )}
                                            </Box>
                                        ))
                                    )}
                                </CardContent>
                            </Card>
                        )}

                        {/* Sección: Mapa Unificado */}
                        {activeSection === 1 && (
                            <Card>
                                <CardContent>
                                    <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
                                        <Typography variant="h6">
                                            Mapa Unificado del Día
                                        </Typography>
                                        <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
                                            <FormControl size="small" sx={{ minWidth: 150 }}>
                                                <InputLabel>Filtrar Eventos</InputLabel>
                                                <Select
                                                    value={mapEventFilter}
                                                    label="Filtrar Eventos"
                                                    onChange={(e) =>
                                                        setMapEventFilter(e.target.value as MapEventFilter)
                                                    }
                                                >
                                                    <MenuItem value="all">Todos</MenuItem>
                                                    <MenuItem value="critical">Solo Críticos</MenuItem>
                                                    <MenuItem value="moderate">Solo Moderados</MenuItem>
                                                    <MenuItem value="light">Solo Leves</MenuItem>
                                                </Select>
                                            </FormControl>
                                            <FormControlLabel
                                                control={
                                                    <Switch
                                                        checked={mapShowRoute}
                                                        onChange={(e) => setMapShowRoute(e.target.checked)}
                                                    />
                                                }
                                                label="Mostrar Ruta"
                                            />
                                        </Box>
                                    </Box>
                                    <Divider sx={{ my: 2 }} />
                                    <Box sx={{ height: '600px', borderRadius: 1, overflow: 'hidden' }}>
                                        <RouteMapComponent
                                            center={mapCenter}
                                            zoom={13}
                                            height="600px"
                                            route={mapShowRoute ? allRoutePoints : []}
                                            events={allEventPoints}
                                            vehicleName={vehicleName}
                                        />
                                    </Box>
                                </CardContent>
                            </Card>
                        )}

                        {/* Sección: KPIs del Día */}
                        {activeSection === 2 && (
                            <Grid container spacing={2}>
                                <Grid item xs={12}>
                                    <Card>
                                        <CardContent>
                                            <Typography variant="h6" gutterBottom>
                                                KPIs del Día
                                            </Typography>
                                            <Divider sx={{ my: 2 }} />
                                            <Grid container spacing={2}>
                                                <Grid item xs={6} md={3}>
                                                    <Paper sx={{ p: 2, textAlign: 'center' }}>
                                                        <Typography variant="h4" color="primary">
                                                            {formatDistance(dailyKPIs.totalDistanceKm)}
                                                        </Typography>
                                                        <Typography variant="body2" color="text.secondary">
                                                            Distancia Total
                                                        </Typography>
                                                    </Paper>
                                                </Grid>
                                                <Grid item xs={6} md={3}>
                                                    <Paper sx={{ p: 2, textAlign: 'center' }}>
                                                        <Typography variant="h4" color="primary">
                                                            {formatDuration(dailyKPIs.totalDurationSeconds)}
                                                        </Typography>
                                                        <Typography variant="body2" color="text.secondary">
                                                            Tiempo Operativo
                                                        </Typography>
                                                    </Paper>
                                                </Grid>
                                                <Grid item xs={6} md={3}>
                                                    <Paper sx={{ p: 2, textAlign: 'center' }}>
                                                        <Typography variant="h4" color="primary">
                                                            {dailyKPIs.avgSpeed.toFixed(1)} km/h
                                                        </Typography>
                                                        <Typography variant="body2" color="text.secondary">
                                                            Velocidad Promedio
                                                        </Typography>
                                                    </Paper>
                                                </Grid>
                                                <Grid item xs={6} md={3}>
                                                    <Paper sx={{ p: 2, textAlign: 'center' }}>
                                                        <Typography variant="h4" color="error">
                                                            {dailyKPIs.totalEvents}
                                                        </Typography>
                                                        <Typography variant="body2" color="text.secondary">
                                                            Eventos Totales
                                                        </Typography>
                                                    </Paper>
                                                </Grid>
                                                <Grid item xs={12} md={6}>
                                                    <Paper sx={{ p: 2, textAlign: 'center' }}>
                                                        <Typography variant="h5" color="warning.main">
                                                            {formatDuration(dailyKPIs.timeWithKey2)}
                                                        </Typography>
                                                        <Typography variant="body2" color="text.secondary">
                                                            Tiempo Clave 2 (Emergencia)
                                                        </Typography>
                                                    </Paper>
                                                </Grid>
                                                <Grid item xs={12} md={6}>
                                                    <Paper sx={{ p: 2, textAlign: 'center' }}>
                                                        <Typography variant="h5" color="info.main">
                                                            {formatDuration(dailyKPIs.timeWithKey5)}
                                                        </Typography>
                                                        <Typography variant="body2" color="text.secondary">
                                                            Tiempo Clave 5 (Fuera sin Rotativo)
                                                        </Typography>
                                                    </Paper>
                                                </Grid>
                                                <Grid item xs={12} md={6}>
                                                    <Paper sx={{ p: 2, textAlign: 'center' }}>
                                                        <Typography variant="h5" color="success.main">
                                                            {formatDuration(dailyKPIs.timeWithRotativo)}
                                                        </Typography>
                                                        <Typography variant="body2" color="text.secondary">
                                                            Tiempo con Rotativo ({dailyKPIs.rotativoPercentage?.toFixed(1) || 0}%)
                                                        </Typography>
                                                    </Paper>
                                                </Grid>
                                                <Grid item xs={12} md={6}>
                                                    <Paper sx={{ p: 2, textAlign: 'center' }}>
                                                        <Typography variant="h5" color={dailyKPIs.totalEvents > 0 ? 'error.main' : 'success.main'}>
                                                            {dailyKPIs.totalEvents}
                                                        </Typography>
                                                        <Typography variant="body2" color="text.secondary">
                                                            Eventos Totales
                                                        </Typography>
                                                    </Paper>
                                                </Grid>
                                                <Grid item xs={12}>
                                                    <Divider sx={{ my: 2 }} />
                                                    <Typography variant="subtitle1" gutterBottom>
                                                        Eventos por Severidad
                                                    </Typography>
                                                    <Box sx={{ display: 'flex', gap: 1 }}>
                                                        <Chip
                                                            label={`${dailyKPIs.severity.grave} Graves`}
                                                            color="error"
                                                        />
                                                        <Chip
                                                            label={`${dailyKPIs.severity.moderada} Moderadas`}
                                                            color="warning"
                                                        />
                                                        <Chip
                                                            label={`${dailyKPIs.severity.leve} Leves`}
                                                            color="info"
                                                        />
                                                    </Box>
                                                </Grid>
                                                {comparison && (
                                                    <Grid item xs={12}>
                                                        <Divider sx={{ my: 2 }} />
                                                        <Alert
                                                            severity={comparison.isAnomalous ? 'warning' : 'info'}
                                                            icon={<CompareArrows />}
                                                        >
                                                            <Typography variant="subtitle2">
                                                                {comparison.message}
                                                            </Typography>
                                                        </Alert>
                                                    </Grid>
                                                )}
                                            </Grid>
                                        </CardContent>
                                    </Card>
                                </Grid>
                            </Grid>
                        )}

                        {/* Sección: Resumen Inteligente */}
                        {activeSection === 3 && (
                            <Card>
                                <CardContent>
                                    <Typography variant="h6" gutterBottom>
                                        Resumen Inteligente
                                    </Typography>
                                    <Divider sx={{ my: 2 }} />
                                    {aiAnalysis ? (
                                        <>
                                            <Typography variant="body1" paragraph>
                                                {aiAnalysis.summary}
                                            </Typography>
                                            {aiAnalysis.insights && aiAnalysis.insights.length > 0 && (
                                                <>
                                                    <Typography variant="subtitle1" sx={{ mt: 3, mb: 1 }}>
                                                        Insights Detectados
                                                    </Typography>
                                                    {aiAnalysis.insights.map((insight, idx) => (
                                                        <Alert key={`insight-${idx}-${String(insight?.title ?? insight).slice(0, 50)}`} severity="info" sx={{ mb: 1 }}>
                                                            <Typography variant="subtitle2">{insight.title}</Typography>
                                                            <Typography variant="body2">{insight.description}</Typography>
                                                        </Alert>
                                                    ))}
                                                </>
                                            )}
                                            {aiAnalysis.recommendations && aiAnalysis.recommendations.length > 0 && (
                                                <>
                                                    <Typography variant="subtitle1" sx={{ mt: 3, mb: 1 }}>
                                                        Recomendaciones
                                                    </Typography>
                                                    {aiAnalysis.recommendations.map((rec, idx) => (
                                                        <Alert key={`rec-${idx}-${String((rec as { title?: string; action?: string; impact?: string })?.title ?? rec).slice(0, 50)}`} severity="warning" sx={{ mb: 1 }}>
                                                            <Typography variant="subtitle2">{(rec as { action?: string }).action}</Typography>
                                                            <Typography variant="body2">{(rec as { impact?: string }).impact}</Typography>
                                                        </Alert>
                                                    ))}
                                                </>
                                            )}
                                        </>
                                    ) : (
                                        <Alert severity="info">
                                            El análisis inteligente no está disponible. Los datos se están procesando.
                                        </Alert>
                                    )}
                                </CardContent>
                            </Card>
                        )}
                    </>
                )}

                {/* Estado inicial */}
                {!loading && !dailyKPIs && !error && (
                    <Card>
                        <CardContent>
                            <Box sx={{ textAlign: 'center', py: 4 }}>
                                <Assessment sx={{ fontSize: 64, color: 'text.secondary', mb: 2 }} />
                                <Typography variant="h6" color="text.secondary" gutterBottom>
                                    Informe Diario Operativo
                                </Typography>
                                <Typography variant="body2" color="text.secondary">
                                    Selecciona un vehículo y una fecha en los filtros superiores para ver el resumen completo del día.
                                </Typography>
                            </Box>
                        </CardContent>
                    </Card>
                )}
            </Box>
        </Box>
    );
};

