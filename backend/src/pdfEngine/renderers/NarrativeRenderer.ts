/**
 * PDF Engine — Narrative Renderer
 *
 * Renderiza bloques de texto narrativo (recomendaciones, resúmenes IA).
 * Sanitiza caracteres problemáticos para PDFKit Helvetica.
 */

import { PDFLayoutEngine } from '../PDFLayoutEngine';
import { FONTS, COLORS, rgb } from '../branding';

// ────────────────────────────────────────
// Text sanitization
// ────────────────────────────────────────

/**
 * Strip characters that Helvetica (built-in PDFKit font) can't render.
 * Removes emojis, replaces smart quotes, normalizes dashes.
 */
function sanitizeText(text: string): string {
    return text
        // Remove emojis and symbols outside Basic Multilingual Plane
        .replace(/[\u{1F000}-\u{1FFFF}]/gu, '')
        .replace(/[\u{2600}-\u{27BF}]/gu, '')
        .replace(/[\u{FE00}-\u{FE0F}]/gu, '')
        .replace(/[\u{200D}]/gu, '')
        // Normalize smart quotes
        .replace(/[\u2018\u2019]/g, "'")
        .replace(/[\u201C\u201D]/g, '"')
        // Normalize dashes
        .replace(/[\u2013\u2014]/g, '-')
        // Normalize ellipsis
        .replace(/\u2026/g, '...')
        // Replace accented characters that Helvetica can't render
        // (PDFKit built-in Helvetica covers latin-1 including áéíóúñ, but not all)
        .replace(/[\u0100-\u024F]/g, (char) => {
            // Extended Latin characters → basic equivalents
            const map: Record<string, string> = {
                '\u0100': 'A', '\u0101': 'a', '\u0102': 'A', '\u0103': 'a',
                '\u0104': 'A', '\u0105': 'a', '\u0106': 'C', '\u0107': 'c',
                '\u010C': 'C', '\u010D': 'c', '\u010E': 'D', '\u010F': 'd',
                '\u0110': 'D', '\u0111': 'd', '\u0112': 'E', '\u0113': 'e',
                '\u0116': 'E', '\u0117': 'e', '\u0118': 'E', '\u0119': 'e',
                '\u011A': 'E', '\u011B': 'e', '\u011E': 'G', '\u011F': 'g',
                '\u0130': 'I', '\u0131': 'i', '\u0141': 'L', '\u0142': 'l',
                '\u0143': 'N', '\u0144': 'n', '\u0147': 'N', '\u0148': 'n',
                '\u014C': 'O', '\u014D': 'o', '\u0150': 'O', '\u0151': 'o',
                '\u0152': 'OE', '\u0153': 'oe', '\u0158': 'R', '\u0159': 'r',
                '\u015A': 'S', '\u015B': 's', '\u015E': 'S', '\u015F': 's',
                '\u0160': 'S', '\u0161': 's', '\u0164': 'T', '\u0165': 't',
                '\u016A': 'U', '\u016B': 'u', '\u016E': 'U', '\u016F': 'u',
                '\u0170': 'U', '\u0171': 'u', '\u0178': 'Y', '\u0179': 'Z',
                '\u017A': 'z', '\u017B': 'Z', '\u017C': 'z', '\u017D': 'Z',
                '\u017E': 'z',
            };
            return map[char] ?? char;
        })
        // Remove any remaining control characters
        .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, '')
        .trim();
}

// ────────────────────────────────────────
// NarrativeRenderer
// ────────────────────────────────────────

export class NarrativeRenderer {
    /**
     * Render a list of recommendation items with numbered bullets.
     */
    static renderRecommendations(
        layout: PDFLayoutEngine,
        recommendations: string[],
        title?: string
    ): void {
        if (recommendations.length === 0) return;

        if (title) {
            layout.ensureSpace(20 + 30);
            layout.text(title, FONTS.sectionTitle);
            layout.moveDown(6);
        }

        for (let i = 0; i < recommendations.length; i++) {
            const text = sanitizeText(recommendations[i]);
            const numbered = `${i + 1}. ${text}`;
            const height = layout.measureTextHeight(numbered, FONTS.body);
            layout.ensureSpace(Math.min(height + 8, 60));
            layout.text(numbered, FONTS.body);
            layout.moveDown(4);
        }

        layout.moveDown(6);
    }

    /**
     * Render an executive summary block.
     */
    static renderExecutiveSummary(
        layout: PDFLayoutEngine,
        summary: {
            overview?: string;
            keyFindings?: string[];
            riskLevel?: string;
            riskDescription?: string;
            performanceScore?: number;
        }
    ): void {
        layout.ensureSpace(40);

        if (summary.overview) {
            layout.text(sanitizeText(summary.overview), FONTS.body);
            layout.moveDown(6);
        }

        // Risk and performance in a compact format
        if (summary.riskLevel || summary.performanceScore !== undefined) {
            const { doc } = layout;
            const y = layout.cursorY;

            if (summary.performanceScore !== undefined) {
                const scoreText = `Puntuación de rendimiento: ${summary.performanceScore}/100`;
                doc.font('Helvetica-Bold').fontSize(FONTS.body.size)
                    .fillColor(rgb(
                        summary.performanceScore >= 70 ? COLORS.success :
                        summary.performanceScore >= 40 ? COLORS.warning :
                        COLORS.danger
                    ));
                doc.text(scoreText, layout.marginLeft, y, { width: layout.contentWidth * 0.5 });
            }

            if (summary.riskLevel) {
                const riskText = `Nivel de riesgo: ${sanitizeText(summary.riskLevel)}`;
                doc.font('Helvetica-Bold').fontSize(FONTS.body.size)
                    .fillColor(rgb(COLORS.textSecondary));
                doc.text(riskText, layout.marginLeft + layout.contentWidth * 0.5, y, {
                    width: layout.contentWidth * 0.5,
                    align: 'right',
                });
            }

            layout.setCursorY(y + 16);
            layout.markContent();
        }

        // Key findings
        if (summary.keyFindings && summary.keyFindings.length > 0) {
            layout.moveDown(4);
            layout.text('Hallazgos principales:', FONTS.bodyBold);
            layout.moveDown(2);

            for (const finding of summary.keyFindings) {
                const text = `  •  ${sanitizeText(finding)}`;
                const height = layout.measureTextHeight(text, FONTS.body);
                layout.ensureSpace(Math.min(height + 4, 40));
                layout.text(text, FONTS.body);
                layout.moveDown(2);
            }
        }

        if (summary.riskDescription) {
            layout.moveDown(4);
            layout.text(sanitizeText(summary.riskDescription), FONTS.bodySmall);
        }

        layout.moveDown(10);
    }
}
