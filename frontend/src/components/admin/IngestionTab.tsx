import RefreshIcon from '@mui/icons-material/Refresh';
import ScanIcon from '@mui/icons-material/FindInPage';
import PlayIcon from '@mui/icons-material/PlayArrow';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Chip from '@mui/material/Chip';
import CircularProgress from '@mui/material/CircularProgress';
import Grid from '@mui/material/Grid';
import Paper from '@mui/material/Paper';
import Stack from '@mui/material/Stack';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import Typography from '@mui/material/Typography';
import React, { useCallback, useEffect, useState } from 'react';
import { AdminAPI } from '../../api/admin';
import { logger } from '../../utils/logger';

interface IngestionJob {
    id: string;
    fileName: string;
    vehicleId: string;
    vehicleName: string;
    type: string;
    status: 'PENDING' | 'PROCESSING' | 'COMPLETED' | 'FAILED';
    createdAt: string;
    updatedAt: string;
    error?: string;
}

interface IngestionStats {
    totalJobs: number;
    pendingJobs: number;
    processingJobs: number;
    completedJobs: number;
    failedJobs: number;
}

const IngestionTab: React.FC = () => {
    const [jobs, setJobs] = useState<IngestionJob[]>([]);
    const [stats, setStats] = useState<IngestionStats | null>(null);
    const [loading, setLoading] = useState(true);
    const [scanning, setScanning] = useState(false);
    const [processing, setProcessing] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [success, setSuccess] = useState<string | null>(null);

    const loadData = useCallback(async () => {
        setLoading(true);
        setError(null);
        try {
            const [jobsData, statsData] = await Promise.all([
                AdminAPI.getIngestionJobs({ limit: 50 }).catch(() => ({ jobs: [], total: 0 })),
                AdminAPI.getIngestionJobs({ limit: 1 }).catch(() => ({ jobs: [], total: 0 }))
            ]);

            const jobsList = (jobsData.jobs || []) as IngestionJob[];
            setJobs(jobsList);

            // Calcular estadísticas
            const stats: IngestionStats = {
                totalJobs: jobsData.total || jobsList.length,
                pendingJobs: jobsList.filter(j => j.status === 'PENDING').length,
                processingJobs: jobsList.filter(j => j.status === 'PROCESSING').length,
                completedJobs: jobsList.filter(j => j.status === 'COMPLETED').length,
                failedJobs: jobsList.filter(j => j.status === 'FAILED').length
            };
            setStats(stats);
        } catch (err) {
            logger.error('Error cargando datos de ingesta', { err });
            setError('Error al cargar datos de ingesta');
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        loadData();
    }, [loadData]);

    const handleScan = async () => {
        setScanning(true);
        setError(null);
        try {
            const result = await AdminAPI.scanFolder({ scanAll: true });
            setSuccess(result.message || `Escaneo completado: ${result.filesDetected} archivos detectados, ${result.jobsCreated} jobs creados`);
            await loadData();
        } catch (err) {
            logger.error('Error ejecutando escaneo', { err });
            setError('Error al ejecutar escaneo');
        } finally {
            setScanning(false);
        }
    };

    const handleProcess = async () => {
        setProcessing(true);
        setError(null);
        try {
            const result = await AdminAPI.processIngestionJobs(20);
            setSuccess(result.message || `Procesamiento completado: ${result.processed} jobs procesados, ${result.pending} pendientes`);
            await loadData();
        } catch (err) {
            logger.error('Error procesando jobs', { err });
            setError('Error al procesar jobs');
        } finally {
            setProcessing(false);
        }
    };

    const getStatusColor = (status: string) => {
        switch (status) {
            case 'COMPLETED': return 'success';
            case 'PROCESSING': return 'info';
            case 'PENDING': return 'warning';
            case 'FAILED': return 'error';
            default: return 'default';
        }
    };

    const formatDate = (dateString: string): string => {
        return new Date(dateString).toLocaleString('es-ES', {
            year: 'numeric',
            month: 'short',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit'
        });
    };

    if (loading) {
        return (
            <Box display="flex" justifyContent="center" alignItems="center" minHeight="200px">
                <CircularProgress />
            </Box>
        );
    }

    return (
        <Box>
            <Typography variant="h6" gutterBottom>
                Gestión de Ingesta
            </Typography>

            {/* Estadísticas */}
            {stats && (
                <Grid container spacing={2} sx={{ mb: 3 }}>
                    <Grid item xs={6} sm={3}>
                        <Card>
                            <CardContent>
                                <Typography color="text.secondary" gutterBottom>Total Jobs</Typography>
                                <Typography variant="h4">{stats.totalJobs}</Typography>
                            </CardContent>
                        </Card>
                    </Grid>
                    <Grid item xs={6} sm={3}>
                        <Card>
                            <CardContent>
                                <Typography color="text.secondary" gutterBottom>Pendientes</Typography>
                                <Typography variant="h4" color="warning.main">{stats.pendingJobs}</Typography>
                            </CardContent>
                        </Card>
                    </Grid>
                    <Grid item xs={6} sm={3}>
                        <Card>
                            <CardContent>
                                <Typography color="text.secondary" gutterBottom>Completados</Typography>
                                <Typography variant="h4" color="success.main">{stats.completedJobs}</Typography>
                            </CardContent>
                        </Card>
                    </Grid>
                    <Grid item xs={6} sm={3}>
                        <Card>
                            <CardContent>
                                <Typography color="text.secondary" gutterBottom>Fallidos</Typography>
                                <Typography variant="h4" color="error.main">{stats.failedJobs}</Typography>
                            </CardContent>
                        </Card>
                    </Grid>
                </Grid>
            )}

            {/* Acciones */}
            <Paper sx={{ p: 2, mb: 3 }}>
                <Stack direction="row" spacing={2} alignItems="center">
                    <Button
                        variant="contained"
                        startIcon={scanning ? <CircularProgress size={20} /> : <ScanIcon />}
                        onClick={handleScan}
                        disabled={scanning || processing}
                    >
                        {scanning ? 'Escaneando...' : 'Escanear Archivos'}
                    </Button>
                    <Button
                        variant="contained"
                        startIcon={processing ? <CircularProgress size={20} /> : <PlayIcon />}
                        onClick={handleProcess}
                        disabled={scanning || processing}
                    >
                        {processing ? 'Procesando...' : 'Procesar Pendientes'}
                    </Button>
                    <Button
                        variant="outlined"
                        startIcon={<RefreshIcon />}
                        onClick={loadData}
                        disabled={scanning || processing}
                    >
                        Actualizar
                    </Button>
                </Stack>
            </Paper>

            {/* Lista de Jobs */}
            <TableContainer component={Paper}>
                <Table>
                    <TableHead>
                        <TableRow>
                            <TableCell>Archivo</TableCell>
                            <TableCell>Vehículo</TableCell>
                            <TableCell>Tipo</TableCell>
                            <TableCell>Estado</TableCell>
                            <TableCell>Creado</TableCell>
                            <TableCell>Actualizado</TableCell>
                        </TableRow>
                    </TableHead>
                    <TableBody>
                        {jobs.length === 0 ? (
                            <TableRow>
                                <TableCell colSpan={6} align="center">
                                    <Typography color="text.secondary">No hay jobs de ingesta</Typography>
                                </TableCell>
                            </TableRow>
                        ) : (
                            jobs.map((job) => (
                                <TableRow key={job.id}>
                                    <TableCell>{job.fileName}</TableCell>
                                    <TableCell>{job.vehicleName}</TableCell>
                                    <TableCell>{job.type}</TableCell>
                                    <TableCell>
                                        <Chip
                                            label={job.status}
                                            color={getStatusColor(job.status)}
                                            size="small"
                                        />
                                    </TableCell>
                                    <TableCell>{formatDate(job.createdAt)}</TableCell>
                                    <TableCell>{formatDate(job.updatedAt)}</TableCell>
                                </TableRow>
                            ))
                        )}
                    </TableBody>
                </Table>
            </TableContainer>

            {/* Snackbars */}
            {error && (
                <Alert severity="error" sx={{ mt: 2 }} onClose={() => setError(null)}>
                    {error}
                </Alert>
            )}
            {success && (
                <Alert severity="success" sx={{ mt: 2 }} onClose={() => setSuccess(null)}>
                    {success}
                </Alert>
            )}
        </Box>
    );
};

export default IngestionTab;