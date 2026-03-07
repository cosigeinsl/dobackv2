import React from 'react';
import Box from '@mui/material/Box';
import Chip from '@mui/material/Chip';
import Divider from '@mui/material/Divider';
import Grid from '@mui/material/Grid';
import Paper from '@mui/material/Paper';
import Typography from '@mui/material/Typography';
import SpeedIcon from '@mui/icons-material/Speed';
import TimeIcon from '@mui/icons-material/Schedule';
import RouteIcon from '@mui/icons-material/Route';
import WarningIcon from '@mui/icons-material/Warning';
import CheckIcon from '@mui/icons-material/CheckCircle';
import ErrorIcon from '@mui/icons-material/Error';
import InfoIcon from '@mui/icons-material/Info';

interface DailySummary {
    vehicleId: string;
    vehicleName: string;
    date: string;
    displayDate: string;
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

interface DailySummaryPanelProps {
    summary: DailySummary;
    segments?: Array<{
        clave: number;
        nombre: string;
        duracionSegundos: number;
    }>;
}

export const DailySummaryPanel: React.FC<DailySummaryPanelProps> = ({ summary, segments }) => {
    const formatDuration = (seconds: number) => {
        const hours = Math.floor(seconds / 3600);
        const mins = Math.floor((seconds % 3600) / 60);
        return hours > 0 ? `${hours}h ${mins}min` : `${mins} min`;
    };

    // Calcular tiempos por clave
    const tiempoParque = segments?.filter(s => s.clave === 0).reduce((acc, s) => acc + s.duracionSegundos, 0) || 0;
    const tiempoClave1 = segments?.filter(s => s.clave === 1).reduce((acc, s) => acc + s.duracionSegundos, 0) || 0;
    const tiempoClave2 = segments?.filter(s => s.clave === 2).reduce((acc, s) => acc + s.duracionSegundos, 0) || 0;
    const tiempoClave3 = segments?.filter(s => s.clave === 3).reduce((acc, s) => acc + s.duracionSegundos, 0) || 0;
    const tiempoClave5 = segments?.filter(s => s.clave === 5).reduce((acc, s) => acc + s.duracionSegundos, 0) || 0;

    // Emergencia = clave 2 + clave 5
    const tiempoEmergencia = tiempoClave2 + tiempoClave5;

    // Desplazamiento = clave 1 + clave 3
    const tiempoDesplazamiento = tiempoClave1 + tiempoClave3;

    // Generar texto del resumen
    const generateSummaryText = () => {
        const eventosGraves = summary.severity.grave;
        const eventosModerados = summary.severity.moderada;
        const eventosLeves = summary.severity.leve;

        const horasOperacion = Math.floor(summary.totalDurationSeconds / 3600);
        const minutosOperacion = Math.floor((summary.totalDurationSeconds % 3600) / 60);

        let texto = `El vehículo ${summary.vehicleName} registró un tiempo de operación de ${horasOperacion > 0 ? `${horasOperacion}h ${minutosOperacion}min` : `${minutosOperacion} minutos`}. `;
        
        // Desglose de tiempo por categoría
        const partes = [];
        if (tiempoParque > 0) {
            const horasParque = Math.floor(tiempoParque / 3600);
            const minutosParque = Math.floor((tiempoParque % 3600) / 60);
            partes.push(`${horasParque > 0 ? `${horasParque}h ${minutosParque}min` : `${minutosParque} minutos`} en parque`);
        }
        if (tiempoEmergencia > 0) {
            const horasEmergencia = Math.floor(tiempoEmergencia / 3600);
            const minutosEmergencia = Math.floor((tiempoEmergencia % 3600) / 60);
            partes.push(`${horasEmergencia > 0 ? `${horasEmergencia}h ${minutosEmergencia}min` : `${minutosEmergencia} minutos`} en emergencia (rotativo encendido)`);
        }
        if (tiempoDesplazamiento > 0) {
            const horasDesplazamiento = Math.floor(tiempoDesplazamiento / 3600);
            const minutosDesplazamiento = Math.floor((tiempoDesplazamiento % 3600) / 60);
            partes.push(`${horasDesplazamiento > 0 ? `${horasDesplazamiento}h ${minutosDesplazamiento}min` : `${minutosDesplazamiento} minutos`} en desplazamiento`);
        }
        
        if (partes.length > 0) {
            texto += `Distribuido en: ${partes.join(', ')}. `;
        }

        texto += `Recorrió un total de ${(summary.totalDistanceKm || 0).toFixed(2)} km con una velocidad promedio de ${(summary.avgSpeed || 0).toFixed(1)} km/h`;

        if ((summary.maxSpeed || 0) > 0 && (summary.maxSpeed || 0) < 200) {
            texto += ` y una velocidad máxima registrada de ${(summary.maxSpeed || 0).toFixed(0)} km/h`;
        }
        texto += `. `;

        // Eventos
        if (summary.totalEvents === 0) {
            texto += `No se registraron eventos de estabilidad durante este día. `;
        } else {
            texto += `Se registraron ${summary.totalEvents} eventos de estabilidad: `;
            
            const partes = [];
            if (eventosGraves > 0) partes.push(`${eventosGraves} graves`);
            if (eventosModerados > 0) partes.push(`${eventosModerados} moderados`);
            if (eventosLeves > 0) partes.push(`${eventosLeves} leves`);
            
            texto += partes.join(', ') + '. ';
        }

        // Evaluación general
        const _porcentajeEmergencia = (tiempoEmergencia / summary.totalDurationSeconds) * 100;
        const tasaEventos = summary.totalEvents / (summary.totalDistanceKm || 1);

        if (eventosGraves > 0) {
            texto += `⚠️ Se detectaron eventos graves que requieren atención inmediata. `;
        } else if (tasaEventos > 0.5) {
            texto += `⚠️ La tasa de eventos (${(tasaEventos || 0).toFixed(2)} eventos/km) es elevada. Se recomienda revisar el estilo de conducción. `;
        } else if (tasaEventos < 0.1 && summary.totalEvents === 0) {
            texto += `✅ Jornada sin incidentes. Conducción estable y segura. `;
        } else {
            texto += `✓ Conducción dentro de parámetros aceptables. `;
        }

        return texto;
    };

    return (
        <Paper elevation={0} sx={{ p: 2, border: '1px solid', borderColor: 'divider', borderRadius: 2 }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2 }}>
                <InfoIcon color="primary" />
                <Typography variant="subtitle1" fontWeight={600}>
                    Resumen del Día
                </Typography>
            </Box>

            {/* Texto del resumen */}
            <Typography variant="body2" sx={{ mb: 3, lineHeight: 1.7, color: 'text.primary' }}>
                {generateSummaryText()}
            </Typography>

            <Divider sx={{ my: 2 }} />

            {/* Métricas clave */}
            <Grid container spacing={2}>
                {/* Distancia */}
                <Grid item xs={6} md={3}>
                    <Box sx={{ textAlign: 'center' }}>
                        <RouteIcon color="primary" sx={{ fontSize: 32 }} />
                        <Typography variant="h6" fontWeight={700}>
                            {(summary.totalDistanceKm || 0).toFixed(2)} km
                        </Typography>
                        <Typography variant="caption" color="text.secondary">
                            Distancia recorrida
                        </Typography>
                    </Box>
                </Grid>

                {/* Tiempo total */}
                <Grid item xs={6} md={3}>
                    <Box sx={{ textAlign: 'center' }}>
                        <TimeIcon color="primary" sx={{ fontSize: 32 }} />
                        <Typography variant="h6" fontWeight={700}>
                            {formatDuration(summary.totalDurationSeconds)}
                        </Typography>
                        <Typography variant="caption" color="text.secondary">
                            Tiempo operación
                        </Typography>
                    </Box>
                </Grid>

                {/* Velocidad promedio */}
                <Grid item xs={6} md={3}>
                    <Box sx={{ textAlign: 'center' }}>
                        <SpeedIcon color="primary" sx={{ fontSize: 32 }} />
                        <Typography variant="h6" fontWeight={700}>
                            {(summary.avgSpeed || 0).toFixed(1)} km/h
                        </Typography>
                        <Typography variant="caption" color="text.secondary">
                            Velocidad promedio
                        </Typography>
                    </Box>
                </Grid>

                {/* Eventos */}
                <Grid item xs={6} md={3}>
                    <Box sx={{ textAlign: 'center' }}>
                        {summary.severity.grave > 0 ? (
                            <ErrorIcon color="error" sx={{ fontSize: 32 }} />
                        ) : summary.totalEvents > 0 ? (
                            <WarningIcon color="warning" sx={{ fontSize: 32 }} />
                        ) : (
                            <CheckIcon color="success" sx={{ fontSize: 32 }} />
                        )}
                        <Typography variant="h6" fontWeight={700}>
                            {summary.totalEvents}
                        </Typography>
                        <Typography variant="caption" color="text.secondary">
                            Total eventos
                        </Typography>
                    </Box>
                </Grid>
            </Grid>

            {/* Desglose de eventos si hay */}
            {summary.totalEvents > 0 && (
                <Box sx={{ mt: 2, display: 'flex', gap: 1, flexWrap: 'wrap', justifyContent: 'center' }}>
                    {summary.severity.grave > 0 && (
                        <Chip
                            icon={<ErrorIcon />}
                            label={`${summary.severity.grave} graves`}
                            size="small"
                            color="error"
                            variant="outlined"
                        />
                    )}
                    {summary.severity.moderada > 0 && (
                        <Chip
                            icon={<WarningIcon />}
                            label={`${summary.severity.moderada} moderados`}
                            size="small"
                            color="warning"
                            variant="outlined"
                        />
                    )}
                    {summary.severity.leve > 0 && (
                        <Chip
                            label={`${summary.severity.leve} leves`}
                            size="small"
                            color="info"
                            variant="outlined"
                        />
                    )}
                </Box>
            )}

            {/* Desglose de tiempo */}
            {segments && segments.length > 0 && (
                <Box sx={{ mt: 3 }}>
                    <Typography variant="subtitle2" fontWeight={600} sx={{ mb: 1 }}>
                        Distribución del Tiempo:
                    </Typography>
                    <Grid container spacing={1}>
                        {tiempoParque > 0 && (
                            <Grid item xs={12} sm={4}>
                                <Chip
                                    label={`Parque: ${formatDuration(tiempoParque)}`}
                                    size="small"
                                    sx={{ width: '100%', bgcolor: '#22c55e20', color: '#16a34a' }}
                                />
                            </Grid>
                        )}
                        {tiempoEmergencia > 0 && (
                            <Grid item xs={12} sm={4}>
                                <Chip
                                    label={`Emergencia: ${formatDuration(tiempoEmergencia)}`}
                                    size="small"
                                    sx={{ width: '100%', bgcolor: '#ef444420', color: '#dc2626' }}
                                />
                            </Grid>
                        )}
                        {tiempoDesplazamiento > 0 && (
                            <Grid item xs={12} sm={4}>
                                <Chip
                                    label={`Desplazamiento: ${formatDuration(tiempoDesplazamiento)}`}
                                    size="small"
                                    sx={{ width: '100%', bgcolor: '#f59e0b20', color: '#d97706' }}
                                />
                            </Grid>
                        )}
                    </Grid>
                </Box>
            )}
        </Paper>
    );
};
