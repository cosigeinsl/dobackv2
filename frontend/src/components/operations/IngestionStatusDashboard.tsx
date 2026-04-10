/**
 * Pipeline Audit Dashboard — Ingestion Status (v3)
 *
 * Consume /api/processing-tracking/* con soporte completo:
 *  - Date range filtering (presets + custom)
 *  - Server-side pagination
 *  - Filters: vehicle, status, fileType
 *  - Group-level view by metadata.groupKey
 *  - Per-phase timing in expanded detail
 *  - Recharts trends (hourly + daily)
 *  - Vehicle performance cards
 *  - Health assessment
 *
 * Auto-refresh cada 30s.
 */

import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import ButtonGroup from '@mui/material/ButtonGroup';
import Chip from '@mui/material/Chip';
import CircularProgress from '@mui/material/CircularProgress';
import Collapse from '@mui/material/Collapse';
import Container from '@mui/material/Container';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import Divider from '@mui/material/Divider';
import FormControl from '@mui/material/FormControl';
import Grid from '@mui/material/Grid';
import IconButton from '@mui/material/IconButton';
import InputLabel from '@mui/material/InputLabel';
import LinearProgress from '@mui/material/LinearProgress';
import MenuItem from '@mui/material/MenuItem';
import Paper from '@mui/material/Paper';
import Select from '@mui/material/Select';
import Snackbar from '@mui/material/Snackbar';
import Stack from '@mui/material/Stack';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TablePagination from '@mui/material/TablePagination';
import TableRow from '@mui/material/TableRow';
import TextField from '@mui/material/TextField';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import RefreshIcon from '@mui/icons-material/Refresh';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import ExpandLessIcon from '@mui/icons-material/ExpandLess';
import DirectionsCarIcon from '@mui/icons-material/DirectionsCar';
import FolderIcon from '@mui/icons-material/Folder';
import DownloadIcon from '@mui/icons-material/Download';
import FileDownloadIcon from '@mui/icons-material/FileDownload';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { exportToExcel } from '../../utils/excelExport';
import { logger } from '../../utils/logger';
import {
    BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip,
    ResponsiveContainer, Legend, AreaChart, Area, Line
} from 'recharts';
import {
    DashboardFilters,
    PaginatedEventsResponse,
    ProcessingEventDTO,
    ProcessingFileType,
    ProcessingHealth,
    ProcessingStats,
    ProcessingStatus,
    processingTrackingApi
} from '../../api/processingTracking';

/* ─── Extracted modules ─── */
import {
    DATE_PRESETS,
    DatePreset,
    DEFAULT_PAGE_SIZE,
    FILE_TYPE_COLORS,
    GROUP_STATUS_COLORS,
    GROUP_STATUS_LABELS,
    HEALTH_COLORS,
    HEALTH_ICONS,
    STATUS_COLORS,
    TH,
} from './ingestionTypes';
import {
    exportToPDF,
    formatDuration,
    formatNumber,
    formatTimestamp,
    getDateRange,
    groupEventsByGroupKey,
} from './ingestionUtils';
import { MetricBox, PipelineStepper, StatCard } from './IngestionComponents';
import { MetadataDetail } from './IngestionMetadataDetail';
import { SessionDebugDialog } from './IngestionSessionDebugDialog';

/* ─── Props ─── */
interface Props {
    organizationId?: string;
}

/* ─── Main component ─── */
export const IngestionStatusDashboard: React.FC<Props> = ({ organizationId }) => {
    const [stats, setStats] = useState<ProcessingStats | null>(null);
    const [health, setHealth] = useState<ProcessingHealth | null>(null);
    const [events, setEvents] = useState<ProcessingEventDTO[]>([]);
    const [totalEvents, setTotalEvents] = useState(0);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [lastRefresh, setLastRefresh] = useState<Date | null>(null);
    const [expandedGroups, setExpandedGroups] = useState<Set<string>>(new Set());

    // Filters
    const [datePreset, setDatePreset] = useState<DatePreset>('7d');
    const [vehicleFilter, setVehicleFilter] = useState<string>('');
    const [statusFilter, setStatusFilter] = useState<string>('');
    const [fileTypeFilter, setFileTypeFilter] = useState<string>('');

    // Custom date range
    const [customStartDate, setCustomStartDate] = useState<string>('');
    const [customEndDate, setCustomEndDate] = useState<string>('');
    const [showCustomDatePicker, setShowCustomDatePicker] = useState(false);

    // Reprocessing state
    const [reprocessingFileId, setReprocessingFileId] = useState<string | null>(null);

    // Historical metrics state
    const [weeklyTrends, setWeeklyTrends] = useState<Array<{ week: string; startDate: string; endDate: string; processed: number; failed: number; successRate: number }>>([]);
    const [monthlyTrends, setMonthlyTrends] = useState<Array<{ month: string; monthNum: number; processed: number; failed: number; successRate: number }>>([]);
    const [yoyComparison, setYoyComparison] = useState<{
        year1: { year: number; total: number; successRate: number; avgProcessingTime: number };
        year2: { year: number; total: number; successRate: number; avgProcessingTime: number };
        comparison: { processedChange: number; successRateChange: number };
    } | null>(null);
    const [historicalLoading, setHistoricalLoading] = useState(false);
    const [selectedHistoricalView, setSelectedHistoricalView] = useState<'weekly' | 'monthly' | 'yoy'>('weekly');

    // Active ingestion jobs state
    const [activeJobs, setActiveJobs] = useState<Array<{
        id: string;
        fileName: string;
        status: string;
        progress?: number;
        createdAt: string;
    }>>([]);

    // Snackbar for alerts
    const [snackbar, setSnackbar] = useState<{
        open: boolean;
        message: string;
        severity: 'success' | 'error' | 'warning' | 'info';
    }>({ open: false, message: '', severity: 'info' });

    // Debug dialog state (para datos crudos de sesión)
    const [debugDialog, setDebugDialog] = useState<{
        open: boolean;
        sessionId: string | null;
        loading: boolean;
        data: unknown | null;
    }>({ open: false, sessionId: null, loading: false, data: null });

    // Función para cargar datos crudos de sesión (pasada a MetadataDetail)
    const loadSessionRawData = useCallback(async (sessionId: string) => {
        setDebugDialog({ open: true, sessionId, loading: true, data: null });
        try {
            const res = await processingTrackingApi.getSessionRawData(sessionId);
            setDebugDialog(prev => ({ ...prev, loading: false, data: res.data }));
        } catch (err) {
            setDebugDialog(prev => ({ ...prev, loading: false, data: { error: 'Error cargando datos' } }));
        }
    }, []);

    // Pagination
    const [page, setPage] = useState(0); // MUI uses 0-based
    const [rowsPerPage, setRowsPerPage] = useState(DEFAULT_PAGE_SIZE);

    const buildFilters = useCallback((): DashboardFilters => {
        let range: { startDate?: string; endDate?: string } = {};

        if (datePreset === 'custom') {
            range = {
                startDate: customStartDate ? new Date(customStartDate).toISOString() : undefined,
                endDate: customEndDate ? new Date(customEndDate + 'T23:59:59').toISOString() : undefined
            };
        } else {
            range = getDateRange(datePreset);
        }

        return {
            ...range,
            ...(vehicleFilter && { vehicleId: vehicleFilter }),
            ...(statusFilter && { status: statusFilter as ProcessingStatus }),
            ...(fileTypeFilter && { fileType: fileTypeFilter as ProcessingFileType })
        };
    }, [datePreset, customStartDate, customEndDate, vehicleFilter, statusFilter, fileTypeFilter]);

    // Show alert when health is critical or there are failed files
    useEffect(() => {
        if (health) {
            if (health.status === 'CRITICAL') {
                setSnackbar({
                    open: true,
                    message: '⚠️ Pipeline en estado CRITICAL. Revisa los problemas detectados.',
                    severity: 'error'
                });
            } else if (health.status === 'WARNING' && health.issues.length > 0) {
                setSnackbar({
                    open: true,
                    message: `⚠️ Pipeline con advertencias: ${health.issues[0]}`,
                    severity: 'warning'
                });
            }
        }

        if (stats && stats.failedFiles > 0) {
            const failedMessage = `${stats.failedFiles} archivo(s) fallido(s) en el período seleccionado`;
            setSnackbar(prev => prev.open ? prev : {
                open: true,
                message: failedMessage,
                severity: 'warning'
            });
        }
    }, [health, stats]);

    // Handle reprocess file
    const handleReprocess = useCallback(async (fileId: string) => {
        setReprocessingFileId(fileId);
        try {
            const result = await processingTrackingApi.reprocessFile(fileId);
            if (result.success) {
                setSnackbar({
                    open: true,
                    message: 'Archivo re-procesado exitosamente. Actualiza para ver el resultado.',
                    severity: 'success'
                });
            }
        } catch (err) {
            setSnackbar({
                open: true,
                message: `Error al re-procesar: ${err instanceof Error ? err.message : 'Error desconocido'}`,
                severity: 'error'
            });
        } finally {
            setReprocessingFileId(null);
        }
    }, []);

    const fetchAll = useCallback(async (currentPage?: number) => {
        setError(null);
        const filters = buildFilters();
        const pageNum = (currentPage ?? page) + 1; // API is 1-based

        try {
            // Fetch stats, health, events AND active ingestion jobs in parallel
            const [statsRes, healthRes, eventsRes, jobsRes] = await Promise.all([
                processingTrackingApi.getStats(filters),
                processingTrackingApi.getHealth(filters),
                processingTrackingApi.getEvents(filters, pageNum, rowsPerPage),
                // Fetch active ingestion jobs (PENDING + PROCESSING)
                fetch('/api/ingestion/jobs?status=PENDING&status=PROCESSING', {
                    headers: { 'Content-Type': 'application/json' }
                }).then(r => r.json()).catch(() => ({ data: { jobs: [] } }))
            ]);
            if (statsRes?.data) setStats(statsRes.data as ProcessingStats);
            if (healthRes?.data) setHealth(healthRes.data as ProcessingHealth);
            if (eventsRes?.data) {
                const paginatedData = eventsRes.data as unknown as PaginatedEventsResponse;
                if (paginatedData.pagination) {
                    setEvents(paginatedData.data || []);
                    setTotalEvents(paginatedData.pagination.total);
                } else {
                    // Fallback for non-paginated response
                    const eventsArray = (Array.isArray(eventsRes.data) ? eventsRes.data : paginatedData.data || []) as ProcessingEventDTO[];
                    setEvents(eventsArray);
                    setTotalEvents(eventsArray.length);
                }
            }
            // Set active jobs from ingestion API
            if (jobsRes?.data?.jobs) {
                setActiveJobs(jobsRes.data.jobs.slice(0, 10).map((j: any) => ({
                    id: j.id,
                    fileName: j.fileName || j.fileName,
                    status: j.status,
                    progress: j.progress,
                    createdAt: j.createdAt
                })));
            }
            setLastRefresh(new Date());
        } catch (err) {
            const msg = err instanceof Error ? err.message : String(err);
            setError(`No se pudo cargar el estado del pipeline: ${msg}`);
        } finally {
            setLoading(false);
        }
    }, [buildFilters, page, rowsPerPage]);

    // Initial fetch (no auto-refresh — use manual refresh button)
    useEffect(() => {
        fetchAll();
    }, [fetchAll]);

    // Reset page on filter change
    useEffect(() => {
        setPage(0);
    }, [datePreset, vehicleFilter, statusFilter, fileTypeFilter]);

    // Fetch historical metrics
    useEffect(() => {
        const fetchHistorical = async () => {
            setHistoricalLoading(true);
            try {
                const currentYear = new Date().getFullYear();
                const [weekly, monthly, yoy] = await Promise.all([
                    processingTrackingApi.getWeeklyTrends(12),
                    processingTrackingApi.getMonthlyTrends(currentYear),
                    processingTrackingApi.getYearOverYearComparison(currentYear - 1, currentYear)
                ]);
                if (weekly?.data) setWeeklyTrends(weekly.data);
                if (monthly?.data) setMonthlyTrends(monthly.data);
                if (yoy?.data) setYoyComparison(yoy.data);
            } catch (err) {
                logger.warn('Error fetching historical metrics', { error: err });
            } finally {
                setHistoricalLoading(false);
            }
        };
        fetchHistorical();
    }, []);

    const toggleGroup = useCallback((key: string) => {
        setExpandedGroups(prev => {
            const next = new Set(prev);
            if (next.has(key)) next.delete(key); else next.add(key);
            return next;
        });
    }, []);

    /* ─── Derived data ─── */
    const summary = useMemo(() => {
        if (!stats) return null;
        return {
            total: stats.totalFiles ?? 0,
            success: stats.successfulFiles ?? 0,
            failed: stats.failedFiles ?? 0,
            skipped: stats.skippedFiles ?? 0,
            dataPoints: stats.totalDataPoints ?? 0,
            avgTime: stats.averageProcessingTime ?? 0,
            successPct: stats.successRate?.toFixed?.(1) ?? '0.0'
        };
    }, [stats]);

    const hourlyData = useMemo(() => {
        if (!stats?.processingTrends?.hourly) return [];
        return stats.processingTrends.hourly.map(h => ({
            ...h,
            label: h.hour ? new Date(h.hour).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' }) : ''
        }));
    }, [stats]);

    const dailyData = useMemo(() => {
        if (!stats?.processingTrends?.daily) return [];
        return stats.processingTrends.daily.map(d => ({
            ...d,
            label: d.date ? new Date(d.date + 'T00:00:00').toLocaleDateString('es-ES', { day: '2-digit', month: 'short' }) : ''
        }));
    }, [stats]);

    const groups = useMemo(() => groupEventsByGroupKey(events), [events]);

    // Extract unique vehicles from stats for filter dropdown
    const vehicleOptions = useMemo(() => {
        return stats?.vehicleStats?.map(v => ({ id: v.vehicleId, name: v.vehicleName })) || [];
    }, [stats]);

    const handlePageChange = (_: unknown, newPage: number) => {
        setPage(newPage);
    };

    const handleRowsPerPageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        setRowsPerPage(parseInt(e.target.value, 10));
        setPage(0);
    };

    /* ─── Render ─── */
    return (
        <Container maxWidth="xl" sx={{ mt: 3, mb: 4 }}>
            {/* ── Header ── */}
            <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ mb: 2 }}>
                <Box>
                    <Typography variant="h4" fontWeight="bold" sx={{ color: 'primary.main' }}>
                        Pipeline de Ingesta — Estado en Vivo
                    </Typography>
                    <Typography variant="body2" color="text.secondary">
                        Trazabilidad por archivo: ingestion → parsing → correlation → validation → result
                        {organizationId ? ` · Org ${organizationId.slice(0, 8)}` : ''}
                    </Typography>
                </Box>
                <Stack direction="row" spacing={2} alignItems="center">
                    {/* Export buttons */}
                    <Button
                        variant="outlined"
                        size="small"
                        startIcon={<FileDownloadIcon />}
                        onClick={() => exportToExcel(events as unknown as Record<string, unknown>[], `pipeline-status-${new Date().toISOString().split('T')[0]}`)}
                        disabled={events.length === 0}
                    >
                        Excel
                    </Button>
                    <Button
                        variant="outlined"
                        size="small"
                        startIcon={<DownloadIcon />}
                        onClick={() => exportToPDF(events, stats, health, datePreset === 'custom' ? `${customStartDate} - ${customEndDate}` : DATE_PRESETS.find(p => p.key === datePreset)?.label || datePreset)}
                        disabled={events.length === 0}
                    >
                        PDF
                    </Button>
                    {lastRefresh && (
                        <Typography variant="caption" color="text.secondary">
                            Actualizado: {formatTimestamp(lastRefresh.toISOString())}
                        </Typography>
                    )}
                    <Tooltip title="Refrescar ahora">
                        <IconButton onClick={() => fetchAll()} disabled={loading} size="small">
                            <RefreshIcon />
                        </IconButton>
                    </Tooltip>
                </Stack>
            </Stack>

            {/* ── Date range + Filters bar ── */}
            <Paper variant="outlined" sx={{ p: 1.5, mb: 2 }}>
                <Stack direction="row" spacing={2} alignItems="center" flexWrap="wrap" useFlexGap>
                    <ButtonGroup size="small" variant="outlined">
                        {DATE_PRESETS.filter(p => p.key !== 'custom').map(p => (
                            <Button
                                key={p.key}
                                variant={datePreset === p.key ? 'contained' : 'outlined'}
                                onClick={() => { setDatePreset(p.key); setShowCustomDatePicker(false); }}
                            >
                                {p.label}
                            </Button>
                        ))}
                        <Button
                            variant={datePreset === 'custom' ? 'contained' : 'outlined'}
                            onClick={() => setShowCustomDatePicker(true)}
                        >
                            Custom
                        </Button>
                    </ButtonGroup>

                    {/* Custom date picker dialog */}
                    <Dialog open={showCustomDatePicker} onClose={() => setShowCustomDatePicker(false)}>
                        <DialogTitle>Seleccionar rango de fechas</DialogTitle>
                        <DialogContent>
                            <Stack spacing={2} sx={{ mt: 1, minWidth: 300 }}>
                                <TextField
                                    label="Fecha inicio"
                                    type="date"
                                    value={customStartDate}
                                    onChange={(e) => setCustomStartDate(e.target.value)}
                                    InputLabelProps={{ shrink: true }}
                                    fullWidth
                                />
                                <TextField
                                    label="Fecha fin"
                                    type="date"
                                    value={customEndDate}
                                    onChange={(e) => setCustomEndDate(e.target.value)}
                                    InputLabelProps={{ shrink: true }}
                                    fullWidth
                                />
                            </Stack>
                        </DialogContent>
                        <DialogActions>
                            <Button onClick={() => setShowCustomDatePicker(false)}>Cancelar</Button>
                            <Button
                                variant="contained"
                                onClick={() => {
                                    setDatePreset('custom');
                                    setShowCustomDatePicker(false);
                                }}
                                disabled={!customStartDate || !customEndDate}
                            >
                                Aplicar
                            </Button>
                        </DialogActions>
                    </Dialog>

                    <FormControl size="small" sx={{ minWidth: 140 }}>
                        <InputLabel>Vehículo</InputLabel>
                        <Select
                            value={vehicleFilter}
                            label="Vehículo"
                            onChange={(e) => setVehicleFilter(e.target.value)}
                        >
                            <MenuItem value="">Todos</MenuItem>
                            {vehicleOptions.map(v => (
                                <MenuItem key={v.id} value={v.id}>{v.name}</MenuItem>
                            ))}
                        </Select>
                    </FormControl>

                    <FormControl size="small" sx={{ minWidth: 120 }}>
                        <InputLabel>Estado</InputLabel>
                        <Select
                            value={statusFilter}
                            label="Estado"
                            onChange={(e) => setStatusFilter(e.target.value)}
                        >
                            <MenuItem value="">Todos</MenuItem>
                            <MenuItem value="COMPLETED">Completado</MenuItem>
                            <MenuItem value="FAILED">Fallido</MenuItem>
                            <MenuItem value="PROCESSING">En proceso</MenuItem>
                            <MenuItem value="SKIPPED">Omitido</MenuItem>
                        </Select>
                    </FormControl>

                    <FormControl size="small" sx={{ minWidth: 130 }}>
                        <InputLabel>Tipo archivo</InputLabel>
                        <Select
                            value={fileTypeFilter}
                            label="Tipo archivo"
                            onChange={(e) => setFileTypeFilter(e.target.value)}
                        >
                            <MenuItem value="">Todos</MenuItem>
                            <MenuItem value="GPS">GPS</MenuItem>
                            <MenuItem value="ESTABILIDAD">Estabilidad</MenuItem>
                            <MenuItem value="ROTATIVO">Rotativo</MenuItem>
                            <MenuItem value="CAN">CAN</MenuItem>
                        </Select>
                    </FormControl>

                    {(vehicleFilter || statusFilter || fileTypeFilter) && (
                        <Button
                            size="small"
                            onClick={() => { setVehicleFilter(''); setStatusFilter(''); setFileTypeFilter(''); }}
                        >
                            Limpiar filtros
                        </Button>
                    )}
                </Stack>
            </Paper>

            {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

            {loading && !stats && (
                <Box sx={{ display: 'flex', justifyContent: 'center', p: 6 }}><CircularProgress /></Box>
            )}

            {/* ── Health ── */}
            {health && (
                <Paper variant="outlined" sx={{ p: 2, mb: 2 }}>
                    <Stack direction="row" alignItems="center" spacing={2} sx={{ mb: health.issues?.length ? 1 : 0 }}>
                        {HEALTH_ICONS[health.status]}
                        <Chip label={health.status} color={HEALTH_COLORS[health.status]} size="small" sx={{ fontWeight: 'bold' }} />
                        <Typography variant="body2" color="text.secondary">
                            Throughput: <strong>{health.throughput?.toFixed?.(1) ?? 0}</strong> archivos/h ·
                            Error rate: <strong>{((health.errorRate ?? 0)).toFixed(1)}%</strong> ·
                            Tiempo medio: <strong>{formatDuration(health.averageProcessingTime)}</strong>
                        </Typography>
                    </Stack>
                    {health.issues?.length > 0 && (
                        <Alert severity="warning" variant="outlined" sx={{ mt: 1 }}>
                            {health.issues.map((issue, i) => <Typography key={i} variant="body2">• {issue}</Typography>)}
                        </Alert>
                    )}
                </Paper>
            )}

            {/* ── Stats cards ── */}
            {summary && (
                <Grid container spacing={2} sx={{ mb: 3 }}>
                    <Grid item xs={6} md={3}>
                        <StatCard label="Archivos procesados" value={formatNumber(summary.total)} />
                    </Grid>
                    <Grid item xs={6} md={3}>
                        <StatCard
                            label="Tasa de éxito" value={`${summary.successPct}%`} color="success.main"
                            subText={`${formatNumber(summary.success)} exitosos · ${formatNumber(summary.failed)} fallidos`}
                        />
                    </Grid>
                    <Grid item xs={6} md={3}>
                        <StatCard label="Tiempo medio" value={formatDuration(summary.avgTime)}
                            subText={`${formatNumber(summary.dataPoints)} mediciones totales`} />
                    </Grid>
                    <Grid item xs={6} md={3}>
                        <StatCard label="Mediciones totales" value={formatNumber(summary.dataPoints)} color="primary.main"
                            subText={summary.skipped > 0 ? `${summary.skipped} omitidos` : undefined} />
                    </Grid>
                </Grid>
            )}

            {/* ── Active Ingestion Jobs ── */}
            {activeJobs.length > 0 && (
                <Paper variant="outlined" sx={{ p: 2, mb: 3 }}>
                    <Typography variant="subtitle2" fontWeight="bold" sx={{ mb: 1.5 }}>
                        Jobs de Ingesta Activos ({activeJobs.length})
                    </Typography>
                    <TableContainer>
                        <Table size="small">
                            <TableHead>
                                <TableRow>
                                    <TableCell sx={{ ...TH }}>Archivo</TableCell>
                                    <TableCell sx={{ ...TH }}>Estado</TableCell>
                                    <TableCell sx={{ ...TH }}>Progreso</TableCell>
                                    <TableCell sx={{ ...TH }}>Creado</TableCell>
                                </TableRow>
                            </TableHead>
                            <TableBody>
                                {activeJobs.map(job => (
                                    <TableRow key={job.id}>
                                        <TableCell sx={{ fontSize: '0.75rem' }}>{job.fileName?.slice(0, 40)}</TableCell>
                                        <TableCell>
                                            <Chip
                                                label={job.status}
                                                size="small"
                                                color={job.status === 'PROCESSING' ? 'info' : job.status === 'PENDING' ? 'warning' : 'default'}
                                                sx={{ fontSize: '0.7rem' }}
                                            />
                                        </TableCell>
                                        <TableCell>
                                            {job.progress !== undefined ? (
                                                <LinearProgress
                                                    variant="determinate"
                                                    value={job.progress}
                                                    sx={{ width: 80, height: 6, borderRadius: 3 }}
                                                />
                                            ) : '—'}
                                        </TableCell>
                                        <TableCell sx={{ fontSize: '0.7rem', color: 'text.secondary' }}>
                                            {job.createdAt ? new Date(job.createdAt).toLocaleTimeString('es-ES') : '—'}
                                        </TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    </TableContainer>
                </Paper>
            )}

            {/* ── Charts ── */}
            {(hourlyData.length > 0 || dailyData.length > 0) && (
                <Grid container spacing={2} sx={{ mb: 3 }}>
                    {hourlyData.length > 0 && (
                        <Grid item xs={12} md={6}>
                            <Paper variant="outlined" sx={{ p: 2 }}>
                                <Typography variant="subtitle2" fontWeight="bold" sx={{ mb: 1 }}>Throughput por hora</Typography>
                                <ResponsiveContainer width="100%" height={200}>
                                    <AreaChart data={hourlyData}>
                                        <CartesianGrid strokeDasharray="3 3" />
                                        <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                                        <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                                        <RechartsTooltip />
                                        <Area type="monotone" dataKey="processed" name="Procesados" stroke="#4caf50" fill="#4caf5033" strokeWidth={2} />
                                        <Area type="monotone" dataKey="failed" name="Fallidos" stroke="#f44336" fill="#f4433633" strokeWidth={2} />
                                        <Legend />
                                    </AreaChart>
                                </ResponsiveContainer>
                            </Paper>
                        </Grid>
                    )}
                    {dailyData.length > 0 && (
                        <Grid item xs={12} md={6}>
                            <Paper variant="outlined" sx={{ p: 2 }}>
                                <Typography variant="subtitle2" fontWeight="bold" sx={{ mb: 1 }}>Tendencia diaria</Typography>
                                <ResponsiveContainer width="100%" height={200}>
                                    <BarChart data={dailyData}>
                                        <CartesianGrid strokeDasharray="3 3" />
                                        <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                                        <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                                        <RechartsTooltip />
                                        <Bar dataKey="processed" name="Procesados" fill="#4caf50" radius={[4, 4, 0, 0]} />
                                        <Bar dataKey="failed" name="Fallidos" fill="#f44336" radius={[4, 4, 0, 0]} />
                                        <Legend />
                                    </BarChart>
                                </ResponsiveContainer>
                            </Paper>
                        </Grid>
                    )}
                </Grid>
            )}

            {/* ── Historical Metrics ── */}
            {(weeklyTrends.length > 0 || monthlyTrends.length > 0 || yoyComparison) && (
                <Paper variant="outlined" sx={{ p: 2, mb: 3 }}>
                    <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ mb: 2 }}>
                        <Typography variant="subtitle2" fontWeight="bold">
                            Métricas Históricas
                        </Typography>
                        <ButtonGroup size="small">
                            <Button variant={selectedHistoricalView === 'weekly' ? 'contained' : 'outlined'} onClick={() => setSelectedHistoricalView('weekly')}>
                                Semanal
                            </Button>
                            <Button variant={selectedHistoricalView === 'monthly' ? 'contained' : 'outlined'} onClick={() => setSelectedHistoricalView('monthly')}>
                                Mensual
                            </Button>
                            <Button variant={selectedHistoricalView === 'yoy' ? 'contained' : 'outlined'} onClick={() => setSelectedHistoricalView('yoy')}>
                                YoY
                            </Button>
                        </ButtonGroup>
                    </Stack>

                    {historicalLoading ? (
                        <Box sx={{ display: 'flex', justifyContent: 'center', p: 2 }}><CircularProgress size={24} /></Box>
                    ) : (
                        <>
                            {/* Weekly Trends */}
                            {selectedHistoricalView === 'weekly' && weeklyTrends.length > 0 && (
                                <ResponsiveContainer width="100%" height={250}>
                                    <AreaChart data={weeklyTrends}>
                                        <CartesianGrid strokeDasharray="3 3" />
                                        <XAxis dataKey="week" tick={{ fontSize: 11 }} />
                                        <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                                        <RechartsTooltip />
                                        <Area type="monotone" dataKey="processed" name="Procesados" stroke="#2196f3" fill="#2196f333" strokeWidth={2} />
                                        <Area type="monotone" dataKey="failed" name="Fallidos" stroke="#f44336" fill="#f4433633" strokeWidth={2} />
                                        <Legend />
                                    </AreaChart>
                                </ResponsiveContainer>
                            )}

                            {/* Monthly Trends */}
                            {selectedHistoricalView === 'monthly' && monthlyTrends.length > 0 && (
                                <ResponsiveContainer width="100%" height={250}>
                                    <BarChart data={monthlyTrends}>
                                        <CartesianGrid strokeDasharray="3 3" />
                                        <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                                        <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                                        <RechartsTooltip />
                                        <Bar dataKey="processed" name="Procesados" fill="#4caf50" radius={[4, 4, 0, 0]} />
                                        <Bar dataKey="failed" name="Fallidos" fill="#f44336" radius={[4, 4, 0, 0]} />
                                        <Legend />
                                    </BarChart>
                                </ResponsiveContainer>
                            )}

                            {/* YoY Comparison */}
                            {selectedHistoricalView === 'yoy' && yoyComparison && (
                                <Grid container spacing={2}>
                                    <Grid item xs={12} md={6}>
                                        <Paper variant="outlined" sx={{ p: 2 }}>
                                            <Typography variant="subtitle2" fontWeight="bold" sx={{ mb: 1 }}>
                                                {yoyComparison.year1.year} vs {yoyComparison.year2.year}
                                            </Typography>
                                            <Stack spacing={1}>
                                                <Stack direction="row" justifyContent="space-between">
                                                    <Typography variant="body2">Total {yoyComparison.year2.year}:</Typography>
                                                    <Typography variant="body2" fontWeight="bold">{formatNumber(yoyComparison.year2.total)}</Typography>
                                                </Stack>
                                                <Stack direction="row" justifyContent="space-between">
                                                    <Typography variant="body2">Total {yoyComparison.year1.year}:</Typography>
                                                    <Typography variant="body2" fontWeight="bold">{formatNumber(yoyComparison.year1.total)}</Typography>
                                                </Stack>
                                                <Divider />
                                                <Stack direction="row" justifyContent="space-between">
                                                    <Typography variant="body2">Cambio:</Typography>
                                                    <Chip
                                                        label={`${yoyComparison.comparison.processedChange >= 0 ? '+' : ''}${yoyComparison.comparison.processedChange.toFixed(1)}%`}
                                                        size="small"
                                                        color={yoyComparison.comparison.processedChange >= 0 ? 'success' : 'error'}
                                                    />
                                                </Stack>
                                                <Stack direction="row" justifyContent="space-between">
                                                    <Typography variant="body2">Tasa éxito {yoyComparison.year2.year}:</Typography>
                                                    <Typography variant="body2" fontWeight="bold" color="success.main">{yoyComparison.year2.successRate.toFixed(1)}%</Typography>
                                                </Stack>
                                                <Stack direction="row" justifyContent="space-between">
                                                    <Typography variant="body2">Tasa éxito {yoyComparison.year1.year}:</Typography>
                                                    <Typography variant="body2" fontWeight="bold" color="success.main">{yoyComparison.year1.successRate.toFixed(1)}%</Typography>
                                                </Stack>
                                                <Stack direction="row" justifyContent="space-between">
                                                    <Typography variant="body2">Cambio tasa:</Typography>
                                                    <Chip
                                                        label={`${yoyComparison.comparison.successRateChange >= 0 ? '+' : ''}${yoyComparison.comparison.successRateChange.toFixed(1)}%`}
                                                        size="small"
                                                        color={yoyComparison.comparison.successRateChange >= 0 ? 'success' : 'error'}
                                                    />
                                                </Stack>
                                            </Stack>
                                        </Paper>
                                    </Grid>
                                    <Grid item xs={12} md={6}>
                                        <ResponsiveContainer width="100%" height={200}>
                                            <BarChart data={[
                                                { year: yoyComparison.year1.year.toString(), total: yoyComparison.year1.total, rate: yoyComparison.year1.successRate },
                                                { year: yoyComparison.year2.year.toString(), total: yoyComparison.year2.total, rate: yoyComparison.year2.successRate }
                                            ]}>
                                                <CartesianGrid strokeDasharray="3 3" />
                                                <XAxis dataKey="year" tick={{ fontSize: 11 }} />
                                                <YAxis yAxisId="left" orientation="left" tick={{ fontSize: 11 }} />
                                                <YAxis yAxisId="right" orientation="right" domain={[0, 100]} tick={{ fontSize: 11 }} />
                                                <RechartsTooltip />
                                                <Bar yAxisId="left" dataKey="total" name="Archivos" fill="#2196f3" radius={[4, 4, 0, 0]} />
                                                <Line yAxisId="right" type="monotone" dataKey="rate" name="Tasa %" stroke="#4caf50" strokeWidth={2} />
                                            </BarChart>
                                        </ResponsiveContainer>
                                    </Grid>
                                </Grid>
                            )}
                        </>
                    )}
                </Paper>
            )}

            {/* ── Vehicle stats ── */}
            {stats?.vehicleStats && stats.vehicleStats.length > 0 && (
                <Paper variant="outlined" sx={{ p: 2, mb: 3 }}>
                    <Typography variant="subtitle2" fontWeight="bold" sx={{ mb: 1.5 }}>
                        <DirectionsCarIcon sx={{ fontSize: 18, verticalAlign: 'text-bottom', mr: 0.5 }} />
                        Rendimiento por vehículo
                    </Typography>
                    <Grid container spacing={2}>
                        {stats.vehicleStats.map((v) => (
                            <Grid item xs={12} sm={6} md={4} lg={3} key={v.vehicleId}>
                                <Paper variant="outlined" sx={{ p: 1.5 }}>
                                    <Typography variant="body2" fontWeight="bold" noWrap>{v.vehicleName}</Typography>
                                    <Stack direction="row" spacing={1} alignItems="center" sx={{ mt: 0.5 }}>
                                        <Typography variant="caption" color="text.secondary">{v.filesProcessed} archivos</Typography>
                                        <Chip label={`${v.successRate.toFixed(0)}%`} size="small"
                                            color={v.successRate >= 90 ? 'success' : v.successRate >= 70 ? 'warning' : 'error'}
                                            sx={{ height: 20, fontSize: '0.7rem' }} />
                                    </Stack>
                                    <LinearProgress variant="determinate" value={v.successRate}
                                        color={v.successRate >= 90 ? 'success' : v.successRate >= 70 ? 'warning' : 'error'}
                                        sx={{ mt: 0.5, height: 4, borderRadius: 2 }} />
                                    <Typography variant="caption" color="text.secondary" sx={{ mt: 0.5, display: 'block' }}>
                                        {formatNumber(v.totalDataPoints)} mediciones
                                    </Typography>
                                </Paper>
                            </Grid>
                        ))}
                    </Grid>
                </Paper>
            )}

            {/* ── Top errors ── */}
            {stats?.topErrors && stats.topErrors.length > 0 && (
                <Paper variant="outlined" sx={{ p: 2, mb: 3 }}>
                    <Typography variant="subtitle2" fontWeight="bold" sx={{ mb: 1 }}>Errores más frecuentes</Typography>
                    <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
                        {stats.topErrors.slice(0, 8).map((e) => (
                            <Chip key={e.error} label={`${e.error} (${e.count})`} color="error" variant="outlined" size="small" />
                        ))}
                    </Stack>
                </Paper>
            )}

            {/* ── Grouped events table with pagination ── */}
            <Paper variant="outlined">
                <Box sx={{ p: 2, borderBottom: 1, borderColor: 'divider' }}>
                    <Stack direction="row" alignItems="center" justifyContent="space-between">
                        <Typography variant="subtitle1" fontWeight="bold">
                            <FolderIcon sx={{ fontSize: 18, verticalAlign: 'text-bottom', mr: 0.5 }} />
                            Grupos de procesamiento ({groups.length} grupos · {totalEvents} eventos)
                        </Typography>
                        <Typography variant="caption" color="text.secondary">
                            Click en un grupo para ver detalle por archivo
                        </Typography>
                    </Stack>
                </Box>

                {groups.length === 0 && !loading ? (
                    <Box sx={{ p: 4, textAlign: 'center' }}>
                        <Typography variant="body2" color="text.secondary">
                            Sin eventos en este rango. Ajustá los filtros o el rango de fechas.
                        </Typography>
                    </Box>
                ) : (
                    <>
                        <TableContainer>
                            <Table size="small">
                                <TableHead>
                                    <TableRow>
                                        <TableCell padding="checkbox" sx={TH} />
                                        <TableCell sx={TH}>Grupo</TableCell>
                                        <TableCell sx={TH}>Vehículo</TableCell>
                                        <TableCell sx={TH}>Estado</TableCell>
                                        <TableCell sx={TH}>Archivos</TableCell>
                                        <TableCell sx={TH} align="right">Mediciones</TableCell>
                                        <TableCell sx={TH} align="right">Duración</TableCell>
                                        <TableCell sx={TH}>Cuándo</TableCell>
                                    </TableRow>
                                </TableHead>
                                <TableBody>
                                    {groups.map((group) => {
                                        const isExpanded = expandedGroups.has(group.groupKey);
                                        return (
                                            <React.Fragment key={group.groupKey}>
                                                {/* Group row */}
                                                <TableRow
                                                    hover onClick={() => toggleGroup(group.groupKey)}
                                                    sx={{ cursor: 'pointer', ...(isExpanded && { bgcolor: 'action.selected' }) }}
                                                >
                                                    <TableCell padding="checkbox">
                                                        <IconButton size="small">
                                                            {isExpanded ? <ExpandLessIcon fontSize="small" /> : <ExpandMoreIcon fontSize="small" />}
                                                        </IconButton>
                                                    </TableCell>
                                                    <TableCell>
                                                        <Typography variant="body2" fontWeight={600} sx={{ fontFamily: 'monospace' }}>
                                                            {group.groupKey}
                                                        </Typography>
                                                    </TableCell>
                                                    <TableCell>
                                                        <Typography variant="body2">{group.vehicleName}</Typography>
                                                    </TableCell>
                                                    <TableCell>
                                                        <Chip
                                                            label={GROUP_STATUS_LABELS[group.status]}
                                                            color={GROUP_STATUS_COLORS[group.status]}
                                                            size="small" sx={{ fontWeight: 600 }}
                                                        />
                                                    </TableCell>
                                                    <TableCell>
                                                        <Chip
                                                            label={group.status === 'PARTIAL'
                                                                ? `${group.successCount}/${group.fileCount} OK`
                                                                : `${group.fileCount}`}
                                                            size="small" variant="outlined"
                                                            color={group.status === 'PARTIAL' ? 'warning' : 'default'}
                                                        />
                                                    </TableCell>
                                                    <TableCell align="right">
                                                        <Typography variant="body2" fontWeight={500}>
                                                            {formatNumber(group.totalDataPoints)}
                                                        </Typography>
                                                    </TableCell>
                                                    <TableCell align="right">
                                                        <Typography variant="body2" fontWeight={500}>
                                                            {formatDuration(group.totalProcessingTime)}
                                                        </Typography>
                                                    </TableCell>
                                                    <TableCell sx={{ whiteSpace: 'nowrap' }}>
                                                        {formatTimestamp(group.timestamp)}
                                                    </TableCell>
                                                </TableRow>

                                                {/* Expanded: individual files */}
                                                <TableRow>
                                                    <TableCell colSpan={8} sx={{ p: 0, border: isExpanded ? undefined : 'none' }}>
                                                        <Collapse in={isExpanded} timeout="auto" unmountOnExit>
                                                            <Box sx={{ p: 2, bgcolor: 'grey.50' }}>
                                                                {/* Pipeline stepper — use first event's metadata */}
                                                                <Typography variant="subtitle2" fontWeight="bold" sx={{ mb: 1 }}>Pipeline Progress</Typography>
                                                                <PipelineStepper
                                                                    step={group.events[0]?.metadata?.step}
                                                                    status={group.events[0]?.status || 'STARTED'}
                                                                    timings={group.events[0]?.metadata?.phaseTimings}
                                                                />
                                                                <Divider sx={{ my: 1.5 }} />

                                                                {/* Per-file table */}
                                                                <Typography variant="subtitle2" fontWeight="bold" sx={{ mb: 1 }}>
                                                                    Archivos del grupo ({group.fileCount})
                                                                </Typography>
                                                                <Table size="small" sx={{ bgcolor: 'background.paper', borderRadius: 1 }}>
                                                                    <TableHead>
                                                                        <TableRow>
                                                                            <TableCell sx={TH}>Tipo</TableCell>
                                                                            <TableCell sx={TH}>Archivo</TableCell>
                                                                            <TableCell sx={TH}>Estado</TableCell>
                                                                            <TableCell sx={TH} align="right">Mediciones</TableCell>
                                                                            <TableCell sx={TH} align="right">Duración</TableCell>
                                                                            <TableCell sx={TH} align="right">Sesiones</TableCell>
                                                                            <TableCell sx={TH}>Error</TableCell>
                                                                        </TableRow>
                                                                    </TableHead>
                                                                    <TableBody>
                                                                        {group.events.map(evt => {
                                                                            const meta = evt.metadata || {};
                                                                            return (
                                                                                <TableRow key={evt.id}>
                                                                                    <TableCell>
                                                                                        <Chip label={evt.fileType} size="small" variant="outlined"
                                                                                            sx={{ borderColor: FILE_TYPE_COLORS[evt.fileType] || '#999',
                                                                                                color: FILE_TYPE_COLORS[evt.fileType] || '#999', fontWeight: 600 }} />
                                                                                    </TableCell>
                                                                                    <TableCell>
                                                                                        <Typography variant="body2" sx={{ fontFamily: 'monospace', fontSize: '0.8rem' }}>
                                                                                            {evt.fileName}
                                                                                        </Typography>
                                                                                    </TableCell>
                                                                                    <TableCell>
                                                                                        <Stack direction="row" alignItems="center" spacing={1}>
                                                                                            <Chip label={evt.status} color={STATUS_COLORS[evt.status]} size="small" />
                                                                                            {evt.status === 'FAILED' && (
                                                                                                <Tooltip title="Reintentar procesamiento">
                                                                                                    <IconButton
                                                                                                        size="small"
                                                                                                        onClick={() => handleReprocess(evt.id)}
                                                                                                        disabled={reprocessingFileId === evt.id}
                                                                                                    >
                                                                                                        {reprocessingFileId === evt.id ? (
                                                                                                            <CircularProgress size={16} />
                                                                                                        ) : (
                                                                                                            <RefreshIcon fontSize="small" />
                                                                                                        )}
                                                                                                    </IconButton>
                                                                                                </Tooltip>
                                                                                            )}
                                                                                        </Stack>
                                                                                    </TableCell>
                                                                                    <TableCell align="right">{evt.dataPointsProcessed != null ? formatNumber(evt.dataPointsProcessed) : '—'}</TableCell>
                                                                                    <TableCell align="right">{formatDuration(evt.processingTime)}</TableCell>
                                                                                    <TableCell align="right">{meta.sesionesCreadas ?? '—'}</TableCell>
                                                                                    <TableCell sx={{ maxWidth: 300 }}>
                                                                                        {evt.errorMessage ? (
                                                                                            <Stack spacing={0.5}>
                                                                                                <Chip label={evt.errorCode || 'ERROR'} color="error" size="small" variant="outlined" />
                                                                                                <Typography variant="caption" color="error.main" sx={{ lineHeight: 1.3 }}>
                                                                                                    {evt.errorMessage}
                                                                                                </Typography>
                                                                                            </Stack>
                                                                                        ) : <Typography variant="caption" color="text.secondary">—</Typography>}
                                                                                    </TableCell>
                                                                                </TableRow>
                                                                            );
                                                                        })}
                                                                    </TableBody>
                                                                </Table>

                                                                <Divider sx={{ my: 1.5 }} />
                                                                <Typography variant="subtitle2" fontWeight="bold" sx={{ mb: 1 }}>Detalle del procesamiento</Typography>
                                                                <MetadataDetail meta={group.events[0]?.metadata || {}} event={group.events[0]} onDebugSession={loadSessionRawData} />
                                                            </Box>
                                                        </Collapse>
                                                    </TableCell>
                                                </TableRow>
                                            </React.Fragment>
                                        );
                                    })}
                                </TableBody>
                            </Table>
                        </TableContainer>
                        <TablePagination
                            component="div"
                            count={totalEvents}
                            page={page}
                            onPageChange={handlePageChange}
                            rowsPerPage={rowsPerPage}
                            onRowsPerPageChange={handleRowsPerPageChange}
                            rowsPerPageOptions={[10, 25, 50, 100]}
                            labelRowsPerPage="Filas por página:"
                            labelDisplayedRows={({ from, to, count }) => `${from}-${to} de ${count}`}
                        />
                    </>
                )}
            </Paper>

            {/* Snackbar for alerts */}
            <Snackbar
                open={snackbar.open}
                autoHideDuration={10000}
                onClose={() => setSnackbar(prev => ({ ...prev, open: false }))}
                anchorOrigin={{ vertical: 'top', horizontal: 'center' }}
            >
                <Alert
                    severity={snackbar.severity}
                    onClose={() => setSnackbar(prev => ({ ...prev, open: false }))}
                    sx={{ width: '100%' }}
                >
                    {snackbar.message}
                </Alert>
            </Snackbar>

            {/* Debug Dialog para ver datos crudos de sesión */}
            <SessionDebugDialog
                open={debugDialog.open}
                onClose={() => setDebugDialog({ open: false, sessionId: null, loading: false, data: null })}
                sessionId={debugDialog.sessionId}
                loading={debugDialog.loading}
                data={debugDialog.data}
                onLoadData={loadSessionRawData}
            />
        </Container>
    );
};

export default IngestionStatusDashboard;
