/**
 * PDF Engine — Map Renderer
 *
 * Inserta mapas estáticos en el PDF con leyenda y atribución.
 * Nunca muestra un espacio en blanco — siempre hay imagen (o placeholder).
 */

import sharp from 'sharp';
import { PDFLayoutEngine } from '../PDFLayoutEngine';
import { FONTS, COLORS, rgb } from '../branding';
import { logger } from '../../utils/logger';

export interface MapInsertOptions {
    title?: string;
    /** Legend items: [{color, label}] */
    legend?: Array<{ color: string; label: string }>;
    /** Max height in points. Default 280 */
    maxHeight?: number;
}

export class MapRenderer {
    /**
     * Insert a map image with optional title and legend.
     */
    static async render(
        layout: PDFLayoutEngine,
        imageBuffer: Buffer,
        options?: MapInsertOptions
    ): Promise<void> {
        const maxHeight = options?.maxHeight ?? 280;

        // Get image dimensions
        let imgWidth: number;
        let imgHeight: number;
        try {
            const meta = await sharp(imageBuffer).metadata();
            imgWidth = meta.width ?? 800;
            imgHeight = meta.height ?? 400;
        } catch {
            imgWidth = 800;
            imgHeight = 400;
        }

        // Calculate display size
        let displayWidth = layout.contentWidth;
        let displayHeight = (imgHeight / imgWidth) * displayWidth;
        if (displayHeight > maxHeight) {
            displayHeight = maxHeight;
            displayWidth = (imgWidth / imgHeight) * displayHeight;
        }

        const titleHeight = options?.title ? 18 : 0;
        const legendHeight = options?.legend ? 16 : 0;
        const attributionHeight = 10;
        const totalHeight = titleHeight + displayHeight + legendHeight + attributionHeight + 10;

        // Ensure space (or new page)
        layout.ensureSpace(Math.min(totalHeight, layout.maxContentHeight));

        // Title
        if (options?.title) {
            layout.text(options.title, FONTS.subsectionTitle);
            layout.moveDown(4);
        }

        // Map image
        try {
            layout.image(imageBuffer, {
                width: displayWidth,
                height: displayHeight,
                align: 'center',
            });
        } catch (error) {
            logger.warn('MapRenderer: failed to insert map image', {
                error: error instanceof Error ? error.message : String(error),
            });
            layout.text('[Mapa no disponible]', FONTS.bodySmall);
            layout.moveDown(8);
            return;
        }

        layout.moveDown(2);

        // Legend (inline)
        if (options?.legend && options.legend.length > 0) {
            const { doc } = layout;
            const y = layout.cursorY;
            let x = layout.marginLeft + layout.contentWidth * 0.1;

            for (const item of options.legend) {
                // Color swatch
                doc.rect(x, y + 1, 10, 8)
                    .fillColor(item.color)
                    .fill();
                x += 14;

                // Label
                doc.font('Helvetica').fontSize(7).fillColor(rgb(COLORS.textSecondary));
                doc.text(item.label, x, y + 1, { width: 120 });
                x += 80;
            }

            layout.setCursorY(y + 14);
        }

        // Attribution
        layout.text('© OpenStreetMap, © CARTO', FONTS.caption, { align: 'center' });
        layout.moveDown(8);
    }
}
