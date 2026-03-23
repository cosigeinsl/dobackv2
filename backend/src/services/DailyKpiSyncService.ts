/**
 * Rellena `daily_kpi` desde el mismo cálculo que `AdvancedVehicleKPI`
 * para GET /api/trends/kpis y agregados por día.
 * clave0–1–3–4 no están en Advanced → 0 hasta que exista fuente.
 */

import type { PrismaClient } from '@prisma/client';
import { logger } from '../utils/logger';

/** Campos mínimos del bloque KPI avanzado (minutos / contadores). */
export type DailyKpiFromAdvancedInput = {
    tiempoEnParque: number;
    tiempoEnTaller: number;
    tiempoFueraParque: number;
    tiempoEnZonaSensible: number;
    distanciaRecorrida: number;
    eventosCriticos: number;
    eventosPeligrosos: number;
    eventosModerados: number;
    eventosLeves: number;
    clave2Minutes: number;
    clave5Minutes: number;
};

function startOfDayCalendar(d: Date): Date {
    const t = new Date(d);
    t.setHours(0, 0, 0, 0);
    return t;
}

/**
 * Upsert una fila daily_kpi por (vehicleId, date) alineada con AdvancedVehicleKPI.
 * No lanza: fallos se registran para no romper el pipeline de ingesta.
 */
export async function upsertDailyKpiFromAdvanced(
    db: PrismaClient,
    params: {
        vehicleId: string;
        organizationId: string;
        date: Date;
        kpi: DailyKpiFromAdvancedInput;
    }
): Promise<void> {
    const { vehicleId, organizationId, date, kpi } = params;
    const day = startOfDayCalendar(date);

    const totalTimeOperational = kpi.tiempoFueraParque + kpi.tiempoEnZonaSensible;
    const totalEvents =
        kpi.eventosCriticos +
        kpi.eventosPeligrosos +
        kpi.eventosModerados +
        kpi.eventosLeves;

    const now = new Date();

    try {
        await db.daily_kpi.upsert({
            where: {
                vehicleId_date: {
                    vehicleId,
                    date: day,
                },
            },
            create: {
                vehicleId,
                organizationId,
                date: day,
                totalTimeInPark: kpi.tiempoEnParque,
                totalTimeInWorkshop: kpi.tiempoEnTaller,
                totalTimeOperational: totalTimeOperational,
                totalDistanceKm: kpi.distanciaRecorrida,
                totalEvents,
                clave0Minutes: 0,
                clave1Minutes: 0,
                clave2Minutes: kpi.clave2Minutes,
                clave3Minutes: 0,
                clave4Minutes: 0,
                clave5Minutes: kpi.clave5Minutes,
                createdAt: now,
                updatedAt: now,
            },
            update: {
                organizationId,
                totalTimeInPark: kpi.tiempoEnParque,
                totalTimeInWorkshop: kpi.tiempoEnTaller,
                totalTimeOperational: totalTimeOperational,
                totalDistanceKm: kpi.distanciaRecorrida,
                totalEvents,
                clave0Minutes: 0,
                clave1Minutes: 0,
                clave2Minutes: kpi.clave2Minutes,
                clave3Minutes: 0,
                clave4Minutes: 0,
                clave5Minutes: kpi.clave5Minutes,
                updatedAt: now,
            },
        });
    } catch (error) {
        logger.error('[DailyKpiSync] upsert daily_kpi falló', {
            vehicleId,
            organizationId,
            date: day.toISOString().slice(0, 10),
            error: error instanceof Error ? error.message : String(error),
        });
    }
}
