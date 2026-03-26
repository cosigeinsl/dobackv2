import DownloadIcon from '@mui/icons-material/Download';
import { Box, Button, Card, CardContent, Chip, CircularProgress, Grid, Typography } from '@mui/material';
import axios from 'axios';
import React, { useState } from 'react';
import { useParams } from 'react-router-dom';
import { STABILITY_ENDPOINTS } from '../config/api';
import { Brush, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useAuth } from '../contexts/AuthContext';
import { useStabilityExport } from '../hooks/useStabilityExport';
import { useStabilitySession } from '../hooks/useStabilitySession';
import { t } from "../i18n";
import { StabilityEvent } from '../types/stability';
import { getMetricColor } from '../utils/colors';
import { formatDate } from '../utils/format';

interface _StabilityMeasurement {
    timestamp: number;
    ltr: number;
    ssf: number;
    drs: number;
    roll: number;
    pitch: number;
    yaw: number;
    ax: number;
    ay: number;
    az: number;
    gx: number;
    gy: number;
    gz: number;
    accmag: number;
    si: number;
}

interface StabilitySessionProps {
    events: StabilityEvent[];
}

export const StabilitySession: React.FC<StabilitySessionProps> = ({ events }) => {
    const { sessionId } = useParams<{ sessionId: string }>();
    const { data: sessionData, isLoading, error } = useStabilitySession(sessionId ?? '');
    const { mutate: exportReport, isPending: isExporting } = useStabilityExport();
    const [zoomDomain, setZoomDomain] = useState<[number, number] | undefined>(undefined);
    const { isAdmin } = useAuth();
    const [regenLoading, setRegenLoading] = useState(false);
    const [regenFeedback, setRegenFeedback] = useState<string | null>(null);

    if (isLoading) {
        return (
            <div className="flex justify-center items-center h-64">
                <CircularProgress size={48} />
            </div>
        );
    }

    if (error || !sessionData) {
        return (
            <Card className="max-w-4xl mx-auto">
                <CardContent>
                    <div className="text-center text-red-500">
                        {t('error_al_cargar_los_datos_de_la_sesion')}
                    </div>
                </CardContent>
            </Card>
        );
    }

    const { measurements } = sessionData.data;

    const handleExport = () => {
        exportReport({ sessionId: sessionId ?? '' }, {
            onSuccess: (blob) => {
                const url = window.URL.createObjectURL(blob);
                const link = document.createElement('a');
                link.href = url;
                link.setAttribute('download', `stability-report-${sessionId}.pdf`);
                document.body.appendChild(link);
                link.click();
                link.remove();
            },
        });
    };

    const formatTooltipValue = (value: number) => {
        if (value === null || value === undefined || isNaN(value)) return 'N/A';
        return value.toFixed(2);
    };

    const handleBrushChange = (newDomain: { startIndex?: number; endIndex?: number } | null) => {
        if (newDomain && newDomain.startIndex !== undefined && newDomain.endIndex !== undefined) {
            const start = measurements[newDomain.startIndex].timestamp;
            const end = measurements[newDomain.endIndex].timestamp;
            setZoomDomain([start, end]);
        }
    };

    const getStatusColor = (event: StabilityEvent) => {
        if (event.resolved) return 'green';
        if (event.acknowledged) return 'orange';
        return 'red';
    };

    const getStatusText = (event: StabilityEvent) => {
        if (event.resolved) return 'RESOLVED';
        if (event.acknowledged) return 'ACKNOWLEDGED';
        return 'ACTIVE';
    };

    const handleRegenerarEventos = async () => {
        setRegenLoading(true);
        setRegenFeedback(null);
        try {
            const res = await axios.post(STABILITY_ENDPOINTS.REGENERATE_EVENTS(sessionId));
            setRegenFeedback(`Eventos regenerados: ${res.data.eventsCount}`);
        } catch (err: unknown) {
            // Axios errors tienen .response?.data?.error; usamos acceso seguro con unknown
            const axiosErr = err as { response?: { data?: { error?: string } } };
            setRegenFeedback(axiosErr.response?.data?.error || 'Error al regenerar eventos');
        } finally {
            setRegenLoading(false);
        }
    };

    return (
        <div className="max-w-7xl mx-auto p-4">
            <div className="flex justify-between items-center mb-4">
                <h1 className="text-2xl font-bold">{t('sesion_de_estabilidad_1')}</h1>
                <div className="flex gap-2">
                    <Button
                        variant="contained"
                        startIcon={isExporting ? <CircularProgress size={16} color="inherit" /> : <DownloadIcon />}
                        onClick={handleExport}
                        disabled={isExporting}
                    >
                        {t('exportar_informe_1')}
                    </Button>
                    {isAdmin() && (
                        <Button
                            variant="outlined"
                            color="error"
                            disabled={regenLoading}
                            onClick={handleRegenerarEventos}
                            startIcon={regenLoading ? <CircularProgress size={16} color="inherit" /> : undefined}
                        >
                            {regenLoading ? 'Regenerando...' : 'Regenerar eventos'}
                        </Button>
                    )}
                </div>
            </div>
            {regenFeedback && (
                <div className="mb-2 text-center text-blue-600">{regenFeedback}</div>
            )}

            <Grid container spacing={1} className="mb-4">
                <Grid item xs={3}>
                    <Card>
                        <CardContent>
                            <Box>
                                <Typography variant="caption">LTR</Typography>
                                <Typography variant="h6" style={{ color: getMetricColor('ltr', measurements[measurements.length - 1]?.ltr || 0) }}>
                                    {(measurements[measurements.length - 1]?.ltr || 0).toFixed(3)}
                                </Typography>
                            </Box>
                        </CardContent>
                    </Card>
                </Grid>
                <Grid item xs={3}>
                    <Card>
                        <CardContent>
                            <Box>
                                <Typography variant="caption">SSF</Typography>
                                <Typography variant="h6" style={{ color: getMetricColor('ssf', measurements[measurements.length - 1]?.ssf || 0) }}>
                                    {(measurements[measurements.length - 1]?.ssf || 0).toFixed(3)}
                                </Typography>
                            </Box>
                        </CardContent>
                    </Card>
                </Grid>
                <Grid item xs={3}>
                    <Card>
                        <CardContent>
                            <Box>
                                <Typography variant="caption">DRS</Typography>
                                <Typography variant="h6" style={{ color: getMetricColor('drs', measurements[measurements.length - 1]?.drs || 0) }}>
                                    {(measurements[measurements.length - 1]?.drs || 0).toFixed(3)}
                                </Typography>
                            </Box>
                        </CardContent>
                    </Card>
                </Grid>
                <Grid item xs={3}>
                    <Card>
                        <CardContent>
                            <Box>
                                <Typography variant="caption">RSC</Typography>
                                <Typography variant="h6" style={{ color: getMetricColor('rsc', measurements[measurements.length - 1]?.si || 0) }}>
                                    {(measurements[measurements.length - 1]?.si || 0).toFixed(3)}
                                </Typography>
                            </Box>
                        </CardContent>
                    </Card>
                </Grid>
            </Grid>

            <Grid container spacing={1}>
                <Grid item xs={8}>
                    <Card className="mb-4">
                        <CardContent>
                        <Typography variant="subtitle1" gutterBottom>Métricas de Estabilidad</Typography>
                        <div style={{ width: '100%', height: 300 }}>
                            <ResponsiveContainer>
                                <LineChart
                                    data={measurements}
                                    margin={{ top: 5, right: 30, left: 20, bottom: 5 }}
                                >
                                    <CartesianGrid strokeDasharray="3 3" />
                                    <XAxis
                                        dataKey="timestamp"
                                        tickFormatter={(value) => new Date(value).toLocaleTimeString()}
                                        domain={zoomDomain}
                                        allowDataOverflow={true}
                                    />
                                    <YAxis />
                                    <Tooltip
                                        labelFormatter={(value) => new Date(value).toLocaleString()}
                                        formatter={(value: number) => formatTooltipValue(value)}
                                    />
                                    <Line
                                        type="monotone"
                                        dataKey="ltr"
                                        stroke="#8884d8"
                                        name="LTR"
                                        dot={false}
                                        isAnimationActive={false}
                                    />
                                    <Line
                                        type="monotone"
                                        dataKey="ssf"
                                        stroke="#82ca9d"
                                        name="SSF"
                                        dot={false}
                                        isAnimationActive={false}
                                    />
                                    <Line
                                        type="monotone"
                                        dataKey="drs"
                                        stroke="#ffc658"
                                        name="DRS"
                                        dot={false}
                                        isAnimationActive={false}
                                    />
                                    <Line
                                        type="monotone"
                                        dataKey="roll"
                                        stroke="#ff7300"
                                        name="Roll"
                                        dot={false}
                                        isAnimationActive={false}
                                    />
                                    <Line
                                        type="monotone"
                                        dataKey="pitch"
                                        stroke="#00C49F"
                                        name="Pitch"
                                        dot={false}
                                        isAnimationActive={false}
                                    />
                                    <Brush
                                        dataKey="timestamp"
                                        height={30}
                                        stroke="#8884d8"
                                        onChange={handleBrushChange}
                                        tickFormatter={(value) => new Date(value).toLocaleTimeString()}
                                    />
                                </LineChart>
                            </ResponsiveContainer>
                        </div>
                        </CardContent>
                    </Card>
                </Grid>
                <Grid item xs={4}>
                    <Card className="h-full">
                        <CardContent>
                        <Typography variant="subtitle1" gutterBottom>Eventos</Typography>
                        <div className="grid grid-cols-1 gap-2 max-h-[300px] overflow-y-auto">
                            {events.map((event: StabilityEvent, index: number) => (
                                <div key={(event as { id?: string }).id ?? `event-${event.timestamp}-${index}`} className="bg-gray-50 rounded p-2 hover:bg-gray-100 transition-colors">
                                    <div className="flex justify-between items-start mb-1">
                                        <Chip label={getStatusText(event)} size="small" style={{ backgroundColor: getStatusColor(event), color: '#fff' }} />
                                        <span className="text-gray-500 text-xs">
                                            {formatDate(new Date(event.timestamp).toISOString())}
                                        </span>
                                    </div>
                                    <p className="text-sm mb-1 line-clamp-2">{event.message}</p>
                                    <div className="text-xs text-gray-500">
                                        <p>{t('ltr_4')}{event.metrics?.ltr != null ? event.metrics.ltr.toFixed(2) : '-'}</p>
                                        <p>{t('ssf_2')}{event.metrics?.ssf != null ? event.metrics.ssf.toFixed(2) : '-'}</p>
                                        <p>{t('drs_2')}{event.metrics?.drs != null ? event.metrics.drs.toFixed(2) : '-'}</p>
                                    </div>
                                </div>
                            ))}
                        </div>
                        </CardContent>
                    </Card>
                </Grid>
            </Grid>
        </div>
    );
}; 