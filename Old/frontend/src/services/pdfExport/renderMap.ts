/**
 * Renderizado de mapa y fallback en PDF.
 */

import type { jsPDF } from 'jspdf';
import type { PDFTheme } from './theme';
import { stripAccentsForPDF } from './utils';

export interface MapExportDataLike {
    type: string;
    center?: [number, number];
    zoom?: number;
    points?: number;
    image?: string;
    legend?: string[];
}

export function renderMapFallback(
    pdf: jsPDF,
    mapType: string,
    margin: number,
    contentWidth: number,
    yPosition: number,
    theme: PDFTheme
): number {
    const fallbackHeight = 60;
    const { colors: _colors, getMapTypeLabel } = theme;

    pdf.setFillColor(248, 250, 252);
    pdf.setDrawColor(203, 213, 225);
    pdf.setLineWidth(0.5);
    pdf.roundedRect(margin, yPosition, contentWidth, fallbackHeight, 2, 2, 'FD');

    pdf.setFillColor(148, 163, 184);
    pdf.rect(margin, yPosition, contentWidth, 2, 'F');

    const centerX = margin + contentWidth / 2;
    const centerY = yPosition + fallbackHeight / 2;

    pdf.setFontSize(14);
    pdf.setTextColor(148, 163, 184);
    pdf.text('[ MAPA ]', centerX, centerY - 8, { align: 'center' });

    pdf.setFontSize(11);
    pdf.setTextColor(100, 116, 139);
    pdf.setFont('helvetica', 'bold');
    pdf.text('Mapa no disponible', centerX, centerY + 2, { align: 'center' });

    pdf.setFontSize(9);
    pdf.setFont('helvetica', 'normal');
    pdf.setTextColor(148, 163, 184);
    const mapTypeLabel = stripAccentsForPDF(getMapTypeLabel(mapType));
    pdf.text(`No se pudo generar el mapa de ${mapTypeLabel}`, centerX, centerY + 10, { align: 'center' });

    return yPosition + fallbackHeight + 10;
}
