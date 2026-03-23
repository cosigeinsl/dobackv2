import RestartAltIcon from '@mui/icons-material/RestartAlt';
import Box from '@mui/material/Box';
import IconButton from '@mui/material/IconButton';
import Paper from '@mui/material/Paper';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { useTheme } from '@mui/material/styles';
import { forwardRef, useCallback, useEffect, useMemo, useState } from 'react';
import {
    Brush,
    CartesianGrid,
    Legend,
    Line,
    LineChart,
    ResponsiveContainer,
    Tooltip,
    XAxis,
    YAxis
} from 'recharts';
import { TelemetryDataPoint, TelemetryVariableGroup } from '../types/telemetry';

export interface TelemetryChartProps {
    data: TelemetryDataPoint[];
    selectedVariables: Record<keyof TelemetryDataPoint, boolean>;
    variableGroups: TelemetryVariableGroup[];
    onHover: (point: TelemetryDataPoint | null) => void;
    handleVariableChange: (variable: keyof TelemetryDataPoint) => void;
    onZoomChange?: (zoom: { x: number, y: number } | null) => void;
    initialZoom?: { x: number, y: number } | null;
}

const TelemetryChart = forwardRef<unknown, TelemetryChartProps>(({
    data,
    selectedVariables,
    variableGroups,
    onHover,
    handleVariableChange: _handleVariableChange,
    onZoomChange,
    initialZoom
}, ref) => {
    const theme = useTheme();
    const [brushIndex, setBrushIndex] = useState<{ startIndex?: number; endIndex?: number } | null>(null);
    const [_zoom, setZoom] = useState(initialZoom || null);

    const chartData = useMemo(() => {
        return data.map(point => {
            const result: Record<string, unknown> = {
                timestamp: new Date(point.timestamp).toLocaleTimeString(),
                timestampRaw: point.timestamp
            };
            
            variableGroups.forEach(group => {
                group.variables.forEach(variable => {
                    if (selectedVariables[variable as keyof TelemetryDataPoint]) {
                        const v = point[variable];
                        result[variable] = typeof v === 'number' && !Number.isNaN(v) ? v : null;
                    }
                });
            });
            
            return result;
        });
    }, [data, selectedVariables, variableGroups]);

    const series = useMemo(() => {
        return variableGroups.flatMap((group, groupIdx) =>
            group.variables
                .filter((variable): boolean => selectedVariables[variable as keyof TelemetryDataPoint])
                .map((variable, varIdx) => ({
                    key: variable,
                    label: variable,
                    color: group.color || `hsl(${(groupIdx * 60 + varIdx * 30) % 360}, 70%, 50%)`,
                    yAxisId: 'y'
                }))
        );
    }, [variableGroups, selectedVariables]);

    const handleBrushChange = useCallback((brushState: { startIndex?: number; endIndex?: number }) => {
        setBrushIndex(brushState);
        const zoomLevel = brushState.startIndex !== undefined && brushState.endIndex !== undefined
            ? (brushState.endIndex - brushState.startIndex) / data.length
            : 1;
        setZoom({ x: zoomLevel, y: 1 });
        onZoomChange?.({ x: zoomLevel, y: 1 });
    }, [data.length, onZoomChange]);

    const handleResetZoom = useCallback(() => {
        setBrushIndex(null);
        setZoom(null);
        onZoomChange?.(null);
    }, [onZoomChange]);

    useEffect(() => {
        if (ref && typeof ref === 'object' && 'current' in ref) {
            (ref as React.MutableRefObject<unknown>).current = { resetZoom: handleResetZoom };
        }
    }, [ref, handleResetZoom]);

    const handleMouseMove = useCallback((state: { activePayload?: Array<{ payload: Record<string, unknown> }> }) => {
        if (state?.activePayload && state.activePayload.length > 0) {
            const payload = state.activePayload[0].payload;
            const timestamp = payload.timestampRaw as number;
            const point = data.find(d => d.timestamp === timestamp);
            if (point) onHover(point);
        } else {
            onHover(null);
        }
    }, [data, onHover]);

    return (
        <Box sx={{ position: 'relative', height: 400 }}>
            <Stack
                direction="row"
                spacing={1}
                sx={{ position: 'absolute', top: 8, right: 8, zIndex: 10 }}
            >
                <IconButton
                    onClick={handleResetZoom}
                    size="small"
                    sx={{ bgcolor: 'background.paper', boxShadow: 1 }}
                >
                    <RestartAltIcon />
                </IconButton>
            </Stack>
            <ResponsiveContainer width="100%" height="100%">
                <LineChart
                    data={chartData}
                    margin={{ top: 5, right: 30, left: 20, bottom: 60 }}
                    onMouseMove={handleMouseMove}
                >
                    <CartesianGrid strokeDasharray="3 3" stroke={theme.palette.divider} />
                    <XAxis
                        dataKey="timestamp"
                        tick={{ fontSize: 10 }}
                        interval="preserveStartEnd"
                    />
                    <YAxis
                        yAxisId="y"
                        label={{ value: 'Valor', angle: -90, position: 'insideLeft' }}
                    />
                    <Tooltip
                        formatter={(value: unknown) => [String(value), '']}
                        labelFormatter={(label) => `Tiempo: ${label}`}
                    />
                    <Legend />
                    {series.map((s, idx) => (
                        <Line
                            key={s.key}
                            yAxisId={s.yAxisId}
                            type="monotone"
                            dataKey={s.key}
                            name={s.label}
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

TelemetryChart.displayName = 'TelemetryChart';

export default TelemetryChart;
