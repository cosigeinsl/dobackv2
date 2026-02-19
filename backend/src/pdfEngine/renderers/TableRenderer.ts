/**
 * PDF Engine — Table Renderer
 *
 * Renderiza tablas con:
 *   - Headers repetidos en cada página
 *   - Filas alternadas (zebra)
 *   - Columnas con ancho configurable
 *   - ensureSpace antes de cada fila
 *   - Soporte para celdas con colores de severidad
 */

import { PDFLayoutEngine } from '../PDFLayoutEngine';
import { COLORS, FONTS, rgb, severityColor, severityBgColor } from '../branding';
import type { TableConfig, RGB } from '../types';

// ────────────────────────────────────────
// Constants (points)
// ────────────────────────────────────────

const HEADER_ROW_HEIGHT = 16;
const DATA_ROW_HEIGHT = 14;
const CELL_PADDING_X = 4;
const CELL_PADDING_Y = 3;

// ────────────────────────────────────────
// TableRenderer
// ────────────────────────────────────────

export class TableRenderer {
    /**
     * Render a complete table with paginated headers.
     */
    static render(layout: PDFLayoutEngine, config: TableConfig): void {
        const { doc } = layout;
        const { headers, rows, columnWidths, title, footnote, highlightRows } = config;

        // ── Optional title ──
        if (title) {
            layout.atomicBlock(HEADER_ROW_HEIGHT + DATA_ROW_HEIGHT + 20, () => {
                layout.text(title, FONTS.subsectionTitle);
                layout.moveDown(4);
            });
        }

        if (rows.length === 0) {
            layout.text('No hay datos para mostrar.', FONTS.bodySmall);
            layout.moveDown(8);
            return;
        }

        // Calculate column widths in points
        const colWidthsPts = columnWidths.map(w => w * layout.contentWidth);

        // Render header + at least 1 row atomically
        layout.ensureSpace(HEADER_ROW_HEIGHT + DATA_ROW_HEIGHT);
        this.renderHeader(layout, headers, colWidthsPts);

        // Render data rows
        for (let i = 0; i < rows.length; i++) {
            // Check space — if new page needed, repeat header
            if (layout.availableHeight < DATA_ROW_HEIGHT) {
                layout.addContentPage();
                this.renderHeader(layout, headers, colWidthsPts);
            }

            const isAlternate = i % 2 === 1;
            const isHighlighted = highlightRows?.includes(i) ?? false;
            this.renderRow(layout, rows[i], colWidthsPts, isAlternate, isHighlighted);
        }

        // Footnote
        if (footnote) {
            layout.moveDown(4);
            layout.text(footnote, FONTS.caption);
        }

        layout.moveDown(8);
    }

    /**
     * Render a comparison table (A vs B) with color-coded trend.
     */
    static renderComparison(
        layout: PDFLayoutEngine,
        comparisons: Array<{
            metric: string;
            valueA: string;
            valueB: string;
            difference: string;
            trend: 'better' | 'worse' | 'neutral';
        }>,
        labelA: string,
        labelB: string,
        title?: string
    ): void {
        const headers = ['Métrica', labelA, labelB, 'Diferencia'];
        const columnWidths = [0.30, 0.22, 0.22, 0.26];

        const rows = comparisons.map(c => [c.metric, c.valueA, c.valueB, c.difference]);

        // Custom rendering for colored difference column
        const { doc } = layout;
        const colWidthsPts = columnWidths.map(w => w * layout.contentWidth);

        if (title) {
            layout.atomicBlock(HEADER_ROW_HEIGHT + DATA_ROW_HEIGHT + 20, () => {
                layout.text(title, FONTS.sectionTitle);
                layout.moveDown(6);
            });
        }

        layout.ensureSpace(HEADER_ROW_HEIGHT + DATA_ROW_HEIGHT);
        this.renderHeader(layout, headers, colWidthsPts);

        for (let i = 0; i < comparisons.length; i++) {
            if (layout.availableHeight < DATA_ROW_HEIGHT) {
                layout.addContentPage();
                this.renderHeader(layout, headers, colWidthsPts);
            }

            const c = comparisons[i];
            const y = layout.cursorY;
            const isAlternate = i % 2 === 1;

            // Row background
            if (isAlternate) {
                layout.fillRect(layout.marginLeft, y, layout.contentWidth, DATA_ROW_HEIGHT, COLORS.background);
            }

            // Cells
            let x = layout.marginLeft;
            const cells = [c.metric, c.valueA, c.valueB, c.difference];
            for (let col = 0; col < cells.length; col++) {
                const cellWidth = colWidthsPts[col];

                if (col === 3) {
                    // Difference column — colored by trend
                    const trendColor: RGB = c.trend === 'better'
                        ? COLORS.success
                        : c.trend === 'worse'
                            ? COLORS.danger
                            : COLORS.textSecondary;

                    doc.font('Helvetica-Bold').fontSize(FONTS.tableCell.size)
                        .fillColor(rgb(trendColor));
                } else if (col === 0) {
                    doc.font('Helvetica-Bold').fontSize(FONTS.tableCell.size)
                        .fillColor(rgb(COLORS.text));
                } else {
                    doc.font('Helvetica').fontSize(FONTS.tableCell.size)
                        .fillColor(rgb(COLORS.text));
                }

                doc.text(cells[col], x + CELL_PADDING_X, y + CELL_PADDING_Y, {
                    width: cellWidth - CELL_PADDING_X * 2,
                    align: col === 0 ? 'left' : 'center',
                });

                x += cellWidth;
            }

            layout.setCursorY(y + DATA_ROW_HEIGHT);
            layout.markContent();
        }

        layout.moveDown(8);
    }

    // ── Private helpers ──

    private static renderHeader(
        layout: PDFLayoutEngine,
        headers: string[],
        colWidthsPts: number[]
    ): void {
        const { doc } = layout;
        const y = layout.cursorY;

        // Header background
        layout.fillRect(layout.marginLeft, y, layout.contentWidth, HEADER_ROW_HEIGHT, COLORS.primary);

        // Header text
        let x = layout.marginLeft;
        doc.font('Helvetica-Bold').fontSize(FONTS.tableHeader.size).fillColor('white');

        for (let i = 0; i < headers.length; i++) {
            doc.text(headers[i], x + CELL_PADDING_X, y + CELL_PADDING_Y, {
                width: colWidthsPts[i] - CELL_PADDING_X * 2,
            });
            x += colWidthsPts[i];
        }

        layout.setCursorY(y + HEADER_ROW_HEIGHT);
        layout.markContent();
    }

    private static renderRow(
        layout: PDFLayoutEngine,
        cells: string[],
        colWidthsPts: number[],
        isAlternate: boolean,
        isHighlighted: boolean
    ): void {
        const { doc } = layout;
        const y = layout.cursorY;

        // Row background
        if (isHighlighted) {
            layout.fillRect(layout.marginLeft, y, layout.contentWidth, DATA_ROW_HEIGHT, COLORS.warning);
        } else if (isAlternate) {
            layout.fillRect(layout.marginLeft, y, layout.contentWidth, DATA_ROW_HEIGHT, COLORS.background);
        }

        // Cell text
        let x = layout.marginLeft;
        doc.font('Helvetica').fontSize(FONTS.tableCell.size).fillColor(rgb(COLORS.text));

        for (let i = 0; i < cells.length; i++) {
            const cellText = (cells[i] ?? '').substring(0, 60); // Truncate long text
            doc.text(cellText, x + CELL_PADDING_X, y + CELL_PADDING_Y, {
                width: colWidthsPts[i] - CELL_PADDING_X * 2,
            });
            x += colWidthsPts[i];
        }

        layout.setCursorY(y + DATA_ROW_HEIGHT);
        layout.markContent();
    }
}
