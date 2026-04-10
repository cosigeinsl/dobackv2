/**
 * Drilldown table: shows individual incidents loaded from the API.
 */

import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Chip from '@mui/material/Chip';
import CircularProgress from '@mui/material/CircularProgress';
import Stack from '@mui/material/Stack';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import React, { useEffect, useState } from 'react';
import {
    IncidentsResponse,
    SpeedViolationDetail,
    StabilityEventDetail,
    processingTrackingApi,
} from '../../api/processingTracking';
import { ROTATIVO_LABELS, SEV_COLORS, TH } from './ingestionTypes';
import { normalizeEventType, parseCompositeType, translateRoadType } from './ingestionUtils';
import { EVENT_TYPE_LABELS } from './ingestionTypes';

interface IncidentsDrilldownProps {
    sessionIds: string[];
    severity?: string;
}

export const IncidentsDrilldown: React.FC<IncidentsDrilldownProps> = ({ sessionIds, severity }) => {
    const [incidents, setIncidents] = useState<StabilityEventDetail[]>([]);
    const [speedInc, setSpeedInc] = useState<SpeedViolationDetail[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [totals, setTotals] = useState({ stability: 0, speed: 0 });

    useEffect(() => {
        if (!sessionIds.length) return;
        setLoading(true);
        processingTrackingApi.getIncidents(sessionIds, { severity, limit: 100 })
            .then(res => {
                const data = res?.data as unknown as IncidentsResponse;
                if (data) {
                    setIncidents(data.stabilityEvents || []);
                    setSpeedInc(data.speedViolations || []);
                    setTotals({
                        stability: data.pagination?.totalStability ?? 0,
                        speed: data.pagination?.totalSpeed ?? 0
                    });
                }
            })
            .catch(err => setError(err instanceof Error ? err.message : 'Error cargando incidentes'))
            .finally(() => setLoading(false));
    }, [sessionIds, severity]);

    if (loading) return <Box sx={{ p: 2, textAlign: 'center' }}><CircularProgress size={24} /></Box>;
    if (error) return <Alert severity="error" sx={{ m: 1 }}>{error}</Alert>;
    if (incidents.length === 0 && speedInc.length === 0) {
        return <Typography variant="caption" color="text.secondary" sx={{ p: 1 }}>Sin incidentes registrados</Typography>;
    }

    return (
        <Stack spacing={1.5} sx={{ mt: 1 }}>
            {/* Stability events */}
            {incidents.length > 0 && (
                <Box>
                    <Typography variant="caption" fontWeight="bold" sx={{ mb: 0.5, display: 'block' }}>
                        Eventos de estabilidad ({totals.stability} total{incidents.length < totals.stability ? `, mostrando ${incidents.length}` : ''})
                    </Typography>
                    <TableContainer sx={{ maxHeight: 350 }}>
                        <Table size="small" stickyHeader>
                            <TableHead>
                                <TableRow>
                                    <TableCell sx={TH}>Hora</TableCell>
                                    <TableCell sx={TH}>Tipo</TableCell>
                                    <TableCell sx={TH}>Severidad</TableCell>
                                    <TableCell sx={TH} align="right">Velocidad</TableCell>
                                    <TableCell sx={TH}>Rotativo</TableCell>
                                    <TableCell sx={TH} align="right">Acel. lateral</TableCell>
                                    <TableCell sx={TH} align="right">Acel. long.</TableCell>
                                    <TableCell sx={TH} align="right">Acel. vert.</TableCell>
                                    <TableCell sx={TH} align="right">Vel. angular</TableCell>
                                    <TableCell sx={TH}>Giro</TableCell>
                                    <TableCell sx={TH}>Ubicación</TableCell>
                                </TableRow>
                            </TableHead>
                            <TableBody>
                                {incidents.map(evt => {
                                    const sevColor = SEV_COLORS[(evt.severity || 'LEVE').toUpperCase()] || '#999';
                                    return (
                                        <TableRow key={evt.id} sx={{ '&:hover': { bgcolor: 'action.hover' } }}>
                                            <TableCell sx={{ whiteSpace: 'nowrap', fontSize: '0.75rem', py: 0.3 }}>
                                                {new Date(evt.timestamp).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                                            </TableCell>
                                            <TableCell sx={{ fontSize: '0.75rem', py: 0.3 }}>
                                                {(() => {
                                                    const parsed = parseCompositeType(evt.type);
                                                    return (<>
                                                        {normalizeEventType(parsed.primary)}
                                                        {parsed.all.length > 1 && (
                                                            <Tooltip title={parsed.all.map(t => EVENT_TYPE_LABELS[t] || t.replace(/_/g, ' ')).join(' · ')}>
                                                                <Chip label={`+${parsed.all.length - 1}`} size="small" sx={{ ml: 0.5, height: 16, fontSize: '0.6rem' }} />
                                                            </Tooltip>
                                                        )}
                                                    </>);
                                                })()}
                                            </TableCell>
                                            <TableCell sx={{ py: 0.3 }}>
                                                <Chip label={evt.severity} size="small"
                                                    sx={{ height: 18, fontSize: '0.65rem', bgcolor: `${sevColor}22`, color: sevColor, fontWeight: 600 }} />
                                            </TableCell>
                                            <TableCell align="right" sx={{ fontSize: '0.75rem', py: 0.3, fontWeight: 500 }}>
                                                {evt.speed != null ? `${evt.speed.toFixed(0)} km/h` : '—'}
                                            </TableCell>
                                            <TableCell sx={{ fontSize: '0.75rem', py: 0.3 }}>
                                                {evt.rotativoState != null ? (
                                                    <Chip label={ROTATIVO_LABELS[evt.rotativoState] || String(evt.rotativoState)}
                                                        size="small" sx={{ height: 18, fontSize: '0.65rem' }}
                                                        color={evt.rotativoState === 1 ? 'warning' : 'default'} />
                                                ) : '—'}
                                            </TableCell>
                                            <TableCell align="right" sx={{ fontSize: '0.75rem', py: 0.3 }}>
                                                {evt.lateral_accel != null ? evt.lateral_accel.toFixed(2) : '—'}
                                            </TableCell>
                                            <TableCell align="right" sx={{ fontSize: '0.75rem', py: 0.3 }}>
                                                {evt.longitudinal_accel != null ? evt.longitudinal_accel.toFixed(2) : '—'}
                                            </TableCell>
                                            <TableCell align="right" sx={{ fontSize: '0.75rem', py: 0.3 }}>
                                                {evt.vertical_accel != null ? evt.vertical_accel.toFixed(2) : '—'}
                                            </TableCell>
                                            <TableCell align="right" sx={{ fontSize: '0.75rem', py: 0.3 }}>
                                                {evt.angular_velocity != null ? evt.angular_velocity.toFixed(1) : '—'}
                                            </TableCell>
                                            <TableCell sx={{ fontSize: '0.75rem', py: 0.3 }}>
                                                {evt.turn_direction || '—'}
                                            </TableCell>
                                            <TableCell sx={{ fontSize: '0.7rem', py: 0.3, whiteSpace: 'nowrap' }}>
                                                {evt.lat != null && evt.lon != null
                                                    ? <a href={`https://www.google.com/maps?q=${evt.lat},${evt.lon}`} target="_blank" rel="noopener noreferrer" style={{ color: '#1976d2', textDecoration: 'none' }}>{evt.lat.toFixed(4)}, {evt.lon.toFixed(4)}</a>
                                                    : '—'}
                                            </TableCell>
                                        </TableRow>
                                    );
                                })}
                            </TableBody>
                        </Table>
                    </TableContainer>
                </Box>
            )}

            {/* Speed violations */}
            {speedInc.length > 0 && (
                <Box>
                    <Typography variant="caption" fontWeight="bold" sx={{ mb: 0.5, display: 'block' }}>
                        Excesos de velocidad ({totals.speed} total)
                    </Typography>
                    <TableContainer sx={{ maxHeight: 250 }}>
                        <Table size="small" stickyHeader>
                            <TableHead>
                                <TableRow>
                                    <TableCell sx={TH}>Hora</TableCell>
                                    <TableCell sx={TH} align="right">Velocidad</TableCell>
                                    <TableCell sx={TH} align="right">Límite</TableCell>
                                    <TableCell sx={TH} align="right">Exceso</TableCell>
                                    <TableCell sx={TH}>Tipo vía</TableCell>
                                    <TableCell sx={TH}>Rotativo</TableCell>
                                    <TableCell sx={TH}>Ubicación</TableCell>
                                </TableRow>
                            </TableHead>
                            <TableBody>
                                {speedInc.map(v => (
                                    <TableRow key={v.id} sx={{ '&:hover': { bgcolor: 'action.hover' } }}>
                                        <TableCell sx={{ whiteSpace: 'nowrap', fontSize: '0.75rem', py: 0.3 }}>
                                            {new Date(v.timestamp).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                                        </TableCell>
                                        <TableCell align="right" sx={{ fontSize: '0.75rem', py: 0.3, fontWeight: 600, color: 'error.main' }}>
                                            {v.speed.toFixed(0)} km/h
                                        </TableCell>
                                        <TableCell align="right" sx={{ fontSize: '0.75rem', py: 0.3 }}>
                                            {v.speedLimit.toFixed(0)} km/h
                                        </TableCell>
                                        <TableCell align="right" sx={{ fontSize: '0.75rem', py: 0.3, fontWeight: 600, color: 'error.main' }}>
                                            +{v.excess.toFixed(0)} km/h
                                        </TableCell>
                                        <TableCell sx={{ fontSize: '0.75rem', py: 0.3 }}>{translateRoadType(v.roadType)}</TableCell>
                                        <TableCell sx={{ fontSize: '0.75rem', py: 0.3 }}>
                                            <Chip label={v.rotativoOn ? 'Encendido' : 'Apagado'} size="small"
                                                sx={{ height: 18, fontSize: '0.65rem' }}
                                                color={v.rotativoOn ? 'warning' : 'default'} />
                                        </TableCell>
                                        <TableCell sx={{ fontSize: '0.7rem', py: 0.3, whiteSpace: 'nowrap' }}>
                                            <a href={`https://www.google.com/maps?q=${v.lat},${v.lon}`} target="_blank" rel="noopener noreferrer" style={{ color: '#1976d2', textDecoration: 'none' }}>{v.lat.toFixed(4)}, {v.lon.toFixed(4)}</a>
                                        </TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    </TableContainer>
                </Box>
            )}
        </Stack>
    );
};
