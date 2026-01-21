/**
 * Gráfica de Índice de Estabilidad (SI) vs Tiempo
 * 
 * Muestra la evolución del SI a lo largo del tiempo de la sesión
 */

import React, { useMemo } from 'react';
import {
    Chart as ChartJS,
    CategoryScale,
    LinearScale,
    PointElement,
    LineElement,
    Title,
    Tooltip,
    Legend,
    ChartOptions
} from 'chart.js';
import { Line } from 'react-chartjs-2';
import { StabilityDataPoint } from '../../types/stability';

ChartJS.register(
    CategoryScale,
    LinearScale,
    PointElement,
    LineElement,
    Title,
    Tooltip,
    Legend
);

interface StabilityIndexChartProps {
    data: StabilityDataPoint[];
    height?: number;
}

export const StabilityIndexChart: React.FC<StabilityIndexChartProps> = ({
    data,
    height = 300
}) => {
    // Down-sampling para mejorar rendimiento
    const downsampledData = useMemo(() => {
        const MAX_POINTS = 2000;
        if (data.length <= MAX_POINTS) return data;
        const step = Math.ceil(data.length / MAX_POINTS);
        return data.filter((_, idx) => idx % step === 0);
    }, [data]);

    const chartData = useMemo(() => {
        const labels = downsampledData.map(point =>
            new Date(point.timestamp).toLocaleTimeString('es-ES', {
                hour: '2-digit',
                minute: '2-digit',
                second: '2-digit'
            })
        );

        return {
            labels,
            datasets: [
                {
                    label: 'Índice de Estabilidad (SI)',
                    data: downsampledData.map(point => point.si),
                    borderColor: 'rgb(220, 38, 38)',
                    backgroundColor: 'rgba(220, 38, 38, 0.1)',
                    borderWidth: 2,
                    pointRadius: 0,
                    pointHoverRadius: 4,
                    tension: 0.4,
                    fill: true
                },
                {
                    label: 'SIF (Índice de Estabilidad Frontal)',
                    data: downsampledData.map(point => point.sif ?? null),
                    borderColor: 'rgb(255, 140, 0)',
                    backgroundColor: 'rgba(255, 140, 0, 0.1)',
                    borderWidth: 2,
                    pointRadius: 0,
                    pointHoverRadius: 4,
                    tension: 0.4,
                    fill: false,
                    hidden: true // Oculto por defecto
                }
            ]
        };
    }, [downsampledData]);

    const options: ChartOptions<'line'> = useMemo(() => ({
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
            legend: {
                position: 'top' as const,
                display: true
            },
            title: {
                display: true,
                text: 'Índice de Estabilidad vs Tiempo',
                font: {
                    size: 16,
                    weight: 'bold'
                }
            },
            tooltip: {
                mode: 'index',
                intersect: false,
                callbacks: {
                    label: (context) => {
                        const value = context.parsed.y;
                        if (value === null || value === undefined) return '';
                        return `${context.dataset.label}: ${(value * 100).toFixed(1)}%`;
                    }
                }
            }
        },
        scales: {
            x: {
                title: {
                    display: true,
                    text: 'Tiempo'
                },
                ticks: {
                    maxRotation: 45,
                    minRotation: 45
                }
            },
            y: {
                title: {
                    display: true,
                    text: 'Índice de Estabilidad (0-1)'
                },
                min: 0,
                max: 1,
                ticks: {
                    callback: (value) => `${(Number(value) * 100).toFixed(0)}%`
                }
            }
        },
        interaction: {
            mode: 'index',
            intersect: false
        }
    }), []);

    if (!data || data.length === 0) {
        return (
            <div style={{ height, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <p>No hay datos disponibles</p>
            </div>
        );
    }

    return (
        <div style={{ height, position: 'relative' }}>
            <Line data={chartData} options={options} />
        </div>
    );
};
