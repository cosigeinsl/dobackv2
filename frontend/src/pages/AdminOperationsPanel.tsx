import {
    Box,
    Card,
    CardContent,
    Chip,
    CircularProgress,
    FormControl,
    InputLabel,
    MenuItem,
    Select,
    Skeleton,
    Tab,
    Table,
    TableBody,
    TableCell,
    TableContainer,
    TableHead,
    TableRow,
    Tabs,
    Typography
} from '@mui/material';
import { useEffect, useState } from 'react';
import { AdminAPI } from '../api/admin';
import { OptimizedLoadingSpinner } from '../components/ui/OptimizedLoadingSpinner';

interface Organization {
    id: string;
    name: string;
    createdAt: string;
    _count: { Vehicle: number; User: number };
}

interface OperationsData {
    summary: {
        totalVehicles: number;
        totalSessions: number;
        totalGpsMeasurements: number;
        totalStabilityEvents: number;
        totalRotativoMeasurements: number;
        totalGeofenceEvents: number;
        lastIngestion: { fileName: string; completedAt: string } | null;
    };
    jobs: {
        stats: Record<string, number>;
        recent: Array<{
            id: string;
            fileName: string;
            status: string;
            errorMessage: string | null;
            createdAt: string;
            updatedAt: string;
            completedAt: string | null;
            vehicleId: string | null;
            sessionIds: string[];
        }>;
    };
    sessions: {
        recent: Array<{
            id: string;
            vehicleName: string;
            vehicleId: string;
            startTime: string;
            endTime: string | null;
            duration: number | null;
            gpsCount: number;
            stabilityCount: number;
            rotativoCount: number;
        }>;
    };
}

interface AuditLog {
    id: string;
    action: string;
    entity: string;
    entityId: string | null;
    userId: string | null;
    details: string;
    createdAt: string;
}

const formatDate = (date: string | null) => {
    if (!date) return '-';
    return new Date(date).toLocaleString('es-ES', {
        day: '2-digit',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit'
    });
};

const formatDuration = (seconds: number | null) => {
    if (seconds === null) return '-';
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m}m ${s}s`;
};

const formatNumber = (num: number) => {
    if (num >= 1000000) return `${(num / 1000000).toFixed(1)}M`;
    if (num >= 1000) return `${(num / 1000).toFixed(1)}K`;
    return num.toString();
};

const statusColors: Record<string, 'success' | 'warning' | 'error' | 'default' | 'info'> = {
    COMPLETED: 'success',
    PROCESSING: 'info',
    PENDING: 'warning',
    FAILED: 'error',
    default: 'default'
};

export default function AdminOperationsPanel() {
    const [organizations, setOrganizations] = useState<Organization[]>([]);
    const [selectedOrg, setSelectedOrg] = useState<string>('');
    const [loadingOrgs, setLoadingOrgs] = useState(true);
    const [loadingData, setLoadingData] = useState(false);
    const [operationsData, setOperationsData] = useState<OperationsData | null>(null);
    const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
    const [auditTotal, setAuditTotal] = useState(0);
    const [currentTab, setCurrentTab] = useState(0);

    useEffect(() => {
        loadOrganizations();
    }, []);

    useEffect(() => {
        if (selectedOrg) {
            loadOperations(selectedOrg);
            loadAuditLogs(selectedOrg);
        }
    }, [selectedOrg]);

    const loadOrganizations = async () => {
        try {
            const data = await AdminAPI.getOrganizationsList();
            setOrganizations(data as unknown as Organization[]);
            if (data.length > 0) {
                setSelectedOrg(data[0].id);
            }
        } catch (e) {
            console.error('Error loading organizations', e);
        } finally {
            setLoadingOrgs(false);
        }
    };

    const loadOperations = async (orgId: string) => {
        setLoadingData(true);
        try {
            const data = await AdminAPI.getOperations(orgId);
            setOperationsData(data as OperationsData);
        } catch (e) {
            console.error('Error loading operations', e);
        } finally {
            setLoadingData(false);
        }
    };

    const loadAuditLogs = async (orgId: string) => {
        try {
            const data = await AdminAPI.getAuditLog(orgId, 100, 0);
            setAuditLogs(data.logs as unknown as AuditLog[]);
            setAuditTotal(data.total);
        } catch (e) {
            console.error('Error loading audit logs', e);
        }
    };

    if (loadingOrgs) {
        return (
            <Box sx={{ p: 3 }}>
                <Skeleton variant="rectangular" height={200} />
            </Box>
        );
    }

    return (
        <Box sx={{ p: 3, maxWidth: 1400, mx: 'auto' }}>
            {/* Header */}
            <Box sx={{ mb: 3 }}>
                <Typography variant="h4" fontWeight="bold" gutterBottom>
                    Panel de Operaciones
                </Typography>
                <Typography variant="body2" color="text.secondary">
                    Supervisión técnica de organizaciones — métricas, jobs y auditoría
                </Typography>
            </Box>

            {/* Selector de Organización */}
            <Card sx={{ mb: 3 }}>
                <CardContent>
                    <FormControl fullWidth sx={{ maxWidth: 400 }}>
                        <InputLabel>Organización</InputLabel>
                        <Select
                            value={selectedOrg}
                            label="Organización"
                            onChange={(e) => setSelectedOrg(e.target.value)}
                        >
                            {organizations.map((org) => (
                                <MenuItem key={org.id} value={org.id}>
                                    {org.name} ({org._count.Vehicle} vehículos, {org._count.User} usuarios)
                                </MenuItem>
                            ))}
                        </Select>
                    </FormControl>
                </CardContent>
            </Card>

            {!selectedOrg ? (
                <Typography color="text.secondary">Selecciona una organización</Typography>
            ) : loadingData ? (
                <OptimizedLoadingSpinner message="Cargando datos de operaciones..." />
            ) : operationsData ? (
                <>
                    {/* Tabs */}
                    <Tabs value={currentTab} onChange={(_, v) => setCurrentTab(v)} sx={{ mb: 3 }}>
                        <Tab label="Resumen" />
                        <Tab label={`Jobs (${operationsData.jobs.recent.length})`} />
                        <Tab label={`Sesiones (${operationsData.sessions.recent.length})`} />
                        <Tab label={`Auditoría (${auditTotal})`} />
                    </Tabs>

                    {/* Resumen Tab */}
                    {currentTab === 0 && (
                        <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 2 }}>
                            <Card>
                                <CardContent>
                                    <Typography variant="h6" color="text.secondary">Vehículos</Typography>
                                    <Typography variant="h3">{formatNumber(operationsData.summary.totalVehicles)}</Typography>
                                </CardContent>
                            </Card>
                            <Card>
                                <CardContent>
                                    <Typography variant="h6" color="text.secondary">Sesiones</Typography>
                                    <Typography variant="h3">{formatNumber(operationsData.summary.totalSessions)}</Typography>
                                </CardContent>
                            </Card>
                            <Card>
                                <CardContent>
                                    <Typography variant="h6" color="text.secondary">GPS</Typography>
                                    <Typography variant="h3">{formatNumber(operationsData.summary.totalGpsMeasurements)}</Typography>
                                </CardContent>
                            </Card>
                            <Card>
                                <CardContent>
                                    <Typography variant="h6" color="text.secondary">Estabilidad</Typography>
                                    <Typography variant="h3">{formatNumber(operationsData.summary.totalStabilityEvents)}</Typography>
                                </CardContent>
                            </Card>
                            <Card>
                                <CardContent>
                                    <Typography variant="h6" color="text.secondary">Rotativo</Typography>
                                    <Typography variant="h3">{formatNumber(operationsData.summary.totalRotativoMeasurements)}</Typography>
                                </CardContent>
                            </Card>
                            <Card>
                                <CardContent>
                                    <Typography variant="h6" color="text.secondary">Geofence Events</Typography>
                                    <Typography variant="h3">{formatNumber(operationsData.summary.totalGeofenceEvents)}</Typography>
                                </CardContent>
                            </Card>

                            <Card sx={{ gridColumn: 'span 2' }}>
                                <CardContent>
                                    <Typography variant="h6" color="text.secondary">Última Ingesta</Typography>
                                    {operationsData.summary.lastIngestion ? (
                                        <>
                                            <Typography variant="body1">{operationsData.summary.lastIngestion.fileName}</Typography>
                                            <Typography variant="caption" color="text.secondary">
                                                {formatDate(operationsData.summary.lastIngestion.completedAt)}
                                            </Typography>
                                        </>
                                    ) : (
                                        <Typography variant="body2" color="text.secondary">Sin ingestas</Typography>
                                    )}
                                </CardContent>
                            </Card>

                            <Card sx={{ gridColumn: 'span 2' }}>
                                <CardContent>
                                    <Typography variant="h6" color="text.secondary">Jobs (últimos 7 días)</Typography>
                                    <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', mt: 1 }}>
                                        {Object.entries(operationsData.jobs.stats).map(([status, count]) => (
                                            <Chip
                                                key={status}
                                                label={`${status}: ${count}`}
                                                color={statusColors[status] || 'default'}
                                                size="small"
                                            />
                                        ))}
                                    </Box>
                                </CardContent>
                            </Card>
                        </Box>
                    )}

                    {/* Jobs Tab */}
                    {currentTab === 1 && (
                        <TableContainer component={Card}>
                            <Table>
                                <TableHead>
                                    <TableRow>
                                        <TableCell>Archivo</TableCell>
                                        <TableCell>Estado</TableCell>
                                        <TableCell>Vehículo</TableCell>
                                        <TableCell>Creado</TableCell>
                                        <TableCell>Completado</TableCell>
                                        <TableCell>Sesiones</TableCell>
                                    </TableRow>
                                </TableHead>
                                <TableBody>
                                    {operationsData.jobs.recent.map((job) => (
                                        <TableRow key={job.id} hover>
                                            <TableCell sx={{ maxWidth: 250, overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                                {job.fileName}
                                            </TableCell>
                                            <TableCell>
                                                <Chip
                                                    label={job.status}
                                                    color={statusColors[job.status] || 'default'}
                                                    size="small"
                                                />
                                            </TableCell>
                                            <TableCell>{job.vehicleId || '-'}</TableCell>
                                            <TableCell>{formatDate(job.createdAt)}</TableCell>
                                            <TableCell>{formatDate(job.completedAt)}</TableCell>
                                            <TableCell>{job.sessionIds?.length || 0}</TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        </TableContainer>
                    )}

                    {/* Sesiones Tab */}
                    {currentTab === 2 && (
                        <TableContainer component={Card}>
                            <Table>
                                <TableHead>
                                    <TableRow>
                                        <TableCell>Vehículo</TableCell>
                                        <TableCell>Inicio</TableCell>
                                        <TableCell>Duración</TableCell>
                                        <TableCell>GPS</TableCell>
                                        <TableCell>Estabilidad</TableCell>
                                        <TableCell>Rotativo</TableCell>
                                    </TableRow>
                                </TableHead>
                                <TableBody>
                                    {operationsData.sessions.recent.map((session) => (
                                        <TableRow key={session.id} hover>
                                            <TableCell>{session.vehicleName}</TableCell>
                                            <TableCell>{formatDate(session.startTime)}</TableCell>
                                            <TableCell>{formatDuration(session.duration)}</TableCell>
                                            <TableCell>{formatNumber(session.gpsCount)}</TableCell>
                                            <TableCell>{session.stabilityCount}</TableCell>
                                            <TableCell>{session.rotativoCount}</TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        </TableContainer>
                    )}

                    {/* Auditoría Tab */}
                    {currentTab === 3 && (
                        <TableContainer component={Card}>
                            <Table>
                                <TableHead>
                                    <TableRow>
                                        <TableCell>Fecha</TableCell>
                                        <TableCell>Acción</TableCell>
                                        <TableCell>Entidad</TableCell>
                                        <TableCell>Usuario</TableCell>
                                        <TableCell>Detalles</TableCell>
                                    </TableRow>
                                </TableHead>
                                <TableBody>
                                    {auditLogs.length === 0 ? (
                                        <TableRow>
                                            <TableCell colSpan={5} align="center">
                                                Sin registros de auditoría
                                            </TableCell>
                                        </TableRow>
                                    ) : (
                                        auditLogs.map((log) => (
                                            <TableRow key={log.id} hover>
                                                <TableCell>{formatDate(log.createdAt)}</TableCell>
                                                <TableCell>
                                                    <Chip label={log.action} size="small" variant="outlined" />
                                                </TableCell>
                                                <TableCell>{log.entity}</TableCell>
                                                <TableCell>{log.userId || '-'}</TableCell>
                                                <TableCell sx={{ maxWidth: 300, overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                                    {log.details}
                                                </TableCell>
                                            </TableRow>
                                        ))
                                    )}
                                </TableBody>
                            </Table>
                        </TableContainer>
                    )}
                </>
            ) : (
                <Typography>Sin datos disponibles</Typography>
            )}
        </Box>
    );
}