/**
 * 📝 NarrativeViewer - Visualizador de narrativas
 * 
 * Muestra las narrativas de cada salida con intervenciones y segmentos.
 * 
 * @version 1.0
 * @date 2025-12-09
 */

import BuildIcon from '@mui/icons-material/Build';
import CheckIcon from '@mui/icons-material/CheckCircle';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import InfoIcon from '@mui/icons-material/Info';
import TimerIcon from '@mui/icons-material/Timer';
import Accordion from '@mui/material/Accordion';
import AccordionDetails from '@mui/material/AccordionDetails';
import AccordionSummary from '@mui/material/AccordionSummary';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Chip from '@mui/material/Chip';
import CircularProgress from '@mui/material/CircularProgress';
import Divider from '@mui/material/Divider';
import IconButton from '@mui/material/IconButton';
import Paper from '@mui/material/Paper';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import React, { memo, useCallback } from 'react';
import type { NarrativasMetrics, NarrativeSalida } from '../../types/debug';

interface NarrativeViewerProps {
    narrativas: NarrativasMetrics | null;
    isLoading?: boolean;
    error?: Error | null;
    onSegmentClick?: (anchorIdx?: number, timestamp?: string) => void;
}

/** Segmento de narrativa + índice de timeline opcional (backend / debug). */
type NarrativeSegmentRow = NonNullable<NarrativeSalida['segmentos']>[number] & { anchorIdx?: number };

export const NarrativeViewer: React.FC<NarrativeViewerProps> = memo(({ narrativas, isLoading = false, error = null, onSegmentClick }) => {
    const handleSegmentClick = useCallback((seg: NarrativeSegmentRow) => {
        if (!onSegmentClick) return;
        const idx = typeof seg.anchorIdx === 'number' && Number.isFinite(seg.anchorIdx) ? seg.anchorIdx : undefined;
        if (idx !== undefined) {
            onSegmentClick(idx, seg.horaInicio);
        } else {
            onSegmentClick(undefined, seg.horaInicio);
        }
    }, [onSegmentClick]);

    return (
        <Card>
            <CardContent>
                {/* ✅ NUEVO: Indicador de carga */}
                {isLoading && (
                    <Alert
                        severity="info"
                        icon={<CircularProgress size={20} />}
                        sx={{ mb: 2 }}
                    >
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                            <TimerIcon fontSize="small" />
                            <Typography variant="body2" sx={{ maxWidth: '100%', whiteSpace: 'normal' }}>
                                <strong>Generando narrativas</strong>: puede tardar 10-15 s mientras se geocodifican las ubicaciones.
                            </Typography>
                        </Box>
                        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5 }}>
                            Las narrativas se generan una sola vez y se almacenan en caché por 60 minutos.
                        </Typography>
                    </Alert>
                )}

                {/* ✅ NUEVO: Indicador de error */}
                {error && !isLoading && (
                    <Alert severity="error" sx={{ mb: 2 }}>
                        <Typography variant="body2">
                            <strong>Error al generar narrativas:</strong> {error.message}
                        </Typography>
                        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5 }}>
                            Por favor, intenta recargar la página o contacta con soporte si el error persiste.
                        </Typography>
                    </Alert>
                )}

                {/* ✅ NUEVO: Mensaje de éxito cuando está cacheado */}
                {!isLoading && !error && narrativas && (
                    <Alert
                        severity="success"
                        icon={<CheckIcon />}
                        sx={{ mb: 2 }}
                    >
                        <Typography variant="body2">
                            Narrativas cargadas correctamente ({narrativas.totalSalidas} salida(s), {narrativas.totalIntervenciones} intervención(es))
                        </Typography>
                    </Alert>
                )}

                {/* Contenido de narrativas (solo si existen) */}
                {!isLoading && !error && narrativas && (
                    <>

                        {/* Resumen del día */}
                        {narrativas.resumenDia && narrativas.resumenDia.length > 0 && (
                            <Paper variant="outlined" sx={{ p: 2, mb: 3, bgcolor: 'primary.50' }}>
                                {narrativas.resumenDia.map((line: string, idx: number) => (
                                    <Typography key={idx} variant="body2" sx={{ mb: line.trim() === '' ? 1 : 0 }}>
                                        {line}
                                    </Typography>
                                ))}
                            </Paper>
                        )}

                        {/* Salidas */}
                        {narrativas.salidas.map((salida: NarrativeSalida) => {
                            type SalidaConNarrativa = NarrativeSalida & {
        narrativaSimple?: {
            ubicacionPrincipal?: string;
            secuenciaEventos?: Array<{ hora?: string; descripcion?: string; esImportante?: boolean }>;
            tiemposOperativos?: { tiempoRespuestaMinutos?: number; tiempoEmergenciaMinutos?: number; tiempoRegresoMinutos?: number };
            observaciones?: string[];
            estadisticas?: Record<string, unknown>;
        };
        estadisticas?: {
            velocidadMaxKmh?: number;
            velocidadPromedioKmh?: number;
            tiempoRotativoMinutos?: number;
            tiempoSinRotativoMinutos?: number;
            numeroIntervenciones?: number;
            numeroSegmentos?: number;
        };
    };
    const salidaConNarrativa = salida as SalidaConNarrativa;
                            const tieneNarrativaSimple = salidaConNarrativa.narrativaSimple;

                            return (
                                <Paper key={salida.numero} variant="outlined" sx={{ p: 2, mb: 2 }}>
                                    {/* TÍTULO + UBICACIÓN PRINCIPAL */}
                                    <Typography variant="h6" gutterBottom>
                                        🔹 {salida.titulo}
                                        {tieneNarrativaSimple && `: ${salidaConNarrativa.narrativaSimple?.ubicacionPrincipal ?? ''}`}
                                    </Typography>

                                    {/* LÍNEA DE TIEMPO + DISTANCIA */}
                                    <Box sx={{ display: 'flex', gap: 2, mb: 2, flexWrap: 'wrap', alignItems: 'center' }}>
                                        <Chip
                                            icon={<TimerIcon />}
                                            label={`${salida.horaInicio} → ${salida.horaFin} (${salida.duracionMinutos} min)`}
                                            size="small"
                                            color="primary"
                                            variant="outlined"
                                        />
                                        <Typography variant="body2" color="text.secondary">
                                            📍 {salida.distanciaKm.toFixed(1)} km
                                        </Typography>
                                    </Box>

                                    {/* ✅ NUEVO: NARRATIVA SIMPLE (por defecto) */}
                                    {tieneNarrativaSimple && (
                                        <Box sx={{ mb: 2 }}>
                                            {/* Secuencia de eventos */}
                                            <Typography variant="subtitle2" gutterBottom sx={{ fontWeight: 600, mt: 1 }}>
                                                🚨 Secuencia de eventos:
                                            </Typography>
                                            <Box component="ol" sx={{ pl: 2, my: 1 }}>
                                                {(salidaConNarrativa.narrativaSimple?.secuenciaEventos ?? []).map((evento: { hora?: string; descripcion?: string; esImportante?: boolean }, idx: number) => (
                                                    <Typography
                                                        key={idx}
                                                        component="li"
                                                        variant="body2"
                                                        sx={{
                                                            mb: 0.5,
                                                            fontWeight: evento.esImportante ? 600 : 400,
                                                            color: evento.esImportante ? 'error.main' : 'text.primary'
                                                        }}
                                                    >
                                                        <strong>{evento.hora}</strong> - {evento.descripcion}
                                                    </Typography>
                                                ))}
                                            </Box>

                                            {/* Tiempos operativos */}
                                            <Typography variant="subtitle2" gutterBottom sx={{ fontWeight: 600, mt: 2 }}>
                                                ⏱️ Tiempos operativos:
                                            </Typography>
                                            <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 1, mb: 2 }}>
                                                <Typography variant="body2">
                                                    • Tiempo de respuesta: <strong>{salidaConNarrativa.narrativaSimple?.tiemposOperativos?.tiempoRespuestaMinutos ?? 0} min</strong>
                                                </Typography>
                                                <Typography variant="body2">
                                                    • Tiempo en emergencia: <strong>{salidaConNarrativa.narrativaSimple?.tiemposOperativos?.tiempoEmergenciaMinutos ?? 0} min</strong>
                                                </Typography>
                                                <Typography variant="body2">
                                                    • Tiempo de regreso: <strong>{salidaConNarrativa.narrativaSimple?.tiemposOperativos?.tiempoRegresoMinutos ?? 0} min</strong>
                                                </Typography>
                                                <Typography variant="body2">
                                                    • Distancia total: <strong>{salida.distanciaKm.toFixed(1)} km</strong>
                                                </Typography>
                                            </Box>

                                            {/* Observaciones */}
                                            {(salidaConNarrativa.narrativaSimple?.observaciones?.length ?? 0) > 0 && (
                                                <>
                                                    <Typography variant="subtitle2" gutterBottom sx={{ fontWeight: 600, mt: 2 }}>
                                                        📊 Observaciones:
                                                    </Typography>
                                                    <Box component="ul" sx={{ pl: 2, my: 0 }}>
                                                        {(salidaConNarrativa.narrativaSimple?.observaciones ?? []).map((obs: string, idx: number) => (
                                                            <Typography key={idx} component="li" variant="body2" sx={{ mb: 0.5 }}>
                                                                {obs}
                                                            </Typography>
                                                        ))}
                                                    </Box>
                                                </>
                                            )}
                                        </Box>
                                    )}

                                    <Divider sx={{ my: 2 }} />

                                    {/* ✅ NUEVO: VISTA TÉCNICA (colapsada por defecto) */}
                                    <Accordion sx={{ boxShadow: 'none', '&:before': { display: 'none' } }}>
                                        <AccordionSummary expandIcon={<ExpandMoreIcon />}>
                                            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                                                <BuildIcon fontSize="small" color="action" />
                                                <Typography variant="body2" color="text.secondary">
                                                    Ver detalles técnicos completos
                                                </Typography>
                                            </Box>
                                        </AccordionSummary>
                                        <AccordionDetails>

                                            {/* ✅ Contenido técnico dentro del accordion */}

                                            {/* Intervenciones */}
                                            {salida.intervenciones && salida.intervenciones.length > 0 && (
                                                <Box sx={{ mb: 2 }}>
                                                    <Typography variant="subtitle2" gutterBottom>
                                                        🔥 Intervenciones ({salida.intervenciones.length}):
                                                    </Typography>
                                                    {salida.intervenciones.map((int: { hora: string; ubicacion: string; duracionMinutos: number }, idx: number) => (
                                                        <Typography key={idx} variant="body2" color="text.secondary">
                                                            • {int.hora} – {int.ubicacion} ({int.duracionMinutos} min)
                                                        </Typography>
                                                    ))}
                                                </Box>
                                            )}

                                            {/* Segmentos */}
                                            {salida.segmentos && salida.segmentos.length > 0 && (
                                                <Box sx={{ mb: 2 }}>
                                                    <Typography variant="subtitle2" gutterBottom>
                                                        📍 Segmentos del recorrido ({salida.segmentos.length}):
                                                    </Typography>
                                                    {(salida.segmentos ?? []).map((seg: NarrativeSegmentRow, idx: number) => {
                                                        const isClickable = onSegmentClick !== undefined;
                                                        return (
                                                            <Box
                                                                key={idx}
                                                                onClick={() => handleSegmentClick(seg)}
                                                                sx={{
                                                                    display: 'flex',
                                                                    alignItems: 'center',
                                                                    gap: 1,
                                                                    p: 1,
                                                                    borderRadius: 1,
                                                                    cursor: isClickable ? 'pointer' : 'default',
                                                                    bgcolor: isClickable ? 'action.hover' : 'transparent',
                                                                    '&:hover': isClickable ? {
                                                                        bgcolor: 'action.selected'
                                                                    } : {},
                                                                    transition: 'background-color 0.2s'
                                                                }}
                                                            >
                                                                <Typography variant="body2" color="text.secondary" sx={{ flex: 1 }}>
                                                                    {seg.horaInicio} {seg.tipoNombre} ({Math.round(seg.duracionSegundos)}s)
                                                                </Typography>
                                                                {isClickable && (
                                                                    <Tooltip title="Click para ver detalles en el mapa">
                                                                        <IconButton size="small" color="primary">
                                                                            <InfoIcon fontSize="small" />
                                                                        </IconButton>
                                                                    </Tooltip>
                                                                )}
                                                            </Box>
                                                        );
                                                    })}
                                                </Box>
                                            )}

                                            {/* Timeline */}
                                            {salida.timeline && salida.timeline.length > 0 && (
                                                <Box sx={{ mt: 2, p: 1, bgcolor: 'grey.50', borderRadius: 1 }}>
                                                    {salida.timeline.map((line: string, idx: number) => (
                                                        <Typography key={idx} variant="body2" sx={{ fontFamily: 'monospace', fontSize: '0.875rem' }}>
                                                            {line}
                                                        </Typography>
                                                    ))}
                                                </Box>
                                            )}

                                            {/* Estado del rotativo */}
                                            <Box sx={{ mt: 1, display: 'flex', gap: 1, flexWrap: 'wrap' }}>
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

                                            {/* ✅ NUEVO: Estadísticas por salida */}
                                            {salidaConNarrativa.estadisticas && (
                                                <Paper variant="outlined" sx={{ p: 1.5, mt: 2, bgcolor: 'info.50' }}>
                                                    <Typography variant="subtitle2" gutterBottom sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                                                        📊 Rendimiento de esta salida:
                                                    </Typography>
                                                    <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 1 }}>
                                                        <Typography variant="body2">
                                                            • Velocidad máxima: <strong>{Math.round(salidaConNarrativa.estadisticas?.velocidadMaxKmh ?? 0)} km/h</strong>
                                                        </Typography>
                                                        <Typography variant="body2">
                                                            • Velocidad promedio: <strong>{Math.round(salidaConNarrativa.estadisticas?.velocidadPromedioKmh ?? 0)} km/h</strong>
                                                        </Typography>
                                                        <Typography variant="body2">
                                                            • Tiempo con rotativo: <strong>{Math.round(salidaConNarrativa.estadisticas?.tiempoRotativoMinutos ?? 0)} min</strong>
                                                        </Typography>
                                                        <Typography variant="body2">
                                                            • Tiempo sin rotativo: <strong>{Math.round(salidaConNarrativa.estadisticas?.tiempoSinRotativoMinutos ?? 0)} min</strong>
                                                        </Typography>
                                                        <Typography variant="body2">
                                                            • Intervenciones: <strong>{salidaConNarrativa.estadisticas?.numeroIntervenciones ?? 0}</strong>
                                                        </Typography>
                                                        <Typography variant="body2">
                                                            • Segmentos: <strong>{salidaConNarrativa.estadisticas?.numeroSegmentos ?? 0}</strong>
                                                        </Typography>
                                                    </Box>
                                                </Paper>
                                            )}
                                        </AccordionDetails>
                                    </Accordion>
                                </Paper>
                            );
                        })}
                    </>
                )}
            </CardContent>
        </Card>
    );
});

NarrativeViewer.displayName = 'NarrativeViewer';

