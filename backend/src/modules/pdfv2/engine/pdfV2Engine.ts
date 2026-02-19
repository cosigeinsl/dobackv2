import PDFDocument from 'pdfkit';
import puppeteer, { type PDFOptions, type Page } from 'puppeteer';
import { logger } from '../../../utils/logger';
import { PDFV2_GEOCODING_FALLBACK } from '../types/pdfV2ReportDto';

const DEFAULT_TIMEOUT_MS = Number(process.env.PDFV2_TIMEOUT_MS || 20000);

export interface PdfV2RenderRequest {
    html: string;
    pdfOptions?: PDFOptions;
}

export interface PdfV2HealthResult {
    ok: boolean;
    status: 'healthy' | 'degraded' | 'unhealthy';
    reason?: string;
    durationMs: number;
    renderer: 'puppeteer' | 'pdfkit-fallback';
}

export interface PdfV2RenderResult {
    buffer: Buffer;
    renderer: 'puppeteer' | 'pdfkit-fallback';
}

function buildHeaderTemplate(): string {
    return `
        <div style="width:100%;font-size:8px;padding:0 16px;color:#64748b;display:flex;justify-content:space-between;">
            <span>DobackSoft · PDFV2</span>
            <span>Header</span>
        </div>
    `;
}

function buildFooterTemplate(): string {
    return `
        <div style="width:100%;font-size:8px;padding:0 16px;color:#64748b;display:flex;justify-content:space-between;">
            <span>PDFV2</span>
            <span>Página <span class="pageNumber"></span> / <span class="totalPages"></span></span>
        </div>
    `;
}

async function waitForPdfReady(page: Page): Promise<void> {
    try {
        await page.waitForFunction(
            'window.__PDFV2_READY__ === true',
            { timeout: DEFAULT_TIMEOUT_MS }
        );
    } catch {
        logger.warn('pdfv2 ready signal timeout; continuing with current DOM snapshot');
    }
}

function stripHtmlToText(html: string): string[] {
    return html
        .replace(/<style[\s\S]*?<\/style>/g, ' ')
        .replace(/<script[\s\S]*?<\/script>/g, ' ')
        .replace(/<[^>]+>/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .match(/.{1,100}/g) || ['PDFV2 Fallback'];
}

export class PdfV2Engine {
    private async generatePdfWithPuppeteer(request: PdfV2RenderRequest): Promise<Buffer> {
        const browser = await puppeteer.launch({
            headless: true,
            args: ['--no-sandbox', '--disable-setuid-sandbox']
        });

        try {
            const page = await browser.newPage();
            page.setDefaultTimeout(DEFAULT_TIMEOUT_MS);
            await page.setContent(request.html, {
                waitUntil: 'domcontentloaded',
                timeout: DEFAULT_TIMEOUT_MS
            });

            await waitForPdfReady(page);

            const pdf = await page.pdf({
                format: 'A4',
                printBackground: true,
                displayHeaderFooter: true,
                headerTemplate: buildHeaderTemplate(),
                footerTemplate: buildFooterTemplate(),
                margin: {
                    top: '45px',
                    right: '24px',
                    bottom: '45px',
                    left: '24px'
                },
                ...request.pdfOptions
            });

            return Buffer.from(pdf);
        } finally {
            await browser.close();
        }
    }

    private async generateFallbackPdf(params: { title: string; lines: string[] }): Promise<Buffer> {
        return new Promise<Buffer>((resolve, reject) => {
            const chunks: Buffer[] = [];
            const doc = new PDFDocument({
                size: 'A4',
                margin: 48,
                compress: false,
                info: {
                    Title: params.title,
                    Subject: params.title,
                    Author: 'DobackSoft'
                }
            });

            doc.on('data', (chunk: Buffer) => chunks.push(chunk));
            doc.on('end', () => resolve(Buffer.concat(chunks)));
            doc.on('error', reject);

            doc.fontSize(8).fillColor('#64748b').text('DobackSoft · PDFV2 · Header', 48, 24, { align: 'left' });
            doc.fontSize(20).fillColor('#1d4ed8').text(params.title, 48, 80);
            doc.fontSize(11).fillColor('#0f172a');
            params.lines.slice(0, 80).forEach((line) => doc.text(line));
            doc.moveDown();
            doc.text(`Fallback geocoding estándar: ${PDFV2_GEOCODING_FALLBACK}`);
            doc.fontSize(8).fillColor('#64748b').text('Footer · Página 1 / 1', 48, 790, { align: 'left' });
            doc.end();
        });
    }

    async generateReportPdf(request: PdfV2RenderRequest & { title: string; fallbackLines?: string[] }): Promise<PdfV2RenderResult> {
        try {
            return {
                buffer: await this.generatePdfWithPuppeteer(request),
                renderer: 'puppeteer'
            };
        } catch (error) {
            logger.warn('pdfv2 puppeteer unavailable, using pdfkit fallback', {
                error: error instanceof Error ? error.message : String(error)
            });
            return {
                buffer: await this.generateFallbackPdf({
                    title: request.title,
                    lines: request.fallbackLines || stripHtmlToText(request.html)
                }),
                renderer: 'pdfkit-fallback'
            };
        }
    }

    async generateHelloPdf(): Promise<PdfV2RenderResult> {
        const html = `
            <!doctype html>
            <html lang="es">
              <head>
                <meta charset="utf-8" />
                <title>PDFV2 OK</title>
                <style>
                  body { font-family: Arial, sans-serif; color: #0f172a; }
                  .wrap { padding: 24px; }
                  h1 { margin: 0 0 12px; color: #1d4ed8; }
                  p { margin: 8px 0; }
                </style>
              </head>
              <body>
                <main class="wrap">
                  <h1>PDFV2 OK</h1>
                  <p>Motor PDFV2 operativo en backend.</p>
                  <p>Determinismo base: HTML controlado server-side + render headless.</p>
                  <p>Fallback geocoding estándar: ${PDFV2_GEOCODING_FALLBACK}</p>
                </main>
                <script>window.__PDFV2_READY__ = true;</script>
              </body>
            </html>
        `;

        return this.generateReportPdf({
            html,
            title: 'PDFV2 OK'
        });
    }

    async healthcheck(): Promise<PdfV2HealthResult> {
        const start = Date.now();

        try {
            const { buffer, renderer } = await this.generateHelloPdf();
            const isPdf = buffer.subarray(0, 4).toString() === '%PDF';

            if (!isPdf) {
                return {
                    ok: false,
                    status: 'unhealthy',
                    reason: 'Salida inválida: no comienza con %PDF',
                    durationMs: Date.now() - start,
                    renderer
                };
            }

            if (renderer === 'pdfkit-fallback') {
                return {
                    ok: true,
                    status: 'degraded',
                    durationMs: Date.now() - start,
                    renderer,
                    reason: 'Puppeteer no disponible; fallback activo'
                };
            }

            return {
                ok: true,
                status: 'healthy',
                durationMs: Date.now() - start,
                renderer
            };
        } catch (error) {
            logger.error('pdfv2 healthcheck error', {
                error: error instanceof Error ? error.message : String(error)
            });

            return {
                ok: false,
                status: 'unhealthy',
                reason: error instanceof Error ? error.message : 'Error desconocido',
                durationMs: Date.now() - start,
                renderer: 'pdfkit-fallback'
            };
        }
    }
}

export const pdfV2Engine = new PdfV2Engine();
