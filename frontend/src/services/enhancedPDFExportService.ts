import html2canvas from 'html2canvas';
import { jsPDF } from 'jspdf';
import { logger } from '../utils/logger';
import { compressImage } from '../utils/imageCompression';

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
    violationType: 'grave' | 'moderado' | 'leve';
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
     */
    private async geocodeLocations(items: any[]): Promise<any[]> {
        const geocodedItems = [];

        for (const item of items) {
            let geocodedLocation = item.location;

            // Si la ubicación es solo coordenadas, geocodificar
            if (item.coordinates && /^-?\d+\.?\d*, -?\d+\.?\d*$/.test(item.location)) {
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
                            geocodedLocation = streetName && city ? `${streetName}, ${city}` : (streetName || item.location);
                        }
                    }

                    // Rate limiting: esperar 600ms entre peticiones
                    await new Promise(resolve => setTimeout(resolve, 600));
                } catch (error) {
                    logger.warn('Error geocodificando para PDF', { error });
                }
            }

            geocodedItems.push({
                ...item,
                location: geocodedLocation
            });
        }

        return geocodedItems;
    }

    /**
     * Genera PDF mejorado con diseño profesional
     */
    async generateEnhancedTabPDF(exportData: EnhancedTabExportData): Promise<void> {
        try {
            logger.info('Generando PDF mejorado', { tabName: exportData.tabName });

            // GEOCODIFICAR ubicaciones antes de generar PDF
            if (exportData.speedViolations && exportData.speedViolations.length > 0) {
                logger.info('Geocodificando ubicaciones de excesos de velocidad...');
                exportData.speedViolations = await this.geocodeLocations(exportData.speedViolations);
            }

            if (exportData.blackSpots && exportData.blackSpots.length > 0) {
                logger.info('Geocodificando ubicaciones de puntos negros...');
                exportData.blackSpots = await this.geocodeLocations(exportData.blackSpots);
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

            // ===== ÍNDICE (si hay secciones múltiples) =====
            if (this.shouldAddIndex(exportData)) {
                pdf.addPage();
                yPosition = margin;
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

            // ===== RESUMEN EJECUTIVO =====
            yPosition = this.renderExecutiveSummary(pdf, exportData, margin, contentWidth, yPosition, checkPageBreak);

            // ===== KPIS DETALLADOS =====
            if (exportData.kpis && exportData.kpis.length > 0) {
                checkPageBreak(60);
                yPosition = this.renderEnhancedKPIs(pdf, exportData.kpis, margin, contentWidth, yPosition, checkPageBreak);
            }

            // ===== CONTENIDO ESPECÍFICO POR MÓDULO =====
            if (exportData.speedViolations && exportData.speedViolations.length > 0) {
                checkPageBreak(80);
                yPosition = this.renderSpeedViolationsSection(pdf, exportData.speedViolations, margin, contentWidth, yPosition, checkPageBreak);
            }

            if (exportData.blackSpots && exportData.blackSpots.length > 0) {
                checkPageBreak(80);
                yPosition = this.renderBlackSpotsSection(pdf, exportData.blackSpots, margin, contentWidth, yPosition, checkPageBreak);
            }

            // ===== MAPA =====
            if (exportData.mapData && exportData.mapData.image) {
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
            if (exportData.tables && exportData.tables.length > 0) {
                for (const table of exportData.tables) {
                    checkPageBreak(60);
                    yPosition = this.renderEnhancedTable(pdf, table, margin, contentWidth, yPosition, checkPageBreak);
                }
            }

            // ===== GRÁFICAS =====
            if (exportData.charts && exportData.charts.length > 0) {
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

        // Fecha y hora destacada
        const now = new Date();
        pdf.setFillColor(...this.colors.light);
        pdf.roundedRect(pageWidth / 2 - 45, yPosition, 90, 15, 3, 3, 'F');

        pdf.setFontSize(10);
        pdf.setTextColor(...this.colors.secondary);
        pdf.text('Fecha de Generacion', pageWidth / 2, yPosition + 6, { align: 'center' });

        pdf.setFontSize(9);
        pdf.setTextColor(...this.colors.textSecondary);
        pdf.text(
            `${now.toLocaleDateString('es-ES', { day: '2-digit', month: 'long', year: 'numeric' })} - ${now.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })}`,
            pageWidth / 2,
            yPosition + 12,
            { align: 'center' }
        );

        yPosition += 25;

        // Filtros aplicados en caja destacada
        if (exportData.filters && (exportData.filters.vehicle || exportData.filters.dateRange || exportData.filters.company)) {
            pdf.setFillColor(239, 246, 255); // Azul claro
            pdf.roundedRect(15, yPosition, pageWidth - 30, 35, 3, 3, 'F');

            pdf.setFontSize(11);
            pdf.setTextColor(...this.colors.primary);
            pdf.text('FILTROS APLICADOS', 20, yPosition + 7);

            pdf.setFontSize(9);
            pdf.setTextColor(...this.colors.text);
            let filterY = yPosition + 14;

            if (exportData.filters.vehicle) {
                pdf.text(`- Vehiculo: ${exportData.filters.vehicle}`, 20, filterY);
                filterY += 5;
            }

            if (exportData.filters.dateRange) {
                pdf.text(`- Periodo: ${exportData.filters.dateRange.start} - ${exportData.filters.dateRange.end}`, 20, filterY);
                filterY += 5;
            }

            if (exportData.filters.company) {
                pdf.text(`- Empresa: ${exportData.filters.company}`, 20, filterY);
            }

            yPosition += 42;
        }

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
            pdf.text(`${indexNum}. Ranking de Puntos Negros`, margin + 3, yPosition);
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
        const kpiCount = exportData.kpis?.length || 0;

        let summary = `Este reporte contiene ${kpiCount} métricas principales`;

        if (exportData.speedViolations && exportData.speedViolations.length > 0) {
            const graveCount = exportData.speedViolations.filter(v => v.violationType === 'grave').length;
            summary += ` y análisis de ${exportData.speedViolations.length} excesos de velocidad`;
            if (graveCount > 0) {
                summary += ` (${graveCount} graves)`;
            }
        }

        if (exportData.blackSpots && exportData.blackSpots.length > 0) {
            summary += `, incluyendo ${exportData.blackSpots.length} puntos críticos identificados`;
        }

        summary += '. Los datos reflejan el estado actual del sistema según los filtros aplicados.';

        return summary;
    }

    private renderEnhancedKPIs(
        pdf: jsPDF,
        kpis: EnhancedKPIData[],
        margin: number,
        contentWidth: number,
        yPosition: number,
        checkPageBreak: (height: number) => boolean
    ): number {
        // Título de sección
        pdf.setFontSize(16);
        pdf.setTextColor(...this.colors.text);
        pdf.text('METRICAS PRINCIPALES', margin, yPosition);
        yPosition += 10;

        // Renderizar cada KPI con su explicación
        kpis.forEach((kpi) => {
            checkPageBreak(40);

            // Caja del KPI
            const kpiHeight = kpi.description ? 35 : 25;

            // Color de borde según categoría
            let borderColor = this.colors.info;
            if (kpi.category === 'success') borderColor = this.colors.success;
            if (kpi.category === 'warning') borderColor = this.colors.warning;
            if (kpi.category === 'danger') borderColor = this.colors.danger;

            // Fondo
            pdf.setFillColor(...this.colors.light);
            pdf.roundedRect(margin, yPosition, contentWidth, kpiHeight, 2, 2, 'F');

            // Borde izquierdo de color
            pdf.setFillColor(...borderColor);
            pdf.rect(margin, yPosition, 3, kpiHeight);

            // Indicador visual de categoría (cuadrado de color)
            if (kpi.category) {
                const catColor = kpi.category === 'success' ? this.colors.success :
                    kpi.category === 'warning' ? this.colors.warning :
                        kpi.category === 'danger' ? this.colors.danger :
                            this.colors.info;
                pdf.setFillColor(...catColor);
                pdf.circle(margin + 8, yPosition + 5, 2, 'F');
            }

            // Título
            pdf.setFontSize(10);
            pdf.setTextColor(...this.colors.secondary);
            pdf.text(kpi.title, margin + 13, yPosition + 7);

            // Valor
            pdf.setFontSize(18);
            pdf.setTextColor(...this.colors.text);
            const valueText = `${kpi.value}${kpi.unit ? ' ' + kpi.unit : ''}`;
            pdf.text(valueText, margin + 13, yPosition + 17);

            // Tendencia (si existe)
            if (kpi.trend && kpi.trendValue) {
                const trendIcon = kpi.trend === 'up' ? '↑' : kpi.trend === 'down' ? '↓' : '→';
                const trendColor = kpi.trend === 'up' ? this.colors.success :
                    kpi.trend === 'down' ? this.colors.danger : this.colors.textSecondary;

                pdf.setFontSize(10);
                pdf.setTextColor(...trendColor);
                pdf.text(`${trendIcon} ${kpi.trendValue}`, contentWidth + margin - 25, yPosition + 17, { align: 'right' });
            }

            // Explicación (si existe)
            if (kpi.description) {
                pdf.setFontSize(8);
                pdf.setTextColor(...this.colors.textSecondary);
                const descLines = pdf.splitTextToSize(kpi.description, contentWidth - 20);
                pdf.text(descLines, margin + 15, yPosition + 23);
            }

            yPosition += kpiHeight + 5;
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
        const moderadoCount = violations.filter(v => v.violationType === 'moderado').length;
        const leveCount = violations.filter(v => v.violationType === 'leve').length;
        const avgExcess = violations.reduce((sum, v) => sum + v.excess, 0) / violations.length;

        // Caja de estadísticas
        pdf.setFillColor(254, 242, 242); // Rojo suave
        pdf.roundedRect(margin, yPosition, contentWidth, 25, 2, 2, 'F');

        pdf.setFontSize(9);
        pdf.setTextColor(...this.colors.text);
        pdf.text(`Total de Excesos Detectados: ${violations.length}`, margin + 5, yPosition + 6);
        pdf.text(`GRAVES: ${graveCount}  |  MODERADOS: ${moderadoCount}  |  LEVES: ${leveCount}`, margin + 5, yPosition + 12);
        pdf.text(`Exceso Promedio: ${avgExcess.toFixed(2)} km/h`, margin + 5, yPosition + 18);
        pdf.text(`Con Rotativo Activo: ${violations.filter(v => v.rotativoOn).length}`, margin + 5, yPosition + 24);

        yPosition += 30;

        // Tabla de excesos - Mostrar todos si hay menos de 100, sino top 100
        const topViolations = violations.length > 100 
            ? violations.slice(0, 100) 
            : violations;

        pdf.setFillColor(...this.colors.info);
        pdf.rect(margin, yPosition, contentWidth, 7, 'F');
        pdf.setFontSize(11);
        pdf.setTextColor(255, 255, 255);
        const titleText = topViolations.length === violations.length 
            ? `DETALLE DE EXCESOS DE VELOCIDAD (${violations.length} EXCESOS)`
            : `DETALLE DE EXCESOS DE VELOCIDAD (TOP ${topViolations.length})`;
        pdf.text(titleText, margin + 3, yPosition + 5);
        yPosition += 10;

        // Headers de tabla
        const colWidths = [20, 50, 25, 25, 30];
        const headers = ['Hora', 'Ubicación', 'Velocidad', 'Límite', 'Exceso'];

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

        // Filas
        pdf.setFontSize(7);
        topViolations.forEach((violation, idx) => {
            checkPageBreak(7);

            // Color de fondo alternado
            if (idx % 2 === 0) {
                pdf.setFillColor(...this.colors.light);
                pdf.rect(margin, yPosition, contentWidth, 7, 'F');
            }

            // Color del texto según severidad
            let textColor = this.colors.text;
            if (violation.violationType === 'grave') textColor = this.colors.danger;
            else if (violation.violationType === 'moderado') textColor = this.colors.warning;

            pdf.setTextColor(...textColor);

            xPos = margin + 2;

            // Hora
            // ✅ Si timestamp ya es string formateado, usarlo directamente, sino formatear
            const time = typeof violation.timestamp === 'string' && violation.timestamp.includes('/') 
                ? violation.timestamp  // Ya está formateado (ej: "20/11/2025, 16:04")
                : new Date(violation.timestamp).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
            pdf.text(time, xPos, yPosition + 5);
            xPos += colWidths[0] || 20;

            // Ubicación (truncada)
            pdf.setTextColor(...this.colors.text);
            const location = violation.location.length > 30 ? violation.location.substring(0, 27) + '...' : violation.location;
            pdf.text(location, xPos, yPosition + 5);
            xPos += colWidths[1] || 50;

            // Velocidad
            pdf.text(`${violation.speed} km/h`, xPos, yPosition + 5);
            xPos += colWidths[2] || 25;

            // Límite
            pdf.text(`${violation.speedLimit} km/h`, xPos, yPosition + 5);
            xPos += colWidths[3] || 25;

            // Exceso
            pdf.setTextColor(...textColor);
            pdf.text(`+${violation.excess.toFixed(2)} km/h`, xPos, yPosition + 5);

            yPosition += 7;
        });

        if (violations.length > topViolations.length) {
            yPosition += 3;
            pdf.setFontSize(8);
            pdf.setTextColor(...this.colors.textSecondary);
            pdf.text(`... y ${violations.length - topViolations.length} excesos adicionales no mostrados en este reporte`, margin, yPosition);
            yPosition += 5;
        }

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
        const topVehicles = vehicleStats.slice(0, 5);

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
                    moderado: 0,
                    leve: 0,
                    totalExcess: 0
                };
            }

            grouped[v.vehicleName].total++;
            if (v.violationType === 'grave') grouped[v.vehicleName].grave++;
            else if (v.violationType === 'moderado') grouped[v.vehicleName].moderado++;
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
        checkPageBreak: (height: number) => boolean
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
        pdf.text(`GRAVES: ${totalGrave}  |  MODERADOS: ${totalModerada}  |  LEVES: ${totalLeve}`, margin + 5, yPosition + 18);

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
            checkPageBreak(35);

            // Caja del punto negro con más altura para detalles
            const boxHeight = 32;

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
            const locText = spot.location && spot.location.length > 50 ? spot.location.substring(0, 47) + '...' : (spot.location || 'Ubicación no disponible');
            pdf.text(locText, margin + 22, yPosition + 8);
            pdf.setFont('helvetica', 'normal');

            // Coordenadas (nuevo)
            if (spot.coordinates && spot.coordinates.lat && spot.coordinates.lng) {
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
            const graveColor = spot.grave > 0 ? [220, 38, 38] : this.colors.textSecondary;
            const moderadaColor = spot.moderada > 0 ? [249, 115, 22] : this.colors.textSecondary;
            const leveColor = spot.leve > 0 ? [234, 179, 8] : this.colors.textSecondary;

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
                const compressedMapImage = await compressImage(mapData.image, {
                    maxWidth: 1920,
                    maxHeight: 1080,
                    quality: 0.85,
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
                pdf.setFontSize(8);
                pdf.setTextColor(...this.colors.textSecondary);
                pdf.text(
                    `Centro: [${mapData.center[0].toFixed(4)}, ${mapData.center[1].toFixed(4)}] | Zoom: ${mapData.zoom} | Puntos: ${mapData.points}`,
                    margin,
                    yPosition
                );
                yPosition += 5;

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
        checkPageBreak: (height: number) => boolean
    ): number {
        // Título de tabla
        pdf.setFontSize(12);
        pdf.setTextColor(...this.colors.text);
        pdf.text(table.title, margin, yPosition);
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
                table.rows.slice(0, Math.min(50, table.rows.length)).forEach(row => {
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
            checkPageBreak(rowHeight);

            const row = table.rows[r];
            if (!row) continue; // Saltar si la fila no existe

            const isHighlighted = table.highlightRows?.includes(r);

            // Fondo
            if (isHighlighted) {
                pdf.setFillColor(255, 251, 235); // Amarillo suave
            } else if (r % 2 === 0) {
                pdf.setFillColor(...this.colors.light);
            } else {
                pdf.setFillColor(255, 255, 255);
            }
            pdf.rect(margin, yPosition, contentWidth, rowHeight, 'F');

            pdf.setTextColor(...this.colors.text);
            xPos = margin + 2;

            // ✅ CORRECCIÓN MEJORADA: Calcular altura de fila dinámicamente según contenido
            const maxCellLines = row.map((cell, c) => {
                const cellText = String(cell ?? '');
                const cellWidth = colWidths[c] - 4;
                return pdf.splitTextToSize(cellText, cellWidth).length;
            });
            const maxLinesInRow = Math.max(...maxCellLines, 1);
            const dynamicRowHeight = maxLinesInRow > 1 ? rowHeight * maxLinesInRow : rowHeight;
            
            // Redibujar el rectángulo de fondo con la altura correcta
            if (isHighlighted) {
                pdf.setFillColor(255, 251, 235);
            } else if (r % 2 === 0) {
                pdf.setFillColor(...this.colors.light);
            } else {
                pdf.setFillColor(255, 255, 255);
            }
            pdf.rect(margin, yPosition, contentWidth, dynamicRowHeight, 'F');
            
            xPos = margin + 2;
            row.forEach((cell, c) => {
                const cellText = String(cell ?? '');
                const cellWidth = colWidths[c] - 4; // Margen de 2px a cada lado
                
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
                
                xPos += colWidths[c] || 30;
            });

            yPosition += dynamicRowHeight;
        }

        // Nota de más filas
        if (table.rows.length > maxRows) {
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
        pdf.setFontSize(12);
        pdf.setTextColor(...this.colors.text);
        pdf.text(chart.title, margin, yPosition);
        yPosition += 7;

        if (chart.subtitle) {
            pdf.setFontSize(9);
            pdf.setTextColor(...this.colors.textSecondary);
            pdf.text(chart.subtitle, margin, yPosition);
            yPosition += 5;
        }

        if (chart.image) {
            try {
                // ✅ MEJORADO: Comprimir imagen antes de añadir al PDF
                const compressedChartImage = await compressImage(chart.image, {
                    maxWidth: 1920,
                    maxHeight: 1080,
                    quality: 0.85,
                    format: 'jpeg'
                });

                // ✅ CORRECCIÓN: Verificar que la imagen sea válida antes de añadirla
                if (!compressedChartImage || compressedChartImage.length === 0) {
                    logger.warn('Imagen de gráfico vacía o inválida', { chartTitle: chart.title });
                    pdf.setFontSize(9);
                    pdf.setTextColor(...this.colors.textSecondary);
                    pdf.text('Gráfico no disponible', margin, yPosition);
                    yPosition += 10;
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
                            
                            pdf.addImage(
                                compressedChartImage,
                                'JPEG',
                                xOffset,
                                yOffset,
                                finalWidth,
                                finalHeight,
                                undefined,
                                'SLOW'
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
                        pdf.setFontSize(9);
                        pdf.setTextColor(...this.colors.textSecondary);
                        pdf.text('Error al cargar gráfico', margin, yPosition);
                        yPosition += 10;
                        resolve();
                    };
                });
            } catch (error) {
                logger.error('Error agregando gráfico al PDF', { error });
                pdf.setFontSize(9);
                pdf.setTextColor(...this.colors.textSecondary);
                pdf.text('Error al generar gráfico', margin, yPosition);
                yPosition += 10;
            }
        } else {
            // Si no hay imagen, mostrar mensaje
            pdf.setFontSize(9);
            pdf.setTextColor(...this.colors.textSecondary);
            pdf.text('Gráfico no disponible', margin, yPosition);
            yPosition += 10;
        }

        return yPosition;
    }

    private addFooterToAllPages(
        pdf: jsPDF,
        exportData: EnhancedTabExportData,
        pageWidth: number,
        pageHeight: number,
        margin: number
    ): void {
        const totalPages = pdf.internal.pages.length - 1;

        for (let i = 1; i <= totalPages; i++) {
            pdf.setPage(i);

            // Línea superior del footer
            pdf.setDrawColor(...this.colors.border);
            pdf.line(margin, pageHeight - 15, pageWidth - margin, pageHeight - 15);

            // Número de página
            pdf.setFontSize(8);
            pdf.setTextColor(...this.colors.textSecondary);
            pdf.text(
                `Página ${i} de ${totalPages}`,
                pageWidth / 2,
                pageHeight - 10,
                { align: 'center' }
            );

            // Marca de agua
            pdf.setTextColor(200, 200, 200);
            pdf.text(
                'Doback Soft V3',
                pageWidth - margin,
                pageHeight - 10,
                { align: 'right' }
            );

            // Usuario generador (si existe)
            if (exportData.generatedBy) {
                pdf.text(
                    `Generado por: ${exportData.generatedBy}`,
                    margin,
                    pageHeight - 10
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

            pdf.setFontSize(12);
            pdf.text(`ID: ${vehicleData.vehicleId}`, pageWidth / 2, yPosition + 32, { align: 'center' });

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
                        violation.violationType === 'moderado' ? this.colors.warning :
                            this.colors.text;
                    pdf.setTextColor(...textColor);

                    xPos = margin + 2;

                    const date = typeof violation.timestamp === 'string' && violation.timestamp.includes('/') 
                        ? violation.timestamp.split(',')[0]  // Extraer "20/11/2025" de "20/11/2025, 16:04"
                        : new Date(violation.timestamp).toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit' });
                    pdf.text(date, xPos, yPosition + 5);
                    xPos += colWidths[0] || 25;

                    pdf.setTextColor(...this.colors.text);
                    const location = violation.location.length > 25 ? violation.location.substring(0, 22) + '...' : violation.location;
                    pdf.text(location, xPos, yPosition + 5);
                    xPos += colWidths[1] || 55;

                    pdf.text(`${violation.speed}`, xPos, yPosition + 5);
                    xPos += colWidths[2] || 25;

                    pdf.text(`${violation.speedLimit}`, xPos, yPosition + 5);
                    xPos += colWidths[3] || 25;

                    pdf.setTextColor(...textColor);
                    pdf.text(`+${violation.excess.toFixed(2)}`, xPos, yPosition + 5);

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

            pdf.setFontSize(16);
            pdf.text(routeData.vehicleName, pageWidth / 2, yPosition + 25, { align: 'center' });

            pdf.setFontSize(11);
            if (routeData.dailyMode && routeData.totalSessions) {
                // ✅ Formatear fecha correctamente (extraer solo la fecha sin hora UTC)
                const dateStr = routeData.startTime ? new Date(routeData.startTime).toLocaleDateString('es-ES', {
                    day: '2-digit',
                    month: '2-digit',
                    year: 'numeric'
                }) : 'N/A';
                pdf.text(`Día: ${dateStr} · ${routeData.totalSessions} sesión(es)`, pageWidth / 2, yPosition + 32, { align: 'center' });
            } else {
                pdf.text(`Session ID: ${routeData.sessionId}`, pageWidth / 2, yPosition + 32, { align: 'center' });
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
            
            const statsItems = [
                { label: 'Duracion Total', value: routeData.duration },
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

            if (routeData.mapImage) {
                try {
                    // ✅ MEJORADO: Comprimir imagen antes de añadir al PDF
                    const compressedMapImage = await compressImage(routeData.mapImage, {
                        maxWidth: 1920,
                        maxHeight: 1080,
                        quality: 0.85,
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
                                
                                // Añadir imagen con calidad mejorada
                                pdf.addImage(compressedMapImage, 'JPEG', xOffset, yOffset, finalWidth, finalHeight, undefined, 'SLOW');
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

            // ANÁLISIS DE EVENTOS
            if (routeData.events && routeData.events.length > 0) {
                checkPageBreak(60);

                pdf.setFillColor(...this.colors.warning);
                pdf.rect(margin, yPosition, contentWidth, 7, 'F');
                pdf.setFontSize(14);
                pdf.setTextColor(255, 255, 255);
                pdf.text(`EVENTOS DEL RECORRIDO (${routeData.events.length})`, margin + 3, yPosition + 5);
                yPosition += 12;

                // Agrupar eventos por tipo y severidad
                const eventsByType: Record<string, number> = {};
                const eventsBySeverity: Record<string, number> = {};

                routeData.events.forEach(event => {
                    eventsByType[event.type] = (eventsByType[event.type] || 0) + 1;
                    eventsBySeverity[event.severity] = (eventsBySeverity[event.severity] || 0) + 1;
                });

                // Resumen de eventos
                pdf.setFillColor(...this.colors.light);
                pdf.roundedRect(margin, yPosition, contentWidth, 25, 2, 2, 'F');

                pdf.setFontSize(10);
                pdf.setTextColor(...this.colors.text);
                pdf.text('POR SEVERIDAD:', margin + 5, yPosition + 7);

                pdf.setFontSize(9);
                let xOffset = margin + 5;
                yPosition += 12;

                Object.entries(eventsBySeverity).forEach(([severity, count]) => {
                    const color = severity === 'grave' ? this.colors.danger :
                        severity === 'moderada' ? this.colors.warning :
                            this.colors.info;

                    pdf.setTextColor(...color);
                    pdf.text(`${severity.toUpperCase()}: ${count}`, xOffset, yPosition);
                    xOffset += 35;
                });

                yPosition += 10;
                pdf.setFontSize(10);
                pdf.setTextColor(...this.colors.text);
                pdf.text('POR TIPO:', margin + 5, yPosition);
                yPosition += 7;

                pdf.setFontSize(8);
                pdf.setTextColor(...this.colors.secondary);
                Object.entries(eventsByType).sort((a, b) => b[1] - a[1]).forEach(([type, count], index) => {
                    checkPageBreak(6);
                    pdf.text(`• ${type}: ${count} eventos`, margin + 7, yPosition);
                    yPosition += 6;
                });

                yPosition += 5;

                // Tabla de eventos (TODOS los eventos)
                checkPageBreak(40);
                const topEvents = routeData.events; // Mostrar TODOS los eventos

                pdf.setFillColor(...this.colors.primary);
                pdf.rect(margin, yPosition, contentWidth, 7, 'F');
                pdf.setFontSize(8);
                pdf.setTextColor(255, 255, 255);

                const colWidths = [22, 40, 72, 26]; // Aumentado ancho de Ubicación de 40 a 72
                const headers = ['Hora', 'Tipo', 'Ubicacion', 'Severidad'];

                let xPos = margin + 2;
                headers.forEach((header, i) => {
                    pdf.text(header, xPos, yPosition + 5);
                    xPos += colWidths[i] || 30;
                });

                yPosition += 7;

                pdf.setFontSize(7);
                topEvents.forEach((event, idx) => {
                    checkPageBreak(7);

                    if (idx % 2 === 0) {
                        pdf.setFillColor(...this.colors.light);
                        pdf.rect(margin, yPosition, contentWidth, 7, 'F');
                    }

                    const textColor = event.severity === 'grave' ? this.colors.danger :
                        event.severity === 'moderada' ? this.colors.warning :
                            this.colors.text;
                    pdf.setTextColor(...textColor);

                    xPos = margin + 2;

                    const time = new Date(event.timestamp).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
                    pdf.text(time, xPos, yPosition + 5);
                    xPos += colWidths[0] || 22;

                    pdf.setTextColor(...this.colors.text);
                    const type = event.type.length > 18 ? event.type.substring(0, 16) + '...' : event.type;
                    pdf.text(type, xPos, yPosition + 5);
                    xPos += colWidths[1] || 40;

                    // Usar ubicación geocodificada si está disponible, sino coordenadas
                    const location = event.location || `${event.lat.toFixed(4)}, ${event.lng.toFixed(4)}`;
                    const locationText = location.length > 45 ? location.substring(0, 43) + '...' : location;
                    pdf.text(locationText, xPos, yPosition + 5);
                    xPos += colWidths[2] || 72;

                    pdf.setTextColor(...textColor);
                    pdf.text(event.severity.toUpperCase(), xPos, yPosition + 5);

                    yPosition += 7;
                });

                // Ya no necesitamos este mensaje porque mostramos todos los eventos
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
                    const startTime = new Date(session.startTime).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
                    pdf.text(startTime, xPos, yPosition + 5);
                    xPos += colWidths[1] || 25;

                    // Hora fin
                    const endTime = new Date(session.endTime).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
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
}

export const enhancedPDFExportService = new EnhancedPDFExportService();

