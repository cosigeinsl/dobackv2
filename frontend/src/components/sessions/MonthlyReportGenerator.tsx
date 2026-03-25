/**
 * 📄 MonthlyReportGenerator
 * 
 * Componente para generar reportes PDF del mes completo.
 * Procesa múltiples días y genera un PDF por cada día con sesiones.
 * 
 * Responsabilidades:
 * - Gestionar proceso de generación de reportes
 * - Mostrar progreso de generación
 * - Llamar al backend para obtener datos de cada día
 * - Invocar función de exportación PDF
 * 
 * @version 1.0
 * @date 2026-01-09
 */

import Box from '@mui/material/Box';
import LinearProgress from '@mui/material/LinearProgress';
import Typography from '@mui/material/Typography';
import React, { useCallback, useState } from 'react';
import { apiService } from '../../services/api';
import { UserRole } from '../../types/auth';
import { formatDuration } from '../../utils/formatters';
import { logger } from '../../utils/logger';
import type { Session as SessionRow } from './SessionsUtils';

/** Punto de ruta mínimo en sesiones agregadas para PDF mensual */
interface RoutePointInput {
    lat?: number;
    lng?: number;
    speed?: number;
    timestamp?: string | number | Date;
}

interface DailyReportMissionsResponse {
    missions?: unknown[];
}

interface DailySummary {
    vehicleId: string;
    date: string;
    displayDate: string;
    vehicleName: string;
    sessionIds: string[];
}

interface Session {
    id: string;
    route?: Array<{ lat: number; lng: number; speed?: number; timestamp: string | Date }>;
    events?: Record<string, unknown>[];
    distance?: number;
    durationSeconds?: number;
    maxSpeed?: number;
    severity?: { leve?: number; moderada?: number; grave?: number };
    startTime?: string;
    endTime?: string;
}

interface ExportContext {
    mode: string;
    vehicleId: string;
    vehicleName: string;
    date: string;
    displayDate: string;
    totalSessions: number;
    sessionIds: string[];
}

interface RouteData {
    route: Array<{ lat: number; lng: number; speed: number; timestamp: Date }>;
    events: Record<string, unknown>[];
    session: {
        id: string;
        vehicleName: string;
        vehicleId: string;
        startTime: string;
        endTime: string;
        sessionIds: string[];
        totalSessions: number;
        date: string;
    };
    stats: Record<string, unknown>;
}

interface User {
    role?: string;
}

interface MonthlyReportGeneratorProps {
    selectedVehicleId: string;
    dateRangeStart: string | undefined;
    dateRangeEnd: string | undefined;
    dailySummaries: DailySummary[];
    sessions: SessionRow[];
    exportFunction: (
        context: Record<string, unknown>,
        routeData: Record<string, unknown>,
        mode: string,
        sessions: SessionRow[],
        eventDisplayMode: string
    ) => Promise<void>;
    eventDisplayMode: string;
    user: User | null | undefined;
}

export const MonthlyReportGenerator: React.FC<MonthlyReportGeneratorProps> = ({
    selectedVehicleId,
    dateRangeStart,
    dateRangeEnd,
    dailySummaries,
    sessions,
    exportFunction,
    eventDisplayMode,
    user
}) => {
    const [generatingAllReports, setGeneratingAllReports] = useState(false);
    const [reportGenerationProgress, setReportGenerationProgress] = useState<{ current: number; total: number; currentDate: string } | null>(null);

    const _generateMonthlyReports = useCallback(async () => {
        if (!selectedVehicleId || !dateRangeStart || !dateRangeEnd) {
            logger.warn('No se puede generar reporte del mes: faltan parámetros', {
                selectedVehicleId,
                dateRangeStart,
                dateRangeEnd
            });
            return;
        }

        if (generatingAllReports) {
            logger.warn('Ya hay un proceso de generación de reportes en curso');
            return;
        }

        setGeneratingAllReports(true);
        setReportGenerationProgress(null);

        try {
            // Obtener días únicos con sesiones del vehículo seleccionado
            const daysWithSessions = dailySummaries
                .filter(summary => summary.vehicleId === selectedVehicleId)
                .map(summary => ({
                    date: summary.date,
                    displayDate: summary.displayDate,
                    vehicleName: summary.vehicleName,
                    sessionIds: summary.sessionIds || []
                }))
                .filter(day => day.sessionIds.length > 0);

            if (daysWithSessions.length === 0) {
                logger.warn('No hay días con sesiones para generar reportes', {
                    vehicleId: selectedVehicleId,
                    dateRange: `${dateRangeStart} - ${dateRangeEnd}`
                });
                return;
            }

            logger.info('Iniciando generación de reportes del mes', {
                vehicleId: selectedVehicleId,
                totalDays: daysWithSessions.length,
                dateRange: `${dateRangeStart} - ${dateRangeEnd}`
            });

            const daysToProcess = daysWithSessions.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

            // Generar un PDF por cada día
            for (let i = 0; i < daysToProcess.length; i++) {
                const dayInfo = daysToProcess[i];

                setReportGenerationProgress({
                    current: i + 1,
                    total: daysToProcess.length,
                    currentDate: dayInfo.displayDate
                });

                logger.info(`Generando reporte para ${dayInfo.displayDate} (${i + 1}/${daysToProcess.length})`);

                // Obtener sesiones del día
                const sessionsForDay = sessions.filter(s => dayInfo.sessionIds.includes(s.id));

                if (sessionsForDay.length === 0) {
                    logger.warn(`No se encontraron sesiones para ${dayInfo.date}, saltando...`);
                    continue;
                }

                // Agregar rutas de todas las sesiones del día
                const aggregatedRoute: Array<{ lat: number; lng: number; speed: number; timestamp: Date }> = [];
                const aggregatedEvents: Array<Record<string, unknown>> = [];
                let totalDistanceKm = 0;
                let totalDurationSeconds = 0;
                let totalEvents = 0;
                let maxSpeed = 0;
                const severity = { leve: 0, moderada: 0, grave: 0 };

                for (const session of sessionsForDay) {
                    if (session.route && Array.isArray(session.route)) {
                        aggregatedRoute.push(
                            ...(session.route as RoutePointInput[]).map((p) => ({
                                lat: Number(p.lat),
                                lng: Number(p.lng),
                                speed: p.speed || 0,
                                timestamp: new Date(p.timestamp as string | number | Date)
                            }))
                        );
                    }
                    if (session.events && Array.isArray(session.events)) {
                        aggregatedEvents.push(...(session.events as Record<string, unknown>[]));
                    }
                    totalDistanceKm += session.distance || 0;
                    totalDurationSeconds += session.durationSeconds || 0;
                    totalEvents += (session.events || []).length;
                    maxSpeed = Math.max(maxSpeed, session.maxSpeed || 0);
                    const sessionWithSeverity = session as { severity?: { leve?: number; moderada?: number; grave?: number } };
                    if (sessionWithSeverity.severity) {
                        severity.leve += sessionWithSeverity.severity.leve || 0;
                        severity.moderada += sessionWithSeverity.severity.moderada || 0;
                        severity.grave += sessionWithSeverity.severity.grave || 0;
                    }
                }

                const avgSpeed = totalDurationSeconds > 0
                    ? (totalDistanceKm / (totalDurationSeconds / 3600))
                    : 0;

                const dayExportContext = {
                    mode: 'day',
                    vehicleId: selectedVehicleId,
                    vehicleName: dayInfo.vehicleName,
                    date: dayInfo.date,
                    displayDate: dayInfo.displayDate,
                    totalSessions: sessionsForDay.length,
                    sessionIds: dayInfo.sessionIds
                };

                const aggregatedStats = {
                    validRoutePoints: aggregatedRoute.length,
                    validEvents: aggregatedEvents.length,
                    totalGpsPoints: aggregatedRoute.length,
                    totalEvents: totalEvents,
                    startTime: sessionsForDay[0]?.startTime || new Date(`${dayInfo.date}T00:00:00`).toISOString(),
                    endTime: sessionsForDay[sessionsForDay.length - 1]?.endTime || new Date(`${dayInfo.date}T23:59:59`).toISOString(),
                    duration: formatDuration(totalDurationSeconds),
                    distance: Number(totalDistanceKm.toFixed(2)),
                    events: totalEvents,
                    severity: severity,
                    avgSpeed: Number(avgSpeed.toFixed(1)),
                    maxSpeed: maxSpeed
                };

                const dayRouteData = {
                    route: aggregatedRoute,
                    events: aggregatedEvents,
                    session: {
                        id: `day-${selectedVehicleId}-${dayInfo.date}`,
                        vehicleName: dayInfo.vehicleName,
                        vehicleId: selectedVehicleId,
                        startTime: new Date(`${dayInfo.date}T00:00:00`).toISOString(),
                        endTime: new Date(`${dayInfo.date}T23:59:59`).toISOString(),
                        sessionIds: sessionsForDay.map(s => s.id),
                        totalSessions: sessionsForDay.length,
                        date: dayInfo.date
                    },
                    stats: aggregatedStats
                };

                // ✅ Obtener informe diario con narrativas antes de generar PDF (solo para ADMIN)
                let dailyMissionsForExport: unknown[] = [];
                if (user?.role === UserRole.ADMIN) {
                    try {
                        const reportParams = new URLSearchParams({
                            vehicleId: selectedVehicleId,
                            date: dayInfo.date
                        });
                        const reportResponse = await apiService.get<DailyReportMissionsResponse>(
                            `/api/sessions/daily-report?${reportParams.toString()}`,
                            {
                            timeout: 120000 // 2 minutos para geocodificación
                        });

                        if (reportResponse.success && reportResponse.data?.missions) {
                            dailyMissionsForExport = reportResponse.data.missions as unknown[];
                            logger.info(`Informe diario obtenido para ${dayInfo.date}`, {
                                missionsCount: dailyMissionsForExport.length
                            });
                        } else {
                            logger.warn(`No se pudo obtener informe diario para ${dayInfo.date}, generando PDF sin narrativas`);
                        }
                    } catch (error) {
                        logger.warn(`Error obteniendo informe diario para ${dayInfo.date}, continuando sin narrativas`, { error });
                        // Continuar sin narrativas si falla
                    }
                }

                // Generar PDF para el día (incluye narrativas si están disponibles)
                try {
                    // Agregar misiones del informe diario al contexto de exportación
                    const exportContextWithMissions = {
                        ...dayExportContext,
                        dailyMissions: dailyMissionsForExport
                    };

                    await exportFunction(exportContextWithMissions, dayRouteData, 'day', sessionsForDay, eventDisplayMode);
                    logger.info(`PDF generado exitosamente para ${dayInfo.date}`);
                } catch (error) {
                    logger.error(`Error generando PDF para el día ${dayInfo.date}`, { error });
                    // Continuar con el siguiente día aunque falle uno
                }

                // Pequeña pausa entre reportes para no sobrecargar
                await new Promise(resolve => setTimeout(resolve, 1000));
            }

            logger.info('Todos los reportes del mes generados exitosamente', {
                totalDays: daysToProcess.length,
                vehicleId: selectedVehicleId
            });
        } catch (error: unknown) {
            logger.error('Error generando reportes del mes', {
                error: error instanceof Error ? error.message : String(error),
                stack: error instanceof Error ? error.stack : undefined,
                vehicleId: selectedVehicleId,
                daysToProcess: dailySummaries.length
            });
        } finally {
            setGeneratingAllReports(false);
            setReportGenerationProgress(null);
        }
    }, [
        generatingAllReports,
        selectedVehicleId,
        dateRangeStart,
        dateRangeEnd,
        dailySummaries,
        sessions,
        exportFunction,
        eventDisplayMode,
        user
    ]);

    // No renderizar nada si no está activo
    if (!generatingAllReports && !reportGenerationProgress) {
        return null;
    }

    return (
        <Box sx={{
            position: 'fixed',
            top: '50%',
            left: '50%',
            transform: 'translate(-50%, -50%)',
            bgcolor: 'background.paper',
            boxShadow: 24,
            p: 4,
            borderRadius: 2,
            minWidth: 400,
            zIndex: 9999
        }}>
            <Typography variant="h6" gutterBottom>
                Generando reportes del mes
            </Typography>

            {reportGenerationProgress && (
                <>
                    <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                        Procesando día {reportGenerationProgress.current} de {reportGenerationProgress.total}
                    </Typography>
                    <Typography variant="body2" color="primary" sx={{ mb: 2 }}>
                        {reportGenerationProgress.currentDate}
                    </Typography>
                    <LinearProgress
                        variant="determinate"
                        value={(reportGenerationProgress.current / reportGenerationProgress.total) * 100}
                    />
                </>
            )}

            <Typography variant="caption" color="text.secondary" sx={{ mt: 2, display: 'block' }}>
                Este proceso puede tardar varios minutos...
            </Typography>
        </Box>
    );
};
