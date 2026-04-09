import * as fs from 'fs';
import { Prisma } from '@prisma/client';
import * as path from 'path';
import PDFDocument from 'pdfkit';
import { prisma } from '../lib/prisma';
import { logger } from '../utils/logger';
import { OrganizationService } from './OrganizationService';
// ✅ CORRECCIÓN P0: Importar utilidades para generar gráficas y mapas reales
import { fetchStaticMap } from '../utils/report/staticMap';
// ✅ CORRECCIÓN P1: Importar formateadores de fechas
import { formatDate, formatDateTime, formatDateTimeForCover, secondsToHmsDisplay } from '../utils/dateFormatters';
// ✅ CORRECCIÓN P1: Importar límites unificados para PDFs
import { PDF_EVENT_LIMITS, PDF_OPERATIONAL_KEY_LIMITS } from '../utils/pdfLimits';
// ✅ CORRECCIÓN P1: Importar cache para gráficas y mapas
import { chartMapCache } from '../utils/cache/chartMapCache';
// ✅ CORRECCIÓN P2: Importar branding y estilos
import { haversineDistance as geoHaversineDistance } from '../utils/geo';
import { PDF_BRANDING, applyCoverBranding, applyFooter, applyPageHeader, applyTableStyle, applyVehicleFichaHeader, drawSectionBlockStart, drawSectionContentBox, drawTableRowWithBorders } from '../utils/pdfBranding';
import fetch from 'node-fetch';
import { generateEventComment } from './ReportCommentService';

interface EventRecord {
    timestamp?: Date | string | number;
    last_occurrence?: Date | string | number;
    type?: string;
    severity?: string;
    lat?: number;
    lng?: number;
    speed?: number;
    roadType?: string;
    violationType?: string;
    [key: string]: unknown;
}

interface OperationalKeyTipo {
    cantidad: number;
    duracion_total: number;
    duracion_promedio: number;
}

interface OperationalKeyClave {
    inicio: string | Date;
    tipo: number;
    tipoNombre?: string;
    duracion?: number;
    geocerca?: string;
}

interface OperationalKeysData {
    total: number;
    porTipo?: Record<string, OperationalKeyTipo>;
    claves_recientes?: OperationalKeyClave[];
}

interface DataQualityData {
    indice_promedio: number;
    calificacion: string;
    estrellas: string;
    total_muestras: number;
    [key: string]: unknown;
}

export interface PDFExportConfig {
    type: string;
    includeCharts?: boolean;
    includeMaps?: boolean;
    includeEvents?: boolean;
    includeKPIs?: boolean;
    includeRecommendations?: boolean;
    filters?: Record<string, unknown>;
    organizationId?: string;
    kpis?: {
        operationalKeys?: OperationalKeysData;
        quality?: DataQualityData;
    };
}

export interface SpeedAnalysisConfig {
    events: EventRecord[];
    includeCharts?: boolean;
    includeMaps?: boolean;
    includeRecommendations?: boolean;
    filters?: Record<string, unknown>;
    organizationId?: string;
}

export interface EventsConfig {
    events: EventRecord[];
    includeMaps?: boolean;
    includeCharts?: boolean;
    /** Incluir comentarios didácticos (6 secciones) por evento de estabilidad. Basado en GENERADOR INFORMES. */
    includeDidacticComments?: boolean;
    filters?: Record<string, unknown>;
    organizationId?: string;
}

export interface KPIsConfig {
    includeCharts?: boolean;
    includeRecommendations?: boolean;
    dateRange?: {
        start: string;
        end: string;
    };
    filters?: Record<string, unknown>;
    organizationId?: string;
}

export interface OrgVehiclesIncidentsPDFConfig {
    report: {
        from: string;
        to: string;
        vehicles: Array<{
            vehicleId: string;
            vehicleName: string;
            stability: Record<string, number>;
            speeding: Array<{ roadType: string; eventType: string; durationSeconds: number }>;
        }>;
    };
    organizationName?: string;
}

export interface OrgVehiclesFichaPDFConfig {
    from: string;
    to: string;
    vehicles: import('./VehicleReportFichaService').VehicleFichaData[];
    organizationName?: string;
    /** Filtro de severidad aplicado a eventos de estabilidad */
    severityFilter?: 'all' | 'moderada_grave' | 'grave';
    /** Incluir tabla de detalle individual de eventos de estabilidad */
    includeStabilityDetails?: boolean;
    /** Incluir tabla de detalle individual de violaciones de velocidad */
    includeSpeedDetails?: boolean;
}

// ✅ CORRECCIÓN P0: Funciones auxiliares para generar gráficas reales
/**
 * Genera gráfica de distribución por severidad usando QuickChart
 */
async function generateSeverityDistributionChart(stats: { grave: number; moderada: number; leve: number }): Promise<Buffer | null> {
    try {
        const chartConfig = {
            type: 'doughnut',
            data: {
                labels: ['Graves', 'Moderadas', 'Leves'], // ✅ CONSISTENCIA: Nomenclatura estándar
                datasets: [{
                    data: [stats.grave, stats.moderada, stats.leve],
                    backgroundColor: ['rgba(220, 38, 38, 0.8)', 'rgba(251, 146, 60, 0.8)', 'rgba(234, 179, 8, 0.8)'],
                    borderColor: ['rgb(220, 38, 38)', 'rgb(251, 146, 60)', 'rgb(234, 179, 8)'],
                    borderWidth: 2
                }]
            },
            options: {
                plugins: {
                    legend: { position: 'bottom' },
                    title: { display: true, text: 'Distribución por Severidad' }
                }
            }
        };

        // ✅ CORRECCIÓN P1: Verificar cache primero
        const cached = chartMapCache.getChart(chartConfig);
        if (cached) {
            logger.debug('Gráfica de severidad servida desde cache');
            return cached;
        }

        const res = await fetch('https://quickchart.io/chart', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                width: 600,
                height: 400,
                format: 'png',
                version: '3',
                backgroundColor: 'white', // ✅ CORRECCIÓN: Fondo blanco para evitar gráficas negras
                chart: chartConfig
            })
        });

        if (!res.ok) {
            logger.warn('Error generando gráfica de severidad', { status: res.status });
            return null;
        }

        const buffer = Buffer.from(await res.arrayBuffer());

        // ✅ CORRECCIÓN P1: Guardar en cache
        chartMapCache.setChart(chartConfig, buffer);

        return buffer;
    } catch (error) {
        logger.error('Error generando gráfica de severidad', error);
        return null;
    }
}

/**
 * Genera gráfica de evolución temporal de eventos
 */
async function generateTemporalEvolutionChart(events: EventRecord[]): Promise<Buffer | null> {
    try {
        // Agrupar eventos por día
        const grouped: Record<string, number> = {};
        events.forEach(event => {
            const date = new Date(event.timestamp || event.last_occurrence || Date.now()).toISOString().slice(0, 10);
            grouped[date] = (grouped[date] || 0) + 1;
        });

        const labels = Object.keys(grouped).sort();
        const data = labels.map(k => grouped[k]);

        if (labels.length === 0) {
            return null;
        }

        const chartConfig = {
            type: 'line',
            data: {
                labels: labels.map(d => formatDate(new Date(d)).split('/').slice(0, 2).join('/')), // ✅ CORRECCIÓN P1: Usar formateador estándar
                datasets: [{
                    label: 'Eventos por día',
                    data: data,
                    borderColor: 'rgba(59, 130, 246, 0.8)',
                    backgroundColor: 'rgba(59, 130, 246, 0.2)',
                    fill: true,
                    tension: 0.4
                }]
            },
            options: {
                plugins: {
                    legend: {
                        display: true,
                        position: 'bottom',
                        labels: { color: '#000000' } // ✅ CORRECCIÓN: Texto negro en leyenda
                    },
                    title: {
                        display: true,
                        text: 'Evolución Temporal de Eventos',
                        color: '#000000' // ✅ CORRECCIÓN: Texto negro en título
                    }
                },
                scales: {
                    y: {
                        beginAtZero: true,
                        ticks: { color: '#000000' }, // ✅ CORRECCIÓN: Texto negro en ejes
                        grid: { color: '#e0e0e0' }
                    },
                    x: {
                        ticks: { color: '#000000' }, // ✅ CORRECCIÓN: Texto negro en ejes
                        grid: { color: '#e0e0e0' }
                    }
                }
            }
        };

        // ✅ CORRECCIÓN P1: Verificar cache primero
        const cached = chartMapCache.getChart(chartConfig);
        if (cached) {
            logger.debug('Gráfica temporal servida desde cache');
            return cached;
        }

        const res = await fetch('https://quickchart.io/chart', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                width: 800,
                height: 400,
                format: 'png',
                version: '3',
                backgroundColor: 'white', // ✅ CORRECCIÓN: Fondo blanco para evitar gráficas negras
                chart: chartConfig
            })
        });

        if (!res.ok) {
            logger.warn('Error generando gráfica temporal', { status: res.status });
            return null;
        }

        const buffer = Buffer.from(await res.arrayBuffer());

        // ✅ CORRECCIÓN P1: Guardar en cache
        chartMapCache.setChart(chartConfig, buffer);

        return buffer;
    } catch (error) {
        logger.error('Error generando gráfica temporal', error);
        return null;
    }
}

/**
 * Genera gráfica de distribución de velocidad por tipo de vía
 */
async function generateSpeedByRoadTypeChart(events: EventRecord[]): Promise<Buffer | null> {
    try {
        const roadTypes: Record<string, number> = {};
        events.forEach(event => {
            const roadType = event.roadType || 'DESCONOCIDO';
            roadTypes[roadType] = (roadTypes[roadType] || 0) + 1;
        });

        const labels = Object.keys(roadTypes);
        const data = labels.map(k => roadTypes[k]);

        if (labels.length === 0) {
            return null;
        }

        const chartConfig = {
            type: 'bar',
            data: {
                labels: labels.map(l => l.replace(/_/g, ' ').substring(0, 20)),
                datasets: [{
                    label: 'Eventos por tipo de vía',
                    data: data,
                    backgroundColor: 'rgba(59, 130, 246, 0.6)',
                    borderColor: 'rgba(59, 130, 246, 1)',
                    borderWidth: 1
                }]
            },
            options: {
                plugins: {
                    legend: { display: false },
                    title: {
                        display: true,
                        text: 'Distribución por Tipo de Vía',
                        color: '#000000' // ✅ CORRECCIÓN: Texto negro en título
                    }
                },
                scales: {
                    y: {
                        beginAtZero: true,
                        ticks: { color: '#000000' }, // ✅ CORRECCIÓN: Texto negro en ejes
                        grid: { color: '#e0e0e0' }
                    },
                    x: {
                        ticks: { color: '#000000' }, // ✅ CORRECCIÓN: Texto negro en ejes
                        grid: { color: '#e0e0e0' }
                    }
                }
            }
        };

        const res = await fetch('https://quickchart.io/chart', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                width: 800,
                height: 400,
                format: 'png',
                version: '3',
                backgroundColor: 'white', // ✅ CORRECCIÓN: Fondo blanco para evitar gráficas negras
                chart: chartConfig
            })
        });

        if (!res.ok) {
            logger.warn('Error generando gráfica de tipo de vía', { status: res.status });
            return null;
        }

        return Buffer.from(await res.arrayBuffer());
    } catch (error) {
        logger.error('Error generando gráfica de tipo de vía', error);
        return null;
    }
}

/**
 * Genera mapa estático con marcadores de eventos
 */
async function generateEventsMap(events: EventRecord[]): Promise<Buffer | null> {
    try {
        // Filtrar eventos con coordenadas válidas
        const validEvents = events.filter(e =>
            e.lat && e.lng &&
            !isNaN(Number(e.lat)) && !isNaN(Number(e.lng)) &&
            e.lat >= -90 && e.lat <= 90 &&
            e.lng >= -180 && e.lng <= 180
        );

        if (validEvents.length === 0) {
            return null;
        }

        // Calcular centro promedio
        const avgLat = validEvents.reduce((sum, e) => sum + Number(e.lat), 0) / validEvents.length;
        const avgLng = validEvents.reduce((sum, e) => sum + Number(e.lng), 0) / validEvents.length;

        // ✅ CORRECCIÓN P1: Verificar cache primero
        const cached = chartMapCache.getMap(avgLat, avgLng, 13, 800, 400);
        if (cached) {
            logger.debug('Mapa de eventos servido desde cache');
            return cached;
        }

        // Generar mapa estático centrado en el promedio
        const buffer = await fetchStaticMap(avgLat, avgLng, 13, 800, 400);

        // ✅ CORRECCIÓN P1: Guardar en cache
        if (buffer) {
            chartMapCache.setMap(avgLat, avgLng, 13, 800, 400, buffer);
        }

        return buffer;
    } catch (error) {
        logger.error('Error generando mapa de eventos', error);
        return null;
    }
}

export class PDFExportService {
    private static readonly REPORTS_DIR = process.env.REPORTS_DIR || path.resolve('./reports');

    /**
     * Genera PDF del dashboard ejecutivo
     */
    static async generateDashboardPDF(config: PDFExportConfig): Promise<Buffer> {
        try {
            logger.info('Generando PDF del dashboard', { config });

            // ✅ VALIDACIÓN: Verificar que hay datos para generar PDF
            if (!config.organizationId) {
                throw new Error('OrganizationId es requerido para generar PDF del dashboard');
            }

            // Crear directorio de reportes si no existe
            await this.ensureReportsDirectory();

            const doc = new PDFDocument({
                size: 'A4',
                margin: 50,
                info: {
                    Title: 'Dashboard Ejecutivo - DobackSoft',
                    Author: 'Sistema de Gestión de Flotas',
                    Subject: 'Análisis Ejecutivo de KPIs y Métricas',
                    CreationDate: new Date()
                }
            });

            const buffers: Buffer[] = [];
            doc.on('data', buffers.push.bind(buffers));
            doc.on('end', () => {
                logger.info('PDF del dashboard generado exitosamente');
            });

            // Obtener nombre de la organización si hay organizationId
            let organizationName = 'N/A';
            if (config.organizationId) {
                try {
                    const orgService = new OrganizationService();
                    const organization = await orgService.getOrganizationById(config.organizationId);
                    organizationName = organization?.name || config.organizationId || 'N/A';
                } catch (error) {
                    logger.warn('Error obteniendo nombre de organización para PDF', { error, organizationId: config.organizationId });
                    organizationName = config.organizationId; // Fallback al ID si falla
                }
            }

            // Construir contenido del PDF
            this.buildDashboardCover(doc, { ...config, organizationName });
            await this.buildDashboardKPIs(doc, config);

            if (config.includeCharts) {
                await this.buildDashboardCharts(doc, config);
            }

            if (config.includeEvents) {
                await this.buildDashboardEvents(doc, config);
            }

            // ✅ NUEVO: Sección de claves operacionales
            if (config.kpis?.operationalKeys && config.kpis.operationalKeys.total > 0) {
                this.buildOperationalKeys(doc, config.kpis.operationalKeys);
            }

            // ✅ NUEVO: Sección de calidad de datos
            if (config.kpis?.quality) {
                this.buildDataQuality(doc, config.kpis.quality);
            }

            if (config.includeRecommendations) {
                this.buildDashboardRecommendations(doc, config);
            }

            doc.end();

            return Buffer.concat(buffers);
        } catch (error) {
            logger.error('Error generando PDF del dashboard', { error, config });
            throw error;
        }
    }

    /**
     * Genera PDF del análisis de velocidad
     */
    static async generateSpeedAnalysisPDF(config: SpeedAnalysisConfig): Promise<Buffer> {
        try {
            logger.info('Generando PDF del análisis de velocidad', { eventsCount: config.events.length });

            // ✅ VALIDACIÓN: Verificar que hay eventos para generar PDF
            if (!config.events || config.events.length === 0) {
                throw new Error('No hay eventos de velocidad disponibles para generar el PDF. Por favor, seleccione un período con datos.');
            }

            await this.ensureReportsDirectory();

            const doc = new PDFDocument({
                size: 'A4',
                margin: 50,
                info: {
                    Title: 'Análisis de Velocidad - DobackSoft',
                    Author: 'Sistema de Gestión de Flotas',
                    Subject: 'Análisis de Eventos de Velocidad',
                    CreationDate: new Date()
                }
            });

            const buffers: Buffer[] = [];
            doc.on('data', buffers.push.bind(buffers));

            // Construir contenido del PDF
            this.buildSpeedAnalysisCover(doc, config);
            await this.buildSpeedAnalysisSummary(doc, config);

            if (config.includeCharts) {
                await this.buildSpeedAnalysisCharts(doc, config);
            }

            if (config.includeMaps) {
                await this.buildSpeedAnalysisMaps(doc, config);
            }

            if (config.includeRecommendations) {
                this.buildSpeedAnalysisRecommendations(doc, config);
            }

            doc.end();

            return Buffer.concat(buffers);
        } catch (error) {
            logger.error('Error generando PDF del análisis de velocidad', { error, config });
            throw error;
        }
    }

    /**
     * Genera PDF de eventos
     */
    static async generateEventsPDF(config: EventsConfig): Promise<Buffer> {
        const effectiveConfig: EventsConfig = {
            ...config,
            includeDidacticComments: config.includeDidacticComments !== false
        };
        try {
            logger.info('Generando PDF de eventos', { eventsCount: config.events.length });

            // ✅ VALIDACIÓN: Verificar que hay eventos para generar PDF
            if (!config.events || config.events.length === 0) {
                throw new Error('No hay eventos disponibles para generar el PDF. Por favor, seleccione un período con datos.');
            }

            await this.ensureReportsDirectory();

            const doc = new PDFDocument({
                size: 'A4',
                margin: 50,
                info: {
                    Title: 'Reporte de Eventos - DobackSoft',
                    Author: 'Sistema de Gestión de Flotas',
                    Subject: 'Análisis de Eventos de Conducción',
                    CreationDate: new Date()
                }
            });

            const buffers: Buffer[] = [];
            doc.on('data', buffers.push.bind(buffers));

            // Construir contenido del PDF
            this.buildEventsCover(doc, effectiveConfig);
            this.buildEventsSummary(doc, effectiveConfig);
            this.buildEventsTable(doc, effectiveConfig);

            if (effectiveConfig.includeMaps) {
                await this.buildEventsMaps(doc, effectiveConfig);
            }

            if (effectiveConfig.includeCharts) {
                await this.buildEventsCharts(doc, effectiveConfig);
            }

            doc.end();

            return Buffer.concat(buffers);
        } catch (error) {
            logger.error('Error generando PDF de eventos', { error, config });
            throw error;
        }
    }

    /**
     * Genera PDF de KPIs avanzados
     */
    static async generateKPIsPDF(config: KPIsConfig): Promise<Buffer> {
        try {
            logger.info('Generando PDF de KPIs avanzados', { config });

            // ✅ VALIDACIÓN: Verificar que hay organización para generar PDF
            if (!config.organizationId) {
                throw new Error('OrganizationId es requerido para generar PDF de KPIs');
            }

            await this.ensureReportsDirectory();

            const doc = new PDFDocument({
                size: 'A4',
                margin: 50,
                info: {
                    Title: 'KPIs Avanzados - DobackSoft',
                    Author: 'Sistema de Gestión de Flotas',
                    Subject: 'Análisis de Indicadores Clave de Rendimiento',
                    CreationDate: new Date()
                }
            });

            const buffers: Buffer[] = [];
            doc.on('data', buffers.push.bind(buffers));

            // Construir contenido del PDF
            this.buildKPIsCover(doc, config);
            await this.buildKPIsSummary(doc, config);

            if (config.includeCharts) {
                await this.buildKPIsCharts(doc, config);
            }

            if (config.includeRecommendations) {
                this.buildKPIsRecommendations(doc, config);
            }

            doc.end();

            return Buffer.concat(buffers);
        } catch (error) {
            logger.error('Error generando PDF de KPIs', { error, config });
            throw error;
        }
    }

    /**
     * Genera PDF del reporte organizacional: vehículos e incidencias (estabilidad + velocidad)
     */
    static async generateOrgVehiclesIncidentsPDF(config: OrgVehiclesIncidentsPDFConfig): Promise<Buffer> {
        try {
            const { report } = config;
            logger.info('Generando PDF reporte organizacional vehículos e incidencias', { vehicleCount: report.vehicles.length });

            await this.ensureReportsDirectory();

            const doc = new PDFDocument({
                size: 'A4',
                margin: 50,
                info: {
                    Title: 'Reporte organizacional: vehículos e incidencias - DobackSoft',
                    Author: 'Sistema de Gestión de Flotas',
                    Subject: 'Vehículos con incidencias de estabilidad y velocidad',
                    CreationDate: new Date()
                }
            });

            const buffers: Buffer[] = [];
            doc.on('data', (chunk: Buffer) => buffers.push(chunk));

            this.buildOrgIncidentsCover(doc, config);
            const pageHeight = 842;
            const marginBottom = 80;
            for (const vehicle of report.vehicles) {
                if (doc.y > pageHeight - marginBottom) doc.addPage();
                this.buildOrgIncidentsVehicleSection(doc, vehicle);
            }

            return await new Promise<Buffer>((resolve, reject) => {
                doc.on('end', () => resolve(Buffer.concat(buffers)));
                doc.on('error', reject);
                doc.end();
            });
        } catch (error) {
            logger.error('Error generando PDF reporte org vehículos e incidencias', { error, config });
            throw error;
        }
    }

    private static buildOrgIncidentsCover(doc: PDFKit.PDFDocument, config: OrgVehiclesIncidentsPDFConfig): void {
        doc.fontSize(24).text('Reporte organizacional: vehículos e incidencias', { align: 'center' });
        doc.moveDown();
        doc.fontSize(16).text('Sistema de Gestión de Flotas DobackSoft', { align: 'center' });
        doc.moveDown();
        doc.fontSize(12).text(`Rango: ${config.report.from} → ${config.report.to}`, { align: 'center' });
        doc.moveDown();
        doc.fontSize(12).text(`Generado el: ${formatDateTimeForCover(new Date())}`, { align: 'center' });
        doc.moveDown();
        if (config.organizationName) {
            doc.fontSize(12).text(`Organización: ${config.organizationName}`, { align: 'center' });
            doc.moveDown();
        }
        doc.fontSize(12).text(`Total vehículos: ${config.report.vehicles.length}`, { align: 'center' });
        doc.moveDown(2);
    }

    private static buildOrgIncidentsVehicleSection(
        doc: PDFKit.PDFDocument,
        vehicle: { vehicleId: string; vehicleName: string; stability: Record<string, number>; speeding: Array<{ roadType: string; eventType: string; durationSeconds: number }> }
    ): void {
        const { fontSizes } = PDF_BRANDING;
        const safeStr = (v: unknown): string => (v != null && typeof v === 'string' ? v : String(v ?? ''));

        const name = safeStr(vehicle?.vehicleName ?? '').trim() || 'Sin nombre';
        const id = safeStr(vehicle?.vehicleId ?? '').trim() || '—';
        doc.fontSize(fontSizes.subtitle).text(`${name} (${id})`, { underline: true });
        doc.moveDown(0.5);

        doc.fontSize(fontSizes.body).text('Estabilidad (conteo por tipo de evento)', { continued: false });
        doc.moveDown(0.3);
        const stability = vehicle?.stability && typeof vehicle.stability === 'object' ? vehicle.stability : {};
        const stabilityEntries = Object.entries(stability);
        if (stabilityEntries.length === 0) {
            doc.fontSize(fontSizes.small).fillColor('gray').text('Sin incidencias');
            doc.fillColor('black');
        } else {
            stabilityEntries.forEach(([type, count]) => {
                doc.fontSize(fontSizes.small).text(`  • ${safeStr(type)}: ${Number(count) || 0}`);
            });
        }
        doc.moveDown(0.8);

        doc.fontSize(fontSizes.body).text('Velocidad (duración acumulada por tipo de vía y exceso)', { continued: false });
        doc.moveDown(0.3);
        const speeding = Array.isArray(vehicle?.speeding) ? vehicle.speeding : [];
        if (speeding.length === 0) {
            doc.fontSize(fontSizes.small).fillColor('gray').text('Sin excesos');
            doc.fillColor('black');
        } else {
            speeding.forEach((s) => {
                const road = safeStr(s?.roadType);
                const ev = safeStr(s?.eventType);
                const dur = Number(s?.durationSeconds) || 0;
                doc.fontSize(fontSizes.small).text(`  • ${road} | ${ev}: ${dur} s`);
            });
        }
        doc.moveDown(1.5);
    }

    /**
     * Genera PDF profesional de fichas por vehículo (una página por vehículo).
     */
    static async generateOrgVehiclesFichaPDF(config: OrgVehiclesFichaPDFConfig): Promise<Buffer> {
        try {
            const { vehicles } = config;
            logger.info('Generando PDF fichas por vehículo', { vehicleCount: vehicles.length });

            await this.ensureReportsDirectory();

            const doc = new PDFDocument({
                size: 'A4',
                margin: 50,
                autoFirstPage: false,
                bufferPages: true,
                info: {
                    Title: 'Reporte por vehículo - DobackSoft',
                    Author: 'Sistema de Gestión de Flotas',
                    Subject: 'Fichas individuales por vehículo',
                    CreationDate: new Date()
                }
            });

            const buffers: Buffer[] = [];
            doc.on('data', (chunk: Buffer) => buffers.push(chunk));

            const periodFrom = formatDate(config.from);
            const periodTo = formatDate(config.to);
            const periodStr = `${periodFrom} – ${periodTo}`;

            const summary = this.computeOrgSummary(vehicles);
            const totalPages = 1 + vehicles.length;

            doc.addPage();
            this.buildOrgFichaCover(doc, config, periodStr, summary, totalPages);

            for (let i = 0; i < vehicles.length; i++) {
                doc.addPage();
                this.buildVehicleFichaPage(doc, vehicles[i], config, i + 2, totalPages);
            }

            const range = doc.bufferedPageRange();
            const pageCount = range.count;
            for (let i = 0; i < pageCount; i++) {
                doc.switchToPage(range.start + i);
                applyPageHeader(doc, i + 1, pageCount);
                applyFooter(doc, i + 1, pageCount);
            }

            return await new Promise<Buffer>((resolve, reject) => {
                doc.on('end', () => resolve(Buffer.concat(buffers)));
                doc.on('error', reject);
                doc.end();
            });
        } catch (error) {
            logger.error('Error generando PDF fichas por vehículo', { error, config });
            throw error;
        }
    }

    private static computeOrgSummary(vehicles: import('./VehicleReportFichaService').VehicleFichaData[]): {
        drivingTotalSeconds: number;
        stabilityLeves: number;
        stabilityModeradas: number;
        stabilityGraves: number;
        speedLeveSeconds: number;
        speedModeradoSeconds: number;
        speedGraveSeconds: number;
    } {
        let drivingTotalSeconds = 0;
        let stabilityLeves = 0;
        let stabilityModeradas = 0;
        let stabilityGraves = 0;
        let speedLeveSeconds = 0;
        let speedModeradoSeconds = 0;
        let speedGraveSeconds = 0;
        for (const v of vehicles) {
            drivingTotalSeconds += v.drivingTimeSeconds ?? 0;
            stabilityLeves += v.stability?.leves ?? 0;
            stabilityModeradas += v.stability?.moderadas ?? 0;
            stabilityGraves += v.stability?.graves ?? 0;
            // Velocidad: priorizar top-level; si 0 pero hay speedByRoadType, sumar desde ahí (evita resumen a 0 cuando individual sí tiene datos)
            let leve = Number(v.speedLeveSeconds) || 0;
            let moderado = Number(v.speedModeradoSeconds) || 0;
            let grave = Number(v.speedGraveSeconds) || 0;
            if (leve === 0 && moderado === 0 && grave === 0 && Array.isArray(v.speedByRoadType) && v.speedByRoadType.length > 0) {
                for (const row of v.speedByRoadType) {
                    leve += Number(row.leveSeconds) || 0;
                    moderado += Number(row.moderadoSeconds) || 0;
                    grave += Number(row.graveSeconds) || 0;
                }
            }
            speedLeveSeconds += leve;
            speedModeradoSeconds += moderado;
            speedGraveSeconds += grave;
        }
        if (speedLeveSeconds === 0 && speedModeradoSeconds === 0 && speedGraveSeconds === 0 && vehicles.length > 0) {
            const sample = vehicles[0];
            logger.info('computeOrgSummary: resumen velocidad=0', {
                vehicleCount: vehicles.length,
                sampleVehicle: sample.vehicleName,
                sampleSpeedLeve: sample.speedLeveSeconds,
                sampleSpeedModerado: sample.speedModeradoSeconds,
                sampleSpeedGrave: sample.speedGraveSeconds,
                sampleSpeedByRoadTypeLen: sample.speedByRoadType?.length ?? 0,
            });
        }
        return {
            drivingTotalSeconds,
            stabilityLeves,
            stabilityModeradas,
            stabilityGraves,
            speedLeveSeconds,
            speedModeradoSeconds,
            speedGraveSeconds,
        };
    }

    private static buildOrgFichaCover(
        doc: PDFKit.PDFDocument,
        config: OrgVehiclesFichaPDFConfig,
        periodStr: string,
        summary: ReturnType<typeof PDFExportService.computeOrgSummary>,
        totalPages: number
    ): void {
        const { fontSizes, margins } = PDF_BRANDING;
        const m = margins.page;
        const w = 595 - m * 2;
        const headerHeight = 22;

        applyCoverBranding(doc, 'Reporte organización', periodStr, headerHeight);
        let y = headerHeight + 120;

        // Resumen de la organización
        doc.fontSize(14).fillColor('#0f172a').font('Helvetica-Bold').text('Resumen de la organización', m, y);
        y += 22;

        const cols = ['Concepto', 'Valor'];
        applyTableStyle(doc, cols, y, 595);
        y += 20;

        const rows: [string, string][] = [
            ['Tiempo total conducción', secondsToHmsDisplay(summary.drivingTotalSeconds)],
            ['Estabilidad LEVES', String(summary.stabilityLeves)],
            ['Estabilidad MODERADAS', String(summary.stabilityModeradas)],
            ['Estabilidad GRAVES', String(summary.stabilityGraves)],
            ['Velocidad LEVE', secondsToHmsDisplay(summary.speedLeveSeconds)],
            ['Velocidad MODERADO', secondsToHmsDisplay(summary.speedModeradoSeconds)],
            ['Velocidad GRAVE', secondsToHmsDisplay(summary.speedGraveSeconds)],
        ];
        const cw = w / 2;
        rows.forEach((row, idx) => {
            y = drawTableRowWithBorders(doc, row, y, [cw, cw], idx, {}, 595);
        });
        y += 16;

        doc.fontSize(10).fillColor('#64748b').font('Helvetica');
        doc.text(`Vehículos incluidos: ${config.vehicles.length}`, m, y, { width: w, height: 14 });
        y += 12;
        if (config.organizationName) {
            doc.text(`Organización: ${config.organizationName}`, m, y, { width: w, height: 14 });
            y += 12;
        }
        if (config.severityFilter && config.severityFilter !== 'all') {
            const filterLabel =
                config.severityFilter === 'grave' ? 'Solo grave' : 'Moderada y grave';
            doc.text(`Filtro estabilidad: ${filterLabel}`, m, y, { width: w, height: 14 });
            y += 12;
        }
        y += 12;

        // Metodología y definiciones (leyenda completa)
        const pageBreakY = 800;
        if (y > pageBreakY - 50) {
            doc.addPage();
            y = margins.page + 20;
        }
        doc.fontSize(12).fillColor('#0f172a').font('Helvetica-Bold').text('Metodología y definiciones', m, y);
        y += 18;

        const t1 = 'Límites aplicados (normativa DGT): Autopista/Autovía: 90 km/h | Carretera convencional: 80 km/h | Urbana 2 carriles: 50 km/h | Urbana 1 carril: 30 km/h | Plataforma única: 20 km/h | No pavimentada: 30 km/h';
        const t2 = 'Severidad del exceso (clasificación DGT): LEVE: 0-10 km/h por encima del límite | MODERADO: 10-20 km/h | GRAVE: más de 20 km/h';
        const t3 = 'Cálculo de la duración: Se suma solo el tiempo entre puntos GPS consecutivos que superaron el límite. No se interpola ni extrapola. Cada segundo es trazable a mediciones reales.';
        const t4 = 'Índice de Estabilidad (SI): Relación entre fuerzas que determinan el riesgo de vuelco. Calculado a partir de aceleraciones (ax, ay, az), ángulos (roll, pitch) y datos del firmware Doback.';
        const t5 = 'Severidad por rango de SI: LEVE: 0.35 a 0.50 (50-65% estabilidad) | MODERADA: 0.20 a 0.35 (65-80%) | GRAVE: menor de 0.20 (80% o más riesgo de vuelco)';
        const t6 = 'Tiempo total de conducción: suma de las duraciones de las sesiones en el rango seleccionado. Cada sesión se recorta al intervalo solicitado (desde/hasta).';
        const t7 = 'Clave 1: Parque | Clave 2: Emergencia en movimiento (rotativo ON) | Clave 3: Emergencia parado | Clave 5: Fuera de parque sin rotativo. Calculadas desde segmentos operacionales (datos CAN/GPS). Los datos provienen de mediciones GPS y sensores de estabilidad.';

        doc.fontSize(10).fillColor('#ef4444').font('Helvetica-Bold').text('Velocidad (tiempo incumpliendo límite)', m, y);
        y += 14;
        doc.fontSize(fontSizes.small).fillColor('#0f172a').font('Helvetica');
        doc.text(t1, m, y, { width: w });
        y += doc.heightOfString(t1, { width: w }) + 4;
        doc.text(t2, m, y, { width: w });
        y += doc.heightOfString(t2, { width: w }) + 4;
        doc.text(t3, m, y, { width: w });
        y += doc.heightOfString(t3, { width: w }) + 12;

        if (y > pageBreakY) {
            doc.addPage();
            y = margins.page + 20;
        }
        doc.fontSize(10).fillColor('#f97316').font('Helvetica-Bold').text('Estabilidad', m, y);
        y += 14;
        doc.fontSize(fontSizes.small).fillColor('#0f172a').font('Helvetica');
        doc.text(t4, m, y, { width: w });
        y += doc.heightOfString(t4, { width: w }) + 4;
        doc.text(t5, m, y, { width: w });
        y += doc.heightOfString(t5, { width: w }) + 12;

        doc.fontSize(10).fillColor('#3b82f6').font('Helvetica-Bold').text('Conducción', m, y);
        y += 14;
        doc.fontSize(fontSizes.small).fillColor('#0f172a').font('Helvetica');
        doc.text(t6, m, y, { width: w });
        y += doc.heightOfString(t6, { width: w }) + 12;

        doc.fontSize(10).fillColor('#22c55e').font('Helvetica-Bold').text('Claves operativas', m, y);
        y += 14;
        doc.fontSize(fontSizes.small).fillColor('#0f172a').font('Helvetica');
        doc.text(t7, m, y, { width: w });
    }

    private static buildVehicleFichaPage(
        doc: PDFKit.PDFDocument,
        v: import('./VehicleReportFichaService').VehicleFichaData,
        config: OrgVehiclesFichaPDFConfig,
        pageNumber: number,
        totalPages: number
    ): void {
        const { fontSizes, margins } = PDF_BRANDING;
        const m = margins.page;
        const contentWidth = 595 - m * 2;
        const headerHeight = 22;

        const periodFrom = formatDate(config.from);
        const periodTo = formatDate(config.to);
        const periodStr = `${periodFrom} – ${periodTo}`;

        let y = applyVehicleFichaHeader(doc, v.vehicleName || 'Sin nombre', periodStr, headerHeight);
        doc.y = y;

        // B) Conducción (bloque tipo tarjeta)
        y = drawSectionBlockStart(doc, y, 'Conducción', 'conduccion', 595);
        const drivingContentHeight = 50;
        drawSectionContentBox(doc, y, drivingContentHeight, 'conduccion', 595);
        doc.fontSize(fontSizes.body).fillColor('#0f172a').font('Helvetica');
        doc.text(`Tiempo total de conducción: ${secondsToHmsDisplay(v.drivingTimeSeconds)}`, m + 12, y + 12);
        if ((v.drivingTimeSeconds ?? 0) === 0) {
            doc.fontSize(fontSizes.small).fillColor('#64748b')
                .text('Sin datos en el periodo', m + 12, y + 28);
        }
        y += drivingContentHeight + margins.section;

        // C) Velocidad (bloque tipo tarjeta, solo por severidad)
        y = drawSectionBlockStart(doc, y, 'Velocidad (tiempo incumpliendo límite)', 'velocidad', 595);
        const speedContentHeight = 42 + 20 + 16 + 8 + ((v.speedTotalSeconds ?? 0) === 0 ? 16 : 0) + 8;
        drawSectionContentBox(doc, y, speedContentHeight, 'velocidad', 595);
        doc.fontSize(fontSizes.body).fillColor('#0f172a').font('Helvetica');
        doc.text(`Total: ${secondsToHmsDisplay(v.speedTotalSeconds)}`, m + 12, y + 12);
        y += 42;

        const speedCols = ['LEVE', 'MODERADO', 'GRAVE', 'TOTAL'];
        const cwSpeed = contentWidth / 4;
        const colWidths = [cwSpeed, cwSpeed, cwSpeed, cwSpeed];
        applyTableStyle(doc, speedCols, y, 595, colWidths);
        y += 20;
        y = drawTableRowWithBorders(doc, [
            secondsToHmsDisplay(v.speedLeveSeconds),
            secondsToHmsDisplay(v.speedModeradoSeconds),
            secondsToHmsDisplay(v.speedGraveSeconds),
            secondsToHmsDisplay(v.speedTotalSeconds)
        ], y, colWidths, 0, { isBold: true }, 595);
        y += 8;
        if ((v.speedTotalSeconds ?? 0) === 0) {
            doc.fontSize(fontSizes.small).fillColor('#64748b')
                .text('Sin datos en el periodo', m, y);
            y += 16;
        }
        doc.y = y + margins.section;

        // D) Estabilidad (bloque tipo tarjeta con tabla completa)
        y = drawSectionBlockStart(doc, doc.y, 'Estabilidad', 'estabilidad', 595);
        const stabilityRows = [
            { label: 'LEVE', count: v.stability?.leves ?? 0 },
            { label: 'MODERADA', count: v.stability?.moderadas ?? 0 },
            { label: 'GRAVE', count: v.stability?.graves ?? 0 },
        ];
        const totalStab = v.stability?.total ?? 0;
        const stabilityContentHeight = 42 + 20 + (stabilityRows.length + 1) * 16 + (totalStab === 0 ? 20 : 0);
        drawSectionContentBox(doc, y, stabilityContentHeight, 'estabilidad', 595);
        doc.fontSize(fontSizes.body).fillColor('#0f172a').font('Helvetica');
        doc.text(`Total incidencias: ${totalStab}`, m + 12, y + 12);
        y += 42;

        const stabCols = ['Severidad', 'Cantidad'];
        const cwStab = contentWidth / 2;
        applyTableStyle(doc, stabCols, y, 595);
        y += 20;
        stabilityRows.forEach((row, idx) => {
            y = drawTableRowWithBorders(doc, [row.label, String(row.count)], y, [cwStab, cwStab], idx, {}, 595);
        });
        y = drawTableRowWithBorders(doc, ['TOTAL', String(totalStab)], y, [cwStab, cwStab], stabilityRows.length, { isBold: true }, 595);
        if (totalStab === 0) {
            doc.fontSize(fontSizes.small).fillColor('#64748b')
                .text('Sin datos en el periodo', m + 12, y + 4);
        }
        y += margins.section;

        // D.1) Detalle incidencias de estabilidad (opcional)
        if (config.includeStabilityDetails && v.stabilityDetails && v.stabilityDetails.length > 0) {
            if (y > 680) { doc.addPage(); y = m + 20; }
            y = drawSectionBlockStart(doc, y, 'Detalle incidencias de estabilidad', 'estabilidad', 595);
            const stabDetailCols = ['Fecha/Hora', 'Tipo', 'Severidad', 'Lat', 'Lon', 'Vel (km/h)'];
            const stabDetailWidths = [contentWidth * 0.22, contentWidth * 0.20, contentWidth * 0.14, contentWidth * 0.14, contentWidth * 0.14, contentWidth * 0.16];
            applyTableStyle(doc, stabDetailCols, y, 595, stabDetailWidths);
            y += 20;
            for (const evt of v.stabilityDetails) {
                if (y > 750) { doc.addPage(); y = m + 20; }
                const sevColor = evt.severity === 'GRAVE' ? '#ef4444' : evt.severity === 'MODERADA' ? '#fb923c' : '#64748b';
                const ts = evt.timestamp instanceof Date
                    ? evt.timestamp.toLocaleString('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit' })
                    : String(evt.timestamp);
                doc.fontSize(9).fillColor('#0f172a').font('Helvetica');
                const rowData = [
                    ts,
                    evt.type,
                    evt.severity,
                    evt.lat != null ? evt.lat.toFixed(5) : '—',
                    evt.lon != null ? evt.lon.toFixed(5) : '—',
                    evt.speed != null ? String(Math.round(evt.speed)) : '—',
                ];
                // Draw severity cell with color
                let xPos = m;
                for (let ci = 0; ci < rowData.length; ci++) {
                    const cellColor = ci === 2 ? sevColor : '#0f172a';
                    doc.fontSize(9).fillColor(cellColor).font(ci === 2 ? 'Helvetica-Bold' : 'Helvetica');
                    doc.text(rowData[ci], xPos + 4, y + 2, { width: stabDetailWidths[ci] - 8, height: 14 });
                    xPos += stabDetailWidths[ci];
                }
                y += 16;
            }
            doc.fillColor('#0f172a').font('Helvetica');
            y += margins.section;
        }

        // D.2) Detalle violaciones de velocidad (opcional)
        if (config.includeSpeedDetails && v.speedDetails && v.speedDetails.length > 0) {
            if (y > 680) { doc.addPage(); y = m + 20; }
            y = drawSectionBlockStart(doc, y, 'Detalle violaciones de velocidad', 'velocidad', 595);
            const spdDetailCols = ['Fecha/Hora', 'Velocidad', 'Límite', 'Exceso', 'Severidad', 'Tipo vía'];
            const spdDetailWidths = [contentWidth * 0.22, contentWidth * 0.13, contentWidth * 0.13, contentWidth * 0.13, contentWidth * 0.14, contentWidth * 0.25];
            applyTableStyle(doc, spdDetailCols, y, 595, spdDetailWidths);
            y += 20;
            for (const viol of v.speedDetails) {
                if (y > 750) { doc.addPage(); y = m + 20; }
                const violSeverity = viol.excess > 20 ? 'GRAVE' : viol.excess > 10 ? 'MODERADO' : 'LEVE';
                const violSevColor = violSeverity === 'GRAVE' ? '#ef4444' : violSeverity === 'MODERADO' ? '#fb923c' : '#64748b';
                const ts = viol.timestamp instanceof Date
                    ? viol.timestamp.toLocaleString('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit' })
                    : String(viol.timestamp);
                const rowData = [
                    ts,
                    `${Math.round(viol.speed)} km/h`,
                    `${Math.round(viol.speedLimit)} km/h`,
                    `+${Math.round(viol.excess)} km/h`,
                    violSeverity,
                    viol.roadType,
                ];
                let xPos = m;
                for (let ci = 0; ci < rowData.length; ci++) {
                    const cellColor = ci === 4 ? violSevColor : '#0f172a';
                    doc.fontSize(9).fillColor(cellColor).font(ci === 4 ? 'Helvetica-Bold' : 'Helvetica');
                    doc.text(rowData[ci], xPos + 4, y + 2, { width: spdDetailWidths[ci] - 8, height: 14 });
                    xPos += spdDetailWidths[ci];
                }
                y += 16;
            }
            doc.fillColor('#0f172a').font('Helvetica');
            y += margins.section;
        }

        // E) Claves operativas (bloque tipo tarjeta)
        y = drawSectionBlockStart(doc, y, 'Claves operativas', 'claves', 595);
        const claveRows = v.operationalKeys.length > 0 ? v.operationalKeys : [{ clave: 0, label: '—', durationSeconds: 0 }];
        const claveContentHeight = 42 + 20 + claveRows.length * 16 + (claveRows.length === 1 && claveRows[0].label === '—' ? 20 : 0);
        drawSectionContentBox(doc, y, claveContentHeight, 'claves', 595);
        doc.fontSize(fontSizes.body).fillColor('#0f172a').font('Helvetica');
        doc.text(`Total tiempo: ${secondsToHmsDisplay(v.operationalKeysTotalSeconds)}`, m + 12, y + 12);
        y += 42;

        const claveCols = ['Clave', 'Tiempo'];
        const cw2 = contentWidth / 2;
        applyTableStyle(doc, claveCols, y, 595);
        y += 20;
        claveRows.forEach((row, idx) => {
            y = drawTableRowWithBorders(doc, [row.label, secondsToHmsDisplay(row.durationSeconds)], y, [cw2, cw2], idx, { useSecondaryColor: row.label === '—' }, 595);
        });
        if (claveRows.length === 1 && claveRows[0].label === '—') {
            doc.fontSize(fontSizes.small).fillColor('#64748b')
                .text('Sin datos en el periodo', m, y + 4);
        }
    }

    /**
     * Asegura que el directorio de reportes existe
     */
    private static async ensureReportsDirectory(): Promise<void> {
        if (!fs.existsSync(this.REPORTS_DIR)) {
            fs.mkdirSync(this.REPORTS_DIR, { recursive: true });
            logger.info('Directorio de reportes creado', { path: this.REPORTS_DIR });
        }
    }

    /**
     * Construye la portada del dashboard
     */
    private static buildDashboardCover(doc: PDFKit.PDFDocument, config: PDFExportConfig & { organizationName?: string }): void {
        doc.fontSize(24).text('Dashboard Ejecutivo', { align: 'center' });
        doc.moveDown();
        doc.fontSize(16).text('Sistema de Gestión de Flotas DobackSoft', { align: 'center' });
        doc.moveDown();
        doc.fontSize(12).text(`Generado el: ${formatDateTimeForCover(new Date())}`, { align: 'center' });
        doc.moveDown();
        // ✅ CORRECCIÓN: Mostrar nombre de organización en lugar de ID
        doc.fontSize(12).text(`Organización: ${config.organizationName || 'N/A'}`, { align: 'center' });
        doc.moveDown(2);
    }

    /**
     * Construye la sección de KPIs del dashboard
     */
    private static async buildDashboardKPIs(doc: PDFKit.PDFDocument, config: PDFExportConfig): Promise<void> {
        doc.fontSize(18).text('Indicadores Clave de Rendimiento', { underline: true });
        doc.moveDown();

        // ✅ CORRECCIÓN P0: Obtener KPIs reales desde la base de datos
        const kpis = await this.getRealKPIs(config);

        kpis.forEach((kpi, index) => {
            doc.fontSize(12).text(`${kpi.name}: ${kpi.value} ${kpi.unit}`);
            if (index < kpis.length - 1) doc.moveDown(0.5);
        });

        doc.moveDown(2);
    }

    /**
     * Construye la sección de gráficos del dashboard
     * ✅ CORRECCIÓN P0: Generar gráficas reales en lugar de solo texto
     */
    private static async buildDashboardCharts(doc: PDFKit.PDFDocument, config: PDFExportConfig): Promise<void> {
        doc.fontSize(18).text('Análisis Gráfico', { underline: true });
        doc.moveDown();

        try {
            // Obtener estadísticas de eventos para gráfica de severidad
            const eventStats = await this.getRealEventStatistics(config);

            // Generar gráfica de distribución por severidad
            const severityChart = await generateSeverityDistributionChart(eventStats);
            if (severityChart) {
                doc.fontSize(12).text('Distribución de Eventos por Severidad:', { underline: true });
                doc.moveDown(0.5);
                doc.image(severityChart, {
                    fit: [500, 300],
                    align: 'center'
                });
                doc.moveDown();
            } else {
                // ✅ CORRECCIÓN P2: Fallback visual cuando falla la generación de gráfica
                doc.fontSize(12).text('Distribución de Eventos por Severidad:', { underline: true });
                doc.moveDown(0.5);
                doc.fontSize(10).fillColor('gray');
                // ✅ CONSISTENCIA: Usar nomenclatura estándar (grave, moderada, leve)
                doc.text(`Graves: ${eventStats.grave} | Moderadas: ${eventStats.moderada} | Leves: ${eventStats.leve}`, { align: 'center' });
                doc.fillColor('black');
                doc.moveDown();
            }

            // Obtener eventos para gráfica temporal
            const startDate = (config.filters?.dateRange as { start?: string } | undefined)?.start ? new Date((config.filters!.dateRange as { start: string }).start) : new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
            const endDate = (config.filters?.dateRange as { end?: string } | undefined)?.end ? new Date((config.filters!.dateRange as { end: string }).end) : new Date();

            const sessions = await prisma.session.findMany({
                where: {
                    organizationId: config.organizationId,
                    startTime: { gte: startDate, lte: endDate }
                },
                select: { id: true }
            });

            if (sessions.length > 0) {
                const sessionIds = sessions.map(s => s.id);
                const events = await prisma.stability_events.findMany({
                    where: { session_id: { in: sessionIds } },
                    select: { timestamp: true },
                    take: PDF_EVENT_LIMITS.MAX_EVENTS_FROM_DB // ✅ CORRECCIÓN P1: Usar límite unificado
                });

                if (events.length > 0) {
                    const temporalChart = await generateTemporalEvolutionChart(events);
                    if (temporalChart) {
                        doc.fontSize(12).text('Evolución Temporal de Eventos:', { underline: true });
                        doc.moveDown(0.5);
                        doc.image(temporalChart, {
                            fit: [500, 300],
                            align: 'center'
                        });
                        doc.moveDown();
                    } else {
                        // ✅ CORRECCIÓN P2: Fallback visual cuando falla la generación de gráfica
                        doc.fontSize(12).text('Evolución Temporal de Eventos:', { underline: true });
                        doc.moveDown(0.5);
                        doc.fontSize(10).fillColor('gray');
                        doc.text(`Total de eventos analizados: ${events.length}`, { align: 'center' });
                        doc.fillColor('black');
                        doc.moveDown();
                    }
                }
            }
        } catch (error) {
            logger.error('Error generando gráficas del dashboard', error);
            this.renderChartFallback(doc, 'Gráficas del Dashboard', [
                'Distribución de tiempo por estado del vehículo',
                'Evolución de incidencias por severidad',
                'Análisis de velocidad por tipo de vía'
            ]);
        }

        doc.moveDown(2);
    }

    /**
     * Construye la sección de eventos del dashboard
     */
    private static async buildDashboardEvents(doc: PDFKit.PDFDocument, config: PDFExportConfig): Promise<void> {
        doc.fontSize(18).text('Eventos Relevantes', { underline: true });
        doc.moveDown();
        doc.fontSize(12).text('Resumen de eventos críticos detectados:');
        doc.moveDown();

        // ✅ CORRECCIÓN P0: Obtener estadísticas reales de eventos desde la base de datos
        const eventStats = await this.getRealEventStatistics(config);

        doc.fontSize(12).text(`• ${eventStats.grave} eventos graves identificados`);
        doc.fontSize(12).text(`• ${eventStats.moderada} eventos moderados`);
        doc.fontSize(12).text(`• ${eventStats.leve} eventos leves`);
        doc.moveDown(2);
    }

    /**
     * Construye la sección de recomendaciones del dashboard
     */
    private static buildDashboardRecommendations(doc: PDFKit.PDFDocument, config: PDFExportConfig): void {
        doc.fontSize(18).text('Recomendaciones', { underline: true });
        doc.moveDown();
        doc.fontSize(12).text('Basado en el análisis de los datos:');
        doc.moveDown();
        doc.fontSize(12).text('• Revisar patrones de conducción en zonas de alta incidencia');
        doc.fontSize(12).text('• Optimizar tiempos de rotativo para mejorar eficiencia');
        doc.fontSize(12).text('• Implementar formación adicional en manejo de emergencias');
        doc.moveDown(2);
    }

    /**
     * Construye la portada del análisis de velocidad
     */
    private static buildSpeedAnalysisCover(doc: PDFKit.PDFDocument, config: SpeedAnalysisConfig): void {
        doc.fontSize(24).text('Análisis de Velocidad', { align: 'center' });
        doc.moveDown();
        doc.fontSize(16).text('Sistema de Gestión de Flotas DobackSoft', { align: 'center' });
        doc.moveDown();
        doc.fontSize(12).text(`Generado el: ${formatDateTimeForCover(new Date())}`, { align: 'center' });
        doc.moveDown();
        doc.fontSize(12).text(`Eventos analizados: ${config.events.length}`, { align: 'center' });
        doc.moveDown(2);
    }

    /**
     * Construye el resumen del análisis de velocidad
     */
    private static async buildSpeedAnalysisSummary(doc: PDFKit.PDFDocument, config: SpeedAnalysisConfig): Promise<void> {
        doc.fontSize(18).text('Resumen del Análisis', { underline: true });
        doc.moveDown();
        doc.fontSize(12).text(`Total de eventos de velocidad: ${config.events.length}`);
        doc.moveDown();
        doc.fontSize(12).text('Distribución por severidad:');

        // ✅ CORRECCIÓN P0: Calcular distribución real desde eventos proporcionados
        const speedStats = this.calculateSpeedStatisticsFromEvents(config.events);

        // ✅ CONSISTENCIA: Usar nomenclatura estándar (grave, moderada, leve)
        doc.fontSize(12).text(`• Graves: ${speedStats.grave} eventos`);
        doc.fontSize(12).text(`• Moderadas: ${speedStats.moderada} eventos`);
        doc.fontSize(12).text(`• Leves: ${speedStats.leve} eventos`);
        doc.moveDown(2);
    }

    /**
     * Construye la sección de gráficos del análisis de velocidad
     * ✅ CORRECCIÓN P0: Generar gráficas reales en lugar de solo texto
     */
    private static async buildSpeedAnalysisCharts(doc: PDFKit.PDFDocument, config: SpeedAnalysisConfig): Promise<void> {
        doc.fontSize(18).text('Análisis Gráfico', { underline: true });
        doc.moveDown();

        try {
            // Gráfica de distribución por severidad
            const speedStats = this.calculateSpeedStatisticsFromEvents(config.events);
            const severityChart = await generateSeverityDistributionChart(speedStats);
            if (severityChart) {
                doc.fontSize(12).text('Distribución de Excesos por Severidad:', { underline: true });
                doc.moveDown(0.5);
                doc.image(severityChart, {
                    fit: [500, 300],
                    align: 'center'
                });
                doc.moveDown();
            } else {
                // ✅ CORRECCIÓN P2: Fallback visual cuando falla la generación de gráfica
                doc.fontSize(12).text('Distribución de Excesos por Severidad:', { underline: true });
                doc.moveDown(0.5);
                doc.fontSize(10).fillColor('gray');
                doc.text(`Graves: ${speedStats.grave} | Moderadas: ${speedStats.moderada} | Leves: ${speedStats.leve}`, { align: 'center' });
                doc.fillColor('black');
                doc.moveDown();
            }

            // Gráfica de distribución por tipo de vía
            if (config.events.length > 0) {
                const roadTypeChart = await generateSpeedByRoadTypeChart(config.events);
                if (roadTypeChart) {
                    doc.fontSize(12).text('Distribución por Tipo de Vía:', { underline: true });
                    doc.moveDown(0.5);
                    doc.image(roadTypeChart, {
                        fit: [500, 300],
                        align: 'center'
                    });
                    doc.moveDown();
                }

                // Gráfica de evolución temporal
                const temporalChart = await generateTemporalEvolutionChart(config.events);
                if (temporalChart) {
                    doc.fontSize(12).text('Evolución Temporal de Excesos:', { underline: true });
                    doc.moveDown(0.5);
                    doc.image(temporalChart, {
                        fit: [500, 300],
                        align: 'center'
                    });
                    doc.moveDown();
                } else {
                    // ✅ CORRECCIÓN P2: Fallback visual cuando falla la generación de gráfica
                    doc.fontSize(12).text('Evolución Temporal de Excesos:', { underline: true });
                    doc.moveDown(0.5);
                    doc.fontSize(10).fillColor('gray');
                    doc.text(`Total de eventos analizados: ${config.events.length}`, { align: 'center' });
                    doc.fillColor('black');
                    doc.moveDown();
                }
            }
        } catch (error) {
            logger.error('Error generando gráficas de velocidad', error);
            this.renderChartFallback(doc, 'Gráficas de Velocidad', [
                'Distribución de velocidad por tipo de vía',
                'Evolución temporal de eventos de velocidad',
                'Análisis de correlación velocidad-estabilidad'
            ]);
        }

        doc.moveDown(2);
    }

    /**
     * Construye la sección de mapas del análisis de velocidad
     * ✅ CORRECCIÓN P0: Generar mapas reales en lugar de solo texto
     */
    private static async buildSpeedAnalysisMaps(doc: PDFKit.PDFDocument, config: SpeedAnalysisConfig): Promise<void> {
        doc.fontSize(18).text('Análisis Geográfico', { underline: true });
        doc.moveDown();

        try {
            if (config.events && config.events.length > 0) {
                const mapBuffer = await generateEventsMap(config.events);
                if (mapBuffer) {
                    doc.fontSize(12).text('Mapa de Ubicaciones de Excesos de Velocidad:', { underline: true });
                    doc.moveDown(0.5);
                    doc.image(mapBuffer, {
                        fit: [500, 300],
                        align: 'center'
                    });
                    doc.moveDown();
                } else {
                    // ✅ CORRECCIÓN P2: Mensaje más informativo cuando falla el mapa
                    doc.fontSize(12).fillColor('gray');
                    doc.text('Mapa no disponible: Los eventos no tienen coordenadas válidas o no se pudo generar el mapa estático.', { align: 'center' });
                    doc.fillColor('black');
                    doc.moveDown();
                }
            } else {
                doc.fontSize(12).text('No hay eventos disponibles para generar mapa');
                doc.moveDown();
            }
        } catch (error) {
            logger.error('Error generando mapa de velocidad', error);
            doc.fontSize(12).text('Error al generar mapa. Mostrando información textual:', { underline: true });
            doc.moveDown();
            doc.fontSize(12).text('• Mapa de calor de eventos de velocidad');
            doc.fontSize(12).text('• Ubicaciones de puntos críticos');
            doc.fontSize(12).text('• Rutas con mayor incidencia');
        }

        doc.moveDown(2);
    }

    /**
     * Construye la sección de recomendaciones del análisis de velocidad
     */
    private static buildSpeedAnalysisRecommendations(doc: PDFKit.PDFDocument, config: SpeedAnalysisConfig): void {
        doc.fontSize(18).text('Recomendaciones', { underline: true });
        doc.moveDown();
        doc.fontSize(12).text('Basado en el análisis de velocidad:');
        doc.moveDown();
        doc.fontSize(12).text('• Implementar límites de velocidad adaptativos');
        doc.fontSize(12).text('• Revisar rutas con mayor incidencia');
        doc.fontSize(12).text('• Formación específica en control de velocidad');
        doc.moveDown(2);
    }

    /**
     * Construye la portada de eventos
     */
    private static buildEventsCover(doc: PDFKit.PDFDocument, config: EventsConfig): void {
        doc.fontSize(24).text('Reporte de Eventos', { align: 'center' });
        doc.moveDown();
        doc.fontSize(16).text('Sistema de Gestión de Flotas DobackSoft', { align: 'center' });
        doc.moveDown();
        doc.fontSize(12).text(`Generado el: ${formatDateTimeForCover(new Date())}`, { align: 'center' });
        doc.moveDown();
        doc.fontSize(12).text(`Total de eventos: ${config.events.length}`, { align: 'center' });
        doc.moveDown(2);
    }

    /**
     * Construye el resumen de eventos
     */
    private static buildEventsSummary(doc: PDFKit.PDFDocument, config: EventsConfig): void {
        doc.fontSize(18).text('Resumen de Eventos', { underline: true });
        doc.moveDown();
        doc.fontSize(12).text(`Total de eventos analizados: ${config.events.length}`);
        doc.moveDown();
        doc.fontSize(12).text('Distribución por tipo:');

        // ✅ CORRECCIÓN P0: Calcular distribución real desde eventos proporcionados
        const typeDistribution = this.calculateEventTypeDistribution(config.events);

        doc.fontSize(12).text(`• Eventos de estabilidad: ${typeDistribution.stability}%`);
        doc.fontSize(12).text(`• Eventos de velocidad: ${typeDistribution.speed}%`);
        doc.fontSize(12).text(`• Eventos de rotativo: ${typeDistribution.rotativo}%`);
        doc.moveDown(2);
    }

    /**
     * Construye la tabla de eventos
     */
    private static buildEventsTable(doc: PDFKit.PDFDocument, config: EventsConfig): void {
        doc.fontSize(18).text('Detalle de Eventos', { underline: true });
        doc.moveDown();

        // Tabla simplificada (en producción sería más detallada)
        doc.fontSize(10);
        doc.text('Fecha', 50, doc.y);
        doc.text('Tipo', 150, doc.y);
        doc.text('Severidad', 250, doc.y);
        doc.text('Ubicación', 350, doc.y);
        doc.moveDown();

        // Línea separadora
        doc.moveTo(50, doc.y).lineTo(500, doc.y).stroke();
        doc.moveDown();

        // Eventos de ejemplo
        // ✅ CORRECCIÓN P1: Usar límite unificado
        const sampleEvents = config.events.slice(0, PDF_EVENT_LIMITS.MAX_SAMPLE_EVENTS);
        sampleEvents.forEach((event) => {
            if (doc.y > 700) {
                doc.addPage();
            }

            doc.text(formatDate(event.timestamp || Date.now()), 50, doc.y);
            doc.text(event.type || 'Estabilidad', 150, doc.y);
            const severity = (event.severity || '').toString().toLowerCase();
            const severityLabel = severity === 'grave' ? 'Grave' :
                severity === 'moderada' ? 'Moderada' :
                    severity === 'leve' ? 'Leve' : severity || 'N/A';
            doc.text(severityLabel, 250, doc.y);
            doc.text((event.location as string) || 'N/A', 350, doc.y);
            doc.moveDown();
        });

        doc.moveDown(2);

        // Comentarios didácticos (6 secciones) para eventos de estabilidad con details
        if (config.includeDidacticComments) {
            this.buildEventDidacticComments(doc, config);
        }
    }

    /**
     * Construye comentarios didácticos por evento (6 secciones, basado en GENERADOR INFORMES).
     * Solo para eventos de estabilidad con details (si, roll, ay, etc.).
     */
    private static buildEventDidacticComments(doc: PDFKit.PDFDocument, config: EventsConfig): void {
        const stabilityEvents = config.events.filter((e) => {
            const t = (e.type || '').toString().toLowerCase();
            return !t.includes('speed') && !t.includes('velocidad') && !t.includes('violation') && e.details;
        }).slice(0, 5);

        if (stabilityEvents.length === 0) return;

        doc.fontSize(16).text('Comentarios didácticos por evento', { underline: true });
        doc.moveDown();

        for (const event of stabilityEvents) {
            if (doc.y > 720) doc.addPage();

            const details = (typeof event.details === 'object' && event.details !== null ? event.details : {}) as Record<string, unknown>;
            const siMin = Number(details.siMin ?? details.si ?? 0.5);
            const roll = Number(details.roll ?? 0);
            const ay = Number(details.ay ?? details.lateralAccel ?? 0);
            const gx = Number(details.gx ?? 0);

            const category = (event.severity || '').toString().toLowerCase() === 'grave' ? '🔴 Grave' :
                (event.severity || '').toString().toLowerCase() === 'moderada' ? '🟡 Moderado' : '🟢 Leve';
            const eventType = event.type || 'Evento de estabilidad';
            const probableCause = (details.descriptiveClassification as string) || 'Maniobra o irregularidad del firme';

            const comment = generateEventComment(
                category,
                eventType,
                probableCause,
                siMin,
                {
                    roll_max_abs: Math.abs(roll),
                    roll_max_signed: roll,
                    ay_max_abs_g: ay / 9.81,
                    roll_rate_max_abs: Math.abs(gx)
                },
                {}
            );

            doc.fontSize(11).fillColor('#0f172a').text(`${event.timestamp != null ? formatDate(event.timestamp) : ''} - ${eventType}`, { continued: false });
            doc.moveDown(0.3);
            doc.fontSize(9).fillColor('#475569');
            const lines = comment.split('\n').filter((l: string) => l.trim());
            for (const line of lines) {
                if (doc.y > 750) doc.addPage();
                doc.text(line.replace(/\*\*/g, '').trim(), 50, doc.y, { width: 500, lineGap: 2 });
                doc.moveDown(0.5);
            }
            doc.fillColor('black');
            doc.moveDown(1);
        }
        doc.moveDown(2);
    }

    /**
     * Construye la sección de mapas de eventos
     * ✅ CORRECCIÓN P0: Generar mapas reales en lugar de solo texto
     */
    private static async buildEventsMaps(doc: PDFKit.PDFDocument, config: EventsConfig): Promise<void> {
        doc.fontSize(18).text('Análisis Geográfico', { underline: true });
        doc.moveDown();

        try {
            if (config.events && config.events.length > 0) {
                const mapBuffer = await generateEventsMap(config.events);
                if (mapBuffer) {
                    doc.fontSize(12).text('Mapa de Ubicaciones de Eventos:', { underline: true });
                    doc.moveDown(0.5);
                    doc.image(mapBuffer, {
                        fit: [500, 300],
                        align: 'center'
                    });
                    doc.moveDown();
                } else {
                    // ✅ CORRECCIÓN P2: Mensaje más informativo cuando falla el mapa
                    doc.fontSize(12).fillColor('gray');
                    doc.text('Mapa no disponible: Los eventos no tienen coordenadas válidas o no se pudo generar el mapa estático.', { align: 'center' });
                    doc.fillColor('black');
                    doc.moveDown();
                }
            } else {
                doc.fontSize(12).text('No hay eventos disponibles para generar mapa');
                doc.moveDown();
            }
        } catch (error) {
            logger.error('Error generando mapa de eventos', error);
            doc.fontSize(12).text('Error al generar mapa. Mostrando información textual:', { underline: true });
            doc.moveDown();
            doc.fontSize(12).text('• Mapa de calor de eventos');
            doc.fontSize(12).text('• Ubicaciones críticas');
            doc.fontSize(12).text('• Rutas con mayor incidencia');
        }

        doc.moveDown(2);
    }

    /**
     * Construye la sección de gráficos de eventos
     * ✅ CORRECCIÓN P0: Generar gráficas reales en lugar de solo texto
     */
    private static async buildEventsCharts(doc: PDFKit.PDFDocument, config: EventsConfig): Promise<void> {
        doc.fontSize(18).text('Análisis Gráfico', { underline: true });
        doc.moveDown();

        try {
            if (config.events && config.events.length > 0) {
                // Calcular estadísticas de severidad desde los eventos
                let grave = 0;
                let moderada = 0;
                let leve = 0;

                config.events.forEach(event => {
                    const severity = (event.severity || '').toString().toLowerCase();
                    if (severity === 'grave' || severity === 'critical') {
                        grave++;
                    } else if (severity === 'moderada' || severity === 'high') {
                        moderada++;
                    } else {
                        leve++;
                    }
                });

                const severityChart = await generateSeverityDistributionChart({
                    grave,
                    moderada,
                    leve
                });

                if (severityChart) {
                    doc.fontSize(12).text('Distribución de Eventos por Severidad:', { underline: true });
                    doc.moveDown(0.5);
                    doc.image(severityChart, {
                        fit: [500, 300],
                        align: 'center'
                    });
                    doc.moveDown();
                }

                // Gráfica de evolución temporal
                const temporalChart = await generateTemporalEvolutionChart(config.events);
                if (temporalChart) {
                    doc.fontSize(12).text('Evolución Temporal de Eventos:', { underline: true });
                    doc.moveDown(0.5);
                    doc.image(temporalChart, {
                        fit: [500, 300],
                        align: 'center'
                    });
                    doc.moveDown();
                }
            } else {
                doc.fontSize(12).text('No hay eventos disponibles para generar gráficas');
                doc.moveDown();
            }
        } catch (error) {
            logger.error('Error generando gráficas de eventos', error);
            this.renderChartFallback(doc, 'Gráficas de Eventos', [
                'Distribución por severidad',
                'Evolución temporal',
                'Análisis por vehículo'
            ]);
        }

        doc.moveDown(2);
    }

    /**
     * Construye la portada de KPIs
     */
    private static buildKPIsCover(doc: PDFKit.PDFDocument, config: KPIsConfig): void {
        doc.fontSize(24).text('KPIs Avanzados', { align: 'center' });
        doc.moveDown();
        doc.fontSize(16).text('Sistema de Gestión de Flotas DobackSoft', { align: 'center' });
        doc.moveDown();
        doc.fontSize(12).text(`Generado el: ${formatDateTimeForCover(new Date())}`, { align: 'center' });
        doc.moveDown();
        doc.fontSize(12).text(`Período: ${config.dateRange?.start || 'N/A'} - ${config.dateRange?.end || 'N/A'}`, { align: 'center' });
        doc.moveDown(2);
    }

    /**
     * Construye el resumen de KPIs
     */
    private static async buildKPIsSummary(doc: PDFKit.PDFDocument, config: KPIsConfig): Promise<void> {
        doc.fontSize(18).text('Resumen de KPIs', { underline: true });
        doc.moveDown();
        doc.fontSize(12).text('Indicadores clave analizados:');
        doc.moveDown();

        // ✅ CORRECCIÓN P0: Obtener KPIs reales desde la base de datos
        const kpis = await this.getRealKPIs(config);

        // Mostrar KPIs relevantes (si están disponibles)
        if (kpis.length > 0) {
            kpis.forEach((kpi) => {
                doc.fontSize(12).text(`• ${kpi.name}: ${kpi.value} ${kpi.unit}`);
            });
        } else {
            doc.fontSize(12).text('• No hay datos disponibles para el período seleccionado');
        }
        doc.moveDown(2);
    }

    /**
     * Construye la sección de gráficos de KPIs
     * ✅ CORRECCIÓN P0: Generar gráficas reales en lugar de solo texto
     */
    private static async buildKPIsCharts(doc: PDFKit.PDFDocument, config: KPIsConfig): Promise<void> {
        doc.fontSize(18).text('Análisis Gráfico', { underline: true });
        doc.moveDown();

        try {
            // Obtener eventos para gráfica temporal de KPIs
            const startDate = config.dateRange?.start ? new Date(config.dateRange.start) : new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
            const endDate = config.dateRange?.end ? new Date(config.dateRange.end) : new Date();

            const sessions = await prisma.session.findMany({
                where: {
                    organizationId: config.organizationId,
                    startTime: { gte: startDate, lte: endDate }
                },
                select: { id: true }
            });

            if (sessions.length > 0) {
                const sessionIds = sessions.map(s => s.id);
                const events = await prisma.stability_events.findMany({
                    where: { session_id: { in: sessionIds } },
                    select: { timestamp: true },
                    take: PDF_EVENT_LIMITS.MAX_EVENTS_FROM_DB // ✅ CORRECCIÓN P1: Usar límite unificado
                });

                if (events.length > 0) {
                    const temporalChart = await generateTemporalEvolutionChart(events);
                    if (temporalChart) {
                        doc.fontSize(12).text('Evolución Temporal de Eventos (KPIs):', { underline: true });
                        doc.moveDown(0.5);
                        doc.image(temporalChart, {
                            fit: [500, 300],
                            align: 'center'
                        });
                        doc.moveDown();
                    } else {
                        // ✅ CORRECCIÓN P2: Fallback visual cuando falla la generación de gráfica
                        doc.fontSize(12).text('Evolución Temporal de Eventos (KPIs):', { underline: true });
                        doc.moveDown(0.5);
                        doc.fontSize(10).fillColor('gray');
                        doc.text(`Total de eventos analizados: ${events.length}`, { align: 'center' });
                        doc.fillColor('black');
                        doc.moveDown();
                    }
                }
            }

            // Obtener estadísticas de eventos para gráfica de severidad
            // ✅ CORRECCIÓN: Convertir KPIsConfig a PDFExportConfig para getRealEventStatistics
            const eventStats = await this.getRealEventStatistics({
                type: 'kpis',
                organizationId: config.organizationId,
                filters: config.filters || { dateRange: config.dateRange }
            });
            const severityChart = await generateSeverityDistributionChart(eventStats);
            if (severityChart) {
                doc.fontSize(12).text('Distribución de Eventos por Severidad:', { underline: true });
                doc.moveDown(0.5);
                doc.image(severityChart, {
                    fit: [500, 300],
                    align: 'center'
                });
                doc.moveDown();
            }
        } catch (error) {
            logger.error('Error generando gráficas de KPIs', error);
            this.renderChartFallback(doc, 'Gráficas de KPIs', [
                'Evolución de KPIs principales',
                'Comparativa entre vehículos',
                'Análisis de tendencias'
            ]);
        }

        doc.moveDown(2);
    }

    /**
     * Construye la sección de recomendaciones de KPIs
     */
    private static buildKPIsRecommendations(doc: PDFKit.PDFDocument, config: KPIsConfig): void {
        doc.fontSize(18).text('Recomendaciones Estratégicas', { underline: true });
        doc.moveDown();
        doc.fontSize(12).text('Basado en el análisis de KPIs:');
        doc.moveDown();
        doc.fontSize(12).text('• Optimizar rutas para mejorar eficiencia');
        doc.fontSize(12).text('• Implementar mantenimiento predictivo');
        doc.fontSize(12).text('• Revisar políticas de asignación de vehículos');
        doc.moveDown(2);
    }

    /**
     * ✅ NUEVO: Sección de Claves Operacionales
     */
    private static buildOperationalKeys(doc: PDFKit.PDFDocument, operationalKeys: OperationalKeysData): void {
        doc.addPage();
        doc.fontSize(18).text('🔑 Claves Operacionales', { underline: true });
        doc.moveDown();

        doc.fontSize(14).text(`Total de claves detectadas: ${operationalKeys.total}`);
        doc.moveDown();

        if (operationalKeys.porTipo && Object.keys(operationalKeys.porTipo).length > 0) {
            doc.fontSize(16).text('Distribución por Tipo:');
            doc.moveDown(0.5);

            const nombresClave: Record<number, string> = {
                0: 'Taller',
                1: 'Operativo en Parque',
                2: 'Salida en Emergencia',
                3: 'En Incendio/Emergencia',
                5: 'Regreso al Parque'
            };

            Object.entries(operationalKeys.porTipo).forEach(([tipo, datos]) => {
                const nombre = nombresClave[parseInt(tipo)] || `Clave ${tipo}`;
                doc.fontSize(12).text(
                    `${nombre}: ${datos.cantidad} veces | ` +
                    `Duración total: ${Math.round(datos.duracion_total / 60)} min | ` +
                    `Promedio: ${Math.round(datos.duracion_promedio / 60)} min`
                );
                doc.moveDown(0.5);
            });
        }

        doc.moveDown();

        if (operationalKeys.claves_recientes && operationalKeys.claves_recientes.length > 0) {
            doc.fontSize(16).text('Claves Recientes:');
            doc.moveDown(0.5);

            // ✅ CORRECCIÓN P1: Usar límite unificado
            operationalKeys.claves_recientes.slice(0, PDF_OPERATIONAL_KEY_LIMITS.MAX_RECENT_KEYS).forEach((clave, idx: number) => {
                const inicio = formatDateTime(new Date(clave.inicio));
                doc.fontSize(10).text(
                    `${idx + 1}. ${clave.tipoNombre || `Clave ${clave.tipo}`} - ` +
                    `${inicio} - ${clave.duracion ? Math.round(clave.duracion / 60) : 0} min` +
                    `${clave.geocerca ? ` - ${clave.geocerca}` : ''}`
                );
                doc.moveDown(0.3);
            });
        }

        doc.moveDown(2);
    }

    /**
     * ✅ NUEVO: Sección de Calidad de Datos
     */
    private static buildDataQuality(doc: PDFKit.PDFDocument, quality: DataQualityData): void {
        doc.addPage();
        doc.fontSize(18).text('📊 Calidad de Datos', { underline: true });
        doc.moveDown();

        // Índice de Estabilidad
        doc.fontSize(14).text(`Índice de Estabilidad (SI): ${(quality.indice_promedio * 100).toFixed(1)}%`);
        doc.fontSize(12).text(`Calificación: ${quality.calificacion} ${quality.estrellas}`);
        doc.fontSize(10).text(`Total de muestras: ${quality.total_muestras.toLocaleString()}`);
        doc.moveDown();

        // Interpretación
        doc.fontSize(14).text('Interpretación:');
        doc.moveDown(0.5);

        let interpretacion = '';
        if (quality.indice_promedio >= 0.90) {
            interpretacion = 'Conducción EXCELENTE - Operación muy estable y segura';
        } else if (quality.indice_promedio >= 0.88) {
            interpretacion = 'Conducción BUENA - Estabilidad dentro de parámetros';
        } else if (quality.indice_promedio >= 0.85) {
            interpretacion = 'Conducción ACEPTABLE - Requiere atención';
        } else {
            interpretacion = 'Conducción DEFICIENTE - Requiere intervención inmediata';
        }

        doc.fontSize(12).text(interpretacion);
        doc.moveDown(2);
    }

    /**
     * ✅ CORRECCIÓN P0: Obtiene KPIs reales desde la base de datos
     */
    private static async getRealKPIs(config: PDFExportConfig | KPIsConfig): Promise<Array<{ name: string; value: string; unit: string }>> {
        try {
            if (!config.organizationId) {
                logger.warn('No organizationId provided for KPIs, returning empty array');
                return [];
            }

            // Obtener filtros de fecha
            const filters = config.filters || {};
            const dateFrom = filters.from || filters.startDate || ((config as KPIsConfig).dateRange?.start);
            const dateTo = filters.to || filters.endDate || ((config as KPIsConfig).dateRange?.end);
            const vehicleIds = filters.vehicleIds || filters.vehicles;

            // Si no hay fechas, usar últimos 30 días
            const endDate = dateTo ? new Date(dateTo as string) : new Date();
            const startDate = dateFrom ? new Date(dateFrom as string) : new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

            // Obtener sesiones en el rango
            const sessionsWhere: Prisma.SessionWhereInput = {
                organizationId: config.organizationId,
                startTime: {
                    gte: startDate,
                    lte: endDate
                }
            };

            if (vehicleIds && Array.isArray(vehicleIds) && vehicleIds.length > 0) {
                sessionsWhere!.vehicleId = { in: vehicleIds };
            }

            const sessions = await prisma.session.findMany({
                where: sessionsWhere,
                select: {
                    id: true,
                    startTime: true,
                    endTime: true,
                    vehicleId: true
                }
            });

            if (sessions.length === 0) {
                logger.warn('No hay sesiones disponibles para calcular KPIs', {
                    organizationId: config.organizationId,
                    dateRange: { startDate, endDate }
                });
                return [];
            }

            const sessionIds = sessions.map(s => s.id);

            // Calcular horas de conducción
            let totalDrivingSeconds = 0;
            sessions.forEach(session => {
                const start = session.startTime;
                const end = session.endTime || new Date();
                const duration = Math.max(0, end.getTime() - start.getTime());
                totalDrivingSeconds += Math.floor(duration / 1000);
            });

            const hours = Math.floor(totalDrivingSeconds / 3600);
            const minutes = Math.floor((totalDrivingSeconds % 3600) / 60);
            const drivingHoursFormatted = `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}`;

            // Calcular kilómetros recorridos
            const gpsPoints = await prisma.gpsMeasurement.findMany({
                where: { sessionId: { in: sessionIds } },
                select: {
                    latitude: true,
                    longitude: true,
                    timestamp: true,
                    sessionId: true
                },
                orderBy: { timestamp: 'asc' }
            });

            let totalKm = 0;
            const gpsBySession = new Map<string, typeof gpsPoints>();
            gpsPoints.forEach(point => {
                if (!gpsBySession.has(point.sessionId)) {
                    gpsBySession.set(point.sessionId, []);
                }
                gpsBySession.get(point.sessionId)!.push(point);
            });

            // Calcular distancia usando Haversine
            gpsBySession.forEach((points, sessionId) => {
                if (points.length < 2) return;
                for (let i = 1; i < points.length; i++) {
                    const prev = points[i - 1];
                    const curr = points[i];
                    const distance = this.haversineDistance(
                        prev.latitude,
                        prev.longitude,
                        curr.latitude,
                        curr.longitude
                    );
                    totalKm += distance;
                }
            });

            // Calcular tiempo en parque (Clave 1)
            const parkSegments = await prisma.operationalStateSegment.findMany({
                where: {
                    sessionId: { in: sessionIds },
                    clave: 1
                },
                select: {
                    durationSeconds: true
                }
            });

            let totalParkSeconds = 0;
            parkSegments.forEach(seg => {
                totalParkSeconds += seg.durationSeconds || 0;
            });

            const parkHours = Math.floor(totalParkSeconds / 3600);
            const parkMinutes = Math.floor((totalParkSeconds % 3600) / 60);
            const parkTimeFormatted = `${parkHours.toString().padStart(2, '0')}:${parkMinutes.toString().padStart(2, '0')}`;

            // Calcular tiempo con rotativo (porcentaje)
            const rotativoMeasurements = await prisma.rotativoMeasurement.findMany({
                where: { sessionId: { in: sessionIds } },
                select: { state: true }
            });

            const rotativoOnCount = rotativoMeasurements.filter(m => m.state === '1' || m.state === 'ON' || m.state === 'on').length;
            const rotativoPercentage = rotativoMeasurements.length > 0
                ? ((rotativoOnCount / rotativoMeasurements.length) * 100).toFixed(1)
                : '0.0';

            // Calcular total de incidencias (eventos de estabilidad)
            const totalEvents = await prisma.stability_events.count({
                where: {
                    session_id: { in: sessionIds }
                }
            });

            return [
                { name: 'Horas de Conducción', value: drivingHoursFormatted, unit: 'horas' },
                { name: 'Kilómetros Recorridos', value: totalKm.toFixed(1), unit: 'km' },
                { name: 'Tiempo en Parque', value: parkTimeFormatted, unit: 'horas' },
                { name: 'Tiempo con Rotativo', value: rotativoPercentage, unit: '%' },
                { name: 'Total de Incidencias', value: totalEvents.toString(), unit: 'eventos' }
            ];
        } catch (error) {
            logger.error('Error obteniendo KPIs reales para PDF', { error, config });
            return [];
        }
    }

    /**
     * ✅ CORRECCIÓN P0: Obtiene estadísticas reales de eventos desde la base de datos
     */
    private static async getRealEventStatistics(config: PDFExportConfig): Promise<{ grave: number; moderada: number; leve: number }> {
        try {
            if (!config.organizationId) {
                logger.warn('No organizationId provided for event statistics, returning zeros');
                return { grave: 0, moderada: 0, leve: 0 };
            }

            // Obtener filtros de fecha
            const filters = config.filters || {};
            const dateFrom = filters.from || filters.startDate;
            const dateTo = filters.to || filters.endDate;
            const vehicleIds = filters.vehicleIds || filters.vehicles;

            // Si no hay fechas, usar últimos 30 días
            const endDate = dateTo ? new Date(dateTo as string) : new Date();
            const startDate = dateFrom ? new Date(dateFrom as string) : new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

            // Obtener sesiones en el rango
            const sessionsWhere: Prisma.SessionWhereInput = {
                organizationId: config.organizationId,
                startTime: {
                    gte: startDate,
                    lte: endDate
                }
            };

            if (vehicleIds && Array.isArray(vehicleIds) && vehicleIds.length > 0) {
                sessionsWhere!.vehicleId = { in: vehicleIds };
            }

            const sessions = await prisma.session.findMany({
                where: sessionsWhere,
                select: { id: true }
            });

            if (sessions.length === 0) {
                return { grave: 0, moderada: 0, leve: 0 };
            }

            const sessionIds = sessions.map(s => s.id);

            // Obtener eventos y contar por severidad
            const events = await prisma.stability_events.findMany({
                where: {
                    session_id: { in: sessionIds },
                    timestamp: {
                        gte: startDate,
                        lte: endDate
                    }
                },
                select: {
                    severity: true,
                    details: true
                }
            });

            let grave = 0;
            let moderada = 0;
            let leve = 0;

            events.forEach(event => {
                const severity = (event.severity || '').toString().toUpperCase();
                const details = event.details as Record<string, unknown> | null;
                const valoresObj = details?.['valores'] as Record<string, unknown> | undefined;
                const si = details?.['si'] ?? valoresObj?.['si'] ?? null;

                // Determinar severidad desde SI si está disponible, sino desde severity
                if (si !== null && si !== undefined) {
                    if ((si as number) < 0.20) grave++;
                    else if ((si as number) < 0.35) moderada++;
                    else leve++;
                } else {
                    if (severity === 'GRAVE' || severity === 'CRITICAL' || severity === 'HIGH') {
                        grave++;
                    } else if (severity === 'MODERADA' || severity === 'MODERATE' || severity === 'MEDIUM') {
                        moderada++;
                    } else {
                        leve++;
                    }
                }
            });

            return { grave, moderada, leve };
        } catch (error) {
            logger.error('Error obteniendo estadísticas de eventos para PDF', { error, config });
            return { grave: 0, moderada: 0, leve: 0 };
        }
    }

    /**
     * ✅ CORRECCIÓN P0: Calcula estadísticas de velocidad desde eventos proporcionados
     */
    private static calculateSpeedStatisticsFromEvents(events: EventRecord[]): { grave: number; moderada: number; leve: number } {
        let grave = 0;
        let moderada = 0;
        let leve = 0;

        events.forEach(event => {
            const violationType = (event.violationType || '').toString().toLowerCase();
            if (violationType === 'grave' || violationType === 'critical' || violationType === 'high') {
                grave++;
            } else if (violationType === 'moderada' || violationType === 'moderado' || violationType === 'moderate' || violationType === 'medium') {
                moderada++;
            } else if (violationType === 'leve' || violationType === 'leve' || violationType === 'low') {
                leve++;
            }
        });

        return { grave, moderada, leve };
    }

    /**
     * ✅ CORRECCIÓN P0: Calcula distribución por tipo de eventos desde eventos proporcionados
     */
    private static calculateEventTypeDistribution(events: EventRecord[]): { stability: number; speed: number; rotativo: number } {
        if (events.length === 0) {
            return { stability: 0, speed: 0, rotativo: 0 };
        }

        let stability = 0;
        let speed = 0;
        let rotativo = 0;

        events.forEach(event => {
            const type = (event.type || '').toString().toLowerCase();
            if (type.includes('speed') || type.includes('velocidad') || type.includes('violation')) {
                speed++;
            } else if (type.includes('rotativo') || type.includes('sirena')) {
                rotativo++;
            } else {
                stability++;
            }
        });

        const total = events.length;
        return {
            stability: total > 0 ? Math.round((stability / total) * 100) : 0,
            speed: total > 0 ? Math.round((speed / total) * 100) : 0,
            rotativo: total > 0 ? Math.round((rotativo / total) * 100) : 0
        };
    }

    /**
     * Calcula distancia entre dos puntos usando fórmula de Haversine
     * @deprecated Usar haversineDistance de src/utils/geo.ts
     */
    private static haversineDistance(lat1: number, lon1: number, lat2: number, lon2: number): number {
        return geoHaversineDistance(lat1, lon1, lat2, lon2);
    }

    /**
     * ✅ CORRECCIÓN P1: Renderiza un fallback visual profesional cuando falla la generación de gráficas
     */
    private static renderChartFallback(
        doc: PDFKit.PDFDocument,
        sectionTitle: string,
        items: string[]
    ): void {
        const startY = doc.y;
        const margin = 50;
        const pageWidth = 595; // A4 width in points
        const contentWidth = pageWidth - (margin * 2);
        const boxHeight = 80;
        const boxPadding = 15;

        // Fondo gris claro con borde
        doc.rect(margin, startY, contentWidth, boxHeight)
            .fillColor('#f8fafc') // slate-50
            .fill()
            .strokeColor('#cbd5e1') // slate-300
            .lineWidth(1)
            .stroke();

        // Línea decorativa superior
        doc.rect(margin, startY, contentWidth, 3)
            .fillColor('#94a3b8') // slate-400
            .fill();

        // Título de la sección
        doc.fontSize(12)
            .fillColor('#475569') // slate-600
            .text(`${sectionTitle} - No disponible`, margin + boxPadding, startY + boxPadding, {
                width: contentWidth - (boxPadding * 2),
                align: 'left'
            });

        // Icono/texto decorativo
        doc.fontSize(10)
            .fillColor('#94a3b8') // slate-400
            .text('⚠️', margin + boxPadding, startY + boxPadding + 15);

        // Lista de items que se intentaron generar
        let itemY = startY + boxPadding + 25;
        items.forEach((item) => {
            if (itemY + 12 > startY + boxHeight - boxPadding) {
                return; // No más espacio
            }
            doc.fontSize(9)
                .fillColor('#64748b') // slate-500
                .text(`• ${item}`, margin + boxPadding + 15, itemY, {
                    width: contentWidth - (boxPadding * 2) - 15
                });
            itemY += 12;
        });

        doc.y = startY + boxHeight + 10;
    }
}
