import PlayIcon from '@mui/icons-material/PlayArrow';
import RefreshIcon from '@mui/icons-material/Refresh';
import RestartIcon from '@mui/icons-material/RestartAlt';
import DeleteIcon from '@mui/icons-material/DeleteForever';
import CheckIcon from '@mui/icons-material/CheckCircle';
import BuildIcon from '@mui/icons-material/Build';
import BackupIcon from '@mui/icons-material/Backup';
import StorageIcon from '@mui/icons-material/Storage';
import AssessmentIcon from '@mui/icons-material/Assessment';
import TimelineIcon from '@mui/icons-material/Timeline';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import CircularProgress from '@mui/material/CircularProgress';
import Grid from '@mui/material/Grid';
import Typography from '@mui/material/Typography';
import React from 'react';

interface IngestionActionsProps {
    scanning: boolean;
    processing: boolean;
    forceRescanning: boolean;
    fixingPending: boolean;
    regenerating: boolean;
    regeneratingEvents: boolean;
    backingUp: boolean;
    deletingSessions: boolean;
    purgingData: boolean;
    isViewingAllOrgs: boolean;
    isAdmin: boolean;
    onScanClick: () => void;
    onProcess: () => void;
    onProcessAll: () => void;
    onForceRescanClick: () => void;
    onFixPending: () => void;
    onRegenerateClick: (flow: 'server' | 'stability') => void;
    onBackupDb: () => void;
    onDeleteSessionsClick: () => void;
    onPurgeOrgClick: () => void;
    onPurgeAllOrgsClick: () => void;
    onRefresh: () => void;
}

export const IngestionActions: React.FC<IngestionActionsProps> = ({
    scanning,
    processing,
    forceRescanning,
    fixingPending,
    regenerating,
    regeneratingEvents,
    backingUp,
    deletingSessions,
    purgingData,
    isViewingAllOrgs,
    isAdmin,
    onScanClick,
    onProcess,
    onProcessAll,
    onForceRescanClick,
    onFixPending,
    onRegenerateClick,
    onBackupDb,
    onDeleteSessionsClick,
    onPurgeOrgClick,
    onPurgeAllOrgsClick,
    onRefresh,
}) => {
    const isDisabled = scanning || processing || forceRescanning || deletingSessions || purgingData;

    return (
        <Card sx={{ mb: 2, background: 'linear-gradient(135deg, #f8f9fa 0%, #e9ecef 100%)' }}>
            <CardContent sx={{ p: 2 }}>
                <Typography variant="subtitle1" fontWeight="600" gutterBottom sx={{ display: 'flex', alignItems: 'center', mb: 1.5 }}>
                    <PlayIcon sx={{ mr: 1, color: 'primary.main', fontSize: 20 }} />
                    Acciones de Gestión
                </Typography>

                {!isViewingAllOrgs && (
                    <Box sx={{ mb: 2, p: 1.5, bgcolor: 'action.hover', borderRadius: 1, border: '1px solid', borderColor: 'primary.main' }}>
                        <Button
                            variant="contained"
                            color="primary"
                            size="medium"
                            startIcon={regenerating ? <CircularProgress size={20} color="inherit" /> : <StorageIcon />}
                            onClick={() => onRegenerateClick('server')}
                            disabled={isDisabled || regenerating || regeneratingEvents}
                            sx={{
                                background: 'linear-gradient(135deg, #1976d2 0%, #1565c0 100%)',
                                '&:hover': { background: 'linear-gradient(135deg, #1565c0 0%, #0d47a1 100%)' }
                            }}
                        >
                            {regenerating ? 'Iniciando...' : 'Regenerar todo servidor'}
                        </Button>
                        <Typography variant="caption" color="text.secondary" sx={{ ml: 1, display: 'inline-block' }}>
                            Segmentos, eventos, violaciones y KPIs
                        </Typography>
                        <Button
                            variant="contained"
                            color="secondary"
                            size="medium"
                            startIcon={regenerating ? <CircularProgress size={20} color="inherit" /> : <AssessmentIcon />}
                            onClick={() => onRegenerateClick('stability')}
                            disabled={isDisabled || regenerating || regeneratingEvents}
                            sx={{ ml: 1.5 }}
                        >
                            {regenerating ? 'Iniciando...' : 'Regenerar estabilidad e incidencias'}
                        </Button>
                        <Typography variant="caption" color="text.secondary" sx={{ ml: 0.5, display: 'block', mt: 0.5 }}>
                            Mismo flujo que script recalcular-incidencias-y-kpis (producción)
                        </Typography>
                        <Button
                            variant="outlined"
                            size="medium"
                            startIcon={regeneratingEvents ? <CircularProgress size={20} color="inherit" /> : <TimelineIcon />}
                            onClick={() => onRegenerateClick('stability')}
                            disabled={isDisabled || regenerating || regeneratingEvents}
                            sx={{ ml: 1.5, borderWidth: 2 }}
                        >
                            {regeneratingEvents ? 'Iniciando...' : 'Regenerar eventos (minSamples)'}
                        </Button>
                        <Typography variant="caption" color="text.secondary" sx={{ ml: 1, display: 'block', mt: 0.5 }}>
                            Solo eventos de estabilidad. Descarta episodios &lt;3 muestras.
                        </Typography>
                    </Box>
                )}

                <Grid container spacing={1.5}>
                    <Grid item xs={12} sm={3}>
                        <Button
                            variant="contained"
                            fullWidth
                            size="small"
                            startIcon={scanning ? <CircularProgress size={16} /> : <RefreshIcon />}
                            onClick={onScanClick}
                            disabled={isDisabled}
                            sx={{
                                background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
                                '&:hover': {
                                    background: 'linear-gradient(135deg, #5a6fd8 0%, #6b4190 100%)'
                                }
                            }}
                        >
                            {scanning ? 'Escaneando...' : 'Escaneo Manual'}
                        </Button>
                    </Grid>
                    <Grid item xs={12} sm={3}>
                        <Button
                            variant="contained"
                            fullWidth
                            size="small"
                            color="success"
                            startIcon={processing ? <CircularProgress size={16} /> : <PlayIcon />}
                            onClick={onProcess}
                            disabled={isDisabled}
                            sx={{
                                background: 'linear-gradient(135deg, #4CAF50 0%, #45a049 100%)',
                                '&:hover': {
                                    background: 'linear-gradient(135deg, #388E3C 0%, #2E7D32 100%)'
                                }
                            }}
                        >
                            {processing ? 'Procesando...' : 'Procesar (25 grupos)'}
                        </Button>
                    </Grid>
                    <Grid item xs={12} sm={3}>
                        <Button
                            variant="contained"
                            fullWidth
                            size="small"
                            color="primary"
                            startIcon={processing ? <CircularProgress size={16} /> : <PlayIcon />}
                            onClick={onProcessAll}
                            disabled={isDisabled}
                            sx={{
                                background: 'linear-gradient(135deg, #1976d2 0%, #1565c0 100%)',
                                '&:hover': {
                                    background: 'linear-gradient(135deg, #1565c0 0%, #0d47a1 100%)'
                                }
                            }}
                        >
                            {processing ? 'Procesando...' : 'Procesar todos sin límite'}
                        </Button>
                    </Grid>
                    <Grid item xs={12} sm={3}>
                        <Button
                            variant="outlined"
                            fullWidth
                            size="small"
                            color="secondary"
                            startIcon={regeneratingEvents ? <CircularProgress size={16} /> : <TimelineIcon />}
                            onClick={() => onRegenerateClick('stability')}
                            disabled={isDisabled || regenerating || regeneratingEvents || isViewingAllOrgs}
                            sx={{ borderWidth: 2 }}
                            title={isViewingAllOrgs ? 'Selecciona una organización' : 'Regenera solo eventos de estabilidad (minSamples)'}
                        >
                            {regeneratingEvents ? 'Iniciando...' : 'Reprocesar eventos estabilidad'}
                        </Button>
                    </Grid>
                    <Grid item xs={12} sm={6} md={4}>
                        <Button
                            variant="contained"
                            fullWidth
                            size="small"
                            color="warning"
                            startIcon={forceRescanning ? <CircularProgress size={16} /> : <RestartIcon />}
                            onClick={onForceRescanClick}
                            disabled={isDisabled}
                            sx={{
                                background: 'linear-gradient(135deg, #FF9800 0%, #F57C00 100%)',
                                '&:hover': {
                                    background: 'linear-gradient(135deg, #E65100 0%, #BF360C 100%)'
                                }
                            }}
                        >
                            {forceRescanning ? 'Procesando...' : 'Reprocesar'}
                        </Button>
                    </Grid>
                    <Grid item xs={12} sm={6} md={4}>
                        <Button
                            variant="outlined"
                            fullWidth
                            size="small"
                            color="info"
                            startIcon={fixingPending ? <CircularProgress size={16} /> : <CheckIcon />}
                            onClick={onFixPending}
                            disabled={isDisabled || fixingPending}
                            sx={{ borderWidth: 2 }}
                        >
                            {fixingPending ? 'Corrigiendo...' : 'Corregir Huérfanos'}
                        </Button>
                    </Grid>
                    <Grid item xs={12} sm={6} md={4}>
                        <Button
                            variant="outlined"
                            fullWidth
                            size="small"
                            color="secondary"
                            startIcon={regenerating ? <CircularProgress size={16} /> : <BuildIcon />}
                            onClick={() => onRegenerateClick('server')}
                            disabled={isDisabled || regenerating || regeneratingEvents || isViewingAllOrgs}
                            sx={{ borderWidth: 2 }}
                            title={isViewingAllOrgs ? 'Selecciona una organización' : 'Regenera segmentos, eventos, violaciones y KPIs'}
                        >
                            {regenerating ? 'Iniciando...' : 'Regenerar Datos'}
                        </Button>
                    </Grid>
                    <Grid item xs={12} sm={6} md={4}>
                        <Button
                            variant="outlined"
                            fullWidth
                            size="small"
                            color="primary"
                            startIcon={backingUp ? <CircularProgress size={16} /> : <BackupIcon />}
                            onClick={onBackupDb}
                            disabled={isDisabled || backingUp}
                            sx={{ borderWidth: 2 }}
                            title="Ejecuta pg_dump y guarda en backups/"
                        >
                            {backingUp ? 'Iniciando...' : 'Backup BBDD'}
                        </Button>
                    </Grid>
                    <Grid item xs={12} sm={6} md={4}>
                        <Button
                            variant="contained"
                            fullWidth
                            size="small"
                            color="error"
                            startIcon={deletingSessions ? <CircularProgress size={16} /> : <DeleteIcon />}
                            onClick={onDeleteSessionsClick}
                            disabled={isDisabled}
                            sx={{
                                background: 'linear-gradient(135deg, #f44336 0%, #d32f2f 100%)',
                                '&:hover': {
                                    background: 'linear-gradient(135deg, #d32f2f 0%, #c62828 100%)'
                                }
                            }}
                        >
                            {deletingSessions ? 'Borrando...' : 'Borrar Sesiones'}
                        </Button>
                    </Grid>
                </Grid>

                <Box sx={{ mt: 2, p: 1.5, bgcolor: 'error.50', borderRadius: 1, border: '2px solid', borderColor: 'error.main' }}>
                    <Typography variant="subtitle2" color="error.main" fontWeight="700" sx={{ mb: 1 }}>
                        Purgar datos (subir desde cero)
                    </Typography>
                    <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1.5 }}>
                        Borra sesiones, mediciones, eventos, segmentos, violaciones y KPIs. Conserva vehículos, usuarios y configuración. Los archivos locales NO se tocan.
                    </Typography>
                    <Box sx={{ display: 'flex', gap: 1.5, flexWrap: 'wrap' }}>
                        <Button
                            variant="contained"
                            color="error"
                            size="medium"
                            startIcon={purgingData ? <CircularProgress size={20} color="inherit" /> : <DeleteIcon />}
                            onClick={onPurgeOrgClick}
                            disabled={isDisabled || purgingData || isViewingAllOrgs}
                            sx={{
                                background: 'linear-gradient(135deg, #e53935 0%, #c62828 100%)',
                                '&:hover': { background: 'linear-gradient(135deg, #c62828 0%, #b71c1c 100%)' }
                            }}
                        >
                            {purgingData ? 'Purgando...' : 'Purgar organización actual'}
                        </Button>
                        {isAdmin && (
                            <Button
                                variant="contained"
                                color="error"
                                size="medium"
                                startIcon={purgingData ? <CircularProgress size={20} color="inherit" /> : <DeleteIcon />}
                                onClick={onPurgeAllOrgsClick}
                                disabled={isDisabled || purgingData}
                                sx={{
                                    background: 'linear-gradient(135deg, #b71c1c 0%, #880e4f 100%)',
                                    '&:hover': { background: 'linear-gradient(135deg, #880e4f 0%, #4a148c 100%)' }
                                }}
                            >
                                {purgingData ? 'Purgando...' : 'Purgar TODAS las organizaciones'}
                            </Button>
                        )}
                    </Box>
                </Box>

                <Box sx={{ mt: 1.5, display: 'flex', justifyContent: 'flex-end' }}>
                    <Button
                        variant="outlined"
                        size="small"
                        startIcon={<RefreshIcon />}
                        onClick={onRefresh}
                        disabled={isDisabled}
                    >
                        Actualizar Datos
                    </Button>
                </Box>
            </CardContent>
        </Card>
    );
};
