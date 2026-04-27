import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';
import {
    DEFAULT_FILTERS,
    DEFAULT_FILTER_PRESETS,
    FilterFireStationOption,
    FilterPreset,
    FiltersApiQuery,
    FilterState,
    FilterVehicleOption,
    GlobalFilters
} from '../types/filters';
import { logger } from '../utils/logger';
import { useAuth } from './AuthContext';
import {
    useFilterFireStations,
    useFilterRoadTypes,
    useFilterVehicles,
} from '../hooks/useFilterBootstrap';

export interface Park {
    id: string;
    name: string;
    organizationId?: string;
}

export interface ApiQueryParams {
    vehicles?: string;
    startDate?: string;
    endDate?: string;
    rotativo?: string;
    organizationId?: string;
}

interface FiltersContextType {
    filters: GlobalFilters;
    updateTrigger: number;
    filterVersion: number;
    presets: FilterPreset[];
    activePreset: string | null;
    isLoading: boolean;
    vehicles: FilterVehicleOption[];
    fireStations: FilterFireStationOption[];
    selectedFireStation: string;
    roadTypes: string[];
    hasActiveFilters: boolean;
    activeFiltersCount: number;
    updateFilters: (newFilters: Partial<GlobalFilters>) => void;
    applyPreset: (presetId: string) => void;
    resetFilters: () => void;
    createPreset: (name: string, filters: Partial<GlobalFilters>) => void;
    deletePreset: (presetId: string) => void;
    selectFireStation: (fireStationId: string, preserveVehicles?: boolean) => void;
    getApiQuery: () => FiltersApiQuery;
}

const FiltersContext = createContext<FiltersContextType | undefined>(undefined);

function loadPresets(userId: string | undefined): FilterPreset[] {
    const deletedPresetsKey = `deleted_presets_${userId}`;
    let deletedPresetIds: string[] = [];
    try {
        deletedPresetIds = JSON.parse(localStorage.getItem(deletedPresetsKey) ?? '[]');
    } catch { /* ignore */ }

    const available = DEFAULT_FILTER_PRESETS.filter(
        p => p.isDefault || !deletedPresetIds.includes(p.id)
    );

    let custom: FilterPreset[] = [];
    if (userId) {
        try {
            const raw = localStorage.getItem(`presets_${userId}`);
            const parsed = raw ? (JSON.parse(raw) as unknown) : null;
            if (Array.isArray(parsed)) custom = parsed as FilterPreset[];
        } catch { /* ignore */ }
    }

    return [...available, ...custom];
}

export const FiltersProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const { user } = useAuth();

    // --- Server state (React Query) ---
    const vehiclesQuery = useFilterVehicles();
    const fireStationsQuery = useFilterFireStations();
    const roadTypesQuery = useFilterRoadTypes();

    const allVehicles: FilterVehicleOption[] = vehiclesQuery.data ?? [];
    const fireStations: FilterFireStationOption[] = fireStationsQuery.data ?? [];
    const roadTypes: string[] = roadTypesQuery.data ?? [];
    const isLoading = vehiclesQuery.isLoading || fireStationsQuery.isLoading;

    // --- UI selection state ---
    const [state, setState] = useState<FilterState>(() => ({
        filters: DEFAULT_FILTERS,
        presets: loadPresets(user?.id),
        activePreset: null,
        isLoading: false,
    }));
    const [updateTrigger, setUpdateTrigger] = useState(0);
    const [filterVersion, setFilterVersion] = useState(0);
    const [selectedFireStation, setSelectedFireStation] = useState<string>('');

    // vehicles visible list (filtered by selected fire station)
    const vehicles: FilterVehicleOption[] = selectedFireStation
        ? allVehicles.filter(v => v.parkId === selectedFireStation)
        : allVehicles;

    const saveFilters = useCallback((filters: GlobalFilters) => {
        if (user?.id) {
            localStorage.setItem(`filters_${user.id}`, JSON.stringify(filters));
        }
    }, [user]);

    const bumpTriggers = useCallback(() => {
        setUpdateTrigger(prev => prev + 1);
        setFilterVersion(prev => prev + 1);
    }, []);

    const updateFilters = useCallback((newFilters: Partial<GlobalFilters>) => {
        setState(prev => {
            const updated = { ...prev.filters, ...newFilters };
            setTimeout(() => saveFilters(updated), 300);
            return { ...prev, filters: updated, activePreset: null };
        });
        bumpTriggers();
    }, [saveFilters, bumpTriggers]);

    const selectFireStation = useCallback((fireStationId: string, preserveVehicles = false) => {
        setSelectedFireStation(fireStationId);
        if (!preserveVehicles) {
            setState(prev => ({
                ...prev,
                filters: { ...prev.filters, vehicles: [] }
            }));
        }
        bumpTriggers();
    }, [bumpTriggers]);

    const applyPreset = useCallback((presetId: string) => {
        const preset = state.presets.find(p => p.id === presetId);
        if (!preset) return;

        if (preset.selectedFireStation !== undefined) {
            selectFireStation(preset.selectedFireStation, true);
        }

        const updatedFilters = { ...DEFAULT_FILTERS, ...preset.filters };
        setState(prev => ({ ...prev, filters: updatedFilters, activePreset: presetId }));
        saveFilters(updatedFilters);
        bumpTriggers();
    }, [state.presets, saveFilters, selectFireStation, bumpTriggers]);

    const resetFilters = useCallback(() => {
        setState(prev => ({ ...prev, filters: DEFAULT_FILTERS, activePreset: 'today' }));
        saveFilters(DEFAULT_FILTERS);
        setUpdateTrigger(prev => prev + 1);
    }, [saveFilters]);

    const createPreset = useCallback((name: string, filters: Partial<GlobalFilters>) => {
        const newPreset: FilterPreset = {
            id: `custom_${Date.now()}`,
            name,
            filters: { ...filters },
            selectedFireStation,
        };
        setState(prev => ({ ...prev, presets: [...prev.presets, newPreset] }));

        if (user?.id) {
            const saved = localStorage.getItem(`presets_${user.id}`) ?? '[]';
            try {
                const list = JSON.parse(saved) as FilterPreset[];
                list.push(newPreset);
                localStorage.setItem(`presets_${user.id}`, JSON.stringify(list));
                logger.info('Preset guardado:', { name, preset: newPreset });
            } catch (err) {
                logger.error('Error guardando preset en localStorage:', err);
                localStorage.setItem(`presets_${user.id}`, JSON.stringify([newPreset]));
            }
        }
    }, [selectedFireStation, user]);

    const deletePreset = useCallback((presetId: string) => {
        const preset = state.presets.find(p => p.id === presetId);
        if (preset?.isDefault) {
            logger.warn('No se puede eliminar un preset por defecto protegido:', presetId);
            return;
        }

        const isDefaultPreset = DEFAULT_FILTER_PRESETS.some(p => p.id === presetId);

        setState(prev => ({
            ...prev,
            presets: prev.presets.filter(p => p.id !== presetId),
            activePreset: prev.activePreset === presetId ? null : prev.activePreset,
        }));

        if (user?.id) {
            if (isDefaultPreset) {
                const key = `deleted_presets_${user.id}`;
                try {
                    const list = JSON.parse(localStorage.getItem(key) ?? '[]') as string[];
                    if (!list.includes(presetId)) {
                        list.push(presetId);
                        localStorage.setItem(key, JSON.stringify(list));
                    }
                } catch (err) {
                    logger.error('Error guardando preset eliminado:', err);
                    localStorage.setItem(key, JSON.stringify([presetId]));
                }
            } else {
                const key = `presets_${user.id}`;
                try {
                    const list = JSON.parse(localStorage.getItem(key) ?? '[]') as FilterPreset[];
                    localStorage.setItem(key, JSON.stringify(list.filter(p => p.id !== presetId)));
                } catch (err) {
                    logger.error('Error eliminando preset de localStorage:', err);
                }
            }
        }
    }, [user, state.presets]);

    const getApiQuery = useCallback((): FiltersApiQuery => {
        const query: FiltersApiQuery = {};
        if (state.filters.vehicles.length > 0) query.vehicles = state.filters.vehicles.join(',');
        if (state.filters.dateRange?.start) query.startDate = state.filters.dateRange.start;
        if (state.filters.dateRange?.end) query.endDate = state.filters.dateRange.end;
        if (state.filters.rotativo !== 'all') query.rotativo = state.filters.rotativo;
        if (user?.organizationId) query.organizationId = user.organizationId;
        return query;
    }, [state.filters, user]);

    const hasActiveFilters = useMemo(() => (
        state.filters.vehicles.length > 0 ||
        state.filters.rotativo !== 'all' ||
        state.filters.clave.length < 4 ||
        state.filters.severity.length < 3 ||
        state.filters.roadType.length > 0 ||
        state.filters.sessionType !== 'all'
    ), [state.filters]);

    const activeFiltersCount = useMemo(() => {
        let count = 0;
        if (state.filters.vehicles.length > 0) count++;
        if (state.filters.rotativo !== 'all') count++;
        if (state.filters.clave.length < 4) count++;
        if (state.filters.severity.length < 3) count++;
        if (state.filters.roadType.length > 0) count++;
        if (state.filters.sessionType !== 'all') count++;
        return count;
    }, [state.filters]);

    const value = useMemo<FiltersContextType>(() => ({
        filters: state.filters,
        updateTrigger,
        filterVersion,
        presets: state.presets,
        activePreset: state.activePreset,
        isLoading,
        vehicles,
        fireStations,
        selectedFireStation,
        roadTypes,
        hasActiveFilters,
        activeFiltersCount,
        updateFilters,
        applyPreset,
        resetFilters,
        createPreset,
        deletePreset,
        selectFireStation,
        getApiQuery,
    }), [
        state.filters,
        updateTrigger,
        filterVersion,
        state.presets,
        state.activePreset,
        isLoading,
        vehicles,
        fireStations,
        selectedFireStation,
        roadTypes,
        hasActiveFilters,
        activeFiltersCount,
        updateFilters,
        applyPreset,
        resetFilters,
        createPreset,
        deletePreset,
        selectFireStation,
        getApiQuery,
    ]);

    return (
        <FiltersContext.Provider value={value}>
            {children}
        </FiltersContext.Provider>
    );
};

export const useFiltersContext = () => {
    const context = useContext(FiltersContext);
    if (!context) {
        throw new Error('useFiltersContext debe usarse dentro de FiltersProvider');
    }
    return context;
};

/** Devuelve el contexto o undefined si no hay provider (no lanza). Para useGlobalFilters y cumplir rules-of-hooks. */
export const useOptionalFiltersContext = (): FiltersContextType | undefined => {
    return useContext(FiltersContext);
};
