/**
 * 📝 NarrativeViewer - Visualizador de narrativas
 * 
 * Muestra las narrativas de cada salida con intervenciones y segmentos.
 * 
 * @version 1.0
 * @date 2025-12-09
 */

import { Box, Card, CardContent, Chip, Paper, Typography, IconButton, Tooltip, CircularProgress, Alert, Accordion, AccordionSummary, AccordionDetails, Divider } from '@mui/material';
import { Info as InfoIcon, CheckCircle as CheckIcon, Timer as TimerIcon, ExpandMore as ExpandMoreIcon, Build as BuildIcon } from '@mui/icons-material';
import React, { memo, useCallback, useState } from 'react';
import type { NarrativasMetrics } from '../../../backend/src/services/debug/types';

interface NarrativeViewerProps {
    narrativas: NarrativasMetrics | null;
    isLoading?: boolean;
    error?: Error | null;
    onSegmentClick?: (anchorIdx?: number, timestamp?: string) => void;
}

export const NarrativeViewer: React.FC<NarrativeViewerProps> = memo(({ narrativas, isLoading = false, error = null, onSegmentClick }) => {
    const handleSegmentClick = useCallback((seg: any) => {
        if (!onSegmentClick) return;
        const segWithAnchor = seg as any;
        if (segWithAnchor.anchorIdx !== undefined) {
            onSegmentClick(segWithAnchor.anchorIdx, seg.horaInicio);
        } else {
            onSegmentClick(undefined, seg.horaInicio);
        }
    }, [onSegmentClick]);
    
    return (
        <Card>
            <CardContent>
                <Typography variant="h6" gutterBottom>
                    📝 Texto Explicativo de Cada Salida
                </Typography>

                {/* ✅ NUEVO: Indicador de carga */}
                {isLoading && (
                    <Alert 
                        severity="info" 
                        icon={<CircularProgress size={20} />}
                        sx={{ mb: 2 }}
                    >
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                            <TimerIcon fontSize="small" />
                            <Typography variant="body2">
                                <strong>Generando narrativas...</strong> esto puede tardar 10-15 segundos mientras se geocodifican las ubicaciones.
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
                        {narrativas.resumenDia.map((line, idx) => (
                            <Typography key={idx} variant="body2" sx={{ mb: line.trim() === '' ? 1 : 0 }}>
                                {line}
                            </Typography>
                        ))}
                    </Paper>
                )}

                {/* Salidas */}
                {narrativas.salidas.map((salida) => {
                    const salidaConNarrativa = salida as any;
                    const tieneNarrativaSimple = salidaConNarrativa.narrativaSimple;
                    
                    return (
                    <Paper key={salida.numero} variant="outlined" sx={{ p: 2, mb: 2 }}>
                        {/* TÍTULO + UBICACIÓN PRINCIPAL */}
                        <Typography variant="h6" gutterBottom>
                            🔹 {salida.titulo}
                            {tieneNarrativaSimple && `: ${salidaConNarrativa.narrativaSimple.ubicacionPrincipal}`}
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
                                    {salidaConNarrativa.narrativaSimple.secuenciaEventos.map((evento: any, idx: number) => (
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
                                        • Tiempo de respuesta: <strong>{salidaConNarrativa.narrativaSimple.tiemposOperativos.tiempoRespuestaMinutos} min</strong>
                                    </Typography>
                                    <Typography variant="body2">
                                        • Tiempo en emergencia: <strong>{salidaConNarrativa.narrativaSimple.tiemposOperativos.tiempoEmergenciaMinutos} min</strong>
                                    </Typography>
                                    <Typography variant="body2">
                                        • Tiempo de regreso: <strong>{salidaConNarrativa.narrativaSimple.tiemposOperativos.tiempoRegresoMinutos} min</strong>
                                    </Typography>
                                    <Typography variant="body2">
                                        • Distancia total: <strong>{salida.distanciaKm.toFixed(1)} km</strong>
                                    </Typography>
                                </Box>

                                {/* Observaciones */}
                                {salidaConNarrativa.narrativaSimple.observaciones.length > 0 && (
                                    <>
                                        <Typography variant="subtitle2" gutterBottom sx={{ fontWeight: 600, mt: 2 }}>
                                            📊 Observaciones:
                                        </Typography>
                                        <Box component="ul" sx={{ pl: 2, my: 0 }}>
                                            {salidaConNarrativa.narrativaSimple.observaciones.map((obs: string, idx: number) => (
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
                                {salida.intervenciones.map((int, idx) => (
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
                                {salida.segmentos.map((seg, idx) => {
                                    const segWithAnchor = seg as any;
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
                                {salida.timeline.map((line, idx) => (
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
                                        • Velocidad máxima: <strong>{Math.round(salidaConNarrativa.estadisticas.velocidadMaxKmh)} km/h</strong>
                                    </Typography>
                                    <Typography variant="body2">
                                        • Velocidad promedio: <strong>{Math.round(salidaConNarrativa.estadisticas.velocidadPromedioKmh)} km/h</strong>
                                    </Typography>
                                    <Typography variant="body2">
                                        • Tiempo con rotativo: <strong>{Math.round(salidaConNarrativa.estadisticas.tiempoRotativoMinutos)} min</strong>
                                    </Typography>
                                    <Typography variant="body2">
                                        • Tiempo sin rotativo: <strong>{Math.round(salidaConNarrativa.estadisticas.tiempoSinRotativoMinutos)} min</strong>
                                    </Typography>
                                    <Typography variant="body2">
                                        • Intervenciones: <strong>{salidaConNarrativa.estadisticas.numeroIntervenciones}</strong>
                                    </Typography>
                                    <Typography variant="body2">
                                        • Segmentos: <strong>{salidaConNarrativa.estadisticas.numeroSegmentos}</strong>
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

