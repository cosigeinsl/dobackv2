import AddIcon from '@mui/icons-material/Add';
import AnalyticsIcon from '@mui/icons-material/Analytics';
import CompanyIcon from '@mui/icons-material/Business';
import CheckIcon from '@mui/icons-material/CheckCircle';
import DownloadIcon from '@mui/icons-material/CloudDownload';
import UploadIcon from '@mui/icons-material/CloudUpload';
import DeleteIcon from '@mui/icons-material/Delete';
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
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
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
import AutomatedReportsManagement from '../components/admin/AutomatedReportsManagement';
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
    // v15 T9-03: 'unknown' agregado para cuando no hay data real de stats del sistema.
    systemHealth: 'excellent' | 'good' | 'warning' | 'critical' | 'unknown';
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
    const [activeTab, setActiveTab] = useState(0);

    // Estados principales
    const [users, setUsers] = useState<User[]>([]);
    const [vehicles, setVehicles] = useState<Vehicle[]>([]);
    const [departments, setDepartments] = useState<Department[]>([]);
    const [systemStats, setSystemStats] = useState<SystemStats | null>(null);

    // Estados de carga y errores
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [success, setSuccess] = useState<string | null>(null);

    // Estados para formularios
    const [showUserDialog, setShowUserDialog] = useState(false);
    const [showVehicleDialog, setShowVehicleDialog] = useState(false);
    const [editingItem, setEditingItem] = useState<any>(null);
    const [formData, setFormData] = useState<Record<string, string>>({});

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
            const [usersList, orgsList, stats, vehiclesList] = await Promise.all([
                AdminAPI.getUsers().catch(() => []),
                AdminAPI.getOrganizations().catch(() => []),
                AdminAPI.getAdminStats().catch(() => null),
                AdminAPI.getVehicles().catch(() => [])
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

            const mappedVehicles: Vehicle[] = (Array.isArray(vehiclesList) ? vehiclesList : []).map((v: { id?: string; name?: string; licensePlate?: string; model?: string; status?: string; type?: string; parkId?: string }) => ({
                id: v.id ?? '',
                name: v.name ?? '',
                plate: v.licensePlate ?? '',
                type: v.model ?? v.type ?? 'unknown',
                status: (v.status === 'ACTIVE' ? 'active' : v.status === 'MAINTENANCE' ? 'maintenance' : 'inactive') as 'active' | 'inactive' | 'maintenance',
                department: v.parkId ?? '-',
                lastLocation: '',
                lastUpdate: ''
            }));

            setUsers(mappedUsers);
            setDepartments(mappedDepartments);
            setVehicles(mappedVehicles);

            if (stats) {
                setSystemStats({
                    totalUsers: stats.totalUsers ?? mappedUsers.length,
                    activeUsers: stats.activeSessions ?? mappedUsers.length,
                    totalVehicles: 0,
                    availableVehicles: 0,
                    emergencyVehicles: 0,
                    maintenanceVehicles: 0,
                    totalDepartments: stats.totalOrganizations ?? mappedDepartments.length,
                    // v15 T9-03: antes era 'good' hardcoded aunque getAdminStats devolviera zeros.
                    // Ahora 'unknown' hasta que el backend exponga /api/admin/stats real.
                    systemHealth: 'unknown',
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
                    // v15 T9-03: antes era 'good' hardcoded aunque getAdminStats devolviera zeros.
                    // Ahora 'unknown' hasta que el backend exponga /api/admin/stats real.
                    systemHealth: 'unknown',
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
        setFormData({ name: '', email: '', role: 'OPERATOR', password: '' });
        setShowUserDialog(true);
    };

    const handleEditUser = (user: User) => {
        setEditingItem(user);
        setFormData({ name: user.name, email: user.email, role: user.role });
        setShowUserDialog(true);
    };

    const handleSaveUser = async () => {
        try {
            if (editingItem) {
                await AdminAPI.updateUser(editingItem.id, formData);
                setSuccess('Usuario actualizado correctamente');
            } else {
                await AdminAPI.createUser(formData);
                setSuccess('Usuario creado correctamente');
            }
            setShowUserDialog(false);
            loadData();
        } catch (err) {
            logger.error('Error guardando usuario:', err);
            setError('Error al guardar el usuario');
        }
    };

    const handleDeleteUser = async (userId: string) => {
        // T11-06: confirmación obligatoria antes de eliminar
        if (!window.confirm('¿Seguro que querés eliminar este usuario? Esta acción no se puede deshacer.')) {
            return;
        }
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
        setFormData({ name: '', type: 'BOMBA', licensePlate: '' });
        setShowVehicleDialog(true);
    };

    const handleEditVehicle = (vehicle: Vehicle) => {
        setEditingItem(vehicle);
        setFormData({ name: vehicle.name, type: vehicle.type, licensePlate: vehicle.licensePlate || '' });
        setShowVehicleDialog(true);
    };

    const handleSaveVehicle = async () => {
        try {
            if (editingItem) {
                // v15 T9-01: antes llamaba a updateUser con los datos del vehículo,
                // escribiendo silenciosamente en la tabla User. Ahora usa updateVehicle real.
                await AdminAPI.updateVehicle(editingItem.id, formData);
                setSuccess('Vehículo actualizado');
            } else {
                setError('Creación de vehículos disponible desde Gestión de Flota');
            }
            setShowVehicleDialog(false);
            loadData();
        } catch (err) {
            logger.error('Error guardando vehículo:', err);
            setError('Error al guardar el vehículo');
        }
    };

    const handleDeleteVehicle = async (vehicleId: string) => {
        // T11-06: confirmación obligatoria antes de eliminar
        if (!window.confirm('¿Seguro que querés eliminar este vehículo? Esta acción no se puede deshacer.')) {
            return;
        }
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
            case 'excellent': return 'success';
            case 'good': return 'info';
            case 'warning': return 'warning';
            case 'critical': return 'error';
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
                            icon={<PersonIcon />}
                            label="Usuarios"
                            iconPosition="start"
                        />
                        <Tab
                            icon={<VehicleIcon />}
                            label="Vehículos"
                            iconPosition="start"
                        />
                        <Tab
                            icon={<CompanyIcon />}
                            label="Departamentos"
                            iconPosition="start"
                        />
                        <Tab
                            icon={<AnalyticsIcon />}
                            label="Sistema"
                            iconPosition="start"
                        />
                        <Tab
                            icon={<EmailIcon />}
                            label="Reportes Automatizados"
                            iconPosition="start"
                        />
                    </Tabs>
                </Box>

                {/* Pestaña: Usuarios */}
                <TabPanel value={activeTab} index={0}>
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
                                    <MenuItem value="ALL">Todos</MenuItem>
                                    <MenuItem value="active">Activos</MenuItem>
                                    <MenuItem value="inactive">Inactivos</MenuItem>
                                    <MenuItem value="suspended">Suspendidos</MenuItem>
                                </Select>
                            </FormControl>
                            <FormControl size="small" sx={{ minWidth: 120 }}>
                                <InputLabel>Rol</InputLabel>
                                <Select
                                    value={roleFilter}
                                    label="Rol"
                                    onChange={(e) => setRoleFilter(e.target.value)}
                                >
                                    <MenuItem value="ALL">Todos</MenuItem>
                                    <MenuItem value="ADMIN">Administrador</MenuItem>
                                    <MenuItem value="MANAGER">Gestor</MenuItem>
                                    <MenuItem value="OPERATOR">Operador</MenuItem>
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

                    <TableContainer>
                        <Table>
                            <TableHead>
                                <TableRow>
                                    <TableCell>Usuario</TableCell>
                                    <TableCell>Email</TableCell>
                                    <TableCell>Rol</TableCell>
                                    <TableCell>Departamento</TableCell>
                                    <TableCell>Estado</TableCell>
                                    <TableCell>Último Acceso</TableCell>
                                    <TableCell align="center">Acciones</TableCell>
                                </TableRow>
                            </TableHead>
                            <TableBody>
                                {filteredUsers.map((user) => (
                                    <TableRow key={user.id} hover>
                                        <TableCell>
                                            <Stack direction="row" alignItems="center" spacing={2}>
                                                <Avatar sx={{ width: 32, height: 32 }}>
                                                    {user.name.charAt(0)}
                                                </Avatar>
                                                <Typography variant="body2" fontWeight="medium">
                                                    {user.name}
                                                </Typography>
                                            </Stack>
                                        </TableCell>
                                        <TableCell>{user.email}</TableCell>
                                        <TableCell>
                                            <Chip
                                                label={getRoleText(user.role)}
                                                size="small"
                                                color={user.role === 'ADMIN' ? 'error' : user.role === 'MANAGER' ? 'warning' : 'default'}
                                            />
                                        </TableCell>
                                        <TableCell>{user.department}</TableCell>
                                        <TableCell>
                                            <Chip
                                                label={getStatusText(user.status)}
                                                size="small"
                                                color={getStatusColor(user.status)}
                                            />
                                        </TableCell>
                                        <TableCell>{formatDate(user.lastLogin)}</TableCell>
                                        <TableCell align="center">
                                            <Stack direction="row" spacing={1} justifyContent="center">
                                                <Tooltip title="Editar">
                                                    <IconButton
                                                        size="small"
                                                        color="primary"
                                                        onClick={() => handleEditUser(user)}
                                                    >
                                                        <EditIcon />
                                                    </IconButton>
                                                </Tooltip>
                                                <Tooltip title="Eliminar">
                                                    <IconButton
                                                        size="small"
                                                        color="error"
                                                        onClick={() => handleDeleteUser(user.id)}
                                                    >
                                                        <DeleteIcon />
                                                    </IconButton>
                                                </Tooltip>
                                            </Stack>
                                        </TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    </TableContainer>

                    <TablePagination
                        rowsPerPageOptions={[5, 10, 25]}
                        component="div"
                        count={filteredUsers.length}
                        rowsPerPage={rowsPerPage}
                        page={page}
                        onPageChange={(_, newPage) => setPage(newPage)}
                        onRowsPerPageChange={(e) => setRowsPerPage(parseInt(e.target.value, 10))}
                        labelRowsPerPage="Filas por página:"
                    />
                </TabPanel>

                {/* Pestaña: Vehículos */}
                <TabPanel value={activeTab} index={1}>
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

                    <TableContainer>
                        <Table>
                            <TableHead>
                                <TableRow>
                                    <TableCell>Vehículo</TableCell>
                                    <TableCell>Tipo</TableCell>
                                    <TableCell>Matrícula</TableCell>
                                    <TableCell>Departamento</TableCell>
                                    <TableCell>Estado</TableCell>
                                    <TableCell>Último Mantenimiento</TableCell>
                                    <TableCell align="center">Acciones</TableCell>
                                </TableRow>
                            </TableHead>
                            <TableBody>
                                {vehicles.map((vehicle) => (
                                    <TableRow key={vehicle.id} hover>
                                        <TableCell>
                                            <Typography variant="body2" fontWeight="medium">
                                                {vehicle.name}
                                            </Typography>
                                        </TableCell>
                                        <TableCell>
                                            <Chip
                                                label={vehicle.type}
                                                size="small"
                                                color="primary"
                                            />
                                        </TableCell>
                                        <TableCell>{vehicle.licensePlate || 'N/A'}</TableCell>
                                        <TableCell>{vehicle.department}</TableCell>
                                        <TableCell>
                                            <Chip
                                                label={getStatusText(vehicle.status)}
                                                size="small"
                                                color={getStatusColor(vehicle.status)}
                                            />
                                        </TableCell>
                                        <TableCell>{formatDate(vehicle.lastMaintenance)}</TableCell>
                                        <TableCell align="center">
                                            <Stack direction="row" spacing={1} justifyContent="center">
                                                <Tooltip title="Editar">
                                                    <IconButton
                                                        size="small"
                                                        color="primary"
                                                        onClick={() => handleEditVehicle(vehicle)}
                                                    >
                                                        <EditIcon />
                                                    </IconButton>
                                                </Tooltip>
                                                <Tooltip title="Eliminar">
                                                    <IconButton
                                                        size="small"
                                                        color="error"
                                                        onClick={() => handleDeleteVehicle(vehicle.id)}
                                                    >
                                                        <DeleteIcon />
                                                    </IconButton>
                                                </Tooltip>
                                            </Stack>
                                        </TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    </TableContainer>
                </TabPanel>

                {/* Pestaña: Departamentos */}
                <TabPanel value={activeTab} index={2}>
                    <Typography variant="h6" gutterBottom>
                        Gestión de Departamentos
                    </Typography>

                    <Grid container spacing={3}>
                        {departments.map((dept) => (
                            <Grid item xs={12} md={4} key={dept.id}>
                                <Card>
                                    <CardContent>
                                        <Stack direction="row" alignItems="center" spacing={2} sx={{ mb: 2 }}>
                                            <Avatar sx={{ bgcolor: 'primary.main' }}>
                                                <CompanyIcon />
                                            </Avatar>
                                            <Box>
                                                <Typography variant="h6">
                                                    {dept.name}
                                                </Typography>
                                                <Typography variant="body2" color="text.secondary">
                                                    Código: {dept.code}
                                                </Typography>
                                            </Box>
                                        </Stack>

                                        <Stack spacing={1} sx={{ mb: 2 }}>
                                            <Typography variant="body2">
                                                <strong>Responsable:</strong> {dept.manager}
                                            </Typography>
                                            <Typography variant="body2">
                                                <strong>Vehículos:</strong> {dept.vehicleCount}
                                            </Typography>
                                            <Typography variant="body2">
                                                <strong>Usuarios:</strong> {dept.userCount}
                                            </Typography>
                                        </Stack>

                                        <Stack direction="row" spacing={1} sx={{ mb: 2 }}>
                                            <Chip
                                                label={dept.status === 'active' ? 'Activo' : 'Inactivo'}
                                                size="small"
                                                color={dept.status === 'active' ? 'success' : 'default'}
                                            />
                                        </Stack>

                                        <FormControlLabel
                                            control={
                                                <Switch
                                                    checked={dept.formacionHabilitada ?? false}
                                                    onChange={(_, checked) =>
                                                        handleFormacionToggle(dept.id, checked)
                                                    }
                                                    color="primary"
                                                />
                                            }
                                            label="Formación habilitada"
                                        />
                                    </CardContent>
                                </Card>
                            </Grid>
                        ))}
                    </Grid>
                </TabPanel>

                {/* Pestaña: Sistema */}
                <TabPanel value={activeTab} index={3}>
                    <Typography variant="h6" gutterBottom>
                        Información del Sistema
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
                                                label={systemStats?.systemHealth.toUpperCase() || 'N/A'}
                                                color={getSystemHealthColor(systemStats?.systemHealth || 'good')}
                                            />
                                        </Box>
                                        <Box>
                                            <Typography variant="body2" gutterBottom>
                                                Último Respaldo
                                            </Typography>
                                            <Typography variant="body2" color="text.secondary">
                                                {systemStats ? formatDate(systemStats.lastBackup) : 'N/A'}
                                            </Typography>
                                        </Box>
                                        <Box>
                                            <Typography variant="body2" gutterBottom>
                                                Almacenamiento Usado
                                            </Typography>
                                            <LinearProgress
                                                variant="determinate"
                                                value={systemStats?.storageUsed || 0}
                                                sx={{ mb: 1 }}
                                            />
                                            <Typography variant="caption" color="text.secondary">
                                                {systemStats?.storageUsed || 0}% de {systemStats?.storageTotal || 100}GB
                                            </Typography>
                                        </Box>
                                    </Stack>
                                </CardContent>
                            </Card>
                        </Grid>

                        <Grid item xs={12} md={6}>
                            <Card>
                                <CardContent>
                                    <Typography variant="h6" gutterBottom>
                                        Acciones del Sistema
                                    </Typography>
                                    <Stack spacing={2}>
                                        <Button
                                            variant="outlined"
                                            startIcon={<RefreshIcon />}
                                            fullWidth
                                        >
                                            Actualizar Datos
                                        </Button>
                                        <Button
                                            variant="outlined"
                                            startIcon={<DownloadIcon />}
                                            fullWidth
                                        >
                                            Descargar Respaldo
                                        </Button>
                                        <Button
                                            variant="outlined"
                                            startIcon={<UploadIcon />}
                                            fullWidth
                                        >
                                            Restaurar Respaldo
                                        </Button>
                                        <Button
                                            variant="outlined"
                                            startIcon={<ExportIcon />}
                                            fullWidth
                                        >
                                            Exportar Configuración
                                        </Button>
                                    </Stack>
                                </CardContent>
                            </Card>
                        </Grid>
                    </Grid>
                </TabPanel>

                {/* Pestaña: Reportes Automatizados */}
                <TabPanel value={activeTab} index={4}>
                    <AutomatedReportsManagement />
                </TabPanel>
            </Paper>

            {/* Snackbars para notificaciones */}
            {/* Dialog Crear/Editar Usuario */}
            <Dialog open={showUserDialog} onClose={() => setShowUserDialog(false)} maxWidth="sm" fullWidth>
                <DialogTitle>{editingItem ? 'Editar Usuario' : 'Nuevo Usuario'}</DialogTitle>
                <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: 2 }}>
                    <TextField label="Nombre" value={formData.name || ''} onChange={e => setFormData(prev => ({ ...prev, name: e.target.value }))} fullWidth size="small" />
                    <TextField label="Email" type="email" value={formData.email || ''} onChange={e => setFormData(prev => ({ ...prev, email: e.target.value }))} fullWidth size="small" />
                    <FormControl fullWidth size="small">
                        <InputLabel>Rol</InputLabel>
                        <Select value={formData.role || 'OPERATOR'} label="Rol" onChange={e => setFormData(prev => ({ ...prev, role: e.target.value }))}>
                            <MenuItem value="ADMIN">Administrador</MenuItem>
                            <MenuItem value="MANAGER">Manager</MenuItem>
                            <MenuItem value="OPERATOR">Operador</MenuItem>
                        </Select>
                    </FormControl>
                    {!editingItem && <TextField label="Contraseña" type="password" value={formData.password || ''} onChange={e => setFormData(prev => ({ ...prev, password: e.target.value }))} fullWidth size="small" />}
                </DialogContent>
                <DialogActions>
                    <Button onClick={() => setShowUserDialog(false)}>Cancelar</Button>
                    <Button variant="contained" onClick={handleSaveUser}>{editingItem ? 'Guardar' : 'Crear'}</Button>
                </DialogActions>
            </Dialog>

            {/* Dialog Crear/Editar Vehículo */}
            <Dialog open={showVehicleDialog} onClose={() => setShowVehicleDialog(false)} maxWidth="sm" fullWidth>
                <DialogTitle>{editingItem ? 'Editar Vehículo' : 'Nuevo Vehículo'}</DialogTitle>
                <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: 2 }}>
                    <TextField label="Nombre / Identificador" value={formData.name || ''} onChange={e => setFormData(prev => ({ ...prev, name: e.target.value }))} fullWidth size="small" />
                    <TextField label="Matrícula" value={formData.licensePlate || ''} onChange={e => setFormData(prev => ({ ...prev, licensePlate: e.target.value }))} fullWidth size="small" />
                    <FormControl fullWidth size="small">
                        <InputLabel>Tipo</InputLabel>
                        <Select value={formData.type || 'BOMBA'} label="Tipo" onChange={e => setFormData(prev => ({ ...prev, type: e.target.value }))}>
                            <MenuItem value="BOMBA">Bomba</MenuItem>
                            <MenuItem value="ESCALERA">Escalera</MenuItem>
                            <MenuItem value="URGENCIA">Urgencia</MenuItem>
                            <MenuItem value="MANTENIMIENTO">Mantenimiento</MenuItem>
                        </Select>
                    </FormControl>
                </DialogContent>
                <DialogActions>
                    <Button onClick={() => setShowVehicleDialog(false)}>Cancelar</Button>
                    <Button variant="contained" onClick={handleSaveVehicle}>{editingItem ? 'Guardar' : 'Crear'}</Button>
                </DialogActions>
            </Dialog>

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
