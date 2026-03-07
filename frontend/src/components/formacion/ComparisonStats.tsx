/**
 * ComparisonStats - Tabla de comparación estadística entre dos sesiones
 * 
 * Muestra métricas lado a lado para comparar rendimiento entre sesiones.
 * 
 * @version 1.0
 * @date 2026-01-13
 */

import CheckIcon from '@mui/icons-material/CheckCircle';
import ErrorIcon from '@mui/icons-material/Error';
import TrendingDownIcon from '@mui/icons-material/TrendingDown';
import TrendingFlatIcon from '@mui/icons-material/TrendingFlat';
import TrendingUpIcon from '@mui/icons-material/TrendingUp';
import WarningIcon from '@mui/icons-material/Warning';
import Box from '@mui/material/Box';
import Chip from '@mui/material/Chip';
import Paper from '@mui/material/Paper';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import Typography from '@mui/material/Typography';
import React from 'react';

interface SessionStats {
    vehicleName: string;
    date: string;
    duration: number; // segundos
    distance: number; // km
    avgSpeed: number;
    maxSpeed: number;
    eventCount: number;
    rotativoTime?: number; // segundos
}

interface ComparisonStatsProps {
    sessionA: SessionStats | null;
    sessionB: SessionStats | null;
}

export const ComparisonStats: React.FC<ComparisonStatsProps> = ({ sessionA, sessionB }) => {
    if (!sessionA || !sessionB) {
        return (
            <Paper sx={{ p: 3, textAlign: 'center', bgcolor: 'background.default' }}>
                <Typography variant="body2" color="text.secondary">
                    Selecciona dos sesiones para comparar
                </Typography>
            </Paper>
        );
    }

    const formatDuration = (seconds: number): string => {
        const hours = Math.floor(seconds / 3600);
        const minutes = Math.floor((seconds % 3600) / 60);
        return `${hours}h ${minutes}m`;
    };

    const getDifference = (valueA: number, valueB: number, inverse = false): {
        value: number;
        icon: JSX.Element;
        color: string;
    } => {
        const diff = valueA - valueB;
        const percentage = valueB !== 0 ? ((diff / valueB) * 100).toFixed(1) : '0';

        // Para eventos, menos es mejor (inverse = true)
        const isBetter = inverse ? diff < 0 : diff > 0;
        const isWorse = inverse ? diff > 0 : diff < 0;

        let icon = <TrendingFlatIcon />;
        let color = '#9e9e9e';

        if (isBetter) {
            icon = <TrendingUpIcon />;
            color = '#22c55e';
        } else if (isWorse) {
            icon = <TrendingDownIcon />;
            color = '#ef4444';
        }

        return {
            value: parseFloat(percentage),
            icon,
            color
        };
    };

    const getEventSeverity = (count: number): {
        label: string;
        icon: JSX.Element;
        color: string;
    } => {
        if (count === 0) {
            return {
                label: 'Excelente',
                icon: <CheckIcon sx={{ fontSize: 18 }} />,
                color: '#22c55e'
            };
        } else if (count <= 3) {
            return {
                label: 'Bueno',
                icon: <WarningIcon sx={{ fontSize: 18 }} />,
                color: '#f59e0b'
            };
        } else {
            return {
                label: 'Mejorable',
                icon: <ErrorIcon sx={{ fontSize: 18 }} />,
                color: '#ef4444'
            };
        }
    };

    const metrics = [
        {
            label: 'Duración',
            valueA: formatDuration(sessionA.duration),
            valueB: formatDuration(sessionB.duration),
            rawA: sessionA.duration,
            rawB: sessionB.duration,
            showDiff: true,
            inverse: false
        },
        {
            label: 'Distancia',
            valueA: `${sessionA.distance.toFixed(2)} km`,
            valueB: `${sessionB.distance.toFixed(2)} km`,
            rawA: sessionA.distance,
            rawB: sessionB.distance,
            showDiff: true,
            inverse: false
        },
        {
            label: 'Velocidad Promedio',
            valueA: `${sessionA.avgSpeed.toFixed(1)} km/h`,
            valueB: `${sessionB.avgSpeed.toFixed(1)} km/h`,
            rawA: sessionA.avgSpeed,
            rawB: sessionB.avgSpeed,
            showDiff: true,
            inverse: false
        },
        {
            label: 'Velocidad Máxima',
            valueA: `${sessionA.maxSpeed.toFixed(1)} km/h`,
            valueB: `${sessionB.maxSpeed.toFixed(1)} km/h`,
            rawA: sessionA.maxSpeed,
            rawB: sessionB.maxSpeed,
            showDiff: true,
            inverse: false
        },
        {
            label: 'Eventos de Estabilidad',
            valueA: sessionA.eventCount.toString(),
            valueB: sessionB.eventCount.toString(),
            rawA: sessionA.eventCount,
            rawB: sessionB.eventCount,
            showDiff: true,
            inverse: true // Menos eventos es mejor
        },
        ...(sessionA.rotativoTime !== undefined && sessionB.rotativoTime !== undefined
            ? [{
                label: 'Tiempo con Rotativo',
                valueA: formatDuration(sessionA.rotativoTime),
                valueB: formatDuration(sessionB.rotativoTime),
                rawA: sessionA.rotativoTime,
                rawB: sessionB.rotativoTime,
                showDiff: true,
                inverse: false
            }]
            : []
        )
    ];

    const eventSeverityA = getEventSeverity(sessionA.eventCount);
    const eventSeverityB = getEventSeverity(sessionB.eventCount);

    return (
        <Paper elevation={2} sx={{ borderRadius: 2, overflow: 'hidden' }}>
            {/* Header */}
            <Box sx={{
                bgcolor: 'primary.main',
                color: 'white',
                p: 2,
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center'
            }}>
                <Typography variant="h6" fontWeight="bold">
                    Comparación de Sesiones
                </Typography>
                <Box sx={{ display: 'flex', gap: 1 }}>
                    <Chip
                        label="Sesión A"
                        size="small"
                        sx={{ bgcolor: '#3b82f6', color: 'white', fontWeight: 'bold' }}
                    />
                    <Chip
                        label="vs"
                        size="small"
                        sx={{ bgcolor: 'rgba(255,255,255,0.2)', color: 'white' }}
                    />
                    <Chip
                        label="Sesión B"
                        size="small"
                        sx={{ bgcolor: '#10b981', color: 'white', fontWeight: 'bold' }}
                    />
                </Box>
            </Box>

            {/* Información de sesiones */}
            <Box sx={{ display: 'flex', borderBottom: '1px solid', borderColor: 'divider' }}>
                <Box sx={{ flex: 1, p: 2, bgcolor: '#eff6ff', borderRight: '1px solid', borderColor: 'divider' }}>
                    <Typography variant="subtitle2" fontWeight="bold" color="#3b82f6">
                        Sesión A
                    </Typography>
                    <Typography variant="body2" color="text.secondary">
                        {sessionA.vehicleName}
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                        {new Date(sessionA.date).toLocaleDateString('es-ES')}
                    </Typography>
                </Box>
                <Box sx={{ flex: 1, p: 2, bgcolor: '#f0fdf4' }}>
                    <Typography variant="subtitle2" fontWeight="bold" color="#10b981">
                        Sesión B
                    </Typography>
                    <Typography variant="body2" color="text.secondary">
                        {sessionB.vehicleName}
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                        {new Date(sessionB.date).toLocaleDateString('es-ES')}
                    </Typography>
                </Box>
            </Box>

            {/* Tabla de comparación */}
            <TableContainer>
                <Table size="small">
                    <TableHead>
                        <TableRow sx={{ bgcolor: 'background.default' }}>
                            <TableCell sx={{ fontWeight: 'bold', width: '30%' }}>Métrica</TableCell>
                            <TableCell align="center" sx={{ fontWeight: 'bold', bgcolor: '#eff6ff', width: '25%' }}>
                                Sesión A
                            </TableCell>
                            <TableCell align="center" sx={{ fontWeight: 'bold', bgcolor: '#f0fdf4', width: '25%' }}>
                                Sesión B
                            </TableCell>
                            <TableCell align="center" sx={{ fontWeight: 'bold', width: '20%' }}>
                                Diferencia
                            </TableCell>
                        </TableRow>
                    </TableHead>
                    <TableBody>
                        {metrics.map((metric, _index) => {
                            const diff = metric.showDiff
                                ? getDifference(metric.rawA, metric.rawB, metric.inverse)
                                : null;

                            return (
                                <TableRow key={metric.label} hover>
                                    <TableCell sx={{ fontWeight: 500 }}>{metric.label}</TableCell>
                                    <TableCell align="center" sx={{ bgcolor: '#eff6ff15' }}>
                                        <Typography variant="body2" fontWeight="bold">
                                            {metric.valueA}
                                        </Typography>
                                    </TableCell>
                                    <TableCell align="center" sx={{ bgcolor: '#f0fdf415' }}>
                                        <Typography variant="body2" fontWeight="bold">
                                            {metric.valueB}
                                        </Typography>
                                    </TableCell>
                                    <TableCell align="center">
                                        {diff && (
                                            <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 0.5 }}>
                                                <Box sx={{ color: diff.color, display: 'flex' }}>
                                                    {diff.icon}
                                                </Box>
                                                <Typography
                                                    variant="caption"
                                                    fontWeight="bold"
                                                    sx={{ color: diff.color }}
                                                >
                                                    {diff.value > 0 ? '+' : ''}{diff.value}%
                                                </Typography>
                                            </Box>
                                        )}
                                    </TableCell>
                                </TableRow>
                            );
                        })}
                    </TableBody>
                </Table>
            </TableContainer>

            {/* Footer con evaluación */}
            <Box sx={{
                display: 'flex',
                borderTop: '1px solid',
                borderColor: 'divider',
                bgcolor: 'background.default'
            }}>
                <Box sx={{
                    flex: 1,
                    p: 2,
                    display: 'flex',
                    alignItems: 'center',
                    gap: 1,
                    borderRight: '1px solid',
                    borderColor: 'divider'
                }}>
                    <Box sx={{ color: eventSeverityA.color, display: 'flex' }}>
                        {eventSeverityA.icon}
                    </Box>
                    <Box>
                        <Typography variant="caption" color="text.secondary" display="block">
                            Evaluación Sesión A
                        </Typography>
                        <Typography variant="body2" fontWeight="bold" sx={{ color: eventSeverityA.color }}>
                            {eventSeverityA.label}
                        </Typography>
                    </Box>
                </Box>
                <Box sx={{
                    flex: 1,
                    p: 2,
                    display: 'flex',
                    alignItems: 'center',
                    gap: 1
                }}>
                    <Box sx={{ color: eventSeverityB.color, display: 'flex' }}>
                        {eventSeverityB.icon}
                    </Box>
                    <Box>
                        <Typography variant="caption" color="text.secondary" display="block">
                            Evaluación Sesión B
                        </Typography>
                        <Typography variant="body2" fontWeight="bold" sx={{ color: eventSeverityB.color }}>
                            {eventSeverityB.label}
                        </Typography>
                    </Box>
                </Box>
            </Box>
        </Paper>
    );
};

export default ComparisonStats;
