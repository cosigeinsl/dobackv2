/**
 * Forensic Session Validator — ADMIN-only.
 *
 * Cruza los archivos raw originales (GPS / ESTABILIDAD / ROTATIVO / CAN)
 * con lo que la BD persiste, para detectar: falsos positivos, falsos
 * negativos, artefactos del sensor, etiquetas físicamente imposibles
 * y bugs del pipeline. Solo lectura.
 */

import AssessmentIcon from '@mui/icons-material/Assessment';
import WarningIcon from '@mui/icons-material/Warning';
import ErrorOutlineIcon from '@mui/icons-material/ErrorOutline';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import FolderIcon from '@mui/icons-material/Folder';
import DownloadIcon from '@mui/icons-material/Download';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Chip from '@mui/material/Chip';
import CircularProgress from '@mui/material/CircularProgress';
import Container from '@mui/material/Container';
import Divider from '@mui/material/Divider';
import Grid from '@mui/material/Grid';
import MenuItem from '@mui/material/MenuItem';
import Paper from '@mui/material/Paper';
import Tab from '@mui/material/Tab';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import Tabs from '@mui/material/Tabs';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import React, { useState, useCallback } from 'react';
import { FORENSICS_ENDPOINTS } from '../../config/api';
import { useGlobalFilters } from '../../hooks/useGlobalFilters';
import { apiService } from '../../services/api';
import { logger } from '../../utils/logger';

type FileType = 'GPS' | 'ESTABILIDAD' | 'ROTATIVO' | 'CAN';

interface FileMeta {
    name: string;
    path: string;
    bytes: number;
    lines: number;
    mtime: string;
}

interface PerTypeFiles {
    exists: boolean;
    files: FileMeta[];
    totalBytes: number;
    totalLines: number;
}

interface ListResponse {
    success: boolean;
    vehicle: { id: string; identifier: string; name: string };
    orgFolder: string;
    date: string;
    files: Record<FileType, PerTypeFiles>;
}

interface Stats {
    count: number;
    min: number | null;
    max: number | null;
    avg: number | null;
    median: number | null;
}

interface SuspectPoint {
    timestamp: string;
    si: number;
    sif: number | null;
    severity: string;
    ax: number; ay: number; az: number;
    gx: number; gy: number; gz: number;
    roll: number; pitch: number;
}

interface BDEvent {
    id: string;
    timestamp: string;
    type: string;
    severity: string | null;
    si: number | null;
    sif: number | null;
    lat: number | null;
    lon: number | null;
    speed: number | null;
    sessionId: string;
}

interface Inconsistency {
    id: string;
    title: string;
    explanation: string;
    reference: string;
    triggeringTypes: string[][];
    affectedCount: number;
    affectedSample: string[];
}

interface AnalyzeResponse {
    success: boolean;
    vehicle: { id: string; identifier: string; name: string };
    date: string;
    raw: {
        stability: Record<string, unknown>;
        gps: Record<string, unknown>;
        rotativo: Record<string, unknown>;
    };
    processed: {
        sessions: Array<{ id: string; startTime: string; endTime: string | null; durationSec: number | null }>;
        events: BDEvent[];
        eventsTotal: number;
    };
    suspectPoints: SuspectPoint[];
    diff: {
        rawSuspectPointsCount: number;
        bdEventsCount: number;
        orphansRawNotInBD: { count: number; sample: SuspectPoint[] };
        floatingBDNotInRaw: { count: number; sample: Array<Record<string, unknown>> };
        windowSec: number;
    };
    logicalInconsistencies: Inconsistency[];
}

interface RawReadResponse {
    success: boolean;
    type: FileType;
    totalLines: number;
    returnedLines: number;
    offset: number;
    limit: number;
    lines: Array<{ absoluteIndex: number; source: string; text: string }>;
}

const bytesToHuman = (n: number): string => {
    if (n < 1024) return `${n} B`;
    if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
    return `${(n / 1024 / 1024).toFixed(2)} MB`;
};

const severityColor = (sev: string | null | undefined): 'error' | 'warning' | 'info' | 'default' => {
    switch ((sev ?? '').toUpperCase()) {
        case 'GRAVE': case 'CRITICAL': case 'CRITICA': return 'error';
        case 'MODERADA': case 'WARNING': return 'warning';
        case 'LEVE': case 'INFO': return 'info';
        default: return 'default';
    }
};

const ForensicValidator: React.FC = () => {
    const { vehicles } = useGlobalFilters();

    const [vehicleId, setVehicleId] = useState<string>('');
    const [date, setDate] = useState<string>(new Date().toISOString().split('T')[0]);
    const [loading, setLoading] = useState(false);
    const [listData, setListData] = useState<ListResponse | null>(null);
    const [analyzeData, setAnalyzeData] = useState<AnalyzeResponse | null>(null);
    const [error, setError] = useState<string | null>(null);

    const [rawTab, setRawTab] = useState<FileType>('ESTABILIDAD');
    const [rawData, setRawData] = useState<RawReadResponse | null>(null);
    const [rawOffset, setRawOffset] = useState<number>(0);
    const rawLimit = 300;
    const [rawLoading, setRawLoading] = useState(false);

    const runAnalysis = useCallback(async () => {
        if (!vehicleId || !date) {
            setError('Seleccioná vehículo y fecha');
            return;
        }
        setLoading(true);
        setError(null);
        setListData(null);
        setAnalyzeData(null);
        setRawData(null);
        setRawOffset(0);
        try {
            const [listRes, analyzeRes] = await Promise.all([
                apiService.get(`${FORENSICS_ENDPOINTS.LIST}?vehicleId=${vehicleId}&date=${date}`),
                apiService.get(`${FORENSICS_ENDPOINTS.ANALYZE}?vehicleId=${vehicleId}&date=${date}&topSuspects=50`),
            ]);
            setListData(listRes as ListResponse);
            setAnalyzeData(analyzeRes as AnalyzeResponse);
        } catch (err) {
            const msg = err instanceof Error ? err.message : 'Error analizando';
            setError(msg);
            logger.error('[ForensicValidator] analyze failed', { error: msg });
        } finally {
            setLoading(false);
        }
    }, [vehicleId, date]);

    const loadRawPage = useCallback(async (type: FileType, offset: number) => {
        if (!vehicleId || !date) return;
        setRawLoading(true);
        try {
            const res = await apiService.get(
                `${FORENSICS_ENDPOINTS.READ}?vehicleId=${vehicleId}&date=${date}&type=${type}&offset=${offset}&limit=${rawLimit}`
            );
            setRawData(res as RawReadResponse);
        } catch (err) {
            logger.error('[ForensicValidator] read raw failed', { error: String(err) });
        } finally {
            setRawLoading(false);
        }
    }, [vehicleId, date]);

    const onRawTabChange = (_: unknown, v: FileType) => {
        setRawTab(v);
        setRawOffset(0);
        loadRawPage(v, 0);
    };

    const downloadReport = () => {
        if (!analyzeData) return;
        const blob = new Blob([JSON.stringify(analyzeData, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `forensic_${analyzeData.vehicle.identifier}_${analyzeData.date}.json`;
        a.click();
        URL.revokeObjectURL(url);
    };

    const stabSummary = analyzeData?.raw.stability as {
        exists?: boolean;
        totalSamples?: number;
        validSamples?: number;
        timeRange?: { start: string; end: string };
        si?: Stats;
        sif?: Stats;
        countsBySeverity?: { GRAVE: number; MODERADA: number; LEVE: number; sifCritical: number };
        problemas?: Array<{ tipo: string; linea: number; descripcion: string }>;
        problemasTotal?: number;
    } | null;
    const gpsSummary = analyzeData?.raw.gps as {
        exists?: boolean;
        totalPoints?: number;
        validPoints?: number;
        coveragePct?: number;
        timeRange?: { start: string; end: string };
        speed?: Stats;
        problemasTotal?: number;
    } | null;
    const rotSummary = analyzeData?.raw.rotativo as {
        exists?: boolean;
        totalSamples?: number;
        validSamples?: number;
        activations?: number;
        problemasTotal?: number;
    } | null;

    return (
        <Container maxWidth="xl" sx={{ py: 3 }}>
            <Box sx={{ mb: 3 }}>
                <Typography variant="h4" gutterBottom>
                    <AssessmentIcon sx={{ mr: 1, verticalAlign: 'middle' }} />
                    Validador Forense de Sesiones
                </Typography>
                <Typography variant="body2" color="text.secondary">
                    Cruza archivos raw originales en el servidor contra lo que la app muestra.
                    Detecta falsos positivos, falsos negativos, artefactos del sensor y etiquetas físicamente imposibles.
                    Solo lectura. Solo ADMIN.
                </Typography>
            </Box>

            {/* Selector */}
            <Paper sx={{ p: 2, mb: 3 }}>
                <Grid container spacing={2} alignItems="center">
                    <Grid size={{ xs: 12, md: 5 }}>
                        <TextField
                            select fullWidth size="small" label="Vehículo"
                            value={vehicleId} onChange={(e) => setVehicleId(e.target.value)}
                        >
                            <MenuItem value=""><em>— seleccionar —</em></MenuItem>
                            {vehicles.map(v => (
                                <MenuItem key={v.id} value={v.id}>
                                    {v.name} {v.identifier ? `(${v.identifier})` : ''}
                                </MenuItem>
                            ))}
                        </TextField>
                    </Grid>
                    <Grid size={{ xs: 12, md: 4 }}>
                        <TextField
                            type="date" fullWidth size="small" label="Fecha"
                            InputLabelProps={{ shrink: true }}
                            value={date} onChange={(e) => setDate(e.target.value)}
                        />
                    </Grid>
                    <Grid size={{ xs: 12, md: 3 }}>
                        <Button fullWidth variant="contained" onClick={runAnalysis} disabled={loading || !vehicleId}>
                            {loading ? <CircularProgress size={20} /> : 'Analizar'}
                        </Button>
                    </Grid>
                </Grid>
            </Paper>

            {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

            {analyzeData && (
                <>
                    {/* Summary bar */}
                    <Paper sx={{ p: 2, mb: 2 }}>
                        <Grid container spacing={2} alignItems="center">
                            <Grid size={{ xs: 12, md: 8 }}>
                                <Typography variant="subtitle1">
                                    <FolderIcon sx={{ verticalAlign: 'middle', mr: 1 }} />
                                    {analyzeData.vehicle.name} <small>({analyzeData.vehicle.identifier})</small> — {analyzeData.date}
                                </Typography>
                                <Typography variant="caption" color="text.secondary">
                                    Organización en disco: {listData?.orgFolder ?? '—'}
                                </Typography>
                            </Grid>
                            <Grid size={{ xs: 12, md: 4 }} sx={{ textAlign: 'right' }}>
                                <Button startIcon={<DownloadIcon />} onClick={downloadReport} size="small" variant="outlined">
                                    Descargar JSON
                                </Button>
                            </Grid>
                        </Grid>
                    </Paper>

                    {/* Files + stats cards */}
                    <Grid container spacing={2} sx={{ mb: 2 }}>
                        {listData && (['GPS', 'ESTABILIDAD', 'ROTATIVO', 'CAN'] as FileType[]).map(t => {
                            const f = listData.files[t];
                            return (
                                <Grid size={{ xs: 12, sm: 6, md: 3 }} key={t}>
                                    <Card variant="outlined">
                                        <CardContent>
                                            <Typography variant="overline">{t}</Typography>
                                            {f.exists ? (
                                                <>
                                                    <Typography variant="h5">{f.totalLines.toLocaleString()}</Typography>
                                                    <Typography variant="caption" color="text.secondary">líneas · {bytesToHuman(f.totalBytes)}</Typography>
                                                    <Box sx={{ mt: 1 }}>
                                                        {f.files.map(fi => (
                                                            <Typography key={fi.name} variant="caption" display="block" sx={{ fontFamily: 'monospace' }}>
                                                                {fi.name}
                                                            </Typography>
                                                        ))}
                                                    </Box>
                                                </>
                                            ) : (
                                                <Typography color="text.secondary">— sin archivo —</Typography>
                                            )}
                                        </CardContent>
                                    </Card>
                                </Grid>
                            );
                        })}
                    </Grid>

                    {/* Counts by severity (raw) + BD sessions/events */}
                    <Grid container spacing={2} sx={{ mb: 2 }}>
                        <Grid size={{ xs: 12, md: 7 }}>
                            <Card variant="outlined">
                                <CardContent>
                                    <Typography variant="h6" gutterBottom>Resumen ESTABILIDAD (raw)</Typography>
                                    {stabSummary?.exists ? (
                                        <>
                                            <Typography variant="body2">
                                                <b>{stabSummary.totalSamples?.toLocaleString()}</b> muestras totales · <b>{stabSummary.validSamples?.toLocaleString()}</b> válidas
                                            </Typography>
                                            <Typography variant="caption" color="text.secondary">
                                                Rango: {stabSummary.timeRange?.start} → {stabSummary.timeRange?.end}
                                                {stabSummary.timeRange && new Date(stabSummary.timeRange.end) < new Date(stabSummary.timeRange.start) && (
                                                    <Chip label="BUG: end < start (cruce medianoche?)" color="error" size="small" sx={{ ml: 1 }} />
                                                )}
                                            </Typography>
                                            <Divider sx={{ my: 1 }} />
                                            <Grid container spacing={1}>
                                                <Grid size={6}><Typography variant="caption">SI min / med / max</Typography><Typography>{stabSummary.si?.min} / {stabSummary.si?.median} / {stabSummary.si?.max}</Typography></Grid>
                                                <Grid size={6}><Typography variant="caption">SIF min / med / max</Typography><Typography>{stabSummary.sif?.min ?? '—'} / {stabSummary.sif?.median ?? '—'} / {stabSummary.sif?.max ?? '—'}</Typography></Grid>
                                            </Grid>
                                            <Divider sx={{ my: 1 }} />
                                            <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
                                                <Chip label={`GRAVE: ${stabSummary.countsBySeverity?.GRAVE ?? 0}`} color="error" size="small" />
                                                <Chip label={`MODERADA: ${stabSummary.countsBySeverity?.MODERADA ?? 0}`} color="warning" size="small" />
                                                <Chip label={`LEVE: ${stabSummary.countsBySeverity?.LEVE ?? 0}`} color="info" size="small" />
                                                <Chip label={`SIF<0.17: ${(stabSummary.countsBySeverity?.sifCritical ?? 0).toLocaleString()}`} color="secondary" size="small" />
                                            </Box>
                                            {(stabSummary.problemasTotal ?? 0) > 0 && (
                                                <Alert severity="warning" sx={{ mt: 1 }}>
                                                    Parser detectó <b>{stabSummary.problemasTotal}</b> problemas. Ejemplos:
                                                    {stabSummary.problemas?.slice(0, 3).map((p, i) => (
                                                        <div key={i}><small>• {p.tipo}: {p.descripcion}</small></div>
                                                    ))}
                                                </Alert>
                                            )}
                                        </>
                                    ) : <Typography color="text.secondary">Sin archivo ESTABILIDAD en disco</Typography>}
                                </CardContent>
                            </Card>
                        </Grid>
                        <Grid size={{ xs: 12, md: 5 }}>
                            <Card variant="outlined">
                                <CardContent>
                                    <Typography variant="h6" gutterBottom>BD del mismo día</Typography>
                                    <Typography><b>{analyzeData.processed.sessions.length}</b> sesiones · <b>{analyzeData.processed.eventsTotal}</b> eventos</Typography>
                                    {analyzeData.processed.sessions.length === 0 && (stabSummary?.totalSamples ?? 0) > 0 && (
                                        <Alert severity="error" sx={{ mt: 1 }}>
                                            <b>Pipeline no procesó este día.</b> Hay raw en disco pero 0 sesiones en BD.
                                        </Alert>
                                    )}
                                    <Divider sx={{ my: 1 }} />
                                    <Typography variant="subtitle2">GPS</Typography>
                                    {gpsSummary?.exists ? (
                                        <>
                                            <Typography variant="caption">
                                                {gpsSummary.totalPoints?.toLocaleString()} puntos · {gpsSummary.validPoints?.toLocaleString()} válidos · cobertura <b>{gpsSummary.coveragePct?.toFixed(1)}%</b>
                                            </Typography><br/>
                                            <Typography variant="caption">Speed max: {gpsSummary.speed?.max} km/h · median: {gpsSummary.speed?.median} km/h</Typography>
                                            {(gpsSummary.coveragePct ?? 100) < 60 && (
                                                <Alert severity="warning" sx={{ mt: 1 }}>Cobertura GPS baja (&lt;60%).</Alert>
                                            )}
                                        </>
                                    ) : <Typography color="text.secondary">—</Typography>}
                                    <Divider sx={{ my: 1 }} />
                                    <Typography variant="subtitle2">ROTATIVO</Typography>
                                    {rotSummary?.exists ? (
                                        <Typography variant="caption">
                                            {rotSummary.totalSamples?.toLocaleString()} muestras · <b>{rotSummary.activations}</b> activaciones
                                        </Typography>
                                    ) : <Typography color="text.secondary">—</Typography>}
                                </CardContent>
                            </Card>
                        </Grid>
                    </Grid>

                    {/* Diff */}
                    <Paper sx={{ p: 2, mb: 2 }}>
                        <Typography variant="h6" gutterBottom>
                            <WarningIcon sx={{ verticalAlign: 'middle', mr: 1 }} />
                            Diff raw vs BD (ventana ±{analyzeData.diff.windowSec}s)
                        </Typography>
                        <Grid container spacing={2}>
                            <Grid size={{ xs: 12, md: 4 }}>
                                <Card variant="outlined"><CardContent>
                                    <Typography variant="overline">Puntos raw sospechosos</Typography>
                                    <Typography variant="h4">{analyzeData.diff.rawSuspectPointsCount}</Typography>
                                    <Typography variant="caption" color="text.secondary">SI &lt; 0.50 (top mostrados)</Typography>
                                </CardContent></Card>
                            </Grid>
                            <Grid size={{ xs: 12, md: 4 }}>
                                <Card variant="outlined" sx={{ bgcolor: analyzeData.diff.orphansRawNotInBD.count > 0 ? 'error.lighter' : undefined }}>
                                    <CardContent>
                                        <Typography variant="overline">Orphans (raw sin evento BD)</Typography>
                                        <Typography variant="h4">{analyzeData.diff.orphansRawNotInBD.count}</Typography>
                                        <Typography variant="caption" color="text.secondary">Falso negativo potencial</Typography>
                                    </CardContent>
                                </Card>
                            </Grid>
                            <Grid size={{ xs: 12, md: 4 }}>
                                <Card variant="outlined" sx={{ bgcolor: analyzeData.diff.floatingBDNotInRaw.count > 0 ? 'warning.lighter' : undefined }}>
                                    <CardContent>
                                        <Typography variant="overline">Floating (BD fuera de raw)</Typography>
                                        <Typography variant="h4">{analyzeData.diff.floatingBDNotInRaw.count}</Typography>
                                        <Typography variant="caption" color="text.secondary">Falso positivo potencial</Typography>
                                    </CardContent>
                                </Card>
                            </Grid>
                        </Grid>
                    </Paper>

                    {/* Logical inconsistencies */}
                    <Paper sx={{ p: 2, mb: 2 }}>
                        <Typography variant="h6" gutterBottom>
                            <ErrorOutlineIcon sx={{ verticalAlign: 'middle', mr: 1 }} />
                            Inconsistencias lógicas de taxonomía
                        </Typography>
                        {analyzeData.logicalInconsistencies.map(inc => {
                            const hit = inc.affectedCount > 0;
                            return (
                                <Alert key={inc.id} severity={hit ? 'error' : 'success'} icon={hit ? <ErrorOutlineIcon /> : <CheckCircleIcon />} sx={{ mb: 1 }}>
                                    <Typography variant="subtitle2">
                                        {inc.id} — {inc.title}
                                        {hit && <Chip label={`${inc.affectedCount} afectados`} color="error" size="small" sx={{ ml: 1 }} />}
                                    </Typography>
                                    <Typography variant="body2">{inc.explanation}</Typography>
                                    <Typography variant="caption" color="text.secondary" sx={{ fontFamily: 'monospace' }}>{inc.reference}</Typography>
                                </Alert>
                            );
                        })}
                    </Paper>

                    {/* Suspect points + BD events side by side */}
                    <Grid container spacing={2} sx={{ mb: 2 }}>
                        <Grid size={{ xs: 12, md: 6 }}>
                            <Paper sx={{ p: 2 }}>
                                <Typography variant="h6" gutterBottom>Top puntos sospechosos (raw)</Typography>
                                <TableContainer sx={{ maxHeight: 400 }}>
                                    <Table size="small" stickyHeader>
                                        <TableHead>
                                            <TableRow>
                                                <TableCell>timestamp</TableCell>
                                                <TableCell align="right">SI</TableCell>
                                                <TableCell align="right">SIF</TableCell>
                                                <TableCell>sev</TableCell>
                                                <TableCell align="right">roll°</TableCell>
                                                <TableCell align="right">pitch°</TableCell>
                                                <TableCell align="right">ay</TableCell>
                                            </TableRow>
                                        </TableHead>
                                        <TableBody>
                                            {analyzeData.suspectPoints.map((sp, i) => (
                                                <TableRow key={i}>
                                                    <TableCell sx={{ fontFamily: 'monospace', fontSize: 11 }}>{sp.timestamp.substring(11, 23)}</TableCell>
                                                    <TableCell align="right">{sp.si}</TableCell>
                                                    <TableCell align="right">{sp.sif ?? '—'}</TableCell>
                                                    <TableCell><Chip label={sp.severity} size="small" color={severityColor(sp.severity)} /></TableCell>
                                                    <TableCell align="right">{sp.roll}</TableCell>
                                                    <TableCell align="right">{sp.pitch}</TableCell>
                                                    <TableCell align="right">{sp.ay}</TableCell>
                                                </TableRow>
                                            ))}
                                            {analyzeData.suspectPoints.length === 0 && (
                                                <TableRow><TableCell colSpan={7}>Sin puntos sospechosos</TableCell></TableRow>
                                            )}
                                        </TableBody>
                                    </Table>
                                </TableContainer>
                            </Paper>
                        </Grid>
                        <Grid size={{ xs: 12, md: 6 }}>
                            <Paper sx={{ p: 2 }}>
                                <Typography variant="h6" gutterBottom>Eventos BD</Typography>
                                <TableContainer sx={{ maxHeight: 400 }}>
                                    <Table size="small" stickyHeader>
                                        <TableHead>
                                            <TableRow>
                                                <TableCell>timestamp</TableCell>
                                                <TableCell>type</TableCell>
                                                <TableCell>sev</TableCell>
                                                <TableCell align="right">SI</TableCell>
                                                <TableCell align="right">SIF</TableCell>
                                            </TableRow>
                                        </TableHead>
                                        <TableBody>
                                            {analyzeData.processed.events.map(e => (
                                                <TableRow key={e.id}>
                                                    <TableCell sx={{ fontFamily: 'monospace', fontSize: 11 }}>{e.timestamp.substring(11, 19)}</TableCell>
                                                    <TableCell sx={{ fontSize: 11 }}>{e.type}</TableCell>
                                                    <TableCell><Chip label={e.severity ?? '—'} size="small" color={severityColor(e.severity)} /></TableCell>
                                                    <TableCell align="right">{e.si ?? '—'}</TableCell>
                                                    <TableCell align="right">{e.sif ?? '—'}</TableCell>
                                                </TableRow>
                                            ))}
                                            {analyzeData.processed.events.length === 0 && (
                                                <TableRow><TableCell colSpan={5}>Sin eventos BD</TableCell></TableRow>
                                            )}
                                        </TableBody>
                                    </Table>
                                </TableContainer>
                            </Paper>
                        </Grid>
                    </Grid>

                    {/* Raw viewer */}
                    <Paper sx={{ p: 2, mb: 2 }}>
                        <Typography variant="h6" gutterBottom>Raw viewer</Typography>
                        <Tabs value={rawTab} onChange={onRawTabChange}>
                            <Tab label="ESTABILIDAD" value="ESTABILIDAD" />
                            <Tab label="GPS" value="GPS" />
                            <Tab label="ROTATIVO" value="ROTATIVO" />
                            <Tab label="CAN" value="CAN" />
                        </Tabs>
                        <Box sx={{ mt: 2 }}>
                            <Box sx={{ display: 'flex', gap: 1, alignItems: 'center', mb: 1 }}>
                                <Button size="small" onClick={() => { const o = Math.max(0, rawOffset - rawLimit); setRawOffset(o); loadRawPage(rawTab, o); }} disabled={rawOffset === 0}>« Prev</Button>
                                <Button size="small" onClick={() => { const o = rawOffset + rawLimit; setRawOffset(o); loadRawPage(rawTab, o); }} disabled={!rawData || rawOffset + rawLimit >= rawData.totalLines}>Next »</Button>
                                <Typography variant="caption" sx={{ ml: 2 }}>
                                    {rawData ? `Líneas ${rawOffset + 1}–${rawOffset + (rawData.returnedLines ?? 0)} de ${rawData.totalLines?.toLocaleString()}` : ''}
                                </Typography>
                                {rawLoading && <CircularProgress size={16} sx={{ ml: 1 }} />}
                            </Box>
                            <Paper variant="outlined" sx={{ maxHeight: 500, overflow: 'auto', p: 1, bgcolor: '#0b0b0b', color: '#d4d4d4', fontFamily: 'monospace', fontSize: 11 }}>
                                {!rawData && !rawLoading && (
                                    <Box sx={{ textAlign: 'center', p: 2 }}>
                                        <Button size="small" variant="contained" onClick={() => loadRawPage(rawTab, 0)}>Cargar líneas</Button>
                                    </Box>
                                )}
                                {rawData?.lines.map((l) => (
                                    <div key={l.absoluteIndex}>
                                        <span style={{ color: '#666', marginRight: 8 }}>{String(l.absoluteIndex + 1).padStart(6)}</span>
                                        {l.text}
                                    </div>
                                ))}
                            </Paper>
                        </Box>
                    </Paper>
                </>
            )}
        </Container>
    );
};

export default ForensicValidator;
