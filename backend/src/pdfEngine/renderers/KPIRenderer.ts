/**
 * PDF Engine — KPI Card Renderer
 *
 * Renderiza tarjetas de métricas clave en grid.
 */

import { PDFLayoutEngine } from '../PDFLayoutEngine';
import { COLORS, FONTS, rgb } from '../branding';
import type { RGB } from '../types';

export interface KPICard {
    label: string;
    value: string;
    unit?: string;
    category?: 'success' | 'warning' | 'danger' | 'info' | 'neutral';
}

const CATEGORY_COLORS: Record<string, RGB> = {
    success: COLORS.success,
    warning: COLORS.warning,
    danger: COLORS.danger,
    info: COLORS.primaryLight,
    neutral: COLORS.primary,
};

const CARD_HEIGHT = 52;
const CARD_GAP = 6;
const COLS = 3;

export class KPIRenderer {
    /**
     * Render KPI cards in a responsive grid (3 columns).
     */
    static render(layout: PDFLayoutEngine, cards: KPICard[], title?: string): void {
        if (cards.length === 0) return;

        const rows = Math.ceil(cards.length / COLS);
        const totalHeight = rows * (CARD_HEIGHT + CARD_GAP) + (title ? 20 : 0);

        // Ensure at least one row fits
        layout.ensureSpace(CARD_HEIGHT + (title ? 20 : 0));

        if (title) {
            layout.text(title, FONTS.sectionTitle);
            layout.moveDown(6);
        }

        const { doc } = layout;
        const cardWidth = (layout.contentWidth - CARD_GAP * (COLS - 1)) / COLS;

        for (let i = 0; i < cards.length; i++) {
            const col = i % COLS;
            const isNewRow = col === 0 && i > 0;

            if (isNewRow) {
                layout.moveDown(CARD_GAP);
                // Check if next row fits
                if (layout.availableHeight < CARD_HEIGHT) {
                    layout.addContentPage();
                }
            }

            const x = layout.marginLeft + col * (cardWidth + CARD_GAP);
            const y = layout.cursorY;
            const card = cards[i];
            const accentColor = CATEGORY_COLORS[card.category ?? 'neutral'] ?? COLORS.primary;

            // Card background
            doc.rect(x, y, cardWidth, CARD_HEIGHT)
                .fillColor(rgb(COLORS.white))
                .fill();

            // Left accent bar
            doc.rect(x, y, 3, CARD_HEIGHT)
                .fillColor(rgb(accentColor))
                .fill();

            // Border
            doc.rect(x, y, cardWidth, CARD_HEIGHT)
                .strokeColor(rgb(COLORS.border))
                .lineWidth(0.3)
                .stroke();

            // Value
            const valueText = card.unit ? `${card.value} ${card.unit}` : card.value;
            doc.font('Helvetica-Bold').fontSize(16)
                .fillColor(rgb(accentColor));
            doc.text(valueText, x + 10, y + 10, {
                width: cardWidth - 16,
                align: 'left',
            });

            // Label
            doc.font('Helvetica').fontSize(7)
                .fillColor(rgb(COLORS.textSecondary));
            doc.text(card.label, x + 10, y + 32, {
                width: cardWidth - 16,
                align: 'left',
            });

            // If last column of row, advance cursor
            if (col === COLS - 1 || i === cards.length - 1) {
                layout.setCursorY(y + CARD_HEIGHT);
                layout.markContent();
            }
        }

        layout.moveDown(10);
    }
}
