/**
 * 📊 SummaryCards - Tarjetas de resumen del análisis
 * 
 * Muestra métricas principales del análisis en formato de tarjetas.
 * 
 * @version 1.0
 * @date 2025-12-09
 */

import CarIcon from '@mui/icons-material/DirectionsCar';
import InfoIcon from '@mui/icons-material/Info';
import RouteIcon from '@mui/icons-material/Route';
import SpeedIcon from '@mui/icons-material/Speed';
import TimerIcon from '@mui/icons-material/Timer';
import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Chip from '@mui/material/Chip';
import Grid from '@mui/material/Grid';
import Paper from '@mui/material/Paper';
import Typography from '@mui/material/Typography';
import React, { memo, useMemo } from 'react';
import type { DebugMetrics } from '../../types/debug';

interface SummaryCardsProps {
    results: DebugMetrics;
}

const getQualityColor = (quality: string): 'success' | 'info' | 'warning' | 'error' | 'default' => {
    switch (quality) {
        case 'EXCELENTE': return 'success';
        case 'BUENA': return 'info';
        case 'REGULAR': return 'warning';
        case 'MALA': return 'error';
        case 'ERROR': return 'error';
        default: return 'default';
    }
};

export const SummaryCards: React.FC<SummaryCardsProps> = memo(({ results }) => {
    const qualityColor = useMemo(() => getQualityColor(results.summary.calidad_general), [results.summary.calidad_general]);
    return (
        <Card>
            <CardContent>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
                    <Typography variant="h6">
                        📊 Resumen del Análisis
                    </Typography>
                    <Chip
                        label={results.summary.calidad_general}
                        color={qualityColor}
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
            </CardContent>
        </Card>
    );
});

SummaryCards.displayName = 'SummaryCards';

