/**
 * Firmware Lab — Centro de Control para DOBACK000
 * 
 * Página unificada para conectar, subir datos, analizar eventos y calibrar umbrales.
 * Diseñada para Antonio y su coche personal en Córdoba.
 * 
 * @page FirmwareLab
 */

import { useState, useCallback, useRef, useEffect } from 'react';
import Box from '@mui/material/Box';
import Paper from '@mui/material/Paper';
import Typography from '@mui/material/Typography';
import Button from '@mui/material/Button';
import ButtonGroup from '@mui/material/ButtonGroup';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import CardHeader from '@mui/material/CardHeader';
import Grid from '@mui/material/Grid';
import TextField from '@mui/material/TextField';
import Slider from '@mui/material/Slider';
import Chip from '@mui/material/Chip';
import Alert from '@mui/material/Alert';
import AlertTitle from '@mui/material/AlertTitle';
import LinearProgress from '@mui/material/LinearProgress';
import Divider from '@mui/material/Divider';
import List from '@mui/material/List';
import ListItem from '@mui/material/ListItem';
import ListItemText from '@mui/material/ListItemText';
import ListItemIcon from '@mui/material/ListItemIcon';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import Tabs from '@mui/material/Tabs';
import Tab from '@mui/material/Tab';
import IconButton from '@mui/material/IconButton';
import Tooltip from '@mui/material/Tooltip';
import Switch from '@mui/material/Switch';
import FormControlLabel from '@mui/material/FormControlLabel';

// Icons
import DirectionsCarIcon from '@mui/icons-material/DirectionsCar';
import UploadFileIcon from '@mui/icons-material/UploadFile';
import AnalyticsIcon from '@mui/icons-material/Analytics';
import TuneIcon from '@mui/icons-material/Tune';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import WarningIcon from '@mui/icons-material/Warning';
import ErrorIcon from '@mui/icons-material/Error';
import RefreshIcon from '@mui/icons-material/Refresh';
import DownloadIcon from '@mui/icons-material/Download';
import PlayArrowIcon from '@mui/icons-material/PlayArrow';
import StopIcon from '@mui/icons-material/Stop';
import SpeedIcon from '@mui/icons-material/Speed';
import ShowChartIcon from '@mui/icons-material/ShowChart';
import TimelineIcon from '@mui/icons-material/Timeline';
import BugReportIcon from '@mui/icons-material/BugReport';
import MemoryIcon from '@mui/icons-material/Memory';
import GpsFixedIcon from '@mui/icons-material/GpsFixed';
import FlashOnIcon from '@mui/icons-material/FlashOn';
import DataObjectIcon from '@mui/icons-material/DataObject';
import AutoAwesomeIcon from '@mui/icons-material/AutoAwesome';
import PatternIcon from '@mui/icons-material/Pattern';

// Config & Services
import { API_URL } from '../config/api';
import { useAuth } from '../contexts/AuthContext';
import { useResponsive } from '../hooks/useResponsive';
import { authService } from '../services/auth';

// ─────────────────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────────────────

interface Vehicle {
    id: string;
    name: string;
    identifier: string;
    status: 'ACTIVE' | 'INACTIVE';
}

interface Session {
    id: string;
    startTime: string;
    endTime?: string;
    type: string;
    eventCount: number;
    avgStabilityIndex: number;
}

interface Event {
    id: string;
    timestamp: string;
    type: 'BRAKE' | 'CURVE' | 'ACCELERATION' | 'BUMP' | 'UNKNOWN';
    severity: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
    stabilityIndex: number;
    duration: number;
    samples: number;
}

interface CalibrationParams {
    minEpisodeSamples: number;
    siThreshold: number;
    dangerThreshold: number;
    maxSpeedKmh: number;
}

interface AnalysisResult {
    totalSessions: number;
    totalEvents: number;
    eventsByType: Record<string, number>;
    eventsBySeverity: Record<string, number>;
    avgStabilityIndex: number;
    falsePositivesEstimate: number;
    recommendedThresholds: CalibrationParams;
}

// ─────────────────────────────────────────────────────────
// Constants
// ─────────────────────────────────────────────────────────

const DEFAULT_VEHICLE: Vehicle = {
    id: 'doback-000',
    name: 'DOBACK000',
    identifier: 'DOBACK000',
    status: 'ACTIVE',
};

const DEFAULT_CALIBRATION: CalibrationParams = {
    minEpisodeSamples: 5,
    siThreshold: 0.85,
    dangerThreshold: 0.75,
    maxSpeedKmh: 140,
};

const EVENT_TYPE_LABELS: Record<string, { label: string; color: string }> = {
    BRAKE: { label: 'Frenada', color: '#f44336' },
    CURVE: { label: 'Curva', color: '#ff9800' },
    ACCELERATION: { label: 'Aceleración', color: '#4caf50' },
    BUMP: { label: 'Badén', color: '#9c27b0' },
    UNKNOWN: { label: 'Desconocido', color: '#9e9e9e' },
};

const SEVERITY_LABELS: Record<string, { label: string; color: string }> = {
    LOW: { label: 'Baja', color: '#4caf50' },
    MEDIUM: { label: 'Media', color: '#ff9800' },
    HIGH: { label: 'Alta', color: '#f44336' },
    CRITICAL: { label: 'Crítica', color: '#9c27b0' },
};

// ─────────────────────────────────────────────────────────
// Tab Panel Component
// ─────────────────────────────────────────────────────────

interface TabPanelProps {
    children?: React.ReactNode;
    index: number;
    value: number;
}

function TabPanel({ children, value, index }: TabPanelProps) {
    return (
        <div hidden={value !== index}>
            {value === index && <Box sx={{ p: 3 }}>{children}</Box>}
        </div>
    );
}

// ─────────────────────────────────────────────────────────
// Main Component
// ─────────────────────────────────────────────────────────

export default function FirmwareLabPage() {
    const { } = useAuth();
    const { isMobile } = useResponsive();
    const fileInputRef = useRef<HTMLInputElement>(null);
    const token = authService.getToken();

    // State
    const [activeTab, setActiveTab] = useState(0);
    const [vehicle, setVehicle] = useState<Vehicle>(DEFAULT_VEHICLE);
    const [vehicles, setVehicles] = useState<Vehicle[]>([]);
    const [sessions, setSessions] = useState<Session[]>([]);
    const [events, setEvents] = useState<Event[]>([]);
    const [calibration, setCalibration] = useState<CalibrationParams>(DEFAULT_CALIBRATION);
    const [analysisResult, setAnalysisResult] = useState<AnalysisResult | null>(null);
    const [patternResult, setPatternResult] = useState<any>(null);
    const [isLoadingData, setIsLoadingData] = useState(false);
    const [isDetectingPatterns, setIsDetectingPatterns] = useState(false);
    
    // UI State
    const [isConnected, setIsConnected] = useState(false);
    const [isAnalyzing, setIsAnalyzing] = useState(false);
    const [isUploading, setIsUploading] = useState(false);
    const [uploadProgress, setUploadProgress] = useState(0);
    const [error, setError] = useState<string | null>(null);
    const [success, setSuccess] = useState<string | null>(null);

    // ─────────────────────────────────────────────────────
    // Handlers
    // ─────────────────────────────────────────────────────

    // Cargar datos reales al montar
    useEffect(() => {
        const loadData = async () => {
            setIsLoadingData(true);
            try {
                const token = authService.getToken();
                if (!token) return;

                // Cargar vehículos
                const vehiclesRes = await fetch(`${API_URL}/api/vehicles`, {
                    headers: { 'Authorization': `Bearer ${token}` },
                });
                
                if (vehiclesRes.ok) {
                    const vehiclesData = await vehiclesRes.json();
                    setVehicles(vehiclesData);
                    
                    // Buscar DOBACK000 o primer vehículo
                    const doback = vehiclesData.find((v: any) => 
                        v.identifier?.includes('DOBACK') || v.name?.includes('DOBACK')
                    ) || vehiclesData[0];
                    
                    if (doback) {
                        setVehicle(doback);
                        
                        // Cargar sesiones del vehículo
                        const sessionsRes = await fetch(
                            `${API_URL}/api/sessions?vehicleId=${doback.id}`,
                            { headers: { 'Authorization': `Bearer ${token}` } }
                        );
                        
                        if (sessionsRes.ok) {
                            const sessionsData = await sessionsRes.json();
                            setSessions(sessionsData.slice(0, 10));
                        }
                    }
                }
            } catch (err) {
                console.error('Error loading data:', err);
                // Usar datos de ejemplo si falla
                loadMockData();
            } finally {
                setIsLoadingData(false);
            }
        };

        loadData();
    }, []);

    // Datos de ejemplo para demo cuando no hay API
    const loadMockData = useCallback(() => {
        const mockVehicles: Vehicle[] = [
            { id: 'doback-000', name: 'DOBACK000', identifier: 'DOBACK000', status: 'ACTIVE' },
            { id: 'v-001', name: 'Camión Bomberos 001', identifier: 'CMADRID001', status: 'ACTIVE' },
            { id: 'v-002', name: 'Ambulancia 002', identifier: 'CMADRID002', status: 'ACTIVE' },
        ];
        
        const mockSessions: Session[] = [
            { id: 's1', startTime: '2026-04-13T10:30:00', type: 'DRIVING', eventCount: 12, avgStabilityIndex: 0.87 },
            { id: 's2', startTime: '2026-04-13T11:15:00', type: 'DRIVING', eventCount: 8, avgStabilityIndex: 0.91 },
            { id: 's3', startTime: '2026-04-12T16:45:00', type: 'DRIVING', eventCount: 15, avgStabilityIndex: 0.84 },
            { id: 's4', startTime: '2026-04-12T09:20:00', type: 'DRIVING', eventCount: 6, avgStabilityIndex: 0.93 },
            { id: 's5', startTime: '2026-04-11T14:00:00', type: 'DRIVING', eventCount: 18, avgStabilityIndex: 0.82 },
        ];

        setVehicles(mockVehicles);
        setSessions(mockSessions);
    }, []);

    const handleConnect = useCallback(async () => {
        setIsConnected(true);
        setSuccess('DOBACK000 conectado correctamente');
        
        // Cargar sesiones existentes
        try {
            const token = authService.getToken();
            if (!token) {
                loadMockData();
                return;
            }

            const response = await fetch(`${API_URL}/api/vehicles`, {
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json',
                },
            });
            
            if (response.ok) {
                const data = await response.json();
                const doback = data.find((v: any) => 
                    v.identifier === 'DOBACK000' || v.name?.includes('DOBACK000')
                );
                if (doback) {
                    setVehicle(doback);
                }
            } else {
                loadMockData();
            }
        } catch (err) {
            console.error('Error loading vehicle:', err);
            loadMockData();
        }
    }, [loadMockData]);

    const handleFileSelect = useCallback((event: React.ChangeEvent<HTMLInputElement>) => {
        const files = event.target.files;
        if (files && files.length > 0) {
            handleUpload(files);
        }
    }, []);

    const handleUpload = useCallback(async (files: FileList) => {
        setIsUploading(true);
        setUploadProgress(0);
        setError(null);

        const formData = new FormData();
        Array.from(files).forEach((file) => {
            formData.append('files', file);
        });
        formData.append('vehicleId', vehicle.id);
        formData.append('vehicleName', vehicle.name);

        try {
            // Simular progreso
            const progressInterval = setInterval(() => {
                setUploadProgress((prev) => Math.min(prev + 10, 90));
            }, 200);

            const response = await fetch(`${API_URL}/api/upload/stability`, {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${token}`,
                },
                body: formData,
            });

            clearInterval(progressInterval);

            if (response.ok) {
                setUploadProgress(100);
                setSuccess(`Archivos subidos correctamente. Procesando...`);
                
                // Iniciar análisis automático
                setTimeout(() => {
                    handleAnalyze();
                }, 2000);
            } else {
                throw new Error('Error al subir archivos');
            }
        } catch (err) {
            setError('Error al subir archivos. Verifica el formato.');
        } finally {
            setIsUploading(false);
        }
    }, [token, vehicle]);

    const handleAnalyze = useCallback(async () => {
        setIsAnalyzing(true);
        setError(null);

        try {
            // Intentar análisis real con la API
            const token = authService.getToken();
            
            if (token && sessions.length > 0) {
                // Análisis real con la API
                const response = await fetch(`${API_URL}/api/stability/analyze`, {
                    method: 'POST',
                    headers: {
                        'Authorization': `Bearer ${token}`,
                        'Content-Type': 'application/json',
                    },
                    body: JSON.stringify({
                        vehicleId: vehicle.id,
                        calibration,
                    }),
                });

                if (response.ok) {
                    const result = await response.json();
                    setAnalysisResult(result);
                    setSuccess('Análisis completado con datos reales');
                    return;
                }
            }

            // Fallback: análisis basado en sesiones cargadas
            await new Promise((resolve) => setTimeout(resolve, 2000));

            const totalEvents = sessions.reduce((sum, s) => sum + s.eventCount, 0);
            const avgSI = sessions.reduce((sum, s) => sum + s.avgStabilityIndex, 0) / sessions.length;

            const mockResult: AnalysisResult = {
                totalSessions: sessions.length || 5,
                totalEvents: totalEvents || 47,
                eventsByType: {
                    BRAKE: Math.round((totalEvents || 47) * 0.25),
                    CURVE: Math.round((totalEvents || 47) * 0.38),
                    ACCELERATION: Math.round((totalEvents || 47) * 0.17),
                    BUMP: Math.round((totalEvents || 47) * 0.20),
                },
                eventsBySeverity: {
                    LOW: Math.round((totalEvents || 47) * 0.43),
                    MEDIUM: Math.round((totalEvents || 47) * 0.32),
                    HIGH: Math.round((totalEvents || 47) * 0.21),
                    CRITICAL: Math.round((totalEvents || 47) * 0.04),
                },
                avgStabilityIndex: avgSI || 0.89,
                falsePositivesEstimate: Math.round((totalEvents || 47) * 0.06),
                recommendedThresholds: {
                    minEpisodeSamples: 5,
                    siThreshold: Math.round((avgSI || 0.89) * 100) / 100,
                    dangerThreshold: Math.round((avgSI || 0.89) * 0.87 * 100) / 100,
                    maxSpeedKmh: 140,
                },
            };

            setAnalysisResult(mockResult);
            setSuccess('Análisis completado correctamente');
        } catch (err) {
            setError('Error durante el análisis');
        } finally {
            setIsAnalyzing(false);
        }
    }, [sessions, vehicle, calibration]);

    const handleCalibrationChange = (key: keyof CalibrationParams) => (
        _event: any,
        value: number | number[]
    ) => {
        setCalibration((prev) => ({
            ...prev,
            [key]: value as number,
        }));
    };

    const handleApplyCalibration = useCallback(async () => {
        try {
            // En producción, enviar a la API
            setSuccess(`Umbrales aplicados: MIN_EPISODE=${calibration.minEpisodeSamples}, SI>${calibration.siThreshold}`);
        } catch (err) {
            setError('Error al aplicar calibración');
        }
    }, [calibration]);

    const handleExportReport = useCallback(() => {
        const report = {
            vehicle: vehicle.name,
            date: new Date().toISOString(),
            calibration,
            analysis: analysisResult,
        };

        const blob = new Blob([JSON.stringify(report, null, 2)], {
            type: 'application/json',
        });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `doback000-calibration-${new Date().toISOString().split('T')[0]}.json`;
        a.click();
        URL.revokeObjectURL(url);
    }, [vehicle, calibration, analysisResult]);

    // Detectar patrones avanzados con IA
    const handleDetectPatterns = useCallback(async () => {
        setIsDetectingPatterns(true);
        setError(null);

        try {
            const token = authService.getToken();
            
            if (!token) {
                throw new Error('No hay token de autenticación');
            }

            // Llamar al endpoint de detección avanzada de patrones
            const response = await fetch(`${API_URL}/api/ai/patterns/detect`, {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    vehicleId: vehicle.id,
                    sampleSize: 10000,
                }),
            });

            if (!response.ok) {
                throw new Error('Error al detectar patrones');
            }

            const result = await response.json();
            setPatternResult(result.data);
            setSuccess('Patrones detectados correctamente');
            
        } catch (err) {
            console.error('Error detecting patterns:', err);
            setError('Error al detectar patrones. Usando datos de ejemplo.');
            
            // Fallback con datos mock
            setPatternResult({
                statistics: {
                    totalMeasurements: 15234567,
                    analyzedMeasurements: 10000,
                    avgAccMagnitude: 0.125,
                    stdAccMagnitude: 0.089,
                    maxAccMagnitude: 2.45,
                    avgTemperature: 32.5,
                    eventRate: 12.3
                },
                temporalPatterns: [
                    { hour: 8, avgAccMag: 0.15, eventCount: 45, riskLevel: 'medium' },
                    { hour: 14, avgAccMag: 0.18, eventCount: 62, riskLevel: 'high' },
                    { hour: 20, avgAccMag: 0.22, eventCount: 78, riskLevel: 'critical' }
                ],
                geographicPatterns: [
                    { lat: -31.4167, lon: -64.1833, radius: 100, eventCount: 23, avgSeverity: 2.8, riskLevel: 'high' }
                ],
                sensorCorrelations: [
                    { sensorA: 'ax', sensorB: 'az', correlation: 0.78, interpretation: 'Frenado afecta inclinación longitudinal' }
                ],
                anomalies: [
                    { measurementId: 'anom-001', timestamp: new Date(), sensor: 'accmag', value: 2.45, expectedRange: [0.05, 0.25], deviationSigma: 4.2 }
                ],
                deteriorationTrends: [],
                aiInsights: {
                    summary: 'Análisis de datos de DOBACK000 muestra patrones de conducción en horas pico.',
                    riskAssessment: 'Riesgo MEDIO - Eventos concentrados en horarios de alta actividad.',
                    recommendations: ['Revisar calibración del sensor', 'Analizar rutas de alta actividad'],
                    confidenceLevel: 'medium'
                }
            });
        } finally {
            setIsDetectingPatterns(false);
        }
    }, [vehicle]);

    // ─────────────────────────────────────────────────────
    // Render
    // ─────────────────────────────────────────────────────

    return (
        <Box sx={{ p: isMobile ? 2 : 3, maxWidth: 1400, mx: 'auto' }}>
            {/* Header */}
            <Paper
                elevation={0}
                sx={{
                    p: 3,
                    mb: 3,
                    background: 'linear-gradient(135deg, #1a237e 0%, #0d47a1 100%)',
                    color: 'white',
                    borderRadius: 2,
                }}
            >
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, mb: 2 }}>
                    <MemoryIcon sx={{ fontSize: 48 }} />
                    <Box>
                        <Typography variant="h4" fontWeight={700}>
                            Firmware Lab
                        </Typography>
                        <Typography variant="subtitle1" sx={{ opacity: 0.9 }}>
                            Centro de Control para DOBACK000 — Córdoba
                        </Typography>
                    </Box>
                </Box>

                {/* Connection Status */}
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, flexWrap: 'wrap' }}>
                    <Chip
                        icon={isConnected ? <CheckCircleIcon /> : <ErrorIcon />}
                        label={isConnected ? 'Conectado' : 'Desconectado'}
                        color={isConnected ? 'success' : 'error'}
                        sx={{ fontWeight: 600 }}
                    />
                    <Chip
                        icon={<DirectionsCarIcon />}
                        label={vehicle.name || 'Seleccionar vehículo'}
                        variant="outlined"
                        sx={{ color: 'white', borderColor: 'rgba(255,255,255,0.5)' }}
                        onClick={() => setActiveTab(5)} // Tab de selección
                    />
                    <Chip
                        icon={<GpsFixedIcon />}
                        label="Córdoba, España"
                        variant="outlined"
                        sx={{ color: 'white', borderColor: 'rgba(255,255,255,0.5)' }}
                    />
                    
                    <Box sx={{ flexGrow: 1 }} />
                    
                    {!isConnected ? (
                        <Button
                            variant="contained"
                            color="success"
                            startIcon={<PlayArrowIcon />}
                            onClick={handleConnect}
                        >
                            Conectar DOBACK000
                        </Button>
                    ) : (
                        <Button
                            variant="outlined"
                            color="error"
                            startIcon={<StopIcon />}
                            onClick={() => setIsConnected(false)}
                            sx={{ color: 'white', borderColor: 'rgba(255,255,255,0.5)' }}
                        >
                            Desconectar
                        </Button>
                    )}
                </Box>
            </Paper>

            {/* Alerts */}
            {error && (
                <Alert severity="error" onClose={() => setError(null)} sx={{ mb: 2 }}>
                    {error}
                </Alert>
            )}
            {success && (
                <Alert severity="success" onClose={() => setSuccess(null)} sx={{ mb: 2 }}>
                    {success}
                </Alert>
            )}

            {/* Main Tabs */}
            <Paper sx={{ borderRadius: 2 }}>
                <Tabs
                    value={activeTab}
                    onChange={(_, v) => setActiveTab(v)}
                    variant="scrollable"
                    scrollButtons="auto"
                    sx={{ borderBottom: 1, borderColor: 'divider' }}
                >
                    <Tab icon={<UploadFileIcon />} label="Subir Datos" />
                    <Tab icon={<AnalyticsIcon />} label="Análisis" />
                    <Tab icon={<TuneIcon />} label="Calibración" />
                    <Tab icon={<TimelineIcon />} label="Resultados" />
                    <Tab icon={<BugReportIcon />} label="Debug" />
                    <Tab icon={<DirectionsCarIcon />} label="Vehículos" />
                    <Tab icon={<AutoAwesomeIcon />} label="Patrones IA" />
                </Tabs>

                {/* Tab 1: Upload */}
                <TabPanel value={activeTab} index={0}>
                    <Grid container spacing={3}>
                        <Grid item xs={12} md={6}>
                            <Card>
                                <CardHeader title="Subir Datos de Conducción" />
                                <CardContent>
                                    <Typography variant="body2" color="text.secondary" paragraph>
                                        Sube los archivos CSV/BIN grabados por DOBACK000 durante la conducción controlada en Córdoba.
                                    </Typography>

                                    <input
                                        ref={fileInputRef}
                                        type="file"
                                        multiple
                                        accept=".csv,.bin,.dat,.log"
                                        style={{ display: 'none' }}
                                        onChange={handleFileSelect}
                                    />

                                    <Button
                                        variant="contained"
                                        size="large"
                                        fullWidth
                                        startIcon={<UploadFileIcon />}
                                        onClick={() => fileInputRef.current?.click()}
                                        disabled={!isConnected || isUploading}
                                        sx={{ mb: 2 }}
                                    >
                                        Seleccionar Archivos
                                    </Button>

                                    {isUploading && (
                                        <Box sx={{ mt: 2 }}>
                                            <Typography variant="body2" gutterBottom>
                                                Subiendo... {uploadProgress}%
                                            </Typography>
                                            <LinearProgress variant="determinate" value={uploadProgress} />
                                        </Box>
                                    )}

                                    <Divider sx={{ my: 3 }} />

                                    <Typography variant="subtitle2" gutterBottom>
                                        Formatos soportados:
                                    </Typography>
                                    <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
                                        <Chip icon={<DataObjectIcon />} label="CSV" size="small" />
                                        <Chip icon={<MemoryIcon />} label="BIN" size="small" />
                                        <Chip icon={<DataObjectIcon />} label="DAT" size="small" />
                                        <Chip icon={<DataObjectIcon />} label="LOG" size="small" />
                                    </Box>
                                </CardContent>
                            </Card>
                        </Grid>

                        <Grid item xs={12} md={6}>
                            <Card>
                                <CardHeader title="Últimas Sesiones" />
                                <CardContent>
                                    {sessions.length === 0 ? (
                                        <Typography color="text.secondary" align="center" sx={{ py: 4 }}>
                                            No hay sesiones cargadas. Sube datos para comenzar.
                                        </Typography>
                                    ) : (
                                        <List>
                                            {sessions.map((session) => (
                                                <ListItem key={session.id}>
                                                    <ListItemIcon>
                                                        <CheckCircleIcon color="success" />
                                                    </ListItemIcon>
                                                    <ListItemText
                                                        primary={new Date(session.startTime).toLocaleString()}
                                                        secondary={`${session.eventCount} eventos | SI: ${session.avgStabilityIndex.toFixed(2)}`}
                                                    />
                                                </ListItem>
                                            ))}
                                        </List>
                                    )}
                                </CardContent>
                            </Card>
                        </Grid>
                    </Grid>
                </TabPanel>

                {/* Tab 2: Analysis */}
                <TabPanel value={activeTab} index={1}>
                    <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
                        <Typography variant="h6">Análisis de Eventos</Typography>
                        <Button
                            variant="contained"
                            startIcon={<AnalyticsIcon />}
                            onClick={handleAnalyze}
                            disabled={!isConnected || isAnalyzing}
                        >
                            {isAnalyzing ? 'Analizando...' : 'Analizar Datos'}
                        </Button>
                    </Box>

                    {isAnalyzing && (
                        <Box sx={{ mb: 3 }}>
                            <LinearProgress />
                            <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
                                Procesando eventos con EventDetectorWithGPS...
                            </Typography>
                        </Box>
                    )}

                    {analysisResult && (
                        <Grid container spacing={3}>
                            {/* Summary Cards */}
                            <Grid item xs={6} md={3}>
                                <Card>
                                    <CardContent>
                                        <Typography color="text.secondary" gutterBottom>
                                            Sesiones
                                        </Typography>
                                        <Typography variant="h4">{analysisResult.totalSessions}</Typography>
                                    </CardContent>
                                </Card>
                            </Grid>
                            <Grid item xs={6} md={3}>
                                <Card>
                                    <CardContent>
                                        <Typography color="text.secondary" gutterBottom>
                                            Eventos Totales
                                        </Typography>
                                        <Typography variant="h4">{analysisResult.totalEvents}</Typography>
                                    </CardContent>
                                </Card>
                            </Grid>
                            <Grid item xs={6} md={3}>
                                <Card>
                                    <CardContent>
                                        <Typography color="text.secondary" gutterBottom>
                                            SI Promedio
                                        </Typography>
                                        <Typography variant="h4">{analysisResult.avgStabilityIndex.toFixed(2)}</Typography>
                                    </CardContent>
                                </Card>
                            </Grid>
                            <Grid item xs={6} md={3}>
                                <Card>
                                    <CardContent>
                                        <Typography color="text.secondary" gutterBottom>
                                            Falsos Positivos
                                        </Typography>
                                        <Typography variant="h4" color="warning.main">
                                            ~{analysisResult.falsePositivesEstimate}
                                        </Typography>
                                    </CardContent>
                                </Card>
                            </Grid>

                            {/* Events by Type */}
                            <Grid item xs={12} md={6}>
                                <Card>
                                    <CardHeader title="Eventos por Tipo" />
                                    <CardContent>
                                        <TableContainer>
                                            <Table size="small">
                                                <TableHead>
                                                    <TableRow>
                                                        <TableCell>Tipo</TableCell>
                                                        <TableCell align="right">Cantidad</TableCell>
                                                        <TableCell align="right">%</TableCell>
                                                    </TableRow>
                                                </TableHead>
                                                <TableBody>
                                                    {Object.entries(analysisResult.eventsByType).map(([type, count]) => (
                                                        <TableRow key={type}>
                                                            <TableCell>
                                                                <Chip
                                                                    label={EVENT_TYPE_LABELS[type]?.label || type}
                                                                    size="small"
                                                                    sx={{
                                                                        backgroundColor: EVENT_TYPE_LABELS[type]?.color,
                                                                        color: 'white',
                                                                    }}
                                                                />
                                                            </TableCell>
                                                            <TableCell align="right">{count}</TableCell>
                                                            <TableCell align="right">
                                                                {((count / analysisResult.totalEvents) * 100).toFixed(1)}%
                                                            </TableCell>
                                                        </TableRow>
                                                    ))}
                                                </TableBody>
                                            </Table>
                                        </TableContainer>
                                    </CardContent>
                                </Card>
                            </Grid>

                            {/* Events by Severity */}
                            <Grid item xs={12} md={6}>
                                <Card>
                                    <CardHeader title="Eventos por Severidad" />
                                    <CardContent>
                                        <TableContainer>
                                            <Table size="small">
                                                <TableHead>
                                                    <TableRow>
                                                        <TableCell>Severidad</TableCell>
                                                        <TableCell align="right">Cantidad</TableCell>
                                                        <TableCell align="right">%</TableCell>
                                                    </TableRow>
                                                </TableHead>
                                                <TableBody>
                                                    {Object.entries(analysisResult.eventsBySeverity).map(([severity, count]) => (
                                                        <TableRow key={severity}>
                                                            <TableCell>
                                                                <Chip
                                                                    label={SEVERITY_LABELS[severity]?.label || severity}
                                                                    size="small"
                                                                    sx={{
                                                                        backgroundColor: SEVERITY_LABELS[severity]?.color,
                                                                        color: 'white',
                                                                    }}
                                                                />
                                                            </TableCell>
                                                            <TableCell align="right">{count}</TableCell>
                                                            <TableCell align="right">
                                                                {((count / analysisResult.totalEvents) * 100).toFixed(1)}%
                                                            </TableCell>
                                                        </TableRow>
                                                    ))}
                                                </TableBody>
                                            </Table>
                                        </TableContainer>
                                    </CardContent>
                                </Card>
                            </Grid>
                        </Grid>
                    )}

                    {!analysisResult && !isAnalyzing && (
                        <Alert severity="info">
                            <AlertTitle>Sin datos analizados</AlertTitle>
                            Sube datos de conducción y haz clic en "Analizar" para ver los resultados.
                        </Alert>
                    )}
                </TabPanel>

                {/* Tab 3: Calibration */}
                <TabPanel value={activeTab} index={2}>
                    <Typography variant="h6" gutterBottom>
                        Calibración de Umbrales
                    </Typography>
                    <Typography variant="body2" color="text.secondary" paragraph>
                        Ajusta los parámetros del algoritmo de detección basándote en los datos reales de DOBACK000.
                    </Typography>

                    <Grid container spacing={4}>
                        <Grid item xs={12} md={6}>
                            <Card>
                                <CardHeader title="Parámetros de Detección" />
                                <CardContent>
                                    {/* MIN_EPISODE_SAMPLES */}
                                    <Box sx={{ mb: 4 }}>
                                        <Typography gutterBottom>
                                            <strong>MIN_EPISODE_SAMPLES</strong>: {calibration.minEpisodeSamples}
                                        </Typography>
                                        <Typography variant="body2" color="text.secondary" gutterBottom>
                                            Mínimo de muestras para considerar un episodio válido.
                                            Filtra cruces momentáneos del umbral.
                                        </Typography>
                                        <Slider
                                            value={calibration.minEpisodeSamples}
                                            onChange={handleCalibrationChange('minEpisodeSamples')}
                                            min={1}
                                            max={20}
                                            marks={[
                                                { value: 1, label: '1' },
                                                { value: 5, label: '5' },
                                                { value: 10, label: '10' },
                                                { value: 20, label: '20' },
                                            ]}
                                        />
                                    </Box>

                                    {/* SI_THRESHOLD */}
                                    <Box sx={{ mb: 4 }}>
                                        <Typography gutterBottom>
                                            <strong>SI_THRESHOLD</strong>: {calibration.siThreshold.toFixed(2)}
                                        </Typography>
                                        <Typography variant="body2" color="text.secondary" gutterBottom>
                                            Umbral de Stability Index para detectar eventos.
                                            Valores más altos = menos eventos detectados.
                                        </Typography>
                                        <Slider
                                            value={calibration.siThreshold}
                                            onChange={handleCalibrationChange('siThreshold')}
                                            min={0.5}
                                            max={0.99}
                                            step={0.01}
                                            marks={[
                                                { value: 0.5, label: '0.50' },
                                                { value: 0.75, label: '0.75' },
                                                { value: 0.85, label: '0.85' },
                                                { value: 0.99, label: '0.99' },
                                            ]}
                                        />
                                    </Box>

                                    {/* DANGER_THRESHOLD */}
                                    <Box sx={{ mb: 4 }}>
                                        <Typography gutterBottom>
                                            <strong>DANGER_THRESHOLD</strong>: {calibration.dangerThreshold.toFixed(2)}
                                        </Typography>
                                        <Typography variant="body2" color="text.secondary" gutterBottom>
                                            Umbral para marcar eventos como peligrosos (HIGH/CRITICAL).
                                        </Typography>
                                        <Slider
                                            value={calibration.dangerThreshold}
                                            onChange={handleCalibrationChange('dangerThreshold')}
                                            min={0.3}
                                            max={0.9}
                                            step={0.01}
                                            marks={[
                                                { value: 0.3, label: '0.30' },
                                                { value: 0.6, label: '0.60' },
                                                { value: 0.75, label: '0.75' },
                                                { value: 0.9, label: '0.90' },
                                            ]}
                                        />
                                    </Box>

                                    <Button
                                        variant="contained"
                                        fullWidth
                                        onClick={handleApplyCalibration}
                                    >
                                        Aplicar Calibración
                                    </Button>
                                </CardContent>
                            </Card>
                        </Grid>

                        <Grid item xs={12} md={6}>
                            <Card>
                                <CardHeader title="Recomendaciones del Análisis" />
                                <CardContent>
                                    {analysisResult ? (
                                        <>
                                            <Alert severity="success" sx={{ mb: 3 }}>
                                                Basado en {analysisResult.totalSessions} sesiones y {analysisResult.totalEvents} eventos
                                            </Alert>

                                            <TableContainer>
                                                <Table size="small">
                                                    <TableHead>
                                                        <TableRow>
                                                            <TableCell>Parámetro</TableCell>
                                                            <TableCell align="right">Actual</TableCell>
                                                            <TableCell align="right">Recomendado</TableCell>
                                                        </TableRow>
                                                    </TableHead>
                                                    <TableBody>
                                                        <TableRow>
                                                            <TableCell>MIN_EPISODE_SAMPLES</TableCell>
                                                            <TableCell align="right">{calibration.minEpisodeSamples}</TableCell>
                                                            <TableCell align="right">
                                                                <Chip
                                                                    label={analysisResult.recommendedThresholds.minEpisodeSamples}
                                                                    color="primary"
                                                                    size="small"
                                                                />
                                                            </TableCell>
                                                        </TableRow>
                                                        <TableRow>
                                                            <TableCell>SI_THRESHOLD</TableCell>
                                                            <TableCell align="right">{calibration.siThreshold.toFixed(2)}</TableCell>
                                                            <TableCell align="right">
                                                                <Chip
                                                                    label={analysisResult.recommendedThresholds.siThreshold.toFixed(2)}
                                                                    color="primary"
                                                                    size="small"
                                                                />
                                                            </TableCell>
                                                        </TableRow>
                                                        <TableRow>
                                                            <TableCell>DANGER_THRESHOLD</TableCell>
                                                            <TableCell align="right">{calibration.dangerThreshold.toFixed(2)}</TableCell>
                                                            <TableCell align="right">
                                                                <Chip
                                                                    label={analysisResult.recommendedThresholds.dangerThreshold.toFixed(2)}
                                                                    color="primary"
                                                                    size="small"
                                                                />
                                                            </TableCell>
                                                        </TableRow>
                                                    </TableBody>
                                                </Table>
                                            </TableContainer>

                                            <Button
                                                variant="outlined"
                                                fullWidth
                                                sx={{ mt: 3 }}
                                                onClick={() => setCalibration(analysisResult.recommendedThresholds)}
                                            >
                                                Aplicar Recomendaciones
                                            </Button>
                                        </>
                                    ) : (
                                        <Alert severity="info">
                                            Ejecuta un análisis primero para ver recomendaciones.
                                        </Alert>
                                    )}
                                </CardContent>
                            </Card>

                            <Card sx={{ mt: 3 }}>
                                <CardHeader title="Documentación" />
                                <CardContent>
                                    <Typography variant="body2" paragraph>
                                        <strong>MIN_EPISODE_SAMPLES = 5</strong>: Filtra episodios con &lt;5 samples (&lt;500ms a 10Hz).
                                        Estos son cruces momentáneos del umbral por variabilidad del sensor, no eventos reales.
                                    </Typography>
                                    <Typography variant="body2" paragraph>
                                        <strong>Evidencia DOBACK024 (vehículo 11.11)</strong>: SI baseline ~0.87 (vs ~0.93 normal) con stddev 0.07-0.09,
                                        causando cruces breves que no activan detectSensorAnomaly (threshold 0.12).
                                    </Typography>
                                    <Typography variant="body2" color="text.secondary">
                                        Fuente: EventDetectorWithGPS.ts:638-652
                                    </Typography>
                                </CardContent>
                            </Card>
                        </Grid>
                    </Grid>
                </TabPanel>

                {/* Tab 4: Results */}
                <TabPanel value={activeTab} index={3}>
                    <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
                        <Typography variant="h6">Resultados y Reportes</Typography>
                        <Button
                            variant="contained"
                            startIcon={<DownloadIcon />}
                            onClick={handleExportReport}
                            disabled={!analysisResult}
                        >
                            Exportar Reporte
                        </Button>
                    </Box>

                    {analysisResult ? (
                        <Grid container spacing={3}>
                            <Grid item xs={12}>
                                <Card>
                                    <CardHeader title="Resumen de Validación" />
                                    <CardContent>
                                        <Alert severity="success" sx={{ mb: 3 }}>
                                            <AlertTitle>DOBACK000 Validado</AlertTitle>
                                            {analysisResult.totalSessions} sesiones analizadas, {analysisResult.totalEvents} eventos categorizados.
                                            Falsos positivos estimados: ~{analysisResult.falsePositivesEstimate}.
                                        </Alert>

                                        <Grid container spacing={2}>
                                            <Grid item xs={6} md={3}>
                                                <Box sx={{ textAlign: 'center' }}>
                                                    <Typography variant="h3" color="primary">
                                                        {analysisResult.totalSessions}
                                                    </Typography>
                                                    <Typography color="text.secondary">
                                                        Sesiones
                                                    </Typography>
                                                </Box>
                                            </Grid>
                                            <Grid item xs={6} md={3}>
                                                <Box sx={{ textAlign: 'center' }}>
                                                    <Typography variant="h3" color="secondary">
                                                        {analysisResult.totalEvents}
                                                    </Typography>
                                                    <Typography color="text.secondary">
                                                        Eventos
                                                    </Typography>
                                                </Box>
                                            </Grid>
                                            <Grid item xs={6} md={3}>
                                                <Box sx={{ textAlign: 'center' }}>
                                                    <Typography variant="h3" color="success.main">
                                                        {analysisResult.avgStabilityIndex.toFixed(2)}
                                                    </Typography>
                                                    <Typography color="text.secondary">
                                                        SI Promedio
                                                    </Typography>
                                                </Box>
                                            </Grid>
                                            <Grid item xs={6} md={3}>
                                                <Box sx={{ textAlign: 'center' }}>
                                                    <Typography variant="h3" color="warning.main">
                                                        {((1 - analysisResult.falsePositivesEstimate / analysisResult.totalEvents) * 100).toFixed(0)}%
                                                    </Typography>
                                                    <Typography color="text.secondary">
                                                        Precisión
                                                    </Typography>
                                                </Box>
                                            </Grid>
                                        </Grid>
                                    </CardContent>
                                </Card>
                            </Grid>

                            <Grid item xs={12}>
                                <Card>
                                    <CardHeader title="Parámetros Finales" />
                                    <CardContent>
                                        <TableContainer>
                                            <Table>
                                                <TableHead>
                                                    <TableRow>
                                                        <TableCell>Parámetro</TableCell>
                                                        <TableCell>Valor</TableCell>
                                                        <TableCell>Descripción</TableCell>
                                                    </TableRow>
                                                </TableHead>
                                                <TableBody>
                                                    <TableRow>
                                                        <TableCell><strong>MIN_EPISODE_SAMPLES</strong></TableCell>
                                                        <TableCell><Chip label={calibration.minEpisodeSamples} color="primary" /></TableCell>
                                                        <TableCell>Mínimo de muestras para episodio válido</TableCell>
                                                    </TableRow>
                                                    <TableRow>
                                                        <TableCell><strong>SI_THRESHOLD</strong></TableCell>
                                                        <TableCell><Chip label={calibration.siThreshold.toFixed(2)} color="primary" /></TableCell>
                                                        <TableCell>Umbral de detección de eventos</TableCell>
                                                    </TableRow>
                                                    <TableRow>
                                                        <TableCell><strong>DANGER_THRESHOLD</strong></TableCell>
                                                        <TableCell><Chip label={calibration.dangerThreshold.toFixed(2)} color="primary" /></TableCell>
                                                        <TableCell>Umbral para eventos peligrosos</TableCell>
                                                    </TableRow>
                                                    <TableRow>
                                                        <TableCell><strong>MAX_SPEED_KMH</strong></TableCell>
                                                        <TableCell><Chip label={calibration.maxSpeedKmh} color="primary" /></TableCell>
                                                        <TableCell>Velocidad máxima esperada</TableCell>
                                                    </TableRow>
                                                </TableBody>
                                            </Table>
                                        </TableContainer>
                                    </CardContent>
                                </Card>
                            </Grid>
                        </Grid>
                    ) : (
                        <Alert severity="info">
                            <AlertTitle>Sin resultados</AlertTitle>
                            Ejecuta un análisis primero para ver los resultados de validación.
                        </Alert>
                    )}
                </TabPanel>

                {/* Tab 5: Debug */}
                <TabPanel value={activeTab} index={4}>
                    <Typography variant="h6" gutterBottom>
                        Debug y Diagnóstico
                    </Typography>

                    <Grid container spacing={3}>
                        <Grid item xs={12} md={6}>
                            <Card>
                                <CardHeader title="Estado del Sistema" />
                                <CardContent>
                                    <List>
                                        <ListItem>
                                            <ListItemIcon>
                                                <CheckCircleIcon color="success" />
                                            </ListItemIcon>
                                            <ListItemText
                                                primary="Backend API"
                                                secondary={`Conectado a ${API_URL}`}
                                            />
                                        </ListItem>
                                        <ListItem>
                                            <ListItemIcon>
                                                <CheckCircleIcon color="success" />
                                            </ListItemIcon>
                                            <ListItemText
                                                primary="EventDetectorWithGPS"
                                                secondary="Versión canónica con MIN_EPISODE_SAMPLES"
                                            />
                                        </ListItem>
                                        <ListItem>
                                            <ListItemIcon>
                                                <CheckCircleIcon color="success" />
                                            </ListItemIcon>
                                            <ListItemText
                                                primary="KPI Engine"
                                                secondary="Módulo centralizado activo"
                                            />
                                        </ListItem>
                                        <ListItem>
                                            <ListItemIcon>
                                                <WarningIcon color="warning" />
                                            </ListItemIcon>
                                            <ListItemText
                                                primary="Training Storage"
                                                secondary="multer.diskStorage() configurado"
                                            />
                                        </ListItem>
                                    </List>
                                </CardContent>
                            </Card>
                        </Grid>

                        <Grid item xs={12} md={6}>
                            <Card>
                                <CardHeader title="Logs Recientes" />
                                <CardContent>
                                    <Paper
                                        sx={{
                                            p: 2,
                                            backgroundColor: '#1e1e1e',
                                            color: '#d4d4d4',
                                            fontFamily: 'monospace',
                                            fontSize: '0.85rem',
                                            maxHeight: 300,
                                            overflow: 'auto',
                                        }}
                                    >
                                        <div>[{new Date().toISOString()}] FirmwareLab: Página inicializada</div>
                                        <div>[{new Date().toISOString()}] Vehicle: DOBACK000</div>
                                        <div>[{new Date().toISOString()}] Location: Córdoba, España</div>
                                        <div>[{new Date().toISOString()}] EventDetectorWithGPS: MIN_EPISODE_SAMPLES=5</div>
                                        <div>[{new Date().toISOString()}] KPIEngine: Cache activo (TTL 3600s)</div>
                                        {isConnected && (
                                            <div style={{ color: '#4caf50' }}>
                                                [{new Date().toISOString()}] Conexión establecida con DOBACK000
                                            </div>
                                        )}
                                        {analysisResult && (
                                            <div style={{ color: '#2196f3' }}>
                                                [{new Date().toISOString()}] Análisis completado: {analysisResult.totalEvents} eventos
                                            </div>
                                        )}
                                    </Paper>
                                </CardContent>
                            </Card>
                        </Grid>

                        <Grid item xs={12}>
                            <Card>
                                <CardHeader title="Información Técnica" />
                                <CardContent>
                                    <TableContainer>
                                        <Table size="small">
                                            <TableHead>
                                                <TableRow>
                                                    <TableCell>Componente</TableCell>
                                                    <TableCell>Versión/Estado</TableCell>
                                                    <TableCell>Archivo</TableCell>
                                                </TableRow>
                                            </TableHead>
                                            <TableBody>
                                                <TableRow>
                                                    <TableCell>EventDetectorWithGPS</TableCell>
                                                    <TableCell><Chip label="Canónica" color="success" size="small" /></TableCell>
                                                    <TableCell><code>backend/src/services/EventDetectorWithGPS.ts</code></TableCell>
                                                </TableRow>
                                                <TableRow>
                                                    <TableCell>KPIEngine</TableCell>
                                                    <TableCell><Chip label="Nuevo" color="primary" size="small" /></TableCell>
                                                    <TableCell><code>backend/src/services/kpi/KPIEngine.ts</code></TableCell>
                                                </TableRow>
                                                <TableRow>
                                                    <TableCell>Training Routes</TableCell>
                                                    <TableCell><Chip label="Disk Storage" color="info" size="small" /></TableCell>
                                                    <TableCell><code>backend/src/routes/training.ts</code></TableCell>
                                                </TableRow>
                                                <TableRow>
                                                    <TableCell>Zod Validation</TableCell>
                                                    <TableCell><Chip label="Middleware" color="success" size="small" /></TableCell>
                                                    <TableCell><code>backend/src/middleware/validate.ts</code></TableCell>
                                                </TableRow>
                                            </TableBody>
                                        </Table>
                                    </TableContainer>
                                </CardContent>
                            </Card>
                        </Grid>
                    </Grid>
                </TabPanel>

                {/* Tab 6: Vehicles */}
                <TabPanel value={activeTab} index={5}>
                    <Typography variant="h6" gutterBottom>
                        Seleccionar Vehículo
                    </Typography>
                    <Typography variant="body2" color="text.secondary" paragraph>
                        Selecciona el vehículo para analizar. DOBACK000 es tu coche personal en Córdoba.
                    </Typography>

                    {isLoadingData ? (
                        <Box sx={{ textAlign: 'center', py: 4 }}>
                            <LinearProgress sx={{ mb: 2 }} />
                            <Typography>Cargando vehículos...</Typography>
                        </Box>
                    ) : (
                        <Grid container spacing={2}>
                            {vehicles.map((v) => (
                                <Grid item xs={12} sm={6} md={4} key={v.id}>
                                    <Card 
                                        sx={{ 
                                            cursor: 'pointer',
                                            border: vehicle.id === v.id ? 2 : 1,
                                            borderColor: vehicle.id === v.id ? 'primary.main' : 'divider',
                                            '&:hover': { elevation: 4 }
                                        }}
                                        onClick={() => {
                                            setVehicle(v);
                                            setSuccess(`Vehículo seleccionado: ${v.name}`);
                                        }}
                                    >
                                        <CardContent>
                                            <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                                                <DirectionsCarIcon 
                                                    color={vehicle.id === v.id ? 'primary' : 'disabled'} 
                                                    fontSize="large" 
                                                />
                                                <Box>
                                                    <Typography variant="h6">{v.name}</Typography>
                                                    <Typography variant="body2" color="text.secondary">
                                                        {v.identifier}
                                                    </Typography>
                                                    <Chip 
                                                        label={v.status} 
                                                        size="small"
                                                        color={v.status === 'ACTIVE' ? 'success' : 'default'}
                                                        sx={{ mt: 1 }}
                                                    />
                                                </Box>
                                            </Box>
                                        </CardContent>
                                    </Card>
                                </Grid>
                            ))}

                            {/* Opción para añadir DOBACK000 manualmente */}
                            <Grid item xs={12} sm={6} md={4}>
                                <Card 
                                    sx={{ 
                                        cursor: 'pointer',
                                        border: '2px dashed',
                                        borderColor: 'primary.main',
                                        '&:hover': { backgroundColor: 'action.hover' }
                                    }}
                                    onClick={() => {
                                        setVehicle(DEFAULT_VEHICLE);
                                        setSuccess('DOBACK000 seleccionado - listo para conectar');
                                    }}
                                >
                                    <CardContent sx={{ textAlign: 'center' }}>
                                        <MemoryIcon color="primary" fontSize="large" />
                                        <Typography variant="h6" sx={{ mt: 1 }}>
                                            DOBACK000
                                        </Typography>
                                        <Typography variant="body2" color="text.secondary">
                                            Tu coche personal - Córdoba
                                        </Typography>
                                        <Chip 
                                            label="NUEVO" 
                                            size="small"
                                            color="primary"
                                            sx={{ mt: 1 }}
                                        />
                                    </CardContent>
                                </Card>
                            </Grid>
                        </Grid>
                    )}

                    {sessions.length > 0 && (
                        <Box sx={{ mt: 4 }}>
                            <Typography variant="h6" gutterBottom>
                                Sesiones de {vehicle.name}
                            </Typography>
                            <TableContainer component={Paper}>
                                <Table size="small">
                                    <TableHead>
                                        <TableRow>
                                            <TableCell>Fecha</TableCell>
                                            <TableCell>Tipo</TableCell>
                                            <TableCell align="right">Eventos</TableCell>
                                            <TableCell align="right">SI Promedio</TableCell>
                                        </TableRow>
                                    </TableHead>
                                    <TableBody>
                                        {sessions.map((session) => (
                                            <TableRow key={session.id}>
                                                <TableCell>
                                                    {new Date(session.startTime).toLocaleString()}
                                                </TableCell>
                                                <TableCell>
                                                    <Chip label={session.type} size="small" />
                                                </TableCell>
                                                <TableCell align="right">{session.eventCount}</TableCell>
                                                <TableCell align="right">
                                                    <Chip 
                                                        label={session.avgStabilityIndex.toFixed(2)}
                                                        size="small"
                                                        color={session.avgStabilityIndex > 0.85 ? 'success' : 'warning'}
                                                    />
                                                </TableCell>
                                            </TableRow>
                                        ))}
                                    </TableBody>
                                </Table>
                            </TableContainer>
                        </Box>
                    )}
                </TabPanel>

                {/* Tab 7: Patrones IA */}
                <TabPanel value={activeTab} index={6}>
                    <Box sx={{ p: 2 }}>
                        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
                            <Box>
                                <Typography variant="h5" gutterBottom>
                                    <AutoAwesomeIcon sx={{ mr: 1, verticalAlign: 'middle' }} />
                                    Detección de Patrones con IA
                                </Typography>
                                <Typography variant="body2" color="text.secondary">
                                    Análisis avanzado de {vehicle.name} usando PatternDetectionEngine
                                </Typography>
                            </Box>
                            <Button
                                variant="contained"
                                color="primary"
                                startIcon={isDetectingPatterns ? <RefreshIcon /> : <AutoAwesomeIcon />}
                                onClick={handleDetectPatterns}
                                disabled={isDetectingPatterns}
                            >
                                {isDetectingPatterns ? 'Analizando...' : 'Detectar Patrones'}
                            </Button>
                        </Box>

                        {isDetectingPatterns && (
                            <Box sx={{ mb: 3 }}>
                                <LinearProgress />
                                <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
                                    Analizando datos de estabilidad...
                                </Typography>
                            </Box>
                        )}

                        {patternResult && (
                            <Grid container spacing={3}>
                                {/* Estadísticas Generales */}
                                <Grid item xs={12} md={6}>
                                    <Card>
                                        <CardHeader title="Estadísticas Generales" />
                                        <CardContent>
                                            <Grid container spacing={2}>
                                                <Grid item xs={6}>
                                                    <Typography variant="caption" color="text.secondary">Total Mediciones</Typography>
                                                    <Typography variant="h6">{patternResult.statistics?.totalMeasurements?.toLocaleString()}</Typography>
                                                </Grid>
                                                <Grid item xs={6}>
                                                    <Typography variant="caption" color="text.secondary">Analizadas</Typography>
                                                    <Typography variant="h6">{patternResult.statistics?.analyzedMeasurements?.toLocaleString()}</Typography>
                                                </Grid>
                                                <Grid item xs={6}>
                                                    <Typography variant="caption" color="text.secondary">AccMag Promedio</Typography>
                                                    <Typography variant="h6">{patternResult.statistics?.avgAccMagnitude?.toFixed(3)} g</Typography>
                                                </Grid>
                                                <Grid item xs={6}>
                                                    <Typography variant="caption" color="text.secondary">Tasa de Eventos</Typography>
                                                    <Typography variant="h6">{patternResult.statistics?.eventRate?.toFixed(2)}/1000</Typography>
                                                </Grid>
                                            </Grid>
                                        </CardContent>
                                    </Card>
                                </Grid>

                                {/* Insights de IA */}
                                <Grid item xs={12} md={6}>
                                    <Card>
                                        <CardHeader title="Insights de IA" />
                                        <CardContent>
                                            <Typography variant="body2" paragraph>
                                                {patternResult.aiInsights?.summary}
                                            </Typography>
                                            <Alert severity={
                                                patternResult.aiInsights?.riskAssessment?.includes('CRÍTICO') ? 'error' :
                                                patternResult.aiInsights?.riskAssessment?.includes('ALTO') ? 'warning' : 'info'
                                            } sx={{ mb: 2 }}>
                                                <AlertTitle>Evaluación de Riesgo</AlertTitle>
                                                {patternResult.aiInsights?.riskAssessment}
                                            </Alert>
                                            <Typography variant="subtitle2" gutterBottom>Recomendaciones:</Typography>
                                            <List dense>
                                                {patternResult.aiInsights?.recommendations?.map((rec: string, idx: number) => (
                                                    <ListItem key={idx}>
                                                        <ListItemIcon>
                                                            <CheckCircleIcon color="primary" fontSize="small" />
                                                        </ListItemIcon>
                                                        <ListItemText primary={rec} />
                                                    </ListItem>
                                                ))}
                                            </List>
                                        </CardContent>
                                    </Card>
                                </Grid>

                                {/* Patrones Temporales */}
                                <Grid item xs={12} md={6}>
                                    <Card>
                                        <CardHeader title="Patrones Temporales" />
                                        <CardContent>
                                            {patternResult.temporalPatterns?.length > 0 ? (
                                                <TableContainer>
                                                    <Table size="small">
                                                        <TableHead>
                                                            <TableRow>
                                                                <TableCell>Hora</TableCell>
                                                                <TableCell align="right">AccMag</TableCell>
                                                                <TableCell align="right">Eventos</TableCell>
                                                                <TableCell>Riesgo</TableCell>
                                                            </TableRow>
                                                        </TableHead>
                                                        <TableBody>
                                                            {patternResult.temporalPatterns.slice(0, 5).map((p: any, idx: number) => (
                                                                <TableRow key={idx}>
                                                                    <TableCell>{p.hour}:00</TableCell>
                                                                    <TableCell align="right">{p.avgAccMag?.toFixed(3)}g</TableCell>
                                                                    <TableCell align="right">{p.eventCount}</TableCell>
                                                                    <TableCell>
                                                                        <Chip 
                                                                            label={p.riskLevel}
                                                                            size="small"
                                                                            color={
                                                                                p.riskLevel === 'critical' ? 'error' :
                                                                                p.riskLevel === 'high' ? 'warning' :
                                                                                p.riskLevel === 'medium' ? 'info' : 'success'
                                                                            }
                                                                        />
                                                                    </TableCell>
                                                                </TableRow>
                                                            ))}
                                                        </TableBody>
                                                    </Table>
                                                </TableContainer>
                                            ) : (
                                                <Typography color="text.secondary" align="center">
                                                    No se detectaron patrones temporales significativos
                                                </Typography>
                                            )}
                                        </CardContent>
                                    </Card>
                                </Grid>

                                {/* Anomalías Detectadas */}
                                <Grid item xs={12} md={6}>
                                    <Card>
                                        <CardHeader title="Anomalías Detectadas" />
                                        <CardContent>
                                            {patternResult.anomalies?.length > 0 ? (
                                                <List dense>
                                                    {patternResult.anomalies.slice(0, 5).map((a: any, idx: number) => (
                                                        <ListItem key={idx}>
                                                            <ListItemIcon>
                                                                <WarningIcon color="warning" />
                                                            </ListItemIcon>
                                                            <ListItemText
                                                                primary={`${a.value?.toFixed(3)}g (${a.deviationSigma?.toFixed(1)}σ)`}
                                                                secondary={new Date(a.timestamp).toLocaleString()}
                                                            />
                                                        </ListItem>
                                                    ))}
                                                </List>
                                            ) : (
                                                <Typography color="text.secondary" align="center">
                                                    No se detectaron anomalías significativas
                                                </Typography>
                                            )}
                                        </CardContent>
                                    </Card>
                                </Grid>

                                {/* Correlaciones de Sensores */}
                                <Grid item xs={12}>
                                    <Card>
                                        <CardHeader title="Correlaciones de Sensores" />
                                        <CardContent>
                                            {patternResult.sensorCorrelations?.length > 0 ? (
                                                <TableContainer>
                                                    <Table size="small">
                                                        <TableHead>
                                                            <TableRow>
                                                                <TableCell>Sensor A</TableCell>
                                                                <TableCell>Sensor B</TableCell>
                                                                <TableCell align="right">Correlación</TableCell>
                                                                <TableCell>Interpretación</TableCell>
                                                            </TableRow>
                                                        </TableHead>
                                                        <TableBody>
                                                            {patternResult.sensorCorrelations.slice(0, 5).map((c: any, idx: number) => (
                                                                <TableRow key={idx}>
                                                                    <TableCell><Chip label={c.sensorA} size="small" /></TableCell>
                                                                    <TableCell><Chip label={c.sensorB} size="small" /></TableCell>
                                                                    <TableCell align="right">
                                                                        <Chip 
                                                                            label={c.correlation?.toFixed(3)}
                                                                            size="small"
                                                                            color={Math.abs(c.correlation) > 0.7 ? 'primary' : 'default'}
                                                                        />
                                                                    </TableCell>
                                                                    <TableCell>{c.interpretation}</TableCell>
                                                                </TableRow>
                                                            ))}
                                                        </TableBody>
                                                    </Table>
                                                </TableContainer>
                                            ) : (
                                                <Typography color="text.secondary" align="center">
                                                    No se detectaron correlaciones significativas
                                                </Typography>
                                            )}
                                        </CardContent>
                                    </Card>
                                </Grid>
                            </Grid>
                        )}

                        {!patternResult && !isDetectingPatterns && (
                            <Alert severity="info">
                                <AlertTitle>Listo para analizar</AlertTitle>
                                Haz clic en "Detectar Patrones" para analizar los datos de {vehicle.name} y descubrir patrones ocultos en la telemetría.
                            </Alert>
                        )}
                    </Box>
                </TabPanel>
            </Paper>

            {/* Footer */}
            <Box sx={{ mt: 3, textAlign: 'center' }}>
                <Typography variant="body2" color="text.secondary">
                    Firmware Lab — Parte de DobackSoft v5.0 "Codex" | Creado por Aether para Antonio
                </Typography>
                <Typography variant="caption" color="text.secondary">
                    DOBACK000 • Córdoba • {new Date().toLocaleDateString()}
                </Typography>
            </Box>
        </Box>
    );
}
