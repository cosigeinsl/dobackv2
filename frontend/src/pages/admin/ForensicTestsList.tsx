/**
 * Forensic Tests List — historial de pruebas TP-DBHM persistidas en BD.
 *
 * Lista de pruebas por org con filtros básicos. Click → abre el checklist
 * en la tab manual pre-cargado con los datos del test.
 */

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import CircularProgress from '@mui/material/CircularProgress';
import Paper from '@mui/material/Paper';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import IconButton from '@mui/material/IconButton';
import Tooltip from '@mui/material/Tooltip';
import Chip from '@mui/material/Chip';
import DeleteIcon from '@mui/icons-material/Delete';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import RefreshIcon from '@mui/icons-material/Refresh';
import { apiService } from '../../services/api';
import { FORENSICS_ENDPOINTS } from '../../config/api';
import { logger } from '../../utils/logger';

interface ForensicTestRow {
    id: string;
    deviceIdentifier: string;
    testDate: string;
    vehicleId: string | null;
    tripId: string | null;
    tcCase: string | null;
    plate: string | null;
    engineer: string | null;
    driver: string | null;
    verdict: 'PASS' | 'FAIL' | 'PARCIAL' | null;
    sessionCount: number;
    createdAt: string;
    updatedAt: string;
}

const ForensicTestsList: React.FC = () => {
    const [, setSearchParams] = useSearchParams();
    const [tests, setTests] = useState<ForensicTestRow[] | null>(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [deviceFilter, setDeviceFilter] = useState('');
    const [dateFrom, setDateFrom] = useState('');
    const [dateTo, setDateTo] = useState('');

    const load = useCallback(async () => {
        setLoading(true);
        setError(null);
        try {
            const params = new URLSearchParams();
            if (deviceFilter) params.set('deviceIdentifier', deviceFilter);
            if (dateFrom) params.set('dateFrom', dateFrom);
            if (dateTo) params.set('dateTo', dateTo);
            const url = `${FORENSICS_ENDPOINTS.MANUAL_TESTS}${params.toString() ? `?${params.toString()}` : ''}`;
            const res = await apiService.get(url);
            const payload = res as unknown as { success: boolean; tests: ForensicTestRow[] };
            if (!payload || !payload.success) {
                setError('Respuesta inválida del servidor');
                return;
            }
            setTests(payload.tests);
        } catch (err) {
            const msg = err instanceof Error ? err.message : 'Error cargando pruebas';
            setError(msg);
            logger.error('[ForensicTestsList] load failed', { error: msg });
        } finally {
            setLoading(false);
        }
    }, [deviceFilter, dateFrom, dateTo]);

    useEffect(() => { load(); }, [load]);

    const openTest = (id: string) => {
        const next = new URLSearchParams();
        next.set('tab', 'manual');
        next.set('testId', id);
        setSearchParams(next, { replace: false });
    };

    const deleteTest = async (id: string) => {
        if (!window.confirm('¿Eliminar esta prueba? Se borran los archivos raw del disco y no se puede deshacer.')) return;
        try {
            await apiService.delete(FORENSICS_ENDPOINTS.MANUAL_TEST_BY_ID(id));
            await load();
        } catch (err) {
            const msg = err instanceof Error ? err.message : 'Error al eliminar';
            setError(msg);
        }
    };

    const summary = useMemo(() => {
        if (!tests) return null;
        const total = tests.length;
        const pass = tests.filter(t => t.verdict === 'PASS').length;
        const fail = tests.filter(t => t.verdict === 'FAIL').length;
        const partial = tests.filter(t => t.verdict === 'PARCIAL').length;
        const pending = total - pass - fail - partial;
        return { total, pass, fail, partial, pending };
    }, [tests]);

    return (
        <Box sx={{ p: 3 }}>
            <Typography variant="h5" gutterBottom>Historial de pruebas TP-DBHM-2026-001</Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                Pruebas forenses guardadas en BD. Click en una fila para abrir el checklist con los datos precargados.
            </Typography>

            <Paper sx={{ p: 2, mb: 2, display: 'flex', gap: 2, alignItems: 'center', flexWrap: 'wrap' }}>
                <TextField label="Device" size="small" value={deviceFilter} onChange={e => setDeviceFilter(e.target.value)} placeholder="DOBACK000" sx={{ width: 160 }} />
                <TextField label="Desde" size="small" type="date" InputLabelProps={{ shrink: true }} value={dateFrom} onChange={e => setDateFrom(e.target.value)} sx={{ width: 160 }} />
                <TextField label="Hasta" size="small" type="date" InputLabelProps={{ shrink: true }} value={dateTo} onChange={e => setDateTo(e.target.value)} sx={{ width: 160 }} />
                <Button onClick={load} startIcon={<RefreshIcon />} variant="outlined" size="small">Refrescar</Button>
                {summary && (
                    <Box sx={{ ml: 'auto', display: 'flex', gap: 1 }}>
                        <Chip size="small" label={`Total ${summary.total}`} />
                        <Chip size="small" color="success" label={`PASS ${summary.pass}`} />
                        <Chip size="small" color="error" label={`FAIL ${summary.fail}`} />
                        <Chip size="small" color="warning" label={`Parcial ${summary.partial}`} />
                        <Chip size="small" label={`Sin veredicto ${summary.pending}`} />
                    </Box>
                )}
            </Paper>

            {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

            {loading ? (
                <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}><CircularProgress /></Box>
            ) : tests && tests.length === 0 ? (
                <Alert severity="info">No hay pruebas guardadas. Subí archivos desde la tab "Subida manual" y usá el botón <b>Guardar como prueba</b>.</Alert>
            ) : tests && (
                <TableContainer component={Paper}>
                    <Table size="small">
                        <TableHead>
                            <TableRow>
                                <TableCell><b>Fecha</b></TableCell>
                                <TableCell><b>Device</b></TableCell>
                                <TableCell><b>Matrícula</b></TableCell>
                                <TableCell><b>TRIP / TC</b></TableCell>
                                <TableCell><b>Ingeniero</b></TableCell>
                                <TableCell align="center"><b>Sesiones</b></TableCell>
                                <TableCell align="center"><b>Veredicto</b></TableCell>
                                <TableCell align="right"><b>Acciones</b></TableCell>
                            </TableRow>
                        </TableHead>
                        <TableBody>
                            {tests.map(t => (
                                <TableRow key={t.id} hover sx={{ cursor: 'pointer' }} onClick={() => openTest(t.id)}>
                                    <TableCell>{new Date(t.testDate).toLocaleString()}</TableCell>
                                    <TableCell>{t.deviceIdentifier}</TableCell>
                                    <TableCell>{t.plate ?? '—'}</TableCell>
                                    <TableCell>{t.tripId ?? '—'}{t.tcCase ? ` / ${t.tcCase}` : ''}</TableCell>
                                    <TableCell>{t.engineer ?? '—'}</TableCell>
                                    <TableCell align="center">{t.sessionCount}</TableCell>
                                    <TableCell align="center">
                                        {t.verdict === 'PASS' && <Chip size="small" color="success" label="PASS" />}
                                        {t.verdict === 'FAIL' && <Chip size="small" color="error" label="FAIL" />}
                                        {t.verdict === 'PARCIAL' && <Chip size="small" color="warning" label="PARCIAL" />}
                                        {!t.verdict && <Chip size="small" variant="outlined" label="sin veredicto" />}
                                    </TableCell>
                                    <TableCell align="right">
                                        <Tooltip title="Abrir checklist">
                                            <IconButton size="small" onClick={e => { e.stopPropagation(); openTest(t.id); }}>
                                                <OpenInNewIcon fontSize="small" />
                                            </IconButton>
                                        </Tooltip>
                                        <Tooltip title="Eliminar prueba">
                                            <IconButton size="small" color="error" onClick={e => { e.stopPropagation(); deleteTest(t.id); }}>
                                                <DeleteIcon fontSize="small" />
                                            </IconButton>
                                        </Tooltip>
                                    </TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                </TableContainer>
            )}
        </Box>
    );
};

export default ForensicTestsList;
