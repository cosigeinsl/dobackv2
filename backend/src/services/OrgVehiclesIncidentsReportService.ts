/**
 * Servicio de reporte organizacional: vehículos con incidencias de estabilidad y velocidad
 * Rango temporal: from (inclusivo) a to (exclusivo)
 * Incluye TODOS los vehículos de la organización, aunque tengan 0 incidencias
 */

import { Prisma } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { logger } from '../utils/logger';
import { parseDateRangeForFilter } from '../utils/dateFormatters';
import { querySpeedDurationMethodG } from './SpeedDurationMethodGService';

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
    severityFilter?: StabilitySeverityFilter;
    vehicles: VehicleReportEntry[];
}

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

/** Filtro opcional de severidad para eventos de estabilidad */
export type StabilitySeverityFilter = 'all' | 'moderada_grave' | 'grave';

/**
 * Genera el reporte organizacional de vehículos e incidencias
 * @param severityFilter 'all' = todos; 'moderada_grave' = MODERADA y GRAVE; 'grave' = solo GRAVE
 */
export async function generateOrgVehiclesIncidentsReport(
    organizationId: string,
    from: string,
    to: string,
    severityFilter: StabilitySeverityFilter = 'all'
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
        queryStabilityAggregation(organizationId, rangeStart, rangeEnd, severityFilter),
        querySpeedDurationMethodG(organizationId, rangeStart, rangeEnd),
    ]);

    const report = mergeResults(vehicles, stabilityRows, speedRows, from, to);
    report.severityFilter = severityFilter;

    logger.info('Reporte org-vehicles-incidents generado', {
        organizationId,
        vehicleCount: report.vehicles.length,
        severityFilter,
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
    toDate: Date,
    severityFilter: StabilitySeverityFilter = 'all'
): Promise<StabilityRow[]> {
    const severityClause =
        severityFilter === 'grave'
            ? Prisma.sql`AND se.severity = 'GRAVE'`
            : severityFilter === 'moderada_grave'
              ? Prisma.sql`AND se.severity IN ('MODERADA', 'GRAVE')`
              : Prisma.empty;

    // FIX: Agrupar por severity primero, luego sumar los tipos
    // Esto evita double-counting cuando un evento tiene múltiples tipos
    const rows = await prisma.$queryRaw<StabilityRow[]>(Prisma.sql`
        WITH stability_with_severity AS (
            SELECT 
                v.id AS vehicle_id, 
                COALESCE(se.severity, 'LEVE') AS severity,
                se.type AS stability_event_type,
                se.id as event_id
            FROM "Vehicle" v
            INNER JOIN "Session" s ON s."vehicleId" = v.id
            INNER JOIN stability_events se ON se.session_id = s.id
              AND se.timestamp >= ${fromDate}::timestamptz
              AND se.timestamp < ${toDate}::timestamptz
            WHERE v."organizationId" = ${organizationId}
              ${severityClause}
        )
        SELECT 
            vehicle_id, 
            severity AS stability_event_type, 
            COUNT(*)::bigint AS count
        FROM stability_with_severity
        GROUP BY vehicle_id, severity
        ORDER BY vehicle_id, severity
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
