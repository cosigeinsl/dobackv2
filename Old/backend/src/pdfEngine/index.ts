/**
 * PDF Engine — Barrel Export
 *
 * Re-exporta toda la arquitectura del motor de PDF.
 * Un solo import para consumir desde rutas o servicios:
 *
 *   import { SessionReport, ComparatorReport, PDFLayoutEngine, ... } from '../pdfEngine';
 */

// ── Core ──
export { PDFLayoutEngine } from './PDFLayoutEngine';
export type { LayoutEngineOptions } from './PDFLayoutEngine';

// ── Types ──
export * from './types';

// ── Branding ──
export {
    COLORS, SEVERITY_COLORS, SEVERITY_BG_COLORS,
    COMPARATOR_COLORS, MAP_COLORS,
    FONT_SIZES, FONTS, BOX_STYLES,
    COMPANY,
    rgb, rgbToHex, severityColor, severityBgColor,
} from './branding';

// ── Data layer ──
export { MetricsCalculator } from './data/MetricsCalculator';
export { ReportDataCollector } from './data/ReportDataCollector';
export type { SessionReportData, ComparatorReportData } from './data/ReportDataCollector';
export { GeocodingService } from './data/GeocodingService';

// ── Maps ──
export { StaticMapGenerator } from './maps/StaticMapGenerator';
export {
    generateRouteMapImage,
    generateDualRouteMapImage,
} from './maps/tileComposer';

// ── Charts ──
export { ChartGenerator } from './charts/ChartGenerator';

// ── Renderers ──
export { CoverRenderer } from './renderers/CoverRenderer';
export { TableRenderer } from './renderers/TableRenderer';
export { KPIRenderer } from './renderers/KPIRenderer';
export type { KPICard } from './renderers/KPIRenderer';
export { ChartRenderer } from './renderers/ChartRenderer';
export { MapRenderer } from './renderers/MapRenderer';
export { SectionRenderer } from './renderers/SectionRenderer';
export { NarrativeRenderer } from './renderers/NarrativeRenderer';

// ── Reports ──
export { SessionReport } from './reports/SessionReport';
export { ComparatorReport } from './reports/ComparatorReport';
export { DashboardReport } from './reports/DashboardReport';
export { SpeedAnalysisReport } from './reports/SpeedAnalysisReport';
export { BlackSpotsReport } from './reports/BlackSpotsReport';
export { KPIsReport } from './reports/KPIsReport';
export { EventsReport } from './reports/EventsReport';
export { OrgVehiclesReport } from './reports/OrgVehiclesReport';
export type { OrgVehiclesReportConfig, OrgVehicleIncidentData } from './reports/OrgVehiclesReport';
export { VehicleFichaReport } from './reports/VehicleFichaReport';
export type { VehicleFichaReportConfig, VehicleFichaData } from './reports/VehicleFichaReport';
