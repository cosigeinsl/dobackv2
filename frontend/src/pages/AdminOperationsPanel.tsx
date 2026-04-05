import {
    Alert,
    Box,
    Button,
    Card,
    CardContent,
    Chip,
    CircularProgress,
    Dialog,
    DialogActions,
    DialogContent,
    DialogTitle,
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
    TextField,
    Typography,
    useMediaQuery,
    useTheme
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

interface DeletePreviewSession {
    id: string;
    vehicleName: string;
    startTime: string;
    endTime: string | null;
    duration: number | null;
    gpsCount: number;
    canCount: number;
    stabilityCount: number;
    rotativoCount: number;
    eventCount: number;
    violationCount: number;
}

interface DeletePreview {
    sessions: DeletePreviewSession[];
    totals: {
        sessions: number;
        gps: number;
        can: number;
        stability: number;
        rotativo: number;
        events: number;
        violations: number;
    };
    preserved: {
        vehicles: number;
        users: number;
        geofences: number;
        zones: number;
    };
}

interface DeleteResult {
    deleted: Record<string, number>;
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

function StatCard({ label, value, color }: { label: string; value: string | number; color?: string }) {
    return (
        <Card sx={{ minWidth: 0 }}>
            <CardContent sx={{ p: { xs: 1.5, sm: 2 }, '&:last-child': { pb: { xs: 1.5, sm: 2 } } }}>
                <Typography variant="body2" color="text.secondary" noWrap>{label}</Typography>
                <Typography variant="h5" fontWeight="bold" color={color} sx={{ fontSize: { xs: '1.25rem', sm: '1.5rem' } }}>
                    {typeof value === 'number' ? formatNumber(value) : value}
                </Typography>
            </CardContent>
        </Card>
    );
}

export default function AdminOperationsPanel() {
    const theme = useTheme();
    const isMobile = useMediaQuery(theme.breakpoints.down('sm'));

    const [organizations, setOrganizations] = useState<Organization[]>([]);
    const [selectedOrg, setSelectedOrg] = useState<string>('');
    const [loadingOrgs, setLoadingOrgs] = useState(true);
    const [loadingData, setLoadingData] = useState(false);
    const [operationsData, setOperationsData] = useState<OperationsData | null>(null);
    const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
    const [auditTotal, setAuditTotal] = useState(0);
    const [currentTab, setCurrentTab] = useState(0);
    const [deletePreview, setDeletePreview] = useState<DeletePreview | null>(null);
    const [loadingPreview, setLoadingPreview] = useState(false);
    const [deleting, setDeleting] = useState(false);
    const [deleteResult, setDeleteResult] = useState<DeleteResult | null>(null);
    const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
    const [confirmText, setConfirmText] = useState('');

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
            if (data.length > 0) setSelectedOrg(data[0].id);
        } catch {
            // Error loading orgs
        } finally {
            setLoadingOrgs(false);
        }
    };

    const loadOperations = async (orgId: string) => {
        setLoadingData(true);
        try {
            const data = await AdminAPI.getOperations(orgId);
            setOperationsData(data as OperationsData);
        } catch {
            // Error loading operations
        } finally {
            setLoadingData(false);
        }
    };

    const loadAuditLogs = async (orgId: string) => {
        try {
            const data = await AdminAPI.getAuditLog(orgId, 100, 0);
            setAuditLogs(data.logs as unknown as AuditLog[]);
            setAuditTotal(data.total);
        } catch {
            // Error loading audit logs
        }
    };

    const loadDeletePreview = async (orgId: string) => {
        setLoadingPreview(true);
        setDeleteResult(null);
        try {
            const data = await AdminAPI.getDeletePreview(orgId);
            setDeletePreview(data as DeletePreview);
        } catch {
            // Error loading preview
        } finally {
            setLoadingPreview(false);
        }
    };

    const handleDeleteSessions = async () => {
        if (!selectedOrg || confirmText !== 'BORRAR') return;
        setDeleting(true);
        setDeleteDialogOpen(false);
        setConfirmText('');
        try {
            const data = await AdminAPI.deleteAllSessions(selectedOrg);
            setDeleteResult(data as DeleteResult);
            setDeletePreview(null);
            loadOperations(selectedOrg);
            loadAuditLogs(selectedOrg);
        } catch {
            // Error deleting
        } finally {
            setDeleting(false);
        }
    };

    if (loadingOrgs) {
        return (
            <Box sx={{ p: { xs: 2, md: 3 } }}>
                <Skeleton variant="rectangular" height={200} sx={{ borderRadius: 1 }} />
            </Box>
        );
    }

    return (
        <Box sx={{ p: { xs: 1.5, sm: 2, md: 3 }, maxWidth: 1400, mx: 'auto' }}>
            {/* Header */}
            <Box sx={{ mb: { xs: 2, md: 3 } }}>
                <Typography variant={isMobile ? 'h5' : 'h4'} fontWeight="bold" gutterBottom>
                    Panel de Operaciones
                </Typography>
                <Typography variant="body2" color="text.secondary">
                    Supervisión técnica — métricas, jobs, sesiones y gestión de datos
                </Typography>
            </Box>

            {/* Selector de Organización */}
            <Card sx={{ mb: { xs: 2, md: 3 } }}>
                <CardContent sx={{ p: { xs: 1.5, sm: 2 }, '&:last-child': { pb: { xs: 1.5, sm: 2 } } }}>
                    <FormControl fullWidth>
                        <InputLabel>Organización</InputLabel>
                        <Select
                            value={selectedOrg}
                            label="Organización"
                            onChange={(e) => setSelectedOrg(e.target.value)}
                            size={isMobile ? 'small' : 'medium'}
                        >
                            {organizations.map((org) => (
                                <MenuItem key={org.id} value={org.id}>
                                    {org.name} ({org._count.Vehicle}v, {org._count.User}u)
                                </MenuItem>
                            ))}
                        </Select>
                    </FormControl>
                </CardContent>
            </Card>

            {!selectedOrg ? (
                <Typography color="text.secondary">Selecciona una organización</Typography>
            ) : loadingData ? (
                <OptimizedLoadingSpinner message="Cargando datos..." />
            ) : operationsData ? (
                <>
                    {/* Tabs — scrollable on mobile */}
                    <Tabs
                        value={currentTab}
                        onChange={(_, v) => setCurrentTab(v)}
                        variant="scrollable"
                        scrollButtons="auto"
                        allowScrollButtonsMobile
                        sx={{ mb: { xs: 2, md: 3 }, borderBottom: 1, borderColor: 'divider' }}
                    >
                        <Tab label="Resumen" />
                        <Tab label={`Jobs (${operationsData.jobs.recent.length})`} />
                        <Tab label={`Sesiones (${operationsData.sessions.recent.length})`} />
                        <Tab label={`Auditoría (${auditTotal})`} />
                        <Tab label="Gestión de Datos" sx={{ color: 'error.main' }} />
                    </Tabs>

                    {/* ==================== RESUMEN ==================== */}
                    {currentTab === 0 && (
                        <Box sx={{
                            display: 'grid',
                            gridTemplateColumns: { xs: 'repeat(2, 1fr)', sm: 'repeat(3, 1fr)', md: 'repeat(4, 1fr)' },
                            gap: { xs: 1, sm: 1.5, md: 2 }
                        }}>
                            <StatCard label="Vehículos" value={operationsData.summary.totalVehicles} />
                            <StatCard label="Sesiones" value={operationsData.summary.totalSessions} />
                            <StatCard label="GPS" value={operationsData.summary.totalGpsMeasurements} />
                            <StatCard label="Estabilidad" value={operationsData.summary.totalStabilityEvents} />
                            <StatCard label="Rotativo" value={operationsData.summary.totalRotativoMeasurements} />
                            <StatCard label="Geofence" value={operationsData.summary.totalGeofenceEvents} />

                            <Card sx={{ gridColumn: { xs: 'span 2', md: 'span 2' } }}>
                                <CardContent sx={{ p: { xs: 1.5, sm: 2 }, '&:last-child': { pb: { xs: 1.5, sm: 2 } } }}>
                                    <Typography variant="body2" color="text.secondary">Última Ingesta</Typography>
                                    {operationsData.summary.lastIngestion ? (
                                        <>
                                            <Typography variant="body1" noWrap sx={{ fontSize: { xs: '0.875rem', sm: '1rem' } }}>
                                                {operationsData.summary.lastIngestion.fileName}
                                            </Typography>
                                            <Typography variant="caption" color="text.secondary">
                                                {formatDate(operationsData.summary.lastIngestion.completedAt)}
                                            </Typography>
                                        </>
                                    ) : (
                                        <Typography variant="body2" color="text.secondary">Sin ingestas</Typography>
                                    )}
                                </CardContent>
                            </Card>

                            <Card sx={{ gridColumn: { xs: 'span 2', md: 'span 2' } }}>
                                <CardContent sx={{ p: { xs: 1.5, sm: 2 }, '&:last-child': { pb: { xs: 1.5, sm: 2 } } }}>
                                    <Typography variant="body2" color="text.secondary" gutterBottom>Jobs (7 días)</Typography>
                                    <Box sx={{ display: 'flex', gap: 0.5, flexWrap: 'wrap' }}>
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

                    {/* ==================== JOBS ==================== */}
                    {currentTab === 1 && (
                        <Box sx={{ overflowX: 'auto', WebkitOverflowScrolling: 'touch' }}>
                            <TableContainer component={Card} sx={{ minWidth: { xs: 500, sm: 'auto' } }}>
                                <Table size={isMobile ? 'small' : 'medium'}>
                                    <TableHead>
                                        <TableRow>
                                            <TableCell>Archivo</TableCell>
                                            <TableCell>Estado</TableCell>
                                            {!isMobile && <TableCell>Vehículo</TableCell>}
                                            <TableCell>Creado</TableCell>
                                            {!isMobile && <TableCell>Completado</TableCell>}
                                            <TableCell>Sesiones</TableCell>
                                        </TableRow>
                                    </TableHead>
                                    <TableBody>
                                        {operationsData.jobs.recent.map((job) => (
                                            <TableRow key={job.id} hover>
                                                <TableCell sx={{ maxWidth: { xs: 120, sm: 250 }, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                                    {job.fileName}
                                                </TableCell>
                                                <TableCell>
                                                    <Chip label={job.status} color={statusColors[job.status] || 'default'} size="small" />
                                                </TableCell>
                                                {!isMobile && <TableCell>{job.vehicleId || '-'}</TableCell>}
                                                <TableCell sx={{ whiteSpace: 'nowrap' }}>{formatDate(job.createdAt)}</TableCell>
                                                {!isMobile && <TableCell sx={{ whiteSpace: 'nowrap' }}>{formatDate(job.completedAt)}</TableCell>}
                                                <TableCell>{job.sessionIds?.length || 0}</TableCell>
                                            </TableRow>
                                        ))}
                                    </TableBody>
                                </Table>
                            </TableContainer>
                        </Box>
                    )}

                    {/* ==================== SESIONES ==================== */}
                    {currentTab === 2 && (
                        <Box sx={{ overflowX: 'auto', WebkitOverflowScrolling: 'touch' }}>
                            <TableContainer component={Card} sx={{ minWidth: { xs: 450, sm: 'auto' } }}>
                                <Table size={isMobile ? 'small' : 'medium'}>
                                    <TableHead>
                                        <TableRow>
                                            <TableCell>Vehículo</TableCell>
                                            <TableCell>Inicio</TableCell>
                                            <TableCell>Duración</TableCell>
                                            <TableCell align="right">GPS</TableCell>
                                            <TableCell align="right">Estab.</TableCell>
                                            <TableCell align="right">Rot.</TableCell>
                                        </TableRow>
                                    </TableHead>
                                    <TableBody>
                                        {operationsData.sessions.recent.map((session) => (
                                            <TableRow key={session.id} hover>
                                                <TableCell sx={{ maxWidth: { xs: 100, sm: 200 }, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                                    {session.vehicleName}
                                                </TableCell>
                                                <TableCell sx={{ whiteSpace: 'nowrap' }}>{formatDate(session.startTime)}</TableCell>
                                                <TableCell sx={{ whiteSpace: 'nowrap' }}>{formatDuration(session.duration)}</TableCell>
                                                <TableCell align="right">{formatNumber(session.gpsCount)}</TableCell>
                                                <TableCell align="right">{session.stabilityCount}</TableCell>
                                                <TableCell align="right">{session.rotativoCount}</TableCell>
                                            </TableRow>
                                        ))}
                                    </TableBody>
                                </Table>
                            </TableContainer>
                        </Box>
                    )}

                    {/* ==================== AUDITORÍA ==================== */}
                    {currentTab === 3 && (
                        <Box sx={{ overflowX: 'auto', WebkitOverflowScrolling: 'touch' }}>
                            <TableContainer component={Card} sx={{ minWidth: { xs: 500, sm: 'auto' } }}>
                                <Table size={isMobile ? 'small' : 'medium'}>
                                    <TableHead>
                                        <TableRow>
                                            <TableCell>Fecha</TableCell>
                                            <TableCell>Acción</TableCell>
                                            {!isMobile && <TableCell>Entidad</TableCell>}
                                            {!isMobile && <TableCell>Usuario</TableCell>}
                                            <TableCell>Detalles</TableCell>
                                        </TableRow>
                                    </TableHead>
                                    <TableBody>
                                        {auditLogs.length === 0 ? (
                                            <TableRow>
                                                <TableCell colSpan={isMobile ? 3 : 5} align="center">
                                                    Sin registros de auditoría
                                                </TableCell>
                                            </TableRow>
                                        ) : (
                                            auditLogs.map((log) => (
                                                <TableRow key={log.id} hover>
                                                    <TableCell sx={{ whiteSpace: 'nowrap' }}>{formatDate(log.createdAt)}</TableCell>
                                                    <TableCell>
                                                        <Chip label={log.action} size="small" variant="outlined" />
                                                    </TableCell>
                                                    {!isMobile && <TableCell>{log.entity}</TableCell>}
                                                    {!isMobile && <TableCell>{log.userId || '-'}</TableCell>}
                                                    <TableCell sx={{ maxWidth: { xs: 150, sm: 300 }, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                                        {log.details}
                                                    </TableCell>
                                                </TableRow>
                                            ))
                                        )}
                                    </TableBody>
                                </Table>
                            </TableContainer>
                        </Box>
                    )}

                    {/* ==================== GESTIÓN DE DATOS ==================== */}
                    {currentTab === 4 && (
                        <Box>
                            {/* Action buttons */}
                            <Box sx={{ display: 'flex', flexDirection: { xs: 'column', sm: 'row' }, gap: 1.5, mb: 3 }}>
                                <Button
                                    variant="contained"
                                    onClick={() => loadDeletePreview(selectedOrg)}
                                    disabled={loadingPreview || deleting}
                                    startIcon={loadingPreview ? <CircularProgress size={16} /> : undefined}
                                    fullWidth={isMobile}
                                >
                                    {loadingPreview ? 'Cargando...' : 'Cargar Preview'}
                                </Button>
                                <Button
                                    variant="contained"
                                    color="error"
                                    onClick={() => setDeleteDialogOpen(true)}
                                    disabled={!deletePreview || deleting || loadingPreview}
                                    startIcon={deleting ? <CircularProgress size={16} color="inherit" /> : undefined}
                                    fullWidth={isMobile}
                                >
                                    {deleting ? 'Borrando...' : 'Borrar TODAS las Sesiones'}
                                </Button>
                            </Box>

                            {/* Delete result */}
                            {deleteResult && (
                                <Alert severity="success" sx={{ mb: 3 }}>
                                    <Typography variant="subtitle2" fontWeight="bold" gutterBottom>
                                        Eliminación completada
                                    </Typography>
                                    <Box sx={{ display: 'flex', gap: { xs: 1, sm: 2 }, flexWrap: 'wrap', mt: 1 }}>
                                        {Object.entries(deleteResult.deleted)
                                            .filter(([, val]) => (val as number) > 0)
                                            .map(([key, val]) => (
                                                <Chip key={key} label={`${key}: ${formatNumber(val as number)}`} size="small" variant="outlined" />
                                            ))}
                                    </Box>
                                </Alert>
                            )}

                            {/* Preview summary cards */}
                            {deletePreview && (
                                <>
                                    <Box sx={{
                                        display: 'grid',
                                        gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' },
                                        gap: { xs: 1.5, md: 2 },
                                        mb: 3
                                    }}>
                                        <Card sx={{ border: '2px solid', borderColor: 'error.light', bgcolor: 'error.50' }}>
                                            <CardContent sx={{ p: { xs: 1.5, sm: 2 }, '&:last-child': { pb: { xs: 1.5, sm: 2 } } }}>
                                                <Typography variant="subtitle1" fontWeight="bold" color="error.main" gutterBottom>
                                                    Se eliminará
                                                </Typography>
                                                <Box sx={{
                                                    display: 'grid',
                                                    gridTemplateColumns: { xs: 'repeat(2, 1fr)', sm: '1fr' },
                                                    gap: 0.5
                                                }}>
                                                    <Typography variant="body2">{deletePreview.totals.sessions} sesiones</Typography>
                                                    <Typography variant="body2">{formatNumber(deletePreview.totals.gps)} GPS</Typography>
                                                    <Typography variant="body2">{formatNumber(deletePreview.totals.can)} CAN</Typography>
                                                    <Typography variant="body2">{formatNumber(deletePreview.totals.stability)} estabilidad</Typography>
                                                    <Typography variant="body2">{formatNumber(deletePreview.totals.rotativo)} rotativo</Typography>
                                                    <Typography variant="body2">{formatNumber(deletePreview.totals.events)} eventos</Typography>
                                                    <Typography variant="body2">{formatNumber(deletePreview.totals.violations)} violaciones</Typography>
                                                </Box>
                                            </CardContent>
                                        </Card>
                                        <Card sx={{ border: '2px solid', borderColor: 'success.light', bgcolor: 'success.50' }}>
                                            <CardContent sx={{ p: { xs: 1.5, sm: 2 }, '&:last-child': { pb: { xs: 1.5, sm: 2 } } }}>
                                                <Typography variant="subtitle1" fontWeight="bold" color="success.main" gutterBottom>
                                                    Se conserva
                                                </Typography>
                                                <Box sx={{
                                                    display: 'grid',
                                                    gridTemplateColumns: { xs: 'repeat(2, 1fr)', sm: '1fr' },
                                                    gap: 0.5
                                                }}>
                                                    <Typography variant="body2">{deletePreview.preserved.vehicles} vehículos</Typography>
                                                    <Typography variant="body2">{deletePreview.preserved.users} usuarios</Typography>
                                                    <Typography variant="body2">{deletePreview.preserved.geofences} geocercas</Typography>
                                                    <Typography variant="body2">{deletePreview.preserved.zones} zonas</Typography>
                                                </Box>
                                            </CardContent>
                                        </Card>
                                    </Box>

                                    {/* Session detail table */}
                                    <Typography variant="subtitle2" fontWeight="bold" sx={{ mb: 1 }}>
                                        Detalle por sesión ({deletePreview.sessions.length})
                                    </Typography>
                                    <Box sx={{ overflowX: 'auto', WebkitOverflowScrolling: 'touch' }}>
                                        <TableContainer component={Card} sx={{ minWidth: 600 }}>
                                            <Table size="small">
                                                <TableHead>
                                                    <TableRow>
                                                        <TableCell>Vehículo</TableCell>
                                                        <TableCell>Inicio</TableCell>
                                                        {!isMobile && <TableCell>Fin</TableCell>}
                                                        <TableCell>Duración</TableCell>
                                                        <TableCell align="right">GPS</TableCell>
                                                        <TableCell align="right">CAN</TableCell>
                                                        <TableCell align="right">Estab.</TableCell>
                                                        <TableCell align="right">Rot.</TableCell>
                                                        <TableCell align="right">Eventos</TableCell>
                                                        <TableCell align="right">Viol.</TableCell>
                                                    </TableRow>
                                                </TableHead>
                                                <TableBody>
                                                    {deletePreview.sessions.map((session) => (
                                                        <TableRow key={session.id} hover>
                                                            <TableCell sx={{ maxWidth: 120, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                                                {session.vehicleName}
                                                            </TableCell>
                                                            <TableCell sx={{ whiteSpace: 'nowrap' }}>{formatDate(session.startTime)}</TableCell>
                                                            {!isMobile && <TableCell sx={{ whiteSpace: 'nowrap' }}>{formatDate(session.endTime)}</TableCell>}
                                                            <TableCell sx={{ whiteSpace: 'nowrap' }}>{formatDuration(session.duration)}</TableCell>
                                                            <TableCell align="right">{formatNumber(session.gpsCount)}</TableCell>
                                                            <TableCell align="right">{formatNumber(session.canCount)}</TableCell>
                                                            <TableCell align="right">{session.stabilityCount}</TableCell>
                                                            <TableCell align="right">{session.rotativoCount}</TableCell>
                                                            <TableCell align="right">{session.eventCount}</TableCell>
                                                            <TableCell align="right">{session.violationCount}</TableCell>
                                                        </TableRow>
                                                    ))}
                                                </TableBody>
                                            </Table>
                                        </TableContainer>
                                    </Box>
                                </>
                            )}

                            {!deletePreview && !loadingPreview && !deleteResult && (
                                <Card sx={{ p: { xs: 2, sm: 3 }, textAlign: 'center' }}>
                                    <Typography color="text.secondary">
                                        Hacé clic en &quot;Cargar Preview&quot; para ver el detalle de todas las sesiones antes de borrar.
                                    </Typography>
                                </Card>
                            )}

                            {/* Confirmation dialog */}
                            <Dialog
                                open={deleteDialogOpen}
                                onClose={() => { setDeleteDialogOpen(false); setConfirmText(''); }}
                                maxWidth="sm"
                                fullWidth
                                fullScreen={isMobile}
                            >
                                <DialogTitle sx={{ color: 'error.main' }}>
                                    Confirmar eliminación de sesiones
                                </DialogTitle>
                                <DialogContent>
                                    {deletePreview && (
                                        <Box sx={{ mb: 2 }}>
                                            <Typography variant="body2" gutterBottom>
                                                Esta acción eliminará permanentemente:
                                            </Typography>
                                            <Box sx={{ pl: 2, mb: 2 }}>
                                                <Typography variant="body2"><strong>{deletePreview.totals.sessions}</strong> sesiones</Typography>
                                                <Typography variant="body2"><strong>{formatNumber(deletePreview.totals.gps)}</strong> mediciones GPS</Typography>
                                                <Typography variant="body2"><strong>{formatNumber(deletePreview.totals.can)}</strong> datos CAN</Typography>
                                                <Typography variant="body2"><strong>{formatNumber(deletePreview.totals.stability)}</strong> mediciones estabilidad</Typography>
                                                <Typography variant="body2"><strong>{formatNumber(deletePreview.totals.rotativo)}</strong> mediciones rotativo</Typography>
                                                <Typography variant="body2"><strong>{formatNumber(deletePreview.totals.events)}</strong> eventos</Typography>
                                                <Typography variant="body2"><strong>{formatNumber(deletePreview.totals.violations)}</strong> violaciones</Typography>
                                            </Box>
                                            <Alert severity="info" sx={{ mb: 2 }}>
                                                Se conservan: {deletePreview.preserved.vehicles} vehículos, {deletePreview.preserved.users} usuarios, {deletePreview.preserved.geofences} geocercas, {deletePreview.preserved.zones} zonas.
                                            </Alert>
                                        </Box>
                                    )}
                                    <Typography variant="body2" gutterBottom sx={{ fontWeight: 'bold' }}>
                                        Escribí BORRAR para confirmar:
                                    </Typography>
                                    <TextField
                                        fullWidth
                                        value={confirmText}
                                        onChange={(e) => setConfirmText(e.target.value.toUpperCase())}
                                        placeholder="BORRAR"
                                        size="small"
                                        error={confirmText.length > 0 && confirmText !== 'BORRAR'}
                                        autoFocus
                                    />
                                </DialogContent>
                                <DialogActions sx={{ p: 2 }}>
                                    <Button onClick={() => { setDeleteDialogOpen(false); setConfirmText(''); }}>
                                        Cancelar
                                    </Button>
                                    <Button
                                        variant="contained"
                                        color="error"
                                        onClick={handleDeleteSessions}
                                        disabled={confirmText !== 'BORRAR'}
                                    >
                                        Confirmar borrado
                                    </Button>
                                </DialogActions>
                            </Dialog>
                        </Box>
                    )}
                </>
            ) : (
                <Typography>Sin datos disponibles</Typography>
            )}
        </Box>
    );
}
