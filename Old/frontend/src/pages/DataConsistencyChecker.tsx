/**
 * Verificador de Consistencia de Datos
 * 
 * Compara métricas calculadas desde:
 * 1. Reporte diario de sesiones (DailyMissionAnalyzer)
 * 2. KPIs del Panel de Control (kpiCalculator)
 * 
 * Útil para detectar discrepancias en cálculos
 */

import CheckIcon from '@mui/icons-material/CheckCircle';
import ErrorIcon from '@mui/icons-material/Error';
import PlayIcon from '@mui/icons-material/PlayArrow';
import WarningIcon from '@mui/icons-material/Warning';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Chip from '@mui/material/Chip';
import CircularProgress from '@mui/material/CircularProgress';
import Grid from '@mui/material/Grid';
import MenuItem from '@mui/material/MenuItem';
import Paper from '@mui/material/Paper';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import useMediaQuery from '@mui/material/useMediaQuery';
import { useTheme } from '@mui/material/styles';
import React, { useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { useGlobalFilters } from '../hooks/useGlobalFilters';
import { apiService } from '../services/api';
import { logger } from '../utils/logger';

interface ConsistencyResult {
    metric: string;
    dailyReport: number | string;
    panelKPI: number | string;
    difference: number | string;
    status: 'ok' | 'warning' | 'error';
    details?: string;
}

interface RawDataMetrics {
    totalKm: number;
    totalHours: number;
    totalIncidents: number;
    totalSessions: number;
}

interface ComparisonData {
    vehicleId: string;
    vehicleName: string;
    date: string;
    results: ConsistencyResult[];
    rawData: {
        dailyReport: Record<string, unknown>;
        panelKPI: Record<string, unknown>;
        sessions: Record<string, unknown>[];
        missions?: Record<string, unknown>[];
        dailyReportMetrics?: RawDataMetrics;
    };
}

export const DataConsistencyChecker: React.FC = () => {
    const theme = useTheme();
    const isMobile = useMediaQuery(theme.breakpoints.down('sm'));
    
    const { user: _user } = useAuth();
    const { vehicles } = useGlobalFilters();

    const [selectedVehicleId, setSelectedVehicleId] = useState<string>('');
    const [selectedDate, setSelectedDate] = useState<string>(new Date().toISOString().split('T')[0]);
    const [loading, setLoading] = useState(false);
    const [comparisonData, setComparisonData] = useState<ComparisonData | null>(null);
    const [error, setError] = useState<string | null>(null);

    /**
     * Calcula métricas directamente desde las misiones del daily report
     */
    const calculateMetricsFromDailyReport = (missions: Record<string, unknown>[]): RawDataMetrics => {
        if (!missions || missions.length === 0) {
            return {
                totalKm: 0,
                totalHours: 0,
                totalIncidents: 0,
                totalSessions: 0
            };
        }

        let totalKm = 0;
        let totalHours = 0;
        let totalIncidents = 0;

        missions.forEach(mission => {
            // Kilómetros (desde totalDistanceMeters)
            totalKm += (Number(mission.totalDistanceMeters) || 0) / 1000; // Convertir metros a km

            // Horas (desde totalDurationSeconds)
            totalHours += (Number(mission.totalDurationSeconds) || 0) / 3600; // Convertir segundos a horas

            // Incidencias (desde stabilityEvents)
            totalIncidents += (mission.stabilityEvents as unknown[] | undefined)?.length || 0;
        });

        return {
            totalKm: Math.round(totalKm * 100) / 100,
            totalHours: Math.round(totalHours * 100) / 100,
            totalIncidents,
            totalSessions: missions.length
        };
    };

    /**
     * Compara las métricas y genera resultados
     */
    const compareMetrics = (
        dailyReportMetrics: RawDataMetrics,
        dailyReportData: Record<string, unknown>,
        panelKPIData: Record<string, unknown>
    ): ConsistencyResult[] => {
        const results: ConsistencyResult[] = [];

        // ✅ 1. KILÓMETROS RECORRIDOS
        const kmFromDailyReport = dailyReportMetrics.totalKm;
        const _panelActivity = panelKPIData.activity as { km_total?: number; driving_hours?: number; rotativo_on_percentage?: number } | undefined;
        const _panelStability = panelKPIData.stability as { total_incidents?: number } | undefined;
        const _panelMetadata = panelKPIData.metadata as { sesiones_analizadas?: number; cobertura_gps?: number } | undefined;
        const kmFromPanel = _panelActivity?.km_total || 0;
        const kmDiff = Math.abs(kmFromDailyReport - kmFromPanel);
        const kmDiffPercent = kmFromPanel > 0 ? (kmDiff / kmFromPanel) * 100 : 0;

        results.push({
            metric: 'Kilómetros Recorridos',
            dailyReport: `${kmFromDailyReport.toFixed(2)} km`,
            panelKPI: `${kmFromPanel.toFixed(2)} km`,
            difference: `${kmDiff.toFixed(2)} km (${kmDiffPercent.toFixed(1)}%)`,
            status: kmDiffPercent < 5 ? 'ok' : kmDiffPercent < 10 ? 'warning' : 'error',
            details: `Diferencia de ${kmDiff.toFixed(2)} km`
        });

        // ✅ 2. HORAS DE CONDUCCIÓN
        const hoursFromDailyReport = dailyReportMetrics.totalHours;
        const hoursFromPanel = _panelActivity?.driving_hours || 0;
        const hoursDiff = Math.abs(hoursFromDailyReport - hoursFromPanel);
        const hoursDiffPercent = hoursFromPanel > 0 ? (hoursDiff / hoursFromPanel) * 100 : 0;

        results.push({
            metric: 'Horas de Conducción',
            dailyReport: `${hoursFromDailyReport.toFixed(2)} h`,
            panelKPI: `${hoursFromPanel.toFixed(2)} h`,
            difference: `${hoursDiff.toFixed(2)} h (${hoursDiffPercent.toFixed(1)}%)`,
            status: hoursDiffPercent < 5 ? 'ok' : hoursDiffPercent < 10 ? 'warning' : 'error',
            details: `Diferencia de ${hoursDiff.toFixed(2)} horas`
        });

        // ✅ 3. INCIDENCIAS DETECTADAS
        const incidentsFromDailyReport = dailyReportMetrics.totalIncidents;
        const incidentsFromPanel = _panelStability?.total_incidents || 0;
        const incidentsDiff = Math.abs(incidentsFromDailyReport - incidentsFromPanel);

        results.push({
            metric: 'Incidencias Detectadas',
            dailyReport: `${incidentsFromDailyReport}`,
            panelKPI: `${incidentsFromPanel}`,
            difference: `${incidentsDiff}`,
            status: incidentsDiff === 0 ? 'ok' : incidentsDiff < 5 ? 'warning' : 'error',
            details: `Diferencia de ${incidentsDiff} eventos`
        });

        // ✅ 4. NÚMERO DE SESIONES
        const sessionsCount = dailyReportMetrics.totalSessions;
        const sessionsFromPanel = _panelMetadata?.sesiones_analizadas || 0;
        const sessionsDiff = Math.abs(sessionsCount - sessionsFromPanel);

        results.push({
            metric: 'Número de Sesiones',
            dailyReport: `${sessionsCount}`,
            panelKPI: `${sessionsFromPanel}`,
            difference: `${sessionsDiff}`,
            status: sessionsDiff === 0 ? 'ok' : 'warning',
            details: sessionsDiff === 0 ? 'Coinciden exactamente' : `Diferencia de ${sessionsDiff} sesiones`
        });

        // ✅ 5. PORCENTAJE ROTATIVO
        const rotativoFromPanel = _panelActivity?.rotativo_on_percentage || 0;

        results.push({
            metric: 'Porcentaje Rotativo',
            dailyReport: 'N/A',
            panelKPI: `${rotativoFromPanel.toFixed(1)}%`,
            difference: 'N/A',
            status: 'ok',
            details: 'Solo disponible en KPIs del Panel (calculado desde segmentos operacionales)'
        });

        // ✅ 6. COBERTURA GPS
        const gpsFromPanel = _panelMetadata?.cobertura_gps || 0;

        results.push({
            metric: 'Cobertura GPS',
            dailyReport: 'N/A',
            panelKPI: `${gpsFromPanel.toFixed(1)}%`,
            difference: 'N/A',
            status: gpsFromPanel >= 50 ? 'ok' : gpsFromPanel >= 30 ? 'warning' : 'error',
            details: gpsFromPanel < 30 ? '⚠️ GPS CRÍTICO' : gpsFromPanel < 50 ? '⚠️ GPS BAJO' : '✅ GPS ÓPTIMO'
        });

        return results;
    };

    /**
     * Ejecuta la verificación completa
     */
    const runConsistencyCheck = async () => {
        if (!selectedVehicleId || !selectedDate) {
            setError('Selecciona un vehículo y una fecha');
            return;
        }

        setLoading(true);
        setError(null);
        setComparisonData(null);

        try {
            logger.info('Iniciando verificación de consistencia', { vehicleId: selectedVehicleId, date: selectedDate });

            // 1️⃣ Obtener reporte diario (contiene las misiones con métricas)
            const dailyReportResponse = await apiService.get<{ missions?: Record<string, unknown>[] }>(
                '/api/sessions/daily-report', {
                params: {
                    vehicleId: selectedVehicleId,
                    date: selectedDate
                }
            });

            if (!dailyReportResponse.success) {
                throw new Error('No se pudo obtener el reporte diario');
            }

            const dailyReportData = dailyReportResponse.data;
            const missions = dailyReportData.missions || [];
            logger.info('Reporte diario obtenido', { missions: missions.length });

            // 2️⃣ Obtener KPIs del Panel
            const panelKPIResponse = await apiService.get<Record<string, unknown>>(
                `/api/kpis/summary?from=${selectedDate}T00:00:00Z&to=${selectedDate}T23:59:59Z&vehicleIds=${selectedVehicleId}`);

            if (!panelKPIResponse.success || !panelKPIResponse.data) {
                throw new Error('No se pudieron obtener los KPIs del Panel');
            }

            const panelKPIData = panelKPIResponse.data;
            logger.info('KPIs del Panel obtenidos', { data: panelKPIData });

            // 3️⃣ Calcular métricas desde misiones del daily report
            const dailyReportMetrics = calculateMetricsFromDailyReport(missions);
            logger.info('Métricas calculadas desde daily report', dailyReportMetrics);

            // 4️⃣ Comparar métricas
            const results = compareMetrics(dailyReportMetrics, dailyReportData, panelKPIData);

            // 5️⃣ Preparar datos de comparación
            const vehicleName = (vehicles as Array<{ id?: string; name?: string }>).find(v => v.id === selectedVehicleId)?.name || selectedVehicleId;

            setComparisonData({
                vehicleId: selectedVehicleId,
                vehicleName,
                date: selectedDate,
                results,
                rawData: {
                    dailyReport: dailyReportData,
                    panelKPI: panelKPIData,
                    sessions: missions,
                    missions: missions,
                    dailyReportMetrics
                }
            });

            logger.info('Verificación de consistencia completada', { results });

        } catch (err) {
            const errorMessage = err instanceof Error ? err.message : 'Error desconocido';
            logger.error('Error en verificación de consistencia', { error: errorMessage });
            setError(errorMessage);
        } finally {
            setLoading(false);
        }
    };

    /**
     * Renderiza el icono de estado
     */
    const renderStatusIcon = (status: 'ok' | 'warning' | 'error') => {
        switch (status) {
            case 'ok':
                return <CheckIcon color="success" />;
            case 'warning':
                return <WarningIcon color="warning" />;
            case 'error':
                return <ErrorIcon color="error" />;
        }
    };

    /**
     * Renderiza el chip de estado
     */
    const renderStatusChip = (status: 'ok' | 'warning' | 'error') => {
        const labels = {
            ok: 'Consistente',
            warning: 'Advertencia',
            error: 'Discrepancia'
        };
        const colors: Record<string, 'success' | 'warning' | 'error'> = {
            ok: 'success',
            warning: 'warning',
            error: 'error'
        };
        return <Chip label={labels[status]} color={colors[status]} size="small" />;
    };

    return (
        <Box sx={{ p: 3 }}>
            <Typography variant={isMobile ? "h5" : "h4"} gutterBottom>
                🔍 Verificador de Consistencia de Datos
            </Typography>
            <Typography variant="body2" color="text.secondary" gutterBottom>
                Compara las métricas del Reporte Diario con los KPIs del Panel de Control
            </Typography>

            {/* Filtros */}
            <Card sx={{ mb: 3, mt: 2 }}>
                <CardContent>
                    <Grid container spacing={2} alignItems="center">
                        <Grid item xs={12} md={4}>
                            <TextField
                                select
                                fullWidth
                                label="Vehículo"
                                value={selectedVehicleId}
                                onChange={(e) => setSelectedVehicleId(e.target.value)}
                                disabled={loading}
                            >
                                <MenuItem value="">
                                    <em>Seleccionar vehículo</em>
                                </MenuItem>
                                {(vehicles as Array<{ id?: string; name?: string }>).map((vehicle) => (
                                    <MenuItem key={vehicle.id} value={vehicle.id}>
                                        {vehicle.name}
                                    </MenuItem>
                                ))}
                            </TextField>
                        </Grid>
                        <Grid item xs={12} md={4}>
                            <TextField
                                fullWidth
                                type="date"
                                label="Fecha"
                                value={selectedDate}
                                onChange={(e) => setSelectedDate(e.target.value)}
                                disabled={loading}
                                InputLabelProps={{ shrink: true }}
                            />
                        </Grid>
                        <Grid item xs={12} md={4}>
                            <Button
                                fullWidth
                                variant="contained"
                                color="primary"
                                onClick={runConsistencyCheck}
                                disabled={loading || !selectedVehicleId || !selectedDate}
                                startIcon={loading ? <CircularProgress size={20} /> : <PlayIcon />}
                                sx={{ height: '56px' }}
                            >
                                {loading ? 'Verificando...' : 'Verificar Consistencia'}
                            </Button>
                        </Grid>
                    </Grid>
                </CardContent>
            </Card>

            {/* Error */}
            {error && (
                <Alert severity="error" sx={{ mb: 3 }}>
                    {error}
                </Alert>
            )}

            {/* Resultados */}
            {comparisonData && (
                <>
                    <Card sx={{ mb: 3 }}>
                        <CardContent>
                            <Typography variant="h6" gutterBottom>
                                📊 Resumen de Verificación
                            </Typography>
                            <Grid container spacing={2}>
                                <Grid item xs={12} md={3}>
                                    <Typography variant="body2" color="text.secondary">
                                        Vehículo
                                    </Typography>
                                    <Typography variant="body1" fontWeight="bold">
                                        {comparisonData.vehicleName}
                                    </Typography>
                                </Grid>
                                <Grid item xs={12} md={3}>
                                    <Typography variant="body2" color="text.secondary">
                                        Fecha
                                    </Typography>
                                    <Typography variant="body1" fontWeight="bold">
                                        {new Date(comparisonData.date).toLocaleDateString('es-ES')}
                                    </Typography>
                                </Grid>
                                <Grid item xs={12} md={3}>
                                    <Typography variant="body2" color="text.secondary">
                                        Misiones Analizadas
                                    </Typography>
                                    <Typography variant="body1" fontWeight="bold">
                                        {comparisonData.rawData.missions?.length || 0}
                                    </Typography>
                                </Grid>
                                <Grid item xs={12} md={3}>
                                    <Typography variant="body2" color="text.secondary">
                                        Estado General
                                    </Typography>
                                    <Box sx={{ mt: 0.5 }}>
                                        {comparisonData.results.every(r => r.status === 'ok') && (
                                            <Chip label="✅ Consistente" color="success" />
                                        )}
                                        {comparisonData.results.some(r => r.status === 'warning') && (
                                            <Chip label="⚠️ Advertencias" color="warning" />
                                        )}
                                        {comparisonData.results.some(r => r.status === 'error') && (
                                            <Chip label="❌ Discrepancias" color="error" />
                                        )}
                                    </Box>
                                </Grid>
                            </Grid>
                        </CardContent>
                    </Card>

                    <Box sx={{ overflowX: 'auto' }}>
                    <TableContainer component={Paper}>
                        <Table>
                            <TableHead>
                                <TableRow>
                                    <TableCell>Estado</TableCell>
                                    <TableCell>Métrica</TableCell>
                                    <TableCell align="right">Reporte Diario</TableCell>
                                    <TableCell align="right">KPIs Panel</TableCell>
                                    <TableCell align="right">Diferencia</TableCell>
                                    <TableCell>Detalles</TableCell>
                                </TableRow>
                            </TableHead>
                            <TableBody>
                                {comparisonData.results.map((result, index) => (
                                    <TableRow key={index}>
                                        <TableCell>
                                            {renderStatusIcon(result.status)}
                                        </TableCell>
                                        <TableCell>
                                            <Typography variant="body2" fontWeight="bold">
                                                {result.metric}
                                            </Typography>
                                        </TableCell>
                                        <TableCell align="right">
                                            <Typography variant="body2">
                                                {result.dailyReport}
                                            </Typography>
                                        </TableCell>
                                        <TableCell align="right">
                                            <Typography variant="body2">
                                                {result.panelKPI}
                                            </Typography>
                                        </TableCell>
                                        <TableCell align="right">
                                            <Typography
                                                variant="body2"
                                                color={
                                                    result.status === 'ok' ? 'success.main' :
                                                        result.status === 'warning' ? 'warning.main' :
                                                            'error.main'
                                                }
                                            >
                                                {result.difference}
                                            </Typography>
                                        </TableCell>
                                        <TableCell>
                                            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                                                {renderStatusChip(result.status)}
                                                <Typography variant="caption" color="text.secondary">
                                                    {result.details}
                                                </Typography>
                                            </Box>
                                        </TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    </TableContainer>
                    </Box>

                    {/* Datos Raw (Debug) */}
                    <Card sx={{ mt: 3 }}>
                        <CardContent>
                            <Typography variant="h6" gutterBottom>
                                🔧 Datos Técnicos (Debug)
                            </Typography>
                            <Box sx={{ maxHeight: '300px', overflow: 'auto' }}>
                                <pre style={{ fontSize: '0.75rem' }}>
                                    {JSON.stringify(comparisonData.rawData, null, 2)}
                                </pre>
                            </Box>
                        </CardContent>
                    </Card>
                </>
            )}
        </Box>
    );
};

export default DataConsistencyChecker;

