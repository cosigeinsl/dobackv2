import RefreshIcon from '@mui/icons-material/Refresh';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Chip from '@mui/material/Chip';
import CircularProgress from '@mui/material/CircularProgress';
import Grid from '@mui/material/Grid';
import Paper from '@mui/material/Paper';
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

interface PipelineJob {
    id: string;
    fileName: string;
    fileType: string;
    status: 'PENDING' | 'PROCESSING' | 'COMPLETED' | 'FAILED';
    vehicle: { id: string; name: string; identifier: string } | null;
    detectedAt: string;
    startedAt?: string;
    completedAt?: string;
    errorMessage?: string;
    processingTime?: number;
}

interface PipelineStats {
    total: number;
    pending: number;
    processing: number;
    completed: number;
    failed: number;
    completionRate: string;
}

const PipelineTab: React.FC = () => {
    const [jobs, setJobs] = useState<PipelineJob[]>([]);
    const [stats, setStats] = useState<PipelineStats | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [page, setPage] = useState(0);
    const [rowsPerPage, setRowsPerPage] = useState(10);
    const [totalJobs, setTotalJobs] = useState(0);

    const loadData = useCallback(async () => {
        setLoading(true);
        setError(null);
        try {
            const data = await AdminAPI.getPipelineStatus({
                page: page + 1,
                limit: rowsPerPage
            });
            setJobs(data.items as PipelineJob[]);
            setStats(data.stats);
            setTotalJobs(data.pagination.total);
        } catch (err) {
            logger.error('Error cargando estado del pipeline', { err });
            setError('Error al cargar estado del pipeline');
        } finally {
            setLoading(false);
        }
    }, [page, rowsPerPage]);

    useEffect(() => {
        loadData();
    }, [loadData]);

    const getStatusColor = (status: string) => {
        switch (status) {
            case 'COMPLETED': return 'success';
            case 'PROCESSING': return 'info';
            case 'PENDING': return 'warning';
            case 'FAILED': return 'error';
            default: return 'default';
        }
    };

    const getFileTypeColor = (type: string) => {
        switch (type) {
            case 'GPS': return 'primary';
            case 'ESTABILIDAD': return 'secondary';
            case 'ROTATIVO': return 'warning';
            case 'CAN': return 'info';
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

    const formatDuration = (ms?: number): string => {
        if (!ms) return '-';
        if (ms < 1000) return `${ms}ms`;
        if (ms < 60000) return `${(ms / 1000).toFixed(1)}s`;
        return `${(ms / 60000).toFixed(1)}min`;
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
                Monitoreo del Pipeline
            </Typography>

            {/* Estadísticas */}
            {stats && (
                <Grid container spacing={2} sx={{ mb: 3 }}>
                    <Grid item xs={6} sm={4} md={2}>
                        <Card>
                            <CardContent>
                                <Typography color="text.secondary" gutterBottom>Total</Typography>
                                <Typography variant="h5">{stats.total}</Typography>
                            </CardContent>
                        </Card>
                    </Grid>
                    <Grid item xs={6} sm={4} md={2}>
                        <Card>
                            <CardContent>
                                <Typography color="text.secondary" gutterBottom>Pendientes</Typography>
                                <Typography variant="h5" color="warning.main">{stats.pending}</Typography>
                            </CardContent>
                        </Card>
                    </Grid>
                    <Grid item xs={6} sm={4} md={2}>
                        <Card>
                            <CardContent>
                                <Typography color="text.secondary" gutterBottom>Procesando</Typography>
                                <Typography variant="h5" color="info.main">{stats.processing}</Typography>
                            </CardContent>
                        </Card>
                    </Grid>
                    <Grid item xs={6} sm={4} md={2}>
                        <Card>
                            <CardContent>
                                <Typography color="text.secondary" gutterBottom>Completados</Typography>
                                <Typography variant="h5" color="success.main">{stats.completed}</Typography>
                            </CardContent>
                        </Card>
                    </Grid>
                    <Grid item xs={6} sm={4} md={2}>
                        <Card>
                            <CardContent>
                                <Typography color="text.secondary" gutterBottom>Fallidos</Typography>
                                <Typography variant="h5" color="error.main">{stats.failed}</Typography>
                            </CardContent>
                        </Card>
                    </Grid>
                    <Grid item xs={6} sm={4} md={2}>
                        <Card>
                            <CardContent>
                                <Typography color="text.secondary" gutterBottom>Tasa de éxito</Typography>
                                <Typography variant="h5">{stats.completionRate}</Typography>
                            </CardContent>
                        </Card>
                    </Grid>
                </Grid>
            )}

            {/* Acciones */}
            <Paper sx={{ p: 2, mb: 3 }}>
                <Button
                    variant="outlined"
                    startIcon={<RefreshIcon />}
                    onClick={loadData}
                    disabled={loading}
                >
                    Actualizar
                </Button>
            </Paper>

            {/* Tabla de Jobs */}
            <TableContainer component={Paper}>
                <Table>
                    <TableHead>
                        <TableRow>
                            <TableCell>Archivo</TableCell>
                            <TableCell>Tipo</TableCell>
                            <TableCell>Vehículo</TableCell>
                            <TableCell>Estado</TableCell>
                            <TableCell>Detectado</TableCell>
                            <TableCell>Duración</TableCell>
                            <TableCell>Error</TableCell>
                        </TableRow>
                    </TableHead>
                    <TableBody>
                        {jobs.length === 0 ? (
                            <TableRow>
                                <TableCell colSpan={7} align="center">
                                    <Typography color="text.secondary">No hay jobs en el pipeline</Typography>
                                </TableCell>
                            </TableRow>
                        ) : (
                            jobs.map((job) => (
                                <TableRow key={job.id}>
                                    <TableCell>{job.fileName}</TableCell>
                                    <TableCell>
                                        <Chip
                                            label={job.fileType}
                                            color={getFileTypeColor(job.fileType)}
                                            size="small"
                                        />
                                    </TableCell>
                                    <TableCell>{job.vehicle?.name || '-'}</TableCell>
                                    <TableCell>
                                        <Chip
                                            label={job.status}
                                            color={getStatusColor(job.status)}
                                            size="small"
                                        />
                                    </TableCell>
                                    <TableCell>{formatDate(job.detectedAt)}</TableCell>
                                    <TableCell>{formatDuration(job.processingTime)}</TableCell>
                                    <TableCell>
                                        {job.errorMessage ? (
                                            <Typography variant="caption" color="error">
                                                {job.errorMessage.substring(0, 50)}...
                                            </Typography>
                                        ) : '-'}
                                    </TableCell>
                                </TableRow>
                            ))
                        )}
                    </TableBody>
                </Table>
            </TableContainer>

            {/* Paginación */}
            <Box sx={{ display: 'flex', justifyContent: 'flex-end', mt: 2 }}>
                <Typography variant="body2" color="text.secondary">
                    Mostrando {jobs.length} de {totalJobs} jobs
                </Typography>
            </Box>

            {/* Error */}
            {error && (
                <Alert severity="error" sx={{ mt: 2 }} onClose={() => setError(null)}>
                    {error}
                </Alert>
            )}
        </Box>
    );
};

export default PipelineTab;