import PlayIcon from '@mui/icons-material/PlayArrow';
import RefreshIcon from '@mui/icons-material/Refresh';
import VisibilityIcon from '@mui/icons-material/Visibility';
import VisibilityOffIcon from '@mui/icons-material/VisibilityOff';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Chip from '@mui/material/Chip';
import CircularProgress from '@mui/material/CircularProgress';
import Grid from '@mui/material/Grid';
import SettingsIcon from '@mui/icons-material/Settings';
import Typography from '@mui/material/Typography';
import React from 'react';
import type { FileWatcherStatus } from './Ingestion.types';

interface FileWatcherControlsProps {
    fileWatcherStatus: FileWatcherStatus | null;
    loading: boolean;
    onStart: (autoProcess: boolean) => void;
    onStop: () => void;
    onRefreshStatus: () => void;
}

export const FileWatcherControls: React.FC<FileWatcherControlsProps> = ({
    fileWatcherStatus,
    loading,
    onStart,
    onStop,
    onRefreshStatus,
}) => {
    return (
        <Card sx={{ mb: 2, background: 'linear-gradient(135deg, #e8f5e9 0%, #c8e6c9 100%)', border: '1px solid #4CAF50' }}>
            <CardContent sx={{ p: 2 }}>
                <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 1.5 }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
                        <SettingsIcon sx={{ fontSize: 28, color: '#4CAF50' }} />
                        <Box>
                            <Typography variant="subtitle1" fontWeight="600" sx={{ color: '#2E7D32' }}>
                                FileWatcher - Detección Automática
                            </Typography>
                            <Typography variant="caption" color="text.secondary">
                                Monitoreo en tiempo real de archivos nuevos
                            </Typography>
                        </Box>
                    </Box>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                        {fileWatcherStatus && (
                            <>
                                <Chip
                                    icon={fileWatcherStatus.isWatching ? <VisibilityIcon /> : <VisibilityOffIcon />}
                                    label={fileWatcherStatus.isWatching ? 'Activo' : 'Inactivo'}
                                    color={fileWatcherStatus.isWatching ? 'success' : 'default'}
                                    sx={{ fontWeight: 'bold' }}
                                />
                                {fileWatcherStatus.isWatching && fileWatcherStatus.autoProcess && (
                                    <Chip
                                        label="Procesamiento Automático"
                                        color="info"
                                        size="small"
                                    />
                                )}
                            </>
                        )}
                    </Box>
                </Box>
                <Grid container spacing={2}>
                    <Grid item xs={12} sm={6} md={3}>
                        <Button
                            variant="contained"
                            fullWidth
                            color="success"
                            startIcon={loading ? <CircularProgress size={20} /> : <VisibilityIcon />}
                            onClick={() => onStart(false)}
                            disabled={loading || fileWatcherStatus?.isWatching === true}
                            sx={{
                                background: fileWatcherStatus?.isWatching ? 'grey.400' : 'linear-gradient(135deg, #4CAF50 0%, #45a049 100%)',
                                '&:hover': {
                                    background: fileWatcherStatus?.isWatching ? 'grey.400' : 'linear-gradient(135deg, #388E3C 0%, #2E7D32 100%)'
                                }
                            }}
                        >
                            {fileWatcherStatus?.isWatching ? 'Ya está activo' : 'Iniciar FileWatcher'}
                        </Button>
                    </Grid>
                    <Grid item xs={12} sm={6} md={3}>
                        <Button
                            variant="contained"
                            fullWidth
                            color="success"
                            startIcon={loading ? <CircularProgress size={20} /> : <PlayIcon />}
                            onClick={() => onStart(true)}
                            disabled={loading || (fileWatcherStatus?.isWatching === true && fileWatcherStatus?.autoProcess === true)}
                            sx={{
                                background: (fileWatcherStatus?.isWatching === true && fileWatcherStatus?.autoProcess === true) ? 'grey.400' : 'linear-gradient(135deg, #66BB6A 0%, #4CAF50 100%)',
                                '&:hover': {
                                    background: (fileWatcherStatus?.isWatching === true && fileWatcherStatus?.autoProcess === true) ? 'grey.400' : 'linear-gradient(135deg, #4CAF50 0%, #388E3C 100%)'
                                }
                            }}
                        >
                            {fileWatcherStatus?.isWatching && fileWatcherStatus?.autoProcess ? 'Auto-proceso activo' : 'Iniciar con Auto-proceso'}
                        </Button>
                    </Grid>
                    <Grid item xs={12} sm={6} md={3}>
                        <Button
                            variant="outlined"
                            fullWidth
                            color="error"
                            startIcon={loading ? <CircularProgress size={20} /> : <VisibilityOffIcon />}
                            onClick={onStop}
                            disabled={loading || fileWatcherStatus?.isWatching === false}
                            sx={{ borderWidth: 2 }}
                        >
                            Detener FileWatcher
                        </Button>
                    </Grid>
                    <Grid item xs={12} sm={6} md={3}>
                        <Button
                            variant="outlined"
                            fullWidth
                            startIcon={<RefreshIcon />}
                            onClick={onRefreshStatus}
                            disabled={loading}
                            sx={{ borderWidth: 2 }}
                        >
                            Actualizar Estado
                        </Button>
                    </Grid>
                </Grid>
                <Alert severity="info" sx={{ mt: 1.5, py: 0.5 }}>
                    <Typography variant="caption">
                        <strong>FileWatcher:</strong> Detecta archivos nuevos en tiempo real.
                        <strong> Procesamiento automático:</strong> Procesa automáticamente los archivos detectados.
                        <strong> Escaneo periódico:</strong> Se ejecuta cada 6 horas automáticamente.
                    </Typography>
                </Alert>
            </CardContent>
        </Card>
    );
};
