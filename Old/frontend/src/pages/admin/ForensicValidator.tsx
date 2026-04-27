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
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import Accordion from '@mui/material/Accordion';
import AccordionSummary from '@mui/material/AccordionSummary';
import AccordionDetails from '@mui/material/AccordionDetails';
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
import React, { useState, useCallback, useMemo, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ScatterChart, Scatter, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, ZAxis } from 'recharts';
import { FORENSICS_ENDPOINTS, STABILITY_ENDPOINTS } from '../../config/api';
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

interface Episode {
    startTime: string;
    endTime: string;
    durationMs: number;
    sampleCount: number;
    peak: {
        timestamp: string;
        si: number;
        sif: number | null;
        severity: string;
        ax: number; ay: number;
        gx: number; gy: number; gz: number;
        roll: number; pitch: number;
    };
    tipos: string[];
    isLikelySensorArtifact: boolean;
}

interface ImpossibleSpeed {
    timestamp: string;
    speed: number;
    lat: number;
    lon: number;
}

interface HealthScore {
    score: number;
    grade: 'A' | 'B' | 'C' | 'D' | 'F';
    reasons: string[];
}

interface RawHeader {
    lineNumber: number;
    raw: string;
    datetime: string | null;
    device: string | null;
    sessionNum: number | null;
}

interface HeadersResponse {
    success: boolean;
    vehicle: { id: string; identifier: string; name: string };
    date: string;
    headers: Record<FileType, {
        files: Array<{ name: string; headers: RawHeader[] }>;
        totalHeaders: number;
    }>;
}

interface SessionAnalysis {
    sessionNum: number;
    perType: Record<string, {
        headerISO: string | null;
        firstDataISO: string | null;
        lastDataISO: string | null;
        headerToFirstDataSec: number | null;
        samples: number;
    }>;
    headerDriftSec: number | null;
    endDriftSec: number | null;
    rotativeOps: Array<{ startISO: string; endISO: string; durationSec: number; samples: number }>;
    rotativeActiveSec: number;
    gpsOutagesDuringRot: Array<{ startISO: string; endISO: string; durationSec: number }>;
    observations: Array<{ severity: 'info' | 'warning' | 'error'; text: string }>;
}

interface Narrative {
    explanation?: string;
    sessionAnalysis?: SessionAnalysis[];
    ranges: {
        estabilidad: { first: string | null; last: string | null };
        gps: { first: string | null; last: string | null };
        rotativo: { first: string | null; last: string | null };
        endDriftSec: number | null;
    };
    headerConcordance: Array<{
        sessionNum: number | null;
        gps: string | null;
        estabilidad: string | null;
        rotativo: string | null;
        can: string | null;
        maxDriftSec: number | null;
    }>;
    gpsAcquisitionSec: number | null;
    operationalRuns: Array<{ startISO: string; endISO: string; durationSec: number; samples: number }>;
    operationalRunsCount: number;
    operationalRunsTotalSec: number;
    gpsOutagesDuringRot: Array<{ startISO: string; endISO: string; durationSec: number }>;
    trip: {
        totalKm: number;
        movingSec: number;
        stoppedSec: number;
        speedMaxKmh: number;
        firstMovementISO: string | null;
        timeToFirstMovementMin: number | null;
    };
    observations: Array<{ severity: 'info' | 'warning' | 'error'; title: string; detail: string }>;
    narrative: string[];
}

interface AnalyzeResponse {
    success: boolean;
    vehicle: { id: string; identifier: string; name: string };
    date: string;
    healthScore: HealthScore;
    narrative?: Narrative;
    raw: {
        stability: Record<string, unknown>;
        gps: Record<string, unknown>;
        rotativo: Record<string, unknown>;
    };
    processed: {
        sessions: Array<{ id: string; startTime: string; endTime: string | null; durationSec: number | null }>;
        events: Array<BDEvent & { typesList?: string[] }>;
        eventsTotal: number;
        emptyCompletedJobs: Array<{ file: string; completedAt: string | null }>;
    };
    suspectPoints: SuspectPoint[];
    episodios: Episode[];
    episodiosTotal: number;
    sensorArtifacts: Episode[];
    impossibleSpeeds: { count: number; sample: ImpossibleSpeed[] };
    diff: {
        rawSuspectPointsCount: number;
        bdEventsCount: number;
        episodiosCount?: number;
        episodiosNoArtefacto?: number;
        episodiosBySeverity?: { GRAVE: number; MODERADA: number; LEVE: number };
        orphansRawNotInBD: { count: number; sample: Array<Record<string, unknown>> };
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
    const [searchParams, setSearchParams] = useSearchParams();

    const [vehicleId, setVehicleId] = useState<string>(searchParams.get('v') ?? '');
    const [date, setDate] = useState<string>(searchParams.get('d') ?? new Date().toISOString().split('T')[0]);
    const [loading, setLoading] = useState(false);
    const [listData, setListData] = useState<ListResponse | null>(null);
    const [analyzeData, setAnalyzeData] = useState<AnalyzeResponse | null>(null);
    const [headersData, setHeadersData] = useState<HeadersResponse | null>(null);
    const [error, setError] = useState<string | null>(null);

    const [rawTab, setRawTab] = useState<FileType>('ESTABILIDAD');
    const [rawData, setRawData] = useState<RawReadResponse | null>(null);
    const [rawOffset, setRawOffset] = useState<number>(0);
    const rawLimit = 300;
    const [rawLoading, setRawLoading] = useState(false);

    interface ByTsResponse {
        type: FileType;
        timestamp: string;
        windowSec: number;
        sources: string[];
        lines: Array<{ absoluteIndex: number; source: string; text: string; parsedTimestamp: string | null }>;
    }
    const [byTsData, setByTsData] = useState<ByTsResponse | null>(null);
    const [byTsLoading, setByTsLoading] = useState(false);
    const byTsRef = React.useRef<HTMLDivElement | null>(null);

    const viewRawAt = useCallback(async (type: FileType, timestamp: string, windowSec = 5) => {
        if (!vehicleId || !date) return;
        setByTsLoading(true);
        try {
            const res = await apiService.get(
                `${FORENSICS_ENDPOINTS.RAW_BY_TIMESTAMP}?vehicleId=${vehicleId}&date=${date}&type=${type}&timestamp=${encodeURIComponent(timestamp)}&windowSec=${windowSec}`
            );
            setByTsData(res as ByTsResponse);
            setTimeout(() => byTsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
        } catch (err) {
            logger.error('[ForensicValidator] raw-by-timestamp failed', { error: String(err) });
        } finally {
            setByTsLoading(false);
        }
    }, [vehicleId, date]);

    const runAnalysis = useCallback(async () => {
        if (!vehicleId || !date) {
            setError('Seleccioná vehículo y fecha');
            return;
        }
        setLoading(true);
        setError(null);
        setListData(null);
        setAnalyzeData(null);
        setHeadersData(null);
        setRawData(null);
        setRawOffset(0);
        // Persistir selección en la URL para permalink compartible.
        setSearchParams({ v: vehicleId, d: date }, { replace: true });
        try {
            const [listRes, analyzeRes, headersRes] = await Promise.all([
                apiService.get(`${FORENSICS_ENDPOINTS.LIST}?vehicleId=${vehicleId}&date=${date}`),
                apiService.get(`${FORENSICS_ENDPOINTS.ANALYZE}?vehicleId=${vehicleId}&date=${date}&topSuspects=50`),
                apiService.get(`${FORENSICS_ENDPOINTS.HEADERS}?vehicleId=${vehicleId}&date=${date}`),
            ]);
            setListData(listRes as ListResponse);
            setAnalyzeData(analyzeRes as AnalyzeResponse);
            setHeadersData(headersRes as HeadersResponse);
        } catch (err) {
            const msg = err instanceof Error ? err.message : 'Error analizando';
            setError(msg);
            logger.error('[ForensicValidator] analyze failed', { error: msg });
        } finally {
            setLoading(false);
        }
    }, [vehicleId, date, setSearchParams]);

    // Auto-run si la URL trae v= y d= al entrar a la página.
    const autoRanRef = React.useRef(false);
    useEffect(() => {
        if (autoRanRef.current) return;
        const hasVehicle = !!searchParams.get('v');
        const hasDate = !!searchParams.get('d');
        if (hasVehicle && hasDate && vehicleId && date && vehicles.length > 0) {
            autoRanRef.current = true;
            runAnalysis();
        }
    }, [searchParams, vehicleId, date, vehicles.length, runAnalysis]);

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

    const [regenStatus, setRegenStatus] = useState<string | null>(null);
    const regenerateEvents = async () => {
        if (!analyzeData || analyzeData.processed.sessions.length === 0) return;
        if (!window.confirm(`Regenerar eventos de ${analyzeData.processed.sessions.length} sesion(es) del ${analyzeData.date}?\n\nBorrará los eventos actuales y los recalculará con el detector canónico + filtros nuevos (artefactos de sensor, direcciones opuestas).`)) return;
        setRegenStatus('Regenerando...');
        let ok = 0, failed = 0, totalNew = 0;
        for (const s of analyzeData.processed.sessions) {
            try {
                const r = await apiService.post(STABILITY_ENDPOINTS.REGENERATE_EVENTS(s.id), {}) as { success?: boolean; data?: { guardados?: number } };
                if (r?.success) { ok++; totalNew += r?.data?.guardados ?? 0; }
                else failed++;
            } catch { failed++; }
        }
        setRegenStatus(`Regeneración completada: ${ok} OK · ${failed} fallidos · ${totalNew} eventos nuevos. Recargando análisis...`);
        setTimeout(() => { setRegenStatus(null); runAnalysis(); }, 1500);
    };

    const downloadPDF = async () => {
        if (!analyzeData) return;
        const [{ default: jsPDF }, autoTableModule] = await Promise.all([
            import('jspdf'),
            import('jspdf-autotable'),
        ]);
        const autoTable = (autoTableModule as unknown as { default: (doc: unknown, options: unknown) => void }).default;
        const doc = new jsPDF();
        const V = analyzeData.vehicle;
        const H = analyzeData.healthScore;

        doc.setFontSize(18);
        doc.text('Informe Forense de Sesión', 14, 18);
        doc.setFontSize(11);
        doc.text(`Vehículo: ${V.name} (${V.identifier})`, 14, 28);
        doc.text(`Fecha: ${analyzeData.date}`, 14, 34);
        doc.text(`Health score: ${H.score}/100 · Grade ${H.grade}`, 14, 40);

        doc.setFontSize(13);
        doc.text('Síntomas detectados', 14, 52);
        doc.setFontSize(10);
        let y = 58;
        if (H.reasons.length === 0) {
            doc.text('Sin síntomas: ningún hallazgo forense.', 14, y); y += 6;
        } else {
            for (const r of H.reasons) {
                doc.text(`• ${r}`, 14, y); y += 6;
            }
        }

        const stab = analyzeData.raw.stability as { totalSamples?: number; validSamples?: number; si?: { min: number | null; max: number | null; median: number | null }; timeRange?: { start: string; end: string } };
        y += 4;
        doc.setFontSize(13);
        doc.text('Resumen raw', 14, y); y += 6;
        doc.setFontSize(10);
        if (stab?.totalSamples) {
            doc.text(`ESTABILIDAD: ${stab.totalSamples.toLocaleString()} muestras · SI [${stab.si?.min} / ${stab.si?.median} / ${stab.si?.max}]`, 14, y); y += 6;
            if (stab.timeRange) { doc.text(`Rango: ${stab.timeRange.start} → ${stab.timeRange.end}`, 14, y); y += 6; }
        }
        doc.text(`Episodios: ${analyzeData.episodiosTotal} · Artefactos sensor: ${analyzeData.sensorArtifacts.length} · Vel imposibles: ${analyzeData.impossibleSpeeds.count}`, 14, y); y += 6;
        doc.text(`BD: ${analyzeData.processed.sessions.length} sesiones · ${analyzeData.processed.eventsTotal} eventos · ${analyzeData.processed.emptyCompletedJobs.length} archivos sin sesiones`, 14, y); y += 6;
        doc.text(`Diff: ${analyzeData.diff.orphansRawNotInBD.count} orphans · ${analyzeData.diff.floatingBDNotInRaw.count} floating`, 14, y); y += 6;

        const activeInc = analyzeData.logicalInconsistencies.filter(i => i.affectedCount > 0);
        if (activeInc.length > 0) {
            autoTable(doc, {
                startY: y + 4,
                head: [['Inconsistencia', 'Afectados']],
                body: activeInc.map(i => [`${i.id} — ${i.title}`, String(i.affectedCount)]),
                styles: { fontSize: 9 },
                headStyles: { fillColor: [220, 38, 38] },
            });
            y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY;
        }

        if (analyzeData.episodios.length > 0) {
            autoTable(doc, {
                startY: y + 8,
                head: [['timestamp', 'dur ms', 'n', 'SI pico', 'SIF', 'roll°', 'pitch°', 'tipos', 'flag']],
                body: analyzeData.episodios.slice(0, 30).map(ep => [
                    ep.peak.timestamp.substring(11, 19),
                    String(ep.durationMs),
                    String(ep.sampleCount),
                    String(ep.peak.si),
                    ep.peak.sif === null ? '—' : String(ep.peak.sif),
                    String(ep.peak.roll),
                    String(ep.peak.pitch),
                    ep.tipos.slice(0, 3).join(','),
                    ep.isLikelySensorArtifact ? 'sensor?' : '',
                ]),
                styles: { fontSize: 8 },
                headStyles: { fillColor: [59, 130, 246] },
            });
        }

        doc.save(`forensic_${V.identifier}_${analyzeData.date}.pdf`);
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
                <Accordion defaultExpanded sx={{ mb: 2, bgcolor: 'grey.50' }}>
                    <AccordionSummary expandIcon={<ExpandMoreIcon />}>
                        <Typography variant="subtitle2">📖 Glosario — qué significa cada término (ciérralo cuando lo hayas leído)</Typography>
                    </AccordionSummary>
                    <AccordionDetails>
                        <Grid container spacing={2}>
                            <Grid size={{ xs: 12, md: 6 }}>
                                <Typography variant="subtitle2" gutterBottom>Tipos de archivo raw del dispositivo</Typography>
                                <Box component="dl" sx={{ '& dt': { fontWeight: 'bold', fontSize: 12, mt: 1 }, '& dd': { fontSize: 12, ml: 2, mb: 0.5 } }}>
                                    <dt>GPS</dt>
                                    <dd>Posición (lat/lon), altitud, velocidad, satélites, calidad HDOP. Muestreo ~1 Hz.</dd>
                                    <dt>ESTABILIDAD</dt>
                                    <dd>Sensor IMU: aceleraciones, velocidades angulares, ángulos, índices SI y SIF. Muestreo 10 Hz (10 por segundo).</dd>
                                    <dt>ROTATIVO</dt>
                                    <dd>Estado del rotativo (luces/sirena de emergencia): 0=apagado, 1=encendido. Muestreo ~1 Hz.</dd>
                                    <dt>CAN</dt>
                                    <dd>Bus CAN del vehículo: PGN J1939 con telemetría motor, frenos, etc.</dd>
                                </Box>

                                <Typography variant="subtitle2" gutterBottom sx={{ mt: 2 }}>Índices de estabilidad</Typography>
                                <Box component="dl" sx={{ '& dt': { fontWeight: 'bold', fontSize: 12, mt: 1 }, '& dd': { fontSize: 12, ml: 2, mb: 0.5 } }}>
                                    <dt>SI (Índice de Estabilidad)</dt>
                                    <dd>Valor entre 0 y 1 que resume cuán cerca está el vehículo de volcar. <b>1 = estable, 0 = vuelco inminente</b>. Umbrales: &lt;0.20 GRAVE · &lt;0.35 MODERADA · &lt;0.50 LEVE · ≥0.50 normal.</dd>
                                    <dt>SIF (Índice de Estabilidad Frontal)</dt>
                                    <dd>Similar al SI pero específico del eje frontal (pitch / cabeceo). Umbral crítico 0.17 (discutible para camión de bomberos — ver INCONS-04).</dd>
                                </Box>
                            </Grid>
                            <Grid size={{ xs: 12, md: 6 }}>
                                <Typography variant="subtitle2" gutterBottom>Magnitudes físicas</Typography>
                                <Box component="dl" sx={{ '& dt': { fontWeight: 'bold', fontSize: 12, mt: 1 }, '& dd': { fontSize: 12, ml: 2, mb: 0.5 } }}>
                                    <dt>roll (°)</dt>
                                    <dd>Inclinación LATERAL del vehículo (balanceo izquierda-derecha). Positivo = hacia derecha.</dd>
                                    <dt>pitch (°)</dt>
                                    <dd>Inclinación FRONTAL del vehículo (cabeceo adelante-atrás). Positivo = morro hacia arriba.</dd>
                                    <dt>ax, ay, az (m/s²)</dt>
                                    <dd>Aceleraciones longitudinal (ax), lateral (ay), vertical (az). az≈9.81 en reposo.</dd>
                                    <dt>gx, gy, gz (°/s)</dt>
                                    <dd>Velocidades angulares (giros por segundo) en cada eje.</dd>
                                </Box>

                                <Typography variant="subtitle2" gutterBottom sx={{ mt: 2 }}>Conceptos del análisis</Typography>
                                <Box component="dl" sx={{ '& dt': { fontWeight: 'bold', fontSize: 12, mt: 1 }, '& dd': { fontSize: 12, ml: 2, mb: 0.5 } }}>
                                    <dt>Sesión raw (Sesión:N)</dt>
                                    <dd>Cada "periodo de uso" que el dispositivo separa dentro de un día. Marca una cabecera `TIPO;fecha;DOBACK024;Sesión:N;` al inicio.</dd>
                                    <dt>Cabecera vs primer registro</dt>
                                    <dd>La cabecera es la línea metadata; el primer registro es el primer dato real. Si hay desfase (ej. 60s) el módulo arrancó tarde.</dd>
                                    <dt>Episodio</dt>
                                    <dd>Grupo de muestras consecutivas con SI &lt; 0.50 — candidato a "evento peligroso".</dd>
                                    <dt>Artefacto de sensor</dt>
                                    <dd>Episodio &lt;1.5s con pitch+roll+gy extremos simultáneos — compatible con golpe al dispositivo o reinicio IMU, NO maniobra real.</dd>
                                    <dt>Orphan</dt>
                                    <dd>Episodio del crudo sin evento correspondiente en la BD de la aplicación — el pipeline lo perdió (posible falso negativo).</dd>
                                    <dt>Floating</dt>
                                    <dd>Evento BD fuera del rango temporal del crudo — dato espurio o fechado mal.</dd>
                                    <dt>Rotativo ON</dt>
                                    <dd>Periodo continuo con rotativo=1: una intervención / emergencia.</dd>
                                </Box>
                            </Grid>
                        </Grid>
                    </AccordionDetails>
                </Accordion>
            )}

            {analyzeData && (
                <>
                    {/* Health score + summary */}
                    <Paper sx={{ p: 2, mb: 2 }}>
                        <Grid container spacing={2} alignItems="stretch">
                            <Grid size={{ xs: 12, md: 3 }}>
                                <Box sx={{
                                    textAlign: 'center',
                                    p: 2,
                                    borderRadius: 2,
                                    bgcolor: analyzeData.healthScore.score >= 75 ? 'success.lighter'
                                        : analyzeData.healthScore.score >= 50 ? 'warning.lighter'
                                        : 'error.lighter',
                                    height: '100%',
                                }}>
                                    <Typography variant="overline" color="text.secondary">Health score</Typography>
                                    <Typography variant="h2" sx={{ fontWeight: 'bold', lineHeight: 1 }}>
                                        {analyzeData.healthScore.score}
                                    </Typography>
                                    <Chip
                                        label={`Grade ${analyzeData.healthScore.grade}`}
                                        color={analyzeData.healthScore.grade === 'A' ? 'success' : analyzeData.healthScore.grade === 'B' ? 'success' : analyzeData.healthScore.grade === 'C' ? 'warning' : 'error'}
                                        sx={{ mt: 1, fontWeight: 'bold' }}
                                    />
                                </Box>
                            </Grid>
                            <Grid size={{ xs: 12, md: 9 }}>
                                <Typography variant="h6">
                                    <FolderIcon sx={{ verticalAlign: 'middle', mr: 1 }} />
                                    {analyzeData.vehicle.name} <small>({analyzeData.vehicle.identifier})</small> — {analyzeData.date}
                                </Typography>
                                <Typography variant="caption" color="text.secondary" display="block" sx={{ mb: 1 }}>
                                    Organización en disco: {listData?.orgFolder ?? '—'}
                                </Typography>
                                {analyzeData.healthScore.reasons.length > 0 ? (
                                    <Alert severity={analyzeData.healthScore.score >= 60 ? 'warning' : 'error'} sx={{ mt: 1 }}>
                                        <Typography variant="subtitle2" sx={{ mb: 0.5 }}>Síntomas detectados</Typography>
                                        <Box component="ul" sx={{ m: 0, pl: 2 }}>
                                            {analyzeData.healthScore.reasons.map((r, i) => (
                                                <li key={i}><Typography variant="body2">{r}</Typography></li>
                                            ))}
                                        </Box>
                                    </Alert>
                                ) : (
                                    <Alert severity="success" sx={{ mt: 1 }}>
                                        Sin síntomas: el cruce raw vs BD no detectó anomalías para este día.
                                    </Alert>
                                )}
                                <Box sx={{ mt: 1, textAlign: 'right', display: 'flex', gap: 1, justifyContent: 'flex-end', flexWrap: 'wrap' }}>
                                    <Button size="small" variant="outlined" onClick={() => runAnalysis()} disabled={loading}>
                                        {loading ? <CircularProgress size={16} /> : 'Recargar'}
                                    </Button>
                                    <Button size="small" variant="outlined" color="warning" onClick={regenerateEvents} disabled={!!regenStatus || analyzeData.processed.sessions.length === 0}>
                                        Regenerar eventos ({analyzeData.processed.sessions.length})
                                    </Button>
                                    <Button size="small" variant="outlined" onClick={() => {
                                        navigator.clipboard.writeText(window.location.href).catch(() => {});
                                    }}>
                                        Copiar link
                                    </Button>
                                    <Button startIcon={<DownloadIcon />} onClick={downloadReport} size="small" variant="outlined">
                                        JSON
                                    </Button>
                                    <Button startIcon={<DownloadIcon />} onClick={downloadPDF} size="small" variant="contained">
                                        PDF
                                    </Button>
                                </Box>
                                {regenStatus && (
                                    <Alert severity="info" sx={{ mt: 1 }}>{regenStatus}</Alert>
                                )}
                            </Grid>
                        </Grid>
                    </Paper>

                    {/* Files + headers cards */}
                    <Typography variant="h6" sx={{ mt: 3, mb: 0.5 }}>Archivos raw del día</Typography>
                    <Typography variant="caption" color="text.secondary" display="block" sx={{ mb: 1 }}>
                        Los 4 archivos que subió el dispositivo al servidor. "Cabeceras raw" = cuántas sesiones marcó el dispositivo en ese
                        archivo. Si hay 4 cabeceras significa que el dispositivo consideró 4 periodos distintos en el día (p. ej. arranque mañana,
                        regreso mediodía, salida tarde, salida noche).
                    </Typography>
                    <Grid container spacing={2} sx={{ mb: 2 }}>
                        {listData && (['GPS', 'ESTABILIDAD', 'ROTATIVO', 'CAN'] as FileType[]).map(t => {
                            const f = listData.files[t];
                            const h = headersData?.headers[t];
                            return (
                                <Grid size={{ xs: 12, sm: 6, md: 3 }} key={t}>
                                    <Card variant="outlined" sx={{ height: '100%' }}>
                                        <CardContent>
                                            <Typography variant="overline">{t}</Typography>
                                            {f.exists ? (
                                                <>
                                                    <Typography variant="h5">{f.totalLines.toLocaleString()}</Typography>
                                                    <Typography variant="caption" color="text.secondary" display="block">líneas · {bytesToHuman(f.totalBytes)}</Typography>
                                                    <Typography variant="caption" color="text.secondary" display="block">
                                                        Cabeceras raw: <b>{h?.totalHeaders ?? '?'}</b>
                                                        {typeof h?.totalHeaders === 'number' && h.totalHeaders > 0 && (
                                                            <Chip label={`${h.totalHeaders} sesión(es) raw`} size="small" color="info" sx={{ ml: 0.5 }} />
                                                        )}
                                                    </Typography>
                                                    <Divider sx={{ my: 1 }} />
                                                    {f.files.map(fi => {
                                                        const fh = h?.files.find(x => x.name === fi.name);
                                                        return (
                                                            <Box key={fi.name} sx={{ mb: 1 }}>
                                                                <Typography variant="caption" display="block" sx={{ fontFamily: 'monospace', fontWeight: 'bold' }}>
                                                                    {fi.name}
                                                                </Typography>
                                                                {fh && fh.headers.length > 0 ? (
                                                                    fh.headers.map((hd, i) => (
                                                                        <Typography key={i} variant="caption" display="block" sx={{ fontFamily: 'monospace', fontSize: 10, color: 'text.secondary', pl: 1 }}>
                                                                            L{hd.lineNumber}: {hd.datetime ? hd.datetime.substring(0, 19).replace('T', ' ') : '?'} {hd.device ? `· ${hd.device}` : ''} {typeof hd.sessionNum === 'number' ? `· Sesión ${hd.sessionNum}` : ''}
                                                                        </Typography>
                                                                    ))
                                                                ) : (
                                                                    <Typography variant="caption" color="text.secondary" sx={{ pl: 1, fontSize: 10 }}>sin cabeceras detectables</Typography>
                                                                )}
                                                            </Box>
                                                        );
                                                    })}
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

                    {/* Explicación + Análisis por SESIÓN (como lo hacen los compañeros) */}
                    {analyzeData.narrative?.explanation && (
                        <Alert severity="info" sx={{ mb: 2 }}>
                            <Typography variant="subtitle2">Qué estás viendo</Typography>
                            <Typography variant="body2">{analyzeData.narrative.explanation}</Typography>
                        </Alert>
                    )}

                    {analyzeData.narrative?.sessionAnalysis && analyzeData.narrative.sessionAnalysis.length > 0 && (
                        <Paper sx={{ p: 2, mb: 2, borderLeft: '4px solid', borderLeftColor: 'success.main' }}>
                            <Typography variant="h6">Análisis por sesión</Typography>
                            <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                                El dispositivo marca cada "Sesión:N" en sus archivos. Aquí se compara, para cada sesión, cuándo empieza y
                                termina cada tipo de archivo (GPS, ESTABILIDAD, ROTATIVO, CAN), si hay desfase entre ellos, si hubo activaciones
                                del rotativo y si el GPS se perdió durante una emergencia. Desfases &gt; 1 min entre archivos de una misma
                                sesión apuntan a que un módulo del firmware siguió grabando solo tras el corte.
                            </Typography>
                            {analyzeData.narrative.sessionAnalysis.map((s) => (
                                <Accordion key={s.sessionNum} defaultExpanded>
                                    <AccordionSummary expandIcon={<ExpandMoreIcon />}>
                                        <Typography sx={{ fontWeight: 'bold' }}>
                                            Sesión {s.sessionNum}
                                        </Typography>
                                        <Box sx={{ ml: 2, display: 'flex', gap: 0.5, flexWrap: 'wrap' }}>
                                            {s.rotativeActiveSec > 0 && (
                                                <Chip label={`${Math.round(s.rotativeActiveSec / 60)} min rotativo`} size="small" color="error" />
                                            )}
                                            {s.endDriftSec !== null && s.endDriftSec > 60 && (
                                                <Chip label={`fin desviado ${Math.round(s.endDriftSec / 60)} min`} size="small" color="warning" />
                                            )}
                                            {s.observations.length > 0 && (
                                                <Chip label={`${s.observations.length} observación(es)`} size="small" />
                                            )}
                                        </Box>
                                    </AccordionSummary>
                                    <AccordionDetails>
                                        <Typography variant="subtitle2" gutterBottom>Inicio y fin de cada archivo dentro de la sesión</Typography>
                                        <Typography variant="caption" color="text.secondary" display="block" sx={{ mb: 1 }}>
                                            Cada fila = un tipo de archivo. Así ves si todos abrieron la sesión a la misma hora, si alguno arrancó tarde, y sobre todo si terminan en el mismo minuto.
                                        </Typography>
                                        <TableContainer>
                                            <Table size="small">
                                                <TableHead>
                                                    <TableRow>
                                                        <TableCell>Archivo</TableCell>
                                                        <TableCell>Cabecera<br/><small style={{ fontWeight: 'normal', color: '#666' }}>hora que el dispositivo anotó al abrir</small></TableCell>
                                                        <TableCell>Primer registro real<br/><small style={{ fontWeight: 'normal', color: '#666' }}>primer dato con valores</small></TableCell>
                                                        <TableCell>Último registro<br/><small style={{ fontWeight: 'normal', color: '#666' }}>antes de la siguiente sesión</small></TableCell>
                                                        <TableCell align="right">Retraso de arranque<br/><small style={{ fontWeight: 'normal', color: '#666' }}>cabecera → primer dato</small></TableCell>
                                                        <TableCell align="right">Nº de registros</TableCell>
                                                    </TableRow>
                                                </TableHead>
                                                <TableBody>
                                                    {(['ESTABILIDAD', 'GPS', 'ROTATIVO', 'CAN'] as const).map(t => {
                                                        const p = s.perType[t];
                                                        if (!p) return null;
                                                        return (
                                                            <TableRow key={t}>
                                                                <TableCell sx={{ fontWeight: 'bold' }}>{t}</TableCell>
                                                                <TableCell sx={{ fontFamily: 'monospace', fontSize: 11 }}>{p.headerISO ? p.headerISO.substring(11, 19) : '—'}</TableCell>
                                                                <TableCell sx={{ fontFamily: 'monospace', fontSize: 11 }}>{p.firstDataISO ? p.firstDataISO.substring(11, 19) : '—'}</TableCell>
                                                                <TableCell sx={{ fontFamily: 'monospace', fontSize: 11, fontWeight: 'bold' }}>{p.lastDataISO ? p.lastDataISO.substring(11, 19) : '—'}</TableCell>
                                                                <TableCell align="right">{p.headerToFirstDataSec !== null ? `${p.headerToFirstDataSec}s` : '—'}</TableCell>
                                                                <TableCell align="right">{p.samples.toLocaleString()}</TableCell>
                                                            </TableRow>
                                                        );
                                                    })}
                                                </TableBody>
                                            </Table>
                                        </TableContainer>

                                        {s.observations.length > 0 && (
                                            <Box sx={{ mt: 2 }}>
                                                <Typography variant="subtitle2" gutterBottom>Observaciones de esta sesión</Typography>
                                                {s.observations.map((o, i) => (
                                                    <Alert key={i} severity={o.severity} sx={{ mb: 0.5 }}>
                                                        <Typography variant="body2">{o.text}</Typography>
                                                    </Alert>
                                                ))}
                                            </Box>
                                        )}

                                        {s.rotativeOps.length > 0 && (
                                            <Box sx={{ mt: 2 }}>
                                                <Typography variant="subtitle2" gutterBottom>
                                                    Rotativo encendido durante la sesión — {s.rotativeOps.length} activación(es)
                                                </Typography>
                                                <Typography variant="caption" color="text.secondary" display="block" sx={{ mb: 1 }}>
                                                    Cada fila es una intervención: tramo continuo donde el rotativo pasó de 0 a 1. Los botones abren las líneas crudas del archivo en esos instantes.
                                                </Typography>
                                                <TableContainer>
                                                    <Table size="small">
                                                        <TableHead>
                                                            <TableRow>
                                                                <TableCell>Nº</TableCell>
                                                                <TableCell>Inicio (hora)</TableCell>
                                                                <TableCell>Fin (hora)</TableCell>
                                                                <TableCell align="right">Duración (min)</TableCell>
                                                                <TableCell>Ver líneas crudas</TableCell>
                                                            </TableRow>
                                                        </TableHead>
                                                        <TableBody>
                                                            {s.rotativeOps.map((r, i) => (
                                                                <TableRow key={i}>
                                                                    <TableCell>{i + 1}</TableCell>
                                                                    <TableCell sx={{ fontFamily: 'monospace', fontSize: 11 }}>{r.startISO.substring(11, 19)}</TableCell>
                                                                    <TableCell sx={{ fontFamily: 'monospace', fontSize: 11 }}>{r.endISO.substring(11, 19)}</TableCell>
                                                                    <TableCell align="right">{Math.round(r.durationSec / 60)} min</TableCell>
                                                                    <TableCell>
                                                                        <Button size="small" variant="outlined" onClick={() => viewRawAt('ROTATIVO', r.startISO, 30)} sx={{ minWidth: 0, px: 1, fontSize: 10 }}>ROT</Button>
                                                                        <Button size="small" variant="outlined" onClick={() => viewRawAt('GPS', r.startISO, 30)} sx={{ minWidth: 0, px: 1, ml: 0.3, fontSize: 10 }}>GPS</Button>
                                                                    </TableCell>
                                                                </TableRow>
                                                            ))}
                                                        </TableBody>
                                                    </Table>
                                                </TableContainer>
                                            </Box>
                                        )}

                                        {s.gpsOutagesDuringRot.length > 0 && (
                                            <Alert severity="warning" sx={{ mt: 2 }}>
                                                <Typography variant="subtitle2">GPS sin señal durante rotativo activo</Typography>
                                                {s.gpsOutagesDuringRot.map((g, i) => (
                                                    <Typography key={i} variant="body2" sx={{ fontFamily: 'monospace', fontSize: 11 }}>
                                                        · {g.startISO.substring(11, 19)} → {g.endISO.substring(11, 19)} ({Math.round(g.durationSec / 60)} min)
                                                    </Typography>
                                                ))}
                                            </Alert>
                                        )}
                                    </AccordionDetails>
                                </Accordion>
                            ))}
                        </Paper>
                    )}

                    {/* Narrativa + concordancia */}
                    {analyzeData.narrative && (
                        <Paper sx={{ p: 2, mb: 2, borderLeft: '4px solid', borderLeftColor: 'primary.main' }}>
                            <Typography variant="h6" gutterBottom>Resumen del día — narrativa</Typography>
                            <Box component="ul" sx={{ m: 0, pl: 3, '& li': { mb: 0.5 } }}>
                                {analyzeData.narrative.narrative.map((p, i) => (
                                    <li key={i}><Typography variant="body2">{p}</Typography></li>
                                ))}
                            </Box>

                            {analyzeData.narrative.observations.length > 0 && (
                                <>
                                    <Typography variant="subtitle2" sx={{ mt: 2, mb: 1 }}>Observaciones de concordancia</Typography>
                                    {analyzeData.narrative.observations.map((o, i) => (
                                        <Alert key={i} severity={o.severity} sx={{ mb: 0.5 }}>
                                            <Typography variant="subtitle2">{o.title}</Typography>
                                            <Typography variant="body2">{o.detail}</Typography>
                                        </Alert>
                                    ))}
                                </>
                            )}

                            <Grid container spacing={2} sx={{ mt: 1 }}>
                                <Grid size={{ xs: 12, md: 6 }}>
                                    <Typography variant="subtitle2" gutterBottom>Rangos temporales por archivo (día completo)</Typography>
                                    <Typography variant="caption" color="text.secondary" display="block" sx={{ mb: 1 }}>
                                        Primer y último dato de cada archivo en las 24h. Si los 3 archivos no terminan a la vez (desvío &gt; 2 min) el firmware puede tener un módulo que siguió grabando solo.
                                    </Typography>
                                    <TableContainer>
                                        <Table size="small">
                                            <TableHead>
                                                <TableRow>
                                                    <TableCell>Tipo de archivo</TableCell>
                                                    <TableCell>Primer registro</TableCell>
                                                    <TableCell>Último registro</TableCell>
                                                </TableRow>
                                            </TableHead>
                                            <TableBody>
                                                {(['estabilidad', 'gps', 'rotativo'] as const).map(t => {
                                                    const r = analyzeData.narrative!.ranges[t];
                                                    return (
                                                        <TableRow key={t}>
                                                            <TableCell sx={{ textTransform: 'uppercase', fontWeight: 'bold' }}>{t}</TableCell>
                                                            <TableCell sx={{ fontFamily: 'monospace', fontSize: 11 }}>{r.first ? r.first.substring(11, 19) : '—'}</TableCell>
                                                            <TableCell sx={{ fontFamily: 'monospace', fontSize: 11 }}>{r.last ? r.last.substring(11, 19) : '—'}</TableCell>
                                                        </TableRow>
                                                    );
                                                })}
                                            </TableBody>
                                        </Table>
                                    </TableContainer>
                                    {typeof analyzeData.narrative.ranges.endDriftSec === 'number' && (
                                        <Typography variant="caption" color={analyzeData.narrative.ranges.endDriftSec > 120 ? 'error.main' : 'text.secondary'} sx={{ mt: 0.5, display: 'block' }}>
                                            Desvío entre fin de archivos: <b>{analyzeData.narrative.ranges.endDriftSec}s</b>
                                            {analyzeData.narrative.ranges.endDriftSec > 120 && ' — los archivos no cierran a la vez'}
                                        </Typography>
                                    )}
                                </Grid>
                                <Grid size={{ xs: 12, md: 6 }}>
                                    <Typography variant="subtitle2" gutterBottom>Concordancia de cabeceras entre archivos</Typography>
                                    <Typography variant="caption" color="text.secondary" display="block" sx={{ mb: 1 }}>
                                        Para cada <b>Sesión:N</b> marcada por el dispositivo, hora de la cabecera en cada archivo. En un equipo sano los 4 arrancan en el mismo segundo. Fila ámbar = desvío &gt; 5s (un módulo arrancó tarde).
                                    </Typography>
                                    <TableContainer>
                                        <Table size="small">
                                            <TableHead>
                                                <TableRow>
                                                    <TableCell>Sesión nº</TableCell>
                                                    <TableCell>GPS<br/><small style={{ fontWeight: 'normal' }}>inicio</small></TableCell>
                                                    <TableCell>ESTABILIDAD<br/><small style={{ fontWeight: 'normal' }}>inicio</small></TableCell>
                                                    <TableCell>ROTATIVO<br/><small style={{ fontWeight: 'normal' }}>inicio</small></TableCell>
                                                    <TableCell>CAN<br/><small style={{ fontWeight: 'normal' }}>inicio</small></TableCell>
                                                    <TableCell align="right">Desvío máx</TableCell>
                                                </TableRow>
                                            </TableHead>
                                            <TableBody>
                                                {analyzeData.narrative.headerConcordance.map((c, i) => (
                                                    <TableRow key={i} sx={c.maxDriftSec !== null && c.maxDriftSec > 5 ? { bgcolor: 'warning.lighter' } : undefined}>
                                                        <TableCell>{c.sessionNum}</TableCell>
                                                        <TableCell sx={{ fontFamily: 'monospace', fontSize: 10 }}>{c.gps ? c.gps.substring(11, 19) : '—'}</TableCell>
                                                        <TableCell sx={{ fontFamily: 'monospace', fontSize: 10 }}>{c.estabilidad ? c.estabilidad.substring(11, 19) : '—'}</TableCell>
                                                        <TableCell sx={{ fontFamily: 'monospace', fontSize: 10 }}>{c.rotativo ? c.rotativo.substring(11, 19) : '—'}</TableCell>
                                                        <TableCell sx={{ fontFamily: 'monospace', fontSize: 10 }}>{c.can ? c.can.substring(11, 19) : '—'}</TableCell>
                                                        <TableCell align="right">{c.maxDriftSec !== null ? `${c.maxDriftSec.toFixed(0)}s` : '—'}</TableCell>
                                                    </TableRow>
                                                ))}
                                                {analyzeData.narrative.headerConcordance.length === 0 && (
                                                    <TableRow><TableCell colSpan={6}>Sin cabeceras</TableCell></TableRow>
                                                )}
                                            </TableBody>
                                        </Table>
                                    </TableContainer>
                                </Grid>
                            </Grid>

                            <Grid container spacing={2} sx={{ mt: 1 }}>
                                <Grid size={{ xs: 12, md: 6 }}>
                                    <Typography variant="subtitle2" gutterBottom>Recorrido</Typography>
                                    <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap' }}>
                                        <Chip label={`${analyzeData.narrative.trip.totalKm} km`} />
                                        <Chip label={`Máx ${analyzeData.narrative.trip.speedMaxKmh} km/h`} />
                                        <Chip label={`En movimiento ${Math.round(analyzeData.narrative.trip.movingSec / 60)} min`} color="success" />
                                        <Chip label={`Parado ${Math.round(analyzeData.narrative.trip.stoppedSec / 60)} min`} />
                                        {analyzeData.narrative.gpsAcquisitionSec !== null && (
                                            <Chip label={`GPS fix en ${Math.round(analyzeData.narrative.gpsAcquisitionSec)}s`} />
                                        )}
                                    </Box>
                                </Grid>
                                <Grid size={{ xs: 12, md: 6 }}>
                                    <Typography variant="subtitle2" gutterBottom>
                                        Activaciones de rotativo (emergencias del día) — {analyzeData.narrative.operationalRunsCount} total · {Math.round(analyzeData.narrative.operationalRunsTotalSec / 60)} min acumulados
                                    </Typography>
                                    <Typography variant="caption" color="text.secondary" display="block" sx={{ mb: 1 }}>
                                        Cada fila es un tramo donde el rotativo pasó de 0 a 1 y volvió a 0. El <b>botón ROT</b> muestra las líneas del archivo ROTATIVO cerca de la activación; <b>GPS</b> muestra dónde estaba el vehículo.
                                    </Typography>
                                    <TableContainer sx={{ maxHeight: 200 }}>
                                        <Table size="small" stickyHeader>
                                            <TableHead>
                                                <TableRow>
                                                    <TableCell>Nº</TableCell>
                                                    <TableCell>Inicio (hora)</TableCell>
                                                    <TableCell>Fin (hora)</TableCell>
                                                    <TableCell align="right">Duración (min)</TableCell>
                                                    <TableCell>Ver raw</TableCell>
                                                </TableRow>
                                            </TableHead>
                                            <TableBody>
                                                {analyzeData.narrative.operationalRuns.slice(0, 10).map((r, i) => (
                                                    <TableRow key={i}>
                                                        <TableCell>{i + 1}</TableCell>
                                                        <TableCell sx={{ fontFamily: 'monospace', fontSize: 11 }}>{r.startISO.substring(11, 19)}</TableCell>
                                                        <TableCell sx={{ fontFamily: 'monospace', fontSize: 11 }}>{r.endISO.substring(11, 19)}</TableCell>
                                                        <TableCell align="right">{Math.round(r.durationSec / 60)} min</TableCell>
                                                        <TableCell>
                                                            <Button size="small" variant="outlined" onClick={() => viewRawAt('ROTATIVO', r.startISO, 30)} sx={{ minWidth: 0, px: 1, fontSize: 10 }}>ROT</Button>
                                                            <Button size="small" variant="outlined" onClick={() => viewRawAt('GPS', r.startISO, 30)} sx={{ minWidth: 0, px: 1, ml: 0.3, fontSize: 10 }}>GPS</Button>
                                                        </TableCell>
                                                    </TableRow>
                                                ))}
                                                {analyzeData.narrative.operationalRuns.length === 0 && (
                                                    <TableRow><TableCell colSpan={5}>Sin activaciones de rotativo en la jornada</TableCell></TableRow>
                                                )}
                                            </TableBody>
                                        </Table>
                                    </TableContainer>
                                    {analyzeData.narrative.gpsOutagesDuringRot.length > 0 && (
                                        <Alert severity="warning" sx={{ mt: 1 }}>
                                            <b>{analyzeData.narrative.gpsOutagesDuringRot.length} gap(s) GPS durante rotativo activo:</b>
                                            <Box component="ul" sx={{ m: 0, pl: 2 }}>
                                                {analyzeData.narrative.gpsOutagesDuringRot.slice(0, 3).map((g, i) => (
                                                    <li key={i}><Typography variant="caption">{g.startISO.substring(11, 19)} → {g.endISO.substring(11, 19)} ({Math.round(g.durationSec / 60)} min)</Typography></li>
                                                ))}
                                            </Box>
                                        </Alert>
                                    )}
                                </Grid>
                            </Grid>
                        </Paper>
                    )}

                    {/* Timeline gráfico del día */}
                    <ForensicTimeline analyzeData={analyzeData} onClickTimestamp={(ts) => viewRawAt('ESTABILIDAD', ts, 3)} />

                    {/* Síntomas de pipeline y datos */}
                    {(analyzeData.processed.emptyCompletedJobs.length > 0 ||
                      analyzeData.sensorArtifacts.length > 0 ||
                      analyzeData.impossibleSpeeds.count > 0) && (
                        <Grid container spacing={2} sx={{ mb: 2 }}>
                            {analyzeData.processed.emptyCompletedJobs.length > 0 && (
                                <Grid size={{ xs: 12, md: 4 }}>
                                    <Alert severity="error" icon={<ErrorOutlineIcon />}>
                                        <Typography variant="subtitle2">
                                            {analyzeData.processed.emptyCompletedJobs.length} archivo(s) completaron sin crear sesiones
                                        </Typography>
                                        <Typography variant="caption" color="text.secondary">El pipeline los aceptó pero SessionDetector no produjo sesiones. Indicador de bug adicional.</Typography>
                                        <Box sx={{ mt: 1 }}>
                                            {analyzeData.processed.emptyCompletedJobs.slice(0, 5).map((j, i) => (
                                                <Typography key={i} variant="caption" display="block" sx={{ fontFamily: 'monospace', fontSize: 10 }}>{j.file}</Typography>
                                            ))}
                                        </Box>
                                    </Alert>
                                </Grid>
                            )}
                            {analyzeData.sensorArtifacts.length > 0 && (
                                <Grid size={{ xs: 12, md: 4 }}>
                                    <Alert severity="warning" icon={<WarningIcon />}>
                                        <Typography variant="subtitle2">
                                            {analyzeData.sensorArtifacts.length} episodio(s) compatibles con artefacto de sensor (INCONS-08)
                                        </Typography>
                                        <Typography variant="caption" color="text.secondary">Clusters &lt;1s con extremos físicos — probable arranque/golpe del dispositivo, no evento real.</Typography>
                                        <Box sx={{ mt: 1 }}>
                                            {analyzeData.sensorArtifacts.slice(0, 3).map((a, i) => (
                                                <Typography key={i} variant="caption" display="block" sx={{ fontFamily: 'monospace', fontSize: 10 }}>
                                                    {a.peak.timestamp.substring(11, 19)} · {a.durationMs}ms · {a.sampleCount} muestras · roll {a.peak.roll}° pitch {a.peak.pitch}°
                                                </Typography>
                                            ))}
                                        </Box>
                                    </Alert>
                                </Grid>
                            )}
                            {analyzeData.impossibleSpeeds.count > 0 && (
                                <Grid size={{ xs: 12, md: 4 }}>
                                    <Alert severity="error" icon={<WarningIcon />}>
                                        <Typography variant="subtitle2">
                                            {analyzeData.impossibleSpeeds.count} lectura(s) GPS &gt; 150 km/h (INCONS-09)
                                        </Typography>
                                        <Typography variant="caption" color="text.secondary">Velocidad imposible en camión de bomberos — dato corrupto del GPS.</Typography>
                                        <Box sx={{ mt: 1 }}>
                                            {analyzeData.impossibleSpeeds.sample.slice(0, 3).map((s, i) => (
                                                <Typography key={i} variant="caption" display="block" sx={{ fontFamily: 'monospace', fontSize: 10 }}>
                                                    {s.timestamp.substring(11, 19)} · <b>{s.speed} km/h</b>
                                                </Typography>
                                            ))}
                                        </Box>
                                    </Alert>
                                </Grid>
                            )}
                        </Grid>
                    )}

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
                            Diff raw vs base de datos
                        </Typography>
                        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                            Compara lo que muestra el archivo crudo (episodios continuos con SI &lt; 0.50 = "maniobras peligrosas") contra los
                            eventos que la aplicación realmente generó en base de datos. <b>Orphans</b> = episodios que están en el crudo pero
                            NO tienen evento en BD (falso negativo — pipeline los perdió). <b>Floating</b> = eventos en BD fuera del rango
                            temporal del crudo (fecha rara). Ventana de tolerancia: ±{analyzeData.diff.windowSec}s.
                        </Typography>
                        <Grid container spacing={2}>
                            <Grid size={{ xs: 12, md: 4 }}>
                                <Card variant="outlined"><CardContent>
                                    <Typography variant="overline">Episodios raw</Typography>
                                    <Typography variant="h4">{analyzeData.diff.episodiosNoArtefacto ?? '—'}</Typography>
                                    <Typography variant="caption" color="text.secondary">(no artefactos)</Typography>
                                    {analyzeData.diff.episodiosBySeverity && (
                                        <Box sx={{ display: 'flex', gap: 0.5, mt: 0.5, flexWrap: 'wrap' }}>
                                            <Chip label={`G: ${analyzeData.diff.episodiosBySeverity.GRAVE}`} size="small" color="error" />
                                            <Chip label={`M: ${analyzeData.diff.episodiosBySeverity.MODERADA}`} size="small" color="warning" />
                                            <Chip label={`L: ${analyzeData.diff.episodiosBySeverity.LEVE}`} size="small" color="info" />
                                        </Box>
                                    )}
                                </CardContent></Card>
                            </Grid>
                            <Grid size={{ xs: 12, md: 4 }}>
                                <Card variant="outlined" sx={{ bgcolor: analyzeData.diff.orphansRawNotInBD.count > 0 ? 'error.lighter' : undefined }}>
                                    <CardContent>
                                        <Typography variant="overline">Orphans (episodios sin evento BD)</Typography>
                                        <Typography variant="h4">{analyzeData.diff.orphansRawNotInBD.count}</Typography>
                                        <Typography variant="caption" color="text.secondary">Falso negativo: el detector no los promovió a evento</Typography>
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
                        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                            Comprobaciones de que las etiquetas que pone el detector a cada evento tienen sentido físico. Por ejemplo, un
                            camión no puede estar volcando a la izquierda y derivando a la derecha al mismo tiempo. Verde = pasa, rojo =
                            hay eventos BD del día con combinaciones imposibles.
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
                                <Typography variant="h6" gutterBottom>Top puntos sospechosos (crudo)</Typography>
                                <Typography variant="caption" color="text.secondary" display="block" sx={{ mb: 1 }}>
                                    Las muestras individuales del archivo ESTABILIDAD con SI más bajo (= más peligro). Ordenadas de peor a menos peor. Cada fila es una muestra de 100 ms del sensor.
                                </Typography>
                                <TableContainer sx={{ maxHeight: 400 }}>
                                    <Table size="small" stickyHeader>
                                        <TableHead>
                                            <TableRow>
                                                <TableCell>Hora</TableCell>
                                                <TableCell align="right">SI<br/><small style={{ fontWeight: 'normal' }}>estabilidad</small></TableCell>
                                                <TableCell align="right">SIF<br/><small style={{ fontWeight: 'normal' }}>frontal</small></TableCell>
                                                <TableCell>Severidad</TableCell>
                                                <TableCell align="right">Roll (°)<br/><small style={{ fontWeight: 'normal' }}>lateral</small></TableCell>
                                                <TableCell align="right">Pitch (°)<br/><small style={{ fontWeight: 'normal' }}>frontal</small></TableCell>
                                                <TableCell align="right">ay (m/s²)<br/><small style={{ fontWeight: 'normal' }}>lat. accel</small></TableCell>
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
                                <Typography variant="h6" gutterBottom>Eventos guardados en la app (BD) — {analyzeData.processed.eventsTotal} totales</Typography>
                                <Typography variant="caption" color="text.secondary" display="block" sx={{ mb: 1 }}>
                                    Eventos que el pipeline de DobackSoft efectivamente generó y guardó en la base de datos tras procesar la sesión. Cada evento tiene uno o varios tipos (p.ej. VUELCO_LATERAL + ZONA_INESTABLE).
                                </Typography>
                                <TableContainer sx={{ maxHeight: 400 }}>
                                    <Table size="small" stickyHeader>
                                        <TableHead>
                                            <TableRow>
                                                <TableCell>Hora</TableCell>
                                                <TableCell>Tipos detectados</TableCell>
                                                <TableCell>Severidad</TableCell>
                                                <TableCell align="right">SI</TableCell>
                                                <TableCell align="right">SIF</TableCell>
                                                <TableCell>Raw</TableCell>
                                            </TableRow>
                                        </TableHead>
                                        <TableBody>
                                            {analyzeData.processed.events.map(e => (
                                                <TableRow key={e.id}>
                                                    <TableCell sx={{ fontFamily: 'monospace', fontSize: 11 }}>{e.timestamp.substring(11, 19)}</TableCell>
                                                    <TableCell>
                                                        <Box sx={{ display: 'flex', gap: 0.3, flexWrap: 'wrap' }}>
                                                            {(e.typesList && e.typesList.length > 0 ? e.typesList : [e.type]).map((t, i) => (
                                                                <Chip key={i} label={t} size="small" sx={{ fontSize: 9, height: 18 }} />
                                                            ))}
                                                        </Box>
                                                    </TableCell>
                                                    <TableCell><Chip label={e.severity ?? '—'} size="small" color={severityColor(e.severity)} /></TableCell>
                                                    <TableCell align="right">{e.si ?? '—'}</TableCell>
                                                    <TableCell align="right">{typeof e.sif === 'number' ? e.sif.toFixed(3) : '—'}</TableCell>
                                                    <TableCell>
                                                        <Button size="small" variant="outlined" onClick={() => viewRawAt('ESTABILIDAD', e.timestamp, 3)} sx={{ minWidth: 0, px: 1 }}>raw</Button>
                                                    </TableCell>
                                                </TableRow>
                                            ))}
                                            {analyzeData.processed.events.length === 0 && (
                                                <TableRow><TableCell colSpan={6}>Sin eventos BD</TableCell></TableRow>
                                            )}
                                        </TableBody>
                                    </Table>
                                </TableContainer>
                            </Paper>
                        </Grid>
                    </Grid>

                    {/* Episodios agrupados */}
                    <Paper sx={{ p: 2, mb: 2 }}>
                        <Typography variant="h6" gutterBottom>
                            Episodios detectados en el crudo ({analyzeData.episodiosTotal})
                        </Typography>
                        <Typography variant="body2" color="text.secondary" display="block" sx={{ mb: 1 }}>
                            Un <b>episodio</b> es un tramo continuo de muestras con SI&nbsp;&lt;&nbsp;0.50 (= peligro). El validador los clasifica
                            con los mismos umbrales que el detector real (reconstruyendo qué tipos tendría el evento: VUELCO_LATERAL,
                            FRENADA_SEVERA, etc.). Las filas en <b style={{ color: '#d97706' }}>ámbar</b> son episodios muy cortos con extremos
                            físicos — <b>probable golpe al dispositivo o reinicio del IMU, NO maniobra real</b> (INCONS-08).
                        </Typography>
                        <TableContainer sx={{ maxHeight: 400 }}>
                            <Table size="small" stickyHeader>
                                <TableHead>
                                    <TableRow>
                                        <TableCell>Inicio</TableCell>
                                        <TableCell align="right">Duración<br/><small style={{ fontWeight: 'normal' }}>ms</small></TableCell>
                                        <TableCell align="right">Muestras<br/><small style={{ fontWeight: 'normal' }}>n</small></TableCell>
                                        <TableCell align="right">SI mínimo<br/><small style={{ fontWeight: 'normal' }}>pico</small></TableCell>
                                        <TableCell align="right">SIF<br/><small style={{ fontWeight: 'normal' }}>en el pico</small></TableCell>
                                        <TableCell>Tipos detectados<br/><small style={{ fontWeight: 'normal' }}>por clasificador</small></TableCell>
                                        <TableCell align="right">Roll (°)<br/><small style={{ fontWeight: 'normal' }}>lateral</small></TableCell>
                                        <TableCell align="right">Pitch (°)<br/><small style={{ fontWeight: 'normal' }}>frontal</small></TableCell>
                                        <TableCell>Artefacto?</TableCell>
                                        <TableCell>Ver raw</TableCell>
                                    </TableRow>
                                </TableHead>
                                <TableBody>
                                    {analyzeData.episodios.map((ep, i) => (
                                        <TableRow key={i} sx={ep.isLikelySensorArtifact ? { bgcolor: 'warning.lighter' } : undefined}>
                                            <TableCell sx={{ fontFamily: 'monospace', fontSize: 11 }}>{ep.startTime.substring(11, 23)}</TableCell>
                                            <TableCell align="right">{ep.durationMs}</TableCell>
                                            <TableCell align="right">{ep.sampleCount}</TableCell>
                                            <TableCell align="right"><Chip label={ep.peak.si} size="small" color={severityColor(ep.peak.severity)} /></TableCell>
                                            <TableCell align="right">{ep.peak.sif ?? '—'}</TableCell>
                                            <TableCell>
                                                <Box sx={{ display: 'flex', gap: 0.3, flexWrap: 'wrap' }}>
                                                    {ep.tipos.map((t, j) => (
                                                        <Chip key={j} label={t} size="small" sx={{ fontSize: 9, height: 18 }} />
                                                    ))}
                                                </Box>
                                            </TableCell>
                                            <TableCell align="right">{ep.peak.roll}</TableCell>
                                            <TableCell align="right">{ep.peak.pitch}</TableCell>
                                            <TableCell>{ep.isLikelySensorArtifact && <Chip label="sensor?" size="small" color="warning" />}</TableCell>
                                            <TableCell>
                                                <Button size="small" variant="outlined" onClick={() => viewRawAt('ESTABILIDAD', ep.peak.timestamp, 3)} sx={{ minWidth: 0, px: 1 }}>ESTAB</Button>
                                                <Button size="small" variant="outlined" onClick={() => viewRawAt('GPS', ep.peak.timestamp, 10)} sx={{ minWidth: 0, px: 1, ml: 0.3 }}>GPS</Button>
                                            </TableCell>
                                        </TableRow>
                                    ))}
                                    {analyzeData.episodios.length === 0 && (
                                        <TableRow><TableCell colSpan={9}>Sin episodios — todas las muestras con SI ≥ 0.50</TableCell></TableRow>
                                    )}
                                </TableBody>
                            </Table>
                        </TableContainer>
                    </Paper>

                    {/* Raw by timestamp — aparece al hacer click en un evento/episodio */}
                    <div ref={byTsRef} />
                    {(byTsData || byTsLoading) && (
                        <Paper sx={{ p: 2, mb: 2, borderLeft: '4px solid', borderLeftColor: 'primary.main' }}>
                            <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 1 }}>
                                <Typography variant="h6">
                                    Líneas raw alrededor de {byTsData?.timestamp ? byTsData.timestamp.substring(11, 23) : '...'}
                                    {byTsData && ` (${byTsData.type}, ±${byTsData.windowSec}s)`}
                                </Typography>
                                <Button size="small" onClick={() => setByTsData(null)}>Cerrar</Button>
                            </Box>
                            {byTsLoading ? (
                                <Box sx={{ textAlign: 'center', p: 2 }}><CircularProgress size={20} /></Box>
                            ) : byTsData && byTsData.lines.length === 0 ? (
                                <Alert severity="info">
                                    No se encontraron líneas raw {byTsData.type} en la ventana pedida. Probá otro tipo de archivo.
                                </Alert>
                            ) : byTsData ? (
                                <Paper variant="outlined" sx={{ maxHeight: 400, overflow: 'auto', p: 1, bgcolor: '#0b0b0b', color: '#d4d4d4', fontFamily: 'monospace', fontSize: 11 }}>
                                    {byTsData.lines.map((l, i) => (
                                        <div key={i}>
                                            <span style={{ color: '#888', marginRight: 8 }}>{String(l.absoluteIndex + 1).padStart(7)}</span>
                                            <span style={{ color: '#f0a', marginRight: 8 }}>{l.parsedTimestamp ? l.parsedTimestamp.substring(11, 23) : '—'}</span>
                                            {l.text}
                                        </div>
                                    ))}
                                </Paper>
                            ) : null}
                        </Paper>
                    )}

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
                            <Box sx={{ display: 'flex', gap: 1, alignItems: 'center', mb: 1, flexWrap: 'wrap' }}>
                                <Button size="small" onClick={() => { const o = Math.max(0, rawOffset - rawLimit); setRawOffset(o); loadRawPage(rawTab, o); }} disabled={rawOffset === 0}>« Prev</Button>
                                <Button size="small" onClick={() => { const o = rawOffset + rawLimit; setRawOffset(o); loadRawPage(rawTab, o); }} disabled={!rawData || rawOffset + rawLimit >= rawData.totalLines}>Next »</Button>
                                <Typography variant="caption" sx={{ ml: 2 }}>
                                    {rawData ? `Líneas ${rawOffset + 1}–${rawOffset + (rawData.returnedLines ?? 0)} de ${rawData.totalLines?.toLocaleString()}` : ''}
                                </Typography>
                                {rawLoading && <CircularProgress size={16} />}
                                <Box sx={{ flex: 1 }} />
                                <TextField
                                    size="small" type="time" label="Ir a hora (HH:MM)"
                                    InputLabelProps={{ shrink: true }}
                                    inputProps={{ step: 1 }}
                                    sx={{ width: 170 }}
                                    onChange={(e) => {
                                        const v = e.target.value;
                                        if (!v || !date) return;
                                        const iso = `${date}T${v.length === 5 ? v + ':00' : v}.000Z`;
                                        viewRawAt(rawTab, iso, rawTab === 'ESTABILIDAD' ? 3 : 15);
                                    }}
                                />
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

/**
 * Timeline gráfico: 24h del día con episodios, eventos BD, artefactos sensor
 * y velocidades imposibles superpuestos. Click en un punto dispara viewRawAt.
 */
const ForensicTimeline: React.FC<{
    analyzeData: AnalyzeResponse;
    onClickTimestamp: (ts: string) => void;
}> = ({ analyzeData, onClickTimestamp }) => {
    const tsToHourDecimal = (iso: string): number => {
        const d = new Date(iso);
        return d.getUTCHours() + d.getUTCMinutes() / 60 + d.getUTCSeconds() / 3600;
    };
    const fmtHour = (n: number): string => {
        const h = Math.floor(n);
        const m = Math.floor((n - h) * 60);
        return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
    };

    const episodios = useMemo(() =>
        analyzeData.episodios.map(ep => ({
            x: tsToHourDecimal(ep.peak.timestamp),
            y: ep.peak.si,
            timestamp: ep.peak.timestamp,
            severity: ep.peak.severity,
            artifact: ep.isLikelySensorArtifact,
            kind: 'episodio' as const,
        })),
    [analyzeData.episodios]);

    const bdEvents = useMemo(() =>
        analyzeData.processed.events.map(e => ({
            x: tsToHourDecimal(e.timestamp),
            y: typeof e.si === 'number' ? e.si : 0.5,
            timestamp: e.timestamp,
            types: e.typesList?.join(', ') ?? e.type,
            kind: 'evento_bd' as const,
        })),
    [analyzeData.processed.events]);

    const sensorArts = useMemo(() =>
        analyzeData.sensorArtifacts.map(ep => ({
            x: tsToHourDecimal(ep.peak.timestamp),
            y: ep.peak.si,
            timestamp: ep.peak.timestamp,
            kind: 'artefacto' as const,
        })),
    [analyzeData.sensorArtifacts]);

    const impSpeeds = useMemo(() =>
        analyzeData.impossibleSpeeds.sample.map(s => ({
            x: tsToHourDecimal(s.timestamp),
            y: 1.0,
            timestamp: s.timestamp,
            speed: s.speed,
            kind: 'velocidad_imp' as const,
        })),
    [analyzeData.impossibleSpeeds]);

    const renderTooltip = (props: { active?: boolean; payload?: Array<{ payload?: Record<string, unknown> }> }) => {
        if (!props.active || !props.payload || props.payload.length === 0) return null;
        const d = props.payload[0]?.payload as Record<string, unknown> | undefined;
        if (!d) return null;
        return (
            <Paper sx={{ p: 1, fontSize: 11 }}>
                <div><b>{String(d.kind)}</b></div>
                <div>{typeof d.timestamp === 'string' ? d.timestamp.substring(11, 23) : ''}</div>
                {typeof d.y === 'number' && <div>SI: {d.y.toFixed(3)}</div>}
                {d.severity !== undefined && <div>sev: {String(d.severity)}</div>}
                {d.artifact === true && <div style={{ color: '#d97706' }}>⚠ artefacto</div>}
                {d.types !== undefined && <div>{String(d.types)}</div>}
                {d.speed !== undefined && <div>speed: {String(d.speed)} km/h</div>}
            </Paper>
        );
    };

    const onClick = (data: unknown) => {
        const d = data as { timestamp?: string } | undefined;
        if (d?.timestamp) onClickTimestamp(d.timestamp);
    };

    return (
        <Paper sx={{ p: 2, mb: 2 }}>
            <Typography variant="h6" gutterBottom>Timeline del día (click en punto → ver raw)</Typography>
            <Typography variant="caption" color="text.secondary" display="block" sx={{ mb: 1 }}>
                Eje X: hora UTC. Eje Y: SI (menor = más grave). Círculos azules = episodios raw. Triángulos rojos = eventos BD. Cuadrados ámbar = artefactos de sensor. Estrellas moradas = velocidades imposibles.
            </Typography>
            <ResponsiveContainer width="100%" height={300}>
                <ScatterChart margin={{ top: 10, right: 30, bottom: 20, left: 10 }}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis type="number" dataKey="x" domain={[0, 24]} ticks={[0, 3, 6, 9, 12, 15, 18, 21, 24]} tickFormatter={fmtHour} label={{ value: 'hora', position: 'insideBottom', offset: -5 }} />
                    <YAxis type="number" dataKey="y" domain={[0, 1]} label={{ value: 'SI / marker', angle: -90, position: 'insideLeft' }} />
                    <ZAxis range={[40, 40]} />
                    <Tooltip content={renderTooltip} />
                    <Scatter name="Episodios" data={episodios} fill="#3b82f6" onClick={onClick} />
                    <Scatter name="Eventos BD" data={bdEvents} fill="#ef4444" shape="triangle" onClick={onClick} />
                    <Scatter name="Artefactos sensor" data={sensorArts} fill="#d97706" shape="square" onClick={onClick} />
                    <Scatter name="Velocidad > 150 km/h" data={impSpeeds} fill="#a855f7" shape="star" onClick={onClick} />
                </ScatterChart>
            </ResponsiveContainer>
            <Typography variant="caption" color="text.secondary">
                {episodios.length} episodios · {bdEvents.length} eventos BD · {sensorArts.length} artefactos · {impSpeeds.length} velocidades imposibles
            </Typography>
        </Paper>
    );
};

export default ForensicValidator;
