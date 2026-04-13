import DashboardIcon from '@mui/icons-material/Dashboard';
import PeopleIcon from '@mui/icons-material/People';
import BusinessIcon from '@mui/icons-material/Business';
import DirectionsCarIcon from '@mui/icons-material/DirectionsCar';
import StorageIcon from '@mui/icons-material/Storage';
import SettingsIcon from '@mui/icons-material/Settings';
import AssessmentIcon from '@mui/icons-material/Assessment';
import CloudDoneIcon from '@mui/icons-material/CloudDone';
import SecurityIcon from '@mui/icons-material/Security';
import TimelineIcon from '@mui/icons-material/Timeline';
import BugReportIcon from '@mui/icons-material/BugReport';
import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Container from '@mui/material/Container';
import Grid from '@mui/material/Grid';
import Paper from '@mui/material/Paper';
import Tab from '@mui/material/Tab';
import Tabs from '@mui/material/Tabs';
import Typography from '@mui/material/Typography';
import React, { useEffect, useState } from 'react';
import { AdminAPI } from '../../api/admin';
import { useAuth } from '../../contexts/AuthContext';
import { logger } from '../../utils/logger';

interface TabPanelProps {
    children?: React.ReactNode;
    index: number;
    value: number;
}

function TabPanel(props: TabPanelProps) {
    const { children, value, index, ...other } = props;
    return (
        <div role="tabpanel" hidden={value !== index} id={`developer-tabpanel-${index}`} {...other}>
            {value === index && <Box sx={{ p: 3 }}>{children}</Box>}
        </div>
    );
}

interface SystemStats {
    totalUsers: number;
    activeUsers: number;
    totalVehicles: number;
    availableVehicles: number;
    emergencyVehicles: number;
    maintenanceVehicles: number;
    totalDepartments: number;
    systemHealth: string;
    lastBackup: string;
    storageUsed: number;
    storageTotal: number;
}

const DeveloperDashboard: React.FC = () => {
    const auth = useAuth?.() ?? { user: null };
    const user = auth?.user;
    const [activeTab, setActiveTab] = useState(0);
    const [loading, setLoading] = useState(true);
    const [stats, setStats] = useState<SystemStats | null>(null);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        loadStats();
    }, []);

    const loadStats = async () => {
        try {
            setLoading(true);
            const adminStats = await AdminAPI.getAdminStats();
            const orgs = await AdminAPI.getOrganizations();
            const usersData = await AdminAPI.getUsers();
            const vehiclesData = await AdminAPI.getVehicles();

            setStats({
                totalUsers: adminStats?.totalUsers || usersData.length || 0,
                activeUsers: adminStats?.activeSessions || usersData.length || 0,
                totalVehicles: vehiclesData.length || 0,
                availableVehicles: vehiclesData.filter((v: { status?: string }) => v.status === 'ACTIVE').length || 0,
                emergencyVehicles: 0,
                maintenanceVehicles: vehiclesData.filter((v: { status?: string }) => v.status === 'MAINTENANCE').length || 0,
                totalDepartments: adminStats?.totalOrganizations || orgs.length || 0,
                systemHealth: 'good',
                lastBackup: new Date().toISOString(),
                storageUsed: 45,
                storageTotal: 100
            });
        } catch (err) {
            logger.error('Error loading developer stats:', err);
            setError('Error al cargar estadísticas');
        } finally {
            setLoading(false);
        }
    };

    const handleTabChange = (_event: React.SyntheticEvent, newValue: number) => {
        setActiveTab(newValue);
    };

    if (loading) {
        return (
            <Container maxWidth="xl" sx={{ mt: 4 }}>
                <Typography>Cargando...</Typography>
            </Container>
        );
    }

    return (
        <Container maxWidth="xl" sx={{ mt: 4, mb: 4 }}>
            <Box sx={{ mb: 4 }}>
                <Typography variant="h4" component="h1" gutterBottom>
                    🚀 Developer Dashboard
                </Typography>
                <Typography variant="body1" color="text.secondary">
                    Panel de administración global - Acceso completo a DobackSoft
                </Typography>
            </Box>

            <Paper sx={{ mb: 3 }}>
                <Tabs value={activeTab} onChange={handleTabChange} aria-label="developer dashboard tabs">
                    <Tab icon={<DashboardIcon />} label="Overview" />
                    <Tab icon={<PeopleIcon />} label="Usuarios" />
                    <Tab icon={<BusinessIcon />} label="Organizaciones" />
                    <Tab icon={<DirectionsCarIcon />} label="Vehículos" />
                    <Tab icon={<StorageIcon />} label="Sistema" />
                    <Tab icon={<CloudDoneIcon />} label="Ingesta" />
                    <Tab icon={<SecurityIcon />} label="Seguridad" />
                    <Tab icon={<AssessmentIcon />} label="Reportes" />
                    <Tab icon={<TimelineIcon />} label="Misión Control" />
                    <Tab icon={<BugReportIcon />} label="Logs" />
                </Tabs>
            </Paper>

            <TabPanel value={activeTab} index={0}>
                <Grid container spacing={3}>
                    <Grid item xs={12} md={3}>
                        <Card>
                            <CardContent>
                                <Typography color="text.secondary" gutterBottom>
                                    Total Usuarios
                                </Typography>
                                <Typography variant="h4">{stats?.totalUsers || 0}</Typography>
                            </CardContent>
                        </Card>
                    </Grid>
                    <Grid item xs={12} md={3}>
                        <Card>
                            <CardContent>
                                <Typography color="text.secondary" gutterBottom>
                                    Organizaciones
                                </Typography>
                                <Typography variant="h4">{stats?.totalDepartments || 0}</Typography>
                            </CardContent>
                        </Card>
                    </Grid>
                    <Grid item xs={12} md={3}>
                        <Card>
                            <CardContent>
                                <Typography color="text.secondary" gutterBottom>
                                    Vehículos
                                </Typography>
                                <Typography variant="h4">{stats?.totalVehicles || 0}</Typography>
                            </CardContent>
                        </Card>
                    </Grid>
                    <Grid item xs={12} md={3}>
                        <Card>
                            <CardContent>
                                <Typography color="text.secondary" gutterBottom>
                                    Estado Sistema
                                </Typography>
                                <Typography variant="h4" color="success.main">
                                    {stats?.systemHealth === 'good' ? '✓ Salud' : '⚠ Warning'}
                                </Typography>
                            </CardContent>
                        </Card>
                    </Grid>
                </Grid>
            </TabPanel>

            <TabPanel value={activeTab} index={1}>
                <Typography variant="h6" gutterBottom>
                    Gestión de Usuarios - Todas las Organizaciones
                </Typography>
                <Typography color="text.secondary">
                    Aquí irá el CRUD completo de usuarios de todas las organizaciones.
                </Typography>
            </TabPanel>

            <TabPanel value={activeTab} index={2}>
                <Typography variant="h6" gutterBottom>
                    Gestión de Organizaciones
                </Typography>
                <Typography color="text.secondary">
                    CRUD completo de organizaciones, configuración global.
                </Typography>
            </TabPanel>

            <TabPanel value={activeTab} index={3}>
                <Typography variant="h6" gutterBottom>
                    Gestión de Vehículos - Todas las Organizaciones
                </Typography>
                <Typography color="text.secondary">
                    Vehículos de todas las organizaciones con filtros avanzados.
                </Typography>
            </TabPanel>

            <TabPanel value={activeTab} index={4}>
                <Typography variant="h6" gutterBottom>
                    Estado del Sistema
                </Typography>
                <Typography color="text.secondary">
                    Métricas de CPU, memoria, disco, contenedores Docker, servicios.
                </Typography>
            </TabPanel>

            <TabPanel value={activeTab} index={5}>
                <Typography variant="h6" gutterBottom>
                    Pipeline de Ingesta
                </Typography>
                <Typography color="text.secondary">
                    Monitorización de procesamiento de archivos, jobs, colas.
                </Typography>
            </TabPanel>

            <TabPanel value={activeTab} index={6}>
                <Typography variant="h6" gutterBottom>
                    Seguridad y Auditoría
                </Typography>
                <Typography color="text.secondary">
                    Logs de auditoría, accesos, configuraciones de seguridad.
                </Typography>
            </TabPanel>

            <TabPanel value={activeTab} index={7}>
                <Typography variant="h6" gutterBottom>
                    Reportes Automatizados
                </Typography>
                <Typography color="text.secondary">
                    Gestión de reportes programados, configuraciones de exportación.
                </Typography>
            </TabPanel>

            <TabPanel value={activeTab} index={8}>
                <Typography variant="h6" gutterBottom>
                    Mission Control
                </Typography>
                <Typography color="text.secondary">
                    Dashboard de gobernanza en tiempo real.
                </Typography>
            </TabPanel>

            <TabPanel value={activeTab} index={9}>
                <Typography variant="h6" gutterBottom>
                    Logs del Sistema
                </Typography>
                <Typography color="text.secondary">
                    Visor de logs centralizado con filtros y búsqueda.
                </Typography>
            </TabPanel>
        </Container>
    );
};

export default DeveloperDashboard;