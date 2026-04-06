/**
 * 🔍 DEBUG: Analizador Diario de Ingestión
 * 
 * Herramienta para diagnosticar el pipeline de procesamiento.
 * Ejecuta el análisis SIN guardar en BD, mostrando métricas detalladas.
 * 
 * Solo visible para ADMIN.
 * 
 * @version 1.0
 * @date 2025-12-09
 */

import AssessmentIcon from '@mui/icons-material/Assessment';
import BuildIcon from '@mui/icons-material/Build';
import CheckIcon from '@mui/icons-material/CheckCircle';
import CarIcon from '@mui/icons-material/DirectionsCar';
import ErrorIcon from '@mui/icons-material/Error';
import HomeIcon from '@mui/icons-material/Home';
import InfoIcon from '@mui/icons-material/Info';
import KeyIcon from '@mui/icons-material/Key';
import FireIcon from '@mui/icons-material/LocalFireDepartment';
import TruckIcon from '@mui/icons-material/LocalShipping';
import MapIcon from '@mui/icons-material/Map';
import PlayIcon from '@mui/icons-material/PlayArrow';
import IncidentIcon from '@mui/icons-material/ReportProblem';
import RouteIcon from '@mui/icons-material/Route';
import SpeedIcon from '@mui/icons-material/Speed';
import TimerIcon from '@mui/icons-material/Timer';
import Alert from '@mui/material/Alert';
import type { ChipProps } from '@mui/material/Chip';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Chip from '@mui/material/Chip';
import CircularProgress from '@mui/material/CircularProgress';
import Collapse from '@mui/material/Collapse';
import Container from '@mui/material/Container';
import Divider from '@mui/material/Divider';
import Grid from '@mui/material/Grid';
import IconButton from '@mui/material/IconButton';
import LinearProgress from '@mui/material/LinearProgress';
import Paper from '@mui/material/Paper';
import Tab from '@mui/material/Tab';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import Tabs from '@mui/material/Tabs';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import { useTheme } from '@mui/material/styles';
import useMediaQuery from '@mui/material/useMediaQuery';
import 'leaflet/dist/leaflet.css';
import React, { lazy, Suspense, useCallback, useState } from 'react';
import { useDropzone } from 'react-dropzone';

import { FileUploadZone } from '../components/debug/FileUploadZone';
import { OperationalDetailModal } from '../components/debug/OperationalDetailModal';
import { OperationalTimelinePlayer } from '../components/debug/OperationalTimelinePlayer';
import { StabilityEventsTable } from '../components/debug/StabilityEventsTable';
import { VelocityViolationsTable } from '../components/debug/VelocityViolationsTable';
import { useAuth } from '../contexts/AuthContext';
import { apiService } from '../services/api';
import { logger } from '../utils/logger';

// Lazy load componente pesado del mapa
const LazyRouteMap = lazy(() => import('../components/debug/RouteMap').then(module => ({ default: module.RouteMap })));

interface FileInfo {
    name: string;
    size: number;
    type: 'GPS' | 'ESTABILIDAD' | 'ROTATIVO';
    file: File;
}

interface DebugMetrics {
    timestamp: string;
    vehicleId: string;
    siSeries?: Array<{ tMs: number; si: number | null }>;
    date: string;
    duration_ms: number;
    resumenBomberos?: {
        fecha: string | null;
        vehiculo: string | null;
        calidad: string | null;
        distanciaKm: number;
        velocidadMaxKmh: number;
        velocidadMediaKmh: number;
        tiempoEnMovimientoMin: number;
        tiempoParadoMin: number;
        claves: Array<{
            clave: number;
            nombre: string;
            minutos: number;
            porcentaje: number;
            /** Preferido si el backend lo envía. */
            duracionTotalSegundos?: number;
            segundos?: number;
        }>;
        excesos: {
            total: number;
            leves: number;
            moderados: number;
            graves: number;
            top: Array<{ hora: string; velocidad: number; limite: number; exceso: number; ubicacion?: string }>;
        };
        estabilidad: {
            totalEventos: number;
            graves: number;
            moderadas: number;
            leves: number;
            top: Array<{ hora: string; tipo: string; severidad: string; si?: number; descripcion?: string }>;
        };
        narrativas: string[];
    };

    gps: {
        fileName: string | null;
        fileSize: number;
        total_lines: number;
        valid_lines: number;
        invalid_lines: number;
        gaps_detected: number;
        parsing_time_ms: number;
        sessions_detected: number;
        points_per_session: Array<{
            sessionNumber: number;
            startTime: string;
            endTime: string;
            measurements: number;
        }>;
        errors: string[];
        warnings: string[];
    };

    estabilidad: {
        fileName: string | null;
        fileSize: number;
        total_lines: number;
        valid_lines: number;
        invalid_lines: number;
        parsing_time_ms: number;
        sessions_detected: number;
        measurements_per_session: Array<{
            sessionNumber: number;
            startTime: string;
            endTime: string;
            measurements: number;
        }>;
        errors: string[];
        warnings: string[];
    };

    rotativo: {
        fileName: string | null;
        fileSize: number;
        total_lines: number;
        intervals_detected: number;
        parsing_time_ms: number;
        sessions_detected: number;
        inconsistencies: string[];
        errors: string[];
        warnings: string[];
    };

    sessions: {
        gps_sessions: number;
        estabilidad_sessions: number;
        rotativo_sessions: number;
        correlated_sessions: number;
        valid_sessions: number;
        invalid_sessions: number;
        rejected_by_distance: number;
        rejected_by_speed: number;
        rejected_by_no_gps: number;
        correlation_time_ms: number;
        validation_time_ms: number;
        session_details: Array<{
            sessionNumber: number;
            startTime: string;
            endTime: string;
            durationSeconds: number;
            hasEstabilidad: boolean;
            hasGPS: boolean;
            hasRotativo: boolean;
            estabilidadMeasurements: number;
            gpsMeasurements: number;
            rotativoMeasurements: number;
            isValid: boolean;
            invalidReason: string | null;
            observations: string[];
        }>;
    };

    // ✅ NUEVO: Claves operativas
    claves: {
        segmentos: Array<{
            clave: number;
            nombre: string;
            startTime: string;
            endTime: string;
            duracionSegundos: number;
            anchorIdx?: number;
        }>;
        distribucion: Record<number, { cantidad: number; duracionTotal: number; porcentaje: number }>;
        tiempoTotal: number;
        analisis_time_ms: number;
    };

    // ✅ NUEVO: Incidencias de estabilidad
    incidenciasEstabilidad: {
        total: number;
        porTipo: Record<string, number>;
        porSeveridad: Record<string, number>;
        // ✅ NUEVO: Severidad agrupada por timestamp (como Dashboard)
        porSeveridadAgrupada?: Record<string, number>;
        timestampsUnicos?: number;
        eventos: Array<{
            tipo: string;
            severidad: string;
            timestamp: string;
            descripcion: string;
            valores: Record<string, number>;
            lat?: number;
            lon?: number;
            anchorIdx?: number;
        }>;
        analisis_time_ms: number;
    };

    // ✅ PRODUCCIÓN: Análisis de velocidad con límites de camiones
    velocidad: {
        velocidadMaxima: number;
        velocidadMedia: number;
        velocidadMediaEnMovimiento: number;
        distanciaTotal: number;
        tiempoEnMovimiento: number;
        tiempoParado: number;
        violaciones: Array<{
            timestamp: string;
            velocidad: number;
            limite: number;       // ✅ Límite de la vía (camiones)
            exceso: number;       // ✅ Exceso sobre el límite
            tipoVia: string;      // ✅ Tipo de vía detectado
            tipo: string;
            lat?: number;
            lon?: number;
            anchorIdx?: number;
        }>;
        excesosLeves: number;
        excesosModerados: number;
        excesosGraves: number;
        limitesUsados: Record<string, number>; // ✅ Límites aplicados
        analisis_time_ms: number;
    };

    // ✅ NUEVO: Ruta del recorrido para el mapa
    ruta: {
        puntos: Array<{
            lat: number;
            lon: number;
            speed: number;
            timestamp: string;
        }>;
        eventosEstabilidad: Array<{
            lat: number;
            lon: number;
            tipo: string;
            severidad: string;
            timestamp: string;
            si: number;
        }>;
        eventosVelocidad: Array<{
            lat: number;
            lon: number;
            velocidad: number;
            limite: number;
            exceso: number;
            tipo: string;
            timestamp: string;
        }>;
        geocercas?: Array<{
            id: string;
            name: string;
            polygon?: Array<[number, number]>;
            type?: string;
        }>;
        eventosGeocerca?: Array<{
            geofenceId: string;
            geofenceName?: string;
            type: 'ENTER' | 'EXIT';
            lat: number;
            lon: number;
            timestamp: string;
            anchorIdx?: number;
        }>;
        bounds: {
            north: number;
            south: number;
            east: number;
            west: number;
        };
    };

    // ✅ NUEVO: Narrativas explicativas de cada salida
    narrativas: {
        salidas: Array<{
            numero: number;
            titulo: string;
            horaInicio: string;
            horaFin: string;
            duracionMinutos: number;
            distanciaKm: number;
            intervenciones: Array<{
                hora: string;
                ubicacion: string;
                duracionMinutos: number;
            }>;
            segmentos: Array<{
                tipo: 'departure' | 'arrival' | 'transfer' | 'return' | 'idle';
                tipoNombre: string;
                horaInicio: string;
                horaFin: string;
                duracionSegundos: number;
                distanciaMetros: number;
                rotativoOn: boolean;
                coordInicio: { lat: number; lng: number };
                coordFin: { lat: number; lng: number };
                anchorIdx?: number;
            }>;
            timeline: string[];
            rotativoInicio: boolean;
            rotativoFin: boolean;
        }>;
        resumenDia: string[];
        totalSalidas: number;
        totalIntervenciones: number;
    };

    summary: {
        archivos_procesados: number;
        sesiones_detectadas: number;
        sesiones_validas: number;
        sesiones_rechazadas: number;
        incidencias_totales: number;
        excesos_velocidad: number;
        tiempo_emergencia: number;
        tiempo_incendio: number;
        calidad_general: string;
    };

    warnings: string[];
    errors: string[];

    // ✅ NUEVO: Timeline operativa unificada
    timeline?: Array<{
        idx: number;
        tMs: number;
        timestamp: string;
        lat: number;
        lon: number;
        speedKmh: number | null;
        rotativo: 'ON' | 'OFF' | 'UNKNOWN';
        opKey: 0 | 1 | 2 | 3 | 5;
        inGeofence: boolean;
        geofenceId?: string;
        geofenceName?: string;
        geofenceTag?: string | null;
    }>;

    // ✅ NUEVO: Debug trace
    debugTrace?: {
        lonLatOrderDetected?: string;
        geofenceMatchStats?: Record<string, { inside: number; total: number; percentInside: number }>;
        samplePointsInsidePark?: Array<{ lat: number; lon: number; timestamp?: string; geofenceId?: string; inside: boolean }>;
        matchingConfig?: { deltaEstabilidadMs: number; deltaRotativoMs: number; deltaVelocidadMs: number };
    };
}


const DebugDailyAnalysis: React.FC = () => {
    const theme = useTheme();
    const isMobile = useMediaQuery(theme.breakpoints.down('sm'));
    const isTablet = useMediaQuery(theme.breakpoints.between('sm', 'md'));
    
    const { user } = useAuth();
    const [files, setFiles] = useState<FileInfo[]>([]);
    const [analyzing, setAnalyzing] = useState(false);
    const [results, setResults] = useState<DebugMetrics | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [showRawJson, setShowRawJson] = useState(false);

    // ✅ NUEVO: Opción de geocodificación (convertir coordenadas a direcciones)
    const [geocodificar, setGeocodificar] = useState(false);

    // ✅ NUEVO: Estado para modal operativo sincronizado
    const [operationalModalAnchor, setOperationalModalAnchor] = useState<{ idx?: number; tMs?: number } | null>(null);

    // ✅ NUEVO: Estado para Tabs (Análisis / Reproducción Temporal)
    const [activeTab, setActiveTab] = useState(0);

    // Verificar permisos
    const isAdmin = user?.role === 'ADMIN';

    const getFileType = (filename: string): 'GPS' | 'ESTABILIDAD' | 'ROTATIVO' | null => {
        const upper = filename.toUpperCase();
        if (upper.includes('GPS')) return 'GPS';
        if (upper.includes('ESTABILIDAD')) return 'ESTABILIDAD';
        if (upper.includes('ROTATIVO')) return 'ROTATIVO';
        return null;
    };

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

        setFiles(prev => [...prev, ...newFiles]);
        setError(null);
        setResults(null);
    }, [files]);

    const { getRootProps: _getRootProps, getInputProps: _getInputProps, isDragActive: _isDragActive } = useDropzone({
        onDrop,
        accept: { 'text/plain': ['.txt'] },
        multiple: true
    });

    const _removeFile = (type: 'GPS' | 'ESTABILIDAD' | 'ROTATIVO') => {
        setFiles(prev => prev.filter(f => f.type !== type));
    };

    const clearAll = useCallback(() => {
        setFiles([]);
        setResults(null);
        setError(null);
    }, []);

    const runAnalysis = useCallback(async () => {
        if (files.length === 0) {
            setError('Debes subir al menos un archivo');
            return;
        }

        setAnalyzing(true);
        setError(null);
        setResults(null);

        try {
            const formData = new FormData();

            for (const fileInfo of files) {
                formData.append(fileInfo.type, fileInfo.file);
            }

            // ✅ NUEVO: Enviar opción de geocodificación
            formData.append('geocodificar', geocodificar.toString());

            logger.info('🔍 Iniciando análisis DEBUG', {
                archivos: files.map(f => f.name),
                geocodificar
            });

            const response = await apiService.post('/api/debug/daily-analysis', formData, {
                headers: { 'Content-Type': 'multipart/form-data' },
                timeout: 120000 // 2 minutos
            });

            if (response.success && response.data) {
                setResults(response.data as DebugMetrics);
                logger.info('✅ Análisis completado', response.data);
            } else {
                throw new Error(response.error || 'Error desconocido en análisis');
            }
        } catch (err: unknown) {
            const errorMsg = getAnalysisErrorMessage(err);
            setError(errorMsg);
            logger.error('❌ Error en análisis DEBUG:', err);
        } finally {
            setAnalyzing(false);
        }
    }, [files, geocodificar]);

    const _formatBytes = (bytes: number) => {
        if (bytes === 0) return '0 Bytes';
        const k = 1024;
        const sizes = ['Bytes', 'KB', 'MB', 'GB'];
        const i = Math.floor(Math.log(bytes) / Math.log(k));
        return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
    };

    const formatDuration = (seconds: number) => {
        const mins = Math.floor(seconds / 60);
        const secs = seconds % 60;
        if (mins > 0) return `${mins}m ${secs}s`;
        return `${secs}s`;
    };

    const getQualityColor = (quality: string): ChipColor => {
        switch (quality) {
            case 'EXCELENTE': return 'success';
            case 'BUENA': return 'info';
            case 'REGULAR': return 'warning';
            case 'MALA': return 'error';
            case 'ERROR': return 'error';
            default: return 'default';
        }
    };

    if (!isAdmin) {
        return (
            <Container maxWidth="lg" sx={{ mt: 4, mb: 4 }}>
                <Alert severity="error">
                    Solo administradores pueden acceder a esta herramienta de diagnóstico
                </Alert>
            </Container>
        );
    }

    return (
        <Container maxWidth="xl" sx={{ mt: 4, mb: 4 }}>
            {/* Header */}
            <Box sx={{ mb: 4 }}>
                <Typography variant="h4" gutterBottom sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                    <AssessmentIcon color="primary" />
                    Analizador Diario de Ingestión
                </Typography>
                <Typography variant="body1" color="text.secondary">
                    Herramienta de diagnóstico para analizar el pipeline de procesamiento.
                    <strong> No guarda datos en la base de datos.</strong>
                </Typography>
            </Box>

            {/* ✅ REFACTORIZADO: Usar componente FileUploadZone */}
            <FileUploadZone
                files={files}
                onFilesChange={setFiles}
                geocodificar={geocodificar}
                onGeocodificarChange={setGeocodificar}
                analyzing={analyzing}
                onAnalyze={runAnalysis}
                onClear={clearAll}
            />

            {/* Progreso mejorado */}
            {analyzing && (
                <Card sx={{ mb: 4 }}>
                    <CardContent>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, mb: 2 }}>
                            <CircularProgress size={24} />
                            <Typography variant="body1">
                                {geocodificar ? 'Analizando y geocodificando...' : 'Analizando archivos...'}
                            </Typography>
                        </Box>
                        <LinearProgress />
                        <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
                            Esto puede tardar unos segundos dependiendo del tamaño de los archivos.
                        </Typography>
                    </CardContent>
                </Card>
            )}

            {/* Error */}
            {error && (
                <Alert severity="error" sx={{ mb: 4 }}>
                    {error}
                </Alert>
            )}

            {/* Resultados */}
            {results && (
                <>
                    {/* ✅ NUEVO: Tabs para separar Análisis y Reproducción Temporal */}
                    <Box sx={{ borderBottom: 1, borderColor: 'divider', mb: 3 }}>
                        <Tabs value={activeTab} onChange={(_, newValue) => setActiveTab(newValue)}>
                            <Tab label="Análisis" icon={<AssessmentIcon />} iconPosition="start" />
                            <Tab label="Reproducción Temporal" icon={<PlayIcon />} iconPosition="start" />
                        </Tabs>
                    </Box>

                    {activeTab === 0 && (
                        <>
                            {/* Resumen Principal */}
                            <Card sx={{ mb: 4 }}>
                                <CardContent>
                                    <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
                                        <Typography variant="h6">
                                            📊 Resumen del Análisis
                                        </Typography>
                                        <Chip
                                            label={results.summary.calidad_general}
                                            color={getQualityColor(results.summary.calidad_general)}
                                            size="medium"
                                        />
                                    </Box>

                                    <Grid container spacing={2}>
                                        <Grid item xs={6} sm={4} md={2}>
                                            <Paper sx={{ p: 2, textAlign: 'center', bgcolor: 'primary.50' }}>
                                                <Typography variant="h4" color="primary">
                                                    {results.summary.archivos_procesados}
                                                </Typography>
                                                <Typography variant="body2">Archivos</Typography>
                                            </Paper>
                                        </Grid>
                                        <Grid item xs={6} sm={4} md={2}>
                                            <Paper sx={{ p: 2, textAlign: 'center', bgcolor: 'success.50' }}>
                                                <Typography variant="h4" color="success.main">
                                                    {results.summary.sesiones_validas}
                                                </Typography>
                                                <Typography variant="body2">Sesiones Válidas</Typography>
                                            </Paper>
                                        </Grid>
                                        <Grid item xs={6} sm={4} md={2}>
                                            <Paper sx={{ p: 2, textAlign: 'center', bgcolor: results.summary.incidencias_totales > 0 ? 'error.50' : 'grey.100' }}>
                                                <Typography variant="h4" color={results.summary.incidencias_totales > 0 ? 'error.main' : 'text.secondary'}>
                                                    {results.summary.incidencias_totales}
                                                </Typography>
                                                <Typography variant="body2">Incidencias</Typography>
                                            </Paper>
                                        </Grid>
                                        <Grid item xs={6} sm={4} md={2}>
                                            <Paper sx={{ p: 2, textAlign: 'center', bgcolor: results.summary.excesos_velocidad > 0 ? 'warning.50' : 'grey.100' }}>
                                                <Typography variant="h4" color={results.summary.excesos_velocidad > 0 ? 'warning.main' : 'text.secondary'}>
                                                    {results.summary.excesos_velocidad}
                                                </Typography>
                                                <Typography variant="body2">Excesos Vel.</Typography>
                                            </Paper>
                                        </Grid>
                                        <Grid item xs={6} sm={4} md={2}>
                                            <Paper sx={{ p: 2, textAlign: 'center', bgcolor: results.summary.tiempo_emergencia > 0 ? 'error.50' : 'grey.100' }}>
                                                <Typography variant="h4" color={results.summary.tiempo_emergencia > 0 ? 'error.main' : 'text.secondary'}>
                                                    {Math.round(results.summary.tiempo_emergencia / 60)}
                                                </Typography>
                                                <Typography variant="body2">Min. Emergencia</Typography>
                                            </Paper>
                                        </Grid>
                                        <Grid item xs={6} sm={4} md={2}>
                                            <Paper sx={{ p: 2, textAlign: 'center', bgcolor: results.summary.tiempo_incendio > 0 ? 'warning.50' : 'grey.100' }}>
                                                <Typography variant="h4" color={results.summary.tiempo_incendio > 0 ? 'warning.main' : 'text.secondary'}>
                                                    {Math.round(results.summary.tiempo_incendio / 60)}
                                                </Typography>
                                                <Typography variant="body2">Min. Incendio</Typography>
                                            </Paper>
                                        </Grid>
                                    </Grid>

                                    <Box sx={{ mt: 3, display: 'flex', gap: 2, flexWrap: 'wrap' }}>
                                        <Chip
                                            icon={<CarIcon />}
                                            label={`Vehículo: ${results.vehicleId}`}
                                            variant="outlined"
                                            color="primary"
                                        />
                                        <Chip
                                            icon={<InfoIcon />}
                                            label={`Fecha: ${results.date}`}
                                            variant="outlined"
                                        />
                                        <Chip
                                            icon={<TimerIcon />}
                                            label={`Análisis: ${results.duration_ms}ms`}
                                            variant="outlined"
                                        />
                                        {results.velocidad && (
                                            <>
                                                <Chip
                                                    icon={<RouteIcon />}
                                                    label={`Distancia: ${results.velocidad.distanciaTotal.toFixed(2)} km`}
                                                    variant="outlined"
                                                    color="success"
                                                />
                                                <Chip
                                                    icon={<SpeedIcon />}
                                                    label={`Vel. máx: ${results.velocidad.velocidadMaxima} km/h`}
                                                    variant="outlined"
                                                    color="info"
                                                />
                                            </>
                                        )}
                                    </Box>

                                    {results.resumenBomberos && (
                                        <Card sx={{ mt: 3, border: '1px solid', borderColor: 'primary.light' }}>
                                            <CardContent>
                                                <Typography variant="h6" gutterBottom>
                                                    🧭 Resumen amigable (modo bomberos)
                                                </Typography>
                                                <Grid container spacing={2}>
                                                    <Grid item xs={12} md={6} lg={3}>
                                                        <Paper variant="outlined" sx={{ p: 2, height: '100%' }}>
                                                            <Typography variant="body2" color="text.secondary">Distancia</Typography>
                                                            <Typography variant="h5">{results.resumenBomberos.distanciaKm.toFixed(2)} km</Typography>
                                                            <Typography variant="body2" color="text.secondary">Vel. máx: {results.resumenBomberos.velocidadMaxKmh} km/h</Typography>
                                                            <Typography variant="body2" color="text.secondary">Vel. media: {results.resumenBomberos.velocidadMediaKmh} km/h</Typography>
                                                        </Paper>
                                                    </Grid>
                                                    <Grid item xs={12} md={6} lg={3}>
                                                        <Paper variant="outlined" sx={{ p: 2, height: '100%' }}>
                                                            <Typography variant="body2" color="text.secondary">Tiempos</Typography>
                                                            <Typography variant="h5">{results.resumenBomberos.tiempoEnMovimientoMin} min en movimiento</Typography>
                                                            <Typography variant="body2" color="text.secondary">Parado: {results.resumenBomberos.tiempoParadoMin} min</Typography>
                                                        </Paper>
                                                    </Grid>
                                                    <Grid item xs={12} md={6} lg={3}>
                                                        <Paper variant="outlined" sx={{ p: 2, height: '100%' }}>
                                                            <Typography variant="body2" color="text.secondary">Excesos de velocidad</Typography>
                                                            <Typography variant="h5">{results.resumenBomberos.excesos.total} total</Typography>
                                                            <Typography variant="body2" color="text.secondary">Leves {results.resumenBomberos.excesos.leves} · Mod {results.resumenBomberos.excesos.moderados} · Graves {results.resumenBomberos.excesos.graves}</Typography>
                                                            {results.resumenBomberos.excesos.top.length > 0 && (
                                                                <Box sx={{ mt: 1 }}>
                                                                    {results.resumenBomberos.excesos.top.map((v, idx) => (
                                                                        <Typography key={idx} variant="body2" color="text.secondary">
                                                                            {v.hora} · {v.velocidad} km/h (límite {v.limite}) · +{v.exceso} {v.ubicacion ? `· ${v.ubicacion}` : ''}
                                                                        </Typography>
                                                                    ))}
                                                                </Box>
                                                            )}
                                                        </Paper>
                                                    </Grid>
                                                    <Grid item xs={12} md={6} lg={3}>
                                                        <Paper variant="outlined" sx={{ p: 2, height: '100%' }}>
                                                            <Typography variant="body2" color="text.secondary">Estabilidad (eventos)</Typography>
                                                            <Typography variant="h5">{results.resumenBomberos.estabilidad.totalEventos} total</Typography>
                                                            <Typography variant="body2" color="text.secondary">G {results.resumenBomberos.estabilidad.graves} · M {results.resumenBomberos.estabilidad.moderadas} · L {results.resumenBomberos.estabilidad.leves}</Typography>
                                                            {results.resumenBomberos.estabilidad.top.length > 0 && (
                                                                <Box sx={{ mt: 1 }}>
                                                                    {results.resumenBomberos.estabilidad.top.map((e, idx) => (
                                                                        <Typography key={idx} variant="body2" color="text.secondary">
                                                                            {e.hora} · {e.severidad} · {e.tipo}{e.si ? ` · SI ${e.si}%` : ''}
                                                                        </Typography>
                                                                    ))}
                                                                </Box>
                                                            )}
                                                        </Paper>
                                                    </Grid>
                                                </Grid>

                                                <Grid container spacing={2} sx={{ mt: 2 }}>
                                                    <Grid item xs={12} md={6}>
                                                        <Typography variant="subtitle1" gutterBottom>Tiempo por clave</Typography>
                                                        <Table size="small">
                                                            <TableHead>
                                                                <TableRow>
                                                                    <TableCell>Clave</TableCell>
                                                                    <TableCell>Min</TableCell>
                                                                    <TableCell>%</TableCell>
                                                                </TableRow>
                                                            </TableHead>
                                                            <TableBody>
                                                                {results.resumenBomberos.claves.map((c, idx) => {
                                                                    // ✅ CORRECCIÓN: Formatear tiempo igual que Panel de Control
                                                                    const formatTimeLikePanel = (seconds: number): string => {
                                                                        if (seconds < 0) seconds = 0;
                                                                        const totalMinutes = Math.floor(seconds / 60);
                                                                        const days = Math.floor(totalMinutes / (24 * 60));
                                                                        const hours = Math.floor((totalMinutes % (24 * 60)) / 60);
                                                                        const minutes = totalMinutes % 60;
                                                                        return `${days}d:${hours.toString().padStart(2, '0')}h:${minutes.toString().padStart(2, '0')}m`;
                                                                    };

                                                                    // Usar duracionTotalSegundos si está disponible, sino calcular desde minutos
                                                                    const segundos =
                                                                        c.duracionTotalSegundos ??
                                                                        (c.minutos * 60 + (c.segundos ?? 0));
                                                                    const tiempoFormateado = formatTimeLikePanel(segundos);

                                                                    return (
                                                                        <TableRow key={idx}>
                                                                            <TableCell>{c.nombre}</TableCell>
                                                                            <TableCell>{tiempoFormateado}</TableCell>
                                                                            <TableCell>{c.porcentaje}%</TableCell>
                                                                        </TableRow>
                                                                    );
                                                                })}
                                                            </TableBody>
                                                        </Table>
                                                    </Grid>
                                                    <Grid item xs={12} md={6}>
                                                        <Typography variant="subtitle1" gutterBottom>Narrativa breve</Typography>
                                                        {results.resumenBomberos.narrativas && results.resumenBomberos.narrativas.length > 0 ? (
                                                            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.5 }}>
                                                                {results.resumenBomberos.narrativas.map((n, idx) => (
                                                                    <Typography key={idx} variant="body2" color="text.secondary">
                                                                        {n}
                                                                    </Typography>
                                                                ))}
                                                            </Box>
                                                        ) : (
                                                            <Typography variant="body2" color="text.secondary">Sin narrativa</Typography>
                                                        )}
                                                    </Grid>
                                                </Grid>
                                            </CardContent>
                                        </Card>
                                    )}
                                </CardContent>
                            </Card>

                            {/* Métricas por Archivo */}
                            <Grid container spacing={3} sx={{ mb: 4 }}>
                                {/* GPS */}
                                <Grid item xs={12} md={4}>
                                    <Card sx={{ height: '100%' }}>
                                        <CardContent>
                                            <Typography variant="h6" gutterBottom sx={{ color: 'success.main' }}>
                                                📍 GPS
                                            </Typography>
                                            {results.gps.fileName ? (
                                                <>
                                                    <Typography variant="body2" color="text.secondary" gutterBottom>
                                                        {results.gps.fileName}
                                                    </Typography>
                                                    <Divider sx={{ my: 1 }} />
                                                    <Typography variant="body2">
                                                        Líneas totales: <strong>{results.gps.total_lines}</strong>
                                                    </Typography>
                                                    <Typography variant="body2" color="success.main">
                                                        Líneas válidas: <strong>{results.gps.valid_lines}</strong>
                                                    </Typography>
                                                    <Typography variant="body2" color="error.main">
                                                        Líneas inválidas: <strong>{results.gps.invalid_lines}</strong>
                                                    </Typography>
                                                    {results.gps.invalid_lines > 0 && results.gps.warnings && results.gps.warnings.length > 0 && (
                                                        <Box sx={{ mt: 1, p: 1, bgcolor: 'warning.50', borderRadius: 1 }}>
                                                            <Typography variant="caption" fontWeight="bold" color="warning.main">
                                                                Desglose de líneas inválidas:
                                                            </Typography>
                                                            {results.gps.warnings.slice(0, 5).map((warning, idx) => (
                                                                <Typography key={idx} variant="caption" display="block" sx={{ mt: 0.5 }}>
                                                                    • {warning}
                                                                </Typography>
                                                            ))}
                                                            {results.gps.warnings.length > 5 && (
                                                                <Typography variant="caption" color="text.secondary" sx={{ mt: 0.5 }}>
                                                                    ... y {results.gps.warnings.length - 5} más
                                                                </Typography>
                                                            )}
                                                        </Box>
                                                    )}
                                                    <Typography variant="body2">
                                                        Sesiones: <strong>{results.gps.sessions_detected}</strong>
                                                    </Typography>
                                                    <Typography variant="body2" color="text.secondary">
                                                        Tiempo parseo: {results.gps.parsing_time_ms}ms
                                                    </Typography>
                                                    {results.gps.errors.length > 0 && (
                                                        <Alert severity="error" sx={{ mt: 1 }}>
                                                            {results.gps.errors.join(', ')}
                                                        </Alert>
                                                    )}
                                                </>
                                            ) : (
                                                <Typography variant="body2" color="text.secondary">
                                                    No proporcionado
                                                </Typography>
                                            )}
                                        </CardContent>
                                    </Card>
                                </Grid>

                                {/* ESTABILIDAD */}
                                <Grid item xs={12} md={4}>
                                    <Card sx={{ height: '100%' }}>
                                        <CardContent>
                                            <Typography variant="h6" gutterBottom sx={{ color: 'primary.main' }}>
                                                📊 ESTABILIDAD
                                            </Typography>
                                            {results.estabilidad.fileName ? (
                                                <>
                                                    <Typography variant="body2" color="text.secondary" gutterBottom>
                                                        {results.estabilidad.fileName}
                                                    </Typography>
                                                    <Divider sx={{ my: 1 }} />
                                                    <Typography variant="body2">
                                                        Líneas totales: <strong>{results.estabilidad.total_lines}</strong>
                                                    </Typography>
                                                    <Typography variant="body2" color="success.main">
                                                        Líneas válidas: <strong>{results.estabilidad.valid_lines}</strong>
                                                    </Typography>
                                                    <Typography variant="body2" color="error.main">
                                                        Líneas inválidas: <strong>{results.estabilidad.invalid_lines}</strong>
                                                    </Typography>
                                                    <Typography variant="body2">
                                                        Sesiones: <strong>{results.estabilidad.sessions_detected}</strong>
                                                    </Typography>
                                                    <Typography variant="body2" color="text.secondary">
                                                        Tiempo parseo: {results.estabilidad.parsing_time_ms}ms
                                                    </Typography>
                                                    {results.estabilidad.errors.length > 0 && (
                                                        <Alert severity="error" sx={{ mt: 1 }}>
                                                            {results.estabilidad.errors.join(', ')}
                                                        </Alert>
                                                    )}
                                                </>
                                            ) : (
                                                <Typography variant="body2" color="text.secondary">
                                                    No proporcionado
                                                </Typography>
                                            )}
                                        </CardContent>
                                    </Card>
                                </Grid>

                                {/* ROTATIVO */}
                                <Grid item xs={12} md={4}>
                                    <Card sx={{ height: '100%' }}>
                                        <CardContent>
                                            <Typography variant="h6" gutterBottom sx={{ color: 'warning.main' }}>
                                                🔄 ROTATIVO
                                            </Typography>
                                            {results.rotativo.fileName ? (
                                                <>
                                                    <Typography variant="body2" color="text.secondary" gutterBottom>
                                                        {results.rotativo.fileName}
                                                    </Typography>
                                                    <Divider sx={{ my: 1 }} />
                                                    <Typography variant="body2">
                                                        Líneas totales: <strong>{results.rotativo.total_lines}</strong>
                                                    </Typography>
                                                    <Typography variant="body2">
                                                        Intervalos: <strong>{results.rotativo.intervals_detected}</strong>
                                                    </Typography>
                                                    <Typography variant="body2">
                                                        Sesiones: <strong>{results.rotativo.sessions_detected}</strong>
                                                    </Typography>
                                                    <Typography variant="body2" color="text.secondary">
                                                        Tiempo parseo: {results.rotativo.parsing_time_ms}ms
                                                    </Typography>
                                                    {results.rotativo.errors.length > 0 && (
                                                        <Alert severity="error" sx={{ mt: 1 }}>
                                                            {results.rotativo.errors.join(', ')}
                                                        </Alert>
                                                    )}
                                                </>
                                            ) : (
                                                <Typography variant="body2" color="text.secondary">
                                                    No proporcionado
                                                </Typography>
                                            )}
                                        </CardContent>
                                    </Card>
                                </Grid>
                            </Grid>

                            {/* Detalle de Sesiones */}
                            {results.sessions.session_details.length > 0 && (
                                <Card sx={{ mb: 4 }}>
                                    <CardContent>
                                        <Typography variant="h6" gutterBottom>
                                            📋 Detalle de Sesiones
                                        </Typography>

                                        {/* Estadísticas de correlación */}
                                        <Box sx={{ mb: 3, display: 'flex', gap: 2, flexWrap: 'wrap' }}>
                                            <Chip label={`GPS: ${results.sessions.gps_sessions}`} color="success" variant="outlined" />
                                            <Chip label={`EST: ${results.sessions.estabilidad_sessions}`} color="primary" variant="outlined" />
                                            <Chip label={`ROT: ${results.sessions.rotativo_sessions}`} color="warning" variant="outlined" />
                                            <Chip label={`Correlacionadas: ${results.sessions.correlated_sessions}`} color="info" />
                                            {results.sessions.rejected_by_distance > 0 && (
                                                <Chip label={`Rechazadas (distancia): ${results.sessions.rejected_by_distance}`} color="error" variant="outlined" />
                                            )}
                                            {results.sessions.rejected_by_speed > 0 && (
                                                <Chip label={`Rechazadas (velocidad): ${results.sessions.rejected_by_speed}`} color="error" variant="outlined" />
                                            )}
                                            {results.sessions.rejected_by_no_gps > 0 && (
                                                <Chip label={`Rechazadas (sin GPS): ${results.sessions.rejected_by_no_gps}`} color="error" variant="outlined" />
                                            )}
                                        </Box>

                                        <TableContainer component={Paper} variant="outlined">
                                            <Table size="small">
                                                <TableHead>
                                                    <TableRow sx={{ bgcolor: 'grey.100' }}>
                                                        <TableCell>#</TableCell>
                                                        <TableCell>Inicio</TableCell>
                                                        <TableCell>Duración</TableCell>
                                                        <TableCell align="center">EST</TableCell>
                                                        <TableCell align="center">GPS</TableCell>
                                                        <TableCell align="center">ROT</TableCell>
                                                        <TableCell>Estado</TableCell>
                                                        <TableCell>Razón</TableCell>
                                                    </TableRow>
                                                </TableHead>
                                                <TableBody>
                                                    {results.sessions.session_details.map((session, idx) => (
                                                        <TableRow key={idx} sx={{ bgcolor: session.isValid ? 'success.50' : 'error.50' }}>
                                                            <TableCell>{session.sessionNumber}</TableCell>
                                                            <TableCell>
                                                                {new Date(session.startTime).toLocaleTimeString('es-ES')}
                                                            </TableCell>
                                                            <TableCell>{formatDuration(session.durationSeconds)}</TableCell>
                                                            <TableCell align="center">
                                                                {session.hasEstabilidad ? (
                                                                    <Chip label={session.estabilidadMeasurements} size="small" color="primary" />
                                                                ) : (
                                                                    <ErrorIcon color="disabled" fontSize="small" />
                                                                )}
                                                            </TableCell>
                                                            <TableCell align="center">
                                                                {session.hasGPS ? (
                                                                    <Chip label={session.gpsMeasurements} size="small" color="success" />
                                                                ) : (
                                                                    <ErrorIcon color="disabled" fontSize="small" />
                                                                )}
                                                            </TableCell>
                                                            <TableCell align="center">
                                                                {session.hasRotativo ? (
                                                                    <Chip label={session.rotativoMeasurements} size="small" color="warning" />
                                                                ) : (
                                                                    <ErrorIcon color="disabled" fontSize="small" />
                                                                )}
                                                            </TableCell>
                                                            <TableCell>
                                                                {session.isValid ? (
                                                                    <CheckIcon color="success" />
                                                                ) : (
                                                                    <ErrorIcon color="error" />
                                                                )}
                                                            </TableCell>
                                                            <TableCell>
                                                                {session.invalidReason || '-'}
                                                            </TableCell>
                                                        </TableRow>
                                                    ))}
                                                </TableBody>
                                            </Table>
                                        </TableContainer>
                                    </CardContent>
                                </Card>
                            )}

                            {/* ✅ MEJORADO: Análisis de Claves Operativas con explicaciones */}
                            {results.claves && results.claves.tiempoTotal > 0 && (
                                <Card sx={{ mb: 4 }}>
                                    <CardContent>
                                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2 }}>
                                            <KeyIcon color="primary" />
                                            <Typography variant="h6">
                                                🔑 Claves Operativas
                                            </Typography>
                                            <Tooltip
                                                title={
                                                    <Box>
                                                        <Typography variant="subtitle2" fontWeight="bold" sx={{ mb: 1 }}>
                                                            ¿Cómo se calculan las claves operativas?
                                                        </Typography>
                                                        <Typography variant="body2" sx={{ mb: 0.5 }}>
                                                            Las claves se determinan por:
                                                        </Typography>
                                                        <Typography variant="body2" sx={{ mb: 0.5, ml: 1 }}>
                                                            • <strong>Clave 3 (INCENDIO):</strong> Rotativo ON + Vehículo parado (velocidad &lt; 8 km/h) + Fuera de parque + Parado ≥ 3 minutos
                                                        </Typography>
                                                        <Typography variant="body2" sx={{ mb: 0.5, ml: 1 }}>
                                                            • <strong>Clave 2 (EMERGENCIA):</strong> Rotativo ON + Vehículo en movimiento (velocidad ≥ 8 km/h)
                                                        </Typography>
                                                        <Typography variant="body2" sx={{ mb: 0.5, ml: 1 }}>
                                                            • <strong>Clave 1 (PARQUE):</strong> Dentro de geocerca de parque + Rotativo OFF
                                                        </Typography>
                                                        <Typography variant="body2" sx={{ mb: 0.5, ml: 1 }}>
                                                            • <strong>Clave 5 (REGRESO):</strong> Rotativo OFF + Fuera de parque + En movimiento hacia parque
                                                        </Typography>
                                                        <Typography variant="body2" sx={{ mb: 0.5, ml: 1 }}>
                                                            • <strong>Clave 0 (TALLER):</strong> Dentro de geocerca de taller + Parado
                                                        </Typography>
                                                    </Box>
                                                }
                                                arrow
                                            >
                                                <IconButton size="small">
                                                    <InfoIcon fontSize="small" />
                                                </IconButton>
                                            </Tooltip>
                                        </Box>

                                        {/* Distribución de tiempo por clave */}
                                        <Grid container spacing={2} sx={{ mb: 3 }}>
                                            {Object.entries(results.claves.distribucion).map(([clave, datos]) => {
                                                const claveNum = parseInt(clave);
                                                const nombres: Record<number, { nombre: string; color: string; icon: React.ReactNode }> = {
                                                    0: { nombre: 'TALLER', color: '#9e9e9e', icon: <BuildIcon /> },
                                                    1: { nombre: 'PARQUE', color: '#4caf50', icon: <HomeIcon /> },
                                                    2: { nombre: 'EMERGENCIA', color: '#f44336', icon: <TruckIcon /> },
                                                    3: { nombre: 'INCENDIO', color: '#ff9800', icon: <FireIcon /> },
                                                    5: { nombre: 'REGRESO', color: '#2196f3', icon: <CarIcon /> }
                                                };
                                                const info = nombres[claveNum] || { nombre: `CLAVE ${clave}`, color: '#757575', icon: <KeyIcon /> };

                                                // ✅ BUG FIX: Mostrar TODAS las claves, incluso si tienen 0 minutos (como Dashboard)
                                                // if (datos.duracionTotal === 0) return null;

                                                // ✅ CORRECCIÓN: Formatear tiempo igual que Panel de Control (0d:00h:00m)
                                                const formatTimeLikePanel = (seconds: number): string => {
                                                    if (seconds < 0) seconds = 0;
                                                    const totalMinutes = Math.floor(seconds / 60);
                                                    const days = Math.floor(totalMinutes / (24 * 60));
                                                    const hours = Math.floor((totalMinutes % (24 * 60)) / 60);
                                                    const minutes = totalMinutes % 60;
                                                    return `${days}d:${hours.toString().padStart(2, '0')}h:${minutes.toString().padStart(2, '0')}m`;
                                                };

                                                const tiempoFormateado = formatTimeLikePanel(datos.duracionTotal);

                                                return (
                                                    <Grid item xs={6} sm={4} md={2.4} key={clave}>
                                                        <Paper
                                                            sx={{
                                                                p: 2,
                                                                textAlign: 'center',
                                                                borderLeft: 4,
                                                                borderColor: info.color
                                                            }}
                                                        >
                                                            <Box sx={{ display: 'flex', justifyContent: 'center', mb: 1, color: info.color }}>
                                                                {info.icon}
                                                            </Box>
                                                            <Typography variant="subtitle2" color="text.secondary">
                                                                Clave {clave}
                                                            </Typography>
                                                            <Typography variant="h6" sx={{ color: info.color }}>
                                                                {info.nombre}
                                                            </Typography>
                                                            <Typography variant="body2" sx={{ fontWeight: 'bold' }}>
                                                                {tiempoFormateado}
                                                            </Typography>
                                                            <Typography variant="caption" color="text.secondary">
                                                                {datos.porcentaje}% ({Math.round(datos.duracionTotal)}s total)
                                                            </Typography>
                                                            {claveNum === 3 && datos.duracionTotal > 0 && (
                                                                <Tooltip
                                                                    title={
                                                                        <Box>
                                                                            <Typography variant="body2" sx={{ mb: 0.5 }}>
                                                                                <strong>¿Por qué {Math.floor(datos.duracionTotal / 60)} minutos de INCENDIO?</strong>
                                                                            </Typography>
                                                                            <Typography variant="body2" sx={{ mb: 0.5 }}>
                                                                                El sistema detectó que el vehículo estuvo:
                                                                            </Typography>
                                                                            <Typography variant="body2" sx={{ mb: 0.5, ml: 1 }}>
                                                                                • Con rotativo encendido
                                                                            </Typography>
                                                                            <Typography variant="body2" sx={{ mb: 0.5, ml: 1 }}>
                                                                                • Parado (velocidad &lt; 8 km/h)
                                                                            </Typography>
                                                                            <Typography variant="body2" sx={{ mb: 0.5, ml: 1 }}>
                                                                                • Fuera del parque
                                                                            </Typography>
                                                                            <Typography variant="body2" sx={{ mb: 0.5, ml: 1 }}>
                                                                                • Durante ≥ 3 minutos consecutivos
                                                                            </Typography>
                                                                            <Typography variant="body2" sx={{ mt: 1 }}>
                                                                                Esto indica que el vehículo estaba en una intervención (incendio, rescate, etc.)
                                                                            </Typography>
                                                                        </Box>
                                                                    }
                                                                    arrow
                                                                >
                                                                    <IconButton size="small" sx={{ mt: 0.5 }}>
                                                                        <InfoIcon fontSize="small" />
                                                                    </IconButton>
                                                                </Tooltip>
                                                            )}
                                                        </Paper>
                                                    </Grid>
                                                );
                                            })}
                                        </Grid>

                                        {/* Lista de segmentos con explicaciones */}
                                        {results.claves.segmentos.length > 0 && (
                                            <>
                                                <Typography variant="subtitle2" gutterBottom sx={{ mt: 2, mb: 1 }}>
                                                    Segmentos detectados ({results.claves.segmentos.length}):
                                                </Typography>
                                                <Alert severity="info" sx={{ mb: 2 }}>
                                                    <Typography variant="body2">
                                                        <strong>💡 Explicación:</strong> Cada segmento representa un período continuo con la misma clave operativa.
                                                        Los segmentos se crean cuando cambia el estado del rotativo, la velocidad, o la ubicación (parque/taller).
                                                        Si hay 41 minutos de INCENDIO, significa que el vehículo estuvo parado con rotativo encendido durante ese tiempo.
                                                    </Typography>
                                                </Alert>
                                                <TableContainer component={Paper} variant="outlined" sx={{ maxHeight: 400 }}>
                                                    <Table size="small" stickyHeader>
                                                        <TableHead>
                                                            <TableRow sx={{ bgcolor: 'grey.100' }}>
                                                                <TableCell>Clave</TableCell>
                                                                <TableCell>Inicio</TableCell>
                                                                <TableCell>Fin</TableCell>
                                                                <TableCell align="right">Duración</TableCell>
                                                                <TableCell>Explicación</TableCell>
                                                            </TableRow>
                                                        </TableHead>
                                                        <TableBody>
                                                            {results.claves.segmentos.slice(0, 50).map((seg, idx) => {
                                                                const explicacion = seg.clave === 3
                                                                    ? 'Rotativo ON + Parado ≥3min fuera de parque'
                                                                    : seg.clave === 2
                                                                        ? 'Rotativo ON + En movimiento (≥8 km/h)'
                                                                        : seg.clave === 1
                                                                            ? 'Dentro de parque + Rotativo OFF'
                                                                            : seg.clave === 5
                                                                                ? 'Rotativo OFF + Fuera de parque'
                                                                                : seg.clave === 0
                                                                                    ? 'Dentro de taller + Parado'
                                                                                    : 'Estado desconocido';

                                                                return (
                                                                    <TableRow
                                                                        key={idx}
                                                                        hover
                                                                        sx={{ cursor: results.timeline ? 'pointer' : 'default' }}
                                                                        onClick={() => {
                                                                            // ✅ Abrir modal operativo centrado en el inicio del segmento
                                                                            const idx = readAnchorIdx(seg);
                                                                            if (idx !== undefined && results.timeline) {
                                                                                setOperationalModalAnchor({ idx });
                                                                            }
                                                                        }}
                                                                    >
                                                                        <TableCell>
                                                                            <Chip
                                                                                label={`${seg.clave} - ${seg.nombre}`}
                                                                                size="small"
                                                                                sx={{
                                                                                    bgcolor: seg.clave === 2 ? 'error.light' :
                                                                                        seg.clave === 3 ? 'warning.light' :
                                                                                            seg.clave === 1 ? 'success.light' : 'grey.300'
                                                                                }}
                                                                            />
                                                                        </TableCell>
                                                                        <TableCell>
                                                                            {new Date(seg.startTime).toLocaleTimeString('es-ES')}
                                                                        </TableCell>
                                                                        <TableCell>
                                                                            {new Date(seg.endTime).toLocaleTimeString('es-ES')}
                                                                        </TableCell>
                                                                        <TableCell align="right">
                                                                            {formatDuration(seg.duracionSegundos)}
                                                                        </TableCell>
                                                                        <TableCell>
                                                                            <Typography variant="caption" color="text.secondary">
                                                                                {explicacion}
                                                                            </Typography>
                                                                        </TableCell>
                                                                    </TableRow>
                                                                );
                                                            })}
                                                        </TableBody>
                                                    </Table>
                                                </TableContainer>
                                            </>
                                        )}
                                    </CardContent>
                                </Card>
                            )}

                            {/* ✅ MEJORADO: Incidencias de Estabilidad con componente y explicaciones */}
                            {results.incidenciasEstabilidad && results.incidenciasEstabilidad.total > 0 && (
                                <StabilityEventsTable
                                    eventos={results.incidenciasEstabilidad.eventos.map((e): StabilityEventWithAnchor => ({
                                        tipo: e.tipo,
                                        severidad: e.severidad as 'GRAVE' | 'MODERADA' | 'LEVE',
                                        timestamp: e.timestamp,
                                        descripcion: e.descripcion,
                                        valores: e.valores,
                                        lat: e.lat,
                                        lon: e.lon,
                                        anchorIdx: e.anchorIdx
                                    }))}
                                    total={results.incidenciasEstabilidad.total}
                                    porTipo={results.incidenciasEstabilidad.porTipo}
                                    porSeveridadAgrupada={results.incidenciasEstabilidad.porSeveridadAgrupada}
                                    timestampsUnicos={results.incidenciasEstabilidad.timestampsUnicos}
                                    onEventClick={(evento) => {
                                        // ✅ Usar modal operativo sincronizado con timeline
                                        const idx = readAnchorIdx(evento);
                                        if (idx !== undefined && results?.timeline) {
                                            setOperationalModalAnchor({ idx });
                                        } else if (results?.timeline) {
                                            // Buscar por timestamp si no hay anchorIdx
                                            const eventTime = new Date(evento.timestamp).getTime();
                                            setOperationalModalAnchor({ tMs: eventTime });
                                        }
                                    }}
                                />
                            )}

                            {/* ✅ MEJORADO: Análisis de Velocidad con componente */}
                            {results.velocidad && (
                                <VelocityViolationsTable
                                    velocidad={results.velocidad}
                                    onViolationClick={(v: VelocityViolation) => {
                                        // ✅ Usar modal operativo sincronizado con timeline
                                        const idx = readAnchorIdx(v);
                                        if (idx !== undefined && results?.timeline) {
                                            setOperationalModalAnchor({ idx });
                                        } else if (results?.timeline) {
                                            // Buscar por timestamp si no hay anchorIdx
                                            const violationTime = new Date(v.timestamp).getTime();
                                            setOperationalModalAnchor({ tMs: violationTime });
                                        }
                                    }}
                                />
                            )}

                            {/* ✅ NUEVO: Timeline operativa unificada (vista técnica) */}
                            {results.timeline && results.timeline.length > 0 && (
                                <Card sx={{ mb: 4 }}>
                                    <CardContent>
                                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2 }}>
                                            <TimerIcon color="primary" />
                                            <Typography variant="h6">
                                                ⏱️ Timeline Operativa Unificada
                                            </Typography>
                                            <Tooltip
                                                title="Cada fila representa un instante operativo (GPS + rotativo + clave + geocerca). Haz clic para abrir el detalle sincronizado."
                                                arrow
                                            >
                                                <IconButton size="small">
                                                    <InfoIcon fontSize="small" />
                                                </IconButton>
                                            </Tooltip>
                                        </Box>

                                        <TableContainer component={Paper} variant="outlined" sx={{ maxHeight: 260 }}>
                                            <Table size="small" stickyHeader>
                                                <TableHead>
                                                    <TableRow sx={{ bgcolor: 'grey.100' }}>
                                                        <TableCell>Hora</TableCell>
                                                        <TableCell>Clave</TableCell>
                                                        <TableCell>Geocerca</TableCell>
                                                        <TableCell>Velocidad</TableCell>
                                                        <TableCell>Rotativo</TableCell>
                                                    </TableRow>
                                                </TableHead>
                                                <TableBody>
                                                    {results.timeline.map((inst) => {
                                                        const clave = inst.opKey;
                                                        const nombreClave =
                                                            clave === 0 ? 'TALLER' :
                                                                clave === 1 ? 'PARQUE' :
                                                                    clave === 2 ? 'EMERGENCIA' :
                                                                        clave === 3 ? 'INCENDIO' :
                                                                            'REGRESO';
                                                        return (
                                                            <TableRow
                                                                key={inst.idx}
                                                                hover
                                                                sx={{ cursor: 'pointer' }}
                                                                onClick={() => setOperationalModalAnchor({ idx: inst.idx })}
                                                            >
                                                                <TableCell>
                                                                    {new Date(inst.timestamp).toLocaleTimeString('es-ES')}
                                                                </TableCell>
                                                                <TableCell>
                                                                    <Chip
                                                                        label={nombreClave}
                                                                        size="small"
                                                                        color={
                                                                            clave === 2 ? 'error' :
                                                                                clave === 3 ? 'warning' :
                                                                                    clave === 1 ? 'success' : 'default'
                                                                        }
                                                                    />
                                                                </TableCell>
                                                                <TableCell>
                                                                    {inst.inGeofence
                                                                        ? (inst.geofenceName || inst.geofenceTag || inst.geofenceId || 'En geocerca')
                                                                        : 'Fuera de geocerca'}
                                                                </TableCell>
                                                                <TableCell>
                                                                    {inst.speedKmh !== null ? `${inst.speedKmh.toFixed(1)} km/h` : '-'}
                                                                </TableCell>
                                                                <TableCell>
                                                                    {inst.rotativo}
                                                                </TableCell>
                                                            </TableRow>
                                                        );
                                                    })}
                                                </TableBody>
                                            </Table>
                                        </TableContainer>
                                        <Typography variant="caption" color="text.secondary" sx={{ mt: 1, display: 'block' }}>
                                            Mostrando {results.timeline.length} instantes operativos.
                                        </Typography>
                                    </CardContent>
                                </Card>
                            )}

                            {/* ✅ NUEVO: Lista de entradas y salidas de geocercas */}
                            {results.ruta?.eventosGeocerca && results.ruta.eventosGeocerca.length > 0 && (
                                <Card sx={{ mb: 4 }}>
                                    <CardContent>
                                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2 }}>
                                            <MapIcon color="primary" />
                                            <Typography variant="h6">
                                                🗺️ Entradas y Salidas de Geocercas
                                            </Typography>
                                        </Box>
                                        <TableContainer component={Paper} variant="outlined" sx={{ maxHeight: 260 }}>
                                            <Table size="small" stickyHeader>
                                                <TableHead>
                                                    <TableRow sx={{ bgcolor: 'grey.100' }}>
                                                        <TableCell>Hora</TableCell>
                                                        <TableCell>Tipo</TableCell>
                                                        <TableCell>Geocerca</TableCell>
                                                        <TableCell>Coordenadas</TableCell>
                                                    </TableRow>
                                                </TableHead>
                                                <TableBody>
                                                    {results.ruta.eventosGeocerca.map((evt, idx) => {
                                                        const tipoLabel = evt.type === 'ENTER' ? 'Entrada' : 'Salida';
                                                        const anchorIdx = readAnchorIdx(evt);
                                                        return (
                                                            <TableRow
                                                                key={idx}
                                                                hover
                                                                sx={{ cursor: 'pointer' }}
                                                                onClick={() => {
                                                                    if (anchorIdx !== undefined && results.timeline) {
                                                                        setOperationalModalAnchor({ idx: anchorIdx });
                                                                    } else {
                                                                        setOperationalModalAnchor({
                                                                            tMs: new Date(evt.timestamp).getTime()
                                                                        });
                                                                    }
                                                                }}
                                                            >
                                                                <TableCell>
                                                                    {new Date(evt.timestamp).toLocaleTimeString('es-ES')}
                                                                </TableCell>
                                                                <TableCell>
                                                                    <Chip
                                                                        label={tipoLabel}
                                                                        size="small"
                                                                        color={evt.type === 'ENTER' ? 'success' : 'error'}
                                                                    />
                                                                </TableCell>
                                                                <TableCell>
                                                                    {evt.geofenceName || evt.geofenceId}
                                                                </TableCell>
                                                                <TableCell>
                                                                    {`${evt.lat.toFixed(5)}, ${evt.lon.toFixed(5)}`}
                                                                </TableCell>
                                                            </TableRow>
                                                        );
                                                    })}
                                                </TableBody>
                                            </Table>
                                        </TableContainer>
                                        <Typography variant="caption" color="text.secondary" sx={{ mt: 1, display: 'block' }}>
                                            Haz clic en cualquier fila para abrir el mapa centrado en esa entrada/salida.
                                        </Typography>
                                    </CardContent>
                                </Card>
                            )}

                            {/* ✅ MEJORADO: Narrativas explicativas con más detalles */}
                            {results.narrativas?.salidas && results.narrativas.salidas.length > 0 && (
                                <Card sx={{ mb: 4 }}>
                                    <CardContent>
                                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2 }}>
                                            <AssessmentIcon color="primary" />
                                            <Tooltip
                                                title={
                                                    <Box>
                                                        <Typography variant="subtitle2" fontWeight="bold" sx={{ mb: 1 }}>
                                                            ¿Cómo se generan las narrativas?
                                                        </Typography>
                                                        <Typography variant="body2" sx={{ mb: 0.5 }}>
                                                            Las narrativas se construyen analizando:
                                                        </Typography>
                                                        <Typography variant="body2" sx={{ mb: 0.5, ml: 1 }}>
                                                            • <strong>Intervenciones:</strong> Paradas con rotativo encendido ≥ 1 minuto fuera de parque
                                                        </Typography>
                                                        <Typography variant="body2" sx={{ mb: 0.5, ml: 1 }}>
                                                            • <strong>Segmentos:</strong> Cambios de estado (salida, traslado, llegada, regreso)
                                                        </Typography>
                                                        <Typography variant="body2" sx={{ mb: 0.5, ml: 1 }}>
                                                            • <strong>Rotativo:</strong> Estado ON/OFF y cambios detectados
                                                        </Typography>
                                                        <Typography variant="body2" sx={{ mb: 0.5, ml: 1 }}>
                                                            • <strong>Distancia:</strong> Calculada sumando distancias entre puntos GPS consecutivos
                                                        </Typography>
                                                    </Box>
                                                }
                                                arrow
                                            >
                                                <IconButton size="small">
                                                    <InfoIcon fontSize="small" />
                                                </IconButton>
                                            </Tooltip>
                                        </Box>

                                        {/* Resumen del día */}
                                        <Paper sx={{ p: 2, mb: 3, bgcolor: 'primary.50', borderLeft: '4px solid', borderColor: 'primary.main' }}>
                                            {results.narrativas.resumenDia.map((linea, idx) => (
                                                <Typography key={idx} variant="body2" sx={{ mb: idx === 0 ? 1 : 0.5, fontWeight: idx === 0 ? 'bold' : 'normal' }}>
                                                    {linea}
                                                </Typography>
                                            ))}
                                        </Paper>

                                        {/* Detalle de cada salida */}
                                        {results.narrativas.salidas.map((salida, idx) => (
                                            <Paper key={idx} sx={{ p: 2, mb: 2, bgcolor: 'grey.50' }} variant="outlined">
                                                <Typography variant="subtitle1" fontWeight="bold" sx={{ mb: 1, color: 'primary.main' }}>
                                                    🔹 {salida.titulo}
                                                </Typography>

                                                <Grid container spacing={2} sx={{ mb: 2 }}>
                                                    <Grid item xs={6} sm={3}>
                                                        <Typography variant="caption" color="text.secondary">Hora Inicio</Typography>
                                                        <Typography variant="body2" fontWeight="bold">{salida.horaInicio}</Typography>
                                                    </Grid>
                                                    <Grid item xs={6} sm={3}>
                                                        <Typography variant="caption" color="text.secondary">Hora Fin</Typography>
                                                        <Typography variant="body2" fontWeight="bold">{salida.horaFin}</Typography>
                                                    </Grid>
                                                    <Grid item xs={6} sm={3}>
                                                        <Typography variant="caption" color="text.secondary">Duración</Typography>
                                                        <Typography variant="body2" fontWeight="bold">{salida.duracionMinutos} min</Typography>
                                                    </Grid>
                                                    <Grid item xs={6} sm={3}>
                                                        <Typography variant="caption" color="text.secondary">Distancia</Typography>
                                                        <Typography variant="body2" fontWeight="bold">{salida.distanciaKm} km</Typography>
                                                    </Grid>
                                                </Grid>

                                                {/* Intervenciones */}
                                                {salida.intervenciones.length > 0 && (
                                                    <Box sx={{ mb: 2, p: 1, bgcolor: 'warning.50', borderRadius: 1 }}>
                                                        <Typography variant="caption" color="warning.dark" fontWeight="bold">
                                                            🔥 Intervenciones ({salida.intervenciones.length}):
                                                        </Typography>
                                                        {salida.intervenciones.map((interv, iIdx) => (
                                                            <Typography key={iIdx} variant="body2" sx={{ ml: 2 }}>
                                                                • {interv.hora} – {interv.ubicacion} ({interv.duracionMinutos} min)
                                                            </Typography>
                                                        ))}
                                                    </Box>
                                                )}

                                                {/* Segmentos del recorrido con explicación */}
                                                {salida.segmentos && salida.segmentos.length > 0 && (
                                                    <Box sx={{ mb: 2 }}>
                                                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1 }}>
                                                            <Typography variant="caption" fontWeight="bold">
                                                                📍 Segmentos del recorrido ({salida.segmentos.length}):
                                                            </Typography>
                                                            <Typography variant="caption" color="text.secondary" sx={{ ml: 'auto' }}>
                                                                💡 Haz clic en cualquier segmento para ver detalles en el mapa
                                                            </Typography>
                                                            <Tooltip
                                                                title={
                                                                    <Box>
                                                                        <Typography variant="body2" sx={{ mb: 0.5 }}>
                                                                            <strong>¿Qué son los segmentos?</strong>
                                                                        </Typography>
                                                                        <Typography variant="body2" sx={{ mb: 0.5 }}>
                                                                            Los segmentos dividen el recorrido según el estado:
                                                                        </Typography>
                                                                        <Typography variant="body2" sx={{ mb: 0.5, ml: 1 }}>
                                                                            • <strong>Salida:</strong> Vehículo sale del parque
                                                                        </Typography>
                                                                        <Typography variant="body2" sx={{ mb: 0.5, ml: 1 }}>
                                                                            • <strong>Traslado:</strong> En movimiento hacia destino
                                                                        </Typography>
                                                                        <Typography variant="body2" sx={{ mb: 0.5, ml: 1 }}>
                                                                            • <strong>Llegada:</strong> Llega a emergencia/intervención
                                                                        </Typography>
                                                                        <Typography variant="body2" sx={{ mb: 0.5, ml: 1 }}>
                                                                            • <strong>Regreso:</strong> Vuelve al parque
                                                                        </Typography>
                                                                        <Typography variant="body2" sx={{ mb: 0.5, ml: 1 }}>
                                                                            • <strong>Parada:</strong> Detención temporal
                                                                        </Typography>
                                                                        <Typography variant="body2" sx={{ mt: 1 }}>
                                                                            El color sólido indica que el rotativo estaba encendido.
                                                                        </Typography>
                                                                    </Box>
                                                                }
                                                                arrow
                                                            >
                                                                <IconButton size="small">
                                                                    <InfoIcon fontSize="small" />
                                                                </IconButton>
                                                            </Tooltip>
                                                        </Box>
                                                        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
                                                            {salida.segmentos.map((seg, sIdx) => {
                                                                const anchorIdx = readAnchorIdx(seg);
                                                                return (
                                                                    <Chip
                                                                        key={sIdx}
                                                                        size="small"
                                                                        label={`${seg.horaInicio} ${seg.tipoNombre}`}
                                                                        color={
                                                                            seg.tipo === 'departure' ? 'primary' :
                                                                                seg.tipo === 'arrival' ? 'error' :
                                                                                    seg.tipo === 'transfer' ? 'warning' :
                                                                                        seg.tipo === 'return' ? 'success' : 'default'
                                                                        }
                                                                        variant={seg.rotativoOn ? 'filled' : 'outlined'}
                                                                        sx={{
                                                                            fontSize: '0.7rem',
                                                                            cursor: 'pointer',
                                                                            '&:hover': {
                                                                                opacity: 0.8,
                                                                                transform: 'scale(1.05)'
                                                                            },
                                                                            transition: 'all 0.2s'
                                                                        }}
                                                                        onClick={() => {
                                                                            if (anchorIdx !== undefined && results.timeline) {
                                                                                setOperationalModalAnchor({ idx: anchorIdx });
                                                                            } else {
                                                                                setOperationalModalAnchor({
                                                                                    tMs: new Date(seg.horaInicio).getTime()
                                                                                });
                                                                            }
                                                                        }}
                                                                    />
                                                                );
                                                            })}
                                                        </Box>
                                                    </Box>
                                                )}

                                                {/* Timeline narrativo */}
                                                <Box sx={{ borderLeft: '2px solid', borderColor: 'grey.300', pl: 2 }}>
                                                    {salida.timeline.map((linea, tIdx) => (
                                                        <Typography key={tIdx} variant="body2" sx={{ mb: 0.5, color: 'text.secondary' }}>
                                                            {linea}
                                                        </Typography>
                                                    ))}
                                                </Box>

                                                {/* Estado del rotativo */}
                                                <Box sx={{ mt: 1, display: 'flex', gap: 1 }}>
                                                    <Chip
                                                        size="small"
                                                        label={salida.rotativoInicio ? 'Rotativo ON al inicio' : 'Rotativo OFF al inicio'}
                                                        color={salida.rotativoInicio ? 'warning' : 'default'}
                                                        variant="outlined"
                                                    />
                                                    <Chip
                                                        size="small"
                                                        label={salida.rotativoFin ? 'Rotativo ON al final' : 'Rotativo OFF al final'}
                                                        color={salida.rotativoFin ? 'warning' : 'default'}
                                                        variant="outlined"
                                                    />
                                                </Box>
                                            </Paper>
                                        ))}
                                    </CardContent>
                                </Card>
                            )}

                            {/* ✅ NUEVO: Mapa del Recorrido */}
                            {results.ruta?.puntos && results.ruta.puntos.length > 0 && (
                                <Card sx={{ mb: 4 }}>
                                    <CardContent>
                                        <Typography variant="h6" gutterBottom sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                                            <RouteIcon color="primary" /> Mapa del Recorrido
                                        </Typography>

                                        <Box sx={{ display: 'flex', gap: 2, mb: 2, flexWrap: 'wrap' }}>
                                            <Chip
                                                icon={<RouteIcon />}
                                                label={`${results.ruta.puntos.length} puntos GPS`}
                                                color="primary"
                                                variant="outlined"
                                            />
                                            <Chip
                                                icon={<IncidentIcon />}
                                                label={`${results.ruta.eventosEstabilidad?.length || 0} eventos estabilidad`}
                                                color="warning"
                                                variant="outlined"
                                            />
                                            <Chip
                                                icon={<SpeedIcon />}
                                                label={`${results.ruta.eventosVelocidad?.length || 0} excesos velocidad`}
                                                color="error"
                                                variant="outlined"
                                            />
                                        </Box>

                                        <Suspense fallback={
                                            <Box sx={{ height: 400, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                                <CircularProgress size={28} />
                                            </Box>
                                        }>
                                            <LazyRouteMap
                                                ruta={results.ruta}
                                                timeline={results.timeline}
                                                onPointClick={(anchorIdx) => {
                                                    setOperationalModalAnchor({ idx: anchorIdx });
                                                }}
                                                onEventClick={(type, anchorIdx, timestamp) => {
                                                    if (anchorIdx !== undefined) {
                                                        setOperationalModalAnchor({ idx: anchorIdx });
                                                    } else if (timestamp) {
                                                        setOperationalModalAnchor({ tMs: new Date(timestamp).getTime() });
                                                    }
                                                }}
                                            />
                                        </Suspense>
                                    </CardContent>
                                </Card>
                            )}

                            {/* Warnings y Errors */}
                            {(results.warnings.length > 0 || results.errors.length > 0) && (
                                <Card sx={{ mb: 4 }}>
                                    <CardContent>
                                        <Typography variant="h6" gutterBottom>
                                            ⚠️ Advertencias y Errores
                                        </Typography>

                                        {results.errors.length > 0 && (
                                            <Alert severity="error" sx={{ mb: 2 }}>
                                                <Typography variant="subtitle2" gutterBottom>
                                                    Errores ({results.errors.length}):
                                                </Typography>
                                                <ul style={{ margin: 0, paddingLeft: 20 }}>
                                                    {results.errors.map((err, idx) => (
                                                        <li key={idx}>{err}</li>
                                                    ))}
                                                </ul>
                                            </Alert>
                                        )}

                                        {results.warnings.length > 0 && (
                                            <Alert severity="warning">
                                                <Typography variant="subtitle2" gutterBottom>
                                                    Advertencias ({results.warnings.length}):
                                                </Typography>
                                                <ul style={{ margin: 0, paddingLeft: 20 }}>
                                                    {results.warnings.slice(0, 10).map((warn, idx) => (
                                                        <li key={idx}>{warn}</li>
                                                    ))}
                                                    {results.warnings.length > 10 && (
                                                        <li>... y {results.warnings.length - 10} más</li>
                                                    )}
                                                </ul>
                                            </Alert>
                                        )}
                                    </CardContent>
                                </Card>
                            )}

                            {/* JSON Crudo */}
                            <Card>
                                <CardContent>
                                    <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                        <Typography variant="h6">
                                            🔧 JSON Completo
                                        </Typography>
                                        <Button
                                            variant="outlined"
                                            size="small"
                                            onClick={() => setShowRawJson(!showRawJson)}
                                        >
                                            {showRawJson ? 'Ocultar' : 'Mostrar'}
                                        </Button>
                                    </Box>

                                    <Collapse in={showRawJson}>
                                        <Paper
                                            sx={{
                                                mt: 2,
                                                p: 2,
                                                maxHeight: 500,
                                                overflow: 'auto',
                                                bgcolor: 'grey.900',
                                                color: 'grey.100',
                                                fontFamily: 'monospace',
                                                fontSize: 12
                                            }}
                                        >
                                            <pre>{JSON.stringify(results, null, 2)}</pre>
                                        </Paper>
                                    </Collapse>
                                </CardContent>
                            </Card>
                        </>
                    )}

                    {activeTab === 1 && results.timeline && results.timeline.length > 0 && (
                        <OperationalTimelinePlayer
                            timeline={results.timeline}
                            siSeries={results.siSeries || []}
                            segments={results.claves?.segmentos || []}
                            stabilityEvents={results.incidenciasEstabilidad?.eventos || []}
                            speedViolations={results.velocidad?.violaciones || []}
                            geofenceEvents={results.ruta?.eventosGeocerca || []}
                            geofences={results.ruta?.geocercas || []}
                            ruta={results.ruta || { puntos: [], bounds: { north: 0, south: 0, east: 0, west: 0 } }}
                            onInstantClick={(anchorIdx) => {
                                setOperationalModalAnchor({ idx: anchorIdx });
                            }}
                        />
                    )}

                    {activeTab === 1 && (!results.timeline || results.timeline.length === 0) && (
                        <Box sx={{ mt: 2 }}>
                            <Typography variant="h6" gutterBottom>
                                Reproducción Temporal
                            </Typography>
                            <Typography variant="body2" color="text.secondary">
                                No hay datos de timeline disponibles. Ejecuta el análisis primero.
                            </Typography>
                        </Box>
                    )}
                </>
            )}


            {/* ✅ Modal de detalle operativo sincronizado con timeline */}
            {results?.timeline && (
                <OperationalDetailModal
                    open={operationalModalAnchor !== null}
                    onClose={() => setOperationalModalAnchor(null)}
                    timeline={results.timeline}
                    anchorIdx={operationalModalAnchor?.idx}
                    anchorTMs={operationalModalAnchor?.tMs}
                    geofences={results.ruta?.geocercas || []}
                    segments={results.claves?.segmentos || []}
                    events={[
                        ...(results.incidenciasEstabilidad?.eventos || []).map(e => ({
                            ...e,
                            type: 'stability' as const,
                            timestamp: e.timestamp,
                            lat: e.lat,
                            lon: e.lon,
                            anchorIdx: (e as { anchorIdx?: number }).anchorIdx
                        })),
                        ...(results.velocidad?.violaciones || []).map(v => ({
                            ...v,
                            type: 'speed' as const,
                            timestamp: v.timestamp,
                            lat: v.lat,
                            lon: v.lon,
                            anchorIdx: (v as { anchorIdx?: number }).anchorIdx
                        })),
                        ...(results.ruta?.eventosGeocerca || []).map(evt => ({
                            ...evt,
                            type: 'geofence' as const,
                            timestamp: evt.timestamp,
                            lat: evt.lat,
                            lon: evt.lon,
                            anchorIdx: (evt as { anchorIdx?: number }).anchorIdx
                        }))
                    ]}
                />
            )}
        </Container>
    );
};

export default DebugDailyAnalysis;

