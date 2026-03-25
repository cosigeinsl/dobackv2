import {
    ArrowPathIcon,
    MapIcon
} from '@heroicons/react/24/outline';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useTheme } from '@mui/material/styles';
import useMediaQuery from '@mui/material/useMediaQuery';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'react-hot-toast';
import {
    CircleMarker,
    Tooltip as LeafletTooltip,
    MapContainer,
    Popup
} from 'react-leaflet';
import MarkerClusterGroup from 'react-leaflet-cluster';
import { FixedSizeList } from 'react-window';
import { SEVERITY_COLORS_STABILITY } from '../../constants/severityColors';
import { useAppMode } from '../../contexts/AppModeContext';
import { useAuth } from '../../contexts/AuthContext';
import { usePDFExportContext } from '../../contexts/PDFExportContext';
import { usePDFExportOptions } from '../../contexts/PDFExportOptionsContext';
import { useGlobalFilters } from '../../hooks/useGlobalFilters';
import { usePDFExport } from '../../hooks/usePDFExport';
import { useBlackSpotsData } from '../../hooks/useUnifiedDataLoader';
import { ChartData, EnhancedKPIData, EnhancedTabExportData, EnhancedTableData } from '../../services/enhancedPDFExportService';
import { captureMapElement } from '../../services/mapCaptureService';
import { staticMapService } from '../../services/staticMapService';
import { getSeverityColor } from '../../utils/formatters';
import { logger } from '../../utils/logger';
import { getVehicleParkCenter, VehicleParkLookup } from '../../utils/mapHelpers';
import { PDF_BLACKSPOT_LIMITS } from '../../utils/pdfLimits';
import ClusterPopup from '../ClusterPopup';
import EventDetailsErrorBoundary from '../EventDetailsErrorBoundary';
import EventDetailsModal from '../EventDetailsModal';
import SelectedFiltersBar from '../filters/SelectedFiltersBar';
import { formatSelectedVehicleLabel } from '../kpi/utils/kpiAnalysis';
import LocationDisplay from '../LocationDisplay';
import { MapControls } from '../maps/MapControls';
import { MapLayerControl } from '../maps/MapLayerControl';
import { MapLegend } from '../maps/MapLegend';
import { MapUpdater } from '../maps/MapUpdater';
import StabilityEventDetailModal from '../StabilityEventDetailModal';
import StabilityEventPopup from '../StabilityEventPopup';
import { PageLoadingMessage } from '../ui/PageLoadingMessage';

/** Helper to satisfy ReactNode type when component return type is inferred as unknown */
function toReactNode(x: unknown): React.ReactNode {
    return x as React.ReactNode;
}

/** Simple coordinate validity check (replaces isValidCoordinate) */
const isValidCoordinate = (lat: number, lng: number): boolean =>
    typeof lat === 'number' && typeof lng === 'number' &&
    !isNaN(lat) && !isNaN(lng) &&
    lat >= -90 && lat <= 90 &&
    lng >= -180 && lng <= 180;

/** Ítem del ranking de puntos negros (API hotspots/summary) */
export interface BlackSpotRankingItem {
    id?: string;
    rank?: number;
    lat: number;
    lng: number;
    location?: string;
    totalEvents?: number;
    grave?: number;
    moderada?: number;
    leve?: number;
    dominantSeverity?: string;
    severity_counts?: Record<string, number>;
    frequency?: number;
}

/** Cluster de eventos para el mapa */
export interface BlackSpotCluster {
    id?: string;
    lat: number;
    lng: number;
    events?: BlackSpotMapEvent[];
    dominantSeverity?: string;
    severity_counts?: Record<string, number>;
    frequency?: number;
    location?: string;
}

/** Evento individual en cluster (mapa/popup) */
export interface BlackSpotMapEvent {
    id?: string;
    lat: number;
    lng?: number;
    severity?: string;
    eventType?: string;
    [key: string]: unknown;
}

interface BlackSpotsTabProps {
    onDataLoaded?: (data: { clusters: BlackSpotCluster[]; ranking: BlackSpotRankingItem[] }) => void;
    /** Modo TV Wall: solo mapa fullscreen */
    tvWallMode?: boolean;
}

type FiltersSnapshot = {
    severity: 'all' | 'grave' | 'moderada' | 'leve';
    minFrequency: number;
    rotativo: 'all' | 'on' | 'off';
    clusterRadius: number;
    individualMode: boolean;
    // ✅ NUEVO: Filtros de dirección y tipo de evento
    turnDirection: 'all' | 'derecha' | 'izquierda' | 'frontal';
    eventType: 'all' | 'CURVA' | 'FRENADA' | 'ACELERACION' | 'VUELCO';
};

// ✅ ELIMINADO: useDebouncedValue - React Query maneja el debounce automáticamente

/**
 * Genera comentario automático para análisis de puntos negros
 */
function generateBlackSpotsAnalysisComment(
    totalSpots: number,
    totalEvents: number,
    graveSpots: number
): string {
    const sections: string[] = [];

    sections.push(
        `**Análisis de Puntos Negros**: Se identificaron **${totalSpots} zona(s) crítica(s)** ` +
        `con un total de **${totalEvents} evento(s)** de inestabilidad. ` +
        `De estas zonas, **${graveSpots} presentan eventos graves** que requieren atención prioritaria.\n\n`
    );

    if (graveSpots > 0) {
        sections.push(
            `**Interpretación**: La presencia de zonas con eventos graves indica áreas de alto riesgo ` +
            `que requieren medidas correctivas inmediatas. Estas zonas pueden estar relacionadas con ` +
            `características del firme, geometría de la vía, o patrones de tráfico específicos.\n\n`
        );
    } else if (totalSpots > 5) {
        sections.push(
            `**Interpretación**: El número de zonas críticas identificadas es moderado. ` +
            `Se recomienda un análisis detallado de cada zona para identificar causas comunes.\n\n`
        );
    } else {
        sections.push(
            `**Interpretación**: El número de zonas críticas es bajo, lo que indica una operación ` +
            `generalmente segura. Las zonas identificadas pueden requerir atención preventiva.\n\n`
        );
    }

    sections.push(
        `**Recomendaciones**:\n` +
        `- Revisar las características del firme en las zonas identificadas\n` +
        `- Considerar señalización adicional o medidas de calmado de tráfico\n` +
        `- Formar a los conductores sobre las zonas de mayor riesgo\n` +
        `- Implementar monitoreo continuo de estas zonas\n`
    );

    return sections.join('');
}

const BlackSpotsTab: React.FC<BlackSpotsTabProps> = ({
    onDataLoaded,
    tvWallMode = false
}) => {
    const theme = useTheme();
    const isMobile = useMediaQuery(theme.breakpoints.down('md'));
    const listHeight = isMobile ? Math.min(400, typeof window !== 'undefined' ? window.innerHeight - 420 : 400) : 600;
    // ✅ P0 CRÍTICO: Usar useGlobalFilters() en lugar de recibir props
    const { user } = useAuth();
    const { anonymize } = useAppMode();
    const { filters, vehicles: vehiclesRaw, filterVersion: _filterVersion, updateTrigger: _updateTrigger } = useGlobalFilters();
    const vehicles = vehiclesRaw as VehicleParkLookup[];

    const vehicleFilterLabel = useMemo(
        () => formatSelectedVehicleLabel(filters.vehicles, vehicles as { id: string; identifier?: string; dobackId?: string; name?: string }[], anonymize),
        [filters.vehicles, vehicles, anonymize]
    );

    const _organizationId = user?.organizationId || '';
    const vehicleIds = filters.vehicles && filters.vehicles.length > 0 ? filters.vehicles : undefined;
    const startDate = filters.dateRange?.start;
    const endDate = filters.dateRange?.end;

    // Estados de filtros locales (específicos de Puntos Negros)
    const [severityFilter, setSeverityFilter] = useState<'all' | 'grave' | 'moderada' | 'leve'>('all');
    const [rotativoFilter, setRotativoFilter] = useState<'all' | 'on' | 'off'>('all');
    // ✅ NUEVO: Filtros de dirección y tipo de evento
    const [turnDirectionFilter, setTurnDirectionFilter] = useState<'all' | 'derecha' | 'izquierda' | 'frontal'>('all');
    const [eventTypeFilter, setEventTypeFilter] = useState<'all' | 'CURVA' | 'FRENADA' | 'ACELERACION' | 'VUELCO'>('all');

    // ✅ SIMPLIFICACIÓN: Valores fijos como en velocidad (sin controles complejos)
    const minFrequency = 1; // Siempre mostrar todos los eventos
    const clusterRadius = 30; // Radio fijo razonable
    const individualMode = false; // Siempre usar clustering

    // ✅ CORRECCIÓN P0: Usar hook unificado en lugar de estados manuales
    // Estados de datos ahora vienen de useBlackSpotsData

    // ✅ CORRECCIÓN: Calcular centro inicial según parque del vehículo seleccionado
    const initialCenterFromPark = useMemo((): [number, number] => {
        const parkCenter = getVehicleParkCenter(vehicles, vehicleIds);
        return parkCenter || [40.5149, -3.7578];
    }, [vehicles, vehicleIds]);

    // Estados del mapa
    const [mapCenter, setMapCenter] = useState<[number, number]>(() => initialCenterFromPark);
    const [mapZoom, setMapZoom] = useState(12);
    const [initialCenter] = useState<[number, number]>(() => initialCenterFromPark);
    const [initialZoom] = useState(12);
    const mapRef = useRef<L.Map | null>(null);
    const mapContainerRef = useRef<HTMLDivElement | null>(null);
    const clustersRef = useRef<BlackSpotCluster[]>([]);
    const [expandedClusterId, setExpandedClusterId] = useState<string | null>(null);
    const [isFullscreen, setIsFullscreen] = useState(false);

    // Estados para modal de detalles
    const [selectedCluster, setSelectedCluster] = useState<BlackSpotCluster | null>(null);
    const [selectedZoneRank, setSelectedZoneRank] = useState<number | null>(null);
    type BlackSpotsRankingSort = 'default' | 'total' | 'grave' | 'moderada' | 'leve';
    const [blackSpotsRankingSort, setBlackSpotsRankingSort] = useState<BlackSpotsRankingSort>('default');
    const [showEventDetails, setShowEventDetails] = useState(false);
    const [_selectedEvent, setSelectedEvent] = useState<BlackSpotMapEvent | null>(null);
    // ✅ CORRECCIÓN: Estado para modal de detalle individual
    const [selectedIndividualEvent, setSelectedIndividualEvent] = useState<BlackSpotMapEvent | null>(null);
    const [showIndividualEventDetail, setShowIndividualEventDetail] = useState(false);

    // Estados para desglose de incidencias
    const [expandedCategory, setExpandedCategory] = useState<'grave' | 'moderada' | 'leve' | null>(null);
    const [showIncidentsModal, setShowIncidentsModal] = useState(false);
    const [doForceRefresh, setDoForceRefresh] = useState(false);

    // Hook para exportación PDF (captureElementEnhanced desde contexto para evitar ReferenceError global)
    const { exportEnhancedTabToPDF, isExporting: _isExporting } = usePDFExport();
    const { registerExportFunction, unregisterExportFunction, setIsExporting, captureElementEnhanced } = usePDFExportContext();
    const { getOptions } = usePDFExportOptions();

    // ✅ SIMPLIFICACIÓN: Valores fijos sin debounce (como velocidad)
    const filtersState = useMemo<FiltersSnapshot>(() => ({
        severity: severityFilter,
        minFrequency,
        rotativo: rotativoFilter,
        clusterRadius,
        individualMode,
        // ✅ NUEVO
        turnDirection: turnDirectionFilter,
        eventType: eventTypeFilter
    // eslint-disable-next-line react-hooks/exhaustive-deps -- individualMode in additionalParams
    }), [severityFilter, rotativoFilter, turnDirectionFilter, eventTypeFilter]);

    // Usar hook unificado para cargar datos (forceRefresh solo en refetch manual para usar caché en carga normal)
    const {
        clusters: clustersData,
        ranking: rankingData,
        statistics: rankingStatistics,
        apiTotals,
        isLoading: loading,
        isFetching,
        error: queryError,
        refetch: _refetch,
        eventsWithoutCoords: eventsWithoutCoordsRaw, // ✅ MEJORA: Eventos sin coordenadas
        totalEventsIncludingNoCoords: totalEventsIncludingNoCoordsRaw, // ✅ MEJORA: Total incluyendo eventos sin coordenadas
        eventsWithoutCoordsList: eventsWithoutCoordsListRaw // ✅ MEJORA: Lista de eventos sin coordenadas GPS válidas
    } = useBlackSpotsData({
        enabled: !!user?.organizationId,
        forceRefresh: doForceRefresh,
        additionalParams: {
            severity: filtersState.severity,
            minFrequency: filtersState.minFrequency.toString(),
            rotativoOn: filtersState.rotativo,
            clusterRadius: filtersState.clusterRadius.toString(),
            mode: filtersState.individualMode ? 'single' : 'cluster',
            turnDirection: filtersState.turnDirection,
            eventType: filtersState.eventType
        }
    });
    const eventsWithoutCoords = (eventsWithoutCoordsRaw as number) || 0;
    const totalEventsIncludingNoCoords = (totalEventsIncludingNoCoordsRaw as number) || 0;
    const eventsWithoutCoordsList = (eventsWithoutCoordsListRaw as BlackSpotMapEvent[]) || [];

    useEffect(() => {
        if (!isFetching && doForceRefresh) {
            setDoForceRefresh(false);
        }
    }, [isFetching, doForceRefresh]);

    // Extraer datos del hook (clustersData/rankingData from hook; logical expr creates new ref each render)
    /* eslint-disable react-hooks/exhaustive-deps */
    const clusters = (clustersData as BlackSpotCluster[]) || [];
    const rankingRaw: BlackSpotRankingItem[] = (rankingData as BlackSpotRankingItem[]) || [];
    /* eslint-enable react-hooks/exhaustive-deps */
    const ranking = useMemo(() => {
        const list = [...rankingRaw];
        switch (blackSpotsRankingSort) {
            case 'total':
                return list.sort((a, b) => (b.totalEvents ?? 0) - (a.totalEvents ?? 0));
            case 'grave':
                return list.sort((a, b) => (b.grave ?? 0) - (a.grave ?? 0));
            case 'moderada':
                return list.sort((a, b) => (b.moderada ?? 0) - (a.moderada ?? 0));
            case 'leve':
                return list.sort((a, b) => (b.leve ?? 0) - (a.leve ?? 0));
            default:
                return list.sort((a, b) => (a.rank ?? 0) - (b.rank ?? 0));
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps -- rankingRaw derived from hook
    }, [rankingRaw, blackSpotsRankingSort]);
    const error = queryError ? (queryError instanceof Error ? queryError.message : 'Error desconocido') : null;

    // Extraer estadísticas del hook
    const rankingStatisticsFromHook = rankingStatistics || null;
    const apiTotalsFromHook = apiTotals || null;

    // Actualizar clustersRef cuando cambien los clusters
    useEffect(() => {
        clustersRef.current = clusters;
    }, [clusters]);

    // Compartir datos con el componente padre para exportación
    useEffect(() => {
        if (onDataLoaded && clusters.length > 0) {
            onDataLoaded({
                clusters,
                ranking
            });
        }
    }, [clusters, ranking, onDataLoaded]);

    // ✅ ELIMINADO: loadData callback y useEffect - ahora se usa useBlackSpotsData que maneja todo automáticamente

    // Resetear cluster expandido cuando el zoom es muy bajo
    useEffect(() => {
        if (mapZoom < 13 && expandedClusterId) {
            setExpandedClusterId(null);
        }
    }, [mapZoom, expandedClusterId]);


    // Manejar click en ranking (misma UX que Sesiones: resaltar ítem seleccionado)
    const handleRankingClick = (location: BlackSpotRankingItem | { lat: number; lng: number; rank?: number } | null) => {
        if (location?.rank != null) setSelectedZoneRank(location.rank);
        // Verificar que las coordenadas existan
        if (!location || (location.lat === undefined || location.lat === null) || (location.lng === undefined || location.lng === null)) {
            logger.warn('Coordenadas inválidas en ranking click', { location });
            return;
        }

        const lat = typeof location.lat === 'number' ? location.lat : parseFloat(location.lat);
        const lng = typeof location.lng === 'number' ? location.lng : parseFloat(location.lng);

        // Verificar que las coordenadas sean números válidos
        if (isNaN(lat) || isNaN(lng)) {
            logger.warn('Coordenadas no numéricas en ranking click', { lat, lng });
            return;
        }

        // Actualizar estado
        setMapCenter([lat, lng]);
        setMapZoom(15);

        // Forzar movimiento del mapa directamente con animación
        if (mapRef.current) {
            try {
                mapRef.current.setView([lat, lng], 15, { animate: true, duration: 0.5 });
                logger.info('Mapa centrado en ranking', { lat, lng });
            } catch (error) {
                logger.error('Error moviendo mapa desde ranking', { error, lat, lng });
            }
        }
    };

    // Manejar mostrar detalles de eventos
    const handleShowEventDetails = useCallback((cluster: BlackSpotCluster) => {
        setSelectedCluster(cluster);
        setShowEventDetails(true);
    }, []);

    // Cerrar modal de detalles
    const handleCloseEventDetails = useCallback(() => {
        setShowEventDetails(false);
        setSelectedCluster(null);
        setSelectedEvent(null);
    }, []);

    // Manejar click en cluster para hacer zoom y expandir
    const handleClusterClick = useCallback((cluster: BlackSpotCluster) => {
        if (cluster && cluster.lat && cluster.lng) {
            try {
                const clusterId = cluster.id || `cluster-${cluster.lat}-${cluster.lng}`;
                // Hacer zoom hacia el cluster
                setMapCenter([cluster.lat, cluster.lng]);
                setMapZoom(15);
                // Expandir este cluster para mostrar eventos individuales
                setExpandedClusterId(clusterId);
                logger.info('Cluster expandido', { clusterId, lat: cluster.lat, lng: cluster.lng });
            } catch (error) {
                logger.error('Error en handleClusterClick', error);
            }
        }
    }, []);

    // Manejar cuando se abre el popup del cluster (para expandir automáticamente)
    const _handleClusterPopupOpen = useCallback((cluster: BlackSpotCluster) => {
        const clusterId = cluster.id || `cluster-${cluster.lat}-${cluster.lng}`;
        setExpandedClusterId(clusterId);
        logger.info('Popup de cluster abierto, expandiendo', { clusterId });
    }, []);

    // Manejar click en evento individual - solo abrir popup del mapa, NO el modal
    const handleEventClick = useCallback((event: BlackSpotMapEvent, e?: L.LeafletMouseEvent) => {
        if (e) {
            e.originalEvent.stopPropagation();
        }
        // ✅ CORRECCIÓN: NO abrir el modal automáticamente, solo abrir el popup del mapa
        // El modal solo se abre cuando el usuario hace clic en "Ver detalles completos"
        logger.info('Evento individual clickeado', { eventId: event.id, lat: event.lat, lng: event.lng });
    }, []);

    // Manejar cerrar modal de detalle individual
    const handleCloseIndividualEventDetail = useCallback(() => {
        setShowIndividualEventDetail(false);
        setSelectedIndividualEvent(null);
    }, []);

    // Manejar pantalla completa
    const handleFullscreen = useCallback(() => {
        if (!mapContainerRef.current) return;

        if (!document.fullscreenElement) {
            mapContainerRef.current.requestFullscreen().then(() => {
                setIsFullscreen(true);
                // Redimensionar mapa después de entrar en pantalla completa
                setTimeout(() => {
                    if (mapRef.current) {
                        mapRef.current.invalidateSize();
                    }
                }, 100);
            }).catch((err) => {
                logger.error('Error entrando en pantalla completa:', err);
            });
        } else {
            document.exitFullscreen().then(() => {
                setIsFullscreen(false);
                // Redimensionar mapa después de salir de pantalla completa
                setTimeout(() => {
                    if (mapRef.current) {
                        mapRef.current.invalidateSize();
                    }
                }, 100);
            }).catch((err) => {
                logger.error('Error saliendo de pantalla completa:', err);
            });
        }
    }, []);

    // ✅ CORRECCIÓN: Actualizar centro del mapa cuando cambie el vehículo seleccionado
    useEffect(() => {
        const parkCenter = getVehicleParkCenter(vehicles, vehicleIds);
        if (parkCenter) {
            setMapCenter(parkCenter);
            logger.info('Centro del mapa actualizado según parque del vehículo', {
                center: parkCenter,
                vehicleIds
            });
        }
    }, [vehicles, vehicleIds]);

    // ✅ CORRECCIÓN: Inicializar mapa después del montaje
    useEffect(() => {
        if (mapRef.current && !loading) {
            // Pequeño delay para asegurar que el contenedor tiene tamaño
            const timer = setTimeout(() => {
                if (mapRef.current) {
                    mapRef.current.invalidateSize();
                    logger.info('Mapa inicializado y tamaño validado');
                }
            }, 100);
            return () => clearTimeout(timer);
        }
        return undefined;
    }, [loading]);

    // Manejar reset de vista
    const handleResetView = useCallback(() => {
        const parkCenter = getVehicleParkCenter(vehicles, vehicleIds);
        setMapCenter(parkCenter || initialCenter);
        setMapZoom(initialZoom);
        setExpandedClusterId(null);
    }, [initialCenter, initialZoom, vehicles, vehicleIds]);

    // Detectar cambios en fullscreen
    useEffect(() => {
        const handleFullscreenChange = () => {
            setIsFullscreen(!!document.fullscreenElement);
            if (mapRef.current) {
                setTimeout(() => {
                    mapRef.current?.invalidateSize();
                }, 100);
            }
        };

        document.addEventListener('fullscreenchange', handleFullscreenChange);
        return () => {
            document.removeEventListener('fullscreenchange', handleFullscreenChange);
        };
    }, []);

    // Manejar click en categoría de incidencias
    const handleCategoryClick = (category: 'grave' | 'moderada' | 'leve') => {
        setExpandedCategory(category);
        setShowIncidentsModal(true);
    };

    // Cerrar modal de incidencias
    const handleCloseIncidentsModal = () => {
        setShowIncidentsModal(false);
        setExpandedCategory(null);
    };

    // Manejar click en incidencia específica
    const handleIncidentClick = (incident: { lat?: number; lng?: number }) => {
        if (incident.lat && incident.lng) {
            setMapCenter([incident.lat, incident.lng]);
            setMapZoom(16);
            handleCloseIncidentsModal();
        }
    };

    // Filtrar incidencias por categoría - ✅ CORRECCIÓN: Usar ranking si está disponible, sino clusters
    // ✅ Backend puede devolver severity_counts sin top-level grave/moderada/leve; usar ambos
    const getIncidentsByCategory = (category: 'grave' | 'moderada' | 'leve') => {
        // Si hay ranking, usarlo como fuente principal (más preciso)
        if (ranking && ranking.length > 0) {
            const countFor = (spot: BlackSpotRankingItem, key: 'grave' | 'moderada' | 'leve') =>
                (spot[key as keyof BlackSpotRankingItem] ?? spot.severity_counts?.[key] ?? 0) as number;
            return ranking.filter(spot => {
                const n = countFor(spot, category);
                return n > 0;
            }).map(spot => ({
                id: spot.id || `ranking-${spot.rank}`,
                lat: spot.lat,
                lng: spot.lng,
                location: spot.location,
                frequency: spot.totalEvents ?? spot.frequency ?? 0,
                dominantSeverity: spot.dominantSeverity || category,
                severity_counts: {
                    grave: countFor(spot, 'grave'),
                    moderada: countFor(spot, 'moderada'),
                    leve: countFor(spot, 'leve')
                }
            }));
        }
        // Fallback a clusters (ya tienen severity_counts y dominantSeverity)
        return clusters.filter((c: { dominantSeverity?: string; severity_counts?: Record<string, number> }) => (c.dominantSeverity === category) || ((c.severity_counts?.[category] ?? 0) > 0));
    };

    // Exportar reporte detallado a PDF
    const handleExportPDF = useCallback(async () => {
        const exportOptions = getOptions();
        try {
            // ✅ Permitir exportación aunque no haya datos (mostrar 0 en métricas)
            logger.info('Exportando PDF de puntos negros', {
                rankingLength: ranking?.length || 0,
                clustersLength: clusters.length,
                filters: { severity: severityFilter, rotativo: rotativoFilter }
            });

            logger.info('Exportando PDF de puntos negros', {
                rankingLength: ranking.length,
                clustersLength: clusters.length,
                filters: { severity: severityFilter, rotativo: rotativoFilter }
            });

            const totalEvents = (typeof stats.totalEvents === 'number' && !isNaN(stats.totalEvents)) ? stats.totalEvents : 0;
            const graveSpots = ranking.filter(spot => spot.grave > 0).length;

            // ✅ LOG adicional para debug
            logger.info('Datos calculados para PDF', {
                totalEvents,
                graveSpots,
                rankingLength: ranking.length,
                firstSpot: ranking[0]
            });

            // ✅ CORRECCIÓN: Solo generar KPIs si la opción está habilitada
            const kpis: EnhancedKPIData[] = exportOptions?.includeKPIs !== false ? [
                {
                    title: 'Zonas Críticas Identificadas',
                    value: ranking.length,
                    category: ranking.length > 10 ? 'warning' : 'success',
                    description: 'Numero total de zonas identificadas como puntos negros. Areas con alta concentracion de eventos de inestabilidad que requieren atencion especial.'
                },
                {
                    title: 'Total de Eventos Registrados',
                    value: totalEvents,
                    category: totalEvents > 100 ? 'danger' : 'success',
                    description: 'Suma total de eventos de inestabilidad registrados en todas las zonas criticas. Indica el nivel general de riesgo en la red viaria.'
                },
                {
                    title: 'Zonas con Eventos Graves',
                    value: graveSpots,
                    category: 'danger',
                    description: 'Zonas que registraron al menos un evento de alta severidad. Requieren medidas correctivas urgentes o restricciones operativas.'
                },
                {
                    title: 'Promedio Eventos por Zona',
                    value: ranking.length > 0 && totalEvents > 0 ? (totalEvents / ranking.length).toFixed(1) : '0.0',
                    category: 'info',
                    description: 'Promedio de eventos por zona critica. Indica la concentracion de incidencias en cada punto identificado.'
                }
            ] : [];

            // ✅ CORRECCIÓN: Solo generar eventos si la opción está habilitada
            const spotsToInclude = exportOptions?.includeEvents !== false
                ? (exportOptions?.includeAllEvents === true ? ranking : ranking.slice(0, PDF_BLACKSPOT_LIMITS.MAX_BLACKSPOTS_IN_TABLE))
                : [];

            const blackSpotsDetails = spotsToInclude.map(spot => {
                // ✅ CORRECCIÓN: Validar coordenadas antes de usar toFixed
                const formatCoordinate = (coord: number | string | null | undefined): string => {
                    if (coord == null || (typeof coord === 'number' && isNaN(coord))) return 'N/A';
                    return Number(coord).toFixed(4);
                };
                // ✅ CORRECCIÓN: Si location es solo coordenadas, forzar geocodificación después
                const initialLocation = spot.location || `${formatCoordinate(spot.lat)}, ${formatCoordinate(spot.lng)}`;
                return {
                    rank: spot.rank,
                    location: initialLocation, // Se geocodificará después en enhancedPDFExportService
                    totalEvents: spot.totalEvents,
                    grave: spot.grave || 0,
                    moderada: spot.moderada || 0,
                    leve: spot.leve || 0,
                    frequency: spot.totalEvents,
                    dominantSeverity: spot.dominantSeverity || 'leve',
                    coordinates: { lat: spot.lat, lng: spot.lng }
                };
            });

            // ✅ CORRECCIÓN: Solo generar tablas si la opción está habilitada
            const tables: EnhancedTableData[] = [];
            if (exportOptions?.includeTables !== false && blackSpotsDetails.length > 0) {
                // Funciones helper para formateo
                const formatNumber = (value: number): string => {
                    return new Intl.NumberFormat('es-ES').format(value);
                };
                const formatPercent = (value: number): string => {
                    return `${value.toFixed(1)} %`;
                };

                const totalAllEvents = stats.totalEvents;
                const totalGraveEvents = stats.graveCount;
                const totalModeradaEvents = stats.moderadaCount;
                const totalLeveEvents = stats.leveCount;

                tables.push({
                    title: 'Resumen de Eventos por Severidad',
                    headers: ['Severidad', 'Zonas Afectadas', 'Total Eventos', 'Porcentaje'],
                    rows: [
                        ['Grave', formatNumber(blackSpotsDetails.filter(s => s.grave > 0).length), formatNumber(totalGraveEvents), formatPercent(totalAllEvents > 0 ? (totalGraveEvents / totalAllEvents) * 100 : 0)],
                        ['Moderada', formatNumber(blackSpotsDetails.filter(s => s.moderada > 0).length), formatNumber(totalModeradaEvents), formatPercent(totalAllEvents > 0 ? (totalModeradaEvents / totalAllEvents) * 100 : 0)],
                        ['Leve', formatNumber(blackSpotsDetails.filter(s => s.leve > 0).length), formatNumber(totalLeveEvents), formatPercent(totalAllEvents > 0 ? (totalLeveEvents / totalAllEvents) * 100 : 0)]
                    ],
                    footerText: `Total: ${formatNumber(blackSpotsDetails.length)} zonas, ${formatNumber(totalAllEvents)} eventos`,
                    columnWidths: [40, 40, 40, 60]
                });

                // Agrupar puntos negros por severidad dominante
                const graveSpots = blackSpotsDetails.filter(spot => spot.dominantSeverity === 'grave' || spot.grave > 0);
                const moderadaSpots = blackSpotsDetails.filter(spot => spot.dominantSeverity === 'moderada' && spot.grave === 0 && spot.moderada > 0);
                const leveSpots = blackSpotsDetails.filter(spot => spot.dominantSeverity === 'leve' && spot.grave === 0 && spot.moderada === 0);

                // Tabla de puntos negros GRAVES
                if (graveSpots.length > 0) {
                    tables.push({
                        title: 'Puntos Negros - Severidad GRAVE',
                        subtitle: `${graveSpots.length} zona(s) crítica(s) con eventos graves`,
                        headers: ['Rank', 'Ubicación', 'Total Eventos', 'Graves', 'Moderadas', 'Leves', 'Frecuencia'],
                        rows: graveSpots
                            .sort((a, b) => b.grave - a.grave)
                            .map(spot => [
                                spot.rank,
                                spot.location || 'N/A',
                                spot.totalEvents,
                                spot.grave,
                                spot.moderada,
                                spot.leve,
                                spot.frequency
                            ]),
                        columnWidths: [15, 60, 20, 20, 20, 20, 20],
                        footerText: `Total zonas graves: ${graveSpots.length}`
                    });
                }

                // Tabla de puntos negros MODERADAS
                if (moderadaSpots.length > 0) {
                    tables.push({
                        title: 'Puntos Negros - Severidad MODERADA',
                        subtitle: `${moderadaSpots.length} zona(s) crítica(s) con eventos moderados`,
                        headers: ['Rank', 'Ubicación', 'Total Eventos', 'Graves', 'Moderadas', 'Leves', 'Frecuencia'],
                        rows: moderadaSpots
                            .sort((a, b) => b.moderada - a.moderada)
                            .map(spot => [
                                spot.rank,
                                spot.location || 'N/A',
                                spot.totalEvents,
                                spot.grave,
                                spot.moderada,
                                spot.leve,
                                spot.frequency
                            ]),
                        columnWidths: [15, 60, 20, 20, 20, 20, 20],
                        footerText: `Total zonas moderadas: ${moderadaSpots.length}`
                    });
                }

                // Tabla de puntos negros LEVES
                if (leveSpots.length > 0) {
                    tables.push({
                        title: 'Puntos Negros - Severidad LEVE',
                        subtitle: `${leveSpots.length} zona(s) crítica(s) con eventos leves`,
                        headers: ['Rank', 'Ubicación', 'Total Eventos', 'Graves', 'Moderadas', 'Leves', 'Frecuencia'],
                        rows: leveSpots
                            .sort((a, b) => b.leve - a.leve)
                            .map(spot => [
                                spot.rank,
                                spot.location || 'N/A',
                                spot.totalEvents,
                                spot.grave,
                                spot.moderada,
                                spot.leve,
                                spot.frequency
                            ]),
                        columnWidths: [15, 60, 20, 20, 20, 20, 20],
                        footerText: `Total zonas leves: ${leveSpots.length}`
                    });
                }
            }

            // Incluir gráficas si la opción no está desactivada (por defecto sí)
            const charts: ChartData[] = [];
            if (exportOptions?.includeCharts !== false && ranking.length > 0) {
                try {
                    const graveCount = stats.graveCount;
                    const moderadaCount = stats.moderadaCount;
                    const leveCount = stats.leveCount;

                    if (graveCount > 0 || moderadaCount > 0 || leveCount > 0) {
                        // Generar gráfica de pastel usando QuickChart.io
                        const chartConfig = {
                            type: 'pie',
                            data: {
                                labels: ['Graves', 'Moderadas', 'Leves'],
                                datasets: [{
                                    data: [graveCount, moderadaCount, leveCount],
                                    backgroundColor: ['#dc2626', '#f97316', '#eab308']
                                }]
                            },
                            options: {
                                title: {
                                    display: true,
                                    text: 'Distribución de Eventos por Severidad',
                                    fontSize: 16,
                                    fontColor: '#000000'
                                },
                                legend: {
                                    position: 'bottom',
                                    labels: {
                                        fontColor: '#000000'
                                    }
                                }
                            }
                        };
                        // ✅ CORRECCIÓN: backgroundColor debe ser parámetro de query, no de options
                        const chartUrl = `https://quickchart.io/chart?c=${encodeURIComponent(JSON.stringify(chartConfig))}&backgroundColor=white`;

                        // ✅ CORRECCIÓN: Convertir URL de QuickChart a base64
                        try {
                            const response = await fetch(chartUrl);
                            if (!response.ok) throw new Error(`QuickChart: ${response.status}`);
                            const blob = await response.blob();
                            const reader = new FileReader();
                            const base64Image = await new Promise<string>((resolve, reject) => {
                                reader.onloadend = () => resolve(reader.result as string);
                                reader.onerror = reject;
                                reader.readAsDataURL(blob);
                            });

                            charts.push({
                                type: 'pie',
                                title: 'Distribución de Eventos por Severidad',
                                subtitle: `Total: ${graveCount + moderadaCount + leveCount} eventos`,
                                data: [],
                                image: base64Image
                            });
                        } catch (fetchError) {
                            logger.warn('Error obteniendo gráfica de pastel (QuickChart)', { fetchError });
                            charts.push({
                                type: 'pie',
                                title: 'Distribución de Eventos por Severidad',
                                subtitle: 'Gráfica no disponible – comprobar conexión',
                                data: []
                            });
                        }
                    }

                    // Gráfica de top 10 puntos negros por frecuencia
                    if (ranking.length > 0) {
                        const top10 = ranking.slice(0, 10);
                        const chartConfig = {
                            type: 'bar',
                            data: {
                                labels: top10.map((spot, idx) => `#${idx + 1}`),
                                datasets: [{
                                    label: 'Total Eventos',
                                    data: top10.map(spot => spot.totalEvents || 0),
                                    backgroundColor: top10.map(spot => {
                                        if (spot.dominantSeverity === 'grave') return '#dc2626';
                                        if (spot.dominantSeverity === 'moderada') return '#f97316';
                                        return '#eab308';
                                    })
                                }]
                            },
                            options: {
                                title: {
                                    display: true,
                                    text: 'Top 10 Puntos Negros por Frecuencia',
                                    fontSize: 16,
                                    fontColor: '#000000'
                                },
                                legend: {
                                    labels: {
                                        fontColor: '#000000'
                                    }
                                },
                                scales: {
                                    yAxes: [{
                                        ticks: {
                                            beginAtZero: true,
                                            fontColor: '#000000'
                                        },
                                        gridLines: {
                                            color: '#e0e0e0'
                                        }
                                    }],
                                    xAxes: [{
                                        ticks: {
                                            fontColor: '#000000'
                                        },
                                        gridLines: {
                                            color: '#e0e0e0'
                                        }
                                    }]
                                }
                            }
                        };
                        // ✅ CORRECCIÓN: backgroundColor debe ser parámetro de query, no de options
                        const chartUrl = `https://quickchart.io/chart?c=${encodeURIComponent(JSON.stringify(chartConfig))}&backgroundColor=white`;

                        // ✅ CORRECCIÓN: Convertir URL de QuickChart a base64
                        try {
                            const response = await fetch(chartUrl);
                            if (!response.ok) throw new Error(`QuickChart: ${response.status}`);
                            const blob = await response.blob();
                            const reader = new FileReader();
                            const base64Image = await new Promise<string>((resolve, reject) => {
                                reader.onloadend = () => resolve(reader.result as string);
                                reader.onerror = reject;
                                reader.readAsDataURL(blob);
                            });

                            charts.push({
                                type: 'bar',
                                title: 'Top 10 Puntos Negros por Frecuencia',
                                subtitle: 'Zonas con mayor concentración de eventos',
                                data: [],
                                image: base64Image
                            });
                        } catch (fetchError) {
                            logger.warn('Error obteniendo gráfica de barras (QuickChart)', { fetchError });
                            charts.push({
                                type: 'bar',
                                title: 'Top 10 Puntos Negros por Frecuencia',
                                subtitle: 'Gráfica no disponible – comprobar conexión',
                                data: []
                            });
                        }
                    }
                } catch (error) {
                    logger.warn('Error generando gráficas para PDF de puntos negros', { error });
                }
            }

            // Capturar mapa si se solicita: primero mapa estático (backend), luego html2canvas como fallback
            let mapImage: string | null = null;
            const mapZoomForExport = ranking.length > 0 ? 13 : 12;
            const validSpotsForMap = ranking.filter((s) => s.lat != null && s.lng != null && !isNaN(Number(s.lat)) && !isNaN(Number(s.lng)) && isValidCoordinate(Number(s.lat), Number(s.lng)));
            const mapCenter: [number, number] = validSpotsForMap.length > 0
                ? [
                    validSpotsForMap.reduce((a, s) => a + Number(s.lat), 0) / validSpotsForMap.length,
                    validSpotsForMap.reduce((a, s) => a + Number(s.lng), 0) / validSpotsForMap.length
                ]
                : (getVehicleParkCenter(vehicles, vehicleIds) || [40.5149, -3.7578]);
            if (exportOptions?.includeMaps) {
                const validSpots = validSpotsForMap;
                const mapWidth = 800;
                const mapHeight = 500;
                const maxMarkersForStaticMap = 150;
                let mapZoom = ranking.length > 0 ? 13 : 12;
                if (validSpots.length >= 2) {
                    const lats = validSpots.map((s) => Number(s.lat));
                    const lngs = validSpots.map((s) => Number(s.lng));
                    const latSpan = Math.max(...lats) - Math.min(...lats);
                    const lonSpan = Math.max(...lngs) - Math.min(...lngs);
                    const [centerLat] = mapCenter;
                    const cosLat = Math.cos((centerLat * Math.PI) / 180);
                    const pad = 0.85;
                    let zLon: number | null = null;
                    let zLat: number | null = null;
                    if (lonSpan > 1e-6 && cosLat > 1e-6) {
                        zLon = Math.floor(Math.log2((mapWidth * pad * 360) / (lonSpan * 256 * cosLat)));
                    }
                    if (latSpan > 1e-6) {
                        zLat = Math.floor(Math.log2((mapHeight * pad * 360) / (latSpan * 256)));
                    }
                    if (zLon != null || zLat != null) {
                        const z = Math.min(zLon ?? 18, zLat ?? 18);
                        mapZoom = Math.min(18, Math.max(0, z));
                    }
                }
                const staticImage = await staticMapService.getStaticImage({
                    center: mapCenter,
                    zoom: mapZoom,
                    width: mapWidth,
                    height: mapHeight,
                    markers: validSpots.slice(0, maxMarkersForStaticMap).map((s) => ({
                        lat: s.lat,
                        lng: s.lng,
                        label: s.totalEvents != null ? s.totalEvents : ''
                    }))
                });
                if (staticImage && typeof staticImage === 'string' && staticImage.startsWith('data:image/')) {
                    mapImage = staticImage;
                    logger.info('Mapa de puntos criticos generado con mapa estatico del backend');
                } else if (staticImage) {
                    logger.warn('Mapa estatico devolvio valor no valido como imagen (se omite)', {
                        prefix: staticImage.substring(0, 50)
                    });
                }

                if (!mapImage) {
                    if (mapRef.current && ranking.length > 0 && validSpots.length > 0) {
                        const bounds = L.latLngBounds(
                            validSpots.map((spot) => [Number(spot.lat), Number(spot.lng)] as [number, number])
                        );
                        const expandedBounds = bounds.pad(0.15);
                        if (bounds.isValid()) {
                            mapRef.current.fitBounds(expandedBounds, {
                                padding: [50, 50],
                                maxZoom: 15,
                                animate: false
                            });
                            await new Promise(resolve => setTimeout(resolve, 1500));
                        }
                    }
                    const mapElement = document.querySelector('.leaflet-container') as HTMLElement | null;
                    mapImage = await captureMapElement(mapElement, { waitMs: 1000 });
                    if (mapImage) logger.info('Mapa de puntos negros capturado con servicio de captura');
                }
            }

            /**
             * Calcula el centro del mapa dinámicamente basado en los puntos negros
             * Prioridad: 1) Centro de puntos negros, 2) Parque del vehículo, 3) Madrid centro
             */
            const _calculateMapCenterFromHotspots = (): [number, number] => {
                // 1. Si hay puntos negros, calcular centro basado en ellos
                if (ranking.length > 0) {
                    const validSpots = ranking.filter((spot) => spot.lat != null && spot.lng != null && !isNaN(Number(spot.lat)) && !isNaN(Number(spot.lng)) && isValidCoordinate(Number(spot.lat), Number(spot.lng)));
                    if (validSpots.length > 0) {
                        const avgLat = validSpots.reduce((sum, spot) => sum + Number(spot.lat), 0) / validSpots.length;
                        const avgLng = validSpots.reduce((sum, spot) => sum + Number(spot.lng), 0) / validSpots.length;
                        logger.info('Centro del mapa calculado desde puntos negros', {
                            avgLat,
                            avgLng,
                            spotsCount: validSpots.length
                        });
                        return [avgLat, avgLng];
                    }
                }

                // 2. ✅ CORRECCIÓN: Si el vehículo tiene parque asignado, usar sus coordenadas
                const vehicleParkCenter = getVehicleParkCenter(vehicles, vehicleIds);
                if (vehicleParkCenter) {
                    logger.info('Usando ubicación del parque del vehículo', {
                        center: vehicleParkCenter,
                        vehicleIds
                    });
                    return vehicleParkCenter;
                }

                // 3. Fallback a Madrid centro
                logger.warn('Usando centro por defecto (Madrid centro) - no hay puntos negros ni parque del vehículo');
                return [40.5149, -3.7578];
            };

            const exportData: EnhancedTabExportData = {
                tabName: 'Puntos Negros - Zonas Críticas',
                tabIndex: 1,
                subtitle: 'Análisis de Concentración de Incidencias',
                description: 'Identificación y análisis de zonas con alta concentración de eventos de inestabilidad. Estos puntos negros representan áreas de riesgo que requieren atención especial para prevención de accidentes.',
                kpis,
                blackSpots: blackSpotsDetails,
                tables,
                charts,
                mapData: exportOptions?.includeMaps
                    ? {
                        type: 'hotspots' as const,
                        center: mapCenter,
                        zoom: mapZoomForExport,
                        points: totalEvents,
                        image: mapImage || undefined
                    }
                    : undefined,
                sections: [
                    {
                        title: 'Metodologia de Deteccion',
                        type: 'text',
                        content: 'Los puntos negros se identifican agrupando eventos de inestabilidad por proximidad geografica (clustering). Se consideran zonas criticas aquellas con frecuencia minima de 2 eventos y se clasifican segun la severidad dominante de los incidentes registrados.'
                    },
                    {
                        title: 'Criterios de Clasificacion',
                        type: 'list',
                        content: [
                            'SEVERIDAD GRAVE: Indice de estabilidad 0-20% - Riesgo alto',
                            'SEVERIDAD MODERADA: Indice 20-35% - Riesgo medio',
                            'SEVERIDAD LEVE: Indice 35-50% - Riesgo bajo'
                        ]
                    },
                    {
                        title: 'Analisis de Patrones Detectados',
                        type: 'text',
                        content: `Se identificaron ${ranking.length} zonas criticas con ${totalEvents} eventos totales. ${graveSpots} zonas presentan eventos de alta severidad. La zona con mayor frecuencia registro ${ranking[0]?.totalEvents || 0} eventos, indicando un patron recurrente que requiere investigacion y posibles medidas correctivas.`
                    },
                    {
                        title: 'Comentarios y Recomendaciones',
                        type: 'text',
                        content: generateBlackSpotsAnalysisComment(ranking.length, totalEvents, graveSpots)
                    }
                ],
                // ✅ CRÍTICO: Pasar opciones de exportación para que el servicio las respete
                // Si exportOptions está definido, usarlo tal cual (puede tener valores false)
                // Si no está definido, usar valores por defecto (todo true)
                exportOptions: exportOptions ? { ...exportOptions } : {
                    includeKPIs: true,
                    includeCharts: true,
                    includeMaps: true,
                    includeEvents: true,
                    includeTables: true,
                    includeAllEvents: true,
                    includeOperationalKeys: false,
                    includeFullDayMap: false,
                    includeSessionAnalysis: false
                },
                filters: {
                    vehicle: vehicleFilterLabel,
                    dateRange: filters.dateRange?.start && filters.dateRange?.end ? {
                        start: new Date(filters.dateRange.start).toLocaleDateString('es-ES'),
                        end: new Date(filters.dateRange.end).toLocaleDateString('es-ES')
                    } : undefined
                }
            };

            // ✅ CORRECCIÓN: Las opciones de exportación ahora se pasan en exportData.exportOptions
            await exportEnhancedTabToPDF(exportData);
            logger.info('PDF de puntos negros exportado exitosamente');
        } catch (error: unknown) {
            const errorMessage = error instanceof Error ? error.message : String(error);
            const errorStack = error instanceof Error ? error.stack : undefined;
            logger.error('Error exportando PDF de puntos negros', {
                error: errorMessage,
                stack: errorStack,
                rankingLength: ranking?.length,
                hasExportEnhancedTabToPDF: !!exportEnhancedTabToPDF
            });
            toast.error(`Error al exportar PDF: ${errorMessage}`);
        }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- export deps intentionally minimal
    }, [ranking, exportEnhancedTabToPDF, getOptions, captureElementEnhanced]);

    useEffect(() => {
        const exportHandler = async () => {
            setIsExporting(true);
            try {
                await handleExportPDF();
            } finally {
                setIsExporting(false);
            }
        };

        registerExportFunction(exportHandler);
        return () => {
            unregisterExportFunction();
        };
    }, [handleExportPDF, registerExportFunction, unregisterExportFunction, setIsExporting]);

    // Estadísticas: prioridad backend (statistics con grave/moderada/leve), fallback mínimo en frontend
    const stats = useMemo(() => {
        if (rankingStatisticsFromHook && (
            rankingStatisticsFromHook.totalEvents !== undefined ||
            (rankingStatisticsFromHook.grave !== undefined && rankingStatisticsFromHook.moderada !== undefined && rankingStatisticsFromHook.leve !== undefined)
        )) {
            const statsResult = {
                totalClusters: rankingStatisticsFromHook.totalClusters ?? 0,
                totalEvents: rankingStatisticsFromHook.totalEvents ?? 0,
                graveCount: rankingStatisticsFromHook.grave ?? 0,
                moderadaCount: rankingStatisticsFromHook.moderada ?? 0,
                leveCount: rankingStatisticsFromHook.leve ?? 0
            };
            logger.info('📊 Estadísticas de Puntos Negros desde backend', statsResult);
            return statsResult;
        }

        if (ranking && ranking.length > 0) {
            const totalClusters = ranking.length;
            const totalEvents = apiTotalsFromHook?.totalEvents ?? ranking.reduce((sum: number, spot: { totalEvents?: number; frequency?: number }) => sum + (spot.totalEvents ?? spot.frequency ?? 0), 0);
            const graveCount = ranking.reduce((sum: number, spot: { grave?: number; severity_counts?: { grave?: number } }) => sum + (spot.grave ?? spot.severity_counts?.grave ?? 0), 0);
            const moderadaCount = ranking.reduce((sum: number, spot: { moderada?: number; severity_counts?: { moderada?: number } }) => sum + (spot.moderada ?? spot.severity_counts?.moderada ?? 0), 0);
            const leveCount = ranking.reduce((sum: number, spot: { leve?: number; severity_counts?: { leve?: number } }) => sum + (spot.leve ?? spot.severity_counts?.leve ?? 0), 0);
            return { totalClusters, totalEvents, graveCount, moderadaCount, leveCount };
        }

        const totalClusters = apiTotalsFromHook?.totalClusters ?? clusters.length;
        const totalEvents = apiTotalsFromHook?.totalEvents ?? clusters.reduce((sum: number, c: { frequency?: number; totalEvents?: number }) => sum + (c.frequency || c.totalEvents || 0), 0);
        let graveCount = 0, moderadaCount = 0, leveCount = 0;
        clusters.forEach((c: { severity_counts?: { grave?: number; moderada?: number; leve?: number } }) => {
            const counts = c.severity_counts || {};
            graveCount += counts.grave || 0;
            moderadaCount += counts.moderada || 0;
            leveCount += counts.leve || 0;
        });
        const sum = graveCount + moderadaCount + leveCount;
        if (sum !== totalEvents && totalEvents > 0 && sum > 0) {
            graveCount = Math.round(totalEvents * (graveCount / sum));
            moderadaCount = Math.round(totalEvents * (moderadaCount / sum));
            leveCount = totalEvents - graveCount - moderadaCount;
        } else if (sum === 0 && totalEvents > 0) {
            leveCount = totalEvents;
        }
        return { totalClusters, totalEvents, graveCount, moderadaCount, leveCount };
    }, [clusters, apiTotalsFromHook, ranking, rankingStatisticsFromHook]);

    // ... existing code ...
    // Helper global: normaliza severidad (acepta mayúsculas/acentos/abreviaturas)
    const normalizeSeverity = useCallback((severity?: string | null): 'grave' | 'moderada' | 'leve' | undefined => {
        if (!severity) return undefined;
        const normalized = severity
            .toString()
            .normalize('NFD')
            .replace(/\p{Diacritic}/gu, '')
            .toLowerCase();

        if (normalized === 'g' || normalized.startsWith('grav') || normalized.startsWith('crit')) return 'grave';
        if (normalized === 'm' || normalized.startsWith('mod')) return 'moderada';
        if (normalized === 'l' || normalized.startsWith('lev')) return 'leve';
        return undefined;
    }, []);

    // ✅ FASE 4 - PUNTO 8: Usar formateador global de severidad
    const getSeverityColorSafe = useCallback((severity: string | undefined): string => {
        const normalized = normalizeSeverity(severity);
        if (!normalized) return '#757575'; // Gris por defecto
        return getSeverityColor(normalized);
    }, [normalizeSeverity]);

    // Calcular marcadores para el mapa (igual que velocidad)
    const mapMarkers = useMemo(() => {
        const filteredClusters = clusters.filter((cluster: { lat?: number; lng?: number }) => cluster.lat != null && cluster.lng != null && isValidCoordinate(cluster.lat, cluster.lng));

        if (filteredClusters.length > 0 && filteredClusters[0].events) {
            let firstClusterEvents: BlackSpotMapEvent[] = [];
            try {
                firstClusterEvents = Array.isArray(filteredClusters[0].events)
                    ? filteredClusters[0].events
                    : (typeof filteredClusters[0].events === 'string'
                        ? JSON.parse(filteredClusters[0].events)
                        : []);
            } catch {
                firstClusterEvents = [];
            }
            logger.debug('🔵 Primer cluster tiene eventos', {
                count: firstClusterEvents.length,
                firstEvent: firstClusterEvents[0],
                hasLatLng: firstClusterEvents[0]?.lat && (firstClusterEvents[0]?.lng || (firstClusterEvents[0] as { lon?: number }).lon)
            });
        }

        type ClusterMarker = { id?: string; lat?: number; lng?: number; events?: unknown; frequency?: number; dominantSeverity?: string; location?: string };
        const allMarkers = filteredClusters.flatMap((cluster: ClusterMarker, clusterIndex: number) => {
            // Parsear eventos si vienen como string JSON
            let clusterEvents: BlackSpotMapEvent[] = [];
            if (cluster.events) {
                if (typeof cluster.events === 'string') {
                    try {
                        clusterEvents = JSON.parse(cluster.events);
                    } catch (e) {
                        clusterEvents = [];
                    }
                } else if (Array.isArray(cluster.events)) {
                    clusterEvents = cluster.events;
                }
            }

            // ✅ VALIDACIÓN: Solo renderizar si las coordenadas están en la Comunidad de Madrid
            // Si no hay eventos individuales, crear un marcador para el cluster
            if (clusterEvents.length === 0) {
                if (!isValidCoordinate(cluster.lat ?? 0, cluster.lng ?? 0)) {
                    logger.warn('Cluster con coordenadas inválidas omitido', {
                        clusterId: cluster.id,
                        lat: cluster.lat,
                        lng: cluster.lng
                    });
                    return [];
                }
                return [(
                    <CircleMarker
                        key={`cluster-${cluster.id || clusterIndex}`}
                        center={[cluster.lat ?? 0, cluster.lng ?? 0]}
                        radius={Math.max(8, Math.min((cluster.frequency ?? 0) * 2, 30))}
                        pathOptions={{
                            color: getSeverityColorSafe(cluster.dominantSeverity),
                            fillColor: getSeverityColorSafe(cluster.dominantSeverity),
                            fillOpacity: 0.7,
                            weight: 2
                        }}
                        eventHandlers={{
                            click: (_e) => {
                                handleClusterClick(cluster as unknown as BlackSpotCluster);
                            }
                        }}
                    >
                        <Popup maxWidth={400} className="custom-popup" autoPan={true}>
                            {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                            <ClusterPopup
                                cluster={cluster as unknown as React.ComponentProps<typeof ClusterPopup>['cluster']}
                                onShowDetails={handleShowEventDetails as unknown as React.ComponentProps<typeof ClusterPopup>['onShowDetails']}
                            />
                        </Popup>
                        <LeafletTooltip>
                            {String(cluster.location ?? '')} - {cluster.frequency ?? 0} eventos
                        </LeafletTooltip>
                    </CircleMarker>
                )];
            }

            // Crear un marcador para cada evento individual (igual que velocidad)
            // ✅ VALIDACIÓN: Filtrar eventos con coordenadas válidas (dentro de España)
            return clusterEvents
                .filter((event) => {
                    const lat = event.lat ?? cluster.lat ?? 0;
                    const lng = (event.lng ?? (event as { lon?: number }).lon ?? cluster.lng) ?? 0;
                    return isValidCoordinate(Number(lat), Number(lng));
                })
                .map((event, eventIndex) => {
                    const eventLng = event.lng || event.lon || cluster.lng;
                    const eventLat = event.lat || cluster.lat;
                    const popupContent = React.createElement(StabilityEventPopup, { event: event as unknown as React.ComponentProps<typeof StabilityEventPopup>['event'] });
                    return (
                        <CircleMarker
                            key={`event-${clusterIndex}-${eventIndex}-${event.id || eventIndex}`}
                            center={[eventLat ?? 0, eventLng ?? 0]}
                            radius={8}
                            pathOptions={{
                                color: getSeverityColorSafe(event.severity || cluster.dominantSeverity),
                                fillColor: getSeverityColorSafe(event.severity || cluster.dominantSeverity),
                                fillOpacity: 0.7,
                                weight: 2
                            }}
                            eventHandlers={{
                                click: (e) => {
                                    const marker = e.target as L.CircleMarker;
                                    if (marker?.openPopup) {
                                        marker.openPopup();
                                    }
                                    handleEventClick({ ...event, cluster }, e);
                                }
                            }}
                        >
                            <Popup maxWidth={320} className="custom-popup" autoPan={true}>
                                <div>{toReactNode(popupContent)}</div>
                                {toReactNode(cluster.events && Array.isArray(cluster.events) && (cluster.events as unknown[]).length > 1 && (
                                    <div style={{ padding: '8px', borderTop: '1px solid #eee', background: '#f8fafc' }}>
                                        {/* ✅ Botón para ver todos los eventos del cluster */}
                                        <button
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                e.preventDefault();
                                                handleShowEventDetails(cluster as unknown as BlackSpotCluster);
                                            }}
                                            style={{
                                                padding: '6px 12px',
                                                background: '#3b82f6',
                                                color: 'white',
                                                border: 'none',
                                                borderRadius: '4px',
                                                cursor: 'pointer',
                                                fontSize: '12px',
                                                width: '100%'
                                            }}
                                        >
                                            Ver todos los eventos del cluster ({Array.isArray(cluster.events) ? (cluster.events as unknown[]).length : 0})
                                        </button>
                                    </div>
                                ))}
                            </Popup>
                            <LeafletTooltip>
                                {String(event.vehicleName || 'Evento')} - {event.severity || cluster.dominantSeverity}
                            </LeafletTooltip>
                        </CircleMarker>
                    );
                });
        });

        return allMarkers;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- getSeverityColor stable
    }, [clusters, getSeverityColor, handleClusterClick, handleShowEventDetails, handleEventClick]);


    if (loading) {
        if (tvWallMode) {
            return (
                <div className="flex h-full w-full items-center justify-center bg-slate-900 text-slate-400">
                    Cargando puntos negros…
                </div>
            );
        }
        return (
            <PageLoadingMessage
                message="Preparando análisis de puntos negros"
                subtitle="Cargando datos… Esto puede tardar unos segundos."
                minHeight={280}
            />
        );
    }

    if (error) {
        if (tvWallMode) {
            return (
                <div className="flex h-full w-full items-center justify-center bg-slate-900 text-red-400">
                    Error al cargar datos
                </div>
            );
        }
        return (
            <div className="bg-red-50 border border-red-200 rounded-lg p-4">
                <div className="flex items-center gap-2 text-red-700">
                    <svg className="h-5 w-5 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                    </svg>
                    <span className="text-sm">{error}</span>
                </div>
            </div>
        );
    }

    if (tvWallMode) {
        return (
            <div className="h-full w-full" data-tour="puntos-mapa">
                <MapContainer
                    center={mapCenter}
                    zoom={mapZoom}
                    className="h-full w-full"
                    style={{ height: '100%', width: '100%' }}
                    zoomControl={true}
                    ref={mapRef}
                    key={`map-tvwall-${mapCenter[0]}-${mapCenter[1]}`}
                >
                    <MapLayerControl />
                    <MapUpdater center={mapCenter} zoom={mapZoom} />
                    <MapLegend />
                    <MarkerClusterGroup
                        chunkedLoading
                        zoomToBoundsOnClick={false}
                        spiderfyOnMaxZoom={true}
                        maxClusterRadius={80}
                    >
                        {mapMarkers}
                    </MarkerClusterGroup>
                </MapContainer>
            </div>
        );
    }

    return (
        <div className="min-h-0 bg-slate-50 px-2 pb-0">
            {/* Filtros - Unificados (mismo lenguaje visual que Panel de Control) */}
            <div className="rounded-lg border border-slate-100 bg-white p-2 shadow-[0_1px_2px_rgba(0,0,0,0.04)] mx-0 mb-2" data-tour="puntos-filters">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                    {/* Filtro de severidad */}
                    <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                            Gravedad
                        </label>
                        <div className="flex gap-1.5">
                            {(['all', 'grave', 'moderada', 'leve'] as const).map((filter) => (
                                <button
                                    key={filter}
                                    onClick={() => setSeverityFilter(filter)}
                                    className={`px-2 py-2.5 min-h-[44px] rounded-lg text-xs font-medium transition-colors flex-1 ${severityFilter === filter
                                        ? 'bg-blue-600 text-white'
                                        : 'bg-white text-slate-700 border border-slate-300'
                                        }`}
                                >
                                    {filter === 'all' ? 'Todos' : filter.charAt(0).toUpperCase() + filter.slice(1)}
                                </button>
                            ))}
                        </div>
                    </div>

                    {/* Filtro de rotativo */}
                    <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                            Rotativo
                        </label>
                        <div className="flex gap-1.5">
                            {(['all', 'on', 'off'] as const).map((filter) => (
                                <button
                                    key={filter}
                                    onClick={() => setRotativoFilter(filter)}
                                    className={`px-2 py-2.5 min-h-[44px] rounded-lg text-xs font-medium transition-colors flex-1 ${rotativoFilter === filter
                                        ? 'bg-blue-600 text-white'
                                        : 'bg-white text-slate-700 border border-slate-300'
                                        }`}
                                >
                                    {filter === 'all' ? 'Todos' : filter === 'on' ? 'ON' : 'OFF'}
                                </button>
                            ))}
                        </div>
                    </div>

                    {/* ✅ NUEVO: Filtro de dirección de curva */}
                    <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                            Dirección de Curva
                        </label>
                        <div className="flex gap-1.5">
                            {(['all', 'derecha', 'izquierda', 'frontal'] as const).map((filter) => (
                                <button
                                    key={filter}
                                    onClick={() => setTurnDirectionFilter(filter)}
                                    className={`px-2 py-2.5 min-h-[44px] rounded-lg text-xs font-medium transition-colors flex-1 ${turnDirectionFilter === filter
                                        ? 'bg-blue-600 text-white'
                                        : 'bg-white text-slate-700 border border-slate-300'
                                        }`}
                                >
                                    {filter === 'all' ? 'Todas' :
                                        filter === 'derecha' ? '→' :
                                            filter === 'izquierda' ? '←' : '↑'}
                                </button>
                            ))}
                        </div>
                    </div>

                    {/* ✅ NUEVO: Filtro de tipo de evento */}
                    <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                            Tipo de Maniobra
                        </label>
                        <div className="flex gap-1.5">
                            {(['all', 'CURVA', 'FRENADA', 'ACELERACION', 'VUELCO'] as const).map((filter) => (
                                <button
                                    key={filter}
                                    onClick={() => setEventTypeFilter(filter)}
                                    className={`px-2 py-2.5 min-h-[44px] rounded-lg text-xs font-medium transition-colors flex-1 ${eventTypeFilter === filter
                                        ? 'bg-blue-600 text-white'
                                        : 'bg-white text-slate-700 border border-slate-300'
                                        }`}
                                >
                                    {filter === 'all' ? 'Todas' : filter.charAt(0) + filter.slice(1).toLowerCase()}
                                </button>
                            ))}
                        </div>
                    </div>

                    {/* Botón Actualizar: refetch con forceRefresh para recálculo en backend */}
                    <div className="flex items-end justify-end md:col-span-1">
                        <button
                            type="button"
                            onClick={() => setDoForceRefresh(true)}
                            disabled={loading || isFetching}
                            className="inline-flex items-center gap-2 px-3 py-2.5 min-h-[44px] rounded-lg text-sm font-medium bg-slate-100 text-slate-700 border border-slate-300 hover:bg-slate-200 disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                            <ArrowPathIcon className={`h-4 w-4 ${isFetching ? 'animate-spin' : ''}`} />
                            {isFetching ? 'Actualizando…' : 'Actualizar'}
                        </button>
                    </div>

                </div>
            </div>

            {/* Barra de vehículos, filtros y mensaje de estado vacío integrado (ocupa menos espacio) */}
            <div className="mb-2">
                <SelectedFiltersBar
                    emptyStateMessage={!loading && clusters.length === 0 && stats.totalEvents === 0
                        ? 'Selecciona al menos un vehículo y un rango de fechas para ver puntos negros.'
                        : undefined}
                />
            </div>


            {/* ✅ MEJORA: Alerta de eventos sin coordenadas con botón para ver detalles */}
            {eventsWithoutCoords > 0 && (
                <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 mb-4">
                    <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                            <span className="text-amber-600">⚠️</span>
                            <span className="text-sm text-amber-800">
                                <strong>{eventsWithoutCoords}</strong> evento{eventsWithoutCoords !== 1 ? 's' : ''} no se muestra{eventsWithoutCoords !== 1 ? 'n' : ''} en el mapa por falta de coordenadas GPS válidas
                                <span className="text-amber-600 ml-1">
                                    {(() => {
                                        const eventsWithoutCoordsNum = Number(eventsWithoutCoords) || 0;
                                        const totalEventsNum = Number(totalEventsIncludingNoCoords) || 0;
                                        if (totalEventsNum > 0) {
                                            return `(${((eventsWithoutCoordsNum / totalEventsNum) * 100).toFixed(1)}% del total)`;
                                        }
                                        return '';
                                    })()}
                                </span>
                            </span>
                        </div>
                        {eventsWithoutCoordsList && eventsWithoutCoordsList.length > 0 && (
                            <button
                                onClick={() => {
                                    setSelectedCluster({
                                        events: eventsWithoutCoordsList,
                                        lat: 0,
                                        lng: 0,
                                        location: 'Eventos sin coordenadas GPS válidas',
                                        frequency: eventsWithoutCoordsList.length
                                    });
                                    setShowEventDetails(true);
                                }}
                                className="px-3 py-1.5 text-xs font-medium text-amber-800 bg-amber-100 hover:bg-amber-200 border border-amber-300 rounded-md transition-colors"
                            >
                                🔍 Ver Detalles ({eventsWithoutCoordsList.length})
                            </button>
                        )}
                    </div>
                </div>
            )}

            {/* Estadísticas - Unificadas */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div className="bg-sky-100 rounded-xl shadow-sm border-2 border-sky-300 p-4" style={{ borderColor: 'rgba(14, 165, 233, 0.3)' }}>
                    <div className="text-sm font-medium text-sky-700 mb-1">Total Eventos</div>
                    <div className="text-2xl font-bold text-sky-600">{stats.totalEvents}</div>
                    {eventsWithoutCoords > 0 && (
                        <div className="text-xs text-sky-500 mt-1">
                            (+{eventsWithoutCoords} sin GPS)
                        </div>
                    )}
                </div>

                <div
                    className="bg-red-100 rounded-xl shadow-sm border-2 border-red-300 p-4 cursor-pointer hover:bg-red-200 hover:shadow-md transition-all"
                    style={{ borderColor: 'rgba(220, 38, 38, 0.3)' }}
                    onClick={() => stats.graveCount > 0 && handleCategoryClick('grave')}
                >
                    <div className="flex items-center justify-between mb-1">
                        <div className="text-sm font-medium text-red-700">Graves</div>
                        {stats.graveCount > 0 && (
                            <div className="text-xs text-red-600">👁️</div>
                        )}
                    </div>
                    <div className="text-2xl font-bold text-red-600">{stats.graveCount}</div>
                </div>

                <div
                    className="bg-orange-100 rounded-xl shadow-sm border-2 border-orange-300 p-4 cursor-pointer hover:bg-orange-200 hover:shadow-md transition-all"
                    style={{ borderColor: 'rgba(249, 115, 22, 0.3)' }}
                    onClick={() => stats.moderadaCount > 0 && handleCategoryClick('moderada')}
                >
                    <div className="flex items-center justify-between mb-1">
                        <div className="text-sm font-medium text-orange-700">Moderadas</div>
                        {stats.moderadaCount > 0 && (
                            <div className="text-xs text-orange-600">👁️</div>
                        )}
                    </div>
                    <div className="text-2xl font-bold text-orange-600">{stats.moderadaCount}</div>
                </div>

                <div
                    className="bg-yellow-100 rounded-xl shadow-sm border-2 border-yellow-300 p-4 cursor-pointer hover:bg-yellow-200 hover:shadow-md transition-all"
                    style={{ borderColor: 'rgba(234, 179, 8, 0.3)' }}
                    onClick={() => stats.leveCount > 0 && handleCategoryClick('leve')}
                >
                    <div className="flex items-center justify-between mb-1">
                        <div className="text-sm font-medium text-yellow-700">Leves</div>
                        {stats.leveCount > 0 && (
                            <div className="text-xs text-yellow-600">👁️</div>
                        )}
                    </div>
                    <div className="text-2xl font-bold text-yellow-600">{stats.leveCount}</div>
                </div>
            </div>

            {/* Grid de mapa y ranking (misma estética que Sesiones) */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 lg:min-h-[600px]">
                {/* Mapa de calor con clustering */}
                <div className="lg:col-span-2" data-tour="puntos-mapa">
                    <div className="rounded-lg border border-slate-100 bg-white p-4 h-full flex flex-col shadow-[0_1px_3px_rgba(0,0,0,0.06)] min-h-[320px] lg:min-h-[600px]">
                        <div className="flex items-center gap-2 mb-3 px-4 py-3 rounded-t-lg text-white text-sm font-semibold uppercase tracking-wide" style={{ backgroundColor: '#1e3a8a' }}>
                            <MapIcon className="h-4 w-4 text-white" />
                            <h3 className="text-base font-semibold text-white">
                                Mapa de Puntos Negros
                            </h3>
                        </div>

                        <div className="mb-3 flex gap-3 text-xs flex-wrap">
                            <div className="flex items-center gap-2">
                                <div className="w-3 h-3 bg-red-500 rounded-full"></div>
                                <span>Graves</span>
                            </div>
                            <div className="flex items-center gap-2">
                                <div className="w-3 h-3 bg-orange-500 rounded-full"></div>
                                <span>Moderadas</span>
                            </div>
                            <div className="flex items-center gap-2">
                                <div className="w-3 h-3 bg-yellow-500 rounded-full"></div>
                                <span>Leves</span>
                            </div>
                        </div>

                        <div
                            ref={mapContainerRef}
                            className={`${isFullscreen ? 'fixed inset-0 z-[9999]' : 'h-[300px] lg:h-[500px]'} rounded-lg border border-slate-300 overflow-hidden`}
                            style={isFullscreen ? { height: '100dvh', width: '100dvw' } : undefined}
                        >
                            <MapContainer
                                center={mapCenter}
                                zoom={mapZoom}
                                className="h-full w-full"
                                style={{ height: '100%', width: '100%' }}
                                zoomControl={false}
                                ref={mapRef}
                                key={`map-${mapCenter[0]}-${mapCenter[1]}`}
                            >
                                <MapLayerControl />
                                <MapUpdater center={mapCenter} zoom={mapZoom} />
                                <MapControls
                                    onFullscreen={handleFullscreen}
                                    isFullscreen={isFullscreen}
                                    onResetView={handleResetView}
                                />
                                <MapLegend />

                                {/* Eventos individuales con MarkerClusterGroup - Igual que velocidad */}
                                <MarkerClusterGroup
                                    chunkedLoading
                                    zoomToBoundsOnClick={false}
                                    spiderfyOnMaxZoom={true}
                                    maxClusterRadius={80}
                                >
                                    {mapMarkers}
                                </MarkerClusterGroup>
                            </MapContainer>
                        </div>
                    </div>
                </div>

                {/* Ranking de zonas críticas (misma estética que Sesiones) */}
                <div className="lg:col-span-1" data-tour="puntos-ranking">
                    <div className="rounded-lg border border-slate-100 bg-white p-4 h-full flex flex-col shadow-[0_1px_3px_rgba(0,0,0,0.06)] min-h-[280px] lg:min-h-[600px]">
                        <div className="mb-3 flex-shrink-0">
                            <h3 className="text-sm font-semibold uppercase tracking-wide text-white px-4 py-3 rounded-t-lg" style={{ backgroundColor: '#1e3a8a' }}>
                                🏆 Ranking de Zonas Críticas
                            </h3>
                            <select
                                value={blackSpotsRankingSort}
                                onChange={(e) => setBlackSpotsRankingSort(e.target.value as BlackSpotsRankingSort)}
                                className="w-full px-2 py-2.5 min-h-[44px] text-xs border border-slate-300 rounded-md bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                                style={{ fontSize: '0.75rem' }}
                            >
                                <option value="default">Orden: Por defecto (ranking)</option>
                                <option value="total">Orden: Total eventos</option>
                                <option value="grave">Orden: Graves</option>
                                <option value="moderada">Orden: Moderadas</option>
                                <option value="leve">Orden: Leves</option>
                            </select>
                        </div>

                        {ranking.length === 0 ? (
                            <div className="text-center py-8 text-slate-500">
                                {stats.totalEvents > 0 ? (
                                    <p className="text-sm">
                                        {stats.totalEvents} evento{stats.totalEvents !== 1 ? 's' : ''} encontrado{stats.totalEvents !== 1 ? 's' : ''}. Ajusta los filtros para ver más resultados.
                                    </p>
                                ) : (
                                    <div className="text-sm">
                                        <p>No hay eventos para mostrar</p>
                                        {(!startDate || !endDate) && (
                                            <p className="text-xs mt-1 text-amber-600">⚠️ Selecciona un rango de fechas</p>
                                        )}
                                    </div>
                                )}
                            </div>
                        ) : (
                            <div style={{ flex: '1 1 auto', minHeight: 0 }}>
                                <FixedSizeList
                                    height={listHeight}
                                    itemCount={ranking.length}
                                    itemSize={118}
                                    width="100%"
                                    style={{ paddingRight: '8px' }}
                                >
                                    {({ index, style }) => {
                                        const zone = ranking[index];
                                        const isSelected = selectedZoneRank === (zone.rank ?? index + 1);
                                        return (
                                            <div style={{ ...style, padding: '0 8px 8px 0' }}>
                                                <div
                                                    key={`zone-${zone.rank || index}`}
                                                    className={`border rounded-lg p-2 cursor-pointer transition-all ${isSelected
                                                        ? 'border-blue-500 bg-blue-50 shadow-md'
                                                        : 'border-slate-200 bg-white hover:shadow-md hover:border-blue-300 hover:-translate-y-0.5'
                                                        }`}
                                                    style={{ minHeight: '98px' }}
                                                    onClick={() => handleRankingClick(zone)}
                                                >
                                                    <div className="flex items-start gap-2">
                                                        <div className={`text-xl font-bold flex-shrink-0 ${(zone.rank ?? index + 1) === 1 ? 'text-yellow-500' :
                                                            (zone.rank ?? index + 1) === 2 ? 'text-slate-400' :
                                                                (zone.rank ?? index + 1) === 3 ? 'text-amber-600' :
                                                                    'text-slate-600'
                                                            }`}>
                                                            {zone.rank ?? index + 1}
                                                        </div>

                                                        <div className="flex-1 min-w-0">
                                                            <div className="font-semibold text-slate-800 mb-1 text-sm truncate flex items-center gap-2" title={zone.location || ''}>
                                                                <LocationDisplay
                                                                    lat={zone.lat}
                                                                    lng={zone.lng}
                                                                    fallbackText={zone.location || 'Sin localización GPS'}
                                                                />
                                                                {(!zone.lat || !zone.lng || zone.lat === 0 || zone.lng === 0) && (
                                                                    <span className="px-1.5 py-0.5 bg-amber-100 text-amber-700 rounded text-xs font-medium flex-shrink-0">📍 Sin GPS</span>
                                                                )}
                                                            </div>

                                                            {/* Solo desglose por severidad 🔴 Est - con etiquetas leves, moderadas, graves (backend puede enviar severity_counts sin top-level grave/moderada/leve) */}
                                                            <div className="mt-1 pt-1 border-t border-slate-200">
                                                                <div className="flex items-center gap-1.5 flex-wrap">
                                                                    <span className="text-xs text-slate-500">🔴 Est:</span>
                                                                    {((zone.grave ?? zone.severity_counts?.grave) || 0) > 0 && (
                                                                        <span className="px-1.5 py-0.5 rounded text-xs font-medium flex items-center gap-0.5" style={{ backgroundColor: SEVERITY_COLORS_STABILITY.grave.bg, color: SEVERITY_COLORS_STABILITY.grave.main, border: `1px solid ${SEVERITY_COLORS_STABILITY.grave.border}` }}>
                                                                            <div className="w-2 h-2 rounded-full flex-shrink-0" style={{ backgroundColor: SEVERITY_COLORS_STABILITY.grave.main }}></div>
                                                                            graves {zone.grave ?? zone.severity_counts?.grave ?? 0}
                                                                        </span>
                                                                    )}
                                                                    {((zone.moderada ?? zone.severity_counts?.moderada) || 0) > 0 && (
                                                                        <span className="px-1.5 py-0.5 rounded text-xs font-medium flex items-center gap-0.5" style={{ backgroundColor: SEVERITY_COLORS_STABILITY.moderada.bg, color: SEVERITY_COLORS_STABILITY.moderada.main, border: `1px solid ${SEVERITY_COLORS_STABILITY.moderada.border}` }}>
                                                                            <div className="w-2 h-2 rounded-full flex-shrink-0" style={{ backgroundColor: SEVERITY_COLORS_STABILITY.moderada.main }}></div>
                                                                            moderadas {zone.moderada ?? zone.severity_counts?.moderada ?? 0}
                                                                        </span>
                                                                    )}
                                                                    {((zone.leve ?? zone.severity_counts?.leve) || 0) > 0 && (
                                                                        <span className="px-1.5 py-0.5 rounded text-xs font-medium flex items-center gap-0.5" style={{ backgroundColor: SEVERITY_COLORS_STABILITY.leve.bg, color: SEVERITY_COLORS_STABILITY.leve.main, border: `1px solid ${SEVERITY_COLORS_STABILITY.leve.border}` }}>
                                                                            <div className="w-2 h-2 rounded-full flex-shrink-0" style={{ backgroundColor: SEVERITY_COLORS_STABILITY.leve.main }}></div>
                                                                            leves {zone.leve ?? zone.severity_counts?.leve ?? 0}
                                                                        </span>
                                                                    )}
                                                                    {((zone.totalEvents ?? zone.frequency) || 0) === 0 && (
                                                                        <span className="px-1.5 py-0.5 rounded text-xs text-slate-500" style={{ backgroundColor: '#f9fafb', border: '1px solid #d1d5db', fontSize: '0.7rem' }}>Sin</span>
                                                                    )}
                                                                </div>
                                                            </div>
                                                        </div>
                                                    </div>
                                                </div>
                                            </div>
                                        );
                                    }}
                                </FixedSizeList>
                            </div>
                        )}
                    </div>
                </div>
            </div>

            {/* Modal de desglose de incidencias */}
            {showIncidentsModal && expandedCategory && (
                <div
                    className="fixed inset-0 bg-black bg-opacity-50 z-50 flex items-center justify-center p-4 pt-28"
                    onClick={handleCloseIncidentsModal}
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby="modal-incidencias-title"
                >
                    <div
                        className="rounded-xl shadow-2xl max-w-4xl w-full max-h-[min(60vh,calc(100vh-8rem))] overflow-hidden flex flex-col flex-shrink-0"
                        style={{ backgroundColor: '#ffffff' }}
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="p-4 border-b border-slate-200 flex-shrink-0">
                            <div className="flex items-center justify-between gap-3">
                                <h3 id="modal-incidencias-title" className="text-base font-bold text-slate-800">
                                    Incidencias {expandedCategory === 'grave' ? 'Graves' : expandedCategory === 'moderada' ? 'Moderadas' : 'Leves'}
                                </h3>
                                <button
                                    type="button"
                                    onClick={handleCloseIncidentsModal}
                                    className="p-1.5 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-lg transition-colors text-2xl font-bold leading-none"
                                    aria-label="Cerrar modal"
                                >
                                    ×
                                </button>
                            </div>
                            <p className="text-sm text-slate-600 mt-2">
                                {(() => {
                                    const list = getIncidentsByCategory(expandedCategory);
                                    const totalEnLista = list.reduce((sum: number, inc: { severity_counts?: { grave?: number; moderada?: number; leve?: number } }) => {
                                        const c = inc.severity_counts;
                                        const n = expandedCategory === 'grave' ? (c?.grave ?? 0) : expandedCategory === 'moderada' ? (c?.moderada ?? 0) : (c?.leve ?? 0);
                                        return sum + n;
                                    }, 0);
                                    const label = expandedCategory === 'grave' ? 'graves' : expandedCategory === 'moderada' ? 'moderados' : 'leves';
                                    const totalPeriodo = expandedCategory === 'grave' ? stats.graveCount : expandedCategory === 'moderada' ? stats.moderadaCount : stats.leveCount;
                                    if (list.length === 0) {
                                        return `${totalPeriodo} evento(s) ${label} en total en el periodo. Haz clic en una zona para localizarla en el mapa.`;
                                    }
                                    if (totalEnLista < totalPeriodo) {
                                        return `${totalPeriodo} evento(s) ${label} en total en el periodo. Mostrando ${list.length} zona(s) principales (${totalEnLista} en estas zonas). Haz clic en una zona para localizarla en el mapa.`;
                                    }
                                    return `${totalPeriodo} evento(s) ${label} en ${list.length} zona(s). Haz clic en una zona para localizarla en el mapa.`;
                                })()}
                            </p>
                        </div>
                        <div className="flex-1 overflow-y-auto p-4">
                            <div className="space-y-3">
                                {getIncidentsByCategory(expandedCategory).map((incident: { id?: string; lat?: number; lng?: number; severity_counts?: Record<string, number>;[key: string]: unknown }, index: number) => (
                                    <div
                                        key={`incident-${index}`}
                                        className="border border-slate-200 rounded-xl p-4 cursor-pointer hover:shadow-md transition-all"
                                        style={{ backgroundColor: '#ffffff' }}
                                        onMouseEnter={(e) => e.currentTarget.style.backgroundColor = '#bfdbfe'}
                                        onMouseLeave={(e) => e.currentTarget.style.backgroundColor = '#ffffff'}
                                        onClick={() => handleIncidentClick(incident)}
                                    >
                                        <div className="flex items-start gap-3">
                                            <div className={`text-2xl font-bold ${expandedCategory === 'grave' ? 'text-red-600' :
                                                expandedCategory === 'moderada' ? 'text-orange-600' :
                                                    'text-yellow-600'
                                                }`}>
                                                {index + 1}
                                            </div>
                                            <div className="flex-1">
                                                <div className="font-semibold text-slate-800 mb-1">
                                                    <LocationDisplay
                                                        lat={incident.lat}
                                                        lng={incident.lng}
                                                        fallbackText={String((incident as { location?: unknown }).location ?? 'Ubicación desconocida')}
                                                    />
                                                </div>
                                                <div className="text-sm text-slate-600 space-y-1">
                                                    <div className="flex justify-between">
                                                        <span>Eventos {expandedCategory === 'grave' ? 'graves' : expandedCategory === 'moderada' ? 'moderados' : 'leves'}:</span>
                                                        <span className="font-bold">
                                                            {((incident as { severity_counts?: Record<string, number> }).severity_counts?.[expandedCategory === 'grave' ? 'grave' : expandedCategory === 'moderada' ? 'moderada' : 'leve']) ?? 0} en esta zona
                                                        </span>
                                                    </div>
                                                    <div className="flex justify-between">
                                                        <span>Total eventos en zona:</span>
                                                        <span className="font-bold">{Number((incident as { frequency?: unknown }).frequency ?? 0)} eventos</span>
                                                    </div>
                                                    <div className="flex justify-between">
                                                        <span>Coordenadas:</span>
                                                        <span className="text-xs font-mono">
                                                            {(() => {
                                                                const formatCoord = (coord: number | string | null | undefined): string => {
                                                                    if (coord == null || isNaN(Number(coord))) return 'N/A';
                                                                    return Number(coord).toFixed(6);
                                                                };
                                                                return `${formatCoord(incident.lat)}, ${formatCoord(incident.lng)}`;
                                                            })()}
                                                        </span>
                                                    </div>
                                                    {incident.rotativo_on !== undefined && (
                                                        <div className="flex justify-between">
                                                            <span>Rotativo:</span>
                                                            <span className="font-bold">
                                                                {incident.rotativo_on ? '✅ ON' : '❌ OFF'}
                                                            </span>
                                                        </div>
                                                    )}
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* Modal de detalles de eventos (cluster completo) */}
            {selectedCluster && (
                <EventDetailsErrorBoundary>
                    <EventDetailsModal
                        open={showEventDetails}
                        onClose={handleCloseEventDetails}
                        events={(selectedCluster.events || []) as React.ComponentProps<typeof EventDetailsModal>['events']}
                        location={selectedCluster.location || (() => {
                            const formatCoord = (coord: number | string | null | undefined): string => {
                                if (coord == null || isNaN(Number(coord))) return 'N/A';
                                return Number(coord).toFixed(4);
                            };
                            return `${formatCoord(selectedCluster.lat)}, ${formatCoord(selectedCluster.lng)}`;
                        })()}
                        coordinates={{
                            lat: selectedCluster.lat != null && !isNaN(Number(selectedCluster.lat)) ? Number(selectedCluster.lat) : 0,
                            lng: selectedCluster.lng != null && !isNaN(Number(selectedCluster.lng)) ? Number(selectedCluster.lng) : 0
                        }}
                    />
                </EventDetailsErrorBoundary>
            )}

            {/* ✅ CORRECCIÓN: Modal de detalle individual del evento */}
            {selectedIndividualEvent && (
                <EventDetailsErrorBoundary>
                    <StabilityEventDetailModal
                        open={showIndividualEventDetail}
                        onClose={handleCloseIndividualEventDetail}
                        event={selectedIndividualEvent as React.ComponentProps<typeof StabilityEventDetailModal>['event']}
                    />
                </EventDetailsErrorBoundary>
            )}
        </div>
    );
};

export default BlackSpotsTab;

