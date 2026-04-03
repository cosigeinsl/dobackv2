/**
 * useCalendarSessionDates - Hook para cargar fechas con sesiones para marcar en el calendario
 *
 * Consulta el endpoint ligero GET /api/telemetry/v2/sessions/available-dates
 * cuando cambia el mes visible del calendario o el vehículo seleccionado.
 * Cachea resultados por mes para evitar peticiones repetidas.
 *
 * @version 1.0
 * @date 2026-02-06
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { apiService } from '../services/api';
import { logger } from '../utils/logger';

interface UseCalendarSessionDatesOptions {
    /** IDs de vehículos seleccionados en los filtros globales */
    vehicleIds: string[];
    /** Fecha seleccionada actualmente (YYYY-MM-DD) para cargar ese mes al inicio */
    selectedDate?: string;
    /** Fechas adicionales ya conocidas (por ejemplo, pasadas via prop) */
    externalDates?: string[];
}

interface UseCalendarSessionDatesReturn {
    /** Array de fechas YYYY-MM-DD con sesiones para el mes visible */
    daysWithSessions: string[];
    /** Handler para pasar a onMonthChange del DatePicker de MUI */
    handleMonthChange: (date: Date) => void;
    /** Indica si está cargando */
    loading: boolean;
}

/**
 * Hook que carga automáticamente las fechas con sesiones para marcar en el calendario.
 * Se activa cuando:
 * - Cambia el vehículo seleccionado (solo funciona con un solo vehículo)
 * - El usuario navega a otro mes en el DatePicker (onMonthChange)
 */
export function useCalendarSessionDates(
    options: UseCalendarSessionDatesOptions
): UseCalendarSessionDatesReturn {
    const { vehicleIds, selectedDate, externalDates = [] } = options;

    // Cache de fechas por clave "vehicleId:YYYY-MM"
    const cacheRef = useRef<Map<string, string[]>>(new Map());
    const [fetchedDates, setFetchedDates] = useState<string[]>([]);
    const [loading, setLoading] = useState(false);
    const abortRef = useRef<AbortController | null>(null);

    // Solo funciona con un vehículo seleccionado
    const vehicleId = vehicleIds.length === 1 ? vehicleIds[0] : null;

    /**
     * Carga las fechas disponibles para un mes concreto.
     * Consulta un rango de ±1 mes para cubrir la vista del calendario.
     */
    const fetchDatesForMonth = useCallback(async (year: number, month: number) => {
        if (!vehicleId) {
            setFetchedDates([]);
            return;
        }

        const cacheKey = `${vehicleId}:${year}-${String(month).padStart(2, '0')}`;
        const cached = cacheRef.current.get(cacheKey);
        if (cached) {
            setFetchedDates(cached);
            return;
        }

        // Calcular rango: mes anterior al siguiente (3 meses para cubrir navegación)
        const fromDate = new Date(year, month - 2, 1); // mes anterior
        const toDate = new Date(year, month + 1, 0); // último día del mes siguiente
        const from = `${fromDate.getFullYear()}-${String(fromDate.getMonth() + 1).padStart(2, '0')}-${String(fromDate.getDate()).padStart(2, '0')}`;
        const to = `${toDate.getFullYear()}-${String(toDate.getMonth() + 1).padStart(2, '0')}-${String(toDate.getDate()).padStart(2, '0')}`;

        // Cancelar petición anterior
        if (abortRef.current) {
            abortRef.current.abort();
        }
        abortRef.current = new AbortController();

        setLoading(true);
        try {
            const response = await apiService.get<{ success: boolean; dates: string[] }>(
                `/api/telemetry/v2/sessions/available-dates?vehicleId=${vehicleId}&from=${from}&to=${to}`,
                { signal: abortRef.current.signal }
            );

            const resp = response as { dates?: string[]; data?: { dates?: string[] } };
            const dates = resp?.dates ?? resp?.data?.dates ?? [];
            if (Array.isArray(dates)) {
                // Guardar en caché para los 3 meses consultados
                cacheRef.current.set(cacheKey, dates);
                // También cachear meses adyacentes con los mismos datos
                const prevKey = `${vehicleId}:${fromDate.getFullYear()}-${String(fromDate.getMonth() + 1).padStart(2, '0')}`;
                const nextKey = `${vehicleId}:${toDate.getFullYear()}-${String(toDate.getMonth() + 1).padStart(2, '0')}`;
                cacheRef.current.set(prevKey, dates);
                cacheRef.current.set(nextKey, dates);

                setFetchedDates(dates);
                logger.info('Fechas con sesiones cargadas para calendario', {
                    vehicleId,
                    from,
                    to,
                    count: dates.length
                });
            }
        } catch (error: unknown) {
            const err = error as { name?: string; message?: string };
            if (err?.name === 'AbortError' || err?.name === 'CanceledError') {
                return; // Petición cancelada, ignorar
            }
            logger.error('Error cargando fechas con sesiones para calendario', {
                error: err?.message,
                vehicleId,
                from,
                to
            });
        } finally {
            setLoading(false);
        }
    }, [vehicleId]);

    // Cuando cambia el vehículo, limpiar caché y cargar mes de la fecha seleccionada (o actual)
    useEffect(() => {
        cacheRef.current.clear();
        if (vehicleId) {
            // Cargar el mes de la fecha seleccionada (si hay), sino el mes actual
            let targetDate: Date;
            if (selectedDate) {
                targetDate = new Date(selectedDate + 'T00:00:00');
                if (isNaN(targetDate.getTime())) {
                    targetDate = new Date();
                }
            } else {
                targetDate = new Date();
            }
            fetchDatesForMonth(targetDate.getFullYear(), targetDate.getMonth() + 1);
        } else {
            setFetchedDates([]);
        }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- selectedDate omitted to avoid refetch on date change
    }, [vehicleId, fetchDatesForMonth]); // No incluir selectedDate para evitar refetch en cada cambio de fecha

    // Handler para onMonthChange del DatePicker
    const handleMonthChange = useCallback((date: Date) => {
        if (!date || !vehicleId) return;
        fetchDatesForMonth(date.getFullYear(), date.getMonth() + 1);
    }, [vehicleId, fetchDatesForMonth]);

    // Combinar fechas del fetch con las externas (sin duplicados)
    const daysWithSessions = Array.from(
        new Set([...fetchedDates, ...externalDates])
    ).sort();

    return {
        daysWithSessions,
        handleMonthChange,
        loading
    };
}
