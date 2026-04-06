/**
 * useMapEventLoader — Carga de eventos (estabilidad y velocidad) para el mapa
 *
 * Extraído de SessionsAndRoutesView.tsx (líneas 998–1313)
 * Contiene: loadSpeedEvents, loadAggregatedEvents y el efecto que los dispara
 * según eventDisplayMode.
 */

import { useCallback, useEffect, useState } from 'react';
import { SESSION_ENDPOINTS, SPEED_ENDPOINTS } from '../../../config/api';
import { getOrganizationId } from '../../../config/organization';
import { apiService } from '../../../services/api';
import { normalizeBackendViolations } from '../../../utils/kpiTransformers';
import { logger } from '../../../utils/logger';
import type { SessionMapEvent } from '../sessionsAndRoutesTypes';

// ✅ NUEVO: Selector de tipo de eventos a mostrar
export type EventDisplayMode = 'none' | 'stability' | 'speed';

export interface UseMapEventLoaderParams {
    sessionDayIdentifier: string | null | undefined;
    selectedVehicleId: string | null | undefined;
    selectedDay: string | null | undefined;
    userOrganizationId: string | null | undefined;
    eventDisplayMode: EventDisplayMode;
}

export interface UseMapEventLoaderResult {
    mapEvents: Record<string, unknown>[];
    mapEventsLoading: boolean;
    mapEventsError: string | null;
}

export function useMapEventLoader({
    sessionDayIdentifier,
    selectedVehicleId,
    selectedDay,
    userOrganizationId,
    eventDisplayMode,
}: UseMapEventLoaderParams): UseMapEventLoaderResult {
    const [mapEvents, setMapEvents] = useState<Record<string, unknown>[]>([]);
    const [mapEventsLoading, setMapEventsLoading] = useState(false);
    const [mapEventsError, setMapEventsError] = useState<string | null>(null);

    // ✅ Cargar eventos de velocidad
    // NOTA: Este endpoint devuelve excesos agrupados por episodios (backend usa agruparPorEpisodios)
    // La fuente de verdad es el backend que agrupa múltiples excesos en episodios
    // IMPORTANTE: Debe usar la misma normalización que SpeedAnalysisTab para consistencia
    const loadSpeedEvents = useCallback(async () => {
        if (!sessionDayIdentifier || !selectedVehicleId || !selectedDay) {
            setMapEvents([]);
            return;
        }

        try {
            setMapEventsLoading(true);
            setMapEventsError(null);

            logger.info('Solicitando eventos de velocidad para mapa', {
                sessionId: sessionDayIdentifier,
                vehicleId: selectedVehicleId,
                date: selectedDay
            });

            // Obtener organizationId desde user
            const orgId = getOrganizationId(userOrganizationId || '');

            // ✅ Usar los mismos parámetros por defecto que SpeedAnalysisTab
            // NOTA: SpeedAnalysisTab NO envía 'inPark' ni 'minSpeed', pero aquí los incluimos
            // para mostrar TODOS los excesos del día (sin filtros adicionales)
            const params = new URLSearchParams({
                organizationId: orgId,
                rotativoOn: 'all',        // Igual que SpeedAnalysisTab (default: 'all')
                violationType: 'all',      // Igual que SpeedAnalysisTab (default: 'all')
                inPark: 'all',            // ✅ Extra: incluir también en parque
                minSpeed: '0'              // ✅ Extra: sin filtro de velocidad mínima
            });

            if (selectedVehicleId) {
                params.append('vehicleIds', selectedVehicleId);
            }
            if (selectedDay) {
                params.append('startDate', selectedDay);
                params.append('endDate', selectedDay);
            }

            // ✅ CORRECCIÓN: El tipo genérico debe ser el objeto data del backend
            // El backend devuelve: { success: true, data: { violations: [...], stats: {...}, summary: {...} } }
            // apiService.get devuelve: { success: true, data: { violations: [...], stats: {...}, summary: {...} }, error?: string }
            // Entonces response.data es { violations: [...], stats: {...}, summary: {...} }
            // Sin forceRefresh en carga inicial; usar caché. Añadir forceRefresh solo en "Actualizar"
            type ViolationRow = {
                id?: string;
                violationType: string;
                lat?: string | number;
                lng?: string | number;
                timestamp?: string;
                speed?: number;
                speedLimit?: number;
                roadType?: string;
                vehicleId?: string;
                vehicleName?: string;
                rotativoOn?: boolean;
                inPark?: boolean;
                excess?: number;
                durationSeconds?: number;
                distanceKm?: number;
                totalViolations?: number;
                avgExcess?: number;
                avgSpeed?: number;
            };
            const response = await apiService.get<{
                violations: ViolationRow[];
                stats?: Record<string, unknown>;
                summary?: Record<string, unknown>;
            }>(`${SPEED_ENDPOINTS.VIOLATIONS}?${params.toString()}`);

            logger.info('Respuesta de eventos de velocidad', {
                success: response.success,
                hasData: !!response.data,
                dataKeys: response.data ? Object.keys(response.data) : []
            });

            if (!response.success || !response.data) {
                logger.warn('No se pudieron obtener eventos de velocidad', {
                    success: response.success,
                    hasData: !!response.data,
                    error: response.error
                });
                setMapEvents([]);
                setMapEventsError(response.error || 'No se pudieron obtener los eventos de velocidad.');
                return;
            }

            // ✅ El backend devuelve { success: true, data: { violations: [...] } }
            // apiService.get devuelve { success: true, data: { violations: [...] } }
            // Entonces response.data es { violations: [...] } (igual que en SpeedAnalysisTab)
            const violations = response.data.violations || [];

            logger.info('Excesos extraídos', {
                count: violations.length,
                sample: violations[0] ? {
                    id: violations[0].id,
                    lat: violations[0].lat,
                    lng: violations[0].lng,
                    speed: violations[0].speed,
                    hasValidCoords: violations[0].lat && violations[0].lng
                } : null
            });

            // ✅ CORRECCIÓN P0: Usar función centralizada de normalización
            // FUENTE DE VERDAD: El backend agrupa excesos por episodios (agruparPorEpisodios)
            // Cada episodio representa múltiples excesos agrupados espacial y temporalmente
            //
            // Pasos de normalización:
            // 1. Usar normalizeBackendViolations para filtrar tipos válidos (grave/moderada/leve)
            // 2. Filtrar coordenadas válidas (lat/lng dentro de rangos válidos)
            const normalizedViolations = normalizeBackendViolations(violations)
                .filter((v) =>
                    v.lat && v.lng &&
                    !isNaN(Number(v.lat)) && !isNaN(Number(v.lng)) &&
                    Number(v.lat) >= -90 && Number(v.lat) <= 90 &&
                    Number(v.lng) >= -180 && Number(v.lng) <= 180
                );

            logger.info('Excesos normalizados y filtrados', {
                totalFromBackend: violations.length,
                afterFilteringCorrecto: violations.filter((v) =>
                    v.violationType === 'grave' || v.violationType === 'moderada' || v.violationType === 'leve'
                ).length,
                afterFilteringCoords: normalizedViolations.length,
                correctoExcluded: violations.filter((v) => v.violationType === 'correcto').length,
                sampleViolation: normalizedViolations[0] ? {
                    id: normalizedViolations[0].id,
                    type: normalizedViolations[0].violationType,
                    speed: normalizedViolations[0].speed,
                    hasCoords: !!(normalizedViolations[0].lat && normalizedViolations[0].lng)
                } : null
            });

            const speedEvents = normalizedViolations.map((violation) => ({
                id: violation.id,
                lat: Number(violation.lat),
                lng: Number(violation.lng),
                type: 'SPEED_VIOLATION',
                severity: violation.violationType === 'grave' ? 'critical' :
                    violation.violationType === 'moderada' ? 'high' : 'medium',
                timestamp: violation.timestamp,
                speed: violation.speed,
                speedLimit: violation.speedLimit,
                roadType: violation.roadType,
                vehicleId: violation.vehicleId,
                vehicleName: violation.vehicleName || violation.vehicleId,
                eventType: 'speed', // ✅ Marcar como evento de velocidad
                // ✅ Campos adicionales del backend para SpeedViolationPopup
                rotativoOn: violation.rotativoOn,
                inPark: violation.inPark,
                excess: violation.excess,
                durationSeconds: violation.durationSeconds,
                distanceKm: violation.distanceKm,
                totalViolations: violation.totalViolations,
                avgExcess: violation.avgExcess,
                avgSpeed: violation.avgSpeed
            }));

            setMapEvents(speedEvents);
            logger.info('Eventos de velocidad cargados', {
                count: speedEvents.length
            });
        } catch (error: unknown) {
            const msg = error instanceof Error ? error.message : String(error);
            logger.error('Error cargando eventos de velocidad', {
                error: msg,
                sessionId: sessionDayIdentifier
            });
            setMapEvents([]);
            setMapEventsError(msg || 'Error desconocido cargando eventos de velocidad.');
        } finally {
            setMapEventsLoading(false);
        }
    }, [sessionDayIdentifier, selectedVehicleId, selectedDay, userOrganizationId]);

    const loadAggregatedEvents = useCallback(async () => {
        if (!sessionDayIdentifier) {
            setMapEvents([]);
            return;
        }

        try {
            setMapEventsLoading(true);
            setMapEventsError(null);

            logger.info('Solicitando eventos agrupados para mapa', {
                sessionId: sessionDayIdentifier
            });

            type EventsSummaryCluster = {
                id?: string;
                lat: number;
                lng: number;
                events?: SessionMapEvent[];
                dominantSeverity?: string;
                frequency?: number;
                temporalFrequency?: number;
                timeSpan?: { start?: string };
            };
            const response = await apiService.get<{
                clusters: EventsSummaryCluster[];
                totalEvents: number;
                stats: {
                    grave: number;
                    moderada: number;
                    leve: number;
                };
            }>(SESSION_ENDPOINTS.EVENTS_SUMMARY, {
                params: {
                    sessionId: sessionDayIdentifier,
                    clusterRadius: 30, // ✅ Mismo radio que Puntos Negros
                    timeWindow: 60 // ✅ Misma ventana temporal que Puntos Negros
                }
            });

            if (!response.success || !response.data) {
                setMapEvents([]);
                setMapEventsError(response.error || 'No se pudieron obtener los eventos agrupados.');
                return;
            }

            const severityMap: Record<string, string> = {
                grave: 'critical',
                moderada: 'high',
                leve: 'medium',
                critical: 'critical',
                high: 'high',
                medium: 'medium'
            };

            const clusters = response.data.clusters || [];
            const aggregated = clusters.map((cluster) => {
                const representative = cluster.events?.[0];
                const dominantSeverity = (cluster.dominantSeverity || representative?.severity || 'medium').toString().toLowerCase();

                // ✅ CORRECCIÓN: Extraer todos los eventos del cluster (no solo el representativo)
                const allClusterEvents = cluster.events || [];

                // ✅ CORRECCIÓN: Extraer vehículos únicos de todos los eventos del cluster
                const vehicleIds = new Set<string>();
                const vehicleNames = new Set<string>();
                allClusterEvents.forEach((evt) => {
                    const vid = evt.vehicleId as string | undefined;
                    const vname = evt.vehicleName as string | undefined;
                    const sid = evt.session_id as string | undefined;
                    if (vid) vehicleIds.add(vid);
                    if (vname) vehicleNames.add(vname);
                    if (!vid && sid) vehicleIds.add(sid);
                });

                return {
                    id: cluster.id,
                    clusterId: cluster.id,
                    lat: cluster.lat,
                    lng: cluster.lng,
                    type: (representative?.type || 'Evento agrupado').toString().split(',')[0], // ✅ Solo primer tipo si hay múltiples
                    severity: severityMap[dominantSeverity] || 'medium',
                    timestamp: representative?.timestamp || cluster.timeSpan?.start || new Date().toISOString(),
                    si: representative?.si,
                    roll: representative?.roll,
                    ay: representative?.ay,
                    ax: representative?.ax,
                    az: representative?.az,
                    gx: representative?.gx,
                    gy: representative?.gy,
                    gz: representative?.gz,
                    speed: representative?.speed,
                    rotativoState: representative?.rotativoState,
                    gpsTimeDiff: representative?.gpsTimeDiff,
                    clusterFrequency: cluster.frequency,
                    groupedCount: representative?._groupedCount || cluster.temporalFrequency || cluster.events?.length || 1,
                    groupedEvents: (representative as { _groupedEvents?: string[] })?._groupedEvents || cluster.events?.map((evt) => evt.id as string | undefined).filter(Boolean),
                    // ✅ CORRECCIÓN: Incluir todos los eventos del cluster y vehículos
                    allClusterEvents: allClusterEvents, // Todos los eventos del cluster
                    vehicleIds: Array.from(vehicleIds),
                    vehicleNames: Array.from(vehicleNames),
                    source: 'cluster',
                    eventType: 'stability' // ✅ Marcar como evento de estabilidad
                };
            });

            setMapEvents(aggregated);
            logger.info('Eventos agrupados cargados', {
                aggregatedCount: aggregated.length
            });
        } catch (error: unknown) {
            const msg = error instanceof Error ? error.message : String(error);
            logger.error('Error cargando eventos agrupados', {
                error: msg,
                sessionId: sessionDayIdentifier
            });
            setMapEvents([]);
            setMapEventsError(msg || 'Error desconocido cargando eventos agrupados.');
        } finally {
            setMapEventsLoading(false);
        }
    }, [sessionDayIdentifier]);

    // ✅ NUEVO: Cargar eventos según el modo seleccionado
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
    };
}
