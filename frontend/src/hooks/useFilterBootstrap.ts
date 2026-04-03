import { useQuery } from '@tanstack/react-query';
import { apiService } from '../services/api';
import { FilterFireStationOption, FilterVehicleOption } from '../types/filters';
import { logger } from '../utils/logger';

const STALE_TIME_MS = 30_000; // 30 s — mirrors the old cooldown timer

// --- Vehicles (filter variant) ---

export const useFilterVehicles = () => {
    return useQuery({
        queryKey: ['filter-vehicles'],
        queryFn: async (): Promise<FilterVehicleOption[]> => {
            try {
                const res = await apiService.get<FilterVehicleOption[]>('/api/dashboard/vehicles');
                if (res.success && Array.isArray(res.data)) {
                    logger.info(`useFilterVehicles: ${res.data.length} vehículos cargados`);
                    return res.data;
                }
                // Fallback
                const fallback = await apiService.get<FilterVehicleOption[]>('/api/vehicles');
                if (fallback.success && Array.isArray(fallback.data)) {
                    logger.info(`useFilterVehicles (fallback): ${fallback.data.length} vehículos`);
                    return fallback.data;
                }
                return [];
            } catch (err) {
                logger.error('useFilterVehicles: error cargando vehículos', err);
                throw err;
            }
        },
        staleTime: STALE_TIME_MS,
        retry: 2,
    });
};

// --- Fire stations (parks) ---

export const useFilterFireStations = () => {
    return useQuery({
        queryKey: ['filter-fire-stations'],
        queryFn: async (): Promise<FilterFireStationOption[]> => {
            try {
                const res = await apiService.get<FilterFireStationOption[]>('/api/parks');
                if (res.success && Array.isArray(res.data)) {
                    logger.info(`useFilterFireStations: ${res.data.length} parques cargados`);
                    return res.data;
                }
                return [];
            } catch (err) {
                logger.error('useFilterFireStations: error cargando parques', err);
                return [];
            }
        },
        staleTime: STALE_TIME_MS,
        retry: 2,
    });
};

// --- Road types ---

const DEFAULT_ROAD_TYPES = ['autopista', 'urbana', 'rural', 'túnel', 'especial'];

export const useFilterRoadTypes = () => {
    return useQuery({
        queryKey: ['filter-road-types'],
        queryFn: async (): Promise<string[]> => {
            try {
                const res = await apiService.get<unknown[]>('/api/road-types');
                if (res.success && Array.isArray(res.data)) {
                    const types = res.data
                        .map((item) => {
                            if (typeof item === 'string') return item;
                            if (item && typeof item === 'object') {
                                const o = item as Record<string, unknown>;
                                if (typeof o.id === 'string') return o.id;
                                if (typeof o.name === 'string') return o.name;
                            }
                            return '';
                        })
                        .filter((s): s is string => s.length > 0);
                    return types.length > 0 ? types : DEFAULT_ROAD_TYPES;
                }
                return DEFAULT_ROAD_TYPES;
            } catch {
                return DEFAULT_ROAD_TYPES;
            }
        },
        staleTime: STALE_TIME_MS,
        retry: 1,
    });
};
