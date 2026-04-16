/**
 * Laboratorio de métodos de cálculo de duración de infracción de velocidad
 * Compara 6 métodos distintos para evaluar cuál es más realista.
 * Método F: punto por punto desde GPS (el más realista).
 * NO modifica el reporte de producción.
 */

import { Prisma } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { logger } from '../utils/logger';
import { parseDateRangeForFilter } from '../utils/dateFormatters';
import { detectarEpisodiosSesion } from './speedAnalyzer';
import type { VehicleReportEntry } from './OrgVehiclesIncidentsReportService';

const EPISODE_GAP_SECONDS = 10;
const DEFAULT_GPS_INTERVAL_SECONDS = 2;

/** Intervalo fijo por tipo de vía cuando N=1 (punto único) */
const ROAD_TYPE_INTERVAL_SECONDS: Record<string, number> = {
    urban: 2,
    interurban: 3,
    highway: 3,
    RESTO_VIAS_FUERA_POBLADO: 3,
    VIA_URBANA: 2,
    AUTOPISTA: 3,
    unknown: 2,
};

interface RawSpeedRow {
    vehicleId: string;
    violationType: string;
    roadType: string;
    timestamp: Date;
    startTime: Date;
    endTime: Date;
    speed: number;
    speedLimit: number;
    excess: number;
}

export interface LabSpeedEntry {
    roadType: string;
    eventType: string;
    episodeCount: number;
    methodA_seconds: number;
    methodB_seconds: number;
    methodC_seconds: number;
    methodD_seconds: number;
    methodE_seconds: number;
    methodF_seconds?: number;
    /** Método G: suma de intervalos entre puntos GPS consecutivos. Solo tiempo entre mediciones reales, sin interpolar. El más fiable. */
    methodG_seconds?: number;
    methodA_explanation: string;
    methodB_explanation: string;
    methodC_explanation: string;
    methodD_explanation: string;
    methodE_explanation: string;
    methodF_explanation?: string;
    methodG_explanation?: string;
}

export interface LabVehicleEntry extends VehicleReportEntry {
    speedingLab: LabSpeedEntry[];
}

export interface OrgVehiclesIncidentsLabReport {
    from: string;
    to: string;
    vehicles: LabVehicleEntry[];
}

function normalizeViolationType(vt: string): string {
    const map: Record<string, string> = {
        leve: 'LEVE',
        moderada: 'MODERADO',
        grave: 'GRAVE',
        critica: 'CRITICO',
    };
    return map[vt?.toLowerCase()] ?? vt?.toUpperCase() ?? 'LEVE';
}

function getRoadIntervalSeconds(roadType: string): number {
    const key = (roadType || 'unknown').toLowerCase();
    return ROAD_TYPE_INTERVAL_SECONDS[key] ?? ROAD_TYPE_INTERVAL_SECONDS.unknown;
}

/**
 * Método A: Actual (endTime - startTime por episodio reagrupado)
 * Reagrupa con gap 10s sobre timestamp, duración = MAX(endTime) - MIN(startTime)
 */
function computeMethodA(rows: RawSpeedRow[]): { seconds: number; explanation: string } {
    if (rows.length === 0) return { seconds: 0, explanation: 'Sin filas' };
    const sorted = [...rows].sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime());
    const episodes: RawSpeedRow[][] = [];
    let current: RawSpeedRow[] = [sorted[0]];
    for (let i = 1; i < sorted.length; i++) {
        const prev = sorted[i - 1];
        const curr = sorted[i];
        const gapSec = (curr.timestamp.getTime() - prev.timestamp.getTime()) / 1000;
        if (gapSec > EPISODE_GAP_SECONDS) {
            episodes.push(current);
            current = [curr];
        } else {
            current.push(curr);
        }
    }
    episodes.push(current);
    let total = 0;
    for (const ep of episodes) {
        const minStart = Math.min(...ep.map((r) => r.startTime.getTime()));
        const maxEnd = Math.max(...ep.map((r) => r.endTime.getTime()));
        total += Math.max(1, Math.round((maxEnd - minStart) / 1000));
    }
    const example = episodes[0];
    const exMinStart = Math.min(...example.map((r) => r.startTime.getTime()));
    const exMaxEnd = Math.max(...example.map((r) => r.endTime.getTime()));
    const exDuration = Math.max(1, Math.round((exMaxEnd - exMinStart) / 1000));
    return {
        seconds: total,
        explanation: `Reagrupa ${rows.length} filas en ${episodes.length} episodios (gap ${EPISODE_GAP_SECONDS}s). Duración = MAX(endTime)-MIN(startTime) por episodio. Ej: episodio 1 = ${exDuration}s. Total: ${total}s.`,
    };
}

/**
 * Método B: Suma de anchos de ventana GPS (N × intervalo)
 * N estimado = max(2, round((endTime-startTime)/2)+1). Intervalo = span/(N-1). Duración = N × intervalo.
 */
function computeMethodB(rows: RawSpeedRow[]): { seconds: number; explanation: string } {
    if (rows.length === 0) return { seconds: 0, explanation: 'Sin filas' };
    let total = 0;
    const roadType = rows[0]?.roadType ?? 'unknown';
    const intervalFallback = getRoadIntervalSeconds(roadType);
    for (const r of rows) {
        const spanSec = (r.endTime.getTime() - r.startTime.getTime()) / 1000;
        if (spanSec <= 0) {
            total += intervalFallback;
            continue;
        }
        const N = Math.max(2, Math.round(spanSec / DEFAULT_GPS_INTERVAL_SECONDS) + 1);
        const interval = spanSec / (N - 1);
        const duration = N * interval;
        total += Math.round(duration);
    }
    const first = rows[0];
    const span0 = (first.endTime.getTime() - first.startTime.getTime()) / 1000;
    const N0 = Math.max(2, Math.round(span0 / DEFAULT_GPS_INTERVAL_SECONDS) + 1);
    const int0 = span0 / (N0 - 1);
    return {
        seconds: total,
        explanation: `Cada fila: N_est=max(2, round(span/2)+1) puntos GPS. Intervalo=span/(N-1). Duración=N×intervalo. Ej: span=${span0.toFixed(1)}s → N≈${N0}, intervalo≈${int0.toFixed(1)}s, duración≈${(N0 * int0).toFixed(0)}s. Total: ${total}s.`,
    };
}

/**
 * Método C: Trapecio temporal (incluye medio intervalo en extremos)
 * halfInterval = span/(2*(N-1)). Duración = span + 2×halfInterval.
 */
function computeMethodC(rows: RawSpeedRow[]): { seconds: number; explanation: string } {
    if (rows.length === 0) return { seconds: 0, explanation: 'Sin filas' };
    let total = 0;
    const roadType = rows[0]?.roadType ?? 'unknown';
    const intervalFallback = getRoadIntervalSeconds(roadType);
    for (const r of rows) {
        const spanSec = (r.endTime.getTime() - r.startTime.getTime()) / 1000;
        if (spanSec <= 0) {
            total += intervalFallback;
            continue;
        }
        const N = Math.max(2, Math.round(spanSec / DEFAULT_GPS_INTERVAL_SECONDS) + 1);
        const halfInterval = spanSec / (2 * (N - 1));
        const duration = spanSec + 2 * halfInterval;
        total += Math.round(duration);
    }
    const first = rows[0];
    const span0 = (first.endTime.getTime() - first.startTime.getTime()) / 1000;
    const N0 = Math.max(2, Math.round(span0 / DEFAULT_GPS_INTERVAL_SECONDS) + 1);
    const half0 = span0 / (2 * (N0 - 1));
    return {
        seconds: total,
        explanation: `Añade medio intervalo GPS en cada extremo. halfInterval=span/(2×(N-1)). Duración=span+2×halfInterval. Ej: span=${span0.toFixed(1)}s, N≈${N0} → halfInterval≈${half0.toFixed(1)}s, duración≈${(span0 + 2 * half0).toFixed(0)}s. Total: ${total}s.`,
    };
}

/**
 * Método D: Velocidad constante / distancia recorrida
 * distancia = speed/3.6 × span_s. avgSpeed = (speed+speedLimit)/2. duración = distancia/(avgSpeed/3.6)
 */
function computeMethodD(rows: RawSpeedRow[]): { seconds: number; explanation: string } {
    if (rows.length === 0) return { seconds: 0, explanation: 'Sin filas' };
    let total = 0;
    for (const r of rows) {
        const spanSec = (r.endTime.getTime() - r.startTime.getTime()) / 1000;
        if (spanSec <= 0) {
            total += 1;
            continue;
        }
        const distanceM = (r.speed / 3.6) * spanSec;
        const avgSpeedKmh = (r.speed + r.speedLimit) / 2;
        if (avgSpeedKmh <= 0) {
            total += Math.round(spanSec);
            continue;
        }
        const duration = distanceM / (avgSpeedKmh / 3.6);
        total += Math.round(duration);
    }
    const first = rows[0];
    const span0 = (first.endTime.getTime() - first.startTime.getTime()) / 1000;
    const dist0 = ((first.speed / 3.6) * span0).toFixed(0);
    const avg0 = ((first.speed + first.speedLimit) / 2).toFixed(1);
    return {
        seconds: total,
        explanation: `distancia=speed/3.6×span (m). avgSpeed=(speed+speedLimit)/2. duración=distancia/(avgSpeed/3.6). Ej: speed=${first.speed} km/h, limit=${first.speedLimit} → dist≈${dist0}m, avg≈${avg0} km/h. Total: ${total}s.`,
    };
}

/**
 * Método E: Suma directa sin reagrupar
 * total = SUM(endTime - startTime) por fila
 */
function computeMethodE(rows: RawSpeedRow[]): { seconds: number; explanation: string } {
    if (rows.length === 0) return { seconds: 0, explanation: 'Sin filas' };
    let total = 0;
    for (const r of rows) {
        const sec = (r.endTime.getTime() - r.startTime.getTime()) / 1000;
        total += Math.max(1, Math.round(sec));
    }
    const first = rows[0];
    const sec0 = Math.round((first.endTime.getTime() - first.startTime.getTime()) / 1000);
    return {
        seconds: total,
        explanation: `Suma directa de (endTime-startTime) por fila, sin reagrupar. Ej: fila 1 = ${sec0}s. ${rows.length} filas → Total: ${total}s.`,
    };
}

async function queryRawSpeedViolations(
    organizationId: string,
    fromDate: Date,
    toDate: Date
): Promise<RawSpeedRow[]> {
    const rows = await prisma.$queryRaw<
        Array<{
            vehicleId: string;
            violationType: string;
            roadType: string;
            timestamp: Date;
            startTime: Date;
            endTime: Date;
            speed: number;
            speedLimit: number;
            excess: number;
        }>
    >(Prisma.sql`
        SELECT "vehicleId", "violationType", "roadType", timestamp, "startTime", "endTime",
               speed, "speedLimit", excess
        FROM speed_violations
        WHERE "organizationId" = ${organizationId}
          AND timestamp >= ${fromDate}::timestamptz
          AND timestamp < ${toDate}::timestamptz
          AND "confirmationStatus" = 'CONFIRMED'
          AND "speedLimit" > 0
          AND "roadType" IS DISTINCT FROM 'unknown'
          AND "violationType" IN ('grave', 'moderada', 'leve')
          AND "startTime" IS NOT NULL AND "endTime" IS NOT NULL
        ORDER BY "vehicleId", "violationType", "roadType", timestamp
    `);
    return rows;
}

interface MethodFGResult {
    fSeconds: number;
    fExplanation: string;
    gSeconds: number;
    gExplanation: string;
}

/**
 * Método F: Punto por punto desde GPS (first-last por episodio)
 * Método G: Suma de intervalos entre puntos GPS consecutivos (el más fiable: solo tiempo entre mediciones reales)
 */
async function computeMethodFFromGps(
    organizationId: string,
    fromDate: Date,
    toDate: Date
): Promise<Map<string, MethodFGResult>> {
    const sessionIds = await prisma.$queryRaw<Array<{ sessionId: string; vehicleId: string }>>(Prisma.sql`
        SELECT DISTINCT sv."sessionId", s."vehicleId"
        FROM speed_violations sv
        JOIN "Session" s ON s.id = sv."sessionId"
        WHERE sv."organizationId" = ${organizationId}
          AND sv.timestamp >= ${fromDate}::timestamptz
          AND sv.timestamp < ${toDate}::timestamptz
          AND sv."confirmationStatus" = 'CONFIRMED'
          AND sv."speedLimit" > 0
          AND sv."roadType" IS DISTINCT FROM 'unknown'
          AND sv."violationType" IN ('grave', 'moderada', 'leve')
          AND sv."startTime" IS NOT NULL AND sv."endTime" IS NOT NULL
    `);

    const byKeyF = new Map<string, number>();
    const byKeyG = new Map<string, number>();
    const byKeyEpisodes = new Map<string, number>();
    let processed = 0;
    for (const { sessionId } of sessionIds) {
        try {
            const { episodios } = await detectarEpisodiosSesion(sessionId, fromDate, toDate, { skipSpatialFetch: true });
            for (const ep of episodios) {
                const roadType = ep.tipoVia ?? 'unknown';
                const key = `${ep.vehicleId}|${ep.violationType}|${roadType}`;
                byKeyF.set(key, (byKeyF.get(key) ?? 0) + ep.durationSeconds);
                const gSec = ep.durationConsecutiveIntervalsSeconds ?? ep.durationSeconds;
                byKeyG.set(key, (byKeyG.get(key) ?? 0) + gSec);
                byKeyEpisodes.set(key, (byKeyEpisodes.get(key) ?? 0) + 1);
            }
            processed++;
        } catch (err: unknown) {
            logger.warn(`[Lab] Método F/G: error en sesión ${sessionId}`, { error: err instanceof Error ? err.message : String(err) });
        }
    }

    const result = new Map<string, MethodFGResult>();
    for (const [key, fSeconds] of byKeyF) {
        const gSeconds = byKeyG.get(key) ?? fSeconds;
        const episodes = byKeyEpisodes.get(key) ?? 0;
        result.set(key, {
            fSeconds,
            fExplanation: `Recalculado desde GPS: ${episodes} episodios. Duración = suma (último-primer) por episodio. Total: ${fSeconds}s.`,
            gSeconds,
            gExplanation: `Conservador: suma de intervalos entre puntos GPS consecutivos. Solo tiempo entre mediciones reales, sin interpolar. Total: ${gSeconds}s.`,
        });
    }
    return result;
}

/**
 * Genera el reporte de laboratorio con los 6 métodos de duración
 * @param pointByPoint si true, incluye Método F (recalculado desde GPS, más lento)
 */
export async function generateOrgVehiclesIncidentsLabReport(
    organizationId: string,
    from: string,
    to: string,
    options?: { pointByPoint?: boolean }
): Promise<OrgVehiclesIncidentsLabReport> {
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

    logger.info('Generando reporte lab org-vehicles-incidents', {
        organizationId,
        from,
        to,
    });

    const [vehicles, rawSpeedRows, stabilityRows] = await Promise.all([
        prisma.vehicle.findMany({
            where: { organizationId },
            select: { id: true, name: true },
        }),
        queryRawSpeedViolations(organizationId, rangeStart, rangeEnd),
        prisma.$queryRaw<
            Array<{ vehicle_id: string; stability_event_type: string | null; count: bigint }>
        >(Prisma.sql`
            SELECT v.id AS vehicle_id, se.type AS stability_event_type, COUNT(se.id)::bigint AS count
            FROM "Vehicle" v
            LEFT JOIN "Session" s ON s."vehicleId" = v.id
            LEFT JOIN stability_events se ON se.session_id = s.id
              AND se.timestamp >= ${rangeStart}::timestamptz
              AND se.timestamp < ${rangeEnd}::timestamptz
            WHERE v."organizationId" = ${organizationId}
            GROUP BY v.id, se.type
        `),
    ]);

    const stabilityByVehicle = new Map<string, Record<string, number>>();
    for (const row of stabilityRows) {
        if (!row.vehicle_id || row.stability_event_type === null) continue;
        const count = Number(row.count) || 0;
        if (count === 0) continue;
        let map = stabilityByVehicle.get(row.vehicle_id);
        if (!map) {
            map = {};
            stabilityByVehicle.set(row.vehicle_id, map);
        }
        map[row.stability_event_type] = count;
    }

    const grouped = new Map<string, RawSpeedRow[]>();
    for (const row of rawSpeedRows) {
        const key = `${row.vehicleId}|${row.violationType}|${row.roadType}`;
        const list = grouped.get(key) ?? [];
        list.push(row);
        grouped.set(key, list);
    }

    const methodFData = options?.pointByPoint
        ? await computeMethodFFromGps(organizationId, rangeStart, rangeEnd)
        : null;

    const labByVehicle = new Map<string, LabSpeedEntry[]>();
    for (const [key, rows] of grouped) {
        const [vehicleId, violationType, roadType] = key.split('|');
        const a = computeMethodA(rows);
        const b = computeMethodB(rows);
        const c = computeMethodC(rows);
        const d = computeMethodD(rows);
        const e = computeMethodE(rows);
        const episodeCountA = (() => {
            const sorted = [...rows].sort((x, y) => x.timestamp.getTime() - y.timestamp.getTime());
            let count = 1;
            for (let i = 1; i < sorted.length; i++) {
                const gap = (sorted[i].timestamp.getTime() - sorted[i - 1].timestamp.getTime()) / 1000;
                if (gap > EPISODE_GAP_SECONDS) count++;
            }
            return count;
        })();
        const fgData = methodFData?.get(key);
        const entry: LabSpeedEntry = {
            roadType,
            eventType: normalizeViolationType(violationType),
            episodeCount: episodeCountA,
            methodA_seconds: a.seconds,
            methodB_seconds: b.seconds,
            methodC_seconds: c.seconds,
            methodD_seconds: d.seconds,
            methodE_seconds: e.seconds,
            methodA_explanation: a.explanation,
            methodB_explanation: b.explanation,
            methodC_explanation: c.explanation,
            methodD_explanation: d.explanation,
            methodE_explanation: e.explanation,
        };
        if (fgData) {
            entry.methodF_seconds = fgData.fSeconds;
            entry.methodF_explanation = fgData.fExplanation;
            entry.methodG_seconds = fgData.gSeconds;
            entry.methodG_explanation = fgData.gExplanation;
        }
        const list = labByVehicle.get(vehicleId) ?? [];
        list.push(entry);
        labByVehicle.set(vehicleId, list);
    }

    const reportVehicles: LabVehicleEntry[] = vehicles.map((v) => ({
        vehicleId: v.id,
        vehicleName: v.name ?? 'Sin nombre',
        stability: stabilityByVehicle.get(v.id) ?? {},
        speeding: (labByVehicle.get(v.id) ?? []).map((lab) => ({
            roadType: lab.roadType,
            eventType: lab.eventType,
            durationSeconds: lab.methodA_seconds,
        })),
        speedingLab: labByVehicle.get(v.id) ?? [],
    }));

    logger.info('Reporte lab org-vehicles-incidents generado', {
        organizationId,
        vehicleCount: reportVehicles.length,
        speedGroups: grouped.size,
    });

    return {
        from,
        to,
        vehicles: reportVehicles,
    };
}
