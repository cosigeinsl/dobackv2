import { useCallback, useEffect, useRef, useState } from 'react';
import { logger } from '../../../utils/logger';
import type { DailySummary } from '../sessionsAndRoutesTypes';

interface UseLoadDailySummariesParams {
    selectedVehicleId: string | undefined;
    dateRange: { start?: string; end?: string } | undefined;
    /** Bootstrap data from visor operativo */
    useBootstrap: boolean;
    bootstrapData: unknown;
    bootstrapDailySummary: DailySummary[] | undefined;
}

interface UseLoadDailySummariesResult {
    dailySummaries: DailySummary[];
    dailySummariesLoading: boolean;
    setDailySummaries: React.Dispatch<React.SetStateAction<DailySummary[]>>;
}

/**
 * Hook to load daily summaries with caching, retry with exponential backoff,
 * and bootstrap priority. Extracted from SessionsAndRoutesView.
 */
export function useLoadDailySummaries({
    selectedVehicleId,
    dateRange,
    useBootstrap,
    bootstrapData,
    bootstrapDailySummary,
}: UseLoadDailySummariesParams): UseLoadDailySummariesResult {
    const [dailySummaries, setDailySummaries] = useState<DailySummary[]>([]);
    const [dailySummariesLoading, setDailySummariesLoading] = useState(false);

    const lastLoadRef = useRef<string>('');
    const isLoadingRef = useRef<boolean>(false);
    const timeoutRef = useRef<NodeJS.Timeout | null>(null);
    /** Per-vehicle cache (max 5) to avoid refetch when switching between vehicles */
    const dailySummaryCacheRef = useRef<Map<string, { from: string; to: string; summaries: DailySummary[] }>>(new Map());
    const dailySummaryRetryStateRef = useRef<Map<string, { failures: number; nextRetryAt: number }>>(new Map());

    const loadDailySummaries = useCallback(async () => {
        if (useBootstrap && bootstrapData && (bootstrapDailySummary?.length !== undefined)) {
            setDailySummariesLoading(false);
            return;
        }

        if (!selectedVehicleId) {
            logger.debug('⚠️ loadDailySummaries: No hay selectedVehicleId, manteniendo dailySummaries existentes', {
                dailySummariesCount: dailySummaries.length,
                dailySummariesDates: dailySummaries.map(s => s.date)
            });
            lastLoadRef.current = '';
            isLoadingRef.current = false;
            setDailySummariesLoading(false);
            return;
        }

        let from: string | undefined = dateRange?.start || undefined;
        let to: string | undefined = dateRange?.end || undefined;

        const isSingleDayMode = !to || to === from;
        if (from && isSingleDayMode) {
            const [y, m] = from.split('-').map(Number);
            const firstDay = `${y}-${String(m).padStart(2, '0')}-01`;
            const lastDayOfMonth = new Date(y, m, 0);
            to = `${lastDayOfMonth.getFullYear()}-${String(lastDayOfMonth.getMonth() + 1).padStart(2, '0')}-${String(lastDayOfMonth.getDate()).padStart(2, '0')}`;
            from = firstDay;
        } else if (!from && selectedVehicleId) {
            const now = new Date();
            const toY = now.getFullYear();
            const toM = now.getMonth() + 1;
            const lastDayCur = new Date(toY, toM, 0);
            to = `${toY}-${String(toM).padStart(2, '0')}-${String(lastDayCur.getDate()).padStart(2, '0')}`;
            const fromDate = new Date(now.getFullYear(), now.getMonth() - 5, 1);
            const fromY = fromDate.getFullYear();
            const fromM = fromDate.getMonth() + 1;
            from = `${fromY}-${String(fromM).padStart(2, '0')}-01`;
        }

        if (!from || !to) {
            logger.debug('No hay fechas disponibles para cargar resúmenes diarios', {
                from, to, hasDateRange: !!dateRange, dateRangeStart: dateRange?.start,
                dateRangeEnd: dateRange?.end, selectedVehicleId,
            });
            isLoadingRef.current = false;
            setDailySummariesLoading(false);
            return;
        }

        // Prevent inverted ranges
        if (from > to) {
            logger.warn('Rango invertido detectado en daily-summary, normalizando a un solo día', { from, to, selectedVehicleId });
            to = from;
        }

        const loadKey = `${selectedVehicleId}-${from}-${to}`;
        const isNoDateMode = !dateRange?.start;
        const retryState = dailySummaryRetryStateRef.current.get(loadKey);
        const now = Date.now();
        const canRetrySameKey = !!retryState && now >= retryState.nextRetryAt;

        if (retryState && !canRetrySameKey) {
            logger.debug('Cooldown de retry activo para daily-summary', {
                loadKey, failures: retryState.failures, retryInMs: retryState.nextRetryAt - now
            });
            isLoadingRef.current = false;
            setDailySummariesLoading(false);
            return;
        }

        if (isNoDateMode) {
            const cached = dailySummaryCacheRef.current.get(selectedVehicleId);
            if (cached && cached.from === from && cached.to === to) {
                setDailySummaries(cached.summaries);
                lastLoadRef.current = loadKey;
                isLoadingRef.current = false;
                setDailySummariesLoading(false);
                return;
            }
        }

        if ((lastLoadRef.current === loadKey && !canRetrySameKey) || isLoadingRef.current) {
            logger.debug('Evitando llamada duplicada a daily-summary', { loadKey, isLoading: isLoadingRef.current, canRetrySameKey });
            setDailySummariesLoading(isLoadingRef.current);
            return;
        }

        lastLoadRef.current = loadKey;
        isLoadingRef.current = true;
        setDailySummariesLoading(true);

        try {
            const { TelemetryAPI } = await import('../../../api/telemetry-v2');
            const backendSummaries = await TelemetryAPI.getDailySummary({
                from, to, vehicleId: selectedVehicleId || undefined
            });

            const summaries: DailySummary[] = backendSummaries.map(summary => ({
                vehicleId: summary.vehicleId,
                vehicleName: summary.vehicleName,
                date: summary.date,
                displayDate: new Date(`${summary.date}T00:00:00`).toLocaleDateString('es-ES'),
                sessionIds: summary.sessionIds,
                totalDistanceKm: summary.totalDistanceKm,
                totalDurationSeconds: summary.totalDurationSeconds,
                totalEvents: summary.totalEvents,
                severity: summary.severity,
                avgSpeed: summary.avgSpeed,
                maxSpeed: summary.maxSpeed
            })).sort((a, b) => {
                if (a.date === b.date) return a.vehicleName.localeCompare(b.vehicleName);
                return new Date(b.date).getTime() - new Date(a.date).getTime();
            });

            logger.debug('Estableciendo dailySummaries', { count: summaries.length, selectedVehicleId });
            dailySummaryRetryStateRef.current.delete(loadKey);
            setDailySummaries(summaries);

            if (isNoDateMode && selectedVehicleId) {
                const cache = dailySummaryCacheRef.current;
                cache.set(selectedVehicleId, { from, to, summaries });
                if (cache.size > 5) {
                    const firstKey = cache.keys().next().value;
                    if (firstKey !== undefined) cache.delete(firstKey);
                }
            }

            if (timeoutRef.current) clearTimeout(timeoutRef.current);
            timeoutRef.current = setTimeout(() => {
                logger.debug('Post-setDailySummaries', { dailySummariesCount: summaries.length, selectedVehicleId });
                timeoutRef.current = null;
            }, 100);
            isLoadingRef.current = false;
            setDailySummariesLoading(false);
        } catch (error) {
            const currentRetry = dailySummaryRetryStateRef.current.get(loadKey);
            const failures = (currentRetry?.failures ?? 0) + 1;
            const retryDelayMs = Math.min(120000, 5000 * (2 ** Math.min(failures - 1, 4)));
            dailySummaryRetryStateRef.current.set(loadKey, {
                failures, nextRetryAt: Date.now() + retryDelayMs
            });
            logger.error('Error cargando resúmenes diarios del backend', { error, loadKey, failures, retryDelayMs });
            isLoadingRef.current = false;
            setDailySummariesLoading(false);
        }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- dailySummaries in callback body
    }, [selectedVehicleId, dateRange?.start, dateRange?.end, useBootstrap, bootstrapData, bootstrapDailySummary?.length]);

    useEffect(() => {
        loadDailySummaries();
        return () => {
            if (timeoutRef.current) {
                clearTimeout(timeoutRef.current);
                timeoutRef.current = null;
            }
        };
    }, [loadDailySummaries]);

    return { dailySummaries, dailySummariesLoading, setDailySummaries };
}
