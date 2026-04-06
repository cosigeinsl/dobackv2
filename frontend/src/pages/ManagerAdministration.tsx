/**
 * ManagerAdministration - Módulo de Administración para MANAGER
 * 
 * Funcionalidades:
 * - Editar perfil propio
 * - CRUD de talleres/parques de su organización
 * - Crear usuarios MANAGER subordinados
 * - Configuración de notificaciones
 * - Ver logs de auditoría
 */

import AddIcon from '@mui/icons-material/Add';
import BusinessIcon from '@mui/icons-material/Business';
import DeleteIcon from '@mui/icons-material/Delete';
import DirectionsCar from '@mui/icons-material/DirectionsCar';
import EditIcon from '@mui/icons-material/Edit';
import Layers from '@mui/icons-material/Layers';
import LocationOn from '@mui/icons-material/LocationOn';
import PersonIcon from '@mui/icons-material/Person';
import SaveIcon from '@mui/icons-material/Save';
import SettingsIcon from '@mui/icons-material/Settings';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import Container from '@mui/material/Container';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import FormControlLabel from '@mui/material/FormControlLabel';
import Grid from '@mui/material/Grid';
import IconButton from '@mui/material/IconButton';
import Switch from '@mui/material/Switch';
import Tab from '@mui/material/Tab';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import Tabs from '@mui/material/Tabs';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import useMediaQuery from '@mui/material/useMediaQuery';
import { useTheme } from '@mui/material/styles';
import React, { useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { GeofencesManagement } from '../components/admin/GeofencesManagement';
import { VehiclesManagement } from '../components/admin/VehiclesManagement';
import { ZonesManagement } from '../components/admin/ZonesManagement';
import FilteredPageWrapper from '../components/filters/FilteredPageWrapper';
import { useAppMode } from '../contexts/AppModeContext';
import { useAuth } from '../contexts/AuthContext';
import { usePermissions } from '../hooks/usePermissions';
import { apiService } from '../services/api';
import { getParkDisplayName } from '../utils/displayNames';
import { logger } from '../utils/logger';

interface TabPanelProps {
    children?: React.ReactNode;
    index: number;
    value: number;
}

function TabPanel(props: TabPanelProps) {
    const { children, value, index, ...other } = props;
    return (
        <div
            role="tabpanel"
            hidden={value !== index}
            id={`admin-tabpanel-${index}`}
            {...other}
        >
            {value === index && <Box sx={{ p: 3 }}>{children}</Box>}
        </div>
    );
}

interface ParkGeometry {
    type: string;
    coordinates: number[];
}

interface Park {
    id: string;
    name: string;
    identifier: string;
    geometry?: ParkGeometry;
}

interface ManagerUser {
    id: string;
    name: string;
    email: string;
    role: string;
    createdAt: string;
}

const ManagerAdministration: React.FC = () => {
    const theme = useTheme();
    const isMobile = useMediaQuery(theme.breakpoints.down('sm'));
    const isTablet = useMediaQuery(theme.breakpoints.between('sm', 'md'));
    
    const { user } = useAuth();
    const { anonymize } = useAppMode();
    const { isManager } = usePermissions();
    const [activeTab, setActiveTab] = useState(isMobile ? 0 : 0);

    // Estado para perfil
    const [profile, setProfile] = useState({
        name: user?.name || '',
        email: user?.email || '',
        currentPassword: '',
        newPassword: '',
        confirmPassword: ''
    });

    // Estado para parques (Opción B: name, identifier, geometry)
    const defaultGeometry: ParkGeometry = { type: 'Point', coordinates: [0, 0] };
    const [parks, setParks] = useState<Park[]>([]);
    const [parkDialogOpen, setParkDialogOpen] = useState(false);
    const [editingPark, setEditingPark] = useState<Park | null>(null);
    const [parkForm, setParkForm] = useState({
        name: '',
        identifier: '',
        geometry: defaultGeometry
    });

    // Estado para usuarios
    const [users, setUsers] = useState<ManagerUser[]>([]);
    const [userDialogOpen, setUserDialogOpen] = useState(false);
    const [userForm, setUserForm] = useState({
        name: '',
        email: '',
        password: ''
    });

    // Estado para configuración
    const [config, setConfig] = useState({
        emailAlerts: true,
        emailReports: true,
        emailDailySummary: false
    });

    // Diálogo confirmación eliminar parque
    const [deleteParkId, setDeleteParkId] = useState<string | null>(null);

    useEffect(() => {
        if (isManager()) {
            fetchParks();
            fetchUsers();
            fetchConfig();
        }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- mount-only init; fetchParks/fetchUsers stable
    }, []);

    const fetchParks = async () => {
        try {
            const response = await apiService.get('/api/parks', {
                params: { organizationId: user?.organizationId }
            });
            if (response.success && response.data) {
                const list = Array.isArray(response.data) ? response.data : (response.data as { data?: Park[] })?.data ?? [];
                setParks(list as Park[]);
            }
        } catch (error) {
            logger.error('Error cargando parques', error);
        }
    };

    const fetchUsers = async () => {
        try {
            const response = await apiService.get('/api/users', {
                params: { organizationId: user?.organizationId }
            });
            if (response.success && response.data) {
                const data = response.data as { users?: unknown[] } | unknown[];
                const list = Array.isArray(data) ? data : (data as { users?: unknown[] }).users ?? [];
                setUsers(list.filter((u: unknown) => (u as { role?: string }).role === 'MANAGER') as ManagerUser[]);
            }
        } catch (error) {
            logger.error('Error cargando usuarios', error);
        }
    };

    const fetchConfig = async () => {
        try {
            const response = await apiService.get('/api/users/config');
            if (response.success && response.data) {
                const configData = response.data as { notificationPreferences?: Record<string, unknown> };
                const prefs = configData.notificationPreferences ?? {};
                setConfig({
                    emailAlerts: (prefs.emailAlerts as boolean) !== false,
                    emailReports: (prefs.emailReports as boolean) !== false,
                    emailDailySummary: (prefs.emailDailySummary as boolean) === true
                });
            }
        } catch (error) {
            logger.error('Error cargando configuración', error);
        }
    };

    const parksSorted = useMemo(() => [...parks].sort((a, b) => a.id.localeCompare(b.id)), [parks]);
    const parkIndexMap = useMemo(() => new Map(parksSorted.map((p, i) => [p.id, i])), [parksSorted]);

    const handleUpdateProfile = async () => {
        try {
            const response = await apiService.put('/api/users/profile', {
                name: profile.name,
                currentPassword: profile.currentPassword || undefined,
                newPassword: profile.newPassword || undefined
            });

            if (response.success) {
                toast.success('Perfil actualizado correctamente');
                setProfile({ ...profile, currentPassword: '', newPassword: '', confirmPassword: '' });
            }
        } catch (error) {
            logger.error('Error actualizando perfil', error);
            toast.error('Error actualizando perfil');
        }
    };

    const handleCreatePark = async () => {
        try {
            const response = await apiService.post('/api/parks', {
                name: parkForm.name,
                identifier: parkForm.identifier.trim() || parkForm.name,
                geometry: parkForm.geometry,
                organizationId: user?.organizationId
            });

            if (response.success) {
                toast.success('Parque creado correctamente');
                setParkDialogOpen(false);
                resetParkForm();
                fetchParks();
            }
        } catch (error) {
            logger.error('Error creando parque', error);
            toast.error('Error creando parque');
        }
    };

    const handleUpdatePark = async () => {
        if (!editingPark) return;

        try {
            const response = await apiService.put(`/api/parks/${editingPark.id}`, {
                name: parkForm.name,
                identifier: parkForm.identifier,
                geometry: parkForm.geometry
            });

            if (response.success) {
                toast.success('Parque actualizado correctamente');
                setParkDialogOpen(false);
                setEditingPark(null);
                resetParkForm();
                fetchParks();
            }
        } catch (error) {
            logger.error('Error actualizando parque', error);
            toast.error('Error actualizando parque');
        }
    };

    const handleDeleteParkClick = (parkId: string) => {
        setDeleteParkId(parkId);
    };

    const handleDeleteParkConfirm = async () => {
        if (!deleteParkId) return;
        try {
            const response = await apiService.delete(`/api/parks/${deleteParkId}`);
            if (response.success) {
                toast.success('Parque eliminado');
                fetchParks();
            } else {
                toast.error('Error al eliminar el parque');
            }
        } catch (error) {
            logger.error('Error eliminando parque', error);
            toast.error('Error eliminando parque');
        } finally {
            setDeleteParkId(null);
        }
    };

    const handleCreateUser = async () => {
        try {
            const response = await apiService.post('/api/users', {
                ...userForm,
                organizationId: user?.organizationId,
                role: 'MANAGER'
            });

            if (response.success) {
                setUserDialogOpen(false);
                resetUserForm();
                fetchUsers();
                toast.success('Usuario creado correctamente');
            }
        } catch (error) {
            logger.error('Error creando usuario', error);
            toast.error('Error creando usuario');
        }
    };

    const handleUpdateConfig = async () => {
        try {
            const response = await apiService.put('/api/users/config', {
                notificationPreferences: config
            });

            if (response.success) {
                toast.success('Configuración actualizada');
            }
        } catch (error) {
            logger.error('Error actualizando configuración', error);
            toast.error('Error actualizando configuración');
        }
    };

    const resetParkForm = () => {
        setParkForm({ name: '', identifier: '', geometry: defaultGeometry });
        setEditingPark(null);
    };

    const resetUserForm = () => {
        setUserForm({ name: '', email: '', password: '' });
    };

    const handleEditPark = (park: Park) => {
        setEditingPark(park);
        const geom = park.geometry ?? defaultGeometry;
        const coords = geom.coordinates && geom.coordinates.length >= 2 ? geom.coordinates : [0, 0];
        setParkForm({
            name: park.name,
            identifier: park.identifier ?? '',
            geometry: { type: geom.type || 'Point', coordinates: coords }
        });
        setParkDialogOpen(true);
    };

    return (
        <FilteredPageWrapper>
            <Container maxWidth="xl">
                <Box sx={{ py: 3 }}>
                    <Typography variant={isMobile ? "h5" : "h4"} gutterBottom>
                        ⚙️ Administración
                    </Typography>
                    <Typography variant="body1" color="textSecondary" sx={{ mb: 3 }}>
                        Gestión de perfil, parques y usuarios
                    </Typography>

                    <Card>
                        <Tabs value={activeTab} onChange={(_, v) => setActiveTab(v)} variant="scrollable" scrollButtons="auto">
                            <Tab icon={<PersonIcon />} label="Mi Perfil" iconPosition="start" />
                            <Tab icon={<BusinessIcon />} label="Parques/Talleres" iconPosition="start" />
                            <Tab icon={<DirectionsCar />} label="Vehículos" iconPosition="start" />
                            <Tab icon={<LocationOn />} label="Geocercas" iconPosition="start" />
                            <Tab icon={<Layers />} label="Zonas" iconPosition="start" />
                            <Tab icon={<PersonIcon />} label="Usuarios" iconPosition="start" />
                            <Tab icon={<SettingsIcon />} label="Configuración" iconPosition="start" />
                        </Tabs>

                        {/* Panel 1: Mi Perfil */}
                        <TabPanel value={activeTab} index={0}>
                            <Grid container spacing={3}>
                                <Grid item xs={12} md={6}>
                                    <TextField
                                        fullWidth
                                        label="Nombre"
                                        value={profile.name}
                                        onChange={(e) => setProfile({ ...profile, name: e.target.value })}
                                    />
                                </Grid>
                                <Grid item xs={12} md={6}>
                                    <TextField
                                        fullWidth
                                        label="Email"
                                        value={profile.email}
                                        disabled
                                    />
                                </Grid>
                                <Grid item xs={12}>
                                    <Typography variant="h6" gutterBottom sx={{ mt: 2 }}>
                                        Cambiar Contraseña
                                    </Typography>
                                </Grid>
                                <Grid item xs={12} md={4}>
                                    <TextField
                                        fullWidth
                                        type="password"
                                        label="Contraseña Actual"
                                        value={profile.currentPassword}
                                        onChange={(e) => setProfile({ ...profile, currentPassword: e.target.value })}
                                    />
                                </Grid>
                                <Grid item xs={12} md={4}>
                                    <TextField
                                        fullWidth
                                        type="password"
                                        label="Nueva Contraseña"
                                        value={profile.newPassword}
                                        onChange={(e) => setProfile({ ...profile, newPassword: e.target.value })}
                                    />
                                </Grid>
                                <Grid item xs={12} md={4}>
                                    <TextField
                                        fullWidth
                                        type="password"
                                        label="Confirmar Contraseña"
                                        value={profile.confirmPassword}
                                        onChange={(e) => setProfile({ ...profile, confirmPassword: e.target.value })}
                                    />
                                </Grid>
                                <Grid item xs={12}>
                                    <Button
                                        variant="contained"
                                        startIcon={<SaveIcon />}
                                        onClick={handleUpdateProfile}
                                    >
                                        Guardar Cambios
                                    </Button>
                                </Grid>
                            </Grid>
                        </TabPanel>

                        {/* Panel 2: Parques/Talleres */}
                        <TabPanel value={activeTab} index={1}>
                            <Box display="flex" justifyContent="space-between" mb={2}>
                                <Typography variant="h6">Parques y Talleres</Typography>
                                <Button
                                    variant="contained"
                                    startIcon={<AddIcon />}
                                    onClick={() => {
                                        resetParkForm();
                                        setParkDialogOpen(true);
                                    }}
                                >
                                    Nuevo Parque
                                </Button>
                            </Box>

                            <TableContainer sx={{ overflowX: 'auto' }}>
                                <Table>
                                    <TableHead>
                                        <TableRow>
                                            <TableCell>Nombre</TableCell>
                                            <TableCell>Identificador</TableCell>
                                            <TableCell>Ubicación</TableCell>
                                            <TableCell>Acciones</TableCell>
                                        </TableRow>
                                    </TableHead>
                                    <TableBody>
                                        {parks.length === 0 ? (
                                            <TableRow>
                                                <TableCell colSpan={4} align="center" sx={{ py: 3 }}>
                                                    <Typography color="textSecondary">
                                                        No hay parques. Crea el primero con el botón &quot;Nuevo Parque&quot;.
                                                    </Typography>
                                                </TableCell>
                                            </TableRow>
                                        ) : (
                                            parksSorted.map((park) => (
                                                <TableRow key={park.id}>
                                                    <TableCell>{getParkDisplayName(park, anonymize, parkIndexMap.get(park.id))}</TableCell>
                                                    <TableCell>{park.identifier ?? '-'}</TableCell>
                                                    <TableCell>
                                                        {park.geometry?.type === 'Point' && park.geometry?.coordinates?.length >= 2
                                                            ? `${park.geometry.coordinates[1].toFixed(4)}, ${park.geometry.coordinates[0].toFixed(4)}`
                                                            : park.geometry?.type ?? '-'}
                                                    </TableCell>
                                                    <TableCell>
                                                        <IconButton
                                                            size="small"
                                                            onClick={() => handleEditPark(park)}
                                                        >
                                                            <EditIcon fontSize="small" />
                                                        </IconButton>
                                                        <IconButton
                                                            size="small"
                                                            color="error"
                                                            onClick={() => handleDeleteParkClick(park.id)}
                                                        >
                                                            <DeleteIcon fontSize="small" />
                                                        </IconButton>
                                                    </TableCell>
                                                </TableRow>
                                            ))
                                        )}
                                    </TableBody>
                                </Table>
                            </TableContainer>
                        </TabPanel>

                        {/* Panel 3: Vehículos */}
                        <TabPanel value={activeTab} index={2}>
                            <VehiclesManagement />
                        </TabPanel>

                        {/* Panel 4: Geocercas */}
                        <TabPanel value={activeTab} index={3}>
                            <GeofencesManagement />
                        </TabPanel>

                        {/* Panel 5: Zonas */}
                        <TabPanel value={activeTab} index={4}>
                            <ZonesManagement />
                        </TabPanel>

                        {/* Panel 6: Usuarios */}
                        <TabPanel value={activeTab} index={5}>
                            <Box display="flex" justifyContent="space-between" mb={2}>
                                <Typography variant="h6">Usuarios MANAGER</Typography>
                                <Button
                                    variant="contained"
                                    startIcon={<AddIcon />}
                                    onClick={() => setUserDialogOpen(true)}
                                >
                                    Crear Usuario
                                </Button>
                            </Box>

                            <TableContainer sx={{ overflowX: 'auto' }}>
                                <Table>
                                    <TableHead>
                                        <TableRow>
                                            <TableCell>Nombre</TableCell>
                                            <TableCell>Email</TableCell>
                                            <TableCell>Rol</TableCell>
                                            <TableCell>Creado</TableCell>
                                        </TableRow>
                                    </TableHead>
                                    <TableBody>
                                        {users.length === 0 ? (
                                            <TableRow>
                                                <TableCell colSpan={4} align="center" sx={{ py: 3 }}>
                                                    <Typography color="textSecondary">
                                                        No hay usuarios MANAGER. Crea el primero con el botón &quot;Crear Usuario&quot;.
                                                    </Typography>
                                                </TableCell>
                                            </TableRow>
                                        ) : (
                                            users.map((u) => (
                                                <TableRow key={u.id}>
                                                    <TableCell>{u.name}</TableCell>
                                                    <TableCell>{u.email}</TableCell>
                                                    <TableCell>{u.role}</TableCell>
                                                    <TableCell>
                                                        {new Date(u.createdAt).toLocaleDateString('es-ES')}
                                                    </TableCell>
                                                </TableRow>
                                            ))
                                        )}
                                    </TableBody>
                                </Table>
                            </TableContainer>
                        </TabPanel>

                        {/* Panel 7: Configuración */}
                        <TabPanel value={activeTab} index={6}>
                            <Typography variant="h6" gutterBottom>
                                Notificaciones
                            </Typography>

                            <Grid container spacing={2}>
                                <Grid item xs={12}>
                                    <FormControlLabel
                                        control={
                                            <Switch
                                                checked={config.emailAlerts}
                                                onChange={(e) => setConfig({ ...config, emailAlerts: e.target.checked })}
                                            />
                                        }
                                        label="Recibir alertas por email"
                                    />
                                </Grid>
                                <Grid item xs={12}>
                                    <FormControlLabel
                                        control={
                                            <Switch
                                                checked={config.emailReports}
                                                onChange={(e) => setConfig({ ...config, emailReports: e.target.checked })}
                                            />
                                        }
                                        label="Recibir reportes por email"
                                    />
                                </Grid>
                                <Grid item xs={12}>
                                    <FormControlLabel
                                        control={
                                            <Switch
                                                checked={config.emailDailySummary}
                                                onChange={(e) => setConfig({ ...config, emailDailySummary: e.target.checked })}
                                            />
                                        }
                                        label="Recibir resumen diario"
                                    />
                                </Grid>
                                <Grid item xs={12}>
                                    <Button
                                        variant="contained"
                                        startIcon={<SaveIcon />}
                                        onClick={handleUpdateConfig}
                                    >
                                        Guardar Configuración
                                    </Button>
                                </Grid>
                            </Grid>
                        </TabPanel>
                    </Card>

                    {/* Dialog Crear/Editar Parque (Opción B: name, identifier, geometry) */}
                    <Dialog open={parkDialogOpen} onClose={() => setParkDialogOpen(false)} maxWidth="sm" fullWidth>
                        <DialogTitle>
                            {editingPark ? 'Editar Parque' : 'Nuevo Parque'}
                        </DialogTitle>
                        <DialogContent>
                            <Grid container spacing={2} sx={{ mt: 1 }}>
                                <Grid item xs={12}>
                                    <TextField
                                        fullWidth
                                        label="Nombre"
                                        value={parkForm.name}
                                        onChange={(e) => setParkForm({ ...parkForm, name: e.target.value })}
                                    />
                                </Grid>
                                <Grid item xs={12}>
                                    <TextField
                                        fullWidth
                                        label="Identificador"
                                        value={parkForm.identifier}
                                        onChange={(e) => setParkForm({ ...parkForm, identifier: e.target.value })}
                                        placeholder="Código único del parque"
                                    />
                                </Grid>
                                <Grid item xs={12} sm={6}>
                                    <TextField
                                        fullWidth
                                        type="number"
                                        label="Latitud"
                                        value={parkForm.geometry?.coordinates?.[1] ?? 0}
                                        onChange={(e) => {
                                            const lat = parseFloat(e.target.value) || 0;
                                            const lon = parkForm.geometry?.coordinates?.[0] ?? 0;
                                            setParkForm({
                                                ...parkForm,
                                                geometry: { type: 'Point', coordinates: [lon, lat] }
                                            });
                                        }}
                                        inputProps={{ min: -90, max: 90, step: 0.0001 }}
                                    />
                                </Grid>
                                <Grid item xs={12} sm={6}>
                                    <TextField
                                        fullWidth
                                        type="number"
                                        label="Longitud"
                                        value={parkForm.geometry?.coordinates?.[0] ?? 0}
                                        onChange={(e) => {
                                            const lon = parseFloat(e.target.value) || 0;
                                            const lat = parkForm.geometry?.coordinates?.[1] ?? 0;
                                            setParkForm({
                                                ...parkForm,
                                                geometry: { type: 'Point', coordinates: [lon, lat] }
                                            });
                                        }}
                                        inputProps={{ min: -180, max: 180, step: 0.0001 }}
                                    />
                                </Grid>
                            </Grid>
                        </DialogContent>
                        <DialogActions>
                            <Button onClick={() => setParkDialogOpen(false)}>Cancelar</Button>
                            <Button
                                variant="contained"
                                onClick={editingPark ? handleUpdatePark : handleCreatePark}
                            >
                                {editingPark ? 'Actualizar' : 'Crear'}
                            </Button>
                        </DialogActions>
                    </Dialog>

                    {/* Dialog Crear Usuario */}
                    <Dialog open={userDialogOpen} onClose={() => setUserDialogOpen(false)} maxWidth="sm" fullWidth>
                        <DialogTitle>Crear Usuario MANAGER</DialogTitle>
                        <DialogContent>
                            <Grid container spacing={2} sx={{ mt: 1 }}>
                                <Grid item xs={12}>
                                    <TextField
                                        fullWidth
                                        label="Nombre"
                                        value={userForm.name}
                                        onChange={(e) => setUserForm({ ...userForm, name: e.target.value })}
                                    />
                                </Grid>
                                <Grid item xs={12}>
                                    <TextField
                                        fullWidth
                                        type="email"
                                        label="Email"
                                        value={userForm.email}
                                        onChange={(e) => setUserForm({ ...userForm, email: e.target.value })}
                                    />
                                </Grid>
                                <Grid item xs={12}>
                                    <TextField
                                        fullWidth
                                        type="password"
                                        label="Contraseña"
                                        value={userForm.password}
                                        onChange={(e) => setUserForm({ ...userForm, password: e.target.value })}
                                    />
                                </Grid>
                            </Grid>
                        </DialogContent>
                        <DialogActions>
                            <Button onClick={() => setUserDialogOpen(false)}>Cancelar</Button>
                            <Button variant="contained" onClick={handleCreateUser}>
                                Crear
                            </Button>
                        </DialogActions>
                    </Dialog>

                    {/* Dialog confirmar eliminar parque */}
                    <Dialog open={!!deleteParkId} onClose={() => setDeleteParkId(null)}>
                        <DialogTitle>Eliminar parque</DialogTitle>
                        <DialogContent>
                            <Typography>¿Estás seguro de eliminar este parque?</Typography>
                        </DialogContent>
                        <DialogActions>
                            <Button onClick={() => setDeleteParkId(null)}>Cancelar</Button>
                            <Button variant="contained" color="error" onClick={handleDeleteParkConfirm}>
                                Eliminar
                            </Button>
                        </DialogActions>
                    </Dialog>
                </Box>
            </Container>
        </FilteredPageWrapper>
    );
};

export default ManagerAdministration;

