import html2canvas from 'html2canvas';
import { jsPDF } from 'jspdf';
import { formatDate, formatDateTime, formatSeverityLabel, formatTimeOnly } from '../utils/formatters';
import { compressImage } from '../utils/imageCompression';
import { logger } from '../utils/logger';
// ✅ CORRECCIÓN P1: Importar límites unificados para PDFs
import {
    PDF_BLACKSPOT_LIMITS,
    PDF_EVENT_LIMITS,
    PDF_GENERAL_LIMITS,
    PDF_SPEED_VIOLATION_LIMITS,
    PDF_TABLE_LIMITS,
    PDF_VEHICLE_LIMITS
} from '../utils/pdfLimits';
// ✅ NUEVO: Importar utilidades de versión y metadatos
import { formatFullDate, generateReportId, getSystemVersion } from '../utils/report/getSystemVersion';
import { GEOCODING_ENDPOINTS } from '../config/api';
import type { PDFExportOptions } from '../types/pdfExport';
import { pdfTheme } from './pdfExport/theme';
import { renderEnhancedCover as renderCoverImpl } from './pdfExport/renderCover';
import { renderMapFallback as renderMapFallbackImpl } from './pdfExport/renderMap';
import { renderSectionHeader } from './pdfExport/renderSectionHeader';
import { PDF_CHART_BLOCK_HEIGHT_MM, PDF_CHART_HEIGHT_MM, PAGE_FOOTER_ZONE_MM } from './pdfExport/constants';
import { removeEmojis } from './pdfExport/utils';

/** Opciones con campos internos/legacy (calidad/resolución) no expuestos en la UI; el servicio aplica defaults si no vienen */
type InternalExportOptions = PDFExportOptions & { lightMode?: boolean; imageQuality?: number; mapResolution?: 'high' | 'medium' | 'low' };

// ===========================
// INTERFACES MEJORADAS
// ===========================

export interface EnhancedTabExportData {
    tabName: string;
    tabIndex: number;
    subtitle?: string;
    description?: string;

    // Datos principales
    kpis: EnhancedKPIData[];
    sections?: PDFSection[];

    // Elementos visuales
    mapData?: MapExportData;
    charts?: ChartData[];
    tables?: EnhancedTableData[];

    // Datos específicos por módulo
    speedViolations?: SpeedViolationDetail[];
    blackSpots?: BlackSpotDetail[];
    timelineEvents?: TimelineEvent[];

    // Metadatos
    filters?: FilterData;
    appliedFilters?: Record<string, string>;
    generatedBy?: string;
    reportId?: string; // ✅ NUEVO: ID único del reporte
    generatedAt?: Date; // ✅ NUEVO: Fecha de generación
    organizationName?: string; // ✅ NUEVO: Nombre de organización

    /** Opciones de exportación (tipo unificado en types/pdfExport). */
    exportOptions?: PDFExportOptions;
}

export interface EnhancedKPIData {
    title: string;
    value: string | number;
    unit?: string;
    subtitle?: string;
    description?: string; // Explicación detallada del KPI
    icon?: string; // Emoji o carácter
    colorClass?: string;
    trend?: 'up' | 'down' | 'stable';
    trendValue?: string;
    category?: 'success' | 'warning' | 'danger' | 'info';
}

export interface PDFSection {
    title: string;
    type: 'text' | 'list' | 'grid' | 'highlight' | 'analysis';
    content: string | string[] | Record<string, unknown>;
    icon?: string;
    colorAccent?: string;
}

export interface SpeedViolationDetail {
    timestamp: string;
    vehicleName: string;
    vehicleIdentifier?: string; // ✅ Identificador numérico (ej: "44.11")
    vehicleLicensePlate?: string; // ✅ Matrícula del vehículo
    location: string;
    speed: number;
    speedLimit: number;
    excess: number;
    // ✅ CORRECCIÓN P0: Estandarizar a 'moderada' (consistente con backend)
    violationType: 'grave' | 'moderada' | 'leve';
    rotativoOn: boolean;
    roadType: string;
    coordinates?: { lat: number; lng: number };
}

export interface BlackSpotDetail {
    rank: number;
    location: string;
    totalEvents: number;
    grave: number;
    moderada: number;
    leve: number;
    frequency: number;
    dominantSeverity: string;
    coordinates?: { lat: number; lng: number };
}

interface GeocodableItem {
    location?: string;
    coordinates?: { lat: number; lng: number };
    [key: string]: unknown;
}

interface GeocodeResult {
    success: boolean;
    address: string;
}

interface VehicleViolationStat {
    vehicleName: string;
    total: number;
    grave: number;
    moderada: number;
    leve: number;
    avgExcess: number;
}

interface StabilityEventItem {
    severity?: string;
    timestamp?: string;
    type?: string;
    location?: string;
    lat?: number;
    lng?: number;
    si?: number | string;
    lateralAccel?: number;
    lateral_accel?: number;
    ax?: number;
    longitudinalAccel?: number;
    longitudinal_accel?: number;
    ay?: number;
}

export interface TimelineEvent {
    timestamp: string;
    type: string;
    severity: string;
    description: string;
    vehicleName?: string;
    location?: string;
}

export interface EnhancedTableData {
    title: string;
    subtitle?: string;
    headers: string[];
    rows: unknown[][];
    columnWidths?: number[]; // Porcentajes de ancho para cada columna
    highlightRows?: number[]; // Índices de filas a resaltar
    footerText?: string;
}

export interface MapExportData {
    type: 'heatmap' | 'speed' | 'route' | 'hotspots';
    center: [number, number];
    zoom: number;
    points: number;
    image?: string;
    legend?: string[];
}

export interface ChartData {
    type: 'bar' | 'line' | 'pie' | 'donut';
    title: string;
    subtitle?: string;
    data: unknown[];
    image?: string;
}

export interface FilterData {
    vehicle?: string;
    dateRange?: { start: string; end: string };
    organization?: string;
    company?: string;
}

export interface DualComparatorSessionData {
    label: 'A' | 'B';
    sessionId: string;
    vehicleName: string;
    date: string;
    startTime: string;
    endTime: string;
    duration: string;
    metrics: {
        distance: number;
        durationSeconds: number;
        avgSpeed: number;
        maxSpeed: number;
        rotativoPercentage: number;
        totalEvents: number;
        stabilityEvents: number;
        speedViolations: number;
    };
    events: {
        stabilityEvents: Array<{ timestamp: string; type: string; severity: string; si?: number }>;
        speedViolations: Array<{ timestamp: string; speed: number; limit: number; excess: number; roadType?: string }>;
        geofenceEvents: Array<{ timestamp: string; action: string; geofenceName: string }>;
    };
    routePoints?: Array<{ lat: number; lng: number }>;
    charts?: {
        speedSeries?: number[];
        siSeries?: number[];
        eventDistribution?: {
            stability: number;
            speed: number;
            geofence: number;
        };
    };
}

export interface DualComparatorExportData {
    sessionA: DualComparatorSessionData;
    sessionB: DualComparatorSessionData;
    mapImage?: string;
    exportOptions?: PDFExportOptions;
    conclusions?: string[];
    recommendations?: string[];
    generatedAt?: Date;
}

// ===========================
// SERVICIO MEJORADO
// ===========================

class EnhancedPDFExportService {
    // Colores del tema
    private readonly colors = {
        primary: [30, 58, 138] as [number, number, number],
        secondary: [71, 85, 105] as [number, number, number],
        accent: [59, 130, 246] as [number, number, number],
        success: [34, 197, 94] as [number, number, number],
        warning: [251, 146, 60] as [number, number, number],
        danger: [239, 68, 68] as [number, number, number],
        info: [59, 130, 246] as [number, number, number],
        light: [248, 250, 252] as [number, number, number],
        border: [226, 232, 240] as [number, number, number],
        text: [15, 23, 42] as [number, number, number],
        textSecondary: [100, 116, 139] as [number, number, number]
    };

    /**
     * Captura un elemento HTML como imagen (alta calidad)
     * ✅ CORRECCIÓN P1: Soporte para calidad configurable
     */
    async captureElement(elementId: string, scale = 2, quality = 0.95): Promise<string | null> {
        try {
            const element = document.getElementById(elementId);
            if (!element) {
                logger.warn('Elemento no encontrado para captura', { elementId });
                return null;
            }

            // Guardar estilos originales
            const originalVisibility = (element as HTMLElement).style.visibility;
            const originalPosition = (element as HTMLElement).style.position;
            const originalLeft = (element as HTMLElement).style.left;
            const originalTop = (element as HTMLElement).style.top;
            const originalOpacity = (element as HTMLElement).style.opacity;
            const originalPointerEvents = (element as HTMLElement).style.pointerEvents;

            // Hacer visible temporalmente para captura
            (element as HTMLElement).style.visibility = 'visible';
            (element as HTMLElement).style.position = 'fixed';
            (element as HTMLElement).style.left = '0px';
            (element as HTMLElement).style.top = '0px';
            (element as HTMLElement).style.opacity = '1';
            (element as HTMLElement).style.pointerEvents = 'none';
            (element as HTMLElement).style.zIndex = '-9999';

            // Esperar a que Chart.js termine de renderizar
            await new Promise(resolve => setTimeout(resolve, 500));

            const canvas = await html2canvas(element, {
                scale,
                useCORS: true,
                logging: false,
                backgroundColor: '#ffffff',
                allowTaint: true,
                removeContainer: true,
                windowWidth: element.scrollWidth || 800,
                windowHeight: element.scrollHeight || 600
            });

            // Restaurar estilos originales
            (element as HTMLElement).style.visibility = originalVisibility;
            (element as HTMLElement).style.position = originalPosition;
            (element as HTMLElement).style.left = originalLeft;
            (element as HTMLElement).style.top = originalTop;
            (element as HTMLElement).style.opacity = originalOpacity;
            (element as HTMLElement).style.pointerEvents = originalPointerEvents;
            (element as HTMLElement).style.zIndex = '';

            return canvas.toDataURL('image/png', quality);
        } catch (error) {
            logger.error('Error capturando elemento', { elementId, error });
            return null;
        }
    }

    /**
     * Geocodifica ubicaciones antes de generar el PDF
     * ✅ OPTIMIZADO: Paralelización, cache y opción rápida
     */
    private async geocodeLocations(items: GeocodableItem[], options?: { fastMode?: boolean }): Promise<GeocodableItem[]> {
        const _fastMode = options?.fastMode ?? false;
        const geocodedItems: GeocodableItem[] = [];

        // ✅ Cache de geocodificaciones en localStorage
        const cacheKey = 'dobacksoft_geocode_cache';
        const getCache = (): Map<string, string> => {
            try {
                const cached = localStorage.getItem(cacheKey);
                if (cached) {
                    const parsed = JSON.parse(cached);
                    return new Map(parsed);
                }
            } catch (error) {
                logger.warn('Error leyendo cache de geocodificación', { error });
            }
            return new Map();
        };

        const setCache = (cache: Map<string, string>) => {
            try {
                const serialized = Array.from(cache.entries());
                localStorage.setItem(cacheKey, JSON.stringify(serialized));
            } catch (error) {
                logger.warn('Error guardando cache de geocodificación', { error });
            }
        };

        const cache = getCache();
        const itemsToGeocode: Array<{ item: GeocodableItem; index: number; cacheKey: string }> = [];

        // Preparar items que necesitan geocodificación
        items.forEach((item, index) => {
            let geocodedLocation = item.location;
            // ✅ CORRECCIÓN: Mejorar detección de coordenadas sin geocodificar
            const isCoordinatePattern = /^-?\d+\.?\d*,?\s*-?\d+\.?\d*$/.test(item.location || '') ||
                /^\d+\.\d+,?\s*-?\d+\.\d+$/.test(item.location || '');
            const needsGeocoding = item.coordinates && isCoordinatePattern;

            if (needsGeocoding) {
                // ✅ CORRECCIÓN: Validar coordinates antes de acceder a lat/lng
                if (item.coordinates &&
                    typeof item.coordinates.lat === 'number' &&
                    typeof item.coordinates.lng === 'number' &&
                    !isNaN(item.coordinates.lat) &&
                    !isNaN(item.coordinates.lng)) {
                    const cacheKey = `${item.coordinates.lat.toFixed(4)},${item.coordinates.lng.toFixed(4)}`;
                    const cached = cache.get(cacheKey);

                    if (cached) {
                        // ✅ Usar cache si existe
                        geocodedLocation = cached;
                    } else {
                        // ✅ CORRECCIÓN: Forzar geocodificación si location es solo coordenadas (no usar fastMode)
                        // Si la ubicación es solo coordenadas, siempre geocodificar para obtener dirección
                        itemsToGeocode.push({ item, index, cacheKey });
                    }
                } else {
                    // Si no hay coordenadas válidas, mantener la ubicación original o usar un valor por defecto
                    logger.warn('Coordenadas inválidas para geocodificación', { item, index });
                    geocodedLocation = item.location || 'Ubicación no disponible';
                }
            }

            geocodedItems.push({
                ...item,
                location: geocodedLocation
            });
        });

        // ✅ CORRECCIÓN: Geocodificar SIEMPRE si hay items que necesitan geocodificación (ignorar fastMode para coordenadas)
        if (itemsToGeocode.length > 0) {
            logger.info(`Geocodificando ${itemsToGeocode.length} ubicaciones usando backend con caché...`);

            // Preparar coordenadas para el batch
            const coordinates = itemsToGeocode.map(({ item }) => ({
                lat: item.coordinates.lat,
                lng: item.coordinates.lng
            }));

            try {
                // Llamar al endpoint batch del backend (máximo 100 por request)
                const MAX_BATCH_SIZE = 100;
                for (let i = 0; i < coordinates.length; i += MAX_BATCH_SIZE) {
                    const batch = coordinates.slice(i, i + MAX_BATCH_SIZE);

                    // ✅ CORRECCIÓN: Retry logic para geocodificación fallida
                    let retries = 2;
                    let success = false;
                    let response: Response | null = null;

                    while (retries > 0 && !success) {
                        try {
                            response = await fetch(GEOCODING_ENDPOINTS.REVERSE_BATCH, {
                                method: 'POST',
                                headers: {
                                    'Content-Type': 'application/json',
                                },
                                body: JSON.stringify({ coordinates: batch })
                            });

                            if (response.ok) {
                                success = true;
                            } else if (retries > 1) {
                                logger.warn(`Error en geocodificación batch (intento ${3 - retries}), reintentando...`, { status: response.status });
                                await new Promise(resolve => setTimeout(resolve, 1000)); // Esperar 1 segundo antes de reintentar
                                retries--;
                            } else {
                                retries = 0;
                            }
                        } catch (fetchError) {
                            if (retries > 1) {
                                logger.warn(`Error de red en geocodificación (intento ${3 - retries}), reintentando...`, { error: fetchError });
                                await new Promise(resolve => setTimeout(resolve, 1000));
                                retries--;
                            } else {
                                retries = 0;
                            }
                        }
                    }

                    if (response && response.ok) {
                        const data = await response.json();

                        if (data.results && Array.isArray(data.results)) {
                            // Mapear resultados a los items correspondientes
                            data.results.forEach((result: GeocodeResult, resultIndex: number) => {
                                const originalIndex = i + resultIndex;
                                if (originalIndex < itemsToGeocode.length) {
                                    const { index, cacheKey } = itemsToGeocode[originalIndex];

                                    if (result.success && result.address) {
                                        geocodedItems[index].location = result.address;
                                        cache.set(cacheKey, result.address);
                    } else {
                        // ✅ CORRECCIÓN: Si falla, usar formato "Coordenadas: lat, lng" en lugar de solo números
                        const item = itemsToGeocode[originalIndex].item;
                        if (item.coordinates && typeof item.coordinates.lat === 'number' && typeof item.coordinates.lng === 'number') {
                            geocodedItems[index].location = `Coordenadas: ${item.coordinates.lat.toFixed(4)}, ${item.coordinates.lng.toFixed(4)}`;
                        } else {
                            geocodedItems[index].location = 'Ubicación no disponible';
                        }
                        logger.warn('Geocodificación fallida, usando coordenadas formateadas', { 
                            lat: item.coordinates?.lat, 
                            lng: item.coordinates?.lng,
                            originalLocation: item.location
                        });
                    }
                                }
                            });

                            logger.debug(`Batch ${Math.floor(i / MAX_BATCH_SIZE) + 1} completado: ${data.cached}/${data.total} desde caché`);
                        }
                    } else {
                        logger.warn('Error en geocodificación batch después de reintentos', { status: response?.status });
                        // Fallback: usar coordenadas formateadas con validación
                        batch.forEach((_, batchIndex) => {
                            const originalIndex = i + batchIndex;
                            if (originalIndex < itemsToGeocode.length) {
                                const { index, item } = itemsToGeocode[originalIndex];
                                if (item.coordinates && typeof item.coordinates.lat === 'number' && typeof item.coordinates.lng === 'number') {
                                    geocodedItems[index].location = `Coordenadas: ${item.coordinates.lat.toFixed(4)}, ${item.coordinates.lng.toFixed(4)}`;
                                } else {
                                    geocodedItems[index].location = 'Ubicación no disponible';
                                }
                            }
                        });
                    }
                }

                // Guardar cache actualizado en localStorage (backup)
                setCache(cache);
                logger.info(`Geocodificación completada. ${cache.size} ubicaciones en cache local.`);
            } catch (error) {
                logger.error('Error en geocodificación batch', { error });
                // Fallback: usar coordenadas formateadas para todos con validación
                itemsToGeocode.forEach(({ item, index }) => {
                    if (item.coordinates && typeof item.coordinates.lat === 'number' && typeof item.coordinates.lng === 'number') {
                        geocodedItems[index].location = `Coordenadas: ${item.coordinates.lat.toFixed(4)}, ${item.coordinates.lng.toFixed(4)}`;
                    } else {
                        geocodedItems[index].location = item.location || 'Ubicación no disponible';
                    }
                });
            }
        }

        return geocodedItems;
    }

    /**
     * Sincroniza las ubicaciones geocodificadas de blackSpots a las tablas que tienen columna Ubicación.
     * Las tablas se construyen antes de geocodificar, por lo que sus filas tienen coordenadas o nombres sin convertir.
     */
    private syncGeocodedLocationsToTables(
        blackSpots: BlackSpotDetail[],
        tables?: EnhancedTableData[]
    ): void {
        if (!tables || tables.length === 0 || !blackSpots.length) return;

        const locationByRank = new Map<number, string>();
        blackSpots.forEach(spot => {
            locationByRank.set(spot.rank, spot.location || 'Ubicación no disponible');
        });

        tables.forEach(table => {
            if (!table.headers || !table.rows) return;
            const ubicationIndex = table.headers.findIndex(h =>
                typeof h === 'string' && (h.toLowerCase().includes('ubicación') || h.toLowerCase().includes('ubicacion'))
            );
            if (ubicationIndex < 0) return;

            table.rows.forEach((row: unknown[]) => {
                if (Array.isArray(row) && row.length > ubicationIndex) {
                    const rank = row[0];
                    const geocoded = locationByRank.get(Number(rank));
                    if (geocoded) {
                        row[ubicationIndex] = geocoded;
                    }
                }
            });
        });
    }

    /**
     * Genera PDF mejorado con diseño profesional
     */
    async generateEnhancedTabPDF(exportData: EnhancedTabExportData): Promise<void> {
        try {
            logger.info('Generando PDF mejorado', { tabName: exportData.tabName });

            // ✅ VALIDACIÓN MEJORADA: Verificar que hay datos para generar PDF
            const hasKPIs = exportData.kpis && exportData.kpis.length > 0;
            const hasSpeedViolations = exportData.speedViolations && exportData.speedViolations.length > 0;
            const hasBlackSpots = exportData.blackSpots && exportData.blackSpots.length > 0;
            const hasTables = exportData.tables && exportData.tables.length > 0;
            const hasCharts = exportData.charts && exportData.charts.length > 0;
            const hasMap = exportData.mapData && exportData.mapData.image;
            const hasSections = exportData.sections && exportData.sections.length > 0;

            // ✅ MEJORA: Validación más detallada con información específica
            if (!hasKPIs && !hasSpeedViolations && !hasBlackSpots && !hasTables && !hasCharts && !hasMap && !hasSections) {
                const errorMessage = `No hay datos disponibles para generar el PDF de "${exportData.tabName}".\n\n` +
                    `Por favor, verifique:\n` +
                    `- Que haya datos en el período seleccionado\n` +
                    `- Que los filtros aplicados no estén excluyendo todos los datos\n` +
                    `- Que las opciones de exportación estén configuradas correctamente`;
                logger.warn('Intento de generar PDF sin datos', { 
                    tabName: exportData.tabName,
                    exportOptions: exportData.exportOptions,
                    hasKPIs,
                    hasSpeedViolations,
                    hasBlackSpots,
                    hasTables,
                    hasCharts,
                    hasMap,
                    hasSections
                });
                throw new Error(errorMessage);
            }

            // ✅ MEJORA: Validar que los datos críticos estén presentes
            if (!exportData.tabName || exportData.tabName.trim() === '') {
                logger.warn('PDF generado sin nombre de pestaña válido');
                exportData.tabName = 'Reporte General';
            }

            // ✅ Red de seguridad: aplicar límites unificados (pdfLimits) para evitar PDFs excesivamente grandes
            if (exportData.speedViolations && exportData.speedViolations.length > PDF_SPEED_VIOLATION_LIMITS.MAX_VIOLATIONS_IN_TABLE) {
                exportData.speedViolations = exportData.speedViolations.slice(0, PDF_SPEED_VIOLATION_LIMITS.MAX_VIOLATIONS_IN_TABLE);
                logger.debug('speedViolations truncadas al límite', { limit: PDF_SPEED_VIOLATION_LIMITS.MAX_VIOLATIONS_IN_TABLE });
            }
            if (exportData.blackSpots && exportData.blackSpots.length > PDF_BLACKSPOT_LIMITS.MAX_BLACKSPOTS_IN_TABLE) {
                exportData.blackSpots = exportData.blackSpots.slice(0, PDF_BLACKSPOT_LIMITS.MAX_BLACKSPOTS_IN_TABLE);
                logger.debug('blackSpots truncados al límite', { limit: PDF_BLACKSPOT_LIMITS.MAX_BLACKSPOTS_IN_TABLE });
            }
            if (exportData.timelineEvents && exportData.timelineEvents.length > PDF_EVENT_LIMITS.MAX_EVENTS_IN_TABLE) {
                exportData.timelineEvents = exportData.timelineEvents.slice(0, PDF_EVENT_LIMITS.MAX_EVENTS_IN_TABLE);
                logger.debug('timelineEvents truncados al límite', { limit: PDF_EVENT_LIMITS.MAX_EVENTS_IN_TABLE });
            }
            if (exportData.tables) {
                for (const table of exportData.tables) {
                    if (table.rows.length > PDF_TABLE_LIMITS.MAX_ROWS_IN_TABLE) {
                        table.rows = table.rows.slice(0, PDF_TABLE_LIMITS.MAX_ROWS_IN_TABLE);
                        logger.debug('Tabla truncada al límite de filas', { title: table.title, limit: PDF_TABLE_LIMITS.MAX_ROWS_IN_TABLE });
                    }
                }
            }

            // Calidad/resolución por defecto (opciones legacy no expuestas en UI)
            const internalOpts = (exportData.exportOptions || {}) as InternalExportOptions;
            const lightMode = internalOpts.lightMode ?? false;
            const _imageQuality = internalOpts.imageQuality ?? (lightMode ? 0.7 : 0.85);
            const _mapResolution = internalOpts.mapResolution ?? (lightMode ? 'medium' : 'high');

            // GEOCODIFICAR ubicaciones antes de generar PDF
            // ✅ OPTIMIZADO: Usar modo rápido si hay muchos items (>50) o en modo ligero
            const useFastMode = lightMode || (exportData.speedViolations?.length || 0) > 50 || (exportData.blackSpots?.length || 0) > 50;

            if (exportData.speedViolations && exportData.speedViolations.length > 0) {
                logger.info(`Geocodificando ${exportData.speedViolations.length} ubicaciones de excesos de velocidad...`, { fastMode: useFastMode });
                exportData.speedViolations = await this.geocodeLocations(exportData.speedViolations, { fastMode: useFastMode });
            }

            if (exportData.blackSpots && exportData.blackSpots.length > 0) {
                logger.info(`Geocodificando ${exportData.blackSpots.length} ubicaciones de puntos negros...`, { fastMode: useFastMode });
                exportData.blackSpots = await this.geocodeLocations(exportData.blackSpots, { fastMode: useFastMode });
                // Sincronizar ubicaciones geocodificadas a las tablas de detalle (mismas fuentes, mismas ubicaciones)
                this.syncGeocodedLocationsToTables(exportData.blackSpots, exportData.tables);
            }

            // ✅ NUEVO: Añadir metadatos si no están presentes
            if (!exportData.reportId) {
                exportData.reportId = generateReportId();
            }
            if (!exportData.generatedAt) {
                exportData.generatedAt = new Date();
            }

            const pdf = new jsPDF({
                orientation: 'portrait',
                unit: 'mm',
                format: 'a4',
                compress: true
            });

            const pageWidth = pdf.internal.pageSize.getWidth();
            const pageHeight = pdf.internal.pageSize.getHeight();
            const margin = 15;
            const contentWidth = pageWidth - (2 * margin);
            let yPosition = margin;

            // ===== PORTADA MEJORADA =====
            yPosition = this.renderEnhancedCover(pdf, exportData, pageWidth, yPosition);

            // ===== ÍNDICE (si hay secciones múltiples) - EN LA MISMA PÁGINA =====
            if (this.shouldAddIndex(exportData)) {
                // ✅ CORRECCIÓN: Renderizar índice en la misma página después de la portada
                yPosition += 10; // Espacio entre portada e índice
                yPosition = this.renderIndex(pdf, exportData, margin, yPosition);
            }

            // ===== PÁGINA PRINCIPAL =====
            pdf.addPage();
            yPosition = margin;

            // Función auxiliar para saltos de página (zona del pie unificada)
            const checkPageBreak = (requiredHeight: number): boolean => {
                if (yPosition + requiredHeight > pageHeight - margin - PAGE_FOOTER_ZONE_MM) {
                    pdf.addPage();
                    yPosition = margin;
                    return true;
                }
                return false;
            };

            // Forzar nueva página para que la sección empiece al principio (no en medio ni al final)
            const forceNewPageForSection = (): void => {
                if (yPosition > margin) {
                    pdf.addPage();
                    yPosition = margin;
                }
            };

            // ✅ CORRECCIÓN: Obtener opciones de exportación desde exportData
            const opts = (exportData.exportOptions || {}) as InternalExportOptions;
            const includeKPIs = opts.includeKPIs !== false;
            const includeCharts = opts.includeCharts !== false;
            const includeMaps = opts.includeMaps !== false;
            const includeEvents = opts.includeEvents !== false;
            const includeTables = opts.includeTables !== false;
            const includeAllEvents = opts.includeAllEvents === true;

            // ✅ CORRECCIÓN: Filtrar datos ANTES de renderizar según opciones
            if (!includeCharts) {
                exportData.charts = [];
            }
            if (!includeMaps) {
                exportData.mapData = undefined;
            }
            if (!includeEvents) {
                exportData.speedViolations = [];
                exportData.blackSpots = [];
                exportData.timelineEvents = [];
            }
            if (!includeTables) {
                exportData.tables = [];
            }
            if (!includeKPIs) {
                exportData.kpis = [];
            }

            // ===== RESUMEN EJECUTIVO =====
            // ✅ CORRECCIÓN: Solo mostrar resumen ejecutivo si hay algún contenido según las opciones
            const hasAnyContent = 
                (includeKPIs && exportData.kpis && exportData.kpis.length > 0) ||
                (includeEvents && exportData.speedViolations && exportData.speedViolations.length > 0) ||
                (includeEvents && exportData.blackSpots && exportData.blackSpots.length > 0) ||
                (includeTables && exportData.tables && exportData.tables.length > 0) ||
                (includeCharts && exportData.charts && exportData.charts.length > 0) ||
                (includeMaps && exportData.mapData && exportData.mapData.image) ||
                (exportData.sections && exportData.sections.length > 0); // Secciones siempre se incluyen (información contextual)
            
            if (hasAnyContent) {
                yPosition = this.renderExecutiveSummary(pdf, exportData, margin, contentWidth, yPosition, checkPageBreak);
            } else {
                logger.warn('No hay contenido para generar PDF según las opciones seleccionadas', { 
                    exportOptions: opts,
                    hasKPIs: !!exportData.kpis?.length,
                    hasSpeedViolations: !!exportData.speedViolations?.length,
                    hasBlackSpots: !!exportData.blackSpots?.length,
                    hasTables: !!exportData.tables?.length,
                    hasCharts: !!exportData.charts?.length,
                    hasMap: !!exportData.mapData?.image,
                    hasSections: !!exportData.sections?.length
                });
            }

            // ===== KPIS DETALLADOS =====
            // ✅ CORRECCIÓN: Mostrar todos los KPIs (el filtro anterior solo aplicaba a ciertos módulos)
            if (includeKPIs && exportData.kpis && exportData.kpis.length > 0) {
                checkPageBreak(60);
                yPosition += 5; // ✅ MEJORA: Espaciado antes de KPIs
                // ✅ NUEVO: Mostrar todos los KPIs sin filtrar (cada módulo ya prepara sus KPIs relevantes)
                yPosition = this.renderEnhancedKPIs(pdf, exportData.kpis, margin, contentWidth, yPosition, checkPageBreak);
                yPosition += 10; // ✅ MEJORA: Espaciado después de KPIs
            }

            // ===== CONTENIDO ESPECÍFICO POR MÓDULO =====
            if (includeEvents && exportData.speedViolations && exportData.speedViolations.length > 0) {
                forceNewPageForSection(); // Velocidad siempre al inicio de página
                checkPageBreak(80);
                yPosition += 5; // ✅ MEJORA: Espaciado antes de sección
                yPosition = this.renderSpeedViolationsSection(pdf, exportData.speedViolations, margin, contentWidth, yPosition, checkPageBreak, includeAllEvents);

                // ✅ NUEVO: Tablas separadas por tipo de exceso
                checkPageBreak(100);
                yPosition += 5; // ✅ MEJORA: Espaciado antes de tablas
                yPosition = this.renderSpeedViolationsByType(pdf, exportData.speedViolations, margin, contentWidth, yPosition, checkPageBreak, pageHeight);
                yPosition += 10; // ✅ MEJORA: Espaciado después de sección
            }

            // Puntos negros: no renderizar ranking/tarjetas individuales; ir directo de KPIs a mapa
            // (las tablas de detalle por severidad se muestran en TABLAS MEJORADAS)

            // ===== MAPA =====
            if (includeMaps && exportData.mapData) {
                checkPageBreak(130);
                yPosition += 5; // ✅ MEJORA: Espaciado antes de mapa
                yPosition = await this.renderMap(pdf, exportData.mapData, margin, contentWidth, yPosition, opts);
                yPosition += 10; // ✅ MEJORA: Espaciado después de mapa
            }

            // ===== SECCIONES PERSONALIZADAS =====
            if (exportData.sections && exportData.sections.length > 0) {
                for (const section of exportData.sections) {
                    checkPageBreak(40);
                    yPosition += 5; // ✅ MEJORA: Espaciado antes de cada sección
                    yPosition = this.renderSection(pdf, section, margin, contentWidth, yPosition, checkPageBreak);
                    yPosition += 8; // ✅ MEJORA: Espaciado después de cada sección
                }
            }

            // ===== TABLAS MEJORADAS =====
            // Excluir tablas duplicadas de velocidad cuando ya se renderizaron en renderSpeedViolationsByType
            const tablesToRender = (includeTables && exportData.tables && exportData.tables.length > 0)
                ? (exportData.speedViolations && exportData.speedViolations.length > 0
                    ? exportData.tables.filter(t => {
                        const title = (t.title || '').toLowerCase();
                        return !title.includes('excesos graves') && !title.includes('excesos moderados') &&
                            !title.includes('excesos leves') && !title.includes('resumen por severidad') &&
                            !title.includes('resumen por vehiculo') && !title.includes('resumen por vehículo');
                    })
                    : exportData.tables)
                : [];
            if (tablesToRender.length > 0) {
                for (const table of tablesToRender) {
                    checkPageBreak(60);
                    yPosition += 5; // ✅ MEJORA: Espaciado antes de cada tabla
                    yPosition = this.renderEnhancedTable(pdf, table, margin, contentWidth, yPosition, checkPageBreak, pageHeight);
                    yPosition += 10; // ✅ MEJORA: Espaciado después de cada tabla
                }
            }

            // ===== GRÁFICAS =====
            if (includeCharts && exportData.charts && exportData.charts.length > 0) {
                for (const chart of exportData.charts) {
                    checkPageBreak(PDF_CHART_BLOCK_HEIGHT_MM);
                    yPosition += 5;
                    try {
                        yPosition = await this.renderChart(pdf, chart, margin, contentWidth, yPosition);
                    } catch (err) {
                        logger.warn('Error renderizando gráfica en PDF, usando fallback', { chartTitle: chart.title, error: err });
                        yPosition = this.renderChartFallback(pdf, chart.title, margin, contentWidth, yPosition);
                    }
                    yPosition += 10;
                }
            }

            // ===== PIE DE PÁGINA EN TODAS LAS PÁGINAS =====
            this.addFooterToAllPages(pdf, exportData, pageWidth, pageHeight, margin);

            // ===== GUARDAR PDF =====
            const fileName = this.generateFileName(exportData);
            pdf.save(fileName);

            logger.info('PDF mejorado generado exitosamente', { tabName: exportData.tabName, fileName });
        } catch (error) {
            const errorMessage = error instanceof Error ? error.message : String(error);
            logger.error('Error generando PDF mejorado', { 
                error: errorMessage,
                stack: error instanceof Error ? error.stack : undefined,
                tabName: exportData.tabName,
                exportOptions: exportData.exportOptions
            });
            
            // ✅ MEJORA: Intentar generar PDF mínimo con mensaje de error en lugar de fallar completamente
            try {
                const minimalPdf = new jsPDF({
                    orientation: 'portrait',
                    unit: 'mm',
                    format: 'a4',
                    compress: true
                });
                
                const pageWidth = minimalPdf.internal.pageSize.getWidth();
                const _pageHeight = minimalPdf.internal.pageSize.getHeight();
                const margin = 15;
                
                // Portada de error
                minimalPdf.setFillColor(...this.colors.danger);
                minimalPdf.rect(0, 0, pageWidth, 60, 'F');
                minimalPdf.setFontSize(20);
                minimalPdf.setTextColor(255, 255, 255);
                minimalPdf.text('Error Generando PDF', pageWidth / 2, 30, { align: 'center' });
                
                minimalPdf.setFontSize(12);
                minimalPdf.setTextColor(...this.colors.text);
                minimalPdf.text(`No se pudo generar el PDF de "${exportData.tabName}"`, margin, 80);
                minimalPdf.text(`Error: ${errorMessage}`, margin, 90);
                minimalPdf.text('Por favor, intente nuevamente o contacte al soporte técnico.', margin, 100);
                
                const fileName = `DobackSoft_Error_${new Date().toISOString().split('T')[0]}.pdf`;
                minimalPdf.save(fileName);
                
                logger.warn('PDF de error generado como fallback', { fileName });
            } catch (fallbackError) {
                logger.error('Error incluso generando PDF de fallback', { fallbackError });
            }
            
            throw error;
        }
    }

    // ===========================
    // MÉTODOS DE RENDERIZADO
    // ===========================

    private renderEnhancedCover(pdf: jsPDF, exportData: EnhancedTabExportData, pageWidth: number, yPosition: number): number {
        return renderCoverImpl(pdf, exportData, pageWidth, yPosition, pdfTheme);
    }

    private shouldAddIndex(exportData: EnhancedTabExportData): boolean {
        const sectionsCount = (exportData.sections?.length || 0) +
            (exportData.speedViolations?.length || 0 > 0 ? 1 : 0) +
            (exportData.blackSpots?.length || 0 > 0 ? 1 : 0) +
            (exportData.tables?.length || 0) +
            (exportData.charts?.length || 0);
        return sectionsCount > 3;
    }

    private renderIndex(pdf: jsPDF, exportData: EnhancedTabExportData, margin: number, yPosition: number): number {
        pdf.setFontSize(18);
        pdf.setTextColor(...this.colors.text);
        pdf.text('INDICE DE CONTENIDOS', margin, yPosition);

        yPosition += 12;
        pdf.setDrawColor(...this.colors.border);
        pdf.line(margin, yPosition, pdf.internal.pageSize.getWidth() - margin, yPosition);
        yPosition += 8;

        pdf.setFontSize(10);
        pdf.setTextColor(...this.colors.secondary);

        let indexNum = 1;

        // KPIs
        if (exportData.kpis && exportData.kpis.length > 0) {
            pdf.text(`${indexNum}. Metricas Principales`, margin + 3, yPosition);
            yPosition += 6;
            indexNum++;
        }

        // Contenido específico
        if (exportData.speedViolations && exportData.speedViolations.length > 0) {
            pdf.text(`${indexNum}. Analisis de Excesos de Velocidad`, margin + 3, yPosition);
            yPosition += 6;
            indexNum++;
        }

        if (exportData.blackSpots && exportData.blackSpots.length > 0) {
            pdf.text(`${indexNum}. Desglose de Zonas Criticas`, margin + 3, yPosition);
            yPosition += 6;
            indexNum++;
        }

        // Mapas
        if (exportData.mapData) {
            pdf.text(`${indexNum}. Visualizacion Geografica`, margin + 3, yPosition);
            yPosition += 6;
            indexNum++;
        }

        // Secciones personalizadas
        if (exportData.sections) {
            exportData.sections.forEach(section => {
                // Remover emojis del título
                const cleanTitle = removeEmojis(section.title);
                pdf.text(`${indexNum}. ${cleanTitle}`, margin + 3, yPosition);
                yPosition += 6;
                indexNum++;
            });
        }

        return yPosition;
    }

    // Método helper para remover emojis y caracteres especiales
    private renderExecutiveSummary(
        pdf: jsPDF,
        exportData: EnhancedTabExportData,
        margin: number,
        contentWidth: number,
        yPosition: number,
        checkPageBreak: (height: number) => boolean,
        _includeAllEvents = false
    ): number {
        const summary = this.generateExecutiveSummary(exportData);
        const summaryLines = pdf.splitTextToSize(summary, contentWidth - 10);
        const lineHeight = 5;
        const boxHeight = Math.max(30, 14 + summaryLines.length * lineHeight);
        checkPageBreak(boxHeight + 5);

        // Caja de resumen ejecutivo (altura dinámica)
        pdf.setFillColor(254, 249, 235); // Amarillo suave
        pdf.roundedRect(margin, yPosition, contentWidth, boxHeight, 3, 3, 'F');

        pdf.setFontSize(12);
        pdf.setTextColor(...this.colors.warning);
        pdf.text('RESUMEN EJECUTIVO', margin + 5, yPosition + 7);

        pdf.setFontSize(9);
        pdf.setTextColor(...this.colors.text);
        pdf.text(summaryLines, margin + 5, yPosition + 14);

        yPosition += boxHeight + 5;
        return yPosition;
    }

    private generateExecutiveSummary(exportData: EnhancedTabExportData): string {
        // Usar sección de análisis si existe (ya contiene narrativa contextual)
        const analysisSection = exportData.sections?.find(s => s.type === 'analysis');
        if (analysisSection && typeof analysisSection.content === 'string') {
            return analysisSection.content;
        }
        // Construir desde KPIs principales
        const kpis = exportData.kpis || [];
        if (kpis.length > 0) {
            const topKpis = kpis.slice(0, 4);
            const parts = topKpis.map(k => `${k.title}: ${k.value}${k.unit ? ' ' + k.unit : ''}`);
            return `Resumen según los filtros aplicados. ${parts.join('. ')}.`;
        }
        return 'Los datos reflejan el estado actual del sistema según los filtros aplicados.';
    }

    private renderEnhancedKPIs(
        pdf: jsPDF,
        kpis: EnhancedKPIData[],
        margin: number,
        contentWidth: number,
        yPosition: number,
        checkPageBreak: (height: number) => boolean
    ): number {
        // ✅ MEJORA: Título de sección con fondo de color
        pdf.setFillColor(...this.colors.primary);
        pdf.rect(margin, yPosition - 3, contentWidth, 8, 'F');
        pdf.setFontSize(14);
        pdf.setTextColor(255, 255, 255);
        pdf.setFont('helvetica', 'bold');
        pdf.text('RESUMEN DE MÉTRICAS PRINCIPALES', margin + 3, yPosition + 3);
        yPosition += 12;

        // ✅ MEJORA: Renderizar KPIs en cajas con colores según categoría
        const kpiBoxHeight = 25;
        const kpiBoxSpacing = 5;
        const kpisPerRow = 2;
        const kpiBoxWidth = (contentWidth - (kpiBoxSpacing * (kpisPerRow - 1))) / kpisPerRow;

        kpis.forEach((kpi, index) => {
            checkPageBreak(kpiBoxHeight + kpiBoxSpacing);

            const row = Math.floor(index / kpisPerRow);
            const col = index % kpisPerRow;
            const xPos = margin + (col * (kpiBoxWidth + kpiBoxSpacing));
            const yPos = yPosition + (row * (kpiBoxHeight + kpiBoxSpacing));

            // Determinar color de borde según categoría
            let borderColor = this.colors.accent;
            if (kpi.category === 'success') borderColor = this.colors.success;
            else if (kpi.category === 'warning') borderColor = this.colors.warning;
            else if (kpi.category === 'danger') borderColor = this.colors.danger;
            else if (kpi.category === 'info') borderColor = this.colors.info;

            // Caja del KPI con borde de color
            pdf.setFillColor(...this.colors.light);
            pdf.roundedRect(xPos, yPos, kpiBoxWidth, kpiBoxHeight, 3, 3, 'F');
            
            // Borde de color según categoría
            pdf.setDrawColor(...borderColor);
            pdf.setLineWidth(1.5);
            pdf.roundedRect(xPos, yPos, kpiBoxWidth, kpiBoxHeight, 3, 3, 'S');

            // Título del KPI
            pdf.setFontSize(9);
            pdf.setTextColor(...this.colors.textSecondary);
            pdf.setFont('helvetica', 'normal');
            const titleLines = pdf.splitTextToSize(kpi.title, kpiBoxWidth - 6);
            pdf.text(titleLines, xPos + 3, yPos + 4);

            // Valor del KPI (grande y destacado)
            const valueText = `${kpi.value}${kpi.unit ? ' ' + kpi.unit : ''}`;
            pdf.setFontSize(16);
            pdf.setTextColor(...borderColor);
            pdf.setFont('helvetica', 'bold');
            const valueY = yPos + 12;
            pdf.text(valueText, xPos + 3, valueY, { maxWidth: kpiBoxWidth - 6 });

            // Descripción (si cabe)
            if (kpi.description && kpiBoxHeight > 20) {
                pdf.setFontSize(7);
                pdf.setTextColor(...this.colors.textSecondary);
                pdf.setFont('helvetica', 'normal');
                const descLines = pdf.splitTextToSize(kpi.description, kpiBoxWidth - 6);
                if (descLines.length <= 2) {
                    pdf.text(descLines, xPos + 3, yPos + 18, { maxWidth: kpiBoxWidth - 6 });
                }
            }
        });

        // Calcular nueva posición Y basada en el número de filas
        const totalRows = Math.ceil(kpis.length / kpisPerRow);
        yPosition += (totalRows * (kpiBoxHeight + kpiBoxSpacing)) + 5;
        
        return yPosition;
    }

    private renderSpeedViolationsSection(
        pdf: jsPDF,
        violations: SpeedViolationDetail[],
        margin: number,
        contentWidth: number,
        yPosition: number,
        checkPageBreak: (height: number) => boolean,
        includeAllEvents = false
    ): number {
        // Título de sección
        pdf.setFillColor(...this.colors.danger);
        pdf.rect(margin, yPosition, contentWidth, 8, 'F');
        pdf.setFontSize(14);
        pdf.setTextColor(255, 255, 255);
        pdf.text('ANALISIS DE EXCESOS DE VELOCIDAD', margin + 5, yPosition + 6);
        yPosition += 12;

        // Estadísticas rápidas
        const graveCount = violations.filter(v => v.violationType === 'grave').length;
        // ✅ CORRECCIÓN P0: Usar 'moderada' en lugar de 'moderado'
        const moderadaCount = violations.filter(v => v.violationType === 'moderada').length;
        const leveCount = violations.filter(v => v.violationType === 'leve').length;
        // ✅ CORRECCIÓN: Validar que violations.length > 0 antes de calcular promedio
        const avgExcess = violations.length > 0
            ? violations.reduce((sum, v) => sum + (v.excess || 0), 0) / violations.length
            : 0;

        // Caja de estadísticas
        pdf.setFillColor(254, 242, 242); // Rojo suave
        pdf.roundedRect(margin, yPosition, contentWidth, 25, 2, 2, 'F');

        pdf.setFontSize(9);
        pdf.setTextColor(...this.colors.text);
        pdf.text(`Total de Excesos Detectados: ${violations.length}`, margin + 5, yPosition + 6);
        pdf.text(`GRAVES: ${graveCount}  |  ${formatSeverityLabel('moderada').toUpperCase()}: ${moderadaCount}  |  LEVES: ${leveCount}`, margin + 5, yPosition + 12);
        pdf.text(`Exceso Promedio: ${avgExcess.toFixed(2)} km/h`, margin + 5, yPosition + 18);
        pdf.text(`Con Rotativo Activo: ${violations.filter(v => v.rotativoOn).length}`, margin + 5, yPosition + 24);

        yPosition += 30;

        // ✅ CORRECCIÓN: Eliminar tabla "DETALLE DE EXCESOS DE VELOCIDAD" (Hora, Ubicación, etc.)
        // La tabla "Excesos Detallados" con más información se renderiza desde exportData.tables
        // que incluye: Vehículo, Tipo, Velocidad, Límite, Exceso, Rotativo, Fecha/Hora

        // NUEVA SECCIÓN: Desglose por vehículo
        checkPageBreak(50);
        yPosition += 5;

        pdf.setFillColor(...this.colors.accent);
        pdf.rect(margin, yPosition, contentWidth, 7, 'F');
        pdf.setFontSize(11);
        pdf.setTextColor(255, 255, 255);
        pdf.text('ANALISIS POR VEHICULO', margin + 3, yPosition + 5);
        yPosition += 10;

        // Agrupar excesos por vehículo
        const vehicleStats = this.groupViolationsByVehicle(violations);
        // ✅ CORRECCIÓN P1: Usar límite unificado
        const topVehicles = includeAllEvents
            ? vehicleStats
            : vehicleStats.slice(0, PDF_VEHICLE_LIMITS.MAX_VEHICLES_IN_RANKING);

        topVehicles.forEach((vehicleStat, index) => {
            checkPageBreak(15);

            pdf.setFillColor(...this.colors.light);
            pdf.roundedRect(margin, yPosition, contentWidth, 12, 2, 2, 'F');

            pdf.setFontSize(9);
            pdf.setTextColor(...this.colors.text);
            pdf.text(`${index + 1}. ${vehicleStat.vehicleName}`, margin + 3, yPosition + 5);

            pdf.setFontSize(8);
            pdf.setTextColor(...this.colors.secondary);
            pdf.text(
                `Total: ${vehicleStat.total} | Graves: ${vehicleStat.grave} | Promedio: ${vehicleStat.avgExcess} km/h`,
                margin + 3,
                yPosition + 10
            );

            yPosition += 14;
        });

        yPosition += 10;
        return yPosition;
    }

    // Helper: Agrupar excesos por vehículo
    private groupViolationsByVehicle(violations: SpeedViolationDetail[]): VehicleViolationStat[] {
        const grouped: Record<string, VehicleViolationStat & { totalExcess: number }> = {};

        violations.forEach(v => {
            if (!grouped[v.vehicleName]) {
                grouped[v.vehicleName] = {
                    vehicleName: v.vehicleName,
                    total: 0,
                    grave: 0,
                    moderada: 0,
                    leve: 0,
                    totalExcess: 0
                };
            }

            grouped[v.vehicleName].total++;
            if (v.violationType === 'grave') grouped[v.vehicleName].grave++;
            else if (v.violationType === 'moderada') grouped[v.vehicleName].moderada++;
            else if (v.violationType === 'leve') grouped[v.vehicleName].leve++;
            grouped[v.vehicleName].totalExcess += v.excess;
        });

        return Object.values(grouped)
            .map(v => ({
                ...v,
                avgExcess: (v.totalExcess / v.total).toFixed(2)
            }))
            .sort((a, b) => b.total - a.total);
    }

    private renderBlackSpotsSection(
        pdf: jsPDF,
        blackSpots: BlackSpotDetail[],
        margin: number,
        contentWidth: number,
        yPosition: number,
        checkPageBreak: (height: number) => boolean,
        pageHeight: number,
        includeAllEvents = false
    ): number {
        const spotsToRender = includeAllEvents
            ? blackSpots
            : blackSpots.slice(0, PDF_BLACKSPOT_LIMITS.MAX_SAMPLE_BLACKSPOTS);

        // Renderizar puntos negros con detalles individuales (sin ranking)
        const leftOffset = margin + 5;
        spotsToRender.forEach((spot) => {
            const boxHeight = 32;
            if (yPosition + boxHeight > pageHeight - margin - PAGE_FOOTER_ZONE_MM) {
                pdf.addPage();
                yPosition = margin;
            }

            pdf.setFillColor(...this.colors.light);
            pdf.roundedRect(margin, yPosition, contentWidth, boxHeight, 2, 2, 'F');

            // Ubicación
            pdf.setFontSize(11);
            pdf.setTextColor(...this.colors.text);
            pdf.setFont('helvetica', 'bold');
            // ✅ CORRECCIÓN P1: Usar límite unificado
            const locText = spot.location && spot.location.length > PDF_GENERAL_LIMITS.MAX_LOCATION_LENGTH
                ? spot.location.substring(0, PDF_GENERAL_LIMITS.MAX_LOCATION_LENGTH - 3) + '...'
                : (spot.location || 'Ubicación no disponible');
            pdf.text(locText, leftOffset, yPosition + 8);
            pdf.setFont('helvetica', 'normal');

            if (spot.coordinates &&
                typeof spot.coordinates.lat === 'number' &&
                typeof spot.coordinates.lng === 'number' &&
                !isNaN(spot.coordinates.lat) &&
                !isNaN(spot.coordinates.lng)) {
                pdf.setFontSize(7);
                pdf.setTextColor(...this.colors.textSecondary);
                pdf.text(
                    `Coords: [${spot.coordinates.lat.toFixed(4)}, ${spot.coordinates.lng.toFixed(4)}]`,
                    leftOffset,
                    yPosition + 13
                );
            }

            pdf.setFontSize(9);
            pdf.setTextColor(...this.colors.text);
            pdf.text(`Total: ${spot.totalEvents} eventos`, leftOffset, yPosition + 19);

            pdf.setFontSize(8);
            const graveColor: [number, number, number] = spot.grave > 0 ? [220, 38, 38] : this.colors.textSecondary as [number, number, number];
            const moderadaColor: [number, number, number] = spot.moderada > 0 ? [249, 115, 22] : this.colors.textSecondary as [number, number, number];
            const leveColor: [number, number, number] = spot.leve > 0 ? [234, 179, 8] : this.colors.textSecondary as [number, number, number];

            pdf.setFillColor(...graveColor);
            pdf.circle(leftOffset, yPosition + 25, 2, 'F');
            pdf.setTextColor(...graveColor);
            pdf.text(`Graves: ${spot.grave}`, leftOffset + 4, yPosition + 26);

            pdf.setFillColor(...moderadaColor);
            pdf.circle(leftOffset + (contentWidth / 3), yPosition + 25, 2, 'F');
            pdf.setTextColor(...moderadaColor);
            pdf.text(`Moderadas: ${spot.moderada}`, leftOffset + 4 + (contentWidth / 3), yPosition + 26);

            pdf.setFillColor(...leveColor);
            pdf.circle(leftOffset + (contentWidth * 2 / 3), yPosition + 25, 2, 'F');
            pdf.setTextColor(...leveColor);
            pdf.text(`Leves: ${spot.leve}`, leftOffset + 4 + (contentWidth * 2 / 3), yPosition + 26);

            pdf.setFontSize(7);
            pdf.setTextColor(...this.colors.textSecondary);
            pdf.text(
                `Severidad dominante: ${spot.dominantSeverity?.toUpperCase() || 'N/A'}`,
                leftOffset,
                yPosition + 30
            );

            yPosition += boxHeight + 4;
        });

        yPosition += 5;
        return yPosition;
    }

    private async renderMap(
        pdf: jsPDF,
        mapData: MapExportData,
        margin: number,
        contentWidth: number,
        yPosition: number,
        exportOptions?: InternalExportOptions
    ): Promise<number> {
        // Instrumentación: trazar por qué se muestra "Mapa no disponible"
        const hasImage = !!(mapData && mapData.image);
        const imagePrefix = mapData?.image ? mapData.image.substring(0, 80) + '...' : '(no image)';
        logger.info('[renderMap] Entrada', {
            mapType: mapData?.type,
            hasImage,
            imagePrefix,
            imageLength: mapData?.image?.length ?? 0
        });

        pdf.setFillColor(...this.colors.info);
        pdf.rect(margin, yPosition, contentWidth, 8, 'F');
        pdf.setFontSize(13);
        pdf.setTextColor(255, 255, 255);
        pdf.text(`VISUALIZACION GEOGRAFICA - ${pdfTheme.getMapTypeLabel(mapData.type)}`, margin + 5, yPosition + 6);
        yPosition += 12;

        if (mapData.image) {
            const mapHeight = 110;
            pdf.setDrawColor(...this.colors.border);
            pdf.setLineWidth(0.5);
            pdf.rect(margin, yPosition, contentWidth, mapHeight);

            const mapOpts = (exportOptions || {}) as InternalExportOptions;
            const lightMode = mapOpts.lightMode ?? false;
            const imageQuality = mapOpts.imageQuality ?? (lightMode ? 0.7 : 0.85);
            const mapRes = mapOpts.mapResolution ?? (lightMode ? 'medium' : 'high');
            const mapDimensions = mapRes === 'high' ? { width: 1200, height: 800 } :
                mapRes === 'medium' ? { width: 900, height: 600 } :
                { width: 600, height: 400 };

            let imageAdded = false;
            try {
                const compressedMapImage = await compressImage(mapData.image, {
                    maxWidth: mapDimensions.width,
                    maxHeight: mapDimensions.height,
                    quality: imageQuality,
                    format: 'jpeg'
                });
                logger.info('[renderMap] compressImage OK', { mapType: mapData.type, compressedLength: compressedMapImage?.length ?? 0 });
                pdf.addImage(
                    compressedMapImage,
                    'JPEG',
                    margin + 1,
                    yPosition + 1,
                    contentWidth - 2,
                    mapHeight - 2
                );
                imageAdded = true;
                logger.info('[renderMap] addImage(compressed) OK', { mapType: mapData.type });
            } catch (error) {
                logger.warn('Error comprimiendo mapa, intentando imagen original', {
                    error: error instanceof Error ? error.message : String(error),
                    mapType: mapData.type
                });
            }
            if (!imageAdded && mapData.image) {
                try {
                    const fmt = mapData.image.startsWith('data:image/png') ? 'PNG' : 'JPEG';
                    pdf.addImage(
                        mapData.image,
                        fmt,
                        margin + 1,
                        yPosition + 1,
                        contentWidth - 2,
                        mapHeight - 2
                    );
                    imageAdded = true;
                } catch (err) {
                    logger.error('Error agregando mapa al PDF (sin compresion)', {
                        error: err instanceof Error ? err.message : String(err),
                        mapType: mapData.type
                    });
                }
            }

            if (imageAdded) {
                yPosition += mapHeight + 5;
                pdf.setFontSize(8);
                pdf.setTextColor(...this.colors.textSecondary);
                let mapInfo = '';
                if (mapData.center && Array.isArray(mapData.center) && mapData.center.length >= 2 &&
                    typeof mapData.center[0] === 'number' && typeof mapData.center[1] === 'number' &&
                    !isNaN(mapData.center[0]) && !isNaN(mapData.center[1])) {
                    mapInfo = `Centro: [${mapData.center[0].toFixed(4)}, ${mapData.center[1].toFixed(4)}]`;
                }
                if (mapData.zoom != null) {
                    mapInfo += mapInfo ? ` | Zoom: ${mapData.zoom}` : `Zoom: ${mapData.zoom}`;
                }
                if (mapData.points != null) {
                    mapInfo += mapInfo ? ` | Puntos: ${mapData.points}` : `Puntos: ${mapData.points}`;
                }
                if (mapInfo) {
                    pdf.text(mapInfo, margin, yPosition);
                    yPosition += 5;
                }
                if (mapData.legend && mapData.legend.length > 0) {
                    pdf.setFontSize(8);
                    pdf.setTextColor(...this.colors.text);
                    pdf.text('LEYENDA:', margin, yPosition);
                    yPosition += 5;
                    mapData.legend.forEach(item => {
                        pdf.setFontSize(7);
                        pdf.setTextColor(...this.colors.textSecondary);
                        pdf.text(`- ${removeEmojis(item)}`, margin + 3, yPosition);
                        yPosition += 4;
                    });
                }
                yPosition += 5;
            } else {
                yPosition = renderMapFallbackImpl(pdf, mapData.type, margin, contentWidth, yPosition, pdfTheme);
            }
        } else {
            yPosition = renderMapFallbackImpl(pdf, mapData.type, margin, contentWidth, yPosition, pdfTheme);
        }

        return yPosition;
    }

    private renderSection(
        pdf: jsPDF,
        section: PDFSection,
        margin: number,
        contentWidth: number,
        yPosition: number,
        checkPageBreak: (height: number) => boolean
    ): number {
        // ✅ MEJORA: Título de sección con fondo de color y mejor formato
        pdf.setFillColor(...this.colors.accent);
        pdf.rect(margin, yPosition - 3, contentWidth, 7, 'F');
        pdf.setFontSize(13);
        pdf.setTextColor(255, 255, 255);
        pdf.setFont('helvetica', 'bold');
        const cleanTitle = removeEmojis(section.title);
        const titleText = cleanTitle.toUpperCase();
        pdf.text(titleText, margin + 3, yPosition + 2);
        yPosition += 10;

        // Contenido según tipo
        pdf.setFontSize(9);
        pdf.setTextColor(...this.colors.secondary);

        if (section.type === 'text' && typeof section.content === 'string') {
            const cleanContent = removeEmojis(section.content);
            const lines = pdf.splitTextToSize(cleanContent, contentWidth);
            pdf.text(lines, margin + 3, yPosition);
            yPosition += lines.length * 5 + 5;
        } else if (section.type === 'list' && Array.isArray(section.content)) {
            section.content.forEach(item => {
                checkPageBreak(6);
                const cleanItem = removeEmojis(item);
                pdf.text(`- ${cleanItem}`, margin + 5, yPosition);
                yPosition += 5;
            });
            yPosition += 3;
        }

        return yPosition;
    }

    private renderEnhancedTable(
        pdf: jsPDF,
        table: EnhancedTableData,
        margin: number,
        contentWidth: number,
        yPosition: number,
        checkPageBreak: (height: number) => boolean,
        pageHeight: number,
        _includeAllEvents = false
    ): number {
        // ✅ CORRECCIÓN: Validar que table tiene los datos necesarios
        if (!table) {
            logger.warn('renderEnhancedTable: table es null o undefined');
            return yPosition;
        }

        if (!table.headers || !Array.isArray(table.headers) || table.headers.length === 0) {
            logger.warn('renderEnhancedTable: table.headers es inválido', { table });
            return yPosition;
        }

        if (!table.rows || !Array.isArray(table.rows)) {
            logger.warn('renderEnhancedTable: table.rows es inválido', { table });
            // Si no hay filas, mostrar solo el título
            pdf.setFontSize(12);
            pdf.setTextColor(...this.colors.text);
            pdf.text(table.title || 'Tabla', margin, yPosition);
            yPosition += 7;
            pdf.setFontSize(9);
            pdf.setTextColor(...this.colors.textSecondary);
            pdf.text('No hay datos disponibles', margin, yPosition);
            return yPosition + 10;
        }

        // ✅ MEJORA: Título de tabla con fondo de color y mejor formato
        pdf.setFillColor(...this.colors.primary);
        pdf.rect(margin, yPosition - 3, contentWidth, 8, 'F');
        pdf.setFontSize(13); // ✅ MEJORA: Tamaño más legible
        pdf.setTextColor(255, 255, 255);
        pdf.setFont('helvetica', 'bold');
        pdf.text(table.title || 'Tabla', margin + 3, yPosition + 3);
        yPosition += 10;

        if (table.subtitle) {
            pdf.setFontSize(9);
            pdf.setTextColor(...this.colors.textSecondary);
            pdf.setFont('helvetica', 'normal');
            pdf.text(table.subtitle, margin, yPosition);
            yPosition += 6;
        }

        // ✅ CORRECCIÓN MEJORADA: Calcular anchos de columnas dinámicamente para evitar solapamiento
        // Si no se proporcionan anchos personalizados, calcularlos basándose en el contenido
        let colWidths: number[];
        if (table.columnWidths && table.columnWidths.length === table.headers.length) {
            // ✅ CORRECCIÓN: Escalar los anchos proporcionados para que quepan en contentWidth
            const totalProvidedWidth = table.columnWidths.reduce((sum, w) => sum + w, 0);
            const scale = contentWidth / totalProvidedWidth;
            colWidths = table.columnWidths.map(w => w * scale);

            // ✅ CORRECCIÓN: Asegurar que ningún ancho sea menor a 18mm (mínimo para evitar cortes y solapamiento)
            colWidths = colWidths.map(w => Math.max(w, 18));

            // Re-escalar si la suma excede después de aplicar el mínimo
            const totalAfterMin = colWidths.reduce((sum, w) => sum + w, 0);
            if (totalAfterMin > contentWidth) {
                const finalScale = contentWidth / totalAfterMin;
                colWidths = colWidths.map(w => w * finalScale);
            }
        } else {
            // Calcular anchos basados en el contenido de las columnas
            const maxContentLengths = table.headers.map((_, colIndex) => {
                // Longitud del header
                let maxLength = table.headers[colIndex].length;

                // Longitud máxima del contenido en esa columna (revisar más filas para mejor cálculo)
                // ✅ CORRECCIÓN P1: Usar límite unificado
                table.rows.slice(0, Math.min(PDF_TABLE_LIMITS.MAX_ROWS_IN_TABLE, table.rows.length)).forEach(row => {
                    if (row && row[colIndex] !== undefined && row[colIndex] !== null) {
                        const cellLength = String(row[colIndex]).length;
                        maxLength = Math.max(maxLength, cellLength);
                    }
                });

                return maxLength;
            });

            // Calcular el total de "unidades de ancho" (usar logaritmo para suavizar diferencias extremas)
            const totalUnits = maxContentLengths.reduce((sum, len) => sum + Math.max(Math.log(len + 1) * 10, 15), 0);

            // Distribuir el ancho disponible proporcionalmente
            colWidths = maxContentLengths.map(len => {
                const units = Math.max(Math.log(len + 1) * 10, 15);
                return (contentWidth * units) / totalUnits;
            });

            // Asegurar un ancho mínimo de 18mm para cada columna (aumentado de 20 a 18 para más flexibilidad)
            colWidths = colWidths.map(width => Math.max(width, 18));

            // Ajustar si la suma excede el ancho disponible
            const totalWidth = colWidths.reduce((sum, w) => sum + w, 0);
            if (totalWidth > contentWidth) {
                const scale = contentWidth / totalWidth;
                colWidths = colWidths.map(w => w * scale);
            }
        }
        // Normalizar suma exacta a contentWidth para evitar solapamiento
        const totalColWidth = colWidths.reduce((sum, w) => sum + w, 0);
        if (totalColWidth > 0 && Math.abs(totalColWidth - contentWidth) > 0.01) {
            colWidths = colWidths.map(w => (w * contentWidth) / totalColWidth);
        }

        const rowHeight = 7;
        const maxHeaderLines = Math.max(...table.headers.map(header => {
            const idx = table.headers.indexOf(header);
            const maxHeaderWidth = (colWidths[idx] ?? 18) - 4;
            return pdf.splitTextToSize(header, maxHeaderWidth).length;
        }), 1);
        const headerRowHeight = maxHeaderLines > 1 ? rowHeight * maxHeaderLines : rowHeight;

        const drawTableHeader = (y: number): void => {
            pdf.setFillColor(...this.colors.primary);
            pdf.rect(margin, y, contentWidth, headerRowHeight, 'F');
            pdf.setDrawColor(...this.colors.primary);
            pdf.setLineWidth(0.5);
            pdf.rect(margin, y, contentWidth, headerRowHeight, 'S');
            pdf.setFontSize(9);
            pdf.setTextColor(255, 255, 255);
            pdf.setFont('helvetica', 'bold');
            let xPos = margin + 2;
            table.headers.forEach((header, i) => {
                const maxHeaderWidth = (colWidths[i] ?? 18) - 4;
                const headerLines = pdf.splitTextToSize(header, maxHeaderWidth);
                const lineHeight = 4;
                const startY = y + (headerRowHeight / 2) - ((headerLines.length - 1) * lineHeight / 2);
                headerLines.forEach((line: string, lineIndex: number) => {
                    pdf.text(line, xPos + 2, startY + (lineIndex * lineHeight), { maxWidth: maxHeaderWidth, align: 'left' });
                });
                xPos += colWidths[i];
            });
        };

        drawTableHeader(yPosition);
        yPosition += headerRowHeight;

        // ✅ CORRECCIÓN: Mostrar TODAS las filas, sin límite artificial
        // El PDF puede tener múltiples páginas, así que no hay problema en mostrar todas
        const maxRows = table.rows.length;
        pdf.setFontSize(7);
        let xPos = margin + 2;

        for (let r = 0; r < maxRows; r++) {
            const row = table.rows[r];
            if (!row) continue; // Saltar si la fila no existe

            // ✅ CORRECCIÓN: Calcular altura dinámica de la fila antes de verificar el salto de página
            const estimatedRowHeight = row.map((cell, c) => {
                const cellText = String(cell ?? '');
                const cellWidth = (colWidths && colWidths[c] != null) ? (colWidths[c] - 4) : (contentWidth / row.length - 4);
                try {
                    return pdf.splitTextToSize(cellText, cellWidth).length;
                } catch {
                    return 1;
                }
            });
            const maxLinesInRow = estimatedRowHeight.length > 0 ? Math.max(...estimatedRowHeight, 1) : 1;
            const dynamicRowHeight = maxLinesInRow > 1 ? rowHeight * maxLinesInRow : rowHeight;

            if (yPosition + dynamicRowHeight > pageHeight - margin - PAGE_FOOTER_ZONE_MM) {
                pdf.addPage();
                yPosition = margin;
                drawTableHeader(yPosition);
                yPosition += headerRowHeight;
            }

            const isHighlighted = table.highlightRows?.includes(r);

            // Fondo con borde sutil
            if (isHighlighted) {
                pdf.setFillColor(255, 251, 235); // Amarillo suave
            } else if (r % 2 === 0) {
                pdf.setFillColor(...this.colors.light);
            } else {
                pdf.setFillColor(255, 255, 255);
            }
            pdf.rect(margin, yPosition, contentWidth, dynamicRowHeight, 'F');
            
            // ✅ MEJORA: Añadir borde sutil a cada fila para mejor legibilidad
            pdf.setDrawColor(...this.colors.border);
            pdf.setLineWidth(0.2);
            pdf.rect(margin, yPosition, contentWidth, dynamicRowHeight, 'S');

            pdf.setTextColor(...this.colors.text);
            xPos = margin + 2;
            row.forEach((cell, c) => {
                const cellText = String(cell ?? '');
                // ✅ CORRECCIÓN: Validar que colWidths existe y tiene el tamaño correcto
                const cellWidth = (colWidths && colWidths[c] != null) ? (colWidths[c] - 4) : (contentWidth / row.length - 4);

                try {
                    // ✅ CORRECCIÓN: Usar splitTextToSize para dividir en múltiples líneas si es necesario
                    const cellLines = pdf.splitTextToSize(cellText, cellWidth);

                    // Mostrar todas las líneas de la celda centradas verticalmente
                    const lineHeight = 3.5;
                    const startY = yPosition + (dynamicRowHeight / 2) - ((cellLines.length - 1) * lineHeight / 2);
                    cellLines.forEach((line: string, lineIndex: number) => {
                        pdf.text(line, xPos + 2, startY + (lineIndex * lineHeight), {
                            maxWidth: cellWidth,
                            align: 'left'
                        });
                    });
                } catch (error) {
                    logger.warn('Error renderizando celda en tabla', { error, cellText, cellWidth });
                    // Fallback: mostrar texto truncado
                    pdf.text(cellText.substring(0, 50), xPos + 2, yPosition + (dynamicRowHeight / 2));
                }

                xPos += (colWidths && colWidths[c] != null) ? colWidths[c] : (contentWidth / row.length);
            });

            yPosition += dynamicRowHeight;
        }

        // ✅ CORRECCIÓN: Para tablas de "Eventos Detallados", mostrar todos los eventos sin límite
        // Solo mostrar nota de más filas si NO es una tabla de eventos detallados
        const isEventosDetallados = table.title && (
            table.title.includes('Eventos Críticos Detallados') ||
            table.title.includes('Eventos Moderados Detallados') ||
            table.title.includes('Eventos Leves Detallados')
        );

        if (!isEventosDetallados && table.rows.length > maxRows) {
            yPosition += 2;
            pdf.setFontSize(7);
            pdf.setTextColor(...this.colors.textSecondary);
            pdf.text(`... y ${table.rows.length - maxRows} filas más`, margin, yPosition);
            yPosition += 5;
        }

        // Footer de tabla
        if (table.footerText) {
            yPosition += 2;
            pdf.setFontSize(7);
            pdf.setTextColor(...this.colors.textSecondary);
            pdf.text(table.footerText, margin, yPosition);
            yPosition += 5;
        }

        yPosition += 5;
        return yPosition;
    }

    private async renderChart(
        pdf: jsPDF,
        chart: ChartData,
        margin: number,
        contentWidth: number,
        yPosition: number,
        exportOptions?: InternalExportOptions
    ): Promise<number> {
        // ✅ MEJORA: Título de gráfica con fondo de color y mejor formato
        pdf.setFillColor(...this.colors.accent);
        pdf.rect(margin, yPosition - 3, contentWidth, 8, 'F');
        pdf.setFontSize(14); // ✅ MEJORA: Tamaño más legible
        pdf.setTextColor(255, 255, 255);
        pdf.setFont('helvetica', 'bold');
        pdf.text(chart.title, margin + 3, yPosition + 3);
        yPosition += 10;

        if (chart.subtitle) {
            // ✅ MEJORA: Subtítulo con mejor formato
            pdf.setFontSize(10);
            pdf.setTextColor(...this.colors.textSecondary);
            pdf.setFont('helvetica', 'normal');
            pdf.text(chart.subtitle, margin, yPosition);
            yPosition += 6;
        }

        if (chart.image) {
            try {
                // ✅ OPTIMIZADO: Comprimir imagen según opciones de calidad
                const chartOpts = (exportOptions || {}) as InternalExportOptions;
                const lightMode = chartOpts.lightMode ?? false;
                const imageQuality = chartOpts.imageQuality ?? (lightMode ? 0.7 : 0.85);
                
                const compressedChartImage = await compressImage(chart.image, {
                    maxWidth: lightMode ? 900 : 1200,
                    maxHeight: lightMode ? 600 : 800,
                    quality: imageQuality,
                    format: 'jpeg'
                });

                // ✅ CORRECCIÓN: Verificar que la imagen sea válida antes de añadirla
                if (!compressedChartImage || compressedChartImage.length === 0) {
                    logger.warn('Imagen de gráfico vacía o inválida', { chartTitle: chart.title });
                    yPosition = this.renderChartFallback(pdf, chart.title, margin, contentWidth, yPosition);
                    return yPosition;
                }

                const img = new Image();
                img.src = compressedChartImage;

                const chartHeightMm = 70;
                const CHART_IMAGE_LOAD_MS = 8000;
                const loadPromise = new Promise<number>((resolve) => {
                    img.onload = () => {
                        try {
                            const imgAspectRatio = img.width / img.height;
                            const targetAspectRatio = contentWidth / chartHeightMm;
                            let finalWidth = contentWidth;
                            let finalHeight = chartHeightMm;
                            let xOffset = margin;
                            let yOffset = yPosition;
                            if (imgAspectRatio > targetAspectRatio) {
                                finalHeight = contentWidth / imgAspectRatio;
                                yOffset = yPosition + (chartHeightMm - finalHeight) / 2;
                            } else {
                                finalWidth = chartHeightMm * imgAspectRatio;
                                xOffset = margin + (contentWidth - finalWidth) / 2;
                            }
                            finalWidth = Math.min(finalWidth, contentWidth);
                            finalHeight = Math.min(finalHeight, chartHeightMm);
                            pdf.addImage(compressedChartImage, 'JPEG', xOffset, yOffset, finalWidth, finalHeight, undefined, 'FAST');
                            resolve(yPosition + chartHeightMm + 10);
                        } catch (error) {
                            logger.error('Error procesando imagen del gráfico', { error });
                            resolve(this.renderChartFallback(pdf, chart.title, margin, contentWidth, yPosition));
                        }
                    };
                    img.onerror = () => {
                        logger.error('Error cargando imagen del gráfico');
                        resolve(this.renderChartFallback(pdf, chart.title, margin, contentWidth, yPosition));
                    };
                });
                const timeoutPromise = new Promise<number>((resolve) => {
                    setTimeout(() => {
                        logger.warn('Timeout cargando imagen del gráfico, usando fallback', { chartTitle: chart.title });
                        resolve(this.renderChartFallback(pdf, chart.title, margin, contentWidth, yPosition));
                    }, CHART_IMAGE_LOAD_MS);
                });
                const newY = await Promise.race([loadPromise, timeoutPromise]);
                yPosition = newY;
            } catch (error) {
                logger.error('Error agregando gráfico al PDF', { error });
                yPosition = this.renderChartFallback(pdf, chart.title, margin, contentWidth, yPosition);
            }
        } else {
            // Si no hay imagen, mostrar fallback visual
            yPosition = this.renderChartFallback(pdf, chart.title, margin, contentWidth, yPosition);
        }

        return yPosition;
    }

    /**
     * ✅ CORRECCIÓN P1: Renderiza un fallback visual profesional cuando falla la carga de un gráfico
     */
    private renderChartFallback(
        pdf: jsPDF,
        chartTitle: string,
        margin: number,
        contentWidth: number,
        yPosition: number
    ): number {
        const fallbackHeight = 50;

        // Fondo gris claro con borde
        pdf.setFillColor(248, 250, 252); // slate-50
        pdf.setDrawColor(203, 213, 225); // slate-300
        pdf.setLineWidth(0.5);
        pdf.roundedRect(margin, yPosition, contentWidth, fallbackHeight, 2, 2, 'FD');

        // Línea decorativa superior
        pdf.setFillColor(148, 163, 184); // slate-400
        pdf.rect(margin, yPosition, contentWidth, 2, 'F');

        // Icono/texto centrado
        const centerX = margin + contentWidth / 2;
        const centerY = yPosition + fallbackHeight / 2;

        // Icono de gráfico (representado con texto estilizado)
        pdf.setFontSize(20);
        pdf.setTextColor(148, 163, 184); // slate-400
        pdf.text('📊', centerX - 8, centerY - 5, { align: 'center' });

        // Mensaje principal
        pdf.setFontSize(10);
        pdf.setTextColor(71, 85, 105); // slate-600
        pdf.text('Gráfico no disponible', centerX, centerY + 5, { align: 'center' });

        // Mensaje secundario
        pdf.setFontSize(8);
        pdf.setTextColor(148, 163, 184); // slate-400
        pdf.text(chartTitle || 'No se pudo generar el gráfico', centerX, centerY + 12, { align: 'center' });

        return yPosition + fallbackHeight + 10;
    }

    private addFooterToAllPages(
        pdf: jsPDF,
        exportData: EnhancedTabExportData,
        pageWidth: number,
        pageHeight: number,
        margin: number,
        skipFirstPage = true
    ): void {
        const systemVersion = getSystemVersion();
        const generatedAt = exportData.generatedAt || new Date();
        const fullDate = formatFullDate(generatedAt);
        const reportId = exportData.reportId || generateReportId();
        const totalPages = pdf.internal.pages.length - 1;
        const footerZone = PAGE_FOOTER_ZONE_MM;
        const lineY = pageHeight - footerZone + 2;
        const footerY = pageHeight - footerZone + 8;

        for (let i = 1; i <= totalPages; i++) {
            if (skipFirstPage && i === 1) continue; // Portada sin pie
            pdf.setPage(i);

            pdf.setDrawColor(...this.colors.border);
            pdf.line(margin, lineY, pageWidth - margin, lineY);

            pdf.setFontSize(7);
            pdf.setTextColor(...this.colors.textSecondary);

            // Versión del software (izquierda)
            pdf.text(
                `DobackSoft ${systemVersion.full}`,
                margin,
                footerY
            );

            // Fecha de generación (centro-izquierda)
            pdf.text(
                `Generado: ${fullDate}`,
                pageWidth / 2 - 40,
                footerY
            );

            // Página X de Y (centro-derecha)
            pdf.text(
                `Página ${i} de ${totalPages}`,
                pageWidth / 2 + 20,
                footerY
            );

            // Copyright (derecha)
            pdf.text(
                `© ${new Date().getFullYear()} DobackSoft - Todos los derechos reservados`,
                pageWidth - margin,
                footerY,
                { align: 'right' }
            );

            if (totalPages <= 2 || i === 1) {
                pdf.setFontSize(6);
                pdf.text(`ID: ${reportId}`, margin, footerY - 4);
            }
        }
    }

    private generateFileName(exportData: EnhancedTabExportData): string {
        const now = new Date();
        const dateStr = now.toISOString().split('T')[0];
        const timeStr = (now.toTimeString().split(' ')[0] || '00-00-00').replace(/:/g, '-');
        const tabName = exportData.tabName.replace(/\s+/g, '_').replace(/[^a-zA-Z0-9_-]/g, '');

        return `DobackSoft_${tabName}_${dateStr}_${timeStr}.pdf`;
    }

    /**
     * Genera PDF de un vehículo individual con todos sus eventos
     */
    async generateVehicleReport(vehicleData: {
        vehicleName: string;
    vehicleIdentifier?: string; // ✅ Identificador numérico (ej: "44.11")
    vehicleLicensePlate?: string; // ✅ Matrícula del vehículo
        vehicleId: string;
        totalEvents: number;
        speedViolations: SpeedViolationDetail[];
        stabilityEvents?: unknown[];
        period: { start: string; end: string };
        stats: {
            totalKm: number;
            totalHours: string;
            avgSpeed: number;
            rotativoPercentage: number;
        };
    }): Promise<void> {
        try {
            logger.info('Generando reporte individual de vehiculo', { vehicleName: vehicleData.vehicleName });

            const pdf = new jsPDF({
                orientation: 'portrait',
                unit: 'mm',
                format: 'a4',
                compress: true
            });

            const pageWidth = pdf.internal.pageSize.getWidth();
            const pageHeight = pdf.internal.pageSize.getHeight();
            const margin = 15;
            const contentWidth = pageWidth - (2 * margin);
            let yPosition = margin;

            // PORTADA ESPECÍFICA DE VEHÍCULO
            pdf.setFillColor(...this.colors.primary);
            pdf.rect(0, 0, pageWidth, 70, 'F');

            pdf.setFontSize(28);
            pdf.setTextColor(255, 255, 255);
            pdf.text('REPORTE INDIVIDUAL DE VEHICULO', pageWidth / 2, yPosition + 15, { align: 'center' });

            pdf.setFontSize(20);
            // ✅ CORRECCIÓN: Mostrar identificador y matrícula en lugar del nombre
            const vehicleDisplayText = (() => {
                const identifier = vehicleData.vehicleIdentifier || vehicleData.vehicleName?.split(' - ')[0] || 'N/A';
                const licensePlate = vehicleData.vehicleLicensePlate || vehicleData.vehicleName?.split(' - ')[1] || '';
                
                if (licensePlate && licensePlate !== 'N/A') {
                    return `${identifier} - ${licensePlate}`;
                }
                return identifier;
            })();
            pdf.text(vehicleDisplayText, pageWidth / 2, yPosition + 25, { align: 'center' });

            yPosition += 50;

            // Período
            pdf.setFillColor(...this.colors.light);
            pdf.roundedRect(pageWidth / 2 - 50, yPosition, 100, 15, 3, 3, 'F');
            pdf.setFontSize(10);
            pdf.setTextColor(...this.colors.text);
            pdf.text(`Periodo: ${vehicleData.period.start} - ${vehicleData.period.end}`, pageWidth / 2, yPosition + 10, { align: 'center' });

            // Nueva página para contenido
            pdf.addPage();
            yPosition = margin;

            const checkPageBreak = (requiredHeight: number): boolean => {
                if (yPosition + requiredHeight > pageHeight - margin - PAGE_FOOTER_ZONE_MM) {
                    pdf.addPage();
                    yPosition = margin;
                    return true;
                }
                return false;
            };

            // ESTADÍSTICAS DEL VEHÍCULO
            pdf.setFontSize(16);
            pdf.setTextColor(...this.colors.text);
            pdf.text('ESTADISTICAS GENERALES', margin, yPosition);
            yPosition += 10;

            const statsData = [
                { label: 'Kilometros Recorridos', value: `${vehicleData.stats.totalKm} km` },
                { label: 'Horas de Conduccion', value: vehicleData.stats.totalHours },
                { label: 'Velocidad Promedio', value: `${vehicleData.stats.avgSpeed} km/h` },
                { label: 'Rotativo Activo', value: `${vehicleData.stats.rotativoPercentage}%` },
                { label: 'Total Excesos', value: vehicleData.speedViolations.length },
                { label: 'Total Eventos Estabilidad', value: vehicleData.stabilityEvents?.length || 0 }
            ];

            statsData.forEach((stat, index) => {
                const col = index % 2;
                const row = Math.floor(index / 2);
                const xPos = margin + col * (contentWidth / 2 + 5);
                const statYPos = yPosition + row * 18;

                checkPageBreak(18);

                pdf.setFillColor(...this.colors.light);
                pdf.roundedRect(xPos, statYPos, contentWidth / 2 - 2, 15, 2, 2, 'F');

                pdf.setFontSize(8);
                pdf.setTextColor(...this.colors.secondary);
                pdf.text(stat.label, xPos + 3, statYPos + 6);

                pdf.setFontSize(14);
                pdf.setTextColor(...this.colors.text);
                pdf.text(String(stat.value), xPos + 3, statYPos + 12);
            });

            yPosition += Math.ceil(statsData.length / 2) * 18 + 10;

            // EXCESOS DE VELOCIDAD DEL VEHÍCULO
            if (vehicleData.speedViolations.length > 0) {
                checkPageBreak(60);

                pdf.setFillColor(...this.colors.danger);
                pdf.rect(margin, yPosition, contentWidth, 8, 'F');
                pdf.setFontSize(14);
                pdf.setTextColor(255, 255, 255);
                pdf.text(`EXCESOS DE VELOCIDAD (${vehicleData.speedViolations.length} EVENTOS)`, margin + 3, yPosition + 6);
                yPosition += 12;

                // Tabla de todos los excesos del vehículo
                const colWidths = [25, 55, 25, 25, 25];
                const headers = ['Fecha', 'Ubicacion', 'Vel.', 'Lim.', 'Exceso'];

                pdf.setFillColor(...this.colors.primary);
                pdf.rect(margin, yPosition, contentWidth, 7, 'F');
                pdf.setFontSize(8);
                pdf.setTextColor(255, 255, 255);

                let xPos = margin + 2;
                headers.forEach((header, i) => {
                    pdf.text(header, xPos, yPosition + 5);
                    xPos += colWidths[i] || 30;
                });

                yPosition += 7;

                // Renderizar todos los excesos del vehículo
                pdf.setFontSize(7);
                vehicleData.speedViolations.forEach((violation, idx) => {
                    checkPageBreak(7);

                    if (idx % 2 === 0) {
                        pdf.setFillColor(...this.colors.light);
                        pdf.rect(margin, yPosition, contentWidth, 7, 'F');
                    }

                    const textColor = violation.violationType === 'grave' ? this.colors.danger :
                        violation.violationType === 'moderada' ? this.colors.warning :
                            this.colors.text;
                    pdf.setTextColor(...textColor);

                    xPos = margin + 2;

                    // ✅ CORRECCIÓN: Validar timestamp antes de formatear
                    let date = 'N/A';
                    if (violation.timestamp) {
                        if (typeof violation.timestamp === 'string' && violation.timestamp.includes('/')) {
                            try {
                                date = violation.timestamp.split(',')[0];  // Extraer "20/11/2025" de "20/11/2025, 16:04"
                            } catch (error) {
                                date = formatDate(violation.timestamp);
                            }
                        } else {
                            try {
                                date = formatDate(violation.timestamp);
                            } catch (error) {
                                logger.warn('Error formateando fecha de exceso', { error, timestamp: violation.timestamp });
                                date = 'N/A';
                            }
                        }
                    }
                    pdf.text(date, xPos, yPosition + 5);
                    xPos += colWidths[0] || 25;

                    pdf.setTextColor(...this.colors.text);
                    // ✅ CORRECCIÓN: Validar location antes de usar
                    let location = 'Ubicación no disponible';
                    if (violation.location) {
                        if (violation.location.length > PDF_GENERAL_LIMITS.MAX_LOCATION_LENGTH_SHORT) {
                            location = violation.location.substring(0, PDF_GENERAL_LIMITS.MAX_LOCATION_LENGTH_SHORT - 3) + '...';
                        } else {
                            location = violation.location;
                        }
                    }
                    pdf.text(location, xPos, yPosition + 5);
                    xPos += colWidths[1] || 55;

                    // ✅ CORRECCIÓN: Validar speed antes de mostrar
                    const speed = violation.speed != null ? String(violation.speed) : 'N/A';
                    pdf.text(speed, xPos, yPosition + 5);
                    xPos += colWidths[2] || 25;

                    // ✅ CORRECCIÓN: Validar speedLimit antes de mostrar
                    const speedLimit = violation.speedLimit != null ? String(violation.speedLimit) : 'N/A';
                    pdf.text(speedLimit, xPos, yPosition + 5);
                    xPos += colWidths[3] || 25;

                    pdf.setTextColor(...textColor);
                    // ✅ CORRECCIÓN: Validar excess antes de formatear
                    const excess = violation.excess != null ? `+${violation.excess.toFixed(2)}` : 'N/A';
                    pdf.text(excess, xPos, yPosition + 5);

                    yPosition += 7;
                });
            }

            // PIE DE PÁGINA
            this.addFooterToAllPages(pdf, {
                tabName: `Vehiculo_${vehicleData.vehicleIdentifier || vehicleData.vehicleName}`,
                tabIndex: 99,
                kpis: [],
                generatedBy: 'Sistema'
            } as Record<string, unknown>, pageWidth, pageHeight, margin);

            // Guardar
            const now = new Date();
            const dateStr = now.toISOString().split('T')[0];
            const fileName = `DobackSoft_Vehiculo_${vehicleData.vehicleIdentifier || vehicleData.vehicleName}_${dateStr}.pdf`;
            pdf.save(fileName);

            logger.info('PDF de vehiculo generado exitosamente', { vehicleName: vehicleData.vehicleName, fileName });
        } catch (error) {
            logger.error('Error generando PDF de vehiculo', { error });
            throw error;
        }
    }

    /**
     * Genera PDF de un recorrido completo con mapa y eventos
     */
    async generateRouteReport(routeData: {
        sessionId: string;
        vehicleName: string;
    vehicleIdentifier?: string; // ✅ Identificador numérico (ej: "44.11")
    vehicleLicensePlate?: string; // ✅ Matrícula del vehículo
        startTime: string;
        endTime: string;
        duration: string;
        distance: number;
        avgSpeed: number;
        maxSpeed: number;
        route: Array<{ lat: number; lng: number; speed: number; timestamp: Date }>;
        events: Array<{ id: string; lat: number; lng: number; type: string; severity: string; timestamp: Date; location?: string }>;
        stats: {
            validRoutePoints: number;
            validEvents: number;
            totalGpsPoints: number;
            totalEvents: number;
        };
        mapImage?: string; // Base64 image del mapa
        allMapImages?: Array<{ method: string; image: string; width: number; height: number }>; // Todas las versiones del mapa para comparación
        dailyMode?: boolean; // Si es modo día completo
        totalSessions?: number; // Total de sesiones del día
        sessionAnalyses?: Array<{ // Análisis de cada sesión del día
            sessionId: string;
            sessionNumber: number;
            startTime: string;
            endTime: string;
            duration: string;
            distance: number;
            avgSpeed: number;
            maxSpeed: number;
            eventsCount: number;
        }>;
        exportOptions?: PDFExportOptions;
        reportId?: string;
        generatedAt?: Date;
        generatedBy?: string;
        organizationName?: string;
        filters?: { vehicle?: string; dateRange?: { start: string; end: string }; company?: string };
    }): Promise<void> {
        try {
            logger.info('Generando reporte de recorrido', {
                sessionId: routeData.sessionId,
                vehicleName: routeData.vehicleName,
                routePoints: routeData.route?.length || 0,
                eventsCount: routeData.events?.length || 0,
                hasMapImage: !!routeData.mapImage,
                hasAllMapImages: !!routeData.allMapImages,
                allMapImagesCount: routeData.allMapImages?.length || 0,
                dailyMode: routeData.dailyMode
            });

            const pdf = new jsPDF({
                orientation: 'portrait',
                unit: 'mm',
                format: 'a4',
                compress: true
            });

            logger.info('PDF creado, comenzando generación de contenido');

            const pageWidth = pdf.internal.pageSize.getWidth();
            const pageHeight = pdf.internal.pageSize.getHeight();
            const margin = 15;
            const contentWidth = pageWidth - (2 * margin);
            let yPosition = margin;

            // PORTADA COMPLETA (unificada con generateEnhancedTabPDF)
            const getVehicleDisplayText = (): string => {
                const identifier = routeData.vehicleIdentifier || routeData.vehicleName?.split(' - ')[0] || 'N/A';
                const licensePlate = routeData.vehicleLicensePlate || routeData.vehicleName?.split(' - ')[1] || '';
                if (licensePlate && licensePlate !== 'N/A') {
                    return `${identifier} - ${licensePlate}`;
                }
                return identifier;
            };
            const displayVehicleName = getVehicleDisplayText();
            const dateStr = routeData.startTime ? formatDate(routeData.startTime) : 'N/A';
            const subtitleParts = [`Vehículo: ${displayVehicleName}`, `Fecha: ${dateStr}`];
            if (routeData.dailyMode && routeData.totalSessions) {
                subtitleParts.push(`${routeData.totalSessions} sesión(es)`);
            }
            const formatDateTimeLocal = (s: string): string => {
                try {
                    return new Date(s).toLocaleString('es-ES', {
                        day: '2-digit', month: '2-digit', year: 'numeric',
                        hour: '2-digit', minute: '2-digit'
                    });
                } catch {
                    return s;
                }
            };
            const periodDesc = `${formatDateTimeLocal(routeData.startTime)} - ${formatDateTimeLocal(routeData.endTime)}`;

            renderCoverImpl(pdf, {
                tabName: routeData.dailyMode ? 'Reporte de Día Completo' : 'Reporte de Recorrido',
                subtitle: subtitleParts.join(' | '),
                description: `Período: ${periodDesc}`,
                reportId: routeData.reportId,
                generatedAt: routeData.generatedAt,
                generatedBy: routeData.generatedBy,
                organizationName: routeData.organizationName,
                filters: routeData.filters
            }, pageWidth, yPosition, pdfTheme);

            pdf.addPage();
            yPosition = margin;

            const checkPageBreak = (requiredHeight: number): boolean => {
                if (yPosition + requiredHeight > pageHeight - margin - PAGE_FOOTER_ZONE_MM) {
                    pdf.addPage();
                    yPosition = margin;
                    return true;
                }
                return false;
            };

            // ESTADÍSTICAS DEL RECORRIDO (barra coloreada unificada)
            yPosition = renderSectionHeader(pdf, 'DATOS DEL RECORRIDO', margin, contentWidth, yPosition, this.colors.primary, pdfTheme);

            // ✅ Filtrar velocidad máxima incorrecta (valores > 200 km/h son probablemente errores GPS)
            const calculateRealMaxSpeed = (): number => {
                if (!routeData.route || routeData.route.length === 0) {
                    return routeData.maxSpeed;
                }

                // Calcular velocidad máxima real desde los puntos GPS
                let maxSpeed = 0;
                for (const point of routeData.route) {
                    if (point.speed && point.speed > 0 && point.speed < 200) { // Filtrar velocidades > 200 km/h
                        maxSpeed = Math.max(maxSpeed, point.speed);
                    }
                }

                // Si no encontramos velocidad válida, usar la del routeData pero limitada a 200
                if (maxSpeed === 0) {
                    maxSpeed = routeData.maxSpeed > 0 && routeData.maxSpeed < 200 ? routeData.maxSpeed : 0;
                }

                return maxSpeed;
            };

            const realMaxSpeed = calculateRealMaxSpeed();

            // ✅ CORRECCIÓN: Normalizar formato de duración
            const normalizeDuration = (duration: string | number | undefined): string => {
                if (duration === undefined || duration === null) {
                    return '00:00:00';
                }

                if (typeof duration === 'number') {
                    // Si es un número (segundos), formatear
                    const hours = Math.floor(duration / 3600);
                    const minutes = Math.floor((duration % 3600) / 60);
                    const seconds = Math.floor(duration % 60);
                    return `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
                }
                if (typeof duration === 'string') {
                    // Si está vacío, devolver 00:00:00
                    if (!duration.trim()) {
                        return '00:00:00';
                    }
                    // Si ya es string, verificar formato
                    if (duration.match(/^\d+h\s+\d+m$/)) {
                        // Formato "Xh Ym" -> convertir a "HH:MM:SS"
                        const match = duration.match(/(\d+)h\s+(\d+)m/);
                        if (match) {
                            const hours = parseInt(match[1]);
                            const minutes = parseInt(match[2]);
                            return `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}:00`;
                        }
                    }
                    // Si ya está en formato HH:MM:SS o similar, devolverlo
                    if (duration.match(/^\d{1,2}:\d{2}:\d{2}$/)) {
                        const parts = duration.split(':');
                        return `${parts[0].padStart(2, '0')}:${parts[1].padStart(2, '0')}:${parts[2].padStart(2, '0')}`;
                    }
                    return duration;
                }
                return '00:00:00';
            };

            // ✅ Log para debugging
            logger.info('Duración recibida en PDF', {
                duration: routeData.duration,
                durationType: typeof routeData.duration,
                normalized: normalizeDuration(routeData.duration)
            });

            const statsItems = [
                { label: 'Duracion Total', value: normalizeDuration(routeData.duration) },
                { label: 'Distancia Recorrida', value: `${routeData.distance.toFixed(2)} km` },
                { label: 'Velocidad Promedio', value: `${routeData.avgSpeed.toFixed(2)} km/h` },
                { label: 'Velocidad Maxima', value: realMaxSpeed > 0 ? `${realMaxSpeed.toFixed(2)} km/h` : 'N/A' },
                { label: 'Puntos GPS Validos', value: `${routeData.stats.validRoutePoints} / ${routeData.stats.totalGpsPoints}` },
                { label: 'Eventos Registrados', value: `${routeData.stats.validEvents} / ${routeData.stats.totalEvents}` }
            ];

            statsItems.forEach((stat, index) => {
                const col = index % 2;
                const row = Math.floor(index / 2);
                const xPos = margin + col * (contentWidth / 2 + 5);
                const statYPos = yPosition + row * 18;

                checkPageBreak(18);

                pdf.setFillColor(...this.colors.light);
                pdf.roundedRect(xPos, statYPos, contentWidth / 2 - 2, 15, 2, 2, 'F');

                pdf.setFontSize(8);
                pdf.setTextColor(...this.colors.secondary);
                pdf.text(stat.label, xPos + 3, statYPos + 6);

                pdf.setFontSize(13);
                pdf.setTextColor(...this.colors.text);
                pdf.text(String(stat.value), xPos + 3, statYPos + 12);
            });

            yPosition += Math.ceil(statsItems.length / 2) * 18 + 10;

            // MAPA DEL RECORRIDO
            checkPageBreak(110);
            yPosition = renderSectionHeader(pdf, 'MAPA DEL RECORRIDO', margin, contentWidth, yPosition, this.colors.success, pdfTheme);

            const mapWidth = contentWidth;
            const mapHeight = 100;

            // ✅ NUEVO: Si hay múltiples imágenes de mapa, mostrar todas para comparar
            const allMapImages = routeData.allMapImages || [];

            logger.info('🔍 Verificando allMapImages en PDF', {
                hasAllMapImages: !!routeData.allMapImages,
                allMapImagesLength: allMapImages.length,
                hasMapImage: !!routeData.mapImage,
                routeDataKeys: Object.keys(routeData),
                allMapImagesMethods: allMapImages.map((m: { method: unknown }) => m.method)
            });

            if (allMapImages.length > 0) {
                logger.info('✅ Mostrando todas las versiones del mapa', { count: allMapImages.length });
                // Mostrar todas las versiones del mapa para comparar
                pdf.setFontSize(12);
                pdf.setTextColor(...this.colors.text);
                pdf.text('🔬 COMPARACIÓN DE MÉTODOS DE CAPTURA DEL MAPA', margin, yPosition);
                yPosition += 8;

                for (let i = 0; i < allMapImages.length; i++) {
                    const mapVersion = allMapImages[i];
                    try {
                        checkPageBreak(120);

                        // Título del método
                        pdf.setFontSize(10);
                        pdf.setTextColor(...this.colors.textSecondary);
                        pdf.text(`Método ${i + 1}: ${mapVersion.method} (${mapVersion.width}x${mapVersion.height})`, margin, yPosition);
                        yPosition += 5;

                        // ✅ OPTIMIZADO: Comprimir imagen según opciones de calidad
                        const opts = (routeData.exportOptions || {}) as InternalExportOptions;
                        const lightMode = opts.lightMode ?? false;
                        const imageQuality = opts.imageQuality ?? (lightMode ? 0.7 : 0.85);
                        const mapRes = opts.mapResolution ?? (lightMode ? 'medium' : 'high');
                        
                        const mapDimensions = mapRes === 'high' ? { width: 1200, height: 800 } :
                            mapRes === 'medium' ? { width: 900, height: 600 } :
                            { width: 600, height: 400 };
                        
                        const compressedMapImage = await compressImage(mapVersion.image, {
                            maxWidth: mapDimensions.width,
                            maxHeight: mapDimensions.height,
                            quality: imageQuality,
                            format: 'jpeg'
                        });

                        // Calcular dimensiones
                        const img = new Image();
                        img.src = compressedMapImage;

                        await new Promise<void>((resolve, _reject) => {
                            img.onload = () => {
                                try {
                                    const imgAspectRatio = img.width / img.height;
                                    const targetAspectRatio = mapWidth / mapHeight;

                                    let finalWidth = mapWidth;
                                    let finalHeight = mapHeight;
                                    let xOffset = margin;
                                    let yOffset = yPosition;

                                    if (imgAspectRatio > targetAspectRatio) {
                                        finalHeight = mapWidth / imgAspectRatio;
                                        yOffset = yPosition + (mapHeight - finalHeight) / 2;
                                    } else {
                                        finalWidth = mapHeight * imgAspectRatio;
                                        xOffset = margin + (mapWidth - finalWidth) / 2;
                                    }

                                    finalWidth = Math.min(finalWidth, mapWidth);
                                    finalHeight = Math.min(finalHeight, mapHeight);

                                    pdf.addImage(compressedMapImage, 'JPEG', xOffset, yOffset, finalWidth, finalHeight, undefined, 'FAST');
                                    yPosition += mapHeight + 10;
                                    resolve();
                                } catch (error) {
                                    logger.warn(`Error renderizando mapa método ${i + 1}`, { error });
                                    yPosition += 10;
                                    resolve();
                                }
                            };
                            img.onerror = () => {
                                logger.warn(`Error cargando imagen método ${i + 1}`);
                                yPosition += 10;
                                resolve();
                            };
                        });
                    } catch (error) {
                        logger.warn(`Error procesando mapa método ${i + 1}`, { error });
                        yPosition += 10;
                    }
                }
            } else if (routeData.mapImage) {
                // Método original (solo una imagen)
                try {
                    // ✅ OPTIMIZADO: Comprimir imagen según opciones de calidad
                    const opts = (routeData.exportOptions || {}) as InternalExportOptions;
                    const lightMode = opts.lightMode ?? false;
                    const imageQuality = opts.imageQuality ?? (lightMode ? 0.7 : 0.85);
                    const mapRes = opts.mapResolution ?? (lightMode ? 'medium' : 'high');
                    
                    const mapDimensions = mapRes === 'high' ? { width: 1200, height: 800 } :
                        mapRes === 'medium' ? { width: 900, height: 600 } :
                        { width: 600, height: 400 };
                    
                    const compressedMapImage = await compressImage(routeData.mapImage, {
                        maxWidth: mapDimensions.width,
                        maxHeight: mapDimensions.height,
                        quality: imageQuality,
                        format: 'jpeg'
                    });

                    // ✅ MEJORADO: Calcular proporción correcta de la imagen del mapa
                    const img = new Image();
                    img.src = compressedMapImage;

                    // Esperar a que la imagen cargue para obtener sus dimensiones
                    await new Promise<void>((resolve, reject) => {
                        img.onload = () => {
                            try {
                                // Calcular dimensiones manteniendo proporción y ajustando al espacio disponible
                                const imgAspectRatio = img.width / img.height;
                                const targetAspectRatio = mapWidth / mapHeight;

                                let finalWidth = mapWidth;
                                let finalHeight = mapHeight;
                                let xOffset = margin;
                                let yOffset = yPosition;

                                // Ajustar para que la imagen llene el espacio disponible sin distorsión
                                if (imgAspectRatio > targetAspectRatio) {
                                    // Imagen más ancha que el espacio - ajustar altura y centrar verticalmente
                                    finalHeight = mapWidth / imgAspectRatio;
                                    yOffset = yPosition + (mapHeight - finalHeight) / 2;
                                } else {
                                    // Imagen más alta que el espacio - ajustar ancho y centrar horizontalmente
                                    finalWidth = mapHeight * imgAspectRatio;
                                    xOffset = margin + (mapWidth - finalWidth) / 2;
                                }

                                // ✅ Asegurar que las dimensiones no excedan el espacio disponible
                                finalWidth = Math.min(finalWidth, mapWidth);
                                finalHeight = Math.min(finalHeight, mapHeight);

                                // ✅ OPTIMIZADO P1: Usar compresión 'FAST' para mejor balance tamaño/calidad
                                pdf.addImage(compressedMapImage, 'JPEG', xOffset, yOffset, finalWidth, finalHeight, undefined, 'FAST');
                                yPosition += mapHeight + 5;
                                resolve();
                            } catch (error) {
                                logger.error('Error procesando imagen del mapa', { error });
                                reject(error);
                            }
                        };
                        img.onerror = () => {
                            logger.error('Error cargando imagen del mapa');
                            reject(new Error('Error cargando imagen del mapa'));
                        };
                    });

                    pdf.setFontSize(7);
                    pdf.setTextColor(...this.colors.textSecondary);
                    pdf.text(`Ruta con ${routeData.route.length} puntos GPS`, margin, yPosition);
                    yPosition += 8;
                } catch (error) {
                    logger.warn('Error añadiendo mapa al PDF', { error });
                    // Mostrar mensaje de error
                    pdf.setFillColor(...this.colors.light);
                    pdf.roundedRect(margin, yPosition, mapWidth, mapHeight, 3, 3, 'F');
                    pdf.setFontSize(12);
                    pdf.setTextColor(...this.colors.textSecondary);
                    pdf.text('El mapa no pudo cargarse', pageWidth / 2, yPosition + mapHeight / 2 - 10, { align: 'center' });
                    pdf.setFontSize(9);
                    pdf.text(`Ruta con ${routeData.route.length} puntos GPS`, pageWidth / 2, yPosition + mapHeight / 2, { align: 'center' });
                    pdf.text('Verifique que la ruta contiene puntos válidos', pageWidth / 2, yPosition + mapHeight / 2 + 7, { align: 'center' });
                    yPosition += mapHeight + 5;
                }
            } else {
                // No hay imagen de mapa - mostrar placeholder
                pdf.setFillColor(...this.colors.light);
                pdf.roundedRect(margin, yPosition, mapWidth, mapHeight, 3, 3, 'F');

                pdf.setFontSize(12);
                pdf.setTextColor(...this.colors.textSecondary);
                pdf.text('Mapa no disponible', pageWidth / 2, yPosition + mapHeight / 2 - 10, { align: 'center' });

                pdf.setFontSize(9);
                pdf.text(`Ruta con ${routeData.route.length} puntos GPS`, pageWidth / 2, yPosition + mapHeight / 2, { align: 'center' });

                if (routeData.route.length > 0) {
                    const firstPoint = routeData.route[0];
                    const lastPoint = routeData.route[routeData.route.length - 1];
                    if (firstPoint && lastPoint) {
                        pdf.text(`Inicio: ${firstPoint.lat.toFixed(4)}, ${firstPoint.lng.toFixed(4)}`, pageWidth / 2, yPosition + mapHeight / 2 + 7, { align: 'center' });
                        pdf.text(`Fin: ${lastPoint.lat.toFixed(4)}, ${lastPoint.lng.toFixed(4)}`, pageWidth / 2, yPosition + mapHeight / 2 + 14, { align: 'center' });
                    }
                } else {
                    pdf.text('No hay puntos GPS válidos para mostrar', pageWidth / 2, yPosition + mapHeight / 2 + 7, { align: 'center' });
                }

                yPosition += mapHeight + 8;
            }

            // ANÁLISIS DE EVENTOS - ✅ MEJORADO: Agrupado por tipo y severidad
            if (routeData.events && routeData.events.length > 0) {
                checkPageBreak(60);
                yPosition = renderSectionHeader(pdf, `EVENTOS DEL RECORRIDO (${routeData.events.length})`, margin, contentWidth, yPosition, this.colors.warning, pdfTheme);

                // ✅ NUEVO: Agrupar eventos por categoría (Estabilidad, Velocidad, Geocercas, Operacionales)
                const stabilityEvents = routeData.events.filter(e => {
                    const type = (e.type || '').toLowerCase();
                    return type.includes('estabilidad') || type.includes('stability') ||
                        type.includes('si') || (!type.includes('velocidad') &&
                            !type.includes('speed') && !type.includes('geofence') &&
                            !type.includes('geocerca') && !type.includes('operacional') &&
                            !type.includes('operational') && !type.includes('violation'));
                });
                const speedEvents = routeData.events.filter(e => {
                    const type = (e.type || '').toLowerCase();
                    return type.includes('velocidad') || type.includes('speed') ||
                        type.includes('violation');
                });
                const geofenceEvents = routeData.events.filter(e => {
                    const type = (e.type || '').toLowerCase();
                    return type.includes('geofence') || type.includes('geocerca') ||
                        type.includes('zona');
                });
                const operationalEvents = routeData.events.filter(e => {
                    const type = (e.type || '').toLowerCase();
                    return type.includes('operacional') || type.includes('operational') ||
                        type.includes('clave') || type.includes('key');
                });

                // Resumen de eventos
                pdf.setFillColor(...this.colors.light);
                pdf.roundedRect(margin, yPosition, contentWidth, 30, 2, 2, 'F');

                pdf.setFontSize(10);
                pdf.setTextColor(...this.colors.text);
                pdf.text('RESUMEN DE EVENTOS POR TIPO:', margin + 5, yPosition + 7);

                pdf.setFontSize(9);
                pdf.setTextColor(...this.colors.secondary);
                pdf.text(`Total: ${routeData.events.length} eventos`, margin + 5, yPosition + 13);
                pdf.text(`• Estabilidad: ${stabilityEvents.length}`, margin + 5, yPosition + 19);
                pdf.text(`• Velocidad: ${speedEvents.length}`, margin + 5, yPosition + 25);
                pdf.text(`• Geocercas: ${geofenceEvents.length}`, contentWidth / 2 + margin, yPosition + 19);
                pdf.text(`• Operacionales: ${operationalEvents.length}`, contentWidth / 2 + margin, yPosition + 25);

                yPosition += 35;

                // ✅ NUEVO: Renderizar tablas separadas por tipo
                if (stabilityEvents.length > 0) {
                    yPosition = this.renderEventsByTypeAndSeverity(
                        pdf,
                        stabilityEvents,
                        'Eventos de Estabilidad',
                        margin,
                        contentWidth,
                        yPosition,
                        checkPageBreak,
                        pageHeight
                    );
                    yPosition += 10;
                }

                if (speedEvents.length > 0) {
                    yPosition = this.renderEventsByTypeAndSeverity(
                        pdf,
                        speedEvents,
                        'Eventos de Velocidad',
                        margin,
                        contentWidth,
                        yPosition,
                        checkPageBreak,
                        pageHeight
                    );
                    yPosition += 10;
                }

                if (geofenceEvents.length > 0) {
                    yPosition = this.renderEventsByTypeAndSeverity(
                        pdf,
                        geofenceEvents,
                        'Eventos de Geocercas',
                        margin,
                        contentWidth,
                        yPosition,
                        checkPageBreak,
                        pageHeight
                    );
                    yPosition += 10;
                }

                if (operationalEvents.length > 0) {
                    yPosition = this.renderEventsByTypeAndSeverity(
                        pdf,
                        operationalEvents,
                        'Eventos Operacionales',
                        margin,
                        contentWidth,
                        yPosition,
                        checkPageBreak,
                        pageHeight
                    );
                }

                // ✅ MEJORA: Añadir gráficas de eventos si hay datos (eventos o stabilityChartData) y la opción está habilitada
                const routeIncludeCharts = routeData.exportOptions?.includeCharts !== false;
                const stabilityChartData = (routeData as { stabilityChartData?: unknown[] }).stabilityChartData;
                const hasEventsForCharts = (routeData.events && routeData.events.length > 0) || (stabilityChartData != null && stabilityChartData.length > 0);
                if (routeIncludeCharts && hasEventsForCharts) {
                    yPosition = await this.renderEventCharts(
                        pdf,
                        routeData,
                        margin,
                        contentWidth,
                        yPosition,
                        checkPageBreak,
                        pageHeight
                    );
                }
            }

            // ✅ NARRATIVAS: Resumen del día y salidas (expandir Narrativas antes de exportar para incluirlas)
            const narrativas = (routeData as { narrativas?: { resumenDia?: string[]; salidas?: Array<{ numero: number; titulo: string; horaInicio: string; horaFin: string; duracionMinutos: number; distanciaKm: number; intervenciones?: Array<{ hora: string; ubicacion: string; duracionMinutos: number }>; segmentos?: Array<{ tipo: string; tipoNombre: string; horaInicio: string; horaFin: string; duracionSegundos: number; distanciaMetros: number; rotativoOn: boolean }>; timeline?: string[] }>; totalSalidas?: number; totalIntervenciones?: number } }).narrativas;
            if (narrativas && (narrativas.resumenDia?.length || narrativas.salidas?.length)) {
                yPosition = this.renderNarrativasSection(pdf, narrativas, margin, contentWidth, yPosition, checkPageBreak, pageHeight);
            }

            // ✅ CORRECCIÓN: ANÁLISIS DE CADA SALIDA - Página separada por sesión
            if (routeData.dailyMode && routeData.sessionAnalyses && routeData.sessionAnalyses.length > 0) {
                // Primero: Página de resumen general
                checkPageBreak(60);

                pdf.setFillColor(...this.colors.success);
                pdf.rect(margin, yPosition, contentWidth, 7, 'F');
                pdf.setFontSize(14);
                pdf.setTextColor(255, 255, 255);
                pdf.text(`RESUMEN DEL DÍA - ${routeData.sessionAnalyses.length} SESIÓN(ES)`, margin + 3, yPosition + 5);
                yPosition += 12;

                // Resumen general
                pdf.setFillColor(...this.colors.light);
                pdf.roundedRect(margin, yPosition, contentWidth, 25, 2, 2, 'F');

                pdf.setFontSize(10);
                pdf.setTextColor(...this.colors.text);
                pdf.text('RESUMEN DEL DÍA:', margin + 5, yPosition + 7);

                pdf.setFontSize(9);
                pdf.setTextColor(...this.colors.secondary);
                pdf.text(`Total de Salidas: ${routeData.totalSessions || routeData.sessionAnalyses.length}`, margin + 5, yPosition + 13);
                pdf.text(`Distancia Total: ${routeData.distance.toFixed(2)} km`, margin + 5, yPosition + 18);
                pdf.text(`Duración Total: ${routeData.duration}`, margin + 5, yPosition + 23);

                pdf.text(`Velocidad Promedio: ${routeData.avgSpeed.toFixed(1)} km/h`, contentWidth / 2 + margin, yPosition + 13);
                pdf.text(`Velocidad Máxima: ${routeData.maxSpeed.toFixed(1)} km/h`, contentWidth / 2 + margin, yPosition + 18);
                pdf.text(`Total Eventos: ${routeData.events?.length || 0}`, contentWidth / 2 + margin, yPosition + 23);

                yPosition += 30;

                // Tabla resumen de todas las sesiones
                pdf.setFillColor(...this.colors.primary);
                pdf.rect(margin, yPosition, contentWidth, 7, 'F');
                pdf.setFontSize(8);
                pdf.setTextColor(255, 255, 255);

                const colWidths = [12, 25, 25, 25, 25, 20, 20];
                const headers = ['#', 'Inicio', 'Fin', 'Duración', 'Distancia', 'V. Prom.', 'V. Max.'];

                let xPos = margin + 2;
                headers.forEach((header, i) => {
                    pdf.text(header, xPos, yPosition + 5);
                    xPos += colWidths[i] || 20;
                });

                yPosition += 7;

                pdf.setFontSize(7);
                routeData.sessionAnalyses.forEach((session, idx) => {
                    checkPageBreak(7);

                    if (idx % 2 === 0) {
                        pdf.setFillColor(...this.colors.light);
                        pdf.rect(margin, yPosition, contentWidth, 7, 'F');
                    }

                    pdf.setTextColor(...this.colors.text);
                    xPos = margin + 2;

                    // Número de sesión
                    pdf.text(session.sessionNumber.toString(), xPos, yPosition + 5);
                    xPos += colWidths[0] || 12;

                    // Hora inicio
                    const startTime = formatTimeOnly(session.startTime);
                    pdf.text(startTime, xPos, yPosition + 5);
                    xPos += colWidths[1] || 25;

                    // Hora fin
                    const endTime = formatTimeOnly(session.endTime);
                    pdf.text(endTime, xPos, yPosition + 5);
                    xPos += colWidths[2] || 25;

                    // Duración
                    pdf.text(session.duration, xPos, yPosition + 5);
                    xPos += colWidths[3] || 25;

                    // Distancia
                    pdf.text(`${session.distance.toFixed(2)} km`, xPos, yPosition + 5);
                    xPos += colWidths[4] || 25;

                    // Velocidad promedio
                    pdf.text(`${session.avgSpeed.toFixed(1)} km/h`, xPos, yPosition + 5);
                    xPos += colWidths[5] || 20;

                    // Velocidad máxima
                    pdf.text(`${session.maxSpeed.toFixed(1)} km/h`, xPos, yPosition + 5);

                    yPosition += 7;
                });

                // ✅ CORRECCIÓN: Crear una página separada para cada sesión
                routeData.sessionAnalyses.forEach((session, _idx) => {
                    pdf.addPage();
                    yPosition = margin;
                    
                    // Renderizar página completa de sesión
                    yPosition = this.renderSessionPage(
                        pdf,
                        session,
                        routeData.vehicleName,
                        routeData.events?.filter((e: Record<string, unknown>) => {
                            // Filtrar eventos de esta sesión si es posible
                            const eventTime = new Date(e.timestamp);
                            const sessionStart = new Date(session.startTime);
                            const sessionEnd = new Date(session.endTime);
                            return eventTime >= sessionStart && eventTime <= sessionEnd;
                        }) || [],
                        margin,
                        contentWidth,
                        yPosition,
                        pageHeight
                    );
                });
            }

            // PIE DE PÁGINA
            this.addFooterToAllPages(pdf, {
                tabName: `Recorrido_${routeData.vehicleIdentifier || routeData.vehicleName}_${routeData.sessionId}`,
                tabIndex: 98,
                kpis: [],
                generatedBy: 'Sistema'
            } as Record<string, unknown>, pageWidth, pageHeight, margin);

            // ✅ Sección de análisis y recomendaciones eliminada según solicitud del usuario

            // Guardar
            const now = new Date();
            const fileDateStr = now.toISOString().split('T')[0];
            const fileName = `DobackSoft_Recorrido_${routeData.vehicleIdentifier || routeData.vehicleName}_${routeData.sessionId}_${fileDateStr}.pdf`;

            logger.info('Guardando PDF', { fileName, sessionId: routeData.sessionId });

            try {
                pdf.save(fileName);
                logger.info('PDF de recorrido generado y descargado exitosamente', {
                    sessionId: routeData.sessionId,
                    fileName,
                    totalPages: pdf.getNumberOfPages()
                });
            } catch (saveError) {
                logger.error('Error al guardar PDF', {
                    error: saveError instanceof Error ? saveError.message : String(saveError),
                    fileName,
                    sessionId: routeData.sessionId
                });
                throw saveError;
            }
        } catch (error) {
            logger.error('Error generando PDF de recorrido', {
                error: error instanceof Error ? error.message : String(error),
                stack: error instanceof Error ? error.stack : undefined,
                sessionId: routeData.sessionId,
                vehicleName: routeData.vehicleName
            });
            throw error;
        }
    }

    /**
     * Genera comentario automático para análisis de recorridos
     */
    private generateRouteAnalysisComment(
        distance: number,
        durationSeconds: number,
        avgSpeed: number,
        efficiency: number,
        eventsCount: number
    ): string {
        const durationHours = durationSeconds / 3600;
        const efficiencyPct = efficiency * 100;

        const sections: string[] = [];

        sections.push(
            `**Análisis del Recorrido**: El recorrido cubrió una distancia de **${distance.toFixed(2)} km** ` +
            `en un tiempo de **${durationHours.toFixed(2)} horas**, ` +
            `con una velocidad promedio de **${avgSpeed.toFixed(1)} km/h**. ` +
            `Se registraron **${eventsCount} evento(s)** de inestabilidad durante el recorrido.\n\n`
        );

        sections.push(
            `**Eficiencia**: La eficiencia del recorrido se estima en **${efficiencyPct.toFixed(1)}%**. ` +
            `Este valor considera la relación entre distancia recorrida, tiempo empleado y eventos registrados.\n\n`
        );

        if (efficiencyPct > 80) {
            sections.push(
                `**Interpretación**: El recorrido muestra una alta eficiencia, con buena relación entre ` +
                `distancia y tiempo, y pocos eventos de inestabilidad. La conducción fue eficiente y segura.\n\n`
            );
        } else if (efficiencyPct > 60) {
            sections.push(
                `**Interpretación**: El recorrido muestra una eficiencia moderada. Se recomienda revisar ` +
                `los patrones de conducción y las rutas utilizadas para mejorar la eficiencia.\n\n`
            );
        } else {
            sections.push(
                `**Interpretación**: El recorrido muestra una eficiencia baja. Se recomienda un análisis ` +
                `detallado de los factores que afectan la eficiencia, como rutas, velocidad y eventos de inestabilidad.\n\n`
            );
        }

        if (eventsCount > 5) {
            sections.push(
                `**Atención**: El número de eventos registrados es elevado. Se recomienda revisar ` +
                `las condiciones de conducción y considerar medidas correctivas.\n\n`
            );
        }

        sections.push(
            `**Recomendaciones**:\n` +
            `- Optimizar rutas para reducir tiempo y distancia innecesarios\n` +
            `- Mantener velocidades adecuadas según condiciones del tráfico y la vía\n` +
            `- Anticipar y evitar zonas con alto número de eventos\n` +
            `- Revisar patrones de conducción para mejorar eficiencia y seguridad\n`
        );

        return sections.join('');
    }

    /**
     * Envuelve texto en líneas según ancho máximo
     */
    private wrapText(text: string, maxWidth: number, pdf: jsPDF): string[] {
        const words = text.split(' ');
        const lines: string[] = [];
        let currentLine = '';

        words.forEach(word => {
            const testLine = currentLine + (currentLine ? ' ' : '') + word;
            const testWidth = pdf.getTextWidth(testLine);

            if (testWidth > maxWidth && currentLine) {
                lines.push(currentLine);
                currentLine = word;
            } else {
                currentLine = testLine;
            }
        });

        if (currentLine) {
            lines.push(currentLine);
        }

        return lines;
    }

    /**
     * ✅ NUEVO: Renderiza tablas de excesos de velocidad separadas por tipo
     */
    private renderSpeedViolationsByType(
        pdf: jsPDF,
        violations: SpeedViolationDetail[],
        margin: number,
        contentWidth: number,
        yPosition: number,
        checkPageBreak: (height: number) => boolean,
        pageHeight: number,
        _includeAllEvents = false
    ): number {
        // Agrupar por tipo
        const grave = violations.filter(v => v.violationType === 'grave');
        const moderada = violations.filter(v => v.violationType === 'moderada');
        const leve = violations.filter(v => v.violationType === 'leve');

        // Renderizar tabla de GRAVES
        if (grave.length > 0) {
            checkPageBreak(80);
            pdf.setFillColor(220, 38, 38); // Rojo
            pdf.rect(margin, yPosition, contentWidth, 8, 'F');
            pdf.setFontSize(12);
            pdf.setTextColor(255, 255, 255);
            pdf.setFont('helvetica', 'bold');
            pdf.text(`EXCESOS DE VELOCIDAD - GRAVES (${grave.length})`, margin + 3, yPosition + 6);
            yPosition += 12;

            yPosition = this.renderViolationsTable(pdf, grave, margin, contentWidth, yPosition, checkPageBreak, pageHeight);
            yPosition += 10;
        }

        // Renderizar tabla de MODERADAS
        if (moderada.length > 0) {
            checkPageBreak(80);
            pdf.setFillColor(251, 146, 60); // Naranja
            pdf.rect(margin, yPosition, contentWidth, 8, 'F');
            pdf.setFontSize(12);
            pdf.setTextColor(255, 255, 255);
            pdf.setFont('helvetica', 'bold');
            pdf.text(`EXCESOS DE VELOCIDAD - MODERADAS (${moderada.length})`, margin + 3, yPosition + 6);
            yPosition += 12;

            yPosition = this.renderViolationsTable(pdf, moderada, margin, contentWidth, yPosition, checkPageBreak, pageHeight);
            yPosition += 10;
        }

        // Renderizar tabla de LEVES
        if (leve.length > 0) {
            checkPageBreak(80);
            pdf.setFillColor(234, 179, 8); // Amarillo
            pdf.rect(margin, yPosition, contentWidth, 8, 'F');
            pdf.setFontSize(12);
            pdf.setTextColor(255, 255, 255);
            pdf.setFont('helvetica', 'bold');
            pdf.text(`EXCESOS DE VELOCIDAD - LEVES (${leve.length})`, margin + 3, yPosition + 6);
            yPosition += 12;

            yPosition = this.renderViolationsTable(pdf, leve, margin, contentWidth, yPosition, checkPageBreak, pageHeight);
        }

        return yPosition;
    }

    /**
     * ✅ NUEVO: Renderiza tabla detallada de excesos
     */
    private renderViolationsTable(
        pdf: jsPDF,
        violations: SpeedViolationDetail[],
        margin: number,
        contentWidth: number,
        yPosition: number,
        checkPageBreak: (height: number) => boolean,
        pageHeight: number,
        _includeAllEvents = false
    ): number {
        const rowHeight = 6;
        const headerHeight = 7;

        // Encabezados
        checkPageBreak(headerHeight + (violations.length * rowHeight) + 10);

        pdf.setFillColor(248, 250, 252);
        pdf.rect(margin, yPosition, contentWidth, headerHeight, 'F');

        pdf.setFontSize(7);
        pdf.setTextColor(...this.colors.text);
        pdf.setFont('helvetica', 'bold');

        // Más espacio para Fecha/Hora (DD/MM/YYYY, HH:MM:SS) y Ubicación (usar todo el ancho)
        const colWidths = [32, 22, 18, 16, 18, 12, Math.max(contentWidth - 118, 50)];
        const headers = ['Fecha/Hora', 'Vehículo', 'Velocidad', 'Límite', 'Exceso', 'Rotativo', 'Ubicación'];
        let xPos = margin + 2;

        headers.forEach((header, i) => {
            pdf.text(header, xPos, yPosition + 5);
            xPos += colWidths[i] || 20;
        });

        yPosition += headerHeight;

        // Filas de datos
        pdf.setFont('helvetica', 'normal');
        pdf.setFontSize(6);

        const ubicacionWidth = Math.max(colWidths[6], 50);

        violations.forEach((violation, index) => {
            if (yPosition + rowHeight > pageHeight - margin - PAGE_FOOTER_ZONE_MM) {
                pdf.addPage();
                yPosition = margin;
            }

            // Fondo alternado
            if (index % 2 === 0) {
                pdf.setFillColor(249, 250, 251);
                pdf.rect(margin, yPosition, contentWidth, rowHeight, 'F');
            }

            xPos = margin + 2;

            // Fecha/Hora - formato completo DD/MM/YYYY, HH:MM:SS (20 chars)
            const dateStr = formatDateTime(violation.timestamp);
            pdf.text(dateStr.substring(0, 20), xPos, yPosition + 4);
            xPos += colWidths[0] || 32;

            // Vehículo
            pdf.text((violation.vehicleName || 'N/A').substring(0, 18), xPos, yPosition + 4);
            xPos += colWidths[1] || 22;

            // Velocidad
            pdf.text(`${violation.speed.toFixed(0)} km/h`, xPos, yPosition + 4);
            xPos += colWidths[2] || 18;

            // Límite
            pdf.text(`${violation.speedLimit} km/h`, xPos, yPosition + 4);
            xPos += colWidths[3] || 16;

            // Exceso
            pdf.text(`+${violation.excess.toFixed(0)} km/h`, xPos, yPosition + 4);
            xPos += colWidths[4] || 18;

            // Rotativo
            pdf.text(violation.rotativoOn ? 'SÍ' : 'NO', xPos, yPosition + 4);
            xPos += colWidths[5] || 12;

            // Ubicación - usar ancho completo, truncar solo si excede (aprox 55 chars en 65mm)
            const location = violation.location || (violation.coordinates
                ? `${violation.coordinates.lat.toFixed(4)}, ${violation.coordinates.lng.toFixed(4)}`
                : 'N/A');
            const locLines = pdf.splitTextToSize(location, ubicacionWidth - 2);
            pdf.text(locLines[0] || location.substring(0, 50), xPos, yPosition + 4);
            xPos += colWidths[6] || ubicacionWidth;

            yPosition += rowHeight;
        });

        return yPosition;
    }

    /**
     * ✅ NUEVO: Renderiza eventos agrupados por tipo y severidad
     */
    private renderEventsByTypeAndSeverity(
        pdf: jsPDF,
        events: StabilityEventItem[],
        sectionTitle: string,
        margin: number,
        contentWidth: number,
        yPosition: number,
        checkPageBreak: (height: number) => boolean,
        pageHeight: number,
        _includeAllEvents = false
    ): number {
        // Agrupar por severidad
        const grave = events.filter(e => (e.severity || '').toLowerCase() === 'grave');
        const moderada = events.filter(e => (e.severity || '').toLowerCase() === 'moderada');
        const leve = events.filter(e => {
            const sev = (e.severity || '').toLowerCase();
            return sev !== 'grave' && sev !== 'moderada';
        });

        // Renderizar tabla de GRAVES
        if (grave.length > 0) {
            checkPageBreak(80);
            pdf.setFillColor(220, 38, 38); // Rojo
            pdf.rect(margin, yPosition, contentWidth, 8, 'F');
            pdf.setFontSize(12);
            pdf.setTextColor(255, 255, 255);
            pdf.text(`${sectionTitle} - Graves (${grave.length})`, margin + 5, yPosition + 6);
            yPosition += 12;
            yPosition = this.renderEventsTable(pdf, grave, margin, contentWidth, yPosition, checkPageBreak, pageHeight);
            yPosition += 10;
        }

        // Renderizar tabla de MODERADAS
        if (moderada.length > 0) {
            checkPageBreak(80);
            pdf.setFillColor(251, 146, 60); // Naranja
            pdf.rect(margin, yPosition, contentWidth, 8, 'F');
            pdf.setFontSize(12);
            pdf.setTextColor(255, 255, 255);
            pdf.text(`${sectionTitle} - Moderadas (${moderada.length})`, margin + 5, yPosition + 6);
            yPosition += 12;
            yPosition = this.renderEventsTable(pdf, moderada, margin, contentWidth, yPosition, checkPageBreak, pageHeight);
            yPosition += 10;
        }

        // Renderizar tabla de LEVES
        if (leve.length > 0) {
            checkPageBreak(80);
            pdf.setFillColor(234, 179, 8); // Amarillo
            pdf.rect(margin, yPosition, contentWidth, 8, 'F');
            pdf.setFontSize(12);
            pdf.setTextColor(255, 255, 255);
            pdf.text(`${sectionTitle} - Leves (${leve.length})`, margin + 5, yPosition + 6);
            yPosition += 12;
            yPosition = this.renderEventsTable(pdf, leve, margin, contentWidth, yPosition, checkPageBreak, pageHeight);
        }

        return yPosition;
    }

    /**
     * ✅ NUEVO: Renderiza tabla de eventos (con columnas SI y aceleraciones cuando existen)
     */
    private renderEventsTable(
        pdf: jsPDF,
        events: StabilityEventItem[],
        margin: number,
        contentWidth: number,
        yPosition: number,
        checkPageBreak: (height: number) => boolean,
        pageHeight: number,
        _includeAllEvents = false
    ): number {
        const rowHeight = 6;
        const headerHeight = 7;

        const hasSi = events.some((e: Record<string, unknown>) => e.si !== undefined && e.si !== null && !isNaN(Number(e.si)));
        const hasLateralAccel = events.some((e: Record<string, unknown>) => {
            const v = e.lateralAccel ?? e.lateral_accel ?? (e.ax != null && !isNaN(Number(e.ax)) ? e.ax : null);
            return v != null;
        });
        const hasLongitudinalAccel = events.some((e: Record<string, unknown>) => {
            const v = e.longitudinalAccel ?? e.longitudinal_accel ?? (e.ay != null && !isNaN(Number(e.ay)) ? e.ay : null);
            return v != null;
        });

        const extraCols: { key: string; header: string; width: number }[] = [];
        if (hasSi) extraCols.push({ key: 'si', header: 'SI', width: 12 });
        if (hasLateralAccel) extraCols.push({ key: 'lateral', header: 'Acel. lat', width: 14 });
        if (hasLongitudinalAccel) extraCols.push({ key: 'longitudinal', header: 'Acel. long', width: 14 });

        const baseWidth = contentWidth - extraCols.reduce((s, c) => s + c.width, 0);
        const colWidths: number[] = [
            Math.floor(baseWidth * 0.12),
            Math.floor(baseWidth * 0.28),
            Math.floor(baseWidth * 0.42),
            Math.floor(baseWidth * 0.18)
        ];
        const headers = ['Hora', 'Tipo', 'Ubicación', 'Severidad', ...extraCols.map(c => c.header)];
        colWidths.push(...extraCols.map(c => c.width));

        pdf.setFillColor(248, 250, 252);
        pdf.rect(margin, yPosition, contentWidth, headerHeight, 'F');
        pdf.setFontSize(7);
        pdf.setTextColor(...this.colors.text);
        pdf.setFont('helvetica', 'bold');
        let xPos = margin + 2;
        headers.forEach((header, i) => {
            pdf.text(header, xPos, yPosition + 5);
            xPos += colWidths[i] || 20;
        });
        yPosition += headerHeight;

        pdf.setFont('helvetica', 'normal');
        pdf.setFontSize(6);

        events.forEach((event, index) => {
            if (yPosition + rowHeight > pageHeight - margin - PAGE_FOOTER_ZONE_MM) {
                pdf.addPage();
                yPosition = margin;
            }

            if (index % 2 === 0) {
                pdf.setFillColor(249, 250, 251);
                pdf.rect(margin, yPosition, contentWidth, rowHeight, 'F');
            }

            const textColor = event.severity === 'grave' ? this.colors.danger :
                event.severity === 'moderada' ? this.colors.warning :
                    this.colors.text;
            pdf.setTextColor(...textColor);

            xPos = margin + 2;

            const time = formatTimeOnly(event.timestamp);
            pdf.text(time, xPos, yPosition + 4);
            xPos += colWidths[0] || 22;

            pdf.setTextColor(...this.colors.text);
            let typeWithoutSeverity = event.type || 'N/A';
            typeWithoutSeverity = typeWithoutSeverity.replace(/^(Leve|Moderada|Grave):\s*/i, '');
            const type = typeWithoutSeverity.length > 35
                ? typeWithoutSeverity.substring(0, 33) + '...'
                : typeWithoutSeverity;
            pdf.text(type, xPos, yPosition + 4);
            xPos += colWidths[1] || 40;

            const location = event.location || (event.lat && event.lng ? `${event.lat.toFixed(4)}, ${event.lng.toFixed(4)}` : 'N/A');
            const locationText = location.length > 50
                ? location.substring(0, 48) + '...'
                : location;
            pdf.text(locationText, xPos, yPosition + 4);
            xPos += colWidths[2] || 72;

            pdf.setTextColor(...textColor);
            pdf.text((event.severity || 'N/A').toUpperCase(), xPos, yPosition + 4);
            xPos += colWidths[3] || 26;

            let colIdx = 4;
            if (hasSi) {
                const siVal = event.si != null && !isNaN(Number(event.si))
                    ? (Number(event.si) * 100).toFixed(1) + '%'
                    : '—';
                pdf.text(siVal, xPos, yPosition + 4);
                xPos += colWidths[colIdx++] || 12;
            }
            if (hasLateralAccel) {
                const v = event.lateralAccel ?? event.lateral_accel ?? event.ax;
                const latVal = v != null && !isNaN(Number(v)) ? Number(v).toFixed(2) + ' m/s²' : '—';
                pdf.text(latVal, xPos, yPosition + 4);
                xPos += colWidths[colIdx++] || 14;
            }
            if (hasLongitudinalAccel) {
                const v = event.longitudinalAccel ?? event.longitudinal_accel ?? event.ay;
                const longVal = v != null && !isNaN(Number(v)) ? Number(v).toFixed(2) + ' m/s²' : '—';
                pdf.text(longVal, xPos, yPosition + 4);
            }

            yPosition += rowHeight;
        });

        return yPosition;
    }

    /**
     * ✅ Renderiza sección de narrativas (resumen del día y salidas con intervenciones)
     */
    private renderNarrativasSection(
        pdf: jsPDF,
        narrativas: { resumenDia?: string[]; salidas?: Array<{ numero: number; titulo: string; horaInicio: string; horaFin: string; duracionMinutos: number; distanciaKm: number; intervenciones?: Array<{ hora: string; ubicacion: string; duracionMinutos: number }>; segmentos?: Array<{ tipo: string; tipoNombre: string; horaInicio: string; horaFin: string; duracionSegundos: number; distanciaMetros: number; rotativoOn: boolean }>; timeline?: string[] }>; totalSalidas?: number; totalIntervenciones?: number },
        margin: number,
        contentWidth: number,
        yPosition: number,
        checkPageBreak: (height: number) => boolean,
        _pageHeight: number
    ): number {
        const lineHeight = 5;
        const sectionGap = 8;

        checkPageBreak(80);
        yPosition = renderSectionHeader(pdf, 'NARRATIVAS DEL DÍA', margin, contentWidth, yPosition, this.colors.info, pdfTheme);

        pdf.setFontSize(9);
        pdf.setTextColor(...this.colors.secondary);
        const totalSalidas = narrativas.totalSalidas ?? narrativas.salidas?.length ?? 0;
        const totalIntervenciones = narrativas.totalIntervenciones ?? narrativas.salidas?.reduce((sum, s) => sum + (s.intervenciones?.length ?? 0), 0) ?? 0;
        pdf.text(`Resumen: ${totalSalidas} salida(s), ${totalIntervenciones} intervención(es)`, margin, yPosition);
        yPosition += lineHeight + sectionGap;

        // Resumen del día
        if (narrativas.resumenDia && narrativas.resumenDia.length > 0) {
            checkPageBreak(30);
            pdf.setFontSize(10);
            pdf.setTextColor(...this.colors.text);
            pdf.setFont('helvetica', 'bold');
            pdf.text('Resumen del día:', margin, yPosition);
            yPosition += lineHeight + 2;

            pdf.setFont('helvetica', 'normal');
            pdf.setFontSize(9);
            for (const line of narrativas.resumenDia) {
                checkPageBreak(lineHeight + 2);
                const wrapped = this.wrapText(line, contentWidth - 4, pdf);
                for (const w of wrapped) {
                    pdf.setTextColor(...this.colors.text);
                    pdf.text(w, margin + 3, yPosition);
                    yPosition += lineHeight;
                }
                yPosition += 2;
            }
            yPosition += sectionGap;
        }

        // Salidas con intervenciones y segmentos
        if (narrativas.salidas && narrativas.salidas.length > 0) {
            for (const salida of narrativas.salidas) {
                checkPageBreak(50);
                pdf.setFillColor(...this.colors.light);
                pdf.roundedRect(margin, yPosition, contentWidth, 8, 2, 2, 'F');
                pdf.setFontSize(10);
                pdf.setTextColor(...this.colors.primary);
                pdf.setFont('helvetica', 'bold');
                const titulo = (salida.titulo || `Salida ${salida.numero}`).substring(0, 80);
                pdf.text(titulo, margin + 4, yPosition + 5);
                pdf.setFont('helvetica', 'normal');
                pdf.setFontSize(8);
                pdf.setTextColor(...this.colors.secondary);
                pdf.text(`${salida.horaInicio} - ${salida.horaFin} · ${salida.duracionMinutos} min · ${salida.distanciaKm?.toFixed(2) ?? '—'} km`, margin + 4, yPosition + 7);
                yPosition += 12;

                if (salida.intervenciones && salida.intervenciones.length > 0) {
                    pdf.setFontSize(9);
                    pdf.setTextColor(...this.colors.text);
                    for (const interv of salida.intervenciones) {
                        checkPageBreak(lineHeight + 2);
                        const loc = (interv.ubicacion || 'Ubicación desconocida').length > 60 ? interv.ubicacion.substring(0, 58) + '...' : interv.ubicacion;
                        pdf.text(`• ${interv.hora} - ${loc} (${interv.duracionMinutos} min)`, margin + 4, yPosition);
                        yPosition += lineHeight + 1;
                    }
                    yPosition += 4;
                }

                if (salida.segmentos && salida.segmentos.length > 0) {
                    pdf.setFontSize(8);
                    pdf.setTextColor(...this.colors.secondary);
                    for (const seg of salida.segmentos.slice(0, 10)) {
                        checkPageBreak(lineHeight + 1);
                        const rot = seg.rotativoOn ? ' [rotativo]' : '';
                        pdf.text(`  ${seg.tipoNombre}: ${seg.horaInicio}-${seg.horaFin} · ${(seg.distanciaMetros / 1000).toFixed(2)} km${rot}`, margin + 4, yPosition);
                        yPosition += lineHeight;
                    }
                    if (salida.segmentos.length > 10) {
                        pdf.text(`  ... y ${salida.segmentos.length - 10} segmentos más`, margin + 4, yPosition);
                        yPosition += lineHeight;
                    }
                    yPosition += 4;
                }

                if (salida.timeline && salida.timeline.length > 0) {
                    for (const t of salida.timeline.slice(0, 5)) {
                        checkPageBreak(lineHeight + 1);
                        const wrapped = this.wrapText(t, contentWidth - 8, pdf);
                        for (const w of wrapped) {
                            pdf.setTextColor(...this.colors.text);
                            pdf.text('  ' + w, margin + 4, yPosition);
                            yPosition += lineHeight;
                        }
                    }
                    if (salida.timeline.length > 5) {
                        pdf.setTextColor(...this.colors.secondary);
                        pdf.text(`  ... y ${salida.timeline.length - 5} líneas más`, margin + 4, yPosition);
                        yPosition += lineHeight;
                    }
                    yPosition += sectionGap;
                }

                yPosition += sectionGap;
            }
        }

        return yPosition;
    }

    /**
     * ✅ MEJORA: Renderiza gráficas de eventos del recorrido
     */
    private async renderEventCharts(
        pdf: jsPDF,
        routeData: Record<string, unknown>,
        margin: number,
        contentWidth: number,
        yPosition: number,
        checkPageBreak: (height: number) => boolean,
        _pageHeight: number
    ): Promise<number> {
        checkPageBreak(100);
        yPosition = renderSectionHeader(pdf, 'GRÁFICAS DE ANÁLISIS', margin, contentWidth, yPosition, this.colors.info, pdfTheme);

        // Separar eventos de estabilidad y velocidad
        const eventsList = (routeData.events as Array<Record<string, unknown>>) || [];
        const stabilityEvents = eventsList.filter((e: Record<string, unknown>) => {
            const type = String(e.type || '').toLowerCase();
            return !type.includes('velocidad') && !type.includes('speed') && !type.includes('violation');
        });
        const _speedEvents = eventsList.filter((e: Record<string, unknown>) => {
            const type = String(e.type || '').toLowerCase();
            return type.includes('velocidad') || type.includes('speed') || type.includes('violation');
        });

        // Gráfica de distribución de eventos por severidad (estabilidad)
        if (stabilityEvents.length > 0) {
            const graveCount = stabilityEvents.filter((e: Record<string, unknown>) => String(e.severity || '').toLowerCase() === 'grave').length;
            const moderadaCount = stabilityEvents.filter((e: Record<string, unknown>) => String(e.severity || '').toLowerCase() === 'moderada').length;
            const leveCount = stabilityEvents.length - graveCount - moderadaCount;

            if (graveCount > 0 || moderadaCount > 0 || leveCount > 0) {
                try {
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
                                text: 'Distribución de Eventos de Estabilidad',
                                fontSize: 14,
                                fontColor: '#000000' // ✅ CORRECCIÓN: Texto negro en título
                            },
                            legend: {
                                position: 'bottom',
                                labels: {
                                    fontColor: '#000000' // ✅ CORRECCIÓN: Texto negro en leyenda
                                }
                            }
                        }
                    }))}&backgroundColor=white`; // ✅ CORRECCIÓN: Fondo blanco como parámetro de query

                    const response = await fetch(chartUrl);
                    if (!response.ok) throw new Error(`QuickChart: ${response.status}`);
                    const blob = await response.blob();
                    const reader = new FileReader();
                    const base64Image = await new Promise<string>((resolve, reject) => {
                        reader.onloadend = () => resolve(reader.result as string);
                        reader.onerror = reject;
                        reader.readAsDataURL(blob);
                    });

                    checkPageBreak(80);
                    pdf.setFontSize(11);
                    pdf.setTextColor(...this.colors.text);
                    pdf.text('Eventos de Estabilidad por Severidad', margin, yPosition);
                    yPosition += 8;

                    const img = new Image();
                    img.src = base64Image;
                    await new Promise<void>((resolve) => {
                        img.onload = () => {
                            pdf.addImage(base64Image, 'PNG', margin, yPosition, contentWidth, PDF_CHART_HEIGHT_MM);
                            yPosition += PDF_CHART_HEIGHT_MM + 10;
                            resolve();
                        };
                        img.onerror = () => resolve();
                    });
                } catch (error) {
                    logger.warn('Error obteniendo gráfica de estabilidad (QuickChart)', { error });
                    checkPageBreak(20);
                    pdf.setFontSize(10);
                    pdf.setTextColor(...this.colors.textSecondary);
                    pdf.text('Gráfica no disponible – comprobar conexión', margin, yPosition);
                    yPosition += 10;
                }
            }
        }

        // ✅ Fase 1.5: Gráficas SI, Roll/Pitch, Velocidad angular cuando hay stabilityChartData
        const stabilityChartData = routeData.stabilityChartData as Array<{ timestamp: string; time?: number; si?: number; roll?: number; pitch?: number; gx?: number; gy?: number; gz?: number }> | undefined;
        const chartHeight = PDF_CHART_HEIGHT_MM;

        if (stabilityChartData && stabilityChartData.length > 0) {
            const hasSi = stabilityChartData.some((p: Record<string, unknown>) => p.si != null && !isNaN(Number(p.si)));
            const hasRollPitch = stabilityChartData.some((p: Record<string, unknown>) => (p.roll != null && !isNaN(Number(p.roll))) || (p.pitch != null && !isNaN(Number(p.pitch))));
            const hasAngular = stabilityChartData.some((p: Record<string, unknown>) => (p.gx != null && !isNaN(Number(p.gx))) || (p.gy != null && !isNaN(Number(p.gy))) || (p.gz != null && !isNaN(Number(p.gz))));

            const sampleSize = Math.min(80, stabilityChartData.length);
            const step = Math.max(1, Math.floor(stabilityChartData.length / sampleSize));
            const sampled = stabilityChartData.filter((_: unknown, i: number) => i % step === 0).slice(0, sampleSize);
            const labels = sampled.map((_: unknown, i: number) => String(i));

            if (hasSi) {
                try {
                    const siData = sampled.map((p: Record<string, unknown>) => (p.si != null && !isNaN(Number(p.si))) ? Number((Number(p.si) * 100).toFixed(1)) : null);
                    const chartUrl = `https://quickchart.io/chart?c=${encodeURIComponent(JSON.stringify({
                        type: 'line',
                        data: {
                            labels,
                            datasets: [{ label: 'SI (%)', data: siData, borderColor: '#059669', backgroundColor: 'rgba(5, 150, 105, 0.1)', fill: true }]
                        },
                        options: {
                            title: { display: true, text: 'Índice de Estabilidad (SI) vs Tiempo', fontSize: 12, fontColor: '#000000' },
                            scales: {
                                yAxes: [{ ticks: { beginAtZero: true, fontColor: '#000000' }, gridLines: { color: '#e0e0e0' } }],
                                xAxes: [{ ticks: { fontColor: '#000000' }, gridLines: { color: '#e0e0e0' } }]
                            }
                        }
                    }))}&backgroundColor=white`;
                    const response = await fetch(chartUrl);
                    if (response.ok) {
                        const blob = await response.blob();
                        const base64Image = await new Promise<string>((resolve, reject) => {
                            const reader = new FileReader();
                            reader.onloadend = () => resolve(reader.result as string);
                            reader.onerror = reject;
                            reader.readAsDataURL(blob);
                        });
                        checkPageBreak(chartHeight + 25);
                        pdf.setFontSize(11);
                        pdf.setTextColor(...this.colors.text);
                        pdf.text('Índice de Estabilidad (SI) vs Tiempo', margin, yPosition);
                        yPosition += 8;
                        pdf.addImage(base64Image, 'PNG', margin, yPosition, contentWidth, chartHeight);
                        yPosition += chartHeight + 10;
                    }
                } catch (err) {
                    logger.warn('Error gráfica SI (QuickChart)', { error: err });
                }
            }

            if (hasRollPitch) {
                try {
                    const rollData = sampled.map((p: Record<string, unknown>) => (p.roll != null && !isNaN(Number(p.roll))) ? Number(Number(p.roll).toFixed(2)) : null);
                    const pitchData = sampled.map((p: Record<string, unknown>) => (p.pitch != null && !isNaN(Number(p.pitch))) ? Number(Number(p.pitch).toFixed(2)) : null);
                    const chartUrl = `https://quickchart.io/chart?c=${encodeURIComponent(JSON.stringify({
                        type: 'line',
                        data: {
                            labels,
                            datasets: [
                                { label: 'Roll (°)', data: rollData, borderColor: '#7c3aed', fill: false },
                                { label: 'Pitch (°)', data: pitchData, borderColor: '#2563eb', fill: false }
                            ]
                        },
                        options: {
                            title: { display: true, text: 'Roll y Pitch vs Tiempo', fontSize: 12, fontColor: '#000000' },
                            scales: {
                                yAxes: [{ ticks: { fontColor: '#000000' }, gridLines: { color: '#e0e0e0' } }],
                                xAxes: [{ ticks: { fontColor: '#000000' }, gridLines: { color: '#e0e0e0' } }]
                            }
                        }
                    }))}&backgroundColor=white`;
                    const response = await fetch(chartUrl);
                    if (response.ok) {
                        const blob = await response.blob();
                        const base64Image = await new Promise<string>((resolve, reject) => {
                            const reader = new FileReader();
                            reader.onloadend = () => resolve(reader.result as string);
                            reader.onerror = reject;
                            reader.readAsDataURL(blob);
                        });
                        checkPageBreak(chartHeight + 25);
                        pdf.setFontSize(11);
                        pdf.setTextColor(...this.colors.text);
                        pdf.text('Roll y Pitch vs Tiempo', margin, yPosition);
                        yPosition += 8;
                        pdf.addImage(base64Image, 'PNG', margin, yPosition, contentWidth, chartHeight);
                        yPosition += chartHeight + 10;
                    }
                } catch (err) {
                    logger.warn('Error gráfica Roll/Pitch (QuickChart)', { error: err });
                }
            }

            if (hasAngular) {
                try {
                    const gxData = sampled.map((p: Record<string, unknown>) => (p.gx != null && !isNaN(Number(p.gx))) ? Number(Number(p.gx).toFixed(1)) : null);
                    const chartUrl = `https://quickchart.io/chart?c=${encodeURIComponent(JSON.stringify({
                        type: 'line',
                        data: {
                            labels,
                            datasets: [{ label: 'Velocidad angular Gx (°/s)', data: gxData, borderColor: '#dc2626', backgroundColor: 'rgba(220, 38, 38, 0.1)', fill: true }]
                        },
                        options: {
                            title: { display: true, text: 'Velocidad Angular vs Tiempo', fontSize: 12, fontColor: '#000000' },
                            scales: {
                                yAxes: [{ ticks: { fontColor: '#000000' }, gridLines: { color: '#e0e0e0' } }],
                                xAxes: [{ ticks: { fontColor: '#000000' }, gridLines: { color: '#e0e0e0' } }]
                            }
                        }
                    }))}&backgroundColor=white`;
                    const response = await fetch(chartUrl);
                    if (response.ok) {
                        const blob = await response.blob();
                        const base64Image = await new Promise<string>((resolve, reject) => {
                            const reader = new FileReader();
                            reader.onloadend = () => resolve(reader.result as string);
                            reader.onerror = reject;
                            reader.readAsDataURL(blob);
                        });
                        checkPageBreak(chartHeight + 25);
                        pdf.setFontSize(11);
                        pdf.setTextColor(...this.colors.text);
                        pdf.text('Velocidad Angular vs Tiempo', margin, yPosition);
                        yPosition += 8;
                        pdf.addImage(base64Image, 'PNG', margin, yPosition, contentWidth, chartHeight);
                        yPosition += chartHeight + 10;
                    }
                } catch (err) {
                    logger.warn('Error gráfica velocidad angular (QuickChart)', { error: err });
                }
            }
        }

        // Gráfica de velocidad durante el recorrido
        const routeArr = routeData.route as Array<Record<string, unknown>> | undefined;
        if (routeArr && routeArr.length > 0) {
            try {
                // Muestrear puntos para la gráfica (máximo 50 puntos)
                const sampleSize = Math.min(50, routeArr.length);
                const step = Math.floor(routeArr.length / sampleSize);
                const sampledRoute = routeArr.filter((_: unknown, i: number) => i % step === 0).slice(0, sampleSize);

                const speeds = sampledRoute.map((point: Record<string, unknown>) => (point.speed as number) || 0);
                const labels = sampledRoute.map((_: unknown, i: number) => `${i * step}`);

                const chartUrl = `https://quickchart.io/chart?c=${encodeURIComponent(JSON.stringify({
                    type: 'line',
                    data: {
                        labels: labels,
                        datasets: [{
                            label: 'Velocidad (km/h)',
                            data: speeds,
                            borderColor: '#3b82f6',
                            backgroundColor: 'rgba(59, 130, 246, 0.1)',
                            fill: true
                        }]
                    },
                    options: {
                        title: {
                            display: true,
                            text: 'Velocidad durante el Recorrido',
                            fontSize: 14,
                            fontColor: '#000000' // ✅ CORRECCIÓN: Texto negro en título
                        },
                        scales: {
                            yAxes: [{
                                ticks: {
                                    beginAtZero: true,
                                    fontColor: '#000000' // ✅ CORRECCIÓN: Texto negro en ejes
                                },
                                gridLines: {
                                    color: '#e0e0e0'
                                }
                            }],
                            xAxes: [{
                                ticks: {
                                    fontColor: '#000000' // ✅ CORRECCIÓN: Texto negro en ejes
                                },
                                gridLines: {
                                    color: '#e0e0e0'
                                }
                            }]
                        }
                    }
                }))}&backgroundColor=white`; // ✅ CORRECCIÓN: Fondo blanco como parámetro de query

                const response = await fetch(chartUrl);
                if (!response.ok) throw new Error(`QuickChart: ${response.status}`);
                const blob = await response.blob();
                const reader = new FileReader();
                const base64Image = await new Promise<string>((resolve, reject) => {
                    reader.onloadend = () => resolve(reader.result as string);
                    reader.onerror = reject;
                    reader.readAsDataURL(blob);
                });

                checkPageBreak(80);
                pdf.setFontSize(11);
                pdf.setTextColor(...this.colors.text);
                pdf.text('Velocidad durante el Recorrido', margin, yPosition);
                yPosition += 8;

                const img = new Image();
                img.src = base64Image;
                await new Promise<void>((resolve) => {
                    img.onload = () => {
                        pdf.addImage(base64Image, 'PNG', margin, yPosition, contentWidth, PDF_CHART_HEIGHT_MM);
                        yPosition += PDF_CHART_HEIGHT_MM + 10;
                        resolve();
                    };
                    img.onerror = () => resolve();
                });
            } catch (error) {
                logger.warn('Error obteniendo gráfica de velocidad (QuickChart)', { error });
                checkPageBreak(20);
                pdf.setFontSize(10);
                pdf.setTextColor(...this.colors.textSecondary);
                pdf.text('Gráfica no disponible – comprobar conexión', margin, yPosition);
                yPosition += 10;
            }
        }

        return yPosition;
    }

    /**
     * ✅ CORRECCIÓN: Renderiza una página completa y profesional para una sesión individual
     */
    private renderSessionPage(
        pdf: jsPDF,
        session: {
            sessionId: string;
            sessionNumber: number;
            startTime: string;
            endTime: string;
            duration: string;
            distance: number;
            avgSpeed: number;
            maxSpeed: number;
            eventsCount: number;
        },
        vehicleName: string, // Ya viene formateado con identificador y matrícula
        sessionEvents: Array<{ id: string; lat: number; lng: number; type: string; severity: string; timestamp: Date; location?: string }>,
        margin: number,
        contentWidth: number,
        yPosition: number,
        pageHeight: number
    ): number {
        const checkPageBreak = (requiredHeight: number): boolean => {
            if (yPosition + requiredHeight > pageHeight - margin - PAGE_FOOTER_ZONE_MM) {
                pdf.addPage();
                yPosition = margin;
                return true;
            }
            return false;
        };

        // ===== ENCABEZADO DE SESIÓN MEJORADO =====
        pdf.setFillColor(...this.colors.primary);
        pdf.rect(0, 0, pdf.internal.pageSize.getWidth(), 55, 'F');

        // Título principal
        pdf.setFontSize(22);
        pdf.setTextColor(255, 255, 255);
        pdf.setFont('helvetica', 'bold');
        pdf.text(`SESIÓN #${session.sessionNumber}`, margin, 18);

        // Vehículo (identificador y matrícula)
        pdf.setFontSize(13);
        pdf.setFont('helvetica', 'normal');
        const vehicleDisplayText = vehicleName; // Ya viene formateado con identificador y matrícula
        pdf.text(vehicleDisplayText, margin, 28);

        // Fecha y hora formateadas
        const startDate = formatDateTime(session.startTime);
        const endDate = formatDateTime(session.endTime);
        pdf.setFontSize(10);
        pdf.text(`Inicio: ${startDate}`, margin, 38);
        pdf.text(`Fin: ${endDate}`, margin, 45);

        yPosition = 65;

        // ===== ESTADÍSTICAS DE LA SESIÓN =====
        checkPageBreak(50);
        pdf.setFontSize(16);
        pdf.setTextColor(...this.colors.text);
        pdf.setFont('helvetica', 'bold');
        pdf.text('ESTADÍSTICAS DE LA SESIÓN', margin, yPosition);
        yPosition += 10;

        // Caja de estadísticas
        pdf.setFillColor(...this.colors.light);
        pdf.roundedRect(margin, yPosition, contentWidth, 40, 3, 3, 'F');

        pdf.setFontSize(10);
        pdf.setTextColor(...this.colors.text);
        pdf.setFont('helvetica', 'normal');

        // Columna izquierda
        pdf.text(`Duración: ${session.duration}`, margin + 5, yPosition + 8);
        pdf.text(`Distancia: ${session.distance.toFixed(2)} km`, margin + 5, yPosition + 15);
        pdf.text(`Eventos: ${session.eventsCount}`, margin + 5, yPosition + 22);

        // Columna derecha
        pdf.text(`Velocidad Promedio: ${session.avgSpeed.toFixed(1)} km/h`, contentWidth / 2 + margin, yPosition + 8);
        pdf.text(`Velocidad Máxima: ${session.maxSpeed.toFixed(1)} km/h`, contentWidth / 2 + margin, yPosition + 15);
        pdf.text(`ID Sesión: ${session.sessionId.substring(0, 8)}...`, contentWidth / 2 + margin, yPosition + 22);

        yPosition += 45;

        // ===== EVENTOS DE LA SESIÓN =====
        if (sessionEvents.length > 0) {
            checkPageBreak(60);
            pdf.setFontSize(16);
            pdf.setTextColor(...this.colors.text);
            pdf.setFont('helvetica', 'bold');
            pdf.text(`EVENTOS DE LA SESIÓN (${sessionEvents.length})`, margin, yPosition);
            yPosition += 10;

            // Encabezado de tabla
            pdf.setFillColor(...this.colors.primary);
            pdf.rect(margin, yPosition, contentWidth, 8, 'F');
            pdf.setFontSize(9);
            pdf.setTextColor(255, 255, 255);
            pdf.setFont('helvetica', 'bold');

            const eventColWidths = [20, 50, 30, 30];
            const eventHeaders = ['Hora', 'Ubicación', 'Tipo', 'Severidad'];
            let xPos = margin + 2;
            eventHeaders.forEach((header, i) => {
                pdf.text(header, xPos, yPosition + 5);
                xPos += eventColWidths[i] || 30;
            });

            yPosition += 10;

            // Filas de eventos con mejor formato
            pdf.setFontSize(8);
            pdf.setFont('helvetica', 'normal');
            
            // Paginar eventos si hay más de 20
            const eventsPerPage = 20;
            const totalPages = Math.ceil(sessionEvents.length / eventsPerPage);
            const eventsToShow = sessionEvents.slice(0, eventsPerPage);
            
            eventsToShow.forEach((event, idx) => {
                checkPageBreak(7);

                // Fondo alternado para mejor legibilidad
                if (idx % 2 === 0) {
                    pdf.setFillColor(...this.colors.light);
                    pdf.rect(margin, yPosition, contentWidth, 7, 'F');
                }

                xPos = margin + 2;
                pdf.setTextColor(...this.colors.text);

                // Hora
                const eventTime = formatTimeOnly(event.timestamp);
                pdf.text(eventTime, xPos, yPosition + 5);
                xPos += eventColWidths[0] || 20;

                // Ubicación (geocodificada si está disponible)
                const location = event.location || `Coordenadas: ${event.lat.toFixed(4)}, ${event.lng.toFixed(4)}`;
                const locationText = location.length > 35 ? location.substring(0, 32) + '...' : location;
                pdf.text(locationText, xPos, yPosition + 5);
                xPos += eventColWidths[1] || 50;

                // Tipo
                pdf.text(event.type || 'N/A', xPos, yPosition + 5);
                xPos += eventColWidths[2] || 30;

                // Severidad con color y formato mejorado
                const severityColor = event.severity === 'grave' ? [220, 38, 38] :
                    event.severity === 'moderada' ? [251, 146, 60] : [234, 179, 8];
                pdf.setTextColor(...(severityColor as [number, number, number]));
                pdf.setFont('helvetica', 'bold');
                pdf.text(formatSeverityLabel((event.severity || 'leve') as 'grave' | 'moderada' | 'leve').toUpperCase(), xPos, yPosition + 5);
                pdf.setFont('helvetica', 'normal');
                pdf.setTextColor(...this.colors.text);

                yPosition += 7;
            });

            // Indicador de paginación si hay más eventos
            if (sessionEvents.length > eventsPerPage) {
                yPosition += 5;
                pdf.setFontSize(8);
                pdf.setTextColor(...this.colors.textSecondary);
                pdf.setFont('helvetica', 'italic');
                pdf.text(`Mostrando ${eventsPerPage} de ${sessionEvents.length} eventos (Página 1 de ${totalPages})`, margin, yPosition);
                pdf.setFont('helvetica', 'normal');
                yPosition += 8;
            }
        } else {
            checkPageBreak(20);
            pdf.setFontSize(12);
            pdf.setTextColor(...this.colors.textSecondary);
            pdf.text('No hay eventos registrados en esta sesión', margin, yPosition);
            yPosition += 10;
        }

        return yPosition;
    }
    async generateDualComparatorReport(data: DualComparatorExportData): Promise<void> {
        const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4', compress: true });
        const pageWidth = pdf.internal.pageSize.getWidth();
        const pageHeight = pdf.internal.pageSize.getHeight();
        const margin = 20;
        const bottomReserved = 18;
        const contentWidth = pageWidth - margin * 2;
        const options = data.exportOptions || {} as PDFExportOptions;
        const includeKPIs = options.includeKPIs !== false;
        const includeCharts = options.includeCharts !== false;
        const includeEvents = options.includeEvents !== false;
        const includeTables = options.includeTables !== false;
        const includeAllEvents = options.includeAllEvents === true;
        const reportId = generateReportId();
        const generatedAt = data.generatedAt || new Date();
        const systemVersion = getSystemVersion();
        let sectionCounter = 0;

        const safeText = (value?: string) => {
            if (!value || typeof value !== 'string') return 'N/D';
            const trimmed = value.trim();
            return trimmed.length > 0 ? trimmed : 'N/D';
        };

        const parseDate = (value?: string): Date | null => {
            if (!value) return null;
            const date = new Date(value);
            return Number.isNaN(date.getTime()) ? null : date;
        };

        const fmtDateTime = (value?: string): string => {
            const date = parseDate(value);
            if (!date) return 'N/D';
            return date.toLocaleString('es-ES', {
                day: '2-digit',
                month: '2-digit',
                year: 'numeric',
                hour: '2-digit',
                minute: '2-digit',
                second: '2-digit'
            });
        };

        const fmtNum = (value?: number, decimals = 2, suffix = ''): string => {
            if (value === undefined || value === null || !Number.isFinite(value)) return 'N/D';
            return `${value.toFixed(decimals)}${suffix}`;
        };

        const getWinnerLabel = (valueA?: number, valueB?: number, higherIsBetter = true): string => {
            if (!Number.isFinite(valueA) || !Number.isFinite(valueB)) return 'N/D';
            if (valueA === valueB) return 'Empate';
            if (higherIsBetter) return (valueA ?? 0) > (valueB ?? 0) ? 'Sesión A' : 'Sesión B';
            return (valueA ?? 0) < (valueB ?? 0) ? 'Sesión A' : 'Sesión B';
        };

        const shortId = (id: string) => safeText(id).slice(0, 8);

        const toDurationText = (session: DualComparatorSessionData): string => {
            const durationInput = safeText(session.duration);
            if (durationInput !== 'N/D') return durationInput;
            const sec = session.metrics?.durationSeconds;
            if (!Number.isFinite(sec) || !sec || sec <= 0) return 'N/D';
            const h = Math.floor(sec / 3600);
            const m = Math.floor((sec % 3600) / 60);
            const s = Math.floor(sec % 60);
            return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
        };

        const buildConclusions = (): string[] => {
            if (data.conclusions && data.conclusions.length > 0) return data.conclusions.slice(0, 5);
            const a = data.sessionA.metrics;
            const b = data.sessionB.metrics;
            const conclusions: string[] = [];

            const diffEvents = (a.totalEvents || 0) - (b.totalEvents || 0);
            if (diffEvents !== 0) {
                const winner = diffEvents < 0 ? 'Sesión A' : 'Sesión B';
                conclusions.push(`${winner} muestra menor carga de eventos totales (${Math.abs(diffEvents)} de diferencia).`);
            }

            const diffAvg = (a.avgSpeed || 0) - (b.avgSpeed || 0);
            if (Math.abs(diffAvg) > 1) {
                conclusions.push(`Diferencia de velocidad media: ${Math.abs(diffAvg).toFixed(1)} km/h (${diffAvg > 0 ? 'A mayor' : 'B mayor'}).`);
            }

            const diffStability = (a.stabilityEvents || 0) - (b.stabilityEvents || 0);
            if (diffStability !== 0) {
                conclusions.push(`Eventos de estabilidad: ${diffStability > 0 ? 'Sesión B mejora' : 'Sesión A mejora'} en ${Math.abs(diffStability)} eventos.`);
            }

            const maxSpeedDelta = Math.abs((a.maxSpeed || 0) - (b.maxSpeed || 0));
            if (maxSpeedDelta > 5) {
                conclusions.push(`Existe variación relevante en velocidad máxima (${maxSpeedDelta.toFixed(1)} km/h).`);
            }

            if (conclusions.length === 0) {
                conclusions.push('Las sesiones muestran comportamientos operativos similares según los KPIs comparados.');
            }

            return conclusions.slice(0, 5);
        };

        const buildRecommendations = (): string[] => {
            if (data.recommendations && data.recommendations.length > 0) return data.recommendations.slice(0, 6);
            const recs: string[] = [];
            const a = data.sessionA;
            const b = data.sessionB;

            if ((a.metrics.speedViolations || 0) > (b.metrics.speedViolations || 0)) {
                recs.push('Priorizar entrenamiento de control de velocidad para la sesión A.');
            } else if ((b.metrics.speedViolations || 0) > (a.metrics.speedViolations || 0)) {
                recs.push('Priorizar entrenamiento de control de velocidad para la sesión B.');
            }

            if ((a.metrics.stabilityEvents || 0) > (b.metrics.stabilityEvents || 0)) {
                recs.push('Reforzar maniobras de estabilidad y anticipación de curvas para la sesión A.');
            } else if ((b.metrics.stabilityEvents || 0) > (a.metrics.stabilityEvents || 0)) {
                recs.push('Reforzar maniobras de estabilidad y anticipación de curvas para la sesión B.');
            }

            if ((a.metrics.rotativoPercentage || 0) < 5 || (b.metrics.rotativoPercentage || 0) < 5) {
                recs.push('Revisar el uso de rotativo en escenarios operativos para mejorar cumplimiento de protocolo.');
            }

            recs.push('Programar revisión de telemetría semanal para seguimiento de KPIs y tendencia de eventos.');
            return recs.slice(0, 6);
        };

        const buildPatternInsights = (): string[] => {
            const a = data.sessionA.metrics;
            const b = data.sessionB.metrics;
            const insights: string[] = [];

            const totalA = Math.max(1, Number(a.totalEvents || 0));
            const totalB = Math.max(1, Number(b.totalEvents || 0));
            const speedWeightA = ((Number(a.speedViolations || 0) / totalA) * 100).toFixed(1);
            const speedWeightB = ((Number(b.speedViolations || 0) / totalB) * 100).toFixed(1);
            insights.push(`Patrón de riesgo por velocidad: Sesión A ${speedWeightA}% vs Sesión B ${speedWeightB}% del total de eventos.`);

            const stabilityWeightA = ((Number(a.stabilityEvents || 0) / totalA) * 100).toFixed(1);
            const stabilityWeightB = ((Number(b.stabilityEvents || 0) / totalB) * 100).toFixed(1);
            insights.push(`Patrón de estabilidad: Sesión A ${stabilityWeightA}% vs Sesión B ${stabilityWeightB}% de eventos de estabilidad.`);

            const distanceDelta = Math.abs(Number(a.distance || 0) - Number(b.distance || 0));
            insights.push(`Contexto operativo: diferencia de distancia ${distanceDelta.toFixed(2)} km; interpretar eventos junto a exposición de ruta.`);

            return insights;
        };

        const kpiRows: string[][] = [
            ['Distancia', fmtNum(data.sessionA.metrics.distance, 2, ' km'), fmtNum(data.sessionB.metrics.distance, 2, ' km')],
            ['Duración', toDurationText(data.sessionA), toDurationText(data.sessionB)],
            ['Velocidad media', fmtNum(data.sessionA.metrics.avgSpeed, 1, ' km/h'), fmtNum(data.sessionB.metrics.avgSpeed, 1, ' km/h')],
            ['Velocidad máxima', fmtNum(data.sessionA.metrics.maxSpeed, 1, ' km/h'), fmtNum(data.sessionB.metrics.maxSpeed, 1, ' km/h')],
            ['Rotativo %', fmtNum(data.sessionA.metrics.rotativoPercentage, 1, '%'), fmtNum(data.sessionB.metrics.rotativoPercentage, 1, '%')],
            ['Eventos totales', String(data.sessionA.metrics.totalEvents ?? 0), String(data.sessionB.metrics.totalEvents ?? 0)],
            ['Eventos estabilidad', String(data.sessionA.metrics.stabilityEvents ?? 0), String(data.sessionB.metrics.stabilityEvents ?? 0)],
            ['Excesos velocidad', String(data.sessionA.metrics.speedViolations ?? 0), String(data.sessionB.metrics.speedViolations ?? 0)]
        ];

        const winnerRows: string[][] = [
            ['Mayor distancia', fmtNum(data.sessionA.metrics.distance, 2, ' km'), fmtNum(data.sessionB.metrics.distance, 2, ' km'), getWinnerLabel(data.sessionA.metrics.distance, data.sessionB.metrics.distance, true)],
            ['Mayor velocidad media', fmtNum(data.sessionA.metrics.avgSpeed, 2, ' km/h'), fmtNum(data.sessionB.metrics.avgSpeed, 2, ' km/h'), getWinnerLabel(data.sessionA.metrics.avgSpeed, data.sessionB.metrics.avgSpeed, true)],
            ['Menor total de eventos', fmtNum(data.sessionA.metrics.totalEvents, 0), fmtNum(data.sessionB.metrics.totalEvents, 0), getWinnerLabel(data.sessionA.metrics.totalEvents, data.sessionB.metrics.totalEvents, false)],
            ['Menor exceso de velocidad', fmtNum(data.sessionA.metrics.speedViolations, 0), fmtNum(data.sessionB.metrics.speedViolations, 0), getWinnerLabel(data.sessionA.metrics.speedViolations, data.sessionB.metrics.speedViolations, false)],
            ['Mayor % uso rotativo', fmtNum(data.sessionA.metrics.rotativoPercentage, 1, '%'), fmtNum(data.sessionB.metrics.rotativoPercentage, 1, '%'), getWinnerLabel(data.sessionA.metrics.rotativoPercentage, data.sessionB.metrics.rotativoPercentage, true)]
        ];

        const executiveSummaryRows: string[][] = [
            ['Sesiones comparadas', `${safeText(data.sessionA.sessionId)} vs ${safeText(data.sessionB.sessionId)}`],
            ['Ventana temporal', `${fmtDateTime(data.sessionA.startTime)} → ${fmtDateTime(data.sessionA.endTime)} | ${fmtDateTime(data.sessionB.startTime)} → ${fmtDateTime(data.sessionB.endTime)}`],
            ['Eventos analizados', `${fmtNum(data.sessionA.metrics.totalEvents, 0)} (A) / ${fmtNum(data.sessionB.metrics.totalEvents, 0)} (B)`],
            ['Muestreo aplicado', includeAllEvents ? 'Todos los eventos disponibles' : 'Top eventos priorizados por severidad/impacto']
        ];

        let y = margin;

        const ensureSpace = (requiredHeight: number) => {
            if (y + requiredHeight > pageHeight - bottomReserved) {
                pdf.addPage();
                y = margin;
            }
        };

        const addSectionTitle = (text: string, numbered = true) => {
            ensureSpace(15);
            const title = numbered ? `${++sectionCounter}. ${text}` : text;
            pdf.setFont('helvetica', 'bold');
            pdf.setTextColor(...this.colors.primary);
            pdf.setFontSize(14);
            pdf.text(safeText(title), margin, y);
            y += 5;
            pdf.setDrawColor(...this.colors.border);
            pdf.line(margin, y, pageWidth - margin, y);
            y += 6;
        };

        const addParagraph = (text: string) => {
            const lines = pdf.splitTextToSize(safeText(text), contentWidth);
            ensureSpace(lines.length * 5 + 3);
            pdf.setFont('helvetica', 'normal');
            pdf.setTextColor(...this.colors.text);
            pdf.setFontSize(9.5);
            pdf.text(lines, margin, y);
            y += lines.length * 5 + 2;
        };

        const addBullets = (items: string[]) => {
            items.forEach((item, idx) => {
                const bulletText = `${idx + 1}. ${safeText(item)}`;
                const lines = pdf.splitTextToSize(bulletText, contentWidth - 4);
                ensureSpace(lines.length * 5 + 2);
                pdf.setFont('helvetica', 'normal');
                pdf.setFontSize(9.5);
                pdf.setTextColor(...this.colors.text);
                pdf.text(lines, margin + 2, y);
                y += lines.length * 5 + 1;
            });
        };

        const drawSessionCard = (session: DualComparatorSessionData, x: number, width: number) => {
            const cardHeight = 44;
            pdf.setFillColor(248, 250, 252);
            pdf.setDrawColor(...this.colors.border);
            pdf.roundedRect(x, y, width, cardHeight, 2, 2, 'FD');

            pdf.setFont('helvetica', 'bold');
            pdf.setFontSize(10.5);
            pdf.setTextColor(...this.colors.primary);
            pdf.text(`Sesión ${session.label}`, x + 3, y + 6);

            const lines = [
                `Vehículo: ${safeText(session.vehicleName)}`,
                `Fecha: ${fmtDateTime(session.date)}`,
                `Horario: ${fmtDateTime(session.startTime)} - ${fmtDateTime(session.endTime)}`,
                `Duración: ${toDurationText(session)}`,
                `ID: ${shortId(session.sessionId)}`
            ];
            pdf.setFont('helvetica', 'normal');
            pdf.setFontSize(8.2);
            pdf.setTextColor(...this.colors.text);
            lines.forEach((line, index) => {
                const lineText = line.length > 70 ? `${line.slice(0, 67)}...` : line;
                pdf.text(lineText, x + 3, y + 11 + index * 6);
            });
        };

        const drawSimpleTable = (headers: string[], rows: string[][], colWidths: number[]) => {
            const headerHeight = 7;
            const rowHeight = 6.5;

            const drawHeader = () => {
                ensureSpace(headerHeight + rowHeight);
                pdf.setFillColor(...this.colors.primary);
                pdf.rect(margin, y, contentWidth, headerHeight, 'F');
                pdf.setFont('helvetica', 'bold');
                pdf.setTextColor(255, 255, 255);
                pdf.setFontSize(8.8);
                let x = margin + 1.8;
                headers.forEach((header, idx) => {
                    pdf.text(header, x, y + 4.8);
                    x += colWidths[idx] || 20;
                });
                y += headerHeight;
            };

            drawHeader();

            rows.forEach((row, rowIndex) => {
                if (y + rowHeight > pageHeight - bottomReserved) {
                    pdf.addPage();
                    y = margin;
                    drawHeader();
                }

                if (rowIndex % 2 === 0) {
                    pdf.setFillColor(...this.colors.light);
                    pdf.rect(margin, y, contentWidth, rowHeight, 'F');
                }

                pdf.setFont('helvetica', 'normal');
                pdf.setTextColor(...this.colors.text);
                pdf.setFontSize(8.4);
                let x = margin + 1.8;

                row.forEach((cell, idx) => {
                    const cellValue = safeText(cell);
                    const maxChars = idx === 0 ? 38 : 28;
                    const text = cellValue.length > maxChars ? `${cellValue.slice(0, maxChars - 3)}...` : cellValue;
                    pdf.text(text, x, y + 4.6);
                    x += colWidths[idx] || 20;
                });

                y += rowHeight;
            });
            y += 4;
        };

        const drawBarComparisonChart = () => {
            addSectionTitle('Gráficas comparativas de KPIs');
            ensureSpace(72);

            const chartX = margin;
            const chartY = y;
            const chartW = contentWidth;
            const chartH = 62;

            pdf.setDrawColor(...this.colors.border);
            pdf.setFillColor(250, 250, 250);
            pdf.rect(chartX, chartY, chartW, chartH, 'FD');

            const chartMetrics = [
                { label: 'Dist (km)', a: data.sessionA.metrics.distance || 0, b: data.sessionB.metrics.distance || 0 },
                { label: 'Vel med', a: data.sessionA.metrics.avgSpeed || 0, b: data.sessionB.metrics.avgSpeed || 0 },
                { label: 'Vel max', a: data.sessionA.metrics.maxSpeed || 0, b: data.sessionB.metrics.maxSpeed || 0 },
                { label: 'Eventos', a: data.sessionA.metrics.totalEvents || 0, b: data.sessionB.metrics.totalEvents || 0 }
            ];

            const maxVal = Math.max(1, ...chartMetrics.flatMap(m => [m.a, m.b]));
            const groupWidth = chartW / chartMetrics.length;

            chartMetrics.forEach((metric, idx) => {
                const baseX = chartX + idx * groupWidth;
                const barAreaBottom = chartY + chartH - 12;
                const barMaxHeight = chartH - 22;

                const aHeight = Math.max(1, (metric.a / maxVal) * barMaxHeight);
                const bHeight = Math.max(1, (metric.b / maxVal) * barMaxHeight);

                const aX = baseX + groupWidth * 0.24;
                const bX = baseX + groupWidth * 0.52;
                const barW = groupWidth * 0.18;

                pdf.setFillColor(37, 99, 235);
                pdf.rect(aX, barAreaBottom - aHeight, barW, aHeight, 'F');
                pdf.setFillColor(249, 115, 22);
                pdf.rect(bX, barAreaBottom - bHeight, barW, bHeight, 'F');

                pdf.setFont('helvetica', 'normal');
                pdf.setFontSize(7.2);
                pdf.setTextColor(...this.colors.textSecondary);
                pdf.text(metric.label, baseX + groupWidth * 0.2, chartY + chartH - 4.2);
            });

            pdf.setFontSize(8);
            pdf.setTextColor(37, 99, 235);
            pdf.text('■ Sesión A', chartX + 2, chartY + 5.5);
            pdf.setTextColor(249, 115, 22);
            pdf.text('■ Sesión B', chartX + 26, chartY + 5.5);
            pdf.setTextColor(...this.colors.text);

            y += chartH + 6;
        };

        const drawMapSection = () => {
            addSectionTitle('Mapa de Ruta - Sesión A/B');
            ensureSpace(74);
            const mapHeight = 64;
            if (data.mapImage && options.includeMaps !== false) {
                try {
                    pdf.addImage(data.mapImage, 'PNG', margin, y, contentWidth, mapHeight, undefined, 'FAST');
                } catch (error) {
                    logger.warn('No se pudo insertar mapa en comparador dual', { error });
                    pdf.setDrawColor(...this.colors.border);
                    pdf.rect(margin, y, contentWidth, mapHeight);
                    pdf.setFont('helvetica', 'italic');
                    pdf.setFontSize(9);
                    pdf.text('Mapa no disponible. Se continúa con el reporte.', margin + 4, y + 10);
                }
            } else {
                pdf.setDrawColor(...this.colors.border);
                pdf.rect(margin, y, contentWidth, mapHeight);
                pdf.setFont('helvetica', 'italic');
                pdf.setFontSize(9);
                pdf.text('Mapa no disponible o deshabilitado en opciones.', margin + 4, y + 10);
            }
            y += mapHeight + 6;
        };

        const sortStability = (events: Array<{ timestamp: string; type: string; severity: string; si?: number }>) => {
            const rank = (sev?: string) => {
                const s = (sev || '').toLowerCase();
                if (s === 'grave') return 3;
                if (s === 'moderada') return 2;
                return 1;
            };

            return [...events].sort((a, b) => {
                const bySeverity = rank(b.severity) - rank(a.severity);
                if (bySeverity !== 0) return bySeverity;
                const bySi = (Number(b.si) || 0) - (Number(a.si) || 0);
                if (bySi !== 0) return bySi;
                return (parseDate(a.timestamp)?.getTime() || 0) - (parseDate(b.timestamp)?.getTime() || 0);
            });
        };

        const capStability = (events: Array<{ timestamp: string; type: string; severity: string; si?: number }>) => {
            if (includeAllEvents) return events;
            const graves = events.filter(e => (e.severity || '').toLowerCase() === 'grave').slice(0, 50);
            const moderadas = events.filter(e => (e.severity || '').toLowerCase() === 'moderada').slice(0, 50);
            const leves = events.filter(e => !['grave', 'moderada'].includes((e.severity || '').toLowerCase())).slice(0, 20);
            return [...graves, ...moderadas, ...leves];
        };

        const sortSpeed = (events: Array<{ timestamp: string; speed: number; limit: number; excess: number; roadType?: string }>) =>
            [...events].sort((a, b) => {
                const byExcess = (b.excess || 0) - (a.excess || 0);
                if (byExcess !== 0) return byExcess;
                return (parseDate(a.timestamp)?.getTime() || 0) - (parseDate(b.timestamp)?.getTime() || 0);
            });

        const sortGeofence = (events: Array<{ timestamp: string; action: string; geofenceName: string }>) =>
            [...events].sort((a, b) => (parseDate(a.timestamp)?.getTime() || 0) - (parseDate(b.timestamp)?.getTime() || 0));

        const drawEventTable = (title: string, headers: string[], rows: string[][], totalCount: number) => {
            addSectionTitle(title);
            addParagraph(`Mostrando ${rows.length} de ${totalCount} eventos.`);

            const headerHeight = 7;
            const rowHeight = 6.3;
            const colWidths = headers.length === 5
                ? [contentWidth * 0.23, contentWidth * 0.16, contentWidth * 0.16, contentWidth * 0.16, contentWidth * 0.29]
                : [contentWidth * 0.30, contentWidth * 0.24, contentWidth * 0.24, contentWidth * 0.22];

            const drawHeader = () => {
                ensureSpace(headerHeight + rowHeight);
                pdf.setFillColor(51, 65, 85);
                pdf.rect(margin, y, contentWidth, headerHeight, 'F');
                pdf.setFont('helvetica', 'bold');
                pdf.setTextColor(255, 255, 255);
                pdf.setFontSize(8.4);
                let x = margin + 1.5;
                headers.forEach((header, idx) => {
                    pdf.text(header, x, y + 4.7);
                    x += colWidths[idx] || 20;
                });
                y += headerHeight;
            };

            drawHeader();

            rows.forEach((row, rowIndex) => {
                if (y + rowHeight > pageHeight - bottomReserved) {
                    pdf.addPage();
                    y = margin;
                    drawHeader();
                }

                if (rowIndex % 2 === 0) {
                    pdf.setFillColor(...this.colors.light);
                    pdf.rect(margin, y, contentWidth, rowHeight, 'F');
                }

                pdf.setFont('helvetica', 'normal');
                pdf.setTextColor(...this.colors.text);
                pdf.setFontSize(8.1);

                let x = margin + 1.5;
                row.forEach((cell, idx) => {
                    const maxCharsByColumn = headers.length === 5
                        ? [16, 12, 12, 12, 20]
                        : [16, 18, 11, 8];
                    const maxChars = maxCharsByColumn[idx] || 14;
                    const value = safeText(cell);
                    const text = value.length > maxChars ? `${value.slice(0, maxChars - 3)}...` : value;
                    pdf.text(text, x, y + 4.4);
                    x += colWidths[idx] || 20;
                });

                y += rowHeight;
            });
            y += 4;
        };

        const formatEventDate = (value: string) => {
            const date = parseDate(value);
            if (!date) return 'N/D';
            return date.toLocaleString('es-ES', {
                day: '2-digit',
                month: '2-digit',
                year: 'numeric',
                hour: '2-digit',
                minute: '2-digit',
                second: '2-digit'
            });
        };

        const addSessionEvents = (session: DualComparatorSessionData) => {
            addSectionTitle(`Eventos de Sesión ${session.label}`);

            const stabilitySorted = capStability(sortStability(session.events.stabilityEvents || []));
            drawEventTable(
                `Estabilidad - Sesión ${session.label}`,
                ['Fecha/Hora', 'Tipo', 'Severidad', 'SI'],
                stabilitySorted.map(e => [
                    formatEventDate(e.timestamp),
                    safeText(e.type),
                    safeText((e.severity || 'N/D').toUpperCase()),
                    Number.isFinite(Number(e.si)) ? Number(e.si).toFixed(3) : 'N/D'
                ]),
                (session.events.stabilityEvents || []).length
            );

            const speedSortedBase = sortSpeed(session.events.speedViolations || []);
            const speedSorted = includeAllEvents ? speedSortedBase : speedSortedBase.slice(0, 120);
            drawEventTable(
                `Excesos de Velocidad - Sesión ${session.label}`,
                ['Fecha/Hora', 'Velocidad', 'Límite', 'Exceso', 'Tipo vía'],
                speedSorted.map(e => [
                    formatEventDate(e.timestamp),
                    fmtNum(e.speed, 1, ' km/h'),
                    fmtNum(e.limit, 1, ' km/h'),
                    fmtNum(e.excess, 1, ' km/h'),
                    safeText(e.roadType || 'N/D')
                ]),
                (session.events.speedViolations || []).length
            );

            const geofenceSortedBase = sortGeofence(session.events.geofenceEvents || []);
            const geofenceSorted = includeAllEvents ? geofenceSortedBase : geofenceSortedBase.slice(0, 120);
            drawEventTable(
                `Geocercas - Sesión ${session.label}`,
                ['Fecha/Hora', 'Acción', 'Geocerca', 'Detalle'],
                geofenceSorted.map(e => [
                    formatEventDate(e.timestamp),
                    safeText(e.action),
                    safeText(e.geofenceName),
                    'N/D'
                ]),
                (session.events.geofenceEvents || []).length
            );
        };

        // Página 1: Resumen ejecutivo
        addSectionTitle('Informe Comparativo de Sesiones', false);
        addParagraph(`Reporte ID: ${reportId} · Versión: ${systemVersion}`);
        addParagraph(`Generado: ${generatedAt.toLocaleString('es-ES')}`);
        addParagraph('Reporte de evaluación comparativa entre dos sesiones operativas con KPIs, gráficas, conclusiones y análisis de eventos.');

        addSectionTitle('Resumen ejecutivo');
        drawSimpleTable(['Campo', 'Detalle'], executiveSummaryRows, [contentWidth * 0.30, contentWidth * 0.70]);

        ensureSpace(50);
        const cardsGap = 6;
        const cardWidth = (contentWidth - cardsGap) / 2;
        drawSessionCard(data.sessionA, margin, cardWidth);
        drawSessionCard(data.sessionB, margin + cardWidth + cardsGap, cardWidth);
        y += 50;

        if (includeKPIs) {
            addSectionTitle('KPIs comparativos');
            drawSimpleTable(['Métrica', 'Sesión A', 'Sesión B'], kpiRows, [contentWidth * 0.34, contentWidth * 0.33, contentWidth * 0.33]);

            addSectionTitle('Matriz de ganadores por KPI');
            drawSimpleTable(['KPI', 'Sesión A', 'Sesión B', 'Mejor resultado'], winnerRows, [contentWidth * 0.31, contentWidth * 0.23, contentWidth * 0.23, contentWidth * 0.23]);
        }

        if (includeCharts) {
            drawBarComparisonChart();
        }

        addSectionTitle('Conclusiones');
        addBullets(buildConclusions());

        addSectionTitle('Recomendaciones');
        addBullets(buildRecommendations());

        addSectionTitle('Insights de patrones detectados');
        addBullets(buildPatternInsights());

        addSectionTitle('Análisis comparativo inteligente');
        addParagraph('Comparación dual premium de desempeño y eventos operativos entre sesión A y sesión B, con lectura cruzada de exposición de ruta, severidad y cumplimiento operativo.');

        // Página 2+: Mapa y eventos (según opciones)
        if (options.includeMaps !== false || includeEvents) {
            pdf.addPage();
            y = margin;
        }

        if (options.includeMaps !== false) {
            drawMapSection();
        }

        if (includeEvents && includeTables) {
            addSessionEvents(data.sessionA);
            addSessionEvents(data.sessionB);
        } else if (includeEvents && !includeTables) {
            addSectionTitle('Resumen de eventos (tablas deshabilitadas)');
            addBullets([
                `Sesión A: ${data.sessionA.metrics.totalEvents || 0} eventos (Estabilidad: ${data.sessionA.metrics.stabilityEvents || 0}, Velocidad: ${data.sessionA.metrics.speedViolations || 0}, Geocercas: ${(data.sessionA.events.geofenceEvents || []).length})`,
                `Sesión B: ${data.sessionB.metrics.totalEvents || 0} eventos (Estabilidad: ${data.sessionB.metrics.stabilityEvents || 0}, Velocidad: ${data.sessionB.metrics.speedViolations || 0}, Geocercas: ${(data.sessionB.events.geofenceEvents || []).length})`
            ]);
        }

        // Footer global
        const totalPages = pdf.getNumberOfPages();
        const generatedText = generatedAt.toLocaleString('es-ES');
        for (let page = 1; page <= totalPages; page++) {
            pdf.setPage(page);
            pdf.setDrawColor(...this.colors.border);
            pdf.line(margin, pageHeight - 14, pageWidth - margin, pageHeight - 14);

            pdf.setFont('helvetica', 'normal');
            pdf.setFontSize(8);
            pdf.setTextColor(...this.colors.textSecondary);
            pdf.text(`DobackSoft · ${reportId}`, margin, pageHeight - 9);
            pdf.text(generatedText, pageWidth / 2, pageHeight - 9, { align: 'center' });
            pdf.text(`Página ${page} de ${totalPages}`, pageWidth - margin, pageHeight - 9, { align: 'right' });
        }

        const date = new Date().toISOString().slice(0, 10);
        pdf.save(`DobackSoft_ComparadorDual_${date}.pdf`);
    }


}

export const enhancedPDFExportService = new EnhancedPDFExportService();
