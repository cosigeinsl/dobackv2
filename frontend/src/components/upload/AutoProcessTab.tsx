import AssessmentIcon from '@mui/icons-material/Assessment';
import AutoAwesomeIcon from '@mui/icons-material/AutoAwesome';
import BarChartIcon from '@mui/icons-material/BarChart';
import DeleteIcon from '@mui/icons-material/Delete';
import PlayArrowIcon from '@mui/icons-material/PlayArrow';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Chip from '@mui/material/Chip';
import CircularProgress from '@mui/material/CircularProgress';
import Divider from '@mui/material/Divider';
import Grid from '@mui/material/Grid';
import LinearProgress from '@mui/material/LinearProgress';
import Paper from '@mui/material/Paper';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import Typography from '@mui/material/Typography';
import React, { useState } from 'react';
import { useFileProcessing } from '../../hooks/useFileProcessing';
import { apiService } from '../../services/api';
import { logger } from '../../utils/logger';
import { SimpleProcessingReport } from '../SimpleProcessingReport';
import { UploadConfigPanel } from '../UploadConfigPanel';

interface AutoProcessTabProps {
    canManageDatabase?: boolean;
    isAdmin?: boolean;
    onProcessComplete?: () => void;
}

export const AutoProcessTab: React.FC<AutoProcessTabProps> = ({
    canManageDatabase = false,
    isAdmin = false,
    onProcessComplete
}) => {
    const [showReportModal, setShowReportModal] = useState(false);
    const [showCleanDBConfirmation, setShowCleanDBConfirmation] = useState(false);
    const [isCleaningDB, setIsCleaningDB] = useState(false);
    const [recentSessions, setRecentSessions] = useState<any[]>([]);

    const {
        isProcessingAuto,
        autoProcessProgress,
        autoProcessResults,
        autoProcessError,
        isRegeneratingEvents,
        startAutoProcess,
        viewLastReport,
        regenerateEvents,
        clearProcessingState
    } = useFileProcessing();

    const fetchRecentSessions = async () => {
        try {
            const response = await apiService.get('/api/upload/recent-sessions');
            if (response.success && response.data) {
                setRecentSessions((response.data as any).sessions || []);
            } else {
                setRecentSessions([]);
            }
        } catch (error) {
            logger.error('Error obteniendo sesiones recientes:', error);
            setRecentSessions([]);
        }
    };

    React.useEffect(() => {
        fetchRecentSessions();
    }, []);

    const handleAutoProcess = async () => {
        await startAutoProcess();
        fetchRecentSessions();
        if (onProcessComplete) {
            onProcessComplete();
        }
    };

    const handleViewLastReport = async () => {
        const report = await viewLastReport();
        if (report) {
            setShowReportModal(true);
        }
    };

    const handleRegenerateEvents = async () => {
        const result = await regenerateEvents();
        if (result?.success) {
            fetchRecentSessions();
        }
    };

    const handleCleanDatabase = async () => {
        try {
            setIsCleaningDB(true);
            logger.warn('🧹 Limpiando base de datos de la organización...');

            const response = await apiService.post('/api/clean-all-sessions', {});

            if (response.success) {
                logger.info('✅ Base de datos limpiada correctamente', response.data);
                clearProcessingState();
                alert('✅ Base de datos limpiada exitosamente');
                fetchRecentSessions();
            } else {
                throw new Error(response.error || 'Error limpiando la base de datos');
            }
        } catch (error: any) {
            const errorMessage = error?.response?.data?.error || error?.message || 'Error limpiando base de datos';
            logger.error('Error limpiando base de datos:', error);
            alert(`❌ Error al limpiar base de datos: ${errorMessage}`);
        } finally {
            setIsCleaningDB(false);
            setShowCleanDBConfirmation(false);
        }
    };

    const getFileTypeColor = (type: string) => {
        switch (type.toLowerCase()) {
            case 'estabilidad': return 'primary';
            case 'gps': return 'success';
            case 'rotativo': return 'secondary';
            case 'can': return 'warning';
            default: return 'default';
        }
    };

    return (
        <>
            <Typography variant="h5" gutterBottom>
                Procesamiento Automático de CMadrid
            </Typography>
            <Typography variant="body1" color="text.secondary" sx={{ mb: 4 }}>
                Procesa automáticamente todos los archivos de los 3 vehículos (DOBACK024, DOBACK027, DOBACK028) con detección de eventos y filtrado inteligente
            </Typography>

            {/* Información del sistema */}
            <Card sx={{ mb: 4 }}>
                <CardContent>
                    <Box sx={{ display: 'flex', alignItems: 'center', mb: 2 }}>
                        <AutoAwesomeIcon sx={{ mr: 1, color: 'primary.main' }} />
                        <Typography variant="h6">
                            Sistema Automático
                        </Typography>
                    </Box>
                    <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                        El sistema procesará automáticamente:
                    </Typography>
                    <Box component="ul" sx={{ pl: 2, mb: 2 }}>
                        <li><strong>21 conjuntos completos</strong> (3 vehículos × 7 fechas)</li>
                        <li><strong>Filtrado inteligente</strong>: Solo sesiones ≥5 min con GPS válido</li>
                        <li><strong>Detección de eventos</strong>: Estable (≥60%), Correcta (50-60%), Inestable (&lt;50%)</li>
                        <li><strong>Correlación GPS</strong>: Eventos con ubicación exacta</li>
                        <li><strong>Callejeado 300m</strong>: Rutas realistas sin saltos GPS</li>
                    </Box>
                    <Alert severity="info" sx={{ mb: 2 }}>
                        <strong>Tiempo estimado:</strong> 5-10 minutos para procesar todos los archivos
                    </Alert>
                </CardContent>
            </Card>

            {/* ⚙️ PANEL DE CONFIGURACIÓN */}
            <UploadConfigPanel onConfigChange={(config) => {
                logger.info('Configuración actualizada', config);
            }} />

            {/* Controles */}
            <Card sx={{ mb: 4 }}>
                <CardContent>
                    <Typography variant="h6" gutterBottom>
                        Controles de Procesamiento
                    </Typography>
                    <Box sx={{ display: 'flex', gap: 2, mb: 3, flexWrap: 'wrap' }}>
                        {canManageDatabase && (
                            <Button
                                variant="outlined"
                                color="warning"
                                onClick={() => setShowCleanDBConfirmation(true)}
                                disabled={isProcessingAuto || isRegeneratingEvents || isCleaningDB}
                                startIcon={<DeleteIcon />}
                            >
                                {isCleaningDB ? 'Limpiando...' : 'Limpiar Base de Datos'}
                            </Button>
                        )}
                        {isAdmin && (
                            <Button
                                variant="outlined"
                                color="info"
                                onClick={handleRegenerateEvents}
                                disabled={isProcessingAuto || isRegeneratingEvents}
                                startIcon={isRegeneratingEvents ? <CircularProgress size={20} /> : <AutoAwesomeIcon />}
                            >
                                {isRegeneratingEvents ? 'Regenerando...' : 'Regenerar Eventos'}
                            </Button>
                        )}
                        <Button
                            variant="contained"
                            color="primary"
                            onClick={handleAutoProcess}
                            disabled={isProcessingAuto || isRegeneratingEvents}
                            startIcon={isProcessingAuto ? <CircularProgress size={20} /> : <PlayArrowIcon />}
                            size="large"
                        >
                            {isProcessingAuto ? 'Procesando...' : 'Iniciar Procesamiento Automático'}
                        </Button>
                        <Button
                            variant="outlined"
                            color="success"
                            onClick={handleViewLastReport}
                            disabled={isProcessingAuto}
                            startIcon={<AssessmentIcon />}
                            size="large"
                        >
                            Ver Último Reporte
                        </Button>
                    </Box>

                    {/* Barra de progreso */}
                    {isProcessingAuto && (
                        <Box sx={{ mb: 3 }}>
                            <Typography variant="body2" gutterBottom>
                                Procesando archivos... {autoProcessProgress}%
                            </Typography>
                            <LinearProgress
                                variant="determinate"
                                value={autoProcessProgress}
                                sx={{ height: 8, borderRadius: 4 }}
                            />
                        </Box>
                    )}

                    {/* Errores */}
                    {autoProcessError && (
                        <Alert severity="error" sx={{ mb: 3 }}>
                            <strong>Error:</strong> {autoProcessError}
                        </Alert>
                    )}

                    {/* Resultados */}
                    {autoProcessResults && (
                        <Card variant="outlined">
                            <CardContent>
                                <Typography variant="h6" gutterBottom color="success.main">
                                    ✅ Procesamiento Completado
                                </Typography>

                                <Grid container spacing={3}>
                                    <Grid item xs={12} md={6}>
                                        <Paper sx={{ p: 2, textAlign: 'center' }}>
                                            <Typography variant="h4" color="success.main">
                                                {autoProcessResults.totalSaved}
                                            </Typography>
                                            <Typography variant="body2">
                                                Sesiones Guardadas
                                            </Typography>
                                        </Paper>
                                    </Grid>
                                    <Grid item xs={12} md={6}>
                                        <Paper sx={{ p: 2, textAlign: 'center' }}>
                                            <Typography variant="h4" color="warning.main">
                                                {autoProcessResults.totalSkipped}
                                            </Typography>
                                            <Typography variant="body2">
                                                Sesiones Descartadas
                                            </Typography>
                                        </Paper>
                                    </Grid>
                                </Grid>

                                <Divider sx={{ my: 3 }} />

                                <Typography variant="h6" gutterBottom>
                                    Detalle por Vehículo
                                </Typography>
                                <TableContainer component={Paper} variant="outlined">
                                    <Table>
                                        <TableHead>
                                            <TableRow>
                                                <TableCell>Vehículo</TableCell>
                                                <TableCell>Fecha</TableCell>
                                                <TableCell>Guardadas</TableCell>
                                                <TableCell>Descartadas</TableCell>
                                                <TableCell>Estado</TableCell>
                                            </TableRow>
                                        </TableHead>
                                        <TableBody>
                                            {(autoProcessResults?.results || []).map((result: any, index: number) => (
                                                <TableRow key={(result as { vehicleId?: string }).vehicleId ? `result-${(result as { vehicleId: string }).vehicleId}-${index}` : `result-${index}`}>
                                                    <TableCell>
                                                        <Typography variant="subtitle2" fontWeight="bold">
                                                            {result.vehicle}
                                                        </Typography>
                                                    </TableCell>
                                                    <TableCell>{result.date}</TableCell>
                                                    <TableCell>
                                                        <Chip
                                                            label={result.savedSessions || 0}
                                                            color="success"
                                                            size="small"
                                                        />
                                                    </TableCell>
                                                    <TableCell>
                                                        <Chip
                                                            label={result.skippedSessions || 0}
                                                            color="warning"
                                                            size="small"
                                                        />
                                                    </TableCell>
                                                    <TableCell>
                                                        {result.error ? (
                                                            <Chip
                                                                label="Error"
                                                                color="error"
                                                                size="small"
                                                                title={result.error}
                                                            />
                                                        ) : (
                                                            <Chip
                                                                label="Completado"
                                                                color="success"
                                                                size="small"
                                                            />
                                                        )}
                                                    </TableCell>
                                                </TableRow>
                                            ))}
                                        </TableBody>
                                    </Table>
                                </TableContainer>
                            </CardContent>
                        </Card>
                    )}
                </CardContent>
            </Card>

            {/* Sesiones Recientes */}
            {recentSessions.length > 0 && (
                <Card>
                    <CardContent>
                        <Box sx={{ display: 'flex', alignItems: 'center', mb: 2 }}>
                            <BarChartIcon sx={{ mr: 1 }} />
                            <Typography variant="h6">Sesiones Recién Creadas</Typography>
                        </Box>
                        <TableContainer component={Paper}>
                            <Table size="small">
                                <TableHead>
                                    <TableRow>
                                        <TableCell>Vehículo</TableCell>
                                        <TableCell>Tipo</TableCell>
                                        <TableCell>Sesión</TableCell>
                                        <TableCell>Inicio</TableCell>
                                        <TableCell>Mediciones</TableCell>
                                        <TableCell>Estado</TableCell>
                                    </TableRow>
                                </TableHead>
                                <TableBody>
                                    {(recentSessions || []).slice(0, 10).map((session, index) => (
                                        <TableRow key={(session as { id?: string }).id ?? `sess-${index}`}>
                                            <TableCell>
                                                <Typography variant="body2" fontWeight="medium">
                                                    {session.licensePlate}
                                                </Typography>
                                            </TableCell>
                                            <TableCell>
                                                <Chip
                                                    label={session.sessionType || 'N/A'}
                                                    size="small"
                                                    color={getFileTypeColor((session.sessionType || 'unknown').toLowerCase()) as any}
                                                />
                                            </TableCell>
                                            <TableCell>{session.sessionNumber}</TableCell>
                                            <TableCell>
                                                {new Date(session.startTime).toLocaleString()}
                                            </TableCell>
                                            <TableCell>{(session.totalMeasurements || 0).toLocaleString()}</TableCell>
                                            <TableCell>
                                                <Chip
                                                    label={session.status || 'N/A'}
                                                    size="small"
                                                    color={session.status === 'completed' ? 'success' : 'default'}
                                                />
                                            </TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        </TableContainer>
                    </CardContent>
                </Card>
            )}

            {/* Modal de Reporte Detallado */}
            <SimpleProcessingReport
                open={showReportModal}
                onClose={() => setShowReportModal(false)}
                results={autoProcessResults}
            />

            {/* Modal de Confirmación de Limpieza BD */}
            {showCleanDBConfirmation && (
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
                    onClick={() => setShowCleanDBConfirmation(false)}
                >
                    <Card sx={{ maxWidth: 500, m: 2 }} onClick={(e) => e.stopPropagation()}>
                        <CardContent>
                            <Typography variant="h6" color="warning" gutterBottom>
                                ⚠️ Confirmar Limpieza de Base de Datos
                            </Typography>
                            <Typography variant="body2" sx={{ mb: 3 }}>
                                Esta acción eliminará todas las sesiones de tu organización. ¿Estás seguro?
                            </Typography>
                            <Box sx={{ display: 'flex', gap: 2, justifyContent: 'flex-end' }}>
                                <Button
                                    variant="outlined"
                                    onClick={() => setShowCleanDBConfirmation(false)}
                                >
                                    Cancelar
                                </Button>
                                <Button
                                    variant="contained"
                                    color="warning"
                                    onClick={handleCleanDatabase}
                                    disabled={isCleaningDB}
                                >
                                    {isCleaningDB ? 'Limpiando...' : 'Confirmar'}
                                </Button>
                            </Box>
                        </CardContent>
                    </Card>
                </Box>
            )}
        </>
    );
};
