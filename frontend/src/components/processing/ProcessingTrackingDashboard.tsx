import {
    ArrowPathIcon,
    CheckCircleIcon,
    ClockIcon,
    DocumentArrowDownIcon,
    InformationCircleIcon,
    XCircleIcon
} from '@heroicons/react/24/outline';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Chip from '@mui/material/Chip';
import type { ChipProps } from '@mui/material/Chip';
import CircularProgress from '@mui/material/CircularProgress';
import Grid from '@mui/material/Grid';
import MuiLink from '@mui/material/Link';
import LinearProgress from '@mui/material/LinearProgress';
import Paper from '@mui/material/Paper';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import Typography from '@mui/material/Typography';
import React, { useCallback, useEffect, useState } from 'react';
import { Link as RouterLink } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { apiService } from '../../services/api';
import { logger } from '../../utils/logger';

interface ProcessingFile {
    id: string;
    filename: string;
    type: 'GPS' | 'ESTABILIDAD' | 'ROTATIVO' | 'CAN';
    status: 'pending' | 'processing' | 'completed' | 'failed';
    progress: number;
    vehicle_id: string;
    vehicle_name: string;
    organization_id: string;
    uploaded_at: string;
    processed_at?: string;
    error_message?: string;
    records_processed?: number;
    total_records?: number;
    file_size: number;
}

interface ProcessingStats {
    totalFiles: number;
    pendingFiles: number;
    processingFiles: number;
    completedFiles: number;
    failedFiles: number;
    totalRecords: number;
    processedRecords: number;
    avgProcessingTime: number;
}

interface ProcessingEvent {
    id: string;
    file_id: string;
    filename: string;
    event_type: 'upload' | 'start_processing' | 'progress' | 'complete' | 'error';
    message: string;
    timestamp: string;
    details?: unknown;
}

interface ProcessingTrackingDashboardProps {
    autoRefresh?: boolean;
    refreshInterval?: number;
}

/** Respuesta real de GET /api/processing/events (ProcessingEvent en BBDD). */
interface BackendProcessingEventRow {
    id: string;
    fileName: string;
    filePath: string;
    fileType: string;
    vehicleId: string;
    organizationId: string;
    status: string;
    dataPointsProcessed?: number;
    processingTime?: number;
    errorMessage?: string;
    errorCode?: string;
    metadata?: unknown;
    timestamp: string;
}

function adaptBackendEvent(e: BackendProcessingEventRow): ProcessingEvent {
    let event_type: ProcessingEvent['event_type'] = 'progress';
    if (e.status === 'COMPLETED') event_type = 'complete';
    else if (e.status === 'FAILED') event_type = 'error';
    else if (e.status === 'STARTED' || e.status === 'SKIPPED') event_type = 'upload';
    const message =
        e.errorMessage ||
        `${e.fileType} — ${e.status}${
            e.dataPointsProcessed != null ? ` (${e.dataPointsProcessed} pts)` : ''
        }`;
    return {
        id: e.id,
        file_id: e.vehicleId,
        filename: e.fileName,
        event_type,
        message,
        timestamp: typeof e.timestamp === 'string' ? e.timestamp : new Date(e.timestamp).toISOString(),
        details: e.metadata as ProcessingEvent['details']
    };
}

/** Respuesta de GET /api/processing/stats. */
interface BackendProcessingStatistics {
    totalFiles: number;
    successfulFiles: number;
    failedFiles: number;
    skippedFiles: number;
    totalDataPoints: number;
    averageProcessingTime: number;
}

function adaptBackendStats(s: BackendProcessingStatistics): ProcessingStats {
    const inFlight = Math.max(
        0,
        s.totalFiles - s.successfulFiles - s.failedFiles - s.skippedFiles
    );
    return {
        totalFiles: s.totalFiles,
        pendingFiles: inFlight,
        processingFiles: inFlight,
        completedFiles: s.successfulFiles,
        failedFiles: s.failedFiles,
        totalRecords: s.totalDataPoints,
        processedRecords: s.totalDataPoints,
        avgProcessingTime: Math.round(s.averageProcessingTime || 0)
    };
}

export const ProcessingTrackingDashboard: React.FC<ProcessingTrackingDashboardProps> = ({
    autoRefresh = true,
    refreshInterval = 30000
}) => {
    const { user } = useAuth();
    const [files, setFiles] = useState<ProcessingFile[]>([]);
    const [stats, setStats] = useState<ProcessingStats | null>(null);
    const [events, setEvents] = useState<ProcessingEvent[]>([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const loadProcessingFiles = useCallback(async () => {
        if (!user?.organizationId) return;

        setLoading(true);
        try {
            const res = await apiService.get<ProcessingFile[]>('/api/processing-tracking/files?limit=100');
            if (res.success && Array.isArray(res.data)) {
                setFiles(res.data);
                setError(null);
            } else {
                setFiles([]);
                setError(res.error ?? 'No se pudieron cargar los archivos');
            }
        } catch (error) {
            logger.error('Error cargando archivos de procesamiento', { error });
            setFiles([]);
            setError('Error cargando archivos de procesamiento');
        } finally {
            setLoading(false);
        }
    }, [user?.organizationId]);

    const loadProcessingStats = useCallback(async () => {
        if (!user?.organizationId) return;

        try {
            const res = await apiService.get<BackendProcessingStatistics>('/api/processing-tracking/stats');
            if (res.success && res.data && typeof res.data === 'object' && 'totalFiles' in res.data) {
                setStats(adaptBackendStats(res.data as BackendProcessingStatistics));
            } else {
                setStats(null);
            }
        } catch (error) {
            logger.error('Error cargando estadísticas de procesamiento', { error });
            setStats(null);
        }
    }, [user?.organizationId]);

    const loadProcessingEvents = useCallback(async () => {
        if (!user?.organizationId) return;

        try {
            const res = await apiService.get<BackendProcessingEventRow[]>('/api/processing-tracking/events?limit=50');
            if (res.success && Array.isArray(res.data)) {
                setEvents(res.data.map(adaptBackendEvent));
            } else {
                setEvents([]);
            }
        } catch (error) {
            logger.error('Error cargando eventos de procesamiento', { error });
            setEvents([]);
        }
    }, [user?.organizationId]);

    useEffect(() => {
        void loadProcessingFiles();
    }, [loadProcessingFiles]);

    useEffect(() => {
        void loadProcessingStats();
        void loadProcessingEvents();
    }, [user?.organizationId, loadProcessingStats, loadProcessingEvents]);

    // Auto-refresh
    useEffect(() => {
        if (autoRefresh && refreshInterval > 0) {
            const interval = setInterval(() => {
                loadProcessingFiles();
                loadProcessingStats();
                loadProcessingEvents();
            }, refreshInterval);

            return () => clearInterval(interval);
        }
        return undefined;
    }, [autoRefresh, refreshInterval, loadProcessingFiles, loadProcessingStats, loadProcessingEvents]);

    const getStatusColor = (status: string): ChipProps['color'] => {
        switch (status) {
            case 'completed': return 'success';
            case 'processing': return 'info';
            case 'pending': return 'warning';
            case 'failed': return 'error';
            default: return 'default';
        }
    };

    const getStatusIcon = (status: string) => {
        switch (status) {
            case 'completed': return <CheckCircleIcon className="h-5 w-5" />;
            case 'processing': return <ArrowPathIcon className="h-5 w-5 animate-spin" />;
            case 'pending': return <ClockIcon className="h-5 w-5" />;
            case 'failed': return <XCircleIcon className="h-5 w-5" />;
            default: return <InformationCircleIcon className="h-5 w-5" />;
        }
    };

    const formatFileSize = (bytes: number) => {
        const sizes = ['Bytes', 'KB', 'MB', 'GB'];
        if (bytes === 0) return '0 Bytes';
        const i = Math.floor(Math.log(bytes) / Math.log(1024));
        return Math.round(bytes / Math.pow(1024, i) * 100) / 100 + ' ' + sizes[i];
    };

    // const formatDuration = (seconds: number) => {
    //     const minutes = Math.floor(seconds / 60);
    //     const remainingSeconds = seconds % 60;
    //     return `${minutes}m ${remainingSeconds}s`;
    // };

    return (
        <Box sx={{ p: 3 }}>
            {/* Header */}
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
                <Typography variant="h5" gutterBottom>
                    Tracking de Procesamiento de Archivos
                </Typography>
                <Button
                    variant="outlined"
                    startIcon={<ArrowPathIcon className="h-5 w-5" />}
                    onClick={loadProcessingFiles}
                    disabled={loading}
                >
                    Actualizar
                </Button>
            </Box>

            {error && (
                <Alert severity="error" sx={{ mb: 3 }} onClose={() => setError(null)}>
                    {error}
                </Alert>
            )}

            {/* Estadísticas */}
            {stats && (
                <Grid container spacing={3} sx={{ mb: 3 }}>
                    <Grid item xs={12} sm={6} md={3}>
                        <Card>
                            <CardContent>
                                <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                                    <Box>
                                        <Typography color="text.secondary" gutterBottom>
                                            Total Archivos
                                        </Typography>
                                        <Typography variant="h4">
                                            {stats.totalFiles}
                                        </Typography>
                                    </Box>
                                    <DocumentArrowDownIcon className="h-8 w-8 text-blue-500" />
                                </Box>
                            </CardContent>
                        </Card>
                    </Grid>
                    <Grid item xs={12} sm={6} md={3}>
                        <Card>
                            <CardContent>
                                <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                                    <Box>
                                        <Typography color="text.secondary" gutterBottom>
                                            Procesando
                                        </Typography>
                                        <Typography variant="h4">
                                            {stats.processingFiles}
                                        </Typography>
                                    </Box>
                                    <ArrowPathIcon className="h-8 w-8 text-orange-500 animate-spin" />
                                </Box>
                            </CardContent>
                        </Card>
                    </Grid>
                    <Grid item xs={12} sm={6} md={3}>
                        <Card>
                            <CardContent>
                                <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                                    <Box>
                                        <Typography color="text.secondary" gutterBottom>
                                            Completados
                                        </Typography>
                                        <Typography variant="h4">
                                            {stats.completedFiles}
                                        </Typography>
                                    </Box>
                                    <CheckCircleIcon className="h-8 w-8 text-green-500" />
                                </Box>
                            </CardContent>
                        </Card>
                    </Grid>
                    <Grid item xs={12} sm={6} md={3}>
                        <Card>
                            <CardContent>
                                <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                                    <Box>
                                        <Typography color="text.secondary" gutterBottom>
                                            Con Errores
                                        </Typography>
                                        <Typography variant="h4">
                                            {stats.failedFiles}
                                        </Typography>
                                    </Box>
                                    <XCircleIcon className="h-8 w-8 text-red-500" />
                                </Box>
                            </CardContent>
                        </Card>
                    </Grid>
                </Grid>
            )}

            <Grid container spacing={3}>
                {/* Lista de Archivos */}
                <Grid item xs={12} md={8}>
                    <Card>
                        <CardContent>
                            <Typography variant="h6" gutterBottom>
                                Archivos de Procesamiento ({files.length})
                            </Typography>
                            <Alert severity="info" sx={{ mb: 2 }}>
                                <Typography variant="body2">
                                    El reproceso y el borrado <strong>por fila</strong> no están disponibles en esta API (respuestas{' '}
                                    <code>PROCESSING_FILE_REPROCESS_NOT_IMPLEMENTED</code> /{' '}
                                    <code>PROCESSING_FILE_DELETE_NOT_IMPLEMENTED</code>). Use la{' '}
                                    <MuiLink component={RouterLink} to="/operations/ingestion" underline="hover">
                                        cola de ingesta
                                    </MuiLink>{' '}
                                    u otras rutas de regeneración documentadas en el plan de pipeline.
                                </Typography>
                            </Alert>
                            <TableContainer component={Paper} sx={{ maxHeight: 600 }}>
                                <Table stickyHeader size="small">
                                    <TableHead>
                                        <TableRow>
                                            <TableCell>Archivo</TableCell>
                                            <TableCell>Vehículo</TableCell>
                                            <TableCell>Tipo</TableCell>
                                            <TableCell>Estado</TableCell>
                                            <TableCell>Progreso</TableCell>
                                            <TableCell>Tamaño</TableCell>
                                        </TableRow>
                                    </TableHead>
                                    <TableBody>
                                        {loading ? (
                                            <TableRow>
                                                <TableCell colSpan={6} align="center">
                                                    <CircularProgress size={24} />
                                                    <Typography variant="body2" sx={{ mt: 1 }}>
                                                        Cargando archivos...
                                                    </Typography>
                                                </TableCell>
                                            </TableRow>
                                        ) : files.length === 0 ? (
                                            <TableRow>
                                                <TableCell colSpan={6} align="center">
                                                    <Typography variant="body2" color="text.secondary">
                                                        No hay archivos de procesamiento
                                                    </Typography>
                                                </TableCell>
                                            </TableRow>
                                        ) : (
                                            files.map((file) => (
                                                <TableRow key={file.id} hover>
                                                    <TableCell>
                                                        <Box>
                                                            <Typography variant="body2" fontWeight="medium">
                                                                {file.filename}
                                                            </Typography>
                                                            <Typography variant="caption" color="text.secondary">
                                                                {new Date(file.uploaded_at).toLocaleString('es-ES')}
                                                            </Typography>
                                                        </Box>
                                                    </TableCell>
                                                    <TableCell>
                                                        <Typography variant="body2">
                                                            {file.vehicle_name}
                                                        </Typography>
                                                        <Typography variant="caption" color="text.secondary">
                                                            {file.vehicle_id}
                                                        </Typography>
                                                    </TableCell>
                                                    <TableCell>
                                                        <Chip
                                                            label={file.type}
                                                            size="small"
                                                            color="primary"
                                                            variant="outlined"
                                                        />
                                                    </TableCell>
                                                    <TableCell>
                                                        <Chip
                                                            icon={getStatusIcon(file.status)}
                                                            label={file.status.toUpperCase()}
                                                            size="small"
                                                            color={getStatusColor(file.status)}
                                                        />
                                                    </TableCell>
                                                    <TableCell>
                                                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                                                            <LinearProgress
                                                                variant="determinate"
                                                                value={file.progress}
                                                                sx={{ width: 60 }}
                                                            />
                                                            <Typography variant="caption">
                                                                {file.progress}%
                                                            </Typography>
                                                        </Box>
                                                        {file.records_processed && file.total_records && (
                                                            <Typography variant="caption" color="text.secondary">
                                                                {file.records_processed}/{file.total_records} registros
                                                            </Typography>
                                                        )}
                                                    </TableCell>
                                                    <TableCell>
                                                        <Typography variant="body2">
                                                            {formatFileSize(file.file_size)}
                                                        </Typography>
                                                    </TableCell>
                                                </TableRow>
                                            ))
                                        )}
                                    </TableBody>
                                </Table>
                            </TableContainer>
                        </CardContent>
                    </Card>
                </Grid>

                {/* Eventos Recientes */}
                <Grid item xs={12} md={4}>
                    <Card>
                        <CardContent>
                            <Typography variant="h6" gutterBottom>
                                Eventos Recientes ({events.length})
                            </Typography>
                            <Box sx={{ maxHeight: 600, overflowY: 'auto' }}>
                                {events.length === 0 ? (
                                    <Typography variant="body2" color="text.secondary" align="center">
                                        No hay eventos recientes
                                    </Typography>
                                ) : (
                                    events.map((event) => (
                                        <Box key={event.id} sx={{ mb: 2, p: 2, border: 1, borderColor: 'divider', borderRadius: 1 }}>
                                            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1 }}>
                                                {event.event_type === 'complete' && <CheckCircleIcon className="h-4 w-4 text-green-500" />}
                                                {event.event_type === 'error' && <XCircleIcon className="h-4 w-4 text-red-500" />}
                                                {event.event_type === 'progress' && <ArrowPathIcon className="h-4 w-4 text-blue-500" />}
                                                {event.event_type === 'upload' && <DocumentArrowDownIcon className="h-4 w-4 text-gray-500" />}
                                                <Typography variant="caption" fontWeight="medium">
                                                    {event.event_type.toUpperCase()}
                                                </Typography>
                                                <Typography variant="caption" color="text.secondary">
                                                    {new Date(event.timestamp).toLocaleTimeString('es-ES')}
                                                </Typography>
                                            </Box>
                                            <Typography variant="body2" sx={{ mb: 1 }}>
                                                {event.filename}
                                            </Typography>
                                            <Typography variant="caption" color="text.secondary">
                                                {event.message}
                                            </Typography>
                                        </Box>
                                    ))
                                )}
                            </Box>
                        </CardContent>
                    </Card>
                </Grid>
            </Grid>
        </Box>
    );
};