/**
 * Daily Ingestion Summary - Resumen Diario de Ingesta
 *
 * @deprecated No está montada en rutas. La misma funcionalidad (resumen diario por fecha)
 * está integrada en IngestionDashboard (/ingestion). No eliminar el archivo sin migrar
 * referencias si las hubiera.
 *
 * @version 1.0
 * @date 2025-01-15
 */

import CalendarIcon from '@mui/icons-material/CalendarToday';
import CheckIcon from '@mui/icons-material/CheckCircle';
import ErrorIcon from '@mui/icons-material/Error';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import FolderIcon from '@mui/icons-material/Folder';
import RefreshIcon from '@mui/icons-material/Refresh';
import TimelineIcon from '@mui/icons-material/Timeline';
import WarningIcon from '@mui/icons-material/Warning';
import Accordion from '@mui/material/Accordion';
import AccordionDetails from '@mui/material/AccordionDetails';
import AccordionSummary from '@mui/material/AccordionSummary';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Chip from '@mui/material/Chip';
import type { ChipProps } from '@mui/material/Chip';
import CircularProgress from '@mui/material/CircularProgress';
import Container from '@mui/material/Container';
import Grid from '@mui/material/Grid';
import Paper from '@mui/material/Paper';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { useTheme } from '@mui/material/styles';
import useMediaQuery from '@mui/material/useMediaQuery';
import React, { useEffect, useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { apiService } from '../services/api';
import { logger } from '../utils/logger';

type JobStatusChipColor = NonNullable<ChipProps['color']>;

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

const DailyIngestionSummary: React.FC = () => {
    const theme = useTheme();
    const isMobile = useMediaQuery(theme.breakpoints.down('sm'));
    
    const { user } = useAuth();
    const [summary, setSummary] = useState<DailySummary | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [selectedDate, setSelectedDate] = useState<string>(
        new Date().toISOString().split('T')[0]
    );
    const [autoFindData, setAutoFindData] = useState(false);
    const [expandedVehicles, setExpandedVehicles] = useState<Set<string>>(new Set());

    // Verificar permisos (solo ADMIN o MANAGER específico)
    useEffect(() => {
        const isAdmin = user?.role === 'ADMIN';
        const isManager = user?.role === 'MANAGER';
        const isAllowedEmail = user?.email === 'ahermoso@rugexport.de';

        if (!isAdmin && !(isManager && isAllowedEmail)) {
            setError('No tienes permisos para acceder a esta página');
            setLoading(false);
        }
    }, [user]);

    // Cargar datos iniciales - automáticamente buscar datos recientes en la primera carga
    useEffect(() => {
        const isAdmin = user?.role === 'ADMIN';
        const isManager = user?.role === 'MANAGER';
        const isAllowedEmail = user?.email === 'ahermoso@rugexport.de';

        if (isAdmin || (isManager && isAllowedEmail) && !summary) {
            // Primera carga: buscar automáticamente datos recientes
            setAutoFindData(true);
            loadData();
        }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- loadData/summary stable; user triggers
    }, [user]);

    // Recargar cuando cambia la fecha seleccionada manualmente (no cuando se cambia programáticamente)
    useEffect(() => {
        const isAdmin = user?.role === 'ADMIN';
        const isManager = user?.role === 'MANAGER';
        const isAllowedEmail = user?.email === 'ahermoso@rugexport.de';

        if (isAdmin || (isManager && isAllowedEmail) && summary && !autoFindData) {
            loadData();
        }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- loadData/summary/autoFindData stable; selectedDate triggers
    }, [selectedDate]);

    const loadData = async () => {
        try {
            setLoading(true);
            setError(null);

            const dateToUse = selectedDate;

            // Si está activado autoFindData, buscar fechas con datos
            if (autoFindData) {
                // Intentar con fechas recientes (últimos 30 días)
                const today = new Date();
                for (let i = 0; i < 30; i++) {
                    const testDate = new Date(today);
                    testDate.setDate(today.getDate() - i);
                    const dateStr = testDate.toISOString().split('T')[0];

                    try {
                        const response = await apiService.get<DailySummary>(
                            `/api/ingestion/daily-summary?date=${dateStr}`
                        );

                        if (response.success && response.data && response.data.summary.totalVehicles > 0) {
                            setSelectedDate(dateStr);
                            setSummary(response.data);
                            setAutoFindData(false);
                            logger.info('Encontrados datos para fecha:', dateStr);
                            return;
                        }
                    } catch (err) {
                        // Continuar buscando
                    }
                }

                // Si no se encontraron datos, mostrar mensaje
                setError('No se encontraron datos en los últimos 30 días');
                setAutoFindData(false);
                return;
            }

            const response = await apiService.get<DailySummary>(
                `/api/ingestion/daily-summary?date=${dateToUse}`
            );

            if (response.success && response.data) {
                setSummary(response.data);
            } else {
                throw new Error(response.error || 'Error cargando resumen diario');
            }
        } catch (err: unknown) {
            logger.error('Error cargando resumen diario', err);
            setError(err instanceof Error ? err.message : 'Error cargando datos');
        } finally {
            setLoading(false);
        }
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

    const _getVehicleStatusColor = (vehicle: VehicleSummary) => {
        if (vehicle.successfulSessions > 0 && vehicle.failedUploads === 0 && vehicle.missingFiles.length === 0) {
            return 'success'; // Todo bien
        } else if (vehicle.failedUploads > 0 || vehicle.missingFiles.length > 0) {
            return 'error'; // Hay problemas
        } else if (vehicle.uploadedFiles.length > 0) {
            return 'warning'; // Archivos subidos pero sin sesión
        }
        return 'default'; // Sin actividad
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

    const getJobStatusColor = (status: string): JobStatusChipColor => {
        switch (status) {
            case 'COMPLETED': return 'success';
            case 'FAILED': return 'error';
            case 'PROCESSING': return 'info';
            case 'PENDING': return 'warning';
            default: return 'default';
        }
    };

    if (loading && !summary) {
        return (
            <Container maxWidth="xl" sx={{ mt: 4, mb: 4 }}>
                <Box display="flex" justifyContent="center" alignItems="center" minHeight="400px">
                    <CircularProgress />
                </Box>
            </Container>
        );
    }

    if (error && !summary) {
        return (
            <Container maxWidth="xl" sx={{ mt: 4, mb: 4 }}>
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
                            Resumen Diario de Ingesta
                        </Typography>
                        <Typography variant="body1" color="text.secondary">
                            Estado diario de subidas exitosas y fallidas por vehículo
                        </Typography>
                    </Box>
                </Box>

                {/* Selector de fecha */}
                <Card sx={{ mb: 3, p: 2 }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                        <CalendarIcon />
                        <TextField
                            label="Seleccionar fecha"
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
                            sx={{ ml: 1 }}
                        >
                            🔍 Encontrar Datos
                        </Button>
                    </Box>
                </Card>

                {/* Información del sistema */}
                <Alert severity="info" sx={{ mb: 3 }}>
                    <Typography variant="subtitle2" fontWeight="600" gutterBottom>
                        💡 Esta página muestra:
                    </Typography>
                    <Typography variant="body2">
                        • <strong>Sesiones creadas exitosamente:</strong> Vehículos con los 3 archivos obligatorios (Estabilidad, GPS, Rotativo)
                        • <strong>Subidas fallidas:</strong> Vehículos con archivos faltantes o errores de procesamiento
                        • <strong>Archivos obligatorios:</strong> Para crear una sesión se requieren Estabilidad, GPS y Rotativo
                    </Typography>
                </Alert>
            </Box>

            {/* Resumen general */}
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
                                    Vehículos Activos
                                </Typography>
                                <Typography variant="h3" fontWeight="bold" color="#1976D2">
                                    {summary.summary.totalVehicles}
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
                                    {summary.summary.totalSuccessfulSessions}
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
                                    {summary.summary.totalFailedUploads}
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
                                    {summary.summary.vehiclesWithIssues}
                                </Typography>
                            </CardContent>
                        </Card>
                    </Grid>
                </Grid>
            )}

            {/* Lista de vehículos */}
            {summary && (
                <Card>
                    <CardContent>
                        <Typography variant="h6" gutterBottom>
                            Detalle por Vehículo - {new Date(summary.date).toLocaleDateString('es-ES', {
                                weekday: 'long',
                                year: 'numeric',
                                month: 'long',
                                day: 'numeric'
                            })}
                        </Typography>

                        {summary.vehicles.length === 0 ? (
                            <Alert severity="info">
                                {summary.message || 'No hay actividad registrada para esta fecha'}
                            </Alert>
                        ) : (
                            summary.vehicles.map((vehicle) => (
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
                                                Última actividad: {new Date(vehicle.lastActivity).toLocaleString('es-ES')}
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
                                                                                color={getJobStatusColor(job.status)}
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

            {/* Loading overlay */}
            {loading && summary && (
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
                        {autoFindData ? '🔍 Buscando datos recientes...' : 'Cargando resumen diario...'}
                    </Typography>
                </Box>
            )}
        </Container>
    );
};

export default DailyIngestionSummary;