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
 * Recalcula episodios desde GpsMeasurement y suma durationConsecutiveIntervalsSeconds.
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

    const sessionIds = await prisma.$queryRaw<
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
              `
    );

    const byKey = new Map<string, number>();
    let processed = 0;

    for (const { sessionId, vehicleId } of sessionIds) {
        if (vehicleIds && vehicleIds.length > 0 && !vehicleIds.includes(vehicleId)) continue;

        try {
            const { episodios } = await detectarEpisodiosSesion(sessionId, fromDate, toDate, {
                skipSpatialFetch: true,
            });
            for (const ep of episodios) {
                const roadType = ep.tipoVia ?? 'unknown';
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
        sessionsProcessed: processed,
        rowsReturned: rows.length,
    });

    return rows;
}
