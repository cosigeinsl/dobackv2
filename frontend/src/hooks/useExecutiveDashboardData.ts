import { useCallback, useEffect, useState } from 'react';
import { getOrganizationId } from '../config/organization';
import { useAuth } from './useAuth';
import { useGlobalFilters } from './useGlobalFilters';
import { useKPIsData } from './useUnifiedDataLoader';
import { apiService } from '../services/api';
import { logger } from '../utils/logger';

interface HeatmapPoint {
    id: string;
    lat: number;
    lng: number;
    intensity: number;
    timestamp?: string;
    vehicleId?: string;
    vehicleName?: string;
    eventType?: string;
    severity: string;
    speed: number;
    speedLimit: number;
    rotativo: boolean;
    roadType?: string;
    location: string;
}

interface HeatmapData {
    points: HeatmapPoint[];
    routes: unknown[];
    geofences: unknown[];
}

interface SpeedViolation {
    id: string;
    lat: number;
    lng: number;
    speed: number;
    speedLimit: number;
    timestamp?: string;
    vehicleId?: string;
    vehicleName?: string;
    violationType?: string;
    roadType?: string;
    rotativoOn?: boolean;
    location: string;
}

interface ClusterData {
    events?: SpeedViolation[];
}

interface ParksKPIData {
    vehiclesInParks: number;
    vehiclesOutOfParks: number;
    averageTimeOutside: number;
    parkEntriesToday: number;
    parkExitsToday: number;
    parksData: unknown[];
}

export const useExecutiveDashboardData = () => {
    const { user } = useAuth();
    const { filters } = useGlobalFilters();
    
    const [heatmapData, setHeatmapData] = useState<HeatmapData>({ points: [], routes: [], geofences: [] });
    const [speedViolations, setSpeedViolations] = useState<SpeedViolation[]>([]);
    const [blackSpotsData, setBlackSpotsData] = useState<{ clusters: ClusterData[]; ranking: unknown[] }>({ clusters: [], ranking: [] });
    const [parksKPIs, setParksKPIs] = useState<ParksKPIData>({
        vehiclesInParks: 0,
        vehiclesOutOfParks: 0,
        averageTimeOutside: 0,
        parkEntriesToday: 0,
        parkExitsToday: 0,
        parksData: []
    });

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

            const response = await apiService.get(`/api/parks/kpis?organizationId=${orgId}`);
            if (response.success && response.data) {
                setParksKPIs(response.data);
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

            const response = await apiService.get<{ success: boolean; data: { clusters: ClusterData[] } }>(
                `/api/hotspots/critical-points?${params.toString()}`
            );

            if (response.data && response.data.success && response.data.data?.clusters) {
                const clusters = response.data.data.clusters;
                const points: HeatmapPoint[] = [];
                clusters.forEach((cluster: ClusterData) => {
                    (cluster.events || []).forEach((event: SpeedViolation, idx: number) => {
                        const sev = event.severity || 'leve';
                        const intensity = sev === 'grave' ? 0.9 : sev === 'moderada' ? 0.6 : 0.3;
                        points.push({
                            id: `${cluster.id}-${idx}`,
                            lat: event.lat,
                            lng: event.lng,
                            intensity,
                            timestamp: event.timestamp,
                            vehicleId: event.vehicleId,
                            vehicleName: event.vehicleName || event.vehicleId,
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

                setHeatmapData({ points, routes: [], geofences: [] });
            } else {
                setHeatmapData({ points: [], routes: [], geofences: [] });
            }
        } catch (err) {
            logger.error('Error fetching heatmap data:', err);
            setHeatmapData({ points: [], routes: [], geofences: [] });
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

            const response = await apiService.get<{ success: boolean; data: { violations: SpeedViolation[] } }>(
                `/api/speed/violations?${params.toString()}`
            );

            if (response.data && response.data.success && response.data.data?.violations) {
                const violations = response.data.data.violations.map((v: SpeedViolation) => ({
                    id: v.id,
                    lat: v.lat,
                    lng: v.lng,
                    speed: v.speed,
                    speedLimit: v.speedLimit,
                    timestamp: v.timestamp,
                    vehicleId: v.vehicleId,
                    vehicleName: v.vehicleName || v.vehicleId,
                    violationType: v.violationType,
                    roadType: v.roadType,
                    rotativoOn: v.rotativoOn,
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
