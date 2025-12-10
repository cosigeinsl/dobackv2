/**
 * 📝 NarrativeViewer - Visualizador de narrativas
 * 
 * Muestra las narrativas de cada salida con intervenciones y segmentos.
 * 
 * @version 1.0
 * @date 2025-12-09
 */

import { Box, Card, CardContent, Chip, Paper, Typography } from '@mui/material';
import React, { memo } from 'react';
import type { NarrativasMetrics } from '../../../backend/src/services/debug/types';

interface NarrativeViewerProps {
    narrativas: NarrativasMetrics;
}

export const NarrativeViewer: React.FC<NarrativeViewerProps> = memo(({ narrativas }) => {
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
                                {salida.segmentos.map((seg, idx) => (
                                    <Typography key={idx} variant="body2" color="text.secondary">
                                        {seg.horaInicio} {seg.tipoNombre}
                                    </Typography>
                                ))}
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

