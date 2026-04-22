import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Grid from '@mui/material/Grid';
import Typography from '@mui/material/Typography';
import { useTheme } from '@mui/material/styles';
import useMediaQuery from '@mui/material/useMediaQuery';
import { useEffect, useState } from 'react';
import { apiService } from '../services/api';
import { logger } from '../utils/logger';

interface MetricsData {
    requests: {
        total: number;
        success: number;
        error: number;
    };
    responseTime: {
        avg: number;
        min: number;
        max: number;
    };
    errors: {
        count: number;
    };
}

export default function ObservabilityDashboard() {
    const theme = useTheme();
    const isMobile = useMediaQuery(theme.breakpoints.down('sm'));
    
    const [metrics, setMetrics] = useState<MetricsData | null>(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        loadMetrics();
        // Actualizar cada 30 segundos
        const interval = setInterval(loadMetrics, 30000);
        return () => clearInterval(interval);
    }, []);

    const loadMetrics = async () => {
        try {
            const response = await apiService.get('/api/system/observability/metrics');
            if (response.success && response.data) {
                setMetrics(response.data as MetricsData);
            }
        } catch (error) {
            logger.error('Error cargando métricas', { error });
        } finally {
            setLoading(false);
        }
    };

    if (loading) {
        return (
            <Box sx={{ p: 3 }}>
                <Typography>Cargando métricas...</Typography>
            </Box>
        );
    }

    return (
        <Box sx={{ p: 3 }}>
            <Typography variant="h4" gutterBottom>
                Observabilidad del Sistema
            </Typography>

            <Grid container spacing={3} sx={{ mt: 2 }}>
                {/* Métricas de Requests */}
                <Grid item xs={12} md={4}>
                    <Card>
                        <CardContent>
                            <Typography variant="h6" gutterBottom>
                                Requests Totales
                            </Typography>
                            <Typography variant="h4">
                                {metrics?.requests.total || 0}
                            </Typography>
                            <Typography variant="body2" color="text.secondary">
                                Exitosos: {metrics?.requests.success || 0} |
                                Errores: {metrics?.requests.error || 0}
                            </Typography>
                        </CardContent>
                    </Card>
                </Grid>

                {/* Tiempo de Respuesta */}
                <Grid item xs={12} md={4}>
                    <Card>
                        <CardContent>
                            <Typography variant="h6" gutterBottom>
                                Tiempo de Respuesta
                            </Typography>
                            <Typography variant="h4">
                                {metrics?.responseTime.avg?.toFixed(2) || 0}ms
                            </Typography>
                            <Typography variant="body2" color="text.secondary">
                                Min: {metrics?.responseTime.min || 0}ms |
                                Max: {metrics?.responseTime.max || 0}ms
                            </Typography>
                        </CardContent>
                    </Card>
                </Grid>

                {/* Errores */}
                <Grid item xs={12} md={4}>
                    <Card>
                        <CardContent>
                            <Typography variant="h6" gutterBottom>
                                Errores
                            </Typography>
                            <Typography variant="h4" color="error">
                                {metrics?.errors.count || 0}
                            </Typography>
                        </CardContent>
                    </Card>
                </Grid>

                {/* Placeholder para gráficas y tablas */}
                <Grid item xs={12}>
                    <Card>
                        <CardContent>
                            <Typography variant="h6" gutterBottom>
                                Métricas Detalladas
                            </Typography>
                            <Typography variant="body2" color="text.secondary">
                                Los componentes de visualización detallada se pueden agregar aquí:
                                - Gráficas de latencia (Recharts)
                                - Tabla de endpoints más lentos
                                - Visor de logs
                                - Lista de errores agrupados
                            </Typography>
                        </CardContent>
                    </Card>
                </Grid>
            </Grid>
        </Box>
    );
}
