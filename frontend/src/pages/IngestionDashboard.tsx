/**
 * Dashboard de Ingesta Automática
 * 
 * Panel para monitorear y gestionar la ingesta automática de archivos.
 * Solo visible para ADMIN.
 * 
 * @version 1.0
 * @date 2025-01-15
 */

import {
    PlayArrow as PlayIcon,
    Refresh as RefreshIcon,
    CheckCircle as CheckIcon,
    Error as ErrorIcon,
    Schedule as ScheduleIcon,
    Folder as FolderIcon,
    RestartAlt as RestartIcon
} from '@mui/icons-material';
import {
    Alert,
    Box,
    Button,
    Card,
    CardContent,
    Chip,
    CircularProgress,
    Container,
    Dialog,
    DialogActions,
    DialogContent,
    DialogTitle,
    Grid,
    LinearProgress,
    Paper,
    Snackbar,
    Table,
    TableBody,
    TableCell,
    TableContainer,
    TableHead,
    TableRow,
    TextField,
    Typography
} from '@mui/material';
import React, { useEffect, useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { apiService } from '../services/api';
import { logger } from '../utils/logger';

interface IngestionSummary {
    totalDetected: number;
    totalProcessed: number;
    totalFailed: number;
    totalPending: number;
    lastProcessedAt: string | null;
    byType: {
        [key: string]: {
            detected: number;
            processed: number;
            failed: number;
        };
    };
}

interface IngestionJob {
    id: string;
    fileName: string;
    fileType: string;
    status: 'PENDING' | 'PROCESSING' | 'COMPLETED' | 'FAILED';
    detectedAt: string;
    startedAt: string | null;
    completedAt: string | null;
    errorMessage: string | null;
    sessionIds: string[];
    Vehicle: {
        id: string;
        name: string;
        identifier: string;
    } | null;
}

const IngestionDashboard: React.FC = () => {
    const { user } = useAuth();
    const [summary, setSummary] = useState<IngestionSummary | null>(null);
    const [jobs, setJobs] = useState<IngestionJob[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [scanning, setScanning] = useState(false);
    const [processing, setProcessing] = useState(false);
    const [forceRescanning, setForceRescanning] = useState(false);
    const [fixingPending, setFixingPending] = useState(false);
    const [scanDialogOpen, setScanDialogOpen] = useState(false);
    const [forceRescanDialogOpen, setForceRescanDialogOpen] = useState(false);
    const [scanStartDate, setScanStartDate] = useState<string>('');
    const [forceStartDate, setForceStartDate] = useState<string>('');
    const [snackbar, setSnackbar] = useState<{ open: boolean; message: string; severity: 'success' | 'error' }>({
        open: false,
        message: '',
        severity: 'success'
    });

    // Verificar que sea ADMIN o MANAGER (solo ahermoso@rugexport.de)
    useEffect(() => {
        const isAdmin = user?.role === 'ADMIN';
        const isManager = user?.role === 'MANAGER';
        const isAllowedEmail = user?.email === 'ahermoso@rugexport.de';
        
        if (!isAdmin && !(isManager && isAllowedEmail)) {
            setError('No tienes permisos para acceder a esta página');
            setLoading(false);
        }
    }, [user]);

    // Cargar datos iniciales
    useEffect(() => {
        const isAdmin = user?.role === 'ADMIN';
        const isManager = user?.role === 'MANAGER';
        const isAllowedEmail = user?.email === 'ahermoso@rugexport.de';
        
        if (isAdmin || (isManager && isAllowedEmail)) {
            loadData();
            // Actualizar cada 30 segundos
            const interval = setInterval(loadData, 30000);
            return () => clearInterval(interval);
        }
    }, [user]);

    const loadData = async () => {
        try {
            setLoading(true);
            setError(null);

            // Cargar resumen
            const summaryResponse = await apiService.get<{ success: boolean; data: IngestionSummary }>('/api/ingestion/summary');
            if (summaryResponse.success && summaryResponse.data) {
                setSummary(summaryResponse.data);
            }

            // Cargar últimos jobs
            // ✅ MEJORA: Aumentar límite a 50 para ver más jobs (coincide con default del backend)
            const jobsResponse = await apiService.get<{ success: boolean; data: { jobs: IngestionJob[] } }>('/api/ingestion/jobs?limit=50');
            if (jobsResponse.success && jobsResponse.data) {
                setJobs(jobsResponse.data.jobs);
            }
        } catch (err: any) {
            logger.error('Error cargando datos de ingesta', err);
            setError(err.message || 'Error cargando datos');
        } finally {
            setLoading(false);
        }
    };

    const getDefaultStartDate = () => {
        const defaultDate = new Date();
        defaultDate.setDate(defaultDate.getDate() - 7);
        return defaultDate.toISOString().split('T')[0];
    };

    const handleScanClick = () => {
        setScanStartDate(getDefaultStartDate());
        setScanDialogOpen(true);
    };

    const handleScan = async () => {
        try {
            setScanning(true);
            setScanDialogOpen(false);

            const payload: any = {};
            if (scanStartDate) {
                payload.startDate = scanStartDate;
            }

            const response = await apiService.post<{ success: boolean; data: any }>('/api/ingestion/scan', payload);
            
            if (response.success) {
                setSnackbar({
                    open: true,
                    message: `Escaneo completado: ${response.data.filesDetected} archivos detectados, ${response.data.jobsCreated} jobs creados`,
                    severity: 'success'
                });
                await loadData();
            } else {
                throw new Error(response.error || 'Error en escaneo');
            }
        } catch (err: any) {
            logger.error('Error ejecutando escaneo', err);
            setSnackbar({
                open: true,
                message: `Error: ${err.message}`,
                severity: 'error'
            });
        } finally {
            setScanning(false);
        }
    };

    const handleProcess = async () => {
        try {
            setProcessing(true);
            // ✅ CAMBIO: No enviar límite - procesar TODOS los archivos disponibles
            // Esto permite encontrar todos los grupos completos de una vez
            const response = await apiService.post<{ success: boolean; data: any }>('/api/ingestion/process', {});
            
            if (response.success) {
                setSnackbar({
                    open: true,
                    message: `Procesamiento completado: ${response.data.jobsCompleted} jobs completados`,
                    severity: 'success'
                });
                await loadData();
            } else {
                throw new Error(response.error || 'Error en procesamiento');
            }
        } catch (err: any) {
            logger.error('Error ejecutando procesamiento', err);
            setSnackbar({
                open: true,
                message: `Error: ${err.message}`,
                severity: 'error'
            });
        } finally {
            setProcessing(false);
        }
    };

    const handleForceRescanClick = () => {
        setForceStartDate(getDefaultStartDate());
        setForceRescanDialogOpen(true);
    };

    const handleForceRescan = async () => {
        try {
            setForceRescanning(true);
            setForceRescanDialogOpen(false);
            
            const payload: any = {};
            if (forceStartDate) {
                payload.startDate = forceStartDate;
            }
            
            const response = await apiService.post<{ success: boolean; data: any; message?: string }>('/api/ingestion/force-rescan', payload);
            
            if (response.success) {
                setSnackbar({
                    open: true,
                    message: response.message || `Force rescan completado: ${response.data.filesDetected} archivos detectados, ${response.data.jobsCreated} jobs creados`,
                    severity: 'success'
                });
                await loadData();
            } else {
                throw new Error(response.error || 'Error en force rescan');
            }
        } catch (err: any) {
            logger.error('Error ejecutando force rescan', err);
            setSnackbar({
                open: true,
                message: `Error: ${err.message}`,
                severity: 'error'
            });
        } finally {
            setForceRescanning(false);
        }
    };

    const handleFixPending = async () => {
        try {
            setFixingPending(true);
            
            const response = await apiService.post<{ success: boolean; data: any; message?: string }>('/api/ingestion/fix-pending', {});
            
            if (response.success) {
                const fixedCount = response.data?.fixed || 0;
                setSnackbar({
                    open: true,
                    message: response.message || `Corrección completada: ${fixedCount} archivos corregidos`,
                    severity: 'success'
                });
                await loadData();
            } else {
                throw new Error(response.error || 'Error en corrección');
            }
        } catch (err: any) {
            logger.error('Error ejecutando corrección de PENDING', err);
            setSnackbar({
                open: true,
                message: `Error: ${err.message}`,
                severity: 'error'
            });
        } finally {
            setFixingPending(false);
        }
    };

    const getStatusColor = (status: string) => {
        switch (status) {
            case 'COMPLETED': return 'success';
            case 'FAILED': return 'error';
            case 'PROCESSING': return 'info';
            case 'PENDING': return 'warning';
            default: return 'default';
        }
    };

    const getStatusIcon = (status: string) => {
        switch (status) {
            case 'COMPLETED': return <CheckIcon fontSize="small" />;
            case 'FAILED': return <ErrorIcon fontSize="small" />;
            case 'PROCESSING': return <CircularProgress size={16} />;
            case 'PENDING': return <ScheduleIcon fontSize="small" />;
            default: return null;
        }
    };

    const isAdmin = user?.role === 'ADMIN';
    const isManager = user?.role === 'MANAGER';
    const isAllowedEmail = user?.email === 'ahermoso@rugexport.de';
    
    if (!isAdmin && !(isManager && isAllowedEmail)) {
        return (
            <Container maxWidth="lg" sx={{ mt: 4, mb: 4 }}>
                <Alert severity="error">
                    No tienes permisos para acceder a esta página
                </Alert>
            </Container>
        );
    }

    if (loading && !summary) {
        return (
            <Container maxWidth="lg" sx={{ mt: 4, mb: 4 }}>
                <Box display="flex" justifyContent="center" alignItems="center" minHeight="400px">
                    <CircularProgress />
                </Box>
            </Container>
        );
    }

    if (error && !summary) {
        return (
            <Container maxWidth="lg" sx={{ mt: 4, mb: 4 }}>
                <Alert severity="error">{error}</Alert>
            </Container>
        );
    }

    return (
        <Container maxWidth="lg" sx={{ mt: 4, mb: 4 }}>
            <Box sx={{ mb: 4 }}>
                <Typography variant="h4" gutterBottom>
                    Dashboard de Ingesta Automática
                </Typography>
                <Typography variant="body2" color="text.secondary">
                    Monitoreo y gestión de la ingesta automática de archivos DOBACK
                </Typography>
            </Box>

            {/* Botones de acción */}
            <Box sx={{ mb: 3, display: 'flex', gap: 2, flexWrap: 'wrap' }}>
                <Button
                    variant="contained"
                    startIcon={scanning ? <CircularProgress size={20} /> : <RefreshIcon />}
                    onClick={handleScanClick}
                    disabled={scanning || processing || forceRescanning}
                >
                    {scanning ? 'Escaneando...' : 'Ejecutar Escaneo Manual'}
                </Button>
                <Button
                    variant="contained"
                    color="secondary"
                    startIcon={processing ? <CircularProgress size={20} /> : <PlayIcon />}
                    onClick={handleProcess}
                    disabled={scanning || processing || forceRescanning}
                >
                    {processing ? 'Procesando...' : 'Procesar Pendientes'}
                </Button>
                <Button
                    variant="contained"
                    color="warning"
                    startIcon={forceRescanning ? <CircularProgress size={20} /> : <RestartIcon />}
                    onClick={handleForceRescanClick}
                    disabled={scanning || processing || forceRescanning}
                >
                    {forceRescanning ? 'Forzando Reprocesamiento...' : 'Forzar Reprocesamiento'}
                </Button>
                <Button
                    variant="outlined"
                    color="info"
                    startIcon={<CheckIcon />}
                    onClick={handleFixPending}
                    disabled={scanning || processing || forceRescanning || fixingPending}
                >
                    {fixingPending ? 'Corrigiendo...' : 'Corregir PENDING Huérfanos'}
                </Button>
                <Button
                    variant="outlined"
                    startIcon={<RefreshIcon />}
                    onClick={loadData}
                    disabled={scanning || processing || forceRescanning}
                >
                    Actualizar
                </Button>
            </Box>

            {/* Resumen de estadísticas */}
            {summary && (
                <Grid container spacing={3} sx={{ mb: 4 }}>
                    <Grid item xs={12} sm={6} md={3}>
                        <Card>
                            <CardContent>
                                <Typography color="text.secondary" gutterBottom>
                                    Archivos Detectados
                                </Typography>
                                <Typography variant="h4">
                                    {summary.totalDetected}
                                </Typography>
                            </CardContent>
                        </Card>
                    </Grid>
                    <Grid item xs={12} sm={6} md={3}>
                        <Card>
                            <CardContent>
                                <Typography color="text.secondary" gutterBottom>
                                    Procesados Exitosamente
                                </Typography>
                                <Typography variant="h4" color="success.main">
                                    {summary.totalProcessed}
                                </Typography>
                            </CardContent>
                        </Card>
                    </Grid>
                    <Grid item xs={12} sm={6} md={3}>
                        <Card>
                            <CardContent>
                                <Typography color="text.secondary" gutterBottom>
                                    Fallidos
                                </Typography>
                                <Typography variant="h4" color="error.main">
                                    {summary.totalFailed}
                                </Typography>
                            </CardContent>
                        </Card>
                    </Grid>
                    <Grid item xs={12} sm={6} md={3}>
                        <Card>
                            <CardContent>
                                <Typography color="text.secondary" gutterBottom>
                                    Pendientes
                                </Typography>
                                <Typography variant="h4" color="warning.main">
                                    {summary.totalPending}
                                </Typography>
                            </CardContent>
                        </Card>
                    </Grid>
                </Grid>
            )}

            {/* Estadísticas por tipo */}
            {summary && (
                <Card sx={{ mb: 4 }}>
                    <CardContent>
                        <Typography variant="h6" gutterBottom>
                            Estadísticas por Tipo de Archivo
                        </Typography>
                        <Grid container spacing={2}>
                            {Object.entries(summary.byType).map(([type, stats]) => (
                                <Grid item xs={12} sm={6} md={3} key={type}>
                                    <Paper sx={{ p: 2 }}>
                                        <Typography variant="subtitle2" gutterBottom>
                                            {type}
                                        </Typography>
                                        <Typography variant="body2" color="text.secondary">
                                            Detectados: {stats.detected}
                                        </Typography>
                                        <Typography variant="body2" color="success.main">
                                            Procesados: {stats.processed}
                                        </Typography>
                                        <Typography variant="body2" color="error.main">
                                            Fallidos: {stats.failed}
                                        </Typography>
                                    </Paper>
                                </Grid>
                            ))}
                        </Grid>
                    </CardContent>
                </Card>
            )}

            {/* Lista de últimos jobs */}
            <Card>
                <CardContent>
                    <Typography variant="h6" gutterBottom>
                        Últimos Jobs Procesados
                    </Typography>
                    <TableContainer>
                        <Table>
                            <TableHead>
                                <TableRow>
                                    <TableCell>Archivo</TableCell>
                                    <TableCell>Tipo</TableCell>
                                    <TableCell>Vehículo</TableCell>
                                    <TableCell>Estado</TableCell>
                                    <TableCell>Detectado</TableCell>
                                    <TableCell>Completado</TableCell>
                                    <TableCell>Sesiones</TableCell>
                                </TableRow>
                            </TableHead>
                            <TableBody>
                                {jobs.length === 0 ? (
                                    <TableRow>
                                        <TableCell colSpan={7} align="center">
                                            No hay jobs para mostrar
                                        </TableCell>
                                    </TableRow>
                                ) : (
                                    jobs.map((job) => (
                                        <TableRow key={job.id}>
                                            <TableCell>
                                                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                                                    <FolderIcon fontSize="small" />
                                                    {job.fileName}
                                                </Box>
                                            </TableCell>
                                            <TableCell>
                                                <Chip label={job.fileType} size="small" />
                                            </TableCell>
                                            <TableCell>
                                                {job.Vehicle ? job.Vehicle.name : '-'}
                                            </TableCell>
                                            <TableCell>
                                                <Chip
                                                    icon={getStatusIcon(job.status)}
                                                    label={job.status}
                                                    color={getStatusColor(job.status) as any}
                                                    size="small"
                                                />
                                            </TableCell>
                                            <TableCell>
                                                {new Date(job.detectedAt).toLocaleString('es-ES')}
                                            </TableCell>
                                            <TableCell>
                                                {job.completedAt
                                                    ? new Date(job.completedAt).toLocaleString('es-ES')
                                                    : '-'}
                                            </TableCell>
                                            <TableCell>
                                                {job.sessionIds.length > 0 ? (
                                                    <Chip label={job.sessionIds.length} size="small" color="success" />
                                                ) : (
                                                    '-'
                                                )}
                                            </TableCell>
                                        </TableRow>
                                    ))
                                )}
                            </TableBody>
                        </Table>
                    </TableContainer>
                </CardContent>
            </Card>

            {/* Dialog para escaneo manual */}
            <Dialog
                open={scanDialogOpen}
                onClose={() => !scanning && setScanDialogOpen(false)}
                maxWidth="sm"
                fullWidth
            >
                <DialogTitle>
                    Ejecutar Escaneo Manual
                </DialogTitle>
                <DialogContent>
                    <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                        Selecciona el día a partir del cual buscar archivos al ejecutar el escaneo manual.
                    </Typography>
                    <TextField
                        label="Fecha de inicio"
                        type="date"
                        value={scanStartDate}
                        onChange={(e) => setScanStartDate(e.target.value)}
                        fullWidth
                        InputLabelProps={{
                            shrink: true
                        }}
                        sx={{ mt: 1 }}
                    />
                </DialogContent>
                <DialogActions>
                    <Button
                        onClick={() => setScanDialogOpen(false)}
                        disabled={scanning}
                    >
                        Cancelar
                    </Button>
                    <Button
                        onClick={handleScan}
                        variant="contained"
                        disabled={scanning || !scanStartDate}
                        startIcon={scanning ? <CircularProgress size={20} /> : <RefreshIcon />}
                    >
                        {scanning ? 'Escaneando...' : 'Ejecutar Escaneo'}
                    </Button>
                </DialogActions>
            </Dialog>

            {/* Dialog para seleccionar fecha de inicio */}
            <Dialog
                open={forceRescanDialogOpen}
                onClose={() => !forceRescanning && setForceRescanDialogOpen(false)}
                maxWidth="sm"
                fullWidth
            >
                <DialogTitle>
                    Forzar Reprocesamiento
                </DialogTitle>
                <DialogContent>
                    <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                        Selecciona el día a partir del cual buscar archivos. Solo se procesarán archivos con fecha igual o posterior a la seleccionada.
                    </Typography>
                    <TextField
                        label="Fecha de inicio"
                        type="date"
                        value={forceStartDate}
                        onChange={(e) => setForceStartDate(e.target.value)}
                        fullWidth
                        InputLabelProps={{
                            shrink: true,
                        }}
                        sx={{ mt: 1 }}
                    />
                </DialogContent>
                <DialogActions>
                    <Button
                        onClick={() => setForceRescanDialogOpen(false)}
                        disabled={forceRescanning}
                    >
                        Cancelar
                    </Button>
                    <Button
                        onClick={handleForceRescan}
                        variant="contained"
                        color="warning"
                        disabled={forceRescanning || !forceStartDate}
                        startIcon={forceRescanning ? <CircularProgress size={20} /> : <RestartIcon />}
                    >
                        {forceRescanning ? 'Procesando...' : 'Forzar Reprocesamiento'}
                    </Button>
                </DialogActions>
            </Dialog>

            {/* Snackbar para notificaciones */}
            <Snackbar
                open={snackbar.open}
                autoHideDuration={6000}
                onClose={() => setSnackbar({ ...snackbar, open: false })}
                message={snackbar.message}
            />
        </Container>
    );
};

export default IngestionDashboard;

