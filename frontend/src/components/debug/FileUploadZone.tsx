/**
 * 📁 FileUploadZone - Componente de subida de archivos
 * 
 * Zona de arrastrar y soltar para archivos GPS, ESTABILIDAD y ROTATIVO.
 * 
 * @version 1.0
 * @date 2025-12-09
 */

import UploadIcon from '@mui/icons-material/CloudUpload';
import ErrorIcon from '@mui/icons-material/Error';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import FormControlLabel from '@mui/material/FormControlLabel';
import Grid from '@mui/material/Grid';
import IconButton from '@mui/material/IconButton';
import Paper from '@mui/material/Paper';
import Switch from '@mui/material/Switch';
import Typography from '@mui/material/Typography';
import React, { useCallback, useMemo } from 'react';
import { useDropzone } from 'react-dropzone';

export interface FileInfo {
    name: string;
    size: number;
    type: 'GPS' | 'ESTABILIDAD' | 'ROTATIVO';
    file: File;
}

interface FileUploadZoneProps {
    files: FileInfo[];
    onFilesChange: (files: FileInfo[]) => void;
    geocodificar: boolean;
    onGeocodificarChange: (value: boolean) => void;
    analyzing: boolean;
    onAnalyze: () => void;
    onClear: () => void;
}

export const FileUploadZone: React.FC<FileUploadZoneProps> = ({
    files,
    onFilesChange,
    geocodificar,
    onGeocodificarChange,
    analyzing,
    onAnalyze,
    onClear
}) => {
    const getFileType = useCallback((filename: string): 'GPS' | 'ESTABILIDAD' | 'ROTATIVO' | null => {
        const upper = filename.toUpperCase();
        if (upper.includes('GPS')) return 'GPS';
        if (upper.includes('ESTABILIDAD')) return 'ESTABILIDAD';
        if (upper.includes('ROTATIVO')) return 'ROTATIVO';
        return null;
    }, []);

    const onDrop = useCallback((acceptedFiles: File[]) => {
        const newFiles: FileInfo[] = [];

        for (const file of acceptedFiles) {
            const type = getFileType(file.name);
            if (type) {
                // Verificar que no exista ya un archivo del mismo tipo
                const existingIndex = files.findIndex(f => f.type === type);
                if (existingIndex === -1) {
                    newFiles.push({
                        name: file.name,
                        size: file.size,
                        type,
                        file
                    });
                }
            }
        }

        if (newFiles.length > 0) {
            onFilesChange([...files, ...newFiles]);
        }
    }, [files, onFilesChange, getFileType]);

    const { getRootProps, getInputProps, isDragActive } = useDropzone({
        onDrop,
        accept: { 'text/plain': ['.txt'] },
        multiple: true
    });

    const removeFile = useCallback((type: 'GPS' | 'ESTABILIDAD' | 'ROTATIVO') => {
        onFilesChange(files.filter(f => f.type !== type));
    }, [files, onFilesChange]);

    const formatBytes = useMemo(() => (bytes: number) => {
        if (bytes === 0) return '0 Bytes';
        const k = 1024;
        const sizes = ['Bytes', 'KB', 'MB', 'GB'];
        const i = Math.floor(Math.log(bytes) / Math.log(k));
        return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
    }, []);

    return (
        <Card>
            <CardContent>
                <Typography variant="h6" gutterBottom>
                    📁 Archivos a Analizar
                </Typography>

                <Paper
                    {...getRootProps()}
                    sx={{
                        p: 4,
                        textAlign: 'center',
                        border: '2px dashed',
                        borderColor: isDragActive ? 'primary.main' : 'grey.300',
                        backgroundColor: isDragActive ? 'action.hover' : 'background.paper',
                        cursor: 'pointer',
                        mb: 3
                    }}
                >
                    <input {...getInputProps()} />
                    <UploadIcon sx={{ fontSize: 48, color: 'primary.main', mb: 2 }} />
                    <Typography variant="h6">
                        {isDragActive ? 'Suelta los archivos aquí' : 'Arrastra archivos o haz clic'}
                    </Typography>
                    <Typography variant="body2" color="text.secondary">
                        GPS, ESTABILIDAD y/o ROTATIVO (.txt)
                    </Typography>
                </Paper>

                {/* Archivos seleccionados */}
                <Grid container spacing={2}>
                    {['GPS', 'ESTABILIDAD', 'ROTATIVO'].map(type => {
                        const file = files.find(f => f.type === type);
                        return (
                            <Grid item xs={12} md={4} key={type}>
                                <Paper
                                    sx={{
                                        p: 2,
                                        border: '1px solid',
                                        borderColor: file ? 'success.main' : 'grey.300',
                                        backgroundColor: file ? 'success.50' : 'grey.50'
                                    }}
                                >
                                    <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                        <Typography variant="subtitle2" fontWeight="bold">
                                            {type}
                                        </Typography>
                                        {file && (
                                            <IconButton
                                                size="small"
                                                color="error"
                                                onClick={() => removeFile(type as 'GPS' | 'ESTABILIDAD' | 'ROTATIVO')}
                                            >
                                                <ErrorIcon fontSize="small" />
                                            </IconButton>
                                        )}
                                    </Box>
                                    {file ? (
                                        <>
                                            <Typography variant="body2" noWrap title={file.name}>
                                                {file.name}
                                            </Typography>
                                            <Typography variant="caption" color="text.secondary">
                                                {formatBytes(file.size)}
                                            </Typography>
                                        </>
                                    ) : (
                                        <Typography variant="body2" color="text.secondary">
                                            No seleccionado
                                        </Typography>
                                    )}
                                </Paper>
                            </Grid>
                        );
                    })}
                </Grid>

                {/* Botones */}
                <Box sx={{ mt: 3, display: 'flex', gap: 2, justifyContent: 'center', flexWrap: 'wrap' }}>
                    <FormControlLabel
                        control={
                            <Switch
                                checked={geocodificar}
                                onChange={(e) => onGeocodificarChange(e.target.checked)}
                                disabled={analyzing}
                            />
                        }
                        label={
                            <Box>
                                <Typography variant="body2">
                                    📍 Geocodificar direcciones
                                </Typography>
                                <Typography variant="caption" color="text.secondary">
                                    {geocodificar
                                        ? 'Las coordenadas se convertirán a direcciones (más lento, ~1s por punto)'
                                        : 'Se mostrarán coordenadas sin convertir (más rápido)'
                                    }
                                </Typography>
                            </Box>
                        }
                        sx={{ mb: 2 }}
                    />

                    <Button
                        variant="contained"
                        color="primary"
                        size="large"
                        onClick={onAnalyze}
                        disabled={analyzing || files.length === 0}
                    >
                        {analyzing ? (geocodificar ? 'Analizando y geocodificando...' : 'Analizando...') : 'Ejecutar Análisis'}
                    </Button>
                    <Button
                        variant="outlined"
                        onClick={onClear}
                        disabled={analyzing}
                    >
                        Limpiar Todo
                    </Button>
                </Box>
            </CardContent>
        </Card>
    );
};

