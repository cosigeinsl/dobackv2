/**
 * Gráfica de Velocidad Angular vs Tiempo
 * 
 * Muestra la evolución de las velocidades angulares (gx, gy, gz)
 */

import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import React, { useMemo } from 'react';
import {
    CartesianGrid,
    Legend,
    Line,
    LineChart,
    ResponsiveContainer,
    Tooltip,
    XAxis,
    YAxis
} from 'recharts';
import { StabilityDataPoint } from '../../types/stability';

interface AngularVelocityChartProps {
    data: StabilityDataPoint[];
    height?: number;
}

const CHART_COLORS = {
    gx: '#4bc0c0',
    gy: '#9966ff',
    gz: '#ff9f40'
};

export const AngularVelocityChart: React.FC<AngularVelocityChartProps> = ({
    data,
    height = 300
}) => {
    const downsampledData = useMemo(() => {
        const MAX_POINTS = 2000;
        if (data.length <= MAX_POINTS) return data;
        const step = Math.ceil(data.length / MAX_POINTS);
        return data.filter((_, idx) => idx % step === 0);
    }, [data]);

    const chartData = useMemo(() => {
        return downsampledData.map(point => ({
            timestamp: new Date(point.timestamp).toLocaleTimeString('es-ES', {
                hour: '2-digit',
                minute: '2-digit',
                second: '2-digit'
            }),
            gx: point.gx,
            gy: point.gy,
            gz: point.gz
        }));
    }, [downsampledData]);

    if (!data || data.length === 0) {
        return (
            <Box sx={{ height, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <Typography color="text.secondary">No hay datos disponibles</Typography>
            </Box>
        );
    }

    return (
        <Box sx={{ height, width: '100%', position: 'relative' }}>
            <Typography variant="h6" sx={{ textAlign: 'center', mb: 1 }}>
                Velocidad Angular vs Tiempo
            </Typography>
            <ResponsiveContainer width="100%" height={height - 40}>
                <LineChart
                    data={chartData}
                    margin={{ top: 5, right: 30, left: 20, bottom: 5 }}
                >
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis
                        dataKey="timestamp"
                        tick={{ fontSize: 10, maxRotation: 45, minRotation: 45 }}
                    />
                    <YAxis
                        tickFormatter={(value) => `${value.toFixed(1)}°/s`}
                        label={{ value: 'Velocidad Angular (°/s)', angle: -90, position: 'insideLeft' }}
                    />
                    <Tooltip
                        formatter={(value: number) => [`${value.toFixed(2)}°/s`]}
                        labelFormatter={(label) => `Tiempo: ${label}`}
                    />
                    <Legend />
                    <Line
                        type="monotone"
                        dataKey="gx"
                        name="Gx (Velocidad Angular Roll)"
                        stroke={CHART_COLORS.gx}
                        strokeWidth={2}
                        dot={false}
                    />
                    <Line
                        type="monotone"
                        dataKey="gy"
                        name="Gy (Velocidad Angular Pitch)"
                        stroke={CHART_COLORS.gy}
                        strokeWidth={2}
                        dot={false}
                    />
                    <Line
                        type="monotone"
                        dataKey="gz"
                        name="Gz (Velocidad Angular Yaw)"
                        stroke={CHART_COLORS.gz}
                        strokeWidth={2}
                        dot={false}
                    />
                </LineChart>
            </ResponsiveContainer>
        </Box>
    );
};

export default AngularVelocityChart;
