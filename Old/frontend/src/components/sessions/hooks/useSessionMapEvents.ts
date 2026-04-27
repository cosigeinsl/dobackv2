/**
 * useSessionMapEvents — Lógica de carga de eventos para el mapa
 *
 * Extraído de SessionsAndRoutesView.tsx (~310 líneas)
 * Maneja eventos de estabilidad (clustered) y velocidad (violations)
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import { SESSION_ENDPOINTS, SPEED_ENDPOINTS } from '../../../config/api';
import { apiService } from '../../../services/api';
import { normalizeBackendViolations } from '../../../utils/kpiTransformers';
import { logger } from '../../../utils/logger';

export type EventDisplayMode = 'none' | 'stability' | 'speed';

interface SessionMapEvent {
    id: string;
    lat: number;
    lng: number;
    type: string;
    severity: string;
    timestamp: string | Date;
    [key: string]: unknown;
}

export interface UseSessionMapEventsResult {
    mapEvents: Record<string, unknown>[];
    mapEventsLoading: boolean;
    mapEventsError: string | null;
    eventDisplayMode: EventDisplayMode;
}

export function useSessionMapEvents(
    selectedVehicleId: string,
    selectedDay: string,
    organizationId?: string | null
): UseSessionMapEventsResult {
    const [eventDisplayMode] = useState<EventDisplayMode>('none');
    const [mapEvents, setMapEvents] = useState<Record<string, unknown>[]>([]);
    const [mapEventsLoading, setMapEventsLoading] = useState(false);
    const [mapEventsError, setMapEventsError] = useState<string | null>(null);

    const sessionDayIdentifier = useMemo(() => {
        if (!selectedVehicleId || !selectedDay) return null;
        return `day-${selectedVehicleId}-${selectedDay}`;
    }, [selectedVehicleId, selectedDay]);

    const loadSpeedEvents = useCallback(async () => {
        if (!sessionDayIdentifier || !selectedVehicleId || !selectedDay) {
            setMapEvents([]);
            return;
        }

        setMapEventsLoading(true);
        setMapEventsError(null);

        try {
            const params = new URLSearchParams();
            if (organizationId) params.append('organizationId', organizationId);
            if (selectedVehicleId) params.append('vehicleIds', selectedVehicleId);
            if (selectedDay) {
                params.append('startDate', selectedDay);
                params.append('endDate', selectedDay);
            }

            type ViolationRow = {
                id?: string;
                violationType: string;
                lat?: string | number;
                lng?: string | number;
                timestamp?: string;
                speed?: number;
                speedLimit?: number;
                [key: string]: unknown;
            };

            const response = await apiService.get<{
                violations: ViolationRow[];
                stats?: Record<string, unknown>;
            }>(`${SPEED_ENDPOINTS.VIOLATIONS}?${params.toString()}`);

            if (!response.success || !response.data) {
                setMapEvents([]);
                setMapEventsError(response.error || 'No se pudieron obtener los eventos de velocidad.');
                return;
            }

            const violations = response.data.violations || [];
            const normalizedViolations = normalizeBackendViolations(violations)
                .filter((v) =>
                    v.lat && v.lng &&
                    !isNaN(Number(v.lat)) && !isNaN(Number(v.lng)) &&
                    Number(v.lat) >= -90 && Number(v.lat) <= 90 &&
                    Number(v.lng) >= -180 && Number(v.lng) <= 180
                );

            const speedEvents = normalizedViolations.map((v) => {
                const array = new Uint32Array(1);
                crypto.getRandomValues(array);
                return {
                    id: v.id || `speed-${array[0].toString(36)}`,
                lat: Number(v.lat),
                lng: Number(v.lng),
                type: `Exceso ${v.violationType}`,
                severity: v.violationType === 'grave' ? 'critical' : v.violationType === 'moderada' ? 'high' : 'medium',
                timestamp: v.timestamp || new Date().toISOString(),
                speed: v.speed,
                speedLimit: v.speedLimit,
                source: 'speed-violation',
                eventType: 'speed',
                ...v,
                };
            });

            setMapEvents(speedEvents);
            logger.info('Speed events loaded', { count: speedEvents.length });
        } catch (error: unknown) {
            const msg = error instanceof Error ? error.message : String(error);
            logger.error('Error loading speed events', { error: msg });
            setMapEvents([]);
            setMapEventsError(msg);
        } finally {
            setMapEventsLoading(false);
        }
    }, [sessionDayIdentifier, selectedVehicleId, selectedDay, organizationId]);

    const loadAggregatedEvents = useCallback(async () => {
        if (!sessionDayIdentifier) {
            setMapEvents([]);
            return;
        }

        setMapEventsLoading(true);
        setMapEventsError(null);

        try {
            const response = await apiService.get<{
                clusters: Array<{
                    id: string;
                    lat: number;
                    lng: number;
                    frequency?: number;
                    temporalFrequency?: number;
                    dominantSeverity?: string;
                    events?: Array<Record<string, unknown>>;
                    timeSpan?: { start?: string };
                }>;
                stats: { grave: number; moderada: number; leve: number };
            }>(SESSION_ENDPOINTS.EVENTS_SUMMARY, {
                params: {
                    sessionId: sessionDayIdentifier,
                    clusterRadius: 30,
                    timeWindow: 60
                }
            });

            if (!response.success || !response.data) {
                setMapEvents([]);
                setMapEventsError(response.error || 'No se pudieron obtener los eventos agrupados.');
                return;
            }

            const severityMap: Record<string, string> = {
                grave: 'critical', moderada: 'high', leve: 'medium',
                critical: 'critical', high: 'high', medium: 'medium'
            };

            const clusters = response.data.clusters || [];
            const aggregated = clusters.map((cluster) => {
                const representative = cluster.events?.[0];
                const dominantSeverity = (cluster.dominantSeverity || (representative as Record<string, unknown>)?.severity || 'medium').toString().toLowerCase();

                return {
                    id: cluster.id,
                    clusterId: cluster.id,
                    lat: cluster.lat,
                    lng: cluster.lng,
                    type: ((representative as Record<string, unknown>)?.type || 'Evento agrupado').toString().split(',')[0],
                    severity: severityMap[dominantSeverity] || 'medium',
                    timestamp: (representative as Record<string, unknown>)?.timestamp || cluster.timeSpan?.start || new Date().toISOString(),
                    groupedCount: (representative as { _groupedCount?: number })?._groupedCount || cluster.temporalFrequency || cluster.events?.length || 1,
                    source: 'cluster',
                    eventType: 'stability',
                };
            });

            setMapEvents(aggregated);
            logger.info('Aggregated events loaded', { count: aggregated.length });
        } catch (error: unknown) {
            const msg = error instanceof Error ? error.message : String(error);
            logger.error('Error loading aggregated events', { error: msg });
            setMapEvents([]);
            setMapEventsError(msg);
        } finally {
            setMapEventsLoading(false);
        }
    }, [sessionDayIdentifier]);

    useEffect(() => {
        if (eventDisplayMode === 'none') {
            setMapEvents([]);
            setMapEventsError(null);
            setMapEventsLoading(false);
            return;
        }

        if (eventDisplayMode === 'stability') {
            loadAggregatedEvents();
        } else if (eventDisplayMode === 'speed') {
            loadSpeedEvents();
        }
    }, [eventDisplayMode, loadAggregatedEvents, loadSpeedEvents]);

    return {
        mapEvents,
        mapEventsLoading,
        mapEventsError,
        eventDisplayMode,
    };
}
