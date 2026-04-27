/**
 * Helper para renderizar encabezados de sección con barra coloreada.
 * Usado por generateEnhancedTabPDF y generateRouteReport.
 */

import type { jsPDF } from 'jspdf';
import type { PDFTheme } from './theme';
import { PDF_SECTION_BAR_HEIGHT } from './constants';

/**
 * Renderiza un encabezado de sección con barra coloreada (estilo unificado).
 * @param pdf Instancia jsPDF
 * @param title Título de la sección
 * @param margin Margen lateral
 * @param contentWidth Ancho del contenido
 * @param yPosition Posición Y actual
 * @param color Color RGB de la barra [r, g, b]
 * @param theme Tema PDF (para colores de texto)
 * @returns Nueva posición Y después del encabezado
 */
export function renderSectionHeader(
    pdf: jsPDF,
    title: string,
    margin: number,
    contentWidth: number,
    yPosition: number,
    color: [number, number, number],
    _theme: PDFTheme
): number {
    pdf.setFillColor(...color);
    pdf.rect(margin, yPosition, contentWidth, PDF_SECTION_BAR_HEIGHT, 'F');
    pdf.setFontSize(14);
    pdf.setTextColor(255, 255, 255);
    pdf.text(title, margin + 3, yPosition + 5);
    return yPosition + PDF_SECTION_BAR_HEIGHT + 3;
}
