/**
 * 🚗 VelocityViolationsTable - Tabla de excesos de velocidad
 * 
 * Muestra tabla de violaciones de velocidad con filtros.
 * 
 * @version 1.0
 * @date 2025-12-09
 */

import ErrorIcon from '@mui/icons-material/Error';
import SpeedIcon from '@mui/icons-material/Speed';
import TimerIcon from '@mui/icons-material/Timer';
import WarningIcon from '@mui/icons-material/Warning';
import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Chip from '@mui/material/Chip';
import Grid from '@mui/material/Grid';
import Paper from '@mui/material/Paper';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import React, { memo, useCallback, useMemo, useState } from 'react';
import type { VelocityViolation } from '../../types/debug';

interface VelocityViolationsTableProps {
    velocidad: {
        velocidadMaxima: number;
        velocidadMedia: number;
        velocidadMediaEnMovimiento: number;
        distanciaTotal: number;
        tiempoEnMovimiento: number;
        tiempoParado: number;
        violaciones: VelocityViolation[];
        excesosLeves: number;
        excesosModerados: number;
        excesosGraves: number;
        limitesUsados: Record<string, number>;
    };
    onViolationClick?: (violation: VelocityViolation) => void;
}

const formatDuration = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    if (mins > 0) return `${mins}m ${secs}s`;
    return `${secs}s`;
};

export const VelocityViolationsTable: React.FC<VelocityViolationsTableProps> = memo(({
    velocidad,
    onViolationClick
}) => {
    const [searchTerm, setSearchTerm] = useState('');
    const [typeFilter, setTypeFilter] = useState<string>('ALL');

    const filteredViolations = useMemo(() => {
        return velocidad.violaciones.filter(v => {
            const matchesSearch = searchTerm === '' ||
                v.tipoVia.toLowerCase().includes(searchTerm.toLowerCase());

            const matchesType = typeFilter === 'ALL' || v.tipo === typeFilter;

            return matchesSearch && matchesType;
        });
    }, [velocidad.violaciones, searchTerm, typeFilter]);

    const handleViolationClick = useCallback((violation: VelocityViolation) => {
        onViolationClick?.(violation);
    }, [onViolationClick]);

    const handleTypeFilter = useCallback((type: string) => {
        setTypeFilter(prev => prev === type ? 'ALL' : type);
    }, []);

    return (
        <Card>
            <CardContent>
                <Typography variant="h6" gutterBottom sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                    <SpeedIcon color="info" />
                    🚗 Análisis de Velocidad
                </Typography>

                {/* KPIs de velocidad */}
                <Grid container spacing={2} sx={{ mb: 3 }}>
                    <Grid item xs={6} sm={4} md={2}>
                        <Paper sx={{ p: 2, textAlign: 'center', bgcolor: 'info.50' }}>
                            <SpeedIcon color="info" />
                            <Typography variant="h5" color="info.main">
                                {velocidad.velocidadMaxima}
                            </Typography>
                            <Typography variant="caption">Vel. Máxima (km/h)</Typography>
                        </Paper>
                    </Grid>
                    <Grid item xs={6} sm={4} md={2}>
                        <Paper sx={{ p: 2, textAlign: 'center' }}>
                            <Typography variant="h5">
                                {velocidad.velocidadMedia}
                            </Typography>
                            <Typography variant="caption">Vel. Media (km/h)</Typography>
                        </Paper>
                    </Grid>
                    <Grid item xs={6} sm={4} md={2}>
                        <Paper sx={{ p: 2, textAlign: 'center' }}>
                            <Typography variant="h5">
                                {velocidad.velocidadMediaEnMovimiento}
                            </Typography>
                            <Typography variant="caption">Vel. en Movimiento</Typography>
                        </Paper>
                    </Grid>
                    <Grid item xs={6} sm={4} md={2}>
                        <Paper sx={{ p: 2, textAlign: 'center', bgcolor: 'success.50' }}>
                            <Typography variant="h5" color="success.main">
                                {velocidad.distanciaTotal.toFixed(2)}
                            </Typography>
                            <Typography variant="caption">Distancia (km)</Typography>
                        </Paper>
                    </Grid>
                    <Grid item xs={6} sm={4} md={2}>
                        <Paper sx={{ p: 2, textAlign: 'center' }}>
                            <TimerIcon />
                            <Typography variant="h5">
                                {formatDuration(velocidad.tiempoEnMovimiento)}
                            </Typography>
                            <Typography variant="caption">En Movimiento</Typography>
                        </Paper>
                    </Grid>
                    <Grid item xs={6} sm={4} md={2}>
                        <Paper sx={{ p: 2, textAlign: 'center' }}>
                            <Typography variant="h5">
                                {formatDuration(velocidad.tiempoParado)}
                            </Typography>
                            <Typography variant="caption">Parado</Typography>
                        </Paper>
                    </Grid>
                </Grid>

                {/* Excesos de velocidad */}
                <Typography variant="subtitle2" gutterBottom>
                    Excesos de Velocidad (Límites de Camiones):
                </Typography>

                {/* Límites usados */}
                {Object.keys(velocidad.limitesUsados).length > 0 && (
                    <Box sx={{ mb: 2, p: 1, bgcolor: 'info.lighter', borderRadius: 1, fontSize: '0.75rem' }}>
                        <Typography variant="caption" color="info.main">
                            📋 Límites aplicados (vehículos pesados): {' '}
                            {Object.entries(velocidad.limitesUsados).map(([via, limite]) =>
                                `${via.replace(/_/g, ' ')}: ${limite} km/h`
                            ).join(' | ')}
                        </Typography>
                    </Box>
                )}

                <Box sx={{ display: 'flex', gap: 2, mb: 2, flexWrap: 'wrap' }}>
                    <Chip
                        icon={<WarningIcon />}
                        label={`Leves (1-10 km/h exceso): ${velocidad.excesosLeves}`}
                        color={velocidad.excesosLeves > 0 ? 'warning' : 'default'}
                        variant={velocidad.excesosLeves > 0 ? 'filled' : 'outlined'}
                        onClick={() => handleTypeFilter('EXCESO_LEVE')}
                    />
                    <Chip
                        icon={<WarningIcon />}
                        label={`Moderados (10-20 km/h exceso): ${velocidad.excesosModerados}`}
                        color={velocidad.excesosModerados > 0 ? 'warning' : 'default'}
                        variant={velocidad.excesosModerados > 0 ? 'filled' : 'outlined'}
                        onClick={() => handleTypeFilter('EXCESO_MODERADO')}
                    />
                    <Chip
                        icon={<ErrorIcon />}
                        label={`Graves (>20 km/h exceso): ${velocidad.excesosGraves}`}
                        color={velocidad.excesosGraves > 0 ? 'error' : 'default'}
                        variant={velocidad.excesosGraves > 0 ? 'filled' : 'outlined'}
                        onClick={() => handleTypeFilter('EXCESO_GRAVE')}
                    />
                </Box>

                {/* Filtros */}
                <Box sx={{ mb: 2 }}>
                    <TextField
                        label="Buscar por tipo de vía"
                        variant="outlined"
                        size="small"
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        sx={{ width: '100%', maxWidth: 400 }}
                    />
                </Box>

                {/* Tabla de violaciones */}
                {filteredViolations.length > 0 && (
                    <TableContainer component={Paper} variant="outlined" sx={{ maxHeight: 300 }}>
                        <Table size="small" stickyHeader>
                            <TableHead>
                                <TableRow sx={{ bgcolor: 'grey.100' }}>
                                    <TableCell>Hora</TableCell>
                                    <TableCell>Tipo Vía</TableCell>
                                    <TableCell align="right">Velocidad</TableCell>
                                    <TableCell align="right">Límite</TableCell>
                                    <TableCell align="right">Exceso</TableCell>
                                    <TableCell>Coordenadas</TableCell>
                                </TableRow>
                            </TableHead>
                            <TableBody>
                                {filteredViolations.map((v, idx) => (
                                    <TableRow
                                        key={idx}
                                        hover
                                        onClick={() => handleViolationClick(v)}
                                        sx={{
                                            cursor: onViolationClick ? 'pointer' : 'default',
                                            bgcolor: v.tipo === 'EXCESO_GRAVE' ? 'error.50' :
                                                v.tipo === 'EXCESO_MODERADO' ? 'warning.50' : 'inherit'
                                        }}
                                    >
                                        <TableCell>
                                            {new Date(v.timestamp).toLocaleTimeString('es-ES')}
                                        </TableCell>
                                        <TableCell>
                                            <Typography variant="body2">
                                                {v.tipoVia.replace(/_/g, ' ')}
                                            </Typography>
                                        </TableCell>
                                        <TableCell align="right">
                                            <Typography variant="body2" fontWeight="bold">
                                                {v.velocidad} km/h
                                            </Typography>
                                        </TableCell>
                                        <TableCell align="right">
                                            {v.limite} km/h
                                        </TableCell>
                                        <TableCell align="right">
                                            <Chip
                                                label={`+${v.exceso}`}
                                                size="small"
                                                color={
                                                    v.tipo === 'EXCESO_GRAVE' ? 'error' :
                                                        v.tipo === 'EXCESO_MODERADO' ? 'warning' : 'default'
                                                }
                                            />
                                        </TableCell>
                                        <TableCell>
                                            {v.lat && v.lon ? `${v.lat.toFixed(4)}, ${v.lon.toFixed(4)}` : '-'}
                                        </TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    </TableContainer>
                )}

                {filteredViolations.length === 0 && velocidad.violaciones.length > 0 && (
                    <Typography variant="body2" color="text.secondary" sx={{ mt: 2 }}>
                        No hay violaciones que coincidan con los filtros seleccionados.
                    </Typography>
                )}

                {velocidad.violaciones.length === 0 && (
                    <Typography variant="body2" color="success.main" sx={{ mt: 2 }}>
                        ✅ No se detectaron excesos de velocidad
                    </Typography>
                )}

                <Typography variant="caption" color="text.secondary" sx={{ mt: 1, display: 'block' }}>
                    ✅ Mostrando {filteredViolations.length} de {velocidad.violaciones.length} violaciones {searchTerm || typeFilter !== 'ALL' ? '(filtradas)' : ''}
                </Typography>
            </CardContent>
        </Card>
    );
});

VelocityViolationsTable.displayName = 'VelocityViolationsTable';

