import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { apiService } from '../services/api';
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

const FILTERS_LOAD_COOLDOWN_MS = 30000;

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

type SharedFiltersBootstrap = {
    loadedAt: number;
    vehicles: FilterVehicleOption[];
    fireStations: FilterFireStationOption[];
    roadTypes: string[];
};

const sharedBootstrapByUser = new Map<string, SharedFiltersBootstrap>();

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

export const FiltersProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const { user, isAuthenticated, isLoading: authLoading } = useAuth();
    const [state, setState] = useState<FilterState>({
        filters: DEFAULT_FILTERS,
        presets: DEFAULT_FILTER_PRESETS,
        activePreset: null,
        isLoading: false
    });
    const [updateTrigger, setUpdateTrigger] = useState(0);
    const [filterVersion, setFilterVersion] = useState(0);
    const [vehicles, setVehicles] = useState<FilterVehicleOption[]>([]);
    const [allVehicles, setAllVehicles] = useState<FilterVehicleOption[]>([]);
    const [fireStations, setFireStations] = useState<FilterFireStationOption[]>([]);
    const [selectedFireStation, setSelectedFireStation] = useState<string>('');
    const [roadTypes, setRoadTypes] = useState<string[]>([]);
    
    // ✅ REF para rastrear el último estado de autenticación
    const lastAuthStateRef = useRef<{ isAuthenticated: boolean; userId?: string; orgId?: string }>({
        isAuthenticated: false
    });
    
    // ✅ REF para forzar carga cuando el usuario se autentica
    const forceLoadRef = useRef<boolean>(false);
    
    // ✅ REF para evitar cargas duplicadas
    const isLoadingDataRef = useRef<boolean>(false);

    // Cargar datos iniciales
    useEffect(() => {
        const loadInitialData = async () => {
            // ✅ Evitar cargas duplicadas
            if (isLoadingDataRef.current) {
                logger.info('⏸️ FiltersContext: Carga ya en progreso, saltando...');
                return;
            }

            const userKey = `${user?.id || 'unknown'}_${user?.organizationId || 'unknown'}`;
            const existingBootstrap = sharedBootstrapByUser.get(userKey);
            const now = Date.now();
            if (existingBootstrap && (now - existingBootstrap.loadedAt) < FILTERS_LOAD_COOLDOWN_MS) {
                logger.info('✅ FiltersContext: Usando bootstrap en memoria (cooldown activo)', {
                    userKey,
                    ageMs: now - existingBootstrap.loadedAt,
                    vehicles: existingBootstrap.vehicles.length,
                    fireStations: existingBootstrap.fireStations.length,
                    roadTypes: existingBootstrap.roadTypes.length
                });

                setVehicles(existingBootstrap.vehicles);
                setAllVehicles(existingBootstrap.vehicles);
                setFireStations(existingBootstrap.fireStations);
                setRoadTypes(existingBootstrap.roadTypes);

                if (user?.id && user?.organizationId) {
                    const cacheKey = `vehicles_loaded_${user.id}_${user.organizationId}`;
                    localStorage.setItem(cacheKey, 'true');
                }
                return;
            }
            
            isLoadingDataRef.current = true;
            try {
                setState(prev => ({ ...prev, isLoading: true }));

                // Cargar vehículos
                let vehicleList: FilterVehicleOption[] = [];
                try {
                    logger.info('Cargando vehículos desde /api/dashboard/vehicles');
                    const dashboardVehiclesResponse = await apiService.get<FilterVehicleOption[]>(
                        '/api/dashboard/vehicles'
                    );

                    if (dashboardVehiclesResponse.success && Array.isArray(dashboardVehiclesResponse.data)) {
                        vehicleList = dashboardVehiclesResponse.data;
                        logger.info(`✅ ${vehicleList.length} vehículos cargados exitosamente`);
                    } else {
                        logger.warn('Respuesta inesperada de /api/dashboard/vehicles:', dashboardVehiclesResponse);
                    }
                } catch (error) {
                    logger.warn('Error al cargar desde /api/dashboard/vehicles, intentando /api/vehicles:', error);
                    try {
                        const vehiclesResponse = await apiService.get<FilterVehicleOption[]>('/api/vehicles');
                        if (vehiclesResponse.success && Array.isArray(vehiclesResponse.data)) {
                            vehicleList = vehiclesResponse.data;
                            logger.info(`✅ ${vehicleList.length} vehículos cargados desde /api/vehicles`);
                        }
                    } catch (fallbackError) {
                        logger.error('Error al cargar vehículos desde ambos endpoints:', fallbackError);
                    }
                }

                // Usar parkId que ya devuelve el backend; no reasignar por nombre
                setVehicles(vehicleList);
                setAllVehicles(vehicleList);
                logger.info('Vehículos actualizados en el contexto:', vehicleList.length);

                if (user?.id && user?.organizationId && vehicleList.length > 0) {
                    const cacheKey = `vehicles_loaded_${user.id}_${user.organizationId}`;
                    localStorage.setItem(cacheKey, 'true');
                }

                let loadedFireStations: FilterFireStationOption[] = [];
                let loadedRoadTypes: string[] = ['autopista', 'urbana', 'rural', 'túnel', 'especial'];

                // Cargar parques: todos los de la organización (backend ya filtra por organizationId)
                try {
                    const parksResponse = await apiService.get<FilterFireStationOption[]>('/api/parks');
                    if (parksResponse.success && Array.isArray(parksResponse.data)) {
                        loadedFireStations = parksResponse.data;
                        setFireStations(loadedFireStations);
                        logger.info(`✅ ${loadedFireStations.length} parques cargados (organización)`);
                    }
                } catch (error) {
                    logger.warn('Error al cargar parques, usando array vacío:', error);
                    loadedFireStations = [];
                    setFireStations(loadedFireStations);
                }

                // Cargar tipos de vía
                try {
                    const roadTypesResponse = await apiService.get<unknown[]>('/api/road-types');
                    if (roadTypesResponse.success && Array.isArray(roadTypesResponse.data)) {
                        loadedRoadTypes = roadTypesResponse.data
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
                        setRoadTypes(loadedRoadTypes);
                    }
                } catch (error) {
                    logger.warn('Error al cargar tipos de vía, usando valores por defecto:', error);
                    loadedRoadTypes = ['autopista', 'urbana', 'rural', 'túnel', 'especial'];
                    setRoadTypes(loadedRoadTypes);
                }

                sharedBootstrapByUser.set(userKey, {
                    loadedAt: Date.now(),
                    vehicles: vehicleList,
                    fireStations: loadedFireStations,
                    roadTypes: loadedRoadTypes
                });

                // ✅ Cargar lista de presets eliminados (para no restaurarlos)
                const deletedPresetsKey = `deleted_presets_${user?.id}`;
                const deletedPresetsData = localStorage.getItem(deletedPresetsKey);
                let deletedPresetIds: string[] = [];
                if (deletedPresetsData) {
                    try {
                        deletedPresetIds = JSON.parse(deletedPresetsData);
                    } catch (error) {
                        logger.warn('Error parsing deleted presets:', error);
                    }
                }

                // ✅ Filtrar presets por defecto: excluir los eliminados (excepto los protegidos con isDefault: true)
                const availableDefaultPresets = DEFAULT_FILTER_PRESETS.filter(preset => {
                    // Los protegidos siempre se incluyen
                    if (preset.isDefault) return true;
                    // Los no protegidos solo se incluyen si NO están en la lista de eliminados
                    return !deletedPresetIds.includes(preset.id);
                });

                // ✅ Cargar presets personalizados del usuario
                let customPresets: FilterPreset[] = [];
                if (user?.id) {
                    const savedPresets = localStorage.getItem(`presets_${user.id}`);
                    if (savedPresets) {
                        try {
                            const parsedPresets = JSON.parse(savedPresets) as unknown;
                            if (Array.isArray(parsedPresets) && parsedPresets.length > 0) {
                                customPresets = parsedPresets as FilterPreset[];
                                logger.info('✅ Presets personalizados cargados:', parsedPresets.length);
                            }
                        } catch (error) {
                            logger.warn('Error parsing saved presets:', error);
                        }
                    }
                }

                // ✅ Combinar presets por defecto disponibles + presets personalizados
                setState(prev => ({
                    ...prev,
                    presets: [...availableDefaultPresets, ...customPresets]
                }));

            } catch (error) {
                logger.error('Error loading initial filter data:', error);
                // Asegurar que los arrays no queden undefined
                setVehicles([]);
                setAllVehicles([]);
                setFireStations([]);
                setRoadTypes(['autopista', 'urbana', 'rural', 'túnel', 'especial']);
            } finally {
                setState(prev => ({ ...prev, isLoading: false }));
                isLoadingDataRef.current = false; // ✅ Resetear flag
            }
        };

        // ✅ Detectar cambio de autenticación
        const authChanged = 
            lastAuthStateRef.current.isAuthenticated !== isAuthenticated ||
            lastAuthStateRef.current.userId !== user?.id ||
            lastAuthStateRef.current.orgId !== user?.organizationId;
        
        // ✅ Detectar si el usuario se acaba de autenticar
        const justAuthenticated = !lastAuthStateRef.current.isAuthenticated && isAuthenticated;
        
        if (authChanged) {
            logger.info('🔄 FiltersContext: Estado de autenticación cambió', {
                oldAuth: lastAuthStateRef.current.isAuthenticated,
                newAuth: isAuthenticated,
                oldUserId: lastAuthStateRef.current.userId,
                newUserId: user?.id,
                oldOrgId: lastAuthStateRef.current.orgId,
                newOrgId: user?.organizationId,
                justAuthenticated
            });
            lastAuthStateRef.current = {
                isAuthenticated,
                userId: user?.id,
                orgId: user?.organizationId ?? undefined
            };
            
            // ✅ Si el usuario se acaba de autenticar, forzar carga
            if (justAuthenticated) {
                forceLoadRef.current = true;
                logger.info('🚀 FiltersContext: Usuario se acaba de autenticar, forzando carga');
            }
        }

        // ✅ LOG INICIAL para diagnosticar
        logger.info('🔄 FiltersContext useEffect ejecutado', {
            authLoading,
            isAuthenticated,
            hasUser: !!user,
            userId: user?.id,
            organizationId: user?.organizationId,
            authChanged,
            vehiclesCount: vehicles.length
        });

        // Solo cargar datos si la autenticación está completa y el usuario está autenticado
        if (!authLoading && isAuthenticated && user?.id && user?.organizationId) {
            // ✅ Si se fuerza la carga (usuario se acaba de autenticar), cargar siempre
            if (forceLoadRef.current) {
                forceLoadRef.current = false; // Resetear flag
                logger.info('🚀 FiltersContext: Forzando carga (usuario se acaba de autenticar)', {
                    userId: user.id,
                    organizationId: user.organizationId,
                    vehiclesCount: vehicles.length
                });
                loadInitialData();
                return;
            }
            
            // ✅ Si ya hay vehículos cargados Y no cambió la autenticación Y no se fuerza la carga, no recargar
            const cacheKey = `vehicles_loaded_${user.id}_${user.organizationId}`;
            const hasCache = localStorage.getItem(cacheKey);
            
            if (vehicles.length > 0 && !authChanged && !justAuthenticated && hasCache && !forceLoadRef.current) {
                logger.info('✅ FiltersContext: Vehículos ya cargados, saltando recarga', {
                    vehiclesCount: vehicles.length,
                    authChanged,
                    justAuthenticated,
                    hasCache: !!hasCache
                });
                return;
            }
            
            logger.info('✅ FiltersContext: Usuario autenticado detectado, cargando datos de filtros...', {
                userId: user.id,
                organizationId: user.organizationId,
                vehiclesCount: vehicles.length,
                justAuthenticated,
                authChanged
            });
            
            // ✅ Cargar inmediatamente si no hay vehículos o si cambió la autenticación
            const shouldLoadImmediately = vehicles.length === 0 || authChanged || justAuthenticated;
            const delay = shouldLoadImmediately ? 0 : 100;
            
            logger.info('🚀 FiltersContext: Programando carga de datos', {
                delay,
                vehiclesCount: vehicles.length,
                authChanged,
                justAuthenticated,
                shouldLoadImmediately
            });
            
            const timeoutId = setTimeout(() => {
                logger.info('🚀 FiltersContext: Ejecutando loadInitialData', {
                    delay,
                    vehiclesCount: vehicles.length,
                    authChanged,
                    justAuthenticated
                });
                loadInitialData();
            }, delay);

            return () => clearTimeout(timeoutId);
        } else if (!authLoading && !isAuthenticated) {
            logger.debug('FiltersContext: Usuario no autenticado, no se cargarán datos de filtros', {
                authLoading,
                isAuthenticated,
                hasUser: !!user
            });
            return undefined;
        } else if (authLoading) {
            logger.info('⏳ FiltersContext: Autenticación en progreso, esperando...', {
                authLoading,
                isAuthenticated,
                hasUser: !!user
            });
            return undefined;
        } else {
            logger.debug('FiltersContext: Usuario no autenticado o datos incompletos', {
                hasUser: !!user,
                isAuthenticated,
                authLoading,
                hasUserId: !!user?.id,
                hasOrgId: !!user?.organizationId
            });
            return undefined;
        }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- user/vehicles.length stable for init
    }, [user?.id, user?.organizationId, isAuthenticated, authLoading]);
    

    const saveFilters = useCallback((filters: GlobalFilters) => {
        if (user?.id) {
            localStorage.setItem(`filters_${user.id}`, JSON.stringify(filters));
        }
    }, [user]);

    const updateFilters = useCallback((newFilters: Partial<GlobalFilters>) => {
        setState(prev => {
            const updatedFilters = { ...prev.filters, ...newFilters };

            setTimeout(() => saveFilters(updatedFilters), 300);

            return {
                ...prev,
                filters: updatedFilters,
                activePreset: null
            };
        });

        // ⭐ Incrementar trigger para forzar actualización
        setUpdateTrigger(prev => prev + 1);
        setFilterVersion(prev => prev + 1);
    }, [saveFilters]);

    const selectFireStation = useCallback((fireStationId: string, preserveVehicles = false) => {
        setSelectedFireStation(fireStationId);
        if (!fireStationId) {
            setVehicles(allVehicles);
        } else {
            const filtered = allVehicles.filter((vehicle) => vehicle.parkId === fireStationId);
            setVehicles(filtered);

            // ✅ Solo limpiar vehículos seleccionados si NO se están preservando (aplicación manual vs preset)
            if (!preserveVehicles) {
                setState(prev => ({
                    ...prev,
                    filters: {
                        ...prev.filters,
                        vehicles: []
                    }
                }));
            }
        }
        setUpdateTrigger(prev => prev + 1);
        setFilterVersion(prev => prev + 1);
    }, [allVehicles]);

    const applyPreset = useCallback((presetId: string) => {
        const preset = state.presets.find(p => p.id === presetId);
        if (preset) {
            // ✅ Aplicar parque seleccionado del preset ANTES de aplicar los filtros
            // Esto filtra la lista de vehículos disponibles, pero preserva los vehículos del preset
            if (preset.selectedFireStation !== undefined) {
                selectFireStation(preset.selectedFireStation, true); // preserveVehicles = true
            }

            // Aplicar los filtros del preset (incluyendo vehículos)
            const updatedFilters = { ...DEFAULT_FILTERS, ...preset.filters };
            setState(prev => ({ ...prev, filters: updatedFilters, activePreset: presetId }));

            saveFilters(updatedFilters);
            setUpdateTrigger(prev => prev + 1);
            setFilterVersion(prev => prev + 1);
        }
    }, [state.presets, saveFilters, selectFireStation]);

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
            selectedFireStation: selectedFireStation // ✅ Incluir parque seleccionado
        };
        setState(prev => ({ ...prev, presets: [...prev.presets, newPreset] }));

        // Guardar presets en localStorage
        if (user?.id) {
            const savedPresets = localStorage.getItem(`presets_${user.id}`) || '[]';
            try {
                const presets = JSON.parse(savedPresets) as FilterPreset[];
                presets.push(newPreset);
                localStorage.setItem(`presets_${user.id}`, JSON.stringify(presets));
                logger.info('✅ Preset guardado:', { name, preset: newPreset });
            } catch (error) {
                logger.error('Error guardando preset en localStorage:', error);
                localStorage.setItem(`presets_${user.id}`, JSON.stringify([newPreset]));
            }
        }
    }, [selectedFireStation, user]);

    // ✅ Eliminar preset (todos excepto los marcados como isDefault)
    const deletePreset = useCallback((presetId: string) => {
        // Verificar que no se esté intentando eliminar un preset por defecto protegido
        const preset = state.presets.find(p => p.id === presetId);
        if (preset?.isDefault) {
            logger.warn('No se puede eliminar un preset por defecto protegido:', presetId);
            return;
        }

        // ✅ Verificar si es un preset por defecto (no personalizado)
        const isDefaultPreset = DEFAULT_FILTER_PRESETS.some(p => p.id === presetId);

        setState(prev => {
            const updatedPresets = prev.presets.filter(p => p.id !== presetId);
            // Si se eliminó el preset activo, limpiarlo
            const newActivePreset = prev.activePreset === presetId ? null : prev.activePreset;

            return {
                ...prev,
                presets: updatedPresets,
                activePreset: newActivePreset
            };
        });

        // ✅ Guardar en localStorage según el tipo de preset
        if (user?.id) {
            if (isDefaultPreset) {
                // Si es un preset por defecto, guardar en la lista de eliminados
                const deletedPresetsKey = `deleted_presets_${user.id}`;
                const deletedPresetsData = localStorage.getItem(deletedPresetsKey) || '[]';
                try {
                    const deletedPresets = JSON.parse(deletedPresetsData) as string[];
                    if (!deletedPresets.includes(presetId)) {
                        deletedPresets.push(presetId);
                        localStorage.setItem(deletedPresetsKey, JSON.stringify(deletedPresets));
                        logger.info('✅ Preset por defecto marcado como eliminado:', { presetId });
                    }
                } catch (error) {
                    logger.error('Error guardando preset eliminado:', error);
                    localStorage.setItem(deletedPresetsKey, JSON.stringify([presetId]));
                }
            } else {
                // Si es un preset personalizado, eliminar del localStorage
                const savedPresets = localStorage.getItem(`presets_${user.id}`) || '[]';
                try {
                    const presets = JSON.parse(savedPresets) as FilterPreset[];
                    const filteredPresets = presets.filter((p) => p.id !== presetId);
                    localStorage.setItem(`presets_${user.id}`, JSON.stringify(filteredPresets));
                    logger.info('✅ Preset personalizado eliminado:', { presetId });
                } catch (error) {
                    logger.error('Error eliminando preset de localStorage:', error);
                }
            }
        }
    }, [user, state.presets]);

    const getApiQuery = useCallback((): FiltersApiQuery => {
        const query: FiltersApiQuery = {};
        if (state.filters.vehicles.length > 0) query.vehicles = state.filters.vehicles.join(',');
        if (state.filters.dateRange?.start && state.filters.dateRange.start !== '') {
            query.startDate = state.filters.dateRange.start;
        }
        if (state.filters.dateRange?.end && state.filters.dateRange.end !== '') {
            query.endDate = state.filters.dateRange.end;
        }
        if (state.filters.rotativo !== 'all') query.rotativo = state.filters.rotativo;
        if (user?.organizationId) query.organizationId = user.organizationId;
        return query;
    }, [state.filters, user]);

    const hasActiveFilters = useMemo(() => {
        return (
            state.filters.vehicles.length > 0 ||
            state.filters.rotativo !== 'all' ||
            state.filters.clave.length < 4 ||
            state.filters.severity.length < 3 ||
            state.filters.roadType.length > 0 ||
            state.filters.sessionType !== 'all'
        );
    }, [state.filters]);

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

    const value = useMemo(() => ({
        filters: state.filters,
        updateTrigger,
        filterVersion,
        presets: state.presets,
        activePreset: state.activePreset,
        isLoading: state.isLoading,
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
        getApiQuery
    }), [
        state.filters,
        updateTrigger,
        filterVersion,
        state.presets,
        state.activePreset,
        state.isLoading,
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
        getApiQuery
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
