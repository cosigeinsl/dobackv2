/**
 * Pipeline Audit Dashboard — Ingestion Status
 *
 * Reemplaza el stub previo. Consume /api/processing-tracking/* (alimentado
 * por la instrumentación de UnifiedFileProcessorV2 a través de
 * ProcessingTrackingService).
 *
 * Muestra:
 *  1. Health card (HEALTHY / WARNING / CRITICAL)
 *  2. Stats agregados (totalFiles, successRate, avgTime, totalDataPoints)
 *  3. Top errors
 *  4. Tabla de eventos recientes con file → vehicle → status → lastStep
 *
 * Auto-refresh cada 30s.
 */

import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Chip from '@mui/material/Chip';
import CircularProgress from '@mui/material/CircularProgress';
import Container from '@mui/material/Container';
import Grid from '@mui/material/Grid';
import IconButton from '@mui/material/IconButton';
import Paper from '@mui/material/Paper';
import Stack from '@mui/material/Stack';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import RefreshIcon from '@mui/icons-material/Refresh';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
    ProcessingEventDTO,
    ProcessingHealth,
    ProcessingStats,
    ProcessingStatus,
    processingTrackingApi
} from '../../api/processingTracking';

interface Props {
    organizationId?: string;
}

const REFRESH_MS = 30_000;

const STATUS_COLORS: Record<ProcessingStatus, 'default' | 'info' | 'success' | 'error' | 'warning'> = {
    STARTED: 'warning',
    PROCESSING: 'info',
    COMPLETED: 'success',
    FAILED: 'error',
    SKIPPED: 'default'
};

const HEALTH_COLORS: Record<ProcessingHealth['status'], 'success' | 'warning' | 'error'> = {
    HEALTHY: 'success',
    WARNING: 'warning',
    CRITICAL: 'error'
};

function formatDuration(ms: number | null | undefined): string {
    if (!ms || ms <= 0) return '—';
    if (ms < 1000) return `${ms}ms`;
    if (ms < 60_000) return `${(ms / 1000).toFixed(1)}s`;
    return `${(ms / 60_000).toFixed(1)}min`;
}

function formatTimestamp(iso: string): string {
    try {
        const d = new Date(iso);
        return d.toLocaleString('es-ES', {
            day: '2-digit', month: '2-digit', year: '2-digit',
            hour: '2-digit', minute: '2-digit', second: '2-digit'
        });
    } catch {
        return iso;
    }
}

function extractStep(meta: Record<string, unknown> | null | undefined): string {
    if (!meta || typeof meta !== 'object') return '—';
    const step = (meta as { step?: string }).step;
    return step || '—';
}

export const IngestionStatusDashboard: React.FC<Props> = ({ organizationId }) => {
    const [stats, setStats] = useState<ProcessingStats | null>(null);
    const [health, setHealth] = useState<ProcessingHealth | null>(null);
    const [events, setEvents] = useState<ProcessingEventDTO[]>([]);
    const [loading, setLoading] = useState<boolean>(true);
    const [error, setError] = useState<string | null>(null);
    const [lastRefresh, setLastRefresh] = useState<Date | null>(null);

    const fetchAll = useCallback(async () => {
        setError(null);
        try {
            const [statsRes, healthRes, eventsRes] = await Promise.all([
                processingTrackingApi.getStats(),
                processingTrackingApi.getHealth(),
                processingTrackingApi.getRecentEvents(50)
            ]);

            if (statsRes?.data) setStats(statsRes.data as ProcessingStats);
            if (healthRes?.data) setHealth(healthRes.data as ProcessingHealth);
            if (eventsRes?.data) setEvents((eventsRes.data as ProcessingEventDTO[]) || []);
            setLastRefresh(new Date());
        } catch (err) {
            const msg = err instanceof Error ? err.message : String(err);
            setError(`No se pudo cargar el estado del pipeline: ${msg}`);
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        fetchAll();
        const id = setInterval(fetchAll, REFRESH_MS);
        return () => clearInterval(id);
    }, [fetchAll]);

    const summary = useMemo(() => {
        if (!stats) return null;
        const successPct = stats.successRate?.toFixed?.(1) ?? '0.0';
        return {
            total: stats.totalFiles ?? 0,
            success: stats.successfulFiles ?? 0,
            failed: stats.failedFiles ?? 0,
            skipped: stats.skippedFiles ?? 0,
            dataPoints: stats.totalDataPoints ?? 0,
            avgTime: stats.averageProcessingTime ?? 0,
            successPct
        };
    }, [stats]);

    return (
        <Container maxWidth="xl" sx={{ mt: 4, mb: 4 }}>
            <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ mb: 3 }}>
                <Box>
                    <Typography variant="h4" fontWeight="bold" sx={{ color: 'primary.main' }}>
                        Pipeline de Ingesta — Estado en Vivo
                    </Typography>
                    <Typography variant="body2" color="text.secondary">
                        Trazabilidad por archivo del flujo: ingestion → parsing → correlation → validation → result
                        {organizationId ? ` · Org ${organizationId.slice(0, 8)}` : ''}
                    </Typography>
                </Box>
                <Stack direction="row" spacing={2} alignItems="center">
                    {lastRefresh && (
                        <Typography variant="caption" color="text.secondary">
                            Actualizado: {formatTimestamp(lastRefresh.toISOString())}
                        </Typography>
                    )}
                    <Tooltip title="Refrescar ahora">
                        <IconButton onClick={fetchAll} disabled={loading} size="small">
                            <RefreshIcon />
                        </IconButton>
                    </Tooltip>
                </Stack>
            </Stack>

            {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

            {loading && !stats && (
                <Box sx={{ display: 'flex', justifyContent: 'center', p: 6 }}>
                    <CircularProgress />
                </Box>
            )}

            {/* Health card */}
            {health && (
                <Paper variant="outlined" sx={{ p: 2, mb: 2 }}>
                    <Stack direction="row" alignItems="center" spacing={2} sx={{ mb: 1 }}>
                        <Chip
                            label={`Salud: ${health.status}`}
                            color={HEALTH_COLORS[health.status]}
                            size="small"
                            sx={{ fontWeight: 'bold' }}
                        />
                        <Typography variant="body2" color="text.secondary">
                            Throughput: {health.throughput?.toFixed?.(1) ?? 0} archivos/h ·
                            Tasa de error: {((health.errorRate ?? 0) * 100).toFixed(1)}% ·
                            Tiempo medio: {formatDuration(health.averageProcessingTime)}
                        </Typography>
                    </Stack>
                    {health.issues?.length > 0 && (
                        <Alert severity="warning" sx={{ mt: 1 }}>
                            <strong>Issues:</strong> {health.issues.join(' · ')}
                        </Alert>
                    )}
                </Paper>
            )}

            {/* Stats grid */}
            {summary && (
                <Grid container spacing={2} sx={{ mb: 2 }}>
                    <Grid item xs={6} md={3}>
                        <Paper variant="outlined" sx={{ p: 2 }}>
                            <Typography variant="caption" color="text.secondary">Archivos procesados</Typography>
                            <Typography variant="h4">{summary.total.toLocaleString('es-ES')}</Typography>
                        </Paper>
                    </Grid>
                    <Grid item xs={6} md={3}>
                        <Paper variant="outlined" sx={{ p: 2 }}>
                            <Typography variant="caption" color="text.secondary">Éxito</Typography>
                            <Typography variant="h4" color="success.main">{summary.successPct}%</Typography>
                            <Typography variant="caption" color="text.secondary">
                                {summary.success.toLocaleString('es-ES')} / {summary.total.toLocaleString('es-ES')}
                            </Typography>
                        </Paper>
                    </Grid>
                    <Grid item xs={6} md={3}>
                        <Paper variant="outlined" sx={{ p: 2 }}>
                            <Typography variant="caption" color="text.secondary">Fallidos</Typography>
                            <Typography variant="h4" color="error.main">
                                {summary.failed.toLocaleString('es-ES')}
                            </Typography>
                            {summary.skipped > 0 && (
                                <Typography variant="caption" color="text.secondary">
                                    +{summary.skipped} omitidos
                                </Typography>
                            )}
                        </Paper>
                    </Grid>
                    <Grid item xs={6} md={3}>
                        <Paper variant="outlined" sx={{ p: 2 }}>
                            <Typography variant="caption" color="text.secondary">Tiempo medio</Typography>
                            <Typography variant="h4">{formatDuration(summary.avgTime)}</Typography>
                            <Typography variant="caption" color="text.secondary">
                                {summary.dataPoints.toLocaleString('es-ES')} mediciones totales
                            </Typography>
                        </Paper>
                    </Grid>
                </Grid>
            )}

            {/* Top errors */}
            {stats?.topErrors && stats.topErrors.length > 0 && (
                <Paper variant="outlined" sx={{ p: 2, mb: 2 }}>
                    <Typography variant="subtitle2" sx={{ mb: 1 }}>Errores más frecuentes</Typography>
                    <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
                        {stats.topErrors.slice(0, 6).map((e) => (
                            <Chip
                                key={e.error}
                                label={`${e.error} (${e.count})`}
                                color="error"
                                variant="outlined"
                                size="small"
                            />
                        ))}
                    </Stack>
                </Paper>
            )}

            {/* Recent events table */}
            <Paper variant="outlined">
                <Box sx={{ p: 2, borderBottom: 1, borderColor: 'divider' }}>
                    <Typography variant="subtitle1" fontWeight="bold">
                        Eventos recientes ({events.length})
                    </Typography>
                </Box>

                {events.length === 0 && !loading ? (
                    <Box sx={{ p: 4, textAlign: 'center' }}>
                        <Typography variant="body2" color="text.secondary">
                            Sin eventos registrados todavía. La tabla se llenará cuando un archivo
                            sea procesado por <code>UnifiedFileProcessorV2</code>.
                        </Typography>
                    </Box>
                ) : (
                    <TableContainer>
                        <Table size="small">
                            <TableHead>
                                <TableRow>
                                    <TableCell>Cuándo</TableCell>
                                    <TableCell>Tipo</TableCell>
                                    <TableCell>Archivo</TableCell>
                                    <TableCell>Estado</TableCell>
                                    <TableCell>Última fase</TableCell>
                                    <TableCell align="right">Mediciones</TableCell>
                                    <TableCell align="right">Duración</TableCell>
                                    <TableCell>Error</TableCell>
                                </TableRow>
                            </TableHead>
                            <TableBody>
                                {events.map((e) => {
                                    const step = extractStep(e.metadata);
                                    return (
                                        <TableRow key={e.id} hover>
                                            <TableCell sx={{ whiteSpace: 'nowrap' }}>
                                                {formatTimestamp(e.timestamp)}
                                            </TableCell>
                                            <TableCell>
                                                <Chip label={e.fileType} size="small" variant="outlined" />
                                            </TableCell>
                                            <TableCell sx={{ maxWidth: 280, overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                                <Tooltip title={e.fileName}>
                                                    <span>{e.fileName}</span>
                                                </Tooltip>
                                            </TableCell>
                                            <TableCell>
                                                <Chip
                                                    label={e.status}
                                                    color={STATUS_COLORS[e.status]}
                                                    size="small"
                                                />
                                            </TableCell>
                                            <TableCell>
                                                <Typography variant="caption" sx={{ fontFamily: 'monospace' }}>
                                                    {step}
                                                </Typography>
                                            </TableCell>
                                            <TableCell align="right">
                                                {e.dataPointsProcessed?.toLocaleString('es-ES') ?? '—'}
                                            </TableCell>
                                            <TableCell align="right">
                                                {formatDuration(e.processingTime)}
                                            </TableCell>
                                            <TableCell sx={{ maxWidth: 200, overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                                {e.errorMessage ? (
                                                    <Tooltip title={e.errorMessage}>
                                                        <Typography variant="caption" color="error.main">
                                                            {e.errorCode || 'ERROR'}
                                                        </Typography>
                                                    </Tooltip>
                                                ) : (
                                                    <Typography variant="caption" color="text.secondary">—</Typography>
                                                )}
                                            </TableCell>
                                        </TableRow>
                                    );
                                })}
                            </TableBody>
                        </Table>
                    </TableContainer>
                )}
            </Paper>
        </Container>
    );
};

export default IngestionStatusDashboard;
