/**
 * Tipos unificados para la exportación PDF (Exportación Avanzada).
 * Usado por PDFExportOptionsContext, AdvancedPDFExportModal y enhancedPDFExportService.
 * Solo incluye opciones expuestas en la UI; calidad/resolución se aplican por defecto en el servicio.
 */

export interface PDFExportOptions {
    includeKPIs: boolean;
    includeCharts: boolean;
    includeMaps: boolean;
    includeEvents: boolean;
    includeTables: boolean;
    includeAllEvents: boolean;
    includeOperationalKeys: boolean;
    includeFullDayMap: boolean;
    includeSessionAnalysis: boolean;
    /** Incluir narrativas del día en PDF (visor/sesiones). Expandir Narrativas o se cargarán al exportar. */
    includeNarratives?: boolean;
    pageSpecific?: Record<string, unknown>;
}

export const DEFAULT_PDF_EXPORT_OPTIONS: PDFExportOptions = {
    includeKPIs: true,
    includeCharts: true,
    includeMaps: true,
    includeEvents: true,
    includeTables: true,
    includeAllEvents: false,
    includeOperationalKeys: true,
    includeFullDayMap: false,
    includeSessionAnalysis: false,
    includeNarratives: false
};
