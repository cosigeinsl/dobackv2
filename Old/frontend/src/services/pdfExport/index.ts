/**
 * Módulos de renderizado PDF (portada, mapa, tablas, gráficas).
 * La orquestación permanece en enhancedPDFExportService.
 */

export { pdfTheme } from './theme';
export type { PDFTheme } from './theme';
export { renderEnhancedCover } from './renderCover';
export type { CoverData } from './renderCover';
export { renderMapFallback } from './renderMap';
export { renderSectionHeader } from './renderSectionHeader';
export { PDF_CHART_HEIGHT_MM, PDF_SECTION_BAR_HEIGHT } from './constants';
export { removeEmojis, stripAccentsForPDF } from './utils';
