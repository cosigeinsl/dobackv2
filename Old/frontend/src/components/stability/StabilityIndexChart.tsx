/**
 * Gráfica de Índice de Estabilidad (SI) vs Tiempo
 * 
 * Muestra la evolución del SI a lo largo del tiempo de la sesión
 */

import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import React, { useMemo } from 'react';
import {
    CartesianGrid,
    Legend,
    Line,
    LineChart,
    ReferenceLine,
    ResponsiveContainer,
    Tooltip,
    XAxis,
    YAxis
} from 'recharts';
import { StabilityDataPoint } from '../../types/stability';

interface StabilityIndexChartProps {
    data: StabilityDataPoint[];
    height?: number;
}

const CHART_COLORS = {
    si: '#dc2626',
    sif: '#ff8c00'
};

export const StabilityIndexChart: React.FC<StabilityIndexChartProps> = ({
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
            si: point.si,
            sif: point.sif ?? null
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
                Índice de Estabilidad vs Tiempo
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
                        domain={[0, 1]}
                        tickFormatter={(value) => `${(value * 100).toFixed(0)}%`}
                        label={{ value: 'Índice de Estabilidad (0-1)', angle: -90, position: 'insideLeft' }}
                    />
                    <Tooltip
                        formatter={(value: number) => [`${(value * 100).toFixed(1)}%`]}
                        labelFormatter={(label) => `Tiempo: ${label}`}
                    />
                    <Legend />
                    <ReferenceLine y={0.2} stroke="#ff0000" strokeDasharray="3 3" label="Crítico" />
                    <ReferenceLine y={0.35} stroke="#ffa500" strokeDasharray="3 3" label="Moderado" />
                    <Line
                        type="monotone"
                        dataKey="si"
                        name="Índice de Estabilidad (SI)"
                        stroke={CHART_COLORS.si}
                        strokeWidth={2}
                        dot={false}
                        fill={CHART_COLORS.si}
                        fillOpacity={0.1}
                    />
                    <Line
                        type="monotone"
                        dataKey="sif"
                        name="SIF (Índice de Estabilidad Frontal)"
                        stroke={CHART_COLORS.sif}
                        strokeWidth={2}
                        dot={false}
                        connectNulls={false}
                    />
                </LineChart>
            </ResponsiveContainer>
        </Box>
    );
};

export default StabilityIndexChart;
