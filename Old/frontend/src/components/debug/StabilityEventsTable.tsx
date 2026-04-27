/**
 * 🚨 StabilityEventsTable - Tabla de eventos de estabilidad
 * 
 * Muestra tabla de eventos de estabilidad con filtros y búsqueda.
 * 
 * @version 1.0
 * @date 2025-12-09
 */

import InfoIcon from '@mui/icons-material/Info';
import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Chip from '@mui/material/Chip';
import Grid from '@mui/material/Grid';
import IconButton from '@mui/material/IconButton';
import Paper from '@mui/material/Paper';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import TextField from '@mui/material/TextField';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import React, { memo, useCallback, useMemo, useState } from 'react';
import type { StabilityEvent } from '../../types/debug';

interface StabilityEventsTableProps {
    eventos: StabilityEvent[];
    total: number;
    porTipo: Record<string, number>;
    porSeveridadAgrupada?: Record<string, number>;
    timestampsUnicos?: number;
    onEventClick?: (evento: StabilityEvent) => void;
}

export const StabilityEventsTable: React.FC<StabilityEventsTableProps> = memo(({
    eventos,
    total,
    porTipo,
    porSeveridadAgrupada,
    timestampsUnicos,
    onEventClick
}) => {
    const [searchTerm, setSearchTerm] = useState('');
    const [severityFilter, setSeverityFilter] = useState<string>('ALL');

    const filteredEventos = useMemo(() => {
        return eventos.filter(evento => {
            const matchesSearch = searchTerm === '' ||
                evento.tipo.toLowerCase().includes(searchTerm.toLowerCase()) ||
                evento.descripcion.toLowerCase().includes(searchTerm.toLowerCase());

            const matchesSeverity = severityFilter === 'ALL' || evento.severidad === severityFilter;

            return matchesSearch && matchesSeverity;
        });
    }, [eventos, searchTerm, severityFilter]);

    const handleEventClick = useCallback((evento: StabilityEvent) => {
        onEventClick?.(evento);
    }, [onEventClick]);

    const handleSeverityFilter = useCallback((severity: string) => {
        setSeverityFilter(prev => prev === severity ? 'ALL' : severity);
    }, []);

    return (
        <Card>
            <CardContent>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2 }}>
                    <Typography variant="h6">
                        🚨 Incidencias de Estabilidad
                    </Typography>
                    <Tooltip
                        title={
                            <Box>
                                <Typography variant="subtitle2" fontWeight="bold" sx={{ mb: 1 }}>
                                    ¿Cómo se detectan los eventos de estabilidad?
                                </Typography>
                                <Typography variant="body2" sx={{ mb: 0.5 }}>
                                    Los eventos se detectan analizando el Índice de Estabilidad (SI) y sensores:
                                </Typography>
                                <Typography variant="body2" sx={{ mb: 0.5, ml: 1 }}>
                                    • <strong>RIESGO_VUELCO:</strong> SI &lt; 0.50 (pérdida de estabilidad)
                                </Typography>
                                <Typography variant="body2" sx={{ mb: 0.5, ml: 1 }}>
                                    • <strong>DERIVA_PELIGROSA:</strong> |gx| &gt; 45°/s + SI &lt; 0.50 (sobreviraje)
                                </Typography>
                                <Typography variant="body2" sx={{ mb: 0.5, ml: 1 }}>
                                    • <strong>MANIOBRA_BRUSCA:</strong> Cambio brusco de gx o |ay| &gt; 3 m/s²
                                </Typography>
                                <Typography variant="body2" sx={{ mb: 0.5, ml: 1 }}>
                                    • <strong>CURVA_INESTABLE:</strong> Curva con SI bajo
                                </Typography>
                                <Typography variant="body2" sx={{ mt: 1, mb: 0.5 }}>
                                    <strong>Severidad por SI:</strong>
                                </Typography>
                                <Typography variant="body2" sx={{ mb: 0.5, ml: 1 }}>
                                    • <strong>GRAVE:</strong> SI &lt; 0.20 (20%)
                                </Typography>
                                <Typography variant="body2" sx={{ mb: 0.5, ml: 1 }}>
                                    • <strong>MODERADA:</strong> 0.20 ≤ SI &lt; 0.35 (20-35%)
                                </Typography>
                                <Typography variant="body2" sx={{ mb: 0.5, ml: 1 }}>
                                    • <strong>LEVE:</strong> 0.35 ≤ SI &lt; 0.50 (35-50%)
                                </Typography>
                            </Box>
                        }
                        arrow
                    >
                        <IconButton size="small">
                            <InfoIcon fontSize="small" />
                        </IconButton>
                    </Tooltip>
                </Box>

                {/* Estadísticas */}
                <Grid container spacing={2} sx={{ mb: 3 }}>
                    <Grid item xs={12} md={6}>
                        <Typography variant="subtitle2" gutterBottom>
                            Por Tipo:
                        </Typography>
                        <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
                            {Object.entries(porTipo).map(([tipo, count]) => (
                                <Chip
                                    key={tipo}
                                    label={`${tipo}: ${count}`}
                                    color="default"
                                    variant="outlined"
                                    size="small"
                                />
                            ))}
                        </Box>
                    </Grid>
                    <Grid item xs={12} md={6}>
                        <Typography variant="subtitle2" gutterBottom>
                            Por Severidad (agrupada como Dashboard):
                        </Typography>
                        <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
                            {(porSeveridadAgrupada?.['GRAVE'] || 0) > 0 && (
                                <Chip
                                    label={`GRAVE: ${porSeveridadAgrupada?.['GRAVE']}`}
                                    color="error"
                                    size="small"
                                    onClick={() => handleSeverityFilter('GRAVE')}
                                    variant={severityFilter === 'GRAVE' ? 'filled' : 'outlined'}
                                />
                            )}
                            {(porSeveridadAgrupada?.['MODERADA'] || 0) > 0 && (
                                <Chip
                                    label={`MODERADA: ${porSeveridadAgrupada?.['MODERADA']}`}
                                    color="warning"
                                    size="small"
                                    onClick={() => handleSeverityFilter('MODERADA')}
                                    variant={severityFilter === 'MODERADA' ? 'filled' : 'outlined'}
                                />
                            )}
                            {(porSeveridadAgrupada?.['LEVE'] || 0) > 0 && (
                                <Chip
                                    label={`LEVE: ${porSeveridadAgrupada?.['LEVE']}`}
                                    color="info"
                                    size="small"
                                    onClick={() => handleSeverityFilter('LEVE')}
                                    variant={severityFilter === 'LEVE' ? 'filled' : 'outlined'}
                                />
                            )}
                        </Box>
                        <Typography variant="caption" color="text.secondary" sx={{ mt: 0.5, display: 'block' }}>
                            ({timestampsUnicos || 0} instantes únicos de {total} eventos)
                        </Typography>
                    </Grid>
                </Grid>

                {/* Filtros */}
                <Box sx={{ mb: 2, display: 'flex', gap: 2 }}>
                    <TextField
                        label="Buscar"
                        variant="outlined"
                        size="small"
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        sx={{ flexGrow: 1 }}
                    />
                </Box>

                {/* Tabla de eventos */}
                <TableContainer component={Paper} variant="outlined" sx={{ maxHeight: 400 }}>
                    <Table size="small" stickyHeader>
                        <TableHead>
                            <TableRow sx={{ bgcolor: 'grey.100' }}>
                                <TableCell>Hora</TableCell>
                                <TableCell>Tipo</TableCell>
                                <TableCell>Severidad</TableCell>
                                <TableCell>Descripción</TableCell>
                                <TableCell align="right">SI%</TableCell>
                            </TableRow>
                        </TableHead>
                        <TableBody>
                            {filteredEventos.map((evento, idx) => (
                                <TableRow
                                    key={idx}
                                    hover
                                    onClick={() => handleEventClick(evento)}
                                    sx={{
                                        cursor: onEventClick ? 'pointer' : 'default',
                                        bgcolor: evento.severidad === 'GRAVE' ? 'error.50' :
                                            evento.severidad === 'MODERADA' ? 'warning.50' : 'inherit',
                                        '&:hover': {
                                            bgcolor: evento.severidad === 'GRAVE' ? 'error.100' :
                                                evento.severidad === 'MODERADA' ? 'warning.100' : 'grey.100'
                                        }
                                    }}
                                >
                                    <TableCell>
                                        {new Date(evento.timestamp).toLocaleTimeString('es-ES')}
                                    </TableCell>
                                    <TableCell>
                                        <Typography variant="body2" fontWeight="bold">
                                            {evento.tipo.replace(/_/g, ' ')}
                                        </Typography>
                                    </TableCell>
                                    <TableCell>
                                        <Chip
                                            label={evento.severidad}
                                            size="small"
                                            color={
                                                evento.severidad === 'GRAVE' ? 'error' :
                                                    evento.severidad === 'MODERADA' ? 'warning' : 'info'
                                            }
                                        />
                                    </TableCell>
                                    <TableCell>
                                        <Typography variant="caption">
                                            {evento.descripcion}
                                        </Typography>
                                    </TableCell>
                                    <TableCell align="right">
                                        {evento.valores?.si !== undefined
                                            ? `${(evento.valores.si * 100).toFixed(1)}%`
                                            : '-'
                                        }
                                    </TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                </TableContainer>

                <Typography variant="caption" color="text.secondary" sx={{ mt: 1, display: 'block' }}>
                    ✅ Mostrando {filteredEventos.length} de {total} eventos {searchTerm || severityFilter !== 'ALL' ? '(filtrados)' : ''}
                </Typography>
            </CardContent>
        </Card>
    );
});

StabilityEventsTable.displayName = 'StabilityEventsTable';

