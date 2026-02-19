/**
 * PDF Engine — Section Renderer
 *
 * Renderiza títulos de sección con línea decorativa y garantiza
 * que título + inicio de contenido estén en la misma página (bloque atómico).
 */

import { PDFLayoutEngine } from '../PDFLayoutEngine';
import { COLORS, FONTS, rgb } from '../branding';

/** Minimum content that must accompany a section title (points) */
const MIN_CONTENT_WITH_TITLE = 40;

export class SectionRenderer {
    /**
     * Render a major section title with decorative line.
     * Ensures at least MIN_CONTENT_WITH_TITLE points of space below.
     */
    static renderTitle(layout: PDFLayoutEngine, title: string): void {
        const titleHeight = 20;
        layout.ensureSpace(titleHeight + MIN_CONTENT_WITH_TITLE);

        const { doc } = layout;
        const y = layout.cursorY;

        // Decorative line
        doc.moveTo(layout.marginLeft, y)
            .lineTo(layout.marginLeft + layout.contentWidth, y)
            .strokeColor(rgb(COLORS.primary))
            .lineWidth(1.5)
            .stroke();

        layout.setCursorY(y + 6);

        // Title text
        layout.text(title, FONTS.sectionTitle);
        layout.moveDown(6);
    }

    /**
     * Render a subsection title (smaller, no decorative line).
     * Ensures at least some content follows.
     */
    static renderSubtitle(layout: PDFLayoutEngine, title: string): void {
        layout.ensureSpace(16 + MIN_CONTENT_WITH_TITLE);
        layout.text(title, FONTS.subsectionTitle);
        layout.moveDown(4);
    }

    /**
     * Render a text block (body paragraph).
     */
    static renderParagraph(layout: PDFLayoutEngine, text: string): void {
        const height = layout.measureTextHeight(text, FONTS.body);
        layout.ensureSpace(Math.min(height + 8, layout.maxContentHeight));
        layout.text(text, FONTS.body);
        layout.moveDown(6);
    }

    /**
     * Render a list of bullet items.
     */
    static renderBulletList(layout: PDFLayoutEngine, items: string[]): void {
        if (items.length === 0) return;

        for (const item of items) {
            const bulletText = `  •  ${item}`;
            const height = layout.measureTextHeight(bulletText, FONTS.body);
            layout.ensureSpace(Math.min(height + 4, 40));
            layout.text(bulletText, FONTS.body);
            layout.moveDown(2);
        }
        layout.moveDown(4);
    }

    /**
     * Render a highlighted info/warning box.
     */
    static renderInfoBox(
        layout: PDFLayoutEngine,
        text: string,
        type: 'info' | 'warning' | 'danger' = 'info'
    ): void {
        const bgColor = type === 'danger'
            ? [254, 242, 242] as [number, number, number]
            : type === 'warning'
                ? [255, 251, 235] as [number, number, number]
                : [239, 246, 255] as [number, number, number];
        const borderColor = type === 'danger'
            ? COLORS.danger
            : type === 'warning'
                ? COLORS.warning
                : COLORS.primaryLight;

        const textHeight = layout.measureTextHeight(text, FONTS.body, layout.contentWidth - 20);
        const boxHeight = textHeight + 16;

        layout.ensureSpace(boxHeight + 4);

        const y = layout.cursorY;

        // Box background
        layout.fillRect(layout.marginLeft, y, layout.contentWidth, boxHeight, bgColor);

        // Left accent bar
        layout.fillRect(layout.marginLeft, y, 3, boxHeight, borderColor);

        // Text inside
        layout.setCursorY(y + 8);
        layout.text(text, FONTS.body, { x: layout.marginLeft + 12, width: layout.contentWidth - 24 });

        layout.setCursorY(y + boxHeight + 4);
        layout.markContent();
    }
}
