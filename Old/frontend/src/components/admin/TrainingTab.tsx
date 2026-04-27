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
import Tab from '@mui/material/Tab';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import Tabs from '@mui/material/Tabs';
import Typography from '@mui/material/Typography';
import React, { useCallback, useEffect, useState } from 'react';
import { AdminAPI } from '../../api/admin';
import { logger } from '../../utils/logger';

interface TrainingUser {
    id: string;
    name: string;
    email: string;
    role: string;
    vehicleId?: string;
    vehicleName?: string;
    active: boolean;
    createdAt: string;
}

interface TrainingKiosk {
    id: string;
    code: string;
    name: string;
    location: string;
    active: boolean;
    lastSeen?: string;
    vehicleId?: string;
    vehicleName?: string;
}

interface TrainingRoute {
    id: string;
    name: string;
    description?: string;
    distance: number;
    estimatedTime: number;
    active: boolean;
    createdAt: string;
}

const TrainingTab: React.FC = () => {
    const [activeSubTab, setActiveSubTab] = useState(0);
    const [users, setUsers] = useState<TrainingUser[]>([]);
    const [kiosks, setKiosks] = useState<TrainingKiosk[]>([]);
    const [routes, setRoutes] = useState<TrainingRoute[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const loadData = useCallback(async () => {
        setLoading(true);
        setError(null);
        try {
            const [usersData, kiosksData, routesData] = await Promise.all([
                AdminAPI.getTrainingUsers().catch(() => []),
                AdminAPI.getTrainingKiosks().catch(() => []),
                AdminAPI.getTrainingRoutes().catch(() => [])
            ]);
            setUsers(usersData as TrainingUser[]);
            setKiosks(kiosksData as TrainingKiosk[]);
            setRoutes(routesData as TrainingRoute[]);
        } catch (err) {
            logger.error('Error cargando datos de training', { err });
            setError('Error al cargar datos de training');
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        loadData();
    }, [loadData]);

    const formatDate = (dateString: string): string => {
        return new Date(dateString).toLocaleString('es-ES', {
            year: 'numeric',
            month: 'short',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit'
        });
    };

    const formatDuration = (minutes: number): string => {
        if (minutes < 60) return `${minutes}min`;
        const hours = Math.floor(minutes / 60);
        const mins = minutes % 60;
        return mins > 0 ? `${hours}h ${mins}min` : `${hours}h`;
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
                Administración de Training
            </Typography>

            {/* Estadísticas */}
            <Grid container spacing={2} sx={{ mb: 3 }}>
                <Grid item xs={6} sm={4}>
                    <Card>
                        <CardContent>
                            <Typography color="text.secondary" gutterBottom>Usuarios</Typography>
                            <Typography variant="h4">{users.length}</Typography>
                        </CardContent>
                    </Card>
                </Grid>
                <Grid item xs={6} sm={4}>
                    <Card>
                        <CardContent>
                            <Typography color="text.secondary" gutterBottom>Kiosks</Typography>
                            <Typography variant="h4">{kiosks.length}</Typography>
                        </CardContent>
                    </Card>
                </Grid>
                <Grid item xs={6} sm={4}>
                    <Card>
                        <CardContent>
                            <Typography color="text.secondary" gutterBottom>Rutas</Typography>
                            <Typography variant="h4">{routes.length}</Typography>
                        </CardContent>
                    </Card>
                </Grid>
            </Grid>

            {/* Tabs */}
            <Paper sx={{ mb: 3 }}>
                <Tabs value={activeSubTab} onChange={(_, v) => setActiveSubTab(v)}>
                    <Tab label="Usuarios" />
                    <Tab label="Kiosks" />
                    <Tab label="Rutas" />
                </Tabs>
            </Paper>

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

            {/* Contenido según tab */}
            {activeSubTab === 0 && (
                <TableContainer component={Paper}>
                    <Table>
                        <TableHead>
                            <TableRow>
                                <TableCell>Nombre</TableCell>
                                <TableCell>Email</TableCell>
                                <TableCell>Rol</TableCell>
                                <TableCell>Vehículo</TableCell>
                                <TableCell>Estado</TableCell>
                                <TableCell>Creado</TableCell>
                            </TableRow>
                        </TableHead>
                        <TableBody>
                            {users.length === 0 ? (
                                <TableRow>
                                    <TableCell colSpan={6} align="center">
                                        <Typography color="text.secondary">No hay usuarios de training</Typography>
                                    </TableCell>
                                </TableRow>
                            ) : (
                                users.map((user) => (
                                    <TableRow key={user.id}>
                                        <TableCell>{user.name}</TableCell>
                                        <TableCell>{user.email}</TableCell>
                                        <TableCell>
                                            <Chip label={user.role} size="small" />
                                        </TableCell>
                                        <TableCell>{user.vehicleName || '-'}</TableCell>
                                        <TableCell>
                                            <Chip
                                                label={user.active ? 'Activo' : 'Inactivo'}
                                                color={user.active ? 'success' : 'default'}
                                                size="small"
                                            />
                                        </TableCell>
                                        <TableCell>{formatDate(user.createdAt)}</TableCell>
                                    </TableRow>
                                ))
                            )}
                        </TableBody>
                    </Table>
                </TableContainer>
            )}

            {activeSubTab === 1 && (
                <TableContainer component={Paper}>
                    <Table>
                        <TableHead>
                            <TableRow>
                                <TableCell>Código</TableCell>
                                <TableCell>Nombre</TableCell>
                                <TableCell>Ubicación</TableCell>
                                <TableCell>Vehículo</TableCell>
                                <TableCell>Estado</TableCell>
                                <TableCell>Última conexión</TableCell>
                            </TableRow>
                        </TableHead>
                        <TableBody>
                            {kiosks.length === 0 ? (
                                <TableRow>
                                    <TableCell colSpan={6} align="center">
                                        <Typography color="text.secondary">No hay kiosks</Typography>
                                    </TableCell>
                                </TableRow>
                            ) : (
                                kiosks.map((kiosk) => (
                                    <TableRow key={kiosk.id}>
                                        <TableCell>{kiosk.code}</TableCell>
                                        <TableCell>{kiosk.name}</TableCell>
                                        <TableCell>{kiosk.location}</TableCell>
                                        <TableCell>{kiosk.vehicleName || '-'}</TableCell>
                                        <TableCell>
                                            <Chip
                                                label={kiosk.active ? 'Activo' : 'Inactivo'}
                                                color={kiosk.active ? 'success' : 'default'}
                                                size="small"
                                            />
                                        </TableCell>
                                        <TableCell>{kiosk.lastSeen ? formatDate(kiosk.lastSeen) : '-'}</TableCell>
                                    </TableRow>
                                ))
                            )}
                        </TableBody>
                    </Table>
                </TableContainer>
            )}

            {activeSubTab === 2 && (
                <TableContainer component={Paper}>
                    <Table>
                        <TableHead>
                            <TableRow>
                                <TableCell>Nombre</TableCell>
                                <TableCell>Descripción</TableCell>
                                <TableCell>Distancia</TableCell>
                                <TableCell>Tiempo estimado</TableCell>
                                <TableCell>Estado</TableCell>
                                <TableCell>Creada</TableCell>
                            </TableRow>
                        </TableHead>
                        <TableBody>
                            {routes.length === 0 ? (
                                <TableRow>
                                    <TableCell colSpan={6} align="center">
                                        <Typography color="text.secondary">No hay rutas</Typography>
                                    </TableCell>
                                </TableRow>
                            ) : (
                                routes.map((route) => (
                                    <TableRow key={route.id}>
                                        <TableCell>{route.name}</TableCell>
                                        <TableCell>{route.description || '-'}</TableCell>
                                        <TableCell>{route.distance} km</TableCell>
                                        <TableCell>{formatDuration(route.estimatedTime)}</TableCell>
                                        <TableCell>
                                            <Chip
                                                label={route.active ? 'Activa' : 'Inactiva'}
                                                color={route.active ? 'success' : 'default'}
                                                size="small"
                                            />
                                        </TableCell>
                                        <TableCell>{formatDate(route.createdAt)}</TableCell>
                                    </TableRow>
                                ))
                            )}
                        </TableBody>
                    </Table>
                </TableContainer>
            )}

            {/* Error */}
            {error && (
                <Alert severity="error" sx={{ mt: 2 }} onClose={() => setError(null)}>
                    {error}
                </Alert>
            )}
        </Box>
    );
};

export default TrainingTab;