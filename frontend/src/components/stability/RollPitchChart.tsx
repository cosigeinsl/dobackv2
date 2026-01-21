/**
 * Gráfica de Inclinaciones (Roll/Pitch) vs Tiempo
 * 
 * Muestra la evolución de las inclinaciones laterales y frontales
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

interface RollPitchChartProps {
    data: StabilityDataPoint[];
    height?: number;
}

export const RollPitchChart: React.FC<RollPitchChartProps> = ({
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
                    label: 'Roll (Inclinación Lateral)',
                    data: downsampledData.map(point => point.roll),
                    borderColor: 'rgb(199, 199, 199)',
                    backgroundColor: 'rgba(199, 199, 199, 0.1)',
                    borderWidth: 2,
                    pointRadius: 0,
                    pointHoverRadius: 4,
                    tension: 0.4,
                    fill: false
                },
                {
                    label: 'Pitch (Inclinación Frontal)',
                    data: downsampledData.map(point => point.pitch),
                    borderColor: 'rgb(83, 102, 255)',
                    backgroundColor: 'rgba(83, 102, 255, 0.1)',
                    borderWidth: 2,
                    pointRadius: 0,
                    pointHoverRadius: 4,
                    tension: 0.4,
                    fill: false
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
                text: 'Inclinaciones (Roll/Pitch) vs Tiempo',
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
                        return `${context.dataset.label}: ${value.toFixed(2)}°`;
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
                    text: 'Ángulo (grados)'
                },
                ticks: {
                    callback: (value) => `${Number(value).toFixed(1)}°`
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
