/**
 * Metadata detail panel for a processing event group.
 * Fetches fresh speed stats from the incidents API.
 */

import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Chip from '@mui/material/Chip';
import Collapse from '@mui/material/Collapse';
import Grid from '@mui/material/Grid';
import IconButton from '@mui/material/IconButton';
import Paper from '@mui/material/Paper';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import ExpandLessIcon from '@mui/icons-material/ExpandLess';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import React, { useEffect, useMemo, useState } from 'react';
import {
    CorrelationStats,
    IncidentByType,
    IncidentsResponse,
    ProcessingEstadisticas,
    ProcessingEventDTO,
    ProcessingMetadata,
    ProcessingProblem,
    SeverityBreakdown,
    SpeedViolationsData,
    processingTrackingApi,
} from '../../api/processingTracking';
import { PROBLEM_TYPE_LABELS, SEV_COLORS } from './ingestionTypes';
import { formatDuration, formatNumber, normalizeEventType, translateRoadType } from './ingestionUtils';
import { MetricBox } from './IngestionComponents';
import { IncidentsDrilldown } from './IngestionIncidentsDrilldown';

interface MetadataDetailProps {
    meta: ProcessingMetadata;
    event: ProcessingEventDTO;
    onDebugSession?: (sessionId: string) => void;
}

export const MetadataDetail: React.FC<MetadataDetailProps> = ({ meta, onDebugSession }) => {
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

    // loadSessionRawData is used via onDebugSession prop — suppress unused warning
    void loadSessionRawData;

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
