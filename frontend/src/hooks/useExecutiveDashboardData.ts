import { useCallback, useEffect, useState } from 'react';
import { getOrganizationId } from '../config/organization';
import { useAuth } from './useAuth';
import { useGlobalFilters } from './useGlobalFilters';
import { useKPIsData } from './useUnifiedDataLoader';
import { apiService } from '../services/api';
import { logger } from '../utils/logger';

/** Evento dentro de un cluster en `/api/hotspots/critical-points`. */
interface CriticalPointsClusterEvent {
    lat?: number;
    lng?: number;
    severity?: string;
    timestamp?: string;
    vehicleId?: string;
    vehicleName?: string;
    eventType?: string;
    speed?: number;
    speedLimit?: number;
    rotativo?: boolean;
    roadType?: string;
    location?: string;
}

interface CriticalPointsCluster {
    id: string;
    events?: CriticalPointsClusterEvent[];
}

/** Respuesta anidada que consume el hook (compat con capas `data`). */
/** Soporta cuerpo plano `{ clusters }`, `ApiResponse` o capas anidadas `data`. */
function extractCriticalClusters(raw: unknown): CriticalPointsCluster[] | null {
    if (!raw || typeof raw !== 'object') return null;
    const r = raw as Record<string, unknown>;
    if (Array.isArray(r.clusters)) {
        return r.clusters as CriticalPointsCluster[];
    }
    const d = r.data;
    if (d && typeof d === 'object') {
        const inner = d as Record<string, unknown>;
        if (Array.isArray(inner.clusters)) {
            return inner.clusters as CriticalPointsCluster[];
        }
        if (inner.success && inner.data && typeof inner.data === 'object') {
            const dd = inner.data as { clusters?: CriticalPointsCluster[] };
            if (Array.isArray(dd.clusters)) return dd.clusters;
        }
    }
    return null;
}

function extractSpeedViolations(raw: unknown): SpeedViolationRaw[] | null {
    if (!raw || typeof raw !== 'object') return null;
    const r = raw as Record<string, unknown>;
    if (Array.isArray(r.violations)) {
        return r.violations as SpeedViolationRaw[];
    }
    const d = r.data;
    if (d && typeof d === 'object') {
        const inner = d as Record<string, unknown>;
        if (Array.isArray(inner.violations)) {
            return inner.violations as SpeedViolationRaw[];
        }
        if (inner.success && inner.data && typeof inner.data === 'object') {
            const dd = inner.data as { violations?: SpeedViolationRaw[] };
            if (Array.isArray(dd.violations)) return dd.violations;
        }
    }
    return null;
}

interface SpeedViolationRaw {
    id: string;
    lat?: number;
    lng?: number;
    speed?: number;
    speedLimit?: number;
    timestamp?: string;
    vehicleId?: string;
    vehicleName?: string;
    violationType?: string;
    roadType?: string;
    rotativoOn?: boolean;
}

export interface ExecutiveHeatmapPoint {
    id: string;
    lat: number;
    lng: number;
    intensity: number;
    timestamp?: string;
    vehicleId?: string;
    vehicleName: string;
    eventType?: string;
    severity: string;
    speed: number;
    speedLimit: number;
    rotativo: boolean;
    roadType: string;
    location: string;
}

export interface ExecutiveHeatmapState {
    points: ExecutiveHeatmapPoint[];
    routes: unknown[];
    geofences: unknown[];
}

export interface ExecutiveSpeedViolationRow {
    id: string;
    lat: number;
    lng: number;
    speed: number;
    speedLimit: number;
    timestamp?: string;
    vehicleId?: string;
    vehicleName: string;
    violationType?: string;
    roadType?: string;
    rotativoOn: boolean;
    location: string;
}

export interface ExecutiveBlackSpotsState {
    clusters: unknown[];
    ranking: unknown[];
}

export interface ExecutiveParksKpisState {
    vehiclesInParks: number;
    vehiclesOutOfParks: number;
    averageTimeOutside: number;
    parkEntriesToday: number;
    parkExitsToday: number;
    parksData: unknown[];
}

const EMPTY_HEATMAP: ExecutiveHeatmapState = { points: [], routes: [], geofences: [] };

const DEFAULT_PARKS_KPIS: ExecutiveParksKpisState = {
    vehiclesInParks: 0,
    vehiclesOutOfParks: 0,
    averageTimeOutside: 0,
    parkEntriesToday: 0,
    parkExitsToday: 0,
    parksData: []
};

export const useExecutiveDashboardData = () => {
    const { user } = useAuth();
    const { filters } = useGlobalFilters();

    const [heatmapData, setHeatmapData] = useState<ExecutiveHeatmapState>(EMPTY_HEATMAP);
    const [speedViolations, setSpeedViolations] = useState<ExecutiveSpeedViolationRow[]>([]);
    const [blackSpotsData, setBlackSpotsData] = useState<ExecutiveBlackSpotsState>({
        clusters: [],
        ranking: []
    });
    const [parksKPIs, setParksKPIs] = useState<ExecutiveParksKpisState>(DEFAULT_PARKS_KPIS);

    // Hook de KPIs unificado
    const {
        data: kpisData,
        isLoading: kpisLoading,
        error: kpisError
    } = useKPIsData({
        enabled: !!user?.organizationId
    });

    // Cargar KPIs de Parques
    const fetchParksKPIs = useCallback(async () => {
        try {
            const orgId = getOrganizationId(user?.organizationId);
            if (!orgId) return;

            const response = await apiService.get<{ success?: boolean; data?: Partial<ExecutiveParksKpisState> }>(
                `/api/parks/kpis?organizationId=${orgId}`
            );
            if (response?.success && response.data) {
                setParksKPIs({ ...DEFAULT_PARKS_KPIS, ...response.data });
            }
        } catch (err) {
            logger.error('Error cargando KPIs de Parques:', err);
        }
    }, [user?.organizationId]);

    // Cargar datos del heatmap (Puntos Negros)
    const fetchHeatmapData = useCallback(async () => {
        try {
            const orgId = getOrganizationId(user?.organizationId);
            const params = new URLSearchParams();
            if (orgId) params.append('organizationId', orgId);
            if (filters.vehicles && filters.vehicles.length > 0) {
                params.append('vehicleIds', filters.vehicles.join(','));
            }
            if (filters.dateRange?.start) params.append('startDate', filters.dateRange.start);
            if (filters.dateRange?.end) params.append('endDate', filters.dateRange.end);
            params.append('severity', 'all');
            params.append('rotativoOn', 'all');
            params.append('clusterRadius', '20');
            params.append('minFrequency', '1');

            const response = await apiService.get<unknown>(
                `/api/hotspots/critical-points?${params.toString()}`
            );

            const clusters = extractCriticalClusters(response);
            if (clusters !== null) {
                const points: ExecutiveHeatmapPoint[] = [];
                clusters.forEach((cluster) => {
                    (cluster.events || []).forEach((event, idx: number) => {
                        const lat = event.lat ?? 0;
                        const lng = event.lng ?? 0;
                        const sev = event.severity || 'leve';
                        const intensity = sev === 'grave' ? 0.9 : sev === 'moderada' ? 0.6 : 0.3;
                        points.push({
                            id: `${cluster.id}-${idx}`,
                            lat,
                            lng,
                            intensity,
                            timestamp: event.timestamp,
                            vehicleId: event.vehicleId,
                            vehicleName: String(event.vehicleName || event.vehicleId || 'Desconocido'),
                            eventType: event.eventType,
                            severity: sev,
                            speed: event.speed || 0,
                            speedLimit: event.speedLimit || 0,
                            rotativo: event.rotativo || false,
                            roadType: event.roadType || 'urban',
                            location: event.location || `${event.lat?.toFixed(4)}, ${event.lng?.toFixed(4)}`
                        });
                    });
                });

                setHeatmapData({ ...EMPTY_HEATMAP, points });
            } else {
                setHeatmapData(EMPTY_HEATMAP);
            }
        } catch (err) {
            logger.error('Error fetching heatmap data:', err);
            setHeatmapData(EMPTY_HEATMAP);
        }
    }, [user?.organizationId, filters.vehicles, filters.dateRange?.start, filters.dateRange?.end]);

    // Cargar datos de violaciones de velocidad
    const fetchSpeedViolations = useCallback(async () => {
        try {
            const orgId = getOrganizationId(user?.organizationId);
            const params = new URLSearchParams();
            if (orgId) params.append('organizationId', orgId);
            if (filters.vehicles && filters.vehicles.length > 0) {
                params.append('vehicleIds', filters.vehicles.join(','));
            }
            if (filters.dateRange?.start) params.append('startDate', filters.dateRange.start);
            if (filters.dateRange?.end) params.append('endDate', filters.dateRange.end);
            params.append('rotativoOn', 'all');
            params.append('violationType', 'all');
            params.append('inPark', 'all');
            params.append('minSpeed', '0');

            const response = await apiService.get<unknown>(`/api/speed/violations?${params.toString()}`);

            const rawViolations = extractSpeedViolations(response);
            if (rawViolations !== null) {
                const violations: ExecutiveSpeedViolationRow[] = rawViolations.map((v) => ({
                    id: v.id,
                    lat: v.lat ?? 0,
                    lng: v.lng ?? 0,
                    speed: v.speed ?? 0,
                    speedLimit: v.speedLimit ?? 0,
                    timestamp: v.timestamp,
                    vehicleId: v.vehicleId,
                    vehicleName: v.vehicleName || v.vehicleId || '',
                    violationType: v.violationType,
                    roadType: v.roadType,
                    rotativoOn: v.rotativoOn ?? false,
                    location: `${(v.lat ?? 0).toFixed(4)}, ${(v.lng ?? 0).toFixed(4)}`
                }));

                setSpeedViolations(violations);
            } else {
                setSpeedViolations([]);
            }
        } catch (err) {
            logger.error('Error fetching speed violations:', err);
            setSpeedViolations([]);
        }
    }, [user?.organizationId, filters.vehicles, filters.dateRange?.start, filters.dateRange?.end]);

    useEffect(() => {
        fetchParksKPIs();
    }, [fetchParksKPIs]);

    // Cargar heatmap y speed violations cuando cambian los filtros
    useEffect(() => {
        fetchHeatmapData();
    }, [fetchHeatmapData]);

    useEffect(() => {
        fetchSpeedViolations();
    }, [fetchSpeedViolations]);

    return {
        kpisData,
        kpisLoading,
        kpisError,
        heatmapData,
        speedViolations,
        blackSpotsData,
        parksKPIs,
        setBlackSpotsData,
        fetchHeatmapData,
        fetchSpeedViolations
    };
};
