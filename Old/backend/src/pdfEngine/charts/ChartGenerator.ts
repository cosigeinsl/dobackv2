/**
 * PDF Engine — Chart Generator
 *
 * Genera gráficas como imágenes PNG para insertar en PDFs.
 * Estrategia de generación:
 *   1. Verificar cache
 *   2. QuickChart.io (primario — produce PNGs consistentes)
 *   3. Placeholder de "Gráfica no disponible" (si QuickChart falla)
 *
 * NUNCA devuelve null — siempre devuelve un Buffer PNG válido.
 */

// eslint-disable-next-line @typescript-eslint/ban-ts-comment
// @ts-ignore falta tipos
import fetch from 'node-fetch';
import sharp from 'sharp';
import { logger } from '../../utils/logger';
import { chartMapCache } from '../../utils/cache/chartMapCache';

// ────────────────────────────────────────
// Types
// ────────────────────────────────────────

export interface ChartConfig {
    type: 'line' | 'bar' | 'doughnut' | 'pie' | 'horizontalBar';
    data: {
        labels: string[];
        datasets: Array<{
            label: string;
            data: number[];
            borderColor?: string | string[];
            backgroundColor?: string | string[];
            fill?: boolean;
            tension?: number;
            pointRadius?: number;
            borderWidth?: number;
        }>;
    };
    options?: Record<string, any>;
}

export interface ChartGenerateOptions {
    width?: number;
    height?: number;
    /** Override title shown in chart (will set options.plugins.title) */
    title?: string;
    /** Maximum data points; downsamples if exceeded */
    maxDataPoints?: number;
}

// ────────────────────────────────────────
// Constants
// ────────────────────────────────────────

const QUICKCHART_URL = 'https://quickchart.io/chart';
const QUICKCHART_TIMEOUT_MS = 12000;
const DEFAULT_WIDTH = 800;
const DEFAULT_HEIGHT = 400;
const DEFAULT_MAX_POINTS = 200;

// ────────────────────────────────────────
// Downsampling
// ────────────────────────────────────────

function downsampleArray(data: number[], maxPoints: number): number[] {
    if (data.length <= maxPoints) return data;
    const step = Math.ceil(data.length / maxPoints);
    return data.filter((_, i) => i % step === 0);
}

function downsampleLabels(labels: string[], maxPoints: number): string[] {
    if (labels.length <= maxPoints) return labels;
    const step = Math.ceil(labels.length / maxPoints);
    return labels.filter((_, i) => i % step === 0);
}

// ────────────────────────────────────────
// Placeholder generation
// ────────────────────────────────────────

async function generatePlaceholder(width: number, height: number, message: string): Promise<Buffer> {
    const svg = `<svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">
  <rect width="${width}" height="${height}" fill="#f8fafc" rx="4"/>
  <rect x="1" y="1" width="${width - 2}" height="${height - 2}" fill="none" stroke="#e2e8f0" stroke-width="1" rx="4" stroke-dasharray="6,3"/>
  <text x="${width / 2}" y="${height / 2 - 8}" text-anchor="middle" fill="#94a3b8" font-size="13" font-family="Arial,sans-serif">${message}</text>
  <text x="${width / 2}" y="${height / 2 + 12}" text-anchor="middle" fill="#cbd5e1" font-size="10" font-family="Arial,sans-serif">Grafica no disponible</text>
</svg>`;

    return sharp(Buffer.from(svg)).png().toBuffer();
}

// ────────────────────────────────────────
// QuickChart.io API
// ────────────────────────────────────────

async function generateViaQuickChart(
    config: ChartConfig,
    width: number,
    height: number
): Promise<Buffer | null> {
    try {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), QUICKCHART_TIMEOUT_MS);

        const res = await fetch(QUICKCHART_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                width,
                height,
                format: 'png',
                version: '3',
                backgroundColor: 'white',
                chart: config,
            }),
            signal: controller.signal,
        });
        clearTimeout(timeout);

        if (!res.ok) {
            logger.warn('QuickChart.io error', { status: res.status });
            return null;
        }

        const buffer = Buffer.from(await res.arrayBuffer());

        // Validate result
        if (buffer.length < 100) {
            logger.warn('QuickChart.io returned suspiciously small image', { size: buffer.length });
            return null;
        }

        // Validate it's a real PNG
        const meta = await sharp(buffer).metadata();
        if (!meta.width || meta.width < 100) {
            logger.warn('QuickChart.io returned invalid image', { meta });
            return null;
        }

        return buffer;
    } catch (error) {
        if ((error as Error).name === 'AbortError') {
            logger.warn('QuickChart.io timed out');
        } else {
            logger.warn('QuickChart.io failed', { error: (error as Error).message });
        }
        return null;
    }
}

// ────────────────────────────────────────
// Public API
// ────────────────────────────────────────

export class ChartGenerator {
    /**
     * Generate a chart image. ALWAYS returns a Buffer (placeholder on failure).
     */
    static async generate(config: ChartConfig, options?: ChartGenerateOptions): Promise<Buffer> {
        const width = options?.width ?? DEFAULT_WIDTH;
        const height = options?.height ?? DEFAULT_HEIGHT;
        const maxPoints = options?.maxDataPoints ?? DEFAULT_MAX_POINTS;

        // Apply title override
        if (options?.title) {
            config.options = config.options ?? {};
            config.options.plugins = config.options.plugins ?? {};
            config.options.plugins.title = {
                display: true,
                text: options.title,
                color: '#000000',
            };
        }

        // Ensure text is visible (black on white)
        config.options = config.options ?? {};
        config.options.plugins = config.options.plugins ?? {};
        if (config.options.plugins.legend) {
            config.options.plugins.legend.labels = config.options.plugins.legend.labels ?? {};
            config.options.plugins.legend.labels.color = config.options.plugins.legend.labels.color ?? '#000000';
        }

        // Downsample if needed
        const downsampledConfig = { ...config };
        if (config.data.labels.length > maxPoints) {
            downsampledConfig.data = {
                labels: downsampleLabels(config.data.labels, maxPoints),
                datasets: config.data.datasets.map(ds => ({
                    ...ds,
                    data: downsampleArray(ds.data, maxPoints),
                })),
            };
        }

        // 1. Check cache
        try {
            const cached = chartMapCache.getChart(downsampledConfig);
            if (cached) {
                logger.debug('ChartGenerator: served from cache');
                return cached;
            }
        } catch {
            // Cache miss or error — continue
        }

        // 2. Try QuickChart.io
        const result = await generateViaQuickChart(downsampledConfig, width, height);
        if (result) {
            // Save to cache
            try {
                chartMapCache.setChart(downsampledConfig, result);
            } catch {
                // Cache write failure is non-critical
            }
            return result;
        }

        // 3. Placeholder fallback
        logger.warn('ChartGenerator: all methods failed, returning placeholder', {
            type: config.type,
            title: options?.title,
        });
        return generatePlaceholder(width, height, options?.title ?? 'Datos no disponibles');
    }

    // ── Preconfigured chart factories ──

    /**
     * SI (Stability Index) time-series chart.
     */
    static async generateSIChart(
        measurements: Array<{ timestamp: string; si: number }>,
        options?: ChartGenerateOptions
    ): Promise<Buffer> {
        if (measurements.length === 0) {
            return generatePlaceholder(
                options?.width ?? DEFAULT_WIDTH,
                options?.height ?? DEFAULT_HEIGHT,
                'Sin datos de estabilidad'
            );
        }

        const labels = measurements.map(m => {
            const d = new Date(m.timestamp);
            return `${d.getHours().toString().padStart(2, '0')}:${d.getMinutes().toString().padStart(2, '0')}`;
        });

        return this.generate({
            type: 'line',
            data: {
                labels,
                datasets: [{
                    label: 'Stability Index (SI)',
                    data: measurements.map(m => m.si),
                    borderColor: 'rgba(220, 38, 38, 1)',
                    backgroundColor: 'rgba(220, 38, 38, 0.1)',
                    fill: true,
                    tension: 0.4,
                    pointRadius: 0,
                }],
            },
            options: {
                plugins: {
                    legend: { display: true, position: 'top' },
                },
                scales: {
                    y: { beginAtZero: false, title: { display: true, text: 'SI', color: '#000' }, ticks: { color: '#000' } },
                    x: { title: { display: true, text: 'Tiempo', color: '#000' }, ticks: { color: '#000' } },
                },
            },
        }, { ...options, title: 'Evolución del Stability Index (SI)' });
    }

    /**
     * Dual SI comparison chart (for comparator).
     */
    static async generateDualSIChart(
        measurementsA: Array<{ timestamp: string; si: number }>,
        measurementsB: Array<{ timestamp: string; si: number }>,
        labelA: string,
        labelB: string,
        options?: ChartGenerateOptions
    ): Promise<Buffer> {
        if (measurementsA.length === 0 && measurementsB.length === 0) {
            return generatePlaceholder(
                options?.width ?? DEFAULT_WIDTH,
                options?.height ?? DEFAULT_HEIGHT,
                'Sin datos de estabilidad'
            );
        }

        // Use the longer series for labels
        const longest = measurementsA.length >= measurementsB.length ? measurementsA : measurementsB;
        const labels = longest.map(m => {
            const d = new Date(m.timestamp);
            return `${d.getHours().toString().padStart(2, '0')}:${d.getMinutes().toString().padStart(2, '0')}`;
        });

        return this.generate({
            type: 'line',
            data: {
                labels,
                datasets: [
                    {
                        label: labelA,
                        data: measurementsA.map(m => m.si),
                        borderColor: 'rgba(59, 130, 246, 1)',
                        backgroundColor: 'rgba(59, 130, 246, 0.1)',
                        fill: false,
                        tension: 0.4,
                        pointRadius: 0,
                    },
                    {
                        label: labelB,
                        data: measurementsB.map(m => m.si),
                        borderColor: 'rgba(239, 68, 68, 1)',
                        backgroundColor: 'rgba(239, 68, 68, 0.1)',
                        fill: false,
                        tension: 0.4,
                        pointRadius: 0,
                    },
                ],
            },
            options: {
                plugins: {
                    legend: { display: true, position: 'top' },
                },
                scales: {
                    y: { beginAtZero: false, title: { display: true, text: 'SI', color: '#000' }, ticks: { color: '#000' } },
                    x: { title: { display: true, text: 'Tiempo', color: '#000' }, ticks: { color: '#000' } },
                },
            },
        }, { ...options, title: 'Comparación del Stability Index (SI)' });
    }

    /**
     * Severity distribution doughnut chart.
     */
    static async generateSeverityChart(
        stats: { grave: number; moderada: number; leve: number },
        options?: ChartGenerateOptions
    ): Promise<Buffer> {
        if (stats.grave + stats.moderada + stats.leve === 0) {
            return generatePlaceholder(
                options?.width ?? 600,
                options?.height ?? DEFAULT_HEIGHT,
                'Sin eventos registrados'
            );
        }

        return this.generate({
            type: 'doughnut',
            data: {
                labels: ['Graves', 'Moderadas', 'Leves'],
                datasets: [{
                    label: 'Distribución',
                    data: [stats.grave, stats.moderada, stats.leve],
                    backgroundColor: ['rgba(220,38,38,0.8)', 'rgba(251,146,60,0.8)', 'rgba(234,179,8,0.8)'],
                    borderColor: ['rgb(220,38,38)', 'rgb(251,146,60)', 'rgb(234,179,8)'],
                    borderWidth: 2,
                }],
            },
            options: {
                plugins: {
                    legend: { position: 'bottom' },
                },
            },
        }, { width: 600, height: 400, ...options, title: 'Distribución por Severidad' });
    }

    /**
     * Speed violations by road type bar chart.
     */
    static async generateSpeedByRoadTypeChart(
        violations: Array<{ roadType: string; count: number }>,
        options?: ChartGenerateOptions
    ): Promise<Buffer> {
        if (violations.length === 0) {
            return generatePlaceholder(
                options?.width ?? DEFAULT_WIDTH,
                options?.height ?? DEFAULT_HEIGHT,
                'Sin excesos de velocidad'
            );
        }

        return this.generate({
            type: 'bar',
            data: {
                labels: violations.map(v => v.roadType.replace(/_/g, ' ').substring(0, 20)),
                datasets: [{
                    label: 'Excesos por tipo de vía',
                    data: violations.map(v => v.count),
                    backgroundColor: 'rgba(59, 130, 246, 0.6)',
                    borderColor: 'rgba(59, 130, 246, 1)',
                    borderWidth: 1,
                }],
            },
            options: {
                plugins: { legend: { display: false } },
                scales: {
                    y: { beginAtZero: true, ticks: { color: '#000' } },
                    x: { ticks: { color: '#000' } },
                },
            },
        }, { ...options, title: 'Distribución por Tipo de Vía' });
    }
}
