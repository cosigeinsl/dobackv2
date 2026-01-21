/**
 * Panel de Gráficas de Estabilidad
 * 
 * Agrupa las gráficas faltantes mencionadas en el plan:
 * - SI vs tiempo
 * - Roll/Pitch
 * - Velocidad angular
 */

import React from 'react';
import { Box, Grid, Paper, Typography } from '@mui/material';
import { StabilityDataPoint } from '../../types/stability';
import { StabilityIndexChart } from './StabilityIndexChart';
import { RollPitchChart } from './RollPitchChart';
import { AngularVelocityChart } from './AngularVelocityChart';

interface StabilityChartsPanelProps {
    data: StabilityDataPoint[];
    height?: number;
}

export const StabilityChartsPanel: React.FC<StabilityChartsPanelProps> = ({
    data,
    height = 400
}) => {
    if (!data || data.length === 0) {
        return (
            <Box sx={{ p: 3, textAlign: 'center' }}>
                <Typography variant="body1" color="text.secondary">
                    No hay datos disponibles para mostrar las gráficas
                </Typography>
            </Box>
        );
    }

    return (
        <Box sx={{ p: 2 }}>
            <Grid container spacing={3}>
                {/* Gráfica SI vs Tiempo */}
                <Grid item xs={12}>
                    <Paper sx={{ p: 2 }}>
                        <StabilityIndexChart data={data} height={height} />
                    </Paper>
                </Grid>

                {/* Gráfica Roll/Pitch */}
                <Grid item xs={12} md={6}>
                    <Paper sx={{ p: 2 }}>
                        <RollPitchChart data={data} height={height} />
                    </Paper>
                </Grid>

                {/* Gráfica Velocidad Angular */}
                <Grid item xs={12} md={6}>
                    <Paper sx={{ p: 2 }}>
                        <AngularVelocityChart data={data} height={height} />
                    </Paper>
                </Grid>
            </Grid>
        </Box>
    );
};
