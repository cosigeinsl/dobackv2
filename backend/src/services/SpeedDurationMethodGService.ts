/**
 * Servicio de duración de exceso de velocidad: Método G (conservador)
 *
 * Calcula la duración sumando solo los intervalos entre puntos GPS consecutivos
 * que superaron el límite. Sin interpolación ni extrapolación.
 * Documentación: docs/DURACION-EXCESO-VELOCIDAD-METODOS.md
 */

import { Prisma } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { logger } from '../utils/logger';
import { detectarEpisodiosSesion } from './speedAnalyzer';

export interface SpeedDurationRow {
    vehicleId: string;
    violationType: string;
    roadType: string;
    total_duration_seconds: number;
}

/**
 * Obtiene la duración de exceso de velocidad usando Método G (conservador).
 * Prioriza el valor persistido en speed_violations.durationConsecutiveIntervalsSeconds;
 * si no existe, recalcula por sesión con detectarEpisodiosSesion.
 *
 * @param organizationId Organización
 * @param fromDate Inicio del rango (inclusivo)
 * @param toDate Fin del rango (exclusivo)
 * @param vehicleIds Opcional: filtrar por vehículos. Si vacío, todos los de la org.
 */
export async function querySpeedDurationMethodG(
    organizationId: string,
    fromDate: Date,
    toDate: Date,
    vehicleIds?: string[]
): Promise<SpeedDurationRow[]> {
    if (vehicleIds && vehicleIds.length === 0) return [];

    const byKey = new Map<string, number>();

    // Ruta rápida: agregar desde speed_violations cuando durationConsecutiveIntervalsSeconds está persistido.
    // Solo sancionables: violationType IN (grave,moderada,leve), confirmationStatus=CONFIRMED, speedLimit>0, roadType!='unknown'.
    // roadType='unknown' y speedLimit<=0 EXCLUIDOS del reporte organizacional (OrgVehiclesIncidentsReport).
    const storedRows = await prisma.$queryRaw<
        Array<{ vehicleId: string; violationType: string; roadType: string; total_duration_seconds: number }>
    >(
        vehicleIds && vehicleIds.length > 0
            ? Prisma.sql`
                SELECT s."vehicleId", sv."violationType", sv."roadType",
                       COALESCE(SUM(sv."durationConsecutiveIntervalsSeconds"), 0)::int as total_duration_seconds
                FROM speed_violations sv
                JOIN "Session" s ON s.id = sv."sessionId"
                WHERE sv."organizationId" = ${organizationId}
                  AND sv.timestamp >= ${fromDate}::timestamptz
                  AND sv.timestamp < ${toDate}::timestamptz
                  AND sv."durationConsecutiveIntervalsSeconds" IS NOT NULL
                  AND sv."violationType" IN ('grave', 'moderada', 'leve')
                  AND sv."confirmationStatus" = 'CONFIRMED'
                  AND sv."speedLimit" > 0
                  AND sv."roadType" IS DISTINCT FROM 'unknown'
                  AND s."vehicleId" = ANY(${vehicleIds}::text[])
                GROUP BY s."vehicleId", sv."violationType", sv."roadType"
              `
            : Prisma.sql`
                SELECT s."vehicleId", sv."violationType", sv."roadType",
                       COALESCE(SUM(sv."durationConsecutiveIntervalsSeconds"), 0)::int as total_duration_seconds
                FROM speed_violations sv
                JOIN "Session" s ON s.id = sv."sessionId"
                WHERE sv."organizationId" = ${organizationId}
                  AND sv.timestamp >= ${fromDate}::timestamptz
                  AND sv.timestamp < ${toDate}::timestamptz
                  AND sv."durationConsecutiveIntervalsSeconds" IS NOT NULL
                  AND sv."violationType" IN ('grave', 'moderada', 'leve')
                  AND sv."confirmationStatus" = 'CONFIRMED'
                  AND sv."speedLimit" > 0
                  AND sv."roadType" IS DISTINCT FROM 'unknown'
                GROUP BY s."vehicleId", sv."violationType", sv."roadType"
              `
    );

    for (const r of storedRows) {
        if (r.total_duration_seconds <= 0) continue;
        const key = `${r.vehicleId}|${r.violationType}|${r.roadType}`;
        byKey.set(key, (byKey.get(key) ?? 0) + r.total_duration_seconds);
    }

    // Sesiones con violaciones en rango pero sin durationConsecutiveIntervalsSeconds (legacy): recalcular
    const sessionIdsToRecalc = await prisma.$queryRaw<
        Array<{ sessionId: string; vehicleId: string }>
    >(
        vehicleIds && vehicleIds.length > 0
            ? Prisma.sql`
                SELECT DISTINCT sv."sessionId", s."vehicleId"
                FROM speed_violations sv
                JOIN "Session" s ON s.id = sv."sessionId"
                WHERE sv."organizationId" = ${organizationId}
                  AND sv.timestamp >= ${fromDate}::timestamptz
                  AND sv.timestamp < ${toDate}::timestamptz
                  AND sv."startTime" IS NOT NULL AND sv."endTime" IS NOT NULL
                  AND (sv."durationConsecutiveIntervalsSeconds" IS NULL OR sv."durationConsecutiveIntervalsSeconds" = 0)
                  AND s."vehicleId" = ANY(${vehicleIds}::text[])
              `
            : Prisma.sql`
                SELECT DISTINCT sv."sessionId", s."vehicleId"
                FROM speed_violations sv
                JOIN "Session" s ON s.id = sv."sessionId"
                WHERE sv."organizationId" = ${organizationId}
                  AND sv.timestamp >= ${fromDate}::timestamptz
                  AND sv.timestamp < ${toDate}::timestamptz
                  AND sv."startTime" IS NOT NULL AND sv."endTime" IS NOT NULL
                  AND (sv."durationConsecutiveIntervalsSeconds" IS NULL OR sv."durationConsecutiveIntervalsSeconds" = 0)
              `
    );

    let processed = 0;
    for (const { sessionId, vehicleId } of sessionIdsToRecalc) {
        if (vehicleIds && vehicleIds.length > 0 && !vehicleIds.includes(vehicleId)) continue;
        try {
            const { episodios } = await detectarEpisodiosSesion(sessionId, fromDate, toDate, {
                skipSpatialFetch: true,
            });
            for (const ep of episodios) {
                const roadType = ep.tipoVia ?? 'unknown';
                if (roadType === 'unknown' || (ep.speedLimit ?? 0) <= 0) continue;
                const key = `${ep.vehicleId}|${ep.violationType}|${roadType}`;
                const gSec = ep.durationConsecutiveIntervalsSeconds ?? ep.durationSeconds;
                byKey.set(key, (byKey.get(key) ?? 0) + gSec);
            }
            processed++;
        } catch (err: unknown) {
            logger.warn(`[SpeedDurationMethodG] Error en sesión ${sessionId}`, {
                error: (err as Error)?.message,
            });
        }
    }

    const rows: SpeedDurationRow[] = [];
    for (const [key, total_duration_seconds] of byKey) {
        const [vehicleId, violationType, roadType] = key.split('|');
        rows.push({
            vehicleId,
            violationType,
            roadType,
            total_duration_seconds,
        });
    }

    logger.debug('[SpeedDurationMethodG] Duración calculada', {
        organizationId,
        fromStored: storedRows.length,
        sessionsRecalculated: processed,
        rowsReturned: rows.length,
    });

    return rows;
}
