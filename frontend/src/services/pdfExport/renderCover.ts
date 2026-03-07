/**
 * Renderizado de portada y metadatos del PDF.
 */

import type { jsPDF } from 'jspdf';
import { formatFullDate, generateReportId, getSystemVersion } from '../../utils/report/getSystemVersion';
import type { PDFTheme } from './theme';

export interface CoverData {
    tabName: string;
    subtitle?: string;
    description?: string;
    reportId?: string;
    generatedAt?: Date;
    generatedBy?: string;
    organizationName?: string;
    filters?: { vehicle?: string; dateRange?: { start: string; end: string }; company?: string };
}

export function renderEnhancedCover(
    pdf: jsPDF,
    data: CoverData,
    pageWidth: number,
    yPosition: number,
    theme: PDFTheme
): number {
    const systemVersion = getSystemVersion();
    const _reportId = data.reportId || generateReportId();
    const generatedAt = data.generatedAt || new Date();
    const fullDate = formatFullDate(generatedAt);
    const { colors } = theme;

    pdf.setFillColor(...colors.primary);
    pdf.rect(0, 0, pageWidth, 60, 'F');

    pdf.setFontSize(32);
    pdf.setTextColor(255, 255, 255);
    pdf.text('Doback Soft', pageWidth / 2, yPosition + 15, { align: 'center' });

    pdf.setFontSize(14);
    pdf.text('Sistema de Analisis de Flota', pageWidth / 2, yPosition + 25, { align: 'center' });

    yPosition += 45;
    yPosition += 25;
    pdf.setFontSize(28);
    pdf.setTextColor(...colors.text);
    pdf.text(data.tabName, pageWidth / 2, yPosition, { align: 'center' });

    if (data.subtitle) {
        yPosition += 10;
        pdf.setFontSize(14);
        pdf.setTextColor(...colors.secondary);
        pdf.text(data.subtitle, pageWidth / 2, yPosition, { align: 'center' });
    }

    if (data.description) {
        yPosition += 15;
        pdf.setFontSize(10);
        pdf.setTextColor(...colors.textSecondary);
        const descLines = pdf.splitTextToSize(data.description, pageWidth - 60);
        pdf.text(descLines, pageWidth / 2, yPosition, { align: 'center' });
        yPosition += descLines.length * 5;
    }

    yPosition += 20;

    pdf.setFillColor(248, 250, 252);
    const metadataBoxHeight = 60;
    pdf.roundedRect(15, yPosition, pageWidth - 30, metadataBoxHeight, 3, 3, 'F');

    pdf.setFontSize(11);
    pdf.setTextColor(...colors.primary);
    pdf.setFont('helvetica', 'bold');
    pdf.text('INFORMACIÓN DEL REPORTE', 20, yPosition + 7);

    pdf.setFontSize(8);
    pdf.setTextColor(...colors.text);
    pdf.setFont('helvetica', 'normal');
    let metadataY = yPosition + 14;

    pdf.text(`Versión del Software: ${systemVersion.full}`, 20, metadataY);
    metadataY += 5;
    pdf.text(`Fecha de Generación: ${fullDate}`, 20, metadataY);
    metadataY += 5;
    const generatedByLabel = data.generatedBy && data.generatedBy.trim() !== '' ? data.generatedBy : 'Usuario';
    pdf.text(`Generado por: ${generatedByLabel}`, 20, metadataY);
    metadataY += 5;

    if (data.organizationName) {
        pdf.text(`Organización: ${data.organizationName}`, 20, metadataY);
        metadataY += 5;
    }

    if (data.filters && (data.filters.vehicle || data.filters.dateRange || data.filters.company)) {
        metadataY += 3;
        pdf.setFont('helvetica', 'bold');
        pdf.setTextColor(...colors.primary);
        pdf.text('Filtros Aplicados:', 20, metadataY);
        metadataY += 5;
        pdf.setFont('helvetica', 'normal');
        pdf.setTextColor(...colors.text);

        if (data.filters.vehicle) {
            pdf.text(`  • Vehículo: ${data.filters.vehicle}`, 20, metadataY);
            metadataY += 4;
        }
        if (data.filters.dateRange) {
            pdf.text(`  • Período: ${data.filters.dateRange.start} - ${data.filters.dateRange.end}`, 20, metadataY);
            metadataY += 4;
        }
        if (data.filters.company) {
            pdf.text(`  • Empresa: ${data.filters.company}`, 20, metadataY);
        }
    }

    yPosition += metadataBoxHeight + 10;
    return yPosition;
}
