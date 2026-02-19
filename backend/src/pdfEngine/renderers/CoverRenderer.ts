/**
 * PDF Engine — Cover Page Renderer
 *
 * Renderiza la portada del informe con banner corporativo,
 * título, subtítulo, metadatos y fecha.
 */

import { PDFLayoutEngine } from '../PDFLayoutEngine';
import { COLORS, FONTS, COMPANY, rgb } from '../branding';
import type { ReportMetadata } from '../types';

export interface CoverConfig {
    metadata: ReportMetadata;
    /** Additional lines below subtitle (e.g. vehicle, conductor, dates) */
    details?: Array<{ label: string; value: string }>;
}

export class CoverRenderer {
    static render(layout: PDFLayoutEngine, config: CoverConfig): void {
        const { metadata, details } = config;
        const { doc } = layout;
        const pw = layout.pageWidth;
        const ml = layout.marginLeft;
        const cw = layout.contentWidth;

        // ── Blue banner (top 120pt) ──
        layout.fillRect(0, 0, pw, 120, COLORS.primary);

        // Product name (small, top-right)
        doc.font('Helvetica').fontSize(8).fillColor('white');
        doc.text(COMPANY.product, pw - 200, 15, { width: 185, align: 'right' });

        // Main title
        doc.font('Helvetica-Bold').fontSize(24).fillColor('white');
        doc.text(metadata.title, ml, 35, { width: cw, align: 'center' });

        // Subtitle
        if (metadata.subtitle) {
            doc.font('Helvetica').fontSize(14).fillColor('rgba(255,255,255,0.85)');
            doc.text(metadata.subtitle, ml, 70, { width: cw, align: 'center' });
        }

        // Organization name
        doc.font('Helvetica').fontSize(10).fillColor('rgba(255,255,255,0.7)');
        doc.text(metadata.organizationName, ml, 95, { width: cw, align: 'center' });

        // ── Details section (below banner) ──
        let y = 140;

        // Date
        const dateStr = metadata.generatedAt.toLocaleDateString('es-ES', {
            weekday: 'long',
            year: 'numeric',
            month: 'long',
            day: 'numeric',
        });
        doc.font('Helvetica').fontSize(10).fillColor(rgb(COLORS.textSecondary));
        doc.text(dateStr, ml, y, { width: cw, align: 'center' });
        y += 20;

        // Additional details
        if (details && details.length > 0) {
            y += 10;
            for (const detail of details) {
                doc.font('Helvetica-Bold').fontSize(9).fillColor(rgb(COLORS.textSecondary));
                doc.text(`${detail.label}:`, ml + 40, y, { width: 120, align: 'right' });
                doc.font('Helvetica').fontSize(9).fillColor(rgb(COLORS.text));
                doc.text(detail.value, ml + 170, y, { width: cw - 200 });
                y += 14;
            }
        }

        // ── Footer area ──
        const footerY = layout.pageHeight - 60;

        // Report ID
        doc.font('Helvetica').fontSize(7).fillColor(rgb(COLORS.textMuted));
        doc.text(`ID: ${metadata.reportId}`, ml, footerY, { width: cw, align: 'center' });

        // System version
        doc.text(metadata.systemVersion, ml, footerY + 12, { width: cw, align: 'center' });

        // Decorative line
        doc.moveTo(ml + cw * 0.2, footerY - 10)
            .lineTo(ml + cw * 0.8, footerY - 10)
            .strokeColor(rgb(COLORS.borderLight))
            .lineWidth(0.5)
            .stroke();

        // Move to next page (content starts on page 2)
        layout.addContentPage();
    }
}
