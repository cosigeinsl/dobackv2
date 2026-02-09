import DirectionsCar from '@mui/icons-material/DirectionsCar';
import Schedule from '@mui/icons-material/Schedule';
import Speed from '@mui/icons-material/Speed';
import Warning from '@mui/icons-material/Warning';
import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Chip from '@mui/material/Chip';
import Grid from '@mui/material/Grid';
import Typography from '@mui/material/Typography';
import React from 'react';
import { formatDuration } from '../../../utils/formatters';

interface DailySummary {
    vehicleId: string;
    vehicleName: string;
    date: string;
    displayDate: string;
    sessionIds: string[];
    totalDistanceKm: number;
    totalDurationSeconds: number;
    totalEvents: number;
    severity: {
        grave: number;
        moderada: number;
        leve: number;
    };
    avgSpeed: number;
    maxSpeed: number;
}

interface DailySummaryDisplayProps {
    summary: DailySummary | null;
    loading?: boolean;
}

export const DailySummaryDisplay: React.FC<DailySummaryDisplayProps> = ({
    summary,
    loading = false
}) => {
    if (loading) {
        return (
            <Card sx={{ mb: 2 }}>
                <CardContent>
                    <Typography variant="body2" color="text.secondary">
                        Cargando resumen diario...
                    </Typography>
                </CardContent>
            </Card>
        );
    }

    if (!summary) {
        return (
            <Card sx={{ mb: 2 }}>
                <CardContent>
                    <Typography variant="body2" color="text.secondary">
                        No hay datos disponibles para el día seleccionado
                    </Typography>
                </CardContent>
            </Card>
        );
    }

    const totalEvents = summary.severity.grave + summary.severity.moderada + summary.severity.leve;

    return (
        <Card sx={{ mb: 2 }}>
            <CardContent>
                <Typography variant="h6" gutterBottom>
                    Resumen del Día: {summary.displayDate}
                </Typography>

                <Grid container spacing={3}>
                    {/* Vehículo */}
                    <Grid item xs={12} sm={6} md={3}>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1 }}>
                            <DirectionsCar color="primary" />
                            <Typography variant="subtitle2">
                                Vehículo
                            </Typography>
                        </Box>
                        <Typography variant="body1" fontWeight={500}>
                            {summary.vehicleName}
                        </Typography>
                        <Typography variant="caption" color="text.secondary">
                            ID: {summary.vehicleId}
                        </Typography>
                    </Grid>

                    {/* Sesiones */}
                    <Grid item xs={12} sm={6} md={3}>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1 }}>
                            <Schedule color="primary" />
                            <Typography variant="subtitle2">
                                Sesiones
                            </Typography>
                        </Box>
                        <Typography variant="h4" color="primary">
                            {summary.sessionIds.length}
                        </Typography>
                        <Typography variant="caption" color="text.secondary">
                            Total de recorridos
                        </Typography>
                    </Grid>

                    {/* Distancia */}
                    <Grid item xs={12} sm={6} md={3}>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1 }}>
                            <Speed color="primary" />
                            <Typography variant="subtitle2">
                                Distancia Total
                            </Typography>
                        </Box>
                        <Typography variant="h4" color="primary">
                            {summary.totalDistanceKm.toFixed(1)} km
                        </Typography>
                        <Typography variant="caption" color="text.secondary">
                            Recorridos totales
                        </Typography>
                    </Grid>

                    {/* Velocidad */}
                    <Grid item xs={12} sm={6} md={3}>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1 }}>
                            <Speed color="primary" />
                            <Typography variant="subtitle2">
                                Velocidad
                            </Typography>
                        </Box>
                        <Typography variant="h4" color="primary">
                            {summary.avgSpeed.toFixed(1)} km/h
                        </Typography>
                        <Typography variant="caption" color="text.secondary">
                            Máx: {summary.maxSpeed.toFixed(1)} km/h
                        </Typography>
                    </Grid>

                    {/* Eventos por severidad */}
                    <Grid item xs={12}>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2 }}>
                            <Warning color="primary" />
                            <Typography variant="subtitle2">
                                Eventos Detectados ({totalEvents})
                            </Typography>
                        </Box>

                        <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
                            {summary.severity.grave > 0 && (
                                <Chip
                                    label={`Graves: ${summary.severity.grave}`}
                                    color="error"
                                    size="small"
                                    variant="filled"
                                />
                            )}
                            {summary.severity.moderada > 0 && (
                                <Chip
                                    label={`Moderadas: ${summary.severity.moderada}`}
                                    color="warning"
                                    size="small"
                                    variant="filled"
                                />
                            )}
                            {summary.severity.leve > 0 && (
                                <Chip
                                    label={`Leves: ${summary.severity.leve}`}
                                    color="info"
                                    size="small"
                                    variant="filled"
                                />
                            )}
                        </Box>
                    </Grid>

                    {/* Duración total */}
                    <Grid item xs={12} sm={6}>
                        <Typography variant="subtitle2" gutterBottom>
                            Duración Total
                        </Typography>
                        <Typography variant="h6">
                            {formatDuration(summary.totalDurationSeconds)}
                        </Typography>
                    </Grid>

                    {/* Eficiencia */}
                    <Grid item xs={12} sm={6}>
                        <Typography variant="subtitle2" gutterBottom>
                            Eficiencia
                        </Typography>
                        <Typography variant="h6">
                            {summary.sessionIds.length > 0
                                ? `${(summary.totalDistanceKm / summary.sessionIds.length).toFixed(1)} km/sesión`
                                : 'N/A'
                            }
                        </Typography>
                    </Grid>
                </Grid>
            </CardContent>
        </Card>
    );
};