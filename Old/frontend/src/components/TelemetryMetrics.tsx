import { Box, Card, CardContent, Grid, Typography } from '@mui/material';
import React from 'react';
import { TelemetryMetrics as TelemetryMetricsType } from '../types/telemetry';
import { getMetricColor } from '../utils/colors';
interface TelemetryMetricsProps {
    metrics: TelemetryMetricsType;
}

export const TelemetryMetrics: React.FC<TelemetryMetricsProps> = ({ metrics }) => {
    return (
        <Grid container spacing={2} className="mb-6">
            <Grid item xs={3}>
                <Card>
                    <CardContent>
                        <Box>
                            <Typography variant="caption">Velocidad</Typography>
                            <Typography variant="h6" style={{ color: getMetricColor('speed', metrics.speed ?? metrics.averageSpeed ?? 0) }}>
                                {(metrics.speed ?? metrics.averageSpeed ?? 0).toFixed(1)} km/h
                            </Typography>
                        </Box>
                    </CardContent>
                </Card>
            </Grid>
            <Grid item xs={3}>
                <Card>
                    <CardContent>
                        <Box>
                            <Typography variant="caption">Inclinación</Typography>
                            <Typography variant="h6" style={{ color: getMetricColor('inclination', metrics.inclination ?? 0) }}>
                                {(metrics.inclination ?? 0).toFixed(1)}°
                            </Typography>
                        </Box>
                    </CardContent>
                </Card>
            </Grid>
            <Grid item xs={3}>
                <Card>
                    <CardContent>
                        <Box>
                            <Typography variant="caption">Carga</Typography>
                            <Typography variant="h6" style={{ color: getMetricColor('load', metrics.load ?? 0) }}>
                                {(metrics.load ?? 0).toFixed(1)}%
                            </Typography>
                        </Box>
                    </CardContent>
                </Card>
            </Grid>
            <Grid item xs={3}>
                <Card>
                    <CardContent>
                        <Box>
                            <Typography variant="caption">Temperatura</Typography>
                            <Typography variant="h6" style={{ color: getMetricColor('temperature', metrics.temperature ?? 0) }}>
                                {(metrics.temperature ?? 0).toFixed(1)}°C
                            </Typography>
                        </Box>
                    </CardContent>
                </Card>
            </Grid>
            <Grid item xs={3}>
                <Card>
                    <CardContent>
                        <Box>
                            <Typography variant="caption">Altitud</Typography>
                            <Typography variant="h6" style={{ color: getMetricColor('altitude', metrics.altitude ?? 0) }}>
                                {(metrics.altitude ?? 0).toFixed(1)} m
                            </Typography>
                        </Box>
                    </CardContent>
                </Card>
            </Grid>
        </Grid>
    );
}; 