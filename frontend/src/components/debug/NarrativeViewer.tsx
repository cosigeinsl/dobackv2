/**
 * 📝 NarrativeViewer - Visualizador de narrativas
 * 
 * Muestra las narrativas de cada salida con intervenciones y segmentos.
 * 
 * @version 1.0
 * @date 2025-12-09
 */

import { Box, Card, CardContent, Chip, Paper, Typography, IconButton, Tooltip } from '@mui/material';
import { Info as InfoIcon } from '@mui/icons-material';
import React, { memo, useCallback } from 'react';
import type { NarrativasMetrics } from '../../../backend/src/services/debug/types';

interface NarrativeViewerProps {
    narrativas: NarrativasMetrics;
    onSegmentClick?: (anchorIdx?: number, timestamp?: string) => void;
}

export const NarrativeViewer: React.FC<NarrativeViewerProps> = memo(({ narrativas, onSegmentClick }) => {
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
                {narrativas.salidas.map((salida) => (
                    <Paper key={salida.numero} variant="outlined" sx={{ p: 2, mb: 2 }}>
                        <Typography variant="h6" gutterBottom>
                            🔹 {salida.titulo}
                        </Typography>

                        <Box sx={{ display: 'flex', gap: 2, mb: 2, flexWrap: 'wrap' }}>
                            <Typography variant="body2">
                                <strong>Hora Inicio:</strong> {salida.horaInicio}
                            </Typography>
                            <Typography variant="body2">
                                <strong>Hora Fin:</strong> {salida.horaFin}
                            </Typography>
                            <Typography variant="body2">
                                <strong>Duración:</strong> {salida.duracionMinutos} min
                            </Typography>
                            <Typography variant="body2">
                                <strong>Distancia:</strong> {salida.distanciaKm.toFixed(1)} km
                            </Typography>
                        </Box>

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
                        <Box sx={{ mt: 1, display: 'flex', gap: 1 }}>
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
                    </Paper>
                ))}
            </CardContent>
        </Card>
    );
});

NarrativeViewer.displayName = 'NarrativeViewer';

