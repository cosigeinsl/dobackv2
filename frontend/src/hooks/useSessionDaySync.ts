import { useEffect, useRef } from 'react';

export interface DailySummaryForSync {
    vehicleId: string;
    date: string;
    sessionIds?: string[];
}

export interface UseSessionDaySyncParams {
    selectedVehicleId: string | null;
    dailySummaries: DailySummaryForSync[];
    selectedDay: string | null;
    dateRangeEnd: string | undefined;
    updateFiltersRef: React.MutableRefObject<(updates: { dateRange: { start: string; end: string } }) => void>;
    onClearRoute: () => void;
}

/**
 * Sincroniza el día seleccionado con los resúmenes diarios disponibles.
 * Ajusta los filtros cuando no hay día seleccionado o cuando no hay resúmenes para el vehículo.
 */
export function useSessionDaySync(params: UseSessionDaySyncParams): void {
    const {
        selectedVehicleId,
        dailySummaries,
        selectedDay,
        dateRangeEnd,
        updateFiltersRef,
        onClearRoute
    } = params;
    const lastDateUpdateRef = useRef<string>('');

    useEffect(() => {
        const updateFiltersFn = updateFiltersRef.current;
        if (!selectedVehicleId) {
            const emptyKey = `empty-${selectedVehicleId}`;
            if (lastDateUpdateRef.current !== emptyKey) {
                lastDateUpdateRef.current = emptyKey;
                updateFiltersFn({ dateRange: { start: '', end: dateRangeEnd || '' } });
            }
            onClearRoute();
            return;
        }

        const summariesForVehicle = dailySummaries.filter(summary => summary.vehicleId === selectedVehicleId);
        if (summariesForVehicle.length === 0) {
            const noSummariesKey = `no-summaries-${selectedVehicleId}`;
            if (lastDateUpdateRef.current !== noSummariesKey) {
                lastDateUpdateRef.current = noSummariesKey;
                updateFiltersFn({ dateRange: { start: '', end: dateRangeEnd || '' } });
            }
            onClearRoute();
            return;
        }

        if (!selectedDay) {
            const firstAvailableDate = summariesForVehicle[0]?.date;
            if (firstAvailableDate) {
                const updateKey = `${selectedVehicleId}-${firstAvailableDate}`;
                if (lastDateUpdateRef.current !== updateKey) {
                    lastDateUpdateRef.current = updateKey;
                    updateFiltersFn({ dateRange: { start: firstAvailableDate, end: dateRangeEnd || firstAvailableDate } });
                }
            }
        } else if (summariesForVehicle.some(summary => summary.date === selectedDay)) {
            lastDateUpdateRef.current = '';
        }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- dailySummaries.length sufficient
    }, [selectedVehicleId, dailySummaries.length, selectedDay, dateRangeEnd, updateFiltersRef, onClearRoute]);
}
