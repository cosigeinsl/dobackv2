import AddIcon from '@mui/icons-material/Add';
import AnalyticsIcon from '@mui/icons-material/Analytics';
import CompanyIcon from '@mui/icons-material/Business';
import CheckIcon from '@mui/icons-material/CheckCircle';
import DownloadIcon from '@mui/icons-material/CloudDownload';
import UploadIcon from '@mui/icons-material/CloudUpload';
import DeleteIcon from '@mui/icons-material/Delete';
import RouterIcon from '@mui/icons-material/Router';
import MapIcon from '@mui/icons-material/Map';
import NotificationsIcon from '@mui/icons-material/Notifications';
import SchoolIcon from '@mui/icons-material/School';
import VehicleIcon from '@mui/icons-material/DirectionsCar';
import EditIcon from '@mui/icons-material/Edit';
import EmailIcon from '@mui/icons-material/Email';
import ExportIcon from '@mui/icons-material/GetApp';
import PersonIcon from '@mui/icons-material/Person';
import RefreshIcon from '@mui/icons-material/Refresh';
import SearchIcon from '@mui/icons-material/Search';
import SettingsIcon from '@mui/icons-material/Settings';
import EmergencyIcon from '@mui/icons-material/Warning';
import Alert from '@mui/material/Alert';
import Avatar from '@mui/material/Avatar';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Chip from '@mui/material/Chip';
import CircularProgress from '@mui/material/CircularProgress';
import Container from '@mui/material/Container';
import FormControl from '@mui/material/FormControl';
import FormControlLabel from '@mui/material/FormControlLabel';
import Grid from '@mui/material/Grid';
import IconButton from '@mui/material/IconButton';
import InputLabel from '@mui/material/InputLabel';
import LinearProgress from '@mui/material/LinearProgress';
import MenuItem from '@mui/material/MenuItem';
import Paper from '@mui/material/Paper';
import Select from '@mui/material/Select';
import Snackbar from '@mui/material/Snackbar';
import Switch from '@mui/material/Switch';
import Stack from '@mui/material/Stack';
import Tab from '@mui/material/Tab';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TablePagination from '@mui/material/TablePagination';
import TableRow from '@mui/material/TableRow';
import Tabs from '@mui/material/Tabs';
import TextField from '@mui/material/TextField';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import { useTheme } from '@mui/material/styles';
import useMediaQuery from '@mui/material/useMediaQuery';
import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AdminAPI } from '../api/admin';
import { MissionControlStatus } from '../types/admin';
import AutomatedReportsManagement from '../components/admin/AutomatedReportsManagement';
import DeviceManagement from '../components/admin/DeviceManagement';
import IngestionTab from '../components/admin/IngestionTab';
import PipelineTab from '../components/admin/PipelineTab';
import { GeofencesManagement } from '../components/admin/GeofencesManagement';
import AlertRulesTab from '../components/admin/AlertRulesTab';
import TrainingTab from '../components/admin/TrainingTab';
import OrganizationsTab from '../components/admin/OrganizationsTab';
import ObservabilityTab from '../components/admin/ObservabilityTab';
import { useAuth } from '../contexts/AuthContext';
import { logger } from '../utils/logger';

// Interfaces
interface TabPanelProps {
    children?: React.ReactNode;
    index: number;
    value: number;
}

interface User {
    id: string;
    name: string;
    email: string;
    role: 'ADMIN' | 'MANAGER' | 'OPERATOR';
    status: 'active' | 'inactive' | 'suspended';
    department: string;
    lastLogin: string;
    createdAt: string;
    avatar?: string;
}

interface Vehicle {
    id: string;
    name: string;
    plate: string;
    type: 'BOMBA' | 'ESCALERA' | 'URGENCIA' | 'MANTENIMIENTO';
    status: 'AVAILABLE' | 'ON_EMERGENCY' | 'MAINTENANCE' | 'OFFLINE';
    department: string;
    lastMaintenance: string;
    createdAt: string;
    licensePlate?: string;
}

interface Department {
    id: string;
    name: string;
    code: string;
    manager: string;
    vehicleCount: number;
    userCount: number;
    status: 'active' | 'inactive';
    formacionHabilitada?: boolean;
}

interface SystemStats {
    totalUsers: number;
    activeUsers: number;
    totalVehicles: number;
    availableVehicles: number;
    emergencyVehicles: number;
    maintenanceVehicles: number;
    totalDepartments: number;
    systemHealth: 'excellent' | 'good' | 'warning' | 'critical';
    lastBackup: string;
    storageUsed: number;
    storageTotal: number;
}

function TabPanel(props: TabPanelProps) {
    const { children, value, index, ...other } = props;
    return (
        <div
            role="tabpanel"
            hidden={value !== index}
            id={`admin-tabpanel-${index}`}
            aria-labelledby={`admin-tab-${index}`}
            {...other}
        >
            {value === index && (
                <Box sx={{ p: 3 }}>
                    {children}
                </Box>
            )}
        </div>
    );
}

const UnifiedAdmin: React.FC = () => {
    const theme = useTheme();
    const isMobile = useMediaQuery(theme.breakpoints.down('sm'));
    const isTablet = useMediaQuery(theme.breakpoints.between('sm', 'md'));
    
    const _navigate = useNavigate();
    const { user } = useAuth();
    const [activeTab, setActiveTab] = useState(0);

    // Estados principales
    const [users, setUsers] = useState<User[]>([]);
    const [vehicles, setVehicles] = useState<Vehicle[]>([]);
    const [departments, setDepartments] = useState<Department[]>([]);
    const [systemStats, setSystemStats] = useState<SystemStats | null>(null);
    const [missionControl, setMissionControl] = useState<MissionControlStatus | null>(null);
    const [auditLogs, setAuditLogs] = useState<unknown[]>([]);

    // Estados de carga y errores
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [success, setSuccess] = useState<string | null>(null);

    // Estados para formularios
    const [_showUserDialog, setShowUserDialog] = useState(false);
    const [_showVehicleDialog, setShowVehicleDialog] = useState(false);
    const [_showDepartmentDialog, _setShowDepartmentDialog] = useState(false);
    const [_editingItem, setEditingItem] = useState<any>(null);

    // Estados para filtros
    const [searchTerm, setSearchTerm] = useState('');
    const [statusFilter, setStatusFilter] = useState<string>('ALL');
    const [roleFilter, setRoleFilter] = useState<string>('ALL');

    // Estados para paginación
    const [page, setPage] = useState(0);
    const [rowsPerPage, setRowsPerPage] = useState(10);

    useEffect(() => {
        loadData();
    }, []);

    const loadData = async () => {
        setLoading(true);
        setError(null);
        try {
            const orgId = user?.organizationId;
            const [usersList, orgsList, stats, vehiclesList, missionControlData, auditLogsData] = await Promise.all([
                AdminAPI.getUsers().catch(() => []),
                AdminAPI.getOrganizations().catch(() => []),
                AdminAPI.getAdminStats().catch(() => null),
                AdminAPI.getVehicles().catch(() => []),
                AdminAPI.getMissionControlStatus().catch(() => null),
                orgId ? AdminAPI.getAuditLog(orgId, 50).catch(() => ({ logs: [], total: 0 })) : Promise.resolve({ logs: [], total: 0 })
            ]);

            const mappedUsers: User[] = (Array.isArray(usersList) ? usersList : []).map((u: { id?: string; name?: string; email?: string; role?: string; organizationId?: string; orgId?: string; status?: string; lastLoginAt?: string; createdAt?: string }) => ({
                id: u.id ?? '',
                name: u.name ?? '',
                email: u.email ?? '',
                role: (u.role === 'ADMIN' || u.role === 'MANAGER' || u.role === 'OPERATOR' ? u.role : u.role === 'VIEWER' ? 'OPERATOR' : 'OPERATOR') as 'ADMIN' | 'MANAGER' | 'OPERATOR',
                status: (u.status === 'ACTIVE' ? 'active' : u.status === 'INACTIVE' ? 'inactive' : u.status === 'SUSPENDED' ? 'suspended' : 'active') as 'active' | 'inactive' | 'suspended',
                department: u.organizationId ?? u.orgId ?? '-',
                lastLogin: u.lastLoginAt ? new Date(u.lastLoginAt).toISOString() : '',
                createdAt: u.createdAt ? new Date(u.createdAt).toISOString() : ''
            }));

            const mappedDepartments: Department[] = (Array.isArray(orgsList) ? orgsList : []).map((o: { id?: string; name?: string; formacionHabilitada?: boolean }) => ({
                id: o.id ?? '',
                name: o.name ?? '',
                code: o.id ?? o.name ?? '',
                manager: '-',
                vehicleCount: 0,
                userCount: 0,
                status: 'active' as const,
                formacionHabilitada: o.formacionHabilitada ?? false
            }));

            const mappedVehicles: Vehicle[] = (Array.isArray(vehiclesList) ? vehiclesList : []).map((v: { id?: string; name?: string; licensePlate?: string; model?: string; status?: string; type?: string; parkId?: string; createdAt?: string }) => ({
                id: v.id ?? '',
                name: v.name ?? '',
                plate: v.licensePlate ?? '',
                type: (v.type ?? 'MANTENIMIENTO') as 'BOMBA' | 'ESCALERA' | 'URGENCIA' | 'MANTENIMIENTO',
                status: (v.status === 'ACTIVE' ? 'AVAILABLE' : v.status === 'MAINTENANCE' ? 'MAINTENANCE' : 'OFFLINE') as 'AVAILABLE' | 'ON_EMERGENCY' | 'MAINTENANCE' | 'OFFLINE',
                department: v.parkId ?? '-',
                lastMaintenance: v.createdAt ?? new Date().toISOString(),
                createdAt: v.createdAt ?? new Date().toISOString(),
                licensePlate: v.licensePlate
            }));

            setUsers(mappedUsers);
            setDepartments(mappedDepartments);
            setVehicles(mappedVehicles);
            setMissionControl(missionControlData);
            setAuditLogs(auditLogsData.logs || []);

            if (stats) {
                setSystemStats({
                    totalUsers: stats.totalUsers ?? mappedUsers.length,
                    activeUsers: stats.activeSessions ?? mappedUsers.length,
                    totalVehicles: 0,
                    availableVehicles: 0,
                    emergencyVehicles: 0,
                    maintenanceVehicles: 0,
                    totalDepartments: stats.totalOrganizations ?? mappedDepartments.length,
                    systemHealth: 'good',
                    lastBackup: '',
                    storageUsed: 0,
                    storageTotal: 100
                });
            } else {
                setSystemStats({
                    totalUsers: mappedUsers.length,
                    activeUsers: mappedUsers.length,
                    totalVehicles: 0,
                    availableVehicles: 0,
                    emergencyVehicles: 0,
                    maintenanceVehicles: 0,
                    totalDepartments: mappedDepartments.length,
                    systemHealth: 'good',
                    lastBackup: '',
                    storageUsed: 0,
                    storageTotal: 100
                });
            }
        } catch (err) {
            logger.error('Error cargando datos de administración:', err);
            setError('Error al cargar los datos');
        } finally {
            setLoading(false);
        }
    };

    // Filtrar usuarios
    const filteredUsers = useMemo(() => {
        let filtered = users;

        if (searchTerm) {
            filtered = filtered.filter(user =>
                user.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
                user.email.toLowerCase().includes(searchTerm.toLowerCase()) ||
                user.department.toLowerCase().includes(searchTerm.toLowerCase())
            );
        }

        if (statusFilter !== 'ALL') {
            filtered = filtered.filter(user => user.status === statusFilter);
        }

        if (roleFilter !== 'ALL') {
            filtered = filtered.filter(user => user.role === roleFilter);
        }

        return filtered;
    }, [users, searchTerm, statusFilter, roleFilter]);

    const handleTabChange = (event: React.SyntheticEvent, newValue: number) => {
        setActiveTab(newValue);
    };

    const handleCreateUser = () => {
        setEditingItem(null);
        setShowUserDialog(true);
    };

    const handleEditUser = (user: User) => {
        setEditingItem(user);
        setShowUserDialog(true);
    };

    const handleDeleteUser = async (userId: string) => {
        try {
            await AdminAPI.deleteUser(userId);
            setUsers(prev => prev.filter(u => u.id !== userId));
            setSuccess('Usuario eliminado correctamente');
        } catch (err) {
            logger.error('Error eliminando usuario:', err);
            setError('Error al eliminar el usuario');
        }
    };

    const handleCreateVehicle = () => {
        setEditingItem(null);
        setShowVehicleDialog(true);
    };

    const handleEditVehicle = (vehicle: Vehicle) => {
        setEditingItem(vehicle);
        setShowVehicleDialog(true);
    };

    const handleDeleteVehicle = async (vehicleId: string) => {
        try {
            await AdminAPI.deleteVehicle(vehicleId);
            setVehicles(prev => prev.filter(v => v.id !== vehicleId));
            setSuccess('Vehículo eliminado correctamente');
        } catch (error) {
            logger.error('Error eliminando vehículo:', error);
            setError('Error al eliminar el vehículo');
        }
    };

    const handleFormacionToggle = async (deptId: string, formacionHabilitada: boolean) => {
        try {
            await AdminAPI.updateOrganization(deptId, { formacionHabilitada });
            setDepartments(prev =>
                prev.map(d => (d.id === deptId ? { ...d, formacionHabilitada } : d))
            );
            setSuccess(formacionHabilitada ? 'Formación habilitada' : 'Formación deshabilitada');
        } catch (err) {
            logger.error('Error actualizando formación:', err);
            setError('Error al actualizar formación');
        }
    };

    const handleRefreshData = async () => {
        setLoading(true);
        try {
            const missionControlData = await AdminAPI.getMissionControlStatus();
            setMissionControl(missionControlData);
            setSuccess('Datos actualizados correctamente');
        } catch (error) {
            logger.error('Error actualizando datos:', error);
            setError('Error al actualizar datos');
        } finally {
            setLoading(false);
        }
    };

    const handleBackupDatabase = async () => {
        try {
            const result = await AdminAPI.backupDatabase();
            setSuccess(result.message || 'Backup iniciado correctamente');
        } catch (error) {
            logger.error('Error iniciando backup:', error);
            setError('Error al iniciar backup');
        }
    };

    const handleRestoreDatabase = () => {
        setError('Funcionalidad de restauración no implementada aún');
    };

    const getStatusColor = (status: string) => {
        switch (status) {
            case 'active':
            case 'AVAILABLE':
                return 'success';
            case 'ON_EMERGENCY':
                return 'error';
            case 'MAINTENANCE':
                return 'warning';
            case 'inactive':
            case 'OFFLINE':
                return 'default';
            default:
                return 'default';
        }
    };

    const getStatusText = (status: string) => {
        switch (status) {
            case 'active': return 'Activo';
            case 'inactive': return 'Inactivo';
            case 'suspended': return 'Suspendido';
            case 'AVAILABLE': return 'Disponible';
            case 'ON_EMERGENCY': return 'En Emergencia';
            case 'MAINTENANCE': return 'Mantenimiento';
            case 'OFFLINE': return 'Offline';
            default: return status;
        }
    };

    const getRoleText = (role: string) => {
        switch (role) {
            case 'ADMIN': return 'Administrador';
            case 'MANAGER': return 'Gestor';
            case 'OPERATOR': return 'Operador';
            default: return role;
        }
    };

    const getSystemHealthColor = (health: string) => {
        switch (health) {
            case 'excellent':
            case 'healthy': return 'success';
            case 'good': return 'info';
            case 'warning':
            case 'degraded': return 'warning';
            case 'critical':
            case 'unhealthy': return 'error';
            default: return 'default';
        }
    };

    const formatDate = (dateString: string): string => {
        return new Date(dateString).toLocaleString('es-ES', {
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
            hour: '2-digit',
            minute: '2-digit'
        });
    };

    if (loading) {
        return (
            <Box display="flex" justifyContent="center" alignItems="center" minHeight="400px">
                <CircularProgress />
            </Box>
        );
    }

    return (
        <Container maxWidth="xl" sx={{ py: 4 }}>
            {/* Header */}
            <Box sx={{ mb: 4 }}>
                <Typography variant="h4" component="h1" gutterBottom sx={{ display: 'flex', alignItems: 'center' }}>
                    <SettingsIcon sx={{ mr: 2, fontSize: 40 }} />
                    Administración del Sistema - Bomberos Madrid
                </Typography>
                <Typography variant="h6" color="text.secondary">
                    Gestión completa de usuarios, vehículos, departamentos y configuración del sistema
                </Typography>
            </Box>

            {/* Estadísticas del sistema */}
            {systemStats && (
                <Grid container spacing={3} sx={{ mb: 4 }}>
                    <Grid item xs={12} sm={6} md={3}>
                        <Card>
                            <CardContent>
                                <Stack direction="row" alignItems="center" spacing={2}>
                                    <Avatar sx={{ bgcolor: 'primary.main' }}>
                                        <PersonIcon />
                                    </Avatar>
                                    <Box>
                                        <Typography color="textSecondary" gutterBottom>
                                            Usuarios Activos
                                        </Typography>
                                        <Typography variant="h5">
                                            {systemStats.activeUsers}/{systemStats.totalUsers}
                                        </Typography>
                                    </Box>
                                </Stack>
                            </CardContent>
                        </Card>
                    </Grid>
                    <Grid item xs={12} sm={6} md={3}>
                        <Card>
                            <CardContent>
                                <Stack direction="row" alignItems="center" spacing={2}>
                                    <Avatar sx={{ bgcolor: 'success.main' }}>
                                        <VehicleIcon />
                                    </Avatar>
                                    <Box>
                                        <Typography color="textSecondary" gutterBottom>
                                            Vehículos Disponibles
                                        </Typography>
                                        <Typography variant="h5">
                                            {systemStats.availableVehicles}/{systemStats.totalVehicles}
                                        </Typography>
                                    </Box>
                                </Stack>
                            </CardContent>
                        </Card>
                    </Grid>
                    <Grid item xs={12} sm={6} md={3}>
                        <Card>
                            <CardContent>
                                <Stack direction="row" alignItems="center" spacing={2}>
                                    <Avatar sx={{ bgcolor: 'warning.main' }}>
                                        <EmergencyIcon />
                                    </Avatar>
                                    <Box>
                                        <Typography color="textSecondary" gutterBottom>
                                            En Emergencia
                                        </Typography>
                                        <Typography variant="h5">
                                            {systemStats.emergencyVehicles}
                                        </Typography>
                                    </Box>
                                </Stack>
                            </CardContent>
                        </Card>
                    </Grid>
                    <Grid item xs={12} sm={6} md={3}>
                        <Card>
                            <CardContent>
                                <Stack direction="row" alignItems="center" spacing={2}>
                                    <Avatar sx={{ bgcolor: getSystemHealthColor(systemStats.systemHealth) + '.main' }}>
                                        <CheckIcon />
                                    </Avatar>
                                    <Box>
                                        <Typography color="textSecondary" gutterBottom>
                                            Estado del Sistema
                                        </Typography>
                                        <Typography variant="h6" color={`${getSystemHealthColor(systemStats.systemHealth)}.main`}>
                                            {systemStats.systemHealth.toUpperCase()}
                                        </Typography>
                                    </Box>
                                </Stack>
                            </CardContent>
                        </Card>
                    </Grid>
                </Grid>
            )}

            <Paper elevation={2}>
                <Box sx={{ borderBottom: 1, borderColor: 'divider' }}>
                    <Tabs value={activeTab} onChange={handleTabChange} aria-label="admin tabs">
                        <Tab
                            icon={<AnalyticsIcon />}
                            label="Dashboard"
                            iconPosition="start"
                        />
                        <Tab
                            icon={<PersonIcon />}
                            label="Usuarios"
                            iconPosition="start"
                        />
                        <Tab
                            icon={<CompanyIcon />}
                            label="Organizaciones"
                            iconPosition="start"
                        />
                        <Tab
                            icon={<VehicleIcon />}
                            label="Vehículos"
                            iconPosition="start"
                        />
                        <Tab
                            icon={<RouterIcon />}
                            label="Dispositivos"
                            iconPosition="start"
                        />
                        <Tab
                            icon={<UploadIcon />}
                            label="Ingesta"
                            iconPosition="start"
                        />
                        <Tab
                            icon={<AnalyticsIcon />}
                            label="Pipeline"
                            iconPosition="start"
                        />
                        <Tab
                            icon={<MapIcon />}
                            label="Geocercas"
                            iconPosition="start"
                        />
                        <Tab
                            icon={<NotificationsIcon />}
                            label="Alertas"
                            iconPosition="start"
                        />
                        <Tab
                            icon={<SchoolIcon />}
                            label="Training"
                            iconPosition="start"
                        />
                        <Tab
                            icon={<EmailIcon />}
                            label="Reportes"
                            iconPosition="start"
                        />
                        <Tab
                            icon={<SettingsIcon />}
                            label="Observabilidad"
                            iconPosition="start"
                        />
                    </Tabs>
                </Box>

                {/* Pestaña: Dashboard (Sistema) */}
                <TabPanel value={activeTab} index={0}>
                    <Typography variant="h6" gutterBottom>
                        Dashboard del Sistema
                    </Typography>

                    <Grid container spacing={3}>
                        <Grid item xs={12} md={6}>
                            <Card>
                                <CardContent>
                                    <Typography variant="h6" gutterBottom>
                                        Estado del Sistema
                                    </Typography>
                                    <Stack spacing={2}>
                                        <Box>
                                            <Typography variant="body2" gutterBottom>
                                                Salud del Sistema
                                            </Typography>
                                            <Chip
                                                label={missionControl?.system.status.toUpperCase() || 'N/A'}
                                                color={getSystemHealthColor(missionControl?.system.status || 'healthy')}
                                            />
                                        </Box>
                                        <Box>
                                            <Typography variant="body2" gutterBottom>
                                                Modo Mantenimiento
                                            </Typography>
                                            <Typography variant="body2" color="text.secondary">
                                                {missionControl?.system.maintenanceMode ? 'Activo' : 'Inactivo'}
                                            </Typography>
                                        </Box>
                                        <Box>
                                            <Typography variant="body2" gutterBottom>
                                                Base de Datos
                                            </Typography>
                                            <Typography variant="body2" color="text.secondary">
                                                {missionControl?.system.database.sizePretty || 'N/A'}
                                            </Typography>
                                            <Typography variant="caption" color="text.secondary">
                                                {missionControl?.system.database.tables || 0} tablas
                                            </Typography>
                                        </Box>
                                        <Box>
                                            <Typography variant="body2" gutterBottom>
                                                Redis
                                            </Typography>
                                            <Chip
                                                label={missionControl?.system.redis.status || 'unknown'}
                                                color={missionControl?.system.redis.status === 'healthy' ? 'success' : 'error'}
                                                size="small"
                                            />
                                        </Box>
                                    </Stack>
                                </CardContent>
                            </Card>
                        </Grid>

                        <Grid item xs={12} md={6}>
                            <Card>
                                <CardContent>
                                    <Typography variant="h6" gutterBottom>
                                        Acciones Rápidas
                                    </Typography>
                                    <Stack spacing={2}>
                                        <Button
                                            variant="outlined"
                                            startIcon={<RefreshIcon />}
                                            fullWidth
                                            onClick={handleRefreshData}
                                            disabled={loading}
                                        >
                                            Actualizar Datos
                                        </Button>
                                        <Button
                                            variant="outlined"
                                            startIcon={<DownloadIcon />}
                                            fullWidth
                                            onClick={handleBackupDatabase}
                                            disabled={loading}
                                        >
                                            Descargar Respaldo
                                        </Button>
                                    </Stack>
                                </CardContent>
                            </Card>
                        </Grid>

                        <Grid item xs={12}>
                            <Card>
                                <CardContent>
                                    <Typography variant="h6" gutterBottom>
                                        Audit Logs Recientes
                                    </Typography>
                                    <TableContainer>
                                        <Table size="small">
                                            <TableHead>
                                                <TableRow>
                                                    <TableCell>Fecha</TableCell>
                                                    <TableCell>Usuario</TableCell>
                                                    <TableCell>Acción</TableCell>
                                                    <TableCell>Detalles</TableCell>
                                                </TableRow>
                                            </TableHead>
                                            <TableBody>
                                                {auditLogs.length === 0 ? (
                                                    <TableRow>
                                                        <TableCell colSpan={4} align="center">
                                                            <Typography color="text.secondary">No hay audit logs</Typography>
                                                        </TableCell>
                                                    </TableRow>
                                                ) : (
                                                    auditLogs.slice(0, 10).map((log: any, index: number) => (
                                                        <TableRow key={index}>
                                                            <TableCell>{formatDate(log.timestamp || log.createdAt)}</TableCell>
                                                            <TableCell>{log.userId || log.user?.email || '-'}</TableCell>
                                                            <TableCell>
                                                                <Chip label={log.action} size="small" />
                                                            </TableCell>
                                                            <TableCell>
                                                                <Typography variant="caption" noWrap>
                                                                    {JSON.stringify(log.details || log.metadata || {}).substring(0, 50)}...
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
                    </Grid>
                </TabPanel>

                {/* Pestaña: Usuarios */}
                <TabPanel value={activeTab} index={1}>
                    <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 3 }}>
                        <Typography variant="h6">
                            Gestión de Usuarios
                        </Typography>
                        <Stack direction="row" spacing={2}>
                            <TextField
                                size="small"
                                placeholder="Buscar usuarios..."
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                                InputProps={{
                                    startAdornment: <SearchIcon sx={{ mr: 1, color: 'text.secondary' }} />
                                }}
                                sx={{ minWidth: 200 }}
                            />
                            <FormControl size="small" sx={{ minWidth: 120 }}>
                                <InputLabel>Estado</InputLabel>
                                <Select
                                    value={statusFilter}
                                    label="Estado"
                                    onChange={(e) => setStatusFilter(e.target.value)}
                                >
                                    <MenuItem value="all">Todos</MenuItem>
                                    <MenuItem value="active">Activo</MenuItem>
                                    <MenuItem value="inactive">Inactivo</MenuItem>
                                    <MenuItem value="suspended">Suspendido</MenuItem>
                                </Select>
                            </FormControl>
                            <Button
                                variant="contained"
                                startIcon={<AddIcon />}
                                onClick={handleCreateUser}
                            >
                                Nuevo Usuario
                            </Button>
                        </Stack>
                    </Stack>

                    <TableContainer component={Paper}>
                        <Table>
                            <TableHead>
                                <TableRow>
                                    <TableCell>Usuario</TableCell>
                                    <TableCell>Email</TableCell>
                                    <TableCell>Rol</TableCell>
                                    <TableCell>Departamento</TableCell>
                                    <TableCell>Estado</TableCell>
                                    <TableCell>Último Acceso</TableCell>
                                    <TableCell>Acciones</TableCell>
                                </TableRow>
                            </TableHead>
                            <TableBody>
                                {filteredUsers.map((user) => (
                                    <TableRow key={user.id}>
                                        <TableCell>
                                            <Stack direction="row" alignItems="center" spacing={2}>
                                                <Avatar sx={{ bgcolor: 'primary.main' }}>
                                                    {user.name.charAt(0)}
                                                </Avatar>
                                                <Typography>{user.name}</Typography>
                                            </Stack>
                                        </TableCell>
                                        <TableCell>{user.email}</TableCell>
                                        <TableCell>
                                            <Chip
                                                label={user.role}
                                                color={user.role === 'ADMIN' ? 'error' : user.role === 'MANAGER' ? 'warning' : 'info'}
                                                size="small"
                                            />
                                        </TableCell>
                                        <TableCell>{user.department}</TableCell>
                                        <TableCell>
                                            <Chip
                                                label={user.status}
                                                color={getStatusColor(user.status)}
                                                size="small"
                                            />
                                        </TableCell>
                                        <TableCell>{formatDate(user.lastLogin)}</TableCell>
                                        <TableCell>
                                            <Stack direction="row" spacing={1}>
                                                <IconButton size="small" onClick={() => handleEditUser(user)}>
                                                    <EditIcon fontSize="small" />
                                                </IconButton>
                                                <IconButton size="small" onClick={() => handleDeleteUser(user.id)} color="error">
                                                    <DeleteIcon fontSize="small" />
                                                </IconButton>
                                            </Stack>
                                        </TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    </TableContainer>
                </TabPanel>

                {/* Pestaña: Organizaciones */}
                <TabPanel value={activeTab} index={2}>
                    <OrganizationsTab />
                </TabPanel>

                {/* Pestaña: Vehículos */}
                <TabPanel value={activeTab} index={3}>
                    <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 3 }}>
                        <Typography variant="h6">
                            Gestión de Vehículos
                        </Typography>
                        <Button
                            variant="contained"
                            startIcon={<AddIcon />}
                            onClick={handleCreateVehicle}
                        >
                            Nuevo Vehículo
                        </Button>
                    </Stack>

                    <TableContainer component={Paper}>
                        <Table>
                            <TableHead>
                                <TableRow>
                                    <TableCell>Vehículo</TableCell>
                                    <TableCell>Placa</TableCell>
                                    <TableCell>Tipo</TableCell>
                                    <TableCell>Estado</TableCell>
                                    <TableCell>Departamento</TableCell>
                                    <TableCell>Último Mantenimiento</TableCell>
                                    <TableCell>Acciones</TableCell>
                                </TableRow>
                            </TableHead>
                            <TableBody>
                                {vehicles.map((vehicle) => (
                                    <TableRow key={vehicle.id}>
                                        <TableCell>{vehicle.name}</TableCell>
                                        <TableCell>{vehicle.plate}</TableCell>
                                        <TableCell>
                                            <Chip label={vehicle.type} size="small" />
                                        </TableCell>
                                        <TableCell>
                                            <Chip
                                                label={vehicle.status}
                                                color={getStatusColor(vehicle.status)}
                                                size="small"
                                            />
                                        </TableCell>
                                        <TableCell>{vehicle.department}</TableCell>
                                        <TableCell>{formatDate(vehicle.lastMaintenance)}</TableCell>
                                        <TableCell>
                                            <Stack direction="row" spacing={1}>
                                                <IconButton size="small" onClick={() => handleEditVehicle(vehicle)}>
                                                    <EditIcon fontSize="small" />
                                                </IconButton>
                                                <IconButton size="small" onClick={() => handleDeleteVehicle(vehicle.id)} color="error">
                                                    <DeleteIcon fontSize="small" />
                                                </IconButton>
                                            </Stack>
                                        </TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    </TableContainer>
                </TabPanel>

                {/* Pestaña: Dispositivos */}
                <TabPanel value={activeTab} index={4}>
                    <DeviceManagement />
                </TabPanel>

                {/* Pestaña: Ingesta */}
                <TabPanel value={activeTab} index={5}>
                    <IngestionTab />
                </TabPanel>

                {/* Pestaña: Pipeline */}
                <TabPanel value={activeTab} index={6}>
                    <PipelineTab />
                </TabPanel>

                {/* Pestaña: Geocercas */}
                <TabPanel value={activeTab} index={7}>
                    <GeofencesManagement />
                </TabPanel>

                {/* Pestaña: Alertas */}
                <TabPanel value={activeTab} index={8}>
                    <AlertRulesTab />
                </TabPanel>

                {/* Pestaña: Training */}
                <TabPanel value={activeTab} index={9}>
                    <TrainingTab />
                </TabPanel>

                {/* Pestaña: Reportes */}
                <TabPanel value={activeTab} index={10}>
                    <AutomatedReportsManagement />
                </TabPanel>

                {/* Pestaña: Observabilidad */}
                <TabPanel value={activeTab} index={11}>
                    <ObservabilityTab />
                </TabPanel>

            </Paper>
            {/* Snackbars para notificaciones */}
            <Snackbar
                open={!!error}
                autoHideDuration={6000}
                onClose={() => setError(null)}
            >
                <Alert severity="error" onClose={() => setError(null)}>
                    {error}
                </Alert>
            </Snackbar>

            <Snackbar
                open={!!success}
                autoHideDuration={3000}
                onClose={() => setSuccess(null)}
            >
                <Alert severity="success" onClose={() => setSuccess(null)}>
                    {success}
                </Alert>
            </Snackbar>
        </Container>
    );
};

export default UnifiedAdmin;
