import AddIcon from '@mui/icons-material/Add';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import CloudUploadIcon from '@mui/icons-material/CloudUpload';
import RotativoIcon from '@mui/icons-material/FlashOn';
import GpsIcon from '@mui/icons-material/Public';
import StabilityIcon from '@mui/icons-material/ShowChart';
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
import Divider from '@mui/material/Divider';
import FormControl from '@mui/material/FormControl';
import Grid from '@mui/material/Grid';
import InputLabel from '@mui/material/InputLabel';
import MenuItem from '@mui/material/MenuItem';
import Paper from '@mui/material/Paper';
import type { SelectChangeEvent } from '@mui/material/Select';
import Select from '@mui/material/Select';
import Step from '@mui/material/Step';
import StepLabel from '@mui/material/StepLabel';
import Stepper from '@mui/material/Stepper';
import { styled } from '@mui/material/styles';
import { useTheme } from '@mui/material/styles';
import useMediaQuery from '@mui/material/useMediaQuery';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { isAxiosError } from 'axios';
import { useEffect, useState, type ReactNode } from 'react';
import { UPLOAD_ENDPOINTS } from '../../config/api';
import { apiService } from '../../services/api';
import { formatUploadApiAxiosError, formatUploadApiErrorBody } from '../../utils/uploadApiErrorMessage';
import { type Vehicle } from '../../services/vehicles';

interface FileSelection {
    file: File | null;
    type: 'stability' | 'gps' | 'rotativo';
    label: string;
    color: string;
    icon: ReactNode;
}

const FILE_TYPES: Omit<FileSelection, 'file'>[] = [
    {
        type: 'stability',
        label: 'Estabilidad',
        color: '#3f51b5',
        icon: <StabilityIcon fontSize="large" color="primary" />
    },
    {
        type: 'gps',
        label: 'GPS',
        color: '#ff9800',
        icon: <GpsIcon fontSize="large" color="warning" />
    },
    {
        type: 'rotativo',
        label: 'Rotativo',
        color: '#d81b60',
        icon: <RotativoIcon fontSize="large" color="secondary" />
    }
];

const steps = ['Seleccionar vehículo y archivos', 'Procesar datos'];

const MAX_FILE_SIZE_BYTES = 100 * 1024 * 1024; // 100 MB

type NewVehicleFormType = 'TRUCK' | 'VAN' | 'CAR' | 'BUS' | 'MOTORCYCLE' | 'OTHER';

function isNewVehicleFormType(v: string): v is NewVehicleFormType {
    return v === 'TRUCK' || v === 'VAN' || v === 'CAR' || v === 'BUS' || v === 'MOTORCYCLE' || v === 'OTHER';
}

const MASS_UPLOAD_FIELD_MAP: Record<'stability' | 'gps' | 'rotativo', 'GPS' | 'ROTATIVO' | 'ESTABILIDAD'> = {
    stability: 'ESTABILIDAD',
    gps: 'GPS',
    rotativo: 'ROTATIVO'
};

interface UploadSummary {
    totalSessionsCreated: number;
    totalFilesProcessed: number;
    totalVehicles: number;
    successfulVehicles: number;
}

interface UploadResponse {
    success: boolean;
    message?: string;
    error?: string;
    summary?: UploadSummary;
}

const VisuallyHiddenInput = styled('input')({
    clip: 'rect(0 0 0 0)',
    clipPath: 'inset(50%)',
    height: 1,
    overflow: 'hidden',
    position: 'absolute',
    bottom: 0,
    left: 0,
    whiteSpace: 'nowrap',
    width: 1
});

const LinearProgress = ({ value }: { value: number }) => (
    <Box sx={{ width: '100%' }}>
        <Box sx={{ width: '100%', bgcolor: 'grey.200', borderRadius: 1, overflow: 'hidden' }}>
            <Box
                sx={{
                    width: `${value}%`,
                    height: 10,
                    bgcolor: 'primary.main',
                    transition: 'width 0.3s ease-in-out'
                }}
            />
        </Box>
    </Box>
);

export const SubidaManualPage = () => {
    const theme = useTheme();
    const isMobile = useMediaQuery(theme.breakpoints.down('md'));
    const [activeStep, setActiveStep] = useState(0);
    const [selectedVehicle, setSelectedVehicle] = useState<string>('');
    const [vehicles, setVehicles] = useState<Vehicle[]>([]);
    const [vehicleLoadError, setVehicleLoadError] = useState<string | null>(null);
    const [loading, setLoading] = useState(false);
    const [processingProgress, setProcessingProgress] = useState(0);
    const [error, setError] = useState<string | null>(null);
    const [successMessage, setSuccessMessage] = useState<string | null>(null);
    const [uploadSummary, setUploadSummary] = useState<UploadSummary | null>(null);

    // Estado para archivos seleccionados
    const [selectedFiles, setSelectedFiles] = useState<FileSelection[]>([
        { file: null, ...FILE_TYPES[0] },
        { file: null, ...FILE_TYPES[1] },
        { file: null, ...FILE_TYPES[2] }
    ]);

    // Estado para crear vehículo nuevo
    const [showCreateVehicle, setShowCreateVehicle] = useState(false);
    const [newVehicleData, setNewVehicleData] = useState<{
        name: string;
        model: string;
        licensePlate: string;
        brand: string;
        type: NewVehicleFormType;
    }>({
        name: '',
        model: '',
        licensePlate: '',
        brand: '',
        type: 'TRUCK'
    });
    const [creatingVehicle, setCreatingVehicle] = useState(false);

    useEffect(() => {
        const fetchVehicles = async () => {
            try {
                const response = await apiService.get<Vehicle[]>('/api/vehicles');
                if (response.success && Array.isArray(response.data)) {
                    setVehicles(response.data);
                    const stored = localStorage.getItem('selectedVehicle');
                    if (stored && response.data.some((vehicle) => vehicle.id === stored)) {
                        setSelectedVehicle(stored);
                    } else if (response.data.length > 0) {
                        const defaultId = response.data[0].id;
                        setSelectedVehicle(defaultId);
                        localStorage.setItem('selectedVehicle', defaultId);
                    }
                } else {
                    setVehicleLoadError(response.error ?? 'No se pudieron obtener los vehiculos disponibles.');
                }
            } catch (err) {
                setVehicleLoadError('No se pudieron obtener los vehiculos disponibles.');
            }
        };

        fetchVehicles();
    }, []);

    const handleVehicleChange = (event: SelectChangeEvent<string>) => {
        const value = event.target.value;
        if (value === 'new') {
            setShowCreateVehicle(true);
        } else {
            setSelectedVehicle(value);
            localStorage.setItem('selectedVehicle', value);
        }
    };

    const handleFileChange = (type: 'stability' | 'gps' | 'rotativo', file: File | null) => {
        if (file && file.size > MAX_FILE_SIZE_BYTES) {
            const sizeMB = (file.size / (1024 * 1024)).toFixed(1);
            setError(`El archivo "${file.name}" (${sizeMB} MB) supera el límite de 100 MB.`);
            return;
        }
        setSelectedFiles(prev => prev.map(item =>
            item.type === type ? { ...item, file } : item
        ));
        setError(null);
    };

    const handleCreateVehicle = async () => {
        if (!newVehicleData.name.trim()) {
            setError('El nombre del vehículo es obligatorio.');
            return;
        }
        if (!newVehicleData.licensePlate.trim()) {
            setError('La matrícula es obligatoria.');
            return;
        }

        setCreatingVehicle(true);
        setError(null);

        try {
            const vehicleData = {
                name: newVehicleData.name,
                model: newVehicleData.model || 'N/A',
                plate: newVehicleData.licensePlate,
                brand: newVehicleData.brand || 'N/A',
                type: newVehicleData.type,
                status: 'ACTIVE' as const
            };

            const response = await apiService.post('/api/vehicles', vehicleData);

            if (response.success && response.data) {
                const newVehicle = response.data as Vehicle;
                setVehicles(prev => [...prev, newVehicle]);
                setSelectedVehicle(newVehicle.id);
                localStorage.setItem('selectedVehicle', newVehicle.id);
                setShowCreateVehicle(false);
                setNewVehicleData({
                    name: '',
                    model: '',
                    licensePlate: '',
                    brand: '',
                    type: 'TRUCK'
                });
            } else {
                setError(response.error || response.message || 'Error al crear el vehiculo.');
            }
        } catch (err: unknown) {
            let msg = err instanceof Error ? err.message : 'Error al crear el vehiculo.';
            if (isAxiosError(err)) {
                const d = err.response?.data as { error?: string } | undefined;
                if (d?.error) msg = d.error;
            }
            setError(msg);
        } finally {
            setCreatingVehicle(false);
        }
    };

    const handleUpload = async () => {
        if (!selectedVehicle) {
            setError('Selecciona un vehiculo antes de subir archivos.');
            return;
        }

        const filesToUpload = selectedFiles.filter(f => f.file !== null);
        if (filesToUpload.length === 0) {
            setError('Por favor selecciona al menos un archivo para subir.');
            return;
        }

        setLoading(true);
        setError(null);
        setSuccessMessage(null);
        setUploadSummary(null);
        setProcessingProgress(0);

        try {
            const formData = new FormData();

            // Agregar archivos con los nombres de campo correctos
            filesToUpload.forEach(({ file, type }) => {
                if (file) {
                    const fieldKey = MASS_UPLOAD_FIELD_MAP[type];
                    formData.append(fieldKey, file);
                }
            });

            const response = (await apiService.post(
                UPLOAD_ENDPOINTS.MASS_MULTIPLE,
                formData,
                {
                    headers: {
                        'Content-Type': 'multipart/form-data'
                    },
                    timeout: 600000,
                    onUploadProgress: (progressEvent) => {
                        if (progressEvent.total) {
                            const percentCompleted = Math.round((progressEvent.loaded * 100) / progressEvent.total);
                            setProcessingProgress(percentCompleted);
                        }
                    }
                }
            )) as unknown as UploadResponse;

            if (response.success) {
                setSuccessMessage(response.message ?? 'Archivos enviados para procesamiento correctamente.');
                setUploadSummary(response.summary ?? null);
                setActiveStep(1);

                // Limpiar archivos seleccionados después de éxito
                setTimeout(() => {
                    setSelectedFiles([
                        { file: null, ...FILE_TYPES[0] },
                        { file: null, ...FILE_TYPES[1] },
                        { file: null, ...FILE_TYPES[2] }
                    ]);
                    setActiveStep(0);
                }, 8000);
            } else {
                setError(
                    formatUploadApiErrorBody(
                        {
                            message: typeof response.message === 'string' ? response.message : undefined,
                            error: typeof response.error === 'string' ? response.error : undefined,
                            code: typeof (response as { code?: string }).code === 'string'
                                ? (response as { code?: string }).code
                                : undefined,
                        },
                        'Error al subir los archivos.'
                    )
                );
            }
        } catch (err: unknown) {
            setError(formatUploadApiAxiosError(err, 'Error al subir los archivos.'));
        } finally {
            setLoading(false);
        }
    };

    const handleBack = () => {
        setActiveStep(0);
        setProcessingProgress(0);
        setSuccessMessage(null);
        setUploadSummary(null);
    };

    const selectedFilesCount = selectedFiles.filter(f => f.file !== null).length;
    const canUpload = selectedVehicle && selectedFilesCount > 0 && !loading;

    return (
        <Box sx={{ minHeight: '100%', bgcolor: '#f8fafc', p: { xs: 2, md: 3 } }}>
            <Card
                elevation={0}
                data-tour="subida-form"
                sx={{
                    borderRadius: 2,
                    border: '1px solid #f1f5f9',
                    boxShadow: '0 1px 3px rgba(0,0,0,0.06)',
                    overflow: 'hidden'
                }}
            >
                <CardContent sx={{ p: { xs: 3, md: 4 } }}>
                    <Stepper
                        activeStep={activeStep}
                        orientation={isMobile ? 'vertical' : 'horizontal'}
                        alternativeLabel={!isMobile}
                        sx={{ mb: 4 }}
                    >
                        {steps.map((label) => (
                            <Step key={label}>
                                <StepLabel>{label}</StepLabel>
                            </Step>
                        ))}
                    </Stepper>

                    {vehicleLoadError && (
                        <Alert severity="warning" sx={{ mb: 3 }}>
                            {vehicleLoadError}
                        </Alert>
                    )}

                    {error && (
                        <Alert severity="error" sx={{ mb: 3 }}>
                            {error}
                        </Alert>
                    )}

                    {successMessage && (
                        <Alert severity="success" sx={{ mb: 3 }}>
                            {successMessage}
                        </Alert>
                    )}

                    {activeStep === 0 && (
                        <Box>
                            {/* Selección de vehículo */}
                            <Box sx={{ mb: 4 }}>
                                <Typography variant="h6" gutterBottom>
                                    Vehículo
                                </Typography>
                                <FormControl fullWidth size="medium">
                                    <InputLabel id="vehicle-select-label">Selecciona un vehículo</InputLabel>
                                    <Select
                                        labelId="vehicle-select-label"
                                        value={selectedVehicle}
                                        label="Selecciona un vehículo"
                                        onChange={handleVehicleChange}
                                        disabled={vehicles.length === 0 && !vehicleLoadError}
                                    >
                                        {vehicles.map((vehicle) => (
                                            <MenuItem key={vehicle.id} value={vehicle.id}>
                                                {vehicle.name} {vehicle.licensePlate && `(${vehicle.licensePlate})`}
                                            </MenuItem>
                                        ))}
                                        <Divider />
                                        <MenuItem value="new">
                                            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                                                <AddIcon fontSize="small" />
                                                <Typography>Crear vehículo nuevo</Typography>
                                            </Box>
                                        </MenuItem>
                                    </Select>
                                </FormControl>
                            </Box>

                            {/* Selección de archivos */}
                            <Box sx={{ mb: 4 }}>
                                <Typography variant="h6" gutterBottom>
                                    Archivos a subir
                                </Typography>
                                <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                                    Selecciona uno o más archivos. Puedes subir Estabilidad, GPS y Rotativo simultáneamente.
                                </Typography>

                                <Grid container spacing={2}>
                                    {selectedFiles.map((fileSelection) => (
                                        <Grid item xs={12} md={4} key={fileSelection.type}>
                                            <Paper
                                                elevation={0}
                                                sx={{
                                                    p: 2.5,
                                                    borderRadius: 2,
                                                    border: fileSelection.file
                                                        ? `1px solid ${fileSelection.color}99`
                                                        : '1px solid #f1f5f9',
                                                    backgroundColor: fileSelection.file
                                                        ? `${fileSelection.color}14`
                                                        : '#ffffff',
                                                    boxShadow: '0 1px 3px rgba(0,0,0,0.06)',
                                                    transition: 'all 0.2s ease-in-out',
                                                    '&:hover': {
                                                        transform: 'translateY(-1px)',
                                                        boxShadow: '0 2px 6px rgba(0,0,0,0.08)'
                                                    }
                                                }}
                                            >
                                                <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, mb: 1 }}>
                                                    {fileSelection.icon}
                                                    <Typography variant="h6" sx={{ color: fileSelection.color, flexGrow: 1 }}>
                                                        {fileSelection.label}
                                                    </Typography>
                                                    {fileSelection.file && (
                                                        <CheckCircleIcon sx={{ color: fileSelection.color }} />
                                                    )}
                                                </Box>

                                                {fileSelection.file ? (
                                                    <Box>
                                                        <Chip
                                                            label={fileSelection.file.name}
                                                            size="small"
                                                            sx={{ mb: 1, maxWidth: '100%' }}
                                                            onDelete={() => handleFileChange(fileSelection.type, null)}
                                                        />
                                                        <Typography variant="caption" color="text.secondary">
                                                            {(fileSelection.file.size / 1024).toFixed(2)} KB
                                                        </Typography>
                                                    </Box>
                                                ) : (
                                                    <Button
                                                        component="label"
                                                        variant="outlined"
                                                        size="small"
                                                        startIcon={<CloudUploadIcon />}
                                                        fullWidth
                                                        sx={{
                                                            minHeight: { xs: 44, md: 36 },
                                                            borderColor: fileSelection.color,
                                                            color: fileSelection.color,
                                                            '&:hover': {
                                                                borderColor: fileSelection.color,
                                                                backgroundColor: `${fileSelection.color}14`
                                                            }
                                                        }}
                                                    >
                                                        Seleccionar archivo
                                                        <VisuallyHiddenInput
                                                            accept=".txt"
                                                            type="file"
                                                            onChange={(e) => {
                                                                const file = e.target.files?.[0] || null;
                                                                handleFileChange(fileSelection.type, file);
                                                            }}
                                                        />
                                                    </Button>
                                                )}
                                            </Paper>
                                        </Grid>
                                    ))}
                                </Grid>

                                {selectedFilesCount > 0 && (
                                    <Box sx={{ mt: 2 }}>
                                        <Typography variant="body2" color="text.secondary">
                                            {selectedFilesCount} archivo(s) seleccionado(s)
                                        </Typography>
                                    </Box>
                                )}
                            </Box>

                            {/* Botones de acción */}
                            <Box sx={{ display: 'flex', justifyContent: 'center', gap: 2, mt: 4 }}>
                                <Button
                                    variant="contained"
                                    size="large"
                                    onClick={handleUpload}
                                    disabled={!canUpload}
                                    startIcon={<CloudUploadIcon />}
                                    sx={{ minWidth: { xs: '100%', md: 200 }, minHeight: 44 }}
                                >
                                    {loading ? 'Subiendo...' : 'Subir archivos'}
                                </Button>
                            </Box>
                        </Box>
                    )}

                    {activeStep === 1 && (
                        <Box textAlign="center">
                            <Typography variant="h6" gutterBottom>
                                Procesando datos...
                            </Typography>
                            <Box sx={{ width: '100%', mt: 2, mb: 2 }}>
                                <LinearProgress value={processingProgress} />
                            </Box>
                            <Typography variant="body2" sx={{ mb: 3 }}>
                                {processingProgress}% completado
                            </Typography>

                            {uploadSummary && (
                                <Grid container spacing={2} sx={{ mt: 2 }}>
                                    <Grid item xs={6} md={3}>
                                        <Typography variant="h5" color="primary">
                                            {uploadSummary.totalSessionsCreated}
                                        </Typography>
                                        <Typography variant="body2" color="text.secondary">
                                            Sesiones creadas
                                        </Typography>
                                    </Grid>
                                    <Grid item xs={6} md={3}>
                                        <Typography variant="h5" color="success.main">
                                            {uploadSummary.totalFilesProcessed}
                                        </Typography>
                                        <Typography variant="body2" color="text.secondary">
                                            Archivos procesados
                                        </Typography>
                                    </Grid>
                                    <Grid item xs={6} md={3}>
                                        <Typography variant="h5" color="warning.main">
                                            {uploadSummary.totalVehicles}
                                        </Typography>
                                        <Typography variant="body2" color="text.secondary">
                                            Vehiculos detectados
                                        </Typography>
                                    </Grid>
                                    <Grid item xs={6} md={3}>
                                        <Typography variant="h5" color="secondary">
                                            {uploadSummary.successfulVehicles}
                                        </Typography>
                                        <Typography variant="body2" color="text.secondary">
                                            Vehiculos exitosos
                                        </Typography>
                                    </Grid>
                                </Grid>
                            )}

                            <Button
                                variant="outlined"
                                onClick={handleBack}
                                sx={{ mt: 3, minHeight: 44 }}
                            >
                                Volver
                            </Button>
                        </Box>
                    )}
                </CardContent>
            </Card>

            {/* Dialog para crear vehículo nuevo */}
            <Dialog open={showCreateVehicle} onClose={() => setShowCreateVehicle(false)} maxWidth="sm" fullWidth>
                <DialogTitle>Crear vehículo nuevo</DialogTitle>
                <DialogContent>
                    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: 2 }}>
                        <TextField
                            label="Nombre del vehículo"
                            value={newVehicleData.name}
                            onChange={(e) => setNewVehicleData({ ...newVehicleData, name: e.target.value })}
                            required
                            fullWidth
                        />
                        <TextField
                            label="Matrícula"
                            value={newVehicleData.licensePlate}
                            onChange={(e) => setNewVehicleData({ ...newVehicleData, licensePlate: e.target.value })}
                            required
                            fullWidth
                        />
                        <TextField
                            label="Marca"
                            value={newVehicleData.brand}
                            onChange={(e) => setNewVehicleData({ ...newVehicleData, brand: e.target.value })}
                            fullWidth
                        />
                        <TextField
                            label="Modelo"
                            value={newVehicleData.model}
                            onChange={(e) => setNewVehicleData({ ...newVehicleData, model: e.target.value })}
                            fullWidth
                        />
                        <FormControl fullWidth>
                            <InputLabel>Tipo de vehículo</InputLabel>
                            <Select
                                value={newVehicleData.type}
                                label="Tipo de vehículo"
                                onChange={(e) => {
                                    const v = e.target.value;
                                    if (isNewVehicleFormType(v)) {
                                        setNewVehicleData({ ...newVehicleData, type: v });
                                    }
                                }}
                            >
                                <MenuItem value="TRUCK">Camión</MenuItem>
                                <MenuItem value="VAN">Furgoneta</MenuItem>
                                <MenuItem value="CAR">Coche</MenuItem>
                                <MenuItem value="BUS">Autobús</MenuItem>
                                <MenuItem value="MOTORCYCLE">Motocicleta</MenuItem>
                                <MenuItem value="OTHER">Otro</MenuItem>
                            </Select>
                        </FormControl>
                    </Box>
                </DialogContent>
                <DialogActions sx={{ px: 2, pb: 2 }}>
                    <Button onClick={() => setShowCreateVehicle(false)} disabled={creatingVehicle} sx={{ minHeight: 44 }}>
                        Cancelar
                    </Button>
                    <Button
                        onClick={handleCreateVehicle}
                        variant="contained"
                        disabled={creatingVehicle || !newVehicleData.name.trim()}
                        sx={{ minHeight: 44 }}
                    >
                        {creatingVehicle ? 'Creando...' : 'Crear'}
                    </Button>
                </DialogActions>
            </Dialog>
        </Box>
    );
};

export default SubidaManualPage;
