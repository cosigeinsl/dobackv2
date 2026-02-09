import AutoAwesomeIcon from '@mui/icons-material/AutoAwesome';
import UploadIcon from '@mui/icons-material/CloudUpload';
import DeleteIcon from '@mui/icons-material/Delete';
import ExclamationTriangleIcon from '@mui/icons-material/Warning';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Tab from '@mui/material/Tab';
import Tabs from '@mui/material/Tabs';
import Typography from '@mui/material/Typography';
import React, { useState } from 'react';
import { useAuth } from '../hooks/useAuth';
import { apiService } from '../services/api';
import { authService } from '../services/auth';
import { logger } from '../utils/logger';
import { AutoProcessTab } from './upload/AutoProcessTab';
import { ManualUploadTab } from './upload/ManualUploadTab';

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
            id={`upload-tabpanel-${index}`}
            aria-labelledby={`upload-tab-${index}`}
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

const FileUploadManager: React.FC = () => {
    const { user } = useAuth();
    const currentUser = user ?? authService.getCurrentUser();
    const isAdmin = currentUser?.role === 'ADMIN';
    const isManager = currentUser?.role === 'MANAGER';
    const canManageDatabase = isAdmin || isManager;

    const [currentTab, setCurrentTab] = useState(0);

    // Estados para borrar todos los datos
    const [showDeleteAllConfirmation, setShowDeleteAllConfirmation] = useState(false);
    const [isDeletingAll, setIsDeletingAll] = useState(false);

    // Estados para borrar datos de DOBACK024
    const [showDeleteDoback024Confirmation, setShowDeleteDoback024Confirmation] = useState(false);
    const [isDeletingDoback024, setIsDeletingDoback024] = useState(false);

    const handleTabChange = (_event: React.SyntheticEvent, newValue: number) => {
        setCurrentTab(newValue);
    };

    const handleDeleteAllData = async () => {
        try {
            setIsDeletingAll(true);
            logger.warn('🚨 Iniciando borrado total de datos');

            const response = await apiService.post('/api/admin/delete-all-data', {
                confirmacion: 'ELIMINAR_TODO'
            });

            if (response.success) {
                logger.info('✅ Todos los datos han sido eliminados', response.data);
                alert('✅ Todos los datos han sido eliminados exitosamente');
            } else {
                throw new Error(response.error || 'Error desconocido');
            }

        } catch (error: any) {
            logger.error('❌ Error al eliminar datos:', error);
            const errorMessage = error.response?.data?.error || error.message || 'Error desconocido';
            alert(`❌ Error al eliminar datos: ${errorMessage}`);
        } finally {
            setIsDeletingAll(false);
            setShowDeleteAllConfirmation(false);
        }
    };

    const handleDeleteDoback024Data = async () => {
        try {
            setIsDeletingDoback024(true);
            logger.warn('🚨 Iniciando borrado de datos de DOBACK024');

            const response = await apiService.post('/api/admin/delete-vehicle-data', {
                vehicleIdentifier: 'DOBACK024',
                confirmacion: 'ELIMINAR_VEHICULO'
            });

            if (response.success) {
                logger.info('✅ Datos de DOBACK024 han sido eliminados', response);
                const deleted = (response as any).deleted || {};
                const message = `✅ Todos los datos del vehículo DOBACK024 han sido eliminados exitosamente\n\nEliminados:\n- ${deleted.sessions || 0} sesiones\n- ${deleted.gps || 0} mediciones GPS\n- ${deleted.rotativo || 0} mediciones Rotativo\n- ${deleted.estabilidad || 0} mediciones Estabilidad`;
                alert(message);
            } else {
                throw new Error(response.error || 'Error desconocido');
            }

        } catch (error: any) {
            logger.error('❌ Error al eliminar datos de DOBACK024:', error);
            const errorMessage = error.response?.data?.error || error.message || 'Error desconocido';
            alert(`❌ Error al eliminar datos de DOBACK024: ${errorMessage}`);
        } finally {
            setIsDeletingDoback024(false);
            setShowDeleteDoback024Confirmation(false);
        }
    };

    return (
        <Box sx={{ p: 3, maxWidth: '1400px', mx: 'auto', overflowY: 'auto', height: 'calc(100vh - 100px)' }}>
            {/* Header con título y botón Borrar Todo */}
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
                <Box>
                    <Typography variant="h4" component="h1" gutterBottom>
                        Gestión de Datos de Vehículos
                    </Typography>
                    <Typography variant="body1" color="text.secondary">
                        Sube archivos individuales o procesa automáticamente todos los vehículos de CMadrid
                    </Typography>
                </Box>
                {canManageDatabase && (
                    <Box sx={{ display: 'flex', gap: 2 }}>
                        <Button
                            variant="outlined"
                            color="warning"
                            startIcon={<DeleteIcon />}
                            onClick={() => setShowDeleteDoback024Confirmation(true)}
                            disabled={isDeletingDoback024 || isDeletingAll}
                            sx={{ whiteSpace: 'nowrap' }}
                        >
                            {isDeletingDoback024 ? 'Eliminando...' : 'Borrar DOBACK024'}
                        </Button>
                        <Button
                            variant="outlined"
                            color="error"
                            startIcon={<DeleteIcon />}
                            onClick={() => setShowDeleteAllConfirmation(true)}
                            disabled={isDeletingAll || isDeletingDoback024}
                            sx={{ whiteSpace: 'nowrap' }}
                        >
                            {isDeletingAll ? 'Eliminando...' : 'Borrar Todos los Datos'}
                        </Button>
                    </Box>
                )}
            </Box>

            {/* ✅ NUEVO: Reglas de Correlación */}
            <Card sx={{ mb: 3, bgcolor: 'info.50', border: '1px solid', borderColor: 'info.main' }}>
                <CardContent>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2 }}>
                        <AutoAwesomeIcon color="info" />
                        <Typography variant="h6" fontWeight="bold">
                            📐 Reglas de Correlación de Sesiones
                        </Typography>
                    </Box>

                    <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' }, gap: 2 }}>
                        <Box>
                            <Typography variant="subtitle2" fontWeight="bold" gutterBottom>
                                🔍 Detección de Sesiones:
                            </Typography>
                            <Typography variant="body2" component="div">
                                • Gap &gt; 5 minutos = nueva sesión<br />
                                • Numeración reinicia cada día<br />
                                • Duración mínima: 1 segundo
                            </Typography>
                        </Box>

                        <Box>
                            <Typography variant="subtitle2" fontWeight="bold" gutterBottom>
                                🔗 Correlación de Archivos:
                            </Typography>
                            <Typography variant="body2" component="div">
                                • Umbral: ≤ 120 segundos entre inicios<br />
                                • Requerido: ESTABILIDAD + ROTATIVO<br />
                                • Opcional: GPS (puede faltar)
                            </Typography>
                        </Box>
                    </Box>
                </CardContent>
            </Card>

            {/* Pestañas */}
            <Box sx={{ borderBottom: 1, borderColor: 'divider', mb: 3 }}>
                <Tabs value={currentTab} onChange={handleTabChange} aria-label="upload tabs">
                    <Tab
                        icon={<UploadIcon />}
                        label="Subida Manual"
                        id="upload-tab-0"
                        aria-controls="upload-tabpanel-0"
                    />
                    <Tab
                        icon={<AutoAwesomeIcon />}
                        label="Procesamiento Automático"
                        id="upload-tab-1"
                        aria-controls="upload-tabpanel-1"
                    />
                </Tabs>
            </Box>

            {/* Pestaña 1: Subida Manual */}
            <TabPanel value={currentTab} index={0}>
                <ManualUploadTab />
            </TabPanel>

            {/* Pestaña 2: Procesamiento Automático */}
            <TabPanel value={currentTab} index={1}>
                <AutoProcessTab
                    canManageDatabase={canManageDatabase}
                    isAdmin={isAdmin}
                />
            </TabPanel>

            {/* Modal de Confirmación de Borrado Total */}
            {canManageDatabase && showDeleteAllConfirmation && (
                <Box
                    sx={{
                        position: 'fixed',
                        top: 0,
                        left: 0,
                        right: 0,
                        bottom: 0,
                        bgcolor: 'rgba(0, 0, 0, 0.5)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        zIndex: 9999
                    }}
                    onClick={() => setShowDeleteAllConfirmation(false)}
                >
                    <Card sx={{ maxWidth: 500, m: 2 }} onClick={(e) => e.stopPropagation()}>
                        <CardContent>
                            <Box sx={{ mb: 3, textAlign: 'center' }}>
                                <ExclamationTriangleIcon sx={{ fontSize: 64, color: 'error.main', mb: 2 }} />
                                <Typography variant="h5" color="error" fontWeight="bold" gutterBottom>
                                    ⚠️ ADVERTENCIA: Acción Irreversible
                                </Typography>
                                <Typography variant="body1" sx={{ mb: 2 }}>
                                    Estás a punto de eliminar <strong>TODOS</strong> los datos del sistema:
                                </Typography>
                                <Box component="ul" sx={{ textAlign: 'left', pl: 2 }}>
                                    <li>Todas las sesiones</li>
                                    <li>Todas las mediciones (GPS, Rotativo, Estabilidad)</li>
                                    <li>Todos los eventos de estabilidad</li>
                                    <li>Todas las violaciones de velocidad</li>
                                    <li>Todos los segmentos operacionales</li>
                                </Box>
                                <Typography variant="body2" color="error" sx={{ mt: 2, fontWeight: 'bold' }}>
                                    Esta acción NO se puede deshacer.
                                </Typography>
                            </Box>
                            <Box sx={{ display: 'flex', gap: 2, justifyContent: 'flex-end' }}>
                                <Button
                                    variant="outlined"
                                    onClick={() => setShowDeleteAllConfirmation(false)}
                                >
                                    Cancelar
                                </Button>
                                <Button
                                    variant="contained"
                                    color="error"
                                    onClick={handleDeleteAllData}
                                    disabled={isDeletingAll}
                                >
                                    {isDeletingAll ? 'Eliminando...' : 'ELIMINAR TODO'}
                                </Button>
                            </Box>
                        </CardContent>
                    </Card>
                </Box>
            )}

            {/* Modal de Confirmación de Borrado DOBACK024 */}
            {canManageDatabase && showDeleteDoback024Confirmation && (
                <Box
                    sx={{
                        position: 'fixed',
                        top: 0,
                        left: 0,
                        right: 0,
                        bottom: 0,
                        bgcolor: 'rgba(0, 0, 0, 0.5)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        zIndex: 9999
                    }}
                    onClick={() => setShowDeleteDoback024Confirmation(false)}
                >
                    <Card sx={{ maxWidth: 500, m: 2 }} onClick={(e) => e.stopPropagation()}>
                        <CardContent>
                            <Box sx={{ mb: 3, textAlign: 'center' }}>
                                <ExclamationTriangleIcon sx={{ fontSize: 64, color: 'warning.main', mb: 2 }} />
                                <Typography variant="h5" color="warning" fontWeight="bold" gutterBottom>
                                    ⚠️ Confirmar Eliminación
                                </Typography>
                                <Typography variant="body1" sx={{ mb: 2 }}>
                                    Estás a punto de eliminar todos los datos del vehículo <strong>DOBACK024</strong>:
                                </Typography>
                                <Box component="ul" sx={{ textAlign: 'left', pl: 2 }}>
                                    <li>Todas las sesiones del vehículo</li>
                                    <li>Todas las mediciones (GPS, Rotativo, Estabilidad)</li>
                                    <li>Todos los eventos de estabilidad</li>
                                    <li>Todas las violaciones de velocidad</li>
                                </Box>
                                <Typography variant="body2" color="warning" sx={{ mt: 2, fontWeight: 'bold' }}>
                                    Esta acción NO se puede deshacer.
                                </Typography>
                            </Box>
                            <Box sx={{ display: 'flex', gap: 2, justifyContent: 'flex-end' }}>
                                <Button
                                    variant="outlined"
                                    onClick={() => setShowDeleteDoback024Confirmation(false)}
                                >
                                    Cancelar
                                </Button>
                                <Button
                                    variant="contained"
                                    color="warning"
                                    onClick={handleDeleteDoback024Data}
                                    disabled={isDeletingDoback024}
                                >
                                    {isDeletingDoback024 ? 'Eliminando...' : 'ELIMINAR DOBACK024'}
                                </Button>
                            </Box>
                        </CardContent>
                    </Card>
                </Box>
            )}
        </Box>
    );
};

export default FileUploadManager;
