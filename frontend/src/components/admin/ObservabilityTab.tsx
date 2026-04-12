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

interface ObservabilityStats {
    totalLogs: number;
    errorCount: number;
    warningCount: number;
    infoCount: number;
    activeAlerts: number;
    resolvedAlerts: number;
    avgResponseTime: number;
    uptime: number;
}

interface LogEntry {
    id: string;
    timestamp: string;
    level: string;
    message: string;
    context?: string;
    metadata?: Record<string, unknown>;
}

const ObservabilityTab: React.FC = () => {
    const [stats, setStats] = useState<ObservabilityStats | null>(null);
    const [logs, setLogs] = useState<LogEntry[]>([]);
    const [health, setHealth] = useState<unknown>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const loadData = useCallback(async () => {
        setLoading(true);
        setError(null);
        try {
            const [statsData, logsData, healthData] = await Promise.all([
                AdminAPI.getObservabilityStats().catch(() => null),
                AdminAPI.getObservabilityLogs({ limit: 50 }).catch(() => ({ logs: [], total: 0 })),
                AdminAPI.getObservabilityHealth().catch(() => null)
            ]);
            setStats(statsData as ObservabilityStats);
            setLogs((logsData.logs || []) as LogEntry[]);
            setHealth(healthData);
        } catch (err) {
            logger.error('Error cargando datos de observabilidad', { err });
            setError('Error al cargar datos de observabilidad');
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        loadData();
    }, [loadData]);

    const getLevelColor = (level: string) => {
        switch (level.toLowerCase()) {
            case 'error': return 'error';
            case 'warn':
            case 'warning': return 'warning';
            case 'info': return 'info';
            case 'debug': return 'default';
            default: return 'default';
        }
    };

    const formatDate = (dateString: string): string => {
        return new Date(dateString).toLocaleString('es-ES', {
            year: 'numeric',
            month: 'short',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit'
        });
    };

    const formatUptime = (seconds: number): string => {
        const days = Math.floor(seconds / 86400);
        const hours = Math.floor((seconds % 86400) / 3600);
        const minutes = Math.floor((seconds % 3600) / 60);
        return `${days}d ${hours}h ${minutes}m`;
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
                Observabilidad
            </Typography>

            {/* Stats Cards */}
            {stats && (
                <Grid container spacing={2} sx={{ mb: 3 }}>
                    <Grid item xs={6} sm={4} md={3}>
                        <Card>
                            <CardContent>
                                <Typography color="text.secondary" gutterBottom>Total Logs</Typography>
                                <Typography variant="h5">{stats.totalLogs}</Typography>
                            </CardContent>
                        </Card>
                    </Grid>
                    <Grid item xs={6} sm={4} md={3}>
                        <Card>
                            <CardContent>
                                <Typography color="text.secondary" gutterBottom>Errores</Typography>
                                <Typography variant="h5" color="error.main">{stats.errorCount}</Typography>
                            </CardContent>
                        </Card>
                    </Grid>
                    <Grid item xs={6} sm={4} md={3}>
                        <Card>
                            <CardContent>
                                <Typography color="text.secondary" gutterBottom>Warnings</Typography>
                                <Typography variant="h5" color="warning.main">{stats.warningCount}</Typography>
                            </CardContent>
                        </Card>
                    </Grid>
                    <Grid item xs={6} sm={4} md={3}>
                        <Card>
                            <CardContent>
                                <Typography color="text.secondary" gutterBottom>Alertas Activas</Typography>
                                <Typography variant="h5" color="info.main">{stats.activeAlerts}</Typography>
                            </CardContent>
                        </Card>
                    </Grid>
                    <Grid item xs={6} sm={4} md={3}>
                        <Card>
                            <CardContent>
                                <Typography color="text.secondary" gutterBottom>Tiempo Respuesta</Typography>
                                <Typography variant="h5">{stats.avgResponseTime}ms</Typography>
                            </CardContent>
                        </Card>
                    </Grid>
                    <Grid item xs={6} sm={4} md={3}>
                        <Card>
                            <CardContent>
                                <Typography color="text.secondary" gutterBottom>Uptime</Typography>
                                <Typography variant="h5">{formatUptime(stats.uptime)}</Typography>
                            </CardContent>
                        </Card>
                    </Grid>
                </Grid>
            )}

            {/* Health Status */}
            {health && (
                <Paper sx={{ p: 2, mb: 3 }}>
                    <Typography variant="h6" gutterBottom>
                        Health Checks
                    </Typography>
                    <Stack direction="row" spacing={2} flexWrap="wrap">
                        {(health as { checks?: Array<{ name: string; status: string }> }).checks?.map((check, index) => (
                            <Chip
                                key={index}
                                label={`${check.name}: ${check.status}`}
                                color={check.status === 'healthy' ? 'success' : check.status === 'degraded' ? 'warning' : 'error'}
                            />
                        )) || (
                            <Typography color="text.secondary">No health checks available</Typography>
                        )}
                    </Stack>
                </Paper>
            )}

            {/* Actions */}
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

            {/* Recent Logs */}
            <TableContainer component={Paper}>
                <Table>
                    <TableHead>
                        <TableRow>
                            <TableCell>Timestamp</TableCell>
                            <TableCell>Level</TableCell>
                            <TableCell>Message</TableCell>
                            <TableCell>Context</TableCell>
                        </TableRow>
                    </TableHead>
                    <TableBody>
                        {logs.length === 0 ? (
                            <TableRow>
                                <TableCell colSpan={4} align="center">
                                    <Typography color="text.secondary">No hay logs recientes</Typography>
                                </TableCell>
                            </TableRow>
                        ) : (
                            logs.map((log) => (
                                <TableRow key={log.id}>
                                    <TableCell>
                                        <Typography variant="caption">
                                            {formatDate(log.timestamp)}
                                        </Typography>
                                    </TableCell>
                                    <TableCell>
                                        <Chip
                                            label={log.level}
                                            color={getLevelColor(log.level)}
                                            size="small"
                                        />
                                    </TableCell>
                                    <TableCell>
                                        <Typography variant="body2" noWrap sx={{ maxWidth: 400 }}>
                                            {log.message}
                                        </Typography>
                                    </TableCell>
                                    <TableCell>
                                        <Typography variant="caption" color="text.secondary">
                                            {log.context || '-'}
                                        </Typography>
                                    </TableCell>
                                </TableRow>
                            ))
                        )}
                    </TableBody>
                </Table>
            </TableContainer>

            {/* Error */}
            {error && (
                <Alert severity="error" sx={{ mt: 2 }} onClose={() => setError(null)}>
                    {error}
                </Alert>
            )}
        </Box>
    );
};

export default ObservabilityTab;