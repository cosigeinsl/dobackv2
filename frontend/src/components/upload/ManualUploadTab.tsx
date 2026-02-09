import AddIcon from '@mui/icons-material/Add';
import BarChartIcon from '@mui/icons-material/BarChart';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import UploadIcon from '@mui/icons-material/CloudUpload';
import DeleteIcon from '@mui/icons-material/Delete';
import FileTextIcon from '@mui/icons-material/Description';
import DownloadIcon from '@mui/icons-material/Download';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Chip from '@mui/material/Chip';
import CircularProgress from '@mui/material/CircularProgress';
import Grid from '@mui/material/Grid';
import IconButton from '@mui/material/IconButton';
import List from '@mui/material/List';
import ListItem from '@mui/material/ListItem';
import ListItemSecondaryAction from '@mui/material/ListItemSecondaryAction';
import ListItemText from '@mui/material/ListItemText';
import Paper from '@mui/material/Paper';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import Typography from '@mui/material/Typography';
import React, { useRef, useState } from 'react';
import { UploadResult, useFileUpload } from '../../hooks/useFileUpload';
import { useFileValidation } from '../../hooks/useFileValidation';
import { apiService } from '../../services/api';
import { logger } from '../../utils/logger';

interface ManualUploadTabProps {
    onUploadSuccess?: (result: UploadResult) => void;
}

export const ManualUploadTab: React.FC<ManualUploadTabProps> = ({ onUploadSuccess }) => {
    const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
    const [uploadedFiles, setUploadedFiles] = useState<Array<{
        name: string;
        size: number;
        uploadDate: string;
        type: string;
    }>>([]);
    const [analysisData, setAnalysisData] = useState<any>(null);
    const [loadingAnalysis, setLoadingAnalysis] = useState(false);
    const [recentSessions, setRecentSessions] = useState<any[]>([]);

    const { uploading, uploadResult, uploadError, uploadFiles, clearUploadState } = useFileUpload();
    const { validationErrors, validateFiles, clearErrors } = useFileValidation();
    const fileInputRef = useRef<HTMLInputElement>(null);

    const handleFileSelect = (event: React.ChangeEvent<HTMLInputElement>) => {
        const files = Array.from(event.target.files || []);
        if (files.length > 0) {
            clearErrors();
            const validFiles = validateFiles(files);
            setSelectedFiles(prev => [...prev, ...validFiles]);
        }
    };

    const removeFile = (index: number) => {
        setSelectedFiles(prev => prev.filter((_, i) => i !== index));
    };

    const clearAllFiles = () => {
        setSelectedFiles([]);
        clearUploadState();
        clearErrors();
    };

    const handleMultipleUpload = async () => {
        if (selectedFiles.length === 0) return;

        clearErrors();
        const result = await uploadFiles(selectedFiles);

        if (result) {
            setSelectedFiles([]);
            if (fileInputRef.current) {
                fileInputRef.current.value = '';
            }
            fetchUploadedFiles();
            if (onUploadSuccess) {
                onUploadSuccess(result);
            }
        }
    };

    const fetchUploadedFiles = async () => {
        try {
            const response = await apiService.get('/api/upload/files');
            if (response.success && response.data) {
                setUploadedFiles((response.data as any).files || []);
            } else {
                setUploadedFiles([]);
            }
        } catch (error) {
            logger.error('Error obteniendo archivos:', error);
            setUploadedFiles([]);
        }
    };

    const analyzeCMadrid = async () => {
        setLoadingAnalysis(true);
        try {
            const response = await apiService.get('/api/upload/analyze-cmadrid');
            if (response.success && response.data) {
                setAnalysisData((response.data as any).analysis);
            } else {
                setAnalysisData(null);
            }
        } catch (error) {
            logger.error('Error analizando archivos:', error);
            setAnalysisData(null);
        } finally {
            setLoadingAnalysis(false);
        }
    };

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
        fetchUploadedFiles();
        fetchRecentSessions();
    }, []);

    const formatFileSize = (bytes: number) => {
        if (bytes === 0) return '0 Bytes';
        const k = 1024;
        const sizes = ['Bytes', 'KB', 'MB', 'GB'];
        const i = Math.floor(Math.log(bytes) / Math.log(k));
        return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
    };

    const formatDate = (dateString: string) => {
        return new Date(dateString).toLocaleString('es-ES');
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

    const groupFilesByVehicle = (files: File[]) => {
        const groups: { [key: string]: File[] } = {};
        files.forEach(file => {
            const match = file.name.match(/^(ESTABILIDAD|GPS|ROTATIVO)_DOBACK(\d+)_(\d{8})\.txt$/);
            if (match) {
                const vehicleId = `DOBACK${match[2]}`;
                if (!groups[vehicleId]) {
                    groups[vehicleId] = [];
                }
                groups[vehicleId].push(file);
            }
        });
        return groups;
    };

    const fileGroups = groupFilesByVehicle(selectedFiles);

    return (
        <>
            <Typography variant="h5" gutterBottom>
                Subida Manual de Archivos
            </Typography>
            <Typography variant="body1" color="text.secondary" sx={{ mb: 4 }}>
                Sube múltiples archivos de datos de vehículos (Estabilidad, GPS, Rotativo) para procesamiento manual
            </Typography>

            {/* Zona de subida múltiple */}
            <Card sx={{ mb: 4 }}>
                <CardContent>
                    <Box sx={{ display: 'flex', alignItems: 'center', mb: 3 }}>
                        <UploadIcon sx={{ mr: 1 }} />
                        <Typography variant="h6">Subir Múltiples Archivos</Typography>
                    </Box>

                    {(uploadError || validationErrors.length > 0) && (
                        <Alert severity="error" sx={{ mb: 3 }}>
                            {uploadError || validationErrors.join(', ')}
                        </Alert>
                    )}

                    <Box
                        sx={{
                            border: '2px dashed',
                            borderColor: 'grey.300',
                            borderRadius: 2,
                            p: 4,
                            textAlign: 'center',
                            bgcolor: 'grey.50'
                        }}
                    >
                        <FileTextIcon sx={{ fontSize: 48, color: 'grey.400', mb: 2 }} />

                        <input
                            ref={fileInputRef}
                            type="file"
                            accept=".txt"
                            onChange={handleFileSelect}
                            multiple
                            style={{ display: 'none' }}
                            id="file-upload"
                        />
                        <label htmlFor="file-upload">
                            <Button
                                variant="contained"
                                component="span"
                                startIcon={<AddIcon />}
                                sx={{ mb: 2 }}
                            >
                                Seleccionar Archivos
                            </Button>
                        </label>

                        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                            Puedes seleccionar múltiples archivos a la vez
                        </Typography>

                        {selectedFiles.length > 0 && (
                            <Box sx={{ mt: 2 }}>
                                <Typography variant="subtitle2" gutterBottom>
                                    Archivos seleccionados ({selectedFiles.length}):
                                </Typography>
                                <List dense>
                                    {selectedFiles.map((file, index) => (
                                        <ListItem key={`file-${index}-${file.name}`} sx={{ py: 0.5 }}>
                                            <ListItemText
                                                primary={file.name}
                                                secondary={`${formatFileSize(file.size)}`}
                                            />
                                            <ListItemSecondaryAction>
                                                <IconButton
                                                    edge="end"
                                                    onClick={() => removeFile(index)}
                                                    color="error"
                                                    size="small"
                                                >
                                                    <DeleteIcon />
                                                </IconButton>
                                            </ListItemSecondaryAction>
                                        </ListItem>
                                    ))}
                                </List>

                                <Box sx={{ mt: 2, display: 'flex', gap: 1, justifyContent: 'center' }}>
                                    <Button
                                        variant="outlined"
                                        onClick={clearAllFiles}
                                        size="small"
                                    >
                                        Limpiar Todo
                                    </Button>
                                    <Button
                                        variant="contained"
                                        color="success"
                                        onClick={handleMultipleUpload}
                                        disabled={uploading}
                                        startIcon={uploading ? <CircularProgress size={20} /> : <UploadIcon />}
                                    >
                                        {uploading ? 'Subiendo...' : `Subir ${selectedFiles.length} Archivos`}
                                    </Button>
                                </Box>
                            </Box>
                        )}
                    </Box>

                    {/* Vista previa de grupos */}
                    {Object.keys(fileGroups).length > 0 && (
                        <Box sx={{ mt: 3 }}>
                            <Typography variant="subtitle2" gutterBottom>
                                Archivos agrupados por vehículo:
                            </Typography>
                            {Object.entries(fileGroups).map(([vehicleId, files]) => (
                                <Card key={vehicleId} variant="outlined" sx={{ mb: 1 }}>
                                    <CardContent sx={{ py: 1 }}>
                                        <Typography variant="subtitle2" color="primary">
                                            {vehicleId} ({files.length} archivos)
                                        </Typography>
                                        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5, mt: 1 }}>
                                            {files.map((file, index) => {
                                                const match = file.name.match(/^(ESTABILIDAD|GPS|ROTATIVO)_/);
                                                const type = match?.[1]?.toLowerCase() || 'unknown';
                                                return (
                                                    <Chip
                                                        key={`chip-${index}-${type}`}
                                                        label={type.toUpperCase()}
                                                        size="small"
                                                        color={getFileTypeColor(type) as any}
                                                    />
                                                );
                                            })}
                                        </Box>
                                    </CardContent>
                                </Card>
                            ))}
                        </Box>
                    )}

                    {/* Formato esperado */}
                    <Alert severity="info" sx={{ mt: 3 }}>
                        <Typography variant="subtitle2" gutterBottom>
                            Formatos de archivo esperados:
                        </Typography>
                        <Typography variant="body2">
                            <strong>Estabilidad:</strong> ESTABILIDAD_DOBACK###_YYYYMMDD.txt<br />
                            <strong>GPS:</strong> GPS_DOBACK###_YYYYMMDD.txt<br />
                            <strong>Rotativo:</strong> ROTATIVO_DOBACK###_YYYYMMDD.txt
                        </Typography>
                    </Alert>
                </CardContent>
            </Card>

            {/* Resultado de subida múltiple */}
            {uploadResult && (
                <Alert severity="success" sx={{ mb: 4 }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', mb: 2 }}>
                        <CheckCircleIcon sx={{ mr: 1 }} />
                        <Typography variant="h6">
                            {uploadResult.totalFiles} Archivos Procesados Exitosamente
                        </Typography>
                    </Box>

                    <Grid container spacing={2}>
                        <Grid item xs={12} md={6}>
                            <Typography variant="body2">
                                <strong>Archivos procesados:</strong> {uploadResult.totalFiles}
                            </Typography>
                            <Typography variant="body2">
                                <strong>Grupos de vehículos:</strong> {uploadResult.vehicleGroups}
                            </Typography>
                        </Grid>
                        <Grid item xs={12} md={6}>
                            <Typography variant="body2">
                                <strong>Sesiones totales:</strong> {uploadResult.results.reduce((sum, r) => sum + r.totalSessions, 0)}
                            </Typography>
                            <Typography variant="body2">
                                <strong>Mediciones totales:</strong> {uploadResult.results.reduce((sum, r) => sum + r.totalMeasurements, 0).toLocaleString()}
                            </Typography>
                        </Grid>
                    </Grid>

                    {/* Detalles por grupo */}
                    <Box sx={{ mt: 2 }}>
                        <Typography variant="subtitle2" gutterBottom>
                            Detalles por grupo:
                        </Typography>
                        {(uploadResult.results || []).map((group, index) => (
                            <Card key={`result-${index}-${(group as { vehicleId?: string }).vehicleId ?? index}`} variant="outlined" sx={{ mb: 2 }}>
                                <CardContent>
                                    <Typography variant="subtitle2" color="primary" gutterBottom>
                                        {group.vehicleId} - {group.date}
                                    </Typography>
                                    <Grid container spacing={2}>
                                        <Grid item xs={12} md={6}>
                                            <Typography variant="body2">
                                                <strong>Archivos:</strong> {Object.keys(group.files || {}).length}
                                            </Typography>
                                            <Typography variant="body2">
                                                <strong>Sesiones:</strong> {group.totalSessions}
                                            </Typography>
                                        </Grid>
                                        <Grid item xs={12} md={6}>
                                            <Typography variant="body2">
                                                <strong>Mediciones:</strong> {group.totalMeasurements.toLocaleString()}
                                            </Typography>
                                        </Grid>
                                    </Grid>

                                    {/* Detalle de archivos */}
                                    <Box sx={{ mt: 1 }}>
                                        {Object.entries(group.files || {}).map(([type, file]) => (
                                            <Chip
                                                key={type}
                                                label={`${type.toUpperCase()}: ${file.sessionsCount} sesiones`}
                                                size="small"
                                                color={getFileTypeColor(type) as any}
                                                sx={{ mr: 0.5, mb: 0.5 }}
                                            />
                                        ))}
                                    </Box>
                                </CardContent>
                            </Card>
                        ))}
                    </Box>

                    {/* Errores si los hay */}
                    {uploadResult.errors && uploadResult.errors.length > 0 && (
                        <Box sx={{ mt: 2 }}>
                            <Typography variant="subtitle2" color="error" gutterBottom>
                                Errores encontrados:
                            </Typography>
                            {(uploadResult.errors || []).map((error, index) => (
                                <Typography key={`err-${index}-${String(error).slice(0, 30)}`} variant="body2" color="error">
                                    {error.file}: {error.error}
                                </Typography>
                            ))}
                        </Box>
                    )}
                </Alert>
            )}

            {/* Análisis CMadrid */}
            <Card sx={{ mb: 4 }}>
                <CardContent>
                    <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 3 }}>
                        <Box sx={{ display: 'flex', alignItems: 'center' }}>
                            <BarChartIcon sx={{ mr: 1 }} />
                            <Typography variant="h6">Análisis Integral CMadrid</Typography>
                        </Box>
                        <Button
                            variant="contained"
                            color="secondary"
                            onClick={analyzeCMadrid}
                            disabled={loadingAnalysis}
                            startIcon={loadingAnalysis ? <CircularProgress size={20} /> : <BarChartIcon />}
                        >
                            {loadingAnalysis ? 'Analizando...' : 'Analizar Archivos'}
                        </Button>
                    </Box>

                    {analysisData && (
                        <Box>
                            {/* Resumen general */}
                            <Grid container spacing={2} sx={{ mb: 4 }}>
                                <Grid item xs={6} md={3}>
                                    <Card variant="outlined" sx={{ textAlign: 'center', p: 2 }}>
                                        <Typography variant="h4" color="primary">
                                            {Object.keys(analysisData?.vehicles || {}).length}
                                        </Typography>
                                        <Typography variant="body2" color="text.secondary">
                                            Vehículos
                                        </Typography>
                                    </Card>
                                </Grid>
                                <Grid item xs={6} md={3}>
                                    <Card variant="outlined" sx={{ textAlign: 'center', p: 2 }}>
                                        <Typography variant="h4" color="success.main">
                                            {analysisData?.totalFiles || 0}
                                        </Typography>
                                        <Typography variant="body2" color="text.secondary">
                                            Archivos
                                        </Typography>
                                    </Card>
                                </Grid>
                                <Grid item xs={6} md={3}>
                                    <Card variant="outlined" sx={{ textAlign: 'center', p: 2 }}>
                                        <Typography variant="h4" color="warning.main">
                                            {analysisData?.totalSessions || 0}
                                        </Typography>
                                        <Typography variant="body2" color="text.secondary">
                                            Sesiones
                                        </Typography>
                                    </Card>
                                </Grid>
                                <Grid item xs={6} md={3}>
                                    <Card variant="outlined" sx={{ textAlign: 'center', p: 2 }}>
                                        <Typography variant="h4" color="secondary">
                                            {(analysisData?.totalMeasurements || 0).toLocaleString()}
                                        </Typography>
                                        <Typography variant="body2" color="text.secondary">
                                            Mediciones
                                        </Typography>
                                    </Card>
                                </Grid>
                            </Grid>

                            {/* Tipos de archivo */}
                            {analysisData?.fileTypes && (
                                <Box sx={{ mb: 3 }}>
                                    <Typography variant="h6" gutterBottom>
                                        Tipos de Archivo
                                    </Typography>
                                    <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
                                        {Object.entries(analysisData.fileTypes || {}).map(([type, count]) => (
                                            <Chip
                                                key={type}
                                                label={`${type.toUpperCase()}: ${count}`}
                                                color={getFileTypeColor(type) as any}
                                            />
                                        ))}
                                    </Box>
                                </Box>
                            )}

                            {/* Detalle por vehículo */}
                            <Typography variant="h6" gutterBottom>
                                Detalle por Vehículo
                            </Typography>
                            <TableContainer component={Paper} variant="outlined">
                                <Table>
                                    <TableHead>
                                        <TableRow>
                                            <TableCell>Vehículo</TableCell>
                                            <TableCell>Estabilidad</TableCell>
                                            <TableCell>GPS</TableCell>
                                            <TableCell>Rotativo</TableCell>
                                            <TableCell>Sesiones</TableCell>
                                            <TableCell>Mediciones</TableCell>
                                        </TableRow>
                                    </TableHead>
                                    <TableBody>
                                        {Object.values(analysisData.vehicles || {}).map((vehicle: any) => (
                                            <TableRow key={vehicle.vehicleId}>
                                                <TableCell>
                                                    <Typography variant="subtitle2" fontWeight="bold">
                                                        {vehicle.vehicleId}
                                                    </Typography>
                                                </TableCell>
                                                <TableCell>{vehicle.files.estabilidad}</TableCell>
                                                <TableCell>{vehicle.files.gps}</TableCell>
                                                <TableCell>{vehicle.files.rotativo}</TableCell>
                                                <TableCell>{vehicle.sessions}</TableCell>
                                                <TableCell>{vehicle.measurements.toLocaleString()}</TableCell>
                                            </TableRow>
                                        ))}
                                    </TableBody>
                                </Table>
                            </TableContainer>
                        </Box>
                    )}
                </CardContent>
            </Card>

            {/* Lista de archivos subidos */}
            <Card>
                <CardContent>
                    <Box sx={{ display: 'flex', alignItems: 'center', mb: 3 }}>
                        <DownloadIcon sx={{ mr: 1 }} />
                        <Typography variant="h6">Archivos Subidos</Typography>
                    </Box>

                    {uploadedFiles.length === 0 ? (
                        <Typography variant="body2" color="text.secondary" sx={{ textAlign: 'center', py: 4 }}>
                            No hay archivos subidos
                        </Typography>
                    ) : (
                        <TableContainer component={Paper} variant="outlined">
                            <Table>
                                <TableHead>
                                    <TableRow>
                                        <TableCell>Archivo</TableCell>
                                        <TableCell>Tipo</TableCell>
                                        <TableCell>Vehículo</TableCell>
                                        <TableCell>Fecha Subida</TableCell>
                                        <TableCell>Sesiones</TableCell>
                                        <TableCell>Mediciones</TableCell>
                                    </TableRow>
                                </TableHead>
                                <TableBody>
                                    {(uploadedFiles || []).map((file, index) => (
                                        <TableRow key={(file as { id?: string }).id ?? `upfile-${index}-${(file as { name?: string }).name}`}>
                                            <TableCell>
                                                <Typography variant="body2" fontWeight="medium">
                                                    {file.name}
                                                </Typography>
                                            </TableCell>
                                            <TableCell>
                                                <Chip
                                                    label={(file.type || 'unknown').toUpperCase()}
                                                    size="small"
                                                    color={getFileTypeColor(file.type || 'unknown') as any}
                                                />
                                            </TableCell>
                                            <TableCell>
                                                {file.name.match(/DOBACK(\d+)/)?.[0] || 'N/A'}
                                            </TableCell>
                                            <TableCell>{formatDate(file.uploadDate)}</TableCell>
                                            <TableCell>0</TableCell>
                                            <TableCell>{file.size.toLocaleString()}</TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        </TableContainer>
                    )}
                </CardContent>
            </Card>

            {/* Sesiones Recientes */}
            {recentSessions.length > 0 && (
                <Card sx={{ mt: 4 }}>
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
                                    {(recentSessions || []).map((session, index) => (
                                        <TableRow key={(session as { id?: string }).id ?? `sess-${index}-${(session as { startTime?: string }).startTime}`}>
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
                                                    color={session.status === 'completed' ? 'success' : 'warning'}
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
        </>
    );
};
