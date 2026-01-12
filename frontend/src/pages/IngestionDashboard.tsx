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
    CalendarToday as CalendarIcon,
    CheckCircle as CheckIcon,
    Error as ErrorIcon,
    ExpandMore as ExpandMoreIcon,
    Folder as FolderIcon,
    PlayArrow as PlayIcon,
    Refresh as RefreshIcon,
    RestartAlt as RestartIcon,
    Schedule as ScheduleIcon,
    Timeline as TimelineIcon,
    Warning as WarningIcon
} from '@mui/icons-material';
import {
    Accordion,
    AccordionDetails,
    AccordionSummary,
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

// Nuevas interfaces para el resumen diario
interface DailySummary {
    date: string;
    summary: {
        totalVehicles: number;
        totalSuccessfulSessions: number;
        totalFailedUploads: number;
        vehiclesWithIssues: number;
    };
    vehicles: VehicleSummary[];
    message?: string;
}

interface VehicleSummary {
    vehicleId: string;
    vehicleName: string;
    vehicleIdentifier: string;
    successfulSessions: number;
    failedUploads: number;
    missingFiles: string[];
    sessionIds: string[];
    uploadedFiles: {
        type: string;
        filename: string;
        uploadedAt: string;
    }[];
    ingestionJobs: {
        id: string;
        fileName: string;
        fileType: string;
        status: string;
        errorMessage?: string;
        detectedAt: string;
        completedAt?: string;
    }[];
    lastActivity: string;
}

const IngestionDashboard: React.FC = () => {
    const { user } = useAuth();
    const [summary, setSummary] = useState<IngestionSummary | null>(null);
    const [jobs, setJobs] = useState<IngestionJob[]>([]);
    const [dailySummary, setDailySummary] = useState<DailySummary | null>(null);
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
    const [selectedDate, setSelectedDate] = useState<string>(
        new Date().toISOString().split('T')[0]
    );
    const [autoFindData, setAutoFindData] = useState(false);
    const [expandedVehicles, setExpandedVehicles] = useState<Set<string>>(new Set());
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

    // Cargar datos iniciales - buscar automáticamente datos recientes
    useEffect(() => {
        const isAdmin = user?.role === 'ADMIN';
        const isManager = user?.role === 'MANAGER';
        const isAllowedEmail = user?.email === 'ahermoso@rugexport.de';

        // ✅ CORRECCIÓN: Precedencia de operadores correcta
        if ((isAdmin || (isManager && isAllowedEmail)) && !dailySummary) {
            setAutoFindData(true);
            loadData();
            // ✅ CORRECCIÓN: NO usar setInterval automático - solo recargar manualmente
            // El auto-refresh cada 30s causaba problemas cuando el backend se reiniciaba
        }
    }, [user]);

    // Recargar cuando cambia la fecha seleccionada
    useEffect(() => {
        const isAdmin = user?.role === 'ADMIN';
        const isManager = user?.role === 'MANAGER';
        const isAllowedEmail = user?.email === 'ahermoso@rugexport.de';

        // ✅ CORRECCIÓN: Precedencia de operadores correcta
        if ((isAdmin || (isManager && isAllowedEmail)) && dailySummary && !autoFindData) {
            loadData();
        }
    }, [selectedDate]);

    const loadData = async () => {
        try {
            setLoading(true);
            setError(null);

            // Cargar resumen diario (con búsqueda automática si es necesario)
            let dateToUse = selectedDate;
            if (autoFindData) {
                logger.info('🔍 Buscando datos recientes de los últimos 7 días...');
                const today = new Date();
                let dataFound = false;

                // ✅ CORRECCIÓN: Buscar solo los últimos 7 días (no 30) para evitar sobrecarga
                for (let i = 0; i < 7 && !dataFound; i++) {
                    const testDate = new Date(today);
                    testDate.setDate(today.getDate() - i);
                    const dateStr = testDate.toISOString().split('T')[0];

                    try {
                        logger.info(`🔍 Probando fecha: ${dateStr}`);
                        const dailyResponse = await apiService.get<{ success: boolean; data: DailySummary }>(
                            `/api/ingestion/daily-summary?date=${dateStr}`
                        );

                        if (dailyResponse.success && dailyResponse.data && dailyResponse.data.summary.totalVehicles > 0) {
                            logger.info(`✅ Datos encontrados para: ${dateStr}`);
                            setSelectedDate(dateStr);
                            setDailySummary(dailyResponse.data);
                            setAutoFindData(false);
                            dateToUse = dateStr;
                            dataFound = true;
                            break;
                        }
                    } catch (err: any) {
                        logger.warn(`⚠️ Error buscando datos para ${dateStr}:`, err.message);
                        continue;
                    }
                }

                // ✅ CORRECCIÓN: Si no se encontraron datos, mostrar mensaje claro
                if (!dataFound) {
                    setAutoFindData(false);
                    setError('No se encontraron datos de los últimos 7 días. Usa el selector de fecha para buscar en un rango específico.');
                    setLoading(false);
                    return;
                }
            } else {
                const dailyResponse = await apiService.get<{ success: boolean; data: DailySummary }>(
                    `/api/ingestion/daily-summary?date=${dateToUse}`
                );
                if (dailyResponse.success && dailyResponse.data) {
                    setDailySummary(dailyResponse.data);
                }
            }

            // Cargar resumen original
            const summaryResponse = await apiService.get<{ success: boolean; data: IngestionSummary }>('/api/ingestion/summary');
            if (summaryResponse.success && summaryResponse.data) {
                setSummary(summaryResponse.data);
            }

            // Cargar últimos jobs
            const jobsResponse = await apiService.get<{ success: boolean; data: { jobs: IngestionJob[] } }>('/api/ingestion/jobs?limit=50');
            if (jobsResponse.success && jobsResponse.data) {
                setJobs(jobsResponse.data.jobs);
            }
        } catch (err: any) {
            logger.error('Error cargando datos de ingesta', err);
            setError(err.message || 'Error cargando datos. Verifica que el backend esté funcionando correctamente.');
        } finally {
            setLoading(false);
        }
    };

    const getDefaultStartDate = () => {
        const defaultDate = new Date();
        defaultDate.setDate(defaultDate.getDate() - 7);
        return defaultDate.toISOString().split('T')[0];
    };

    const handleDateChange = (event: React.ChangeEvent<HTMLInputElement>) => {
        setSelectedDate(event.target.value);
    };

    const toggleVehicleExpansion = (vehicleId: string) => {
        const newExpanded = new Set(expandedVehicles);
        if (newExpanded.has(vehicleId)) {
            newExpanded.delete(vehicleId);
        } else {
            newExpanded.add(vehicleId);
        }
        setExpandedVehicles(newExpanded);
    };

    const getVehicleStatusColor = (vehicle: VehicleSummary) => {
        if (vehicle.successfulSessions > 0 && vehicle.failedUploads === 0 && vehicle.missingFiles.length === 0) {
            return 'success';
        } else if (vehicle.failedUploads > 0 || vehicle.missingFiles.length > 0) {
            return 'error';
        } else if (vehicle.uploadedFiles.length > 0) {
            return 'warning';
        }
        return 'default';
    };

    const getVehicleStatusIcon = (vehicle: VehicleSummary) => {
        if (vehicle.successfulSessions > 0 && vehicle.failedUploads === 0 && vehicle.missingFiles.length === 0) {
            return <CheckIcon color="success" />;
        } else if (vehicle.failedUploads > 0 || vehicle.missingFiles.length > 0) {
            return <ErrorIcon color="error" />;
        } else if (vehicle.uploadedFiles.length > 0) {
            return <WarningIcon color="warning" />;
        }
        return <FolderIcon />;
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
        <Container maxWidth="xl" sx={{ mt: 4, mb: 4 }}>
            {/* Header */}
            <Box sx={{ mb: 4 }}>
                <Box sx={{ display: 'flex', alignItems: 'center', mb: 2 }}>
                    <TimelineIcon sx={{ fontSize: 40, color: 'primary.main', mr: 2 }} />
                    <Box>
                        <Typography variant="h4" fontWeight="bold" sx={{ color: 'primary.main', mb: 1 }}>
                            Panel Completo de Ingesta
                        </Typography>
                        <Typography variant="body1" color="text.secondary">
                            Resumen diario de subidas y gestión completa de ingesta automática
                        </Typography>
                    </Box>
                </Box>

                {/* Selector de fecha para resumen diario */}
                <Card sx={{ mb: 3, p: 2 }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                        <CalendarIcon />
                        <TextField
                            label="Fecha del resumen diario"
                            type="date"
                            value={selectedDate}
                            onChange={handleDateChange}
                            InputLabelProps={{ shrink: true }}
                            sx={{ minWidth: 200 }}
                        />
                        <Button
                            variant="outlined"
                            startIcon={<RefreshIcon />}
                            onClick={loadData}
                            disabled={loading}
                        >
                            Actualizar
                        </Button>
                        <Button
                            variant="contained"
                            color="secondary"
                            onClick={() => {
                                setAutoFindData(true);
                                loadData();
                            }}
                            disabled={loading}
                        >
                            🔍 Encontrar Datos
                        </Button>
                    </Box>
                </Card>

                {/* KPIs del resumen diario */}
                {dailySummary && (
                    <Grid container spacing={3} sx={{ mb: 4 }}>
                        <Grid item xs={12} sm={6} md={3}>
                            <Card sx={{
                                height: '100%',
                                background: 'linear-gradient(135deg, #e3f2fd 0%, #bbdefb 100%)',
                                border: '1px solid #2196F3'
                            }}>
                                <CardContent sx={{ textAlign: 'center', p: 3 }}>
                                    <FolderIcon sx={{ fontSize: 48, color: '#2196F3', mb: 2 }} />
                                    <Typography color="text.secondary" gutterBottom fontWeight="500">
                                        Vehículos Activos
                                    </Typography>
                                    <Typography variant="h3" fontWeight="bold" color="#1976D2">
                                        {dailySummary.summary.totalVehicles}
                                    </Typography>
                                </CardContent>
                            </Card>
                        </Grid>
                        <Grid item xs={12} sm={6} md={3}>
                            <Card sx={{
                                height: '100%',
                                background: 'linear-gradient(135deg, #e8f5e8 0%, #c8e6c9 100%)',
                                border: '1px solid #4CAF50'
                            }}>
                                <CardContent sx={{ textAlign: 'center', p: 3 }}>
                                    <CheckIcon sx={{ fontSize: 48, color: '#4CAF50', mb: 2 }} />
                                    <Typography color="text.secondary" gutterBottom fontWeight="500">
                                        Sesiones Exitosas
                                    </Typography>
                                    <Typography variant="h3" fontWeight="bold" color="#2E7D32">
                                        {dailySummary.summary.totalSuccessfulSessions}
                                    </Typography>
                                </CardContent>
                            </Card>
                        </Grid>
                        <Grid item xs={12} sm={6} md={3}>
                            <Card sx={{
                                height: '100%',
                                background: 'linear-gradient(135deg, #ffebee 0%, #ffcdd2 100%)',
                                border: '1px solid #f44336'
                            }}>
                                <CardContent sx={{ textAlign: 'center', p: 3 }}>
                                    <ErrorIcon sx={{ fontSize: 48, color: '#f44336', mb: 2 }} />
                                    <Typography color="text.secondary" gutterBottom fontWeight="500">
                                        Subidas Fallidas
                                    </Typography>
                                    <Typography variant="h3" fontWeight="bold" color="#C62828">
                                        {dailySummary.summary.totalFailedUploads}
                                    </Typography>
                                </CardContent>
                            </Card>
                        </Grid>
                        <Grid item xs={12} sm={6} md={3}>
                            <Card sx={{
                                height: '100%',
                                background: 'linear-gradient(135deg, #fff3e0 0%, #ffcc02 100%)',
                                border: '1px solid #FF9800'
                            }}>
                                <CardContent sx={{ textAlign: 'center', p: 3 }}>
                                    <WarningIcon sx={{ fontSize: 48, color: '#FF9800', mb: 2 }} />
                                    <Typography color="text.secondary" gutterBottom fontWeight="500">
                                        Vehículos con Problemas
                                    </Typography>
                                    <Typography variant="h3" fontWeight="bold" color="#E65100">
                                        {dailySummary.summary.vehiclesWithIssues}
                                    </Typography>
                                </CardContent>
                            </Card>
                        </Grid>
                    </Grid>
                )}

                {/* Detalle por vehículo del resumen diario */}
                {dailySummary && (
                    <Card sx={{ mb: 4 }}>
                        <CardContent>
                            <Typography variant="h6" gutterBottom>
                                📊 Resumen Diario - {new Date(dailySummary.date).toLocaleDateString('es-ES', {
                                    weekday: 'long',
                                    year: 'numeric',
                                    month: 'long',
                                    day: 'numeric'
                                })}
                            </Typography>

                            {dailySummary.vehicles.length === 0 ? (
                                <Alert severity="info">
                                    {dailySummary.message || 'No hay actividad registrada para esta fecha'}
                                </Alert>
                            ) : (
                                dailySummary.vehicles.map((vehicle) => (
                                    <Accordion
                                        key={vehicle.vehicleId}
                                        expanded={expandedVehicles.has(vehicle.vehicleId)}
                                        onChange={() => toggleVehicleExpansion(vehicle.vehicleId)}
                                        sx={{ mb: 1 }}
                                    >
                                        <AccordionSummary
                                            expandIcon={<ExpandMoreIcon />}
                                            sx={{
                                                '& .MuiAccordionSummary-content': {
                                                    alignItems: 'center',
                                                    gap: 2
                                                }
                                            }}
                                        >
                                            {getVehicleStatusIcon(vehicle)}
                                            <Box sx={{ flex: 1 }}>
                                                <Typography variant="subtitle1" fontWeight="600">
                                                    {vehicle.vehicleName}
                                                    {vehicle.vehicleIdentifier && (
                                                        <Typography component="span" variant="body2" color="text.secondary" sx={{ ml: 1 }}>
                                                            ({vehicle.vehicleIdentifier})
                                                        </Typography>
                                                    )}
                                                </Typography>
                                            </Box>
                                            <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
                                                {vehicle.successfulSessions > 0 && (
                                                    <Chip
                                                        icon={<CheckIcon />}
                                                        label={`${vehicle.successfulSessions} sesión(es)`}
                                                        size="small"
                                                        color="success"
                                                    />
                                                )}
                                                {vehicle.failedUploads > 0 && (
                                                    <Chip
                                                        icon={<ErrorIcon />}
                                                        label={`${vehicle.failedUploads} fallo(s)`}
                                                        size="small"
                                                        color="error"
                                                    />
                                                )}
                                                {vehicle.missingFiles.length > 0 && (
                                                    <Chip
                                                        icon={<WarningIcon />}
                                                        label={`Faltan: ${vehicle.missingFiles.join(', ')}`}
                                                        size="small"
                                                        color="warning"
                                                    />
                                                )}
                                                <Typography variant="body2" color="text.secondary">
                                                    Última: {new Date(vehicle.lastActivity).toLocaleString('es-ES')}
                                                </Typography>
                                            </Box>
                                        </AccordionSummary>
                                        <AccordionDetails>
                                            <Grid container spacing={3}>
                                                {/* Archivos subidos */}
                                                <Grid item xs={12} md={6}>
                                                    <Typography variant="subtitle2" gutterBottom fontWeight="600">
                                                        📁 Archivos Subidos
                                                    </Typography>
                                                    {vehicle.uploadedFiles.length === 0 ? (
                                                        <Typography variant="body2" color="text.secondary">
                                                            Ningún archivo subido
                                                        </Typography>
                                                    ) : (
                                                        <TableContainer component={Paper} variant="outlined">
                                                            <Table size="small">
                                                                <TableHead>
                                                                    <TableRow>
                                                                        <TableCell>Tipo</TableCell>
                                                                        <TableCell>Archivo</TableCell>
                                                                        <TableCell>Subido</TableCell>
                                                                    </TableRow>
                                                                </TableHead>
                                                                <TableBody>
                                                                    {vehicle.uploadedFiles.map((file, index) => (
                                                                        <TableRow key={index}>
                                                                            <TableCell>
                                                                                <Chip label={file.type} size="small" />
                                                                            </TableCell>
                                                                            <TableCell>{file.filename}</TableCell>
                                                                            <TableCell>
                                                                                {new Date(file.uploadedAt).toLocaleString('es-ES')}
                                                                            </TableCell>
                                                                        </TableRow>
                                                                    ))}
                                                                </TableBody>
                                                            </Table>
                                                        </TableContainer>
                                                    )}
                                                </Grid>

                                                {/* Jobs de procesamiento */}
                                                <Grid item xs={12} md={6}>
                                                    <Typography variant="subtitle2" gutterBottom fontWeight="600">
                                                        ⚙️ Procesamiento Automático
                                                    </Typography>
                                                    {vehicle.ingestionJobs.length === 0 ? (
                                                        <Typography variant="body2" color="text.secondary">
                                                            Sin procesamiento automático
                                                        </Typography>
                                                    ) : (
                                                        <TableContainer component={Paper} variant="outlined">
                                                            <Table size="small">
                                                                <TableHead>
                                                                    <TableRow>
                                                                        <TableCell>Archivo</TableCell>
                                                                        <TableCell>Estado</TableCell>
                                                                        <TableCell>Detectado</TableCell>
                                                                    </TableRow>
                                                                </TableHead>
                                                                <TableBody>
                                                                    {vehicle.ingestionJobs.map((job) => (
                                                                        <TableRow key={job.id}>
                                                                            <TableCell>
                                                                                <Box>
                                                                                    <Typography variant="body2">
                                                                                        {job.fileName}
                                                                                    </Typography>
                                                                                    <Typography variant="caption" color="text.secondary">
                                                                                        {job.fileType}
                                                                                    </Typography>
                                                                                </Box>
                                                                            </TableCell>
                                                                            <TableCell>
                                                                                <Chip
                                                                                    label={job.status}
                                                                                    size="small"
                                                                                    color={getStatusColor(job.status) as any}
                                                                                />
                                                                                {job.errorMessage && (
                                                                                    <Typography variant="caption" color="error" sx={{ display: 'block', mt: 0.5 }}>
                                                                                        {job.errorMessage}
                                                                                    </Typography>
                                                                                )}
                                                                            </TableCell>
                                                                            <TableCell>
                                                                                {new Date(job.detectedAt).toLocaleString('es-ES')}
                                                                            </TableCell>
                                                                        </TableRow>
                                                                    ))}
                                                                </TableBody>
                                                            </Table>
                                                        </TableContainer>
                                                    )}
                                                </Grid>

                                                {/* Sesiones creadas */}
                                                {vehicle.sessionIds.length > 0 && (
                                                    <Grid item xs={12}>
                                                        <Typography variant="subtitle2" gutterBottom fontWeight="600">
                                                            ✅ Sesiones Creadas
                                                        </Typography>
                                                        <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
                                                            {vehicle.sessionIds.map((sessionId) => (
                                                                <Chip
                                                                    key={sessionId}
                                                                    icon={<CheckIcon />}
                                                                    label={`Sesión ${sessionId.slice(-8)}`}
                                                                    size="small"
                                                                    color="success"
                                                                />
                                                            ))}
                                                        </Box>
                                                    </Grid>
                                                )}
                                            </Grid>
                                        </AccordionDetails>
                                    </Accordion>
                                ))
                            )}
                        </CardContent>
                    </Card>
                )}

                {/* Información del Sistema */}
                <Alert severity="info" sx={{ mb: 3 }}>
                    <Typography variant="subtitle2" fontWeight="600" gutterBottom>
                        💡 Funcionalidades disponibles
                    </Typography>
                    <Typography variant="body2">
                        • <strong>Escaneo manual:</strong> Detecta archivos nuevos en el sistema de archivos
                        • <strong>Procesar pendientes:</strong> Procesa archivos detectados para crear sesiones
                        • <strong>Forzar reprocesamiento:</strong> Vuelve a procesar archivos desde una fecha específica
                        • <strong>Corregir PENDING:</strong> Arregla archivos que quedaron en estado pendiente
                        • <strong>Resumen diario:</strong> Muestra subidas exitosas y fallidas por vehículo y fecha
                    </Typography>
                </Alert>
            </Box>

            {/* Botones de acción */}
            <Card sx={{ mb: 4, background: 'linear-gradient(135deg, #f8f9fa 0%, #e9ecef 100%)' }}>
                <CardContent sx={{ p: 3 }}>
                    <Typography variant="h6" gutterBottom sx={{ display: 'flex', alignItems: 'center' }}>
                        <PlayIcon sx={{ mr: 1, color: 'primary.main' }} />
                        Acciones de Gestión
                    </Typography>
                    <Grid container spacing={2}>
                        <Grid item xs={12} sm={6} md={3}>
                            <Button
                                variant="contained"
                                fullWidth
                                startIcon={scanning ? <CircularProgress size={20} /> : <RefreshIcon />}
                                onClick={handleScanClick}
                                disabled={scanning || processing || forceRescanning}
                                sx={{
                                    background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
                                    '&:hover': {
                                        background: 'linear-gradient(135deg, #5a6fd8 0%, #6b4190 100%)'
                                    }
                                }}
                            >
                                {scanning ? 'Escaneando...' : 'Escaneo Manual'}
                            </Button>
                        </Grid>
                        <Grid item xs={12} sm={6} md={3}>
                            <Button
                                variant="contained"
                                fullWidth
                                color="success"
                                startIcon={processing ? <CircularProgress size={20} /> : <PlayIcon />}
                                onClick={handleProcess}
                                disabled={scanning || processing || forceRescanning}
                                sx={{
                                    background: 'linear-gradient(135deg, #4CAF50 0%, #45a049 100%)',
                                    '&:hover': {
                                        background: 'linear-gradient(135deg, #388E3C 0%, #2E7D32 100%)'
                                    }
                                }}
                            >
                                {processing ? 'Procesando...' : 'Procesar Pendientes'}
                            </Button>
                        </Grid>
                        <Grid item xs={12} sm={6} md={3}>
                            <Button
                                variant="contained"
                                fullWidth
                                color="warning"
                                startIcon={forceRescanning ? <CircularProgress size={20} /> : <RestartIcon />}
                                onClick={handleForceRescanClick}
                                disabled={scanning || processing || forceRescanning}
                                sx={{
                                    background: 'linear-gradient(135deg, #FF9800 0%, #F57C00 100%)',
                                    '&:hover': {
                                        background: 'linear-gradient(135deg, #E65100 0%, #BF360C 100%)'
                                    }
                                }}
                            >
                                {forceRescanning ? 'Procesando...' : 'Reprocesar'}
                            </Button>
                        </Grid>
                        <Grid item xs={12} sm={6} md={3}>
                            <Button
                                variant="outlined"
                                fullWidth
                                color="info"
                                startIcon={fixingPending ? <CircularProgress size={20} /> : <CheckIcon />}
                                onClick={handleFixPending}
                                disabled={scanning || processing || forceRescanning || fixingPending}
                                sx={{ borderWidth: 2 }}
                            >
                                {fixingPending ? 'Corrigiendo...' : 'Corregir Huérfanos'}
                            </Button>
                        </Grid>
                    </Grid>
                    <Box sx={{ mt: 2, display: 'flex', justifyContent: 'flex-end' }}>
                        <Button
                            variant="outlined"
                            startIcon={<RefreshIcon />}
                            onClick={loadData}
                            disabled={scanning || processing || forceRescanning}
                            size="small"
                        >
                            Actualizar Datos
                        </Button>
                    </Box>
                </CardContent>
            </Card>

            {/* Resumen de estadísticas */}
            {summary && (
                <Grid container spacing={3} sx={{ mb: 4 }}>
                    <Grid item xs={12} sm={6} md={3}>
                        <Card sx={{
                            height: '100%',
                            background: 'linear-gradient(135deg, #e3f2fd 0%, #bbdefb 100%)',
                            border: '1px solid #2196F3'
                        }}>
                            <CardContent sx={{ textAlign: 'center', p: 3 }}>
                                <FolderIcon sx={{ fontSize: 48, color: '#2196F3', mb: 2 }} />
                                <Typography color="text.secondary" gutterBottom fontWeight="500">
                                    Archivos Detectados
                                </Typography>
                                <Typography variant="h3" fontWeight="bold" color="#1976D2">
                                    {summary.totalDetected}
                                </Typography>
                            </CardContent>
                        </Card>
                    </Grid>
                    <Grid item xs={12} sm={6} md={3}>
                        <Card sx={{
                            height: '100%',
                            background: 'linear-gradient(135deg, #e8f5e8 0%, #c8e6c9 100%)',
                            border: '1px solid #4CAF50'
                        }}>
                            <CardContent sx={{ textAlign: 'center', p: 3 }}>
                                <CheckIcon sx={{ fontSize: 48, color: '#4CAF50', mb: 2 }} />
                                <Typography color="text.secondary" gutterBottom fontWeight="500">
                                    Procesados Exitosamente
                                </Typography>
                                <Typography variant="h3" fontWeight="bold" color="#2E7D32">
                                    {summary.totalProcessed}
                                </Typography>
                            </CardContent>
                        </Card>
                    </Grid>
                    <Grid item xs={12} sm={6} md={3}>
                        <Card sx={{
                            height: '100%',
                            background: 'linear-gradient(135deg, #ffebee 0%, #ffcdd2 100%)',
                            border: '1px solid #f44336'
                        }}>
                            <CardContent sx={{ textAlign: 'center', p: 3 }}>
                                <ErrorIcon sx={{ fontSize: 48, color: '#f44336', mb: 2 }} />
                                <Typography color="text.secondary" gutterBottom fontWeight="500">
                                    Fallidos
                                </Typography>
                                <Typography variant="h3" fontWeight="bold" color="#C62828">
                                    {summary.totalFailed}
                                </Typography>
                            </CardContent>
                        </Card>
                    </Grid>
                    <Grid item xs={12} sm={6} md={3}>
                        <Card sx={{
                            height: '100%',
                            background: 'linear-gradient(135deg, #fff3e0 0%, #ffcc02 100%)',
                            border: '1px solid #FF9800'
                        }}>
                            <CardContent sx={{ textAlign: 'center', p: 3 }}>
                                <ScheduleIcon sx={{ fontSize: 48, color: '#FF9800', mb: 2 }} />
                                <Typography color="text.secondary" gutterBottom fontWeight="500">
                                    Pendientes
                                </Typography>
                                <Typography variant="h3" fontWeight="bold" color="#E65100">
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

            {/* Loading overlay */}
            {loading && dailySummary && (
                <Box
                    sx={{
                        position: 'fixed',
                        top: 0,
                        left: 0,
                        right: 0,
                        bottom: 0,
                        backgroundColor: 'rgba(255, 255, 255, 0.7)',
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        justifyContent: 'center',
                        zIndex: 9999
                    }}
                >
                    <CircularProgress size={60} />
                    <Typography variant="h6" sx={{ mt: 2 }}>
                        {autoFindData ? '🔍 Buscando datos recientes...' : 'Cargando resumen completo...'}
                    </Typography>
                </Box>
            )}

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