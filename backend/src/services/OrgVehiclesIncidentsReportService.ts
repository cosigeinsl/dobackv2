/**
 * Servicio de reporte organizacional: vehículos con incidencias de estabilidad y velocidad
 * Rango temporal: from (inclusivo) a to (exclusivo)
 * Incluye TODOS los vehículos de la organización, aunque tengan 0 incidencias
 */

import { Prisma } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { logger } from '../utils/logger';
import { parseDateRangeForFilter } from '../utils/dateFormatters';

export interface StabilityRow {
    vehicle_id: string;
    stability_event_type: string | null;
    count: bigint;
}

export interface SpeedRow {
    vehicleId: string;
    violationType: string;
    roadType: string;
    total_duration_seconds: number;
}

export interface SpeedingEntry {
    roadType: string;
    eventType: string;
    durationSeconds: number;
}

export interface VehicleReportEntry {
    vehicleId: string;
    vehicleName: string;
    stability: Record<string, number>;
    speeding: SpeedingEntry[];
}

export interface OrgVehiclesIncidentsReport {
    from: string;
    to: string;
    vehicles: VehicleReportEntry[];
}

const EPISODE_GAP_SECONDS = 10;

/**
 * Normaliza violationType a formato legible (LEVE, MODERADO, GRAVE, CRITICO)
 */
function normalizeViolationType(vt: string): string {
    const map: Record<string, string> = {
        leve: 'LEVE',
        moderada: 'MODERADO',
        grave: 'GRAVE',
        critica: 'CRITICO',
    };
    return map[vt?.toLowerCase()] ?? vt?.toUpperCase() ?? 'LEVE';
}

/**
 * Genera el reporte organizacional de vehículos e incidencias
 */
export async function generateOrgVehiclesIncidentsReport(
    organizationId: string,
    from: string,
    to: string
): Promise<OrgVehiclesIncidentsReport> {
    const fromDate = new Date(from);
    const toDate = new Date(to);

    if (isNaN(fromDate.getTime()) || isNaN(toDate.getTime())) {
        throw new Error('from y to deben ser fechas válidas (YYYY-MM-DD)');
    }
    if (fromDate >= toDate) {
        throw new Error('from debe ser anterior a to');
    }

    const { dateFrom, dateToExclusive } = parseDateRangeForFilter(from, to);
    const rangeStart = dateFrom ?? fromDate;
    const rangeEnd = dateToExclusive ?? new Date(toDate.getTime() + 86400000);

    logger.info('Generando reporte org-vehicles-incidents', {
        organizationId,
        from,
        to,
    });

    const [vehicles, stabilityRows, speedRows] = await Promise.all([
        getVehicles(organizationId),
        queryStabilityAggregation(organizationId, rangeStart, rangeEnd),
        querySpeedDurationAggregation(organizationId, rangeStart, rangeEnd),
    ]);

    const report = mergeResults(vehicles, stabilityRows, speedRows, from, to);

    logger.info('Reporte org-vehicles-incidents generado', {
        organizationId,
        vehicleCount: report.vehicles.length,
    });

    return report;
}

async function getVehicles(organizationId: string): Promise<Array<{ id: string; name: string }>> {
    const vehicles = await prisma.vehicle.findMany({
        where: { organizationId },
        select: { id: true, name: true },
    });
    return vehicles.map((v) => ({ id: v.id, name: v.name }));
}

async function queryStabilityAggregation(
    organizationId: string,
    fromDate: Date,
    toDate: Date
): Promise<StabilityRow[]> {
    const rows = await prisma.$queryRaw<StabilityRow[]>(Prisma.sql`
        SELECT v.id AS vehicle_id, se.type AS stability_event_type, COUNT(se.id)::bigint AS count
        FROM "Vehicle" v
        LEFT JOIN "Session" s ON s."vehicleId" = v.id
        LEFT JOIN stability_events se ON se.session_id = s.id
          AND se.timestamp >= ${fromDate}::timestamptz
          AND se.timestamp < ${toDate}::timestamptz
        WHERE v."organizationId" = ${organizationId}
        GROUP BY v.id, se.type
    `);
    return rows;
}

async function querySpeedDurationAggregation(
    organizationId: string,
    fromDate: Date,
    toDate: Date
): Promise<SpeedRow[]> {
    const rows = await prisma.$queryRaw<SpeedRow[]>(Prisma.sql`
        WITH ordered AS (
          SELECT "vehicleId", "violationType", "roadType", timestamp, "startTime", "endTime",
            LAG(timestamp) OVER (PARTITION BY "vehicleId", "violationType", "roadType" ORDER BY timestamp) AS prev_ts
          FROM speed_violations
          WHERE "organizationId" = ${organizationId}
            AND timestamp >= ${fromDate}::timestamptz
            AND timestamp < ${toDate}::timestamptz
            AND ("confirmationStatus" IN ('CONFIRMED', 'NOT_CONFIRMED') OR "confirmationStatus" IS NULL)
        ),
        episode_starts AS (
          SELECT *, CASE WHEN prev_ts IS NULL OR EXTRACT(EPOCH FROM (timestamp - prev_ts)) > ${EPISODE_GAP_SECONDS} THEN 1 ELSE 0 END AS is_start
          FROM ordered
        ),
        episode_ids AS (
          SELECT *, SUM(is_start) OVER (PARTITION BY "vehicleId", "violationType", "roadType" ORDER BY timestamp) AS episode_id
          FROM episode_starts
        ),
        episode_durations AS (
          SELECT "vehicleId", "violationType", "roadType", episode_id,
            GREATEST(
              COALESCE(
                EXTRACT(EPOCH FROM (MAX("endTime") - MIN("startTime")))::int,
                EXTRACT(EPOCH FROM (MAX(timestamp) - MIN(timestamp)))::int
              ),
              1
            ) AS duration_seconds
          FROM episode_ids
          GROUP BY "vehicleId", "violationType", "roadType", episode_id
        )
        SELECT "vehicleId", "violationType", "roadType", SUM(duration_seconds)::int AS total_duration_seconds
        FROM episode_durations
        GROUP BY "vehicleId", "violationType", "roadType"
    `);
    return rows;
}

function mergeResults(
    vehicles: Array<{ id: string; name: string }>,
    stabilityRows: StabilityRow[],
    speedRows: SpeedRow[],
    from: string,
    to: string
): OrgVehiclesIncidentsReport {
    const stabilityByVehicle = new Map<string, Record<string, number>>();
    for (const row of stabilityRows) {
        if (!row.vehicle_id) continue;
        if (row.stability_event_type === null) continue;
        const count = Number(row.count) || 0;
        if (count === 0) continue;
        let map = stabilityByVehicle.get(row.vehicle_id);
        if (!map) {
            map = {};
            stabilityByVehicle.set(row.vehicle_id, map);
        }
        map[row.stability_event_type] = count;
    }

    const speedingByVehicle = new Map<string, SpeedingEntry[]>();
    for (const row of speedRows) {
        const list = speedingByVehicle.get(row.vehicleId) ?? [];
        list.push({
            roadType: row.roadType,
            eventType: normalizeViolationType(row.violationType),
            durationSeconds: row.total_duration_seconds ?? 0,
        });
        speedingByVehicle.set(row.vehicleId, list);
    }

    const reportVehicles: VehicleReportEntry[] = vehicles.map((v) => ({
        vehicleId: v.id,
        vehicleName: v.name,
        stability: stabilityByVehicle.get(v.id) ?? {},
        speeding: speedingByVehicle.get(v.id) ?? [],
    }));

    return {
        from,
        to,
        vehicles: reportVehicles,
    };
}
