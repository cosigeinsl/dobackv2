import {
    ExclamationTriangleIcon,
    MapIcon
} from '@heroicons/react/24/outline';
import { useTheme } from '@mui/material/styles';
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
import { MAP_CONFIG, SPEED_ENDPOINTS } from '../../config/api';
import { getOrganizationId } from '../../config/organization';
import { useAuth } from '../../contexts/AuthContext';
import { usePDFExportContext } from '../../contexts/PDFExportContext';
import { usePDFExportOptions } from '../../contexts/PDFExportOptionsContext';
import { useGlobalFilters } from '../../hooks/useGlobalFilters';
import { usePDFExport } from '../../hooks/usePDFExport';
import { apiService } from '../../services/api';
import { EnhancedKPIData, EnhancedTabExportData, EnhancedTableData } from '../../services/enhancedPDFExportService';
import { SpeedViolation, SpeedViolationRoadType } from '../../types/deviceControl';
import { formatTimestamp } from '../../utils/formatters';
import { logger } from '../../utils/logger';
import { getVehicleParkCenter } from '../../utils/mapHelpers';
import LocationDisplay from '../LocationDisplay';
import SpeedViolationPopup from '../SpeedViolationPopup';
// ✅ P0 CRÍTICO: Usar componentes compartidos en lugar de duplicados locales
import SelectedFiltersBar from '../filters/SelectedFiltersBar';
import { MapControls } from '../maps/MapControls';
import { MapUpdater } from '../maps/MapUpdater';

interface SpeedAnalysisTabProps {
    // ✅ P0 CRÍTICO: Props eliminadas, ahora usa useGlobalFilters()
}

// ✅ P0 CRÍTICO: MapUpdater movido a componente compartido en components/maps/MapUpdater.tsx

// Componente memoizado para marcadores de violación
const ViolationMarker: React.FC<{
    violation: SpeedViolation;
    getViolationColor: (type: string) => string;
    getRoadTypeText: (roadType: string) => string;
}> = React.memo(({ violation, getViolationColor, getRoadTypeText }) => {
    // ✅ VALIDACIÓN: Solo renderizar si las coordenadas son válidas (dentro de España)
    const isValidCoordinate = (lat: number, lng: number): boolean => {
        return lat && lng && 
               !isNaN(lat) && !isNaN(lng) &&
               lat >= 36 && lat <= 44 &&
               lng >= -10 && lng <= 5 &&
               lat !== 0 && lng !== 0;
    };

    // Si las coordenadas no son válidas, no renderizar el marcador
    if (!isValidCoordinate(violation.lat, violation.lng)) {
        logger.warn('Violación con coordenadas inválidas omitida', { 
            violationId: violation.id, 
            lat: violation.lat, 
            lng: violation.lng 
        });
        return null;
    }

    const violationColor = getViolationColor(violation.violationType);
    const pathOptions = useMemo(() => ({
        color: violationColor,
        fillColor: violationColor,
        fillOpacity: 0.7,
        weight: 2
    }), [violationColor]);

    return (
        <CircleMarker
            center={[violation.lat, violation.lng]}
            radius={8}
            pathOptions={pathOptions}
        >
            <Popup 
                maxWidth={400} 
                className="speed-event-popup" 
                autoPan={true}
                autoPanPadding={[50, 50]}
                closeOnClick={false}
                autoClose={true}
            >
                <SpeedViolationPopup
                    violation={violation}
                    getRoadTypeText={getRoadTypeText}
                />
            </Popup>
            <LeafletTooltip>
                {violation.vehicleName} - {violation.speed} km/h
            </LeafletTooltip>
        </CircleMarker>
    );
}, (prevProps, nextProps) => {
    // Comparación personalizada para evitar re-renders innecesarios
    return (
        prevProps.violation.id === nextProps.violation.id &&
        prevProps.violation.lat === nextProps.violation.lat &&
        prevProps.violation.lng === nextProps.violation.lng &&
        prevProps.violation.violationType === nextProps.violation.violationType
    );
});

ViolationMarker.displayName = 'ViolationMarker';

/**
 * Genera comentario automático para análisis de velocidad
 */
function generateSpeedAnalysisComment(
    excessCount: number,
    maxExcess: number,
    avgSpeed: number,
    maxSpeed: number,
    justifiedCount: number
): string {
    const sections: string[] = [];

    sections.push(
        `**Análisis de Velocidad**: Se detectaron **${excessCount} exceso(s) de velocidad** ` +
        `con un máximo de **${maxExcess.toFixed(1)} km/h** por encima del límite. ` +
        `La velocidad promedio fue de **${avgSpeed.toFixed(1)} km/h** ` +
        `y la máxima registrada de **${maxSpeed.toFixed(1)} km/h**.\n\n`
    );

    if (justifiedCount > 0) {
        sections.push(
            `**Excesos justificados**: ${justifiedCount} de ${excessCount} excesos fueron clasificados como justificados ` +
            `(emergencias, adelantamientos seguros, etc.).\n\n`
        );
    }

    if (excessCount > 10) {
        sections.push(
            `**Interpretación**: El número elevado de excesos indica un patrón de conducción que requiere atención. ` +
            `Se recomienda revisar las zonas donde se concentran los excesos y considerar medidas correctivas.\n\n`
        );
    } else if (excessCount > 0) {
        sections.push(
            `**Interpretación**: Los excesos detectados son esporádicos. Se recomienda mantener la atención ` +
            `en las zonas identificadas y respetar los límites de velocidad establecidos.\n\n`
        );
    } else {
        sections.push(
            `**Interpretación**: No se detectaron excesos de velocidad. La conducción se mantuvo dentro de los límites establecidos.\n\n`
        );
    }

    sections.push(
        `**Recomendaciones**:\n` +
        `- Respetar siempre los límites de velocidad establecidos\n` +
        `- Anticipar reducciones de velocidad en zonas urbanas y escolares\n` +
        `- Considerar condiciones meteorológicas y del tráfico\n` +
        `- En emergencias, evaluar la justificación del exceso antes de realizarlo\n`
    );

    return sections.join('');
}

// ✅ P0 CRÍTICO: MapControls movido a componente compartido en components/maps/MapControls.tsx

// ✅ FASE 4 - PUNTO 8: Usar formateador global de timestamp (eliminada función local duplicada)

const SpeedAnalysisTab: React.FC<SpeedAnalysisTabProps> = () => {
    // ✅ P0 CRÍTICO: Usar useGlobalFilters() en lugar de recibir props
    const { user } = useAuth();
    const { filters, vehicles, filterVersion, updateTrigger } = useGlobalFilters();
    
    const organizationId = user?.organizationId || '';
    const vehicleIds = filters.vehicles && filters.vehicles.length > 0 ? filters.vehicles : undefined;
    const startDate = filters.dateRange?.start;
    const endDate = filters.dateRange?.end;

    const theme = useTheme();
    const ROAD_TYPE_LABELS: Record<SpeedViolationRoadType, string> = {
        AUTOPISTA_AUTOVIA: 'Autovía',
        AUTOPISTA_URBANA: 'Autopista Urbana',
        CARRETERA_ARCEN_PAVIMENTADO: 'Carretera con arcén pavimentado',
        RESTO_VIAS_FUERA_POBLADO: 'Resto de vías fuera de poblado',
        CONVENCIONAL_SEPARACION_FISICA: 'Carretera convencional dividida',
        CONVENCIONAL_SIN_SEPARACION: 'Carretera convencional',
        VIA_SIN_PAVIMENTAR: 'Vía sin pavimentar'
    };

    const ROAD_TYPE_OPTIONS: Array<{ value: SpeedViolationRoadType; label: string }> = Object.entries(ROAD_TYPE_LABELS).map(
        ([value, label]) => ({ value: value as SpeedViolationRoadType, label })
    );

    type BackendSpeedViolation = Omit<SpeedViolation, 'violationType'> & {
        violationType: 'grave' | 'moderada' | 'leve' | 'correcto';
        roadType: SpeedViolationRoadType;
    };

    // ✅ CORRECCIÓN P0: Eliminar conversión 'moderada' → 'moderado' (usar 'moderada' directamente)
    const normalizeBackendViolations = (data: BackendSpeedViolation[]): SpeedViolation[] => {
        return data
            .filter(violation =>
                violation.violationType === 'grave' ||
                violation.violationType === 'moderada' ||
                violation.violationType === 'leve'
            )
            .map(violation => ({
                ...violation,
                // Mantener 'moderada' sin conversión y asegurar tipo correcto
                violationType: violation.violationType as 'grave' | 'moderada' | 'leve'
            }));
    };

    // Estados de filtros
    const [rotativoFilter, setRotativoFilter] = useState<'all' | 'on' | 'off'>('all');
    // ✅ CORRECCIÓN P0: Usar 'moderada' en lugar de 'moderado'
    const [violationFilter, setViolationFilter] = useState<'all' | 'grave' | 'moderada' | 'leve'>('all');
    const [roadTypeFilter, setRoadTypeFilter] = useState<'all' | SpeedViolationRoadType>('all');

    // Estados de datos
    const [violations, setViolations] = useState<SpeedViolation[]>([]);
    const [criticalZones, setCriticalZones] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    // ✅ CORRECCIÓN P1: Estados para estadísticas del backend (evitar cálculos redundantes)
    const [backendStats, setBackendStats] = useState<any>(null);
    const [backendSummary, setBackendSummary] = useState<any>(null);

    // ✅ CORRECCIÓN: Calcular centro inicial según parque del vehículo seleccionado
    const initialCenterFromPark = useMemo((): [number, number] => {
        const parkCenter = getVehicleParkCenter(vehicles, vehicleIds);
        return parkCenter || [40.5149, -3.7578] as [number, number];
    }, [vehicles, vehicleIds]);

    // Estados del mapa
    const [mapCenter, setMapCenter] = useState<[number, number]>(() => initialCenterFromPark);
    const [mapZoom, setMapZoom] = useState(12);
    const [initialCenter] = useState<[number, number]>(() => initialCenterFromPark);
    const [initialZoom] = useState(12);
    const mapRef = useRef<L.Map | null>(null);
    const mapContainerRef = useRef<HTMLDivElement | null>(null);
    const [isFullscreen, setIsFullscreen] = useState(false);

    // Estados para desglose de incidencias
    // ✅ CORRECCIÓN P0: Usar 'moderada' en lugar de 'moderado'
    const [expandedCategory, setExpandedCategory] = useState<'grave' | 'moderada' | 'leve' | null>(null);
    const [showIncidentsModal, setShowIncidentsModal] = useState(false);

    // Hook para exportación PDF
    const { exportEnhancedTabToPDF, isExporting, captureElementEnhanced } = usePDFExport();
    const { registerExportFunction, unregisterExportFunction, setIsExporting } = usePDFExportContext();
    const { options: exportOptions } = usePDFExportOptions();

    // Cargar datos
    const loadData = useCallback(async () => {
        // ✅ Definir validOrgId FUERA del try para usarlo en catch
        const validOrgId = getOrganizationId(organizationId);
        
        try {
            setLoading(true);
            setError(null);

            logger.info('Cargando datos de velocidad', { organizationId: validOrgId });

            // ✅ CORRECCIÓN P0: Ya no hay conversión necesaria, usar directamente
            const violationFilterParam = violationFilter;
            const params = new URLSearchParams({
                organizationId: validOrgId,
                rotativoOn: rotativoFilter,
                violationType: violationFilterParam
            });

            if (roadTypeFilter && roadTypeFilter !== 'all') {
                params.append('roadType', roadTypeFilter);
            }

            if (vehicleIds && vehicleIds.length > 0) {
                params.append('vehicleIds', vehicleIds.join(','));
            }
            if (startDate) params.append('startDate', startDate);
            if (endDate) params.append('endDate', endDate);

            // Cargar violaciones
            const violationsResponse = await apiService.get<{ violations: BackendSpeedViolation[]; total: number; stats: any; summary?: any }>(
                `${SPEED_ENDPOINTS.VIOLATIONS}?${params.toString()}`
            );

            if (violationsResponse.success && violationsResponse.data) {
                const normalizedViolations = normalizeBackendViolations(violationsResponse.data.violations || []);
                setViolations(normalizedViolations);

                // ✅ CORRECCIÓN P1: Guardar estadísticas del backend (evitar cálculos redundantes)
                if (violationsResponse.data.stats) {
                    setBackendStats(violationsResponse.data.stats);
                }
                if (violationsResponse.data.summary) {
                    setBackendSummary(violationsResponse.data.summary);
                }
            }

            // Cargar zonas críticas
            const zonesResponse = await apiService.get<{ ranking: any[]; total: number; data?: { ranking: any[] } }>(
                `${SPEED_ENDPOINTS.CRITICAL_ZONES}?${params.toString()}`
            );

            if (zonesResponse.success && zonesResponse.data) {
                // ✅ CORRECCIÓN: Parsear respuesta correctamente (puede venir en data.ranking o directamente en ranking)
                const root: any = zonesResponse as any;
                const dataRank: any = (root.data && root.data.data) ? root.data.data : zonesResponse.data;
                const rankingData = dataRank?.ranking || dataRank?.data?.ranking || zonesResponse.data.ranking || [];
                
                logger.info('Ranking de velocidad cargado', {
                    success: zonesResponse.success,
                    hasData: !!zonesResponse.data,
                    rankingLength: rankingData.length,
                    firstZone: rankingData[0]
                });
                
                setCriticalZones(rankingData);
            } else {
                logger.warn('No se pudo cargar ranking de velocidad', {
                    success: zonesResponse.success,
                    hasData: !!zonesResponse.data,
                    error: zonesResponse.error
                });
                setCriticalZones([]);
            }

            logger.info(`Datos de velocidad cargados: ${violationsResponse.data?.violations?.length || 0} violaciones`);

        } catch (err: any) {
            // ✅ Manejo de errores mejorado con mensaje detallado
            logger.error('Error cargando datos de velocidad:', {
                error: err.message,
                stack: err.stack,
                organizationId: validOrgId,
                filters: { rotativoFilter, violationFilter, roadTypeFilter }
            });
            
            const errorMessage = err.response?.data?.message || err.message || 'Error desconocido';
            setError(`Error al cargar datos de velocidad: ${errorMessage}. Verifique que haya sesiones procesadas con datos GPS válidos.`);
        } finally {
            setLoading(false);
        }
        // ✅ P0 CRÍTICO: Actualizar dependencias para reaccionar a cambios en filtros globales
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [filterVersion, updateTrigger, organizationId, vehicleIds, startDate, endDate, rotativoFilter, violationFilter, roadTypeFilter]);

    useEffect(() => {
        loadData();
    }, [loadData]);

    // Obtener color según tipo de violación usando theme (memoizado)
    const getViolationColor = useCallback((violationType: string): string => {
        switch (violationType) {
            case 'grave':
                return theme.palette.error.main; // Rojo
            case 'moderada':
                return theme.palette.warning.dark; // Naranja
            case 'leve':
                return theme.palette.warning.main; // Amarillo
            default:
                return theme.palette.text.disabled; // Gris
        }
    }, [theme]);

    // Obtener texto del tipo de vía
    const getRoadTypeText = (roadType: string): string => {
        if (roadType && roadType in ROAD_TYPE_LABELS) {
            return ROAD_TYPE_LABELS[roadType as SpeedViolationRoadType];
        }
        return 'Tipo de vía no identificado';
    };

    // Manejar click en ranking
    const handleZoneClick = (zone: any) => {
        setMapCenter([zone.lat, zone.lng]);
        setMapZoom(15);
    };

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

    // Manejar reset de vista
    const handleResetView = useCallback(() => {
        const parkCenter = getVehicleParkCenter(vehicles, vehicleIds);
        setMapCenter(parkCenter || initialCenter);
        setMapZoom(initialZoom);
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

    // ✅ CORRECCIÓN: Inicializar mapa después del montaje
    useEffect(() => {
        if (mapRef.current && !loading) {
            // Pequeño delay para asegurar que el contenedor tiene tamaño
            setTimeout(() => {
                mapRef.current?.invalidateSize();
                logger.info('Mapa inicializado y tamaño validado');
            }, 100);
        }
    }, [loading]);

    // Manejar click en categoría de incidencias
    // ✅ CORRECCIÓN P0: Usar 'moderada' en lugar de 'moderado'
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
    const handleIncidentClick = (incident: SpeedViolation) => {
        if (incident.lat && incident.lng) {
            setMapCenter([incident.lat, incident.lng]);
            setMapZoom(16);
            handleCloseIncidentsModal();
        }
    };

    // Filtrar incidencias por categoría
    // ✅ CORRECCIÓN P0: Usar 'moderada' en lugar de 'moderado'
    const getIncidentsByCategory = (category: 'grave' | 'moderada' | 'leve') => {
        return violations.filter(v => v.violationType === category);
    };

    // Exportar reporte detallado a PDF
    /**
     * Calcula el centro del mapa dinámicamente basado en las violaciones
     * Prioridad: 1) Centro de violaciones, 2) Parque del vehículo, 3) Madrid centro
     */
    const calculateMapCenter = useCallback((): [number, number] => {
        // 1. Si hay violaciones, calcular centro basado en ellas
        if (violations.length > 0) {
            const validViolations = violations.filter(v => v.lat && v.lng && !isNaN(v.lat) && !isNaN(v.lng));
            if (validViolations.length > 0) {
                const avgLat = validViolations.reduce((sum, v) => sum + v.lat, 0) / validViolations.length;
                const avgLng = validViolations.reduce((sum, v) => sum + v.lng, 0) / validViolations.length;
                logger.info('Centro del mapa calculado desde violaciones', { 
                    avgLat, 
                    avgLng, 
                    violationsCount: validViolations.length 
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
        // if (vehicleData?.parkLocation) {
        //     logger.info('Usando ubicación del parque del vehículo', vehicleData.parkLocation);
        //     return [vehicleData.parkLocation.lat, vehicleData.parkLocation.lng];
        // }
        
        // 3. Fallback a Madrid centro
        logger.warn('Usando centro por defecto (Madrid centro) - no hay violaciones disponibles');
        return [40.5149, -3.7578];
    }, [violations]);

    const handleExportPDF = useCallback(async () => {
        try {
            const graveViolations = violations.filter(v => v.violationType === 'grave');
            // ✅ CORRECCIÓN P0: Usar 'moderada' en lugar de 'moderado'
            const moderadaViolations = violations.filter(v => v.violationType === 'moderada');
            const leveViolations = violations.filter(v => v.violationType === 'leve');
            const avgExcess = violations.length > 0
                ? violations.reduce((sum, v) => sum + (v.speed - v.speedLimit), 0) / violations.length
                : 0;

            const kpis: EnhancedKPIData[] = [
                {
                    title: 'Total Excesos Detectados',
                    value: violations.length,
                    category: violations.length > 20 ? 'danger' : 'success',
                    description: 'Total de excesos de velocidad detectados durante el periodo. Incluye todas las clasificaciones segun normativa DGT para vehiculos de emergencia.'
                },
                {
                    title: 'Excesos Graves (>20 km/h)',
                    value: graveViolations.length,
                    category: 'danger',
                    description: 'Excesos superiores a 20 km/h sobre el limite permitido. Requieren revision inmediata y pueden indicar necesidad de formacion adicional.'
                },
                {
                    title: 'Excesos Moderadas (10-20 km/h)',
                    value: moderadaViolations.length,
                    category: 'warning',
                    description: 'Excesos entre 10-20 km/h. Situaciones de riesgo medio que deben monitorearse para evitar recurrencia.'
                },
                {
                    title: 'Excesos Leves (1-10 km/h)',
                    value: leveViolations.length,
                    category: 'success',
                    description: 'Excesos de 1-10 km/h. Variaciones menores que pueden considerarse normales en contexto de emergencias.'
                },
                {
                    title: 'Exceso Promedio',
                    value: avgExcess.toFixed(2),
                    unit: 'km/h',
                    category: avgExcess > 15 ? 'warning' : 'success',
                    description: 'Promedio de exceso de velocidad en todas las violaciones. Indica el nivel general de cumplimiento de limites.'
                },
                {
                    title: 'Excesos con Rotativo Encendido',
                    value: violations.filter(v => v.rotativoOn).length,
                    category: 'info',
                    description: 'Excesos ocurridos durante emergencias con rotativo encendido. Limites mas permisivos segun normativa de vehiculos prioritarios.'
                }
            ];

            // Incluir todos los excesos si se solicita, sino top 100
            const violationsToInclude = exportOptions?.includeAllEvents 
                ? (violations.length > 100 ? violations.slice(0, 100) : violations)
                : violations.slice(0, 100);
            
            const violationsData = violationsToInclude.map(v => ({
                timestamp: formatTimestamp(v.timestamp), // ✅ Usa función helper con validación
                vehicleName: v.vehicleName || 'N/A',
                location: `${v.lat?.toFixed(4)}, ${v.lng?.toFixed(4)}`,
                speed: v.speed,
                speedLimit: v.speedLimit,
                excess: parseFloat((v.speed - v.speedLimit).toFixed(2)),
                violationType: v.violationType,
                rotativoOn: v.rotativoOn,
                roadType: v.roadType,
                coordinates: { lat: v.lat, lng: v.lng }
            }));

            // Tablas detalladas
            const tables: EnhancedTableData[] = [];
            
            // Tabla de violaciones detalladas
            if (violationsToInclude.length > 0) {
                const violationRows = violationsToInclude.map(v => [
                    v.vehicleName || 'N/A',
                    v.violationType || 'N/A',
                    `${v.speed} km/h`,
                    `${v.speedLimit} km/h`,
                    `${(v.speed - v.speedLimit).toFixed(1)} km/h`,
                    v.rotativoOn ? 'Sí' : 'No',
                    formatTimestamp(v.timestamp) // ✅ Usa función helper con validación
                ]);
                
                tables.push({
                    title: `Violaciones Detalladas${exportOptions?.includeAllEvents ? ` (${violationsToInclude.length} violaciones)` : ` (Top ${violationsToInclude.length})`}`,
                    subtitle: 'Excesos de velocidad detectados ordenados por fecha',
                    headers: ['Vehículo', 'Tipo', 'Velocidad', 'Límite', 'Exceso', 'Rotativo', 'Fecha/Hora'],
                    rows: violationRows,
                    columnWidths: [20, 15, 12, 12, 12, 12, 17]
                });
            }

            // Tabla de análisis por vehículo
            // ✅ CORRECCIÓN P0: Usar 'moderada' en lugar de 'moderado'
            const vehicleStats = violations.reduce((acc, v) => {
                const vehicle = v.vehicleName || 'Desconocido';
                if (!acc[vehicle]) {
                    acc[vehicle] = { total: 0, grave: 0, moderada: 0, leve: 0 };
                }
                acc[vehicle].total++;
                if (v.violationType === 'grave') acc[vehicle].grave++;
                else if (v.violationType === 'moderada') acc[vehicle].moderada++;
                else if (v.violationType === 'leve') acc[vehicle].leve++;
                return acc;
            }, {} as Record<string, { total: number; grave: number; moderada: number; leve: number }>);

            if (Object.keys(vehicleStats).length > 0) {
                const vehicleRows = Object.entries(vehicleStats)
                    .sort((a, b) => b[1].total - a[1].total)
                    .map(([vehicle, stats]) => [
                        vehicle,
                        stats.total.toString(),
                        stats.grave.toString(),
                        stats.moderada.toString(),
                        stats.leve.toString()
                    ]);
                
                tables.push({
                    title: 'Análisis por Vehículo',
                    subtitle: 'Distribución de violaciones según vehículo',
                    headers: ['Vehículo', 'Total', 'Graves', 'Moderadas', 'Leves'],
                    rows: vehicleRows,
                    columnWidths: [40, 15, 15, 15, 15]
                });
            }

            // Capturar gráficas si se solicitan
            const charts: any[] = [];
            if (exportOptions?.includeCharts && captureElementEnhanced) {
                try {
                    // Capturar gráfica de distribución por tipo
                    const typeChartImage = await captureElementEnhanced('speed-type-chart-canvas', 2);
                    if (typeChartImage) {
                        charts.push({
                            type: 'bar',
                            title: 'Distribución por Tipo de Violación',
                            subtitle: 'Número de excesos según severidad',
                            image: typeChartImage
                        });
                    }

                    // Capturar gráfica de análisis por vehículo
                    const vehicleChartImage = await captureElementEnhanced('speed-vehicle-chart-canvas', 2);
                    if (vehicleChartImage) {
                        charts.push({
                            type: 'bar',
                            title: 'Análisis por Vehículo',
                            subtitle: 'Violaciones por vehículo',
                            image: vehicleChartImage
                        });
                    }
                } catch (error) {
                    logger.warn('Error capturando gráficas para PDF de velocidad', { error });
                }
            }

            // Capturar mapa si se solicita
            let mapImage: string | null = null;
            if (exportOptions?.includeMaps) {
                try {
                    const mapElement = document.querySelector('.leaflet-container');
                    if (mapElement) {
                        const html2canvas = (await import('html2canvas')).default;
                        await new Promise(resolve => setTimeout(resolve, 1000)); // Esperar renderizado
                        const canvas = await html2canvas(mapElement as HTMLElement, {
                            scale: 2,
                            useCORS: true,
                            allowTaint: true,
                            backgroundColor: '#ffffff',
                            logging: false
                        });
                        mapImage = canvas.toDataURL('image/png');
                        logger.info('Mapa de velocidad capturado exitosamente');
                    }
                } catch (error) {
                    logger.warn('Error capturando mapa para PDF de velocidad', { error });
                }
            }

            const exportData: EnhancedTabExportData = {
                tabName: 'Análisis de Velocidad',
                tabIndex: 2,
                subtitle: 'Control de Excesos de Velocidad según Normativa DGT',
                description: 'Análisis detallado de excesos de velocidad detectados en la flota, clasificados según normativa DGT para vehículos de emergencia. Incluye límites diferenciados por tipo de vía y estado del rotativo.',
                kpis,
                speedViolations: violationsData,
                tables,
                charts,
                mapData: mapImage ? {
                    type: 'speed' as const,
                    center: calculateMapCenter(), // ✅ Calcula dinámicamente basado en violaciones
                    zoom: violations.length > 0 ? 13 : 12, // ✅ Zoom más cercano si hay violaciones
                    points: violations.length,
                    image: mapImage
                } : undefined,
                sections: [
                    {
                        title: 'Limites de Velocidad Aplicados',
                        type: 'list',
                        content: [
                            'VIA URBANA: 50 km/h (normal) | 80 km/h (emergencia con rotativo)',
                            'VIA INTERURBANA: 90 km/h (normal) | 120 km/h (emergencia con rotativo)',
                            'AUTOPISTA: 120 km/h (normal) | 140 km/h (emergencia con rotativo)',
                            'DENTRO DEL PARQUE: 20 km/h (limite fijo para todos los vehiculos)'
                        ]
                    },
                    {
                        title: 'Clasificacion de Severidad',
                        type: 'list',
                        content: [
                            'GRAVE: Exceso superior a 20 km/h - Requiere accion inmediata',
                            'MODERADO: Exceso entre 10-20 km/h - Requiere monitoreo',
                            'LEVE: Exceso entre 1-10 km/h - Variacion aceptable'
                        ]
                    },
                    {
                        title: 'Analisis de Resultados',
                        type: 'text',
                        content: `Se detectaron ${violations.length} excesos de velocidad en el periodo analizado. ${graveViolations.length} fueron clasificados como graves (>20 km/h), ${moderadaViolations.length} como moderados y ${leveViolations.length} como leves. El exceso promedio fue de ${avgExcess.toFixed(2)} km/h. ${violations.filter(v => v.rotativoOn).length} excesos ocurrieron con rotativo encendido durante emergencias.`
                    },
                    {
                        title: 'Comentarios y Recomendaciones',
                        type: 'text',
                        content: generateSpeedAnalysisComment(
                            violations.length,
                            Math.max(...violations.map(v => v.speed - v.speedLimit), 0),
                            violations.reduce((sum, v) => sum + v.speed, 0) / violations.length || 0,
                            Math.max(...violations.map(v => v.speed), 0),
                            violations.filter(v => v.rotativoOn).length
                        )
                    }
                ]
            };

            // ✅ CORRECCIÓN: Pasar opciones de exportación al exportData
            exportData.exportOptions = exportOptions;
            await exportEnhancedTabToPDF(exportData);
            logger.info('PDF de velocidad exportado exitosamente');
        } catch (error) {
            logger.error('Error exportando PDF de velocidad', { error });
            alert('Error al exportar PDF. Por favor, inténtelo de nuevo.');
        }
    }, [violations, exportEnhancedTabToPDF, exportOptions, captureElementEnhanced]);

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
    // ✅ CORRECCIÓN P1: Usar estadísticas del backend si están disponibles (evitar cálculos redundantes)
    const stats = useMemo(() => {
        // ✅ CORRECCIÓN P1: Usar estadísticas del backend si están disponibles
        if (backendStats) {
            return {
                total: backendStats.total || violations.length,
                // ✅ CORRECCIÓN P1: Mapear nombres del backend (graves, moderadas, leves) a nombres del frontend
                grave: backendStats.graves || 0,
                moderada: backendStats.moderadas || 0,
                leve: backendStats.leves || 0,
                withRotativo: backendStats.withRotativo || 0,
                withoutRotativo: backendStats.withoutRotativo || 0,
                avgExcess: backendStats.avgSpeedExcess || 0
            };
        }

        // ✅ Fallback: Calcular desde violations si no hay estadísticas del backend
        const total = violations.length;
        const grave = violations.filter(v => v.violationType === 'grave').length;
        const moderada = violations.filter(v => v.violationType === 'moderada').length;
        const leve = violations.filter(v => v.violationType === 'leve').length;
        const withRotativo = violations.filter(v => v.rotativoOn).length;
        const withoutRotativo = violations.filter(v => !v.rotativoOn).length;

        const avgExcess = violations
            .filter(v => v.violationType === 'grave' || v.violationType === 'moderada' || v.violationType === 'leve')
            .reduce((sum, v) => sum + (v.speed - v.speedLimit), 0) / (grave + moderada + leve || 1);

        return {
            total,
            grave,
            moderada,
            leve,
            withRotativo,
            withoutRotativo,
            avgExcess: Math.round(avgExcess * 10) / 10
        };
    }, [violations, backendStats]);


    if (loading) {
        return (
            <div className="flex items-center justify-center p-8">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-500"></div>
                <span className="ml-2 text-slate-600">Cargando análisis de velocidad...</span>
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
                    <div>
                        <h3 className="font-semibold text-base">Error al cargar datos de velocidad</h3>
                        <p className="text-sm mt-1">{error}</p>
                        <button
                            onClick={loadData}
                            className="mt-3 px-4 py-2 bg-red-600 text-white rounded-lg text-sm font-medium"
                        >
                            Reintentar
                        </button>
                    </div>
                </div>
            </div>
        );
    }

    return (
        <div style={{ padding: '24px 0', backgroundColor: '#ffffff' }}>
            {/* Barra de vehículos y filtros seleccionados */}
            <div style={{ margin: '0 24px 16px 24px' }}>
                <SelectedFiltersBar />
            </div>
            {/* Filtros */}
            <div className="rounded-xl shadow-sm border border-blue-300 p-2" style={{ margin: '4px 24px 0 24px', backgroundColor: '#ffffff' }}>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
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
                                    className={`px-2 py-1 rounded-lg text-xs font-medium flex-1 ${rotativoFilter === filter
                                        ? 'bg-blue-600 text-white'
                                        : 'bg-white text-slate-700 border border-slate-300'
                                        }`}
                                >
                                    {filter === 'all' ? 'Todos' : filter === 'on' ? 'ON' : 'OFF'}
                                </button>
                            ))}
                        </div>
                    </div>

                    {/* Filtro de tipo de violación */}
                    <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                            Clasificación
                        </label>
                        <div className="flex gap-1.5">
                            {(['all', 'grave', 'moderada', 'leve'] as const).map((filter) => (
                                <button
                                    key={filter}
                                    onClick={() => setViolationFilter(filter)}
                                    className={`px-2 py-1 rounded-lg text-xs font-medium flex-1 ${violationFilter === filter
                                        ? 'bg-blue-600 text-white'
                                        : 'bg-white text-slate-700 border border-slate-300'
                                        }`}
                                >
                                    {filter === 'all' ? 'Todos' : filter.charAt(0).toUpperCase() + filter.slice(1)}
                                </button>
                            ))}
                        </div>
                    </div>

                    {/* Filtro de tipo de vía */}
                    <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                            Tipo de Vía
                        </label>
                        <select
                            value={roadTypeFilter}
                            onChange={(e) => setRoadTypeFilter(e.target.value === 'all' ? 'all' : (e.target.value as SpeedViolationRoadType))}
                            className="w-full px-2 py-1 rounded-lg border border-slate-300 text-xs"
                            style={{ backgroundColor: 'white', color: '#000000', height: '28px' }}
                        >
                            <option value="all" style={{ backgroundColor: 'white', color: '#000000' }}>Todas</option>
                            {ROAD_TYPE_OPTIONS.map(option => (
                                <option key={option.value} value={option.value} style={{ backgroundColor: 'white', color: '#000000' }}>
                                    {option.label}
                                </option>
                            ))}
                        </select>
                    </div>
                </div>
            </div>

            {/* Estadísticas */}
            <div className="grid grid-cols-2 md:grid-cols-6 gap-4" style={{ margin: '0 24px' }}>
                <div className="bg-slate-100 rounded-xl shadow-sm border-2 border-slate-300 p-4" style={{ borderColor: 'rgba(100, 116, 139, 0.3)' }}>
                    <div className="text-sm font-medium text-slate-700 mb-1">Total</div>
                    <div className="text-2xl font-bold text-slate-800">{stats.total}</div>
                </div>

                <div
                    className="bg-red-100 rounded-xl shadow-sm border-2 border-red-300 p-4 cursor-pointer hover:bg-red-200 hover:shadow-md transition-all"
                    style={{ borderColor: 'rgba(220, 38, 38, 0.3)' }}
                    onClick={() => stats.grave > 0 && handleCategoryClick('grave')}
                >
                    <div className="flex items-center justify-between mb-1">
                        <div className="flex items-center gap-2">
                            <ExclamationTriangleIcon className="h-4 w-4 text-red-600" />
                            <div className="text-sm font-medium text-red-700">Graves</div>
                        </div>
                        {stats.grave > 0 && (
                            <div className="text-xs text-red-600">👁️</div>
                        )}
                    </div>
                    <div className="text-2xl font-bold text-red-600">{stats.grave}</div>
                    <div className="text-xs text-red-500 mt-1">Exceso &gt;20 km/h</div>
                </div>

                <div
                    className="bg-orange-100 rounded-xl shadow-sm border-2 border-orange-300 p-4 cursor-pointer hover:bg-orange-200 hover:shadow-md transition-all"
                    style={{ borderColor: 'rgba(249, 115, 22, 0.3)' }}
                    onClick={() => stats.moderada > 0 && handleCategoryClick('moderada')}
                >
                    <div className="flex items-center justify-between mb-1">
                        <div className="flex items-center gap-2">
                            <ExclamationTriangleIcon className="h-4 w-4 text-orange-600" />
                            <div className="text-sm font-medium text-orange-700">Moderadas</div>
                        </div>
                        {stats.moderada > 0 && (
                            <div className="text-xs text-orange-600">👁️</div>
                        )}
                    </div>
                    <div className="text-2xl font-bold text-orange-600">{stats.moderada}</div>
                    <div className="text-xs text-orange-500 mt-1">Exceso 10-20 km/h</div>
                </div>

                <div
                    className="bg-yellow-100 rounded-xl shadow-sm border-2 border-yellow-300 p-4 cursor-pointer hover:bg-yellow-200 hover:shadow-md transition-all"
                    style={{ borderColor: 'rgba(234, 179, 8, 0.3)' }}
                    onClick={() => stats.leve > 0 && handleCategoryClick('leve')}
                >
                    <div className="flex items-center justify-between mb-1">
                        <div className="flex items-center gap-2">
                            <ExclamationTriangleIcon className="h-4 w-4 text-yellow-600" />
                            <div className="text-sm font-medium text-yellow-700">Leves</div>
                        </div>
                        {stats.leve > 0 && (
                            <div className="text-xs text-yellow-600">👁️</div>
                        )}
                    </div>
                    <div className="text-2xl font-bold text-yellow-600">{stats.leve}</div>
                    <div className="text-xs text-yellow-500 mt-1">Exceso 1-10 km/h</div>
                </div>

                <div className="bg-blue-100 rounded-xl shadow-sm border-2 border-blue-300 p-4" style={{ borderColor: 'rgba(37, 99, 235, 0.3)' }}>
                    <div className="text-sm font-medium text-blue-700 mb-1">Con Rotativo</div>
                    <div className="text-2xl font-bold text-blue-600">{stats.withRotativo}</div>
                    <div className="text-xs text-blue-500 mt-1">Emergencias</div>
                </div>

                <div className="bg-cyan-100 rounded-xl shadow-sm border-2 border-cyan-300 p-4" style={{ borderColor: 'rgba(6, 182, 212, 0.3)' }}>
                    <div className="text-sm font-medium text-cyan-700 mb-1">Exceso Promedio</div>
                    <div className="text-2xl font-bold text-cyan-600">{stats.avgExcess}</div>
                    <div className="text-xs text-cyan-500 mt-1">km/h</div>
                </div>
            </div>

            {/* Grid de mapa y ranking */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6" style={{ margin: '0 24px' }}>
                {/* Mapa de calor con clustering */}
                <div className="lg:col-span-2">
                    <div className="rounded-xl shadow-sm border border-slate-200 p-6" style={{ backgroundColor: '#ffffff' }}>
                        <div className="flex items-center gap-2 mb-4" style={{ backgroundColor: '#1e3a8a', padding: '12px', borderRadius: '8px' }}>
                            <MapIcon className="h-5 w-5 text-white" />
                            <h3 className="text-lg font-semibold text-white">
                                Mapa de Excesos de Velocidad
                            </h3>
                        </div>

                        <div className="mb-4 flex gap-4 text-sm">
                            <div className="flex items-center gap-2">
                                <div className="w-3 h-3 bg-red-500 rounded-full"></div>
                                <span>Graves (exceso &gt;20 km/h)</span>
                            </div>
                            <div className="flex items-center gap-2">
                                <div className="w-3 h-3 bg-yellow-500 rounded-full"></div>
                                <span>Leves (exceso 1-10 km/h)</span>
                            </div>
                            <div className="flex items-center gap-2">
                                <div className="w-3 h-3 bg-orange-500 rounded-full"></div>
                                <span>Moderadas (exceso 10-20 km/h)</span>
                            </div>
                        </div>

                        <div 
                            ref={mapContainerRef}
                            className={`${isFullscreen ? 'fixed inset-0 z-[9999]' : 'h-[500px]'} rounded-xl border border-slate-300 overflow-hidden`}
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

                                {/* Violaciones con clustering */}
                                <MarkerClusterGroup
                                    chunkedLoading
                                    zoomToBoundsOnClick={false}
                                    spiderfyOnMaxZoom={true}
                                    maxClusterRadius={80}
                                >
                                    {violations
                                    .filter((violation) => {
                                        // ✅ VALIDACIÓN: Filtrar violaciones con coordenadas válidas antes de renderizar
                                        const isValid = violation.lat && violation.lng && 
                                                       !isNaN(violation.lat) && !isNaN(violation.lng) &&
                                                       violation.lat >= 36 && violation.lat <= 44 &&
                                                       violation.lng >= -10 && violation.lng <= 5 &&
                                                       violation.lat !== 0 && violation.lng !== 0;
                                        if (!isValid) {
                                            logger.warn('Violación filtrada por coordenadas inválidas', { 
                                                violationId: violation.id, 
                                                lat: violation.lat, 
                                                lng: violation.lng 
                                            });
                                        }
                                        return isValid;
                                    })
                                    .map((violation) => (
                                        <ViolationMarker
                                            key={`violation-${violation.id}`}
                                            violation={violation}
                                            getViolationColor={getViolationColor}
                                            getRoadTypeText={getRoadTypeText}
                                        />
                                    ))}
                                </MarkerClusterGroup>
                            </MapContainer>
                        </div>
                    </div>
                </div>

                {/* Ranking de tramos con excesos */}
                <div className="lg:col-span-1">
                    <div className="rounded-lg shadow-md border border-slate-200 p-6" style={{ backgroundColor: '#ffffff', display: 'flex', flexDirection: 'column', height: '100%' }}>
                        <h3 className="text-base font-semibold text-white mb-4 border-b border-slate-200 pb-4" style={{ backgroundColor: '#1e3a8a', padding: '16px 24px', borderRadius: '8px 8px 0 0', marginBottom: '16px', flexShrink: 0 }}>
                            🏁 Ranking de Tramos con Excesos
                        </h3>

                        <div className="space-y-3 h-[500px] overflow-y-auto pr-2" style={{ backgroundColor: '#ffffff', flex: '1 1 auto' }}>
                            {criticalZones.length === 0 ? (
                                <div className="text-center py-8 text-slate-500" style={{ backgroundColor: '#ffffff' }}>
                                    <p>No hay tramos críticos para mostrar</p>
                                    {violations.length > 0 ? (
                                        <p className="text-sm mt-2">
                                            Hay {violations.length} exceso(s) pero no se formaron clusters con los filtros actuales.
                                            <br />
                                            Intenta ajustar los filtros para ver más resultados.
                                        </p>
                                    ) : (
                                        <p className="text-sm mt-2">Ajusta los filtros para ver más resultados</p>
                                    )}
                                </div>
                            ) : (
                            criticalZones.map((zone) => (
                                <div
                                    key={zone.rank}
                                    className="border border-slate-200 rounded-xl p-4 cursor-pointer hover:shadow-md transition-all"
                                    style={{ backgroundColor: '#ffffff' }}
                                    onMouseEnter={(e) => e.currentTarget.style.backgroundColor = '#bfdbfe'}
                                    onMouseLeave={(e) => e.currentTarget.style.backgroundColor = '#ffffff'}
                                    onClick={() => handleZoneClick(zone)}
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
                                                    <span>Total violaciones:</span>
                                                    <span className="font-bold">{zone.totalViolations}</span>
                                                </div>

                                                <div className="flex justify-between">
                                                    <span>Exceso promedio:</span>
                                                    <span className="font-bold text-orange-600">{zone.avgExcess} km/h</span>
                                                </div>

                                                <div className="flex gap-2 mt-2">
                                                    <span className="px-2 py-0.5 bg-red-100 text-red-700 rounded-lg text-xs font-medium">
                                                        🔴 {zone.grave}
                                                    </span>
                                                    <span className="px-2 py-0.5 bg-orange-100 text-orange-700 rounded-lg text-xs font-medium">
                                                            🟠 {zone.moderada || 0}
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
                    <div className="rounded-xl shadow-2xl max-w-4xl w-full max-h-[80vh] overflow-hidden flex flex-col" style={{ backgroundColor: '#ffffff' }}>
                        <div className="p-4 border-b border-slate-200">
                            <div className="flex items-center justify-between">
                                <h3 className="text-base font-bold text-slate-800">
                                    Excesos {expandedCategory === 'grave' ? 'Graves' : expandedCategory === 'moderada' ? 'Moderadas' : 'Leves'}
                                </h3>
                                <button
                                    onClick={handleCloseIncidentsModal}
                                    className="text-slate-400 hover:text-slate-600 text-2xl font-bold"
                                >
                                    ×
                                </button>
                            </div>
                            <p className="text-sm text-slate-600 mt-2">
                                Haz clic en cualquier exceso para localizarlo en el mapa
                            </p>
                        </div>
                        <div className="flex-1 overflow-y-auto p-4">
                            <div className="space-y-3">
                                {getIncidentsByCategory(expandedCategory).map((incident, index) => (
                                    <div
                                        key={`incident-${index}`}
                                        className="border border-slate-200 rounded-lg p-4 cursor-pointer hover:shadow-md transition-all"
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
                                                        fallbackText="Ubicación desconocida"
                                                    />
                                                </div>
                                                <div className="text-sm text-slate-600 space-y-1">
                                                    <div className="flex justify-between">
                                                        <span>Vehículo:</span>
                                                        <span className="font-bold">{incident.vehicleName || 'N/A'}</span>
                                                    </div>
                                                    <div className="flex justify-between">
                                                        <span>Fecha/Hora:</span>
                                                        <span className="text-xs font-mono">
                                                            {new Date(incident.timestamp).toLocaleString('es-ES', {
                                                                day: '2-digit',
                                                                month: '2-digit',
                                                                year: 'numeric',
                                                                hour: '2-digit',
                                                                minute: '2-digit'
                                                            })}
                                                        </span>
                                                    </div>
                                                    <div className="flex justify-between">
                                                        <span>Velocidad:</span>
                                                        <span className="font-bold text-red-600">{incident.speed} km/h</span>
                                                    </div>
                                                    <div className="flex justify-between">
                                                        <span>Límite:</span>
                                                        <span className="font-bold">{incident.speedLimit} km/h</span>
                                                    </div>
                                                    <div className="flex justify-between">
                                                        <span>Exceso:</span>
                                                        <span className="font-bold text-orange-600">
                                                            +{(incident.speed - incident.speedLimit).toFixed(1)} km/h
                                                        </span>
                                                    </div>
                                                    <div className="flex justify-between">
                                                        <span>Tipo de vía:</span>
                                                        <span className="font-bold">{getRoadTypeText(incident.roadType)}</span>
                                                    </div>
                                                    <div className="flex justify-between">
                                                        <span>Rotativo:</span>
                                                        <span className="font-bold">
                                                            {incident.rotativoOn ? '✅ ON' : '❌ OFF'}
                                                        </span>
                                                    </div>
                                                    <div className="flex justify-between">
                                                        <span>Coordenadas:</span>
                                                        <span className="text-xs font-mono">
                                                            {incident.lat?.toFixed(6)}, {incident.lng?.toFixed(6)}
                                                        </span>
                                                    </div>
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
        </div>
    );
};

export default SpeedAnalysisTab;

