/**
 * Debug dialog for inspecting raw session data.
 */

import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import CircularProgress from '@mui/material/CircularProgress';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import Paper from '@mui/material/Paper';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import Typography from '@mui/material/Typography';
import React from 'react';
import { TH } from './ingestionTypes';

interface SessionDebugDialogProps {
    open: boolean;
    onClose: () => void;
    sessionId: string | null;
    loading: boolean;
    data: unknown;
    onLoadData: (sessionId: string) => void;
}

export const SessionDebugDialog: React.FC<SessionDebugDialogProps> = ({ open, onClose, sessionId, loading, data, onLoadData }) => (
    <Dialog open={open} onClose={onClose} maxWidth="md" fullWidth>
        <DialogTitle>Datos crudos de sesión {sessionId?.slice(0, 8)}...</DialogTitle>
        <DialogContent>
            {loading ? (
                <Box sx={{ p: 2, textAlign: 'center' }}><CircularProgress /></Box>
            ) : data && typeof data === 'object' && 'error' in data ? (
                <Alert severity="error">{(data as { error: string }).error}</Alert>
            ) : data ? (
                <Box sx={{ p: 1 }}>
                    {('session' in (data as object)) && (
                        <Paper variant="outlined" sx={{ p: 2, mb: 2 }}>
                            <Typography variant="subtitle2" fontWeight="bold">Sesión</Typography>
                            <Typography variant="body2">
                                Vehicle: {(data as { session: { vehicleId: string } }).session.vehicleId}<br />
                                Inicio: {new Date((data as { session: { startTime: string } }).session.startTime).toLocaleString()}<br />
                                Fin: {new Date((data as { session: { endTime: string } }).session.endTime).toLocaleString()}
                            </Typography>
                        </Paper>
                    )}
                    {('gps' in (data as object)) && (
                        <Box sx={{ mb: 2 }}>
                            <Typography variant="subtitle2" fontWeight="bold" color="primary">
                                GPS ({ (data as { gps: { total: number } }).gps.total } puntos)
                            </Typography>
                            <TableContainer sx={{ maxHeight: 200 }}>
                                <Table size="small" stickyHeader>
                                    <TableHead>
                                        <TableRow>
                                            <TableCell sx={TH}>Hora</TableCell>
                                            <TableCell sx={TH}>Lat</TableCell>
                                            <TableCell sx={TH}>Lon</TableCell>
                                            <TableCell sx={TH}>Vel</TableCell>
                                            <TableCell sx={TH}>Sat</TableCell>
                                        </TableRow>
                                    </TableHead>
                                    <TableBody>
                                        {(data as { gps: { points: Array<{ id: string; timestamp: string; latitude: number; longitude: number; speed: number; satellites: number }> } }).gps.points.slice(0, 20).map((p) => (
                                            <TableRow key={p.id}>
                                                <TableCell sx={{ fontSize: '0.7rem' }}>{new Date(p.timestamp).toLocaleTimeString()}</TableCell>
                                                <TableCell sx={{ fontSize: '0.7rem' }}>{p.latitude.toFixed(5)}</TableCell>
                                                <TableCell sx={{ fontSize: '0.7rem' }}>{p.longitude.toFixed(5)}</TableCell>
                                                <TableCell sx={{ fontSize: '0.7rem' }}>{p.speed?.toFixed(0) || 0}</TableCell>
                                                <TableCell sx={{ fontSize: '0.7rem' }}>{p.satellites ?? '—'}</TableCell>
                                            </TableRow>
                                        ))}
                                    </TableBody>
                                </Table>
                            </TableContainer>
                        </Box>
                    )}
                    {('estabilidad' in (data as object)) && (
                        <Box sx={{ mb: 2 }}>
                            <Typography variant="subtitle2" fontWeight="bold" color="warning.main">
                                Estabilidad ({ (data as { estabilidad: { total: number } }).estabilidad.total } eventos)
                            </Typography>
                            <TableContainer sx={{ maxHeight: 200 }}>
                                <Table size="small" stickyHeader>
                                    <TableHead>
                                        <TableRow>
                                            <TableCell sx={TH}>Hora</TableCell>
                                            <TableCell sx={TH}>Tipo</TableCell>
                                            <TableCell sx={TH}>Sev</TableCell>
                                            <TableCell sx={TH}>Vel</TableCell>
                                            <TableCell sx={TH}>Lat</TableCell>
                                            <TableCell sx={TH}>Lon</TableCell>
                                        </TableRow>
                                    </TableHead>
                                    <TableBody>
                                        {(data as { estabilidad: { events: Array<{ id: string; timestamp: string; type: string; severity: string; speed: number; lat: number | null; lon: number | null }> } }).estabilidad.events.slice(0, 20).map((e) => (
                                            <TableRow key={e.id}>
                                                <TableCell sx={{ fontSize: '0.7rem' }}>{new Date(e.timestamp).toLocaleTimeString()}</TableCell>
                                                <TableCell sx={{ fontSize: '0.7rem' }}>{e.type.slice(0, 20)}</TableCell>
                                                <TableCell sx={{ fontSize: '0.7rem' }}>{e.severity}</TableCell>
                                                <TableCell sx={{ fontSize: '0.7rem' }}>{e.speed?.toFixed(0) || '—'}</TableCell>
                                                <TableCell sx={{ fontSize: '0.7rem' }}>{e.lat?.toFixed(4) ?? '—'}</TableCell>
                                                <TableCell sx={{ fontSize: '0.7rem' }}>{e.lon?.toFixed(4) ?? '—'}</TableCell>
                                            </TableRow>
                                        ))}
                                    </TableBody>
                                </Table>
                            </TableContainer>
                        </Box>
                    )}
                    {('rotativo' in (data as object)) && (
                        <Box sx={{ mb: 2 }}>
                            <Typography variant="subtitle2" fontWeight="bold" color="secondary">
                                Rotativo ({ (data as { rotativo: { total: number } }).rotativo.total } puntos)
                            </Typography>
                            <TableContainer sx={{ maxHeight: 150 }}>
                                <Table size="small" stickyHeader>
                                    <TableHead>
                                        <TableRow>
                                            <TableCell sx={TH}>Hora</TableCell>
                                            <TableCell sx={TH}>Estado</TableCell>
                                            <TableCell sx={TH}>Key</TableCell>
                                        </TableRow>
                                    </TableHead>
                                    <TableBody>
                                        {(data as { rotativo: { points: Array<{ id: string; timestamp: string; state: string; key: number | null }> } }).rotativo.points.slice(0, 20).map((p) => (
                                            <TableRow key={p.id}>
                                                <TableCell sx={{ fontSize: '0.7rem' }}>{new Date(p.timestamp).toLocaleTimeString()}</TableCell>
                                                <TableCell sx={{ fontSize: '0.7rem' }}>{p.state}</TableCell>
                                                <TableCell sx={{ fontSize: '0.7rem' }}>{p.key ?? '—'}</TableCell>
                                            </TableRow>
                                        ))}
                                    </TableBody>
                                </Table>
                            </TableContainer>
                        </Box>
                    )}
                </Box>
            ) : (
                <Typography>Selecciona una sesión para ver sus datos</Typography>
            )}
        </DialogContent>
        <DialogActions>
            <Button onClick={onClose}>Cerrar</Button>
        </DialogActions>
    </Dialog>
);
