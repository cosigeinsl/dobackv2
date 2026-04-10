/**
 * Mission Control — Admin Governance Dashboard
 *
 * Single surface for system truth: health, pipeline, data quality,
 * fleet, speed analysis, incidents, and docs of now.
 * All data is REAL — no mocks, no fallbacks, no marketing.
 */

import { useState, useEffect, useCallback } from 'react';
import {
    Box, Typography, Paper, Grid, Chip, Alert, CircularProgress,
    Table, TableBody, TableCell, TableHead, TableRow,
    Accordion, AccordionSummary, AccordionDetails,
    LinearProgress, Tooltip, IconButton, Divider, Switch, FormControlLabel
} from '@mui/material';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import RefreshIcon from '@mui/icons-material/Refresh';
import { MISSION_CONTROL_ENDPOINTS } from '../../config/api';

// Types matching backend MissionControlService
interface MissionControlStatus {
    timestamp: string;
    system: {
        status: 'healthy' | 'degraded' | 'unhealthy';
        database: { status: string; sizeBytes: number; sizePretty: string; tables: number; latencyMs: number };
        redis: { status: string; latencyMs: number };
        uptime: number;
        maintenanceMode: boolean;
        version: string;
    };
    pipeline: {
        jobs: { pending: number; processing: number; completed: number; failed: number; total: number };
        successRate: number;
        avgProcessingMs: number;
        throughputPerHour: number;
        lastProcessedAt: string | null;
        phases: Array<{ phase: string; avgMs: number; count: number }>;
        stuckJobs: number;
    };
    dataQuality: {
        gps: { total: number; withFix: number; fixPercent: number; altitudeGlitches: number };
        measurements: { stability: number; gps: number; rotativo: number };
        osmCoverage: { totalRoads: number; withMaxspeed: number; coveragePercent: number };
        emptyTables: string[];
    };
    fleet: {
        organizations: number;
        vehicles: number;
        sessions: { total: number; active: number; error: number };
        dateRange: { from: string | null; to: string | null };
        events: { grave: number; moderada: number; leve: number; total: number };
        geofenceEvents: number;
    };
    speedAnalysis: {
        total: number;
        byZone: Array<{ zone: string; confirmed: number; notConfirmed: number; rejected: number; total: number }>;
        resolutionRate: number;
        noEvidenceCount: number;
        noEvidencePercent: number;
    };
    incidents: {
        gpsEmpty: { vehiclesAffected: number; filesAffected: number; description: string };
        pipelineWarnings: number;
        sessionsWithoutGps: number;
        stuckFileStates: number;
        recentErrors: Array<{ message: string; timestamp: string; context?: string }>;
    };
    docsOfNow: {
        decisions: Array<{ date: string; decision: string; status: string; evidence?: string }>;
        knownIssues: Array<{ severity: string; issue: string; evidence: string }>;
        pendingWork: Array<{ item: string; priority: string }>;
    };
}

function StatusChip({ status }: { status: string }) {
    const color = status === 'healthy' || status === 'ok' || status === 'ACTIVE'
        ? 'success'
        : status === 'degraded' || status === 'warning'
            ? 'warning'
            : 'error';
    return <Chip label={status.toUpperCase()} color={color} size="small" variant="outlined" />;
}

function MetricCard({ label, value, sublabel, severity }: {
    label: string; value: string | number; sublabel?: string;
    severity?: 'success' | 'warning' | 'error' | 'info';
}) {
    const borderColor = severity === 'error' ? '#f44336'
        : severity === 'warning' ? '#ff9800'
        : severity === 'success' ? '#4caf50'
        : '#90caf9';

    return (
        <Paper sx={{ p: 2, borderLeft: `4px solid ${borderColor}`, height: '100%' }}>
            <Typography variant="caption" color="text.secondary" sx={{ textTransform: 'uppercase', letterSpacing: 1 }}>
                {label}
            </Typography>
            <Typography variant="h4" sx={{ fontWeight: 700, mt: 0.5, fontFamily: 'monospace' }}>
                {value}
            </Typography>
            {sublabel && (
                <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
                    {sublabel}
                </Typography>
            )}
        </Paper>
    );
}

function SeverityChip({ severity }: { severity: string }) {
    const color = severity === 'HIGH' || severity === 'GRAVE' ? 'error'
        : severity === 'MEDIUM' || severity === 'MODERADA' ? 'warning'
        : 'info';
    return <Chip label={severity} color={color} size="small" />;
}

function formatUptime(seconds: number): string {
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    return h > 24 ? `${Math.floor(h / 24)}d ${h % 24}h` : `${h}h ${m}m`;
}

function formatNumber(n: number): string {
    if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
    if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
    return String(n);
}

export default function MissionControlPage() {
    const [data, setData] = useState<MissionControlStatus | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [autoRefresh, setAutoRefresh] = useState(false);
    const [lastFetch, setLastFetch] = useState<Date | null>(null);

    const fetchData = useCallback(async () => {
        try {
            setLoading(true);
            const token = localStorage.getItem('token') || document.cookie.match(/token=([^;]+)/)?.[1];
            const res = await fetch(MISSION_CONTROL_ENDPOINTS.STATUS, {
                headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
                credentials: 'include',
            });
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            const json = await res.json();
            if (!json.success) throw new Error(json.error || 'Unknown error');
            setData(json.data);
            setError(null);
            setLastFetch(new Date());
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Error fetching data');
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => { fetchData(); }, [fetchData]);

    useEffect(() => {
        if (!autoRefresh) return;
        const interval = setInterval(fetchData, 30_000);
        return () => clearInterval(interval);
    }, [autoRefresh, fetchData]);

    if (loading && !data) {
        return (
            <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '60vh' }}>
                <CircularProgress />
                <Typography sx={{ ml: 2 }}>Loading Mission Control...</Typography>
            </Box>
        );
    }

    if (error && !data) {
        return <Alert severity="error" sx={{ m: 3 }}>Mission Control Error: {error}</Alert>;
    }

    if (!data) return null;

    const { system, pipeline, dataQuality, fleet, speedAnalysis, incidents, docsOfNow } = data;

    return (
        <Box sx={{ p: 3, maxWidth: 1400, mx: 'auto' }}>
            {/* Header */}
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
                <Box>
                    <Typography variant="h4" sx={{ fontWeight: 700 }}>
                        Mission Control
                    </Typography>
                    <Typography variant="body2" color="text.secondary">
                        DobackSoft V{system.version} — Admin Governance Dashboard
                    </Typography>
                </Box>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                    <StatusChip status={system.status} />
                    <FormControlLabel
                        control={<Switch checked={autoRefresh} onChange={(e) => setAutoRefresh(e.target.checked)} size="small" />}
                        label="Auto-refresh 30s"
                    />
                    <Tooltip title="Refresh now">
                        <IconButton onClick={fetchData} disabled={loading}>
                            <RefreshIcon />
                        </IconButton>
                    </Tooltip>
                    {lastFetch && (
                        <Typography variant="caption" color="text.secondary">
                            {lastFetch.toLocaleTimeString()}
                        </Typography>
                    )}
                </Box>
            </Box>

            {error && <Alert severity="warning" sx={{ mb: 2 }}>Last refresh failed: {error}</Alert>}

            {/* Section 1: System Health */}
            <Typography variant="h6" sx={{ mb: 1.5, fontWeight: 600 }}>System Health</Typography>
            <Grid container spacing={2} sx={{ mb: 3 }}>
                <Grid item xs={6} sm={3}>
                    <MetricCard label="Database" value={system.database.sizePretty}
                        sublabel={`${system.database.tables} tables, ${system.database.latencyMs}ms`}
                        severity={system.database.status === 'ok' ? 'success' : 'error'} />
                </Grid>
                <Grid item xs={6} sm={3}>
                    <MetricCard label="Redis" value={system.redis.status.toUpperCase()}
                        sublabel={`${system.redis.latencyMs}ms latency`}
                        severity={system.redis.status === 'ok' ? 'success' : 'error'} />
                </Grid>
                <Grid item xs={6} sm={3}>
                    <MetricCard label="Uptime" value={formatUptime(system.uptime)}
                        sublabel={system.maintenanceMode ? 'MAINTENANCE MODE' : 'Normal operation'}
                        severity={system.maintenanceMode ? 'warning' : 'success'} />
                </Grid>
                <Grid item xs={6} sm={3}>
                    <MetricCard label="Sessions" value={fleet.sessions.total}
                        sublabel={`${fleet.sessions.active} active, ${fleet.sessions.error} error`}
                        severity={fleet.sessions.error > 0 ? 'warning' : 'success'} />
                </Grid>
            </Grid>

            {/* Section 2: Pipeline Truth */}
            <Typography variant="h6" sx={{ mb: 1.5, fontWeight: 600 }}>Pipeline Truth</Typography>
            <Grid container spacing={2} sx={{ mb: 1 }}>
                <Grid item xs={6} sm={2.4}>
                    <MetricCard label="Completed" value={pipeline.jobs.completed}
                        severity="success" />
                </Grid>
                <Grid item xs={6} sm={2.4}>
                    <MetricCard label="Pending" value={pipeline.jobs.pending}
                        severity={pipeline.jobs.pending > 100 ? 'warning' : 'info'} />
                </Grid>
                <Grid item xs={6} sm={2.4}>
                    <MetricCard label="Processing" value={pipeline.jobs.processing}
                        severity={pipeline.stuckJobs > 0 ? 'warning' : 'info'} />
                </Grid>
                <Grid item xs={6} sm={2.4}>
                    <MetricCard label="Success Rate" value={`${pipeline.successRate}%`}
                        severity={pipeline.successRate >= 95 ? 'success' : pipeline.successRate >= 80 ? 'warning' : 'error'} />
                </Grid>
                <Grid item xs={6} sm={2.4}>
                    <MetricCard label="Throughput" value={`${pipeline.throughputPerHour}/h`}
                        sublabel="Last 24h" severity="info" />
                </Grid>
            </Grid>

            {/* Pipeline phases */}
            {pipeline.phases.length > 0 && (
                <Paper sx={{ p: 2, mb: 3 }}>
                    <Typography variant="subtitle2" sx={{ mb: 1 }}>Pipeline Phases</Typography>
                    <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
                        {pipeline.phases.map(p => (
                            <Chip key={p.phase} label={`${p.phase}: ${p.avgMs}ms (${p.count})`}
                                variant="outlined" size="small"
                                color={p.avgMs > 10000 ? 'warning' : 'default'} />
                        ))}
                    </Box>
                </Paper>
            )}

            {/* Section 3: Data Quality */}
            <Typography variant="h6" sx={{ mb: 1.5, fontWeight: 600 }}>Data Quality</Typography>
            <Grid container spacing={2} sx={{ mb: 1 }}>
                <Grid item xs={6} sm={3}>
                    <MetricCard label="GPS Fix Rate" value={`${dataQuality.gps.fixPercent}%`}
                        sublabel={`${formatNumber(dataQuality.gps.withFix)} / ${formatNumber(dataQuality.gps.total)}`}
                        severity={dataQuality.gps.fixPercent >= 99 ? 'success' : dataQuality.gps.fixPercent >= 90 ? 'warning' : 'error'} />
                </Grid>
                <Grid item xs={6} sm={3}>
                    <MetricCard label="Altitude Glitches" value={dataQuality.gps.altitudeGlitches}
                        sublabel=">3600m filtered"
                        severity={dataQuality.gps.altitudeGlitches > 0 ? 'warning' : 'success'} />
                </Grid>
                <Grid item xs={6} sm={3}>
                    <MetricCard label="OSM Roads" value={formatNumber(dataQuality.osmCoverage.totalRoads)}
                        sublabel={`${dataQuality.osmCoverage.coveragePercent}% with maxspeed`}
                        severity={dataQuality.osmCoverage.coveragePercent >= 30 ? 'info' : 'warning'} />
                </Grid>
                <Grid item xs={6} sm={3}>
                    <MetricCard label="Stability Measurements" value={formatNumber(dataQuality.measurements.stability)}
                        sublabel={`GPS: ${formatNumber(dataQuality.measurements.gps)}, Rot: ${formatNumber(dataQuality.measurements.rotativo)}`}
                        severity="info" />
                </Grid>
            </Grid>

            {dataQuality.emptyTables.length > 0 && (
                <Alert severity="warning" sx={{ mb: 3 }}>
                    Empty pipeline tables: {dataQuality.emptyTables.join(', ')}
                </Alert>
            )}

            {/* Section 4: Speed Analysis */}
            <Typography variant="h6" sx={{ mb: 1.5, fontWeight: 600 }}>Speed Analysis</Typography>
            <Grid container spacing={2} sx={{ mb: 1 }}>
                <Grid item xs={6} sm={3}>
                    <MetricCard label="Resolution Rate" value={`${speedAnalysis.resolutionRate}%`}
                        sublabel={`${speedAnalysis.total} total violations`}
                        severity={speedAnalysis.resolutionRate >= 80 ? 'success' : speedAnalysis.resolutionRate >= 50 ? 'warning' : 'error'} />
                </Grid>
                <Grid item xs={6} sm={3}>
                    <MetricCard label="NO_EVIDENCE" value={speedAnalysis.noEvidenceCount}
                        sublabel={`${speedAnalysis.noEvidencePercent}% unresolved`}
                        severity={speedAnalysis.noEvidencePercent <= 20 ? 'success' : 'warning'} />
                </Grid>
            </Grid>

            {speedAnalysis.byZone.length > 0 && (
                <Paper sx={{ p: 2, mb: 3 }}>
                    <Typography variant="subtitle2" sx={{ mb: 1 }}>Speed Violations by Zone</Typography>
                    <Table size="small">
                        <TableHead>
                            <TableRow>
                                <TableCell>Zone</TableCell>
                                <TableCell align="right">Confirmed</TableCell>
                                <TableCell align="right">Not Confirmed</TableCell>
                                <TableCell align="right">Rejected</TableCell>
                                <TableCell align="right">Total</TableCell>
                                <TableCell align="right">Resolution</TableCell>
                            </TableRow>
                        </TableHead>
                        <TableBody>
                            {speedAnalysis.byZone.map(z => (
                                <TableRow key={z.zone}>
                                    <TableCell sx={{ fontWeight: 600 }}>{z.zone}</TableCell>
                                    <TableCell align="right">{z.confirmed}</TableCell>
                                    <TableCell align="right">{z.notConfirmed}</TableCell>
                                    <TableCell align="right">{z.rejected}</TableCell>
                                    <TableCell align="right">{z.total}</TableCell>
                                    <TableCell align="right">
                                        {z.total > 0 ? `${Math.round(((z.confirmed + z.notConfirmed) / z.total) * 100)}%` : '-'}
                                    </TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                </Paper>
            )}

            {/* Section 5: Fleet Summary */}
            <Typography variant="h6" sx={{ mb: 1.5, fontWeight: 600 }}>Fleet</Typography>
            <Grid container spacing={2} sx={{ mb: 3 }}>
                <Grid item xs={4} sm={2}>
                    <MetricCard label="Organizations" value={fleet.organizations} severity="info" />
                </Grid>
                <Grid item xs={4} sm={2}>
                    <MetricCard label="Vehicles" value={fleet.vehicles} severity="info" />
                </Grid>
                <Grid item xs={4} sm={2}>
                    <MetricCard label="Geofence Events" value={fleet.geofenceEvents} severity="info" />
                </Grid>
                <Grid item xs={4} sm={2}>
                    <MetricCard label="Events GRAVE" value={fleet.events.grave}
                        severity={fleet.events.grave > 0 ? 'error' : 'success'} />
                </Grid>
                <Grid item xs={4} sm={2}>
                    <MetricCard label="MODERADA" value={fleet.events.moderada}
                        severity={fleet.events.moderada > 10 ? 'warning' : 'info'} />
                </Grid>
                <Grid item xs={4} sm={2}>
                    <MetricCard label="LEVE" value={fleet.events.leve} severity="info" />
                </Grid>
            </Grid>

            {/* Section 6: Incident Intelligence */}
            <Accordion defaultExpanded>
                <AccordionSummary expandIcon={<ExpandMoreIcon />}>
                    <Typography variant="h6" sx={{ fontWeight: 600 }}>Incident Intelligence</Typography>
                </AccordionSummary>
                <AccordionDetails>
                    <Grid container spacing={2} sx={{ mb: 2 }}>
                        <Grid item xs={6} sm={3}>
                            <MetricCard label="Sessions without GPS" value={incidents.sessionsWithoutGps}
                                severity={incidents.sessionsWithoutGps > 0 ? 'warning' : 'success'} />
                        </Grid>
                        <Grid item xs={6} sm={3}>
                            <MetricCard label="Stuck FileStates" value={incidents.stuckFileStates}
                                severity={incidents.stuckFileStates > 0 ? 'warning' : 'success'} />
                        </Grid>
                    </Grid>
                    {incidents.gpsEmpty.description && (
                        <Alert severity="info" sx={{ mb: 2 }}>
                            <strong>GPS Firmware Issue:</strong> {incidents.gpsEmpty.description}
                        </Alert>
                    )}
                </AccordionDetails>
            </Accordion>

            <Divider sx={{ my: 2 }} />

            {/* Section 7: Docs of Now */}
            <Accordion defaultExpanded>
                <AccordionSummary expandIcon={<ExpandMoreIcon />}>
                    <Typography variant="h6" sx={{ fontWeight: 600 }}>Docs of Now</Typography>
                </AccordionSummary>
                <AccordionDetails>
                    {/* Active Decisions */}
                    <Typography variant="subtitle1" sx={{ fontWeight: 600, mb: 1 }}>Active Decisions</Typography>
                    <Table size="small" sx={{ mb: 3 }}>
                        <TableHead>
                            <TableRow>
                                <TableCell>Date</TableCell>
                                <TableCell>Decision</TableCell>
                                <TableCell>Evidence</TableCell>
                            </TableRow>
                        </TableHead>
                        <TableBody>
                            {docsOfNow.decisions.map((d, i) => (
                                <TableRow key={i}>
                                    <TableCell sx={{ whiteSpace: 'nowrap' }}>{d.date}</TableCell>
                                    <TableCell>{d.decision}</TableCell>
                                    <TableCell>
                                        <Typography variant="caption" sx={{ fontFamily: 'monospace', color: 'text.secondary' }}>
                                            {d.evidence}
                                        </Typography>
                                    </TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>

                    {/* Known Issues */}
                    <Typography variant="subtitle1" sx={{ fontWeight: 600, mb: 1 }}>Known Issues</Typography>
                    <Table size="small" sx={{ mb: 3 }}>
                        <TableHead>
                            <TableRow>
                                <TableCell>Severity</TableCell>
                                <TableCell>Issue</TableCell>
                                <TableCell>Evidence</TableCell>
                            </TableRow>
                        </TableHead>
                        <TableBody>
                            {docsOfNow.knownIssues.map((issue, i) => (
                                <TableRow key={i}>
                                    <TableCell><SeverityChip severity={issue.severity} /></TableCell>
                                    <TableCell>{issue.issue}</TableCell>
                                    <TableCell>
                                        <Typography variant="caption" sx={{ fontFamily: 'monospace', color: 'text.secondary' }}>
                                            {issue.evidence}
                                        </Typography>
                                    </TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>

                    {/* Pending Work */}
                    <Typography variant="subtitle1" sx={{ fontWeight: 600, mb: 1 }}>Pending Work</Typography>
                    <Table size="small">
                        <TableHead>
                            <TableRow>
                                <TableCell>Priority</TableCell>
                                <TableCell>Item</TableCell>
                            </TableRow>
                        </TableHead>
                        <TableBody>
                            {docsOfNow.pendingWork.map((item, i) => (
                                <TableRow key={i}>
                                    <TableCell><SeverityChip severity={item.priority} /></TableCell>
                                    <TableCell>{item.item}</TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                </AccordionDetails>
            </Accordion>

            {/* Footer */}
            <Box sx={{ mt: 3, pt: 2, borderTop: '1px solid', borderColor: 'divider', textAlign: 'center' }}>
                <Typography variant="caption" color="text.secondary">
                    Mission Control — All data is live from {data.timestamp ? new Date(data.timestamp).toLocaleString() : '—'}
                    {' '} — No mocks, no fallbacks.
                </Typography>
            </Box>
        </Box>
    );
}
