/**
 * Servicio de fichas por vehículo para el reporte PDF profesional.
 * Una ficha por vehículo: identificación, conducción, velocidad por vía, estabilidad por severidad, claves operativas.
 */

import { Prisma } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { logger } from '../utils/logger';
import { parseDateRangeForFilter } from '../utils/dateFormatters';
import { querySpeedDurationMethodG } from './SpeedDurationMethodGService';
import { humanizeEventType } from '../utils/eventTypeCanonicalizer';

export interface SpeedByRoadType {
    roadType: string;
    leveSeconds: number;
    moderadoSeconds: number;
    graveSeconds: number;
    totalSeconds: number;
}

export interface StabilityBySeverity {
    total: number;
    leves: number;
    moderadas: number;
    graves: number;
}

export interface OperationalKeyRow {
    clave: number;
    label: string;
    durationSeconds: number;
}

export interface StabilityEventDetail {
    timestamp: Date;
    type: string;
    severity: string;
    lat: number | null;
    lon: number | null;
    speed: number | null;
    vehicleId: string;
}

export interface SpeedViolationDetail {
    timestamp: Date;
    speed: number;
    speedLimit: number;
    excess: number;
    violationType: string;
    roadType: string;
    vehicleId: string;
}

export interface VehicleFichaData {
    vehicleId: string;
    vehicleName: string;
    from: string;
    to: string;
    drivingTimeSeconds: number;
    speedTotalSeconds: number;
    speedByRoadType: SpeedByRoadType[];
    speedLeveSeconds: number;
    speedModeradoSeconds: number;
    speedGraveSeconds: number;
    stability: StabilityBySeverity;
    operationalKeys: OperationalKeyRow[];
    operationalKeysTotalSeconds: number;
    stabilityDetails?: StabilityEventDetail[];
    speedDetails?: SpeedViolationDetail[];
}

export interface VehicleFichaReport {
    from: string;
    to: string;
    vehicles: VehicleFichaData[];
}

const CLAVE_LABELS: Record<number, string> = {
    1: 'Clave 1 - Parque',
    2: 'Clave 2 - Emergencia en movimiento',
    3: 'Clave 3 - Emergencia parado',
    4: 'Clave 4',
    5: 'Clave 5 - Fuera de parque sin rotativo',
};

const ROAD_TYPE_LABELS: Record<string, string> = {
    CONVENCIONAL_S: 'Vía convencional',
    CONVENCIONAL: 'Vía convencional',
    AUTOPISTA_AUTOVIA: 'Autopista/Autovía',
    AUTOPISTA_AUTO: 'Autopista/Autovía',
    VIA_URBANA: 'Vía urbana',
    RESTO_VIAS_FUERA_POBLADO: 'Resto vías',
    DESCONOCIDO: 'Desconocido',
};

function humanizeRoadType(raw: string): string {
    const key = (raw || '').toUpperCase().replace(/-/g, '_');
    return ROAD_TYPE_LABELS[key] ?? raw.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

function normalizeViolationToColumn(vt: string): 'leve' | 'moderado' | 'grave' {
    const v = (vt || '').toLowerCase();
    if (v === 'leve') return 'leve';
    if (v === 'moderada') return 'moderado';
    if (v === 'grave' || v === 'critica') return 'grave';
    return 'leve';
}

function normalizeStabilitySeverity(sev: string): 'leves' | 'moderadas' | 'graves' {
    const s = (sev || '').toUpperCase();
    if (s === 'LEVE') return 'leves';
    if (s === 'MODERADA') return 'moderadas';
    if (s === 'GRAVE') return 'graves';
    return 'leves';
}

export type StabilitySeverityFilter = 'all' | 'moderada_grave' | 'grave';

export interface VehicleFichaReportOptions {
    /** Si false, recalcula sesiones legacy sin duration (más lento, para comparar con datos persistidos) */
    skipRecalculation?: boolean;
    /** Filtro de severidad para eventos de estabilidad: 'all' | 'moderada_grave' | 'grave' */
    severityFilter?: StabilitySeverityFilter;
    /** Incluir detalle individual de cada evento de estabilidad */
    includeStabilityDetails?: boolean;
    /** Incluir detalle individual de cada violación de velocidad */
    includeSpeedDetails?: boolean;
    /** Si true, sólo cuenta eventos presentes en stability_event_corroboration (corroborados por GPS). */
    gpsCorroboratedOnly?: boolean;
}

/**
 * Genera fichas por vehículo para el reporte PDF profesional.
 */
export async function generateVehicleFichaReport(
    organizationId: string,
    from: string,
    to: string,
    vehicleIds?: string[],
    options?: VehicleFichaReportOptions
): Promise<VehicleFichaReport> {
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

    logger.info('Generando fichas por vehículo', { organizationId, from, to, vehicleIds });

    const vehicles = await getVehicles(organizationId, vehicleIds);
    if (vehicles.length === 0) {
        return { from, to, vehicles: [] };
    }

    const vIds = vehicles.map((v) => v.id);

    const skipRecalc = options?.skipRecalculation !== false;
    const severityFilter = options?.severityFilter ?? 'all';
    const gpsCorroboratedOnly = options?.gpsCorroboratedOnly === true;
    const [drivingRows, speedRows, stabilityRows, claveRows] = await Promise.all([
        queryDrivingTime(vIds, rangeStart, rangeEnd),
        querySpeedDurationMethodG(organizationId, rangeStart, rangeEnd, vIds, { skipRecalculation: skipRecalc }),
        queryStabilityBySeverity(organizationId, rangeStart, rangeEnd, vIds, severityFilter, gpsCorroboratedOnly),
        queryOperationalKeys(vIds, rangeStart, rangeEnd),
    ]);

    const drivingByVehicle = new Map<string, number>();
    for (const r of drivingRows) {
        drivingByVehicle.set(r.vehicleId, Number(r.durationSeconds) || 0);
    }

    const speedByVehicle = buildSpeedByRoadType(speedRows);

    const stabilityByVehicle = new Map<string, StabilityBySeverity>();
    for (const r of stabilityRows) {
        const key = r.vehicle_id;
        let s = stabilityByVehicle.get(key);
        if (!s) s = { total: 0, leves: 0, moderadas: 0, graves: 0 };
        const col = normalizeStabilitySeverity(r.severity ?? 'LEVE');
        const count = Number(r.count) || 0;
        s[col] += count;
        s.total += count;
        stabilityByVehicle.set(key, s);
    }

    const clavesByVehicle = buildOperationalKeysByVehicle(claveRows);

    // Detalle individual de eventos (opcional)
    const includeStabilityDetails = options?.includeStabilityDetails === true;
    const includeSpeedDetails = options?.includeSpeedDetails === true;

    const [stabilityDetailRows, speedDetailRows] = await Promise.all([
        includeStabilityDetails
            ? queryStabilityEventsDetailed(organizationId, rangeStart, rangeEnd, vIds, severityFilter, gpsCorroboratedOnly)
            : Promise.resolve([]),
        includeSpeedDetails
            ? querySpeedViolationsDetailed(organizationId, rangeStart, rangeEnd, vIds)
            : Promise.resolve([]),
    ]);

    const stabilityDetailsByVehicle = new Map<string, StabilityEventDetail[]>();
    for (const row of stabilityDetailRows) {
        const arr = stabilityDetailsByVehicle.get(row.vehicleId) ?? [];
        arr.push(row);
        stabilityDetailsByVehicle.set(row.vehicleId, arr);
    }

    const speedDetailsByVehicle = new Map<string, SpeedViolationDetail[]>();
    for (const row of speedDetailRows) {
        const arr = speedDetailsByVehicle.get(row.vehicleId) ?? [];
        arr.push(row);
        speedDetailsByVehicle.set(row.vehicleId, arr);
    }

    const vehiclesData: VehicleFichaData[] = vehicles.map((v) => {
        const driving = drivingByVehicle.get(v.id) ?? 0;
        const speedData = speedByVehicle.get(v.id) ?? { rows: [], total: 0, leve: 0, moderado: 0, grave: 0 };
        const stability = stabilityByVehicle.get(v.id) ?? { total: 0, leves: 0, moderadas: 0, graves: 0 };
        const claves = clavesByVehicle.get(v.id) ?? [];
        const clavesTotal = claves.reduce((sum, c) => sum + c.durationSeconds, 0);

        const result: VehicleFichaData = {
            vehicleId: v.id,
            vehicleName: v.name,
            from,
            to,
            drivingTimeSeconds: driving,
            speedTotalSeconds: speedData.total,
            speedByRoadType: speedData.rows,
            speedLeveSeconds: speedData.leve,
            speedModeradoSeconds: speedData.moderado,
            speedGraveSeconds: speedData.grave,
            stability,
            operationalKeys: claves,
            operationalKeysTotalSeconds: clavesTotal,
        };

        if (includeStabilityDetails) {
            result.stabilityDetails = stabilityDetailsByVehicle.get(v.id) ?? [];
        }
        if (includeSpeedDetails) {
            result.speedDetails = speedDetailsByVehicle.get(v.id) ?? [];
        }

        return result;
    });

    logger.info('Fichas por vehículo generadas', { vehicleCount: vehiclesData.length });
    return { from, to, vehicles: vehiclesData };
}

async function getVehicles(
    organizationId: string,
    vehicleIds?: string[]
): Promise<Array<{ id: string; name: string }>> {
    const where: Prisma.VehicleWhereInput = { organizationId };
    if (vehicleIds && vehicleIds.length > 0) {
        where.id = { in: vehicleIds };
    }
    const list = await prisma.vehicle.findMany({
        where,
        select: { id: true, name: true },
    });
    return list.map((v) => ({ id: v.id, name: v.name }));
}

async function queryDrivingTime(
    vehicleIds: string[],
    rangeStart: Date,
    rangeEnd: Date
): Promise<Array<{ vehicleId: string; durationSeconds: number }>> {
    if (vehicleIds.length === 0) return [];

    const rows = await prisma.$queryRaw<Array<{ vehicleId: string; durationSeconds: number }>>(Prisma.sql`
        SELECT s."vehicleId",
          SUM(
            EXTRACT(EPOCH FROM (
              LEAST(COALESCE(s."endTime", ${rangeEnd}::timestamptz), ${rangeEnd}::timestamptz)
              - GREATEST(s."startTime", ${rangeStart}::timestamptz)
            ))
          )::int AS "durationSeconds"
        FROM "Session" s
        WHERE s."vehicleId" = ANY(${vehicleIds}::text[])
          AND s."startTime" < ${rangeEnd}::timestamptz
          AND (s."endTime" IS NULL OR s."endTime" > ${rangeStart}::timestamptz)
        GROUP BY s."vehicleId"
    `);

    const result: Array<{ vehicleId: string; durationSeconds: number }> = [];
    for (const r of rows) {
        const sec = Math.max(0, r.durationSeconds ?? 0);
        result.push({ vehicleId: r.vehicleId, durationSeconds: sec });
    }
    return result;
}

function buildSpeedByRoadType(
    rows: Array<{ vehicleId: string; violationType: string; roadType: string; total_duration_seconds: number }>
): Map<string, { rows: SpeedByRoadType[]; total: number; leve: number; moderado: number; grave: number }> {
    const byVehicle = new Map<string, Map<string, { leve: number; moderado: number; grave: number }>>();

    for (const r of rows) {
        const vid = r.vehicleId;
        const road = r.roadType || 'DESCONOCIDO';
        const col = normalizeViolationToColumn(r.violationType);
        const sec = r.total_duration_seconds ?? 0;

        let vMap = byVehicle.get(vid);
        if (!vMap) {
            vMap = new Map();
            byVehicle.set(vid, vMap);
        }
        let roadMap = vMap.get(road);
        if (!roadMap) roadMap = { leve: 0, moderado: 0, grave: 0 };
        roadMap[col] += sec;
        vMap.set(road, roadMap);
    }

    const result = new Map<string, { rows: SpeedByRoadType[]; total: number; leve: number; moderado: number; grave: number }>();
    for (const [vid, vMap] of byVehicle) {
        let total = 0;
        let leve = 0;
        let moderado = 0;
        let grave = 0;
        const rowsOut: SpeedByRoadType[] = [];

        for (const [road, data] of vMap) {
            const rowTotal = data.leve + data.moderado + data.grave;
            rowsOut.push({
                roadType: humanizeRoadType(road),
                leveSeconds: data.leve,
                moderadoSeconds: data.moderado,
                graveSeconds: data.grave,
                totalSeconds: rowTotal,
            });
            total += rowTotal;
            leve += data.leve;
            moderado += data.moderado;
            grave += data.grave;
        }

        rowsOut.sort((a, b) => b.totalSeconds - a.totalSeconds);
        result.set(vid, { rows: rowsOut, total, leve, moderado, grave });
    }
    return result;
}

async function queryStabilityBySeverity(
    organizationId: string,
    fromDate: Date,
    toDate: Date,
    vehicleIds: string[],
    severityFilter: StabilitySeverityFilter = 'all',
    gpsCorroboratedOnly: boolean = false
): Promise<Array<{ vehicle_id: string; severity: string | null; count: bigint }>> {
    if (vehicleIds.length === 0) return [];

    const severityClause =
        severityFilter === 'grave'
            ? Prisma.sql`AND se.severity = 'GRAVE'`
            : severityFilter === 'moderada_grave'
              ? Prisma.sql`AND se.severity IN ('MODERADA', 'GRAVE')`
              : Prisma.empty;

    const corroborationClause = gpsCorroboratedOnly
        ? Prisma.sql`AND EXISTS (SELECT 1 FROM stability_event_corroboration c WHERE c.event_id = se.id)`
        : Prisma.empty;

    const rows = await prisma.$queryRaw<Array<{ vehicle_id: string; severity: string | null; count: bigint }>>(Prisma.sql`
        SELECT s."vehicleId" AS vehicle_id, se.severity, COUNT(se.id)::bigint AS count
        FROM stability_events se
        INNER JOIN "Session" s ON s.id = se.session_id
        WHERE s."organizationId" = ${organizationId}
          AND s."vehicleId" = ANY(${vehicleIds}::text[])
          AND se.timestamp >= ${fromDate}::timestamptz
          AND se.timestamp < ${toDate}::timestamptz
          ${severityClause}
          ${corroborationClause}
        GROUP BY s."vehicleId", se.severity
    `);
    return rows;
}

async function queryOperationalKeys(
    vehicleIds: string[],
    rangeStart: Date,
    rangeEnd: Date
): Promise<Array<{ vehicleId: string; clave: number; durationSeconds: number }>> {
    if (vehicleIds.length === 0) return [];

    const segments = await prisma.$queryRaw<Array<{ vehicleId: string; clave: number; startTime: Date; endTime: Date | null }>>(Prisma.sql`
        SELECT s."vehicleId", oss.clave, oss."startTime", oss."endTime"
        FROM operational_state_segments oss
        INNER JOIN "Session" s ON s.id = oss."sessionId"
        WHERE s."vehicleId" = ANY(${vehicleIds}::text[])
          AND oss.clave <> 0
          AND oss."startTime" < ${rangeEnd}::timestamptz
          AND (oss."endTime" IS NULL OR oss."endTime" > ${rangeStart}::timestamptz)
    `);

    const clip = (seg: { startTime: Date; endTime: Date | null }) => {
        const start = seg.startTime > rangeStart ? seg.startTime : rangeStart;
        const endRaw = seg.endTime || seg.startTime;
        const end = endRaw < rangeEnd ? endRaw : rangeEnd;
        if (end <= start) return 0;
        return Math.floor((end.getTime() - start.getTime()) / 1000);
    };

    const byVehicleClave = new Map<string, Map<number, number>>();
    for (const seg of segments) {
        const vid = seg.vehicleId;
        const sec = clip(seg);
        if (sec <= 0) continue;

        let vMap = byVehicleClave.get(vid);
        if (!vMap) {
            vMap = new Map();
            byVehicleClave.set(vid, vMap);
        }
        vMap.set(seg.clave, (vMap.get(seg.clave) ?? 0) + sec);
    }

    const result: Array<{ vehicleId: string; clave: number; durationSeconds: number }> = [];
    for (const [vid, vMap] of byVehicleClave) {
        for (const [clave, sec] of vMap) {
            result.push({ vehicleId: vid, clave, durationSeconds: sec });
        }
    }
    return result;
}

async function queryStabilityEventsDetailed(
    organizationId: string,
    fromDate: Date,
    toDate: Date,
    vehicleIds: string[],
    severityFilter: StabilitySeverityFilter = 'all',
    gpsCorroboratedOnly: boolean = false
): Promise<StabilityEventDetail[]> {
    if (vehicleIds.length === 0) return [];

    const severityClause =
        severityFilter === 'grave'
            ? Prisma.sql`AND se.severity = 'GRAVE'`
            : severityFilter === 'moderada_grave'
              ? Prisma.sql`AND se.severity IN ('MODERADA', 'GRAVE')`
              : Prisma.empty;

    const corroborationClause = gpsCorroboratedOnly
        ? Prisma.sql`AND EXISTS (SELECT 1 FROM stability_event_corroboration c WHERE c.event_id = se.id)`
        : Prisma.empty;

    const rows = await prisma.$queryRaw<Array<{
        timestamp: Date;
        type: string | null;
        severity: string | null;
        lat: number | null;
        lon: number | null;
        speed: number | null;
        vehicleId: string;
    }>>(Prisma.sql`
        SELECT
            se.timestamp,
            se.type,
            se.severity,
            se.lat,
            se.lon,
            se.speed,
            s."vehicleId" AS "vehicleId"
        FROM stability_events se
        INNER JOIN "Session" s ON s.id = se.session_id
        WHERE s."organizationId" = ${organizationId}
          AND s."vehicleId" = ANY(${vehicleIds}::text[])
          AND se.timestamp >= ${fromDate}::timestamptz
          AND se.timestamp < ${toDate}::timestamptz
          ${severityClause}
          ${corroborationClause}
        ORDER BY se.timestamp ASC
    `);

    return rows.map((r) => ({
        timestamp: r.timestamp,
        type: humanizeEventType(r.type ?? 'DESCONOCIDO'),
        severity: r.severity ?? 'LEVE',
        lat: r.lat ?? null,
        lon: r.lon ?? null,
        speed: r.speed != null ? Number(r.speed) : null,
        vehicleId: r.vehicleId,
    }));
}

async function querySpeedViolationsDetailed(
    organizationId: string,
    fromDate: Date,
    toDate: Date,
    vehicleIds: string[]
): Promise<SpeedViolationDetail[]> {
    if (vehicleIds.length === 0) return [];

    const rows = await prisma.$queryRaw<Array<{
        timestamp: Date;
        speed: number;
        speed_limit: number;
        violation_type: string | null;
        road_type: string | null;
        vehicleId: string;
    }>>(Prisma.sql`
        SELECT
            sv.timestamp,
            sv.speed,
            sv."speedLimit" AS speed_limit,
            sv."violationType" AS violation_type,
            sv."roadType" AS road_type,
            s."vehicleId" AS "vehicleId"
        FROM speed_violations sv
        INNER JOIN "Session" s ON s.id = sv."sessionId"
        WHERE s."organizationId" = ${organizationId}
          AND s."vehicleId" = ANY(${vehicleIds}::text[])
          AND sv.timestamp >= ${fromDate}::timestamptz
          AND sv.timestamp < ${toDate}::timestamptz
          AND sv."confirmationStatus" = 'CONFIRMED'
          AND sv."speedLimit" > 0
          AND sv."roadType" IS DISTINCT FROM 'unknown'
          AND sv."violationType" IN ('grave', 'moderada', 'leve')
        ORDER BY sv.timestamp ASC
    `);

    return rows.map((r) => ({
        timestamp: r.timestamp,
        speed: Number(r.speed) || 0,
        speedLimit: Number(r.speed_limit) || 0,
        excess: Math.max(0, (Number(r.speed) || 0) - (Number(r.speed_limit) || 0)),
        violationType: r.violation_type ?? 'DESCONOCIDO',
        roadType: r.road_type ?? 'DESCONOCIDO',
        vehicleId: r.vehicleId,
    }));
}

function buildOperationalKeysByVehicle(
    rows: Array<{ vehicleId: string; clave: number; durationSeconds: number }>
): Map<string, OperationalKeyRow[]> {
    const byVehicle = new Map<string, Map<number, number>>();
    for (const r of rows) {
        let vMap = byVehicle.get(r.vehicleId);
        if (!vMap) {
            vMap = new Map();
            byVehicle.set(r.vehicleId, vMap);
        }
        vMap.set(r.clave, (vMap.get(r.clave) ?? 0) + (r.durationSeconds ?? 0));
    }

    const result = new Map<string, OperationalKeyRow[]>();
    for (const [vid, vMap] of byVehicle) {
        const arr: OperationalKeyRow[] = [];
        for (const [clave, sec] of vMap) {
            arr.push({
                clave,
                label: CLAVE_LABELS[clave] ?? `Clave ${clave}`,
                durationSeconds: sec,
            });
        }
        arr.sort((a, b) => b.durationSeconds - a.durationSeconds);
        result.set(vid, arr);
    }
    return result;
}
