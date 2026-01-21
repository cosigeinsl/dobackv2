/**
 * Gráfica de Velocidad Angular vs Tiempo
 * 
 * Muestra la evolución de las velocidades angulares (gx, gy, gz)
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

interface AngularVelocityChartProps {
    data: StabilityDataPoint[];
    height?: number;
}

export const AngularVelocityChart: React.FC<AngularVelocityChartProps> = ({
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
                    label: 'Gx (Velocidad Angular Roll)',
                    data: downsampledData.map(point => point.gx),
                    borderColor: 'rgb(75, 192, 192)',
                    backgroundColor: 'rgba(75, 192, 192, 0.1)',
                    borderWidth: 2,
                    pointRadius: 0,
                    pointHoverRadius: 4,
                    tension: 0.4,
                    fill: false
                },
                {
                    label: 'Gy (Velocidad Angular Pitch)',
                    data: downsampledData.map(point => point.gy),
                    borderColor: 'rgb(153, 102, 255)',
                    backgroundColor: 'rgba(153, 102, 255, 0.1)',
                    borderWidth: 2,
                    pointRadius: 0,
                    pointHoverRadius: 4,
                    tension: 0.4,
                    fill: false
                },
                {
                    label: 'Gz (Velocidad Angular Yaw)',
                    data: downsampledData.map(point => point.gz),
                    borderColor: 'rgb(255, 159, 64)',
                    backgroundColor: 'rgba(255, 159, 64, 0.1)',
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
                text: 'Velocidad Angular vs Tiempo',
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
                        return `${context.dataset.label}: ${value.toFixed(2)}°/s`;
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
                    text: 'Velocidad Angular (°/s)'
                },
                ticks: {
                    callback: (value) => `${Number(value).toFixed(1)}°/s`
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
