import RestartAltIcon from '@mui/icons-material/RestartAlt';
import Box from '@mui/material/Box';
import IconButton from '@mui/material/IconButton';
import Paper from '@mui/material/Paper';
import Stack from '@mui/material/Stack';
import { useTheme } from '@mui/material/styles';
import { forwardRef, useCallback, useEffect, useMemo, useState } from 'react';
import {
    Brush,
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
import { StabilityDataPoint, VariableGroup } from '../types/stability';

export interface StabilityChartProps {
    data: StabilityDataPoint[];
    selectedVariables: Record<keyof StabilityDataPoint, boolean>;
    variableGroups: VariableGroup[];
    onHover: (point: StabilityDataPoint | null) => void;
    handleVariableChange: (variable: keyof StabilityDataPoint) => void;
    onZoomChange?: (zoom: { x: number, y: number, scale: number } | null) => void;
    initialZoom?: { x: number, y: number, scale: number } | null;
}

const VARIABLE_COLORS: Record<string, string> = {
    ax: '#ff6384',
    ay: '#36a2eb',
    az: '#ffce56',
    gx: '#4bc0c0',
    gy: '#9966ff',
    gz: '#ff9f40',
    roll: '#c7c7c7',
    pitch: '#5366f1',
    yaw: '#ff6384',
    si: '#ff0000',
    sif: '#ff8c00',
    accmag: '#00ff00'
};

const getColorForVariable = (variable: string, alpha = 1): string => {
    const baseColor = VARIABLE_COLORS[variable] || '#000000';
    if (alpha === 1) return baseColor;
    
    const hex = baseColor.replace('#', '');
    const r = parseInt(hex.substring(0, 2), 16);
    const g = parseInt(hex.substring(2, 4), 16);
    const b = parseInt(hex.substring(4, 6), 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
};

const StabilityChart = forwardRef<unknown, StabilityChartProps>(({
    data,
    selectedVariables,
    variableGroups,
    onHover,
    handleVariableChange,
    onZoomChange,
    initialZoom: _initialZoom
}, ref) => {
    const theme = useTheme();
    const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
    const [brushIndex, setBrushIndex] = useState<{ startIndex?: number; endIndex?: number } | null>(null);

    const downsampledData = useMemo<StabilityDataPoint[]>(() => {
        const MAX_POINTS = 3000;
        if (data.length <= MAX_POINTS) return data;
        const step = Math.ceil(data.length / MAX_POINTS);
        return data.filter((_, idx) => idx % step === 0);
    }, [data]);

    const chartData = useMemo(() => {
        return downsampledData.map(point => {
            const result: Record<string, unknown> = {
                timestamp: new Date(point.timestamp).toLocaleTimeString(),
                timestampRaw: point.timestamp
            };

            variableGroups.forEach(group => {
                group.variables.forEach(variable => {
                    if (selectedVariables[variable.key as keyof StabilityDataPoint]) {
                        result[`${variable.key}_${variable.unit}`] = point[variable.key as keyof StabilityDataPoint] as number;
                    }
                });
            });

            return result;
        });
    }, [downsampledData, selectedVariables, variableGroups]);

    const series = useMemo(() => {
        return variableGroups.flatMap(group =>
            group.variables
                .filter(variable => selectedVariables[variable.key as keyof StabilityDataPoint])
                .map(variable => ({
                    key: `${variable.key}_${variable.unit}`,
                    label: `${variable.label} (${variable.unit})`,
                    color: getColorForVariable(variable.key),
                    unit: variable.unit
                }))
        );
    }, [variableGroups, selectedVariables]);

    const handleBrushChange = useCallback((brushState: { startIndex?: number; endIndex?: number }) => {
        setBrushIndex(brushState);
        const zoomLevel = brushState.startIndex !== undefined && brushState.endIndex !== undefined
            ? (brushState.endIndex - brushState.startIndex) / downsampledData.length
            : 1;
        onZoomChange?.({ x: zoomLevel, y: 1, scale: zoomLevel });
    }, [downsampledData.length, onZoomChange]);

    const handleResetZoom = useCallback(() => {
        setBrushIndex(null);
        onZoomChange?.(null);
    }, [onZoomChange]);

    useEffect(() => {
        if (ref && typeof ref === 'object' && 'current' in ref) {
            (ref as React.MutableRefObject<unknown>).current = { resetZoom: handleResetZoom };
        }
    }, [ref, handleResetZoom]);

    const handleMouseMove = useCallback((state: { activePayload?: Array<{ payload: { timestampRaw: number } }>; activeTooltipIndex?: number }) => {
        if (state?.activePayload && state.activePayload.length > 0) {
            const payload = state.activePayload[0].payload;
            const timestamp = payload.timestampRaw as number;
            const index = downsampledData.findIndex(d => d.timestamp === timestamp);
            if (index !== -1) {
                setHoveredIndex(index);
                onHover(downsampledData[index]);
            }
        } else {
            setHoveredIndex(null);
            onHover(null);
        }
    }, [downsampledData, onHover]);

    const renderLegend = (props: { payload?: Array<{ value: string; color: string }> }) => {
        const { payload } = props;
        if (!payload) return null;

        return (
            <Box
                sx={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    gap: 1,
                    justifyContent: 'center',
                    p: 1
                }}
            >
                {payload.map((entry, index) => {
                    const variableKey = entry.value.split(' (')[0];
                    const isSelected = selectedVariables[variableKey as keyof StabilityDataPoint] ?? true;
                    const hoveredData = hoveredIndex !== null ? downsampledData[hoveredIndex] : downsampledData[downsampledData.length - 1];
                    const currentValue = hoveredData ? hoveredData[variableKey as keyof StabilityDataPoint] : null;
                    const valueStr = typeof currentValue === 'number' ? currentValue.toFixed(2) : currentValue;

                    return (
                        <Paper
                            key={index}
                            sx={{
                                px: 1,
                                py: 0.5,
                                display: 'flex',
                                alignItems: 'center',
                                gap: 0.5,
                                cursor: 'pointer',
                                opacity: isSelected ? 1 : 0.5,
                                textDecoration: isSelected ? 'none' : 'line-through',
                                '&:hover': { bgcolor: 'action.hover' }
                            }}
                            onClick={() => handleVariableChange(variableKey as keyof StabilityDataPoint)}
                        >
                            <Box
                                sx={{
                                    width: 12,
                                    height: 12,
                                    borderRadius: 0.5,
                                    bgcolor: entry.color
                                }}
                            />
                            <Box component="span" sx={{ fontSize: '0.75rem' }}>
                                {isSelected ? `${entry.value}: ${valueStr}` : entry.value}
                            </Box>
                        </Paper>
                    );
                })}
            </Box>
        );
    };

    return (
        <Box sx={{
            width: '100%',
            height: '100%',
            position: 'relative',
            overflow: 'hidden'
        }} className="chart-container">
            <Stack
                direction="row"
                spacing={1}
                sx={{
                    position: 'absolute',
                    top: 10,
                    right: 10,
                    zIndex: 10,
                    backgroundColor: 'rgba(255, 255, 255, 0.8)',
                    borderRadius: 1,
                    padding: 0.5
                }}
            >
                <IconButton
                    size="small"
                    onClick={handleResetZoom}
                    title="Resetear zoom"
                >
                    <RestartAltIcon />
                </IconButton>
            </Stack>

            <ResponsiveContainer width="100%" height="100%">
                <LineChart
                    data={chartData}
                    margin={{ top: 60, right: 30, left: 20, bottom: 60 }}
                    onMouseMove={handleMouseMove}
                >
                    <CartesianGrid
                        strokeDasharray="3 3"
                        stroke={theme.palette.divider}
                    />
                    <XAxis
                        dataKey="timestamp"
                        tick={{ fontSize: 10 }}
                        interval="preserveStartEnd"
                    />
                    <YAxis
                        domain={[-1, 1]}
                        tick={{ fontSize: 10 }}
                        label={{ value: 'Valor', angle: -90, position: 'insideLeft' }}
                    />
                    <Tooltip
                        formatter={(value: unknown, name: string) => {
                            const numValue = typeof value === 'number' ? value : 0;
                            return [numValue.toFixed(3), name.split(' (')[0]];
                        }}
                        labelFormatter={(label) => `Tiempo: ${label}`}
                    />
                    <Legend content={renderLegend} />

                    <ReferenceLine y={0} stroke="#666" strokeDasharray="3 3" />

                    {series.map(s => (
                        <Line
                            key={s.key}
                            type="monotone"
                            dataKey={s.key}
                            stroke={s.color}
                            strokeWidth={2}
                            dot={false}
                            connectNulls
                        />
                    ))}

                    <Brush
                        dataKey="timestamp"
                        height={40}
                        stroke={theme.palette.primary.main}
                        fill={theme.palette.background.paper}
                        onChange={handleBrushChange}
                        startIndex={brushIndex?.startIndex}
                        endIndex={brushIndex?.endIndex}
                    />
                </LineChart>
            </ResponsiveContainer>
        </Box>
    );
});

StabilityChart.displayName = 'StabilityChart';

export default StabilityChart;
