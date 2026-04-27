/**
 * PipelineAuditPage — Audit trail completo del pipeline de ingesta de archivos.
 *
 * Tab 1: Pipeline Status  — visión general de todos los jobs con filtros y paginación.
 * Tab 2: File Trail       — timeline detallado de un job seleccionado.
 * Tab 3: Expected vs Actual — comparativa archivos esperados vs recibidos por vehículo/día.
 */

import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import CancelIcon from '@mui/icons-material/Cancel';
import RefreshIcon from '@mui/icons-material/Refresh';
import Chip from '@mui/material/Chip';
import type { ChipProps } from '@mui/material/Chip';
import CircularProgress from '@mui/material/CircularProgress';
import FormControl from '@mui/material/FormControl';
import FormControlLabel from '@mui/material/FormControlLabel';
import IconButton from '@mui/material/IconButton';
import InputLabel from '@mui/material/InputLabel';
import MenuItem from '@mui/material/MenuItem';
import Paper from '@mui/material/Paper';
import Select from '@mui/material/Select';
import type { SelectChangeEvent } from '@mui/material/Select';
import Switch from '@mui/material/Switch';
import Tab from '@mui/material/Tab';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TablePagination from '@mui/material/TablePagination';
import TableRow from '@mui/material/TableRow';
import Tabs from '@mui/material/Tabs';
import TextField from '@mui/material/TextField';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import axios from 'axios';
import React, { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { INGESTION_ENDPOINTS } from '../config/api';
import { logger } from '../utils/logger';

// ─── Tipos ───────────────────────────────────────────────────────────────────

type JobStatus = 'PENDING' | 'PROCESSING' | 'COMPLETED' | 'FAILED';
type FileType = 'GPS' | 'ESTABILIDAD' | 'ROTATIVO';
type MatchStatus = 'FULL_MATCH' | 'PARTIAL' | 'MISSING_ALL' | 'UNEXPECTED';

interface PipelineJob {
    id: string;
    fileName: string;
    fileType: FileType | string;
    status: JobStatus;
    vehicle: { id: string; name: string; identifier: string } | null;
    detectedAt: string;
    startedAt?: string;
    completedAt?: string;
    errorMessage?: string;
    sessionIds: string[];
    processingTime?: number;
    failedAtPhase?: string;
    failedPhaseError?: string;
    pipelineStepCount: number;
    hasProcessingEvents: boolean;
    trailComplete: boolean;
}

interface PipelineStatusResponse {
    items: PipelineJob[];
    pagination: { page: number; limit: number; total: number; totalPages: number };
    stats: {
        total: number;
        pending: number;
        processing: number;
        completed: number;
        failed: number;
        completionRate: string;
    };
}

interface PipelineStep {
    phase: string;
    status: string;
    durationMs?: number;
}

interface FileTrailSession {
    count: number;
    startTime?: string;
    endTime?: string;
    eventCounts?: Record<string, number>;
}

interface FileTrailExpectedVsActual {
    matchStatus: MatchStatus | string;
    missingTypes?: string[];
}

interface FileTrail {
    job: { id: string; fileName: string; status: string; detectedAt: string; startedAt?: string; completedAt?: string; errorMessage?: string; vehicle?: { name: string } };
    fileState: { processingStatus: string; dataPointsCount?: number } | null;
    processingEvents: Array<{ id: string; fileType: string; status: string; processingTime?: number; pipelineSteps: PipelineStep[] }>;
    archivosSubidos: Array<{ nombre: string; lineasTotales?: number; lineasValidas?: number; porcentajeValido?: number; errores?: string }>;
    sessions: Array<{ id: string; startTime: string; endTime?: string; status: string; counts: Record<string, number> }>;
    expectedVsActual: FileTrailExpectedVsActual | null;
    summary: {
        hasJob: boolean;
        hasFileState: boolean;
        hasProcessingEvents: boolean;
        hasPipelineSteps: boolean;
        hasArchivosSubidos: boolean;
        hasSessions: boolean;
        hasExpectedVsActual: boolean;
        trailComplete: boolean;
    };
}

interface ExpectedVsActualRow {
    id: string;
    vehicle: { id: string; name: string; identifier: string } | null;
    date: string;
    matchStatus: MatchStatus | string;
    expectedFiles: Record<string, boolean>;
    actualFiles: Record<string, string | null>;
    missingTypes: string[];
    extraTypes: string[];
    session: { id: string; startTime: string; endTime: string; status: string } | null;
    notes?: string;
}

interface ExpectedVsActualResponse {
    items: ExpectedVsActualRow[];
    pagination: { page: number; limit: number; total: number; totalPages: number };
    matchStatusSummary: Record<string, number>;
}

// ─── Helpers de color ────────────────────────────────────────────────────────

function jobStatusColor(status: string): ChipProps['color'] {
    switch (status) {
        case 'COMPLETED': return 'success';
        case 'FAILED':    return 'error';
        case 'PENDING':   return 'warning';
        case 'PROCESSING': return 'info';
        default:          return 'default';
    }
}

function matchStatusColor(status: string): ChipProps['color'] {
    switch (status) {
        case 'FULL_MATCH':   return 'success';
        case 'PARTIAL':      return 'warning';
        case 'MISSING_ALL':  return 'error';
        case 'UNEXPECTED':   return 'secondary';
        default:             return 'default';
    }
}

function stepStatusColor(status: string): string {
    switch (status.toUpperCase()) {
        case 'COMPLETED':
        case 'SUCCESS':  return 'text-green-600';
        case 'FAILED':
        case 'ERROR':    return 'text-red-600';
        case 'PENDING':  return 'text-yellow-600';
        case 'PROCESSING': return 'text-blue-600';
        default:         return 'text-gray-500';
    }
}

function formatMs(ms?: number): string {
    if (ms === undefined || ms === null) return '—';
    if (ms < 1000) return `${ms}ms`;
    return `${(ms / 1000).toFixed(1)}s`;
}

function formatDate(iso?: string): string {
    if (!iso) return '—';
    try {
        return new Date(iso).toLocaleString('es-ES', {
            day: '2-digit', month: '2-digit', year: '2-digit',
            hour: '2-digit', minute: '2-digit',
        });
    } catch {
        return iso;
    }
}

// ─── Sub-componente: Stats Bar ────────────────────────────────────────────────

interface StatsBarProps {
    stats: PipelineStatusResponse['stats'];
}

const StatsBar: React.FC<StatsBarProps> = ({ stats }) => (
    <div className="grid grid-cols-3 gap-2 mb-4 sm:grid-cols-6">
        {[
            { label: 'Total',      value: stats.total,      cls: 'bg-gray-100' },
            { label: 'Pending',    value: stats.pending,    cls: 'bg-yellow-50' },
            { label: 'Processing', value: stats.processing, cls: 'bg-blue-50' },
            { label: 'Completed',  value: stats.completed,  cls: 'bg-green-50' },
            { label: 'Failed',     value: stats.failed,     cls: 'bg-red-50' },
            { label: 'Done %',     value: `${stats.completionRate ?? 0}%`, cls: 'bg-gray-50' },
        ].map(({ label, value, cls }) => (
            <div key={label} className={`rounded p-3 text-center ${cls}`}>
                <div className="text-xl font-bold text-gray-800">{value}</div>
                <div className="text-xs text-gray-500 mt-0.5">{label}</div>
            </div>
        ))}
    </div>
);

// ─── Sub-componente: Trail Summary Checkmarks ─────────────────────────────────

interface TrailSummaryProps {
    summary: FileTrail['summary'];
    trailComplete: boolean;
}

const TrailSummary: React.FC<TrailSummaryProps> = ({ summary, trailComplete }) => {
    const items: { key: keyof FileTrail['summary']; label: string }[] = [
        { key: 'hasJob',              label: 'Job detectado' },
        { key: 'hasFileState',        label: 'FileState' },
        { key: 'hasProcessingEvents',  label: 'ProcessingEvent' },
        { key: 'hasPipelineSteps',    label: 'PipelineSteps' },
        { key: 'hasArchivosSubidos',    label: 'ArchivoSubido' },
        { key: 'hasSessions',         label: 'Sessions' },
        { key: 'hasExpectedVsActual', label: 'Expected vs Actual' },
    ];

    return (
        <div className="mb-4">
            <div className="flex items-center gap-2 mb-2">
                <Typography variant="subtitle2" className="font-semibold">
                    Trail
                </Typography>
                {trailComplete
                    ? <Chip label="COMPLETO" color="success" size="small" />
                    : <Chip label="INCOMPLETO" color="error" size="small" />
                }
            </div>
            <div className="flex flex-wrap gap-2">
                {items.map(({ key, label }) => (
                    <div
                        key={key}
                        className={`flex items-center gap-1 text-xs px-2 py-1 rounded border ${
                            summary[key] ? 'border-green-300 bg-green-50 text-green-700' : 'border-red-300 bg-red-50 text-red-700'
                        }`}
                    >
                        {summary[key]
                            ? <CheckCircleIcon fontSize="inherit" />
                            : <CancelIcon fontSize="inherit" />
                        }
                        {label}
                    </div>
                ))}
            </div>
        </div>
    );
};

// ─── Sub-componente: File Trail Timeline ──────────────────────────────────────

interface FileTrailPanelProps {
    jobId: string;
    token: string;
    onClose: () => void;
}

const FileTrailPanel: React.FC<FileTrailPanelProps> = ({ jobId, token, onClose }) => {
    const [trail, setTrail] = useState<FileTrail | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        let cancelled = false;

        const load = async () => {
            setLoading(true);
            setError(null);
            try {
                const resp = await axios.get<{ data: FileTrail }>(
                    INGESTION_ENDPOINTS.FILE_TRAIL(jobId),
                    { headers: { Authorization: `Bearer ${token}` } }
                );
                if (!cancelled) setTrail(resp.data as unknown as FileTrail);
            } catch (err) {
                if (!cancelled) {
                    logger.error('FileTrailPanel: error fetching trail', { jobId, err });
                    setError('No se pudo cargar el trail del archivo.');
                }
            } finally {
                if (!cancelled) setLoading(false);
            }
        };

        load();
        return () => { cancelled = true; };
    }, [jobId, token]);

    if (loading) {
        return (
            <div className="flex justify-center py-8">
                <CircularProgress size={28} />
            </div>
        );
    }

    if (error || !trail) {
        return (
            <div className="text-red-600 text-sm py-4">
                {error ?? 'Sin datos.'}
            </div>
        );
    }

    return (
        <div className="mt-4 p-4 border rounded bg-gray-50">
            <div className="flex justify-between items-center mb-3">
                <Typography variant="subtitle1" className="font-semibold">
                    Trail: {jobId}
                </Typography>
                <button
                    onClick={onClose}
                    className="text-xs text-gray-500 hover:text-gray-700 underline"
                >
                    Cerrar
                </button>
            </div>

            <TrailSummary summary={trail.summary} trailComplete={trail.summary.trailComplete} />

            {/* Timeline vertical */}
            <ol className="relative border-l border-gray-300 ml-3 space-y-4">

                {/* 1. Job detectado */}
                <TimelineItem
                    done={trail.summary.hasJob}
                    title="Job detectado"
                    detail={trail.job?.detectedAt ? `Detectado: ${formatDate(trail.job.detectedAt)}` : undefined}
                />

                {/* 2. FileState */}
                <TimelineItem
                    done={trail.summary.hasFileState}
                    title="FileState"
                    detail={trail.fileState?.processingStatus}
                />

                {/* 3. ProcessingEvent */}
                <TimelineItem
                    done={trail.summary.hasProcessingEvents}
                    title="ProcessingEvent"
                    detail={trail.processingEvents.length > 0
                        ? `${trail.processingEvents[0].status} — ${formatMs(trail.processingEvents[0].processingTime)}`
                        : undefined
                    }
                />

                {/* 4. PipelineSteps */}
                <TimelineItem
                    done={trail.summary.hasPipelineSteps}
                    title="Pipeline Steps"
                >
                    {trail.processingEvents.length > 0 && trail.processingEvents[0].pipelineSteps.length > 0 && (
                        <div className="mt-1 space-y-1">
                            {trail.processingEvents[0].pipelineSteps.map((step: PipelineStep, idx: number) => (
                                <div key={idx} className="flex items-center gap-2 text-xs">
                                    <span className="font-medium w-40 truncate">{step.phase}</span>
                                    <span className={stepStatusColor(step.status)}>{step.status}</span>
                                    <span className="text-gray-400">{formatMs(step.durationMs)}</span>
                                </div>
                            ))}
                        </div>
                    )}
                </TimelineItem>

                {/* 5. ArchivoSubido */}
                <TimelineItem
                    done={trail.summary.hasArchivosSubidos}
                    title="Archivo Subido"
                    detail={trail.archivosSubidos.length > 0
                        ? `${(trail.archivosSubidos[0].lineasTotales ?? 0).toLocaleString()} líneas — ${(trail.archivosSubidos[0].lineasValidas ?? 0).toLocaleString()} válidas (${trail.archivosSubidos[0].porcentajeValido ?? 0}%)`
                        : undefined
                    }
                />

                {/* 6. Sessions */}
                <TimelineItem
                    done={trail.summary.hasSessions}
                    title="Sesiones creadas"
                    detail={trail.sessions.length > 0
                        ? [
                            `${trail.sessions.length} sesión/es`,
                            trail.sessions[0]?.startTime ? `Inicio: ${formatDate(trail.sessions[0].startTime)}` : null,
                            trail.sessions[0]?.endTime   ? `Fin: ${formatDate(trail.sessions[0].endTime)}`     : null,
                          ].filter(Boolean).join(' · ')
                        : undefined
                    }
                >
                    {trail.sessions.length > 0 && (
                        <div className="mt-1 flex flex-wrap gap-1">
                            {trail.sessions.map(s => (
                                <span key={s.id} className="text-xs bg-blue-50 text-blue-700 px-1.5 py-0.5 rounded">
                                    {s.status} · {Object.entries(s.counts).map(([k, v]) => `${k}:${v}`).join(' ')}
                                </span>
                            ))}
                        </div>
                    )}
                </TimelineItem>

                {/* 7. Expected vs Actual */}
                <TimelineItem
                    done={trail.summary.hasExpectedVsActual}
                    title="Expected vs Actual"
                    detail={trail.expectedVsActual
                        ? trail.expectedVsActual.matchStatus
                        : undefined
                    }
                >
                    {trail.expectedVsActual?.missingTypes && trail.expectedVsActual.missingTypes.length > 0 && (
                        <div className="mt-1">
                            <span className="text-xs text-red-600">
                                Faltantes: {trail.expectedVsActual.missingTypes.join(', ')}
                            </span>
                        </div>
                    )}
                </TimelineItem>
            </ol>
        </div>
    );
};

// ─── Sub-componente: Timeline Item ────────────────────────────────────────────

interface TimelineItemProps {
    done: boolean;
    title: string;
    detail?: string;
    children?: React.ReactNode;
}

const TimelineItem: React.FC<TimelineItemProps> = ({ done, title, detail, children }) => (
    <li className="ml-4">
        <div
            className={`absolute -left-1.5 mt-1 w-3 h-3 rounded-full border-2 border-white ${
                done ? 'bg-green-500' : 'bg-red-400'
            }`}
        />
        <div className={!done ? 'opacity-60' : ''}>
            <p className={`text-sm font-medium ${done ? 'text-gray-800' : 'text-red-600'}`}>
                {title}
                {!done && <span className="ml-2 text-xs text-red-400">(ausente)</span>}
            </p>
            {detail && <p className="text-xs text-gray-500 mt-0.5">{detail}</p>}
            {children}
        </div>
    </li>
);

// ─── Tab 1: Pipeline Status ───────────────────────────────────────────────────

interface PipelineStatusTabProps {
    token: string;
}

const PipelineStatusTab: React.FC<PipelineStatusTabProps> = ({ token }) => {
    const [data, setData] = useState<PipelineStatusResponse | null>(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [selectedJobId, setSelectedJobId] = useState<string | null>(null);

    // Filtros
    const [statusFilter, setStatusFilter] = useState<string>('ALL');
    const [fileTypeFilter, setFileTypeFilter] = useState<string>('ALL');
    const [vehicleId, setVehicleId] = useState('');
    const [dateFrom, setDateFrom] = useState('');
    const [dateTo, setDateTo] = useState('');
    const [failedOnly, setFailedOnly] = useState(false);
    const [incomplete, setIncomplete] = useState(false);

    // Paginación
    const [page, setPage] = useState(0);
    const [rowsPerPage, setRowsPerPage] = useState(25);

    const fetchData = useCallback(async () => {
        setLoading(true);
        setError(null);
        try {
            const params = new URLSearchParams();
            if (statusFilter !== 'ALL') params.set('status', statusFilter);
            if (fileTypeFilter !== 'ALL') params.set('fileType', fileTypeFilter);
            if (vehicleId.trim()) params.set('vehicleId', vehicleId.trim());
            if (dateFrom) params.set('dateFrom', dateFrom);
            if (dateTo) params.set('dateTo', dateTo);
            if (failedOnly) params.set('failedOnly', 'true');
            if (incomplete) params.set('incomplete', 'true');
            params.set('page', String(page + 1));
            params.set('limit', String(rowsPerPage));

            const url = `${INGESTION_ENDPOINTS.PIPELINE_STATUS}?${params.toString()}`;
            const resp = await axios.get<PipelineStatusResponse>(url, {
                headers: { Authorization: `Bearer ${token}` },
            });
            setData(resp.data);
        } catch (err) {
            logger.error('PipelineStatusTab: fetch error', { err });
            setError('Error al cargar el estado del pipeline.');
        } finally {
            setLoading(false);
        }
    }, [token, statusFilter, fileTypeFilter, vehicleId, dateFrom, dateTo, failedOnly, incomplete, page, rowsPerPage]);

    useEffect(() => {
        fetchData();
    }, [fetchData]);

    const handleRowClick = (jobId: string) => {
        setSelectedJobId(prev => prev === jobId ? null : jobId);
    };

    return (
        <div>
            {/* Filtros */}
            <div className="flex flex-wrap gap-3 mb-4 items-end">
                <FormControl size="small" sx={{ minWidth: 130 }}>
                    <InputLabel>Status</InputLabel>
                    <Select
                        value={statusFilter}
                        label="Status"
                        onChange={(e: SelectChangeEvent) => { setStatusFilter(e.target.value); setPage(0); }}
                    >
                        {['ALL', 'PENDING', 'PROCESSING', 'COMPLETED', 'FAILED'].map(s => (
                            <MenuItem key={s} value={s}>{s}</MenuItem>
                        ))}
                    </Select>
                </FormControl>

                <FormControl size="small" sx={{ minWidth: 140 }}>
                    <InputLabel>Tipo archivo</InputLabel>
                    <Select
                        value={fileTypeFilter}
                        label="Tipo archivo"
                        onChange={(e: SelectChangeEvent) => { setFileTypeFilter(e.target.value); setPage(0); }}
                    >
                        {['ALL', 'GPS', 'ESTABILIDAD', 'ROTATIVO'].map(t => (
                            <MenuItem key={t} value={t}>{t}</MenuItem>
                        ))}
                    </Select>
                </FormControl>

                <TextField
                    size="small"
                    label="Vehículo ID"
                    value={vehicleId}
                    onChange={e => { setVehicleId(e.target.value); setPage(0); }}
                    sx={{ width: 130 }}
                />

                <TextField
                    size="small"
                    label="Desde"
                    type="date"
                    value={dateFrom}
                    onChange={e => { setDateFrom(e.target.value); setPage(0); }}
                    InputLabelProps={{ shrink: true }}
                    sx={{ width: 140 }}
                />

                <TextField
                    size="small"
                    label="Hasta"
                    type="date"
                    value={dateTo}
                    onChange={e => { setDateTo(e.target.value); setPage(0); }}
                    InputLabelProps={{ shrink: true }}
                    sx={{ width: 140 }}
                />

                <FormControlLabel
                    control={
                        <Switch
                            checked={failedOnly}
                            size="small"
                            onChange={e => { setFailedOnly(e.target.checked); setPage(0); }}
                        />
                    }
                    label={<span className="text-sm">Solo fallidos</span>}
                />

                <FormControlLabel
                    control={
                        <Switch
                            checked={incomplete}
                            size="small"
                            onChange={e => { setIncomplete(e.target.checked); setPage(0); }}
                        />
                    }
                    label={<span className="text-sm">Incompletos</span>}
                />

                <Tooltip title="Recargar">
                    <IconButton onClick={fetchData} size="small" disabled={loading}>
                        {loading ? <CircularProgress size={16} /> : <RefreshIcon fontSize="small" />}
                    </IconButton>
                </Tooltip>
            </div>

            {/* Stats */}
            {data?.stats && <StatsBar stats={data.stats} />}

            {/* Error */}
            {error && (
                <Typography color="error" variant="body2" className="mb-2">{error}</Typography>
            )}

            {/* Tabla */}
            <TableContainer component={Paper} variant="outlined">
                <Table size="small">
                    <TableHead>
                        <TableRow sx={{ bgcolor: 'grey.100' }}>
                            <TableCell>Archivo</TableCell>
                            <TableCell>Tipo</TableCell>
                            <TableCell>Estado</TableCell>
                            <TableCell>Vehículo</TableCell>
                            <TableCell>Detectado</TableCell>
                            <TableCell>Completado</TableCell>
                            <TableCell>Tiempo</TableCell>
                            <TableCell>Falló en</TableCell>
                            <TableCell align="center">Trail</TableCell>
                        </TableRow>
                    </TableHead>
                    <TableBody>
                        {loading && !data && (
                            <TableRow>
                                <TableCell colSpan={9} align="center" sx={{ py: 4 }}>
                                    <CircularProgress size={24} />
                                </TableCell>
                            </TableRow>
                        )}
                        {!loading && data?.items?.length === 0 && (
                            <TableRow>
                                <TableCell colSpan={9} align="center" sx={{ py: 3 }}>
                                    <Typography variant="body2" color="textSecondary">
                                        Sin resultados
                                    </Typography>
                                </TableCell>
                            </TableRow>
                        )}
                        {data?.items?.map(job => (
                            <React.Fragment key={job.id}>
                                <TableRow
                                    hover
                                    selected={selectedJobId === job.id}
                                    onClick={() => handleRowClick(job.id)}
                                    sx={{ cursor: 'pointer' }}
                                >
                                    <TableCell>
                                        <Tooltip title={job.fileName}>
                                            <span className="max-w-[180px] block truncate text-sm">
                                                {job.fileName}
                                            </span>
                                        </Tooltip>
                                    </TableCell>
                                    <TableCell>
                                        <span className="text-xs text-gray-600">{job.fileType}</span>
                                    </TableCell>
                                    <TableCell>
                                        <Chip
                                            label={job.status}
                                            color={jobStatusColor(job.status)}
                                            size="small"
                                        />
                                    </TableCell>
                                    <TableCell>
                                        <span className="text-xs">{job.vehicle?.name || job.vehicle?.id || '—'}</span>
                                    </TableCell>
                                    <TableCell>
                                        <span className="text-xs">{formatDate(job.detectedAt)}</span>
                                    </TableCell>
                                    <TableCell>
                                        <span className="text-xs">{formatDate(job.completedAt)}</span>
                                    </TableCell>
                                    <TableCell>
                                        <span className="text-xs">{formatMs(job.processingTime)}</span>
                                    </TableCell>
                                    <TableCell>
                                        {job.failedAtPhase
                                            ? <span className="text-xs text-red-600">{job.failedAtPhase}</span>
                                            : <span className="text-xs text-gray-400">—</span>
                                        }
                                    </TableCell>
                                    <TableCell align="center">
                                        {job.trailComplete
                                            ? <CheckCircleIcon fontSize="small" sx={{ color: 'success.main' }} />
                                            : <CancelIcon fontSize="small" sx={{ color: 'error.main' }} />
                                        }
                                    </TableCell>
                                </TableRow>

                                {/* Panel de trail inline */}
                                {selectedJobId === job.id && (
                                    <TableRow>
                                        <TableCell colSpan={9} sx={{ p: 0, bgcolor: 'grey.50' }}>
                                            <div className="px-4 pb-4">
                                                <FileTrailPanel
                                                    jobId={job.id}
                                                    token={token}
                                                    onClose={() => setSelectedJobId(null)}
                                                />
                                            </div>
                                        </TableCell>
                                    </TableRow>
                                )}
                            </React.Fragment>
                        ))}
                    </TableBody>
                </Table>
            </TableContainer>

            {data && (
                <TablePagination
                    component="div"
                    count={data.pagination.total}
                    page={page}
                    rowsPerPage={rowsPerPage}
                    onPageChange={(_, newPage) => setPage(newPage)}
                    onRowsPerPageChange={e => { setRowsPerPage(parseInt(e.target.value, 10)); setPage(0); }}
                    rowsPerPageOptions={[10, 25, 50, 100]}
                    labelRowsPerPage="Filas:"
                />
            )}
        </div>
    );
};

// ─── Tab 2: File Trail standalone (cuando no viene de una fila) ───────────────

interface FileTrailTabProps {
    token: string;
}

const FileTrailTab: React.FC<FileTrailTabProps> = ({ token }) => {
    const [jobId, setJobId] = useState('');
    const [submittedJobId, setSubmittedJobId] = useState<string | null>(null);

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        const trimmed = jobId.trim();
        if (trimmed) setSubmittedJobId(trimmed);
    };

    return (
        <div>
            <form onSubmit={handleSubmit} className="flex gap-2 items-center mb-4">
                <TextField
                    size="small"
                    label="Job ID"
                    value={jobId}
                    onChange={e => setJobId(e.target.value)}
                    sx={{ width: 320 }}
                    placeholder="Ingresá el jobId del archivo"
                />
                <button
                    type="submit"
                    className="px-3 py-1.5 text-sm bg-blue-600 text-white rounded hover:bg-blue-700 disabled:opacity-50"
                    disabled={!jobId.trim()}
                >
                    Ver trail
                </button>
            </form>

            {submittedJobId && (
                <FileTrailPanel
                    jobId={submittedJobId}
                    token={token}
                    onClose={() => setSubmittedJobId(null)}
                />
            )}

            {!submittedJobId && (
                <Typography variant="body2" color="textSecondary">
                    Ingresá un Job ID o seleccioná una fila en la pestaña Pipeline Status.
                </Typography>
            )}
        </div>
    );
};

// ─── Tab 3: Expected vs Actual ────────────────────────────────────────────────

interface ExpectedVsActualTabProps {
    token: string;
}

const ExpectedVsActualTab: React.FC<ExpectedVsActualTabProps> = ({ token }) => {
    const [data, setData] = useState<ExpectedVsActualResponse | null>(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const [vehicleId, setVehicleId] = useState('');
    const [dateFrom, setDateFrom] = useState('');
    const [dateTo, setDateTo] = useState('');
    const [matchStatusFilter, setMatchStatusFilter] = useState<string>('ALL');
    const [page, setPage] = useState(0);
    const [rowsPerPage, setRowsPerPage] = useState(25);

    const fetchData = useCallback(async () => {
        setLoading(true);
        setError(null);
        try {
            const params = new URLSearchParams();
            if (vehicleId.trim()) params.set('vehicleId', vehicleId.trim());
            if (dateFrom) params.set('dateFrom', dateFrom);
            if (dateTo) params.set('dateTo', dateTo);
            if (matchStatusFilter !== 'ALL') params.set('matchStatus', matchStatusFilter);
            params.set('page', String(page + 1));
            params.set('limit', String(rowsPerPage));

            const url = `${INGESTION_ENDPOINTS.EXPECTED_VS_ACTUAL}?${params.toString()}`;
            const resp = await axios.get<ExpectedVsActualResponse>(url, {
                headers: { Authorization: `Bearer ${token}` },
            });
            setData(resp.data);
        } catch (err) {
            logger.error('ExpectedVsActualTab: fetch error', { err });
            setError('Error al cargar los datos de Expected vs Actual.');
        } finally {
            setLoading(false);
        }
    }, [token, vehicleId, dateFrom, dateTo, matchStatusFilter, page, rowsPerPage]);

    useEffect(() => {
        fetchData();
    }, [fetchData]);

    const MATCH_STATUSES = ['ALL', 'FULL_MATCH', 'PARTIAL', 'MISSING_ALL', 'UNEXPECTED'];

    return (
        <div>
            {/* Filtros */}
            <div className="flex flex-wrap gap-3 mb-4 items-end">
                <TextField
                    size="small"
                    label="Vehículo ID"
                    value={vehicleId}
                    onChange={e => { setVehicleId(e.target.value); setPage(0); }}
                    sx={{ width: 140 }}
                />
                <TextField
                    size="small"
                    label="Desde"
                    type="date"
                    value={dateFrom}
                    onChange={e => { setDateFrom(e.target.value); setPage(0); }}
                    InputLabelProps={{ shrink: true }}
                    sx={{ width: 140 }}
                />
                <TextField
                    size="small"
                    label="Hasta"
                    type="date"
                    value={dateTo}
                    onChange={e => { setDateTo(e.target.value); setPage(0); }}
                    InputLabelProps={{ shrink: true }}
                    sx={{ width: 140 }}
                />
                <FormControl size="small" sx={{ minWidth: 150 }}>
                    <InputLabel>Match status</InputLabel>
                    <Select
                        value={matchStatusFilter}
                        label="Match status"
                        onChange={(e: SelectChangeEvent) => { setMatchStatusFilter(e.target.value); setPage(0); }}
                    >
                        {MATCH_STATUSES.map(s => (
                            <MenuItem key={s} value={s}>{s}</MenuItem>
                        ))}
                    </Select>
                </FormControl>

                <Tooltip title="Recargar">
                    <IconButton onClick={fetchData} size="small" disabled={loading}>
                        {loading ? <CircularProgress size={16} /> : <RefreshIcon fontSize="small" />}
                    </IconButton>
                </Tooltip>
            </div>

            {/* Summary chips */}
            {data?.matchStatusSummary && (
                <div className="flex flex-wrap gap-2 mb-4">
                    {Object.entries(data.matchStatusSummary).map(([status, count]) => (
                        <Chip
                            key={status}
                            label={`${status}: ${count}`}
                            color={matchStatusColor(status)}
                            size="small"
                            variant="outlined"
                        />
                    ))}
                </div>
            )}

            {error && (
                <Typography color="error" variant="body2" className="mb-2">{error}</Typography>
            )}

            <TableContainer component={Paper} variant="outlined">
                <Table size="small">
                    <TableHead>
                        <TableRow sx={{ bgcolor: 'grey.100' }}>
                            <TableCell>Vehículo</TableCell>
                            <TableCell>Fecha</TableCell>
                            <TableCell>Estado</TableCell>
                            <TableCell>Esperados</TableCell>
                            <TableCell>Recibidos</TableCell>
                            <TableCell>Faltantes</TableCell>
                            <TableCell>Sesión</TableCell>
                        </TableRow>
                    </TableHead>
                    <TableBody>
                        {loading && !data && (
                            <TableRow>
                                <TableCell colSpan={7} align="center" sx={{ py: 4 }}>
                                    <CircularProgress size={24} />
                                </TableCell>
                            </TableRow>
                        )}
                        {!loading && data?.items?.length === 0 && (
                            <TableRow>
                                <TableCell colSpan={7} align="center" sx={{ py: 3 }}>
                                    <Typography variant="body2" color="textSecondary">
                                        Sin resultados
                                    </Typography>
                                </TableCell>
                            </TableRow>
                        )}
                        {data?.items?.map((row, idx) => (
                            <TableRow key={`${row.id}-${idx}`} hover>
                                <TableCell>
                                    <span className="text-sm">{row.vehicle?.name || row.vehicle?.id || '—'}</span>
                                </TableCell>
                                <TableCell>
                                    <span className="text-xs">{row.date}</span>
                                </TableCell>
                                <TableCell>
                                    <Chip
                                        label={row.matchStatus}
                                        color={matchStatusColor(row.matchStatus)}
                                        size="small"
                                    />
                                </TableCell>
                                <TableCell>
                                    <span className="text-xs text-gray-600">
                                        {row.expectedFiles ? Object.keys(row.expectedFiles).join(', ') : '—'}
                                    </span>
                                </TableCell>
                                <TableCell>
                                    <span className="text-xs text-gray-600">
                                        {row.actualFiles ? Object.entries(row.actualFiles).filter(([, v]) => v).map(([k]) => k).join(', ') || '—' : '—'}
                                    </span>
                                </TableCell>
                                <TableCell>
                                    {row.missingTypes?.length > 0
                                        ? (
                                            <div className="flex flex-wrap gap-1">
                                                {row.missingTypes.map(t => (
                                                    <span key={t} className="text-xs text-red-600 bg-red-50 px-1 rounded">
                                                        {t}
                                                    </span>
                                                ))}
                                            </div>
                                        )
                                        : <span className="text-xs text-gray-400">—</span>
                                    }
                                </TableCell>
                                <TableCell>
                                    {row.session
                                        ? (
                                            <span className="text-xs text-blue-600">
                                                {row.session.status} · {new Date(row.session.startTime).toLocaleTimeString()}
                                            </span>
                                        )
                                        : <span className="text-xs text-gray-400">—</span>
                                    }
                                </TableCell>
                            </TableRow>
                        ))}
                    </TableBody>
                </Table>
            </TableContainer>

            {data && (
                <TablePagination
                    component="div"
                    count={data.pagination.total}
                    page={page}
                    rowsPerPage={rowsPerPage}
                    onPageChange={(_, newPage) => setPage(newPage)}
                    onRowsPerPageChange={e => { setRowsPerPage(parseInt(e.target.value, 10)); setPage(0); }}
                    rowsPerPageOptions={[10, 25, 50, 100]}
                    labelRowsPerPage="Filas:"
                />
            )}
        </div>
    );
};

// ─── Página principal ─────────────────────────────────────────────────────────

const PipelineAuditPage: React.FC = () => {
    const { user } = useAuth();
    const [activeTab, setActiveTab] = useState(0);

    const token = localStorage.getItem('token') ?? '';

    if (!user) {
        return (
            <div className="flex justify-center items-center h-64">
                <CircularProgress />
            </div>
        );
    }

    return (
        <div className="p-4">
            <div className="mb-4">
                <Typography variant="h5" className="font-bold text-gray-800">
                    Pipeline Audit
                </Typography>
                <Typography variant="body2" color="textSecondary">
                    Trazabilidad completa del pipeline de ingesta de archivos
                </Typography>
            </div>

            <Paper variant="outlined">
                <Tabs
                    value={activeTab}
                    onChange={(_, v: number) => setActiveTab(v)}
                    sx={{ borderBottom: 1, borderColor: 'divider', px: 2 }}
                >
                    <Tab label="Pipeline Status" />
                    <Tab label="File Trail" />
                    <Tab label="Expected vs Actual" />
                </Tabs>

                <div className="p-4">
                    {activeTab === 0 && <PipelineStatusTab token={token} />}
                    {activeTab === 1 && <FileTrailTab token={token} />}
                    {activeTab === 2 && <ExpectedVsActualTab token={token} />}
                </div>
            </Paper>
        </div>
    );
};

export default PipelineAuditPage;
