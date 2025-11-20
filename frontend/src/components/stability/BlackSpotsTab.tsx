import {
    DocumentArrowDownIcon,
    FunnelIcon,
    MapIcon,
    ArrowsPointingOutIcon,
    ArrowsPointingInIcon
} from '@heroicons/react/24/outline';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
    CircleMarker,
    Tooltip as LeafletTooltip,
    MapContainer,
    Popup,
    TileLayer,
    ZoomControl
} from 'react-leaflet';
import MarkerClusterGroup from 'react-leaflet-cluster';
import { Box, Card, CardContent, Grid, Typography } from '@mui/material';
import { useTheme } from '@mui/material/styles';
import { HOTSPOT_ENDPOINTS, MAP_CONFIG } from '../../config/api';
import { usePDFExportContext } from '../../contexts/PDFExportContext';
import { usePDFExportOptions } from '../../contexts/PDFExportOptionsContext';
import { usePDFExport } from '../../hooks/usePDFExport';
import { useGlobalFilters } from '../../hooks/useGlobalFilters';
import { useAuth } from '../../contexts/AuthContext';
import { apiService } from '../../services/api';
import { EnhancedKPIData, EnhancedTabExportData, EnhancedTableData } from '../../services/enhancedPDFExportService';
import { logger } from '../../utils/logger';
import { Bar } from 'react-chartjs-2';
import ClusterPopup from '../ClusterPopup';
import EventDetailsErrorBoundary from '../EventDetailsErrorBoundary';
import EventDetailsModal from '../EventDetailsModal';
import LocationDisplay from '../LocationDisplay';
import { MapUpdater } from '../maps/MapUpdater';
import { MapControls } from '../maps/MapControls';

interface BlackSpotsTabProps {
    onDataLoaded?: (data: { clusters: any[]; ranking: any[] }) => void; // Callback para compartir datos
}

type FiltersSnapshot = {
    severity: 'all' | 'grave' | 'moderada' | 'leve';
    minFrequency: number;
    rotativo: 'all' | 'on' | 'off';
    clusterRadius: number;
    individualMode: boolean;
};

function useDebouncedValue<T>(value: T, delay: number): T {
    const [debouncedValue, setDebouncedValue] = useState<T>(value);

    useEffect(() => {
        const handler = setTimeout(() => {
            setDebouncedValue(value);
        }, delay);

        return () => {
            clearTimeout(handler);
        };
    }, [value, delay]);

    return debouncedValue;
}

const BlackSpotsTab: React.FC<BlackSpotsTabProps> = ({
    onDataLoaded
}) => {
    // ✅ P0 CRÍTICO: Usar useGlobalFilters() en lugar de recibir props
    const { user } = useAuth();
    const { filters, vehicles, filterVersion, updateTrigger } = useGlobalFilters();
    
    const organizationId = user?.organizationId || '';
    const vehicleIds = filters.vehicles && filters.vehicles.length > 0 ? filters.vehicles : undefined;
    const startDate = filters.dateRange?.start;
    const endDate = filters.dateRange?.end;

    // Estados de filtros locales (específicos de Puntos Negros)
    const [severityFilter, setSeverityFilter] = useState<'all' | 'grave' | 'moderada' | 'leve'>('all');
    const [minFrequency, setMinFrequency] = useState(2);
    const [rotativoFilter, setRotativoFilter] = useState<'all' | 'on' | 'off'>('all');
    const [clusterRadius, setClusterRadius] = useState(30); // default más amplio
    const [individualMode, setIndividualMode] = useState<boolean>(false); // modo eventos individuales (sin clustering)

    // Estados de datos
    const [clusters, setClusters] = useState<any[]>([]);
    const [ranking, setRanking] = useState<any[]>([]);
    const [apiTotals, setApiTotals] = useState<{ totalEvents: number; totalClusters: number } | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    // Estados del mapa
    const [mapCenter, setMapCenter] = useState<[number, number]>([40.5149, -3.7578]);
    const [mapZoom, setMapZoom] = useState(12);
    const [initialCenter] = useState<[number, number]>([40.5149, -3.7578]);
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

    // Estados para desglose de incidencias
    const [expandedCategory, setExpandedCategory] = useState<'grave' | 'moderada' | 'leve' | null>(null);
    const [showIncidentsModal, setShowIncidentsModal] = useState(false);

    // Hook para exportación PDF
    const { exportEnhancedTabToPDF, isExporting, captureElementEnhanced } = usePDFExport();
    const { registerExportFunction, unregisterExportFunction, setIsExporting } = usePDFExportContext();
    const { options: exportOptions } = usePDFExportOptions();
    const theme = useTheme();

    const filtersState = useMemo<FiltersSnapshot>(() => ({
        severity: severityFilter,
        minFrequency,
        rotativo: rotativoFilter,
        clusterRadius,
        individualMode
    }), [severityFilter, minFrequency, rotativoFilter, clusterRadius, individualMode]);

    const debouncedFilters = useDebouncedValue<FiltersSnapshot>(filtersState, 400);

    // Cargar datos
    const loadData = useCallback(async (filtersSnapshot: FiltersSnapshot) => {
        try {
            setLoading(true);
            setError(null);

            // ✅ Asegurar que organizationId no esté vacío
            const validOrgId = organizationId || '';
            const {
                severity,
                minFrequency: minFrequencyFilter,
                rotativo,
                clusterRadius: radiusFilter,
                individualMode: isIndividualMode
            } = filtersSnapshot;

            logger.info('Cargando puntos negros', {
                organizationId: validOrgId,
                organizationIdOriginal: organizationId,
                vehicleIds,
                startDate,
                endDate,
                severityFilter: severity,
                minFrequency: minFrequencyFilter,
                rotativoFilter: rotativo,
                clusterRadius: radiusFilter,
                individualMode: isIndividualMode
            });

            const params = new URLSearchParams({
                organizationId: validOrgId,
                severity,
                minFrequency: minFrequencyFilter.toString(),
                rotativoOn: rotativo,
                clusterRadius: radiusFilter.toString()
            });
            params.append('mode', isIndividualMode ? 'single' : 'cluster');

            if (vehicleIds && vehicleIds.length > 0) {
                params.append('vehicleIds', vehicleIds.join(','));
            }
            if (startDate) params.append('startDate', startDate);
            if (endDate) params.append('endDate', endDate);

            logger.info(`URL completa: ${HOTSPOT_ENDPOINTS.CRITICAL_POINTS}?${params.toString()}`);

            const rankingParams = new URLSearchParams({
                organizationId,
                limit: '15',
                severity: severityFilter,
                rotativoOn: rotativoFilter
            });
            if (vehicleIds && vehicleIds.length > 0) {
                rankingParams.append('vehicleIds', vehicleIds.join(','));
            }
            if (startDate) rankingParams.append('startDate', startDate);
            if (endDate) rankingParams.append('endDate', endDate);

            logger.info(`URL ranking: ${HOTSPOT_ENDPOINTS.RANKING}?${rankingParams.toString()}`);

            const [clustersResponse, rankingResponse] = await Promise.all([
                apiService.get<{ clusters: any[]; total_events?: number; totalClusters?: number; totalEvents?: number }>(
                    `${HOTSPOT_ENDPOINTS.CRITICAL_POINTS}?${params.toString()}`
                ),
                apiService.get<{ ranking: any[]; total: number }>(
                    `${HOTSPOT_ENDPOINTS.RANKING}?${rankingParams.toString()}`
                )
            ]);

            let clustersList: any[] = [];

            if (clustersResponse.success && clustersResponse.data) {
                const root: any = clustersResponse as any;
                const dataAny: any = (root.data && root.data.data) ? root.data.data : clustersResponse.data;

                clustersList = Array.isArray(dataAny?.clusters) ? dataAny.clusters : [];
                setClusters(clustersList);
                clustersRef.current = clustersList;

                const te = typeof dataAny?.total_events === 'number'
                    ? dataAny.total_events
                    : (typeof dataAny?.totalEvents === 'number' ? dataAny.totalEvents : undefined);
                const tc = typeof dataAny?.totalClusters === 'number' ? dataAny.totalClusters : undefined;

                if (typeof te === 'number' || typeof tc === 'number') {
                    setApiTotals({
                        totalEvents: te ?? clustersList.reduce((sum: number, c: any) => sum + (c.frequency || 0), 0),
                        totalClusters: tc ?? clustersList.length
                    });
                } else {
                    setApiTotals(null);
                }
            } else {
                setClusters([]);
                clustersRef.current = [];
                setApiTotals(null);
            }

            let rankingData: any[] = [];
            logger.info('Respuesta ranking completa:', {
                success: rankingResponse.success,
                hasData: !!rankingResponse.data,
                dataType: typeof rankingResponse.data,
                dataKeys: rankingResponse.data ? Object.keys(rankingResponse.data) : [],
                rawData: rankingResponse.data
            });
            
            if (rankingResponse.success && rankingResponse.data) {
                const rootRank: any = rankingResponse as any;
                const dataRank: any = (rootRank.data && rootRank.data.data) ? rootRank.data.data : rankingResponse.data;
                
                logger.info('Parseando ranking:', {
                    hasRootData: !!rootRank.data,
                    hasDataRank: !!dataRank,
                    dataRankKeys: dataRank ? Object.keys(dataRank) : [],
                    hasRanking: !!dataRank?.ranking,
                    rankingType: typeof dataRank?.ranking,
                    isArray: Array.isArray(dataRank?.ranking),
                    rankingLength: Array.isArray(dataRank?.ranking) ? dataRank.ranking.length : 'N/A'
                });
                
                rankingData = Array.isArray(dataRank?.ranking) ? dataRank.ranking : [];
                
                logger.info(`Ranking cargado: ${rankingData.length} zonas`, {
                    firstZone: rankingData[0],
                    allZones: rankingData.slice(0, 3)
                });
            } else {
                logger.warn('No se pudo cargar ranking', {
                    success: rankingResponse.success,
                    hasData: !!rankingResponse.data,
                    error: rankingResponse.error,
                    fullResponse: rankingResponse
                });
            }
            setRanking(rankingData);

            // Compartir datos con el componente padre para exportación
            if (onDataLoaded) {
                onDataLoaded({
                    clusters: clustersList,
                    ranking: rankingData
                });
            }

            logger.info(`Puntos negros cargados: ${clustersList.length} clusters`);

            // ✅ Advertencia si no hay clusters
            const numClusters = clustersList.length;
            if (numClusters === 0) {
                logger.warn('⚠️ No se encontraron clusters de puntos negros', {
                    organizationId,
                    filters: { severityFilter: severity, minFrequency: minFrequencyFilter, rotativoFilter: rotativo }
                });
            }

        } catch (err) {
            logger.error('Error cargando puntos negros:', err);
            setError('Error al cargar datos de puntos negros');
        } finally {
            setLoading(false);
        }
        // ✅ P0 CRÍTICO: Actualizar dependencias para reaccionar a cambios en filtros globales
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [filterVersion, updateTrigger, organizationId, vehicleIds, startDate, endDate, onDataLoaded]);

    useEffect(() => {
        loadData(debouncedFilters);
        // ✅ P0 CRÍTICO: Reaccionar a cambios en filtros globales además de filtros locales
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [loadData, debouncedFilters, filterVersion, updateTrigger]);

    // Resetear cluster expandido cuando el zoom es muy bajo
    useEffect(() => {
        if (mapZoom < 13 && expandedClusterId) {
            setExpandedClusterId(null);
        }
    }, [mapZoom, expandedClusterId]);


    // Manejar click en ranking
    const handleRankingClick = (location: any) => {
        setMapCenter([location.lat, location.lng]);
        setMapZoom(15);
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

    // Manejar click en evento individual
    const handleEventClick = useCallback((event: any, e?: L.LeafletMouseEvent) => {
        if (e) {
            e.originalEvent.stopPropagation();
        }
        setSelectedEvent(event);
        // Si el evento tiene un cluster asociado, mostrar los detalles del cluster
        if (event.cluster) {
            setSelectedCluster(event.cluster);
            setShowEventDetails(true);
        } else {
            // Si no tiene cluster pero tiene datos, crear un cluster temporal para mostrar detalles
            setSelectedCluster({
                id: `event-${event.id || Date.now()}`,
                lat: event.lat,
                lng: event.lng,
                events: [event],
                frequency: 1,
                dominantSeverity: event.severity || 'leve'
            });
            setShowEventDetails(true);
        }
        logger.info('Evento clickeado', { eventId: event.id, lat: event.lat, lng: event.lng });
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

    // Manejar reset de vista
    const handleResetView = useCallback(() => {
        setMapCenter(initialCenter);
        setMapZoom(initialZoom);
        setExpandedClusterId(null);
    }, [initialCenter, initialZoom]);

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

    // Filtrar incidencias por categoría
    const getIncidentsByCategory = (category: 'grave' | 'moderada' | 'leve') => {
        return clusters.filter(c => c.dominantSeverity === category);
    };

    // Exportar reporte detallado a PDF
    const handleExportPDF = useCallback(async () => {
        try {
            
            const totalEvents = ranking.reduce((sum, spot) => sum + (spot.totalEvents || 0), 0);
            const graveSpots = ranking.filter(spot => spot.grave > 0).length;

            const kpis: EnhancedKPIData[] = [
                {
                    title: 'Zonas Criticas Identificadas',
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
                    value: ranking.length > 0 ? (totalEvents / ranking.length).toFixed(1) : 0,
                    category: 'info',
                    description: 'Promedio de eventos por zona critica. Indica la concentracion de incidencias en cada punto identificado.'
                }
            ];

            // Incluir todos los puntos negros si se solicita, sino top 50
            const spotsToInclude = exportOptions?.includeAllEvents 
                ? ranking 
                : ranking.slice(0, 50);
            
            const blackSpotsDetails = spotsToInclude.map(spot => ({
                rank: spot.rank,
                location: spot.location || `${spot.lat?.toFixed(4)}, ${spot.lng?.toFixed(4)}`,
                totalEvents: spot.totalEvents,
                grave: spot.grave || 0,
                moderada: spot.moderada || 0,
                leve: spot.leve || 0,
                frequency: spot.totalEvents,
                dominantSeverity: spot.dominantSeverity || 'leve',
                coordinates: { lat: spot.lat, lng: spot.lng }
            }));

            // Tablas detalladas
            const tables: EnhancedTableData[] = [];
            
            // Tabla de ranking de puntos negros
            if (spotsToInclude.length > 0) {
                const rankingRows = spotsToInclude.map(spot => [
                    spot.rank?.toString() || '-',
                    spot.location || `${spot.lat?.toFixed(4)}, ${spot.lng?.toFixed(4)}`,
                    spot.totalEvents?.toString() || '0',
                    (spot.grave || 0).toString(),
                    (spot.moderada || 0).toString(),
                    (spot.leve || 0).toString(),
                    spot.dominantSeverity || 'leve'
                ]);
                
                tables.push({
                    title: `Ranking de Puntos Negros${exportOptions?.includeAllEvents ? ` (${spotsToInclude.length} zonas)` : ` (Top ${spotsToInclude.length})`}`,
                    subtitle: 'Zonas críticas ordenadas por frecuencia de eventos',
                    headers: ['Rank', 'Ubicación', 'Total Eventos', 'Graves', 'Moderadas', 'Leves', 'Severidad Dominante'],
                    rows: rankingRows,
                    columnWidths: [8, 35, 12, 12, 12, 12, 9]
                });
            }

            // Capturar gráficas si se solicitan
            const charts: any[] = [];
            if (exportOptions?.includeCharts && captureElementEnhanced) {
                try {
                    // Capturar gráfica de distribución por severidad
                    const severityChartImage = await captureElementEnhanced('blackspots-severity-chart-canvas', 2);
                    if (severityChartImage) {
                        charts.push({
                            type: 'bar',
                            title: 'Distribución por Severidad',
                            subtitle: 'Número de zonas críticas según severidad dominante',
                            image: severityChartImage
                        });
                    }

                    // Capturar gráfica de top 10 puntos negros
                    const rankingChartImage = await captureElementEnhanced('blackspots-ranking-chart-canvas', 2);
                    if (rankingChartImage) {
                        charts.push({
                            type: 'bar',
                            title: 'Top 10 Puntos Negros',
                            subtitle: 'Zonas con mayor frecuencia de eventos',
                            image: rankingChartImage
                        });
                    }
                } catch (error) {
                    logger.warn('Error capturando gráficas para PDF de puntos negros', { error });
                }
            }

            // Capturar mapa si se solicita
            let mapImage: string | null = null;
            if (exportOptions?.includeMaps) {
                try {
                    const mapElement = document.querySelector('.leaflet-container');
                    if (mapElement) {
                        const html2canvas = (await import('html2canvas')).default;
                        await new Promise(resolve => setTimeout(resolve, 2000)); // Esperar renderizado completo
                        const canvas = await html2canvas(mapElement as HTMLElement, {
                            scale: 2,
                            useCORS: true,
                            allowTaint: true,
                            backgroundColor: '#ffffff',
                            logging: false
                        });
                        mapImage = canvas.toDataURL('image/png');
                        logger.info('Mapa de puntos negros capturado exitosamente');
                    }
                } catch (error) {
                    logger.warn('Error capturando mapa para PDF de puntos negros', { error });
                }
            }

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
                    center: ranking.length > 0 && ranking[0].lat && ranking[0].lng 
                        ? [ranking[0].lat, ranking[0].lng] as [number, number]
                        : [40.5149, -3.7578] as [number, number],
                    zoom: 12,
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
                    }
                ]
            };

            await exportEnhancedTabToPDF(exportData);
            logger.info('PDF de puntos negros exportado exitosamente');
        } catch (error) {
            logger.error('Error exportando PDF de puntos negros', { error });
            alert('Error al exportar PDF. Por favor, inténtelo de nuevo.');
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

    // Estadísticas
    const stats = useMemo(() => {
        // Usar apiTotals si está disponible, sino calcular desde ranking (más completo que clusters)
        const totalClusters = apiTotals?.totalClusters ?? clusters.length;
        const totalEvents = apiTotals?.totalEvents ?? ranking.reduce((sum, spot) => sum + (spot.totalEvents || 0), 0) ?? clusters.reduce((sum, c) => sum + c.frequency, 0);
        const graveCount = clusters.filter(c => c.dominantSeverity === 'grave').length;
        const moderadaCount = clusters.filter(c => c.dominantSeverity === 'moderada').length;
        const leveCount = clusters.filter(c => c.dominantSeverity === 'leve').length;

        return {
            totalClusters,
            totalEvents,
            graveCount,
            moderadaCount,
            leveCount
        };
    }, [clusters, apiTotals, ranking]);

    // Obtener color según severidad (memoizado)
    const getSeverityColor = useCallback((severity: string): string => {
        switch (severity) {
            case 'grave':
                return '#EF4444'; // Rojo
            case 'moderada':
                return '#F97316'; // Naranja
            case 'leve':
                return '#F59E0B'; // Amarillo
            default:
                return '#9CA3AF'; // Gris
        }
    }, []);

    // Calcular marcadores para el mapa (igual que velocidad)
    const mapMarkers = useMemo(() => {
        const filteredClusters = clusters.filter(cluster => cluster.lat && cluster.lng);
        
        if (filteredClusters.length > 0 && filteredClusters[0].events) {
            const firstClusterEvents = Array.isArray(filteredClusters[0].events) 
                ? filteredClusters[0].events 
                : (typeof filteredClusters[0].events === 'string' 
                    ? JSON.parse(filteredClusters[0].events) 
                    : []);
            console.log('🔵 Primer cluster tiene', firstClusterEvents.length, 'eventos', {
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
            
            // Si no hay eventos individuales, crear un marcador para el cluster
            if (clusterEvents.length === 0) {
                return [(
                    <CircleMarker
                        key={`cluster-${cluster.id || clusterIndex}`}
                        center={[cluster.lat, cluster.lng]}
                        radius={Math.max(8, Math.min(cluster.frequency * 2, 30))}
                        pathOptions={{
                            color: getSeverityColor(cluster.dominantSeverity),
                            fillColor: getSeverityColor(cluster.dominantSeverity),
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
            return clusterEvents
                .filter((event: any) => event.lat && (event.lng || event.lon))
                .map((event: any, eventIndex: number) => {
                    const eventLng = event.lng || event.lon || cluster.lng;
                    const eventLat = event.lat || cluster.lat;
                    return (
                        <CircleMarker
                            key={`event-${clusterIndex}-${eventIndex}-${event.id || eventIndex}`}
                            center={[eventLat, eventLng]}
                            radius={8}
                            pathOptions={{
                                color: getSeverityColor(event.severity || cluster.dominantSeverity),
                                fillColor: getSeverityColor(event.severity || cluster.dominantSeverity),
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
                            <Popup maxWidth={300} autoPan={true}>
                                <div style={{ padding: '8px' }}>
                                    <div style={{ fontWeight: 'bold', marginBottom: '8px' }}>
                                        Evento Individual
                                    </div>
                                    <div style={{ fontSize: '12px', marginBottom: '4px' }}>
                                        <strong>Severidad:</strong> {event.severity || cluster.dominantSeverity}
                                    </div>
                                    {event.timestamp && (
                                        <div style={{ fontSize: '12px', marginBottom: '4px' }}>
                                            <strong>Fecha:</strong> {new Date(event.timestamp).toLocaleString('es-ES')}
                                        </div>
                                    )}
                                    {event.vehicleName && (
                                        <div style={{ fontSize: '12px', marginBottom: '4px' }}>
                                            <strong>Vehículo:</strong> {event.vehicleName}
                                        </div>
                                    )}
                                    <button
                                        onClick={() => {
                                            handleShowEventDetails(cluster);
                                        }}
                                        style={{
                                            marginTop: '8px',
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
                                        Ver todos los eventos del cluster
                                    </button>
                                </div>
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

    // Datos para gráficas
    const severityChartData = useMemo(() => ({
        labels: ['Graves', 'Moderadas', 'Leves'],
        datasets: [{
            label: 'Número de Zonas',
            data: [
                stats.graveCount,
                stats.moderadaCount,
                stats.leveCount
            ],
            backgroundColor: [
                `${theme.palette.error.main}CC`,
                `${theme.palette.warning.main}CC`,
                `${theme.palette.success.main}CC`
            ],
            borderColor: [
                theme.palette.error.main,
                theme.palette.warning.main,
                theme.palette.success.main
            ],
            borderWidth: 2
        }]
    }), [stats, theme]);

    const severityChartOptions = {
        responsive: true,
        maintainAspectRatio: false,
        scales: {
            y: {
                beginAtZero: true,
                title: {
                    display: true,
                    text: 'Número de Zonas'
                }
            }
        },
        plugins: {
            legend: {
                display: false
            },
            tooltip: {
                callbacks: {
                    label: function (context: any) {
                        return `Zonas: ${context.parsed.y}`;
                    }
                }
            }
        }
    };

    const rankingChartData = useMemo(() => {
        const top10 = ranking.slice(0, 10);
        return {
            labels: top10.map((spot, idx) => `#${spot.rank || idx + 1}`),
            datasets: [{
                label: 'Eventos',
                data: top10.map(spot => spot.totalEvents || 0),
                backgroundColor: top10.map(spot => {
                    if (spot.dominantSeverity === 'grave') return `${theme.palette.error.main}CC`;
                    if (spot.dominantSeverity === 'moderada') return `${theme.palette.warning.main}CC`;
                    return `${theme.palette.success.main}CC`;
                }),
                borderColor: top10.map(spot => {
                    if (spot.dominantSeverity === 'grave') return theme.palette.error.main;
                    if (spot.dominantSeverity === 'moderada') return theme.palette.warning.main;
                    return theme.palette.success.main;
                }),
                borderWidth: 2
            }]
        };
    }, [ranking, theme]);

    const rankingChartOptions = {
        responsive: true,
        maintainAspectRatio: false,
        scales: {
            y: {
                beginAtZero: true,
                title: {
                    display: true,
                    text: 'Número de Eventos'
                }
            }
        },
        plugins: {
            legend: {
                display: false
            },
            tooltip: {
                callbacks: {
                    label: function (context: any) {
                        const idx = context.dataIndex;
                        const spot = ranking[idx];
                        return `Eventos: ${context.parsed.y} (${spot?.location || 'N/A'})`;
                    }
                }
            }
        }
    };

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
        <div className="space-y-6 p-6">
            {/* Filtros - Unificados */}
            <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-4">
                <div className="flex items-center justify-between mb-4">
                    <div className="flex items-center gap-2">
                        <FunnelIcon className="h-5 w-5 text-slate-600" />
                        <h3 className="text-base font-semibold text-slate-800">Filtros</h3>
                    </div>
                    <button
                        onClick={handleExportPDF}
                        disabled={isExporting || ranking.length === 0}
                        className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg disabled:bg-slate-300 disabled:cursor-not-allowed text-sm font-medium"
                    >
                        <DocumentArrowDownIcon className="h-5 w-5" />
                        {isExporting ? 'Generando...' : 'Exportar PDF'}
                    </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    {/* Filtro de severidad */}
                    <div>
                        <label className="block text-sm font-medium text-slate-700 mb-2">
                            Gravedad
                        </label>
                        <div className="flex gap-2">
                            {(['all', 'grave', 'moderada', 'leve'] as const).map((filter) => (
                                <button
                                    key={filter}
                                    onClick={() => setSeverityFilter(filter)}
                                    className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors flex-1 ${severityFilter === filter
                                        ? 'bg-blue-500 text-white'
                                        : 'bg-slate-100 text-slate-600'
                                        }`}
                                >
                                    {filter === 'all' ? 'Todos' : filter.charAt(0).toUpperCase() + filter.slice(1)}
                                </button>
                            ))}
                        </div>
                    </div>

                    {/* Filtro de rotativo */}
                    <div>
                        <label className="block text-sm font-medium text-slate-700 mb-2">
                            Rotativo
                        </label>
                        <div className="flex gap-2">
                            {(['all', 'on', 'off'] as const).map((filter) => (
                                <button
                                    key={filter}
                                    onClick={() => setRotativoFilter(filter)}
                                    className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors flex-1 ${rotativoFilter === filter
                                        ? 'bg-blue-500 text-white'
                                        : 'bg-slate-100 text-slate-600'
                                        }`}
                                >
                                    {filter === 'all' ? 'Todos' : filter === 'on' ? 'ON' : 'OFF'}
                                </button>
                            ))}
                        </div>
                    </div>

                    {/* Frecuencia mínima */}
                    <div>
                        <label className="block text-sm font-medium text-slate-700 mb-2">
                            Frec. Mín: {minFrequency}
                        </label>
                        <input
                            type="range"
                            min="1"
                            max="20"
                            value={minFrequency}
                            onChange={(e) => setMinFrequency(parseInt(e.target.value))}
                            className="w-full h-2"
                        />
                    </div>

                    {/* Radio de cluster */}
                    <div>
                        <label className="block text-sm font-medium text-slate-700 mb-2">
                            Radio: {clusterRadius}m
                        </label>
                        <input
                            type="range"
                            min="10"
                            max="50"
                            step="5"
                            value={clusterRadius}
                            onChange={(e) => setClusterRadius(parseInt(e.target.value))}
                            className="w-full h-2"
                        />
                    </div>

                    {/* Modo eventos individuales */}
                    <div>
                        <label className="block text-sm font-medium text-slate-700 mb-2">
                            Modo
                        </label>
                        <div className="flex items-center gap-2">
                            <button
                                onClick={() => setIndividualMode(false)}
                                className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors flex-1 ${!individualMode ? 'bg-blue-500 text-white' : 'bg-slate-100 text-slate-600'}`}
                            >
                                Clusters
                            </button>
                            <button
                                onClick={() => setIndividualMode(true)}
                                className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors flex-1 ${individualMode ? 'bg-blue-500 text-white' : 'bg-slate-100 text-slate-600'}`}
                            >
                                Individuales
                            </button>
                        </div>
                    </div>
                </div>
            </div>

            {/* Mensaje si no hay datos - Unificado */}
            {!loading && clusters.length === 0 && (
                <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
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

            {/* GRÁFICAS - Solo se muestran si hay datos */}
            {ranking.length > 0 && (
                <Grid container spacing={2} sx={{ mt: 2 }}>
                    {/* Gráfica de distribución por severidad */}
                    <Grid item xs={12} md={6}>
                        <Card sx={{ height: 400, minHeight: 400 }}>
                            <CardContent>
                                <Typography 
                                    variant="h6" 
                                    sx={{ 
                                        fontWeight: 700,
                                        color: '#1a1a1a',
                                        mb: 2,
                                        fontSize: '1rem'
                                    }}
                                >
                                    Distribución por Severidad
                                </Typography>
                                <Box sx={{ height: 320 }}>
                                    <div id="blackspots-severity-chart-canvas">
                                        <Bar data={severityChartData} options={severityChartOptions} />
                                    </div>
                                </Box>
                            </CardContent>
                        </Card>
                    </Grid>

                    {/* Gráfica de top 10 puntos negros */}
                    <Grid item xs={12} md={6}>
                        <Card sx={{ height: 400, minHeight: 400 }}>
                            <CardContent>
                                <Typography 
                                    variant="h6" 
                                    sx={{ 
                                        fontWeight: 700,
                                        color: '#1a1a1a',
                                        mb: 2,
                                        fontSize: '1rem'
                                    }}
                                >
                                    Top 10 Puntos Negros
                                </Typography>
                                <Box sx={{ height: 320 }}>
                                    <div id="blackspots-ranking-chart-canvas">
                                        <Bar data={rankingChartData} options={rankingChartOptions} />
                                    </div>
                                </Box>
                            </CardContent>
                        </Card>
                    </Grid>
                </Grid>
            )}

            {/* Estadísticas - Unificadas */}
            <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
                <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-4">
                    <div className="text-sm font-medium text-slate-700 mb-1">Total Clusters</div>
                    <div className="text-2xl font-bold text-slate-800">{stats.totalClusters}</div>
                </div>

                <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-4">
                    <div className="text-sm font-medium text-slate-700 mb-1">Total Eventos</div>
                    <div className="text-2xl font-bold text-slate-800">{stats.totalEvents}</div>
                </div>

                <div
                    className="bg-red-50 rounded-xl shadow-sm border border-red-200 p-4 cursor-pointer hover:bg-red-100 hover:shadow-md transition-all"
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
                    className="bg-orange-50 rounded-xl shadow-sm border border-orange-200 p-4 cursor-pointer hover:bg-orange-100 hover:shadow-md transition-all"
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
                    className="bg-yellow-50 rounded-xl shadow-sm border border-yellow-200 p-4 cursor-pointer hover:bg-yellow-100 hover:shadow-md transition-all"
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
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                {/* Mapa de calor con clustering */}
                <div className="lg:col-span-2">
                    <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-4">
                        <div className="flex items-center gap-2 mb-3">
                            <MapIcon className="h-5 w-5 text-slate-600" />
                            <h3 className="text-base font-semibold text-slate-800">
                                Mapa de Calor - Puntos Negros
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
                            style={isFullscreen ? { height: '100vh', width: '100vw' } : {}}
                        >
                            <MapContainer
                                center={mapCenter}
                                zoom={mapZoom}
                                className="h-full w-full"
                                style={{ height: '100%', width: '100%' }}
                                zoomControl={false}
                                ref={mapRef}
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

                {/* Ranking de zonas críticas */}
                <div className="lg:col-span-1">
                    <div className="bg-white rounded-lg shadow-sm border border-slate-200 p-3">
                        <h3 className="text-sm font-semibold text-slate-800 mb-2">
                            🏆 Ranking de Zonas Críticas
                        </h3>

                        <div className="space-y-3">
                            {ranking.length === 0 ? (
                                <div className="text-center py-8 text-slate-500">
                                    <p>No hay zonas críticas para mostrar</p>
                                    <p className="text-sm mt-2">Ajusta los filtros para ver más resultados</p>
                                </div>
                            ) : (
                                ranking.map((zone, idx) => (
                                <div
                                    key={`zone-${zone.rank || idx}`}
                                    className="border border-slate-200 rounded-lg p-4 cursor-pointer hover:bg-slate-50 hover:shadow-md transition-all"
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
                                            <div className="font-semibold text-slate-800 mb-1">
                                                <LocationDisplay
                                                    lat={zone.lat}
                                                    lng={zone.lng}
                                                    fallbackText={zone.location}
                                                />
                                            </div>

                                            <div className="text-sm text-slate-600 space-y-1">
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
                            ))
                            )}
                        </div>
                    </div>
                </div>
            </div>

            {/* Modal de desglose de incidencias */}
            {showIncidentsModal && expandedCategory && (
                <div className="fixed inset-0 bg-black bg-opacity-50 z-50 flex items-center justify-center p-4">
                    <div className="bg-white rounded-xl shadow-2xl max-w-4xl w-full max-h-[80vh] overflow-hidden flex flex-col">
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
                                        className="border border-slate-200 rounded-xl p-4 cursor-pointer hover:bg-slate-50 hover:shadow-md transition-all"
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
                                                            {incident.lat?.toFixed(6)}, {incident.lng?.toFixed(6)}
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

            {/* Modal de detalles de eventos */}
            {selectedCluster && (
                <EventDetailsErrorBoundary>
                    <EventDetailsModal
                        open={showEventDetails}
                        onClose={handleCloseEventDetails}
                        events={selectedCluster.events || []}
                        location={selectedCluster.location || `${selectedCluster.lat?.toFixed(4)}, ${selectedCluster.lng?.toFixed(4)}`}
                        coordinates={{ lat: selectedCluster.lat, lng: selectedCluster.lng }}
                    />
                </EventDetailsErrorBoundary>
            )}
        </div>
    );
};

export default BlackSpotsTab;

