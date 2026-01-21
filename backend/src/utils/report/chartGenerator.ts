/**
 * Generador de Gráficas para Informes
 * 
 * Genera gráficas de estabilidad usando QuickChart.io API
 */

import { logger } from '../logger';
// eslint-disable-next-line @typescript-eslint/ban-ts-comment
// @ts-ignore falta tipos
import fetch from 'node-fetch';

export interface StabilityChartData {
    timestamp: string;
    si: number;
    roll: number;
    pitch: number;
    gx: number;
    gy: number;
    gz: number;
}

/**
 * Genera gráfica de Stability Index (SI) vs tiempo
 */
export async function generateSIChart(
    measurements: StabilityChartData[],
    width = 800,
    height = 400
): Promise<Buffer | null> {
    try {
        if (measurements.length === 0) {
            return null;
        }

        // Downsample si hay muchos puntos (máximo 200 puntos para la gráfica)
        const step = Math.max(1, Math.floor(measurements.length / 200));
        const sampled = measurements.filter((_, i) => i % step === 0);

        const labels = sampled.map((m, i) => {
            const date = new Date(m.timestamp);
            return `${date.getHours().toString().padStart(2, '0')}:${date.getMinutes().toString().padStart(2, '0')}`;
        });
        const siData = sampled.map(m => m.si);

        const chartConfig = {
            type: 'line',
            data: {
                labels: labels,
                datasets: [{
                    label: 'Stability Index (SI)',
                    data: siData,
                    borderColor: 'rgba(220, 38, 38, 1)',
                    backgroundColor: 'rgba(220, 38, 38, 0.1)',
                    fill: true,
                    tension: 0.4,
                    pointRadius: 0
                }]
            },
            options: {
                plugins: {
                    legend: { display: true, position: 'top' },
                    title: { display: true, text: 'Evolución del Stability Index (SI)' }
                },
                scales: {
                    y: {
                        beginAtZero: false,
                        title: { display: true, text: 'SI' }
                    },
                    x: {
                        title: { display: true, text: 'Tiempo' }
                    }
                }
            }
        };

        const res = await fetch('https://quickchart.io/chart', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                width,
                height,
                format: 'png',
                version: '3',
                chart: chartConfig
            })
        });

        if (!res.ok) {
            logger.warn('Error generando gráfica de SI', { status: res.status });
            return null;
        }

        return Buffer.from(await res.arrayBuffer());
    } catch (error) {
        logger.error('Error generando gráfica de SI', error);
        return null;
    }
}

/**
 * Genera gráfica de Roll/Pitch vs tiempo
 */
export async function generateRollPitchChart(
    measurements: StabilityChartData[],
    width = 800,
    height = 400
): Promise<Buffer | null> {
    try {
        if (measurements.length === 0) {
            return null;
        }

        // Downsample si hay muchos puntos
        const step = Math.max(1, Math.floor(measurements.length / 200));
        const sampled = measurements.filter((_, i) => i % step === 0);

        const labels = sampled.map((m, i) => {
            const date = new Date(m.timestamp);
            return `${date.getHours().toString().padStart(2, '0')}:${date.getMinutes().toString().padStart(2, '0')}`;
        });
        const rollData = sampled.map(m => m.roll || 0);
        const pitchData = sampled.map(m => m.pitch || 0);

        const chartConfig = {
            type: 'line',
            data: {
                labels: labels,
                datasets: [
                    {
                        label: 'Roll',
                        data: rollData,
                        borderColor: 'rgba(59, 130, 246, 1)',
                        backgroundColor: 'rgba(59, 130, 246, 0.1)',
                        fill: true,
                        tension: 0.4,
                        pointRadius: 0
                    },
                    {
                        label: 'Pitch',
                        data: pitchData,
                        borderColor: 'rgba(16, 185, 129, 1)',
                        backgroundColor: 'rgba(16, 185, 129, 0.1)',
                        fill: true,
                        tension: 0.4,
                        pointRadius: 0
                    }
                ]
            },
            options: {
                plugins: {
                    legend: { display: true, position: 'top' },
                    title: { display: true, text: 'Evolución de Roll y Pitch' }
                },
                scales: {
                    y: {
                        title: { display: true, text: 'Grados' }
                    },
                    x: {
                        title: { display: true, text: 'Tiempo' }
                    }
                }
            }
        };

        const res = await fetch('https://quickchart.io/chart', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                width,
                height,
                format: 'png',
                version: '3',
                chart: chartConfig
            })
        });

        if (!res.ok) {
            logger.warn('Error generando gráfica de Roll/Pitch', { status: res.status });
            return null;
        }

        return Buffer.from(await res.arrayBuffer());
    } catch (error) {
        logger.error('Error generando gráfica de Roll/Pitch', error);
        return null;
    }
}

/**
 * Genera gráfica de Velocidad Angular (gx, gy, gz) vs tiempo
 */
export async function generateAngularVelocityChart(
    measurements: StabilityChartData[],
    width = 800,
    height = 400
): Promise<Buffer | null> {
    try {
        if (measurements.length === 0) {
            return null;
        }

        // Downsample si hay muchos puntos
        const step = Math.max(1, Math.floor(measurements.length / 200));
        const sampled = measurements.filter((_, i) => i % step === 0);

        const labels = sampled.map((m, i) => {
            const date = new Date(m.timestamp);
            return `${date.getHours().toString().padStart(2, '0')}:${date.getMinutes().toString().padStart(2, '0')}`;
        });
        const gxData = sampled.map(m => m.gx || 0);
        const gyData = sampled.map(m => m.gy || 0);
        const gzData = sampled.map(m => m.gz || 0);

        const chartConfig = {
            type: 'line',
            data: {
                labels: labels,
                datasets: [
                    {
                        label: 'GX',
                        data: gxData,
                        borderColor: 'rgba(239, 68, 68, 1)',
                        backgroundColor: 'rgba(239, 68, 68, 0.1)',
                        fill: false,
                        tension: 0.4,
                        pointRadius: 0
                    },
                    {
                        label: 'GY',
                        data: gyData,
                        borderColor: 'rgba(34, 197, 94, 1)',
                        backgroundColor: 'rgba(34, 197, 94, 0.1)',
                        fill: false,
                        tension: 0.4,
                        pointRadius: 0
                    },
                    {
                        label: 'GZ',
                        data: gzData,
                        borderColor: 'rgba(147, 51, 234, 1)',
                        backgroundColor: 'rgba(147, 51, 234, 0.1)',
                        fill: false,
                        tension: 0.4,
                        pointRadius: 0
                    }
                ]
            },
            options: {
                plugins: {
                    legend: { display: true, position: 'top' },
                    title: { display: true, text: 'Velocidad Angular (GX, GY, GZ)' }
                },
                scales: {
                    y: {
                        title: { display: true, text: 'rad/s' }
                    },
                    x: {
                        title: { display: true, text: 'Tiempo' }
                    }
                }
            }
        };

        const res = await fetch('https://quickchart.io/chart', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                width,
                height,
                format: 'png',
                version: '3',
                chart: chartConfig
            })
        });

        if (!res.ok) {
            logger.warn('Error generando gráfica de velocidad angular', { status: res.status });
            return null;
        }

        return Buffer.from(await res.arrayBuffer());
    } catch (error) {
        logger.error('Error generando gráfica de velocidad angular', error);
        return null;
    }
}
