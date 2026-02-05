/**
 * SessionsSimpleView - Versión Simple de Sesiones y Recorridos
 * 
 * Layout: Mapa izquierda (2/3), Ranking derecha (1/3)
 * Estructura igual a SpeedAnalysisTab y Puntos Negros
 * Usa GlobalFiltersBar y SelectedFiltersBar para unificar estética
 * 
 * @version 5.0
 * @date 2026-01-22
 */

import { MapIcon } from '@heroicons/react/24/outline';
import { CircularProgress, Typography } from '@mui/material';
import React, { useEffect, useMemo, useState } from 'react';
import { FixedSizeList } from 'react-window';
import { SEVERITY_COLORS_SPEED, SEVERITY_COLORS_STABILITY } from '../../constants/severityColors';
import { useAuth } from '../../contexts/AuthContext';
import { useGlobalFilters } from '../../hooks/useGlobalFilters';
import { apiService } from '../../services/api';
import { logger } from '../../utils/logger';
import SelectedFiltersBar from '../filters/SelectedFiltersBar';
import RouteMapComponent from '../maps/RouteMapComponent';

interface Session {
    id: string;
    vehicleId: string;
    vehicleName: string;
    startTime: string;
    endTime: string;
    duration: string;
    distance: number;
    status: 'completed' | 'active' | 'interrupted';
    stabilityEventsCount: number;
    speedEventsCount: number;
    // Desglose por severidad
    stabilityBySeverity?: {
        grave: number;
        moderada: number;
        leve: number;
    };
    speedBySeverity?: {
        grave: number;
        moderada: number;
        leve: number;
    };
}

type SortOption = 'default' | 'duration' | 'distance' | 'stability' | 'speed';

export const SessionsSimpleView: React.FC = () => {
    const { user } = useAuth();
    const { filters, vehicles } = useGlobalFilters();
    const [sessions, setSessions] = useState<Session[]>([]);
    const [selectedSessionId, setSelectedSessionId] = useState<string>('');
    const [sessionsLoading, setSessionsLoading] = useState(false);
    const [sortBy, setSortBy] = useState<SortOption>('default');
    const [routeData, setRouteData] = useState<{
        route: Array<{ lat: number; lng: number; speed: number; timestamp: Date }>;
        events: Array<{ id: string; lat: number; lng: number; type: string; severity: string; timestamp: Date; eventType?: 'stability' | 'speed' }>;
        session: any;
        stats: {
            validRoutePoints: number;
            validEvents: number;
            totalGpsPoints: number;
            totalEvents: number;
        };
    } | null>(null);
    const [loadingRoute, setLoadingRoute] = useState(false);

    // Mapa de vehículos para obtener nombres
    const vehicleMap = useMemo(() => {
        const map = new Map<string, string>();
        vehicles.forEach(v => {
            map.set(v.id, v.name || v.identifier || v.id);
        });
        return map;
    }, [vehicles]);

    // Formatear duración
    const formatDuration = (seconds: number): string => {
        if (!seconds || isNaN(seconds) || seconds < 0) return '00:00';
        const hours = Math.floor(seconds / 3600);
        const minutes = Math.floor((seconds % 3600) / 60);
        return `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}`;
    };

    // Cargar sesiones cuando cambien los filtros
    useEffect(() => {
        let cancelled = false;
        const loadSessions = async () => {
            const vehicleIds = filters.vehicles && filters.vehicles.length > 0 ? filters.vehicles : [];
            let startDate = filters.dateRange?.start;
            let endDate = filters.dateRange?.end;
            // Si solo hay fecha inicio (ej. un día concreto), usar el mismo día como fin para no cargar sesiones de días posteriores
            if (startDate && !endDate) {
                endDate = startDate;
            }

            if (vehicleIds.length === 0 && !startDate) {
                setSessions([]);
                return;
            }

            setSessionsLoading(true);
            try {
                let queryParams = '';
                if (vehicleIds.length === 1) {
                    queryParams += `vehicleId=${vehicleIds[0]}`;
                } else if (vehicleIds.length > 1) {
                    queryParams += `vehicleIds=${vehicleIds.join(',')}`;
                }
                if (startDate) queryParams += `${queryParams ? '&' : ''}startDate=${startDate}`;
                if (endDate) queryParams += `${queryParams ? '&' : ''}endDate=${endDate}`;
                queryParams += `${queryParams ? '&' : ''}limit=300`;

                logger.info('🔍 Cargando sesiones:', { vehicleIds, startDate, endDate });
                const response = await apiService.get(`/api/sessions?${queryParams}`);

                if (response.success && response.data && Array.isArray(response.data)) {
                    // Incluir todas las sesiones (también con 0 GPS) para no perder eventos de estabilidad en sesiones sin ruta
                    const rawSessions = (response.data as any[]);
                    const listSessionIds = rawSessions.map((s: any) => s.id).filter(Boolean);

                    // Pedir estabilidad solo para las sesiones que vamos a mostrar (misma lista que getSessions)
                    let rankingResponse: any = { success: false, data: null };
                    if (listSessionIds.length > 0) {
                        const rankParams = new URLSearchParams();
                        rankParams.set('sessionIds', listSessionIds.join(','));
                        if (vehicleIds.length === 1) rankParams.set('vehicleIds', vehicleIds[0]);
                        else if (vehicleIds.length > 1) rankParams.set('vehicleIds', vehicleIds.join(','));
                        if (startDate) rankParams.set('startDate', startDate);
                        if (endDate) rankParams.set('endDate', endDate);
                        rankingResponse = await apiService.get(`/api/sessions/ranking?${rankParams.toString()}`).catch(() => ({ success: false, data: null }));
                    }

                    const stabilityBySessionId = new Map<string, { totalEvents: number; grave: number; moderada: number; leve: number }>();
                    const rankingOk = rankingResponse && (rankingResponse as any).success !== false;
                    const rankingData = rankingOk ? ((rankingResponse as any)?.data ?? rankingResponse) : null;
                    const rankingList = Array.isArray(rankingData?.ranking) ? rankingData.ranking : [];
                    rankingList.forEach((r: any) => {
                        const sid = r.sessionId ?? r.session_id;
                        if (sid) {
                            stabilityBySessionId.set(sid, {
                                totalEvents: r.totalEvents ?? 0,
                                grave: r.grave ?? 0,
                                moderada: r.moderada ?? 0,
                                leve: r.leve ?? 0
                            });
                        }
                    });
                    const usedRanking = rankingList.length > 0 && stabilityBySessionId.size > 0;
                    logger.info('📊 Estabilidad:', { fromRanking: usedRanking, listSessionIds: listSessionIds.length, totalRankingEntries: rankingList.length, sessionsWithStability: stabilityBySessionId.size });

                    // Procesar sesiones (misma lista que rawSessions, ya filtrada por pointsCount)
                    const processedSessions: Session[] = rawSessions.map((session: any) => {
                            const startTime = session.startedAt || session.startTime;
                            const endTime = session.endedAt || session.endTime;

                            // Calcular duración
                            let durationSeconds = 0;
                            if (session.summary?.durationMinutes) {
                                durationSeconds = session.summary.durationMinutes * 60;
                            } else if (startTime && endTime) {
                                const start = new Date(startTime);
                                const end = new Date(endTime);
                                if (!isNaN(start.getTime()) && !isNaN(end.getTime()) && end > start) {
                                    durationSeconds = Math.floor((end.getTime() - start.getTime()) / 1000);
                                }
                            }

                            // Obtener nombre del vehículo
                            const vehicleName = vehicleMap.get(session.vehicleId) ||
                                `Vehículo ${session.vehicleId?.substring(0, 8) || 'N/A'}`;

                            const stabilityFromRanking = stabilityBySessionId.get(session.id);
                            const stabilityEventsCount = stabilityFromRanking?.totalEvents ?? 0;
                            const stabilityBySeverity = stabilityFromRanking
                                ? { grave: stabilityFromRanking.grave, moderada: stabilityFromRanking.moderada, leve: stabilityFromRanking.leve }
                                : { grave: 0, moderada: 0, leve: 0 };

                            return {
                                id: session.id,
                                vehicleId: session.vehicleId,
                                vehicleName: vehicleName,
                                startTime: startTime || '',
                                endTime: endTime || '',
                                duration: formatDuration(durationSeconds),
                                distance: session.summary?.km ?? 0,
                                status: session.status || 'completed',
                                stabilityEventsCount,
                                stabilityBySeverity,
                                speedEventsCount: 0,
                                _needStabilityFallback: !usedRanking
                            };
                        });

                    // Cargar velocidad y, si el ranking no devolvió datos, obtener estabilidad por session-route (fallback)
                    const sessionsWithEvents = await Promise.all(
                        processedSessions.map(async (session) => {
                            try {
                                let stabilityCount = session.stabilityEventsCount;
                                let stabilityBySeverity = session.stabilityBySeverity ?? { grave: 0, moderada: 0, leve: 0 };
                                if ((session as any)._needStabilityFallback) {
                                    try {
                                        const routeRes = await apiService.get(`/api/session-route/${session.id}`).catch(() => null);
                                        const payload = routeRes?.data ?? routeRes;
                                        const routePayloadData = payload?.data ?? payload;
                                        const events = Array.isArray(routePayloadData?.events)
                                            ? routePayloadData.events
                                            : Array.isArray(routePayloadData?.stabilityEvents)
                                                ? routePayloadData.stabilityEvents
                                                : [];
                                        if (events.length > 0) {
                                            stabilityCount = events.length;
                                            stabilityBySeverity = { grave: 0, moderada: 0, leve: 0 };
                                            events.forEach((e: any) => {
                                                const sev = (e.severity || '').toLowerCase();
                                                if (sev === 'grave' || sev === 'critical') stabilityBySeverity.grave++;
                                                else if (sev === 'moderada' || sev === 'high' || sev === 'moderate') stabilityBySeverity.moderada++;
                                                else stabilityBySeverity.leve++;
                                            });
                                        }
                                    } catch {
                                        // mantener 0
                                    }
                                }

                                // Para velocidad, usar fecha de la sesión y filtrar por sessionId
                                let sessionDate = '';
                                try {
                                    const d = new Date(session.startTime);
                                    sessionDate = !isNaN(d.getTime()) ? d.toISOString().split('T')[0] : '';
                                } catch {
                                    sessionDate = '';
                                }
                                let speedCount = 0;
                                const speedBySeverity = { grave: 0, moderada: 0, leve: 0 };

                                try {
                                    if (!sessionDate || !session.vehicleId) {
                                        logger.debug('Omitiendo violaciones de velocidad (fecha o vehicleId inválidos)', { sessionId: session.id, sessionDate, vehicleId: session.vehicleId });
                                    } else {
                                    // Intentar primero con sessionId específico si es posible
                                    const orgId = user?.organizationId ? encodeURIComponent(user.organizationId) : '';
                                    const speedUrl = `/api/speed/violations?vehicleIds=${encodeURIComponent(session.vehicleId)}&startDate=${sessionDate}&endDate=${sessionDate}&limit=1000${orgId ? `&organizationId=${orgId}` : ''}`;
                                    const speedRes: any = await apiService.get(speedUrl);

                                    if (speedRes?.success) {
                                        const violations = speedRes.data?.violations || speedRes.data?.data?.violations || [];
                                        
                                        logger.info('🔍 Violaciones recibidas para sesión:', {
                                            sessionId: session.id,
                                            totalViolations: violations.length,
                                            conSessionId: violations.filter((v: any) => v.sessionId).length,
                                            sinSessionId: violations.filter((v: any) => !v.sessionId).length
                                        });
                                        
                                        // Filtrar por sessionId si está disponible, sino incluir todas de la misma fecha/vehículo
                                        const sessionViolations = violations.filter((v: any) => {
                                            // Si tiene sessionId, debe coincidir exactamente
                                            // Si no tiene sessionId, incluirlo si está en el rango de tiempo de la sesión
                                            if (v.sessionId) {
                                                return v.sessionId === session.id;
                                            }
                                            // Si no tiene sessionId, verificar que esté en el rango de tiempo de la sesión
                                            if (session.startTime && session.endTime) {
                                                const eventTime = new Date(v.timestamp);
                                                const sessionStart = new Date(session.startTime);
                                                const sessionEnd = new Date(session.endTime);
                                                return eventTime >= sessionStart && eventTime <= sessionEnd;
                                            }
                                            // Si no tenemos tiempos de sesión, incluir todas (el backend ya filtró por fecha/vehículo)
                                            return true;
                                        });
                                        
                                        speedCount = sessionViolations.length || 0;
                                        
                                        // Contar por severidad (violationType)
                                        sessionViolations.forEach((v: any) => {
                                            const violationType = (v.violationType || '').toLowerCase();
                                            if (violationType === 'grave' || violationType === 'critical') {
                                                speedBySeverity.grave++;
                                            } else if (violationType === 'moderada' || violationType === 'moderate' || violationType === 'high') {
                                                speedBySeverity.moderada++;
                                            } else {
                                                speedBySeverity.leve++;
                                            }
                                        });
                                        
                                        logger.info('✅ Eventos de velocidad procesados para ranking:', {
                                            sessionId: session.id,
                                            totalViolations: violations.length,
                                            sessionViolations: sessionViolations.length,
                                            speedCount,
                                            speedBySeverity
                                        });
                                    }
                                    }
                                } catch (speedError: any) {
                                    // Una sesión puede fallar (timeout, 429, etc.): se muestra con 0 eventos de velocidad
                                    const status = speedError?.response?.status;
                                    const data = speedError?.response?.data;
                                    logger.warn('Eventos de velocidad no disponibles para esta sesión:', {
                                        sessionId: session.id,
                                        vehicleId: session.vehicleId,
                                        sessionDate,
                                        message: speedError?.message ?? String(speedError),
                                        ...(status != null && { status, statusText: speedError?.response?.statusText }),
                                        ...(data != null && { responseData: typeof data === 'object' ? (data?.message ?? data) : data })
                                    });
                                    speedCount = 0;
                                }

                                const { _needStabilityFallback, ...sessionRest } = session as any;
                                return {
                                    ...sessionRest,
                                    stabilityEventsCount: stabilityCount,
                                    stabilityBySeverity,
                                    speedEventsCount: speedCount,
                                    speedBySeverity
                                };
                            } catch (error) {
                                logger.warn('Error cargando eventos para sesión:', session.id);
                                const { _needStabilityFallback, ...sessionRest } = session as any;
                                return { ...sessionRest, stabilityEventsCount: session.stabilityEventsCount, stabilityBySeverity: session.stabilityBySeverity };
                            }
                        })
                    );

                    logger.info('✅ Sesiones procesadas:', sessionsWithEvents.length);
                    if (!cancelled) setSessions(sessionsWithEvents);
                } else {
                    if (!cancelled) setSessions([]);
                }
            } catch (error) {
                logger.error('❌ Error cargando sesiones:', error);
                if (!cancelled) setSessions([]);
            } finally {
                if (!cancelled) setSessionsLoading(false);
            }
        };

        loadSessions();
        return () => { cancelled = true; };
    }, [filters.dateRange?.start, filters.dateRange?.end, filters.vehicles, vehicleMap]);

    // Cargar datos de la ruta cuando cambie la sesión seleccionada
    useEffect(() => {
        const loadRouteData = async () => {
            if (!selectedSessionId) {
                setRouteData(null);
                return;
            }

            setLoadingRoute(true);
            try {
                const session = sessions.find(s => s.id === selectedSessionId);
                if (!session) {
                    setRouteData(null);
                    return;
                }

                // Cargar ruta y eventos de estabilidad
                const sessionDate = new Date(session.startTime).toISOString().split('T')[0];

                const [routeResponse, speedViolationsResponse] = await Promise.all([
                    apiService.get<{ success: boolean; data: any }>(`/api/session-route/${selectedSessionId}`),
                    apiService.get<any>(`/api/speed/violations?vehicleIds=${session.vehicleId}&startDate=${sessionDate}&endDate=${sessionDate}&limit=1000`)
                        .catch(() => ({ success: false, data: null }))
                ]);

                // Soportar respuesta { success, data } o payload directo { route, events, ... }
                const routePayload: any = (routeResponse as any)?.data ?? routeResponse;
                const routeData: any = routePayload?.data ?? routePayload;
                const hasRouteData = routeData && (routeData.route || routeData.events);

                // Eventos de estabilidad: leer de events o stabilityEvents (backend envía "events")
                const rawStability = Array.isArray(routeData?.events)
                    ? routeData.events
                    : Array.isArray(routeData?.stabilityEvents)
                        ? routeData.stabilityEvents
                        : Array.isArray(routePayload?.events)
                            ? routePayload.events
                            : [];

                logger.info('📊 session-route respuesta (estabilidad):', {
                    selectedSessionId,
                    responseKeys: routeResponse ? Object.keys(routeResponse) : [],
                    routeDataKeys: routeData ? Object.keys(routeData) : [],
                    rawStabilityLength: rawStability.length,
                    firstEventSample: rawStability[0] ? { lat: rawStability[0].lat, lng: rawStability[0].lng, lon: rawStability[0].lon, type: rawStability[0].type } : null
                });

                if (routeResponse?.success !== false && hasRouteData) {
                    // Incluir todos los eventos (con o sin coordenadas); el mapa solo dibuja los que tienen lat/lng
                    const allStabilityEvents = rawStability.map((e: any) => ({
                        ...e,
                        lat: e.lat != null && !isNaN(Number(e.lat)) ? Number(e.lat) : undefined,
                        lng: (e.lng != null && !isNaN(Number(e.lng)) ? Number(e.lng) : (e.lon != null && !isNaN(Number(e.lon)) ? Number(e.lon) : undefined)),
                        eventType: 'stability' as const
                    }));
                    const stabilityEventsWithCoords = allStabilityEvents.filter((e: any) => e.lat != null && e.lng != null);

                    if (rawStability.length > 0 && stabilityEventsWithCoords.length === 0) {
                        logger.warn('⚠️ Eventos de estabilidad sin coordenadas válidas (no se mostrarán en el mapa):', {
                            selectedSessionId,
                            rawCount: rawStability.length,
                            sample: rawStability[0]
                        });
                    }

                    // Procesar eventos de velocidad
                    let speedEvents: any[] = [];
                    if (speedViolationsResponse.success) {
                        const violations = speedViolationsResponse.data?.violations ||
                            speedViolationsResponse.data?.data?.violations || [];

                        logger.info('🔍 Violaciones de velocidad recibidas:', {
                            total: violations.length,
                            conSessionId: violations.filter((v: any) => v.sessionId).length,
                            selectedSessionId
                        });

                        speedEvents = violations
                            .filter((v: any) => {
                                // Validar coordenadas
                                const hasValidCoords = v.lat && v.lng && !isNaN(parseFloat(v.lat)) && !isNaN(parseFloat(v.lng));
                                if (!hasValidCoords) return false;
                                
                                // Si el evento tiene sessionId, debe coincidir exactamente
                                if (v.sessionId) {
                                    return v.sessionId === selectedSessionId;
                                }
                                
                                // Si no tiene sessionId, verificar que esté en el rango de tiempo de la sesión
                                if (session.startTime && session.endTime) {
                                    try {
                                        const eventTime = new Date(v.timestamp);
                                        const sessionStart = new Date(session.startTime);
                                        const sessionEnd = new Date(session.endTime);
                                        
                                        // Añadir un margen de 5 minutos antes y después para eventos cercanos
                                        const margin = 5 * 60 * 1000; // 5 minutos en ms
                                        
                                        return eventTime >= new Date(sessionStart.getTime() - margin) && 
                                               eventTime <= new Date(sessionEnd.getTime() + margin);
                                    } catch (e) {
                                        logger.warn('Error comparando tiempos para evento de velocidad:', e);
                                        return false;
                                    }
                                }
                                
                                // Si no tenemos tiempos de sesión, incluir todas (el backend ya filtró por fecha/vehículo)
                                return true;
                            })
                            .map((v: any) => ({
                                id: v.id || `speed-${v.timestamp || Date.now()}`,
                                lat: parseFloat(v.lat),
                                lng: parseFloat(v.lng),
                                type: 'SPEED_VIOLATION',
                                severity: v.violationType || v.severity || 'leve',
                                timestamp: v.timestamp || session.startTime,
                                speed: v.speed || 0,
                                speedLimit: v.speedLimit || 0,
                                excess: v.excess || (v.speed && v.speedLimit ? v.speed - v.speedLimit : 0),
                                eventType: 'speed' as const,
                                rotativoOn: v.rotativoOn !== undefined ? v.rotativoOn : false,
                                inPark: v.inPark !== undefined ? v.inPark : false,
                                roadType: v.roadType || 'RESTO_VIAS_FUERA_POBLADO',
                                vehicleId: session.vehicleId,
                                vehicleName: session.vehicleName
                            }));

                        logger.info('✅ Eventos de velocidad procesados:', {
                            total: speedEvents.length,
                            conCoords: speedEvents.filter(e => e.lat && e.lng).length
                        });
                    }

                    logger.info('✅ Eventos cargados para mapa:', {
                        stability: allStabilityEvents.length,
                        speed: speedEvents.length,
                        total: allStabilityEvents.length + speedEvents.length,
                        speedEventsSample: speedEvents.slice(0, 3).map(e => ({
                            id: e.id,
                            lat: e.lat,
                            lng: e.lng,
                            eventType: e.eventType,
                            severity: e.severity,
                            speed: e.speed,
                            speedLimit: e.speedLimit
                        })),
                        stabilityEventsSample: allStabilityEvents.slice(0, 2).map(e => ({
                            id: e.id,
                            lat: e.lat,
                            lng: e.lng,
                            eventType: e.eventType,
                            severity: e.severity
                        }))
                    });

                    const allEvents = [...allStabilityEvents, ...speedEvents];
                    
                    logger.info('📊 Resumen final de eventos para mapa:', {
                        totalEvents: allEvents.length,
                        stability: allStabilityEvents.length,
                        speed: speedEvents.length,
                        eventsWithCoords: allEvents.filter(e => e.lat && e.lng).length,
                        speedEventsWithCoords: speedEvents.filter(e => e.lat && e.lng).length
                    });

                    setRouteData({
                        route: routeData.route || [],
                        events: allEvents,
                        session: routeData.session || {},
                        stats: routeData.stats || {
                            validRoutePoints: 0,
                            validEvents: 0,
                            totalGpsPoints: 0,
                            totalEvents: 0
                        }
                    });
                } else {
                    setRouteData(null);
                }
            } catch (error) {
                logger.error('❌ Error cargando datos de ruta:', error);
                setRouteData(null);
            } finally {
                setLoadingRoute(false);
            }
        };

        loadRouteData();
    }, [selectedSessionId, sessions]);

    // Sesiones del día seleccionado
    // Nota: El backend ya filtra por fecha cuando se pasa startDate en la query,
    // pero hacemos un filtrado adicional en el frontend para asegurar consistencia
    const daySessions = useMemo(() => {
        if (!filters.dateRange?.start) return [];

        // Normalizar la fecha del filtro (formato YYYY-MM-DD)
        const filterDate = filters.dateRange.start;

        return sessions.filter(s => {
            if (!s.startTime) return false;

            try {
                // Crear fecha desde startTime
                const sessionDateObj = new Date(s.startTime);

                // Verificar que la fecha sea válida
                if (isNaN(sessionDateObj.getTime())) {
                    logger.warn('Fecha inválida en sesión:', { sessionId: s.id, startTime: s.startTime });
                    return false;
                }

                // Obtener fecha en formato YYYY-MM-DD usando métodos locales para evitar problemas de timezone
                // Esto usa la hora local del navegador, que es más confiable para comparar días
                const year = sessionDateObj.getFullYear();
                const month = String(sessionDateObj.getMonth() + 1).padStart(2, '0');
                const day = String(sessionDateObj.getDate()).padStart(2, '0');
                const sessionDate = `${year}-${month}-${day}`;

                // También intentar con ISO string como fallback (por si acaso)
                const sessionDateISO = sessionDateObj.toISOString().split('T')[0];

                // Comparar con ambas formas para ser más robusto
                const matches = sessionDate === filterDate || sessionDateISO === filterDate;

                if (!matches) {
                    logger.debug('Sesión no coincide con fecha del filtro', {
                        sessionId: s.id,
                        sessionDate,
                        sessionDateISO,
                        filterDate,
                        startTime: s.startTime
                    });
                }

                return matches;
            } catch (error) {
                logger.warn('Error procesando fecha de sesión:', { sessionId: s.id, startTime: s.startTime, error });
                return false;
            }
        });
    }, [sessions, filters.dateRange?.start]);

    // Sesiones a mostrar en el ranking (filtradas por día si hay fecha seleccionada y ordenadas)
    const sessionsToDisplay = useMemo(() => {
        // Si hay fecha seleccionada, usar daySessions (filtradas); si daySessions queda vacío por timezone/formato, mostrar todas las sesiones
        let filtered: typeof sessions = sessions;
        if (filters.dateRange?.start) {
            filtered = daySessions.length > 0 ? daySessions : sessions;
        }
        
        // Aplicar ordenamiento
        const sorted = [...filtered].sort((a, b) => {
            switch (sortBy) {
                case 'duration':
                    // Ordenar por duración (convertir HH:MM a minutos)
                    const aDuration = a.duration.split(':').reduce((acc, val, idx) => acc + (idx === 0 ? parseInt(val) * 60 : parseInt(val)), 0);
                    const bDuration = b.duration.split(':').reduce((acc, val, idx) => acc + (idx === 0 ? parseInt(val) * 60 : parseInt(val)), 0);
                    return bDuration - aDuration; // Mayor a menor
                case 'distance':
                    return b.distance - a.distance; // Mayor a menor
                case 'stability':
                    return b.stabilityEventsCount - a.stabilityEventsCount; // Mayor a menor
                case 'speed':
                    return b.speedEventsCount - a.speedEventsCount; // Mayor a menor
                default:
                    // Orden por defecto: por fecha/hora (más reciente primero)
                    return new Date(b.startTime).getTime() - new Date(a.startTime).getTime();
            }
        });
        
        return sorted;
    }, [filters.dateRange?.start, daySessions, sessions, sortBy]);

    if (sessionsLoading) {
        return (
            <div className="flex items-center justify-center h-screen" style={{ paddingTop: '100px' }}>
                <div className="flex flex-col items-center gap-4">
                    <CircularProgress size={50} thickness={4} sx={{ color: '#1976d2' }} />
                    <Typography variant="body1" sx={{ fontWeight: 500, color: '#333' }}>
                        Cargando sesiones...
                    </Typography>
                </div>
            </div>
        );
    }

    return (
        <div style={{ padding: '24px 0', backgroundColor: '#ffffff' }}>
            {/* Barra de filtros seleccionados (igual que SpeedAnalysisTab) */}
            <div style={{ margin: '0 24px 16px 24px' }}>
                <SelectedFiltersBar />
            </div>

            {/* Sesiones del día seleccionado */}
            {filters.dateRange?.start && daySessions.length > 0 && (
                <div style={{ margin: '0 24px 16px 24px' }}>
                    <div className="rounded-xl shadow-sm border border-blue-300 p-3" style={{ backgroundColor: '#ffffff' }}>
                        <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-sm font-semibold text-slate-700">
                                Sesiones del día ({daySessions.length}):
                            </span>
                            {daySessions.map((session) => (
                                <button
                                    key={session.id}
                                    onClick={() => setSelectedSessionId(session.id)}
                                    className={`px-3 py-1 rounded-lg text-sm cursor-pointer transition-all ${selectedSessionId === session.id
                                        ? 'bg-blue-600 text-white font-semibold shadow-md'
                                        : 'bg-white text-slate-700 border border-slate-300 hover:bg-slate-50'
                                        }`}
                                >
                                    {new Date(session.startTime).toLocaleTimeString('es-ES', {
                                        hour: '2-digit',
                                        minute: '2-digit'
                                    })} - {session.duration}
                                </button>
                            ))}
                        </div>
                    </div>
                </div>
            )}

            {/* Grid: Mapa izquierda (2/3), Ranking derecha (1/3) */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6" style={{ margin: '0 24px', minHeight: '600px' }}>
                {/* Mapa a la izquierda */}
                <div className="lg:col-span-2">
                    <div className="rounded-xl shadow-sm border border-slate-200 p-4 bg-white h-full flex flex-col" style={{ minHeight: '600px' }}>
                        <div className="flex items-center gap-2 mb-3" style={{ backgroundColor: '#1e3a8a', padding: '10px', borderRadius: '8px' }}>
                            <MapIcon className="h-4 w-4 text-white" />
                            <h3 className="text-base font-semibold text-white">
                                Mapa de Sesión
                            </h3>
                        </div>

                        {routeData?.stats?.totalEvents != null && routeData.stats.totalEvents > 0 && (routeData.events?.filter((e: any) => e.eventType === 'stability')?.length ?? 0) === 0 && (
                            <div className="mb-2 px-3 py-2 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-sm">
                                Hay {routeData.stats.totalEvents} evento(s) de estabilidad en esta sesión pero no se pudieron ubicar en el mapa (sin coordenadas GPS). Revisa los logs del backend.
                            </div>
                        )}

                        <div className="flex-1 min-h-0 relative" style={{ minHeight: '500px' }}>
                            {loadingRoute ? (
                                <div className="flex items-center justify-center h-full">
                                    <div className="flex flex-col items-center gap-2">
                                        <CircularProgress size={40} thickness={4} sx={{ color: '#1976d2' }} />
                                        <Typography variant="body2" sx={{ color: '#666' }}>
                                            Cargando ruta...
                                        </Typography>
                                    </div>
                                </div>
                            ) : routeData ? (
                                <div className="h-full relative" style={{ minHeight: '500px' }}>
                                    <RouteMapComponent
                                        center={routeData.route.length > 0 && routeData.route[0] ?
                                            [routeData.route[0].lat, routeData.route[0].lng] :
                                            [40.4168, -3.7038]
                                        }
                                        zoom={13}
                                        height="100%"
                                        route={routeData.route}
                                        events={routeData.events}
                                        vehicleName={routeData.session?.vehicleName || 'Vehículo'}
                                    />

                                    {/* Leyenda abajo del mapa - Arreglada para que no se corte */}
                                    <div
                                        className="absolute bg-white rounded-lg shadow-lg p-3"
                                        style={{
                                            bottom: '20px',
                                            left: '20px',
                                            minWidth: '220px',
                                            maxWidth: '280px',
                                            border: '1px solid rgba(0,0,0,0.1)',
                                            zIndex: 1000,
                                            overflow: 'visible'
                                        }}
                                    >
                                        <Typography variant="caption" sx={{ fontWeight: 600, mb: 1.5, display: 'block', fontSize: '0.75rem', color: '#333' }}>
                                            Leyenda de Eventos
                                        </Typography>

                                        {/* Estabilidad - Colores unificados (leyenda = popups = pastillas) */}
                                        <div className="mb-2">
                                            <Typography variant="caption" sx={{ fontWeight: 600, color: SEVERITY_COLORS_STABILITY.grave.main, fontSize: '0.7rem', mb: 0.5, display: 'block' }}>
                                                🔴 Estabilidad
                                            </Typography>
                                            <div className="pl-2 space-y-0.5">
                                                <div className="flex items-center gap-1.5">
                                                    <div className="w-3 h-3 rounded-full flex-shrink-0" style={{ backgroundColor: SEVERITY_COLORS_STABILITY.grave.main }}></div>
                                                    <Typography variant="caption" sx={{ fontSize: '0.65rem', color: '#333' }}>Grave</Typography>
                                                </div>
                                                <div className="flex items-center gap-1.5">
                                                    <div className="w-3 h-3 rounded-full flex-shrink-0" style={{ backgroundColor: SEVERITY_COLORS_STABILITY.moderada.main }}></div>
                                                    <Typography variant="caption" sx={{ fontSize: '0.65rem', color: '#333' }}>Moderada</Typography>
                                                </div>
                                                <div className="flex items-center gap-1.5">
                                                    <div className="w-3 h-3 rounded-full flex-shrink-0" style={{ backgroundColor: SEVERITY_COLORS_STABILITY.leve.main }}></div>
                                                    <Typography variant="caption" sx={{ fontSize: '0.65rem', color: '#333' }}>Leve</Typography>
                                                </div>
                                            </div>
                                        </div>

                                        {/* Velocidad - Colores unificados */}
                                        <div>
                                            <Typography variant="caption" sx={{ fontWeight: 600, color: SEVERITY_COLORS_SPEED.grave.main, fontSize: '0.7rem', mb: 0.5, display: 'block' }}>
                                                🔵 Velocidad
                                            </Typography>
                                            <div className="pl-2 space-y-0.5">
                                                <div className="flex items-center gap-1.5">
                                                    <div className="w-3 h-3 rounded-full flex-shrink-0" style={{ backgroundColor: SEVERITY_COLORS_SPEED.grave.main }}></div>
                                                    <Typography variant="caption" sx={{ fontSize: '0.65rem', color: '#333' }}>Grave</Typography>
                                                </div>
                                                <div className="flex items-center gap-1.5">
                                                    <div className="w-3 h-3 rounded-full flex-shrink-0" style={{ backgroundColor: SEVERITY_COLORS_SPEED.moderada.main }}></div>
                                                    <Typography variant="caption" sx={{ fontSize: '0.65rem', color: '#333' }}>Moderada</Typography>
                                                </div>
                                                <div className="flex items-center gap-1.5">
                                                    <div className="w-3 h-3 rounded-full flex-shrink-0" style={{ backgroundColor: SEVERITY_COLORS_SPEED.leve.main }}></div>
                                                    <Typography variant="caption" sx={{ fontSize: '0.65rem', color: '#333' }}>Leve</Typography>
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            ) : (
                                <div className="flex items-center justify-center h-full">
                                    <div className="flex flex-col items-center gap-2 text-slate-500">
                                        <MapIcon className="h-12 w-12 text-slate-400" />
                                        <Typography variant="body1" sx={{ fontWeight: 600 }}>
                                            {sessionsToDisplay.length > 0 ? 'Selecciona una sesión' : 'No hay sesiones disponibles'}
                                        </Typography>
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>
                </div>

                {/* Ranking a la derecha */}
                <div className="lg:col-span-1">
                    <div className="rounded-lg shadow-md border border-slate-200 p-3 bg-white h-full flex flex-col" style={{ minHeight: '600px' }}>
                        <div className="mb-2" style={{ flexShrink: 0 }}>
                            <h3 className="text-sm font-semibold text-white mb-2" style={{ backgroundColor: '#1e3a8a', padding: '10px', borderRadius: '8px' }}>
                                🏁 Ranking de Sesiones
                            </h3>
                            {/* Selector de ordenamiento */}
                            <select
                                value={sortBy}
                                onChange={(e) => setSortBy(e.target.value as SortOption)}
                                className="w-full px-2 py-1.5 text-xs border border-slate-300 rounded-md bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                                style={{ fontSize: '0.75rem' }}
                            >
                                <option value="default">Orden: Por defecto (fecha)</option>
                                <option value="duration">Orden: Duración</option>
                                <option value="distance">Orden: Distancia</option>
                                <option value="stability">Orden: Eventos Estabilidad</option>
                                <option value="speed">Orden: Eventos Velocidad</option>
                            </select>
                        </div>

                        {sessionsToDisplay.length === 0 ? (
                            <div className="text-center py-8 text-slate-500">
                                <Typography variant="body2" sx={{ fontSize: '0.875rem' }}>
                                    No hay sesiones disponibles
                                </Typography>
                            </div>
                        ) : (
                            <div style={{ flex: '1 1 auto', minHeight: 0 }}>
                                <FixedSizeList
                                    height={600}
                                    itemCount={sessionsToDisplay.length}
                                    itemSize={138}
                                    width="100%"
                                    style={{ paddingRight: '8px' }}
                                >
                                    {({ index, style }) => {
                                        const session = sessionsToDisplay[index];
                                        const isSelected = selectedSessionId === session.id;

                                        return (
                                            <div style={{ ...style, padding: '0 8px 8px 0' }}>
                                                <div
                                                    className={`border rounded-lg p-2 cursor-pointer transition-all ${isSelected
                                                        ? 'border-blue-500 bg-blue-50 shadow-md'
                                                        : 'border-slate-200 bg-white hover:shadow-md hover:border-blue-300'
                                                        }`}
                                                    style={{ minHeight: '128px' }}
                                                    onClick={() => setSelectedSessionId(session.id)}
                                                >
                                                    <div className="flex items-start gap-2">
                                                        <div className={`text-xl font-bold flex-shrink-0 ${index === 0 ? 'text-yellow-500' :
                                                            index === 1 ? 'text-slate-400' :
                                                                index === 2 ? 'text-amber-600' :
                                                                    'text-slate-600'
                                                            }`}>
                                                            {index + 1}
                                                        </div>

                                                        <div className="flex-1 min-w-0">
                                                            <div className="font-semibold text-slate-800 mb-1 text-sm truncate" title={session.vehicleName}>
                                                                {session.vehicleName}
                                                            </div>

                                                            {/* Layout en 2 columnas para mejor uso del espacio */}
                                                            <div className="grid grid-cols-2 gap-x-3 gap-y-1 mb-1">
                                                                {/* Columna izquierda */}
                                                                <div className="flex justify-between items-center">
                                                                    <span className="text-slate-500 text-xs">📅 Fecha:</span>
                                                                    <span className="font-medium text-xs text-slate-700">
                                                                        {new Date(session.startTime).toLocaleDateString('es-ES', {
                                                                            day: '2-digit',
                                                                            month: '2-digit',
                                                                            year: 'numeric'
                                                                        })}
                                                                    </span>
                                                                </div>
                                                                <div className="flex justify-between items-center">
                                                                    <span className="text-slate-500 text-xs">🕐 Hora:</span>
                                                                    <span className="font-medium text-xs text-slate-700">
                                                                        {new Date(session.startTime).toLocaleTimeString('es-ES', {
                                                                            hour: '2-digit',
                                                                            minute: '2-digit'
                                                                        })}
                                                                    </span>
                                                                </div>
                                                                {/* Columna derecha */}
                                                                <div className="flex justify-between items-center">
                                                                    <span className="text-slate-500 text-xs">⏱️ Duración:</span>
                                                                    <span className="font-medium text-xs text-slate-700">{session.duration}</span>
                                                                </div>
                                                                <div className="flex justify-between items-center">
                                                                    <span className="text-slate-500 text-xs">📏 Distancia:</span>
                                                                    <span className="font-medium text-xs text-slate-700">{session.distance.toFixed(1)} km</span>
                                                                </div>
                                                            </div>

                                                            {/* Eventos diferenciados - Desglose por severidad con etiquetas leves, moderadas, graves */}
                                                            <div className="mt-1 pt-1 border-t border-slate-200">
                                                                <div className="grid grid-cols-2 gap-2">
                                                                    {/* Columna izquierda: Estabilidad */}
                                                                    <div className="flex items-center gap-1 flex-wrap">
                                                                        <span className="text-xs text-slate-500">🔴 Est:</span>
                                                                        {session.stabilityBySeverity ? (
                                                                            <>
                                                                                {session.stabilityBySeverity.grave > 0 && (
                                                                                    <span className="px-1.5 py-0.5 rounded text-xs font-medium flex items-center gap-0.5" style={{ backgroundColor: SEVERITY_COLORS_STABILITY.grave.bg, color: SEVERITY_COLORS_STABILITY.grave.main, border: `1px solid ${SEVERITY_COLORS_STABILITY.grave.border}` }}>
                                                                                        <div className="w-2 h-2 rounded-full flex-shrink-0" style={{ backgroundColor: SEVERITY_COLORS_STABILITY.grave.main }}></div>
                                                                                        graves {session.stabilityBySeverity.grave}
                                                                                    </span>
                                                                                )}
                                                                                {session.stabilityBySeverity.moderada > 0 && (
                                                                                    <span className="px-1.5 py-0.5 rounded text-xs font-medium flex items-center gap-0.5" style={{ backgroundColor: SEVERITY_COLORS_STABILITY.moderada.bg, color: SEVERITY_COLORS_STABILITY.moderada.main, border: `1px solid ${SEVERITY_COLORS_STABILITY.moderada.border}` }}>
                                                                                        <div className="w-2 h-2 rounded-full flex-shrink-0" style={{ backgroundColor: SEVERITY_COLORS_STABILITY.moderada.main }}></div>
                                                                                        moderadas {session.stabilityBySeverity.moderada}
                                                                                    </span>
                                                                                )}
                                                                                {session.stabilityBySeverity.leve > 0 && (
                                                                                    <span className="px-1.5 py-0.5 rounded text-xs font-medium flex items-center gap-0.5" style={{ backgroundColor: SEVERITY_COLORS_STABILITY.leve.bg, color: SEVERITY_COLORS_STABILITY.leve.main, border: `1px solid ${SEVERITY_COLORS_STABILITY.leve.border}` }}>
                                                                                        <div className="w-2 h-2 rounded-full flex-shrink-0" style={{ backgroundColor: SEVERITY_COLORS_STABILITY.leve.main }}></div>
                                                                                        leves {session.stabilityBySeverity.leve}
                                                                                    </span>
                                                                                )}
                                                                                {session.stabilityEventsCount === 0 && (
                                                                                    <span className="px-1.5 py-0.5 rounded text-xs text-slate-500" style={{ backgroundColor: '#f9fafb', border: '1px solid #d1d5db', fontSize: '0.7rem' }}>
                                                                                        Sin
                                                                                    </span>
                                                                                )}
                                                                            </>
                                                                        ) : (
                                                                            <span className="px-1.5 py-0.5 rounded text-xs text-slate-500" style={{ backgroundColor: '#f9fafb', border: '1px solid #d1d5db' }}>
                                                                                {session.stabilityEventsCount || 0}
                                                                            </span>
                                                                        )}
                                                                    </div>
                                                                    {/* Columna derecha: Velocidad */}
                                                                    <div className="flex items-center gap-1 flex-wrap">
                                                                        <span className="text-xs text-slate-500">🔵 Vel:</span>
                                                                        {session.speedBySeverity ? (
                                                                            <>
                                                                                {session.speedBySeverity.grave > 0 && (
                                                                                    <span className="px-1.5 py-0.5 rounded text-xs font-medium flex items-center gap-0.5" style={{ backgroundColor: SEVERITY_COLORS_SPEED.grave.bg, color: SEVERITY_COLORS_SPEED.grave.main, border: `1px solid ${SEVERITY_COLORS_SPEED.grave.border}` }}>
                                                                                        <div className="w-2 h-2 rounded-full flex-shrink-0" style={{ backgroundColor: SEVERITY_COLORS_SPEED.grave.main }}></div>
                                                                                        graves {session.speedBySeverity.grave}
                                                                                    </span>
                                                                                )}
                                                                                {session.speedBySeverity.moderada > 0 && (
                                                                                    <span className="px-1.5 py-0.5 rounded text-xs font-medium flex items-center gap-0.5" style={{ backgroundColor: SEVERITY_COLORS_SPEED.moderada.bg, color: SEVERITY_COLORS_SPEED.moderada.main, border: `1px solid ${SEVERITY_COLORS_SPEED.moderada.border}` }}>
                                                                                        <div className="w-2 h-2 rounded-full flex-shrink-0" style={{ backgroundColor: SEVERITY_COLORS_SPEED.moderada.main }}></div>
                                                                                        moderadas {session.speedBySeverity.moderada}
                                                                                    </span>
                                                                                )}
                                                                                {session.speedBySeverity.leve > 0 && (
                                                                                    <span className="px-1.5 py-0.5 rounded text-xs font-medium flex items-center gap-0.5" style={{ backgroundColor: SEVERITY_COLORS_SPEED.leve.bg, color: SEVERITY_COLORS_SPEED.leve.main, border: `1px solid ${SEVERITY_COLORS_SPEED.leve.border}` }}>
                                                                                        <div className="w-2 h-2 rounded-full flex-shrink-0" style={{ backgroundColor: SEVERITY_COLORS_SPEED.leve.main }}></div>
                                                                                        leves {session.speedBySeverity.leve}
                                                                                    </span>
                                                                                )}
                                                                                {session.speedEventsCount === 0 && (
                                                                                    <span className="px-1.5 py-0.5 rounded text-xs text-slate-500" style={{ backgroundColor: '#f9fafb', border: '1px solid #d1d5db', fontSize: '0.7rem' }}>
                                                                                        Sin
                                                                                    </span>
                                                                                )}
                                                                            </>
                                                                        ) : (
                                                                            <span className="px-1.5 py-0.5 rounded text-xs text-slate-500" style={{ backgroundColor: '#f9fafb', border: '1px solid #d1d5db' }}>
                                                                                {session.speedEventsCount || 0}
                                                                            </span>
                                                                        )}
                                                                    </div>
                                                                </div>
                                                            </div>
                                                        </div>
                                                    </div>
                                                </div>
                                            </div>
                                        );
                                    }}
                                </FixedSizeList>
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
};
