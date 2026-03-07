import { useCallback, useEffect, useMemo, useState } from 'react';
import {
    CompleteSummary,
    kpiService
} from '../services/kpiService';
import { logger } from '../utils/logger';
import { useGlobalFilters } from './useGlobalFilters';

export const useKPIs = () => {
    const { filters, filterVersion, updateTrigger, vehicles, selectedFireStation } = useGlobalFilters();

    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [kpis, setKpis] = useState<CompleteSummary | null>(null);

    // Crear clave de dependencia basada en el contenido de filters
    // ✅ CORREGIDO: Incluir selectedFireStation para que se recarguen los KPIs cuando cambie el parque
    const filtersKey = useMemo(() => {
        return JSON.stringify({
            version: filterVersion,
            start: filters.dateRange?.start || '',
            end: filters.dateRange?.end || '',
            vehicles: filters.vehicles ? [...filters.vehicles].sort() : [],
            rotativo: filters.rotativo || 'all',
            severity: filters.severity ? [...filters.severity].sort() : [],
            selectedFireStation: selectedFireStation || '',
            vehiclesFromPark: selectedFireStation && vehicles ? vehicles.map((v: any) => v.id).sort() : []
        });
    }, [
        filterVersion,
        filters.dateRange?.start,
        filters.dateRange?.end,
        filters.vehicles,
        filters.rotativo,
        filters.severity,
        selectedFireStation,
        vehicles
    ]);

    // Resolver identificadores visibles a GUIDs reales de vehículo
    // ✅ CORREGIDO: Si hay un parque seleccionado pero no vehículos explícitos, usar los vehículos del parque
    const resolvedVehicleIds = useMemo(() => {
        // Si hay vehículos explícitos seleccionados, usarlos
        if (filters.vehicles && filters.vehicles.length > 0) {
            const vehicleEntries = vehicles || [];

            return filters.vehicles
                .map((selectedId) => {
                    // Si ya es un GUID (UUID v4), usarlo directamente
                    if (/^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/.test(selectedId)) {
                        return selectedId;
                    }

                    const match = vehicleEntries.find((vehicle: any) => {
                        return (
                            vehicle.id === selectedId ||
                            vehicle.identifier === selectedId ||
                            vehicle.dobackId === selectedId ||
                            vehicle.name === selectedId
                        );
                    });

                    if (!match) {
                        logger.warn('⚠️ Vehículo filtrado no encontrado en lista cargada', { selectedId });
                        return null;
                    }

                    return match.id;
                })
                .filter((id): id is string => Boolean(id));
        }

        // ✅ Si no hay vehículos explícitos pero sí hay un parque seleccionado, usar los vehículos filtrados del parque
        if (selectedFireStation && vehicles && vehicles.length > 0) {
            const vehicleIds = vehicles.map((v: any) => v.id).filter((id): id is string => Boolean(id));
            logger.info('🏢 Usando vehículos del parque seleccionado:', { 
                selectedFireStation, 
                vehicleCount: vehicleIds.length 
            });
            return vehicleIds;
        }

        // Si no hay filtros, retornar array vacío (mostrar todos)
        return [];
    }, [filters.vehicles, vehicles, selectedFireStation]);

    /**
     * Carga todos los KPIs basándose en los filtros globales
     */
    const loadKPIs = useCallback(async () => {
        try {
            const hasVehicleFilter = Boolean(filters.vehicles && filters.vehicles.length > 0);
            const awaitingVehicleResolution = hasVehicleFilter && resolvedVehicleIds.length === 0;

            if (awaitingVehicleResolution) {
                logger.info('⏳ KPIs en espera: resolviendo GUIDs de vehículos antes de consultar', {
                    requestedVehicles: filters.vehicles
                });
                setLoading(true);
                return;
            }

            setLoading(true);
            setError(null);

            // Construir filtros para la API
            const apiFilters = {
                from: filters.dateRange?.start || undefined,
                to: filters.dateRange?.end || undefined,
                vehicleIds: resolvedVehicleIds.length > 0 ? resolvedVehicleIds : undefined
            };

            logger.info('Cargando KPIs con filtros', { apiFilters, rawVehicleFilter: filters.vehicles });

            // Cargar resumen completo (permitir uso de caché del backend para evitar timeouts)
            const summary = await kpiService.getCompleteSummary(apiFilters);

            setKpis(summary);
            logger.info('KPIs cargados exitosamente');
        } catch (err) {
            const errorMessage = err instanceof Error ? err.message : 'Error desconocido cargando KPIs';
            setError(errorMessage);
            logger.error('Error cargando KPIs', { error: err });
        } finally {
            setLoading(false);
        }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- filters.dateRange/vehicles in filtersKey
    }, [filtersKey, resolvedVehicleIds]);

    /**
     * Recarga los KPIs
     */
    const reload = useCallback(() => {
        loadKPIs();
    }, [loadKPIs]);

    /**
     * Carga inicial y cuando cambian los filtros
     * Usa updateTrigger y cambios en loadKPIs (p.ej. resolvedVehicleIds)
     */
    useEffect(() => {
        loadKPIs();
    }, [loadKPIs, updateTrigger]);

    /**
     * Obtener estado específico por clave
     */
    const getStateByKey = useCallback((key: number) => {
        if (!kpis?.states?.states) return null;
        return kpis.states.states.find(s => s.key === key) || null;
    }, [kpis]);

    /**
     * Obtener duración formateada de un estado
     */
    const getStateDuration = useCallback((key: number): string => {
        const state = getStateByKey(key);
        return state?.duration_formatted || '00:00:00';
    }, [getStateByKey]);

    /**
     * Obtener conteo de un estado
     */
    const getStateCount = useCallback((key: number): number => {
        const state = getStateByKey(key);
        return state?.count || 0;
    }, [getStateByKey]);

    return {
        loading,
        error,
        kpis,
        reload,
        getStateByKey,
        getStateDuration,
        getStateCount,
        // Accesos directos a datos comunes
        states: kpis?.states,
        activity: kpis?.activity,
        stability: kpis?.stability,
        quality: kpis?.quality // Añadido: índice de estabilidad
    };
};

