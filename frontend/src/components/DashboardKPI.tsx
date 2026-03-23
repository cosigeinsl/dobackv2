import DirectionsCarIcon from '@mui/icons-material/DirectionsCar';
import GpsFixedIcon from '@mui/icons-material/GpsFixed';
import TimelineIcon from '@mui/icons-material/Timeline';
import WarningAmberIcon from '@mui/icons-material/WarningAmber';
import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import CircularProgress from '@mui/material/CircularProgress';
import Grid from '@mui/material/Grid';
import Typography from '@mui/material/Typography';
import React, { useEffect, useState } from 'react';
import { t } from '../i18n';
import type { ApiResponse } from '../types/api';
import { apiService } from '../services/api';
import { logger } from '../utils/logger';

interface DashboardMetrics {
    totalVehicles?: number;
    activeVehicles?: number;
    totalStabilitySessions?: number;
    totalGPSSessions?: number;
    totalAlarms?: number;
    totalAlerts?: number;
    activeAlerts?: number;
    /** Lista opcional usada como alternativa a totalStabilitySessions */
    recentEvents?: unknown;
}

function extractDashboardMetrics(response: unknown): DashboardMetrics | null {
    if (response === null || typeof response !== 'object') return null;
    if ('success' in response && 'data' in response) {
        const r = response as ApiResponse<DashboardMetrics>;
        if (r.success && r.data && typeof r.data === 'object') return r.data;
        return null;
    }
    return response as DashboardMetrics;
}

const iconSx = { fontSize: 28, mr: 1 } as const;

const DashboardKPI: React.FC = () => {
    const [metrics, setMetrics] = useState<DashboardMetrics | null>(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        (async () => {
            try {
                const response = await apiService.get<DashboardMetrics>('/api/dashboard/stats');
                setMetrics(extractDashboardMetrics(response));
            } catch (err) {
                logger.error('Error loading dashboard stats', err instanceof Error ? err.message : String(err));
            } finally {
                setLoading(false);
            }
        })();
    }, []);

    if (loading) return <Box p={2} textAlign="center"><CircularProgress size={24} /></Box>;

    const items = [
        { label: t('vehiculos_8'), value: metrics?.totalVehicles ?? metrics?.activeVehicles ?? 0, icon: <DirectionsCarIcon sx={iconSx} color="primary" /> },
        {
            label: t('sesiones_de_estabilidad'),
            value: Array.isArray(metrics?.recentEvents) ? metrics.recentEvents.length : metrics?.totalStabilitySessions ?? 0,
            icon: <TimelineIcon sx={iconSx} color="secondary" />
        },
        { label: t('datos_gps'), value: metrics?.totalGPSSessions ?? 0, icon: <GpsFixedIcon sx={iconSx} color="success" /> },
        { label: t('alarmas'), value: metrics?.totalAlerts ?? metrics?.activeAlerts ?? 0, icon: <WarningAmberIcon sx={iconSx} color="error" /> }
    ];

    return (
        <Box p={2} bgcolor="background.default">
            <Grid container spacing={2}>
                {items.map(it => (
                    <Grid key={it.label} item xs={6} md={3}>
                        <Card sx={{ display: 'flex', alignItems: 'center', p: 1 }}>
                            {it.icon}
                            <CardContent sx={{ flex: 1 }}>
                                <Typography variant="caption" color="text.secondary">{it.label}</Typography>
                                <Typography variant="h5">{it.value}</Typography>
                            </CardContent>
                        </Card>
                    </Grid>
                ))}
            </Grid>
        </Box>
    );
};

export default DashboardKPI; 