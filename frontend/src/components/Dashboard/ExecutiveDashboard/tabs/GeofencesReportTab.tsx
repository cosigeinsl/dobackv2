import { DocumentArrowDownIcon, MapPinIcon, XMarkIcon } from '@heroicons/react/24/outline';
import React, { useEffect, useMemo, useState } from 'react';
import {
    Bar,
    BarChart,
    CartesianGrid,
    Legend,
    Pie,
    PieChart,
    ResponsiveContainer,
    Tooltip,
    XAxis,
    YAxis
} from 'recharts';
import {
    GeofencesGpsRawEntry,
    GeofencesInsight,
    GeofencesInsightSeverity,
    GeofencesReport,
    GeofencesReportSegmentEntry,
    GeofencesReportSummaryEntry,
    GeofencesReportVehicle,
    GeofencesRotativoRawEntry,
    GeofencesSampleEntry,
    GeofencesSessionReport,
    kpiService
} from '../../../../services/kpiService';
import { usePDFExport } from '../../../../hooks/usePDFExport';
import { logger } from '../../../../utils/logger';
import SelectedFiltersBar from '../../../../components/filters/SelectedFiltersBar';

const KEY_OPTIONS: Array<{ key: string; label: string }> = [
    { key: 'clave1', label: 'Clave 1 (Parque)' },
    { key: 'clave2', label: 'Clave 2 (Emergencia en movimiento)' },
    { key: 'clave3', label: 'Clave 3 (Emergencia parado)' },
    { key: 'clave5', label: 'Clave 5 (Fuera de parque sin rotativo)' },
    { key: 'sin_clasificar', label: 'Sin clasificar' }
];

const CLAVE_LABELS: Record<string, string> = KEY_OPTIONS.reduce((acc, option) => {
    acc[option.key] = option.label;
    return acc;
}, {} as Record<string, string>);

type SortDirection = 'asc' | 'desc';
type SegmentSortColumn = 'clave' | 'geocerca' | 'sessionId' | 'inicio' | 'fin' | 'duracion' | 'distancia' | 'muestras';

const segmentColumns: Array<{ key: SegmentSortColumn; label: string }> = [
    { key: 'clave', label: 'Clave' },
    { key: 'geocerca', label: 'Geocerca' },
    { key: 'sessionId', label: 'Sesión' },
    { key: 'inicio', label: 'Inicio' },
    { key: 'fin', label: 'Fin' },
    { key: 'duracion', label: 'Duración' },
    { key: 'distancia', label: 'Distancia' },
    { key: 'muestras', label: 'Muestras' }
];

const severityStyles: Record<string, string> = {
    info: 'border-blue-200 bg-blue-50 text-blue-700',
    warn: 'border-amber-200 bg-amber-50 text-amber-700',
    critical: 'border-red-200 bg-red-50 text-red-700'
};

const coverageFillStyles: Record<GeofencesInsightSeverity, string> = {
    info: 'bg-emerald-500',
    warn: 'bg-amber-500',
    critical: 'bg-red-500'
};

const badgeStyles: Record<GeofencesInsightSeverity, string> = {
    info: 'border border-emerald-200 bg-emerald-50 text-emerald-700',
    warn: 'border border-amber-200 bg-amber-50 text-amber-700',
    critical: 'border border-red-200 bg-red-50 text-red-700'
};

type SessionKey = string; // 'all', 'unknown', or numeric string

type DetailViewState = {
    title: string;
    vehicleLabel: string;
    sessionLabel?: string;
    samples: GeofencesSampleEntry[];
    gpsLines: GeofencesGpsRawEntry[];
    rotativoLines: GeofencesRotativoRawEntry[];
};

const formatDuration = (seconds: number): string => {
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const secs = Math.floor(seconds % 60);
    return `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
};

const formatDistance = (km: number): string => {
    if (km < 1) {
        return `${(km * 1000).toFixed(0)} m`;
    }
    return `${km.toFixed(2)} km`;
};

const parseTimestampToMillis = (value: string): number => {
    if (!value) {
        return Number.NaN;
    }
    const parsed = new Date(value);
    if (!Number.isNaN(parsed.getTime())) {
        return parsed.getTime();
    }
    const match = value.match(/^(\d{2})\/(\d{2})\/(\d{4})[ T](\d{2}):(\d{2}):(\d{2})$/);
    if (!match) {
        return Number.NaN;
    }
    const [, day, month, year, hour, minute, second] = match;
    return new Date(
        Number.parseInt(year, 10),
        Number.parseInt(month, 10) - 1,
        Number.parseInt(day, 10),
        Number.parseInt(hour, 10),
        Number.parseInt(minute, 10),
        Number.parseInt(second, 10)
    ).getTime();
};

const formatTimestamp = (value: string) => {
    const millis = parseTimestampToMillis(value);
    return Number.isNaN(millis) ? value : new Date(millis).toLocaleString('es-ES');
};

const formatMsToDuration = (ms: number): string => {
    if (!Number.isFinite(ms)) {
        return '00:00:00';
    }
    const seconds = Math.max(0, Math.round(ms / 1000));
    return formatDuration(seconds);
};

const sessionKey = (value: number | null): SessionKey => (value !== null ? String(value) : 'unknown');

const clampRatio = (ratio: number | null | undefined): number => {
    if (typeof ratio !== 'number' || !Number.isFinite(ratio)) {
        return 0;
    }
    if (ratio < 0) {
        return 0;
    }
    if (ratio > 1) {
        return 1;
    }
    return ratio;
};

const getCoverageSeverity = (ratio: number | null | undefined): GeofencesInsightSeverity => {
    const value = clampRatio(ratio);
    if (value <= 0.6) {
        return 'critical';
    }
    if (value <= 0.8) {
        return 'warn';
    }
    return 'info';
};

const getOfflineSeverity = (maxGapMinutes: number | null | undefined, events: number | null | undefined): GeofencesInsightSeverity => {
    const gap = typeof maxGapMinutes === 'number' && Number.isFinite(maxGapMinutes) ? maxGapMinutes : 0;
    const eventCount = typeof events === 'number' && Number.isFinite(events) ? events : 0;
    if (gap >= 1440) {
        return 'critical';
    }
    if (gap >= 60 || eventCount > 0) {
        return 'warn';
    }
    return 'info';
};

const formatRatioPercent = (ratio: number | null | undefined): string => {
    if (typeof ratio !== 'number' || !Number.isFinite(ratio)) {
        return 'Sin datos';
    }
    return `${(clampRatio(ratio) * 100).toFixed(1)}%`;
};

const formatMinutesSummary = (minutes: number | null | undefined): string => {
    if (typeof minutes !== 'number' || !Number.isFinite(minutes) || minutes <= 0) {
        return 'Sin huecos';
    }
    if (minutes >= 120) {
        return `${(minutes / 60).toFixed(1)} h`;
    }
    return `${minutes.toFixed(1)} min`;
};

const BatteryBar: React.FC<{ label: string; ratio: number | null | undefined; helper?: string }> = ({ label, ratio, helper }) => {
    const hasValue = typeof ratio === 'number' && Number.isFinite(ratio);
    const normalized = clampRatio(ratio);
    const severity = getCoverageSeverity(hasValue ? ratio : null);
    const percentage = hasValue ? `${(normalized * 100).toFixed(1)}%` : 'Sin datos';

    return (
        <div className="space-y-1">
            <div className="flex items-center justify-between text-xs text-slate-600">
                <span className="font-semibold text-slate-700">{label}</span>
                <span>{percentage}</span>
            </div>
            <div className="h-3 w-full overflow-hidden rounded-full bg-slate-200">
                <div
                    className={`h-full transition-all duration-300 ${coverageFillStyles[severity]}`}
                    style={{ width: `${hasValue ? normalized * 100 : 0}%` }}
                />
            </div>
            {helper && <p className="text-[11px] text-slate-500">{helper}</p>}
        </div>
    );
};

const DiagnosticBadge: React.FC<{
    severity: GeofencesInsightSeverity;
    title: string;
    value: string;
    helper?: string;
}> = ({ severity, title, value, helper }) => {
    return (
        <div className={`rounded-lg px-4 py-3 text-sm shadow-sm ${badgeStyles[severity]}`}>
            <p className="text-xs font-semibold uppercase tracking-wide">{severity}</p>
            <p className="mt-1 text-base font-semibold">{value}</p>
            <p className="text-sm text-slate-600">{title}</p>
            {helper && <p className="mt-1 text-xs text-slate-500">{helper}</p>}
        </div>
    );
};

const formatSessionLabel = (sessionId: SessionKey, session?: GeofencesSessionReport | null): string => {
    if (sessionId === 'all') {
        return 'Todas las sesiones';
    }
    if (sessionId === 'unknown') {
        return 'Sin sesión';
    }
    if (session) {
        const start = new Date(session.startTimestamp);
        return `Sesión #${sessionId} (${start.toLocaleString('es-ES')})`;
    }
    return `Sesión #${sessionId}`;
};

const getSuspectKeys = (insight: GeofencesInsight): string[] | undefined => {
    const suspect = insight.context?.suspectKeys;
    if (Array.isArray(suspect) && suspect.length > 0) {
        return suspect.filter((value): value is string => typeof value === 'string');
    }
    return undefined;
};

export const GeofencesReportTab: React.FC = () => {
    const [report, setReport] = useState<GeofencesReport | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    
    // Hook para exportación PDF
    const { exportEnhancedTabToPDF, isExporting } = usePDFExport();
    const [selectedVehicleId, setSelectedVehicleId] = useState<string | null>(null);
    const [selectedSessionId, setSelectedSessionId] = useState<SessionKey>('all');
    const [activeKeys, setActiveKeys] = useState<Set<string>>(() => new Set(KEY_OPTIONS.map((option) => option.key)));
    const [detailView, setDetailView] = useState<DetailViewState | null>(null);
    const [showOnlyUnclassified, setShowOnlyUnclassified] = useState(false);
    const [segmentSort, setSegmentSort] = useState<{ column: SegmentSortColumn; direction: SortDirection }>({
        column: 'inicio',
        direction: 'asc'
    });

    useEffect(() => {
        const fetchReport = async () => {
            try {
                setLoading(true);
                setError(null);

                const result = await kpiService.getGeofencesReport();

                if (!result || !Array.isArray(result.vehicles) || result.vehicles.length === 0) {
                    setError('Reporte no disponible actualmente');
                    setReport(null);
                    return;
                }

                setReport(result);
                setSelectedVehicleId(result.vehicles[0]?.vehicleId ?? null);
                setSelectedSessionId('all');
                setActiveKeys(new Set(KEY_OPTIONS.map((option) => option.key)));

                logger.info('Reporte geocercas cargado', {
                    generadoEn: result.generadoEn,
                    vehiculos: result.vehicles.length
                });
            } catch (err) {
                const errorMessage = err instanceof Error ? err.message : 'Error cargando reporte';
                setError(errorMessage);
                setReport(null);
                logger.error('Error cargando reporte geocercas', { error: err });
            } finally {
                setLoading(false);
            }
        };

        fetchReport();
    }, []);

    useEffect(() => {
        if (!report || !Array.isArray(report.vehicles) || report.vehicles.length === 0) {
            return;
        }
        if (!selectedVehicleId || !report.vehicles.some((vehicle) => vehicle.vehicleId === selectedVehicleId)) {
            setSelectedVehicleId(report.vehicles[0]?.vehicleId ?? null);
            setSelectedSessionId('all');
        }
    }, [report, selectedVehicleId]);

    const vehicles = useMemo<GeofencesReportVehicle[]>(() => report?.vehicles ?? [], [report]);
    const selectedVehicle = useMemo<GeofencesReportVehicle | null>(
        () => vehicles.find((vehicle) => vehicle.vehicleId === selectedVehicleId) ?? null,
        [vehicles, selectedVehicleId]
    );

    useEffect(() => {
        setSelectedSessionId('all');
    }, [selectedVehicleId]);

    const sessions = useMemo<GeofencesSessionReport[]>(() => selectedVehicle?.sessions ?? [], [selectedVehicle]);
    const selectedSession = useMemo<GeofencesSessionReport | null>(
        () => (selectedSessionId !== 'all' ? sessions.find((session) => session.sessionId === selectedSessionId) ?? null : null),
        [sessions, selectedSessionId]
    );

    const rotativoIntervals = useMemo(() => selectedVehicle?.rotativoIntervals ?? [], [selectedVehicle]);
    const gpsIntervals = useMemo(() => selectedVehicle?.gpsIntervals ?? [], [selectedVehicle]);

    // ✅ FASE 10.6: Usar longestRotativoOnMinutes del backend (ya no se calcula en frontend)
    const longestRotativoOnMinutes = useMemo(() => {
        if (selectedSession?.longestRotativoOnMinutes !== undefined) {
            return selectedSession.longestRotativoOnMinutes;
        }
        return 0;
    }, [selectedSession]);

    const maxGpsGapMinutes = useMemo(() => {
        if (gpsIntervals.length === 0) {
            return 0;
        }
        const maxGapMs = gpsIntervals.reduce((max, interval) => Math.max(max, interval.gapMs), 0);
        return maxGapMs / 60000;
    }, [gpsIntervals]);

    // ✅ FASE 10.6: Usar porcentajes del backend (ya no se calculan en frontend)
    const sessionClave2RotativoPercentage = selectedSession?.sessionClave2RotativoPercentage ?? null;
    const sessionClave5RotativoPercentage = selectedSession?.sessionClave5RotativoPercentage ?? null;

    const schemaVersion = useMemo(() => {
        if (report && typeof report === 'object' && 'schemaVersion' in report) {
            const candidate = (report as GeofencesReport & { schemaVersion?: string | null }).schemaVersion;
            if (typeof candidate === 'string' && candidate.trim().length > 0) {
                return candidate;
            }
        }
        return '3.0.0';
    }, [report]);

    const vehicleDiagnostics = useMemo(() => {
        if (!selectedVehicle) {
            return null;
        }
        const extended = selectedVehicle as GeofencesReportVehicle & {
            rotativoMeasuredRatio?: number | null;
            rotativoMeasuredRatioByKey?: Record<string, number>;
            offlineDurationMaxMin?: number | null;
            offlineEventsCount?: number | null;
        };
        return {
            coverage: extended.rotativoMeasuredRatio ?? null,
            coverageByKey: extended.rotativoMeasuredRatioByKey ?? {},
            offlineMaxMinutes: extended.offlineDurationMaxMin ?? null,
            offlineEvents: extended.offlineEventsCount ?? null
        };
    }, [selectedVehicle]);

    const sessionDiagnostics = useMemo(() => {
        if (!selectedSession) {
            return null;
        }
        const extended = selectedSession as GeofencesSessionReport & {
            rotativoMeasuredRatio?: number | null;
            rotativoMeasuredRatioByKey?: Record<string, number>;
            gpsGapCriticalCount?: number | null;
            rotativoOnGapWarnCount?: number | null;
            rotativoOnGapCriticalCount?: number | null;
            rotativoOnGapMaxSeconds?: number | null;
        };

        const ratioByKey = extended.rotativoMeasuredRatioByKey ?? {};
        const coverageClave2 = ratioByKey['2'] ?? ratioByKey['clave2'] ?? null;
        const coverageClave3 = ratioByKey['3'] ?? ratioByKey['clave3'] ?? null;
        const coverageOtros = ratioByKey['otros'] ?? ratioByKey['otros_claves'] ?? null;

        const maxGapMinutes = (selectedSession.maxGpsGapSeconds ?? 0) / 60;
        const gpsGapCriticalCount = extended.gpsGapCriticalCount ?? 0;

        const rotativoMissingRatio = selectedSession.rotativoMissingRatio ?? 0;
        const rotativoMissingSeverity = getCoverageSeverity(1 - rotativoMissingRatio);

        return {
            coverage: extended.rotativoMeasuredRatio ?? null,
            coverageClave2,
            coverageClave3,
            coverageOtros,
            rotativoMissingRatio,
            rotativoMissingSeverity,
            maxGapMinutes,
            gpsGapCriticalCount,
            rotativoOnGapWarn: extended.rotativoOnGapWarnCount ?? 0,
            rotativoOnGapCritical: extended.rotativoOnGapCriticalCount ?? 0,
            rotativoOnGapMaxMinutes: (extended.rotativoOnGapMaxSeconds ?? 0) / 60
        };
    }, [selectedSession]);

    const unclassifiedDiagnostics = useMemo(() => {
        if (!selectedVehicle) {
            return null;
        }
        const totalSamplesVehicle = selectedVehicle.resumen.reduce((acc, entry) => acc + entry.muestras, 0);
        const sinClasificarVehicle = selectedVehicle.resumen.find((entry) => entry.clave === 'sin_clasificar');
        const baseSummary = sinClasificarVehicle
            ? {
                sampleCount: sinClasificarVehicle.muestras,
                durationSeconds: sinClasificarVehicle.duracionSegundos,
                distanceKm: sinClasificarVehicle.distanciaKm,
                ratio: totalSamplesVehicle > 0 ? sinClasificarVehicle.muestras / totalSamplesVehicle : 0
            }
            : {
                sampleCount: 0,
                durationSeconds: 0,
                distanceKm: 0,
                ratio: 0
            };
        const diagnostics = selectedVehicle.unclassifiedDiagnostics;
        const summary = diagnostics?.summary ?? baseSummary;
        const bySession =
            diagnostics?.bySession ??
            sessions.map((session) => {
                const sinMetrics = session.keyMetrics['sin_clasificar'] ?? {
                    samples: 0,
                    distanceKm: 0,
                    durationSeconds: 0,
                    rotativoOnSamples: 0,
                    rotativoMissingSamples: 0
                };
                const extendedSession = session as GeofencesSessionReport & { rotativoMeasuredRatio?: number | null };
                return {
                    sessionId: session.sessionId,
                    sampleCount: sinMetrics.samples,
                    ratio: session.sinClasificarRatio ?? (session.totalSamples > 0 ? sinMetrics.samples / session.totalSamples : 0),
                    rotativoMeasuredRatio: extendedSession.rotativoMeasuredRatio ?? null,
                    distanceKm: sinMetrics.distanceKm,
                    durationSeconds: sinMetrics.durationSeconds
                };
            });
        const byFile = diagnostics?.byFile ?? [];
        return { summary, bySession, byFile };
    }, [selectedVehicle, sessions]);

    const selectedSessionUnclassified = useMemo(() => {
        if (!selectedSession) {
            return null;
        }
        const sinMetrics = selectedSession.keyMetrics['sin_clasificar'];
        if (!sinMetrics) {
            return {
                sampleCount: 0,
                ratio: selectedSession.sinClasificarRatio ?? 0,
                distanceKm: 0,
                durationSeconds: 0
            };
        }
        return {
            sampleCount: sinMetrics.samples,
            ratio: selectedSession.sinClasificarRatio ?? 0,
            distanceKm: sinMetrics.distanceKm,
            durationSeconds: sinMetrics.durationSeconds
        };
    }, [selectedSession]);

    const topUnclassifiedSessions = useMemo(() => {
        if (!unclassifiedDiagnostics) {
            return [];
        }
        return [...unclassifiedDiagnostics.bySession].sort((a, b) => b.ratio - a.ratio).slice(0, 5);
    }, [unclassifiedDiagnostics]);

    const topUnclassifiedFiles = useMemo(() => {
        if (!unclassifiedDiagnostics) {
            return [];
        }
        return [...unclassifiedDiagnostics.byFile].sort((a, b) => b.ratio - a.ratio).slice(0, 5);
    }, [unclassifiedDiagnostics]);

    const summarySource = useMemo<GeofencesReportSummaryEntry[]>(() => {
        if (!selectedVehicle) {
            return [];
        }
        if (selectedSessionId !== 'all' && selectedSession) {
            return KEY_OPTIONS.map((option) => {
                const metrics = selectedSession.keyMetrics[option.key] ?? {
                    samples: 0,
                    distanceKm: 0,
                    durationSeconds: 0,
                    rotativoOnSamples: 0,
                    rotativoMissingSamples: 0
                };
                return {
                    clave: option.key,
                    muestras: metrics.samples,
                    duracionSegundos: metrics.durationSeconds,
                    distanciaKm: metrics.distanceKm,
                    rotativoEncendido: metrics.rotativoOnSamples,
                    geocercas: []
                };
            });
        }
        return selectedVehicle.resumen;
    }, [selectedVehicle, selectedSessionId, selectedSession]);

    const filteredSummary = useMemo<GeofencesReportSummaryEntry[]>(() => {
        return summarySource.filter((item) => activeKeys.has(item.clave));
    }, [summarySource, activeKeys]);

    const filteredSegments = useMemo<GeofencesReportSegmentEntry[]>(() => {
        if (!selectedVehicle) {
            return [];
        }
        return selectedVehicle.segmentos.filter((segment) => {
            if (!activeKeys.has(segment.clave)) {
                return false;
            }
            if (selectedSessionId === 'all') {
                return true;
            }
            return sessionKey(segment.sessionId) === selectedSessionId;
        });
    }, [selectedVehicle, activeKeys, selectedSessionId]);

    const sortedSegments = useMemo<GeofencesReportSegmentEntry[]>(() => {
        const list = [...filteredSegments];
        const { column, direction } = segmentSort;
        const multiplier = direction === 'asc' ? 1 : -1;
        list.sort((a, b) => {
            switch (column) {
                case 'clave':
                    return (a.clave || '').localeCompare(b.clave || '') * multiplier;
                case 'geocerca':
                    return (a.geocerca || '').localeCompare(b.geocerca || '') * multiplier;
                case 'sessionId':
                    return ((a.sessionId ?? -1) - (b.sessionId ?? -1)) * multiplier;
                case 'inicio': {
                    const aTs = parseTimestampToMillis(a.inicio);
                    const bTs = parseTimestampToMillis(b.inicio);
                    return ((Number.isNaN(aTs) ? 0 : aTs) - (Number.isNaN(bTs) ? 0 : bTs)) * multiplier;
                }
                case 'fin': {
                    const aTs = parseTimestampToMillis(a.fin);
                    const bTs = parseTimestampToMillis(b.fin);
                    return ((Number.isNaN(aTs) ? 0 : aTs) - (Number.isNaN(bTs) ? 0 : bTs)) * multiplier;
                }
                case 'duracion':
                    return (a.duracionSegundos - b.duracionSegundos) * multiplier;
                case 'distancia':
                    return (a.distanciaKm - b.distanciaKm) * multiplier;
                case 'muestras':
                    return (a.muestras - b.muestras) * multiplier;
                default:
                    return 0;
            }
        });
        return list;
    }, [filteredSegments, segmentSort]);

    const chartData = filteredSummary.map((item) => ({
        name: CLAVE_LABELS[item.clave] || item.clave,
        muestras: item.muestras,
        duracion: Math.round((item.duracionSegundos / 3600) * 10) / 10,
        distancia: Math.round(item.distanciaKm * 100) / 100
    }));

    const pieData = filteredSummary.map((item) => ({
        name: CLAVE_LABELS[item.clave] || item.clave,
        value: item.muestras
    }));

    const vehicleInsights = useMemo<GeofencesInsight[]>(() => selectedVehicle?.insights ?? [], [selectedVehicle]);

    const sessionInsights = useMemo(
        () =>
            sessions.flatMap((session) =>
                (session.insights ?? []).map((insight) => ({
                    insight,
                    session
                }))
            ),
        [sessions]
    );

    const toggleKey = (key: string) => {
        setActiveKeys((prev) => {
            const next = new Set(prev);
            if (next.has(key)) {
                next.delete(key);
            } else {
                next.add(key);
            }
            return next;
        });
    };

    const selectAllKeys = () => {
        setActiveKeys(new Set(KEY_OPTIONS.map((option) => option.key)));
    };

    const clearKeys = () => {
        setActiveKeys(new Set());
    };

    const handleSegmentSort = (column: SegmentSortColumn) => {
        setSegmentSort((prev) => {
            if (prev.column === column) {
                return {
                    column,
                    direction: prev.direction === 'asc' ? 'desc' : 'asc'
                };
            }
            return { column, direction: 'desc' };
        });
    };

    const handleInsightClick = (insight: GeofencesInsight, sessionId?: SessionKey) => {
        if (sessionId) {
            setSelectedSessionId(sessionId);
        }
        const suspectKeys = getSuspectKeys(insight);
        if (suspectKeys && suspectKeys.length > 0) {
            setActiveKeys(new Set(suspectKeys));
        }
    };

    const buildDetailFromSummary = (
        vehicle: GeofencesReportVehicle,
        summary: GeofencesReportSummaryEntry,
        sessionFilter?: SessionKey
    ) => {
        const samplesSource = vehicle.samples ?? [];
        const gpsSource = vehicle.gpsRaw ?? [];
        const rotativoSource = vehicle.rotativoRaw ?? [];
        const targetSession = sessionFilter && sessionFilter !== 'all' ? sessionFilter : selectedSessionId !== 'all' ? selectedSessionId : undefined;

        const samples = samplesSource.filter((sample) => {
            if (targetSession && sessionKey(sample.sessionId) !== targetSession) {
                return false;
            }
            return sample.recommendedKey === summary.clave;
        });

        if (samples.length === 0) {
            setDetailView({
                title: `${CLAVE_LABELS[summary.clave] || summary.clave} • ${vehicle.vehicleName ?? vehicle.vehicleId} • Sin registros`,
                vehicleLabel: vehicle.vehicleName ?? vehicle.vehicleId,
                sessionLabel: targetSession ? formatSessionLabel(targetSession, sessions.find((s) => s.sessionId === targetSession) ?? null) : undefined,
                samples: [],
                gpsLines: [],
                rotativoLines: []
            });
            return;
        }

        const timestamps = samples
            .map((sample) => parseTimestampToMillis(sample.timestamp))
            .filter((value) => !Number.isNaN(value));
        const minTs = Math.min(...timestamps);
        const maxTs = Math.max(...timestamps);

        if (timestamps.length === 0) {
            setDetailView({
                title: `${CLAVE_LABELS[summary.clave] || summary.clave} • ${vehicle.vehicleName ?? vehicle.vehicleId} • Sin registros`,
                vehicleLabel: vehicle.vehicleName ?? vehicle.vehicleId,
                sessionLabel: targetSession ? formatSessionLabel(targetSession, sessions.find((s) => s.sessionId === targetSession) ?? null) : undefined,
                samples: [],
                gpsLines: [],
                rotativoLines: []
            });
            return;
        }

        const gpsLines = gpsSource.filter((line) => {
            if (targetSession && sessionKey(line.sessionId) !== targetSession) {
                return false;
            }
            const ts = parseTimestampToMillis(line.timestamp);
            return !Number.isNaN(ts) && ts >= minTs && ts <= maxTs;
        });
        const rotativoLines = rotativoSource.filter((line) => {
            if (targetSession && sessionKey(line.sessionId) !== targetSession) {
                return false;
            }
            const ts = parseTimestampToMillis(line.timestamp);
            return !Number.isNaN(ts) && ts >= minTs && ts <= maxTs;
        });

        setDetailView({
            title: `${CLAVE_LABELS[summary.clave] || summary.clave} • ${vehicle.vehicleName ?? vehicle.vehicleId} • ${samples.length.toLocaleString()} muestras`,
            vehicleLabel: vehicle.vehicleName ?? vehicle.vehicleId,
            sessionLabel: targetSession ? formatSessionLabel(targetSession, sessions.find((s) => s.sessionId === targetSession) ?? null) : undefined,
            samples,
            gpsLines,
            rotativoLines
        });
    };

    const buildDetailFromSegment = (vehicle: GeofencesReportVehicle, segment: GeofencesReportSegmentEntry) => {
        const samplesSource = vehicle.samples ?? [];
        const gpsSource = vehicle.gpsRaw ?? [];
        const rotativoSource = vehicle.rotativoRaw ?? [];
        const startMs = parseTimestampToMillis(segment.inicio);
        const endMs = parseTimestampToMillis(segment.fin);
        const effectiveStart = Number.isNaN(startMs) ? Number.NEGATIVE_INFINITY : startMs;
        const effectiveEnd = Number.isNaN(endMs) ? Number.POSITIVE_INFINITY : endMs;
        const targetSession = segment.sessionId !== null ? sessionKey(segment.sessionId) : selectedSessionId !== 'all' ? selectedSessionId : undefined;

        const samples = samplesSource.filter((sample) => {
            if (targetSession && sessionKey(sample.sessionId) !== targetSession) {
                return false;
            }
            const ts = parseTimestampToMillis(sample.timestamp);
            return !Number.isNaN(ts) && ts >= effectiveStart && ts <= effectiveEnd && sample.recommendedKey === segment.clave;
        });

        const gpsLines = gpsSource.filter((line) => {
            if (targetSession && sessionKey(line.sessionId) !== targetSession) {
                return false;
            }
            const ts = parseTimestampToMillis(line.timestamp);
            return !Number.isNaN(ts) && ts >= effectiveStart && ts <= effectiveEnd;
        });

        const rotativoLines = rotativoSource.filter((line) => {
            if (targetSession && sessionKey(line.sessionId) !== targetSession) {
                return false;
            }
            const ts = parseTimestampToMillis(line.timestamp);
            return !Number.isNaN(ts) && ts >= effectiveStart && ts <= effectiveEnd;
        });

        const titleParts = [
            CLAVE_LABELS[segment.clave] || segment.clave,
            segment.geocerca ? `• ${segment.geocerca}` : null,
            `• ${formatTimestamp(segment.inicio)} → ${formatTimestamp(segment.fin)}`
        ].filter(Boolean);

        setDetailView({
            title: `${titleParts.join(' ')} • ${vehicle.vehicleName ?? vehicle.vehicleId}`,
            vehicleLabel: vehicle.vehicleName ?? vehicle.vehicleId,
            sessionLabel: targetSession ? formatSessionLabel(targetSession, sessions.find((s) => s.sessionId === targetSession) ?? null) : undefined,
            samples,
            gpsLines,
            rotativoLines
        });
    };

    const closeDetailView = () => setDetailView(null);

    if (loading) {
        return (
            <div className="flex items-center justify-center h-full">
                <div className="text-center">
                    <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-500 mx-auto"></div>
                    <p className="mt-4 text-slate-600">Cargando reporte...</p>
                </div>
            </div>
        );
    }

    if (error) {
        return (
            <div className="flex items-center justify-center h-full">
                <div className="text-center text-red-600">
                    <p className="font-semibold">Error cargando reporte</p>
                    <p className="text-sm mt-2">{error}</p>
                </div>
            </div>
        );
    }

    if (!report || !selectedVehicle) {
        return (
            <div className="h-full w-full p-6 overflow-auto" style={{ backgroundColor: '#ffffff' }}>
                <SelectedFiltersBar className="mb-4" />
                <div className="border border-blue-200 rounded-lg p-4" style={{ backgroundColor: '#ffffff' }}>
                    <div className="flex items-center gap-2 text-blue-700">
                        <svg className="h-5 w-5 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                        </svg>
                        <p className="text-sm">No hay datos disponibles</p>
                    </div>
                </div>
            </div>
        );
    }

    return (
        <div className="h-full w-full p-6 overflow-auto" style={{ backgroundColor: '#ffffff' }} id="geofences-report-tab-content">
            <SelectedFiltersBar className="mb-6" />
            <div className="mb-6 flex flex-col gap-4">
                <div className="flex items-center justify-between">
                    <div>
                        <h2 className="text-2xl font-bold text-slate-800 mb-1">Reporte Geocercas + Rotativo + GPS</h2>
                        <p className="text-slate-600 text-sm">
                            Generado: {new Date(report.generadoEn).toLocaleString('es-ES')}
                            <span className="ml-2 font-semibold text-slate-500">Schema v{schemaVersion}</span>
                        </p>
                    </div>
                    {/* Botón Exportar PDF */}
                    <button
                        onClick={() => exportEnhancedTabToPDF(
                            'geofences-report-tab-content',
                            'Reporte_Geocercas_Rotativo_GPS',
                            {
                                title: 'Reporte Geocercas + Rotativo + GPS',
                                subtitle: `Generado: ${new Date(report.generadoEn).toLocaleString('es-ES')} · Schema v${schemaVersion}`,
                                vehicle: selectedVehicle?.vehicleName ?? selectedVehicleId ?? 'Todos',
                                session: selectedSessionId !== 'all' ? formatSessionLabel(selectedSessionId, selectedSession) : 'Todas las sesiones'
                            }
                        )}
                        disabled={isExporting || loading || !report}
                        className="flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium text-white bg-blue-600 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                        <DocumentArrowDownIcon className="h-5 w-5" />
                        {isExporting ? 'Generando PDF...' : 'Exportar PDF'}
                    </button>
                </div>

                <div className="flex flex-wrap items-center gap-4">
                    <div className="flex items-center gap-2">
                        <label htmlFor="vehicle-select" className="text-sm font-medium text-slate-700">
                            Vehículo
                        </label>
                        <select
                            id="vehicle-select"
                            value={selectedVehicleId ?? ''}
                            onChange={(event) => setSelectedVehicleId(event.target.value)}
                            className="rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-700 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
                        >
                            {vehicles.map((vehicle) => (
                                <option key={vehicle.vehicleId} value={vehicle.vehicleId}>
                                    {vehicle.vehicleName ?? vehicle.vehicleId}
                                </option>
                            ))}
                        </select>
                    </div>

                    {sessions.length > 0 && (
                        <div className="flex items-center gap-2">
                            <label htmlFor="session-select" className="text-sm font-medium text-slate-700">
                                Sesión
                            </label>
                            <select
                                id="session-select"
                                value={selectedSessionId}
                                onChange={(event) => setSelectedSessionId(event.target.value as SessionKey)}
                                className="rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-700 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
                            >
                                <option value="all">Todas las sesiones</option>
                                <option value="unknown">Sin sesión</option>
                                {sessions.map((session) => (
                                    <option key={session.sessionId} value={session.sessionId}>
                                        {formatSessionLabel(session.sessionId, session)}
                                    </option>
                                ))}
                            </select>
                        </div>
                    )}

                    <div className="flex flex-wrap items-center gap-2">
                        {KEY_OPTIONS.map((option) => {
                            const isActive = activeKeys.has(option.key);
                            return (
                                <button
                                    key={option.key}
                                    type="button"
                                    onClick={() => toggleKey(option.key)}
                                    className={`rounded-full px-3 py-1 text-xs font-medium ${isActive ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-600'
                                        }`}
                                >
                                    {option.label.split(' (')[0]}
                                </button>
                            );
                        })}
                        <button
                            type="button"
                            onClick={selectAllKeys}
                            className="rounded-full px-3 py-1 text-xs font-medium bg-blue-50 text-blue-600"
                        >
                            Todas
                        </button>
                        <button
                            type="button"
                            onClick={clearKeys}
                            className="rounded-full px-3 py-1 text-xs font-medium bg-slate-50 text-slate-500"
                        >
                            Limpiar
                        </button>
                    </div>
                </div>

                {selectedSession && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4 rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm text-slate-700">
                        <div>
                            <p className="font-semibold">Sesión seleccionada</p>
                            <p>{formatSessionLabel(selectedSession.sessionId, selectedSession)}</p>
                        </div>
                        <div>
                            <p className="font-semibold">Distancia total</p>
                            <p>{selectedSession.totalDistanceKm.toFixed(2)} km</p>
                        </div>
                        <div>
                            <p className="font-semibold">Sin clasificar</p>
                            <p>{(selectedSession.sinClasificarRatio * 100).toFixed(1)}%</p>
                        </div>
                        <div>
                            <p className="font-semibold">Huecos GPS</p>
                            <p>
                                {selectedSession.gpsGapCount} huecos · máx {(selectedSession.maxGpsGapSeconds / 60).toFixed(1)} min
                            </p>
                        </div>
                        <div>
                            <p className="font-semibold">Rotativo faltante</p>
                            <p>
                                {/* ✅ FASE 10.6: Usar rotativoMissingPercentage del backend (ya no se calcula en frontend) */}
                                {selectedSession.rotativoMissingPercentage !== undefined
                                    ? `${selectedSession.rotativoMissingPercentage.toFixed(1)}%`
                                    : selectedSession.rotativoMissingRatio !== undefined
                                        ? `${(selectedSession.rotativoMissingRatio * 100).toFixed(1)}%` // Fallback legacy
                                        : '0.0%'
                                } ({selectedSession.rotativoMissingSamples.toLocaleString()})
                            </p>
                        </div>
                        <div>
                            <p className="font-semibold">Rotativo en clave 2</p>
                            {/* ✅ FASE 10.6: Usar sessionClave2RotativoPercentage del backend (ya no se calcula en frontend) */}
                            <p>{sessionClave2RotativoPercentage !== null ? `${sessionClave2RotativoPercentage.toFixed(1)}%` : 'N/A'}</p>
                        </div>
                        <div>
                            <p className="font-semibold">Rotativo en clave 5</p>
                            {/* ✅ FASE 10.6: Usar sessionClave5RotativoPercentage del backend (ya no se calcula en frontend) */}
                            <p>{sessionClave5RotativoPercentage !== null ? `${sessionClave5RotativoPercentage.toFixed(1)}%` : 'N/A'}</p>
                        </div>
                    </div>
                )}
            </div>

            {vehicleDiagnostics && (
                <div className="mb-8 space-y-4">
                    <section className="rounded-xl border border-slate-200 bg-slate-50 p-4 shadow-sm">
                        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-3">
                            <div>
                                <h3 className="text-sm font-semibold uppercase tracking-wide text-slate-600">Diagnóstico de adquisición</h3>
                                <p className="text-xs text-slate-500">Cobertura del rotativo y continuidad GPS sin estimaciones.</p>
                            </div>
                            <div className="text-xs font-medium text-slate-600">
                                Vehículo: <span className="text-slate-800">{selectedVehicle.vehicleName ?? selectedVehicle.vehicleId}</span>
                            </div>
                        </div>
                        <div className="mt-4 grid grid-cols-1 gap-6 lg:grid-cols-2">
                            <div className="space-y-3">
                                <BatteryBar label="Cobertura rotativo global" ratio={vehicleDiagnostics.coverage} helper="Porcentaje de muestras con estado CAN medido" />
                                <BatteryBar label="Clave 2 · Emergencia en movimiento" ratio={vehicleDiagnostics.coverageByKey['2'] ?? vehicleDiagnostics.coverageByKey['clave2']} />
                                <BatteryBar label="Clave 3 · Emergencia parado" ratio={vehicleDiagnostics.coverageByKey['3'] ?? vehicleDiagnostics.coverageByKey['clave3']} />
                                <BatteryBar label="Otros estados" ratio={vehicleDiagnostics.coverageByKey['otros'] ?? vehicleDiagnostics.coverageByKey['otros_claves']} />
                            </div>
                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                <DiagnosticBadge
                                    severity={getCoverageSeverity(vehicleDiagnostics.coverage)}
                                    value={formatRatioPercent(vehicleDiagnostics.coverage)}
                                    title="Cobertura rotativo global"
                                    helper="Umbrales: <60% crítico / <80% warn"
                                />
                                <DiagnosticBadge
                                    severity={getOfflineSeverity(vehicleDiagnostics.offlineMaxMinutes, vehicleDiagnostics.offlineEvents)}
                                    value={formatMinutesSummary(vehicleDiagnostics.offlineMaxMinutes)}
                                    title="Hueco GPS máximo detectado"
                                    helper={`${(vehicleDiagnostics.offlineEvents ?? 0).toLocaleString()} eventos ≥15 min`}
                                />
                                <DiagnosticBadge
                                    severity={(vehicleDiagnostics.offlineEvents ?? 0) > 0 ? 'warn' : 'info'}
                                    value={(vehicleDiagnostics.offlineEvents ?? 0).toLocaleString()}
                                    title="Eventos offline (>15 min)"
                                    helper="Cada evento requiere revisión operativa"
                                />
                            </div>
                        </div>
                    </section>

                    {selectedSession && sessionDiagnostics && (
                        <section className="rounded-xl border border-slate-200 p-4 shadow-sm" style={{ backgroundColor: '#ffffff' }}>
                            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-3">
                                <div>
                                    <h3 className="text-sm font-semibold uppercase tracking-wide text-slate-600">Sesión seleccionada · Diagnóstico</h3>
                                    <p className="text-xs text-slate-500">Cobertura dentro de la sesión y huecos específicos.</p>
                                </div>
                                <div className="text-xs font-medium text-slate-600">
                                    {formatSessionLabel(selectedSession.sessionId, selectedSession)}
                                </div>
                            </div>
                            <div className="mt-4 grid grid-cols-1 gap-6 lg:grid-cols-2">
                                <div className="space-y-3">
                                    <BatteryBar label="Cobertura rotativo sesión" ratio={sessionDiagnostics.coverage} />
                                    <BatteryBar label="Clave 2 · Sesión" ratio={sessionDiagnostics.coverageClave2} />
                                    <BatteryBar label="Clave 3 · Sesión" ratio={sessionDiagnostics.coverageClave3} />
                                    <BatteryBar label="Otros estados · Sesión" ratio={sessionDiagnostics.coverageOtros} />
                                </div>
                                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                    <DiagnosticBadge
                                        severity={sessionDiagnostics.rotativoMissingSeverity}
                                        value={formatRatioPercent(1 - sessionDiagnostics.rotativoMissingRatio)}
                                        title="Cobertura rotativo en sesión"
                                        helper={`${(selectedSession.rotativoMissingSamples ?? 0).toLocaleString()} muestras sin CAN`}
                                    />
                                    <DiagnosticBadge
                                        severity={getOfflineSeverity(sessionDiagnostics.maxGapMinutes, sessionDiagnostics.gpsGapCriticalCount)}
                                        value={formatMinutesSummary(sessionDiagnostics.maxGapMinutes)}
                                        title="Hueco GPS sesión"
                                        helper={`${(sessionDiagnostics.gpsGapCriticalCount ?? 0).toLocaleString()} huecos críticos`}
                                    />
                                    <DiagnosticBadge
                                        severity={getOfflineSeverity(sessionDiagnostics.rotativoOnGapMaxMinutes, sessionDiagnostics.rotativoOnGapCritical)}
                                        value={formatMinutesSummary(sessionDiagnostics.rotativoOnGapMaxMinutes)}
                                        title="Hueco GPS con rotativo ON"
                                        helper={`Warn: ${(sessionDiagnostics.rotativoOnGapWarn ?? 0).toLocaleString()} · Crit: ${(sessionDiagnostics.rotativoOnGapCritical ?? 0).toLocaleString()}`}
                                    />
                                </div>
                            </div>
                        </section>
                    )}
                </div>
            )}

            {unclassifiedDiagnostics && (
                <section className="mb-8 space-y-4 rounded-xl border border-slate-200 p-4 shadow-sm" style={{ backgroundColor: '#ffffff' }}>
                    <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-3">
                        <div>
                            <h3 className="text-sm font-semibold uppercase tracking-wide text-slate-600">Depurador sin clasificar</h3>
                            <p className="text-xs text-slate-500">Supervisa el bloque sin clasificar para detectar huecos de adquisición.</p>
                        </div>
                        <div className="flex items-center gap-3 text-xs text-slate-600">
                            <label className="flex items-center gap-2">
                                <input
                                    type="checkbox"
                                    className="h-3 w-3 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                                    checked={showOnlyUnclassified}
                                    onChange={(event) => setShowOnlyUnclassified(event.target.checked)}
                                />
                                <span>Solo sin clasificar en detalle</span>
                            </label>
                            <button
                                type="button"
                                onClick={() => {
                                    setActiveKeys(new Set(['sin_clasificar']));
                                    setShowOnlyUnclassified(true);
                                }}
                                className="rounded-full bg-slate-800 px-3 py-1 font-medium text-white shadow"
                            >
                                Filtrar sin clasificar
                            </button>
                        </div>
                    </div>

                    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                        <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm">
                            <p className="text-xs font-semibold uppercase text-slate-500">Muestras</p>
                            <p className="mt-1 text-xl font-semibold text-slate-800">{unclassifiedDiagnostics.summary.sampleCount.toLocaleString()}</p>
                            <p className="text-xs text-slate-500">Registros sin clave operativa</p>
                        </div>
                        <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm">
                            <p className="text-xs font-semibold uppercase text-slate-500">Proporción</p>
                            <p className="mt-1 text-xl font-semibold text-slate-800">{formatRatioPercent(unclassifiedDiagnostics.summary.ratio)}</p>
                            <p className="text-xs text-slate-500">Sobre el total del vehículo</p>
                        </div>
                        <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm">
                            <p className="text-xs font-semibold uppercase text-slate-500">Duración</p>
                            <p className="mt-1 text-xl font-semibold text-slate-800">{formatDuration(unclassifiedDiagnostics.summary.durationSeconds)}</p>
                            <p className="text-xs text-slate-500">Tiempo acumulado en estado sin clasificar</p>
                        </div>
                        <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm">
                            <p className="text-xs font-semibold uppercase text-slate-500">Distancia</p>
                            <p className="mt-1 text-xl font-semibold text-slate-800">{formatDistance(unclassifiedDiagnostics.summary.distanceKm)}</p>
                            <p className="text-xs text-slate-500">Kilómetros afectados</p>
                        </div>
                    </div>

                    {selectedSession && selectedSessionUnclassified && (
                        <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50/70 p-4 text-xs text-slate-600">
                            <p className="font-semibold text-slate-700">
                                Sesión {formatSessionLabel(selectedSession.sessionId, selectedSession)} ·{' '}
                                {(selectedSessionUnclassified.ratio * 100).toFixed(1)}% sin clasificar
                            </p>
                            <p>
                                {selectedSessionUnclassified.sampleCount.toLocaleString()} muestras ·{' '}
                                {formatDuration(selectedSessionUnclassified.durationSeconds)} · {formatDistance(selectedSessionUnclassified.distanceKm)}
                            </p>
                        </div>
                    )}

                    <div className="grid gap-4 lg:grid-cols-2">
                        <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
                            <div className="mb-3 flex items-center justify-between text-xs text-slate-600">
                                <p className="font-semibold text-slate-700">Sesiones con mayor % sin clasificar</p>
                                <span className="text-[11px] text-slate-500">Top 5</span>
                            </div>
                            {topUnclassifiedSessions.length === 0 ? (
                                <p className="text-xs text-slate-500">Sin registros.</p>
                            ) : (
                                <div className="overflow-x-auto">
                                    <table className="min-w-full text-left text-xs text-slate-600">
                                        <thead className="text-[11px] uppercase text-slate-500">
                                            <tr>
                                                <th className="py-2 pr-3 font-medium">Sesión</th>
                                                <th className="py-2 pr-3 font-medium text-right">% sin clasificar</th>
                                                <th className="py-2 pr-3 font-medium text-right">Muestras</th>
                                                <th className="py-2 pr-3 font-medium text-right">Acciones</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {topUnclassifiedSessions.map((session) => {
                                                const isActive = selectedSessionId !== 'all' && session.sessionId === selectedSessionId;
                                                const label = formatSessionLabel(session.sessionId as SessionKey, sessions.find((s) => s.sessionId === session.sessionId) ?? null);
                                                return (
                                                    <tr key={session.sessionId} className={isActive ? 'bg-blue-50 text-blue-700' : ''}>
                                                        <td className="py-2 pr-3">{label}</td>
                                                        <td className="py-2 pr-3 text-right">{(session.ratio * 100).toFixed(1)}%</td>
                                                        <td className="py-2 pr-3 text-right">{session.sampleCount.toLocaleString()}</td>
                                                        <td className="py-2 pr-3 text-right">
                                                            <button
                                                                type="button"
                                                                className="text-blue-600 hover:underline"
                                                                onClick={() => {
                                                                    if (!selectedVehicle) {
                                                                        return;
                                                                    }
                                                                    const sinSummary = selectedVehicle.resumen.find((entry) => entry.clave === 'sin_clasificar');
                                                                    if (!sinSummary) {
                                                                        return;
                                                                    }
                                                                    setSelectedSessionId(session.sessionId as SessionKey);
                                                                    setActiveKeys(new Set(['sin_clasificar']));
                                                                    setShowOnlyUnclassified(true);
                                                                    buildDetailFromSummary(selectedVehicle, sinSummary, session.sessionId as SessionKey);
                                                                }}
                                                            >
                                                                Ver detalle
                                                            </button>
                                                        </td>
                                                    </tr>
                                                );
                                            })}
                                        </tbody>
                                    </table>
                                </div>
                            )}
                        </div>
                        <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
                            <div className="mb-3 flex items-center justify-between text-xs text-slate-600">
                                <p className="font-semibold text-slate-700">Archivos GPS con datos incompletos</p>
                                <span className="text-[11px] text-slate-500">Top 5</span>
                            </div>
                            {topUnclassifiedFiles.length === 0 ? (
                                <p className="text-xs text-slate-500">Sin registros.</p>
                            ) : (
                                <div className="overflow-x-auto">
                                    <table className="min-w-full text-left text-xs text-slate-600">
                                        <thead className="text-[11px] uppercase text-slate-500">
                                            <tr>
                                                <th className="py-2 pr-3 font-medium">Archivo</th>
                                                <th className="py-2 pr-3 font-medium text-right">% sin clasificar</th>
                                                <th className="py-2 pr-3 font-medium text-right">Muestras</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {topUnclassifiedFiles.map((file) => (
                                                <tr key={file.fileName}>
                                                    <td className="py-2 pr-3">{file.fileName}</td>
                                                    <td className="py-2 pr-3 text-right">{(file.ratio * 100).toFixed(1)}%</td>
                                                    <td className="py-2 pr-3 text-right">{file.unclassifiedSamples.toLocaleString()}</td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            )}
                        </div>
                    </div>
                </section>
            )}

            <div className="mb-8 grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
                    <h3 className="text-sm font-semibold text-slate-700 mb-3">Insights del vehículo</h3>
                    {vehicleInsights.length === 0 ? (
                        <p className="text-xs text-slate-500">Sin observaciones.</p>
                    ) : (
                        <>
                            <ul className="space-y-2 text-xs">
                                {vehicleInsights.map((insight, idx) => (
                                    <li
                                        key={`${insight.code}-${idx}`}
                                        className={`rounded-lg border px-3 py-2 ${severityStyles[insight.severity] ?? 'border-slate-200 bg-slate-50 text-slate-700'}`}
                                    >
                                        <div className="flex items-center justify-between gap-2">
                                            <span className="font-semibold uppercase tracking-wide text-[10px]">
                                                {insight.severity}
                                            </span>
                                            {typeof insight.context?.ratio === 'number' && (
                                                <span>{((insight.context.ratio as number) * 100).toFixed(1)}%</span>
                                            )}
                                        </div>
                                        <button
                                            type="button"
                                            onClick={() => handleInsightClick(insight)}
                                            className="mt-1 text-left text-slate-800 hover:underline"
                                        >
                                            {insight.message}
                                        </button>
                                    </li>
                                ))}
                            </ul>
                            <div className="mt-3 space-y-1 text-[11px] text-slate-500">
                                {rotativoIntervals.length > 0 && (
                                    <p>
                                        Intervalos rotativo: {rotativoIntervals.length.toLocaleString()} · Máx ON {longestRotativoOnMinutes.toFixed(1)} min
                                    </p>
                                )}
                                {maxGpsGapMinutes > 0 && (
                                    <p>Hueco GPS máximo: {maxGpsGapMinutes.toFixed(1)} min</p>
                                )}
                            </div>
                        </>
                    )}
                </div>
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
                    <h3 className="text-sm font-semibold text-slate-700 mb-3">Insights por sesión</h3>
                    {sessionInsights.length === 0 ? (
                        <p className="text-xs text-slate-500">Sin observaciones.</p>
                    ) : (
                        <ul className="space-y-2 text-xs max-h-64 overflow-y-auto pr-1">
                            {sessionInsights.map(({ insight, session }, idx) => (
                                <li
                                    key={`${insight.code}-${session.sessionId}-${idx}`}
                                    className={`rounded-lg border px-3 py-2 ${severityStyles[insight.severity] ?? 'border-slate-200 bg-slate-50 text-slate-700'}`}
                                >
                                    <div className="flex items-center justify-between gap-2">
                                        <span className="font-semibold uppercase tracking-wide text-[10px]">
                                            {insight.severity}
                                        </span>
                                        <span>{formatSessionLabel(session.sessionId, session)}</span>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => handleInsightClick(insight, session.sessionId)}
                                        className="mt-1 text-left text-slate-800 hover:underline"
                                    >
                                        {insight.message}
                                    </button>
                                </li>
                            ))}
                        </ul>
                    )}
                </div>
            </div>

            <div className="mb-8">
                <h3 className="text-xl font-semibold text-slate-700 mb-4">Resumen por Clave Operacional</h3>
                {filteredSummary.length === 0 ? (
                    <p className="text-sm text-slate-500">No hay claves seleccionadas en el filtro.</p>
                ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 mb-6">
                        {filteredSummary.map((item, idx) => (
                            <button
                                key={`${item.clave}-${idx}`}
                                type="button"
                                onClick={() => buildDetailFromSummary(selectedVehicle, item)}
                                className="bg-slate-50 rounded-lg p-4 border border-slate-200 text-left hover:border-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
                            >
                                <div className="flex items-center gap-2 mb-2">
                                    <MapPinIcon className="h-5 w-5 text-blue-500" />
                                    <h4 className="font-semibold text-slate-800">
                                        {CLAVE_LABELS[item.clave] || item.clave}
                                    </h4>
                                </div>
                                <div className="space-y-1 text-sm">
                                    <div className="flex justify-between">
                                        <span className="text-slate-600">Muestras:</span>
                                        <span className="font-medium">{item.muestras.toLocaleString()}</span>
                                    </div>
                                    <div className="flex justify-between">
                                        <span className="text-slate-600">Duración:</span>
                                        <span className="font-medium">{formatDuration(item.duracionSegundos)}</span>
                                    </div>
                                    <div className="flex justify-between">
                                        <span className="text-slate-600">Distancia:</span>
                                        <span className="font-medium">{formatDistance(item.distanciaKm)}</span>
                                    </div>
                                    {item.rotativoEncendido > 0 && (
                                        <div className="flex justify-between">
                                            <span className="text-slate-600">Rotativo ON:</span>
                                            <span className="font-medium">{item.rotativoEncendido.toLocaleString()}</span>
                                        </div>
                                    )}
                                </div>
                            </button>
                        ))}
                    </div>
                )}

                {filteredSummary.length > 0 && (
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
                        <div className="bg-slate-50 rounded-lg p-4 border border-slate-200">
                            <h4 className="font-semibold text-slate-700 mb-4">Muestras por Clave</h4>
                            <ResponsiveContainer width="100%" height={300}>
                                <BarChart data={chartData}>
                                    <CartesianGrid strokeDasharray="3 3" />
                                    <XAxis dataKey="name" angle={-45} textAnchor="end" height={100} />
                                    <YAxis />
                                    <Tooltip />
                                    <Legend />
                                    <Bar dataKey="muestras" fill="#3b82f6" />
                                </BarChart>
                            </ResponsiveContainer>
                        </div>

                        <div className="bg-slate-50 rounded-lg p-4 border border-slate-200">
                            <h4 className="font-semibold text-slate-700 mb-4">Distribución de Muestras</h4>
                            <ResponsiveContainer width="100%" height={300}>
                                <PieChart>
                                    <Pie data={pieData} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={80} label />
                                    <Tooltip />
                                    <Legend />
                                </PieChart>
                            </ResponsiveContainer>
                        </div>
                    </div>
                )}
            </div>

            <div className="mb-8">
                <h3 className="text-xl font-semibold text-slate-700 mb-4">
                    Segmentos ({filteredSegments.length.toLocaleString()})
                </h3>
                {filteredSegments.length === 0 ? (
                    <p className="text-sm text-slate-500">No hay segmentos para los filtros seleccionados.</p>
                ) : (
                    <div className="bg-slate-50 rounded-lg border border-slate-200 overflow-x-auto max-h-[480px]">
                        <table className="min-w-full divide-y divide-slate-200">
                            <thead className="bg-slate-100">
                                <tr>
                                    {segmentColumns.map((column) => (
                                        <th
                                            key={column.key}
                                            className="px-4 py-3 text-left text-xs font-medium text-slate-700 uppercase cursor-pointer select-none"
                                            onClick={() => handleSegmentSort(column.key)}
                                        >
                                            <div className="flex items-center gap-1">
                                                <span>{column.label}</span>
                                                {segmentSort.column === column.key && (
                                                    <span aria-hidden="true">{segmentSort.direction === 'asc' ? '▲' : '▼'}</span>
                                                )}
                                            </div>
                                        </th>
                                    ))}
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-200" style={{ backgroundColor: '#ffffff' }}>
                                {sortedSegments.map((segment, idx) => (
                                    <tr
                                        key={`${segment.clave}-${segment.inicio}-${idx}`}
                                        className="hover:bg-slate-100 cursor-pointer"
                                        onClick={() => buildDetailFromSegment(selectedVehicle, segment)}
                                    >
                                        <td className="px-4 py-2 text-sm text-slate-800">{CLAVE_LABELS[segment.clave] || segment.clave}</td>
                                        <td className="px-4 py-2 text-sm text-slate-600">{segment.geocerca || '-'}</td>
                                        <td className="px-4 py-2 text-sm text-slate-600">{segment.sessionId !== null ? segment.sessionId : 'Sin sesión'}</td>
                                        <td className="px-4 py-2 text-sm text-slate-600">{formatTimestamp(segment.inicio)}</td>
                                        <td className="px-4 py-2 text-sm text-slate-600">{formatTimestamp(segment.fin)}</td>
                                        <td className="px-4 py-2 text-sm text-slate-600">{formatDuration(segment.duracionSegundos)}</td>
                                        <td className="px-4 py-2 text-sm text-slate-600">{formatDistance(segment.distanciaKm)}</td>
                                        <td className="px-4 py-2 text-sm text-slate-600">{segment.muestras.toLocaleString()}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>

            {detailView &&
                (() => {
                    const detailSamples = showOnlyUnclassified
                        ? detailView.samples.filter((sample) => sample.recommendedKey === 'sin_clasificar')
                        : detailView.samples;
                    const detailGpsLines = showOnlyUnclassified
                        ? detailView.gpsLines.filter((line) => line.latitude === null || line.longitude === null)
                        : detailView.gpsLines;
                    const detailRotativoLines = detailView.rotativoLines;
                    const totalSamplesCount = detailView.samples.length;
                    return (
                        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
                            <div className="w-full max-w-6xl rounded-xl shadow-2xl overflow-hidden flex flex-col max-h-[95vh]" style={{ backgroundColor: '#ffffff' }}>
                                <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
                                    <div>
                                        <h4 className="text-lg font-semibold text-slate-800">{detailView.title}</h4>
                                        <p className="text-xs text-slate-500">Vehículo: {detailView.vehicleLabel}</p>
                                        {detailView.sessionLabel && (
                                            <p className="text-xs text-slate-500">Sesión: {detailView.sessionLabel}</p>
                                        )}
                                        <p className="text-xs text-slate-500">
                                            Muestras combinadas: {detailSamples.length.toLocaleString()}
                                            {showOnlyUnclassified ? ` de ${totalSamplesCount.toLocaleString()}` : ''}
                                            {' · '}GPS: {detailGpsLines.length.toLocaleString()} · Rotativo: {detailRotativoLines.length.toLocaleString()}
                                        </p>
                                    </div>
                                    <div className="flex items-center gap-3">
                                        <label className="flex items-center gap-2 text-xs text-slate-600">
                                            <input
                                                type="checkbox"
                                                className="h-3 w-3 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                                                checked={showOnlyUnclassified}
                                                onChange={(event) => setShowOnlyUnclassified(event.target.checked)}
                                            />
                                            <span>Solo sin clasificar</span>
                                        </label>
                                        <button
                                            type="button"
                                            onClick={closeDetailView}
                                            className="rounded-full p-2 hover:bg-slate-100 text-slate-500"
                                            aria-label="Cerrar detalle"
                                        >
                                            <XMarkIcon className="h-5 w-5" />
                                        </button>
                                    </div>
                                </div>
                                <div className="flex-1 overflow-y-auto px-6 py-4 space-y-6">
                                    <section>
                                        <h5 className="text-sm font-semibold text-slate-700 mb-2">Muestras combinadas (GPS + Rotativo)</h5>
                                        {detailSamples.length === 0 ? (
                                            <div className="rounded-lg border border-dashed border-slate-300 px-4 py-3 text-xs text-slate-500">
                                                {showOnlyUnclassified
                                                    ? 'Sin muestras sin clasificar dentro del intervalo. Desactiva el filtro para ver todas las muestras.'
                                                    : 'Sin muestras en este intervalo.'}
                                            </div>
                                        ) : (
                                            <div className="overflow-x-auto border border-slate-200 rounded-lg">
                                                <table className="min-w-full divide-y divide-slate-200 text-xs">
                                                    <thead className="bg-slate-100 text-slate-700 uppercase">
                                                        <tr>
                                                            <th className="px-3 py-2 text-left">Timestamp</th>
                                                            <th className="px-3 py-2 text-left">Clave</th>
                                                            <th className="px-3 py-2 text-left">Lat</th>
                                                            <th className="px-3 py-2 text-left">Lon</th>
                                                            <th className="px-3 py-2 text-left">Vel (km/h)</th>
                                                            <th className="px-3 py-2 text-left">Rotativo</th>
                                                            <th className="px-3 py-2 text-left">Geocerca</th>
                                                            <th className="px-3 py-2 text-left">Movimiento</th>
                                                            <th className="px-3 py-2 text-left">Δ km</th>
                                                            <th className="px-3 py-2 text-left">Σ km</th>
                                                        </tr>
                                                    </thead>
                                                    <tbody className="divide-y divide-slate-100" style={{ backgroundColor: '#ffffff' }}>
                                                        {detailSamples.map((sample, idx) => (
                                                            <tr key={`${sample.timestamp}-${idx}`} className="hover:bg-slate-50">
                                                                <td className="px-3 py-2 text-slate-600">{formatTimestamp(sample.timestamp)}</td>
                                                                <td className="px-3 py-2 text-slate-700">{CLAVE_LABELS[sample.recommendedKey] || sample.recommendedKey}</td>
                                                                <td className="px-3 py-2 text-slate-600">{sample.latitude !== null ? sample.latitude.toFixed(6) : '-'}</td>
                                                                <td className="px-3 py-2 text-slate-600">{sample.longitude !== null ? sample.longitude.toFixed(6) : '-'}</td>
                                                                <td className="px-3 py-2 text-slate-600">{sample.speedKmh !== null ? sample.speedKmh.toFixed(1) : '-'}</td>
                                                                <td className="px-3 py-2 text-slate-600">
                                                                    {sample.rotativoState !== null
                                                                        ? `${sample.rotativoState} (${sample.rotativoOn ? 'ON' : 'OFF'})`
                                                                        : 'Sin dato'}
                                                                    {sample.rotativoInterval && (
                                                                        <div className="text-[10px] text-slate-500">
                                                                            Duración ≈ {formatMsToDuration(sample.rotativoInterval.durationMs)}
                                                                            <br />
                                                                            {formatTimestamp(sample.rotativoInterval.start)} → {formatTimestamp(sample.rotativoInterval.end)}
                                                                        </div>
                                                                    )}
                                                                </td>
                                                                <td className="px-3 py-2 text-slate-600">{sample.geofence ?? '-'}</td>
                                                                <td className="px-3 py-2 text-slate-600 capitalize">{sample.movement}</td>
                                                                <td className="px-3 py-2 text-slate-600">{sample.distanceFromPrevKm.toFixed(3)}</td>
                                                                <td className="px-3 py-2 text-slate-600">{sample.cumulativeDistanceKm.toFixed(3)}</td>
                                                            </tr>
                                                        ))}
                                                    </tbody>
                                                </table>
                                            </div>
                                        )}
                                    </section>

                                    <section>
                                        <h5 className="text-sm font-semibold text-slate-700 mb-2">Líneas GPS</h5>
                                        {detailGpsLines.length === 0 ? (
                                            <div className="rounded-lg border border-dashed border-slate-300 px-4 py-3 text-xs text-slate-500">
                                                {showOnlyUnclassified
                                                    ? 'Sin líneas GPS con coordenadas nulas en este intervalo.'
                                                    : 'Sin líneas GPS dentro de este intervalo.'}
                                            </div>
                                        ) : (
                                            <div className="overflow-x-auto border border-slate-200 rounded-lg">
                                                <table className="min-w-full divide-y divide-slate-200 text-xs">
                                                    <thead className="bg-slate-100 text-slate-700 uppercase">
                                                        <tr>
                                                            <th className="px-3 py-2 text-left">Timestamp</th>
                                                            <th className="px-3 py-2 text-left">Lat</th>
                                                            <th className="px-3 py-2 text-left">Lon</th>
                                                            <th className="px-3 py-2 text-left">Vel (km/h)</th>
                                                            <th className="px-3 py-2 text-left">Satélites</th>
                                                            <th className="px-3 py-2 text-left">HDOP</th>
                                                            <th className="px-3 py-2 text-left">Archivo</th>
                                                        </tr>
                                                    </thead>
                                                    <tbody className="divide-y divide-slate-100" style={{ backgroundColor: '#ffffff' }}>
                                                        {detailGpsLines.map((line, idx) => (
                                                            <tr key={`${line.timestamp}-${idx}`} className="hover:bg-slate-50">
                                                                <td className="px-3 py-2 text-slate-600">{formatTimestamp(line.timestamp)}</td>
                                                                <td className="px-3 py-2 text-slate-600">{line.latitude !== null ? line.latitude.toFixed(6) : '-'}</td>
                                                                <td className="px-3 py-2 text-slate-600">{line.longitude !== null ? line.longitude.toFixed(6) : '-'}</td>
                                                                <td className="px-3 py-2 text-slate-600">{line.speedKmh !== null ? line.speedKmh.toFixed(1) : '-'}</td>
                                                                <td className="px-3 py-2 text-slate-600">{line.satellites ?? '-'}</td>
                                                                <td className="px-3 py-2 text-slate-600">{line.hdop !== null ? line.hdop.toFixed(2) : '-'}</td>
                                                                <td className="px-3 py-2 text-slate-500">{line.sourceFile}</td>
                                                            </tr>
                                                        ))}
                                                    </tbody>
                                                </table>
                                            </div>
                                        )}
                                    </section>

                                    <section>
                                        <h5 className="text-sm font-semibold text-slate-700 mb-2">Líneas Rotativo</h5>
                                        {detailRotativoLines.length === 0 ? (
                                            <div className="rounded-lg border border-dashed border-slate-300 px-4 py-3 text-xs text-slate-500">
                                                Sin líneas de rotativo dentro de este intervalo.
                                            </div>
                                        ) : (
                                            <div className="overflow-x-auto border border-slate-200 rounded-lg">
                                                <table className="min-w-full divide-y divide-slate-200 text-xs">
                                                    <thead className="bg-slate-100 text-slate-700 uppercase">
                                                        <tr>
                                                            <th className="px-3 py-2 text-left">Timestamp</th>
                                                            <th className="px-3 py-2 text-left">Estado</th>
                                                            <th className="px-3 py-2 text-left">Sesión</th>
                                                            <th className="px-3 py-2 text-left">Archivo</th>
                                                        </tr>
                                                    </thead>
                                                    <tbody className="divide-y divide-slate-100" style={{ backgroundColor: '#ffffff' }}>
                                                        {detailRotativoLines.map((line, idx) => (
                                                            <tr key={`${line.timestamp}-${idx}`} className="hover:bg-slate-50">
                                                                <td className="px-3 py-2 text-slate-600">{formatTimestamp(line.timestamp)}</td>
                                                                <td className="px-3 py-2 text-slate-600">{line.state}</td>
                                                                <td className="px-3 py-2 text-slate-600">{line.sessionId}</td>
                                                                <td className="px-3 py-2 text-slate-500">{line.sourceFile}</td>
                                                            </tr>
                                                        ))}
                                                    </tbody>
                                                </table>
                                            </div>
                                        )}
                                    </section>
                        </div>
                        <div className="border-t border-slate-200 px-6 py-3 text-right">
                            <button
                                type="button"
                                onClick={closeDetailView}
                                className="inline-flex items-center rounded-md border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700"
                            >
                                Cerrar
                            </button>
                        </div>
                    </div>
                </div>
            );
        })()}
        </div>
    );
};

