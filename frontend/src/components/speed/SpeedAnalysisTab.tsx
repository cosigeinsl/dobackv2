import {
    ExclamationTriangleIcon,
    InformationCircleIcon,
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
import { SEVERITY_COLORS_SPEED } from '../../constants/severityColors';
import { useAppMode } from '../../contexts/AppModeContext';
import { useAuth } from '../../contexts/AuthContext';
import { usePDFExportContext } from '../../contexts/PDFExportContext';
import { usePDFExportOptions } from '../../contexts/PDFExportOptionsContext';
import { useDebouncedValue } from '../../hooks/useDebouncedValue';
import { useGlobalFilters } from '../../hooks/useGlobalFilters';
import { usePDFExport } from '../../hooks/usePDFExport';
import { useSpeedData } from '../../hooks/useUnifiedDataLoader';
import { SPEED_ENDPOINTS } from '../../config/api';
import { apiService } from '../../services/api';
import {
    type ChartData,
    EnhancedKPIData,
    EnhancedTabExportData,
    EnhancedTableData
} from '../../services/enhancedPDFExportService';
import { captureMapElement } from '../../services/mapCaptureService';
import { staticMapService } from '../../services/staticMapService';
import { SpeedViolation, SpeedViolationRoadType } from '../../types/deviceControl';
import { getVehicleDisplayName } from '../../utils/displayNames';
import { formatNumber, formatPercentage, formatTimestamp } from '../../utils/formatters';
import { normalizeBackendViolations } from '../../utils/kpiTransformers';
import { logger } from '../../utils/logger';
import { getVehicleParkCenter } from '../../utils/mapHelpers';
import { PDF_SPEED_VIOLATION_LIMITS, PDF_TABLE_LIMITS } from '../../utils/pdfLimits';
import LocationDisplay from '../LocationDisplay';
import SpeedViolationPopup from '../SpeedViolationPopup';
import { PageLoadingMessage } from '../ui/PageLoadingMessage';

/** Generic coordinate validity check: lat ∈ [-90, 90], lng ∈ [-180, 180] */
const isValidCoordinate = (lat: number, lng: number): boolean => {
    if (lat == null || lng == null || isNaN(lat) || isNaN(lng)) return false;
    return lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180;
};
// ✅ P0 CRÍTICO: Usar componentes compartidos en lugar de duplicados locales
import SelectedFiltersBar from '../filters/SelectedFiltersBar';
import { MapControls } from '../maps/MapControls';
import { MapLayerControl } from '../maps/MapLayerControl';
import { MapLegend } from '../maps/MapLegend';
import { MapUpdater } from '../maps/MapUpdater';

interface SpeedAnalysisTabProps {
    /** Modo TV Wall: solo mapa fullscreen */
    tvWallMode?: boolean;
}

/** Fila de ranking de zonas críticas (bootstrap velocidad) */
interface SpeedCriticalZoneRow {
    rank?: number;
    lat: number;
    lng: number;
    totalViolations?: number;
    avgExcess?: number;
    grave?: number;
    moderada?: number;
    leve?: number;
    location?: string;
}

// ✅ P0 CRÍTICO: MapUpdater movido a componente compartido en components/maps/MapUpdater.tsx

// Componente memoizado para marcadores de exceso de velocidad
const ViolationMarker: React.FC<{
    violation: SpeedViolation;
    getViolationColor: (type: string) => string;
    getRoadTypeText: (roadType: string) => string;
    vehicleDisplayName?: string;
}> = React.memo(({ violation, getViolationColor, getRoadTypeText, vehicleDisplayName }) => {
    const violationColor = getViolationColor(violation.violationType);
    const pathOptions = useMemo(() => ({
        color: violationColor,
        fillColor: violationColor,
        fillOpacity: 0.7,
        weight: 2
    }), [violationColor]);

    // ✅ VALIDACIÓN: Solo renderizar si las coordenadas son válidas (después de hooks)
    if (!isValidCoordinate(violation.lat, violation.lng)) {
        logger.warn('Exceso de velocidad con coordenadas inválidas omitida', {
            violationId: violation.id,
            lat: violation.lat,
            lng: violation.lng
        });
        return null;
    }

    return (
        <CircleMarker
            center={[violation.lat, violation.lng]}
            radius={8}
            pathOptions={pathOptions}
        >
            <Popup
                maxWidth={320}
                className="speed-event-popup"
                autoPan={true}
                autoPanPadding={[50, 50]}
                closeOnClick={false}
                autoClose={true}
            >
                <SpeedViolationPopup
                    violation={violation}
                    getRoadTypeText={getRoadTypeText}
                    vehicleDisplayName={vehicleDisplayName}
                />
            </Popup>
            <LeafletTooltip>
                {vehicleDisplayName ?? violation.vehicleName} - {violation.speed} km/h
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

/** Botón para limpiar caché tras regenerar violaciones */
const EmptyStateWithClearCache: React.FC<{ onClearCacheAndRefetch: () => Promise<void> }> = ({ onClearCacheAndRefetch }) => {
    const [loading, setLoading] = useState(false);
    return (
        <div className="mt-4 flex justify-center">
            <button
                type="button"
                onClick={async () => {
                    setLoading(true);
                    try {
                        await onClearCacheAndRefetch();
                    } finally {
                        setLoading(false);
                    }
                }}
                disabled={loading}
                className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-2 text-sm font-medium text-amber-800 hover:bg-amber-100 disabled:opacity-50"
            >
                {loading ? 'Limpiando caché…' : 'Limpiar caché y recargar (tras regenerar)'}
            </button>
        </div>
    );
};

const SpeedAnalysisTab: React.FC<SpeedAnalysisTabProps> = ({ tvWallMode = false }) => {
    const theme = useTheme();
    const isMobile = useMediaQuery(theme.breakpoints.down('md'));
    const listHeight = isMobile ? Math.min(400, typeof window !== 'undefined' ? window.innerHeight - 420 : 400) : 600;
    // ✅ P0 CRÍTICO: Usar useGlobalFilters() en lugar de recibir props
    const { user } = useAuth();
    const { anonymize } = useAppMode();
    const { filters, vehicles: _rawVehicles, filterVersion: _filterVersion, updateTrigger: _updateTrigger } = useGlobalFilters();
    const vehicles = _rawVehicles as Array<{ id?: string; name?: string; identifier?: string; dobackId?: string; parkId?: string; park?: { id?: string; identifier?: string } }>;

    const getViolationVehicleDisplayName = useCallback((v: SpeedViolation) => {
        const vehicle = vehicles.find(ve => ve.id === v.vehicleId || ve.identifier === v.vehicleId);
        return getVehicleDisplayName(
            vehicle ? { id: vehicle.id ?? v.vehicleId, name: vehicle.name } : { id: v.vehicleId, name: v.vehicleName },
            anonymize
        );
    }, [vehicles, anonymize]);

    const _organizationId = user?.organizationId || '';
    const vehicleIds = filters.vehicles && filters.vehicles.length > 0 ? filters.vehicles : undefined;
    const startDate = filters.dateRange?.start;
    const endDate = filters.dateRange?.end;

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

    // ✅ CORRECCIÓN P0: normalizeBackendViolations ahora está en kpiTransformers.ts

    // Estados de filtros
    const [rotativoFilter, setRotativoFilter] = useState<'all' | 'on' | 'off'>('all');
    // ✅ CORRECCIÓN P0: Usar 'moderada' en lugar de 'moderado'
    const [violationFilter, setViolationFilter] = useState<'all' | 'grave' | 'moderada' | 'leve'>('all');
    const [roadTypeFilter, setRoadTypeFilter] = useState<'all' | SpeedViolationRoadType>('all');
    const [selectedZoneRank, setSelectedZoneRank] = useState<number | null>(null);
    type SpeedRankingSort = 'default' | 'total' | 'excess' | 'grave';
    const [speedRankingSort, setSpeedRankingSort] = useState<SpeedRankingSort>('default');

    // ✅ OPTIMIZACIÓN: Debounce para filtros que pueden cambiar rápido
    const debouncedViolationFilter = useDebouncedValue(violationFilter, 300);
    const debouncedRoadTypeFilter = useDebouncedValue(roadTypeFilter, 300);

    // ✅ CORRECCIÓN P0: Usar hook unificado en lugar de estados manuales
    // Estados de datos ahora vienen de useSpeedData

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
    // ✅ CORRECCIÓN P0: Usar 'moderada' en lugar de 'moderado'; incluir 'rotativo' para ver excesos con rotativo
    const [expandedCategory, setExpandedCategory] = useState<'grave' | 'moderada' | 'leve' | 'rotativo' | null>(null);
    const [showIncidentsModal, setShowIncidentsModal] = useState(false);

    // Hook para exportación PDF
    const { exportEnhancedTabToPDF, isExporting: _isExporting, captureElementEnhanced } = usePDFExport();
    const { registerExportFunction, unregisterExportFunction, setIsExporting } = usePDFExportContext();
    const { getOptions } = usePDFExportOptions();

    // ✅ OPTIMIZACIÓN: Usar filtros debounceados en la llamada API
    const {
        violations: violationsData,
        criticalZones: criticalZonesData,
        stats: backendStats,
        summary: _backendSummary,
        isLoading: loading,
        error: queryError,
        refetch: refetchSpeedData
    } = useSpeedData({
        enabled: !!user?.organizationId,
        additionalParams: {
            rotativoOn: rotativoFilter,
            violationType: debouncedViolationFilter,
            ...(debouncedRoadTypeFilter && debouncedRoadTypeFilter !== 'all' ? { roadType: debouncedRoadTypeFilter } : {})
        }
    });

    const typedBackendStats = backendStats as {
        total?: number;
        graves?: number;
        moderadas?: number;
        leves?: number;
        withRotativo?: number;
        withoutRotativo?: number;
        avgSpeedExcess?: number;
    } | undefined;

    const typedViolationsData = violationsData as unknown[] | undefined;
    const typedCriticalZonesData = criticalZonesData as unknown[] | undefined;

    // Extraer datos del hook y normalizar excesos
    const violations = useMemo(() => {
        if (!typedViolationsData || typedViolationsData.length === 0) return [];
        return normalizeBackendViolations(typedViolationsData as SpeedViolation[]);
    }, [typedViolationsData]);

    // eslint-disable-next-line react-hooks/exhaustive-deps -- criticalZonesRaw derived
    const criticalZonesRaw = typedCriticalZonesData || [];
    const criticalZones = useMemo((): SpeedCriticalZoneRow[] => {
        const list = [...criticalZonesRaw] as SpeedCriticalZoneRow[];
        switch (speedRankingSort) {
            case 'total':
                return list.sort((a, b) => (b.totalViolations ?? 0) - (a.totalViolations ?? 0));
            case 'excess':
                return list.sort((a, b) => (b.avgExcess ?? 0) - (a.avgExcess ?? 0));
            case 'grave':
                return list.sort((a, b) => (b.grave ?? 0) - (a.grave ?? 0));
            default:
                return list.sort((a, b) => (a.rank ?? 0) - (b.rank ?? 0));
        }
    }, [criticalZonesRaw, speedRankingSort]);
    const error = queryError ? (queryError instanceof Error ? queryError.message : 'Error desconocido') : null;

    // ✅ ELIMINADO: loadData callback y useEffect - ahora se usa useSpeedData que maneja todo automáticamente

    // Colores de severidad velocidad unificados (mapa = popup = pastillas)
    const getViolationColor = useCallback((violationType: string): string => {
        switch (violationType) {
            case 'grave':
                return SEVERITY_COLORS_SPEED.grave.main;
            case 'moderada':
                return SEVERITY_COLORS_SPEED.moderada.main;
            case 'leve':
                return SEVERITY_COLORS_SPEED.leve.main;
            default:
                return '#9CA3AF';
        }
    }, []);

    // Obtener texto del tipo de vía
    const getRoadTypeText = (roadType: string): string => {
        if (roadType && roadType in ROAD_TYPE_LABELS) {
            return ROAD_TYPE_LABELS[roadType as SpeedViolationRoadType];
        }
        return 'Tipo de vía no identificado';
    };

    // Manejar click en ranking (misma UX que Sesiones: resaltar ítem seleccionado)
    const handleZoneClick = (zone: SpeedCriticalZoneRow) => {
        setSelectedZoneRank(zone.rank ?? null);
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

    // Manejar click en categoría de incidencias (grave, moderada, leve o rotativo)
    const handleCategoryClick = (category: 'grave' | 'moderada' | 'leve' | 'rotativo') => {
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

    // Filtrar incidencias por categoría (grave, moderada, leve o con rotativo)
    const getIncidentsByCategory = (category: 'grave' | 'moderada' | 'leve' | 'rotativo') => {
        if (category === 'rotativo') return violations.filter(v => v.rotativoOn);
        return violations.filter(v => v.violationType === category);
    };

    // Exportar reporte detallado a PDF
    /**
     * Calcula el centro del mapa dinámicamente basado en los excesos
     * Prioridad: 1) Centro de excesos, 2) Parque del vehículo, 3) Madrid centro
     */
    const calculateMapCenter = useCallback((): [number, number] => {
        // 1. Si hay excesos, calcular centro basado en ellos
        if (violations.length > 0) {
            const validViolations = violations.filter(v => v.lat && v.lng && !isNaN(v.lat) && !isNaN(v.lng));
            if (validViolations.length > 0) {
                const avgLat = validViolations.reduce((sum, v) => sum + v.lat, 0) / validViolations.length;
                const avgLng = validViolations.reduce((sum, v) => sum + v.lng, 0) / validViolations.length;
                logger.info('Centro del mapa calculado desde excesos', {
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
        logger.warn('Usando centro por defecto (Madrid centro) - no hay excesos disponibles');
        return [40.5149, -3.7578];
    // eslint-disable-next-line react-hooks/exhaustive-deps -- vehicleIds/vehicles stable for export
    }, [violations]);

    const handleExportPDF = useCallback(async () => {
        const exportOptions = getOptions();
        await new Promise<void>((resolve, reject) => {
            const runExport = () => {
                (async () => {
                    try {
                        // ✅ No bloquear el hilo principal: agregaciones y generación PDF en idle o timeout
                        // ✅ Usar backend stats/summary cuando existan (evitar reduce/filter sobre lista grande)
                        const totalCount = typedBackendStats?.total ?? violations.length;
                        const graveCount = typedBackendStats?.graves ?? violations.filter(v => v.violationType === 'grave').length;
                        const moderadaCount = typedBackendStats?.moderadas ?? violations.filter(v => v.violationType === 'moderada').length;
                        const leveCount = typedBackendStats?.leves ?? violations.filter(v => v.violationType === 'leve').length;
                        const withRotativoCount = typedBackendStats?.withRotativo ?? violations.filter(v => v.rotativoOn).length;
                        const avgExcess = typedBackendStats?.avgSpeedExcess ?? (violations.length > 0
                            ? violations.reduce((sum, v) => sum + (v.speed - v.speedLimit), 0) / violations.length
                            : 0);

                        // Arrays solo para tablas detalladas (filas por exceso)
                        const graveViolations = violations.filter(v => v.violationType === 'grave');
                        const moderadaViolations = violations.filter(v => v.violationType === 'moderada');
                        const leveViolations = violations.filter(v => v.violationType === 'leve');

                        // ✅ CORRECCIÓN: Solo generar KPIs si la opción está habilitada
                        const kpis: EnhancedKPIData[] = exportOptions?.includeKPIs !== false ? [
                            {
                                title: 'Total Excesos Detectados',
                                value: totalCount,
                                category: totalCount > 20 ? 'danger' : 'success',
                                description: 'Total de excesos de velocidad detectados durante el periodo. Incluye todas las clasificaciones segun normativa DGT para vehiculos de emergencia.'
                            },
                            {
                                title: 'Excesos Graves (>20 km/h)',
                                value: graveCount,
                                category: 'danger',
                                description: 'Excesos superiores a 20 km/h sobre el limite permitido. Requieren revision inmediata y pueden indicar necesidad de formacion adicional.'
                            },
                            {
                                title: 'Excesos Moderadas (10-20 km/h)',
                                value: moderadaCount,
                                category: 'warning',
                                description: 'Excesos entre 10-20 km/h. Situaciones de riesgo medio que deben monitorearse para evitar recurrencia.'
                            },
                            {
                                title: 'Excesos Leves (1-10 km/h)',
                                value: leveCount,
                                category: 'success',
                                description: 'Excesos de 1-10 km/h. Variaciones menores que pueden considerarse normales en contexto de emergencias.'
                            },
                            {
                                title: 'Exceso Promedio',
                                value: typeof avgExcess === 'number' ? avgExcess.toFixed(2) : String(avgExcess),
                                unit: 'km/h',
                                category: (typeof avgExcess === 'number' ? avgExcess : 0) > 15 ? 'warning' : 'success',
                                description: 'Promedio de exceso de velocidad en todos los excesos. Indica el nivel general de cumplimiento de límites.'
                            },
                            {
                                title: 'Excesos con Rotativo Encendido',
                                value: withRotativoCount,
                                category: 'info',
                                description: 'Excesos ocurridos durante emergencias con rotativo encendido. Limites mas permisivos segun normativa de vehiculos prioritarios.'
                            }
                        ] : [];

                        const violationsToInclude = exportOptions?.includeAllEvents === true
                            ? violations
                            : violations.slice(0, PDF_SPEED_VIOLATION_LIMITS.MAX_VIOLATIONS_IN_TABLE);

                        const violationsData = violationsToInclude.map(v => ({
                            timestamp: formatTimestamp(v.timestamp), // ✅ Usa función helper con validación
                            vehicleName: getViolationVehicleDisplayName(v) || 'N/A',
                            location: `${v.lat?.toFixed(4)}, ${v.lng?.toFixed(4)}`,
                            speed: v.speed,
                            speedLimit: v.speedLimit,
                            excess: parseFloat((v.speed - v.speedLimit).toFixed(2)),
                            violationType: v.violationType,
                            rotativoOn: v.rotativoOn,
                            roadType: v.roadType,
                            coordinates: { lat: v.lat, lng: v.lng }
                        }));

                        // ✅ CORRECCIÓN: Solo generar tablas si la opción está habilitada
                        const tables: EnhancedTableData[] = [];

                        if (exportOptions?.includeTables !== false) {
                            const totalForPct = totalCount > 0 ? totalCount : 1;
                            tables.push({
                                title: 'Resumen por Severidad',
                                headers: ['Severidad', 'Cantidad', 'Porcentaje'],
                                rows: [
                                    ['Graves (>20 km/h)', formatNumber(graveCount), formatPercentage((graveCount / totalForPct) * 100)],
                                    ['Moderadas (10-20 km/h)', formatNumber(moderadaCount), formatPercentage((moderadaCount / totalForPct) * 100)],
                                    ['Leves (1-10 km/h)', formatNumber(leveCount), formatPercentage((leveCount / totalForPct) * 100)]
                                ],
                                footerText: `Total: ${formatNumber(totalCount)} excesos`,
                                columnWidths: [60, 50, 70]
                            });

                            // Tabla de excesos graves
                            if (graveViolations.length > 0) {
                                const graveRows = graveViolations
                                    .slice(0, exportOptions?.includeAllEvents ? graveViolations.length : PDF_TABLE_LIMITS.MAX_ROWS_IN_TABLE)
                                    .map(v => [
                                        formatTimestamp(v.timestamp),
                                        getViolationVehicleDisplayName(v) || 'N/A',
                                        (v as SpeedViolation & { location?: string }).location || `${v.lat?.toFixed(4)}, ${v.lng?.toFixed(4)}`,
                                        `${v.speed} km/h`,
                                        `${v.speedLimit} km/h`,
                                        `+${(v.speed - v.speedLimit).toFixed(1)} km/h`,
                                        v.rotativoOn ? 'Sí' : 'No'
                                    ]);

                                tables.push({
                                    title: 'Excesos Graves (>20 km/h)',
                                    subtitle: `${graveViolations.length} exceso(s) grave(s) detectado(s)`,
                                    headers: ['Fecha/Hora', 'Vehículo', 'Ubicación', 'Velocidad', 'Límite', 'Exceso', 'Rotativo'],
                                    rows: graveRows,
                                    footerText: exportOptions?.includeAllEvents ? `Total: ${formatNumber(graveViolations.length)} excesos graves` : `Mostrando ${Math.min(PDF_TABLE_LIMITS.MAX_ROWS_IN_TABLE, graveViolations.length)} de ${formatNumber(graveViolations.length)} excesos graves`,
                                    columnWidths: [35, 30, 40, 20, 20, 20, 15]
                                });
                            }

                            // Tabla de excesos moderados
                            if (moderadaViolations.length > 0) {
                                const moderadaRows = moderadaViolations
                                    .slice(0, exportOptions?.includeAllEvents ? moderadaViolations.length : PDF_TABLE_LIMITS.MAX_ROWS_IN_TABLE)
                                    .map(v => [
                                        formatTimestamp(v.timestamp),
                                        getViolationVehicleDisplayName(v) || 'N/A',
                                        (v as SpeedViolation & { location?: string }).location || `${v.lat?.toFixed(4)}, ${v.lng?.toFixed(4)}`,
                                        `${v.speed} km/h`,
                                        `${v.speedLimit} km/h`,
                                        `+${(v.speed - v.speedLimit).toFixed(1)} km/h`,
                                        v.rotativoOn ? 'Sí' : 'No'
                                    ]);

                                tables.push({
                                    title: 'Excesos Moderados (10-20 km/h)',
                                    subtitle: `${moderadaViolations.length} exceso(s) moderado(s) detectado(s)`,
                                    headers: ['Fecha/Hora', 'Vehículo', 'Ubicación', 'Velocidad', 'Límite', 'Exceso', 'Rotativo'],
                                    rows: moderadaRows,
                                    footerText: exportOptions?.includeAllEvents ? `Total: ${formatNumber(moderadaViolations.length)} excesos moderados` : `Mostrando ${Math.min(PDF_TABLE_LIMITS.MAX_ROWS_IN_TABLE, moderadaViolations.length)} de ${formatNumber(moderadaViolations.length)} excesos moderados`,
                                    columnWidths: [35, 30, 40, 20, 20, 20, 15]
                                });
                            }

                            // Tabla de excesos leves
                            if (leveViolations.length > 0) {
                                const leveRows = leveViolations
                                    .slice(0, exportOptions?.includeAllEvents ? leveViolations.length : PDF_TABLE_LIMITS.MAX_ROWS_IN_TABLE)
                                    .map(v => [
                                        formatTimestamp(v.timestamp),
                                        getViolationVehicleDisplayName(v) || 'N/A',
                                        (v as SpeedViolation & { location?: string }).location || `${v.lat?.toFixed(4)}, ${v.lng?.toFixed(4)}`,
                                        `${v.speed} km/h`,
                                        `${v.speedLimit} km/h`,
                                        `+${(v.speed - v.speedLimit).toFixed(1)} km/h`,
                                        v.rotativoOn ? 'Sí' : 'No'
                                    ]);

                                tables.push({
                                    title: 'Excesos Leves (1-10 km/h)',
                                    subtitle: `${leveViolations.length} exceso(s) leve(s) detectado(s)`,
                                    headers: ['Fecha/Hora', 'Vehículo', 'Ubicación', 'Velocidad', 'Límite', 'Exceso', 'Rotativo'],
                                    rows: leveRows,
                                    footerText: exportOptions?.includeAllEvents ? `Total: ${formatNumber(leveViolations.length)} excesos leves` : `Mostrando ${Math.min(PDF_TABLE_LIMITS.MAX_ROWS_IN_TABLE, leveViolations.length)} de ${formatNumber(leveViolations.length)} excesos leves`,
                                    columnWidths: [35, 30, 40, 20, 20, 20, 15]
                                });
                            }

                            // Tabla de análisis por vehículo
                            const vehicleStats = violations.reduce((acc, v) => {
                                const vehicle = getViolationVehicleDisplayName(v) || 'Desconocido';
                                if (!acc[vehicle]) {
                                    acc[vehicle] = { total: 0, grave: 0, moderada: 0, leve: 0, avgExcess: 0, excessSum: 0 };
                                }
                                acc[vehicle].total++;
                                acc[vehicle].excessSum += (v.speed - v.speedLimit);
                                if (v.violationType === 'grave') acc[vehicle].grave++;
                                else if (v.violationType === 'moderada') acc[vehicle].moderada++;
                                else if (v.violationType === 'leve') acc[vehicle].leve++;
                                return acc;
                            }, {} as Record<string, { total: number; grave: number; moderada: number; leve: number; avgExcess: number; excessSum: number }>);

                            if (Object.keys(vehicleStats).length > 0) {
                                type RowStats = { total: number; grave: number; moderada: number; leve: number; avgExcess: number; excessSum: number };
                                const vehicleRows = (Object.entries(vehicleStats) as [string, RowStats][])
                                    .sort((a, b) => b[1].total - a[1].total)
                                    .map(([vehicle, stats]: [string, RowStats]) => {
                                        const avgExcess = stats.total > 0 ? (stats.excessSum / stats.total) : 0;
                                        return [
                                            vehicle,
                                            stats.total.toString(),
                                            stats.grave.toString(),
                                            stats.moderada.toString(),
                                            stats.leve.toString(),
                                            `${avgExcess.toFixed(1)} km/h`
                                        ];
                                    });

                                tables.push({
                                    title: 'Resumen por Vehículo',
                                    subtitle: 'Distribución de excesos según vehículo',
                                    headers: ['Vehículo', 'Total', 'Graves', 'Moderadas', 'Leves', 'Exceso Promedio'],
                                    rows: vehicleRows,
                                    footerText: `Total vehículos: ${formatNumber(vehicleRows.length)}`,
                                    columnWidths: [40, 15, 15, 15, 15, 20]
                                });
                            }
                        }

                        // Incluir gráficas si la opción no está desactivada (por defecto sí; respeta Exportación Avanzada)
                        const charts: ChartData[] = [];
                        if (exportOptions?.includeCharts !== false && captureElementEnhanced) {
                            try {
                                // Capturar gráfica de distribución por tipo
                                const typeChartImage = await captureElementEnhanced('speed-type-chart-canvas', 2);
                                if (typeChartImage) {
                                    charts.push({
                                        type: 'bar',
                                        title: 'Distribución por Tipo de Exceso',
                                        subtitle: 'Número de excesos según severidad',
                                        data: [],
                                        image: typeChartImage
                                    });
                                }

                                // Capturar gráfica de análisis por vehículo
                                const vehicleChartImage = await captureElementEnhanced('speed-vehicle-chart-canvas', 2);
                                if (vehicleChartImage) {
                                    charts.push({
                                        type: 'bar',
                                        title: 'Análisis por Vehículo',
                                        subtitle: 'Excesos por vehículo',
                                        data: [],
                                        image: vehicleChartImage
                                    });
                                }
                            } catch (error) {
                                logger.warn('Error capturando gráficas para PDF de velocidad', { error });
                            }
                        }

                        // Capturar mapa si se solicita: servicio unificado (html2canvas + fallback), luego mapa estático
                        let mapImage: string | null = null;
                        if (exportOptions?.includeMaps) {
                            const mapWrapper = document.querySelector('#speed-analysis-map-pdf');
                            const mapElement = (mapWrapper?.querySelector('.leaflet-container') ?? document.querySelector('.leaflet-container')) as HTMLElement | null;
                            mapImage = await captureMapElement(mapElement, { backgroundColor: '#e5e7eb' });
                            if (!mapImage) {
                                const center = calculateMapCenter();
                                mapImage = await staticMapService.getStaticImage({
                                    center,
                                    zoom: violations.length > 0 ? 13 : 12,
                                    width: 800,
                                    height: 500,
                                    markers: violations.filter(v => v.lat != null && v.lng != null).map(v => ({ lat: v.lat as number, lng: v.lng as number }))
                                });
                                if (mapImage) logger.info('Mapa de velocidad generado con mapa estatico del backend');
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
                                center: calculateMapCenter(), // ✅ Calcula dinámicamente basado en excesos
                                zoom: violations.length > 0 ? 13 : 12, // ✅ Zoom más cercano si hay excesos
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
                                    content: `Se detectaron ${totalCount} excesos de velocidad en el periodo analizado. ${graveCount} fueron clasificados como graves (>20 km/h), ${moderadaCount} como moderados y ${leveCount} como leves. El exceso promedio fue de ${(typeof avgExcess === 'number' ? avgExcess : 0).toFixed(2)} km/h. ${withRotativoCount} excesos ocurrieron con rotativo encendido durante emergencias.`
                                },
                                {
                                    title: 'Comentarios y Recomendaciones',
                                    type: 'text',
                                    content: generateSpeedAnalysisComment(
                                        totalCount,
                                        violations.length > 0 ? Math.max(...violations.map(v => v.speed - v.speedLimit), 0) : 0,
                                        violations.length > 0 ? violations.reduce((sum, v) => sum + v.speed, 0) / violations.length : 0,
                                        violations.length > 0 ? Math.max(...violations.map(v => v.speed), 0) : 0,
                                        withRotativoCount
                                    )
                                }
                            ]
                        };

                        // ✅ CORRECCIÓN: Pasar opciones de exportación al exportData
                        // Si exportOptions está definido, usarlo tal cual (puede tener valores false)
                        // Si no está definido, usar valores por defecto (todo true)
                        exportData.exportOptions = exportOptions ? { ...exportOptions } : {
                            includeKPIs: true,
                            includeCharts: true,
                            includeMaps: true,
                            includeEvents: true,
                            includeTables: true,
                            includeAllEvents: false,
                            includeOperationalKeys: false,
                            includeFullDayMap: false,
                            includeSessionAnalysis: false
                        };
                        await exportEnhancedTabToPDF(exportData);
                        logger.info('PDF de velocidad exportado exitosamente');
                        resolve();
                    } catch (error) {
                        logger.error('Error exportando PDF de velocidad', { error });
                        toast.error('Error al exportar PDF. Por favor, inténtelo de nuevo.');
                        reject(error);
                    }
                })();
            };
            if (typeof requestIdleCallback !== 'undefined') {
                requestIdleCallback(runExport, { timeout: 4000 });
            } else {
                setTimeout(runExport, 0);
            }
        });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- calculateMapCenter/getViolationVehicleDisplayName stable
    }, [violations, backendStats, exportEnhancedTabToPDF, getOptions, captureElementEnhanced]);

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
        if (typedBackendStats) {
            return {
                total: typedBackendStats.total || violations.length,
                // ✅ CORRECCIÓN P1: Mapear nombres del backend (graves, moderadas, leves) a nombres del frontend
                grave: typedBackendStats.graves || 0,
                moderada: typedBackendStats.moderadas || 0,
                leve: typedBackendStats.leves || 0,
                withRotativo: typedBackendStats.withRotativo || 0,
                withoutRotativo: typedBackendStats.withoutRotativo || 0,
                avgExcess: typedBackendStats.avgSpeedExcess || 0
            };
        }

        // ✅ Fallback: Calcular desde violations si no hay estadísticas del backend
        const total = violations.length;
        const grave = violations.filter(v => v.violationType === 'grave').length;
        const moderada = violations.filter(v => v.violationType === 'moderada').length;
        const leve = violations.filter(v => v.violationType === 'leve').length;

        logger.debug('📊 Estadísticas de Velocidad calculadas', {
            total,
            grave,
            moderada,
            leve,
            violationsSample: violations.slice(0, 5).map(v => ({
                id: v.id,
                violationType: v.violationType,
                speed: v.speed,
                speedLimit: v.speedLimit
            }))
        });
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
        if (tvWallMode) {
            return (
                <div className="flex h-full w-full items-center justify-center bg-slate-900 text-slate-400">
                    Cargando excesos de velocidad…
                </div>
            );
        }
        return (
            <PageLoadingMessage
                message="Preparando análisis de velocidad"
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
                    <div>
                        <h3 className="font-semibold text-base">Error al cargar datos de velocidad</h3>
                        <p className="text-sm mt-1">{error}</p>
                        <button
                            onClick={() => refetchSpeedData()}
                            className="mt-3 px-4 py-2 bg-red-600 text-white rounded-lg text-sm font-medium"
                        >
                            Reintentar
                        </button>
                    </div>
                </div>
            </div>
        );
    }

    if (tvWallMode) {
        return (
            <div className="h-full w-full" data-tour="velocidad-mapa">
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
                        {violations
                            .filter((v) => isValidCoordinate(v.lat, v.lng))
                            .map((violation) => (
                                <ViolationMarker
                                    key={`violation-${violation.id}`}
                                    violation={violation}
                                    getViolationColor={getViolationColor}
                                    getRoadTypeText={getRoadTypeText}
                                    vehicleDisplayName={getViolationVehicleDisplayName(violation)}
                                />
                            ))}
                    </MarkerClusterGroup>
                </MapContainer>
            </div>
        );
    }

    const hasFilters = vehicleIds && vehicleIds.length > 0 && (startDate || endDate);
    const emptyMsg = violations.length === 0
        ? (!hasFilters
            ? 'Selecciona al menos un vehículo y un rango de fechas para ver excesos de velocidad.'
            : 'No hay excesos de velocidad para los filtros seleccionados. Prueba otro rango de fechas o vehículos.')
        : undefined;

    return (
        <div className="min-h-0 bg-slate-50 p-3">
            {/* Barra de vehículos y filtros seleccionados */}
            <div className="mb-2">
                <SelectedFiltersBar emptyStateMessage={emptyMsg} />
            </div>

            {/* Alerta para limpiar caché cuando no hay datos pero sí filtros (igual que antes) */}
            {violations.length === 0 && hasFilters && (
                <div className="mb-2">
                    <EmptyStateWithClearCache
                        onClearCacheAndRefetch={async () => {
                            try {
                                await apiService.get(SPEED_ENDPOINTS.CLEAR_CACHE);
                                toast.success('Caché limpiada. Recargando...');
                                await refetchSpeedData();
                            } catch (err) {
                                toast.error(err instanceof Error ? err.message : 'Error al limpiar caché');
                            }
                        }}
                    />
                </div>
            )}

            {/* Filtros (mismo lenguaje visual que Panel de Control y Puntos Negros) */}
            <div className="rounded-lg border border-slate-100 bg-white p-2 shadow-[0_1px_2px_rgba(0,0,0,0.04)] mb-2" data-tour="velocidad-filters">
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
                                    className={`px-2 py-2.5 min-h-[44px] rounded-lg text-xs font-medium flex-1 ${rotativoFilter === filter
                                        ? 'bg-blue-600 text-white'
                                        : 'bg-white text-slate-700 border border-slate-300'
                                        }`}
                                >
                                    {filter === 'all' ? 'Todos' : filter === 'on' ? 'ON' : 'OFF'}
                                </button>
                            ))}
                        </div>
                    </div>

                    {/* Filtro de tipo de exceso */}
                    <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                            Clasificación
                        </label>
                        <div className="flex gap-1.5">
                            {(['all', 'grave', 'moderada', 'leve'] as const).map((filter) => (
                                <button
                                    key={filter}
                                    onClick={() => setViolationFilter(filter)}
                                    className={`px-2 py-2.5 min-h-[44px] rounded-lg text-xs font-medium flex-1 ${violationFilter === filter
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
                            className="w-full px-2 py-2.5 min-h-[44px] rounded-lg border border-slate-300 text-xs"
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
            <div className="grid grid-cols-2 md:grid-cols-6 gap-4">
                <div className="rounded-lg border border-slate-100 bg-white p-4 shadow-[0_1px_3px_rgba(0,0,0,0.06)]">
                    <div className="flex items-center gap-1.5 text-sm font-medium text-slate-700 mb-1">
                        Total
                        <span
                            title="Episodios: excesos cercanos en tiempo se agrupan en uno. En Sesiones y Visor se muestran violaciones individuales."
                            className="cursor-help"
                        >
                            <InformationCircleIcon className="h-4 w-4 text-slate-400" />
                        </span>
                    </div>
                    <div className="text-2xl font-bold text-slate-800">{stats.total}</div>
                </div>

                <div
                    className="bg-red-50 rounded-lg border border-red-100 p-4 cursor-pointer hover:bg-red-100 hover:shadow-[0_1px_3px_rgba(0,0,0,0.06)] transition-all"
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
                    className="bg-orange-50 rounded-lg border border-orange-100 p-4 cursor-pointer hover:bg-orange-100 hover:shadow-[0_1px_3px_rgba(0,0,0,0.06)] transition-all"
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
                    className="bg-amber-50 rounded-lg border border-amber-100 p-4 cursor-pointer hover:bg-amber-100 hover:shadow-[0_1px_3px_rgba(0,0,0,0.06)] transition-all"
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

                <div
                    className="bg-blue-50 rounded-lg border border-blue-100 p-4 cursor-pointer hover:bg-blue-100 hover:shadow-[0_1px_3px_rgba(0,0,0,0.06)] transition-all"
                    onClick={() => stats.withRotativo > 0 && handleCategoryClick('rotativo')}
                >
                    <div className="flex items-center justify-between mb-1">
                        <div className="text-sm font-medium text-blue-700">Con Rotativo</div>
                        {stats.withRotativo > 0 && (
                            <div className="text-xs text-blue-600">👁️</div>
                        )}
                    </div>
                    <div className="text-2xl font-bold text-blue-600">{stats.withRotativo}</div>
                    <div className="text-xs text-blue-500 mt-1">Emergencias</div>
                </div>

                <div className="rounded-lg border border-cyan-100 bg-cyan-50 p-4 shadow-[0_1px_3px_rgba(0,0,0,0.06)]">
                    <div className="text-sm font-medium text-cyan-700 mb-1">Exceso Promedio</div>
                    <div className="text-2xl font-bold text-cyan-600">{stats.avgExcess}</div>
                    <div className="text-xs text-cyan-500 mt-1">km/h</div>
                </div>
            </div>

            {/* Grid de mapa y ranking (mismo lenguaje visual que Panel de Control) */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 lg:min-h-[600px]">
                {/* Mapa de calor con clustering */}
                <div className="lg:col-span-2" data-tour="velocidad-mapa">
                    <div className="rounded-lg border border-slate-100 bg-white p-4 h-full flex flex-col shadow-[0_1px_3px_rgba(0,0,0,0.06)] min-h-[320px] lg:min-h-[600px]">
                        <div className="flex items-center gap-2 mb-3 px-4 py-3 rounded-t-lg text-white text-sm font-semibold uppercase tracking-wide" style={{ backgroundColor: '#1e3a8a' }}>
                            <MapIcon className="h-4 w-4 text-white" />
                            <h3 className="text-sm font-semibold uppercase tracking-wide text-white">
                                Mapa de Excesos de Velocidad
                            </h3>
                        </div>

                        <div className="mb-3 flex gap-4 text-sm flex-wrap">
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
                            id="speed-analysis-map-pdf"
                            ref={mapContainerRef}
                            className={`${isFullscreen ? 'fixed inset-0 z-[9999]' : 'h-[300px] lg:h-[500px]'} rounded-lg border border-slate-100 overflow-hidden`}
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

                                {/* Excesos con clustering */}
                                <MarkerClusterGroup
                                    chunkedLoading
                                    zoomToBoundsOnClick={false}
                                    spiderfyOnMaxZoom={true}
                                    maxClusterRadius={80}
                                >
                                    {violations
                                        .filter((violation) => {
                                            const valid = isValidCoordinate(violation.lat, violation.lng);
                                            if (!valid) {
                                                logger.warn('Exceso filtrado por coordenadas inválidas', {
                                                    violationId: violation.id,
                                                    lat: violation.lat,
                                                    lng: violation.lng
                                                });
                                            }
                                            return valid;
                                        })
                                        .map((violation) => (
                                            <ViolationMarker
                                                key={`violation-${violation.id}`}
                                                violation={violation}
                                                getViolationColor={getViolationColor}
                                                getRoadTypeText={getRoadTypeText}
                                                vehicleDisplayName={getViolationVehicleDisplayName(violation)}
                                            />
                                        ))}
                                </MarkerClusterGroup>
                            </MapContainer>
                        </div>
                    </div>
                </div>

                {/* Ranking de tramos con excesos */}
                <div className="lg:col-span-1" data-tour="velocidad-ranking">
                    <div className="rounded-lg border border-slate-100 bg-white p-4 h-full flex flex-col shadow-[0_1px_3px_rgba(0,0,0,0.06)] min-h-[280px] lg:min-h-[600px]">
                        <div className="mb-3 flex-shrink-0">
                            <h3 className="text-sm font-semibold uppercase tracking-wide text-white px-4 py-3 rounded-t-lg" style={{ backgroundColor: '#1e3a8a' }}>
                                🏁 Ranking de Tramos con Excesos
                            </h3>
                            <select
                                value={speedRankingSort}
                                onChange={(e) => setSpeedRankingSort(e.target.value as SpeedRankingSort)}
                                className="w-full px-2 py-2.5 min-h-[44px] text-xs border border-slate-300 rounded-md bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                                style={{ fontSize: '0.75rem' }}
                            >
                                <option value="default">Orden: Por defecto (ranking)</option>
                                <option value="total">Orden: Total excesos</option>
                                <option value="excess">Orden: Exceso promedio</option>
                                <option value="grave">Orden: Graves</option>
                            </select>
                        </div>

                        {criticalZones.length === 0 ? (
                            <div className="text-center py-8 text-slate-500">
                                {violations.length > 0 ? (
                                    <p className="text-sm">
                                        {violations.length} exceso{violations.length !== 1 ? 's' : ''} sin clusters con los filtros actuales. Ajusta los filtros para ver más resultados.
                                    </p>
                                ) : (
                                    <div className="text-sm">
                                        <p>No hay excesos de velocidad para mostrar</p>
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
                                    itemCount={criticalZones.length}
                                    itemSize={118}
                                    width="100%"
                                    style={{ paddingRight: '8px' }}
                                >
                                    {({ index, style }) => {
                                        const zone = criticalZones[index];
                                        const isSelected = selectedZoneRank === zone.rank;
                                        return (
                                            <div style={{ ...style, padding: '0 8px 8px 0' }}>
                                                <div
                                                    key={zone.rank}
                                                    className={`border rounded-lg p-2 cursor-pointer transition-all ${isSelected
                                                        ? 'border-blue-500 bg-blue-50 shadow-md'
                                                        : 'border-slate-200 bg-white hover:shadow-md hover:border-blue-300 hover:-translate-y-0.5'
                                                        }`}
                                                    style={{ minHeight: '98px' }}
                                                    onClick={() => handleZoneClick(zone)}
                                                >
                                                    <div className="flex items-start gap-2">
                                                        <div className={`text-xl font-bold flex-shrink-0 ${zone.rank === 1 ? 'text-yellow-500' :
                                                            zone.rank === 2 ? 'text-slate-400' :
                                                                zone.rank === 3 ? 'text-amber-600' :
                                                                    'text-slate-600'
                                                            }`}>
                                                            {zone.rank}
                                                        </div>

                                                        <div className="flex-1 min-w-0">
                                                            <div className="font-semibold text-slate-800 mb-1 text-sm truncate" title={zone.location}>
                                                                <LocationDisplay
                                                                    lat={zone.lat}
                                                                    lng={zone.lng}
                                                                    fallbackText={zone.location}
                                                                />
                                                            </div>

                                                            {/* Solo desglose por severidad 🔵 Vel - con etiquetas leves, moderadas, graves */}
                                                            <div className="mt-1 pt-1 border-t border-slate-200">
                                                                <div className="flex items-center gap-1.5 flex-wrap">
                                                                    <span className="text-xs text-slate-500">🔵 Vel:</span>
                                                                    {(zone.grave || 0) > 0 && (
                                                                        <span className="px-1.5 py-0.5 rounded text-xs font-medium flex items-center gap-0.5" style={{ backgroundColor: SEVERITY_COLORS_SPEED.grave.bg, color: SEVERITY_COLORS_SPEED.grave.main, border: `1px solid ${SEVERITY_COLORS_SPEED.grave.border}` }}>
                                                                            <div className="w-2 h-2 rounded-full flex-shrink-0" style={{ backgroundColor: SEVERITY_COLORS_SPEED.grave.main }}></div>
                                                                            graves {zone.grave}
                                                                        </span>
                                                                    )}
                                                                    {(zone.moderada || 0) > 0 && (
                                                                        <span className="px-1.5 py-0.5 rounded text-xs font-medium flex items-center gap-0.5" style={{ backgroundColor: SEVERITY_COLORS_SPEED.moderada.bg, color: SEVERITY_COLORS_SPEED.moderada.main, border: `1px solid ${SEVERITY_COLORS_SPEED.moderada.border}` }}>
                                                                            <div className="w-2 h-2 rounded-full flex-shrink-0" style={{ backgroundColor: SEVERITY_COLORS_SPEED.moderada.main }}></div>
                                                                            moderadas {zone.moderada || 0}
                                                                        </span>
                                                                    )}
                                                                    {(zone.leve || 0) > 0 && (
                                                                        <span className="px-1.5 py-0.5 rounded text-xs font-medium flex items-center gap-0.5" style={{ backgroundColor: SEVERITY_COLORS_SPEED.leve.bg, color: SEVERITY_COLORS_SPEED.leve.main, border: `1px solid ${SEVERITY_COLORS_SPEED.leve.border}` }}>
                                                                            <div className="w-2 h-2 rounded-full flex-shrink-0" style={{ backgroundColor: SEVERITY_COLORS_SPEED.leve.main }}></div>
                                                                            leves {zone.leve || 0}
                                                                        </span>
                                                                    )}
                                                                    {zone.totalViolations === 0 && (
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
                    aria-labelledby="modal-excesos-title"
                >
                    <div
                        className="rounded-xl shadow-2xl max-w-4xl w-full max-h-[min(60vh,calc(100vh-8rem))] overflow-hidden flex flex-col flex-shrink-0"
                        style={{ backgroundColor: '#ffffff' }}
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="p-4 border-b border-slate-200 flex-shrink-0">
                            <div className="flex items-center justify-between gap-3">
                                <h3 id="modal-excesos-title" className="text-base font-bold text-slate-800">
                                    {expandedCategory === 'rotativo' ? 'Excesos con Rotativo' : `Excesos ${expandedCategory === 'grave' ? 'Graves' : expandedCategory === 'moderada' ? 'Moderadas' : 'Leves'}`}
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
                                Haz clic en cualquier exceso para localizarlo en el mapa
                            </p>
                        </div>
                        <div className="flex-1 overflow-y-auto p-4">
                            <div className="space-y-3">
                                {getIncidentsByCategory(expandedCategory).map((incident, index) => (
                                    <div
                                        key={`incident-${index}`}
                                        className="border border-slate-200 rounded-lg p-4 cursor-pointer hover:shadow-md hover:-translate-y-0.5 transition-all duration-200"
                                        style={{ backgroundColor: '#ffffff' }}
                                        onMouseEnter={(e) => e.currentTarget.style.backgroundColor = '#bfdbfe'}
                                        onMouseLeave={(e) => e.currentTarget.style.backgroundColor = '#ffffff'}
                                        onClick={() => handleIncidentClick(incident)}
                                    >
                                        <div className="flex items-start gap-3">
                                            <div className={`text-2xl font-bold ${expandedCategory === 'grave' ? 'text-red-600' :
                                                expandedCategory === 'moderada' ? 'text-orange-600' :
                                                    expandedCategory === 'rotativo' ? 'text-blue-600' : 'text-yellow-600'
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
                                                        <span className="font-bold">{getViolationVehicleDisplayName(incident) || 'N/A'}</span>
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

