import Box from '@mui/material/Box';
import CircularProgress from '@mui/material/CircularProgress';
import Typography from '@mui/material/Typography';
import { useTheme } from '@mui/material/styles';
import React from 'react';
import {
    Area,
    AreaChart,
    Bar,
    BarChart,
    Brush,
    CartesianGrid,
    Cell,
    Legend,
    Line,
    LineChart,
    Pie,
    PieChart,
    ReferenceLine,
    ResponsiveContainer,
    Tooltip,
    XAxis,
    YAxis
} from 'recharts';

export const CHART_COLORS = [
    '#3B82F6', // blue
    '#10B981', // green
    '#F59E0B', // amber
    '#EF4444', // red
    '#8B5CF6', // purple
    '#EC4899', // pink
    '#06B6D4', // cyan
    '#F97316', // orange
    '#6366F1', // indigo
    '#84CC16', // lime
];

export interface BaseChartProps {
    height?: number;
    showGrid?: boolean;
    showLegend?: boolean;
    showTooltip?: boolean;
    showBrush?: boolean;
    loading?: boolean;
    error?: string | null;
    emptyMessage?: string;
}

interface LoadingStateProps {
    height?: number;
}

const LoadingState: React.FC<LoadingStateProps> = ({ height = 300 }) => (
    <Box
        sx={{
            height,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            bgcolor: 'action.hover',
            borderRadius: 1
        }}
    >
        <CircularProgress size={40} />
    </Box>
);

interface EmptyStateProps {
    message?: string;
    height?: number;
}

const EmptyState: React.FC<EmptyStateProps> = ({ message = 'No hay datos disponibles', height = 300 }) => (
    <Box
        sx={{
            height,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            bgcolor: 'action.hover',
            borderRadius: 1
        }}
    >
        <Typography color="text.secondary">{message}</Typography>
    </Box>
);

interface ErrorStateProps {
    error?: string;
    height?: number;
}

const ErrorState: React.FC<ErrorStateProps> = ({ error = 'Error al cargar datos', height = 300 }) => (
    <Box
        sx={{
            height,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            bgcolor: 'error.light',
            borderRadius: 1
        }}
    >
        <Typography color="error">{error}</Typography>
    </Box>
);

export interface LineChartSeries {
    key: string;
    label: string;
    color?: string;
    hidden?: boolean;
}

export interface UnifiedLineChartProps extends BaseChartProps {
    data: Array<Record<string, unknown>>;
    series: LineChartSeries[];
    xKey: string;
    xLabel?: string;
    yLabel?: string;
    yDomain?: [number, number] | 'auto';
    referenceLines?: Array<{ value: number; color?: string; label?: string }>;
    onBrushChange?: (domain: { startIndex?: number; endIndex?: number }) => void;
    dualYAxis?: boolean;
    leftYKey?: string;
    rightYKey?: string;
    leftYLabel?: string;
    rightYLabel?: string;
    leftSeries?: LineChartSeries[];
    rightSeries?: LineChartSeries[];
}

export const UnifiedLineChart: React.FC<UnifiedLineChartProps> = ({
    height = 300,
    showGrid = true,
    showLegend = true,
    showTooltip = true,
    showBrush = false,
    loading = false,
    error = null,
    emptyMessage = 'No hay datos disponibles',
    data,
    series,
    xKey,
    xLabel,
    yLabel,
    yDomain,
    referenceLines = [],
    onBrushChange,
    dualYAxis = false,
    leftYKey: _leftYKey,
    rightYKey: _rightYKey,
    leftYLabel,
    rightYLabel,
    leftSeries,
    rightSeries
}) => {
    const theme = useTheme();

    if (loading) return <LoadingState height={height} />;
    if (error) return <ErrorState error={error} height={height} />;
    if (!data || data.length === 0) return <EmptyState message={emptyMessage} height={height} />;

    const handleBrushChange = (brushState: { startIndex?: number; endIndex?: number }) => {
        onBrushChange?.(brushState);
    };

    if (dualYAxis) {
        const left = leftSeries || series;
        const right = rightSeries || [];

        return (
            <Box sx={{ height, width: '100%' }}>
                <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={data} margin={{ top: 5, right: 60, left: 20, bottom: 5 }}>
                        {showGrid && <CartesianGrid strokeDasharray="3 3" stroke={theme.palette.divider} />}
                        <XAxis
                            dataKey={xKey}
                            tick={{ fontSize: 12 }}
                            tickFormatter={(value) => {
                                if (value instanceof Date) return new Date(value).toLocaleTimeString();
                                return String(value).slice(0, 8);
                            }}
                        />
                        {leftYLabel && <YAxis yAxisId="left" label={{ value: leftYLabel, angle: -90, position: 'insideLeft' }} />}
                        {rightYLabel && <YAxis yAxisId="right" orientation="right" label={{ value: rightYLabel, angle: 90, position: 'insideRight' }} />}
                        {showTooltip && <Tooltip />}
                        {showLegend && <Legend />}
                        {left.map((s, idx) => (
                            <Line
                                key={s.key}
                                yAxisId="left"
                                type="monotone"
                                dataKey={s.key}
                                name={s.label}
                                stroke={s.color || CHART_COLORS[idx % CHART_COLORS.length]}
                                strokeWidth={2}
                                dot={false}
                                hide={s.hidden}
                            />
                        ))}
                        {right.map((s, idx) => (
                            <Line
                                key={s.key}
                                yAxisId="right"
                                type="monotone"
                                dataKey={s.key}
                                name={s.label}
                                stroke={s.color || CHART_COLORS[(left.length + idx) % CHART_COLORS.length]}
                                strokeWidth={2}
                                dot={false}
                                hide={s.hidden}
                            />
                        ))}
                        {showBrush && (
                            <Brush
                                dataKey={xKey}
                                height={30}
                                stroke={theme.palette.primary.main}
                                fill={theme.palette.background.paper}
                                onChange={handleBrushChange}
                            />
                        )}
                    </LineChart>
                </ResponsiveContainer>
            </Box>
        );
    }

    return (
        <Box sx={{ height, width: '100%' }}>
            <ResponsiveContainer width="100%" height="100%">
                <LineChart data={data} margin={{ top: 5, right: 30, left: 20, bottom: 5 }}>
                    {showGrid && <CartesianGrid strokeDasharray="3 3" stroke={theme.palette.divider} />}
                    <XAxis
                        dataKey={xKey}
                        tick={{ fontSize: 12 }}
                        tickFormatter={(value) => {
                            if (value instanceof Date) return new Date(value).toLocaleTimeString();
                            return String(value).slice(0, 8);
                        }}
                    />
                    <YAxis domain={yDomain === 'auto' ? undefined : yDomain} />
                    {xLabel && <XAxis dataKey={xKey} type="category" label={{ value: xLabel, position: 'insideBottom', offset: -10 }} />}
                    {yLabel && <YAxis label={{ value: yLabel, angle: -90, position: 'insideLeft' }} />}
                    {showTooltip && <Tooltip />}
                    {showLegend && <Legend />}
                    {referenceLines.map((ref, idx) => (
                        <ReferenceLine
                            key={idx}
                            y={ref.value}
                            stroke={ref.color || theme.palette.error.main}
                            strokeDasharray="3 3"
                            label={ref.label}
                        />
                    ))}
                    {series.map((s, idx) => (
                        <Line
                            key={s.key}
                            type="monotone"
                            dataKey={s.key}
                            name={s.label}
                            stroke={s.color || CHART_COLORS[idx % CHART_COLORS.length]}
                            strokeWidth={2}
                            dot={false}
                            hide={s.hidden}
                        />
                    ))}
                    {showBrush && (
                        <Brush
                            dataKey={xKey}
                            height={30}
                            stroke={theme.palette.primary.main}
                            fill={theme.palette.background.paper}
                            onChange={handleBrushChange}
                        />
                    )}
                </LineChart>
            </ResponsiveContainer>
        </Box>
    );
};

export interface UnifiedAreaChartProps extends BaseChartProps {
    data: Array<Record<string, unknown>>;
    series: LineChartSeries[];
    xKey: string;
    xLabel?: string;
    yLabel?: string;
    yDomain?: [number, number] | 'auto';
}

export const UnifiedAreaChart: React.FC<UnifiedAreaChartProps> = ({
    height = 300,
    showGrid = true,
    showLegend = true,
    showTooltip = true,
    showBrush = false,
    loading = false,
    error = null,
    emptyMessage = 'No hay datos disponibles',
    data,
    series,
    xKey,
    xLabel,
    yLabel,
    yDomain
}) => {
    const theme = useTheme();

    if (loading) return <LoadingState height={height} />;
    if (error) return <ErrorState error={error} height={height} />;
    if (!data || data.length === 0) return <EmptyState message={emptyMessage} height={height} />;

    return (
        <Box sx={{ height, width: '100%' }}>
            <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={data} margin={{ top: 5, right: 30, left: 20, bottom: 5 }}>
                    {showGrid && <CartesianGrid strokeDasharray="3 3" stroke={theme.palette.divider} />}
                    <XAxis dataKey={xKey} tick={{ fontSize: 12 }} />
                    <YAxis domain={yDomain === 'auto' ? undefined : yDomain} />
                    {xLabel && <XAxis dataKey={xKey} type="category" label={{ value: xLabel, position: 'insideBottom', offset: -10 }} />}
                    {yLabel && <YAxis label={{ value: yLabel, angle: -90, position: 'insideLeft' }} />}
                    {showTooltip && <Tooltip />}
                    {showLegend && <Legend />}
                    {series.map((s, idx) => (
                        <Area
                            key={s.key}
                            type="monotone"
                            dataKey={s.key}
                            name={s.label}
                            stroke={s.color || CHART_COLORS[idx % CHART_COLORS.length]}
                            fill={s.color || CHART_COLORS[idx % CHART_COLORS.length]}
                            fillOpacity={0.3}
                        />
                    ))}
                    {showBrush && (
                        <Brush
                            dataKey={xKey}
                            height={30}
                            stroke={theme.palette.primary.main}
                            fill={theme.palette.background.paper}
                        />
                    )}
                </AreaChart>
            </ResponsiveContainer>
        </Box>
    );
};

export interface UnifiedBarChartProps extends BaseChartProps {
    data: Array<Record<string, unknown>>;
    dataKey: string;
    nameKey: string;
    nameLabel?: string;
    valueLabel?: string;
    color?: string;
    stacked?: boolean;
    bars?: Array<{ dataKey: string; name: string; color?: string }>;
}

export const UnifiedBarChart: React.FC<UnifiedBarChartProps> = ({
    height = 300,
    showGrid = true,
    showLegend = true,
    showTooltip = true,
    loading = false,
    error = null,
    emptyMessage = 'No hay datos disponibles',
    data,
    dataKey,
    nameKey,
    nameLabel,
    valueLabel,
    color,
    stacked = false,
    bars
}) => {
    const theme = useTheme();

    if (loading) return <LoadingState height={height} />;
    if (error) return <ErrorState error={error} height={height} />;
    if (!data || data.length === 0) return <EmptyState message={emptyMessage} height={height} />;

    if (bars) {
        return (
            <Box sx={{ height, width: '100%' }}>
                <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data} margin={{ top: 5, right: 30, left: 20, bottom: 5 }}>
                        {showGrid && <CartesianGrid strokeDasharray="3 3" stroke={theme.palette.divider} />}
                        <XAxis dataKey={nameKey} tick={{ fontSize: 12 }} />
                        <YAxis />
                        {nameLabel && <XAxis dataKey={nameKey} type="category" label={{ value: nameLabel, position: 'insideBottom', offset: -10 }} />}
                        {valueLabel && <YAxis label={{ value: valueLabel, angle: -90, position: 'insideLeft' }} />}
                        {showTooltip && <Tooltip />}
                        {showLegend && <Legend />}
                        {bars.map((bar, idx) => (
                            <Bar
                                key={bar.dataKey}
                                dataKey={bar.dataKey}
                                name={bar.name}
                                fill={bar.color || CHART_COLORS[idx % CHART_COLORS.length]}
                                stackId={stacked ? 'stack' : undefined}
                            />
                        ))}
                    </BarChart>
                </ResponsiveContainer>
            </Box>
        );
    }

    return (
        <Box sx={{ height, width: '100%' }}>
            <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data} margin={{ top: 5, right: 30, left: 20, bottom: 5 }}>
                    {showGrid && <CartesianGrid strokeDasharray="3 3" stroke={theme.palette.divider} />}
                    <XAxis dataKey={nameKey} tick={{ fontSize: 12 }} />
                    <YAxis />
                    {nameLabel && <XAxis dataKey={nameKey} type="category" label={{ value: nameLabel, position: 'insideBottom', offset: -10 }} />}
                    {valueLabel && <YAxis label={{ value: valueLabel, angle: -90, position: 'insideLeft' }} />}
                    {showTooltip && <Tooltip />}
                    {showLegend && <Legend />}
                    <Bar
                        dataKey={dataKey}
                        fill={color || theme.palette.primary.main}
                    />
                </BarChart>
            </ResponsiveContainer>
        </Box>
    );
};

export interface PieChartItem {
    name: string;
    value: number;
    color?: string;
}

export interface UnifiedPieChartProps extends BaseChartProps {
    data: PieChartItem[];
    showLabels?: boolean;
    innerRadius?: number;
    outerRadius?: number;
}

export const UnifiedPieChart: React.FC<UnifiedPieChartProps> = ({
    height = 300,
    showLegend = true,
    showTooltip = true,
    showLabels = true,
    innerRadius = 0,
    outerRadius = 100,
    loading = false,
    error = null,
    emptyMessage = 'No hay datos disponibles',
    data
}) => {
    const theme = useTheme();

    if (loading) return <LoadingState height={height} />;
    if (error) return <ErrorState error={error} height={height} />;
    if (!data || data.length === 0) return <EmptyState message={emptyMessage} height={height} />;

    return (
        <Box sx={{ height, width: '100%' }}>
            <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                    <Pie
                        data={data}
                        dataKey="value"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        innerRadius={innerRadius}
                        outerRadius={outerRadius}
                        label={showLabels}
                        labelLine={showLabels}
                    >
                        {data.map((entry, index) => (
                            <Cell
                                key={`cell-${index}`}
                                fill={entry.color || CHART_COLORS[index % CHART_COLORS.length]}
                            />
                        ))}
                    </Pie>
                    {showTooltip && <Tooltip />}
                    {showLegend && (
                        <Legend
                            formatter={(value) => <span style={{ color: theme.palette.text.primary }}>{value}</span>}
                        />
                    )}
                </PieChart>
            </ResponsiveContainer>
        </Box>
    );
};

export default {
    LineChart: UnifiedLineChart,
    AreaChart: UnifiedAreaChart,
    BarChart: UnifiedBarChart,
    PieChart: UnifiedPieChart
};
