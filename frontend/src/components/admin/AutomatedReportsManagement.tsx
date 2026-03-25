import EmailIcon from '@mui/icons-material/Email';
import PlayIcon from '@mui/icons-material/PlayArrow';
import RefreshIcon from '@mui/icons-material/Refresh';
import ScheduleIcon from '@mui/icons-material/Schedule';
import SettingsIcon from '@mui/icons-material/Settings';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Chip from '@mui/material/Chip';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import FormControl from '@mui/material/FormControl';
import Grid from '@mui/material/Grid';
import IconButton from '@mui/material/IconButton';
import InputLabel from '@mui/material/InputLabel';
import MenuItem from '@mui/material/MenuItem';
import Paper from '@mui/material/Paper';
import Select from '@mui/material/Select';
import Switch from '@mui/material/Switch';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import TextField from '@mui/material/TextField';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import React, { memo, useEffect, useState } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { apiService } from '../../services/api';
import { logger } from '../../utils/logger';

interface AutomatedReportsConfig {
    organizationId: string;
    automatedReportsEnabled: boolean;
    automatedReportsFrequency: 'weekly' | 'monthly';
    automatedReportsRecipients: string[];
    automatedReportsLastSent?: string;
}

interface ScheduledTask {
    id: string;
    name: string;
    cronExpression: string;
    enabled: boolean;
    lastRun?: string;
    nextRun?: string;
    errorCount: number;
    maxRetries: number;
}

const AutomatedReportsManagement: React.FC = () => {
    const { user } = useAuth();

    const [config, setConfig] = useState<AutomatedReportsConfig | null>(null);
    const [schedulerStatus, setSchedulerStatus] = useState<ScheduledTask[]>([]);
    const [loading, setLoading] = useState(true);
    const [configLoaded, setConfigLoaded] = useState(false);
    const [saving, setSaving] = useState(false);
    const [testing, setTesting] = useState(false);
    const [testingAuto, setTestingAuto] = useState(false);
    const [executing, setExecuting] = useState<string | null>(null);

    // Estados del formulario
    const [enabled, setEnabled] = useState(false);
    const [frequency, setFrequency] = useState<'weekly' | 'monthly'>('weekly');
    const [recipients, setRecipients] = useState<string>('');
    const [showTestDialog, setShowTestDialog] = useState(false);
    const [alert, setAlert] = useState<{
        type: 'success' | 'error' | 'info';
        message: string;
    } | null>(null);

    // Cargar configuración inicial
    useEffect(() => {
        loadConfig();
        loadSchedulerStatus();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- mount-only init
    }, []);

    if (process.env.NODE_ENV === 'development') {
        logger.debug('🚀 AutomatedReportsManagement se está renderizando', { user });
    }

    // Verificación de permisos - Solo administradores (después de todos los hooks)
    if (!user) {
        if (process.env.NODE_ENV === 'development') {
            logger.debug('⚠️ AutomatedReportsManagement: Usuario no cargado aún');
        }
        return (
            <Box sx={{ textAlign: 'center', py: 4 }}>
                <Typography variant="h6" color="warning">
                    Cargando usuario...
                </Typography>
                <Typography variant="body2" color="text.secondary">
                    Verificando permisos de acceso.
                </Typography>
            </Box>
        );
    }

    // Determinar permisos según el rol
    const isAdmin = user.role?.toUpperCase() === 'ADMIN';
    const isManager = user.role?.toUpperCase() === 'MANAGER';
    const canConfigure = isAdmin; // Solo administradores pueden configurar reportes
    const canSendTest = isAdmin; // Solo administradores pueden enviar reportes de prueba

    if (process.env.NODE_ENV === 'development') {
        logger.debug('✅ AutomatedReportsManagement: Usuario validado', {
            role: user.role,
            isAdmin,
            isManager,
            canConfigure,
            canSendTest
        });
    }

    const loadConfig = async () => {
        if (configLoaded) return; // Prevenir llamadas múltiples después de la carga inicial

        setConfigLoaded(true); // Marcar como que se está cargando
        try {
            const response = await apiService.get<AutomatedReportsConfig>('/api/automated-reports/config');
            if (process.env.NODE_ENV === 'development') {
                logger.debug('Config response:', response.data);
            }

            if (response.data) {
                const configData = response.data as AutomatedReportsConfig;
                setConfig(configData);
                setEnabled(configData.automatedReportsEnabled ?? false);
                setFrequency(configData.automatedReportsFrequency ?? 'weekly');
                setRecipients(configData.automatedReportsRecipients?.join(', ') ?? '');
            } else {
                // No configuration exists yet, set defaults
                setConfig(null);
                setEnabled(false);
                setFrequency('weekly');
                setRecipients('');
            }
        } catch (error) {
            logger.error('Error cargando configuración', error);
            // Set defaults on error
            setConfig(null);
            setEnabled(false);
            setFrequency('weekly');
            setRecipients('');
        } finally {
            setLoading(false); // Ocultar indicador de carga una vez completada
        }
    };

    const loadSchedulerStatus = async () => {
        try {
            const response = await apiService.get<{ data?: { tasks?: ScheduledTask[] } }>('/api/automated-reports/scheduler/status');
            logger.debug('Scheduler response:', response.data);
            setSchedulerStatus(response.data?.data?.tasks ?? []);
        } catch (error) {
            logger.error('Error cargando estado del scheduler', error);
            setSchedulerStatus([]); // Set empty array on error
        }
    };

    const handleSaveConfig = async () => {
        setSaving(true);
        setAlert(null);

        try {
            // Validar emails
            const emailList = recipients.split(',').map(email => email.trim()).filter(email => email);
            const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

            for (const email of emailList) {
                if (!emailRegex.test(email)) {
                    throw new Error(`Email inválido: ${email}`);
                }
            }

            if (enabled && emailList.length === 0) {
                throw new Error('Debe especificar al menos un destinatario');
            }

            const configData = {
                enabled,
                frequency,
                recipients: emailList
            };

            const response = await apiService.put<AutomatedReportsConfig>('/api/automated-reports/config', configData);

            // Actualizar estado local con la configuración guardada
            if (response.data) {
                const savedConfig = response.data as AutomatedReportsConfig;
                setConfig(savedConfig);
                setEnabled(savedConfig.automatedReportsEnabled ?? false);
                setFrequency(savedConfig.automatedReportsFrequency ?? 'weekly');
                setRecipients(savedConfig.automatedReportsRecipients?.join(', ') ?? '');
            }

            setAlert({
                type: 'success',
                message: 'Configuración guardada exitosamente'
            });

        } catch (error: unknown) {
            logger.error('Error guardando configuración', error);
            setAlert({
                type: 'error',
                message: error instanceof Error ? error.message : 'Error al guardar la configuración'
            });
        } finally {
            setSaving(false);
        }
    };

    const handleSendTestReport = async () => {
        setTesting(true);
        setAlert(null);

        try {
            await apiService.post('/api/automated-reports/test');

            setAlert({
                type: 'success',
                message: 'Reporte de prueba enviado exitosamente a su email'
            });

            setShowTestDialog(false);

        } catch (error: unknown) {
            logger.error('Error enviando reporte de prueba', error);
            setAlert({
                type: 'error',
                message: error instanceof Error ? error.message : 'Error al enviar el reporte de prueba'
            });
        } finally {
            setTesting(false);
        }
    };

    const handleSendTestAutoReport = async () => {
        setTestingAuto(true);
        setAlert(null);

        try {
            const response = await apiService.post('/api/automated-reports/test-auto');

            setAlert({
                type: 'success',
                message: `Reporte automático enviado exitosamente a ${(response.data as { recipients?: unknown[] })?.recipients?.length ?? 0} destinatarios`
            });

        } catch (error: unknown) {
            logger.error('Error enviando reporte automatico', error);
            setAlert({
                type: 'error',
                message: error instanceof Error ? error.message : 'Error al enviar el reporte automatico'
            });
        } finally {
            setTestingAuto(false);
        }
    };

    const handleExecuteTask = async (taskId: string) => {
        setExecuting(taskId);
        setAlert(null);

        try {
            await apiService.post(`/api/automated-reports/scheduler/${taskId}/execute`);

            setAlert({
                type: 'success',
                message: `Tarea ${taskId} ejecutada exitosamente`
            });

            await loadSchedulerStatus(); // Recargar estado

        } catch (error: unknown) {
            logger.error('Error ejecutando tarea', error);
            setAlert({
                type: 'error',
                message: error instanceof Error ? error.message : `Error al ejecutar la tarea ${taskId}`
            });
        } finally {
            setExecuting(null);
        }
    };

    const formatDate = (dateString: string) => {
        if (!dateString) return 'Nunca';
        try {
            return new Date(dateString).toLocaleString('es-ES');
        } catch {
            return dateString;
        }
    };

    const getTaskStatusColor = (task: ScheduledTask) => {
        if (!task.enabled) return 'default';
        if (task.errorCount > 0) return 'error';
        return 'success';
    };

    const getTaskStatusText = (task: ScheduledTask) => {
        if (!task.enabled) return 'Deshabilitada';
        if (task.errorCount >= task.maxRetries) return 'Error permanente';
        if (task.errorCount > 0) return 'Con errores';
        return 'Activa';
    };

    if (loading) {
        return (
            <Box display="flex" justifyContent="center" alignItems="center" minHeight="200px">
                <Typography>Cargando configuración...</Typography>
            </Box>
        );
    }

    return (
        <Box sx={{ maxWidth: 1200, mx: 'auto', p: 3 }}>
            <Typography variant="h4" gutterBottom sx={{ mb: 1 }}>
                📧 Reportes Ejecutivos Automatizados
            </Typography>

            {/* Información de permisos */}
            <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
                Tu rol: <strong>{user.role}</strong> |
                {canConfigure ? ' ✅ Puedes configurar reportes' : ' 👁️ Solo lectura - contacta al administrador para modificar la configuración'}
            </Typography>

            {!canConfigure && (
                <Alert severity="info" sx={{ mb: 3 }}>
                    <strong>Modo de solo lectura:</strong> Puedes ver la configuración actual y el estado del programador,
                    pero solo los administradores pueden modificar la configuración de reportes automatizados.
                </Alert>
            )}

            {alert && (
                <Alert severity={alert.type} sx={{ mb: 3 }}>
                    {alert.message}
                </Alert>
            )}

            <Grid container spacing={3}>
                {/* Configuración de Reportes */}
                <Grid item xs={12} md={6}>
                    <Card>
                        <CardContent>
                            <Typography variant="h6" gutterBottom sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                                <SettingsIcon />
                                Configuración de Reportes
                            </Typography>

                            <Box sx={{ mt: 2 }}>
                                <Box sx={{ display: 'flex', alignItems: 'center', mb: 2 }}>
                                    <Typography variant="body1" sx={{ flex: 1 }}>
                                        Habilitar reportes automatizados
                                    </Typography>
                                    <Switch
                                        checked={enabled}
                                        onChange={(e) => setEnabled(e.target.checked)}
                                        disabled={!canConfigure}
                                    />
                                </Box>

                                {enabled && (
                                    <>
                                        <FormControl fullWidth sx={{ mb: 2 }}>
                                            <InputLabel>Frecuencia</InputLabel>
                                            <Select
                                                value={frequency}
                                                onChange={(e) => setFrequency(e.target.value as 'weekly' | 'monthly')}
                                                label="Frecuencia"
                                                disabled={!canConfigure}
                                            >
                                                <MenuItem value="weekly">Semanal (Lunes 9:00 AM)</MenuItem>
                                                <MenuItem value="monthly">Mensual (1ro del mes 9:00 AM)</MenuItem>
                                            </Select>
                                        </FormControl>

                                        <TextField
                                            fullWidth
                                            label="Destinatarios (separados por coma)"
                                            value={recipients}
                                            onChange={(e) => setRecipients(e.target.value)}
                                            placeholder="ejemplo@email.com, otro@email.com"
                                            helperText="Los reportes se enviarán a estos emails"
                                            sx={{ mb: 2 }}
                                            disabled={!canConfigure}
                                        />
                                    </>
                                )}

                                <Box sx={{ display: 'flex', gap: 1, mt: 2 }}>
                                    <Button
                                        variant="contained"
                                        onClick={handleSaveConfig}
                                        disabled={saving || !canConfigure}
                                        fullWidth
                                    >
                                        {saving ? 'Guardando...' : 'Guardar Configuración'}
                                    </Button>

                                    {enabled && canSendTest && (
                                        <>
                                            <Button
                                                variant="outlined"
                                                onClick={() => setShowTestDialog(true)}
                                                disabled={testing}
                                            >
                                                <EmailIcon sx={{ mr: 1 }} />
                                                Probar Manual
                                            </Button>

                                            <Button
                                                variant="contained"
                                                color="secondary"
                                                onClick={handleSendTestAutoReport}
                                                disabled={testingAuto}
                                            >
                                                <EmailIcon sx={{ mr: 1 }} />
                                                {testingAuto ? 'Enviando...' : 'Probar Automático'}
                                            </Button>
                                        </>
                                    )}
                                </Box>
                            </Box>
                        </CardContent>
                    </Card>
                </Grid>

                {/* Estado del Sistema */}
                <Grid item xs={12} md={6}>
                    <Card>
                        <CardContent>
                            <Typography variant="h6" gutterBottom sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                                <ScheduleIcon />
                                Estado del Programador
                            </Typography>

                            <Box sx={{ mt: 2 }}>
                                <TableContainer component={Paper} variant="outlined">
                                    <Table size="small">
                                        <TableHead>
                                            <TableRow>
                                                <TableCell>Tarea</TableCell>
                                                <TableCell>Estado</TableCell>
                                                <TableCell>Próxima</TableCell>
                                                <TableCell>Acciones</TableCell>
                                            </TableRow>
                                        </TableHead>
                                        <TableBody>
                                            {schedulerStatus.map((task) => (
                                                <TableRow key={task.id}>
                                                    <TableCell>
                                                        <Box>
                                                            <Typography variant="body2" fontWeight="medium">
                                                                {task.name}
                                                            </Typography>
                                                            <Typography variant="caption" color="text.secondary">
                                                                {task.cronExpression}
                                                            </Typography>
                                                        </Box>
                                                    </TableCell>
                                                    <TableCell>
                                                        <Chip
                                                            label={getTaskStatusText(task)}
                                                            color={getTaskStatusColor(task)}
                                                            size="small"
                                                        />
                                                    </TableCell>
                                                    <TableCell>
                                                        <Typography variant="caption">
                                                            {formatDate(task.nextRun || '')}
                                                        </Typography>
                                                    </TableCell>
                                                    <TableCell>
                                                        <Tooltip title={canConfigure ? "Ejecutar ahora" : "Solo administradores pueden ejecutar tareas"}>
                                                            <IconButton
                                                                size="small"
                                                                onClick={() => handleExecuteTask(task.id)}
                                                                disabled={executing === task.id || !canConfigure}
                                                            >
                                                                {executing === task.id ? (
                                                                    <RefreshIcon sx={{ animation: 'spin 1s linear infinite' }} />
                                                                ) : (
                                                                    <PlayIcon />
                                                                )}
                                                            </IconButton>
                                                        </Tooltip>
                                                    </TableCell>
                                                </TableRow>
                                            ))}
                                        </TableBody>
                                    </Table>
                                </TableContainer>

                                <Button
                                    startIcon={<RefreshIcon />}
                                    onClick={loadSchedulerStatus}
                                    sx={{ mt: 2 }}
                                    size="small"
                                    disabled={!canConfigure}
                                >
                                    Actualizar Estado
                                </Button>
                            </Box>
                        </CardContent>
                    </Card>
                </Grid>

                {/* Información del Último Reporte */}
                {config?.automatedReportsLastSent && (
                    <Grid item xs={12}>
                        <Card>
                            <CardContent>
                                <Typography variant="h6" gutterBottom>
                                    📊 Último Reporte Enviado
                                </Typography>
                                <Typography>
                                    <strong>Fecha:</strong> {formatDate(config.automatedReportsLastSent)}
                                </Typography>
                                <Typography sx={{ mt: 1 }}>
                                    <strong>Frecuencia:</strong> {config.automatedReportsFrequency === 'weekly' ? 'Semanal' : 'Mensual'}
                                </Typography>
                                <Typography sx={{ mt: 1 }}>
                                    <strong>Destinatarios:</strong> {config.automatedReportsRecipients?.join(', ') || 'Ninguno'}
                                </Typography>
                            </CardContent>
                        </Card>
                    </Grid>
                )}
            </Grid>

            {/* Diálogo de Confirmación para Reporte de Prueba */}
            <Dialog open={showTestDialog} onClose={() => setShowTestDialog(false)}>
                <DialogTitle>Enviar Reporte de Prueba</DialogTitle>
                <DialogContent>
                    <Typography>
                        Se enviará un reporte semanal de prueba a su dirección de email: <strong>{user?.email}</strong>
                    </Typography>
                    <Typography variant="body2" sx={{ mt: 1, color: 'text.secondary' }}>
                        Este reporte contendrá datos reales del período actual y servirá para verificar que la configuración funciona correctamente.
                    </Typography>
                </DialogContent>
                <DialogActions>
                    <Button onClick={() => setShowTestDialog(false)}>Cancelar</Button>
                    <Button
                        onClick={handleSendTestReport}
                        variant="contained"
                        disabled={testing}
                    >
                        {testing ? 'Enviando...' : 'Enviar Reporte de Prueba'}
                    </Button>
                </DialogActions>
            </Dialog>
        </Box>
    );
};

export default memo(AutomatedReportsManagement);