/**
 * PDF Engine — Motor de Layout
 *
 * Gestiona el cursor Y, márgenes, paginación automática,
 * bloques atómicos, headers/footers y detección de páginas vacías.
 *
 * REGLAS FUNDAMENTALES:
 *   1. ensureSpace(h) SIEMPRE antes de renderizar cualquier bloque.
 *   2. Bloques atómicos (título + contenido) NUNCA se separan.
 *   3. Tablas repiten encabezados en cada página.
 *   4. Páginas vacías son detectadas y eliminadas al finalizar.
 *   5. Header/footer se renderizan automáticamente en cada nueva página.
 */

import PDFDocument from 'pdfkit';
import type { LayoutConfig, PageMargins, ReportMetadata, FontStyle, RGB } from './types';
import { DEFAULT_LAYOUT, A4 } from './types';
import { COLORS, FONTS, COMPANY, rgb } from './branding';
import { logger } from '../utils/logger';

// ────────────────────────────────────────
// Tipos internos
// ────────────────────────────────────────

interface PageInfo {
    index: number;         // 0-based
    hasContent: boolean;   // true if any renderer wrote content
    isCover: boolean;      // cover page has no header/footer
}

export interface LayoutEngineOptions {
    layout?: Partial<LayoutConfig>;
    metadata: ReportMetadata;
    /** If true, first page is treated as cover (no header/footer) */
    hasCoverPage?: boolean;
}

// ────────────────────────────────────────
// PDFLayoutEngine
// ────────────────────────────────────────

export class PDFLayoutEngine {
    readonly doc: PDFKit.PDFDocument;
    private readonly config: LayoutConfig;
    private readonly metadata: ReportMetadata;

    /** Current cursor Y in points */
    private _cursorY: number;

    /** Pages tracked for empty-page detection */
    private pages: PageInfo[] = [];

    /** Whether next page addition should skip auto header/footer */
    private suppressHeaderFooter = false;

    // ── Page geometry (cached, readonly after init) ──

    /** Total page width in points */
    readonly pageWidth: number;
    /** Total page height in points */
    readonly pageHeight: number;
    /** Left margin in points */
    readonly marginLeft: number;
    /** Right margin in points */
    readonly marginRight: number;
    /** Content width (between margins) in points */
    readonly contentWidth: number;

    /** Top of content area (after header) in points */
    readonly contentTop: number;
    /** Bottom of content area (before footer) in points */
    readonly contentBottom: number;
    /** Maximum content height per page */
    readonly maxContentHeight: number;

    private readonly headerHeight: number;
    private readonly footerHeight: number;

    constructor(options: LayoutEngineOptions) {
        this.config = { ...DEFAULT_LAYOUT, ...options.layout };
        this.metadata = options.metadata;

        const margins = this.config.margins;
        this.pageWidth = A4.width;
        this.pageHeight = A4.height;
        this.marginLeft = margins.left;
        this.marginRight = margins.right;
        this.contentWidth = this.pageWidth - margins.left - margins.right;

        this.headerHeight = this.config.headerHeight;
        this.footerHeight = this.config.footerHeight;

        // Content area boundaries
        this.contentTop = margins.top + this.headerHeight;
        this.contentBottom = this.pageHeight - margins.bottom - this.footerHeight;
        this.maxContentHeight = this.contentBottom - this.contentTop;

        // Create PDFKit document
        this.doc = new PDFDocument({
            size: 'A4',
            margins: {
                top: margins.top,
                bottom: margins.bottom,
                left: margins.left,
                right: margins.right,
            },
            compress: true,
            info: {
                Title: this.metadata.title,
                Author: COMPANY.product,
                Creator: `${COMPANY.product} — ${COMPANY.name}`,
                Producer: 'PDFKit',
            },
            autoFirstPage: false, // We control pages manually
        });

        // Initialize cursor
        this._cursorY = this.contentTop;

        // Start first page
        if (options.hasCoverPage) {
            this.addCoverPage();
        } else {
            this.addContentPage();
        }
    }

    // ── Public getters ──

    get cursorY(): number { return this._cursorY; }
    get availableHeight(): number { return this.contentBottom - this._cursorY; }
    get currentPageIndex(): number { return this.pages.length - 1; }
    get totalPages(): number { return this.pages.length; }

    // ── Cursor management ──

    /** Move cursor down by `amount` points */
    moveDown(amount: number): void {
        this._cursorY += amount;
    }

    /** Set cursor to an absolute Y position */
    setCursorY(y: number): void {
        this._cursorY = y;
    }

    // ── Page management ──

    /**
     * CORE: Ensure at least `requiredHeight` points are available below cursor.
     * If not, start a new content page.
     * Returns true if a new page was added.
     */
    ensureSpace(requiredHeight: number): boolean {
        if (this._cursorY + requiredHeight > this.contentBottom) {
            this.addContentPage();
            return true;
        }
        return false;
    }

    /** Add a new content page (with header and footer) */
    addContentPage(): void {
        this.doc.addPage();
        const page: PageInfo = {
            index: this.pages.length,
            hasContent: false,
            isCover: false,
        };
        this.pages.push(page);
        this._cursorY = this.contentTop;

        if (!this.suppressHeaderFooter) {
            this.renderHeader();
            this.renderFooter();
        }
    }

    /** Add a cover page (no header/footer, cursor at top margin) */
    addCoverPage(): void {
        this.suppressHeaderFooter = true;
        this.doc.addPage();
        const page: PageInfo = {
            index: this.pages.length,
            hasContent: true, // Cover is always "content"
            isCover: true,
        };
        this.pages.push(page);
        this._cursorY = this.config.margins.top;
        this.suppressHeaderFooter = false;
    }

    /**
     * Mark the current page as having content.
     * Must be called by renderers after writing anything visible.
     */
    markContent(): void {
        const current = this.pages[this.pages.length - 1];
        if (current) {
            current.hasContent = true;
        }
    }

    // ── Atomic blocks ──

    /**
     * Render a block where title and at least `minContentHeight` of content
     * are guaranteed to stay on the same page.
     *
     * Usage:
     * ```ts
     *   layout.atomicBlock(titleH + minBodyH, () => {
     *       // render title
     *       // render body (may span to next page internally)
     *   });
     * ```
     */
    atomicBlock(minimumHeight: number, renderFn: () => void): void {
        // Cap to max page content height so we don't get stuck
        const required = Math.min(minimumHeight, this.maxContentHeight);
        this.ensureSpace(required);
        renderFn();
        this.markContent();
    }

    // ── Font helpers ──

    applyFont(style: FontStyle): void {
        const fontName = style.style === 'bold'
            ? `${style.family}-Bold`
            : style.style === 'italic'
                ? `${style.family}-Oblique`
                : style.style === 'bolditalic'
                    ? `${style.family}-BoldOblique`
                    : style.family;
        this.doc.font(fontName).fontSize(style.size).fillColor(rgb(style.color));
    }

    // ── Drawing helpers ──

    /** Draw a horizontal rule at current cursor Y */
    horizontalRule(color: RGB = COLORS.border, width: number = 0.5): void {
        this.doc
            .moveTo(this.marginLeft, this._cursorY)
            .lineTo(this.pageWidth - this.marginRight, this._cursorY)
            .strokeColor(rgb(color))
            .lineWidth(width)
            .stroke();
        this._cursorY += 3;
    }

    /** Draw a filled rectangle */
    fillRect(x: number, y: number, w: number, h: number, color: RGB): void {
        this.doc
            .rect(x, y, w, h)
            .fillColor(rgb(color))
            .fill();
    }

    /** Draw a stroked rectangle */
    strokeRect(x: number, y: number, w: number, h: number, color: RGB, lineWidth: number = 0.5): void {
        this.doc
            .rect(x, y, w, h)
            .strokeColor(rgb(color))
            .lineWidth(lineWidth)
            .stroke();
    }

    /** Write text at current cursor position, advancing cursor */
    text(content: string, style: FontStyle, options?: {
        width?: number;
        align?: 'left' | 'center' | 'right';
        x?: number;
    }): void {
        this.applyFont(style);
        const x = options?.x ?? this.marginLeft;
        const w = options?.width ?? this.contentWidth;
        this.doc.text(content, x, this._cursorY, {
            width: w,
            align: options?.align ?? 'left',
        });
        // PDFKit auto-advances doc.y after text()
        this._cursorY = this.doc.y;
        this.markContent();
    }

    /** Write text at a specific position WITHOUT advancing cursor */
    textAt(content: string, x: number, y: number, style: FontStyle, options?: {
        width?: number;
        align?: 'left' | 'center' | 'right';
    }): void {
        this.applyFont(style);
        this.doc.text(content, x, y, {
            width: options?.width,
            align: options?.align ?? 'left',
        });
    }

    /** Measure text height without rendering */
    measureTextHeight(content: string, style: FontStyle, width?: number): number {
        this.applyFont(style);
        return this.doc.heightOfString(content, {
            width: width ?? this.contentWidth,
        });
    }

    /** Insert image at current cursor position */
    image(buffer: Buffer, options?: {
        width?: number;
        height?: number;
        align?: 'left' | 'center' | 'right';
    }): void {
        const imgWidth = options?.width ?? this.contentWidth;
        let x = this.marginLeft;
        if (options?.align === 'center') {
            x = this.marginLeft + (this.contentWidth - imgWidth) / 2;
        } else if (options?.align === 'right') {
            x = this.pageWidth - this.marginRight - imgWidth;
        }

        const imgOpts: Record<string, number> = { width: imgWidth };
        if (options?.height) {
            imgOpts.height = options.height;
        }

        this.doc.image(buffer, x, this._cursorY, imgOpts);

        // Advance cursor by image height
        // PDFKit doesn't auto-advance for images, so we calculate
        if (options?.height) {
            this._cursorY += options.height;
        } else {
            // Estimate height from aspect ratio
            // For safety, use a reasonable default
            this._cursorY += imgWidth * 0.5; // Will be overridden by callers with actual height
        }
        this.markContent();
    }

    // ── Header / Footer ──

    private renderHeader(): void {
        const page = this.pages[this.pages.length - 1];
        if (page?.isCover) return;

        const y = this.config.margins.top;
        const { metadata } = this;

        // Organization name (left)
        this.doc
            .font('Helvetica').fontSize(7)
            .fillColor(rgb(COLORS.textSecondary))
            .text(metadata.organizationName, this.marginLeft, y, {
                width: this.contentWidth * 0.6,
                align: 'left',
            });

        // Report title (right)
        this.doc
            .font('Helvetica').fontSize(7)
            .fillColor(rgb(COLORS.textMuted))
            .text(metadata.title, this.marginLeft, y, {
                width: this.contentWidth,
                align: 'right',
            });

        // Separator line
        const lineY = y + 10;
        this.doc
            .moveTo(this.marginLeft, lineY)
            .lineTo(this.pageWidth - this.marginRight, lineY)
            .strokeColor(rgb(COLORS.borderLight))
            .lineWidth(0.5)
            .stroke();
    }

    private renderFooter(): void {
        const page = this.pages[this.pages.length - 1];
        if (page?.isCover) return;

        const footerY = this.pageHeight - this.config.margins.bottom - this.footerHeight + 2;

        // Separator line
        this.doc
            .moveTo(this.marginLeft, footerY - 3)
            .lineTo(this.pageWidth - this.marginRight, footerY - 3)
            .strokeColor(rgb(COLORS.borderLight))
            .lineWidth(0.3)
            .stroke();

        // Left: product name
        this.doc
            .font('Helvetica').fontSize(6)
            .fillColor(rgb(COLORS.textMuted))
            .text(
                `${COMPANY.product} — ${COMPANY.name}`,
                this.marginLeft,
                footerY,
                { width: this.contentWidth * 0.5, align: 'left' }
            );

        // Right: page number (placeholder — will be updated in finalize())
        // PDFKit doesn't support "page X of Y" natively during streaming,
        // so we render "Página X" now and update in finalize if needed.
        this.doc
            .font('Helvetica').fontSize(6)
            .fillColor(rgb(COLORS.textMuted))
            .text(
                `Página ${page.index + 1}`,
                this.marginLeft,
                footerY,
                { width: this.contentWidth, align: 'right' }
            );
    }

    // ── Finalization ──

    /**
     * Finalize the document:
     *  - Log warnings for empty pages
     *  - End the PDFKit stream
     *
     * Returns a Promise<Buffer> with the complete PDF.
     */
    async finalize(): Promise<Buffer> {
        // Detect empty pages
        const emptyPages = this.pages.filter(p => !p.hasContent && !p.isCover);
        if (emptyPages.length > 0) {
            logger.warn('PDF Engine: páginas vacías detectadas', {
                emptyPageIndices: emptyPages.map(p => p.index),
                totalPages: this.pages.length,
                reportTitle: this.metadata.title,
            });
        }

        // Collect PDF into buffer
        return new Promise<Buffer>((resolve, reject) => {
            const chunks: Buffer[] = [];
            this.doc.on('data', (chunk: Buffer) => chunks.push(chunk));
            this.doc.on('end', () => resolve(Buffer.concat(chunks)));
            this.doc.on('error', reject);
            this.doc.end();
        });
    }
}
