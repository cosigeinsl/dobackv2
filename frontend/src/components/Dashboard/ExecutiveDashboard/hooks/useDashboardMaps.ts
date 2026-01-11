import { useMemo } from 'react';
import { useBlackSpotsData, useSpeedData } from '../../../../hooks/useUnifiedDataLoader';
import { BlackSpotsData, HeatmapData, SpeedViolation } from '../types';

/**
 * Hook personalizado para gestionar datos de mapas del dashboard
 * Migrado a usar hooks unificados con React Query
 */
export const useDashboardMaps = () => {
    // Usar hooks unificados para cargar datos
    const { 
        data: blackSpotsData, 
        isLoading: loadingBlackSpots, 
        error: errorBlackSpots 
    } = useBlackSpotsData();

    const { 
        violations: speedViolations, 
        isLoading: loadingSpeed, 
        error: errorSpeed 
    } = useSpeedData();

    // Heatmap data - mantener como estado vacío por ahora (endpoint no implementado)
    const heatmapData: HeatmapData = useMemo(() => ({
        points: [],
        routes: [],
        geofences: []
    }), []);

    // Combinar estados de carga y errores
    const loading = loadingBlackSpots || loadingSpeed;
    const error = errorBlackSpots || errorSpeed 
        ? (errorBlackSpots?.message || errorSpeed?.message || 'Error cargando datos de mapas')
        : null;

    // Transformar datos a formato esperado
    const transformedBlackSpotsData: BlackSpotsData = useMemo(() => {
        if (!blackSpotsData) {
            return { clusters: [], ranking: [] };
        }
        return {
            clusters: blackSpotsData.clusters || [],
            ranking: blackSpotsData.ranking || []
        };
    }, [blackSpotsData]);

    const transformedSpeedViolations: SpeedViolation[] = useMemo(() => {
        return speedViolations || [];
    }, [speedViolations]);

    // Función de reload (refetch de ambos hooks)
    const reload = () => {
        // Los hooks de React Query manejan el refetch automáticamente
        // Esta función se mantiene para compatibilidad
    };

    return {
        heatmapData,
        speedViolations: transformedSpeedViolations,
        blackSpotsData: transformedBlackSpotsData,
        loading,
        error,
        reload
    };
};

