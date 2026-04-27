/**
 * PDF Engine — Chart Renderer
 *
 * Inserta gráficas (imágenes PNG) en el PDF con sizing adaptativo.
 * Si la gráfica no cabe completa, reduce al 70% o mueve a siguiente página.
 * Nunca recorta una gráfica.
 */

import sharp from 'sharp';
import { PDFLayoutEngine } from '../PDFLayoutEngine';
import { FONTS } from '../branding';
import { logger } from '../../utils/logger';

export interface ChartInsertOptions {
    title?: string;
    caption?: string;
    /** Max width as fraction of content width (0-1). Default 1.0 */
    maxWidthFraction?: number;
    /** Max height in points. Default 250 */
    maxHeight?: number;
}

export class ChartRenderer {
    /**
     * Insert a chart image into the PDF.
     * Automatically sizes and paginates.
     */
    static async render(
        layout: PDFLayoutEngine,
        imageBuffer: Buffer,
        options?: ChartInsertOptions
    ): Promise<void> {
        const maxWidthFrac = options?.maxWidthFraction ?? 1.0;
        const maxHeight = options?.maxHeight ?? 250;
        const targetWidth = layout.contentWidth * maxWidthFrac;

        // Get actual image dimensions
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

        // Calculate display dimensions maintaining aspect ratio
        let displayWidth = targetWidth;
        let displayHeight = (imgHeight / imgWidth) * displayWidth;

        // Cap height
        if (displayHeight > maxHeight) {
            displayHeight = maxHeight;
            displayWidth = (imgWidth / imgHeight) * displayHeight;
        }

        // Calculate total height needed (title + image + caption)
        const titleHeight = options?.title ? 16 : 0;
        const captionHeight = options?.caption ? 12 : 0;
        const totalHeight = titleHeight + displayHeight + captionHeight + 8;

        // Try to fit on current page; if not, try 70% size; if still not, new page
        if (layout.availableHeight < totalHeight) {
            // Try 70% size
            const reduced = displayHeight * 0.7;
            const reducedTotal = titleHeight + reduced + captionHeight + 8;

            if (layout.availableHeight >= reducedTotal) {
                displayHeight = reduced;
                displayWidth = displayWidth * 0.7;
            } else {
                // Move to next page
                layout.addContentPage();
            }
        }

        // Title
        if (options?.title) {
            layout.text(options.title, FONTS.subsectionTitle);
            layout.moveDown(4);
        }

        // Image
        try {
            layout.image(imageBuffer, {
                width: displayWidth,
                height: displayHeight,
                align: 'center',
            });
        } catch (error) {
            logger.warn('ChartRenderer: failed to insert image', {
                error: error instanceof Error ? error.message : String(error),
            });
            layout.text('[Gráfica no disponible]', FONTS.bodySmall);
        }

        layout.moveDown(2);

        // Caption
        if (options?.caption) {
            layout.text(options.caption, FONTS.caption, { align: 'center' });
        }

        layout.moveDown(8);
    }
}
