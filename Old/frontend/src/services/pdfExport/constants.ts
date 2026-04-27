/**
 * Constantes compartidas para renderizado PDF.
 * Usado por enhancedPDFExportService y módulos de pdfExport.
 */

/** Altura mínima recomendada para gráficas en PDF (mm) */
export const PDF_CHART_HEIGHT_MM = 80;

/** Altura de barra de sección (px) */
export const PDF_SECTION_BAR_HEIGHT = 7;

/** Zona reservada al pie de página (mm). Usar en todos los checkPageBreak y saltos de tabla. */
export const PAGE_FOOTER_ZONE_MM = 22;

/** Altura de bloque a reservar antes de cada gráfica (mm). */
export const PDF_CHART_BLOCK_HEIGHT_MM = 95;
