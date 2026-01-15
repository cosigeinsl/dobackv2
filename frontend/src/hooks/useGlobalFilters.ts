import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { useFiltersContext } from '../contexts/FiltersContext';
import { apiService } from '../services/api';
import { DEFAULT_FILTERS, DEFAULT_FILTER_PRESETS, FilterPreset, FilterState, GlobalFilters, limitDateRange } from '../types/filters';
import { logger } from '../utils/logger';

export const useGlobalFilters = () => {
    // ⭐ USAR CONTEXT SI ESTÁ DISPONIBLE
    try {
        const contextValue = useFiltersContext();
        if (contextValue) {
            return contextValue;
        }
    } catch (error) {
        // Si no hay context, continuar con la lógica original
    }

    // LÓGICA ORIGINAL (fallback)
    const { user } = useAuth();
    const [state, setState] = useState<FilterState>({
        filters: DEFAULT_FILTERS,
        presets: DEFAULT_FILTER_PRESETS,
        activePreset: null,
        isLoading: false
    });
    const [filterVersion, setFilterVersion] = useState(0);
    const [updateTrigger, setUpdateTrigger] = useState(0);

    // Cargar vehículos y parques disponibles
    const [vehicles, setVehicles] = useState<any[]>([]);
    const [allVehicles, setAllVehicles] = useState<any[]>([]); // Todos los vehículos sin filtrar
    const [fireStations, setFireStations] = useState<any[]>([]);
    const [selectedFireStation, setSelectedFireStation] = useState<string>('');
    const [roadTypes, setRoadTypes] = useState<string[]>([]);

    // ✅ REF para evitar cargas duplicadas
    const hasLoadedRef = useRef(false);
    const loadingRef = useRef(false);
    const mountedRef = useRef(false);
    const lastUserIdRef = useRef<string | undefined>(undefined);
    const lastOrgIdRef = useRef<string | undefined>(undefined);

    // Cargar datos iniciales
    useEffect(() => {
        // ✅ LOG INICIAL para diagnosticar
        logger.info('🔄 useGlobalFilters useEffect ejecutado', {
            hasUser: !!user,
            userId: user?.id,
            organizationId: user?.organizationId,
            vehiclesCount: vehicles.length
        });

        const loadInitialData = async () => {
            // ✅ Evitar cargas duplicadas
            if (loadingRef.current) {
                logger.info('⏸️ Carga ya en progreso, saltando...');
                return;
            }

            // ✅ Evitar recargar si ya se cargaron los datos para este usuario
            const cacheKey = `vehicles_loaded_${user?.id}_${user?.organizationId}`;
            if (hasLoadedRef.current && localStorage.getItem(cacheKey)) {
                logger.info('✅ Datos ya cargados para este usuario, saltando carga inicial');
                return;
            }

            loadingRef.current = true;
            try {
                setState(prev => ({ ...prev, isLoading: true }));

                // Cargar vehículos - intentar desde dashboard/vehicles primero
                let vehicleList: any[] = [];
                try {
                    const dashboardVehiclesResponse = await apiService.get('/api/dashboard/vehicles');
                    if (dashboardVehiclesResponse.success) {
                        vehicleList = Array.isArray(dashboardVehiclesResponse.data) ? dashboardVehiclesResponse.data : [];
                        logger.info('✅ Vehículos cargados desde /api/dashboard/vehicles:', vehicleList.length);
                    }
                } catch (error) {
                    logger.warn('No se pudieron cargar desde dashboard/vehicles, intentando /api/vehicles');
                }

                // Fallback a /api/vehicles si no hay datos
                if (vehicleList.length === 0) {
                    const vehiclesResponse = await apiService.get('/api/vehicles');
                    if (vehiclesResponse.success) {
                        vehicleList = Array.isArray(vehiclesResponse.data) ? vehiclesResponse.data : [];
                        logger.info('✅ Vehículos cargados desde /api/vehicles:', vehicleList.length);
                    }
                }

                // WORKAROUND: Asignar parkId basándose en el nombre del vehículo si no viene del backend
                const vehiclesWithPark = vehicleList.map((v: any) => {
                    // Si ya tiene parkId, usarlo
                    if (v.parkId) return v;

                    // Si no, asignar basándose en el nombre del vehículo
                    const nombre = v.name?.toUpperCase() || '';
                    if (nombre.includes('ALCOBENDAS')) {
                        return { ...v, parkId: 'p002' };
                    } else if (nombre.includes('ROZAS')) {
                        return { ...v, parkId: 'p001' };
                    }
                    return v;
                });

                logger.info('Ejemplo de vehículo COMPLETO:', JSON.stringify(vehiclesWithPark[0], null, 2));
                logger.info('parkId del primer vehículo:', vehiclesWithPark[0]?.parkId);
                logger.info('Todos los parkIds:', vehiclesWithPark.map((v: any) => ({ name: v.name, parkId: v.parkId })));
                logger.info('🔍 DEBUG: Vehículos disponibles:', vehiclesWithPark.map((v: any) => ({ id: v.id, name: v.name, parkId: v.parkId })));

                logger.info('🔄 useGlobalFilters: Actualizando estado de vehículos', {
                    count: vehiclesWithPark.length,
                    vehicleIds: vehiclesWithPark.map((v: any) => v.id || v.identifier || v.dobackId).filter(Boolean)
                });

                setVehicles(vehiclesWithPark);
                setAllVehicles(vehiclesWithPark); // Guardar todos los vehículos

                // ✅ Marcar como cargado si se cargaron vehículos
                if (vehiclesWithPark.length > 0) {
                    hasLoadedRef.current = true;
                    const cacheKey = `vehicles_loaded_${user?.id}_${user?.organizationId}`;
                    localStorage.setItem(cacheKey, 'true');
                    logger.info('✅ Vehículos cargados y marcados como listos:', {
                        count: vehiclesWithPark.length,
                        cacheKey
                    });
                } else {
                    logger.warn('⚠️ useGlobalFilters: No se cargaron vehículos');
                }

                // ✅ NUEVO: Si no hay vehículos seleccionados, seleccionar todos automáticamente
                setState(prev => {
                    const currentVehicles = prev.filters.vehicles || [];
                    if (currentVehicles.length === 0 && vehiclesWithPark.length > 0) {
                        // Obtener todos los IDs de vehículos disponibles
                        const allVehicleIds = vehiclesWithPark.map((v: any) => v.id || v.identifier || v.dobackId).filter(Boolean);
                        logger.info('✅ Auto-seleccionando todos los vehículos:', allVehicleIds.length);
                        return {
                            ...prev,
                            filters: {
                                ...prev.filters,
                                vehicles: allVehicleIds
                            }
                        };
                    }
                    return prev;
                });

                // Cargar parques
                try {
                    const parksResponse = await apiService.get('/api/parks');
                    if (parksResponse.success && Array.isArray(parksResponse.data)) {
                        logger.info('Parques cargados (sin filtrar):', parksResponse.data);

                        // ✅ CORREGIDO: Filtrar para mostrar solo Alcobendas y Las Rozas
                        const validParks = parksResponse.data.filter((park: any) => {
                            const name = (park.name || '').toUpperCase();
                            const id = (park.id || '').toUpperCase();
                            const identifier = (park.identifier || '').toUpperCase();

                            // Incluir si el nombre contiene "ALCOBENDAS" o "ROZAS"
                            const isValidByName = name.includes('ALCOBENDAS') || name.includes('ROZAS');

                            // Incluir si el ID es uno de los válidos
                            const isValidById = id === 'ALCOBENDAS' || id === 'LAS_ROZAS' ||
                                id === 'P001' || id === 'P002' ||
                                id.includes('ALCOBENDAS') || id.includes('ROZAS');

                            // Incluir si el identifier contiene los valores válidos
                            const isValidByIdentifier = identifier.includes('ALCOBENDAS') || identifier.includes('ROZAS');

                            return isValidByName || isValidById || isValidByIdentifier;
                        });

                        logger.info('✅ Parques filtrados (solo Alcobendas y Las Rozas):', validParks);
                        setFireStations(validParks);
                    } else {
                        logger.warn('No se pudieron cargar parques - respuesta inesperada');
                        setFireStations([]);
                    }
                } catch (error) {
                    logger.error('Error cargando parques:', error);
                    setFireStations([]);
                }

                // Cargar tipos de vía (si existe endpoint)
                try {
                    const roadTypesResponse = await apiService.get('/api/road-types');
                    if (roadTypesResponse.success && Array.isArray(roadTypesResponse.data)) {
                        // Extraer solo los nombres de los tipos de carretera
                        setRoadTypes(roadTypesResponse.data.map((item: any) => item.id || item.name || item));
                    }
                } catch (error) {
                    // Si no existe el endpoint, usar tipos por defecto
                    setRoadTypes(['autopista', 'urbana', 'rural', 'túnel', 'especial']);
                }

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

                // Cargar presets personalizados del usuario
                const savedPresets = localStorage.getItem(`presets_${user?.id}`);
                let customPresets: FilterPreset[] = [];
                if (savedPresets) {
                    try {
                        const parsedPresets = JSON.parse(savedPresets);
                        if (Array.isArray(parsedPresets) && parsedPresets.length > 0) {
                            customPresets = parsedPresets;
                            logger.info('✅ Presets personalizados cargados:', parsedPresets.length);
                        }
                    } catch (error) {
                        logger.warn('Error parsing saved presets:', error);
                    }
                }

                // ✅ Combinar presets por defecto disponibles + presets personalizados
                setState(prev => ({
                    ...prev,
                    presets: [...availableDefaultPresets, ...customPresets]
                }));

                // Cargar filtros guardados del usuario
                const savedFilters = localStorage.getItem(`filters_${user?.id}`);
                if (savedFilters) {
                    try {
                        const parsed = JSON.parse(savedFilters);
                        
                        // ✅ CORRECCIÓN: Mantener el rango guardado sin límites (el usuario puede elegir el rango)
                        const savedDateRange = parsed.dateRange || {};
                        const finalDateRange = {
                            start: savedDateRange.start || '',
                            end: savedDateRange.end || ''
                        };

                        const finalFilters = {
                            ...DEFAULT_FILTERS,
                            ...parsed,
                            dateRange: finalDateRange
                        };

                        setState(prev => ({
                            ...prev,
                            filters: finalFilters
                        }));
                        logger.info('✅ Filtros cargados desde localStorage:', finalFilters);
                    } catch (error) {
                        logger.warn('Error parsing saved filters:', error);
                        // Si hay error, usar filtros por defecto (día anterior)
                        setState(prev => ({
                            ...prev,
                            filters: DEFAULT_FILTERS
                        }));
                    }
                } else {
                    // ✅ CORRECCIÓN: Si no hay filtros guardados, usar filtros por defecto (sin límite de fecha)
                    setState(prev => ({
                        ...prev,
                        filters: DEFAULT_FILTERS
                    }));
                    logger.info('✅ Filtros por defecto inicializados (sin límite de fecha - mostrar todos los datos)');
                }

            } catch (error) {
                logger.error('Error loading initial filter data:', error);
            } finally {
                setState(prev => ({ ...prev, isLoading: false }));
                loadingRef.current = false;
            }
        };

        // ✅ Marcar como montado
        const isFirstMount = !mountedRef.current;
        if (isFirstMount) {
            mountedRef.current = true;
            logger.info('🔄 useGlobalFilters: Componente montado por primera vez', {
                hasUser: !!user,
                hasOrganizationId: !!user?.organizationId
            });
        }

        // ✅ Detectar cambio de usuario u organización
        const userIdChanged = lastUserIdRef.current !== user?.id;
        const orgIdChanged = lastOrgIdRef.current !== user?.organizationId;
        if (userIdChanged || orgIdChanged) {
            logger.info('🔄 useGlobalFilters: Usuario u organización cambió, reseteando flags', {
                userIdChanged,
                orgIdChanged,
                oldUserId: lastUserIdRef.current,
                newUserId: user?.id,
                oldOrgId: lastOrgIdRef.current,
                newOrgId: user?.organizationId
            });
            hasLoadedRef.current = false;
            lastUserIdRef.current = user?.id;
            lastOrgIdRef.current = user?.organizationId;
        }

        // ✅ CORRECCIÓN: Solo cargar datos cuando el usuario esté completamente listo (con organizationId)
        if (user?.organizationId) {
            // ✅ Si ya hay vehículos cargados para este usuario Y no es el primer montaje Y no está cargando, no recargar
            const cacheKey = `vehicles_loaded_${user.id}_${user.organizationId}`;
            const hasCache = localStorage.getItem(cacheKey);
            
            // ✅ SOLO saltar si NO es el primer montaje, hay vehículos en estado, hay cache Y no está cargando
            if (!isFirstMount && vehicles.length > 0 && hasLoadedRef.current && hasCache && !loadingRef.current) {
                logger.info('✅ useGlobalFilters: Vehículos ya cargados para este usuario, saltando carga', {
                    vehiclesCount: vehicles.length,
                    hasCache: !!hasCache
                });
                return;
            }

            // ✅ Si es el primer montaje O no hay vehículos O no hay cache O está cargando O cambió el usuario, cargar
            const shouldLoad = isFirstMount || vehicles.length === 0 || !hasCache || userIdChanged || orgIdChanged;
            
            // ✅ NO cargar si ya está cargando (evitar duplicados)
            if (loadingRef.current) {
                logger.info('⏸️ useGlobalFilters: Ya está cargando, saltando...');
                return;
            }
            
            if (shouldLoad) {
                logger.info('🔄 useGlobalFilters: Usuario listo, cargando datos iniciales', {
                    userId: user.id,
                    organizationId: user.organizationId,
                    hasLoaded: hasLoadedRef.current,
                    vehiclesCount: vehicles.length,
                    isFirstMount,
                    hasCache: !!hasCache,
                    isLoading: loadingRef.current,
                    userIdChanged,
                    orgIdChanged,
                    shouldLoad
                });
                loadInitialData();
            } else {
                logger.info('⏸️ useGlobalFilters: Saltando carga (condiciones no cumplidas)', {
                    isFirstMount,
                    vehiclesCount: vehicles.length,
                    hasCache: !!hasCache,
                    isLoading: loadingRef.current,
                    userIdChanged,
                    orgIdChanged,
                    shouldLoad
                });
            }
        } else if (user && !user.organizationId) {
            logger.info('⏳ useGlobalFilters: Usuario presente pero sin organizationId, esperando...', {
                userId: user.id
            });
        } else if (!user) {
            logger.info('⏳ useGlobalFilters: No hay usuario aún, esperando...');
            // ✅ Resetear flag cuando no hay usuario
            hasLoadedRef.current = false;
            lastUserIdRef.current = undefined;
            lastOrgIdRef.current = undefined;
        }
    }, [user?.organizationId, user?.id, user]); // ✅ Incluir user completo para detectar cuando se carga

    // ✅ DEBUG: Verificar cuando se actualizan los vehículos
    useEffect(() => {
        if (vehicles.length > 0) {
            logger.info('✅ useGlobalFilters: Estado de vehículos actualizado', {
                count: vehicles.length,
                vehicleIds: vehicles.map((v: any) => v.id || v.identifier || v.dobackId).filter(Boolean).slice(0, 5)
            });
        }
    }, [vehicles.length]);

    // ✅ NUEVO: Auto-seleccionar todos los vehículos cuando no hay selección (solo una vez)
    const hasAutoSelectedRef = useRef(false);
    useEffect(() => {
        // Solo ejecutar si hay vehículos disponibles, no hay selección, y no se ha auto-seleccionado ya
        if (vehicles.length > 0 && state.filters.vehicles.length === 0 && !hasAutoSelectedRef.current) {
            const allVehicleIds = vehicles.map((v: any) => v.id || v.identifier || v.dobackId).filter(Boolean);
            if (allVehicleIds.length > 0) {
                logger.info('✅ Auto-seleccionando todos los vehículos (useEffect):', allVehicleIds.length);
                hasAutoSelectedRef.current = true;
                setState(prev => {
                    // Verificar que realmente no hay vehículos seleccionados para evitar loops
                    if (prev.filters.vehicles.length === 0) {
                        return {
                            ...prev,
                            filters: {
                                ...prev.filters,
                                vehicles: allVehicleIds
                            }
                        };
                    }
                    return prev;
                });
            }
        }
        // Resetear el flag si se deseleccionan todos los vehículos manualmente
        if (state.filters.vehicles.length === 0 && vehicles.length > 0) {
            hasAutoSelectedRef.current = false;
        }
    }, [vehicles.length]); // ✅ SOLO vehicles.length, NO state.filters.vehicles.length para evitar loops

    // Guardar filtros en localStorage
    const saveFilters = useCallback((filters: GlobalFilters) => {
        if (user?.id) {
            localStorage.setItem(`filters_${user.id}`, JSON.stringify(filters));
        }
    }, [user]);

    // Actualizar filtros
    const updateFilters = useCallback((newFilters: Partial<GlobalFilters>) => {
        logger.info('🔧 UPDATE FILTERS LLAMADO CON:', newFilters);

        setState(prev => {
            // ✅ NUEVO: Si se intenta establecer un array vacío de vehículos, seleccionar todos automáticamente
            let finalVehicles = newFilters.vehicles;
            if (newFilters.vehicles !== undefined && newFilters.vehicles.length === 0 && vehicles.length > 0) {
                const allVehicleIds = vehicles.map((v: any) => v.id || v.identifier || v.dobackId).filter(Boolean);
                if (allVehicleIds.length > 0) {
                    logger.info('✅ Auto-seleccionando todos los vehículos (updateFilters):', allVehicleIds.length);
                    finalVehicles = allVehicleIds;
                }
            } else if (newFilters.vehicles === undefined) {
                // Si no se especifica vehicles, mantener los actuales
                finalVehicles = prev.filters.vehicles;
            }

            // Crear SIEMPRE un nuevo objeto con propiedades completamente nuevas
            const updatedFilters = {
                ...prev.filters,
                ...newFilters,
                vehicles: finalVehicles || prev.filters.vehicles,
                // Agregar timestamp para garantizar objeto único
                _timestamp: Date.now()
            };

            logger.info('🔧 ESTADO ANTERIOR:', JSON.stringify({
                dateStart: prev.filters.dateRange?.start,
                dateEnd: prev.filters.dateRange?.end,
                vehicles: prev.filters.vehicles
            }));
            logger.info('🔧 ESTADO NUEVO:', JSON.stringify({
                dateStart: updatedFilters.dateRange?.start,
                dateEnd: updatedFilters.dateRange?.end,
                vehicles: updatedFilters.vehicles,
                timestamp: updatedFilters._timestamp
            }));

            // Guardar en localStorage con debounce
            setTimeout(() => saveFilters(updatedFilters), 300);

            return {
                ...prev,
                filters: updatedFilters,
                activePreset: null
            };
        });

        // Incrementar versión para forzar actualización
        setFilterVersion(prev => {
            const newVersion = prev + 1;
            logger.info('📌 INCREMENTANDO FILTER VERSION', { prev, newVersion });
            return newVersion;
        });

        // ⭐ SOLUCIÓN DEFINITIVA: Incrementar trigger para forzar useEffect en otros hooks
        setUpdateTrigger(prev => {
            const newTrigger = prev + 1;
            logger.info('🚀 INCREMENTANDO UPDATE TRIGGER', { prev, newTrigger });
            return newTrigger;
        });
    }, [saveFilters, vehicles]);

    // Filtrar vehículos por parque de bomberos
    const selectFireStation = useCallback((fireStationId: string, preserveVehicles: boolean = false) => {
        setSelectedFireStation(fireStationId);

        if (!fireStationId) {
            // Si no hay parque seleccionado, mostrar todos
            setVehicles(allVehicles);
            logger.info('Mostrando todos los vehículos:', allVehicles.length);
            
            // ✅ NUEVO: Si no hay vehículos seleccionados, seleccionar todos automáticamente
            setState(prev => {
                const currentVehicles = prev.filters.vehicles || [];
                if (currentVehicles.length === 0 && allVehicles.length > 0) {
                    const allVehicleIds = allVehicles.map((v: any) => v.id || v.identifier || v.dobackId).filter(Boolean);
                    logger.info('✅ Auto-seleccionando todos los vehículos tras cambiar parque:', allVehicleIds.length);
                    return {
                        ...prev,
                        filters: {
                            ...prev.filters,
                            vehicles: allVehicleIds
                        }
                    };
                }
                return prev;
            });
        } else {
            // Log de debug para ver los datos
            logger.info('Filtrando por parque:', fireStationId);
            logger.info('Total de vehículos disponibles:', allVehicles.length);
            logger.info('Ejemplo de vehículo (parkId):', allVehicles[0]?.parkId);
            logger.info('IDs de parkId en vehículos:', allVehicles.map((v: any) => v.parkId));

            // Filtrar vehículos por parque usando parkId
            const filtered = allVehicles.filter((vehicle: any) => {
                // Comparar directamente el parkId del vehículo con el ID del parque seleccionado
                return vehicle.parkId === fireStationId;
            });
            logger.info(`Vehículos filtrados por parque ${fireStationId}:`, filtered.length);
            logger.info('Vehículos filtrados:', filtered);
            setVehicles(filtered);

            // ✅ CORREGIDO: Solo limpiar vehículos seleccionados si NO se están preservando (aplicación manual vs preset)
            if (!preserveVehicles) {
                setState(prev => {
                    // ✅ NUEVO: Si se limpian los vehículos, seleccionar todos los del parque filtrado
                    const allFilteredVehicleIds = filtered.map((v: any) => v.id || v.identifier || v.dobackId).filter(Boolean);
                    logger.info('✅ Auto-seleccionando todos los vehículos del parque:', allFilteredVehicleIds.length);
                    return {
                        ...prev,
                        filters: {
                            ...prev.filters,
                            vehicles: allFilteredVehicleIds
                        }
                    };
                });
            }

            // Incrementar versión para forzar actualización
            setFilterVersion(prev => prev + 1);
            setUpdateTrigger(prev => prev + 1);
        }
    }, [allVehicles, fireStations]);

    // Aplicar preset (incluye parque seleccionado)
    const applyPreset = useCallback((presetId: string) => {
        const preset = state.presets.find(p => p.id === presetId);
        if (preset) {
            const updatedFilters = {
                ...DEFAULT_FILTERS,
                ...preset.filters,
                _timestamp: Date.now()
            };

            // ✅ Aplicar parque seleccionado del preset ANTES de aplicar los filtros
            // Esto filtra la lista de vehículos disponibles, pero preserva los vehículos del preset
            if (preset.selectedFireStation !== undefined) {
                selectFireStation(preset.selectedFireStation, true); // preserveVehicles = true
            }

            // Aplicar los filtros del preset (incluyendo vehículos)
            setState(prev => ({
                ...prev,
                filters: updatedFilters,
                activePreset: presetId
            }));

            saveFilters(updatedFilters);

            // Incrementar versión y trigger
            setFilterVersion(prev => prev + 1);
            setUpdateTrigger(prev => prev + 1);
        }
    }, [state.presets, saveFilters, selectFireStation]);

    // Resetear filtros
    const resetFilters = useCallback(() => {
        setState(prev => ({
            ...prev,
            filters: DEFAULT_FILTERS,
            activePreset: 'today' // Aplicar preset por defecto
        }));

        saveFilters(DEFAULT_FILTERS);

        // Incrementar trigger
        setUpdateTrigger(prev => prev + 1);
    }, [saveFilters]);

    // Crear nuevo preset (incluye parque seleccionado)
    const createPreset = useCallback((name: string, filters: Partial<GlobalFilters>) => {
        const newPreset: FilterPreset = {
            id: `custom_${Date.now()}`,
            name,
            filters: { ...filters },
            selectedFireStation: selectedFireStation // ✅ Incluir parque seleccionado
        };

        setState(prev => ({
            ...prev,
            presets: [...prev.presets, newPreset]
        }));

        // Guardar presets en localStorage
        const savedPresets = localStorage.getItem(`presets_${user?.id}`) || '[]';
        try {
            const presets = JSON.parse(savedPresets);
            presets.push(newPreset);
            localStorage.setItem(`presets_${user?.id}`, JSON.stringify(presets));
            logger.info('✅ Preset guardado:', { name, preset: newPreset });
        } catch (error) {
            logger.error('Error guardando preset en localStorage:', error);
            // Si hay error, guardar solo el nuevo preset
            localStorage.setItem(`presets_${user?.id}`, JSON.stringify([newPreset]));
        }
    }, [user, selectedFireStation]);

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
                    const deletedPresets = JSON.parse(deletedPresetsData);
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
                    const presets = JSON.parse(savedPresets);
                    const filteredPresets = presets.filter((p: FilterPreset) => p.id !== presetId);
                    localStorage.setItem(`presets_${user.id}`, JSON.stringify(filteredPresets));
                    logger.info('✅ Preset personalizado eliminado:', { presetId });
                } catch (error) {
                    logger.error('Error eliminando preset de localStorage:', error);
                }
            }
        }
    }, [user, state.presets]);

    // Obtener query string para API
    const getApiQuery = useCallback(() => {
        const query: any = {};


        // Vehículos
        // ✅ NUEVO: Solo enviar filtro de vehículos si hay selección específica
        // Si todos los vehículos disponibles están seleccionados, no enviar filtro (equivalente a "todos")
        const currentVehicles = state.filters.vehicles || [];
        const availableVehicleIds = vehicles.map((v: any) => v.id || v.identifier).filter(Boolean);
        
        // Verificar si todos los vehículos disponibles están seleccionados
        const allVehiclesSelected = currentVehicles.length > 0 &&
            availableVehicleIds.length > 0 &&
            currentVehicles.length === availableVehicleIds.length &&
            currentVehicles.every(id => availableVehicleIds.includes(id));

        // Solo enviar filtro si hay selección específica (no todos)
        if (currentVehicles.length > 0 && !allVehiclesSelected) {
            // Compatibilidad hacia atrás para endpoints antiguos
            query.vehicles = currentVehicles.join(',');
            // Convención del backend actual: vehicleIds[]
            query['vehicleIds[]'] = currentVehicles;
        }
        // Si todos están seleccionados o no hay selección, no enviar filtro (backend devuelve todos)

        // Rango de fechas (respetar exactamente lo seleccionado por el usuario)
        const normalizedRange = (() => {
            const { dateRange } = state.filters;
            if (!dateRange) {
                return { start: undefined, end: undefined };
            }

            const start = dateRange.start || (dateRange as any).startDate || (dateRange as any).from;
            let end = dateRange.end || (dateRange as any).endDate || (dateRange as any).to;


            return { start, end };
        })();


        // ✅ CORRECCIÓN CRÍTICA: Solo enviar fechas si ambas están presentes
        // Si solo hay una, no enviar nada (backend usará rango por defecto)
        if (normalizedRange.start && normalizedRange.end) {
            query.startDate = normalizedRange.start;
            query.from = normalizedRange.start;
            query.endDate = normalizedRange.end;
            query.to = normalizedRange.end;
        } else if (normalizedRange.start) {
            // Si solo hay start, usar el mismo día como end
            query.startDate = normalizedRange.start;
            query.from = normalizedRange.start;
            query.endDate = normalizedRange.start;
            query.to = normalizedRange.start;
        }
        // Si solo hay end o ninguna, no enviar nada

        // Rotativo
        if (state.filters.rotativo !== 'all') {
            query.rotativo = state.filters.rotativo;
        }

        // Clave
        if (state.filters.clave.length > 0 && state.filters.clave.length < 4) {
            query.clave = state.filters.clave.join(',');
        }

        // Severidad
        if (state.filters.severity.length > 0 && state.filters.severity.length < 3) {
            query.severity = state.filters.severity.join(',');
        }

        // Tipo de vía
        if (state.filters.roadType.length > 0) {
            query.roadType = state.filters.roadType.join(',');
        }

        // Tipo de sesión
        if (state.filters.sessionType && state.filters.sessionType !== 'all') {
            query.sessionType = state.filters.sessionType;
        }

        // Organización (usar del contexto de auth si está disponible)
        if (user?.organizationId) {
            query.organizationId = user.organizationId;
        }


        return query;
    }, [state.filters, user, vehicles]);

    // Verificar si hay filtros activos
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

    // Contar filtros activos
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

    // Memoizar filters para garantizar nueva referencia cuando cambie
    // Crear siempre un nuevo objeto para forzar actualización de dependencias
    // IMPORTANTE: Incluir filterVersion para garantizar nueva referencia
    const memoizedFilters = useMemo(() => {
        const filtersObj = {
            ...state.filters,
            __version: filterVersion,
            __updated: Date.now()
        };
        logger.info('🔄 MEMO FILTERS RECALCULADO con version:', filterVersion);
        return filtersObj;
    }, [state.filters, filterVersion]);

    return {
        // Estado
        filters: memoizedFilters,
        filterVersion,
        updateTrigger,
        presets: state.presets,
        activePreset: state.activePreset,
        isLoading: state.isLoading,
        vehicles,
        fireStations,
        selectedFireStation,
        roadTypes,
        hasActiveFilters,
        activeFiltersCount,

        // Acciones
        updateFilters,
        applyPreset,
        resetFilters,
        createPreset,
        deletePreset,
        selectFireStation,
        getApiQuery
    };
};
