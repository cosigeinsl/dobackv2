/**
 * AdminComparatorPage — Comparador de sesiones Training side-by-side.
 * Ruta: /training/admin/comparar (ADMIN_TRAINING)
 *
 * Flujo:
 * 1. Carga lista de sesiones con GET /instructor/sessions (getSessionsForComparator)
 * 2. Usuario elige dos sesiones desde dos Select
 * 3. Al comparar, carga exam-result de cada una y muestra side-by-side
 */
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Chip from '@mui/material/Chip';
import CircularProgress from '@mui/material/CircularProgress';
import Divider from '@mui/material/Divider';
import FormControl from '@mui/material/FormControl';
import InputLabel from '@mui/material/InputLabel';
import MenuItem from '@mui/material/MenuItem';
import Select from '@mui/material/Select';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import CompareArrowsIcon from '@mui/icons-material/CompareArrows';
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutline';
import CancelOutlinedIcon from '@mui/icons-material/CancelOutlined';
import EmojiEventsIcon from '@mui/icons-material/EmojiEvents';
import { useTrainingAuth } from '../../../contexts/TrainingAuthContext';
import { TRAINING_ENDPOINTS, createTrainingAuthHeaders, trainingFetch } from '../../../config/api';
import { designTokens } from '../designTokens';
import { PageHeader } from '../components/PageHeader';

// ────────────────────────────────────────────────────────────────────────────
// Types
// ────────────────────────────────────────────────────────────────────────────

interface SessionListItem {
    id: string;
    trainingRouteCode?: string;
    trainingRouteName?: string;
    trainingStatus?: string;
    studentIdentifier?: string;
    studentDisplayName?: string;
    startTime?: string;
    endTime?: string;
}

interface ExamResult {
    isPersisted?: boolean;
    result: 'APTO' | 'SUSPENSO';
    stabilityFaltas: { leve: number; moderada: number; grave: number };
    speedFaltas: { leveSeconds: number; moderadaSeconds: number; graveSeconds: number };
    thresholds: {
        maxStabilityLeve: number;
        maxStabilityModerada: number;
        maxStabilityGrave: number;
        maxSpeedLeveSeconds: number;
        maxSpeedModeradaSeconds: number;
        maxSpeedGraveSeconds: number;
    };
    evaluatedAt?: string;
    overrideReason?: string;
}

interface SessionData {
    session: SessionListItem;
    exam: ExamResult;
}

// ────────────────────────────────────────────────────────────────────────────
// Helpers
// ────────────────────────────────────────────────────────────────────────────

function formatDate(iso?: string): string {
    if (!iso) return '—';
    return new Date(iso).toLocaleString('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

function sessionLabel(s: SessionListItem): string {
    const route = s.trainingRouteCode ? `[${s.trainingRouteCode}] ` : '';
    const student = s.studentDisplayName || s.studentIdentifier || 'Sin alumno';
    const date = s.startTime ? ` — ${new Date(s.startTime).toLocaleDateString('es-ES')}` : '';
    return `${route}${student}${date}`;
}

type BetterSide = 'left' | 'right' | 'tie';

/** Determina qué lado es mejor (menor es mejor para faltas) */
function compare(left: number, right: number): BetterSide {
    if (left < right) return 'left';
    if (right < left) return 'right';
    return 'tie';
}

// ────────────────────────────────────────────────────────────────────────────
// Sub-components
// ────────────────────────────────────────────────────────────────────────────

const dt = designTokens;

interface MetricRowProps {
    label: string;
    value: number;
    threshold: number;
    unit?: string;
    side: 0 | 1; // 0 = left column, 1 = right column
    better: BetterSide;
}

const MetricRow: React.FC<MetricRowProps> = ({ label, value, threshold, unit = '', side, better }) => {
    const isBetter = better === (side === 0 ? 'left' : 'right');
    const isTie = better === 'tie';
    const isOverThreshold = value > threshold;

    return (
        <Box
            sx={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                py: 0.75,
                px: 1,
                bgcolor: isBetter ? 'rgba(22,163,74,0.07)' : isTie ? 'transparent' : 'transparent',
                borderLeft: isBetter ? '3px solid #16a34a' : '3px solid transparent',
            }}
        >
            <Typography variant="caption" sx={{ color: dt.palette.neutral[500], fontFamily: dt.typography.fontFamily, fontSize: '0.75rem', minWidth: 80 }}>
                {label}
            </Typography>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                <Typography
                    variant="body2"
                    sx={{
                        fontWeight: 600,
                        fontFamily: dt.typography.fontFamily,
                        color: isOverThreshold ? dt.palette.error : dt.palette.neutral[700],
                        fontSize: '0.85rem',
                    }}
                >
                    {value}{unit}
                </Typography>
                <Typography variant="caption" sx={{ color: dt.palette.neutral[400], fontSize: '0.7rem' }}>
                    / {threshold}{unit}
                </Typography>
                {isBetter && !isTie && (
                    <Tooltip title="Mejor en esta sesión">
                        <EmojiEventsIcon sx={{ fontSize: 14, color: '#16a34a' }} />
                    </Tooltip>
                )}
            </Box>
        </Box>
    );
};

interface SessionColumnProps {
    data: SessionData;
    side: 0 | 1;
    betterStabLeve: BetterSide;
    betterStabMod: BetterSide;
    betterStabGrave: BetterSide;
    betterSpeedLeve: BetterSide;
    betterSpeedMod: BetterSide;
    betterSpeedGrave: BetterSide;
}

const SessionColumn: React.FC<SessionColumnProps> = ({
    data,
    side,
    betterStabLeve,
    betterStabMod,
    betterStabGrave,
    betterSpeedLeve,
    betterSpeedMod,
    betterSpeedGrave,
}) => {
    const { session, exam } = data;
    const isApto = exam.result === 'APTO';

    return (
        <Card
            variant="outlined"
            sx={{
                flex: 1,
                minWidth: 0,
                ...dt.contentCard,
                borderTop: `3px solid ${isApto ? dt.palette.success : dt.palette.error}`,
            }}
        >
            <CardContent sx={{ p: 0, '&:last-child': { pb: 0 } }}>
                {/* Encabezado sesión */}
                <Box sx={{ p: 1.5, bgcolor: dt.palette.neutral[50], borderBottom: `1px solid ${dt.tableBorder}` }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 0.5 }}>
                        <Typography variant="caption" sx={{ fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: dt.palette.neutral[500], fontSize: '0.7rem' }}>
                            {side === 0 ? 'Sesión A' : 'Sesión B'}
                        </Typography>
                        <Chip
                            size="small"
                            label={exam.result}
                            icon={isApto ? <CheckCircleOutlineIcon sx={{ fontSize: '14px !important' }} /> : <CancelOutlinedIcon sx={{ fontSize: '14px !important' }} />}
                            sx={{
                                bgcolor: isApto ? 'rgba(22,163,74,0.12)' : 'rgba(220,38,38,0.12)',
                                color: isApto ? dt.palette.success : dt.palette.error,
                                fontWeight: 700,
                                fontSize: '0.7rem',
                                height: 22,
                                borderRadius: 0,
                                '& .MuiChip-icon': { color: 'inherit' },
                            }}
                        />
                    </Box>

                    {/* Alumno */}
                    <Typography variant="body2" sx={{ fontWeight: 600, fontFamily: dt.typography.fontFamily, color: dt.palette.primary.main, fontSize: '0.85rem', lineHeight: 1.3 }}>
                        {session.studentDisplayName || session.studentIdentifier || '—'}
                    </Typography>

                    {/* Ruta */}
                    <Typography variant="caption" sx={{ color: dt.palette.neutral[600], fontFamily: dt.typography.fontFamily, fontSize: '0.75rem' }}>
                        {session.trainingRouteCode && `[${session.trainingRouteCode}] `}
                        {session.trainingRouteName || '—'}
                    </Typography>

                    {/* Fecha */}
                    <Typography variant="caption" sx={{ display: 'block', color: dt.palette.neutral[500], fontFamily: dt.typography.fontFamily, fontSize: '0.72rem', mt: 0.25 }}>
                        {formatDate(session.startTime)}
                    </Typography>

                    {/* Estado sesión */}
                    <Typography variant="caption" sx={{ display: 'block', color: dt.palette.neutral[400], fontFamily: dt.typography.fontFamily, fontSize: '0.7rem' }}>
                        Estado: {session.trainingStatus || '—'}
                    </Typography>

                    {exam.overrideReason && (
                        <Typography variant="caption" sx={{ display: 'block', color: dt.palette.warning, fontSize: '0.7rem', mt: 0.25 }}>
                            Override: {exam.overrideReason}
                        </Typography>
                    )}
                </Box>

                {/* Estabilidad */}
                <Box sx={{ px: 1, pt: 1, pb: 0.5 }}>
                    <Typography variant="caption" sx={{ fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: dt.palette.neutral[500], fontSize: '0.7rem', display: 'block', mb: 0.5 }}>
                        Faltas de estabilidad
                    </Typography>
                    <MetricRow
                        label="Leve"
                        value={data.exam.stabilityFaltas.leve}
                        threshold={exam.thresholds.maxStabilityLeve}
                        side={side}
                        better={betterStabLeve}
                    />
                    <MetricRow
                        label="Moderada"
                        value={data.exam.stabilityFaltas.moderada}
                        threshold={exam.thresholds.maxStabilityModerada}
                        side={side}
                        better={betterStabMod}
                    />
                    <MetricRow
                        label="Grave"
                        value={data.exam.stabilityFaltas.grave}
                        threshold={exam.thresholds.maxStabilityGrave}
                        side={side}
                        better={betterStabGrave}
                    />
                </Box>

                <Divider sx={{ mx: 1, borderColor: dt.tableBorder }} />

                {/* Velocidad */}
                <Box sx={{ px: 1, pt: 0.5, pb: 1 }}>
                    <Typography variant="caption" sx={{ fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: dt.palette.neutral[500], fontSize: '0.7rem', display: 'block', mb: 0.5 }}>
                        Excesos de velocidad
                    </Typography>
                    <MetricRow
                        label="Leve (s)"
                        value={data.exam.speedFaltas.leveSeconds}
                        threshold={exam.thresholds.maxSpeedLeveSeconds}
                        unit="s"
                        side={side}
                        better={betterSpeedLeve}
                    />
                    <MetricRow
                        label="Moderada (s)"
                        value={data.exam.speedFaltas.moderadaSeconds}
                        threshold={exam.thresholds.maxSpeedModeradaSeconds}
                        unit="s"
                        side={side}
                        better={betterSpeedMod}
                    />
                    <MetricRow
                        label="Grave (s)"
                        value={data.exam.speedFaltas.graveSeconds}
                        threshold={exam.thresholds.maxSpeedGraveSeconds}
                        unit="s"
                        side={side}
                        better={betterSpeedGrave}
                    />
                </Box>
            </CardContent>
        </Card>
    );
};

// ────────────────────────────────────────────────────────────────────────────
// Main page
// ────────────────────────────────────────────────────────────────────────────

export const AdminComparatorPage: React.FC = () => {
    const { token } = useTrainingAuth();

    const [sessions, setSessions] = useState<SessionListItem[]>([]);
    const [loadingSessions, setLoadingSessions] = useState(true);
    const [fetchError, setFetchError] = useState<string | null>(null);

    const [sessionAId, setSessionAId] = useState<string>('');
    const [sessionBId, setSessionBId] = useState<string>('');

    const [comparing, setComparing] = useState(false);
    const [compareError, setCompareError] = useState<string | null>(null);
    const [resultA, setResultA] = useState<SessionData | null>(null);
    const [resultB, setResultB] = useState<SessionData | null>(null);

    // Carga la lista de sesiones al montar
    const fetchSessions = useCallback(async () => {
        if (!token) return;
        setLoadingSessions(true);
        setFetchError(null);
        try {
            const res = await trainingFetch(TRAINING_ENDPOINTS.INSTRUCTOR_SESSIONS_LIST, {
                headers: createTrainingAuthHeaders(token),
            });
            if (!res.ok) {
                setFetchError('Error al cargar la lista de sesiones');
                return;
            }
            const data = await res.json();
            setSessions(data.items || []);
        } catch {
            setFetchError('Error de conexión al cargar sesiones');
        } finally {
            setLoadingSessions(false);
        }
    }, [token]);

    useEffect(() => {
        fetchSessions();
    }, [fetchSessions]);

    // Las sesiones disponibles para cada selector excluyen la sesión ya seleccionada en el otro
    const optionsA = useMemo(() => sessions.filter((s) => s.id !== sessionBId), [sessions, sessionBId]);
    const optionsB = useMemo(() => sessions.filter((s) => s.id !== sessionAId), [sessions, sessionAId]);

    const canCompare = sessionAId && sessionBId && sessionAId !== sessionBId;

    const handleCompare = useCallback(async () => {
        if (!token || !sessionAId || !sessionBId) return;
        setComparing(true);
        setCompareError(null);
        setResultA(null);
        setResultB(null);
        try {
            const [resA, resB] = await Promise.all([
                trainingFetch(TRAINING_ENDPOINTS.INSTRUCTOR_SESSION_EXAM_RESULT(sessionAId), {
                    headers: createTrainingAuthHeaders(token),
                }),
                trainingFetch(TRAINING_ENDPOINTS.INSTRUCTOR_SESSION_EXAM_RESULT(sessionBId), {
                    headers: createTrainingAuthHeaders(token),
                }),
            ]);

            if (!resA.ok || !resB.ok) {
                const err = !resA.ok ? await resA.json().catch(() => ({})) : await resB.json().catch(() => ({}));
                setCompareError((err as { error?: string }).error || 'Error al obtener resultados de examen');
                return;
            }

            const [examA, examB] = await Promise.all([resA.json() as Promise<ExamResult>, resB.json() as Promise<ExamResult>]);

            const sessionA = sessions.find((s) => s.id === sessionAId);
            const sessionB = sessions.find((s) => s.id === sessionBId);

            if (!sessionA || !sessionB) {
                setCompareError('Una o ambas sesiones ya no existen');
                return;
            }

            setResultA({ session: sessionA, exam: examA });
            setResultB({ session: sessionB, exam: examB });
        } catch {
            setCompareError('Error de conexión al comparar sesiones');
        } finally {
            setComparing(false);
        }
    }, [token, sessionAId, sessionBId, sessions]);

    // ── Métricas comparadas ──────────────────────────────────────────────────
    const betterStabLeve = useMemo(() => {
        if (!resultA || !resultB) return 'tie' as BetterSide;
        return compare(resultA.exam.stabilityFaltas.leve, resultB.exam.stabilityFaltas.leve);
    }, [resultA, resultB]);

    const betterStabMod = useMemo(() => {
        if (!resultA || !resultB) return 'tie' as BetterSide;
        return compare(resultA.exam.stabilityFaltas.moderada, resultB.exam.stabilityFaltas.moderada);
    }, [resultA, resultB]);

    const betterStabGrave = useMemo(() => {
        if (!resultA || !resultB) return 'tie' as BetterSide;
        return compare(resultA.exam.stabilityFaltas.grave, resultB.exam.stabilityFaltas.grave);
    }, [resultA, resultB]);

    const betterSpeedLeve = useMemo(() => {
        if (!resultA || !resultB) return 'tie' as BetterSide;
        return compare(resultA.exam.speedFaltas.leveSeconds, resultB.exam.speedFaltas.leveSeconds);
    }, [resultA, resultB]);

    const betterSpeedMod = useMemo(() => {
        if (!resultA || !resultB) return 'tie' as BetterSide;
        return compare(resultA.exam.speedFaltas.moderadaSeconds, resultB.exam.speedFaltas.moderadaSeconds);
    }, [resultA, resultB]);

    const betterSpeedGrave = useMemo(() => {
        if (!resultA || !resultB) return 'tie' as BetterSide;
        return compare(resultA.exam.speedFaltas.graveSeconds, resultB.exam.speedFaltas.graveSeconds);
    }, [resultA, resultB]);

    return (
        <Box
            sx={{
                flex: 1,
                minHeight: 0,
                overflow: 'auto',
                display: 'flex',
                flexDirection: 'column',
                bgcolor: dt.pageBg,
                px: { xs: 1, md: 2 },
                py: 1.5,
                gap: 1.5,
            }}
        >
            <PageHeader title="Comparador de sesiones" backTo="/training/admin/routes" hideBack={false} />

            {/* ── Selectores ─────────────────────────────────────────────── */}
            <Card variant="outlined" sx={{ ...dt.contentCard }}>
                <CardContent sx={{ p: 1.5, '&:last-child': { pb: 1.5 } }}>
                    <Typography variant="caption" sx={{ fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: dt.palette.neutral[500], fontSize: '0.7rem', display: 'block', mb: 1 }}>
                        Seleccionar sesiones
                    </Typography>

                    {loadingSessions ? (
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                            <CircularProgress size={16} sx={{ color: dt.palette.primary.main }} />
                            <Typography variant="caption" color="text.secondary">Cargando sesiones…</Typography>
                        </Box>
                    ) : fetchError ? (
                        <Alert severity="error" sx={{ borderRadius: 0 }}>{fetchError}</Alert>
                    ) : sessions.length === 0 ? (
                        <Alert severity="info" sx={{ borderRadius: 0 }}>No hay sesiones disponibles.</Alert>
                    ) : (
                        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1.5, alignItems: 'flex-end' }}>
                            {/* Sesión A */}
                            <FormControl size="small" sx={{ minWidth: 280, flex: 1 }}>
                                <InputLabel sx={{ fontSize: '0.8rem' }}>Sesión A</InputLabel>
                                <Select
                                    value={sessionAId}
                                    label="Sesión A"
                                    onChange={(e) => setSessionAId(String(e.target.value))}
                                    sx={{ fontSize: '0.8rem', borderRadius: 0 }}
                                    MenuProps={{ PaperProps: { sx: { maxHeight: 300, borderRadius: 0 } } }}
                                >
                                    <MenuItem value="" disabled><em>Seleccionar…</em></MenuItem>
                                    {optionsA.map((s) => (
                                        <MenuItem key={s.id} value={s.id} sx={{ fontSize: '0.8rem' }}>
                                            {sessionLabel(s)}
                                        </MenuItem>
                                    ))}
                                </Select>
                            </FormControl>

                            {/* Sesión B */}
                            <FormControl size="small" sx={{ minWidth: 280, flex: 1 }}>
                                <InputLabel sx={{ fontSize: '0.8rem' }}>Sesión B</InputLabel>
                                <Select
                                    value={sessionBId}
                                    label="Sesión B"
                                    onChange={(e) => setSessionBId(String(e.target.value))}
                                    sx={{ fontSize: '0.8rem', borderRadius: 0 }}
                                    MenuProps={{ PaperProps: { sx: { maxHeight: 300, borderRadius: 0 } } }}
                                >
                                    <MenuItem value="" disabled><em>Seleccionar…</em></MenuItem>
                                    {optionsB.map((s) => (
                                        <MenuItem key={s.id} value={s.id} sx={{ fontSize: '0.8rem' }}>
                                            {sessionLabel(s)}
                                        </MenuItem>
                                    ))}
                                </Select>
                            </FormControl>

                            <Button
                                variant="contained"
                                size="small"
                                disabled={!canCompare || comparing}
                                onClick={handleCompare}
                                startIcon={comparing ? <CircularProgress size={14} sx={{ color: 'inherit' }} /> : <CompareArrowsIcon />}
                                sx={{
                                    minHeight: 40,
                                    fontWeight: 600,
                                    textTransform: 'none',
                                    fontSize: '0.8rem',
                                    flexShrink: 0,
                                    bgcolor: dt.palette.primary.main,
                                    ...dt.btnPrimary,
                                }}
                            >
                                {comparing ? 'Comparando…' : 'Comparar'}
                            </Button>
                        </Box>
                    )}
                </CardContent>
            </Card>

            {/* ── Error de comparación ────────────────────────────────────── */}
            {compareError && (
                <Alert severity="error" sx={{ borderRadius: 0 }}>{compareError}</Alert>
            )}

            {/* ── Resultados side-by-side ─────────────────────────────────── */}
            {resultA && resultB && (
                <Box sx={{ display: 'flex', gap: 1.5, flexWrap: { xs: 'wrap', md: 'nowrap' }, alignItems: 'stretch' }}>
                    <SessionColumn
                        data={resultA}
                        side={0}
                        betterStabLeve={betterStabLeve}
                        betterStabMod={betterStabMod}
                        betterStabGrave={betterStabGrave}
                        betterSpeedLeve={betterSpeedLeve}
                        betterSpeedMod={betterSpeedMod}
                        betterSpeedGrave={betterSpeedGrave}
                    />
                    <SessionColumn
                        data={resultB}
                        side={1}
                        betterStabLeve={betterStabLeve}
                        betterStabMod={betterStabMod}
                        betterStabGrave={betterStabGrave}
                        betterSpeedLeve={betterSpeedLeve}
                        betterSpeedMod={betterSpeedMod}
                        betterSpeedGrave={betterSpeedGrave}
                    />
                </Box>
            )}
        </Box>
    );
};
