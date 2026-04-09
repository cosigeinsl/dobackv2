/**
 * Pipeline Audit Dashboard — Ingestion Status (v3)
 *
 * Consume /api/processing-tracking/* con soporte completo:
 *  - Date range filtering (presets + custom)
 *  - Server-side pagination
 *  - Filters: vehicle, status, fileType
 *  - Group-level view by metadata.groupKey
 *  - Per-phase timing in expanded detail
 *  - Recharts trends (hourly + daily)
 *  - Vehicle performance cards
 *  - Health assessment
 *
 * Auto-refresh cada 30s.
 */

import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import ButtonGroup from '@mui/material/ButtonGroup';
import Chip from '@mui/material/Chip';
import CircularProgress from '@mui/material/CircularProgress';
import Collapse from '@mui/material/Collapse';
import Container from '@mui/material/Container';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import Divider from '@mui/material/Divider';
import FormControl from '@mui/material/FormControl';
import Grid from '@mui/material/Grid';
import IconButton from '@mui/material/IconButton';
import InputLabel from '@mui/material/InputLabel';
import LinearProgress from '@mui/material/LinearProgress';
import MenuItem from '@mui/material/MenuItem';
import Paper from '@mui/material/Paper';
import Select from '@mui/material/Select';
import Snackbar from '@mui/material/Snackbar';
import Stack from '@mui/material/Stack';
import Step from '@mui/material/Step';
import StepLabel from '@mui/material/StepLabel';
import Stepper from '@mui/material/Stepper';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TablePagination from '@mui/material/TablePagination';
import TableRow from '@mui/material/TableRow';
import TextField from '@mui/material/TextField';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import RefreshIcon from '@mui/icons-material/Refresh';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import ExpandLessIcon from '@mui/icons-material/ExpandLess';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import ErrorIcon from '@mui/icons-material/Error';
import WarningIcon from '@mui/icons-material/Warning';
import DirectionsCarIcon from '@mui/icons-material/DirectionsCar';
import FolderIcon from '@mui/icons-material/Folder';
import DownloadIcon from '@mui/icons-material/Download';
import FileDownloadIcon from '@mui/icons-material/FileDownload';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import jsPDF from 'jspdf';
import 'jspdf-autotable';
import { exportToExcel } from '../../utils/excelExport';
import { logger } from '../../utils/logger';
import {
    BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip,
    ResponsiveContainer, Legend, AreaChart, Area, Line
} from 'recharts';
import {
    CorrelationStats,
    DashboardFilters,
    IncidentByType,
    IncidentsResponse,
    PaginatedEventsResponse,
    PhaseTimings,
    ProcessingEstadisticas,
    ProcessingEventDTO,
    ProcessingHealth,
    ProcessingMetadata,
    ProcessingProblem,
    ProcessingStats,
    ProcessingStatus,
    ProcessingFileType,
    SeverityBreakdown,
    SpeedViolationDetail,
    SpeedViolationsData,
    StabilityEventDetail,
    processingTrackingApi
} from '../../api/processingTracking';

/* ─── Props ─── */
interface Props {
    organizationId?: string;
}

/* ─── Constants ─── */
const DEFAULT_PAGE_SIZE = 25;

const TH: React.CSSProperties & Record<string, unknown> = {
    background: '#0d47a1',
    fontWeight: 700,
    fontSize: '0.7rem',
    color: '#fff',
    py: 0.5,
    px: 1,
    whiteSpace: 'nowrap',
};

const ROAD_TYPE_LABELS: Record<string, string> = {
    AUTOPISTA_AUTOVIA: 'Autovía', AUTOPISTA_URBANA: 'Autopista urbana',
    CARRETERA_ARCEN_PAVIMENTADO: 'Carretera arcén pavimentado',
    CARRETERA_ARCEN_NO_PAVIMENTADO: 'Carretera arcén no pavimentado',
    CONVENCIONAL_SIN_SEPARACION: 'Carretera convencional',
    VIA_SIN_PAVIMENTAR: 'Vía sin pavimentar',
    motorway: 'Autopista', trunk: 'Vía rápida', primary: 'Primaria',
    secondary: 'Secundaria', tertiary: 'Terciaria', residential: 'Residencial',
    service: 'Servicio', unclassified: 'Sin clasificar',
    unknown: 'Desconocida', desconocida: 'Desconocida',
};
function translateRoadType(raw: string): string {
    return ROAD_TYPE_LABELS[raw] || raw.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
}

const PIPELINE_PHASES = ['ingestion', 'parsing', 'correlation', 'validation', 'result'] as const;
const PHASE_LABELS: Record<string, string> = {
    ingestion: 'Ingesta', parsing: 'Parsing', correlation: 'Correlación',
    validation: 'Validación', result: 'Resultado', failed: 'Error',
    'processing.parsing': 'Parsing', 'processing.correlation': 'Correlación'
};

const STATUS_COLORS: Record<ProcessingStatus, 'default' | 'info' | 'success' | 'error' | 'warning'> = {
    STARTED: 'warning', PROCESSING: 'info', COMPLETED: 'success', FAILED: 'error', SKIPPED: 'default'
};

const HEALTH_COLORS: Record<ProcessingHealth['status'], 'success' | 'warning' | 'error'> = {
    HEALTHY: 'success', WARNING: 'warning', CRITICAL: 'error'
};

const HEALTH_ICONS: Record<ProcessingHealth['status'], React.ReactNode> = {
    HEALTHY: <CheckCircleIcon color="success" />,
    WARNING: <WarningIcon color="warning" />,
    CRITICAL: <ErrorIcon color="error" />
};

const FILE_TYPE_COLORS: Record<string, string> = {
    CAN: '#2196f3', GPS: '#4caf50', ESTABILIDAD: '#ff9800', ROTATIVO: '#9c27b0'
};

type DatePreset = '24h' | '7d' | '30d' | '90d' | '6m' | '12m' | 'ytd' | 'custom';

const DATE_PRESETS: Array<{ key: DatePreset; label: string }> = [
    { key: '24h', label: '24h' },
    { key: '7d', label: '7 días' },
    { key: '30d', label: '30 días' },
    { key: '90d', label: '90 días' },
    { key: '6m', label: '6 meses' },
    { key: '12m', label: '12 meses' },
    { key: 'ytd', label: 'YTD' },
    { key: 'custom', label: 'Custom' }
];

/* ─── Helpers ─── */
function formatDuration(ms: number | null | undefined): string {
    if (!ms || ms <= 0) return '—';
    if (ms < 1000) return `${ms}ms`;
    if (ms < 60_000) return `${(ms / 1000).toFixed(1)}s`;
    return `${(ms / 60_000).toFixed(1)}min`;
}

function formatTimestamp(iso: string): string {
    try {
        return new Date(iso).toLocaleString('es-ES', {
            day: '2-digit', month: '2-digit', year: '2-digit',
            hour: '2-digit', minute: '2-digit', second: '2-digit'
        });
    } catch { return iso; }
}

function formatNumber(n: number): string {
    return n.toLocaleString('es-ES');
}

/**
 * Exporta los datos del pipeline a PDF usando jsPDF
 */
async function exportToPDF(
    events: ProcessingEventDTO[],
    stats: ProcessingStats | null,
    health: ProcessingHealth | null,
    dateRange: string
): Promise<void> {
    const doc = new jsPDF();
    let currentY = 20;
    
    // Title
    doc.setFontSize(18);
    doc.text('Pipeline de Ingesta - Estado', 14, currentY);
    currentY += 10;
    
    doc.setFontSize(10);
    doc.text(`Fecha de exportación: ${new Date().toLocaleString('es-ES')}`, 14, currentY);
    currentY += 6;
    doc.text(`Período: ${dateRange}`, 14, currentY);
    currentY += 6;
    
    if (health) {
        doc.text(`Estado: ${health.status}`, 14, currentY);
        currentY += 6;
    }
    currentY += 4;
    
    // Stats summary
    if (stats) {
        doc.setFontSize(12);
        doc.text('Resumen', 14, currentY);
        currentY += 8;
        
        doc.setFontSize(10);
        const statsData = [
            ['Total archivos', formatNumber(stats.totalFiles)],
            ['Exitosos', formatNumber(stats.successfulFiles)],
            ['Fallidos', formatNumber(stats.failedFiles)],
            ['Omitidos', formatNumber(stats.skippedFiles)],
            ['Tasa éxito', `${stats.successRate.toFixed(1)}%`],
            ['Puntos de datos', formatNumber(stats.totalDataPoints)]
        ];
        
        (doc as unknown as { autoTable: (options: unknown) => void }).autoTable({
            startY: currentY,
            head: [['Métrica', 'Valor']],
            body: statsData,
            theme: 'striped',
            headStyles: { fillColor: [13, 71, 161] }
        });
        
        // Get final Y from autoTable
        const table = doc as unknown as { lastAutoTable?: { finalY: number } };
        currentY = (table.lastAutoTable?.finalY || currentY) + 10;
    } else {
        currentY += 10;
    }
    
    // Events table
    doc.setFontSize(12);
    doc.text('Eventos de Procesamiento (top 50)', 14, currentY);
    currentY += 4;
    
    const tableData = events.slice(0, 50).map(evt => [
        evt.fileName.length > 25 ? evt.fileName.slice(0, 25) + '...' : evt.fileName,
        evt.status,
        evt.fileType,
        evt.vehicleName || evt.vehicleId?.slice(0, 8) || '—',
        formatNumber(evt.dataPointsProcessed ?? 0),
        formatDuration(evt.processingTime)
    ]);
    
    (doc as unknown as { autoTable: (options: unknown) => void }).autoTable({
        startY: currentY,
        head: [['Archivo', 'Estado', 'Tipo', 'Vehículo', 'Puntos', 'Tiempo']],
        body: tableData,
        theme: 'striped',
        headStyles: { fillColor: [13, 71, 161] },
        styles: { fontSize: 8 }
    });
    
    doc.save(`pipeline-status-${new Date().toISOString().split('T')[0]}.pdf`);
}

function getPhaseIndex(step?: string): number {
    if (!step) return -1;
    const normalized = step.replace('processing.', '');
    const idx = PIPELINE_PHASES.indexOf(normalized as typeof PIPELINE_PHASES[number]);
    return idx >= 0 ? idx : (step === 'failed' ? -1 : 0);
}

function getDateRange(preset: DatePreset): { startDate?: string; endDate?: string } {
    const now = new Date();
    
    if (preset === 'custom') return {};
    
    const ms = preset === '24h' ? 24 * 60 * 60 * 1000
        : preset === '7d' ? 7 * 24 * 60 * 60 * 1000
        : preset === '30d' ? 30 * 24 * 60 * 60 * 1000
        : preset === '90d' ? 90 * 24 * 60 * 60 * 1000
        : preset === '6m' ? 180 * 24 * 60 * 60 * 1000
        : preset === '12m' ? 365 * 24 * 60 * 60 * 1000
        : preset === 'ytd' ? new Date(now.getFullYear(), 0, 1).getTime() - now.getTime()
        : 0;
        
    return {
        startDate: new Date(now.getTime() - ms).toISOString(),
        endDate: now.toISOString()
    };
}

/* ─── Grouping ─── */
interface EventGroup {
    groupKey: string;
    events: ProcessingEventDTO[];
    status: 'ALL_OK' | 'PARTIAL' | 'ALL_FAILED' | 'IN_PROGRESS';
    totalDataPoints: number;
    totalProcessingTime: number;
    timestamp: string;
    vehicleName: string;
    fileCount: number;
    successCount: number;
}

function groupEventsByGroupKey(events: ProcessingEventDTO[]): EventGroup[] {
    const groups = new Map<string, ProcessingEventDTO[]>();
    const ungrouped: ProcessingEventDTO[] = [];

    for (const evt of events) {
        const gk = evt.metadata?.groupKey;
        if (gk) {
            const existing = groups.get(gk) || [];
            existing.push(evt);
            groups.set(gk, existing);
        } else {
            ungrouped.push(evt);
        }
    }

    const result: EventGroup[] = [];

    for (const [groupKey, evts] of groups) {
        const successCount = evts.filter(e => e.status === 'COMPLETED').length;
        const failedCount = evts.filter(e => e.status === 'FAILED').length;
        const inProgressCount = evts.filter(e => e.status === 'STARTED' || e.status === 'PROCESSING').length;

        let status: EventGroup['status'] = 'ALL_OK';
        if (inProgressCount > 0) status = 'IN_PROGRESS';
        else if (failedCount === evts.length) status = 'ALL_FAILED';
        else if (failedCount > 0) status = 'PARTIAL';

        result.push({
            groupKey,
            events: evts,
            status,
            totalDataPoints: evts.reduce((s, e) => s + (e.dataPointsProcessed ?? 0), 0),
            totalProcessingTime: Math.max(...evts.map(e => e.processingTime ?? 0)),
            timestamp: evts[0].timestamp,
            vehicleName: evts[0].vehicleName || evts[0].vehicleId?.slice(0, 8) || '—',
            fileCount: evts.length,
            successCount
        });
    }

    // Ungrouped events as single-event groups
    for (const evt of ungrouped) {
        result.push({
            groupKey: evt.id,
            events: [evt],
            status: evt.status === 'COMPLETED' ? 'ALL_OK' : evt.status === 'FAILED' ? 'ALL_FAILED' : 'IN_PROGRESS',
            totalDataPoints: evt.dataPointsProcessed ?? 0,
            totalProcessingTime: evt.processingTime ?? 0,
            timestamp: evt.timestamp,
            vehicleName: evt.vehicleName || evt.vehicleId?.slice(0, 8) || '—',
            fileCount: 1,
            successCount: evt.status === 'COMPLETED' ? 1 : 0
        });
    }

    return result;
}

const GROUP_STATUS_COLORS: Record<EventGroup['status'], 'success' | 'warning' | 'error' | 'info'> = {
    ALL_OK: 'success', PARTIAL: 'warning', ALL_FAILED: 'error', IN_PROGRESS: 'info'
};
const GROUP_STATUS_LABELS: Record<EventGroup['status'], string> = {
    ALL_OK: 'OK', PARTIAL: 'Parcial', ALL_FAILED: 'Fallido', IN_PROGRESS: 'En proceso'
};

/* ─── Sub-components ─── */

const StatCard: React.FC<{
    label: string; value: string | number; color?: string; subText?: string;
}> = ({ label, value, color, subText }) => (
    <Paper variant="outlined" sx={{ p: 2.5, height: '100%' }}>
        <Typography variant="caption" color="text.secondary" fontWeight={500}>{label}</Typography>
        <Typography variant="h4" fontWeight="bold" sx={{ color: color || 'text.primary' }}>{value}</Typography>
        {subText && <Typography variant="caption" color="text.secondary">{subText}</Typography>}
    </Paper>
);

const PipelineStepper: React.FC<{ step?: string; status: ProcessingStatus; timings?: PhaseTimings }> = ({ step, status, timings }) => {
    const activeIdx = getPhaseIndex(step);
    const isFailed = status === 'FAILED';

    return (
        <Stepper activeStep={isFailed ? activeIdx : activeIdx + 1} alternativeLabel sx={{ py: 1 }}>
            {PIPELINE_PHASES.map((phase, idx) => {
                const timing = timings?.[phase];
                return (
                    <Step key={phase} completed={!isFailed && idx <= activeIdx}>
                        <StepLabel
                            error={isFailed && idx === activeIdx}
                            optional={timing != null && timing > 0 ? (
                                <Typography variant="caption" color="text.secondary" sx={{ fontSize: '0.65rem' }}>
                                    {formatDuration(timing)}
                                </Typography>
                            ) : undefined}
                            sx={{ '& .MuiStepLabel-label': { fontSize: '0.7rem', mt: 0.5 } }}
                        >
                            {PHASE_LABELS[phase] || phase}
                        </StepLabel>
                    </Step>
                );
            })}
        </Stepper>
    );
};

/** Compact metric box */
const MetricBox: React.FC<{ label: string; value: string | number; color?: string }> = ({ label, value, color }) => (
    <Box sx={{ p: 1, bgcolor: 'action.hover', borderRadius: 1 }}>
        <Typography variant="caption" color="text.secondary" display="block">{label}</Typography>
        <Typography variant="body2" fontWeight={600} sx={{ color: color || 'text.primary' }}>
            {typeof value === 'number' ? formatNumber(value) : value}
        </Typography>
    </Box>
);

const PROBLEM_TYPE_LABELS: Record<string, { label: string; color: string }> = {
    INVALIDA_ESTRUCTURA: { label: 'Estructura inválida', color: '#f44336' },
    RECHAZADA_FILTRO_AUTOMATICO: { label: 'Rechazada por filtro', color: '#ff9800' }
};

/** Normalize event type names for display */
const EVENT_TYPE_LABELS: Record<string, string> = {
    CURVA_VELOCIDAD_EXCESIVA: 'Curva con velocidad excesiva',
    RIESGO_VUELCO: 'Riesgo de vuelco',
    MANIOBRA_BRUSCA: 'Maniobra brusca',
    INCLINACION_LATERAL_EXCESIVA: 'Inclinación lateral excesiva',
    VUELCO_FRONTAL_CRITICO: 'Vuelco frontal crítico',
    VUELCO_INMINENTE: 'Vuelco inminente',
    DERIVA_PELIGROSA_DERECHA: 'Deriva peligrosa derecha',
    DERIVA_PELIGROSA_IZQUIERDA: 'Deriva peligrosa izquierda',
    DERIVA_LATERAL_SIGNIFICATIVA: 'Deriva lateral significativa',
    CURVA_RAPIDA_DERECHA: 'Curva rápida derecha',
    CURVA_RAPIDA_IZQUIERDA: 'Curva rápida izquierda',
    ACELERACION_FUERTE: 'Aceleración fuerte',
    ZONA_INESTABLE: 'Zona inestable',
    CAMBIO_CARGA: 'Cambio de carga',
    vuelco_inminente: 'Vuelco inminente',
    transferencia_carga_critica: 'Transferencia de carga crítica',
    suspension_asimetrica: 'Suspensión asimétrica',
    rebote_severo: 'Rebote severo',
    curva_peligrosa: 'Curva peligrosa',
    frenada_emergencia: 'Frenada de emergencia',
    aceleracion_brusca: 'Aceleración brusca',
    IMPACTO_BACHE_SEVERO: 'Bache severo',
    IMPACTO_BACHE_MODERADO: 'Bache moderado',
    IMPACTO_BACHE_LEVE: 'Bache leve',
    limite_superado_velocidad: 'Exceso de velocidad',
};

/** Parses composite type "SEVERITY:tipo1,tipo2,..." into individual types */
function parseCompositeType(type: string): { primary: string; all: string[] } {
    if (type.includes(':')) {
        const afterColon = type.split(':').slice(1).join(':');
        const all = afterColon.split(',').map(t => t.trim()).filter(Boolean);
        return { primary: all[0] || type, all };
    }
    if (type.includes(',')) {
        const all = type.split(',').map(t => t.trim()).filter(Boolean);
        return { primary: all[0] || type, all };
    }
    return { primary: type, all: [type] };
}

function normalizeEventType(type: string): string {
    const { primary } = parseCompositeType(type);
    return EVENT_TYPE_LABELS[primary] || primary.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
}

const SEV_COLORS: Record<string, string> = { LEVE: '#4caf50', MODERADA: '#ff9800', GRAVE: '#f44336' };

const ROTATIVO_LABELS: Record<number, string> = { 0: 'Apagado', 1: 'Encendido' };

/** Drilldown table: shows individual incidents loaded from the API */
const IncidentsDrilldown: React.FC<{
    sessionIds: string[];
    severity?: string;
}> = ({ sessionIds, severity }) => {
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

const MetadataDetail: React.FC<{ meta: ProcessingMetadata; event: ProcessingEventDTO; onDebugSession?: (sessionId: string) => void }> = ({ meta, onDebugSession }) => {
    const sev = meta.severityBreakdown as SeverityBreakdown | undefined;
    const incidents = meta.incidentsByType as IncidentByType[] | undefined;
    const est = meta.estadisticas as ProcessingEstadisticas | undefined;
    const probs = meta.problemas as ProcessingProblem[] | undefined;
    const warns = meta.warnings as Array<string | { session?: number | null; message: string; startTime?: string; endTime?: string; filesInvolved?: string[] }> | undefined;
    const corrStats = meta.correlationStats as CorrelationStats | undefined;
    const spdViolationsStale = meta.speedViolations as SpeedViolationsData | undefined;
    const totalSeverity = sev ? sev.leve + sev.moderada + sev.grave : 0;

    // Compute fresh speed stats from the DB via incidents API
    const [freshSpeedStats, setFreshSpeedStats] = useState<SpeedViolationsData | null>(null);
    useEffect(() => {
        const sessionIds = meta.sessionIds as string[] | undefined;
        if (!sessionIds?.length) return;
        processingTrackingApi.getIncidents(sessionIds, { limit: 500 })
            .then(res => {
                const data = res?.data as unknown as IncidentsResponse;
                if (data?.speedViolations?.length) {
                    const violations = data.speedViolations;
                    const byRoadType: Record<string, number> = {};
                    let totalExcess = 0, maxExcess = 0, maxSpeed = 0;
                    for (const v of violations) {
                        const rt = v.roadType || 'desconocida';
                        byRoadType[rt] = (byRoadType[rt] || 0) + 1;
                        totalExcess += v.excess;
                        if (v.excess > maxExcess) maxExcess = v.excess;
                        if (v.speed > maxSpeed) maxSpeed = v.speed;
                    }
                    setFreshSpeedStats({
                        total: data.pagination?.totalSpeed ?? violations.length,
                        byRoadType,
                        avgExcess: Math.round(totalExcess / violations.length),
                        maxExcess: Math.round(maxExcess),
                        maxSpeed: Math.round(maxSpeed),
                    });
                } else if (data?.pagination?.totalSpeed === 0) {
                    setFreshSpeedStats({ total: 0, byRoadType: {}, avgExcess: 0, maxExcess: 0, maxSpeed: 0 });
                }
            })
            .catch(() => { /* fallback to stale data */ });
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [JSON.stringify(meta.sessionIds)]);
    const spdViolations = freshSpeedStats || spdViolationsStale;

    // Función para cargar datos crudos de sesión (usa callback del padre)
    const loadSessionRawData = (sessionId: string) => {
        if (onDebugSession) {
            onDebugSession(sessionId);
        }
    };

    // Group incidents by severity for drillable display
    const incidentsBySev = useMemo(() => {
        if (!incidents?.length) return null;
        const grouped: Record<string, Array<{ type: string; count: number }>> = { LEVE: [], MODERADA: [], GRAVE: [] };
        for (const inc of incidents) {
            const sevKey = (inc.severity || 'LEVE').toUpperCase();
            if (!grouped[sevKey]) grouped[sevKey] = [];
            grouped[sevKey].push({ type: inc.type, count: inc.count });
        }
        // Sort each group by count desc
        for (const key of Object.keys(grouped)) {
            grouped[key].sort((a, b) => b.count - a.count);
        }
        return grouped;
    }, [incidents]);

    const [expandedSev, setExpandedSev] = useState<Set<string>>(new Set());
    const toggleSev = (key: string) => {
        setExpandedSev(prev => {
            const next = new Set(prev);
            if (next.has(key)) next.delete(key); else next.add(key);
            return next;
        });
    };

    return (
        <Stack spacing={2}>
            {/* ── Severity Breakdown (drillable) ── */}
            {sev && totalSeverity > 0 && (
                <Box>
                    <Typography variant="subtitle2" fontWeight="bold" sx={{ mb: 1 }}>
                        Incidencias de estabilidad ({formatNumber(totalSeverity)} total)
                        {incidentsBySev && <Typography component="span" variant="caption" color="text.secondary"> — click para desglose</Typography>}
                    </Typography>
                    <Stack direction="row" spacing={2}>
                        {(['LEVE', 'MODERADA', 'GRAVE'] as const).map(sevKey => {
                            const count = sevKey === 'LEVE' ? sev.leve : sevKey === 'MODERADA' ? sev.moderada : sev.grave;
                            const label = sevKey === 'LEVE' ? 'Leves' : sevKey === 'MODERADA' ? 'Moderadas' : 'Graves';
                            const color = SEV_COLORS[sevKey];
                            const hasDetail = incidentsBySev && incidentsBySev[sevKey]?.length > 0;
                            const isExpanded = expandedSev.has(sevKey);
                            return (
                                <Box key={sevKey} sx={{ flex: 1 }}>
                                    <Paper
                                        variant="outlined"
                                        sx={{
                                            p: 1.5, borderLeft: `4px solid ${color}`,
                                            cursor: hasDetail ? 'pointer' : 'default',
                                            '&:hover': hasDetail ? { bgcolor: 'action.hover' } : {}
                                        }}
                                        onClick={() => hasDetail && toggleSev(sevKey)}
                                    >
                                        <Stack direction="row" alignItems="center" justifyContent="space-between">
                                            <Box>
                                                <Typography variant="caption" color="text.secondary">{label}</Typography>
                                                <Typography variant="h5" fontWeight="bold" sx={{ color }}>{formatNumber(count)}</Typography>
                                            </Box>
                                            {hasDetail && (
                                                <IconButton size="small">
                                                    {isExpanded ? <ExpandLessIcon fontSize="small" /> : <ExpandMoreIcon fontSize="small" />}
                                                </IconButton>
                                            )}
                                        </Stack>
                                    </Paper>
                                    <Collapse in={isExpanded}>
                                        {hasDetail && (
                                            <Paper variant="outlined" sx={{ mt: 0.5, p: 1 }}>
                                                {incidentsBySev![sevKey].map(inc => (
                                                    <Stack key={inc.type} direction="row" justifyContent="space-between" alignItems="center" sx={{ py: 0.3 }}>
                                                        <Typography variant="caption">{normalizeEventType(inc.type)}</Typography>
                                                        <Chip label={inc.count} size="small" sx={{ height: 20, fontSize: '0.7rem', bgcolor: `${color}22`, color }} />
                                                    </Stack>
                                                ))}
                                            </Paper>
                                        )}
                                        {/* Drilldown: individual incidents from API */}
                                        {meta.sessionIds?.length ? (
                                            <IncidentsDrilldown
                                                sessionIds={meta.sessionIds as string[]}
                                                severity={sevKey}
                                            />
                                        ) : null}
                                    </Collapse>
                                </Box>
                            );
                        })}
                    </Stack>
                </Box>
            )}

            {/* ── Speed Violations ── */}
            {spdViolations && spdViolations.total > 0 && (
                <Box>
                    <Typography variant="subtitle2" fontWeight="bold" sx={{ mb: 1 }}>
                        Excesos de velocidad ({spdViolations.total} total)
                    </Typography>
                    <Grid container spacing={1} sx={{ mb: 1 }}>
                        <Grid item xs={3} sm={2}><MetricBox label="Total" value={spdViolations.total} color="error.main" /></Grid>
                        <Grid item xs={3} sm={2}><MetricBox label="Exceso medio" value={`${spdViolations.avgExcess} km/h`} color="warning.main" /></Grid>
                        <Grid item xs={3} sm={2}><MetricBox label="Exceso máximo" value={`${spdViolations.maxExcess} km/h`} color="error.main" /></Grid>
                        <Grid item xs={3} sm={2}><MetricBox label="Vel. máxima" value={`${spdViolations.maxSpeed} km/h`} color="error.main" /></Grid>
                    </Grid>
                    {Object.keys(spdViolations.byRoadType).length > 0 && (
                        <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
                            {Object.entries(spdViolations.byRoadType).sort((a, b) => b[1] - a[1]).map(([road, count]) => (
                                <Chip key={road} label={`${translateRoadType(road)}: ${count}`} size="small" variant="outlined" color="error" />
                            ))}
                        </Stack>
                    )}
                </Box>
            )}

            {/* ── Estadísticas desglosadas ── */}
            {est && (
                <Box>
                    <Typography variant="subtitle2" fontWeight="bold" sx={{ mb: 1 }}>Mediciones por tipo</Typography>
                    <Grid container spacing={1}>
                        {est.gpsValido != null && (
                            <Grid item xs={4} sm={2}><MetricBox label="GPS válido" value={est.gpsValido} color="success.main" /></Grid>
                        )}
                        {est.gpsInterpolado != null && est.gpsInterpolado > 0 && (
                            <Grid item xs={4} sm={2}><MetricBox label="GPS interpolado" value={est.gpsInterpolado} color="warning.main" /></Grid>
                        )}
                        {est.gpsSinSenal != null && est.gpsSinSenal > 0 && (
                            <Grid item xs={4} sm={2}><MetricBox label="GPS sin señal" value={est.gpsSinSenal} color="error.main" /></Grid>
                        )}
                        {est.estabilidadValida != null && (
                            <Grid item xs={4} sm={2}><MetricBox label="Estabilidad válida" value={est.estabilidadValida} color="success.main" /></Grid>
                        )}
                        {est.rotativoValido != null && (
                            <Grid item xs={4} sm={2}><MetricBox label="Rotativo válido" value={est.rotativoValido} color="success.main" /></Grid>
                        )}
                        {est.totalMediciones != null && (
                            <Grid item xs={4} sm={2}><MetricBox label="Total mediciones" value={est.totalMediciones} /></Grid>
                        )}
                    </Grid>
                </Box>
            )}

            {/* ── Sesiones ── */}
            <Box>
                <Typography variant="subtitle2" fontWeight="bold" sx={{ mb: 1 }}>Sesiones</Typography>
                <Grid container spacing={1}>
                    {meta.sesionesCreadas != null && (
                        <Grid item xs={4} sm={2}><MetricBox label="Creadas" value={meta.sesionesCreadas} /></Grid>
                    )}
                    {meta.validSessionsCount != null && (
                        <Grid item xs={4} sm={2}><MetricBox label="Válidas" value={meta.validSessionsCount} color="success.main" /></Grid>
                    )}
                    {meta.invalidSessionsCount != null && meta.invalidSessionsCount > 0 && (
                        <Grid item xs={4} sm={2}><MetricBox label="Inválidas" value={meta.invalidSessionsCount} color="error.main" /></Grid>
                    )}
                    {meta.correlatedSessionsCount != null && (
                        <Grid item xs={4} sm={2}><MetricBox label="Correlacionadas" value={meta.correlatedSessionsCount} /></Grid>
                    )}
                    {meta.sesionesOmitidas != null && meta.sesionesOmitidas > 0 && (
                        <Grid item xs={4} sm={2}><MetricBox label="Omitidas" value={meta.sesionesOmitidas} /></Grid>
                    )}
                    {meta.sesionesRechazadasPorFiltro != null && meta.sesionesRechazadasPorFiltro > 0 && (
                        <Grid item xs={4} sm={2}><MetricBox label="Rechazadas" value={meta.sesionesRechazadasPorFiltro} color="error.main" /></Grid>
                    )}
                </Grid>
            </Box>

            {/* ── Correlation quality ── */}
            {corrStats && (
                <Box>
                    <Typography variant="subtitle2" fontWeight="bold" sx={{ mb: 1 }}>Calidad de correlación</Typography>
                    <Grid container spacing={1}>
                        {corrStats.avgTimeDiff != null && (
                            <Grid item xs={4} sm={2}><MetricBox label="Diff temporal media" value={`${corrStats.avgTimeDiff.toFixed(1)}s`} /></Grid>
                        )}
                        {corrStats.maxTimeDiff != null && (
                            <Grid item xs={4} sm={2}><MetricBox label="Diff máxima" value={`${corrStats.maxTimeDiff.toFixed(1)}s`} /></Grid>
                        )}
                    </Grid>
                </Box>
            )}

            {/* ── Problemas detallados ── */}
            {probs && probs.length > 0 && (
                <Box>
                    <Typography variant="subtitle2" fontWeight="bold" color="error.main" sx={{ mb: 1 }}>
                        Problemas ({probs.length})
                    </Typography>
                    <Stack spacing={0.5}>
                        {probs.map((p, i) => {
                            const typeInfo = PROBLEM_TYPE_LABELS[p.tipo] || { label: p.tipo, color: '#999' };
                            return (
                                <Paper key={i} variant="outlined" sx={{ p: 1, borderLeft: `3px solid ${typeInfo.color}` }}>
                                    <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
                                        <Chip label={typeInfo.label} size="small" variant="outlined"
                                            sx={{ borderColor: typeInfo.color, color: typeInfo.color, fontSize: '0.7rem' }} />
                                        <Typography variant="body2" fontWeight={600}>{p.archivo}</Typography>
                                        <Typography variant="body2" color="text.secondary">— {p.error}</Typography>
                                    </Stack>
                                    {(p.startTime || p.durationSeconds != null || p.filesInvolved?.length) && (
                                        <Stack direction="row" spacing={1} sx={{ mt: 0.5, ml: 1 }} alignItems="center" flexWrap="wrap" useFlexGap>
                                            {p.startTime && p.endTime && (
                                                <Typography variant="caption" color="text.secondary">
                                                    {new Date(p.startTime).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                                                    {' — '}
                                                    {new Date(p.endTime).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                                                </Typography>
                                            )}
                                            {p.durationSeconds != null && (
                                                <Chip label={formatDuration(p.durationSeconds * 1000)} size="small" variant="outlined" sx={{ height: 18, fontSize: '0.65rem' }} />
                                            )}
                                            {p.filesInvolved?.map(f => (
                                                <Chip key={f} label={f} size="small" variant="outlined" sx={{ height: 18, fontSize: '0.65rem' }} />
                                            ))}
                                        </Stack>
                                    )}
                                </Paper>
                            );
                        })}
                    </Stack>
                </Box>
            )}

            {/* ── Warnings detallados ── */}
            {warns && warns.length > 0 && (
                <Box>
                    <Typography variant="subtitle2" fontWeight="bold" color="warning.main" sx={{ mb: 1 }}>
                        Advertencias ({warns.length})
                    </Typography>
                    <Stack spacing={0.5}>
                        {warns.map((w, i) => {
                            const warning = typeof w === 'string' ? { message: w } : w as { session?: number | null; message: string; startTime?: string; endTime?: string; filesInvolved?: string[] };
                            return (
                                <Alert key={i} severity="warning" variant="outlined" sx={{ py: 0 }}>
                                    <Stack spacing={0.3}>
                                        <Typography variant="body2">
                                            {warning.session != null && `Sesión ${warning.session}: `}{warning.message}
                                        </Typography>
                                        {(warning.startTime || warning.filesInvolved?.length) && (
                                            <Stack direction="row" spacing={1} alignItems="center">
                                                {warning.startTime && warning.endTime && (
                                                    <Typography variant="caption" color="text.secondary">
                                                        {new Date(warning.startTime).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                                                        {' — '}
                                                        {new Date(warning.endTime).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                                                    </Typography>
                                                )}
                                                {warning.filesInvolved?.map(f => (
                                                    <Chip key={f} label={f} size="small" variant="outlined" sx={{ height: 18, fontSize: '0.65rem' }} />
                                                ))}
                                            </Stack>
                                        )}
                                    </Stack>
                                </Alert>
                            );
                        })}
                    </Stack>
                </Box>
            )}
        </Stack>
    );
};

// Debug Dialog para ver datos crudos de sesión (fuera de MetadataDetail)
const SessionDebugDialog: React.FC<{
    open: boolean;
    onClose: () => void;
    sessionId: string | null;
    loading: boolean;
    data: unknown;
    onLoadData: (sessionId: string) => void;
}> = ({ open, onClose, sessionId, loading, data, onLoadData }) => (
    <Dialog open={open} onClose={onClose} maxWidth="md" fullWidth>
        <DialogTitle>Datos crudos de sesión {sessionId?.slice(0, 8)}...</DialogTitle>
        <DialogContent>
            {loading ? (
                <Box sx={{ p: 2, textAlign: 'center' }}><CircularProgress /></Box>
            ) : data && typeof data === 'object' && 'error' in data ? (
                <Alert severity="error">{(data as { error: string }).error}</Alert>
            ) : data ? (
                <Box sx={{ p: 1 }}>
                    {('session' in data) && (
                        <Paper variant="outlined" sx={{ p: 2, mb: 2 }}>
                            <Typography variant="subtitle2" fontWeight="bold">Sesión</Typography>
                            <Typography variant="body2">
                                Vehicle: {(data as { session: { vehicleId: string } }).session.vehicleId}<br />
                                Inicio: {new Date((data as { session: { startTime: string } }).session.startTime).toLocaleString()}<br />
                                Fin: {new Date((data as { session: { endTime: string } }).session.endTime).toLocaleString()}
                            </Typography>
                        </Paper>
                    )}
                    {('gps' in data) && (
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
                    {('estabilidad' in data) && (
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
                    {('rotativo' in data) && (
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

/* ─── Main component ─── */
export const IngestionStatusDashboard: React.FC<Props> = ({ organizationId }) => {
    const [stats, setStats] = useState<ProcessingStats | null>(null);
    const [health, setHealth] = useState<ProcessingHealth | null>(null);
    const [events, setEvents] = useState<ProcessingEventDTO[]>([]);
    const [totalEvents, setTotalEvents] = useState(0);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [lastRefresh, setLastRefresh] = useState<Date | null>(null);
    const [expandedGroups, setExpandedGroups] = useState<Set<string>>(new Set());

    // Filters
    const [datePreset, setDatePreset] = useState<DatePreset>('7d');
    const [vehicleFilter, setVehicleFilter] = useState<string>('');
    const [statusFilter, setStatusFilter] = useState<string>('');
    const [fileTypeFilter, setFileTypeFilter] = useState<string>('');

    // Custom date range
    const [customStartDate, setCustomStartDate] = useState<string>('');
    const [customEndDate, setCustomEndDate] = useState<string>('');
    const [showCustomDatePicker, setShowCustomDatePicker] = useState(false);

    // Reprocssing state
    const [reprocessingFileId, setReprocessingFileId] = useState<string | null>(null);

    // Historical metrics state
    const [weeklyTrends, setWeeklyTrends] = useState<Array<{ week: string; startDate: string; endDate: string; processed: number; failed: number; successRate: number }>>([]);
    const [monthlyTrends, setMonthlyTrends] = useState<Array<{ month: string; monthNum: number; processed: number; failed: number; successRate: number }>>([]);
    const [yoyComparison, setYoyComparison] = useState<{
        year1: { year: number; total: number; successRate: number; avgProcessingTime: number };
        year2: { year: number; total: number; successRate: number; avgProcessingTime: number };
        comparison: { processedChange: number; successRateChange: number };
    } | null>(null);
    const [historicalLoading, setHistoricalLoading] = useState(false);
    const [selectedHistoricalView, setSelectedHistoricalView] = useState<'weekly' | 'monthly' | 'yoy'>('weekly');

    // Active ingestion jobs state
    const [activeJobs, setActiveJobs] = useState<Array<{
        id: string;
        fileName: string;
        status: string;
        progress?: number;
        createdAt: string;
    }>>([]);

    // Snackbar for alerts
    const [snackbar, setSnackbar] = useState<{
        open: boolean;
        message: string;
        severity: 'success' | 'error' | 'warning' | 'info';
    }>({ open: false, message: '', severity: 'info' });

    // Debug dialog state (para datos crudos de sesión)
    const [debugDialog, setDebugDialog] = useState<{
        open: boolean;
        sessionId: string | null;
        loading: boolean;
        data: unknown | null;
    }>({ open: false, sessionId: null, loading: false, data: null });

    // Función para cargar datos crudos de sesión (pasada a MetadataDetail)
    const loadSessionRawData = useCallback(async (sessionId: string) => {
        setDebugDialog({ open: true, sessionId, loading: true, data: null });
        try {
            const res = await processingTrackingApi.getSessionRawData(sessionId);
            setDebugDialog(prev => ({ ...prev, loading: false, data: res.data }));
        } catch (err) {
            setDebugDialog(prev => ({ ...prev, loading: false, data: { error: 'Error cargando datos' } }));
        }
    }, []);

    // Pagination
    const [page, setPage] = useState(0); // MUI uses 0-based
    const [rowsPerPage, setRowsPerPage] = useState(DEFAULT_PAGE_SIZE);

    const buildFilters = useCallback((): DashboardFilters => {
        let range: { startDate?: string; endDate?: string } = {};
        
        if (datePreset === 'custom') {
            range = {
                startDate: customStartDate ? new Date(customStartDate).toISOString() : undefined,
                endDate: customEndDate ? new Date(customEndDate + 'T23:59:59').toISOString() : undefined
            };
        } else {
            range = getDateRange(datePreset);
        }
        
        return {
            ...range,
            ...(vehicleFilter && { vehicleId: vehicleFilter }),
            ...(statusFilter && { status: statusFilter as ProcessingStatus }),
            ...(fileTypeFilter && { fileType: fileTypeFilter as ProcessingFileType })
        };
    }, [datePreset, customStartDate, customEndDate, vehicleFilter, statusFilter, fileTypeFilter]);

    // Show alert when health is critical or there are failed files
    useEffect(() => {
        if (health) {
            if (health.status === 'CRITICAL') {
                setSnackbar({
                    open: true,
                    message: '⚠️ Pipeline en estado CRITICAL. Revisa los problemas detectados.',
                    severity: 'error'
                });
            } else if (health.status === 'WARNING' && health.issues.length > 0) {
                setSnackbar({
                    open: true,
                    message: `⚠️ Pipeline con advertencias: ${health.issues[0]}`,
                    severity: 'warning'
                });
            }
        }
        
        if (stats && stats.failedFiles > 0) {
            const failedMessage = `${stats.failedFiles} archivo(s) fallido(s) en el período seleccionado`;
            setSnackbar(prev => prev.open ? prev : {
                open: true,
                message: failedMessage,
                severity: 'warning'
            });
        }
    }, [health, stats]);

    // Handle reprocess file
    const handleReprocess = useCallback(async (fileId: string) => {
        setReprocessingFileId(fileId);
        try {
            const result = await processingTrackingApi.reprocessFile(fileId);
            if (result.success) {
                setSnackbar({
                    open: true,
                    message: 'Archivo re-procesado exitosamente. Actualiza para ver el resultado.',
                    severity: 'success'
                });
            }
        } catch (err) {
            setSnackbar({
                open: true,
                message: `Error al re-procesar: ${err instanceof Error ? err.message : 'Error desconocido'}`,
                severity: 'error'
            });
        } finally {
            setReprocessingFileId(null);
        }
    }, []);

    const fetchAll = useCallback(async (currentPage?: number) => {
        setError(null);
        const filters = buildFilters();
        const pageNum = (currentPage ?? page) + 1; // API is 1-based

        try {
            // Fetch stats, health, events AND active ingestion jobs in parallel
            const [statsRes, healthRes, eventsRes, jobsRes] = await Promise.all([
                processingTrackingApi.getStats(filters),
                processingTrackingApi.getHealth(filters),
                processingTrackingApi.getEvents(filters, pageNum, rowsPerPage),
                // Fetch active ingestion jobs (PENDING + PROCESSING)
                fetch('/api/ingestion/jobs?status=PENDING&status=PROCESSING', {
                    headers: { 'Content-Type': 'application/json' }
                }).then(r => r.json()).catch(() => ({ data: { jobs: [] } }))
            ]);
            if (statsRes?.data) setStats(statsRes.data as ProcessingStats);
            if (healthRes?.data) setHealth(healthRes.data as ProcessingHealth);
            if (eventsRes?.data) {
                const paginatedData = eventsRes.data as unknown as PaginatedEventsResponse;
                if (paginatedData.pagination) {
                    setEvents(paginatedData.data || []);
                    setTotalEvents(paginatedData.pagination.total);
                } else {
                    // Fallback for non-paginated response
                    const eventsArray = (Array.isArray(eventsRes.data) ? eventsRes.data : paginatedData.data || []) as ProcessingEventDTO[];
                    setEvents(eventsArray);
                    setTotalEvents(eventsArray.length);
                }
            }
            // Set active jobs from ingestion API
            if (jobsRes?.data?.jobs) {
                setActiveJobs(jobsRes.data.jobs.slice(0, 10).map((j: any) => ({
                    id: j.id,
                    fileName: j.fileName || j.fileName,
                    status: j.status,
                    progress: j.progress,
                    createdAt: j.createdAt
                })));
            }
            setLastRefresh(new Date());
        } catch (err) {
            const msg = err instanceof Error ? err.message : String(err);
            setError(`No se pudo cargar el estado del pipeline: ${msg}`);
        } finally {
            setLoading(false);
        }
    }, [buildFilters, page, rowsPerPage]);

    // Initial fetch (no auto-refresh — use manual refresh button)
    useEffect(() => {
        fetchAll();
    }, [fetchAll]);

    // Reset page on filter change
    useEffect(() => {
        setPage(0);
    }, [datePreset, vehicleFilter, statusFilter, fileTypeFilter]);

    // Fetch historical metrics
    useEffect(() => {
        const fetchHistorical = async () => {
            setHistoricalLoading(true);
            try {
                const currentYear = new Date().getFullYear();
                const [weekly, monthly, yoy] = await Promise.all([
                    processingTrackingApi.getWeeklyTrends(12),
                    processingTrackingApi.getMonthlyTrends(currentYear),
                    processingTrackingApi.getYearOverYearComparison(currentYear - 1, currentYear)
                ]);
                if (weekly?.data) setWeeklyTrends(weekly.data);
                if (monthly?.data) setMonthlyTrends(monthly.data);
                if (yoy?.data) setYoyComparison(yoy.data);
            } catch (err) {
                logger.warn('Error fetching historical metrics', { error: err });
            } finally {
                setHistoricalLoading(false);
            }
        };
        fetchHistorical();
    }, []);

    const toggleGroup = useCallback((key: string) => {
        setExpandedGroups(prev => {
            const next = new Set(prev);
            if (next.has(key)) next.delete(key); else next.add(key);
            return next;
        });
    }, []);

    /* ─── Derived data ─── */
    const summary = useMemo(() => {
        if (!stats) return null;
        return {
            total: stats.totalFiles ?? 0,
            success: stats.successfulFiles ?? 0,
            failed: stats.failedFiles ?? 0,
            skipped: stats.skippedFiles ?? 0,
            dataPoints: stats.totalDataPoints ?? 0,
            avgTime: stats.averageProcessingTime ?? 0,
            successPct: stats.successRate?.toFixed?.(1) ?? '0.0'
        };
    }, [stats]);

    const hourlyData = useMemo(() => {
        if (!stats?.processingTrends?.hourly) return [];
        return stats.processingTrends.hourly.map(h => ({
            ...h,
            label: h.hour ? new Date(h.hour).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' }) : ''
        }));
    }, [stats]);

    const dailyData = useMemo(() => {
        if (!stats?.processingTrends?.daily) return [];
        return stats.processingTrends.daily.map(d => ({
            ...d,
            label: d.date ? new Date(d.date + 'T00:00:00').toLocaleDateString('es-ES', { day: '2-digit', month: 'short' }) : ''
        }));
    }, [stats]);

    const groups = useMemo(() => groupEventsByGroupKey(events), [events]);

    // Extract unique vehicles from stats for filter dropdown
    const vehicleOptions = useMemo(() => {
        return stats?.vehicleStats?.map(v => ({ id: v.vehicleId, name: v.vehicleName })) || [];
    }, [stats]);

    const handlePageChange = (_: unknown, newPage: number) => {
        setPage(newPage);
    };

    const handleRowsPerPageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        setRowsPerPage(parseInt(e.target.value, 10));
        setPage(0);
    };

    /* ─── Render ─── */
    return (
        <Container maxWidth="xl" sx={{ mt: 3, mb: 4 }}>
            {/* ── Header ── */}
            <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ mb: 2 }}>
                <Box>
                    <Typography variant="h4" fontWeight="bold" sx={{ color: 'primary.main' }}>
                        Pipeline de Ingesta — Estado en Vivo
                    </Typography>
                    <Typography variant="body2" color="text.secondary">
                        Trazabilidad por archivo: ingestion → parsing → correlation → validation → result
                        {organizationId ? ` · Org ${organizationId.slice(0, 8)}` : ''}
                    </Typography>
                </Box>
                <Stack direction="row" spacing={2} alignItems="center">
                    {/* Export buttons */}
                    <Button
                        variant="outlined"
                        size="small"
                        startIcon={<FileDownloadIcon />}
                        onClick={() => exportToExcel(events as unknown as Record<string, unknown>[], `pipeline-status-${new Date().toISOString().split('T')[0]}`)}
                        disabled={events.length === 0}
                    >
                        Excel
                    </Button>
                    <Button
                        variant="outlined"
                        size="small"
                        startIcon={<DownloadIcon />}
                        onClick={() => exportToPDF(events, stats, health, datePreset === 'custom' ? `${customStartDate} - ${customEndDate}` : DATE_PRESETS.find(p => p.key === datePreset)?.label || datePreset)}
                        disabled={events.length === 0}
                    >
                        PDF
                    </Button>
                    {lastRefresh && (
                        <Typography variant="caption" color="text.secondary">
                            Actualizado: {formatTimestamp(lastRefresh.toISOString())}
                        </Typography>
                    )}
                    <Tooltip title="Refrescar ahora">
                        <IconButton onClick={() => fetchAll()} disabled={loading} size="small">
                            <RefreshIcon />
                        </IconButton>
                    </Tooltip>
                </Stack>
            </Stack>

            {/* ── Date range + Filters bar ── */}
            <Paper variant="outlined" sx={{ p: 1.5, mb: 2 }}>
                <Stack direction="row" spacing={2} alignItems="center" flexWrap="wrap" useFlexGap>
                    <ButtonGroup size="small" variant="outlined">
                        {DATE_PRESETS.filter(p => p.key !== 'custom').map(p => (
                            <Button
                                key={p.key}
                                variant={datePreset === p.key ? 'contained' : 'outlined'}
                                onClick={() => { setDatePreset(p.key); setShowCustomDatePicker(false); }}
                            >
                                {p.label}
                            </Button>
                        ))}
                        <Button
                            variant={datePreset === 'custom' ? 'contained' : 'outlined'}
                            onClick={() => setShowCustomDatePicker(true)}
                        >
                            Custom
                        </Button>
                    </ButtonGroup>

                    {/* Custom date picker dialog */}
                    <Dialog open={showCustomDatePicker} onClose={() => setShowCustomDatePicker(false)}>
                        <DialogTitle>Seleccionar rango de fechas</DialogTitle>
                        <DialogContent>
                            <Stack spacing={2} sx={{ mt: 1, minWidth: 300 }}>
                                <TextField
                                    label="Fecha inicio"
                                    type="date"
                                    value={customStartDate}
                                    onChange={(e) => setCustomStartDate(e.target.value)}
                                    InputLabelProps={{ shrink: true }}
                                    fullWidth
                                />
                                <TextField
                                    label="Fecha fin"
                                    type="date"
                                    value={customEndDate}
                                    onChange={(e) => setCustomEndDate(e.target.value)}
                                    InputLabelProps={{ shrink: true }}
                                    fullWidth
                                />
                            </Stack>
                        </DialogContent>
                        <DialogActions>
                            <Button onClick={() => setShowCustomDatePicker(false)}>Cancelar</Button>
                            <Button 
                                variant="contained" 
                                onClick={() => { 
                                    setDatePreset('custom'); 
                                    setShowCustomDatePicker(false); 
                                }}
                                disabled={!customStartDate || !customEndDate}
                            >
                                Aplicar
                            </Button>
                        </DialogActions>
                    </Dialog>

                    <FormControl size="small" sx={{ minWidth: 140 }}>
                        <InputLabel>Vehículo</InputLabel>
                        <Select
                            value={vehicleFilter}
                            label="Vehículo"
                            onChange={(e) => setVehicleFilter(e.target.value)}
                        >
                            <MenuItem value="">Todos</MenuItem>
                            {vehicleOptions.map(v => (
                                <MenuItem key={v.id} value={v.id}>{v.name}</MenuItem>
                            ))}
                        </Select>
                    </FormControl>

                    <FormControl size="small" sx={{ minWidth: 120 }}>
                        <InputLabel>Estado</InputLabel>
                        <Select
                            value={statusFilter}
                            label="Estado"
                            onChange={(e) => setStatusFilter(e.target.value)}
                        >
                            <MenuItem value="">Todos</MenuItem>
                            <MenuItem value="COMPLETED">Completado</MenuItem>
                            <MenuItem value="FAILED">Fallido</MenuItem>
                            <MenuItem value="PROCESSING">En proceso</MenuItem>
                            <MenuItem value="SKIPPED">Omitido</MenuItem>
                        </Select>
                    </FormControl>

                    <FormControl size="small" sx={{ minWidth: 130 }}>
                        <InputLabel>Tipo archivo</InputLabel>
                        <Select
                            value={fileTypeFilter}
                            label="Tipo archivo"
                            onChange={(e) => setFileTypeFilter(e.target.value)}
                        >
                            <MenuItem value="">Todos</MenuItem>
                            <MenuItem value="GPS">GPS</MenuItem>
                            <MenuItem value="ESTABILIDAD">Estabilidad</MenuItem>
                            <MenuItem value="ROTATIVO">Rotativo</MenuItem>
                            <MenuItem value="CAN">CAN</MenuItem>
                        </Select>
                    </FormControl>

                    {(vehicleFilter || statusFilter || fileTypeFilter) && (
                        <Button
                            size="small"
                            onClick={() => { setVehicleFilter(''); setStatusFilter(''); setFileTypeFilter(''); }}
                        >
                            Limpiar filtros
                        </Button>
                    )}
                </Stack>
            </Paper>

            {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

            {loading && !stats && (
                <Box sx={{ display: 'flex', justifyContent: 'center', p: 6 }}><CircularProgress /></Box>
            )}

            {/* ── Health ── */}
            {health && (
                <Paper variant="outlined" sx={{ p: 2, mb: 2 }}>
                    <Stack direction="row" alignItems="center" spacing={2} sx={{ mb: health.issues?.length ? 1 : 0 }}>
                        {HEALTH_ICONS[health.status]}
                        <Chip label={health.status} color={HEALTH_COLORS[health.status]} size="small" sx={{ fontWeight: 'bold' }} />
                        <Typography variant="body2" color="text.secondary">
                            Throughput: <strong>{health.throughput?.toFixed?.(1) ?? 0}</strong> archivos/h ·
                            Error rate: <strong>{((health.errorRate ?? 0)).toFixed(1)}%</strong> ·
                            Tiempo medio: <strong>{formatDuration(health.averageProcessingTime)}</strong>
                        </Typography>
                    </Stack>
                    {health.issues?.length > 0 && (
                        <Alert severity="warning" variant="outlined" sx={{ mt: 1 }}>
                            {health.issues.map((issue, i) => <Typography key={i} variant="body2">• {issue}</Typography>)}
                        </Alert>
                    )}
                </Paper>
            )}

            {/* ── Stats cards ── */}
            {summary && (
                <Grid container spacing={2} sx={{ mb: 3 }}>
                    <Grid item xs={6} md={3}>
                        <StatCard label="Archivos procesados" value={formatNumber(summary.total)} />
                    </Grid>
                    <Grid item xs={6} md={3}>
                        <StatCard
                            label="Tasa de éxito" value={`${summary.successPct}%`} color="success.main"
                            subText={`${formatNumber(summary.success)} exitosos · ${formatNumber(summary.failed)} fallidos`}
                        />
                    </Grid>
                    <Grid item xs={6} md={3}>
                        <StatCard label="Tiempo medio" value={formatDuration(summary.avgTime)}
                            subText={`${formatNumber(summary.dataPoints)} mediciones totales`} />
                    </Grid>
                    <Grid item xs={6} md={3}>
                        <StatCard label="Mediciones totales" value={formatNumber(summary.dataPoints)} color="primary.main"
                            subText={summary.skipped > 0 ? `${summary.skipped} omitidos` : undefined} />
                    </Grid>
                </Grid>
            )}

            {/* ── Active Ingestion Jobs ── */}
            {activeJobs.length > 0 && (
                <Paper variant="outlined" sx={{ p: 2, mb: 3 }}>
                    <Typography variant="subtitle2" fontWeight="bold" sx={{ mb: 1.5 }}>
                        Jobs de Ingesta Activos ({activeJobs.length})
                    </Typography>
                    <TableContainer>
                        <Table size="small">
                            <TableHead>
                                <TableRow>
                                    <TableCell sx={{ ...TH }}>Archivo</TableCell>
                                    <TableCell sx={{ ...TH }}>Estado</TableCell>
                                    <TableCell sx={{ ...TH }}>Progreso</TableCell>
                                    <TableCell sx={{ ...TH }}>Creado</TableCell>
                                </TableRow>
                            </TableHead>
                            <TableBody>
                                {activeJobs.map(job => (
                                    <TableRow key={job.id}>
                                        <TableCell sx={{ fontSize: '0.75rem' }}>{job.fileName?.slice(0, 40)}</TableCell>
                                        <TableCell>
                                            <Chip 
                                                label={job.status} 
                                                size="small"
                                                color={job.status === 'PROCESSING' ? 'info' : job.status === 'PENDING' ? 'warning' : 'default'}
                                                sx={{ fontSize: '0.7rem' }}
                                            />
                                        </TableCell>
                                        <TableCell>
                                            {job.progress !== undefined ? (
                                                <LinearProgress 
                                                    variant="determinate" 
                                                    value={job.progress} 
                                                    sx={{ width: 80, height: 6, borderRadius: 3 }}
                                                />
                                            ) : '—'}
                                        </TableCell>
                                        <TableCell sx={{ fontSize: '0.7rem', color: 'text.secondary' }}>
                                            {job.createdAt ? new Date(job.createdAt).toLocaleTimeString('es-ES') : '—'}
                                        </TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    </TableContainer>
                </Paper>
            )}

            {/* ── Charts ── */}
            {(hourlyData.length > 0 || dailyData.length > 0) && (
                <Grid container spacing={2} sx={{ mb: 3 }}>
                    {hourlyData.length > 0 && (
                        <Grid item xs={12} md={6}>
                            <Paper variant="outlined" sx={{ p: 2 }}>
                                <Typography variant="subtitle2" fontWeight="bold" sx={{ mb: 1 }}>Throughput por hora</Typography>
                                <ResponsiveContainer width="100%" height={200}>
                                    <AreaChart data={hourlyData}>
                                        <CartesianGrid strokeDasharray="3 3" />
                                        <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                                        <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                                        <RechartsTooltip />
                                        <Area type="monotone" dataKey="processed" name="Procesados" stroke="#4caf50" fill="#4caf5033" strokeWidth={2} />
                                        <Area type="monotone" dataKey="failed" name="Fallidos" stroke="#f44336" fill="#f4433633" strokeWidth={2} />
                                        <Legend />
                                    </AreaChart>
                                </ResponsiveContainer>
                            </Paper>
                        </Grid>
                    )}
                    {dailyData.length > 0 && (
                        <Grid item xs={12} md={6}>
                            <Paper variant="outlined" sx={{ p: 2 }}>
                                <Typography variant="subtitle2" fontWeight="bold" sx={{ mb: 1 }}>Tendencia diaria</Typography>
                                <ResponsiveContainer width="100%" height={200}>
                                    <BarChart data={dailyData}>
                                        <CartesianGrid strokeDasharray="3 3" />
                                        <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                                        <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                                        <RechartsTooltip />
                                        <Bar dataKey="processed" name="Procesados" fill="#4caf50" radius={[4, 4, 0, 0]} />
                                        <Bar dataKey="failed" name="Fallidos" fill="#f44336" radius={[4, 4, 0, 0]} />
                                        <Legend />
                                    </BarChart>
                                </ResponsiveContainer>
                            </Paper>
                        </Grid>
                    )}
                </Grid>
            )}

            {/* ── Historical Metrics ── */}
            {(weeklyTrends.length > 0 || monthlyTrends.length > 0 || yoyComparison) && (
                <Paper variant="outlined" sx={{ p: 2, mb: 3 }}>
                    <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ mb: 2 }}>
                        <Typography variant="subtitle2" fontWeight="bold">
                            Métricas Históricas
                        </Typography>
                        <ButtonGroup size="small">
                            <Button variant={selectedHistoricalView === 'weekly' ? 'contained' : 'outlined'} onClick={() => setSelectedHistoricalView('weekly')}>
                                Semanal
                            </Button>
                            <Button variant={selectedHistoricalView === 'monthly' ? 'contained' : 'outlined'} onClick={() => setSelectedHistoricalView('monthly')}>
                                Mensual
                            </Button>
                            <Button variant={selectedHistoricalView === 'yoy' ? 'contained' : 'outlined'} onClick={() => setSelectedHistoricalView('yoy')}>
                                YoY
                            </Button>
                        </ButtonGroup>
                    </Stack>
                    
                    {historicalLoading ? (
                        <Box sx={{ display: 'flex', justifyContent: 'center', p: 2 }}><CircularProgress size={24} /></Box>
                    ) : (
                        <>
                            {/* Weekly Trends */}
                            {selectedHistoricalView === 'weekly' && weeklyTrends.length > 0 && (
                                <ResponsiveContainer width="100%" height={250}>
                                    <AreaChart data={weeklyTrends}>
                                        <CartesianGrid strokeDasharray="3 3" />
                                        <XAxis dataKey="week" tick={{ fontSize: 11 }} />
                                        <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                                        <RechartsTooltip />
                                        <Area type="monotone" dataKey="processed" name="Procesados" stroke="#2196f3" fill="#2196f333" strokeWidth={2} />
                                        <Area type="monotone" dataKey="failed" name="Fallidos" stroke="#f44336" fill="#f4433633" strokeWidth={2} />
                                        <Legend />
                                    </AreaChart>
                                </ResponsiveContainer>
                            )}
                            
                            {/* Monthly Trends */}
                            {selectedHistoricalView === 'monthly' && monthlyTrends.length > 0 && (
                                <ResponsiveContainer width="100%" height={250}>
                                    <BarChart data={monthlyTrends}>
                                        <CartesianGrid strokeDasharray="3 3" />
                                        <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                                        <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                                        <RechartsTooltip />
                                        <Bar dataKey="processed" name="Procesados" fill="#4caf50" radius={[4, 4, 0, 0]} />
                                        <Bar dataKey="failed" name="Fallidos" fill="#f44336" radius={[4, 4, 0, 0]} />
                                        <Legend />
                                    </BarChart>
                                </ResponsiveContainer>
                            )}
                            
                            {/* YoY Comparison */}
                            {selectedHistoricalView === 'yoy' && yoyComparison && (
                                <Grid container spacing={2}>
                                    <Grid item xs={12} md={6}>
                                        <Paper variant="outlined" sx={{ p: 2 }}>
                                            <Typography variant="subtitle2" fontWeight="bold" sx={{ mb: 1 }}>
                                                {yoyComparison.year1.year} vs {yoyComparison.year2.year}
                                            </Typography>
                                            <Stack spacing={1}>
                                                <Stack direction="row" justifyContent="space-between">
                                                    <Typography variant="body2">Total {yoyComparison.year2.year}:</Typography>
                                                    <Typography variant="body2" fontWeight="bold">{formatNumber(yoyComparison.year2.total)}</Typography>
                                                </Stack>
                                                <Stack direction="row" justifyContent="space-between">
                                                    <Typography variant="body2">Total {yoyComparison.year1.year}:</Typography>
                                                    <Typography variant="body2" fontWeight="bold">{formatNumber(yoyComparison.year1.total)}</Typography>
                                                </Stack>
                                                <Divider />
                                                <Stack direction="row" justifyContent="space-between">
                                                    <Typography variant="body2">Cambio:</Typography>
                                                    <Chip 
                                                        label={`${yoyComparison.comparison.processedChange >= 0 ? '+' : ''}${yoyComparison.comparison.processedChange.toFixed(1)}%`}
                                                        size="small"
                                                        color={yoyComparison.comparison.processedChange >= 0 ? 'success' : 'error'}
                                                    />
                                                </Stack>
                                                <Stack direction="row" justifyContent="space-between">
                                                    <Typography variant="body2">Tasa éxito {yoyComparison.year2.year}:</Typography>
                                                    <Typography variant="body2" fontWeight="bold" color="success.main">{yoyComparison.year2.successRate.toFixed(1)}%</Typography>
                                                </Stack>
                                                <Stack direction="row" justifyContent="space-between">
                                                    <Typography variant="body2">Tasa éxito {yoyComparison.year1.year}:</Typography>
                                                    <Typography variant="body2" fontWeight="bold" color="success.main">{yoyComparison.year1.successRate.toFixed(1)}%</Typography>
                                                </Stack>
                                                <Stack direction="row" justifyContent="space-between">
                                                    <Typography variant="body2">Cambio tasa:</Typography>
                                                    <Chip 
                                                        label={`${yoyComparison.comparison.successRateChange >= 0 ? '+' : ''}${yoyComparison.comparison.successRateChange.toFixed(1)}%`}
                                                        size="small"
                                                        color={yoyComparison.comparison.successRateChange >= 0 ? 'success' : 'error'}
                                                    />
                                                </Stack>
                                            </Stack>
                                        </Paper>
                                    </Grid>
                                    <Grid item xs={12} md={6}>
                                        <ResponsiveContainer width="100%" height={200}>
                                            <BarChart data={[
                                                { year: yoyComparison.year1.year.toString(), total: yoyComparison.year1.total, rate: yoyComparison.year1.successRate },
                                                { year: yoyComparison.year2.year.toString(), total: yoyComparison.year2.total, rate: yoyComparison.year2.successRate }
                                            ]}>
                                                <CartesianGrid strokeDasharray="3 3" />
                                                <XAxis dataKey="year" tick={{ fontSize: 11 }} />
                                                <YAxis yAxisId="left" orientation="left" tick={{ fontSize: 11 }} />
                                                <YAxis yAxisId="right" orientation="right" domain={[0, 100]} tick={{ fontSize: 11 }} />
                                                <RechartsTooltip />
                                                <Bar yAxisId="left" dataKey="total" name="Archivos" fill="#2196f3" radius={[4, 4, 0, 0]} />
                                                <Line yAxisId="right" type="monotone" dataKey="rate" name="Tasa %" stroke="#4caf50" strokeWidth={2} />
                                            </BarChart>
                                        </ResponsiveContainer>
                                    </Grid>
                                </Grid>
                            )}
                        </>
                    )}
                </Paper>
            )}

            {/* ── Vehicle stats ── */}
            {stats?.vehicleStats && stats.vehicleStats.length > 0 && (
                <Paper variant="outlined" sx={{ p: 2, mb: 3 }}>
                    <Typography variant="subtitle2" fontWeight="bold" sx={{ mb: 1.5 }}>
                        <DirectionsCarIcon sx={{ fontSize: 18, verticalAlign: 'text-bottom', mr: 0.5 }} />
                        Rendimiento por vehículo
                    </Typography>
                    <Grid container spacing={2}>
                        {stats.vehicleStats.map((v) => (
                            <Grid item xs={12} sm={6} md={4} lg={3} key={v.vehicleId}>
                                <Paper variant="outlined" sx={{ p: 1.5 }}>
                                    <Typography variant="body2" fontWeight="bold" noWrap>{v.vehicleName}</Typography>
                                    <Stack direction="row" spacing={1} alignItems="center" sx={{ mt: 0.5 }}>
                                        <Typography variant="caption" color="text.secondary">{v.filesProcessed} archivos</Typography>
                                        <Chip label={`${v.successRate.toFixed(0)}%`} size="small"
                                            color={v.successRate >= 90 ? 'success' : v.successRate >= 70 ? 'warning' : 'error'}
                                            sx={{ height: 20, fontSize: '0.7rem' }} />
                                    </Stack>
                                    <LinearProgress variant="determinate" value={v.successRate}
                                        color={v.successRate >= 90 ? 'success' : v.successRate >= 70 ? 'warning' : 'error'}
                                        sx={{ mt: 0.5, height: 4, borderRadius: 2 }} />
                                    <Typography variant="caption" color="text.secondary" sx={{ mt: 0.5, display: 'block' }}>
                                        {formatNumber(v.totalDataPoints)} mediciones
                                    </Typography>
                                </Paper>
                            </Grid>
                        ))}
                    </Grid>
                </Paper>
            )}

            {/* ── Top errors ── */}
            {stats?.topErrors && stats.topErrors.length > 0 && (
                <Paper variant="outlined" sx={{ p: 2, mb: 3 }}>
                    <Typography variant="subtitle2" fontWeight="bold" sx={{ mb: 1 }}>Errores más frecuentes</Typography>
                    <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
                        {stats.topErrors.slice(0, 8).map((e) => (
                            <Chip key={e.error} label={`${e.error} (${e.count})`} color="error" variant="outlined" size="small" />
                        ))}
                    </Stack>
                </Paper>
            )}

            {/* ── Grouped events table with pagination ── */}
            <Paper variant="outlined">
                <Box sx={{ p: 2, borderBottom: 1, borderColor: 'divider' }}>
                    <Stack direction="row" alignItems="center" justifyContent="space-between">
                        <Typography variant="subtitle1" fontWeight="bold">
                            <FolderIcon sx={{ fontSize: 18, verticalAlign: 'text-bottom', mr: 0.5 }} />
                            Grupos de procesamiento ({groups.length} grupos · {totalEvents} eventos)
                        </Typography>
                        <Typography variant="caption" color="text.secondary">
                            Click en un grupo para ver detalle por archivo
                        </Typography>
                    </Stack>
                </Box>

                {groups.length === 0 && !loading ? (
                    <Box sx={{ p: 4, textAlign: 'center' }}>
                        <Typography variant="body2" color="text.secondary">
                            Sin eventos en este rango. Ajustá los filtros o el rango de fechas.
                        </Typography>
                    </Box>
                ) : (
                    <>
                        <TableContainer>
                            <Table size="small">
                                <TableHead>
                                    <TableRow>
                                        <TableCell padding="checkbox" sx={TH} />
                                        <TableCell sx={TH}>Grupo</TableCell>
                                        <TableCell sx={TH}>Vehículo</TableCell>
                                        <TableCell sx={TH}>Estado</TableCell>
                                        <TableCell sx={TH}>Archivos</TableCell>
                                        <TableCell sx={TH} align="right">Mediciones</TableCell>
                                        <TableCell sx={TH} align="right">Duración</TableCell>
                                        <TableCell sx={TH}>Cuándo</TableCell>
                                    </TableRow>
                                </TableHead>
                                <TableBody>
                                    {groups.map((group) => {
                                        const isExpanded = expandedGroups.has(group.groupKey);
                                        return (
                                            <React.Fragment key={group.groupKey}>
                                                {/* Group row */}
                                                <TableRow
                                                    hover onClick={() => toggleGroup(group.groupKey)}
                                                    sx={{ cursor: 'pointer', ...(isExpanded && { bgcolor: 'action.selected' }) }}
                                                >
                                                    <TableCell padding="checkbox">
                                                        <IconButton size="small">
                                                            {isExpanded ? <ExpandLessIcon fontSize="small" /> : <ExpandMoreIcon fontSize="small" />}
                                                        </IconButton>
                                                    </TableCell>
                                                    <TableCell>
                                                        <Typography variant="body2" fontWeight={600} sx={{ fontFamily: 'monospace' }}>
                                                            {group.groupKey}
                                                        </Typography>
                                                    </TableCell>
                                                    <TableCell>
                                                        <Typography variant="body2">{group.vehicleName}</Typography>
                                                    </TableCell>
                                                    <TableCell>
                                                        <Chip
                                                            label={GROUP_STATUS_LABELS[group.status]}
                                                            color={GROUP_STATUS_COLORS[group.status]}
                                                            size="small" sx={{ fontWeight: 600 }}
                                                        />
                                                    </TableCell>
                                                    <TableCell>
                                                        <Chip
                                                            label={group.status === 'PARTIAL'
                                                                ? `${group.successCount}/${group.fileCount} OK`
                                                                : `${group.fileCount}`}
                                                            size="small" variant="outlined"
                                                            color={group.status === 'PARTIAL' ? 'warning' : 'default'}
                                                        />
                                                    </TableCell>
                                                    <TableCell align="right">
                                                        <Typography variant="body2" fontWeight={500}>
                                                            {formatNumber(group.totalDataPoints)}
                                                        </Typography>
                                                    </TableCell>
                                                    <TableCell align="right">
                                                        <Typography variant="body2" fontWeight={500}>
                                                            {formatDuration(group.totalProcessingTime)}
                                                        </Typography>
                                                    </TableCell>
                                                    <TableCell sx={{ whiteSpace: 'nowrap' }}>
                                                        {formatTimestamp(group.timestamp)}
                                                    </TableCell>
                                                </TableRow>

                                                {/* Expanded: individual files */}
                                                <TableRow>
                                                    <TableCell colSpan={8} sx={{ p: 0, border: isExpanded ? undefined : 'none' }}>
                                                        <Collapse in={isExpanded} timeout="auto" unmountOnExit>
                                                            <Box sx={{ p: 2, bgcolor: 'grey.50' }}>
                                                                {/* Pipeline stepper — use first event's metadata */}
                                                                <Typography variant="subtitle2" fontWeight="bold" sx={{ mb: 1 }}>Pipeline Progress</Typography>
                                                                <PipelineStepper
                                                                    step={group.events[0]?.metadata?.step}
                                                                    status={group.events[0]?.status || 'STARTED'}
                                                                    timings={group.events[0]?.metadata?.phaseTimings}
                                                                />
                                                                <Divider sx={{ my: 1.5 }} />

                                                                {/* Per-file table */}
                                                                <Typography variant="subtitle2" fontWeight="bold" sx={{ mb: 1 }}>
                                                                    Archivos del grupo ({group.fileCount})
                                                                </Typography>
                                                                <Table size="small" sx={{ bgcolor: 'background.paper', borderRadius: 1 }}>
                                                                    <TableHead>
                                                                        <TableRow>
                                                                            <TableCell sx={TH}>Tipo</TableCell>
                                                                            <TableCell sx={TH}>Archivo</TableCell>
                                                                            <TableCell sx={TH}>Estado</TableCell>
                                                                            <TableCell sx={TH} align="right">Mediciones</TableCell>
                                                                            <TableCell sx={TH} align="right">Duración</TableCell>
                                                                            <TableCell sx={TH} align="right">Sesiones</TableCell>
                                                                            <TableCell sx={TH}>Error</TableCell>
                                                                        </TableRow>
                                                                    </TableHead>
                                                                    <TableBody>
                                                                        {group.events.map(evt => {
                                                                            const meta = evt.metadata || {};
                                                                            return (
                                                                                <TableRow key={evt.id}>
                                                                                    <TableCell>
                                                                                        <Chip label={evt.fileType} size="small" variant="outlined"
                                                                                            sx={{ borderColor: FILE_TYPE_COLORS[evt.fileType] || '#999',
                                                                                                color: FILE_TYPE_COLORS[evt.fileType] || '#999', fontWeight: 600 }} />
                                                                                    </TableCell>
                                                                                    <TableCell>
                                                                                        <Typography variant="body2" sx={{ fontFamily: 'monospace', fontSize: '0.8rem' }}>
                                                                                            {evt.fileName}
                                                                                        </Typography>
                                                                                    </TableCell>
                                                                                    <TableCell>
                                                                                        <Stack direction="row" alignItems="center" spacing={1}>
                                                                                            <Chip label={evt.status} color={STATUS_COLORS[evt.status]} size="small" />
                                                                                            {evt.status === 'FAILED' && (
                                                                                                <Tooltip title="Reintentar procesamiento">
                                                                                                    <IconButton
                                                                                                        size="small"
                                                                                                        onClick={() => handleReprocess(evt.id)}
                                                                                                        disabled={reprocessingFileId === evt.id}
                                                                                                    >
                                                                                                        {reprocessingFileId === evt.id ? (
                                                                                                            <CircularProgress size={16} />
                                                                                                        ) : (
                                                                                                            <RefreshIcon fontSize="small" />
                                                                                                        )}
                                                                                                    </IconButton>
                                                                                                </Tooltip>
                                                                                            )}
                                                                                        </Stack>
                                                                                    </TableCell>
                                                                                    <TableCell align="right">{evt.dataPointsProcessed != null ? formatNumber(evt.dataPointsProcessed) : '—'}</TableCell>
                                                                                    <TableCell align="right">{formatDuration(evt.processingTime)}</TableCell>
                                                                                    <TableCell align="right">{meta.sesionesCreadas ?? '—'}</TableCell>
                                                                                    <TableCell sx={{ maxWidth: 300 }}>
                                                                                        {evt.errorMessage ? (
                                                                                            <Stack spacing={0.5}>
                                                                                                <Chip label={evt.errorCode || 'ERROR'} color="error" size="small" variant="outlined" />
                                                                                                <Typography variant="caption" color="error.main" sx={{ lineHeight: 1.3 }}>
                                                                                                    {evt.errorMessage}
                                                                                                </Typography>
                                                                                            </Stack>
                                                                                        ) : <Typography variant="caption" color="text.secondary">—</Typography>}
                                                                                    </TableCell>
                                                                                </TableRow>
                                                                            );
                                                                        })}
                                                                    </TableBody>
                                                                </Table>

                                                                <Divider sx={{ my: 1.5 }} />
                                                                <Typography variant="subtitle2" fontWeight="bold" sx={{ mb: 1 }}>Detalle del procesamiento</Typography>
                                                                <MetadataDetail meta={group.events[0]?.metadata || {}} event={group.events[0]} onDebugSession={loadSessionRawData} />
                                                            </Box>
                                                        </Collapse>
                                                    </TableCell>
                                                </TableRow>
                                            </React.Fragment>
                                        );
                                    })}
                                </TableBody>
                            </Table>
                        </TableContainer>
                        <TablePagination
                            component="div"
                            count={totalEvents}
                            page={page}
                            onPageChange={handlePageChange}
                            rowsPerPage={rowsPerPage}
                            onRowsPerPageChange={handleRowsPerPageChange}
                            rowsPerPageOptions={[10, 25, 50, 100]}
                            labelRowsPerPage="Filas por página:"
                            labelDisplayedRows={({ from, to, count }) => `${from}-${to} de ${count}`}
                        />
                    </>
                )}
            </Paper>

            {/* Snackbar for alerts */}
            <Snackbar
                open={snackbar.open}
                autoHideDuration={10000}
                onClose={() => setSnackbar(prev => ({ ...prev, open: false }))}
                anchorOrigin={{ vertical: 'top', horizontal: 'center' }}
            >
                <Alert 
                    severity={snackbar.severity} 
                    onClose={() => setSnackbar(prev => ({ ...prev, open: false }))}
                    sx={{ width: '100%' }}
                >
                    {snackbar.message}
                </Alert>
            </Snackbar>

            {/* Debug Dialog para ver datos crudos de sesión */}
            <SessionDebugDialog
                open={debugDialog.open}
                onClose={() => setDebugDialog({ open: false, sessionId: null, loading: false, data: null })}
                sessionId={debugDialog.sessionId}
                loading={debugDialog.loading}
                data={debugDialog.data}
                onLoadData={loadSessionRawData}
            />
        </Container>
    );
};

export default IngestionStatusDashboard;
