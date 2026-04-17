import BugReport from '@mui/icons-material/BugReport';
import CheckCircle from '@mui/icons-material/CheckCircle';
import DeleteForever from '@mui/icons-material/DeleteForever';
import Download from '@mui/icons-material/Download';
import Error from '@mui/icons-material/Error';
import Memory from '@mui/icons-material/Memory';
import MonitorHeart from '@mui/icons-material/MonitorHeart';
import NetworkCheck from '@mui/icons-material/NetworkCheck';
import PlayArrow from '@mui/icons-material/PlayArrow';
import Refresh from '@mui/icons-material/Refresh';
import Settings from '@mui/icons-material/Settings';
import Speed from '@mui/icons-material/Speed';
import Storage from '@mui/icons-material/Storage';
import Timeline from '@mui/icons-material/Timeline';
import Visibility from '@mui/icons-material/Visibility';
import Warning from '@mui/icons-material/Warning';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Chip from '@mui/material/Chip';
import type { ChipProps } from '@mui/material/Chip';
import CircularProgress from '@mui/material/CircularProgress';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogContentText from '@mui/material/DialogContentText';
import DialogTitle from '@mui/material/DialogTitle';
import Divider from '@mui/material/Divider';
import Grid from '@mui/material/Grid';
import IconButton from '@mui/material/IconButton';
import LinearProgress from '@mui/material/LinearProgress';
import List from '@mui/material/List';
import ListItem from '@mui/material/ListItem';
import ListItemIcon from '@mui/material/ListItemIcon';
import ListItemText from '@mui/material/ListItemText';
import Paper from '@mui/material/Paper';
import Tab from '@mui/material/Tab';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import Tabs from '@mui/material/Tabs';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import React, { useState } from 'react';
import { ObservabilityAPI } from '../../api/observability';
import { useAuth } from '../../hooks/useAuth';
import { useObservabilityData } from '../../hooks/useObservabilityData';
import {
    AlertDTO,
    LogEntryDTO,
    SystemHealthDTO,
    SystemMetricsDTO,
    TestSuiteDTO
} from '../../types/observability';
import { logger } from '../../utils/logger';

type ObservabilityChipColor = NonNullable<ChipProps['color']>;

interface ObservabilityPageProps {
    initialTab?: number;
}

export const ObservabilityPage: React.FC<ObservabilityPageProps> = ({
    initialTab = 0
}) => {
    const [activeTab, setActiveTab] = useState(initialTab);
    const [_selectedLog, setSelectedLog] = useState<LogEntryDTO | null>(null);
    const [_selectedAlert, setSelectedAlert] = useState<AlertDTO | null>(null);
    const [deleteSessionsDialogOpen, setDeleteSessionsDialogOpen] = useState(false);
    const [deletingSessions, setDeletingSessions] = useState(false);
    const { user } = useAuth();

    // Hook de observabilidad
    const {
        useLogs,
        useAlerts,
        useHealth,
        useSystemMetrics,
        useTestSuites,
        useAcknowledgeAlert,
        useResolveAlert,
        useRunTestSuite,
        useExportLogs
    } = useObservabilityData();

    // Queries según el tab activo - solo cargar cuando el tab está activo
    const logsQuery = useLogs(activeTab === 1 ? { limit: 50 } : {});
    const alertsQuery = useAlerts(activeTab === 3 ? { limit: 50 } : {});
    const healthQuery = useHealth();
    const metricsQuery = useSystemMetrics();
    const testSuitesQuery = useTestSuites();

    // Extraer datos con valores por defecto
    const logs = logsQuery.data ?? [];
    const alerts = alertsQuery.data ?? [];
    const systemHealth = healthQuery.data ?? null;
    const systemMetrics = metricsQuery.data ?? null;
    const testSuites = testSuitesQuery.data ?? [];

    // Estados de carga
    const isLoadingLogs = logsQuery.isLoading;
    const isLoadingAlerts = alertsQuery.isLoading;
    const isLoadingHealth = healthQuery.isLoading;
    const isLoadingMetrics = metricsQuery.isLoading;
    const isLoadingTests = testSuitesQuery.isLoading;

    // Errores
    const logsError = logsQuery.error;
    const alertsError = alertsQuery.error;
    const healthError = healthQuery.error;
    const metricsError = metricsQuery.error;
    const testsError = testSuitesQuery.error;

    // Mutations
    const acknowledgeAlertMutation = useAcknowledgeAlert();
    const resolveAlertMutation = useResolveAlert();
    const runTestSuiteMutation = useRunTestSuite();
    const exportLogsMutation = useExportLogs();

    // Estados combinados
    const isLoading = isLoadingLogs || isLoadingAlerts || isLoadingHealth || isLoadingMetrics || isLoadingTests;
    const error = logsError || alertsError || healthError || metricsError || testsError;

    // Mock data para desarrollo
    const mockSystemHealth: SystemHealthDTO = {
        status: 'healthy',
        timestamp: '2024-01-15T10:30:00Z',
        uptime: 86400,
        version: '1.0.0',
        environment: 'production',
        checks: [
            {
                name: 'database',
                status: 'healthy',
                message: 'Database connection successful',
                duration: 15,
                lastCheck: '2024-01-15T10:30:00Z',
                details: { connections: 5, maxConnections: 100 }
            },
            {
                name: 'redis',
                status: 'healthy',
                message: 'Redis connection successful',
                duration: 8,
                lastCheck: '2024-01-15T10:30:00Z',
                details: { memory: '2.5MB', keys: 1250 }
            },
            {
                name: 'external-api',
                status: 'degraded',
                message: 'High response time detected',
                duration: 2500,
                lastCheck: '2024-01-15T10:30:00Z',
                details: { responseTime: 2500, threshold: 1000 }
            }
        ],
        summary: {
            total: 3,
            healthy: 2,
            unhealthy: 0,
            degraded: 1
        }
    };

    // v15 T9-02: antes eran valores mock realistas (CPU 45%, memoria 25%, DB 45ms, etc.)
    // que se servían como fallback cuando la API estaba lenta o vacía — el admin tomaba
    // decisiones con datos inventados creyendo que era el estado real del sistema.
    // Ahora son ceros explícitos: si la UI muestra todo en 0, es señal visible de que
    // la telemetría no está disponible, no una lectura creíble.
    const mockSystemMetrics: SystemMetricsDTO = {
        timestamp: '',
        uptime: 0,
        memory: { used: 0, total: 0, percentage: 0 },
        cpu: { usage: 0, load: [0, 0, 0] },
        disk: { used: 0, total: 0, percentage: 0 },
        network: { bytesIn: 0, bytesOut: 0, connections: 0 },
        database: { connections: 0, maxConnections: 0, queryTime: 0, slowQueries: 0 },
        cache: { hits: 0, misses: 0, hitRate: 0, size: 0 },
        queue: { pending: 0, processing: 0, completed: 0, failed: 0 }
    };

    const _mockLogs: LogEntryDTO[] = [
        {
            id: 'log-1',
            timestamp: '2024-01-15T10:30:00Z',
            level: 'info',
            message: 'User login successful',
            requestId: 'req-123',
            orgId: 'org-1',
            userId: 'user-1',
            route: '/api/auth/login',
            method: 'POST',
            statusCode: 200,
            duration: 150,
            ipAddress: '192.168.1.100',
            userAgent: 'Mozilla/5.0...',
            tags: ['authentication', 'success']
        },
        {
            id: 'log-2',
            timestamp: '2024-01-15T10:29:45Z',
            level: 'warn',
            message: 'Slow query detected',
            requestId: 'req-122',
            orgId: 'org-1',
            route: '/api/telemetry/sessions',
            method: 'GET',
            statusCode: 200,
            duration: 2500,
            ipAddress: '192.168.1.101',
            userAgent: 'Mozilla/5.0...',
            tags: ['database', 'performance']
        },
        {
            id: 'log-3',
            timestamp: '2024-01-15T10:29:30Z',
            level: 'error',
            message: 'Database connection failed',
            requestId: 'req-121',
            orgId: 'org-1',
            route: '/api/vehicles',
            method: 'GET',
            statusCode: 500,
            duration: 5000,
            ipAddress: '192.168.1.102',
            userAgent: 'Mozilla/5.0...',
            error: {
                name: 'DatabaseError',
                message: 'Connection timeout',
                stack: 'Error: Connection timeout\n    at Database.connect...',
                code: 'DB_TIMEOUT'
            },
            tags: ['database', 'error']
        }
    ];

    const _mockAlerts: AlertDTO[] = [
        {
            id: 'alert-1',
            name: 'High CPU Usage',
            type: 'metric',
            severity: 'high',
            status: 'active',
            message: 'CPU usage is above 80%',
            description: 'System CPU usage has been above 80% for the last 5 minutes',
            source: 'system-monitor',
            metric: 'cpu.usage',
            threshold: 80,
            currentValue: 85,
            triggeredAt: '2024-01-15T10:25:00Z',
            labels: { instance: 'server-1', environment: 'production' },
            annotations: { summary: 'High CPU usage detected' }
        },
        {
            id: 'alert-2',
            name: 'Database Slow Queries',
            type: 'metric',
            severity: 'medium',
            status: 'active',
            message: 'Multiple slow queries detected',
            description: '5 slow queries detected in the last 10 minutes',
            source: 'database-monitor',
            metric: 'database.slow_queries',
            threshold: 3,
            currentValue: 5,
            triggeredAt: '2024-01-15T10:20:00Z',
            labels: { database: 'main', environment: 'production' },
            annotations: { summary: 'Database performance issue' }
        }
    ];

    const mockTestSuites: TestSuiteDTO[] = [
        {
            id: 'suite-1',
            name: 'Unit Tests',
            type: 'unit',
            status: 'passed',
            duration: 45000,
            startedAt: '2024-01-15T10:00:00Z',
            completedAt: '2024-01-15T10:00:45Z',
            tests: [],
            summary: {
                total: 150,
                passed: 148,
                failed: 2,
                skipped: 0,
                coverage: {
                    lines: 85,
                    functions: 90,
                    branches: 80,
                    statements: 87
                }
            },
            environment: {
                nodeVersion: '18.17.0',
                platform: 'linux',
                arch: 'x64',
                memory: 8192
            }
        },
        {
            id: 'suite-2',
            name: 'E2E Tests',
            type: 'e2e',
            status: 'failed',
            duration: 120000,
            startedAt: '2024-01-15T09:30:00Z',
            completedAt: '2024-01-15T09:32:00Z',
            tests: [],
            summary: {
                total: 25,
                passed: 23,
                failed: 2,
                skipped: 0
            },
            environment: {
                nodeVersion: '18.17.0',
                platform: 'linux',
                arch: 'x64',
                memory: 8192
            }
        }
    ];

    const handleTabChange = (event: React.SyntheticEvent, newValue: number) => {
        setActiveTab(newValue);
    };

    const handleLogSelect = (log: LogEntryDTO) => {
        setSelectedLog(log);
        logger.info('Log seleccionado', { logId: log.id });
    };

    const handleAlertSelect = (alert: AlertDTO) => {
        setSelectedAlert(alert);
        logger.info('Alerta seleccionada', { alertId: alert.id });
    };

    const handleAcknowledgeAlert = async (alertId: string) => {
        try {
            await acknowledgeAlertMutation.mutateAsync({ alertId });
            logger.info('Alerta reconocida', { alertId });
        } catch (error) {
            logger.error('Error reconociendo alerta', { error, alertId });
        }
    };

    const handleResolveAlert = async (alertId: string) => {
        try {
            await resolveAlertMutation.mutateAsync({ alertId });
            logger.info('Alerta resuelta', { alertId });
        } catch (error) {
            logger.error('Error resolviendo alerta', { error, alertId });
        }
    };

    const handleRunTests = async (suiteType: 'unit' | 'integration' | 'e2e' | 'performance') => {
        try {
            await runTestSuiteMutation.mutateAsync(suiteType);
            logger.info('Tests ejecutados', { suiteType });
        } catch (error) {
            logger.error('Error ejecutando tests', { error, suiteType });
        }
    };

    const handleExportLogs = () => {
        exportLogsMutation.mutate({
            filters: { limit: 50 },
            format: 'json'
        });
    };

    const handleDeleteAllSessions = async () => {
        try {
            setDeletingSessions(true);
            const result = await ObservabilityAPI.deleteAllSessions();
            logger.info('Todas las sesiones eliminadas', { deleted: result.deleted });
            setDeleteSessionsDialogOpen(false);
            // Mostrar mensaje de éxito
            alert(`✅ ${result.message}\n\nEliminados:\n${Object.entries(result.deleted).map(([key, value]) => `- ${key}: ${value}`).join('\n')}`);
        } catch (error: unknown) {
            logger.error('Error borrando sesiones', { error });
            const msg = (error as { message?: string })?.message ?? 'Error al borrar sesiones';
            alert(`❌ Error: ${msg}`);
        } finally {
            setDeletingSessions(false);
        }
    };

    const getLevelColor = (level: string): ObservabilityChipColor => {
        switch (level) {
            case 'error':
                return 'error';
            case 'warn':
                return 'warning';
            case 'info':
                return 'info';
            case 'debug':
                return 'default';
            default:
                return 'default';
        }
    };

    const getSeverityColor = (severity: string): ObservabilityChipColor => {
        switch (severity) {
            case 'critical':
                return 'error';
            case 'high':
                return 'error';
            case 'medium':
                return 'warning';
            case 'low':
                return 'info';
            default:
                return 'default';
        }
    };

    const getStatusColor = (status: string): ObservabilityChipColor => {
        switch (status) {
            case 'healthy':
                return 'success';
            case 'unhealthy':
                return 'error';
            case 'degraded':
                return 'warning';
            case 'passed':
                return 'success';
            case 'failed':
                return 'error';
            case 'running':
                return 'info';
            default:
                return 'default';
        }
    };

    const formatUptime = (seconds: number) => {
        const days = Math.floor(seconds / 86400);
        const hours = Math.floor((seconds % 86400) / 3600);
        const minutes = Math.floor((seconds % 3600) / 60);
        return `${days}d ${hours}h ${minutes}m`;
    };

    const formatBytes = (bytes: number) => {
        const sizes = ['B', 'KB', 'MB', 'GB'];
        if (bytes === 0) return '0 B';
        const i = Math.floor(Math.log(bytes) / Math.log(1024));
        return Math.round(bytes / Math.pow(1024, i) * 100) / 100 + ' ' + sizes[i];
    };

    const formatTime = (dateString: string) => {
        const date = new Date(dateString);
        return date.toLocaleString('es-ES', {
            day: '2-digit',
            month: '2-digit',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit'
        });
    };

    const formatDuration = (ms: number) => {
        if (ms < 1000) return `${ms}ms`;
        if (ms < 60000) return `${(ms / 1000).toFixed(1)}s`;
        return `${(ms / 60000).toFixed(1)}min`;
    };

    // Verificar si el usuario puede borrar sesiones
    const canDeleteSessions = user?.role === 'ADMIN' || user?.role === 'MANAGER';

    if (isLoading) {
        return (
            <Box className="h-full flex items-center justify-center">
                <CircularProgress />
                <Typography className="ml-2">Cargando observabilidad...</Typography>
            </Box>
        );
    }

    if (error) {
        const errorMessage = error && typeof error === 'object' && 'message' in error
            ? String(error.message)
            : error
                ? String(error)
                : 'Error cargando observabilidad';
        return (
            <Box className="h-full p-4">
                <Alert severity="error">
                    Error cargando observabilidad: {errorMessage}
                </Alert>
            </Box>
        );
    }

    return (
        <Box className="h-full flex flex-col overflow-hidden">
            {/* Warning: datos parciales */}
            {(!systemHealth || !systemMetrics) && (
                <Alert severity="warning" sx={{ m: 1 }}>
                    Algunos datos de observabilidad no están disponibles. Los valores mostrados como &ldquo;—&rdquo; no tienen datos reales del servidor.
                </Alert>
            )}
            {/* Header compacto */}
            <Box className="mb-3 px-1">
                <Box className="flex items-center justify-between">
                    <Box className="flex items-center gap-2">
                        <MonitorHeart className="text-blue-600" />
                        <Typography variant="h5" className="font-bold">
                            Observabilidad & QA
                        </Typography>
                    </Box>

                    <Box className="flex items-center gap-1">
                        {canDeleteSessions && (
                            <Tooltip title="Borrar todas las sesiones">
                                <Button
                                    variant="outlined"
                                    color="error"
                                    size="small"
                                    startIcon={<DeleteForever />}
                                    onClick={() => setDeleteSessionsDialogOpen(true)}
                                    className="text-xs"
                                >
                                    Limpiar BD
                                </Button>
                            </Tooltip>
                        )}
                        <Tooltip title="Refrescar">
                            <IconButton size="small" onClick={() => window.location.reload()}>
                                <Refresh fontSize="small" />
                            </IconButton>
                        </Tooltip>
                        <Tooltip title="Configuración">
                            <IconButton size="small">
                                <Settings fontSize="small" />
                            </IconButton>
                        </Tooltip>
                    </Box>
                </Box>
            </Box>

            {/* Tabs */}
            <Card className="flex-1 flex flex-col overflow-hidden">
                <Box className="border-b border-gray-200">
                    <Tabs
                        value={activeTab}
                        onChange={handleTabChange}
                        variant="scrollable"
                        scrollButtons="auto"
                        className="min-h-0"
                    >
                        <Tab label="Salud" />
                        <Tab label="Logs" />
                        <Tab label="Métricas" />
                        <Tab label="Alertas" />
                        <Tab label="Tests" />
                    </Tabs>
                </Box>

                {/* Tab Content */}
                <CardContent className="flex-1 p-3 overflow-auto">
                    {activeTab === 0 && (
                        <Box>
                            {/* Status Overview - Compacto */}
                            <Grid container spacing={2} className="mb-3">
                                <Grid item xs={6} sm={3}>
                                    <Card className="h-full">
                                        <CardContent className="p-3">
                                            <Box className="flex items-center justify-between">
                                                <Box>
                                                    <Typography variant="h5" className="font-bold">
                                                        {systemHealth?.summary?.healthy ?? '—'}
                                                    </Typography>
                                                    <Typography variant="caption" className="text-gray-600">
                                                        Saludables
                                                    </Typography>
                                                </Box>
                                                <CheckCircle color="success" fontSize="small" />
                                            </Box>
                                        </CardContent>
                                    </Card>
                                </Grid>
                                <Grid item xs={6} sm={3}>
                                    <Card className="h-full">
                                        <CardContent className="p-3">
                                            <Box className="flex items-center justify-between">
                                                <Box>
                                                    <Typography variant="h5" className="font-bold">
                                                        {systemHealth?.summary?.degraded ?? '—'}
                                                    </Typography>
                                                    <Typography variant="caption" className="text-gray-600">
                                                        Degradados
                                                    </Typography>
                                                </Box>
                                                <Warning color="warning" fontSize="small" />
                                            </Box>
                                        </CardContent>
                                    </Card>
                                </Grid>
                                <Grid item xs={6} sm={3}>
                                    <Card className="h-full">
                                        <CardContent className="p-3">
                                            <Box className="flex items-center justify-between">
                                                <Box>
                                                    <Typography variant="h5" className="font-bold">
                                                        {systemHealth?.summary?.unhealthy ?? '—'}
                                                    </Typography>
                                                    <Typography variant="caption" className="text-gray-600">
                                                        No Saludables
                                                    </Typography>
                                                </Box>
                                                <Error color="error" fontSize="small" />
                                            </Box>
                                        </CardContent>
                                    </Card>
                                </Grid>
                                <Grid item xs={6} sm={3}>
                                    <Card className="h-full">
                                        <CardContent className="p-3">
                                            <Box className="flex items-center justify-between">
                                                <Box>
                                                    <Typography variant="h5" className="font-bold text-xs">
                                                        {formatUptime(systemHealth?.uptime ?? 0)}
                                                    </Typography>
                                                    <Typography variant="caption" className="text-gray-600">
                                                        Tiempo activo
                                                    </Typography>
                                                </Box>
                                                <Timeline color="info" fontSize="small" />
                                            </Box>
                                        </CardContent>
                                    </Card>
                                </Grid>
                            </Grid>

                            {/* Health Checks - Compacto */}
                            <Card>
                                <CardContent className="p-3">
                                    <Typography variant="subtitle2" className="font-bold mb-2">
                                        Health Checks
                                    </Typography>
                                    <List dense>
                                        {(systemHealth?.checks ?? []).map((check, index) => (
                                            <React.Fragment key={check.name}>
                                                <ListItem className="px-0 py-1">
                                                    <ListItemIcon className="min-w-0 mr-2">
                                                        {check.status === 'healthy' ?
                                                            <CheckCircle color="success" fontSize="small" /> :
                                                            check.status === 'degraded' ?
                                                                <Warning color="warning" fontSize="small" /> :
                                                                <Error color="error" fontSize="small" />
                                                        }
                                                    </ListItemIcon>
                                                    <ListItemText
                                                        primary={
                                                            <Box className="flex items-center justify-between">
                                                                <Typography variant="body2" className="font-medium">
                                                                    {check.name}
                                                                </Typography>
                                                                <Chip
                                                                    label={check.status}
                                                                    size="small"
                                                                    color={getStatusColor(check.status)}
                                                                    className="ml-2"
                                                                />
                                                            </Box>
                                                        }
                                                        secondary={
                                                            <Typography variant="caption" className="text-gray-600">
                                                                {check.message} • {check.duration}ms
                                                            </Typography>
                                                        }
                                                    />
                                                </ListItem>
                                                {index < (systemHealth?.checks ?? []).length - 1 && <Divider />}
                                            </React.Fragment>
                                        ))}
                                    </List>
                                </CardContent>
                            </Card>
                        </Box>
                    )}

                    {activeTab === 1 && (
                        <Box>
                            <Box className="flex items-center justify-between mb-3">
                                <Typography variant="subtitle1" className="font-bold">
                                    Logs del Sistema
                                </Typography>
                                <Button
                                    variant="outlined"
                                    size="small"
                                    startIcon={<Download fontSize="small" />}
                                    onClick={handleExportLogs}
                                    disabled={exportLogsMutation.isPending}
                                >
                                    Exportar
                                </Button>
                            </Box>

                            <TableContainer component={Paper} className="max-h-[calc(100vh-300px)]">
                                <Table size="small" stickyHeader>
                                    <TableHead>
                                        <TableRow>
                                            <TableCell className="font-bold">Hora</TableCell>
                                            <TableCell className="font-bold">Nivel</TableCell>
                                            <TableCell className="font-bold">Mensaje</TableCell>
                                            <TableCell className="font-bold">Ruta</TableCell>
                                            <TableCell className="font-bold">Duración</TableCell>
                                            <TableCell className="font-bold" align="center">Acciones</TableCell>
                                        </TableRow>
                                    </TableHead>
                                    <TableBody>
                                        {logs.length > 0 ? (
                                            logs.map((log) => (
                                                <TableRow key={log.id} hover>
                                                    <TableCell>
                                                        <Typography variant="caption" className="font-mono">
                                                            {formatTime(log.timestamp)}
                                                        </Typography>
                                                    </TableCell>
                                                    <TableCell>
                                                        <Chip
                                                            label={log.level}
                                                            size="small"
                                                            color={getLevelColor(log.level)}
                                                            className="text-xs"
                                                        />
                                                    </TableCell>
                                                    <TableCell>
                                                        <Typography variant="body2" className="truncate max-w-md">
                                                            {log.message}
                                                        </Typography>
                                                    </TableCell>
                                                    <TableCell>
                                                        <Typography variant="caption" className="font-mono">
                                                            {log.method} {log.route?.substring(0, 30)}
                                                        </Typography>
                                                    </TableCell>
                                                    <TableCell>
                                                        <Typography variant="caption">
                                                            {formatDuration(log.duration || 0)}
                                                        </Typography>
                                                    </TableCell>
                                                    <TableCell align="center">
                                                        <Tooltip title="Ver detalles">
                                                            <IconButton
                                                                size="small"
                                                                onClick={() => handleLogSelect(log)}
                                                            >
                                                                <Visibility fontSize="small" />
                                                            </IconButton>
                                                        </Tooltip>
                                                    </TableCell>
                                                </TableRow>
                                            ))
                                        ) : (
                                            <TableRow>
                                                <TableCell colSpan={6} align="center">
                                                    <Typography variant="body2" color="text.secondary">
                                                        No hay logs disponibles
                                                    </Typography>
                                                </TableCell>
                                            </TableRow>
                                        )}
                                    </TableBody>
                                </Table>
                            </TableContainer>
                        </Box>
                    )}

                    {activeTab === 2 && (
                        <Box>
                            <Typography variant="subtitle1" className="font-bold mb-3">
                                Métricas del Sistema
                            </Typography>

                            <Grid container spacing={2}>
                                {/* CPU */}
                                <Grid item xs={12} sm={6} md={4}>
                                    <Card className="h-full">
                                        <CardContent className="p-3">
                                            <Box className="flex items-center justify-between mb-2">
                                                <Typography variant="body2" className="font-bold">
                                                    CPU
                                                </Typography>
                                                <Speed fontSize="small" />
                                            </Box>
                                            <Typography variant="h6" className="font-bold mb-1">
                                                {(systemMetrics ?? mockSystemMetrics).cpu.usage}%
                                            </Typography>
                                            <LinearProgress
                                                variant="determinate"
                                                value={(systemMetrics ?? mockSystemMetrics).cpu.usage}
                                                className="mb-1"
                                                sx={{ height: 8 }}
                                            />
                                            <Typography variant="caption" className="text-gray-600">
                                                Load: {(systemMetrics ?? mockSystemMetrics).cpu.load.join(', ')}
                                            </Typography>
                                        </CardContent>
                                    </Card>
                                </Grid>

                                {/* Memory */}
                                <Grid item xs={12} sm={6} md={4}>
                                    <Card className="h-full">
                                        <CardContent className="p-3">
                                            <Box className="flex items-center justify-between mb-2">
                                                <Typography variant="body2" className="font-bold">
                                                    Memoria
                                                </Typography>
                                                <Memory fontSize="small" />
                                            </Box>
                                            <Typography variant="h6" className="font-bold mb-1">
                                                {(systemMetrics ?? mockSystemMetrics).memory.percentage}%
                                            </Typography>
                                            <LinearProgress
                                                variant="determinate"
                                                value={(systemMetrics ?? mockSystemMetrics).memory.percentage}
                                                className="mb-1"
                                                sx={{ height: 8 }}
                                            />
                                            <Typography variant="caption" className="text-gray-600">
                                                {(systemMetrics ?? mockSystemMetrics).memory.used}MB / {(systemMetrics ?? mockSystemMetrics).memory.total}MB
                                            </Typography>
                                        </CardContent>
                                    </Card>
                                </Grid>

                                {/* Disk */}
                                <Grid item xs={12} sm={6} md={4}>
                                    <Card className="h-full">
                                        <CardContent className="p-3">
                                            <Box className="flex items-center justify-between mb-2">
                                                <Typography variant="body2" className="font-bold">
                                                    Disco
                                                </Typography>
                                                <Storage fontSize="small" />
                                            </Box>
                                            <Typography variant="h6" className="font-bold mb-1">
                                                {(systemMetrics ?? mockSystemMetrics).disk.percentage}%
                                            </Typography>
                                            <LinearProgress
                                                variant="determinate"
                                                value={(systemMetrics ?? mockSystemMetrics).disk.percentage}
                                                className="mb-1"
                                                sx={{ height: 8 }}
                                            />
                                            <Typography variant="caption" className="text-gray-600">
                                                {(systemMetrics ?? mockSystemMetrics).disk.used}GB / {(systemMetrics ?? mockSystemMetrics).disk.total}GB
                                            </Typography>
                                        </CardContent>
                                    </Card>
                                </Grid>

                                {/* Network */}
                                <Grid item xs={12} sm={6} md={4}>
                                    <Card className="h-full">
                                        <CardContent className="p-3">
                                            <Box className="flex items-center justify-between mb-2">
                                                <Typography variant="body2" className="font-bold">
                                                    Red
                                                </Typography>
                                                <NetworkCheck fontSize="small" />
                                            </Box>
                                            <Typography variant="h6" className="font-bold mb-1">
                                                {(systemMetrics ?? mockSystemMetrics).network.connections}
                                            </Typography>
                                            <Typography variant="caption" className="text-gray-600">
                                                Conexiones activas
                                            </Typography>
                                            <Typography variant="caption" className="text-gray-600 block">
                                                In: {formatBytes((systemMetrics ?? mockSystemMetrics).network.bytesIn)} | Out: {formatBytes((systemMetrics ?? mockSystemMetrics).network.bytesOut)}
                                            </Typography>
                                        </CardContent>
                                    </Card>
                                </Grid>

                                {/* Database */}
                                <Grid item xs={12} sm={6} md={4}>
                                    <Card className="h-full">
                                        <CardContent className="p-3">
                                            <Box className="flex items-center justify-between mb-2">
                                                <Typography variant="body2" className="font-bold">
                                                    Base de Datos
                                                </Typography>
                                                <Storage fontSize="small" />
                                            </Box>
                                            <Typography variant="h6" className="font-bold mb-1">
                                                {(systemMetrics ?? mockSystemMetrics).database.connections}
                                            </Typography>
                                            <Typography variant="caption" className="text-gray-600">
                                                Conexiones activas
                                            </Typography>
                                            <Typography variant="caption" className="text-gray-600 block">
                                                Tiempo: {(systemMetrics ?? mockSystemMetrics).database.queryTime}ms | Lentas: {(systemMetrics ?? mockSystemMetrics).database.slowQueries}
                                            </Typography>
                                        </CardContent>
                                    </Card>
                                </Grid>

                                {/* Cache */}
                                <Grid item xs={12} sm={6} md={4}>
                                    <Card className="h-full">
                                        <CardContent className="p-3">
                                            <Box className="flex items-center justify-between mb-2">
                                                <Typography variant="body2" className="font-bold">
                                                    Cache
                                                </Typography>
                                                <Memory fontSize="small" />
                                            </Box>
                                            <Typography variant="h6" className="font-bold mb-1">
                                                {(systemMetrics ?? mockSystemMetrics).cache.hitRate}%
                                            </Typography>
                                            <Typography variant="caption" className="text-gray-600">
                                                Hit Rate
                                            </Typography>
                                            <Typography variant="caption" className="text-gray-600 block">
                                                Hits: {(systemMetrics ?? mockSystemMetrics).cache.hits} | Misses: {(systemMetrics ?? mockSystemMetrics).cache.misses}
                                            </Typography>
                                        </CardContent>
                                    </Card>
                                </Grid>
                            </Grid>
                        </Box>
                    )}

                    {activeTab === 3 && (
                        <Box>
                            <Typography variant="subtitle1" className="font-bold mb-3">
                                Alertas del Sistema
                            </Typography>

                            <TableContainer component={Paper} className="max-h-[calc(100vh-300px)]">
                                <Table size="small" stickyHeader>
                                    <TableHead>
                                        <TableRow>
                                            <TableCell className="font-bold">Alerta</TableCell>
                                            <TableCell className="font-bold">Severidad</TableCell>
                                            <TableCell className="font-bold">Estado</TableCell>
                                            <TableCell className="font-bold">Métrica</TableCell>
                                            <TableCell className="font-bold">Valor</TableCell>
                                            <TableCell className="font-bold">Disparada</TableCell>
                                            <TableCell className="font-bold" align="center">Acciones</TableCell>
                                        </TableRow>
                                    </TableHead>
                                    <TableBody>
                                        {alerts.length > 0 ? (
                                            alerts.map((alert) => (
                                                <TableRow key={alert.id} hover>
                                                    <TableCell>
                                                        <Box>
                                                            <Typography variant="body2" className="font-medium">
                                                                {alert.name}
                                                            </Typography>
                                                            <Typography variant="caption" className="text-gray-600">
                                                                {alert.message}
                                                            </Typography>
                                                        </Box>
                                                    </TableCell>
                                                    <TableCell>
                                                        <Chip
                                                            label={alert.severity}
                                                            size="small"
                                                            color={getSeverityColor(alert.severity)}
                                                            className="text-xs"
                                                        />
                                                    </TableCell>
                                                    <TableCell>
                                                        <Chip
                                                            label={alert.status}
                                                            size="small"
                                                            color={getStatusColor(alert.status)}
                                                            className="text-xs"
                                                        />
                                                    </TableCell>
                                                    <TableCell>
                                                        <Typography variant="caption" className="font-mono">
                                                            {alert.metric}
                                                        </Typography>
                                                    </TableCell>
                                                    <TableCell>
                                                        <Typography variant="caption">
                                                            {alert.currentValue} / {alert.threshold}
                                                        </Typography>
                                                    </TableCell>
                                                    <TableCell>
                                                        <Typography variant="caption">
                                                            {formatTime(alert.triggeredAt)}
                                                        </Typography>
                                                    </TableCell>
                                                    <TableCell align="center">
                                                        <Box className="flex items-center justify-center gap-1">
                                                            {!alert.acknowledgedBy && !alert.resolvedAt && (
                                                                <Tooltip title="Reconocer">
                                                                    <IconButton
                                                                        size="small"
                                                                        color="info"
                                                                        onClick={() => handleAcknowledgeAlert(alert.id)}
                                                                    >
                                                                        <CheckCircle fontSize="small" />
                                                                    </IconButton>
                                                                </Tooltip>
                                                            )}
                                                            {!alert.resolvedAt && (
                                                                <Tooltip title="Resolver">
                                                                    <IconButton
                                                                        size="small"
                                                                        color="success"
                                                                        onClick={() => handleResolveAlert(alert.id)}
                                                                    >
                                                                        <CheckCircle fontSize="small" />
                                                                    </IconButton>
                                                                </Tooltip>
                                                            )}
                                                            <Tooltip title="Ver detalles">
                                                                <IconButton
                                                                    size="small"
                                                                    onClick={() => handleAlertSelect(alert)}
                                                                >
                                                                    <Visibility fontSize="small" />
                                                                </IconButton>
                                                            </Tooltip>
                                                        </Box>
                                                    </TableCell>
                                                </TableRow>
                                            ))
                                        ) : (
                                            <TableRow>
                                                <TableCell colSpan={7} align="center">
                                                    <Typography variant="body2" color="text.secondary">
                                                        No hay alertas disponibles
                                                    </Typography>
                                                </TableCell>
                                            </TableRow>
                                        )}
                                    </TableBody>
                                </Table>
                            </TableContainer>
                        </Box>
                    )}

                    {activeTab === 4 && (
                        <Box>
                            <Box className="flex items-center justify-between mb-3">
                                <Typography variant="subtitle1" className="font-bold">
                                    Tests Automatizados
                                </Typography>
                                <Box className="flex gap-2">
                                    <Button
                                        variant="outlined"
                                        size="small"
                                        startIcon={<PlayArrow fontSize="small" />}
                                        onClick={() => handleRunTests('unit')}
                                        disabled={runTestSuiteMutation.isPending}
                                    >
                                        Unit
                                    </Button>
                                    <Button
                                        variant="outlined"
                                        size="small"
                                        startIcon={<PlayArrow fontSize="small" />}
                                        onClick={() => handleRunTests('e2e')}
                                        disabled={runTestSuiteMutation.isPending}
                                    >
                                        E2E
                                    </Button>
                                </Box>
                            </Box>

                            <Grid container spacing={2}>
                                {/* v15 T9-02: fallback a mockTestSuites retirado — si la API no responde, se muestra lista vacía. */}
                                {testSuites.map((suite) => (
                                    <Grid item xs={12} sm={6} md={4} key={suite.id}>
                                        <Card className="h-full">
                                            <CardContent className="p-3">
                                                <Box className="flex items-center justify-between mb-2">
                                                    <Box className="flex items-center gap-2">
                                                        <BugReport fontSize="small" />
                                                        <Typography variant="body2" className="font-bold">
                                                            {suite.name}
                                                        </Typography>
                                                    </Box>
                                                    <Chip
                                                        label={suite.status}
                                                        size="small"
                                                        color={getStatusColor(suite.status)}
                                                        className="text-xs"
                                                    />
                                                </Box>

                                                <Typography variant="caption" className="text-gray-600 mb-2 block">
                                                    {suite.type.toUpperCase()} • {formatDuration(suite.duration ?? 0)}
                                                </Typography>

                                                <Box className="space-y-1">
                                                    <Box className="flex justify-between items-center">
                                                        <Typography variant="caption">Total:</Typography>
                                                        <Typography variant="caption" className="font-bold">
                                                            {suite.summary.total}
                                                        </Typography>
                                                    </Box>
                                                    <Box className="flex justify-between items-center">
                                                        <Typography variant="caption">Pasaron:</Typography>
                                                        <Typography variant="caption" className="font-bold text-green-600">
                                                            {suite.summary.passed}
                                                        </Typography>
                                                    </Box>
                                                    <Box className="flex justify-between items-center">
                                                        <Typography variant="caption">Fallaron:</Typography>
                                                        <Typography variant="caption" className="font-bold text-red-600">
                                                            {suite.summary.failed}
                                                        </Typography>
                                                    </Box>
                                                    {suite.summary.coverage && (
                                                        <Box className="flex justify-between items-center">
                                                            <Typography variant="caption">Cobertura:</Typography>
                                                            <Typography variant="caption" className="font-bold">
                                                                {suite.summary.coverage.lines}%
                                                            </Typography>
                                                        </Box>
                                                    )}
                                                </Box>

                                                {suite.completedAt && (
                                                    <Box className="mt-2 text-xs text-gray-500">
                                                        {formatTime(suite.completedAt)}
                                                    </Box>
                                                )}
                                            </CardContent>
                                        </Card>
                                    </Grid>
                                ))}
                            </Grid>
                        </Box>
                    )}
                </CardContent>
            </Card>

            {/* Dialog de confirmación para borrar sesiones */}
            <Dialog
                open={deleteSessionsDialogOpen}
                onClose={() => !deletingSessions && setDeleteSessionsDialogOpen(false)}
                maxWidth="sm"
                fullWidth
            >
                <DialogTitle sx={{ display: 'flex', alignItems: 'center', gap: 1, color: 'error.main' }}>
                    <DeleteForever />
                    <Typography variant="h6" className="font-bold">
                        ⚠️ Confirmar Borrado de Sesiones
                    </Typography>
                </DialogTitle>
                <DialogContent>
                    <DialogContentText>
                        <Alert severity="error" className="mb-3">
                            <Typography variant="body2" className="font-bold mb-2">
                                Esta operación es IRREVERSIBLE y eliminará:
                            </Typography>
                            <Typography variant="body2" component="div" className="ml-4">
                                <ul className="list-disc space-y-1">
                                    <li>Todas las sesiones de la organización</li>
                                    <li>Todos los eventos de estabilidad</li>
                                    <li>Todas las mediciones GPS, CAN y Rotativo</li>
                                    <li>Todos los segmentos operacionales</li>
                                    <li>Todos los excesos de velocidad</li>
                                    <li>Todas las métricas de calidad</li>
                                </ul>
                            </Typography>
                        </Alert>
                        <Typography variant="body2" className="mt-3">
                            ¿Estás seguro de que deseas continuar? Esta acción no se puede deshacer.
                        </Typography>
                    </DialogContentText>
                </DialogContent>
                <DialogActions sx={{ px: 3, pb: 2 }}>
                    <Button
                        onClick={() => setDeleteSessionsDialogOpen(false)}
                        disabled={deletingSessions}
                        variant="outlined"
                    >
                        Cancelar
                    </Button>
                    <Button
                        onClick={handleDeleteAllSessions}
                        disabled={deletingSessions}
                        variant="contained"
                        color="error"
                        startIcon={deletingSessions ? <CircularProgress size={16} /> : <DeleteForever />}
                    >
                        {deletingSessions ? 'Borrando...' : 'Confirmar Borrado'}
                    </Button>
                </DialogActions>
            </Dialog>
        </Box>
    );
};
