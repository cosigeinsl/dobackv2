/**
 * M4-2: Tab Tendencias — series temporales desde GET /api/trends/kpis.
 * Gráficas con datos reales; filtro de período 30/90/365 días.
 */

import Box from '@mui/material/Box';
import FormControl from '@mui/material/FormControl';
import MenuItem from '@mui/material/MenuItem';
import Paper from '@mui/material/Paper';
import Select from '@mui/material/Select';
import Typography from '@mui/material/Typography';
import React, { useCallback, useEffect, useState } from 'react';
import { toast } from 'react-hot-toast';
import {
    CartesianGrid,
    Legend,
    Line,
    LineChart,
    ResponsiveContainer,
    Tooltip,
    XAxis,
    YAxis,
} from 'recharts';
import { usePDFExportContext } from '../../contexts/PDFExportContext';
import { apiService } from '../../services/api';
import {
    enhancedPDFExportService,
    type EnhancedKPIData,
    type EnhancedTabExportData,
    type EnhancedTableData,
    type PDFSection
} from '../../services/enhancedPDFExportService';
import { logger } from '../../utils/logger';

const PERIODS = [30, 90, 365] as const;

interface TrendsKpiPoint {
    date: string;
    totalTimeOperational: number;
    totalTimeInPark: number;
    totalTimeInWorkshop: number;
    totalDistanceKm: number;
    totalEvents: number;
    clave0Minutes: number;
    clave1Minutes: number;
    clave2Minutes: number;
    clave3Minutes: number;
    clave4Minutes: number;
    clave5Minutes: number;
}

interface TrendsKpisResponse {
    success: boolean;
    period?: number;
    from?: string;
    to?: string;
    series?: TrendsKpiPoint[];
}

const formatMinutes = (mins: number) => {
    if (mins < 60) return `${Math.round(mins)} min`;
    const h = Math.floor(mins / 60);
    const m = Math.round(mins % 60);
    return m ? `${h}h ${m}m` : `${h}h`;
};

export const TrendsTab: React.FC = () => {
    const [period, setPeriod] = useState<number>(30);
    const [series, setSeries] = useState<TrendsKpiPoint[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const fetchTrends = useCallback(async (p: number) => {
        setLoading(true);
        setError(null);
        try {
            const res = await apiService.get<TrendsKpisResponse>(`/api/trends/kpis?period=${p}`);
            const data = res.data ?? res;
            if (data.success && Array.isArray(data.series)) {
                setSeries(data.series);
            } else {
                setSeries([]);
            }
        } catch (e: unknown) {
            let msg = 'Error cargando tendencias';
            if (e instanceof Error && e.message) {
                msg = e.message;
            } else if (e && typeof e === 'object' && 'message' in e) {
                const raw = (e as { message: unknown }).message;
                if (typeof raw === 'string' && raw.length > 0) msg = raw;
                else if (raw != null) msg = String(raw);
            }
            logger.error('TrendsTab fetch error', { error: msg });
            setError(msg);
            setSeries([]);
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        fetchTrends(period);
    }, [period, fetchTrends]);

    const { registerExportFunction, unregisterExportFunction, setIsExporting } = usePDFExportContext();

    useEffect(() => {
        const handleExportPDF = async () => {
            if (series.length === 0) {
                toast.error('No hay datos de tendencias para exportar. Seleccione un período con datos.');
                return;
            }
            setIsExporting(true);
            try {
                const totalKm = series.reduce((a, s) => a + s.totalDistanceKm, 0);
                const totalEvents = series.reduce((a, s) => a + s.totalEvents, 0);
                const avgTimeOp = series.length > 0
                    ? series.reduce((a, s) => a + s.totalTimeOperational, 0) / series.length / 60
                    : 0;
                const kpis: EnhancedKPIData[] = [
                    { title: 'Período', value: `${period} días`, description: 'Ventana temporal analizada', icon: '📅', category: 'info' },
                    { title: 'Total km', value: totalKm.toFixed(1), unit: 'km', description: 'Distancia acumulada', icon: '🛣️', category: 'info' },
                    { title: 'Tiempo operacional medio', value: formatMinutes(avgTimeOp * 60), description: 'Promedio por día', icon: '⏱️', category: 'info' },
                    { title: 'Total eventos', value: totalEvents, description: 'Eventos en el período', icon: '⚠️', category: totalEvents > 0 ? 'warning' : 'success' }
                ];
                const tableRows = series.slice(0, 50).map((s) => [
                    s.date,
                    s.totalDistanceKm.toFixed(1),
                    formatMinutes(s.totalTimeOperational / 60),
                    String(s.totalEvents),
                    formatMinutes(s.clave2Minutes + s.clave5Minutes)
                ]);
                const tables: EnhancedTableData[] = [{
                    title: 'Serie temporal de KPIs',
                    headers: ['Fecha', 'Km', 'Tiempo op.', 'Eventos', 'Claves 2+5'],
                    rows: tableRows,
                    footerText: `Mostrando ${Math.min(50, series.length)} de ${series.length} días`,
                    columnWidths: [35, 25, 35, 20, 35]
                }];
                const sections: PDFSection[] = [{
                    title: 'Resumen ejecutivo',
                    type: 'analysis',
                    content: `Tendencias de los últimos ${period} días: ${totalKm.toFixed(0)} km totales, ${totalEvents} eventos y un promedio de ${formatMinutes(avgTimeOp * 60)} de tiempo operacional por día.`
                }];
                const exportData: EnhancedTabExportData = {
                    tabName: 'Tendencias KPIs',
                    tabIndex: 6,
                    subtitle: `Últimos ${period} días · ${new Date().toLocaleString('es-ES')}`,
                    description: 'Evolución temporal de indicadores clave.',
                    kpis,
                    sections,
                    tables,
                    filters: { dateRange: undefined }
                };
                await enhancedPDFExportService.generateEnhancedTabPDF(exportData);
                logger.info('PDF de Tendencias generado exitosamente');
            } catch (err) {
                logger.error('Error generando PDF de Tendencias', { error: err });
                toast.error('Error al exportar PDF de tendencias');
                throw err;
            } finally {
                setIsExporting(false);
            }
        };
        registerExportFunction(handleExportPDF);
        return () => unregisterExportFunction();
    }, [series, period, registerExportFunction, unregisterExportFunction, setIsExporting]);

    const chartData = series.map((s) => ({
        ...s,
        totalTimeOperationalMin: s.totalTimeOperational / 60,
        dateShort: s.date.slice(0, 7), // YYYY-MM para agrupar si hay muchos puntos
    }));

    return (
        <Box sx={{ p: 2, width: '100%' }} data-tour="tendencias-content">
            <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 2, flexWrap: 'wrap', gap: 1 }}>
                <Typography variant="h6" color="text.primary">
                    Tendencias KPIs
                </Typography>
                <FormControl size="small" sx={{ minWidth: 120 }}>
                    <Select
                        value={period}
                        onChange={(e) => setPeriod(Number(e.target.value))}
                        displayEmpty
                        aria-label="Período en días"
                    >
                        {PERIODS.map((d) => (
                            <MenuItem key={d} value={d}>
                                Últimos {d} días
                            </MenuItem>
                        ))}
                    </Select>
                </FormControl>
            </Box>

            {error && (
                <Typography color="error" sx={{ mb: 2 }}>
                    {error}
                </Typography>
            )}

            {loading && (
                <Typography color="text.secondary">Cargando...</Typography>
            )}

            {!loading && !error && chartData.length === 0 && (
                <Typography color="text.secondary">No hay datos de KPIs para el período seleccionado.</Typography>
            )}

            {!loading && chartData.length > 0 && (
                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                    <Paper variant="outlined" sx={{ p: 2 }}>
                        <Typography variant="subtitle2" color="text.secondary" gutterBottom>
                            Distancia (km) por día
                        </Typography>
                        <ResponsiveContainer width="100%" height={280}>
                            <LineChart data={chartData} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
                                <CartesianGrid strokeDasharray="3 3" />
                                <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                                <YAxis tick={{ fontSize: 11 }} />
                                <Tooltip formatter={(v: number) => [v?.toFixed(1) ?? 0, 'km']} labelFormatter={(l) => l} />
                                <Legend />
                                <Line type="monotone" dataKey="totalDistanceKm" name="Km" stroke="#0ea5e9" strokeWidth={2} dot={false} />
                            </LineChart>
                        </ResponsiveContainer>
                    </Paper>

                    <Paper variant="outlined" sx={{ p: 2 }}>
                        <Typography variant="subtitle2" color="text.secondary" gutterBottom>
                            Tiempo operacional (min) por día
                        </Typography>
                        <ResponsiveContainer width="100%" height={280}>
                            <LineChart data={chartData} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
                                <CartesianGrid strokeDasharray="3 3" />
                                <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                                <YAxis tick={{ fontSize: 11 }} tickFormatter={(v) => (v >= 60 ? `${Math.round(v / 60)}h` : `${v}`)} />
                                <Tooltip formatter={(v: number) => [formatMinutes(v), 'Tiempo']} labelFormatter={(l) => l} />
                                <Legend />
                                <Line type="monotone" dataKey="totalTimeOperationalMin" name="Operacional (min)" stroke="#22c55e" strokeWidth={2} dot={false} />
                            </LineChart>
                        </ResponsiveContainer>
                    </Paper>

                    <Paper variant="outlined" sx={{ p: 2 }}>
                        <Typography variant="subtitle2" color="text.secondary" gutterBottom>
                            Eventos por día
                        </Typography>
                        <ResponsiveContainer width="100%" height={280}>
                            <LineChart data={chartData} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
                                <CartesianGrid strokeDasharray="3 3" />
                                <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                                <YAxis tick={{ fontSize: 11 }} />
                                <Tooltip formatter={(v: number) => [v ?? 0, 'Eventos']} labelFormatter={(l) => l} />
                                <Legend />
                                <Line type="monotone" dataKey="totalEvents" name="Eventos" stroke="#f59e0b" strokeWidth={2} dot={false} />
                            </LineChart>
                        </ResponsiveContainer>
                    </Paper>
                </Box>
            )}
        </Box>
    );
};

export default TrendsTab;
