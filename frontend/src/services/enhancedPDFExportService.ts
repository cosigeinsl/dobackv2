import html2canvas from 'html2canvas';
import { jsPDF } from 'jspdf';
import { formatDate, formatSeverityLabel, formatTimeOnly } from '../utils/formatters';
import { compressImage } from '../utils/imageCompression';
import { logger } from '../utils/logger';
// ✅ CORRECCIÓN P1: Importar límites unificados para PDFs
import { PDF_GENERAL_LIMITS, PDF_TABLE_LIMITS, PDF_VEHICLE_LIMITS } from '../utils/pdfLimits';
// ✅ NUEVO: Importar utilidades de versión y metadatos
import { getSystemVersion, generateReportId, formatFullDate } from '../utils/report/getSystemVersion';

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

    // ✅ CORRECCIÓN: Opciones de exportación para controlar qué se incluye
    exportOptions?: {
        includeKPIs?: boolean;
        includeCharts?: boolean;
        includeMaps?: boolean;
        includeEvents?: boolean;
        includeTables?: boolean;
        includeAllEvents?: boolean;
        includeOperationalKeys?: boolean;
        includeEventDetails?: boolean;
        includeFullDayMap?: boolean;
        includeSessionAnalysis?: boolean;
    };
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
    content: string | string[] | Record<string, any>;
    icon?: string;
    colorAccent?: string;
}

export interface SpeedViolationDetail {
    timestamp: string;
    vehicleName: string;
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
    rows: any[][];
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
    data: any[];
    image?: string;
}

export interface FilterData {
    vehicle?: string;
    dateRange?: { start: string; end: string };
    organization?: string;
    company?: string;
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
     */
    async captureElement(elementId: string, scale: number = 2): Promise<string | null> {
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

            return canvas.toDataURL('image/png', 0.95);
        } catch (error) {
            logger.error('Error capturando elemento', { elementId, error });
            return null;
        }
    }

    /**
     * Geocodifica ubicaciones antes de generar el PDF
     * ✅ OPTIMIZADO: Paralelización, cache y opción rápida
     */
    private async geocodeLocations(items: any[], options?: { fastMode?: boolean }): Promise<any[]> {
        const fastMode = options?.fastMode ?? false;
        const geocodedItems: any[] = [];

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
        const itemsToGeocode: Array<{ item: any; index: number; cacheKey: string }> = [];

        // Preparar items que necesitan geocodificación
        items.forEach((item, index) => {
            let geocodedLocation = item.location;
            const needsGeocoding = item.coordinates && /^-?\d+\.?\d*, -?\d+\.?\d*$/.test(item.location);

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
                    } else if (!fastMode) {
                        // Solo geocodificar si no es modo rápido
                        itemsToGeocode.push({ item, index, cacheKey });
                    } else {
                        // Modo rápido: usar coordenadas formateadas
                        geocodedLocation = `${item.coordinates.lat.toFixed(4)}, ${item.coordinates.lng.toFixed(4)}`;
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

        // ✅ Geocodificar en paralelo (máx 5 concurrentes)
        if (itemsToGeocode.length > 0 && !fastMode) {
            logger.info(`Geocodificando ${itemsToGeocode.length} ubicaciones en paralelo...`);

            const BATCH_SIZE = 5;
            const DELAY_BETWEEN_BATCHES = 1100; // Rate limiting de Nominatim: 1 req/seg

            for (let i = 0; i < itemsToGeocode.length; i += BATCH_SIZE) {
                const batch = itemsToGeocode.slice(i, i + BATCH_SIZE);

                // Procesar batch en paralelo
                await Promise.all(batch.map(async ({ item, index, cacheKey }) => {
                try {
                    const response = await fetch(
                        `https://nominatim.openstreetmap.org/reverse?format=json&lat=${item.coordinates.lat}&lon=${item.coordinates.lng}`,
                        {
                            headers: { 'User-Agent': 'DobackSoft/1.0' }
                        }
                    );

                    if (response.ok) {
                        const data = await response.json();
                        if (data.address) {
                            const streetName = data.address.road || data.address.street || data.address.highway || '';
                            const city = data.address.city || data.address.town || '';
                                const geocodedLocation = streetName && city ? `${streetName}, ${city}` : (streetName || item.location);

                                // Actualizar item y cache
                                geocodedItems[index].location = geocodedLocation;
                                cache.set(cacheKey, geocodedLocation);
                            }
                        }
                } catch (error) {
                        logger.warn('Error geocodificando para PDF', { error, coordinates: item.coordinates });
                }
                }));

                // Rate limiting: esperar entre batches (excepto el último)
                if (i + BATCH_SIZE < itemsToGeocode.length) {
                    await new Promise(resolve => setTimeout(resolve, DELAY_BETWEEN_BATCHES));
                }
            }

            // Guardar cache actualizado
            setCache(cache);
            logger.info(`Geocodificación completada. ${cache.size} ubicaciones en cache.`);
        } else if (fastMode && itemsToGeocode.length > 0) {
            logger.info('Modo rápido: usando coordenadas en lugar de geocodificación');
        }

        return geocodedItems;
    }

    /**
     * Genera PDF mejorado con diseño profesional
     */
    async generateEnhancedTabPDF(exportData: EnhancedTabExportData): Promise<void> {
        try {
            logger.info('Generando PDF mejorado', { tabName: exportData.tabName });

            // ✅ VALIDACIÓN: Verificar que hay datos para generar PDF
            const hasKPIs = exportData.kpis && exportData.kpis.length > 0;
            const hasSpeedViolations = exportData.speedViolations && exportData.speedViolations.length > 0;
            const hasBlackSpots = exportData.blackSpots && exportData.blackSpots.length > 0;
            const hasTables = exportData.tables && exportData.tables.length > 0;
            const hasCharts = exportData.charts && exportData.charts.length > 0;
            const hasMap = exportData.mapData && exportData.mapData.image;
            const hasSections = exportData.sections && exportData.sections.length > 0;

            if (!hasKPIs && !hasSpeedViolations && !hasBlackSpots && !hasTables && !hasCharts && !hasMap && !hasSections) {
                const errorMessage = `No hay datos disponibles para generar el PDF de "${exportData.tabName}". Por favor, asegúrese de que hay datos en el período seleccionado.`;
                logger.warn('Intento de generar PDF sin datos', { tabName: exportData.tabName });
                throw new Error(errorMessage);
            }

            // GEOCODIFICAR ubicaciones antes de generar PDF
            // ✅ OPTIMIZADO: Usar modo rápido si hay muchos items (>50)
            const useFastMode = (exportData.speedViolations?.length || 0) > 50 || (exportData.blackSpots?.length || 0) > 50;

            if (exportData.speedViolations && exportData.speedViolations.length > 0) {
                logger.info(`Geocodificando ${exportData.speedViolations.length} ubicaciones de excesos de velocidad...`, { fastMode: useFastMode });
                exportData.speedViolations = await this.geocodeLocations(exportData.speedViolations, { fastMode: useFastMode });
            }

            if (exportData.blackSpots && exportData.blackSpots.length > 0) {
                logger.info(`Geocodificando ${exportData.blackSpots.length} ubicaciones de puntos negros...`, { fastMode: useFastMode });
                exportData.blackSpots = await this.geocodeLocations(exportData.blackSpots, { fastMode: useFastMode });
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

            // Función auxiliar para saltos de página
            const checkPageBreak = (requiredHeight: number): boolean => {
                if (yPosition + requiredHeight > pageHeight - margin - 15) {
                    pdf.addPage();
                    yPosition = margin;
                    return true;
                }
                return false;
            };

            // ✅ CORRECCIÓN: Obtener opciones de exportación (por defecto incluir todo si no se especifica)
            const opts = exportData.exportOptions || {};
            const includeKPIs = opts.includeKPIs !== false;
            const includeCharts = opts.includeCharts !== false;
            const includeMaps = opts.includeMaps !== false;
            const includeEvents = opts.includeEvents !== false;
            const includeTables = opts.includeTables !== false;

            // ===== RESUMEN EJECUTIVO =====
            yPosition = this.renderExecutiveSummary(pdf, exportData, margin, contentWidth, yPosition, checkPageBreak);

            // ===== KPIS DETALLADOS =====
            // ✅ CORRECCIÓN: Mostrar todos los KPIs (el filtro anterior solo aplicaba a ciertos módulos)
            if (includeKPIs && exportData.kpis && exportData.kpis.length > 0) {
                checkPageBreak(60);
                // ✅ NUEVO: Mostrar todos los KPIs sin filtrar (cada módulo ya prepara sus KPIs relevantes)
                yPosition = this.renderEnhancedKPIs(pdf, exportData.kpis, margin, contentWidth, yPosition, checkPageBreak);
            }

            // ===== CONTENIDO ESPECÍFICO POR MÓDULO =====
            if (includeEvents && exportData.speedViolations && exportData.speedViolations.length > 0) {
                checkPageBreak(80);
                yPosition = this.renderSpeedViolationsSection(pdf, exportData.speedViolations, margin, contentWidth, yPosition, checkPageBreak);
                
                // ✅ NUEVO: Tablas separadas por tipo de violación
                checkPageBreak(100);
                yPosition = this.renderSpeedViolationsByType(pdf, exportData.speedViolations, margin, contentWidth, yPosition, checkPageBreak, pageHeight);
            }

            if (includeEvents && exportData.blackSpots && exportData.blackSpots.length > 0) {
                checkPageBreak(80);
                yPosition = this.renderBlackSpotsSection(pdf, exportData.blackSpots, margin, contentWidth, yPosition, checkPageBreak, pageHeight);
            }

            // ===== MAPA =====
            if (includeMaps && exportData.mapData && exportData.mapData.image) {
                checkPageBreak(130);
                yPosition = await this.renderMap(pdf, exportData.mapData, margin, contentWidth, yPosition);
            }

            // ===== SECCIONES PERSONALIZADAS =====
            if (exportData.sections && exportData.sections.length > 0) {
                for (const section of exportData.sections) {
                    checkPageBreak(40);
                    yPosition = this.renderSection(pdf, section, margin, contentWidth, yPosition, checkPageBreak);
                }
            }

            // ===== TABLAS MEJORADAS =====
            if (includeTables && exportData.tables && exportData.tables.length > 0) {
                for (const table of exportData.tables) {
                    checkPageBreak(60);
                    yPosition = this.renderEnhancedTable(pdf, table, margin, contentWidth, yPosition, checkPageBreak, pageHeight);
                }
            }

            // ===== GRÁFICAS =====
            if (includeCharts && exportData.charts && exportData.charts.length > 0) {
                for (const chart of exportData.charts) {
                    checkPageBreak(90);
                    yPosition = await this.renderChart(pdf, chart, margin, contentWidth, yPosition);
                }
            }

            // ===== PIE DE PÁGINA EN TODAS LAS PÁGINAS =====
            this.addFooterToAllPages(pdf, exportData, pageWidth, pageHeight, margin);

            // ===== GUARDAR PDF =====
            const fileName = this.generateFileName(exportData);
            pdf.save(fileName);

            logger.info('PDF mejorado generado exitosamente', { tabName: exportData.tabName, fileName });
        } catch (error) {
            logger.error('Error generando PDF mejorado', { error });
            throw error;
        }
    }

    // ===========================
    // MÉTODOS DE RENDERIZADO
    // ===========================

    private renderEnhancedCover(pdf: jsPDF, exportData: EnhancedTabExportData, pageWidth: number, yPosition: number): number {
        // ✅ MEJORA: Obtener metadatos del sistema
        const systemVersion = getSystemVersion();
        const reportId = exportData.reportId || generateReportId();
        const generatedAt = exportData.generatedAt || new Date();
        const fullDate = formatFullDate(generatedAt);

        // Fondo de header
        pdf.setFillColor(...this.colors.primary);
        pdf.rect(0, 0, pageWidth, 60, 'F');

        // Logo y título principal
        pdf.setFontSize(32);
        pdf.setTextColor(255, 255, 255);
        pdf.text('Doback Soft', pageWidth / 2, yPosition + 15, { align: 'center' });

        pdf.setFontSize(14);
        pdf.text('Sistema de Analisis de Flota', pageWidth / 2, yPosition + 25, { align: 'center' });

        yPosition += 45;

        // Nombre del módulo en área blanca
        yPosition += 25;
        pdf.setFontSize(28);
        pdf.setTextColor(...this.colors.text);
        pdf.text(exportData.tabName, pageWidth / 2, yPosition, { align: 'center' });

        // Subtítulo si existe
        if (exportData.subtitle) {
            yPosition += 10;
            pdf.setFontSize(14);
            pdf.setTextColor(...this.colors.secondary);
            pdf.text(exportData.subtitle, pageWidth / 2, yPosition, { align: 'center' });
        }

        // Descripción
        if (exportData.description) {
            yPosition += 15;
            pdf.setFontSize(10);
            pdf.setTextColor(...this.colors.textSecondary);
            const descLines = pdf.splitTextToSize(exportData.description, pageWidth - 60);
            pdf.text(descLines, pageWidth / 2, yPosition, { align: 'center' });
            yPosition += descLines.length * 5;
        }

        yPosition += 20;

        // ✅ NUEVO: Caja de Metadatos del Reporte
        pdf.setFillColor(248, 250, 252); // Gris muy claro
        const metadataBoxHeight = 60;
        pdf.roundedRect(15, yPosition, pageWidth - 30, metadataBoxHeight, 3, 3, 'F');

        pdf.setFontSize(11);
        pdf.setTextColor(...this.colors.primary);
        pdf.setFont('helvetica', 'bold');
        pdf.text('INFORMACIÓN DEL REPORTE', 20, yPosition + 7);

        pdf.setFontSize(8);
        pdf.setTextColor(...this.colors.text);
        pdf.setFont('helvetica', 'normal');
        let metadataY = yPosition + 14;

        // Versión del software
        pdf.text(`Versión del Software: ${systemVersion.full}`, 20, metadataY);
        metadataY += 5;

        // Fecha y hora de generación completa
        pdf.text(`Fecha de Generación: ${fullDate}`, 20, metadataY);
        metadataY += 5;

        // ID único del reporte
        pdf.text(`ID del Reporte: ${reportId}`, 20, metadataY);
        metadataY += 5;

        // Usuario generador
        if (exportData.generatedBy) {
            pdf.text(`Generado por: ${exportData.generatedBy}`, 20, metadataY);
            metadataY += 5;
        }

        // Organización
        if (exportData.organizationName) {
            pdf.text(`Organización: ${exportData.organizationName}`, 20, metadataY);
            metadataY += 5;
        }

        // Filtros aplicados (si existen)
        if (exportData.filters && (exportData.filters.vehicle || exportData.filters.dateRange || exportData.filters.company)) {
            metadataY += 3;
            pdf.setFont('helvetica', 'bold');
            pdf.setTextColor(...this.colors.primary);
            pdf.text('Filtros Aplicados:', 20, metadataY);
            metadataY += 5;
            pdf.setFont('helvetica', 'normal');
            pdf.setTextColor(...this.colors.text);

            if (exportData.filters.vehicle) {
                pdf.text(`  • Vehículo: ${exportData.filters.vehicle}`, 20, metadataY);
                metadataY += 4;
            }

            if (exportData.filters.dateRange) {
                pdf.text(`  • Período: ${exportData.filters.dateRange.start} - ${exportData.filters.dateRange.end}`, 20, metadataY);
                metadataY += 4;
            }

            if (exportData.filters.company) {
                pdf.text(`  • Empresa: ${exportData.filters.company}`, 20, metadataY);
            }
        }

        yPosition += metadataBoxHeight + 10;

        return yPosition;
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
                const cleanTitle = this.removeEmojis(section.title);
                pdf.text(`${indexNum}. ${cleanTitle}`, margin + 3, yPosition);
                yPosition += 6;
                indexNum++;
            });
        }

        return yPosition;
    }

    // Método helper para remover emojis y caracteres especiales
    private removeEmojis(text: string): string {
        // Remover emojis, mantener solo texto ASCII extendido
        return text.replace(/[\u{1F600}-\u{1F64F}|\u{1F300}-\u{1F5FF}|\u{1F680}-\u{1F6FF}|\u{2600}-\u{26FF}|\u{2700}-\u{27BF}|\u{1F900}-\u{1F9FF}|\u{1F1E0}-\u{1F1FF}]/gu, '').trim();
    }

    private renderExecutiveSummary(
        pdf: jsPDF,
        exportData: EnhancedTabExportData,
        margin: number,
        contentWidth: number,
        yPosition: number,
        checkPageBreak: (height: number) => boolean
    ): number {
        // Caja de resumen ejecutivo
        pdf.setFillColor(254, 249, 235); // Amarillo suave
        pdf.roundedRect(margin, yPosition, contentWidth, 30, 3, 3, 'F');

        pdf.setFontSize(12);
        pdf.setTextColor(...this.colors.warning);
        pdf.text('RESUMEN EJECUTIVO', margin + 5, yPosition + 7);

        pdf.setFontSize(9);
        pdf.setTextColor(...this.colors.text);

        // Generar resumen basado en los datos
        const summary = this.generateExecutiveSummary(exportData);
        const summaryLines = pdf.splitTextToSize(summary, contentWidth - 10);
        pdf.text(summaryLines, margin + 5, yPosition + 14);

        yPosition += 35;
        return yPosition;
    }

    private generateExecutiveSummary(exportData: EnhancedTabExportData): string {
        // ✅ CORRECCIÓN: Simplificar resumen ejecutivo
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
        // ✅ CORRECCIÓN: Título de sección más profesional
        pdf.setFontSize(14);
        pdf.setTextColor(...this.colors.text);
        pdf.setFont('helvetica', 'bold');
        pdf.text('RESUMEN DE MÉTRICAS PRINCIPALES', margin, yPosition);
        yPosition += 8;

        // ✅ CORRECCIÓN: Renderizar KPIs en texto simple, sin cuadros
            pdf.setFontSize(10);
        pdf.setFont('helvetica', 'normal');
            pdf.setTextColor(...this.colors.text);

        kpis.forEach((kpi) => {
            checkPageBreak(15);

            // Formato: "Título: Valor - Descripción"
            const valueText = `${kpi.value}${kpi.unit ? ' ' + kpi.unit : ''}`;
            let kpiText = `• ${kpi.title}: ${valueText}`;

            if (kpi.description) {
                kpiText += ` - ${kpi.description}`;
            }

            const textLines = pdf.splitTextToSize(kpiText, contentWidth - 5);
            pdf.text(textLines, margin + 3, yPosition);
            yPosition += textLines.length * 5 + 2;
        });

        yPosition += 5;
        return yPosition;
    }

    private renderSpeedViolationsSection(
        pdf: jsPDF,
        violations: SpeedViolationDetail[],
        margin: number,
        contentWidth: number,
        yPosition: number,
        checkPageBreak: (height: number) => boolean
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
        // La tabla "Violaciones Detalladas" con más información se renderiza desde exportData.tables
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
        const topVehicles = vehicleStats.slice(0, PDF_VEHICLE_LIMITS.MAX_VEHICLES_IN_RANKING);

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

    // Helper: Agrupar violaciones por vehículo
    private groupViolationsByVehicle(violations: SpeedViolationDetail[]): any[] {
        const grouped: Record<string, any> = {};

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
        pageHeight: number
    ): number {
        // Título de sección
        pdf.setFillColor(...this.colors.warning);
        pdf.rect(margin, yPosition, contentWidth, 8, 'F');
        pdf.setFontSize(14);
        pdf.setTextColor(255, 255, 255);
        pdf.text('RANKING DE PUNTOS NEGROS', margin + 5, yPosition + 6);
        yPosition += 12;

        // Estadísticas
        const totalEvents = blackSpots.reduce((sum, spot) => sum + spot.totalEvents, 0);
        const totalGrave = blackSpots.reduce((sum, spot) => sum + spot.grave, 0);
        const totalModerada = blackSpots.reduce((sum, spot) => sum + spot.moderada, 0);
        const totalLeve = blackSpots.reduce((sum, spot) => sum + spot.leve, 0);

        pdf.setFillColor(255, 243, 224); // Naranja suave
        pdf.roundedRect(margin, yPosition, contentWidth, 20, 2, 2, 'F');

        pdf.setFontSize(9);
        pdf.setTextColor(...this.colors.text);
        pdf.text(`Zonas Criticas Identificadas: ${blackSpots.length}`, margin + 5, yPosition + 6);
        pdf.text(`Total de Eventos: ${totalEvents}`, margin + 5, yPosition + 12);
        pdf.text(`GRAVES: ${totalGrave}  |  ${formatSeverityLabel('moderada').toUpperCase()}: ${totalModerada}  |  LEVES: ${totalLeve}`, margin + 5, yPosition + 18);

        yPosition += 25;

        // ✅ CORRECCIÓN: Mostrar TODOS los puntos negros con desglose individual detallado
        // Título de tabla
        pdf.setFillColor(...this.colors.info);
        pdf.rect(margin, yPosition, contentWidth, 7, 'F');
        pdf.setFontSize(11);
        pdf.setTextColor(255, 255, 255);
        pdf.text(`DESGLOSE INDIVIDUAL DE TODAS LAS ZONAS CRITICAS (${blackSpots.length} ZONAS)`, margin + 3, yPosition + 5);
        yPosition += 10;

        // Renderizar TODOS los puntos negros con detalles individuales
        blackSpots.forEach((spot, index) => {
            // ✅ CORRECCIÓN: Calcular altura real del contenido antes de verificar el salto de página
            const boxHeight = 32;
            const footerHeight = 20; // Altura del pie de página

            // ✅ CORRECCIÓN: Verificar salto de página con margen adecuado para evitar que se coma el pie
            if (yPosition + boxHeight > pageHeight - margin - footerHeight) {
                pdf.addPage();
                yPosition = margin;
            }

            // Color según ranking
            let medalColor: [number, number, number] = this.colors.textSecondary;
            let rankText = `#${spot.rank}`;
            let rankBgColor: [number, number, number] = this.colors.light;

            if (spot.rank === 1) {
                rankText = '#1';
                medalColor = [255, 215, 0];
                rankBgColor = [255, 251, 230];
            }
            else if (spot.rank === 2) {
                rankText = '#2';
                medalColor = [192, 192, 192];
                rankBgColor = [248, 248, 248];
            }
            else if (spot.rank === 3) {
                rankText = '#3';
                medalColor = [205, 127, 50];
                rankBgColor = [255, 245, 235];
            }

            pdf.setFillColor(...rankBgColor);
            pdf.roundedRect(margin, yPosition, contentWidth, boxHeight, 2, 2, 'F');

            // Badge de ranking
            pdf.setFillColor(...medalColor);
            pdf.circle(margin + 10, yPosition + 10, 6, 'F');
            pdf.setFontSize(11);
            pdf.setTextColor(255, 255, 255);
            pdf.text(rankText, margin + 10, yPosition + 12.5, { align: 'center' });

            // Ubicación (más espacio)
            pdf.setFontSize(11);
            pdf.setTextColor(...this.colors.text);
            pdf.setFont('helvetica', 'bold');
            // ✅ CORRECCIÓN P1: Usar límite unificado
            const locText = spot.location && spot.location.length > PDF_GENERAL_LIMITS.MAX_LOCATION_LENGTH
                ? spot.location.substring(0, PDF_GENERAL_LIMITS.MAX_LOCATION_LENGTH - 3) + '...'
                : (spot.location || 'Ubicación no disponible');
            pdf.text(locText, margin + 22, yPosition + 8);
            pdf.setFont('helvetica', 'normal');

            // Coordenadas (nuevo)
            // ✅ CORRECCIÓN: Validar coordinates antes de acceder a lat/lng
            if (spot.coordinates &&
                typeof spot.coordinates.lat === 'number' &&
                typeof spot.coordinates.lng === 'number' &&
                !isNaN(spot.coordinates.lat) &&
                !isNaN(spot.coordinates.lng)) {
                pdf.setFontSize(7);
                pdf.setTextColor(...this.colors.textSecondary);
                pdf.text(
                    `Coords: [${spot.coordinates.lat.toFixed(4)}, ${spot.coordinates.lng.toFixed(4)}]`,
                    margin + 22,
                    yPosition + 13
                );
            }

            // Total eventos y distribución por severidad (más detallado)
            pdf.setFontSize(9);
            pdf.setTextColor(...this.colors.text);
            pdf.text(`Total: ${spot.totalEvents} eventos`, margin + 22, yPosition + 19);

            // Distribución por severidad con colores visuales
            pdf.setFontSize(8);
            const graveColor: [number, number, number] = spot.grave > 0 ? [220, 38, 38] : this.colors.textSecondary as [number, number, number];
            const moderadaColor: [number, number, number] = spot.moderada > 0 ? [249, 115, 22] : this.colors.textSecondary as [number, number, number];
            const leveColor: [number, number, number] = spot.leve > 0 ? [234, 179, 8] : this.colors.textSecondary as [number, number, number];

            // Graves
            pdf.setFillColor(...graveColor);
            pdf.circle(margin + 22, yPosition + 25, 2, 'F');
            pdf.setTextColor(...graveColor);
            pdf.text(`Graves: ${spot.grave}`, margin + 26, yPosition + 26);

            // Moderadas
            pdf.setFillColor(...moderadaColor);
            pdf.circle(margin + 22 + (contentWidth / 3), yPosition + 25, 2, 'F');
            pdf.setTextColor(...moderadaColor);
            pdf.text(`Moderadas: ${spot.moderada}`, margin + 26 + (contentWidth / 3), yPosition + 26);

            // Leves
            pdf.setFillColor(...leveColor);
            pdf.circle(margin + 22 + (contentWidth * 2 / 3), yPosition + 25, 2, 'F');
            pdf.setTextColor(...leveColor);
            pdf.text(`Leves: ${spot.leve}`, margin + 26 + (contentWidth * 2 / 3), yPosition + 26);

            // Severidad dominante
            pdf.setFontSize(7);
            pdf.setTextColor(...this.colors.textSecondary);
            pdf.text(
                `Severidad dominante: ${spot.dominantSeverity?.toUpperCase() || 'N/A'}`,
                margin + 22,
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
        yPosition: number
    ): Promise<number> {
        pdf.setFillColor(...this.colors.info);
        pdf.rect(margin, yPosition, contentWidth, 8, 'F');
        pdf.setFontSize(13);
        pdf.setTextColor(255, 255, 255);
        pdf.text(`VISUALIZACION GEOGRAFICA - ${this.getMapTypeLabel(mapData.type)}`, margin + 5, yPosition + 6);
        yPosition += 12;

        if (mapData.image) {
            try {
                const mapHeight = 110;

                // Borde del mapa
                pdf.setDrawColor(...this.colors.border);
                pdf.setLineWidth(0.5);
                pdf.rect(margin, yPosition, contentWidth, mapHeight);

                // ✅ MEJORADO: Comprimir imagen antes de añadir al PDF
                // ✅ OPTIMIZADO P1: Comprimir mapa con parámetros optimizados para PDF
                const compressedMapImage = await compressImage(mapData.image, {
                    maxWidth: 1200,  // Reducido de 1920 para PDFs
                    maxHeight: 800,  // Reducido de 1080 para PDFs
                    quality: 0.75,   // Reducido de 0.85 (suficiente para PDFs)
                    format: 'jpeg'
                });

                // Imagen del mapa
                pdf.addImage(
                    compressedMapImage,
                    'JPEG',
                    margin + 1,
                    yPosition + 1,
                    contentWidth - 2,
                    mapHeight - 2
                );

                yPosition += mapHeight + 5;

                // Información del mapa
                // ✅ CORRECCIÓN: Validar datos del mapa antes de mostrar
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

                // Leyenda (si existe)
                if (mapData.legend && mapData.legend.length > 0) {
                    pdf.setFontSize(8);
                    pdf.setTextColor(...this.colors.text);
                    pdf.text('LEYENDA:', margin, yPosition);
                    yPosition += 5;

                    mapData.legend.forEach(item => {
                        pdf.setFontSize(7);
                        pdf.setTextColor(...this.colors.textSecondary);
                        const cleanItem = this.removeEmojis(item);
                        pdf.text(`- ${cleanItem}`, margin + 3, yPosition);
                        yPosition += 4;
                    });
                }

                yPosition += 5;
            } catch (error) {
                logger.error('Error agregando mapa al PDF', { error });
            }
        }

        return yPosition;
    }

    private getMapTypeLabel(type: string): string {
        const labels: Record<string, string> = {
            'heatmap': 'Mapa de Calor',
            'speed': 'Excesos de Velocidad',
            'route': 'Recorridos',
            'hotspots': 'Puntos Críticos'
        };
        return labels[type] || type;
    }

    private renderSection(
        pdf: jsPDF,
        section: PDFSection,
        margin: number,
        contentWidth: number,
        yPosition: number,
        checkPageBreak: (height: number) => boolean
    ): number {
        // Título de sección
        pdf.setFontSize(13);
        pdf.setTextColor(...this.colors.text);
        const cleanTitle = this.removeEmojis(section.title);
        const titleText = cleanTitle.toUpperCase();
        pdf.text(titleText, margin, yPosition);
        yPosition += 8;

        // Contenido según tipo
        pdf.setFontSize(9);
        pdf.setTextColor(...this.colors.secondary);

        if (section.type === 'text' && typeof section.content === 'string') {
            const cleanContent = this.removeEmojis(section.content);
            const lines = pdf.splitTextToSize(cleanContent, contentWidth);
            pdf.text(lines, margin + 3, yPosition);
            yPosition += lines.length * 5 + 5;
        } else if (section.type === 'list' && Array.isArray(section.content)) {
            section.content.forEach(item => {
                checkPageBreak(6);
                const cleanItem = this.removeEmojis(item);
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
        pageHeight: number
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

        // Título de tabla
        pdf.setFontSize(12);
        pdf.setTextColor(...this.colors.text);
        pdf.text(table.title || 'Tabla', margin, yPosition);
        yPosition += 7;

        if (table.subtitle) {
            pdf.setFontSize(9);
            pdf.setTextColor(...this.colors.textSecondary);
            pdf.text(table.subtitle, margin, yPosition);
            yPosition += 5;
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
        const rowHeight = 7;

        // Headers
        pdf.setFillColor(...this.colors.primary);
        pdf.rect(margin, yPosition, contentWidth, rowHeight, 'F');

        pdf.setFontSize(8);
        pdf.setTextColor(255, 255, 255);

        // ✅ CORRECCIÓN MEJORADA: Mostrar encabezados completos sin truncar agresivamente
        // Aumentar altura de fila de header si hay headers largos
        const maxHeaderLines = Math.max(...table.headers.map(header => {
            const maxHeaderWidth = colWidths[table.headers.indexOf(header)] - 4;
            return pdf.splitTextToSize(header, maxHeaderWidth).length;
        }), 1);
        const headerRowHeight = maxHeaderLines > 1 ? rowHeight * maxHeaderLines : rowHeight;
        
        // Redibujar el rectángulo del header con la altura correcta
        pdf.setFillColor(...this.colors.primary);
        pdf.rect(margin, yPosition, contentWidth, headerRowHeight, 'F');
        
        let xPos = margin + 2;
        table.headers.forEach((header, i) => {
            const maxHeaderWidth = colWidths[i] - 4; // Dejar 2px de margen a cada lado
            // Usar splitTextToSize para dividir en múltiples líneas si es necesario
            const headerLines = pdf.splitTextToSize(header, maxHeaderWidth);
            
            // Mostrar todas las líneas del header centradas verticalmente
            const lineHeight = 4;
            const startY = yPosition + (headerRowHeight / 2) - ((headerLines.length - 1) * lineHeight / 2);
            headerLines.forEach((line, lineIndex) => {
                pdf.text(line, xPos + 2, startY + (lineIndex * lineHeight), {
                    maxWidth: maxHeaderWidth,
                    align: 'left'
                });
            });
            xPos += colWidths[i];
        });

        yPosition += headerRowHeight;

        // ✅ CORRECCIÓN: Mostrar TODAS las filas, sin límite artificial
        // El PDF puede tener múltiples páginas, así que no hay problema en mostrar todas
        const maxRows = table.rows.length;
        pdf.setFontSize(7);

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

            // ✅ CORRECCIÓN: Aumentar margen inferior para evitar que se coma el pie de página
            const footerHeight = 20; // Altura del pie de página
            if (yPosition + dynamicRowHeight > pageHeight - margin - footerHeight) {
                pdf.addPage();
                yPosition = margin;
            }

            const isHighlighted = table.highlightRows?.includes(r);

            // Fondo
            if (isHighlighted) {
                pdf.setFillColor(255, 251, 235); // Amarillo suave
            } else if (r % 2 === 0) {
                pdf.setFillColor(...this.colors.light);
            } else {
                pdf.setFillColor(255, 255, 255);
            }
            pdf.rect(margin, yPosition, contentWidth, dynamicRowHeight, 'F');

            pdf.setTextColor(...this.colors.text);
            xPos = margin + 2;
            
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
                cellLines.forEach((line, lineIndex) => {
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
        yPosition: number
    ): Promise<number> {
        // ✅ CORRECCIÓN: Aumentar tamaño de fuente de los títulos de gráficas
        pdf.setFontSize(16);
        pdf.setTextColor(...this.colors.text);
        pdf.setFont('helvetica', 'bold');
        pdf.text(chart.title, margin, yPosition);
        yPosition += 7;

        if (chart.subtitle) {
            // ✅ CORRECCIÓN: Aumentar tamaño de fuente de los subtítulos de gráficas
            pdf.setFontSize(11);
            pdf.setTextColor(...this.colors.textSecondary);
            pdf.setFont('helvetica', 'normal');
            pdf.text(chart.subtitle, margin, yPosition);
            yPosition += 5;
        }

        if (chart.image) {
            try {
                // ✅ OPTIMIZADO P1: Comprimir imagen con parámetros optimizados para PDF
                const compressedChartImage = await compressImage(chart.image, {
                    maxWidth: 1200,  // Reducido de 1920 para PDFs
                    maxHeight: 800,  // Reducido de 1080 para PDFs
                    quality: 0.75,   // Reducido de 0.85 (suficiente para PDFs)
                    format: 'jpeg'
                });

                // ✅ CORRECCIÓN: Verificar que la imagen sea válida antes de añadirla
                if (!compressedChartImage || compressedChartImage.length === 0) {
                    logger.warn('Imagen de gráfico vacía o inválida', { chartTitle: chart.title });
                    yPosition = this.renderChartFallback(pdf, chart.title, margin, contentWidth, yPosition);
                    return yPosition;
                }

                // ✅ CORRECCIÓN: Calcular altura manteniendo proporción de la imagen
                const img = new Image();
                img.src = compressedChartImage;
                
                await new Promise<void>((resolve, reject) => {
                    img.onload = () => {
                        try {
                            const imgAspectRatio = img.width / img.height;
                            const targetAspectRatio = contentWidth / 70;
                            
                            let finalWidth = contentWidth;
                            let finalHeight = 70;
                            let xOffset = margin;
                            let yOffset = yPosition;
                            
                            // Ajustar para mantener proporción
                            if (imgAspectRatio > targetAspectRatio) {
                                finalHeight = contentWidth / imgAspectRatio;
                                yOffset = yPosition + (70 - finalHeight) / 2;
                            } else {
                                finalWidth = 70 * imgAspectRatio;
                                xOffset = margin + (contentWidth - finalWidth) / 2;
                            }
                            
                            // Asegurar que las dimensiones no excedan el espacio disponible
                            finalWidth = Math.min(finalWidth, contentWidth);
                            finalHeight = Math.min(finalHeight, 70);
                            
                            // ✅ OPTIMIZADO P1: Usar compresión 'FAST' para mejor balance tamaño/calidad
                            pdf.addImage(
                                compressedChartImage,
                                'JPEG',
                                xOffset,
                                yOffset,
                                finalWidth,
                                finalHeight,
                                undefined,
                                'FAST' // Cambiado de 'SLOW' para mejor compresión
                            );
                            yPosition += 70 + 10;
                            resolve();
                        } catch (error) {
                            logger.error('Error procesando imagen del gráfico', { error });
                            reject(error);
                        }
                    };
                    img.onerror = () => {
                        logger.error('Error cargando imagen del gráfico');
                        yPosition = this.renderChartFallback(pdf, chart.title, margin, contentWidth, yPosition);
                        resolve();
                    };
                });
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
        margin: number
    ): void {
        // ✅ MEJORA: Obtener metadatos del sistema
        const systemVersion = getSystemVersion();
        const generatedAt = exportData.generatedAt || new Date();
        const fullDate = formatFullDate(generatedAt);
        const reportId = exportData.reportId || generateReportId();
        const totalPages = pdf.internal.pages.length - 1;

        for (let i = 1; i <= totalPages; i++) {
            pdf.setPage(i);

            // Línea superior del footer
            pdf.setDrawColor(...this.colors.border);
            pdf.line(margin, pageHeight - 15, pageWidth - margin, pageHeight - 15);

            pdf.setFontSize(7);
            pdf.setTextColor(...this.colors.textSecondary);

            // ✅ MEJORA: Footer detallado con versión, fecha completa, página y copyright
            const footerY = pageHeight - 10;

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

            // ✅ NUEVO: Línea adicional con ID del reporte (si hay espacio)
            if (totalPages === 1 || i === 1) {
                pdf.setFontSize(6);
                pdf.text(
                    `ID: ${reportId}`,
                    margin,
                    footerY - 4
                );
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
        vehicleId: string;
        totalEvents: number;
        speedViolations: SpeedViolationDetail[];
        stabilityEvents?: any[];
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
            pdf.text(vehicleData.vehicleName, pageWidth / 2, yPosition + 25, { align: 'center' });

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
                if (yPosition + requiredHeight > pageHeight - margin - 15) {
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

                // Renderizar todas las violaciones del vehículo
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
                                logger.warn('Error formateando fecha de violación', { error, timestamp: violation.timestamp });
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
                tabName: `Vehiculo_${vehicleData.vehicleName}`,
                tabIndex: 99,
                kpis: [],
                generatedBy: 'Sistema'
            } as any, pageWidth, pageHeight, margin);

            // Guardar
            const now = new Date();
            const dateStr = now.toISOString().split('T')[0];
            const fileName = `DobackSoft_Vehiculo_${vehicleData.vehicleName}_${dateStr}.pdf`;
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

            // PORTADA DEL RECORRIDO
            pdf.setFillColor(...this.colors.info);
            pdf.rect(0, 0, pageWidth, 70, 'F');

            pdf.setFontSize(26);
            pdf.setTextColor(255, 255, 255);
            const reportTitle = routeData.dailyMode 
                ? 'REPORTE DE DÍA COMPLETO'
                : 'REPORTE DE RECORRIDO COMPLETO';
            pdf.text(reportTitle, pageWidth / 2, yPosition + 15, { align: 'center' });

            // ✅ CORRECCIÓN: Limpiar vehicleName para quitar IDs si están presentes
            const cleanVehicleName = (name: string): string => {
                if (!name) return 'Vehículo Desconocido';
                // Si el nombre contiene un ID de vehículo (formato UUID parcial), limpiarlo
                // Los IDs de vehículos suelen tener formato "57fb462e..." o similar
                const uuidPattern = /[0-9a-f]{8,}-[0-9a-f]{4,}-[0-9a-f]{4,}-[0-9a-f]{4,}-[0-9a-f]{12,}/i;
                if (uuidPattern.test(name)) {
                    // Si contiene un UUID completo, extraer solo la parte antes del UUID
                    const parts = name.split(uuidPattern);
                    return parts[0].trim() || name;
                }
                // Si el nombre tiene formato "Vehículo XXX...", intentar extraer solo la parte legible
                if (name.match(/^Vehículo\s+[0-9a-f]{8,}/i)) {
                    // Si es solo "Vehículo ID", devolver el nombre tal cual (ya debería estar formateado correctamente desde el hook)
                    return name;
                }
                return name;
            };
            
            const displayVehicleName = cleanVehicleName(routeData.vehicleName);

            pdf.setFontSize(16);
            pdf.text(displayVehicleName, pageWidth / 2, yPosition + 25, { align: 'center' });

            pdf.setFontSize(11);
            if (routeData.dailyMode && routeData.totalSessions) {
                // ✅ Formatear fecha correctamente (extraer solo la fecha sin hora UTC)
                const dateStr = routeData.startTime ? formatDate(routeData.startTime) : 'N/A';
                pdf.text(`Día: ${dateStr} · ${routeData.totalSessions} sesión(es)`, pageWidth / 2, yPosition + 32, { align: 'center' });
            } else {
                // ✅ No mostrar Session ID, solo el nombre del vehículo y fecha ya están en vehicleName
                // El vehicleName ya incluye la fecha legible
            }

            yPosition += 50;

            // Periodo del recorrido - ✅ Formatear fechas correctamente
            pdf.setFillColor(...this.colors.light);
            pdf.roundedRect(pageWidth / 2 - 60, yPosition, 120, 15, 3, 3, 'F');
            pdf.setFontSize(9);
            pdf.setTextColor(...this.colors.text);
            
            // ✅ Formatear fechas en hora local española
            const formatDateTime = (dateStr: string): string => {
                try {
                    const date = new Date(dateStr);
                    return date.toLocaleString('es-ES', {
                        day: '2-digit',
                        month: '2-digit',
                        year: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit'
                    });
                } catch {
                    return dateStr;
                }
            };
            
            const startTimeFormatted = formatDateTime(routeData.startTime);
            const endTimeFormatted = formatDateTime(routeData.endTime);
            pdf.text(`${startTimeFormatted} - ${endTimeFormatted}`, pageWidth / 2, yPosition + 10, { align: 'center' });

            // Nueva página para contenido
            pdf.addPage();
            yPosition = margin;

            const checkPageBreak = (requiredHeight: number): boolean => {
                if (yPosition + requiredHeight > pageHeight - margin - 15) {
                    pdf.addPage();
                    yPosition = margin;
                    return true;
                }
                return false;
            };

            // ESTADÍSTICAS DEL RECORRIDO
            pdf.setFontSize(16);
            pdf.setTextColor(...this.colors.text);
            pdf.text('DATOS DEL RECORRIDO', margin, yPosition);
            yPosition += 10;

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

            pdf.setFillColor(...this.colors.success);
            pdf.rect(margin, yPosition, contentWidth, 7, 'F');
            pdf.setFontSize(14);
            pdf.setTextColor(255, 255, 255);
            pdf.text('MAPA DEL RECORRIDO', margin + 3, yPosition + 5);
            yPosition += 10;

            const mapWidth = contentWidth;
            const mapHeight = 100;

            // ✅ NUEVO: Si hay múltiples imágenes de mapa, mostrar todas para comparar
            const allMapImages = routeData.allMapImages || [];
            
            logger.info('🔍 Verificando allMapImages en PDF', {
                hasAllMapImages: !!routeData.allMapImages,
                allMapImagesLength: allMapImages.length,
                hasMapImage: !!routeData.mapImage,
                routeDataKeys: Object.keys(routeData),
                allMapImagesMethods: allMapImages.map((m: any) => m.method)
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
                        
                        // Comprimir imagen
                        const compressedMapImage = await compressImage(mapVersion.image, {
                            maxWidth: 1200,
                            maxHeight: 800,
                            quality: 0.75,
                            format: 'jpeg'
                        });
                        
                        // Calcular dimensiones
                        const img = new Image();
                        img.src = compressedMapImage;
                        
                        await new Promise<void>((resolve, reject) => {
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
                    // ✅ OPTIMIZADO P1: Comprimir imagen con parámetros optimizados para PDF
                    const compressedMapImage = await compressImage(routeData.mapImage, {
                        maxWidth: 1200,  // Reducido de 1920 para PDFs
                        maxHeight: 800,  // Reducido de 1080 para PDFs
                        quality: 0.75,   // Reducido de 0.85 (suficiente para PDFs)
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
                pdf.text('📍 Mapa no disponible', pageWidth / 2, yPosition + mapHeight / 2 - 10, { align: 'center' });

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

                pdf.setFillColor(...this.colors.warning);
                pdf.rect(margin, yPosition, contentWidth, 7, 'F');
                pdf.setFontSize(14);
                pdf.setTextColor(255, 255, 255);
                pdf.text(`EVENTOS DEL RECORRIDO (${routeData.events.length})`, margin + 3, yPosition + 5);
                yPosition += 12;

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
            }

            // ANÁLISIS DE CADA SALIDA (si es modo día completo y se solicitó)
            if (routeData.dailyMode && routeData.sessionAnalyses && routeData.sessionAnalyses.length > 0) {
                checkPageBreak(60);

                pdf.setFillColor(...this.colors.success);
                pdf.rect(margin, yPosition, contentWidth, 7, 'F');
                pdf.setFontSize(14);
                pdf.setTextColor(255, 255, 255);
                pdf.text(`ANÁLISIS DE CADA SALIDA (${routeData.sessionAnalyses.length} sesión/es)`, margin + 3, yPosition + 5);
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

                // Tabla de análisis de cada sesión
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

                // Agregar información de eventos por sesión si está disponible
                if (routeData.sessionAnalyses.some(s => s.eventsCount > 0)) {
                    yPosition += 5;
                    pdf.setFillColor(...this.colors.accent);
                    pdf.rect(margin, yPosition, contentWidth, 7, 'F');
                    pdf.setFontSize(8);
                    pdf.setTextColor(255, 255, 255);
                    pdf.text('EVENTOS POR SESIÓN', margin + 3, yPosition + 5);
                    yPosition += 10;

                    pdf.setFontSize(7);
                    routeData.sessionAnalyses.forEach((session, idx) => {
                        if (session.eventsCount > 0) {
                            checkPageBreak(6);
                            pdf.setFillColor(...this.colors.light);
                            pdf.roundedRect(margin, yPosition, contentWidth, 5, 2, 2, 'F');

                            pdf.setTextColor(...this.colors.text);
                            pdf.text(`Sesión #${session.sessionNumber}: ${session.eventsCount} evento(s)`, margin + 3, yPosition + 3.5);

                            yPosition += 6;
                        }
                    });
                }
            }

            // PIE DE PÁGINA
            this.addFooterToAllPages(pdf, {
                tabName: `Recorrido_${routeData.vehicleName}_${routeData.sessionId}`,
                tabIndex: 98,
                kpis: [],
                generatedBy: 'Sistema'
            } as any, pageWidth, pageHeight, margin);

            // ✅ Sección de análisis y recomendaciones eliminada según solicitud del usuario

            // Guardar
            const now = new Date();
            const dateStr = now.toISOString().split('T')[0];
            const fileName = `DobackSoft_Recorrido_${routeData.vehicleName}_${routeData.sessionId}_${dateStr}.pdf`;
            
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
     * ✅ NUEVO: Renderiza tablas de violaciones de velocidad separadas por tipo
     */
    private renderSpeedViolationsByType(
        pdf: jsPDF,
        violations: SpeedViolationDetail[],
        margin: number,
        contentWidth: number,
        yPosition: number,
        checkPageBreak: (height: number) => boolean,
        pageHeight: number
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
            pdf.text(`VIOLACIONES DE VELOCIDAD - GRAVES (${grave.length})`, margin + 3, yPosition + 6);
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
            pdf.text(`VIOLACIONES DE VELOCIDAD - MODERADAS (${moderada.length})`, margin + 3, yPosition + 6);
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
            pdf.text(`VIOLACIONES DE VELOCIDAD - LEVES (${leve.length})`, margin + 3, yPosition + 6);
            yPosition += 12;

            yPosition = this.renderViolationsTable(pdf, leve, margin, contentWidth, yPosition, checkPageBreak, pageHeight);
        }

        return yPosition;
    }

    /**
     * ✅ NUEVO: Renderiza tabla detallada de violaciones
     */
    private renderViolationsTable(
        pdf: jsPDF,
        violations: SpeedViolationDetail[],
        margin: number,
        contentWidth: number,
        yPosition: number,
        checkPageBreak: (height: number) => boolean,
        pageHeight: number
    ): number {
        const footerHeight = 20;
        const rowHeight = 6;
        const headerHeight = 7;

        // Encabezados
        checkPageBreak(headerHeight + (violations.length * rowHeight) + 10);
        
        pdf.setFillColor(248, 250, 252);
        pdf.rect(margin, yPosition, contentWidth, headerHeight, 'F');
        
        pdf.setFontSize(7);
        pdf.setTextColor(...this.colors.text);
        pdf.setFont('helvetica', 'bold');

        const colWidths = [25, 20, 18, 18, 18, 15, 25];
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

        violations.forEach((violation, index) => {
            if (yPosition + rowHeight > pageHeight - margin - footerHeight) {
                pdf.addPage();
                yPosition = margin;
            }

            // Fondo alternado
            if (index % 2 === 0) {
                pdf.setFillColor(249, 250, 251);
                pdf.rect(margin, yPosition, contentWidth, rowHeight, 'F');
            }

            xPos = margin + 2;

            // Fecha/Hora
            const timestamp = new Date(violation.timestamp);
            const dateStr = timestamp.toLocaleString('es-ES', {
                day: '2-digit',
                month: '2-digit',
                year: 'numeric',
                hour: '2-digit',
                minute: '2-digit'
            });
            pdf.text(dateStr.substring(0, 16), xPos, yPosition + 4);
            xPos += colWidths[0] || 25;

            // Vehículo
            pdf.text((violation.vehicleName || 'N/A').substring(0, 15), xPos, yPosition + 4);
            xPos += colWidths[1] || 20;

            // Velocidad
            pdf.text(`${violation.speed.toFixed(0)} km/h`, xPos, yPosition + 4);
            xPos += colWidths[2] || 18;

            // Límite
            pdf.text(`${violation.speedLimit} km/h`, xPos, yPosition + 4);
            xPos += colWidths[3] || 18;

            // Exceso
            pdf.text(`+${violation.excess.toFixed(0)} km/h`, xPos, yPosition + 4);
            xPos += colWidths[4] || 18;

            // Rotativo
            pdf.text(violation.rotativoOn ? 'SÍ' : 'NO', xPos, yPosition + 4);
            xPos += colWidths[5] || 15;

            // Ubicación
            const location = violation.location || (violation.coordinates 
                ? `${violation.coordinates.lat.toFixed(4)}, ${violation.coordinates.lng.toFixed(4)}`
                : 'N/A');
            pdf.text(location.substring(0, 20), xPos, yPosition + 4);
            xPos += colWidths[6] || 25;

            yPosition += rowHeight;
        });

        return yPosition;
    }

    /**
     * ✅ NUEVO: Renderiza eventos agrupados por tipo y severidad
     */
    private renderEventsByTypeAndSeverity(
        pdf: jsPDF,
        events: any[],
        sectionTitle: string,
        margin: number,
        contentWidth: number,
        yPosition: number,
        checkPageBreak: (height: number) => boolean,
        pageHeight: number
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
     * ✅ NUEVO: Renderiza tabla de eventos
     */
    private renderEventsTable(
        pdf: jsPDF,
        events: any[],
        margin: number,
        contentWidth: number,
        yPosition: number,
        checkPageBreak: (height: number) => boolean,
        pageHeight: number
    ): number {
        const footerHeight = 20;
        const rowHeight = 6;
        const headerHeight = 7;

        // Header
        pdf.setFillColor(248, 250, 252);
        pdf.rect(margin, yPosition, contentWidth, headerHeight, 'F');

        pdf.setFontSize(7);
        pdf.setTextColor(...this.colors.text);
        pdf.setFont('helvetica', 'bold');

        const colWidths = [22, 40, 72, 26];
        const headers = ['Hora', 'Tipo', 'Ubicación', 'Severidad'];
        let xPos = margin + 2;

        headers.forEach((header, i) => {
            pdf.text(header, xPos, yPosition + 5);
            xPos += colWidths[i] || 20;
        });

        yPosition += headerHeight;

        // Filas de datos
        pdf.setFont('helvetica', 'normal');
        pdf.setFontSize(6);

        events.forEach((event, index) => {
            if (yPosition + rowHeight > pageHeight - margin - footerHeight) {
                pdf.addPage();
                yPosition = margin;
            }

            // Fondo alternado
            if (index % 2 === 0) {
                pdf.setFillColor(249, 250, 251);
                pdf.rect(margin, yPosition, contentWidth, rowHeight, 'F');
            }

            const textColor = event.severity === 'grave' ? this.colors.danger :
                event.severity === 'moderada' ? this.colors.warning :
                    this.colors.text;
            pdf.setTextColor(...textColor);

            xPos = margin + 2;

            // Hora
            const time = new Date(event.timestamp).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
            pdf.text(time, xPos, yPosition + 4);
            xPos += colWidths[0] || 22;

            // Tipo
            pdf.setTextColor(...this.colors.text);
            let typeWithoutSeverity = event.type || 'N/A';
            typeWithoutSeverity = typeWithoutSeverity.replace(/^(Leve|Moderada|Grave):\s*/i, '');
            const type = typeWithoutSeverity.length > 35
                ? typeWithoutSeverity.substring(0, 33) + '...'
                : typeWithoutSeverity;
            pdf.text(type, xPos, yPosition + 4);
            xPos += colWidths[1] || 40;

            // Ubicación
            const location = event.location || (event.lat && event.lng ? `${event.lat.toFixed(4)}, ${event.lng.toFixed(4)}` : 'N/A');
            const locationText = location.length > 50
                ? location.substring(0, 48) + '...'
                : location;
            pdf.text(locationText, xPos, yPosition + 4);
            xPos += colWidths[2] || 72;

            // Severidad
            pdf.setTextColor(...textColor);
            pdf.text((event.severity || 'N/A').toUpperCase(), xPos, yPosition + 4);

            yPosition += rowHeight;
        });

        return yPosition;
    }
}

export const enhancedPDFExportService = new EnhancedPDFExportService();

