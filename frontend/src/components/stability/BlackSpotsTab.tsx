import {
    MapIcon
} from '@heroicons/react/24/outline';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
    CircleMarker,
    Tooltip as LeafletTooltip,
    MapContainer,
    Popup,
    TileLayer
} from 'react-leaflet';
import MarkerClusterGroup from 'react-leaflet-cluster';
import { FixedSizeList } from 'react-window';
import { MAP_CONFIG } from '../../config/api';
import { useAuth } from '../../contexts/AuthContext';
import { usePDFExportContext } from '../../contexts/PDFExportContext';
import { usePDFExportOptions } from '../../contexts/PDFExportOptionsContext';
import { useDebouncedValue } from '../../hooks/useDebouncedValue';
import { useGlobalFilters } from '../../hooks/useGlobalFilters';
import { usePDFExport } from '../../hooks/usePDFExport';
import { useBlackSpotsData } from '../../hooks/useUnifiedDataLoader';
import { EnhancedKPIData, EnhancedTabExportData, EnhancedTableData } from '../../services/enhancedPDFExportService';
import { formatSelectedVehicleLabel } from '../kpi/utils/kpiAnalysis';
import { getSeverityColor } from '../../utils/formatters';
import { logger } from '../../utils/logger';
import { getVehicleParkCenter } from '../../utils/mapHelpers';
import ClusterPopup from '../ClusterPopup';
import EventDetailsErrorBoundary from '../EventDetailsErrorBoundary';
import EventDetailsModal from '../EventDetailsModal';
import SelectedFiltersBar from '../filters/SelectedFiltersBar';
import LocationDisplay from '../LocationDisplay';
import { MapControls } from '../maps/MapControls';
import { MapUpdater } from '../maps/MapUpdater';
import StabilityEventDetailModal from '../StabilityEventDetailModal';
import StabilityEventPopup from '../StabilityEventPopup';
import TabExportButton from '../export/TabExportButton';

interface BlackSpotsTabProps {
    onDataLoaded?: (data: { clusters: any[]; ranking: any[] }) => void; // Callback para compartir datos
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
    onDataLoaded
}) => {
    // ✅ P0 CRÍTICO: Usar useGlobalFilters() en lugar de recibir props
    const { user } = useAuth();
    const { filters, vehicles, filterVersion, updateTrigger } = useGlobalFilters();

    const vehicleFilterLabel = useMemo(
        () => formatSelectedVehicleLabel(filters.vehicles, vehicles),
        [filters.vehicles, vehicles]
    );

    const organizationId = user?.organizationId || '';
    const vehicleIds = filters.vehicles && filters.vehicles.length > 0 ? filters.vehicles : undefined;
    const startDate = filters.dateRange?.start;
    const endDate = filters.dateRange?.end;

    // Estados de filtros locales (específicos de Puntos Negros)
    const [severityFilter, setSeverityFilter] = useState<'all' | 'grave' | 'moderada' | 'leve'>('all');
    // ✅ CORRECCIÓN: Cambiar minFrequency por defecto a 1 para mostrar eventos individuales también
    const [minFrequency, setMinFrequency] = useState(1);
    const [rotativoFilter, setRotativoFilter] = useState<'all' | 'on' | 'off'>('all');
    const [clusterRadius, setClusterRadius] = useState(30); // default más amplio
    const [individualMode, setIndividualMode] = useState<boolean>(false); // modo eventos individuales (sin clustering)
    // ✅ NUEVO: Filtros de dirección y tipo de evento
    const [turnDirectionFilter, setTurnDirectionFilter] = useState<'all' | 'derecha' | 'izquierda' | 'frontal'>('all');
    const [eventTypeFilter, setEventTypeFilter] = useState<'all' | 'CURVA' | 'FRENADA' | 'ACELERACION' | 'VUELCO'>('all');

    // ✅ OPTIMIZACIÓN: Debounce para evitar llamadas excesivas a la API (300ms)
    const debouncedMinFrequency = useDebouncedValue(minFrequency, 300);
    const debouncedClusterRadius = useDebouncedValue(clusterRadius, 300);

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
    const clustersRef = useRef<any[]>([]);
    const [expandedClusterId, setExpandedClusterId] = useState<string | null>(null);
    const [isFullscreen, setIsFullscreen] = useState(false);

    // Estados para modal de detalles
    const [selectedCluster, setSelectedCluster] = useState<any | null>(null);
    const [showEventDetails, setShowEventDetails] = useState(false);
    const [selectedEvent, setSelectedEvent] = useState<any | null>(null);
    // ✅ CORRECCIÓN: Estado para modal de detalle individual
    const [selectedIndividualEvent, setSelectedIndividualEvent] = useState<any | null>(null);
    const [showIndividualEventDetail, setShowIndividualEventDetail] = useState(false);

    // Estados para desglose de incidencias
    const [expandedCategory, setExpandedCategory] = useState<'grave' | 'moderada' | 'leve' | null>(null);
    const [showIncidentsModal, setShowIncidentsModal] = useState(false);

    // Hook para exportación PDF
    const { exportEnhancedTabToPDF, isExporting, captureElementEnhanced } = usePDFExport();
    const { registerExportFunction, unregisterExportFunction, setIsExporting } = usePDFExportContext();
    const { options: exportOptions } = usePDFExportOptions();

    // ✅ OPTIMIZACIÓN: Usar valores debounceados para evitar llamadas API excesivas
    const filtersState = useMemo<FiltersSnapshot>(() => ({
        severity: severityFilter,
        minFrequency: debouncedMinFrequency,
        rotativo: rotativoFilter,
        clusterRadius: debouncedClusterRadius,
        individualMode,
        // ✅ NUEVO
        turnDirection: turnDirectionFilter,
        eventType: eventTypeFilter
    }), [severityFilter, debouncedMinFrequency, rotativoFilter, debouncedClusterRadius, individualMode, turnDirectionFilter, eventTypeFilter]);

    // Usar hook unificado para cargar datos
    const {
        clusters: clustersData,
        ranking: rankingData,
        statistics: rankingStatistics,
        apiTotals,
        isLoading: loading,
        error: queryError,
        eventsWithoutCoords, // ✅ MEJORA: Eventos sin coordenadas
        totalEventsIncludingNoCoords // ✅ MEJORA: Total incluyendo eventos sin coordenadas
    } = useBlackSpotsData({
        enabled: !!user?.organizationId,
        additionalParams: {
            severity: filtersState.severity,
            minFrequency: filtersState.minFrequency.toString(),
            rotativoOn: filtersState.rotativo,
            clusterRadius: filtersState.clusterRadius.toString(),
            mode: filtersState.individualMode ? 'single' : 'cluster',
            // ✅ NUEVO: Filtros de dirección y tipo
            turnDirection: filtersState.turnDirection,
            eventType: filtersState.eventType
        }
    });

    // Extraer datos del hook
    const clusters = clustersData || [];
    const ranking = rankingData || [];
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


    // Manejar click en ranking
    const handleRankingClick = (location: any) => {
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
    const handleShowEventDetails = useCallback((cluster: any) => {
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
    const handleClusterClick = useCallback((cluster: any) => {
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
    const handleClusterPopupOpen = useCallback((cluster: any) => {
        const clusterId = cluster.id || `cluster-${cluster.lat}-${cluster.lng}`;
        setExpandedClusterId(clusterId);
        logger.info('Popup de cluster abierto, expandiendo', { clusterId });
    }, []);

    // Manejar click en evento individual - solo abrir popup del mapa, NO el modal
    const handleEventClick = useCallback((event: any, e?: L.LeafletMouseEvent) => {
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
    const handleIncidentClick = (incident: any) => {
        if (incident.lat && incident.lng) {
            setMapCenter([incident.lat, incident.lng]);
            setMapZoom(16);
            handleCloseIncidentsModal();
        }
    };

    // Filtrar incidencias por categoría - ✅ CORRECCIÓN: Usar ranking si está disponible, sino clusters
    const getIncidentsByCategory = (category: 'grave' | 'moderada' | 'leve') => {
        // Si hay ranking, usarlo como fuente principal (más preciso)
        if (ranking && ranking.length > 0) {
            return ranking.filter(spot => {
                // Verificar si tiene eventos de la categoría específica
                if (category === 'grave') return (spot.grave || 0) > 0;
                if (category === 'moderada') return (spot.moderada || 0) > 0;
                if (category === 'leve') return (spot.leve || 0) > 0;
                return false;
            }).map(spot => ({
                id: `ranking-${spot.rank}`,
                lat: spot.lat,
                lng: spot.lng,
                location: spot.location,
                frequency: spot.totalEvents || 0,
                dominantSeverity: spot.dominantSeverity || category,
                severity_counts: {
                    grave: spot.grave || 0,
                    moderada: spot.moderada || 0,
                    leve: spot.leve || 0
                }
            }));
        }
        // Fallback a clusters
        return clusters.filter(c => c.dominantSeverity === category);
    };

    // Exportar reporte detallado a PDF
    const handleExportPDF = useCallback(async () => {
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

            // ✅ CORRECCIÓN P1: Usar estadísticas del backend directamente (evitar cálculos redundantes)
            const totalEventsRaw = rankingStatisticsFromHook?.totalEvents ?? ranking.reduce((sum, spot) => sum + (spot.totalEvents || 0), 0);
            // ✅ CORRECCIÓN: Asegurar que totalEvents sea un número válido (no null, undefined, o NaN)
            const totalEvents = (typeof totalEventsRaw === 'number' && !isNaN(totalEventsRaw)) ? totalEventsRaw : 0;
            const graveSpots = ranking.filter(spot => spot.grave > 0).length;

            // ✅ LOG adicional para debug
            logger.info('Datos calculados para PDF', {
                totalEvents,
                graveSpots,
                rankingLength: ranking.length,
                firstSpot: ranking[0]
            });

            const kpis: EnhancedKPIData[] = [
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
            ];

            // Incluir todos los puntos negros si se solicita explícitamente, sino top 50
            const spotsToInclude = exportOptions?.includeAllEvents === true
                ? ranking
                : ranking.slice(0, 50);

            const blackSpotsDetails = spotsToInclude.map(spot => {
                // ✅ CORRECCIÓN: Validar coordenadas antes de usar toFixed
                const formatCoordinate = (coord: any): string => {
                    if (coord == null || isNaN(coord)) return 'N/A';
                    return Number(coord).toFixed(4);
                };
                return {
                    rank: spot.rank,
                    location: spot.location || `${formatCoordinate(spot.lat)}, ${formatCoordinate(spot.lng)}`,
                    totalEvents: spot.totalEvents,
                    grave: spot.grave || 0,
                    moderada: spot.moderada || 0,
                    leve: spot.leve || 0,
                    frequency: spot.totalEvents,
                    dominantSeverity: spot.dominantSeverity || 'leve',
                    coordinates: { lat: spot.lat, lng: spot.lng }
                };
            });

            // ✅ NUEVO: Crear tablas detalladas si se solicitan
            const tables: EnhancedTableData[] = [];
            if ((exportOptions?.includeTables || exportOptions?.includeEvents) && blackSpotsDetails.length > 0) {
                // Agrupar puntos negros por severidad dominante
                const graveSpots = blackSpotsDetails.filter(spot => spot.dominantSeverity === 'grave');
                const moderadaSpots = blackSpotsDetails.filter(spot => spot.dominantSeverity === 'moderada');
                const leveSpots = blackSpotsDetails.filter(spot => spot.dominantSeverity === 'leve');

                // Tabla de puntos negros GRAVES
                if (graveSpots.length > 0) {
                    tables.push({
                        title: 'Puntos Negros - Severidad GRAVE',
                        subtitle: `${graveSpots.length} zona(s) crítica(s) con eventos graves`,
                        headers: ['Rank', 'Ubicación', 'Total Eventos', 'Graves', 'Moderadas', 'Leves', 'Frecuencia'],
                        rows: graveSpots.map(spot => [
                            spot.rank,
                            spot.location || 'N/A',
                            spot.totalEvents,
                            spot.grave,
                            spot.moderada,
                            spot.leve,
                            spot.frequency
                        ]),
                        columnWidths: [15, 60, 20, 20, 20, 20, 20]
                    });
                }

                // Tabla de puntos negros MODERADAS
                if (moderadaSpots.length > 0) {
                    tables.push({
                        title: 'Puntos Negros - Severidad MODERADA',
                        subtitle: `${moderadaSpots.length} zona(s) crítica(s) con eventos moderados`,
                        headers: ['Rank', 'Ubicación', 'Total Eventos', 'Graves', 'Moderadas', 'Leves', 'Frecuencia'],
                        rows: moderadaSpots.map(spot => [
                            spot.rank,
                            spot.location || 'N/A',
                            spot.totalEvents,
                            spot.grave,
                            spot.moderada,
                            spot.leve,
                            spot.frequency
                        ]),
                        columnWidths: [15, 60, 20, 20, 20, 20, 20]
                    });
                }

                // Tabla de puntos negros LEVES
                if (leveSpots.length > 0) {
                    tables.push({
                        title: 'Puntos Negros - Severidad LEVE',
                        subtitle: `${leveSpots.length} zona(s) crítica(s) con eventos leves`,
                        headers: ['Rank', 'Ubicación', 'Total Eventos', 'Graves', 'Moderadas', 'Leves', 'Frecuencia'],
                        rows: leveSpots.map(spot => [
                            spot.rank,
                            spot.location || 'N/A',
                            spot.totalEvents,
                            spot.grave,
                            spot.moderada,
                            spot.leve,
                            spot.frequency
                        ]),
                        columnWidths: [15, 60, 20, 20, 20, 20, 20]
                    });
                }
            }

            // ✅ NUEVO: Generar gráficas si se solicitan
            const charts: any[] = [];
            if (exportOptions?.includeCharts && ranking.length > 0) {
                try {
                    // Gráfica de distribución por severidad
                    const graveCount = ranking.reduce((sum, spot) => sum + (spot.grave || 0), 0);
                    const moderadaCount = ranking.reduce((sum, spot) => sum + (spot.moderada || 0), 0);
                    const leveCount = ranking.reduce((sum, spot) => sum + (spot.leve || 0), 0);

                    if (graveCount > 0 || moderadaCount > 0 || leveCount > 0) {
                        // Generar gráfica de pastel usando QuickChart.io
                        const chartUrl = `https://quickchart.io/chart?c=${encodeURIComponent(JSON.stringify({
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
                                    fontSize: 16
                                },
                                legend: {
                                    position: 'bottom'
                                }
                            }
                        }))}`;

                        // ✅ CORRECCIÓN: Convertir URL de QuickChart a base64
                        try {
                            const response = await fetch(chartUrl);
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
                                image: base64Image
                            });
                        } catch (fetchError) {
                            logger.warn('Error convirtiendo gráfica de pastel a base64', { fetchError });
                        }
                    }

                    // Gráfica de top 10 puntos negros por frecuencia
                    if (ranking.length > 0) {
                        const top10 = ranking.slice(0, 10);
                        const chartUrl = `https://quickchart.io/chart?c=${encodeURIComponent(JSON.stringify({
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
                                    fontSize: 16
                                },
                                scales: {
                                    yAxes: [{
                                        ticks: {
                                            beginAtZero: true
                                        }
                                    }]
                                }
                            }
                        }))}`;

                        // ✅ CORRECCIÓN: Convertir URL de QuickChart a base64
                        try {
                            const response = await fetch(chartUrl);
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
                                image: base64Image
                            });
                        } catch (fetchError) {
                            logger.warn('Error convirtiendo gráfica de barras a base64', { fetchError });
                        }
                    }
                } catch (error) {
                    logger.warn('Error generando gráficas para PDF de puntos negros', { error });
                }
            }

            // Capturar mapa si se solicita
            let mapImage: string | null = null;
            if (exportOptions?.includeMaps) {
                try {
                    // ✅ CORRECCIÓN: Centrar el mapa en todos los puntos negros antes de capturar
                    if (mapRef.current && ranking.length > 0) {
                        const validSpots = ranking.filter((spot: any) =>
                            spot.lat && spot.lng &&
                            !isNaN(spot.lat) && !isNaN(spot.lng) &&
                            spot.lat >= 36 && spot.lat <= 44 &&
                            spot.lng >= -10 && spot.lng <= 5
                        );

                        if (validSpots.length > 0) {
                            // Calcular bounds que incluyan todos los puntos negros
                            const bounds = L.latLngBounds(
                                validSpots.map((spot: any) => [spot.lat, spot.lng] as [number, number])
                            );

                            // Expandir bounds para que no estén demasiado ajustados
                            const expandedBounds = bounds.pad(0.15); // 15% de padding

                            if (bounds.isValid()) {
                                logger.info('Ajustando mapa para captura PDF', {
                                    spotsCount: validSpots.length,
                                    bounds: {
                                        north: bounds.getNorth(),
                                        south: bounds.getSouth(),
                                        east: bounds.getEast(),
                                        west: bounds.getWest()
                                    }
                                });

                                // Ajustar vista del mapa para incluir todos los puntos negros
                                mapRef.current.fitBounds(expandedBounds, {
                                    padding: [50, 50],
                                    maxZoom: 15,
                                    animate: false // Sin animación para captura más rápida
                                });

                                // Esperar a que el mapa se ajuste completamente
                                await new Promise(resolve => setTimeout(resolve, 1500));
                            }
                        }
                    }

                    const mapElement = document.querySelector('.leaflet-container');
                    if (mapElement) {
                        logger.info('Capturando mapa de puntos negros...');
                        const html2canvas = (await import('html2canvas')).default;
                        await new Promise(resolve => setTimeout(resolve, 1000)); // Esperar renderizado completo
                        const canvas = await html2canvas(mapElement as HTMLElement, {
                            scale: 2,
                            useCORS: true,
                            allowTaint: true,
                            backgroundColor: '#ffffff',
                            logging: false
                        });
                        mapImage = canvas.toDataURL('image/png');
                        logger.info('Mapa de puntos negros capturado exitosamente');
                    } else {
                        logger.warn('No se encontró elemento de mapa para capturar');
                    }
                } catch (error: any) {
                    logger.error('Error capturando mapa para PDF de puntos negros', {
                        error: error?.message || String(error),
                        stack: error?.stack
                    });
                }
            }

            /**
             * Calcula el centro del mapa dinámicamente basado en los puntos negros
             * Prioridad: 1) Centro de puntos negros, 2) Parque del vehículo, 3) Madrid centro
             */
            const calculateMapCenterFromHotspots = (): [number, number] => {
                // 1. Si hay puntos negros, calcular centro basado en ellos
                if (ranking.length > 0) {
                    const validSpots = ranking.filter((spot: any) => spot.lat && spot.lng && !isNaN(spot.lat) && !isNaN(spot.lng));
                    if (validSpots.length > 0) {
                        const avgLat = validSpots.reduce((sum: number, spot: any) => sum + spot.lat, 0) / validSpots.length;
                        const avgLng = validSpots.reduce((sum: number, spot: any) => sum + spot.lng, 0) / validSpots.length;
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
                mapData: mapImage ? {
                    type: 'hotspots' as const,
                    center: calculateMapCenterFromHotspots(),
                    zoom: ranking.length > 0 ? 13 : 12, // ✅ Zoom más cercano si hay puntos negros
                    points: totalEvents,
                    image: mapImage
                } : undefined,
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
                exportOptions: exportOptions || {
                    includeKPIs: true,
                    includeCharts: true,
                    includeMaps: true,
                    includeEvents: true,
                    includeTables: true,
                    includeAllEvents: true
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
        } catch (error: any) {
            const errorMessage = error?.message || String(error);
            logger.error('Error exportando PDF de puntos negros', {
                error: errorMessage,
                stack: error?.stack,
                rankingLength: ranking?.length,
                hasExportEnhancedTabToPDF: !!exportEnhancedTabToPDF
            });
            alert(`Error al exportar PDF: ${errorMessage}\n\nPor favor, revisa la consola para más detalles.`);
        }
    }, [ranking, exportEnhancedTabToPDF, exportOptions, captureElementEnhanced]);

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

    // Estadísticas - ✅ CORRECCIÓN P1: Usar estadísticas del backend directamente (evitar cálculos redundantes)
    const stats = useMemo(() => {
        // ✅ CORRECCIÓN P1: Usar estadísticas del backend si están disponibles (evitar cálculos redundantes)
        if (rankingStatisticsFromHook) {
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

        // ✅ Fallback: Calcular desde ranking si no hay estadísticas del backend
        if (ranking && ranking.length > 0) {
            const totalClusters = ranking.length;
            const totalEvents = ranking.reduce((sum, spot) => sum + (spot.totalEvents || 0), 0);
            const graveCount = ranking.reduce((sum, spot) => sum + (spot.grave || 0), 0);
            const moderadaCount = ranking.reduce((sum, spot) => sum + (spot.moderada || 0), 0);
            const leveCount = ranking.reduce((sum, spot) => sum + (spot.leve || 0), 0);

            return {
                totalClusters,
                totalEvents,
                graveCount,
                moderadaCount,
                leveCount
            };
        }

        // ✅ CORRECCIÓN CRÍTICA: Fallback a clusters - contar eventos totales, no solo clusters por severidad
        const totalClusters = apiTotalsFromHook?.totalClusters ?? clusters.length;

        // ✅ Contar eventos totales desde clusters (sumar frequency, no solo contar clusters)
        const totalEvents = apiTotalsFromHook?.totalEvents ?? clusters.reduce((sum, c) => sum + (c.frequency || c.totalEvents || 0), 0);

        // ✅ Contar eventos por severidad desde severity_counts de cada cluster (sumar, no solo contar clusters)
        let graveCount = 0;
        let moderadaCount = 0;
        let leveCount = 0;

        clusters.forEach(cluster => {
            const counts = cluster.severity_counts || {};
            graveCount += counts.grave || 0;
            moderadaCount += counts.moderada || 0;
            leveCount += counts.leve || 0;
        });

        logger.debug('📊 Estadísticas calculadas desde clusters', {
            totalClusters,
            totalEvents,
            graveCount,
            moderadaCount,
            leveCount,
            clustersSample: clusters.slice(0, 3).map(c => ({
                id: c.id,
                frequency: c.frequency,
                dominantSeverity: c.dominantSeverity,
                severity_counts: c.severity_counts
            }))
        });

        // ✅ Si los conteos no suman el total, ajustar proporcionalmente
        const currentSum = graveCount + moderadaCount + leveCount;
        if (currentSum !== totalEvents && totalEvents > 0 && currentSum > 0) {
            // Mantener proporciones pero escalar al total
            const graveRatio = graveCount / currentSum;
            const moderadaRatio = moderadaCount / currentSum;

            graveCount = Math.round(totalEvents * graveRatio);
            moderadaCount = Math.round(totalEvents * moderadaRatio);
            leveCount = totalEvents - graveCount - moderadaCount;
        } else if (currentSum === 0 && totalEvents > 0) {
            // Si no hay conteos, asumir todos leves
            leveCount = totalEvents;
        }

        return {
            totalClusters,
            totalEvents,
            graveCount,
            moderadaCount,
            leveCount
        };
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
        const filteredClusters = clusters.filter(cluster => cluster.lat && cluster.lng);

        if (filteredClusters.length > 0 && filteredClusters[0].events) {
            const firstClusterEvents = Array.isArray(filteredClusters[0].events)
                ? filteredClusters[0].events
                : (typeof filteredClusters[0].events === 'string'
                    ? JSON.parse(filteredClusters[0].events)
                    : []);
            logger.debug('🔵 Primer cluster tiene', firstClusterEvents.length, 'eventos', {
                firstEvent: firstClusterEvents[0],
                hasLatLng: firstClusterEvents[0]?.lat && (firstClusterEvents[0]?.lng || firstClusterEvents[0]?.lon)
            });
        }

        const allMarkers = filteredClusters.flatMap((cluster, clusterIndex) => {
            // Parsear eventos si vienen como string JSON
            let clusterEvents: any[] = [];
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

            // ✅ VALIDACIÓN: Solo renderizar si las coordenadas son válidas (dentro de España)
            const isValidCoordinate = (lat: number, lng: number): boolean => {
                return lat && lng &&
                    !isNaN(lat) && !isNaN(lng) &&
                    lat >= 36 && lat <= 44 &&
                    lng >= -10 && lng <= 5 &&
                    lat !== 0 && lng !== 0;
            };

            // Si no hay eventos individuales, crear un marcador para el cluster
            if (clusterEvents.length === 0) {
                // Validar coordenadas antes de renderizar
                if (!isValidCoordinate(cluster.lat, cluster.lng)) {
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
                        center={[cluster.lat, cluster.lng]}
                        radius={Math.max(8, Math.min(cluster.frequency * 2, 30))}
                        pathOptions={{
                            color: getSeverityColorSafe(cluster.dominantSeverity),
                            fillColor: getSeverityColorSafe(cluster.dominantSeverity),
                            fillOpacity: 0.7,
                            weight: 2
                        }}
                        eventHandlers={{
                            click: (e) => {
                                handleClusterClick(cluster);
                            }
                        }}
                    >
                        <Popup maxWidth={400} className="custom-popup" autoPan={true}>
                            <ClusterPopup
                                cluster={cluster}
                                onShowDetails={handleShowEventDetails}
                            />
                        </Popup>
                        <LeafletTooltip>
                            {cluster.location} - {cluster.frequency} eventos
                        </LeafletTooltip>
                    </CircleMarker>
                )];
            }

            // Crear un marcador para cada evento individual (igual que velocidad)
            // ✅ VALIDACIÓN: Filtrar eventos con coordenadas válidas (dentro de España)
            return clusterEvents
                .filter((event: any) => {
                    const lat = event.lat || cluster.lat;
                    const lng = event.lng || event.lon || cluster.lng;
                    return isValidCoordinate(lat, lng);
                })
                .map((event: any, eventIndex: number) => {
                    const eventLng = event.lng || event.lon || cluster.lng;
                    const eventLat = event.lat || cluster.lat;
                    return (
                        <CircleMarker
                            key={`event-${clusterIndex}-${eventIndex}-${event.id || eventIndex}`}
                            center={[eventLat, eventLng]}
                            radius={8}
                            pathOptions={{
                                color: getSeverityColorSafe(event.severity || cluster.dominantSeverity),
                                fillColor: getSeverityColorSafe(event.severity || cluster.dominantSeverity),
                                fillOpacity: 0.7,
                                weight: 2
                            }}
                            eventHandlers={{
                                click: (e) => {
                                    const marker = e.target as any;
                                    if (marker && typeof marker.openPopup === 'function') {
                                        marker.openPopup();
                                    }
                                    handleEventClick({ ...event, cluster }, e);
                                }
                            }}
                        >
                            <Popup maxWidth={320} autoPan={true}>
                                {/* ✅ CORRECCIÓN: Usar StabilityEventPopup con formato igual a velocidad */}
                                <StabilityEventPopup event={event} />
                                {/* ✅ Botones de acción debajo del popup */}
                                {cluster.events && cluster.events.length > 1 && (
                                    <div style={{ padding: '8px', borderTop: '1px solid #eee', background: '#f8fafc' }}>
                                        {/* ✅ Botón para ver todos los eventos del cluster */}
                                        <button
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                e.preventDefault();
                                                handleShowEventDetails(cluster);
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
                                            Ver todos los eventos del cluster ({cluster.events.length})
                                        </button>
                                    </div>
                                )}
                            </Popup>
                            <LeafletTooltip>
                                {event.vehicleName || 'Evento'} - {event.severity || cluster.dominantSeverity}
                            </LeafletTooltip>
                        </CircleMarker>
                    );
                });
        });

        return allMarkers;
    }, [clusters, getSeverityColor, handleClusterClick, handleShowEventDetails, handleEventClick]);


    if (loading) {
        return (
            <div className="flex items-center justify-center p-8">
                <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-blue-500"></div>
                <span className="ml-2 text-sm text-slate-600">Cargando análisis de puntos negros...</span>
            </div>
        );
    }

    if (error) {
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

    return (
        <div style={{ padding: '24px 0', backgroundColor: '#ffffff' }}>
            {/* Filtros - Unificados */}
            <div className="rounded-xl shadow-sm border border-blue-300 p-2" style={{ margin: '4px 24px 0 24px', backgroundColor: '#ffffff' }}>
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
                                    className={`px-2 py-1 rounded-lg text-xs font-medium transition-colors flex-1 ${severityFilter === filter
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
                                    className={`px-2 py-1 rounded-lg text-xs font-medium transition-colors flex-1 ${rotativoFilter === filter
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
                                    className={`px-2 py-1 rounded-lg text-xs font-medium transition-colors flex-1 ${turnDirectionFilter === filter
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
                                    className={`px-2 py-1 rounded-lg text-xs font-medium transition-colors flex-1 ${eventTypeFilter === filter
                                        ? 'bg-blue-600 text-white'
                                        : 'bg-white text-slate-700 border border-slate-300'
                                        }`}
                                >
                                    {filter === 'all' ? 'Todas' : filter.charAt(0) + filter.slice(1).toLowerCase()}
                                </button>
                            ))}
                        </div>
                    </div>

                    {/* Frecuencia mínima */}
                    <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                            Frecuencia Mínima: {minFrequency}
                        </label>
                        <input
                            type="range"
                            min="1"
                            max="20"
                            value={minFrequency}
                            onChange={(e) => setMinFrequency(parseInt(e.target.value))}
                            className="w-full h-1.5"
                            style={{ accentColor: '#3b82f6' }}
                        />
                    </div>

                    {/* Radio de cluster */}
                    <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                            Radio de Agrupación: {clusterRadius}m
                        </label>
                        <input
                            type="range"
                            min="10"
                            max="50"
                            step="5"
                            value={clusterRadius}
                            onChange={(e) => setClusterRadius(parseInt(e.target.value))}
                            className="w-full h-1.5"
                            style={{ accentColor: '#3b82f6' }}
                        />
                    </div>

                    {/* Modo eventos individuales */}
                    <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                            Modo
                        </label>
                        <div className="flex items-center gap-1.5">
                            <button
                                onClick={() => setIndividualMode(false)}
                                className={`px-2 py-1 rounded-lg text-xs font-medium transition-colors flex-1 ${!individualMode ? 'bg-blue-600 text-white' : 'bg-white text-slate-700 border border-slate-300'}`}
                            >
                                Agrupaciones
                            </button>
                            <button
                                onClick={() => setIndividualMode(true)}
                                className={`px-2 py-1 rounded-lg text-xs font-medium transition-colors flex-1 ${individualMode ? 'bg-blue-600 text-white' : 'bg-white text-slate-700 border border-slate-300'}`}
                            >
                                Eventos Individuales
                            </button>
                        </div>
                    </div>
                </div>
            </div>

            {/* Barra de vehículos y filtros seleccionados */}
            <div style={{ margin: '0 24px 16px 24px' }}>
                <SelectedFiltersBar />
            </div>

            {/* ✅ ELIMINADO: Botón de exportación duplicado - usar el botón PDF de GlobalFiltersBar */}

            {/* Mensaje si no hay datos - Unificado */}
            {!loading && clusters.length === 0 && (
                <div className="border border-blue-200 rounded-lg p-4" style={{ backgroundColor: '#ffffff', margin: '0 24px' }}>
                    <div className="flex items-center gap-2 text-blue-700">
                        <svg className="h-5 w-5 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                        </svg>
                        <p className="text-sm">
                            No se encontraron clusters. Elige un vehículo y un rango de fechas para ver datos.
                        </p>
                    </div>
                </div>
            )}


            {/* ✅ MEJORA: Alerta de eventos sin coordenadas */}
            {eventsWithoutCoords > 0 && (
                <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 mx-6 mb-4">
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
                </div>
            )}

            {/* Estadísticas - Unificadas */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4" style={{ margin: '0 24px' }}>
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

            {/* Grid de mapa y ranking */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4" style={{ margin: '0 24px' }}>
                {/* Mapa de calor con clustering */}
                <div className="lg:col-span-2">
                    <div className="rounded-lg shadow-md border border-slate-200 p-6" style={{ backgroundColor: '#ffffff' }}>
                        <div className="flex items-center gap-2 mb-4 border-b border-slate-200 pb-4" style={{ backgroundColor: '#1e3a8a', padding: '16px 24px', borderRadius: '8px 8px 0 0' }}>
                            <MapIcon className="h-5 w-5 text-white" />
                            <h3 className="text-base font-semibold text-white">
                                Mapa de Puntos Negros
                            </h3>
                        </div>

                        <div className="mb-2 flex gap-3 text-xs">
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
                            className={`${isFullscreen ? 'fixed inset-0 z-[9999]' : 'h-[500px]'} rounded-lg border border-slate-300 overflow-hidden`}
                            style={isFullscreen ? { height: '100vh', width: '100vw' } : { height: '500px' }}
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
                                <TileLayer
                                    url={`https://api.tomtom.com/map/1/tile/basic/main/{z}/{x}/{y}.png?key=${MAP_CONFIG.TOMTOM_KEY}`}
                                    attribution='&copy; <a href="https://www.tomtom.com/">TomTom</a>'
                                />

                                <MapUpdater center={mapCenter} zoom={mapZoom} />
                                <MapControls
                                    onFullscreen={handleFullscreen}
                                    isFullscreen={isFullscreen}
                                    onResetView={handleResetView}
                                />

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

                {/* Ranking de zonas críticas - CON VIRTUALIZACIÓN */}
                <div className="lg:col-span-1">
                    <div className="rounded-lg shadow-md border border-slate-200 p-6" style={{ backgroundColor: '#ffffff', display: 'flex', flexDirection: 'column', height: '100%' }}>
                        <h3 className="text-sm font-semibold text-white mb-4 border-b border-slate-200 pb-4" style={{ backgroundColor: '#1e3a8a', padding: '16px 24px', borderRadius: '8px 8px 0 0', marginBottom: '16px', flexShrink: 0 }}>
                            🏆 Ranking de Zonas Críticas
                        </h3>

                        {ranking.length === 0 ? (
                            <div className="text-center py-8 text-slate-500" style={{ backgroundColor: '#ffffff' }}>
                                <p className="font-semibold">No hay zonas críticas para mostrar</p>
                                {stats.totalEvents > 0 ? (
                                    <div className="text-sm mt-3 space-y-2">
                                        <p>
                                            Hay <strong>{stats.totalEvents} evento(s)</strong> pero no se formaron clusters con los filtros actuales.
                                        </p>
                                        <div className="bg-yellow-50 border border-yellow-200 rounded p-3 text-left">
                                            <p className="font-medium text-yellow-800 mb-2">Filtros activos:</p>
                                            <ul className="text-xs text-yellow-700 space-y-1">
                                                <li>• Frecuencia mínima: <strong>{minFrequency}</strong> (intenta reducir a 1)</li>
                                                <li>• Severidad: <strong>{severityFilter === 'all' ? 'Todas' : severityFilter}</strong></li>
                                                <li>• Rotativo: <strong>{rotativoFilter === 'all' ? 'Todos' : rotativoFilter === 'on' ? 'ON' : 'OFF'}</strong></li>
                                                <li>• Radio de clustering: <strong>{clusterRadius}m</strong> (intenta aumentar)</li>
                                            </ul>
                                        </div>
                                        <p className="text-xs mt-2 text-slate-600">
                                            💡 <strong>Sugerencia:</strong> Reduce la frecuencia mínima a 1 o aumenta el radio de clustering para ver más zonas.
                                        </p>
                                    </div>
                                ) : (
                                    <div className="text-sm mt-2">
                                        <p>Ajusta los filtros para ver más resultados</p>
                                        {(!startDate || !endDate) && (
                                            <p className="text-xs mt-1 text-amber-600">
                                                ⚠️ Selecciona un rango de fechas para ver datos
                                            </p>
                                        )}
                                    </div>
                                )}
                            </div>
                        ) : (
                            <div style={{ flex: '1 1 auto', backgroundColor: '#ffffff' }}>
                                <FixedSizeList
                                    height={500}
                                    itemCount={ranking.length}
                                    itemSize={120}
                                    width="100%"
                                    style={{ paddingRight: '8px' }}
                                >
                                    {({ index, style }) => {
                                        const zone = ranking[index];
                                        return (
                                            <div style={{ ...style, padding: '0 8px 12px 0' }}>
                                                <div
                                                    key={`zone-${zone.rank || index}`}
                                                    className="border border-slate-200 rounded-lg p-4 cursor-pointer hover:shadow-md transition-all"
                                                    style={{ backgroundColor: '#ffffff', height: '108px' }}
                                                    onMouseEnter={(e) => e.currentTarget.style.backgroundColor = '#bfdbfe'}
                                                    onMouseLeave={(e) => e.currentTarget.style.backgroundColor = '#ffffff'}
                                                    onClick={() => handleRankingClick(zone)}
                                                >
                                                    <div className="flex items-start gap-3">
                                                        <div className={`text-2xl font-bold ${zone.rank === 1 ? 'text-yellow-500' :
                                                            zone.rank === 2 ? 'text-slate-400' :
                                                                zone.rank === 3 ? 'text-amber-600' :
                                                                    'text-slate-600'
                                                            }`}>
                                                            {zone.rank}
                                                        </div>

                                                        <div className="flex-1">
                                                            <div className="font-semibold text-slate-800 mb-1 text-sm">
                                                                <LocationDisplay
                                                                    lat={zone.lat}
                                                                    lng={zone.lng}
                                                                    fallbackText={zone.location}
                                                                />
                                                            </div>

                                                            <div className="text-xs text-slate-600 space-y-1">
                                                                <div className="flex justify-between">
                                                                    <span>Total eventos:</span>
                                                                    <span className="font-bold">{zone.totalEvents}</span>
                                                                </div>

                                                                <div className="flex gap-2 mt-2">
                                                                    <span className="px-2 py-0.5 bg-red-100 text-red-700 rounded-lg text-xs font-medium">
                                                                        🔴 {zone.grave}
                                                                    </span>
                                                                    <span className="px-2 py-0.5 bg-orange-100 text-orange-700 rounded-lg text-xs font-medium">
                                                                        🟠 {zone.moderada}
                                                                    </span>
                                                                    <span className="px-2 py-0.5 bg-yellow-100 text-yellow-700 rounded-lg text-xs font-medium">
                                                                        🟡 {zone.leve}
                                                                    </span>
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
                <div className="fixed inset-0 bg-black bg-opacity-50 z-50 flex items-center justify-center p-4">
                    <div className="rounded-xl shadow-2xl max-w-4xl w-full max-h-[80vh] overflow-hidden flex flex-col" style={{ backgroundColor: '#ffffff' }}>
                        <div className="p-4 border-b border-slate-200">
                            <div className="flex items-center justify-between">
                                <h3 className="text-base font-bold text-slate-800">
                                    Incidencias {expandedCategory === 'grave' ? 'Graves' : expandedCategory === 'moderada' ? 'Moderadas' : 'Leves'}
                                </h3>
                                <button
                                    onClick={handleCloseIncidentsModal}
                                    className="text-slate-400 hover:text-slate-600 text-2xl font-bold"
                                >
                                    ×
                                </button>
                            </div>
                            <p className="text-sm text-slate-600 mt-2">
                                Haz clic en cualquier incidencia para localizarla en el mapa
                            </p>
                        </div>
                        <div className="flex-1 overflow-y-auto p-4">
                            <div className="space-y-3">
                                {getIncidentsByCategory(expandedCategory).map((incident, index) => (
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
                                                        fallbackText={incident.location || 'Ubicación desconocida'}
                                                    />
                                                </div>
                                                <div className="text-sm text-slate-600 space-y-1">
                                                    <div className="flex justify-between">
                                                        <span>Frecuencia:</span>
                                                        <span className="font-bold">{incident.frequency} eventos</span>
                                                    </div>
                                                    <div className="flex justify-between">
                                                        <span>Coordenadas:</span>
                                                        <span className="text-xs font-mono">
                                                            {(() => {
                                                                const formatCoord = (coord: any): string => {
                                                                    if (coord == null || isNaN(coord)) return 'N/A';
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
                        events={selectedCluster.events || []}
                        location={selectedCluster.location || (() => {
                            const formatCoord = (coord: any): string => {
                                if (coord == null || isNaN(coord)) return 'N/A';
                                return Number(coord).toFixed(4);
                            };
                            return `${formatCoord(selectedCluster.lat)}, ${formatCoord(selectedCluster.lng)}`;
                        })()}
                        coordinates={{ lat: selectedCluster.lat, lng: selectedCluster.lng }}
                    />
                </EventDetailsErrorBoundary>
            )}

            {/* ✅ CORRECCIÓN: Modal de detalle individual del evento */}
            {selectedIndividualEvent && (
                <EventDetailsErrorBoundary>
                    <StabilityEventDetailModal
                        open={showIndividualEventDetail}
                        onClose={handleCloseIndividualEventDetail}
                        event={selectedIndividualEvent}
                    />
                </EventDetailsErrorBoundary>
            )}
        </div>
    );
};

export default BlackSpotsTab;

