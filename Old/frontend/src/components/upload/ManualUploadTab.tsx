import AddIcon from '@mui/icons-material/Add';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import UploadIcon from '@mui/icons-material/CloudUpload';
import DeleteIcon from '@mui/icons-material/Delete';
import FileTextIcon from '@mui/icons-material/Description';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Chip from '@mui/material/Chip';
import type { ChipProps } from '@mui/material/Chip';
import CircularProgress from '@mui/material/CircularProgress';
import Grid from '@mui/material/Grid';
import IconButton from '@mui/material/IconButton';
import MuiLink from '@mui/material/Link';
import List from '@mui/material/List';
import ListItem from '@mui/material/ListItem';
import ListItemSecondaryAction from '@mui/material/ListItemSecondaryAction';
import ListItemText from '@mui/material/ListItemText';
import Typography from '@mui/material/Typography';
import React, { useRef, useState } from 'react';
import { Link as RouterLink } from 'react-router-dom';
import { UploadResult, useFileUpload } from '../../hooks/useFileUpload';
import { useFileValidation } from '../../hooks/useFileValidation';

interface ManualUploadTabProps {
    onUploadSuccess?: (result: UploadResult) => void;
}

type MuiChipColor = NonNullable<ChipProps['color']>;

export const ManualUploadTab: React.FC<ManualUploadTabProps> = ({ onUploadSuccess }) => {
    const [selectedFiles, setSelectedFiles] = useState<File[]>([]);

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
            if (onUploadSuccess) {
                onUploadSuccess(result);
            }
        }
    };

    const formatFileSize = (bytes: number) => {
        if (bytes === 0) return '0 Bytes';
        const k = 1024;
        const sizes = ['Bytes', 'KB', 'MB', 'GB'];
        const i = Math.floor(Math.log(bytes) / Math.log(k));
        return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
    };

    const getFileTypeColor = (type: string): MuiChipColor => {
        switch (type.toLowerCase()) {
            case 'estabilidad':
                return 'primary';
            case 'gps':
                return 'success';
            case 'rotativo':
                return 'secondary';
            case 'can':
                return 'warning';
            default:
                return 'default';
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
                Subida de archivos (pipeline unificado)
            </Typography>
            <Typography variant="body1" color="text.secondary" sx={{ mb: 2 }}>
                Los archivos se procesan con <strong>upload-unified</strong>. Tras subir, revise el estado en{' '}
                <MuiLink component={RouterLink} to="/operations/ingestion" underline="hover">
                    Operaciones → Ingesta
                </MuiLink>{' '}
                y los datos en{' '}
                <MuiLink component={RouterLink} to="/vehicles" underline="hover">
                    Vehículos y sesiones
                </MuiLink>
                .
            </Typography>

            <Card sx={{ mb: 4 }}>
                <CardContent>
                    <Box sx={{ display: 'flex', alignItems: 'center', mb: 3 }}>
                        <UploadIcon sx={{ mr: 1 }} />
                        <Typography variant="h6">Subir múltiples archivos</Typography>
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
                            <Button variant="contained" component="span" startIcon={<AddIcon />} sx={{ mb: 2 }}>
                                Seleccionar archivos
                            </Button>
                        </label>

                        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                            Puede seleccionar varios archivos a la vez
                        </Typography>

                        {selectedFiles.length > 0 && (
                            <Box sx={{ mt: 2 }}>
                                <Typography variant="subtitle2" gutterBottom>
                                    Archivos seleccionados ({selectedFiles.length}):
                                </Typography>
                                <List dense>
                                    {selectedFiles.map((file, index) => (
                                        <ListItem key={`file-${index}-${file.name}`} sx={{ py: 0.5 }}>
                                            <ListItemText primary={file.name} secondary={`${formatFileSize(file.size)}`} />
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
                                    <Button variant="outlined" onClick={clearAllFiles} size="small">
                                        Limpiar todo
                                    </Button>
                                    <Button
                                        variant="contained"
                                        color="success"
                                        onClick={handleMultipleUpload}
                                        disabled={uploading}
                                        startIcon={uploading ? <CircularProgress size={20} /> : <UploadIcon />}
                                    >
                                        {uploading ? 'Subiendo...' : `Subir ${selectedFiles.length} archivos`}
                                    </Button>
                                </Box>
                            </Box>
                        )}
                    </Box>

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
                                                        color={getFileTypeColor(type)}
                                                    />
                                                );
                                            })}
                                        </Box>
                                    </CardContent>
                                </Card>
                            ))}
                        </Box>
                    )}

                    <Alert severity="info" sx={{ mt: 3 }}>
                        <Typography variant="subtitle2" gutterBottom>
                            Formatos esperados:
                        </Typography>
                        <Typography variant="body2">
                            <strong>Estabilidad:</strong> ESTABILIDAD_DOBACK###_YYYYMMDD.txt
                            <br />
                            <strong>GPS:</strong> GPS_DOBACK###_YYYYMMDD.txt
                            <br />
                            <strong>Rotativo:</strong> ROTATIVO_DOBACK###_YYYYMMDD.txt
                        </Typography>
                    </Alert>
                </CardContent>
            </Card>

            {uploadResult && (
                <Alert severity="success" sx={{ mb: 4 }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', mb: 2 }}>
                        <CheckCircleIcon sx={{ mr: 1 }} />
                        <Typography variant="h6">{uploadResult.totalFiles} archivos procesados correctamente</Typography>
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
                                <strong>Sesiones totales:</strong>{' '}
                                {uploadResult.results.reduce((sum, r) => sum + r.totalSessions, 0)}
                            </Typography>
                            <Typography variant="body2">
                                <strong>Mediciones totales:</strong>{' '}
                                {uploadResult.results
                                    .reduce((sum, r) => sum + r.totalMeasurements, 0)
                                    .toLocaleString()}
                            </Typography>
                        </Grid>
                    </Grid>

                    <Box sx={{ mt: 2 }}>
                        <Typography variant="subtitle2" gutterBottom>
                            Detalle por grupo:
                        </Typography>
                        {(uploadResult.results || []).map((group, index) => (
                            <Card key={`result-${index}-${group.vehicleId}`} variant="outlined" sx={{ mb: 2 }}>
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

                                    <Box sx={{ mt: 1 }}>
                                        {Object.entries(group.files || {}).map(([type, file]) => (
                                            <Chip
                                                key={type}
                                                label={`${type.toUpperCase()}: ${file.sessionsCount} sesiones`}
                                                size="small"
                                                color={getFileTypeColor(type)}
                                                sx={{ mr: 0.5, mb: 0.5 }}
                                            />
                                        ))}
                                    </Box>
                                </CardContent>
                            </Card>
                        ))}
                    </Box>

                    {uploadResult.errors && uploadResult.errors.length > 0 && (
                        <Box sx={{ mt: 2 }}>
                            <Typography variant="subtitle2" color="error" gutterBottom>
                                Errores:
                            </Typography>
                            {(uploadResult.errors || []).map((error, index) => (
                                <Typography key={`err-${index}-${String(error).slice(0, 30)}`} variant="body2" color="error">
                                    {error.file}: {error.error}
                                </Typography>
                            ))}
                        </Box>
                    )}

                    <Box sx={{ mt: 2 }}>
                        <Typography variant="body2" color="text.secondary">
                            Siguiente paso:{' '}
                            <MuiLink component={RouterLink} to="/operations/ingestion" underline="hover">
                                Ingesta
                            </MuiLink>{' '}
                            ·{' '}
                            <MuiLink component={RouterLink} to="/vehicles" underline="hover">
                                Vehículos
                            </MuiLink>
                        </Typography>
                    </Box>
                </Alert>
            )}
        </>
    );
};
