import fs from 'fs';
import path from 'path';
import ExcelJS from 'exceljs';
import { createLogger } from '../../backend/dist/src/utils/logger.js';

/**
 * Genera un reporte combinado de geocercas, rotativo y GPS para validar claves operacionales.
 *
 * Uso:
 *   npx ts-node scripts/analisis/generar-reporte-geocercas-rotativo-gps.ts
 */

const logger = createLogger('GeocercasRotativoGpsReport');

interface RotativoRecord {
    timestamp: Date;
    state: number;
    sessionId: number;
    sourceFile: string;
}

interface RotativoInterval {
    start: Date;
    end: Date;
    durationMs: number;
    state: number;
    sessionId: number;
    sourceFile: string;
}

interface GpsRecord {
    timestamp: Date;
    sessionId: number;
    latitude: number | null;
    longitude: number | null;
    speedKmh: number | null;
    satellites: number | null;
    hdop: number | null;
    sourceFile: string;
}

interface GpsInterval {
    start: Date;
    end: Date;
    durationMs: number;
    gapMs: number;
    sessionId: number;
    startCoordinates?: { latitude: number | null; longitude: number | null };
    endCoordinates?: { latitude: number | null; longitude: number | null };
    sourceFile: string;
}

type MovementStatus = 'moving' | 'stationary' | 'unknown';
type RotativoStatus = 'ON' | 'OFF' | 'SIN_DATOS';
type RotativoConfidence = 'measured' | 'inferred' | 'held' | 'missing';

type ClaveType = 'clave1' | 'clave2' | 'clave3' | 'clave5' | 'sin_clasificar';

interface CombinedRecord {
    timestamp: Date;
    sessionId: number | null;
    rotativoState: number | null;
    rotativoOn: boolean;
    rotativoInterval: RotativoInterval | null;
    rotativoConfidence: RotativoConfidence;
    rotativoStatus: RotativoStatus;
    latitude: number | null;
    longitude: number | null;
    speedKmh: number | null;
    distanceFromPrevKm: number;
    cumulativeDistanceKm: number;
    geofence: string | null;
    movement: MovementStatus;
    recommendedKey: ClaveType;
    durationSec: number;
}

interface SegmentSummary {
    key: ClaveType;
    geofence: string | null;
    rotativoOn: boolean;
    start: Date;
    end: Date;
    durationSec: number;
    distanceKm: number;
    sampleCount: number;
    sessionId: number | null;
}

interface SummaryMetrics {
    key: ClaveType;
    sampleCount: number;
    durationSec: number;
    distanceKm: number;
    rotativoOnSamples: number;
    geofences: Set<string>;
}

interface GeofenceStats {
    name: string;
    sampleCount: number;
    durationSec: number;
    distanceKm: number;
    keys: Record<ClaveType, number>;
}

interface GeofenceDefinition {
    name: string;
    polygon: Array<[number, number]>;
}

interface VehicleReportPayload {
    schemaVersion: string;
    generadoEn: string;
    vehicleId: string;
    vehicleName: string | null;
    rotativoMeasuredRatio: number;
    rotativoMeasuredRatioByKey: CoverageApiRatios;
    rotativoMissingPercentage?: number;  // ✅ FASE 10.5: 0-100
    rotativoMeasuredPercentage?: number;  // ✅ FASE 10.5: 0-100
    rotativoMeasuredPercentageByKey?: {  // ✅ FASE 10.5: 0-100
        '2': number;
        '3': number;
        otros: number;
    };
    totalDistanceKm?: number;  // ✅ FASE 10.5: Suma agregada de todas las sesiones
    offlineDurationMaxMin: number;
    offlineEventsCount: number;
    resumen: Array<{
        clave: ClaveType;
        muestras: number;
        duracionSegundos: number;
        distanciaKm: number;
        rotativoEncendido: number;
        geocercas: string[];
    }>;
    geocercas: GeofenceStats[];
    segmentos: Array<{
        clave: ClaveType;
        geocerca: string | null;
        rotativoOn: boolean;
        inicio: string;
        fin: string;
        duracionSegundos: number;
        distanciaKm: number;
        muestras: number;
        sessionId: number | null;
    }>;
    samples: Array<{
        timestamp: string;
        sessionId: number | null;
        rotativoState: number | null;
        rotativoOn: boolean;
        rotativoInterval?: {
            start: string;
            end: string;
            durationMs: number;
            state: number;
            sessionId: number;
        } | null;
        rotativoConfidence: RotativoConfidence;
        rotativoStatus: RotativoStatus;
        latitude: number | null;
        longitude: number | null;
        speedKmh: number | null;
        distanceFromPrevKm: number;
        cumulativeDistanceKm: number;
        geofence: string | null;
        movement: MovementStatus;
        recommendedKey: ClaveType;
        durationSec: number;
    }>;
    rotativoRaw: Array<{
        timestamp: string;
        state: number;
        sessionId: number;
        sourceFile: string;
    }>;
    rotativoIntervals: Array<{
        start: string;
        end: string;
        durationMs: number;
        state: number;
        sessionId: number;
        sourceFile: string;
    }>;
    gpsRaw: Array<{
        timestamp: string;
        sessionId: number;
        latitude: number | null;
        longitude: number | null;
        speedKmh: number | null;
        satellites: number | null;
        hdop: number | null;
        sourceFile: string;
    }>;
    gpsIntervals: Array<{
        start: string;
        end: string;
        durationMs: number;
        gapMs: number;
        sessionId: number;
        startCoordinates?: { latitude: number | null; longitude: number | null };
        endCoordinates?: { latitude: number | null; longitude: number | null };
        sourceFile: string;
    }>;
    sessions: SessionReport[];
    insights: Insight[];
    artifacts?: {
        excelPath: string;
        htmlPath: string;
        jsonPath: string;
    };
}

type InsightSeverity = 'info' | 'warn' | 'critical';

type InsightContext = Record<string, unknown>;

interface Insight {
    severity: InsightSeverity;
    code: string;
    message: string;
    sessionId?: string;
    context?: InsightContext;
}

interface SessionKeyMetrics {
    samples: number;
    distanceKm: number;
    durationSeconds: number;
    rotativoOnSamples: number;
    rotativoMissingSamples: number;
    averageSpeedKmh: number;
    rotativoMeasuredRatio: number;
}

interface SessionReport {
    sessionId: string;
    startTimestamp: string;
    endTimestamp: string;
    startTimestampLocal?: string;
    endTimestampLocal?: string;
    totalSamples: number;
    totalDistanceKm: number;
    totalDurationSeconds: number;
    keyMetrics: Record<ClaveType, SessionKeyMetrics>;
    sinClasificarRatio: number;
    rotativoMissingSamples: number;
    rotativoMissingRatio: number;
    rotativoMissingPercentage?: number;  // ✅ FASE 10.5: 0-100
    gpsGapCount: number;
    maxGpsGapSeconds: number;
    gpsGapCriticalCount: number;
    rotativoOnGapWarnCount: number;
    rotativoOnGapCriticalCount: number;
    rotativoOnGapMaxSeconds: number;
    rotativoMeasuredRatio: number;
    rotativoMeasuredRatioByKey: Record<ClaveType, number>;
    sessionClave2RotativoPercentage?: number | null;  // ✅ FASE 10.5: 0-100
    sessionClave5RotativoPercentage?: number | null;  // ✅ FASE 10.5: 0-100
    longestRotativoOnMinutes?: number;  // ✅ FASE 10.5: minutos
    clave2ToClave3DistanceRatio: number | null;
    insights: Insight[];
}

type CoverageApiRatios = { '2': number; '3': number; otros: number };
type CoverageTotalsByKey = Record<ClaveType, { measured: number; total: number }>;

interface CoverageSummary {
    overallRatio: number;
    ratiosByKey: Record<ClaveType, number>;
    apiRatios: CoverageApiRatios;
}

interface GapDiagnostics {
    maxGapMinutes: number;
    criticalEvents: number;
}

const RULES = {
    minDistanceForEmergencyCheckKm: 5,
    warnEmergencyDistanceRatio: 0.1,
    criticalEmergencyDistanceRatio: 0.05,
    warnSinClasificarRatio: 0.2,
    criticalSinClasificarRatio: 0.4,
    stationaryDistanceThresholdKm: 0.3,
    warnRotativoMissingRatio: 0.1,
    criticalRotativoMissingRatio: 0.25,
    rotativoClave2WarnRatio: 0.7,
    rotativoClave2CriticalRatio: 0.4,
    rotativoClave5WarnRatio: 0.1,
    gpsGapWarnSeconds: 300,
    gpsGapCriticalSeconds: 900
} as const;

const CMADRID_ROOT = path.join('backend', 'data', 'datosDoback', 'CMadrid');
const OUTPUT_DIR = path.join('temp', 'analisis', 'geocercas-rotativo-gps');

const MOVEMENT_SPEED_THRESHOLD_KMH = 5;
const STATIONARY_DISTANCE_THRESHOLD_KM = 0.01;
const DISTANCE_MOVEMENT_THRESHOLD_KM = 0.05;
const CUMULATIVE_DISTANCE_THRESHOLD_KM = 5;
const MAX_REASONABLE_SPEED_KMH = 200;
const MAX_DISTANCE_BETWEEN_POINTS_KM = 0.3;
const LATITUDE_RANGE = { min: 35, max: 45 };
const LONGITUDE_RANGE = { min: -10, max: 5 };
const ROTATIVO_INTERVAL_BREAK_MS = 5 * 60 * 1000; // 5 minutos sin lecturas corta un intervalo
const ROTATIVO_DEFAULT_SAMPLE_MS = 15 * 1000;
const ROTATIVO_MATCH_WINDOW_MS = 1 * 1000; // sincronización GPS↔rotativo: ±1 segundo
const ROTATIVO_STATE_HOLD_MS_ON = 5 * 60 * 1000; // rotativo ON: mantener estado máximo 5 minutos sin nueva lectura
const ROTATIVO_STATE_HOLD_MS_OFF = 12 * 60 * 60 * 1000; // rotativo OFF: mantener estado hasta 12 horas si no hay cambio explícito
const GPS_INTERVAL_BREAK_MS = 5 * 60 * 1000;
const GPS_DEFAULT_SAMPLE_MS = 1 * 1000;
const MOVEMENT_SMOOTHING_MIN_DURATION_SEC = 30;
const MOVEMENT_SMOOTHING_MIN_SAMPLES = 10;
const COVERAGE_KEYS: ClaveType[] = ['clave1', 'clave2', 'clave3', 'clave5', 'sin_clasificar'];
const GAP_THRESHOLD_MS = RULES.gpsGapWarnSeconds * 1000;
const OFFLINE_EVENT_THRESHOLD_MS = RULES.gpsGapCriticalSeconds * 1000;
const GAP_THRESHOLD_SECONDS = GAP_THRESHOLD_MS / 1000;
const OFFLINE_EVENT_THRESHOLD_SECONDS = OFFLINE_EVENT_THRESHOLD_MS / 1000;
const GEOFENCE_HOLD_DISTANCE_KM = 0.05;
const GEOFENCE_HOLD_SECONDS = 5;

interface SyncedSample {
    timestamp: Date;
    sessionId: number | null;
    latitude: number | null;
    longitude: number | null;
    speedKmh: number | null;
    rotativoState: number | null;
    rotativoMeasured: boolean;
    geofence: string | null;
    key: ClaveType;
    sourceFile: string;
    distanceFromPrevKm: number;
    gapMsFromPrev: number;
}

interface KeySummaryAccumulator {
    samples: number;
    durationSeconds: number;
    distanceKm: number;
    rotativoOnSamples: number;
    rotativoMissingSamples: number;
    rotativoMeasuredSamples: number;
    speedSum: number;
    speedCount: number;
}

interface CoverageAccumulatorRecord {
    measured: number;
    total: number;
}

function createEmptyKeySummaryAccumulator(): Record<ClaveType, KeySummaryAccumulator> {
    return {
        clave1: { samples: 0, durationSeconds: 0, distanceKm: 0, rotativoOnSamples: 0, rotativoMissingSamples: 0, rotativoMeasuredSamples: 0, speedSum: 0, speedCount: 0 },
        clave2: { samples: 0, durationSeconds: 0, distanceKm: 0, rotativoOnSamples: 0, rotativoMissingSamples: 0, rotativoMeasuredSamples: 0, speedSum: 0, speedCount: 0 },
        clave3: { samples: 0, durationSeconds: 0, distanceKm: 0, rotativoOnSamples: 0, rotativoMissingSamples: 0, rotativoMeasuredSamples: 0, speedSum: 0, speedCount: 0 },
        clave5: { samples: 0, durationSeconds: 0, distanceKm: 0, rotativoOnSamples: 0, rotativoMissingSamples: 0, rotativoMeasuredSamples: 0, speedSum: 0, speedCount: 0 },
        sin_clasificar: { samples: 0, durationSeconds: 0, distanceKm: 0, rotativoOnSamples: 0, rotativoMissingSamples: 0, rotativoMeasuredSamples: 0, speedSum: 0, speedCount: 0 }
    };
}

function createEmptyCoverageAccumulatorByClave(): Record<ClaveType, CoverageAccumulatorRecord> {
    return {
        clave1: { measured: 0, total: 0 },
        clave2: { measured: 0, total: 0 },
        clave3: { measured: 0, total: 0 },
        clave5: { measured: 0, total: 0 },
        sin_clasificar: { measured: 0, total: 0 }
    };
}

function createEmptyCoverageAccumulatorByGroup(): Record<'2' | '3' | 'otros', CoverageAccumulatorRecord> {
    return {
        '2': { measured: 0, total: 0 },
        '3': { measured: 0, total: 0 },
        otros: { measured: 0, total: 0 }
    };
}

interface ComputedMetrics {
    summaryByKey: Record<ClaveType, KeySummaryAccumulator>;
    rotativoMeasuredRatio: number;
    rotativoMeasuredRatioByClave: Record<ClaveType, number>;
    rotativoMeasuredRatioByApi: CoverageApiRatios;
    offlineDurationMaxMin: number;
    offlineEventsCount: number;
    gapsOverFiveCount: number;
    maxGapSeconds: number;
    rotativoOnGapWarnCount: number;
    rotativoOnGapCriticalCount: number;
    rotativoOnGapMaxSeconds: number;
    totalSamples: number;
    rotativoMissingSamples: number;
}

function classifyOperationalKey(sample: GpsRecord & { rotativoState: number | null; geofence: string | null }): ClaveType {
    if (sample.geofence) {
        return 'clave1';
    }
    if (sample.rotativoState === 1) {
        if ((sample.speedKmh ?? 0) > MOVEMENT_SPEED_THRESHOLD_KMH) {
            return 'clave2';
        }
        return 'clave3';
    }
    if (sample.rotativoState === 0) {
        return 'clave5';
    }
    return 'sin_clasificar';
}

function synchronizeSamplesForMetrics(combinedRecords: CombinedRecord[]): SyncedSample[] {
    if (combinedRecords.length === 0) {
        return [];
    }

    const sorted = [...combinedRecords].sort(
        (a, b) => a.timestamp.getTime() - b.timestamp.getTime()
    );

    const synced: SyncedSample[] = [];
    let previous: CombinedRecord | null = null;

    for (const record of sorted) {
        let distanceFromPrevKm = record.distanceFromPrevKm;
        if (!previous) {
            distanceFromPrevKm = 0;
        } else if (
            previous.recommendedKey !== record.recommendedKey ||
            previous.geofence !== record.geofence
        ) {
            distanceFromPrevKm = 0;
        }

        const gapMsFromPrev = previous
            ? Math.max(0, record.timestamp.getTime() - previous.timestamp.getTime())
            : 0;

        synced.push({
            timestamp: record.timestamp,
            sessionId: record.sessionId,
            latitude: record.latitude,
            longitude: record.longitude,
            speedKmh: record.speedKmh,
            rotativoState: record.rotativoState,
            rotativoMeasured: record.rotativoConfidence === 'measured',
            geofence: record.geofence,
            key: record.recommendedKey,
            sourceFile: '',
            distanceFromPrevKm,
            gapMsFromPrev
        });

        previous = record;
    }

    return synced;
}

function computeMetricsFromSamples(samples: SyncedSample[]): ComputedMetrics {
    const sorted = [...samples].sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime());
    const summaryByKey = createEmptyKeySummaryAccumulator();
    const coverageByClave = createEmptyCoverageAccumulatorByClave();
    const coverageByGroup = createEmptyCoverageAccumulatorByGroup();

    let measuredSamples = 0;
    let missingSamples = 0;
    let previous: SyncedSample | null = null;
    let maxGapSeconds = 0;
    let offlineEventsCount = 0;
    let gapsOverFiveCount = 0;
    let rotativoOnGapWarnCount = 0;
    let rotativoOnGapCriticalCount = 0;
    let rotativoOnGapMaxSeconds = 0;

    for (const sample of sorted) {
        const key = sample.key;
        const acc = summaryByKey[key];
        acc.samples += 1;

        if (sample.rotativoState === 1) {
            acc.rotativoOnSamples += 1;
        }

        if (sample.rotativoMeasured) {
            acc.rotativoMeasuredSamples += 1;
            measuredSamples += 1;
        } else {
            acc.rotativoMissingSamples += 1;
            missingSamples += 1;
        }

        if (sample.speedKmh !== null) {
            acc.speedSum += sample.speedKmh;
            acc.speedCount += 1;
        }

        coverageByClave[key].total += 1;
        if (sample.rotativoMeasured) {
            coverageByClave[key].measured += 1;
        }

        const coverageGroupKey: '2' | '3' | 'otros' =
            key === 'clave2' ? '2' : key === 'clave3' ? '3' : 'otros';
        coverageByGroup[coverageGroupKey].total += 1;
        if (sample.rotativoMeasured) {
            coverageByGroup[coverageGroupKey].measured += 1;
        }

        if (previous) {
            const deltaMs = sample.timestamp.getTime() - previous.timestamp.getTime();
            if (deltaMs > 0) {
                previous.gapMsFromPrev = deltaMs;
                const deltaSeconds = deltaMs / 1000;

                if (deltaMs > GAP_THRESHOLD_MS) {
                    gapsOverFiveCount += 1;
                    if (deltaMs >= OFFLINE_EVENT_THRESHOLD_MS) {
                        offlineEventsCount += 1;
                    }
                    if (deltaSeconds > maxGapSeconds) {
                        maxGapSeconds = deltaSeconds;
                    }
                    const rotativoOnDuringGap =
                        previous.rotativoState === 1 || sample.rotativoState === 1;
                    if (rotativoOnDuringGap) {
                        if (deltaMs >= OFFLINE_EVENT_THRESHOLD_MS) {
                            rotativoOnGapCriticalCount += 1;
                        } else {
                            rotativoOnGapWarnCount += 1;
                        }
                        if (deltaSeconds > rotativoOnGapMaxSeconds) {
                            rotativoOnGapMaxSeconds = deltaSeconds;
                        }
                    }
                } else if (deltaSeconds > maxGapSeconds) {
                    maxGapSeconds = deltaSeconds;
                }

                const prevAcc = summaryByKey[previous.key];
                prevAcc.durationSeconds += deltaSeconds;

                let distanceKm = sample.distanceFromPrevKm ?? 0;

                if (previous.key !== sample.key) {
                    distanceKm = 0;
                } else if (previous.geofence !== sample.geofence) {
                    distanceKm = 0;
                }
                previous.distanceFromPrevKm = distanceKm;
                prevAcc.distanceKm += distanceKm;
            }
        }

        previous = sample;
    }

    const totalSamples = sorted.length;
    const rotativoMeasuredRatio = totalSamples > 0 ? measuredSamples / totalSamples : 0;

    const rotativoMeasuredRatioByClave: Record<ClaveType, number> = {
        clave1: coverageByClave.clave1.total > 0 ? coverageByClave.clave1.measured / coverageByClave.clave1.total : 0,
        clave2: coverageByClave.clave2.total > 0 ? coverageByClave.clave2.measured / coverageByClave.clave2.total : 0,
        clave3: coverageByClave.clave3.total > 0 ? coverageByClave.clave3.measured / coverageByClave.clave3.total : 0,
        clave5: coverageByClave.clave5.total > 0 ? coverageByClave.clave5.measured / coverageByClave.clave5.total : 0,
        sin_clasificar:
            coverageByClave.sin_clasificar.total > 0
                ? coverageByClave.sin_clasificar.measured / coverageByClave.sin_clasificar.total
                : 0
    };

    const rotativoMeasuredRatioByApi: CoverageApiRatios = {
        '2': coverageByGroup['2'].total > 0 ? coverageByGroup['2'].measured / coverageByGroup['2'].total : 0,
        '3': coverageByGroup['3'].total > 0 ? coverageByGroup['3'].measured / coverageByGroup['3'].total : 0,
        otros: coverageByGroup.otros.total > 0 ? coverageByGroup.otros.measured / coverageByGroup.otros.total : 0
    };

    return {
        summaryByKey,
        rotativoMeasuredRatio,
        rotativoMeasuredRatioByClave,
        rotativoMeasuredRatioByApi,
        offlineDurationMaxMin: maxGapSeconds / 60,
        offlineEventsCount,
        gapsOverFiveCount,
        maxGapSeconds,
        rotativoOnGapWarnCount,
        rotativoOnGapCriticalCount,
        rotativoOnGapMaxSeconds,
        totalSamples,
        rotativoMissingSamples: missingSamples
    };
}


const GEO_FENCES: GeofenceDefinition[] = [
    {
        name: 'Las Rozas',
        polygon: [
            [-3.8854373247357885, 40.51932205133368],
            [-3.884809550811229, 40.51823543735193],
            [-3.880560004250965, 40.51917521255216],
            [-3.8824916163242125, 40.52197243635178]
        ]
    },
    {
        name: 'Alcobendas',
        polygon: [
            [-3.6182157851212655, 40.536219940618956],
            [-3.6187156196533077, 40.535932037075234],
            [-3.6190628730376395, 40.53536422371056],
            [-3.6187156196533077, 40.53474842065209],
            [-3.6174055269571213, 40.53521227257284],
            [-3.6178580090653005, 40.53576009413895],
            [-3.6182157851212655, 40.536219940618956]
        ]
    }
];

function ensureDirectory(directoryPath: string): void {
    if (!fs.existsSync(directoryPath)) {
        fs.mkdirSync(directoryPath, { recursive: true });
    }
}

function ensureOutputDirectory(): void {
    ensureDirectory(OUTPUT_DIR);
}

function readFileWithFallback(filePath: string): string {
    const encodings: BufferEncoding[] = ['utf8', 'latin1'];
    for (const encoding of encodings) {
        try {
            return fs.readFileSync(filePath, { encoding });
        } catch (error) {
            logger.warn('⚠️ Error leyendo archivo con encoding', {
                filePath,
                encoding,
                error: (error as Error).message
            });
        }
    }
    const buffer = fs.readFileSync(filePath);
    return buffer.toString('utf8');
}

function detectDelimiter(line: string): string {
    if (line.includes(',')) {
        return ',';
    }
    if (line.includes(';')) {
        return ';';
    }
    if (line.includes('\t')) {
        return '\t';
    }
    return ',';
}

function parseDateTime(dateStr: string, timeStr: string): Date | null {
    const dateParts = dateStr.trim().split('/');
    const timeParts = timeStr.trim().split(':');
    if (dateParts.length !== 3 || timeParts.length < 2) {
        return null;
    }
    const day = Number.parseInt(dateParts[0], 10);
    const month = Number.parseInt(dateParts[1], 10) - 1;
    const year = Number.parseInt(dateParts[2], 10);
    const hours = Number.parseInt(timeParts[0], 10);
    const minutes = Number.parseInt(timeParts[1], 10);
    const seconds = timeParts.length > 2 ? Number.parseInt(timeParts[2], 10) : 0;
    if ([day, month, year, hours, minutes, seconds].some((value) => Number.isNaN(value))) {
        return null;
    }
    if (hours > 23 || minutes > 59 || seconds > 59) {
        return null;
    }
    return new Date(year, month, day, hours, minutes, seconds);
}

function parseRotativoTimestamp(value: string): Date | null {
    const [datePart, timePart] = value.split('-');
    if (!datePart || !timePart) {
        return null;
    }
    return parseDateTime(datePart, timePart);
}

function parseRotativoFile(filePath: string): { records: RotativoRecord[]; vehicleId: string | null } {
    const content = readFileWithFallback(filePath);
    const lines = content.split(/\r?\n/).map((line) => line.trim()).filter((line) => line.length > 0);
    const records: RotativoRecord[] = [];
    let currentSession = 0;
    let vehicleId: string | null = null;

    for (const line of lines) {
        if (line.startsWith('ROTATIVO;')) {
            const headerParts = line.split(';');
            if (headerParts.length >= 3) {
                const candidate = headerParts[2]?.trim();
                if (candidate) {
                    vehicleId = candidate;
                }
            }
            const sessionMatch = line.match(/Sesión[:=](\d+)/i);
            currentSession = sessionMatch ? Number.parseInt(sessionMatch[1], 10) : 0;
            continue;
        }
        if (line.startsWith('Fecha-Hora') || !line.includes(';')) {
            continue;
        }
        const [timestampRaw, stateRaw] = line.split(';');
        if (!timestampRaw || !stateRaw) {
            continue;
        }
        const timestamp = parseRotativoTimestamp(timestampRaw);
        const state = Number.parseInt(stateRaw, 10);
        if (!timestamp || Number.isNaN(state)) {
            continue;
        }
        records.push({
            timestamp,
            state,
            sessionId: currentSession,
            sourceFile: path.basename(filePath)
        });
    }

    records.sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime());

    return { records, vehicleId };
}

function parseGpsFile(filePath: string): GpsRecord[] {
    const content = readFileWithFallback(filePath);
    const lines = content.split(/\r?\n/);
    const records: GpsRecord[] = [];

    let currentSession = 0;
    let detectedDelimiter: string | null = null;

    for (const rawLine of lines) {
        const line = rawLine.trim();
        if (line.length === 0) {
            continue;
        }
        if (line.startsWith('GPS;')) {
            const sessionMatch = line.match(/Sesión[:=](\d+)/i);
            currentSession = sessionMatch ? Number.parseInt(sessionMatch[1], 10) : 0;
            continue;
        }
        if (line.startsWith('HoraRaspberry') || line.startsWith('Fecha') || line.includes('Sin datos') || line.toLowerCase().includes('sin datos')) {
            continue;
        }
        if (!detectedDelimiter) {
            detectedDelimiter = detectDelimiter(line);
        }
        const parts = line.split(detectedDelimiter);
        if (parts.length < 10) {
            continue;
        }

        const horaRaspberryRaw = parts[0]?.includes('-') ? parts[0].split('-')[1] : parts[0];
        const fechaRaw = parts[1];
        const latitudRaw = parts[3];
        const longitudRaw = parts[4];
        const hdopRaw = parts[6] ?? '';
        const satellitesRaw = parts[8] ?? '';
        const speedRaw = parts[9] ?? '';

        const timestamp = parseDateTime(fechaRaw, horaRaspberryRaw);
        if (!timestamp) {
            continue;
        }

        const latitude = normalizeLatitude(latitudRaw);
        const longitude = normalizeLongitude(longitudRaw);
        const hdop = Number.parseFloat((hdopRaw ?? '').replace(',', '.'));
        const satellites = Number.parseInt((satellitesRaw ?? '').replace(/^0+/, ''), 10);
        const speedKmh = normalizeSpeed(speedRaw);

        records.push({
            timestamp,
            sessionId: currentSession,
            latitude,
            longitude,
            speedKmh,
            satellites: Number.isFinite(satellites) ? satellites : null,
            hdop: Number.isFinite(hdop) ? hdop : null,
            sourceFile: path.basename(filePath)
        });
    }

    records.sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime());

    return records;
}

function parseRotativoData(rotativoDir: string): { records: RotativoRecord[]; vehicleId: string | null } {
    const files = fs.readdirSync(rotativoDir);
    let records: RotativoRecord[] = [];
    let detectedVehicleId: string | null = null;

    for (const file of files) {
        if (!file.toLowerCase().endsWith('.txt')) {
            continue;
        }
        const filePath = path.join(rotativoDir, file);
        const parsed = parseRotativoFile(filePath);
        records = records.concat(parsed.records);
        if (!detectedVehicleId && parsed.vehicleId) {
            detectedVehicleId = parsed.vehicleId;
        }
    }

    records.sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime());
    return { records, vehicleId: detectedVehicleId };
}

function parseGpsData(gpsDir: string): GpsRecord[] {
    const files = fs.readdirSync(gpsDir);
    let records: GpsRecord[] = [];
    for (const file of files) {
        if (!file.toLowerCase().endsWith('.txt')) {
            continue;
        }
        const filePath = path.join(gpsDir, file);
        const parsed = parseGpsFile(filePath);
        records = records.concat(parsed);
    }
    records.sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime());
    return records;
}

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
    const toRad = (deg: number) => (deg * Math.PI) / 180;
    const R = 6371;
    const dLat = toRad(lat2 - lat1);
    const dLon = toRad(lon2 - lon1);
    const a = Math.sin(dLat / 2) ** 2 +
        Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
}

function pointInPolygon(lat: number, lon: number, polygon: Array<[number, number]>): boolean {
    let inside = false;
    for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
        const xi = polygon[i][0];
        const yi = polygon[i][1];
        const xj = polygon[j][0];
        const yj = polygon[j][1];

        const intersect = ((yi > lat) !== (yj > lat)) &&
            (lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi);
        if (intersect) {
            inside = !inside;
        }
    }
    return inside;
}

function findGeofence(latitude: number | null, longitude: number | null): string | null {
    if (latitude === null || longitude === null) {
        return null;
    }
    for (const geofence of GEO_FENCES) {
        if (pointInPolygon(latitude, longitude, geofence.polygon)) {
            return geofence.name;
        }
    }
    return null;
}

function formatDuration(totalSeconds: number): string {
    const seconds = Math.max(0, Math.round(totalSeconds));
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const remainingSeconds = seconds % 60;
    return `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}:${remainingSeconds
        .toString()
        .padStart(2, '0')}`;
}

const LOCAL_TIME_ZONE = 'Europe/Madrid';
const LOCAL_DATE_FORMATTER = new Intl.DateTimeFormat('es-ES', {
    timeZone: LOCAL_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit'
});

function formatDateTimeLocal(date: Date): string {
    const parts = LOCAL_DATE_FORMATTER.formatToParts(date);
    const part = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
    return `${part('day')}/${part('month')}/${part('year')} ${part('hour')}:${part('minute')}:${part('second')}`;
}

/**
 * Formatea fecha en formato ordenable para Excel (YYYY-MM-DD HH:MM:SS)
 * Este formato es ordenable como texto y también reconocible como fecha por Excel
 */
function formatDateTimeSortable(date: Date): string {
    const parts = LOCAL_DATE_FORMATTER.formatToParts(date);
    const part = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
    return `${part('year')}-${part('month')}-${part('day')} ${part('hour')}:${part('minute')}:${part('second')}`;
}

function addSheetFromRows(
    workbook: ExcelJS.Workbook,
    sheetName: string,
    rows: Record<string, string | number | boolean | ''>[]
): void {
    const name = sheetName.substring(0, 31);
    const sheet = workbook.addWorksheet(name);
    if (rows.length === 0) {
        sheet.addRow(['Sin datos']);
        return;
    }
    const keys = Object.keys(rows[0]);
    sheet.addRow(keys);
    sheet.getRow(1).font = { bold: true };
    for (const row of rows) {
        sheet.addRow(
            keys.map((k) => {
                const v = row[k];
                if (v === null || v === undefined) return '';
                return v;
            })
        );
    }
    const lastCol = keys.length;
    if (lastCol > 0) {
        sheet.autoFilter = {
            from: { row: 1, column: 1 },
            to: { row: 1, column: lastCol }
        };
    }
}

function normalizeLatitude(raw: string): number | null {
    const trimmed = raw.trim();
    if (trimmed.length === 0 || trimmed.toLowerCase().includes('sin datos')) {
        return null;
    }
    const candidate = trimmed.replace(',', '.');
    let value = Number.parseFloat(candidate);
    if (Number.isNaN(value)) {
        return null;
    }
    if (value >= 35 && value <= 45) {
        return value;
    }
    if (value >= 3.5 && value <= 4.5) {
        value *= 10;
        if (value >= 35 && value <= 45) {
            return value;
        }
    }
    if (value >= 0.35 && value <= 0.45) {
        value *= 100;
        if (value >= 35 && value <= 45) {
            return value;
        }
    }
    return null;
}

function normalizeLongitude(raw: string): number | null {
    const trimmed = raw.trim();
    if (trimmed.length === 0 || trimmed.toLowerCase().includes('sin datos')) {
        return null;
    }
    const candidate = trimmed.replace(',', '.');
    let value = Number.parseFloat(candidate);
    if (Number.isNaN(value)) {
        return null;
    }
    if (value >= -10 && value <= 5) {
        return value;
    }
    if (value >= -1 && value <= 0.5) {
        value *= 10;
        if (value >= -10 && value <= 5) {
            return value;
        }
    }
    return null;
}

function normalizeSpeed(raw: string): number | null {
    const trimmed = raw.trim();
    if (trimmed.length === 0 || trimmed.toLowerCase().includes('sin datos')) {
        return null;
    }
    const candidate = trimmed.replace(',', '.');
    let value = Number.parseFloat(candidate);
    if (Number.isNaN(value)) {
        return null;
    }
    if (value > 200 && value > 100) {
        value /= 10;
    }
    if (value > MAX_REASONABLE_SPEED_KMH || value < 0) {
        return null;
    }
    return value;
}

function smoothGeofenceAssignments(records: CombinedRecord[]): void {
    let index = 0;
    while (index < records.length) {
        if (records[index].geofence) {
            index += 1;
            continue;
        }

        const segmentStart = index;
        while (index < records.length && !records[index].geofence) {
            index += 1;
        }
        const segmentEnd = index - 1;

        const previousRecord = segmentStart > 0 ? records[segmentStart - 1] : null;
        const nextRecord = index < records.length ? records[index] : null;

        if (
            previousRecord &&
            nextRecord &&
            previousRecord.geofence &&
            nextRecord.geofence &&
            previousRecord.geofence === nextRecord.geofence
        ) {
            const totalGapSeconds =
                (nextRecord.timestamp.getTime() - previousRecord.timestamp.getTime()) /
                1000;
            if (totalGapSeconds <= GEOFENCE_HOLD_SECONDS * 2) {
                let maxDistanceKm = 0;
                for (let cursor = segmentStart; cursor <= segmentEnd; cursor += 1) {
                    maxDistanceKm = Math.max(
                        maxDistanceKm,
                        records[cursor].distanceFromPrevKm
                    );
                }
                if (maxDistanceKm <= GEOFENCE_HOLD_DISTANCE_KM) {
                    for (let cursor = segmentStart; cursor <= segmentEnd; cursor += 1) {
                        records[cursor].geofence = previousRecord.geofence;
                    }
                }
            }
        }
    }
}

function smoothMovementStates(records: CombinedRecord[]): void {
    if (records.length === 0) {
        return;
    }

    let startIndex = 0;
    while (startIndex < records.length) {
        const currentMovement = records[startIndex].movement;
        let endIndex = startIndex;
        let totalDuration = records[startIndex].durationSec;

        while (
            endIndex + 1 < records.length &&
            records[endIndex + 1].movement === currentMovement
        ) {
            endIndex += 1;
            totalDuration += records[endIndex].durationSec;
        }

        const segmentLength = endIndex - startIndex + 1;
        if (
            currentMovement === 'moving' &&
            (totalDuration < MOVEMENT_SMOOTHING_MIN_DURATION_SEC || segmentLength < MOVEMENT_SMOOTHING_MIN_SAMPLES)
        ) {
            for (let i = startIndex; i <= endIndex; i += 1) {
                records[i].movement = 'stationary';
            }
        }

        startIndex = endIndex + 1;
    }
}

function reclassifyKeysAfterSmoothing(records: CombinedRecord[]): void {
    if (records.length === 0) {
        return;
    }

    let previous: CombinedRecord | null = null;

    for (const record of records) {
        record.recommendedKey = determineKey(
            record.geofence,
            record.rotativoState,
            record.rotativoConfidence,
            record.movement
        );

        if (
            previous &&
            (previous.recommendedKey !== record.recommendedKey ||
                previous.geofence !== record.geofence)
        ) {
            record.distanceFromPrevKm = 0;
        }

        if (record.movement === 'stationary') {
            record.distanceFromPrevKm = 0;
        }

        previous = record;
    }
}

function determineMovement(speedKmh: number | null, distanceKm: number): MovementStatus {
    if (speedKmh !== null && speedKmh >= 0 && speedKmh <= MAX_REASONABLE_SPEED_KMH) {
        return speedKmh >= MOVEMENT_SPEED_THRESHOLD_KMH ? 'moving' : 'stationary';
    }
    return 'stationary';
}

function determineKey(
    geofence: string | null,
    rotativoState: number | null,
    rotativoConfidence: RotativoConfidence,
    movement: MovementStatus
): ClaveType {
    if (geofence) {
        return 'clave1';
    }
    if (rotativoState === null || rotativoConfidence === 'missing') {
        return 'sin_clasificar';
    }
    if (typeof rotativoState === 'number' && rotativoState > 0) {
        return movement === 'moving' ? 'clave2' : 'clave3';
    }
    if (rotativoState === 0) {
        return 'clave5';
    }
    return 'sin_clasificar';
}

function buildGeofenceStats(): Map<string, GeofenceStats> {
    return new Map<string, GeofenceStats>();
}

/**
 * Obtiene el tiempo máximo de retención del estado del rotativo según su valor.
 * - ON (state > 0): máximo 5 minutos sin nueva lectura
 * - OFF (state = 0): hasta 12 horas sin cambio explícito
 */
function getRotativoStateHoldMs(state: number): number {
    return state > 0 ? ROTATIVO_STATE_HOLD_MS_ON : ROTATIVO_STATE_HOLD_MS_OFF;
}

function legacyIntegrateData(
    rotativoRecords: RotativoRecord[],
    rotativoIntervals: RotativoInterval[],
    gpsRecords: GpsRecord[]
): CombinedRecord[] {
    const combined: CombinedRecord[] = [];
    if (gpsRecords.length === 0) {
        return combined;
    }

    const sortedRotativoRecords = [...rotativoRecords].sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime());
    const intervalsBySession = new Map<number, RotativoInterval[]>();
    const allIntervalsSorted = [...rotativoIntervals].sort((a, b) => a.start.getTime() - b.start.getTime());

    for (const interval of rotativoIntervals) {
        if (!intervalsBySession.has(interval.sessionId)) {
            intervalsBySession.set(interval.sessionId, []);
        }
        intervalsBySession.get(interval.sessionId)!.push(interval);
    }
    for (const list of intervalsBySession.values()) {
        list.sort((a, b) => a.start.getTime() - b.start.getTime());
    }

    const findRotativoInterval = (sessionId: number | null, timestamp: Date): RotativoInterval | null => {
        const time = timestamp.getTime();

        if (sessionId !== null) {
            const list = intervalsBySession.get(sessionId);
            if (list && list.length > 0) {
                for (const interval of list) {
                    if (time >= interval.start.getTime() && time <= interval.end.getTime()) {
                        return interval;
                    }
                }
            }
        }

        for (const interval of allIntervalsSorted) {
            if (time >= interval.start.getTime() && time <= interval.end.getTime()) {
                return interval;
            }
        }

        return null;
    };

    const findRotativoStateFromRecords = (
        timestamp: Date,
        sessionId: number | null,
        sortedRotativoRecords: RotativoRecord[]
    ): { state: number | null; interval: RotativoInterval | null } => {
        if (sortedRotativoRecords.length === 0) {
            return { state: null, interval: null };
        }

        const time = timestamp.getTime();

        let previousSameSession: RotativoRecord | null = null;
        let previousAnySession: RotativoRecord | null = null;
        let nextSameSession: RotativoRecord | null = null;
        let nextAnySession: RotativoRecord | null = null;

        for (const record of sortedRotativoRecords) {
            const recordTime = record.timestamp.getTime();

            if (recordTime <= time) {
                if (!previousAnySession || recordTime >= previousAnySession.timestamp.getTime()) {
                    previousAnySession = record;
                }
                if (sessionId !== null && record.sessionId === sessionId) {
                    if (!previousSameSession || recordTime >= previousSameSession.timestamp.getTime()) {
                        previousSameSession = record;
                    }
                }
            }

            if (recordTime >= time) {
                if (!nextAnySession || recordTime < nextAnySession.timestamp.getTime()) {
                    nextAnySession = record;
                }
                if (sessionId !== null && record.sessionId === sessionId) {
                    if (!nextSameSession || recordTime < nextSameSession.timestamp.getTime()) {
                        nextSameSession = record;
                    }
                }
            }
        }

        const previousRecord = previousSameSession ?? previousAnySession;
        const nextRecord = nextSameSession ?? nextAnySession;

        const buildIntervalFromStart = (start: RotativoRecord, end: Date): RotativoInterval => ({
            start: start.timestamp,
            end,
            durationMs: Math.max(ROTATIVO_DEFAULT_SAMPLE_MS, end.getTime() - start.timestamp.getTime()),
            state: start.state,
            sessionId: start.sessionId,
            sourceFile: start.sourceFile
        });

        if (previousRecord && nextRecord && previousRecord.state === nextRecord.state) {
            const holdMs = getRotativoStateHoldMs(previousRecord.state);
            const timeFromPrev = time - previousRecord.timestamp.getTime();
            const timeToNext = nextRecord.timestamp.getTime() - time;

            if (timeFromPrev >= 0 && timeFromPrev <= holdMs && timeToNext >= 0 && timeToNext <= holdMs) {
                return {
                    state: previousRecord.state,
                    interval: buildIntervalFromStart(previousRecord, nextRecord.timestamp)
                };
            }
        }

        if (previousRecord) {
            const holdMs = getRotativoStateHoldMs(previousRecord.state);
            const timeFromPrev = time - previousRecord.timestamp.getTime();
            if (timeFromPrev >= 0 && timeFromPrev <= holdMs) {
                const intervalEnd =
                    nextRecord && nextRecord.timestamp.getTime() >= previousRecord.timestamp.getTime()
                        ? nextRecord.timestamp
                        : new Date(previousRecord.timestamp.getTime() + holdMs);
                return {
                    state: previousRecord.state,
                    interval: buildIntervalFromStart(previousRecord, intervalEnd)
                };
            }
        }

        if (nextRecord) {
            const holdMs = getRotativoStateHoldMs(nextRecord.state);
            const timeToNext = nextRecord.timestamp.getTime() - time;
            if (timeToNext >= 0 && timeToNext <= holdMs) {
                const intervalStart = new Date(nextRecord.timestamp.getTime() - holdMs);
                return {
                    state: nextRecord.state,
                    interval: {
                        start: intervalStart,
                        end: nextRecord.timestamp,
                        durationMs: Math.max(ROTATIVO_DEFAULT_SAMPLE_MS, nextRecord.timestamp.getTime() - intervalStart.getTime()),
                        state: nextRecord.state,
                        sessionId: nextRecord.sessionId,
                        sourceFile: nextRecord.sourceFile
                    }
                };
            }
        }

        return { state: null, interval: null };
    };

    const findNearestRotativoStateWithinHold = (
        timestamp: Date
    ): { state: number | null; interval: RotativoInterval | null } => {
        if (sortedRotativoRecords.length === 0) {
            return { state: null, interval: null };
        }
        const target = timestamp.getTime();
        let left = 0;
        let right = sortedRotativoRecords.length - 1;
        while (left <= right) {
            const mid = Math.floor((left + right) / 2);
            const midTime = sortedRotativoRecords[mid].timestamp.getTime();
            if (midTime <= target) {
                left = mid + 1;
            } else {
                right = mid - 1;
            }
        }

        const candidates: RotativoRecord[] = [];
        if (right >= 0) {
            candidates.push(sortedRotativoRecords[right]);
        }
        if (left < sortedRotativoRecords.length) {
            candidates.push(sortedRotativoRecords[left]);
        }

        for (const candidate of candidates) {
            const holdMs = getRotativoStateHoldMs(candidate.state);
            const diff = Math.abs(target - candidate.timestamp.getTime());
            if (diff <= holdMs) {
                const intervalStart =
                    candidate.timestamp.getTime() <= target
                        ? candidate.timestamp
                        : new Date(candidate.timestamp.getTime() - holdMs);
                const intervalEnd =
                    candidate.timestamp.getTime() >= target
                        ? candidate.timestamp
                        : new Date(candidate.timestamp.getTime() + holdMs);
                return {
                    state: candidate.state,
                    interval: {
                        start: intervalStart,
                        end: intervalEnd,
                        durationMs: Math.max(
                            ROTATIVO_DEFAULT_SAMPLE_MS,
                            intervalEnd.getTime() - intervalStart.getTime()
                        ),
                        state: candidate.state,
                        sessionId: candidate.sessionId,
                        sourceFile: candidate.sourceFile
                    }
                };
            }
        }

        return { state: null, interval: null };
    };

    const getNextRotativoRecord = (startIndex: number): RotativoRecord | null => {
        for (let i = startIndex + 1; i < sortedRotativoRecords.length; i += 1) {
            const candidate = sortedRotativoRecords[i];
            if (candidate.timestamp.getTime() > (sortedRotativoRecords[startIndex]?.timestamp.getTime() ?? 0)) {
                return candidate;
            }
        }
        return null;
    };

    let rotativoIndex = 0;
    let currentRotativoState: RotativoRecord | null = sortedRotativoRecords.length > 0 ? sortedRotativoRecords[0] : null;
    let lastLatitude: number | null = null;
    let lastLongitude: number | null = null;
    let lastTimestamp: Date | null = null;
    let cumulativeDistanceKm = 0;
    let lastEffectiveRotativoStateForDistance: number | null = null;
    let lastEffectiveRotativoTimestampForDistance: Date | null = null;

    for (const record of gpsRecords) {
        const previousEffectiveStateForDistance = lastEffectiveRotativoStateForDistance;

        while (
            rotativoIndex + 1 < sortedRotativoRecords.length &&
            sortedRotativoRecords[rotativoIndex + 1].timestamp.getTime() <= record.timestamp.getTime()
        ) {
            rotativoIndex += 1;
            currentRotativoState = sortedRotativoRecords[rotativoIndex];
        }

        const validCoords =
            record.latitude !== null &&
            record.longitude !== null &&
            record.latitude >= LATITUDE_RANGE.min &&
            record.latitude <= LATITUDE_RANGE.max &&
            record.longitude >= LONGITUDE_RANGE.min &&
            record.longitude <= LONGITUDE_RANGE.max;

        const satellitesValid = record.satellites === null || record.satellites >= 4;
        const speedValid = record.speedKmh === null || record.speedKmh <= MAX_REASONABLE_SPEED_KMH;

        if (!validCoords || !satellitesValid || !speedValid) {
            continue;
        }

        let rotativoState: number | null = null;
        let rotativoInterval: RotativoInterval | null = null;
        let rotativoConfidence: RotativoConfidence = 'missing';

        if (currentRotativoState) {
            const timeDiff = Math.abs(currentRotativoState.timestamp.getTime() - record.timestamp.getTime());
            const maxHoldMs = getRotativoStateHoldMs(currentRotativoState.state);
            if (timeDiff <= maxHoldMs) {
                rotativoState = currentRotativoState.state;
                rotativoConfidence = timeDiff <= 1000 ? 'measured' : 'held';
                const intervalFromList = findRotativoInterval(record.sessionId ?? null, record.timestamp);
                if (intervalFromList) {
                    rotativoInterval = intervalFromList;
                }
            }
        }

        if (rotativoState === null) {
            rotativoConfidence = 'missing';
        }

        let effectiveRotativoStateForDistance: number | null = null;
        if (rotativoState !== null) {
            effectiveRotativoStateForDistance = rotativoState;
            lastEffectiveRotativoStateForDistance = rotativoState;
            lastEffectiveRotativoTimestampForDistance = record.timestamp;
        } else if (lastEffectiveRotativoStateForDistance !== null && lastEffectiveRotativoTimestampForDistance) {
            const diffMs = record.timestamp.getTime() - lastEffectiveRotativoTimestampForDistance.getTime();
            const holdMs = getRotativoStateHoldMs(lastEffectiveRotativoStateForDistance);
            if (diffMs <= holdMs) {
                effectiveRotativoStateForDistance = lastEffectiveRotativoStateForDistance;
            } else {
                if (lastEffectiveRotativoStateForDistance > 0) {
                    cumulativeDistanceKm = 0;
                }
                lastEffectiveRotativoStateForDistance = null;
                lastEffectiveRotativoTimestampForDistance = null;
            }
        }

        let distanceKm = 0;
        if (
            lastLatitude !== null &&
            lastLongitude !== null &&
            record.latitude !== null &&
            record.longitude !== null
        ) {
            distanceKm = haversineKm(
                lastLatitude,
                lastLongitude,
                record.latitude,
                record.longitude
            );

            const timeDiffHours = lastTimestamp
                ? (record.timestamp.getTime() - lastTimestamp.getTime()) / 3600000
                : 0;
            const instantaneousSpeed = timeDiffHours > 0 ? distanceKm / timeDiffHours : 0;

            if (distanceKm > MAX_DISTANCE_BETWEEN_POINTS_KM || instantaneousSpeed > MAX_REASONABLE_SPEED_KMH) {
                distanceKm = 0;
            }
        }

        if (rotativoState === null && effectiveRotativoStateForDistance !== null) {
            rotativoState = effectiveRotativoStateForDistance;
            if (rotativoConfidence === 'missing') {
                rotativoConfidence = 'held';
            }
        }

        if (effectiveRotativoStateForDistance !== null && effectiveRotativoStateForDistance > 0) {
            if (previousEffectiveStateForDistance === null || previousEffectiveStateForDistance <= 0) {
                cumulativeDistanceKm = 0;
            } else {
                cumulativeDistanceKm += distanceKm;
            }
        } else if (rotativoState !== null && rotativoState === 0) {
            cumulativeDistanceKm = 0;
        }

        const rotativoOn = typeof rotativoState === 'number' ? rotativoState > 0 : false;
        const rotativoStatus: RotativoStatus =
            rotativoState === null ? 'SIN_DATOS' : rotativoOn ? 'ON' : 'OFF';

        const movement = determineMovement(record.speedKmh, distanceKm);
        if (movement === 'stationary') {
            distanceKm = 0;
        }
        const geofence = findGeofence(record.latitude, record.longitude);
        const key = determineKey(geofence, rotativoState, rotativoConfidence, movement);

        if (combined.length > 0) {
            const previousCombined = combined[combined.length - 1];
            if (
                previousCombined.recommendedKey !== key ||
                previousCombined.geofence !== geofence ||
                previousCombined.movement !== movement
            ) {
                distanceKm = 0;
            }
        }

        let durationSec = 0;
        if (lastTimestamp) {
            durationSec = Math.max(
                0,
                (record.timestamp.getTime() - lastTimestamp.getTime()) / 1000
            );
        }

        combined.push({
            timestamp: record.timestamp,
            sessionId: record.sessionId > 0 ? record.sessionId : null,
            rotativoState,
            rotativoOn,
            rotativoInterval: rotativoInterval,
            rotativoConfidence,
            rotativoStatus,
            latitude: record.latitude,
            longitude: record.longitude,
            speedKmh: record.speedKmh,
            distanceFromPrevKm: distanceKm,
            cumulativeDistanceKm,
            geofence,
            movement,
            recommendedKey: key,
            durationSec
        });

        lastLatitude = record.latitude;
        lastLongitude = record.longitude;
        lastTimestamp = record.timestamp;
    }

    smoothGeofenceAssignments(combined);
    smoothMovementStates(combined);
    reclassifyKeysAfterSmoothing(combined);

    return combined;
}

function integrateData(
    rotativoRecords: RotativoRecord[],
    rotativoIntervals: RotativoInterval[],
    gpsRecords: GpsRecord[]
): CombinedRecord[] {
    const combined: CombinedRecord[] = [];
    if (gpsRecords.length === 0) {
        return combined;
    }

    const sortedRotativoRecords = [...rotativoRecords].sort(
        (a, b) => a.timestamp.getTime() - b.timestamp.getTime()
    );
    const intervalsBySession = new Map<number, RotativoInterval[]>();
    for (const interval of rotativoIntervals) {
        if (!intervalsBySession.has(interval.sessionId)) {
            intervalsBySession.set(interval.sessionId, []);
        }
        intervalsBySession.get(interval.sessionId)!.push(interval);
    }
    for (const list of intervalsBySession.values()) {
        list.sort((a, b) => a.start.getTime() - b.start.getTime());
    }

    const findRotativoInterval = (sessionId: number | null, timestamp: Date): RotativoInterval | null => {
        if (sessionId === null) {
            return null;
        }
        const list = intervalsBySession.get(sessionId);
        if (!list) {
            return null;
        }
        const time = timestamp.getTime();
        for (const interval of list) {
            if (time >= interval.start.getTime() && time <= interval.end.getTime()) {
                return interval;
            }
        }
        return null;
    };

    /**
     * Busca el registro de rotativo más cercano dentro de la ventana de hold correspondiente.
     * Retorna el registro más cercano y la diferencia temporal en ms.
     */
    const findNearestRotativoWithinHold = (
        timestamp: Date,
        sessionId: number | null
    ): { record: RotativoRecord; diffMs: number; confidence: RotativoConfidence } | null => {
        if (sortedRotativoRecords.length === 0) {
            return null;
        }

        const target = timestamp.getTime();
        let best: RotativoRecord | null = null;
        let bestDiff = Number.POSITIVE_INFINITY;
        let bestConfidence: RotativoConfidence = 'missing';

        // Buscar en ambos sentidos (anterior y posterior)
        for (const rotRecord of sortedRotativoRecords) {
            const diff = Math.abs(rotRecord.timestamp.getTime() - target);
            const holdMs = getRotativoStateHoldMs(rotRecord.state);

            // Si está dentro de la ventana de hold
            if (diff <= holdMs) {
                const preferSameSession = sessionId !== null && rotRecord.sessionId === sessionId;
                const isExactMatch = diff <= ROTATIVO_MATCH_WINDOW_MS;

                if (
                    best === null ||
                    diff < bestDiff ||
                    (diff === bestDiff && preferSameSession)
                ) {
                    best = rotRecord;
                    bestDiff = diff;
                    bestConfidence = isExactMatch ? 'measured' : 'held';
                }
            }
        }

        if (best === null) {
            return null;
        }

        return {
            record: best,
            diffMs: bestDiff,
            confidence: bestConfidence
        };
    };

    let lastLatitude: number | null = null;
    let lastLongitude: number | null = null;
    let lastTimestamp: Date | null = null;
    let lastSessionId: number | null = null;
    let cumulativeDistanceKm = 0;
    let lastEffectiveRotativoState: number | null = null;
    let lastEffectiveRotativoTimestamp: Date | null = null;

    for (const record of gpsRecords) {
        const validCoords =
            record.latitude !== null &&
            record.longitude !== null &&
            record.latitude >= LATITUDE_RANGE.min &&
            record.latitude <= LATITUDE_RANGE.max &&
            record.longitude >= LONGITUDE_RANGE.min &&
            record.longitude <= LONGITUDE_RANGE.max;

        if (!validCoords) {
            continue;
        }

        const currentSessionId = record.sessionId > 0 ? record.sessionId : null;
        const sessionChanged = lastSessionId !== null && currentSessionId !== lastSessionId;

        if (sessionChanged) {
            lastLatitude = null;
            lastLongitude = null;
            lastTimestamp = null;
            cumulativeDistanceKm = 0;
            lastEffectiveRotativoState = null;
            lastEffectiveRotativoTimestamp = null;
        }

        let distanceKm = 0;
        if (
            lastLatitude !== null &&
            lastLongitude !== null &&
            record.latitude !== null &&
            record.longitude !== null
        ) {
            distanceKm = haversineKm(
                lastLatitude,
                lastLongitude,
                record.latitude,
                record.longitude
            );

            const timeDiffHours = lastTimestamp
                ? (record.timestamp.getTime() - lastTimestamp.getTime()) / 3600000
                : 0;
            const instantaneousSpeed = timeDiffHours > 0 ? distanceKm / timeDiffHours : 0;

            if (distanceKm > MAX_DISTANCE_BETWEEN_POINTS_KM || instantaneousSpeed > MAX_REASONABLE_SPEED_KMH) {
                distanceKm = 0;
            }
        }

        let rotativoState: number | null = null;
        let rotativoConfidence: RotativoConfidence = 'missing';
        let rotativoInterval: RotativoInterval | null = null;

        // Primero intentar encontrar un registro cercano dentro de la ventana de hold
        const nearestMatch = findNearestRotativoWithinHold(record.timestamp, currentSessionId);
        if (nearestMatch) {
            rotativoState = nearestMatch.record.state;
            rotativoConfidence = nearestMatch.confidence;
            rotativoInterval = findRotativoInterval(nearestMatch.record.sessionId, nearestMatch.record.timestamp);
            lastEffectiveRotativoState = rotativoState;
            lastEffectiveRotativoTimestamp = record.timestamp;
        } else if (lastEffectiveRotativoState !== null && lastEffectiveRotativoTimestamp !== null) {
            // Si no hay match directo, intentar mantener el estado anterior dentro de su ventana de hold
            const timeSinceLastState = record.timestamp.getTime() - lastEffectiveRotativoTimestamp.getTime();
            const holdMs = getRotativoStateHoldMs(lastEffectiveRotativoState);
            if (timeSinceLastState <= holdMs) {
                rotativoState = lastEffectiveRotativoState;
                rotativoConfidence = 'held';
                // Intentar encontrar el intervalo asociado al último estado efectivo
                if (lastEffectiveRotativoTimestamp) {
                    rotativoInterval = findRotativoInterval(currentSessionId, lastEffectiveRotativoTimestamp);
                }
            } else {
                // La ventana de hold expiró, resetear
                lastEffectiveRotativoState = null;
                lastEffectiveRotativoTimestamp = null;
            }
        }

        const rotativoOn = typeof rotativoState === 'number' && rotativoState > 0;
        const rotativoStatus: RotativoStatus =
            rotativoState === null ? 'SIN_DATOS' : rotativoOn ? 'ON' : 'OFF';

        if (rotativoOn) {
            cumulativeDistanceKm += distanceKm;
        } else {
            cumulativeDistanceKm = 0;
        }

        const movement = determineMovement(record.speedKmh, distanceKm);
        const geofence = findGeofence(record.latitude, record.longitude);
        const key = determineKey(geofence, rotativoState, rotativoConfidence, movement);

        let durationSec = 0;
        if (lastTimestamp) {
            durationSec = Math.max(
                0,
                (record.timestamp.getTime() - lastTimestamp.getTime()) / 1000
            );
        }

        combined.push({
            timestamp: record.timestamp,
            sessionId: record.sessionId > 0 ? record.sessionId : null,
            rotativoState,
            rotativoOn,
            rotativoInterval,
            rotativoConfidence,
            rotativoStatus,
            latitude: record.latitude,
            longitude: record.longitude,
            speedKmh: record.speedKmh,
            distanceFromPrevKm: distanceKm,
            cumulativeDistanceKm,
            geofence,
            movement,
            recommendedKey: key,
            durationSec
        });

        lastLatitude = record.latitude;
        lastLongitude = record.longitude;
        lastTimestamp = record.timestamp;
        lastSessionId = currentSessionId;
    }

    smoothGeofenceAssignments(combined);
    smoothMovementStates(combined);
    reclassifyKeysAfterSmoothing(combined);

    return combined;
}
function buildGeofenceStatsAndSegments(records: CombinedRecord[]): {
    geofenceArray: GeofenceStats[];
    segments: SegmentSummary[];
    geofenceSetsByKey: Record<ClaveType, Set<string>>;
} {
    const geofenceStats = buildGeofenceStats();
    const segments: SegmentSummary[] = [];
    const geofenceSets: Record<ClaveType, Set<string>> = {
        clave1: new Set<string>(),
        clave2: new Set<string>(),
        clave3: new Set<string>(),
        clave5: new Set<string>(),
        sin_clasificar: new Set<string>()
    };

    let currentSegment: SegmentSummary | null = null;

    let previousRecord: CombinedRecord | null = null;

    records.forEach((record, index) => {
        const durationSec = record.durationSec;
        const sameGeofenceAsPrevious =
            previousRecord !== null && previousRecord.geofence === record.geofence;
        const geofenceDistanceContribution = sameGeofenceAsPrevious
            ? record.distanceFromPrevKm
            : 0;
        const segmentDistanceContribution =
            sameGeofenceAsPrevious || record.geofence === null
                ? record.distanceFromPrevKm
                : 0;

        if (record.geofence) {
            geofenceSets[record.recommendedKey].add(record.geofence);
            if (!geofenceStats.has(record.geofence)) {
                geofenceStats.set(record.geofence, {
                    name: record.geofence,
                    sampleCount: 0,
                    durationSec: 0,
                    distanceKm: 0,
                    keys: {
                        clave1: 0,
                        clave2: 0,
                        clave3: 0,
                        clave5: 0,
                        sin_clasificar: 0
                    }
                });
            }
            const stats = geofenceStats.get(record.geofence);
            if (stats) {
                stats.sampleCount += 1;
                stats.durationSec += durationSec;
                stats.distanceKm += geofenceDistanceContribution;
                stats.keys[record.recommendedKey] += 1;
            }
        }

        const recordSessionId = record.sessionId ?? null;

        if (
            currentSegment === null ||
            currentSegment.key !== record.recommendedKey ||
            currentSegment.geofence !== record.geofence ||
            currentSegment.rotativoOn !== record.rotativoOn ||
            currentSegment.sessionId !== recordSessionId
        ) {
            if (currentSegment) {
                segments.push(currentSegment);
            }
            currentSegment = {
                key: record.recommendedKey,
                geofence: record.geofence,
                rotativoOn: record.rotativoOn,
                start: record.timestamp,
                end: record.timestamp,
                durationSec,
                distanceKm: 0,
                sampleCount: 1,
                sessionId: recordSessionId
            };
        } else {
            currentSegment.end = record.timestamp;
            currentSegment.durationSec += durationSec;
            currentSegment.distanceKm += segmentDistanceContribution;
            currentSegment.sampleCount += 1;
        }

        if (index === records.length - 1 && currentSegment) {
            segments.push(currentSegment);
        }

        previousRecord = record;
    });

    return {
        geofenceArray: Array.from(geofenceStats.values()),
        segments,
        geofenceSetsByKey: geofenceSets
    };
}

async function exportExcel(
    outputPath: string,
    records: CombinedRecord[],
    summary: SummaryMetrics[],
    geofences: GeofenceStats[],
    segments: SegmentSummary[]
): Promise<string> {
    const workbook = new ExcelJS.Workbook();

    const summaryRows = summary.map((entry) => ({
        clave: entry.key,
        muestras: entry.sampleCount,
        rotativoEncendido: entry.rotativoOnSamples,
        duracionSegundos: Math.round(entry.durationSec),
        duracionFormateada: formatDuration(entry.durationSec),
        distanciaKm: Number(entry.distanceKm.toFixed(3)),
        geocercas: Array.from(entry.geofences).join(', ') || '-'
    }));
    addSheetFromRows(workbook, 'Resumen', summaryRows);

    const detailRows = records.map((record) => ({
        timestamp: formatDateTimeSortable(record.timestamp),
        sessionId: record.sessionId !== null ? record.sessionId : '',
        rotativoState: record.rotativoState ?? '',
        rotativoOn: record.rotativoOn ? 'Sí' : 'No',
        rotativoStatus: record.rotativoStatus,
        rotativoConfidence: record.rotativoConfidence,
        rotativoIntervalInicio: record.rotativoInterval ? formatDateTimeSortable(record.rotativoInterval.start) : '',
        rotativoIntervalFin: record.rotativoInterval ? formatDateTimeSortable(record.rotativoInterval.end) : '',
        rotativoIntervalDuracionSegundos: record.rotativoInterval
            ? Math.round(record.rotativoInterval.durationMs / 1000)
            : '',
        latitude: record.latitude !== null ? Number(record.latitude.toFixed(7)) : '',
        longitude: record.longitude !== null ? Number(record.longitude.toFixed(7)) : '',
        speedKmh: record.speedKmh !== null ? Number(record.speedKmh.toFixed(2)) : '',
        distanceDesdeAnteriorKm: Number(record.distanceFromPrevKm.toFixed(4)),
        distanciaAcumuladaKm: Number(record.cumulativeDistanceKm.toFixed(3)),
        geocerca: record.geofence ?? '',
        movimiento: record.movement,
        claveRecomendada: record.recommendedKey,
        duracionSegundos: Math.round(record.durationSec)
    }));
    addSheetFromRows(workbook, 'Detalle', detailRows);

    const geofenceRows = geofences.map((geofence) => ({
        geocerca: geofence.name,
        muestras: geofence.sampleCount,
        duracionSegundos: Math.round(geofence.durationSec),
        duracionFormateada: formatDuration(geofence.durationSec),
        distanciaKm: Number(geofence.distanceKm.toFixed(3)),
        claves: Object.entries(geofence.keys)
            .filter(([, count]) => count > 0)
            .map(([key, count]) => `${key}: ${count}`)
            .join(', ')
    }));
    addSheetFromRows(workbook, 'Geocercas', geofenceRows);

    const segmentRows = segments.map((segment) => ({
        clave: segment.key,
        geocerca: segment.geofence ?? '',
        sesion: segment.sessionId !== null ? segment.sessionId : '',
        rotativoOn: segment.rotativoOn ? 'Sí' : 'No',
        inicio: formatDateTimeSortable(segment.start),
        fin: formatDateTimeSortable(segment.end),
        duracionSegundos: Math.round(segment.durationSec),
        duracionFormateada: formatDuration(segment.durationSec),
        distanciaKm: Number(segment.distanceKm.toFixed(3)),
        muestras: segment.sampleCount
    }));
    addSheetFromRows(workbook, 'Segmentos', segmentRows);

    ensureDirectory(path.dirname(outputPath));
    await workbook.xlsx.writeFile(outputPath);
    return outputPath;
}

function exportJson(
    outputPath: string,
    summary: SummaryMetrics[],
    geofences: GeofenceStats[],
    segments: SegmentSummary[],
    combined: CombinedRecord[],
    rotativoRaw: RotativoRecord[],
    rotativoIntervals: RotativoInterval[],
    gpsRaw: GpsRecord[],
    gpsIntervals: GpsInterval[],
    vehicleId: string | null,
    vehicleName: string | null,
    sessions: SessionReport[],
    insights: Insight[],
    coverage: CoverageSummary,
    gap: GapDiagnostics
): VehicleReportPayload {
    ensureDirectory(path.dirname(outputPath));
    
    // ✅ FASE 10.5: Calcular totalDistanceKm (suma de todas las sesiones)
    const totalDistanceKm = sessions.reduce(
        (sum, session) => sum + (session.totalDistanceKm ?? 0),
        0
    );
    
    // ✅ FASE 10.5: Calcular porcentajes de rotativo (0-100)
    const rotativoMissingPercentage = (1 - coverage.overallRatio) * 100;
    const rotativoMeasuredPercentage = coverage.overallRatio * 100;
    const rotativoMeasuredPercentageByKey = {
        '2': coverage.apiRatios['2'] * 100,
        '3': coverage.apiRatios['3'] * 100,
        otros: coverage.apiRatios.otros * 100
    };
    
    const payload: VehicleReportPayload = {
        schemaVersion: '3.0.0',
        generadoEn: formatDateTimeLocal(new Date()),
        vehicleId: vehicleId ?? 'desconocido',
        vehicleName: vehicleName ?? vehicleId ?? 'desconocido',
        rotativoMeasuredRatio: coverage.overallRatio,
        rotativoMeasuredRatioByKey: coverage.apiRatios,
        rotativoMissingPercentage: Number(rotativoMissingPercentage.toFixed(2)),  // ✅ FASE 10.5
        rotativoMeasuredPercentage: Number(rotativoMeasuredPercentage.toFixed(2)),  // ✅ FASE 10.5
        rotativoMeasuredPercentageByKey: {  // ✅ FASE 10.5
            '2': Number(rotativoMeasuredPercentageByKey['2'].toFixed(2)),
            '3': Number(rotativoMeasuredPercentageByKey['3'].toFixed(2)),
            otros: Number(rotativoMeasuredPercentageByKey.otros.toFixed(2))
        },
        totalDistanceKm: Number(totalDistanceKm.toFixed(3)),  // ✅ FASE 10.5
        offlineDurationMaxMin: gap.maxGapMinutes,
        offlineEventsCount: gap.criticalEvents,
        resumen: summary.map((entry) => ({
            clave: entry.key,
            muestras: entry.sampleCount,
            duracionSegundos: entry.durationSec,
            distanciaKm: entry.distanceKm,
            rotativoEncendido: entry.rotativoOnSamples,
            geocercas: Array.from(entry.geofences)
        })),
        geocercas: geofences,
        segmentos: segments.map((segment) => ({
            clave: segment.key,
            geocerca: segment.geofence,
            rotativoOn: segment.rotativoOn,
            inicio: formatDateTimeLocal(segment.start),
            fin: formatDateTimeLocal(segment.end),
            duracionSegundos: segment.durationSec,
            distanciaKm: segment.distanceKm,
            muestras: segment.sampleCount,
            sessionId: segment.sessionId
        })),
        samples: combined.map((sample) => ({
            timestamp: formatDateTimeLocal(sample.timestamp),
            sessionId: sample.sessionId,
            rotativoState: sample.rotativoState,
            rotativoOn: sample.rotativoOn,
            rotativoInterval: sample.rotativoInterval
                ? {
                    start: formatDateTimeLocal(sample.rotativoInterval.start),
                    end: formatDateTimeLocal(sample.rotativoInterval.end),
                    durationMs: sample.rotativoInterval.durationMs,
                    state: sample.rotativoInterval.state,
                    sessionId: sample.rotativoInterval.sessionId
                }
                : null,
            rotativoConfidence: sample.rotativoConfidence,
            rotativoStatus: sample.rotativoStatus,
            latitude: sample.latitude,
            longitude: sample.longitude,
            speedKmh: sample.speedKmh,
            distanceFromPrevKm: sample.distanceFromPrevKm,
            cumulativeDistanceKm: sample.cumulativeDistanceKm,
            geofence: sample.geofence,
            movement: sample.movement,
            recommendedKey: sample.recommendedKey,
            durationSec: sample.durationSec
        })),
        rotativoRaw: rotativoRaw.map((record) => ({
            timestamp: formatDateTimeLocal(record.timestamp),
            state: record.state,
            sessionId: record.sessionId,
            sourceFile: record.sourceFile
        })),
        rotativoIntervals: rotativoIntervals.map((interval) => ({
            start: formatDateTimeLocal(interval.start),
            end: formatDateTimeLocal(interval.end),
            durationMs: interval.durationMs,
            state: interval.state,
            sessionId: interval.sessionId,
            sourceFile: interval.sourceFile
        })),
        gpsRaw: gpsRaw.map((record) => ({
            timestamp: formatDateTimeLocal(record.timestamp),
            sessionId: record.sessionId,
            latitude: record.latitude,
            longitude: record.longitude,
            speedKmh: record.speedKmh,
            satellites: record.satellites,
            hdop: record.hdop,
            sourceFile: record.sourceFile
        })),
        gpsIntervals: gpsIntervals.map((interval) => ({
            start: formatDateTimeLocal(interval.start),
            end: formatDateTimeLocal(interval.end),
            durationMs: interval.durationMs,
            gapMs: interval.gapMs,
            sessionId: interval.sessionId,
            startCoordinates: interval.startCoordinates,
            endCoordinates: interval.endCoordinates,
            sourceFile: interval.sourceFile
        })),
        sessions: sessions.map((session) => ({
            ...session,
            startTimestampLocal: formatDateTimeLocal(new Date(session.startTimestamp)),
            endTimestampLocal: formatDateTimeLocal(new Date(session.endTimestamp))
        })),
        insights,
        artifacts: undefined
    };
    fs.writeFileSync(outputPath, JSON.stringify(payload, null, 2), 'utf8');
    return payload;
}

function createEmptySessionKeyMetrics(): SessionKeyMetrics {
    return {
        samples: 0,
        distanceKm: 0,
        durationSeconds: 0,
        rotativoOnSamples: 0,
        rotativoMissingSamples: 0,
        averageSpeedKmh: 0,
        rotativoMeasuredRatio: 0
    };
}

function createEmptyCoverageTotals(): CoverageTotalsByKey {
    return {
        clave1: { measured: 0, total: 0 },
        clave2: { measured: 0, total: 0 },
        clave3: { measured: 0, total: 0 },
        clave5: { measured: 0, total: 0 },
        sin_clasificar: { measured: 0, total: 0 }
    };
}

function calculateApiCoverageRatiosFromTotals(totals: CoverageTotalsByKey): CoverageApiRatios {
    const ratioFor = (clave: ClaveType) =>
        totals[clave].total > 0 ? totals[clave].measured / totals[clave].total : 0;
    const othersMeasured =
        totals.clave1.measured + totals.clave5.measured + totals.sin_clasificar.measured;
    const othersTotal =
        totals.clave1.total + totals.clave5.total + totals.sin_clasificar.total;
    const othersRatio = othersTotal > 0 ? othersMeasured / othersTotal : 0;
    return {
        '2': ratioFor('clave2'),
        '3': ratioFor('clave3'),
        otros: othersRatio
    };
}

function calculateCoverageSummaryFromSessions(sessionReports: SessionReport[]): CoverageSummary {
    const totals = createEmptyCoverageTotals();
    let overallMeasured = 0;
    let overallTotal = 0;

    for (const session of sessionReports) {
        for (const clave of COVERAGE_KEYS) {
            const samples = session.keyMetrics[clave].samples;
            const measuredRatio = session.rotativoMeasuredRatioByKey[clave];
            const measured = measuredRatio * samples;
            totals[clave].measured += measured;
            totals[clave].total += samples;
            overallMeasured += measured;
            overallTotal += samples;
        }
    }

    const ratiosByKey: Record<ClaveType, number> = {
        clave1: totals.clave1.total > 0 ? totals.clave1.measured / totals.clave1.total : 0,
        clave2: totals.clave2.total > 0 ? totals.clave2.measured / totals.clave2.total : 0,
        clave3: totals.clave3.total > 0 ? totals.clave3.measured / totals.clave3.total : 0,
        clave5: totals.clave5.total > 0 ? totals.clave5.measured / totals.clave5.total : 0,
        sin_clasificar:
            totals.sin_clasificar.total > 0
                ? totals.sin_clasificar.measured / totals.sin_clasificar.total
                : 0
    };

    const apiRatios = calculateApiCoverageRatiosFromTotals(totals);
    return {
        overallRatio: overallTotal > 0 ? overallMeasured / overallTotal : 0,
        ratiosByKey,
        apiRatios
    };
}

function calculateApiCoverageRatiosForSession(report: SessionReport): CoverageApiRatios {
    const totals = createEmptyCoverageTotals();
    for (const clave of COVERAGE_KEYS) {
        const samples = report.keyMetrics[clave].samples;
        totals[clave].total = samples;
        totals[clave].measured = report.rotativoMeasuredRatioByKey[clave] * samples;
    }
    return calculateApiCoverageRatiosFromTotals(totals);
}

function calculateGapDiagnosticsFromSessions(sessionReports: SessionReport[]): GapDiagnostics {
    let maxGapSeconds = 0;
    let criticalEvents = 0;

    for (const session of sessionReports) {
        if (session.maxGpsGapSeconds > maxGapSeconds) {
            maxGapSeconds = session.maxGpsGapSeconds;
        }
        criticalEvents += session.gpsGapCriticalCount;
    }

    return {
        maxGapMinutes: maxGapSeconds / 60,
        criticalEvents
    };
}

function getCoverageSeverity(ratio: number): InsightSeverity | null {
    if (ratio < 0.6) {
        return 'critical';
    }
    if (ratio < 0.8) {
        return 'warn';
    }
    return null;
}

function getCoverageMessage(severity: InsightSeverity): string {
    if (severity === 'critical') {
        return 'Cobertura real de rotativo <60%. Revisar sensor o línea CAN.';
    }
    if (severity === 'warn') {
        return 'Cobertura real de rotativo por debajo del 80%. Revisar sensor o línea CAN.';
    }
    return 'Cobertura real de rotativo dentro de parámetros.';
}

function buildSessionReports(
    samples: SyncedSample[],
    rotativoCoverage: Map<string, { records: number; intervals: number }>,
    rotativoIntervals?: RotativoInterval[]  // ✅ FASE 10.5: Para calcular longestRotativoOnMinutes
): SessionReport[] {
    const buckets = new Map<string, SyncedSample[]>();

    for (const sample of samples) {
        const key = sample.sessionId !== null ? sample.sessionId.toString() : 'unknown';
        if (!buckets.has(key)) {
            buckets.set(key, []);
        }
        buckets.get(key)!.push(sample);
    }

    const reports: SessionReport[] = [];

    for (const [sessionId, sessionSamples] of buckets.entries()) {
        if (sessionSamples.length === 0) {
            continue;
        }

        sessionSamples.sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime());

        const metrics = computeMetricsFromSamples(sessionSamples);
        const keyMetrics: Record<ClaveType, SessionKeyMetrics> = {
            clave1: createEmptySessionKeyMetrics(),
            clave2: createEmptySessionKeyMetrics(),
            clave3: createEmptySessionKeyMetrics(),
            clave5: createEmptySessionKeyMetrics(),
            sin_clasificar: createEmptySessionKeyMetrics()
        };

        let totalDistanceKm = 0;
        let totalDurationSeconds = 0;

        (Object.keys(keyMetrics) as ClaveType[]).forEach((clave) => {
            const summary = metrics.summaryByKey[clave];
            const dest = keyMetrics[clave];
            dest.samples = summary.samples;
            dest.distanceKm = summary.distanceKm;
            dest.durationSeconds = summary.durationSeconds;
            dest.rotativoOnSamples = summary.rotativoOnSamples;
            dest.rotativoMissingSamples = summary.rotativoMissingSamples;
            dest.averageSpeedKmh = summary.speedCount > 0 ? summary.speedSum / summary.speedCount : 0;
            dest.rotativoMeasuredRatio =
                summary.samples > 0 ? summary.rotativoMeasuredSamples / summary.samples : 0;
            totalDistanceKm += summary.distanceKm;
            totalDurationSeconds += summary.durationSeconds;
        });

        const totalSamples = metrics.totalSamples;
        const sinClasificarSamples = metrics.summaryByKey.sin_clasificar.samples;
        const sinClasificarRatio =
            totalSamples > 0 ? sinClasificarSamples / totalSamples : 0;
        const rotativoMissingRatio =
            totalSamples > 0 ? metrics.rotativoMissingSamples / totalSamples : 0;

        // ✅ FASE 10.5: Calcular porcentajes de rotativo por clave
        const sessionClave2RotativoPercentage = keyMetrics.clave2.samples > 0
            ? (keyMetrics.clave2.rotativoOnSamples / keyMetrics.clave2.samples) * 100
            : null;
        const sessionClave5RotativoPercentage = keyMetrics.clave5.samples > 0
            ? (keyMetrics.clave5.rotativoOnSamples / keyMetrics.clave5.samples) * 100
            : null;

        // ✅ FASE 10.5: Calcular porcentaje de rotativo faltante
        const rotativoMissingPercentage = rotativoMissingRatio * 100;

        // ✅ FASE 10.5: Calcular tiempo máximo de rotativo ON para esta sesión
        let longestRotativoOnMinutes = 0;
        if (rotativoIntervals && rotativoIntervals.length > 0) {
            const sessionIdNum = sessionId !== 'unknown' ? parseInt(sessionId, 10) : 0;
            const sessionRotativoIntervals = rotativoIntervals.filter(
                interval => interval.sessionId === sessionIdNum && interval.state > 0
            );
            if (sessionRotativoIntervals.length > 0) {
                const maxDurationMs = Math.max(...sessionRotativoIntervals.map(i => i.durationMs));
                longestRotativoOnMinutes = Number((maxDurationMs / 60000).toFixed(2));
            }
        }

        const clave2DistanceKm = metrics.summaryByKey.clave2.distanceKm;
        const clave3DistanceKm = metrics.summaryByKey.clave3.distanceKm;
        const clave2ToClave3DistanceRatio =
            clave3DistanceKm > 0
                ? clave2DistanceKm / clave3DistanceKm
                : clave2DistanceKm > 0
                    ? Infinity
                    : null;

        const report: SessionReport = {
            sessionId,
            startTimestamp: sessionSamples[0].timestamp.toISOString(),
            endTimestamp: sessionSamples[sessionSamples.length - 1].timestamp.toISOString(),
            totalSamples,
            totalDistanceKm,
            totalDurationSeconds,
            keyMetrics,
            sinClasificarRatio,
            rotativoMissingSamples: metrics.rotativoMissingSamples,
            rotativoMissingRatio,
            rotativoMissingPercentage,  // ✅ FASE 10.5
            gpsGapCount: metrics.gapsOverFiveCount,
            gpsGapCriticalCount: metrics.offlineEventsCount,
            maxGpsGapSeconds: metrics.maxGapSeconds,
            rotativoOnGapWarnCount: metrics.rotativoOnGapWarnCount,
            rotativoOnGapCriticalCount: metrics.rotativoOnGapCriticalCount,
            rotativoOnGapMaxSeconds: metrics.rotativoOnGapMaxSeconds,
            rotativoMeasuredRatio: metrics.rotativoMeasuredRatio,
            rotativoMeasuredRatioByKey: metrics.rotativoMeasuredRatioByClave,
            sessionClave2RotativoPercentage,  // ✅ FASE 10.5
            sessionClave5RotativoPercentage,  // ✅ FASE 10.5
            longestRotativoOnMinutes,  // ✅ FASE 10.5
            clave2ToClave3DistanceRatio,
            insights: []
        };

        report.insights = generateSessionInsights(report, rotativoCoverage);
        reports.push(report);
    }

    reports.sort((a, b) => new Date(a.startTimestamp).getTime() - new Date(b.startTimestamp).getTime());
    return reports;
}

function generateSessionInsights(
    report: SessionReport,
    rotativoCoverage: Map<string, { records: number; intervals: number }>
): Insight[] {
    const insights: Insight[] = [];
    const coverage = rotativoCoverage.get(report.sessionId);

    if (
        report.rotativoMissingSamples > 0 &&
        (!coverage || (coverage.records === 0 && coverage.intervals === 0))
    ) {
        const severity: InsightSeverity =
            report.rotativoMissingRatio >= RULES.criticalRotativoMissingRatio ? 'critical' :
                report.rotativoMissingRatio >= RULES.warnRotativoMissingRatio ? 'warn' : 'info';
        insights.push({
            severity,
            code: 'ROTATIVO_SOURCE_MISSING_FOR_SESSION',
            message: 'La sesión no tiene registros de rotativo en los archivos originales.',
            sessionId: report.sessionId,
            context: {
                rotativoMissingSamples: report.rotativoMissingSamples,
                rotativoMissingRatio: report.rotativoMissingRatio,
                rotativoRecords: coverage?.records ?? 0,
                rotativoIntervals: coverage?.intervals ?? 0
            }
        });
    }
    const key2Metrics = report.keyMetrics.clave2;
    const key3Metrics = report.keyMetrics.clave3;
    const key5Metrics = report.keyMetrics.clave5;

    if (report.totalDistanceKm >= RULES.minDistanceForEmergencyCheckKm) {
        const ratio = report.totalDistanceKm > 0 ? key2Metrics.distanceKm / report.totalDistanceKm : 0;
        if (ratio < RULES.criticalEmergencyDistanceRatio && key5Metrics.distanceKm > key2Metrics.distanceKm) {
            insights.push({
                severity: 'critical',
                code: 'LOW_EMERGENCY_DISTANCE_RATIO',
                message: `Solo ${(ratio * 100).toFixed(1)}% de los ${report.totalDistanceKm.toFixed(1)} km se etiquetan como clave 2, predominan clave 5.`,
                sessionId: report.sessionId,
                context: {
                    ratio,
                    totalDistanceKm: report.totalDistanceKm,
                    clave2DistanceKm: key2Metrics.distanceKm,
                    clave5DistanceKm: key5Metrics.distanceKm,
                    suspectKeys: ['clave5', 'sin_clasificar']
                }
            });
        } else if (ratio < RULES.warnEmergencyDistanceRatio) {
            insights.push({
                severity: 'warn',
                code: 'LOW_EMERGENCY_DISTANCE_RATIO',
                message: `Distancia clave 2 baja (${(ratio * 100).toFixed(1)}% de ${report.totalDistanceKm.toFixed(1)} km).`,
                sessionId: report.sessionId,
                context: {
                    ratio,
                    totalDistanceKm: report.totalDistanceKm,
                    clave2DistanceKm: key2Metrics.distanceKm,
                    clave5DistanceKm: key5Metrics.distanceKm,
                    suspectKeys: ['clave5']
                }
            });
        }
    }

    if (key3Metrics.distanceKm > RULES.stationaryDistanceThresholdKm) {
        insights.push({
            severity: 'warn',
            code: 'CLAVE3_DISTANCE_NON_ZERO',
            message: `Clave 3 acumula ${key3Metrics.distanceKm.toFixed(2)} km aunque debería estar detenida.`,
            sessionId: report.sessionId,
            context: {
                clave3DistanceKm: key3Metrics.distanceKm,
                suspectKeys: ['clave3']
            }
        });
    }

    if (report.rotativoOnGapWarnCount > 0 || report.rotativoOnGapCriticalCount > 0) {
        const severity: InsightSeverity =
            report.rotativoOnGapCriticalCount > 0 ? 'critical' : 'warn';
        insights.push({
            severity,
            code: 'ROTATIVO_ON_GPS_GAPS',
            message: `Se detectaron ${report.rotativoOnGapWarnCount + report.rotativoOnGapCriticalCount} huecos GPS con rotativo ON (máx ${(report.rotativoOnGapMaxSeconds / 60).toFixed(1)} min).`,
            sessionId: report.sessionId,
            context: {
                rotativoOnGapWarnCount: report.rotativoOnGapWarnCount,
                rotativoOnGapCriticalCount: report.rotativoOnGapCriticalCount,
                rotativoOnGapMaxSeconds: report.rotativoOnGapMaxSeconds
            }
        });
    }

    if (report.rotativoOnGapWarnCount > 0) {
        insights.push({
            severity: 'info',
            code: 'GPS_DISTANCE_ESTIMATED',
            message: `Se registraron ${report.rotativoOnGapWarnCount} huecos GPS cortos con rotativo ON. No se estimó distancia; revisar sensores.`,
            sessionId: report.sessionId,
            context: {
                rotativoOnGapWarnCount: report.rotativoOnGapWarnCount,
                rotativoOnGapMaxSeconds: report.rotativoOnGapMaxSeconds
            }
        });
    }

    const coverageSeverity = getCoverageSeverity(report.rotativoMeasuredRatio);
    if (coverageSeverity) {
        const coverageRatios = calculateApiCoverageRatiosForSession(report);
        insights.push({
            severity: coverageSeverity,
            code: 'ROTATIVO_COVERAGE_LOW',
            message: getCoverageMessage(coverageSeverity),
            sessionId: report.sessionId,
            context: {
                rotativoMeasuredRatio: report.rotativoMeasuredRatio,
                rotativoMeasuredRatioByKey: coverageRatios
            }
        });
    }

    if (report.sinClasificarRatio >= RULES.criticalSinClasificarRatio) {
        insights.push({
            severity: 'critical',
            code: 'HIGH_UNCLASSIFIED_RATIO',
            message: `${(report.sinClasificarRatio * 100).toFixed(1)}% de las muestras de la sesión están sin clasificar.`,
            sessionId: report.sessionId,
            context: {
                sinClasificarRatio: report.sinClasificarRatio,
                sinClasificarSamples: report.keyMetrics['sin_clasificar'].samples,
                totalSamples: report.totalSamples,
                suspectKeys: ['sin_clasificar']
            }
        });
    } else if (report.sinClasificarRatio >= RULES.warnSinClasificarRatio) {
        insights.push({
            severity: 'warn',
            code: 'HIGH_UNCLASSIFIED_RATIO',
            message: `${(report.sinClasificarRatio * 100).toFixed(1)}% de las muestras de la sesión están sin clasificar.`,
            sessionId: report.sessionId,
            context: {
                sinClasificarRatio: report.sinClasificarRatio,
                sinClasificarSamples: report.keyMetrics['sin_clasificar'].samples,
                totalSamples: report.totalSamples,
                suspectKeys: ['sin_clasificar']
            }
        });
    }

    if (report.rotativoMissingRatio >= RULES.criticalRotativoMissingRatio) {
        insights.push({
            severity: 'critical',
            code: 'ROTATIVO_MISSING_DATA',
            message: `${report.rotativoMissingSamples.toLocaleString()} muestras (${(report.rotativoMissingRatio * 100).toFixed(1)}%) carecen de lectura de rotativo.`,
            sessionId: report.sessionId,
            context: {
                rotativoMissingRatio: report.rotativoMissingRatio,
                rotativoMissingSamples: report.rotativoMissingSamples
            }
        });
    } else if (report.rotativoMissingRatio >= RULES.warnRotativoMissingRatio) {
        insights.push({
            severity: 'warn',
            code: 'ROTATIVO_MISSING_DATA',
            message: `${report.rotativoMissingSamples.toLocaleString()} muestras (${(report.rotativoMissingRatio * 100).toFixed(1)}%) carecen de lectura de rotativo.`,
            sessionId: report.sessionId,
            context: {
                rotativoMissingRatio: report.rotativoMissingRatio,
                rotativoMissingSamples: report.rotativoMissingSamples
            }
        });
    }

    if (key2Metrics.samples > 0) {
        const ratio = key2Metrics.rotativoOnSamples / key2Metrics.samples;
        if (ratio < RULES.rotativoClave2CriticalRatio) {
            insights.push({
                severity: 'critical',
                code: 'CLAVE2_ROTATIVO_LOW',
                message: `Solo ${(ratio * 100).toFixed(1)}% de las muestras clave 2 tienen rotativo ON.`,
                sessionId: report.sessionId,
                context: {
                    ratio,
                    samples: key2Metrics.samples,
                    rotativoOnSamples: key2Metrics.rotativoOnSamples,
                    suspectKeys: ['clave2']
                }
            });
        } else if (ratio < RULES.rotativoClave2WarnRatio) {
            insights.push({
                severity: 'warn',
                code: 'CLAVE2_ROTATIVO_LOW',
                message: `Cobertura de rotativo en clave 2 baja (${(ratio * 100).toFixed(1)}%).`,
                sessionId: report.sessionId,
                context: {
                    ratio,
                    samples: key2Metrics.samples,
                    rotativoOnSamples: key2Metrics.rotativoOnSamples,
                    suspectKeys: ['clave2']
                }
            });
        }
    }

    if (key5Metrics.samples > 0) {
        const ratio = key5Metrics.rotativoOnSamples / key5Metrics.samples;
        if (ratio > RULES.rotativoClave5WarnRatio) {
            insights.push({
                severity: 'warn',
                code: 'CLAVE5_ROTATIVO_ON',
                message: `${(ratio * 100).toFixed(1)}% de clave 5 aparece con rotativo ON.`,
                sessionId: report.sessionId,
                context: {
                    ratio,
                    samples: key5Metrics.samples,
                    rotativoOnSamples: key5Metrics.rotativoOnSamples,
                    suspectKeys: ['clave5']
                }
            });
        }
    }

    if (report.gpsGapCount > 0) {
        const severity: InsightSeverity = report.maxGpsGapSeconds >= RULES.gpsGapCriticalSeconds ? 'warn' : 'info';
        insights.push({
            severity,
            code: 'GPS_GAPS_DETECTED',
            message: `Detectados ${report.gpsGapCount} huecos de GPS mayores a ${(RULES.gpsGapWarnSeconds / 60).toFixed(0)} min. Hueco máximo ${(report.maxGpsGapSeconds / 60).toFixed(1)} min.`,
            sessionId: report.sessionId,
            context: {
                gpsGapCount: report.gpsGapCount,
                maxGpsGapSeconds: report.maxGpsGapSeconds
            }
        });
    }

    return insights;
}

function generateVehicleInsights(
    vehicleId: string,
    sessionReports: SessionReport[],
    rotativoRecords: RotativoRecord[],
    rotativoIntervals: RotativoInterval[],
    gpsRecords: GpsRecord[],
    gpsIntervals: GpsInterval[],
    rotativoCoverage: Map<string, { records: number; intervals: number }>,
    coverageSummary: CoverageSummary,
    gapDiagnostics: GapDiagnostics
): Insight[] {
    const insights: Insight[] = [];
    const sessionsWithoutRotativoData = sessionReports
        .map((report) => report.sessionId)
        .filter((sessionId) => {
            const coverage = rotativoCoverage.get(sessionId);
            return !coverage || (coverage.records === 0 && coverage.intervals === 0);
        });
    if (sessionsWithoutRotativoData.length > 0) {
        insights.push({
            severity: 'critical',
            code: 'VEHICLE_ROTATIVO_SESSIONS_MISSING',
            message: `Se detectaron ${sessionsWithoutRotativoData.length} sesiones sin archivos de rotativo asociados.`,
            context: {
                sessions: sessionsWithoutRotativoData
            }
        });
    }

    if (rotativoRecords.length === 0) {
        insights.push({
            severity: 'critical',
            code: 'NO_ROTATIVO_DATA',
            message: 'No se encontraron archivos ROTATIVO para este vehículo.',
            context: { vehicleId }
        });
    }

    if (gpsRecords.length === 0) {
        insights.push({
            severity: 'critical',
            code: 'NO_GPS_DATA',
            message: 'No se encontraron archivos GPS para este vehículo.',
            context: { vehicleId }
        });
    }

    const aggregate = sessionReports.reduce(
        (acc, report) => {
            acc.totalSamples += report.totalSamples;
            acc.totalDistanceKm += report.totalDistanceKm;
            acc.sinClasificarSamples += report.keyMetrics['sin_clasificar'].samples;
            acc.clave2DistanceKm += report.keyMetrics.clave2.distanceKm;
            acc.clave5DistanceKm += report.keyMetrics.clave5.distanceKm;
            acc.rotativoMissingSamples += report.rotativoMissingSamples;
            acc.clave2Samples += report.keyMetrics.clave2.samples;
            acc.clave2RotativoOnSamples += report.keyMetrics.clave2.rotativoOnSamples;
            acc.clave5Samples += report.keyMetrics.clave5.samples;
            acc.clave5RotativoOnSamples += report.keyMetrics.clave5.rotativoOnSamples;
            acc.gpsGapCriticalCount += report.gpsGapCriticalCount;
            acc.maxGpsGapSeconds = Math.max(acc.maxGpsGapSeconds, report.maxGpsGapSeconds);
            acc.rotativoOnGapWarnCount += report.rotativoOnGapWarnCount;
            acc.rotativoOnGapCriticalCount += report.rotativoOnGapCriticalCount;
            acc.rotativoOnGapMaxSeconds = Math.max(acc.rotativoOnGapMaxSeconds, report.rotativoOnGapMaxSeconds);
            acc.rotativoMeasuredSamples += report.rotativoMeasuredRatio * report.totalSamples;
            return acc;
        },
        {
            totalSamples: 0,
            totalDistanceKm: 0,
            sinClasificarSamples: 0,
            clave2DistanceKm: 0,
            clave5DistanceKm: 0,
            rotativoMissingSamples: 0,
            clave2Samples: 0,
            clave2RotativoOnSamples: 0,
            clave5Samples: 0,
            clave5RotativoOnSamples: 0,
            gpsGapCriticalCount: 0,
            maxGpsGapSeconds: 0,
            rotativoOnGapWarnCount: 0,
            rotativoOnGapCriticalCount: 0,
            rotativoOnGapMaxSeconds: 0,
            rotativoMeasuredSamples: 0
        }
    );

    if (aggregate.totalDistanceKm >= RULES.minDistanceForEmergencyCheckKm) {
        const ratio = aggregate.totalDistanceKm > 0 ? aggregate.clave2DistanceKm / aggregate.totalDistanceKm : 0;
        if (ratio < RULES.criticalEmergencyDistanceRatio && aggregate.clave5DistanceKm > aggregate.clave2DistanceKm) {
            insights.push({
                severity: 'critical',
                code: 'VEHICLE_LOW_EMERGENCY_DISTANCE_RATIO',
                message: `Solo ${(ratio * 100).toFixed(1)}% de los ${aggregate.totalDistanceKm.toFixed(1)} km totales están en clave 2.`,
                context: {
                    ratio,
                    totalDistanceKm: aggregate.totalDistanceKm,
                    clave2DistanceKm: aggregate.clave2DistanceKm,
                    clave5DistanceKm: aggregate.clave5DistanceKm,
                    suspectKeys: ['clave5', 'sin_clasificar']
                }
            });
        } else if (ratio < RULES.warnEmergencyDistanceRatio) {
            insights.push({
                severity: 'warn',
                code: 'VEHICLE_LOW_EMERGENCY_DISTANCE_RATIO',
                message: `Distancia total en clave 2 reducida (${(ratio * 100).toFixed(1)}%).`,
                context: {
                    ratio,
                    totalDistanceKm: aggregate.totalDistanceKm,
                    clave2DistanceKm: aggregate.clave2DistanceKm,
                    clave5DistanceKm: aggregate.clave5DistanceKm,
                    suspectKeys: ['clave5']
                }
            });
        }
    }

    if (aggregate.totalSamples > 0) {
        const ratio = aggregate.sinClasificarSamples / aggregate.totalSamples;
        if (ratio >= RULES.criticalSinClasificarRatio) {
            insights.push({
                severity: 'critical',
                code: 'VEHICLE_HIGH_UNCLASSIFIED_RATIO',
                message: `${(ratio * 100).toFixed(1)}% de las muestras del vehículo están sin clasificar.`,
                context: {
                    ratio,
                    sinClasificarSamples: aggregate.sinClasificarSamples,
                    totalSamples: aggregate.totalSamples,
                    suspectKeys: ['sin_clasificar']
                }
            });
        } else if (ratio >= RULES.warnSinClasificarRatio) {
            insights.push({
                severity: 'warn',
                code: 'VEHICLE_HIGH_UNCLASSIFIED_RATIO',
                message: `${(ratio * 100).toFixed(1)}% de las muestras del vehículo están sin clasificar.`,
                context: {
                    ratio,
                    sinClasificarSamples: aggregate.sinClasificarSamples,
                    totalSamples: aggregate.totalSamples,
                    suspectKeys: ['sin_clasificar']
                }
            });
        }

        const rotativoMissingRatio = aggregate.rotativoMissingSamples / aggregate.totalSamples;
        if (rotativoMissingRatio >= RULES.criticalRotativoMissingRatio) {
            insights.push({
                severity: 'critical',
                code: 'VEHICLE_ROTATIVO_MISSING_DATA',
                message: `${(rotativoMissingRatio * 100).toFixed(1)}% de las muestras carecen de lecturas de rotativo.`,
                context: {
                    ratio: rotativoMissingRatio,
                    rotativoMissingSamples: aggregate.rotativoMissingSamples,
                    totalSamples: aggregate.totalSamples
                }
            });
        } else if (rotativoMissingRatio >= RULES.warnRotativoMissingRatio) {
            insights.push({
                severity: 'warn',
                code: 'VEHICLE_ROTATIVO_MISSING_DATA',
                message: `${(rotativoMissingRatio * 100).toFixed(1)}% de las muestras carecen de lecturas de rotativo.`,
                context: {
                    ratio: rotativoMissingRatio,
                    rotativoMissingSamples: aggregate.rotativoMissingSamples,
                    totalSamples: aggregate.totalSamples
                }
            });
        }
    }

    const vehicleCoverageSeverity = getCoverageSeverity(coverageSummary.overallRatio);
    if (vehicleCoverageSeverity) {
        insights.push({
            severity: vehicleCoverageSeverity,
            code: 'ROTATIVO_COVERAGE_LOW',
            message: getCoverageMessage(vehicleCoverageSeverity),
            context: {
                rotativoMeasuredRatio: coverageSummary.overallRatio,
                rotativoMeasuredRatioByKey: coverageSummary.apiRatios
            }
        });
    }

    if (aggregate.clave2Samples > 0) {
        const ratio = aggregate.clave2RotativoOnSamples / aggregate.clave2Samples;
        if (ratio < RULES.rotativoClave2CriticalRatio) {
            insights.push({
                severity: 'critical',
                code: 'VEHICLE_CLAVE2_ROTATIVO_LOW',
                message: `Rotativo ON en clave 2 solo ${(ratio * 100).toFixed(1)}% del tiempo.`,
                context: {
                    ratio,
                    clave2Samples: aggregate.clave2Samples,
                    rotativoOnSamples: aggregate.clave2RotativoOnSamples,
                    suspectKeys: ['clave2']
                }
            });
        } else if (ratio < RULES.rotativoClave2WarnRatio) {
            insights.push({
                severity: 'warn',
                code: 'VEHICLE_CLAVE2_ROTATIVO_LOW',
                message: `Cobertura de rotativo en clave 2 reducida (${(ratio * 100).toFixed(1)}%).`,
                context: {
                    ratio,
                    clave2Samples: aggregate.clave2Samples,
                    rotativoOnSamples: aggregate.clave2RotativoOnSamples,
                    suspectKeys: ['clave2']
                }
            });
        }
    }

    if (aggregate.clave5Samples > 0) {
        const ratio = aggregate.clave5RotativoOnSamples / aggregate.clave5Samples;
        if (ratio > RULES.rotativoClave5WarnRatio) {
            insights.push({
                severity: 'warn',
                code: 'VEHICLE_CLAVE5_ROTATIVO_ON',
                message: `${(ratio * 100).toFixed(1)}% de clave 5 aparece con rotativo ON.`,
                context: {
                    ratio,
                    clave5Samples: aggregate.clave5Samples,
                    rotativoOnSamples: aggregate.clave5RotativoOnSamples,
                    suspectKeys: ['clave5']
                }
            });
        }
    }

    const maxSessionGpsGapSeconds = sessionReports.reduce(
        (max, report) => Math.max(max, report.maxGpsGapSeconds),
        0
    );
    if (maxSessionGpsGapSeconds >= RULES.gpsGapCriticalSeconds) {
        insights.push({
            severity: 'warn',
            code: 'VEHICLE_GPS_GAPS',
            message: `Se detectaron huecos de GPS superiores a ${(maxSessionGpsGapSeconds / 60).toFixed(1)} minutos.`,
            context: {
                maxSessionGpsGapSeconds,
                suspectKeys: ['sin_clasificar']
            }
        });
    }

    const vehicleRotativoMeasuredRatio =
        aggregate.totalSamples > 0 ? aggregate.rotativoMeasuredSamples / aggregate.totalSamples : 0;

    if (aggregate.rotativoOnGapWarnCount > 0 || aggregate.rotativoOnGapCriticalCount > 0) {
        const severity: InsightSeverity =
            aggregate.rotativoOnGapCriticalCount > 0 ? 'critical' : 'warn';
        insights.push({
            severity,
            code: 'VEHICLE_ROTATIVO_ON_GPS_GAPS',
            message: `Se detectaron ${aggregate.rotativoOnGapWarnCount + aggregate.rotativoOnGapCriticalCount} huecos GPS con rotativo ON (máx ${(aggregate.rotativoOnGapMaxSeconds / 60).toFixed(1)} min).`,
            context: {
                rotativoOnGapWarnCount: aggregate.rotativoOnGapWarnCount,
                rotativoOnGapCriticalCount: aggregate.rotativoOnGapCriticalCount,
                rotativoOnGapMaxSeconds: aggregate.rotativoOnGapMaxSeconds
            }
        });
    }

    if (aggregate.rotativoOnGapWarnCount > 0) {
        insights.push({
            severity: 'info',
            code: 'VEHICLE_GPS_DISTANCE_ESTIMATED',
            message: `Se registraron ${aggregate.rotativoOnGapWarnCount} huecos GPS cortos con rotativo ON. No se estimó distancia; revisar telemetría.`,
            context: {
                rotativoOnGapWarnCount: aggregate.rotativoOnGapWarnCount,
                rotativoOnGapMaxSeconds: aggregate.rotativoOnGapMaxSeconds
            }
        });
    }

    if (gapDiagnostics.maxGapMinutes > 1440) {
        insights.push({
            severity: 'critical',
            code: 'DEVICE_OFFLINE_LONG',
            message: 'El dispositivo estuvo más de 24 h sin reportar datos GPS.',
            context: {
                maxGapMin: gapDiagnostics.maxGapMinutes,
                offlineEventsCount: gapDiagnostics.criticalEvents
            }
        });
    }

    insights.push({
        severity: vehicleRotativoMeasuredRatio < 0.7 ? 'warn' : 'info',
        code: 'VEHICLE_ROTATIVO_COVERAGE',
        message: `Cobertura real de rotativo: ${(vehicleRotativoMeasuredRatio * 100).toFixed(1)}%.`,
        context: {
            rotativoMeasuredRatio: vehicleRotativoMeasuredRatio,
            measuredSamples: aggregate.rotativoMeasuredSamples,
            totalSamples: aggregate.totalSamples
        }
    });

    const maxGpsIntervalGapMs = gpsIntervals.reduce((max, interval) => Math.max(max, interval.gapMs), 0);
    if (maxGpsIntervalGapMs >= RULES.gpsGapCriticalSeconds * 1000) {
        insights.push({
            severity: 'warn',
            code: 'VEHICLE_GPS_FILE_GAPS',
            message: `Hueco de GPS de ${(maxGpsIntervalGapMs / 60000).toFixed(1)} minutos entre archivos.`,
            context: {
                gapMinutes: maxGpsIntervalGapMs / 60000
            }
        });
    }

    const longestRotativoOnMs = rotativoIntervals
        .filter((interval) => interval.state > 0)
        .reduce((max, interval) => Math.max(max, interval.durationMs), 0);
    if (longestRotativoOnMs > 30 * 60 * 1000 && aggregate.clave2DistanceKm < aggregate.clave5DistanceKm) {
        insights.push({
            severity: 'info',
            code: 'VEHICLE_LONG_ROTATIVO_ON_NO_CLAVE2',
            message: `Rotativo ON continuo durante ${(longestRotativoOnMs / 60000).toFixed(1)} min con predominio de clave 5.`,
            context: {
                longestRotativoOnMinutes: longestRotativoOnMs / 60000,
                clave2DistanceKm: aggregate.clave2DistanceKm,
                clave5DistanceKm: aggregate.clave5DistanceKm,
                suspectKeys: ['clave5']
            }
        });
    }

    const unknownSession = sessionReports.find((report) => report.sessionId === 'unknown');
    if (unknownSession && unknownSession.totalSamples > 0) {
        insights.push({
            severity: 'info',
            code: 'UNKNOWN_SESSION_DATA',
            message: `${unknownSession.totalSamples.toLocaleString()} muestras no tienen sesión asociada.`,
            context: {
                totalSamples: unknownSession.totalSamples
            }
        });
    }

    return insights;
}

function exportHtml(outputPath: string, summary: SummaryMetrics[], geofences: GeofenceStats[]): string {
    const chartSummary = summary
        .filter((entry) => entry.key !== 'sin_clasificar')
        .map((entry) => ({
            clave: entry.key,
            duracionHoras: Number((entry.durationSec / 3600).toFixed(3)),
            distanciaKm: Number(entry.distanceKm.toFixed(3))
        }));

    const chartGeofences = geofences.map((geofence) => ({
        geocerca: geofence.name,
        duracionHoras: Number((geofence.durationSec / 3600).toFixed(3))
    }));

    ensureDirectory(path.dirname(outputPath));
    const htmlContent = `<!DOCTYPE html>
<html lang="es">
<head>
    <meta charset="UTF-8" />
    <title>Reporte Geocercas + Rotativo + GPS</title>
    <script src="https://cdn.jsdelivr.net/npm/chart.js"></script>
    <style>
        body { font-family: Arial, sans-serif; margin: 24px; background-color: #f5f7fa; color: #1a1d2d; }
        h1 { margin-bottom: 8px; }
        .section { margin-top: 32px; }
        canvas { max-width: 600px; margin: 24px 0; }
        .card { background: #ffffff; border-radius: 12px; padding: 20px; margin-bottom: 16px; box-shadow: 0 12px 24px rgba(18, 38, 63, 0.08); }
        .grid { display: grid; gap: 16px; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); }
    </style>
</head>
<body>
    <h1>Reporte Geocercas + Rotativo + GPS</h1>
    <p>Generado: ${new Date().toLocaleString('es-ES', { timeZone: LOCAL_TIME_ZONE })}</p>

    <div class="section card">
        <h2>Duración por Clave (horas)</h2>
        <canvas id="chartClaves"></canvas>
    </div>

    <div class="section card">
        <h2>Duración dentro de Geocercas (horas)</h2>
        <canvas id="chartGeocercas"></canvas>
    </div>

    <script>
        const summaryData = ${JSON.stringify(chartSummary)};
        const geofenceData = ${JSON.stringify(chartGeofences)};

        const ctxClaves = document.getElementById('chartClaves');
        if (ctxClaves) {
            new Chart(ctxClaves, {
                type: 'bar',
                data: {
                    labels: summaryData.map(item => item.clave),
                    datasets: [
                        {
                            label: 'Duración (h)',
                            data: summaryData.map(item => item.duracionHoras),
                            backgroundColor: '#2563eb'
                        },
                        {
                            label: 'Distancia (km)',
                            data: summaryData.map(item => item.distanciaKm),
                            backgroundColor: '#f97316'
                        }
                    ]
                }
            });
        }

        const ctxGeocercas = document.getElementById('chartGeocercas');
        if (ctxGeocercas) {
            new Chart(ctxGeocercas, {
                type: 'pie',
                data: {
                    labels: geofenceData.map(item => item.geocerca),
                    datasets: [
                        {
                            label: 'Duración (h)',
                            data: geofenceData.map(item => item.duracionHoras),
                            backgroundColor: ['#10b981', '#8b5cf6', '#f59e0b', '#ef4444']
                        }
                    ]
                }
            });
        }
    </script>
</body>
</html>`;

    fs.writeFileSync(outputPath, htmlContent, 'utf8');
    return outputPath;
}

function buildRotativoIntervals(records: RotativoRecord[]): RotativoInterval[] {
    if (records.length === 0) {
        return [];
    }

    const sorted = [...records].sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime());
    const intervals: RotativoInterval[] = [];

    let current: RotativoInterval = {
        start: sorted[0].timestamp,
        end: sorted[0].timestamp,
        durationMs: ROTATIVO_DEFAULT_SAMPLE_MS,
        state: sorted[0].state,
        sessionId: sorted[0].sessionId,
        sourceFile: sorted[0].sourceFile
    };

    const pushCurrentInterval = () => {
        const rawDuration = current.end.getTime() - current.start.getTime();
        const durationMs = Math.max(ROTATIVO_DEFAULT_SAMPLE_MS, rawDuration || 0);
        const effectiveEnd = new Date(current.start.getTime() + durationMs);
        intervals.push({
            ...current,
            end: effectiveEnd,
            durationMs
        });
    };

    for (let i = 1; i < sorted.length; i += 1) {
        const record = sorted[i];
        const sameState = record.state === current.state;
        const sameSession = record.sessionId === current.sessionId;

        if (!sameState || !sameSession) {
            pushCurrentInterval();

            current = {
                start: record.timestamp,
                end: record.timestamp,
                durationMs: ROTATIVO_DEFAULT_SAMPLE_MS,
                state: record.state,
                sessionId: record.sessionId,
                sourceFile: record.sourceFile
            };
        } else {
            current.end = record.timestamp;
            current.sourceFile = record.sourceFile;
        }
    }

    pushCurrentInterval();

    return intervals;
}

function buildGpsIntervals(records: GpsRecord[]): GpsInterval[] {
    if (records.length === 0) {
        return [];
    }

    const sorted = [...records].sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime());
    const intervals: GpsInterval[] = [];

    let current: GpsInterval = {
        start: sorted[0].timestamp,
        end: sorted[0].timestamp,
        durationMs: GPS_DEFAULT_SAMPLE_MS,
        gapMs: 0,
        sessionId: sorted[0].sessionId,
        startCoordinates: { latitude: sorted[0].latitude, longitude: sorted[0].longitude },
        endCoordinates: { latitude: sorted[0].latitude, longitude: sorted[0].longitude },
        sourceFile: sorted[0].sourceFile
    };

    for (let i = 1; i < sorted.length; i += 1) {
        const prev = sorted[i - 1];
        const record = sorted[i];
        const gap = record.timestamp.getTime() - prev.timestamp.getTime();
        const sameSession = record.sessionId === current.sessionId;

        if (!sameSession || gap > GPS_INTERVAL_BREAK_MS) {
            current.durationMs = Math.max(
                GPS_DEFAULT_SAMPLE_MS,
                current.end.getTime() - current.start.getTime() || GPS_DEFAULT_SAMPLE_MS
            );
            if (sameSession && gap > GPS_INTERVAL_BREAK_MS) {
                current.gapMs = gap;
            }
            intervals.push({ ...current });

            current = {
                start: record.timestamp,
                end: record.timestamp,
                durationMs: GPS_DEFAULT_SAMPLE_MS,
                gapMs: 0,
                sessionId: record.sessionId,
                startCoordinates: { latitude: record.latitude, longitude: record.longitude },
                endCoordinates: { latitude: record.latitude, longitude: record.longitude },
                sourceFile: record.sourceFile
            };
        } else {
            current.end = record.timestamp;
            current.endCoordinates = { latitude: record.latitude, longitude: record.longitude };
            current.sourceFile = record.sourceFile;
        }
    }

    current.durationMs = Math.max(
        GPS_DEFAULT_SAMPLE_MS,
        current.end.getTime() - current.start.getTime() || GPS_DEFAULT_SAMPLE_MS
    );
    intervals.push({ ...current });

    return intervals;
}

async function processVehicleDirectory(vehicleDirName: string): Promise<VehicleReportPayload | null> {
    const vehicleRoot = path.join(CMADRID_ROOT, vehicleDirName);
    const rotativoDir = path.join(vehicleRoot, 'ROTATIVO');
    const gpsDir = path.join(vehicleRoot, 'GPS');

    if (!fs.existsSync(rotativoDir) || !fs.existsSync(gpsDir)) {
        logger.warn('⚠️ Directorio sin datos requeridos', {
            vehicleDir: vehicleDirName,
            rotativoDir,
            gpsDir
        });
        return null;
    }

    const { records: rotativoRecords, vehicleId: detectedVehicleId } = parseRotativoData(rotativoDir);
    const gpsRecords = parseGpsData(gpsDir);

    if (gpsRecords.length === 0) {
        logger.warn('⚠️ Vehículo sin registros GPS. Se omite', { vehicleDir: vehicleDirName });
        return null;
    }

    const rotativoIntervals = buildRotativoIntervals(rotativoRecords);
    const gpsIntervals = buildGpsIntervals(gpsRecords);
    const combinedRecords = integrateData(rotativoRecords, rotativoIntervals, gpsRecords);
    logger.info('🧮 Registros combinados generados', {
        vehicleDir: vehicleDirName,
        count: combinedRecords.length
    });

    const syncedSamples = synchronizeSamplesForMetrics(combinedRecords);
    const overallMetrics = computeMetricsFromSamples(syncedSamples);
    const { geofenceArray, segments, geofenceSetsByKey } = buildGeofenceStatsAndSegments(combinedRecords);

    const summaryArray: SummaryMetrics[] = COVERAGE_KEYS.map((clave) => ({
        key: clave,
        sampleCount: overallMetrics.summaryByKey[clave].samples,
        durationSec: overallMetrics.summaryByKey[clave].durationSeconds,
        distanceKm: overallMetrics.summaryByKey[clave].distanceKm,
        rotativoOnSamples: overallMetrics.summaryByKey[clave].rotativoOnSamples,
        geofences: geofenceSetsByKey[clave]
    }));

    const vehicleId = detectedVehicleId ?? vehicleDirName;
    const vehicleName = vehicleId;

    const rotativoCoverage = new Map<string, { records: number; intervals: number }>();
    for (const record of rotativoRecords) {
        const key = record.sessionId > 0 ? record.sessionId.toString() : 'unknown';
        if (!rotativoCoverage.has(key)) {
            rotativoCoverage.set(key, { records: 0, intervals: 0 });
        }
        rotativoCoverage.get(key)!.records += 1;
    }
    for (const interval of rotativoIntervals) {
        const key = interval.sessionId > 0 ? interval.sessionId.toString() : 'unknown';
        if (!rotativoCoverage.has(key)) {
            rotativoCoverage.set(key, { records: 0, intervals: 0 });
        }
        rotativoCoverage.get(key)!.intervals += 1;
    }

    const sessionReports = buildSessionReports(syncedSamples, rotativoCoverage, rotativoIntervals);
    const coverageSummary = calculateCoverageSummaryFromSessions(sessionReports);
    const gapDiagnostics: GapDiagnostics = {
        maxGapMinutes: overallMetrics.offlineDurationMaxMin,
        criticalEvents: overallMetrics.offlineEventsCount
    };
    const vehicleInsights = generateVehicleInsights(
        vehicleId,
        sessionReports,
        rotativoRecords,
        rotativoIntervals,
        gpsRecords,
        gpsIntervals,
        rotativoCoverage,
        coverageSummary,
        gapDiagnostics
    );

    const vehicleOutputDir = path.join(OUTPUT_DIR, vehicleId);
    ensureDirectory(vehicleOutputDir);

    const excelPath = await exportExcel(
        path.join(vehicleOutputDir, `reporte_geocercas_rotativo_gps_${vehicleId}.xlsx`),
        combinedRecords,
        summaryArray,
        geofenceArray,
        segments
    );
    const htmlPath = exportHtml(
        path.join(vehicleOutputDir, `reporte_geocercas_rotativo_gps_${vehicleId}.html`),
        summaryArray,
        geofenceArray
    );
    const jsonPath = path.join(vehicleOutputDir, `reporte_geocercas_rotativo_gps_${vehicleId}.json`);
    const payload = exportJson(
        jsonPath,
        summaryArray,
        geofenceArray,
        segments,
        combinedRecords,
        rotativoRecords,
        rotativoIntervals,
        gpsRecords,
        gpsIntervals,
        vehicleId,
        vehicleName,
        sessionReports,
        vehicleInsights,
        coverageSummary,
        gapDiagnostics
    );

    payload.artifacts = {
        excelPath: path.relative(OUTPUT_DIR, excelPath),
        htmlPath: path.relative(OUTPUT_DIR, htmlPath),
        jsonPath: path.relative(OUTPUT_DIR, jsonPath)
    };

    return payload;
}

async function main(): Promise<void> {
    logger.info('🚀 Iniciando generación del reporte geocercas + rotativo + GPS');

    if (!fs.existsSync(CMADRID_ROOT)) {
        logger.error('❌ Carpeta base de datos no encontrada', { CMADRID_ROOT });
        return;
    }

    ensureOutputDirectory();

    const vehicleDirs = fs.readdirSync(CMADRID_ROOT).filter((entry) => {
        const fullPath = path.join(CMADRID_ROOT, entry);
        return fs.statSync(fullPath).isDirectory();
    });

    if (vehicleDirs.length === 0) {
        logger.warn('⚠️ No se encontraron subdirectorios de vehículos en CMadrid');
        return;
    }

    const reports: VehicleReportPayload[] = [];

    for (const dirName of vehicleDirs) {
        try {
            const report = await processVehicleDirectory(dirName);
            if (report) {
                reports.push(report);
            }
        } catch (error) {
            logger.error('❌ Error procesando vehículo', {
                vehicleDir: dirName,
                error: (error as Error)?.message || error
            });
        }
    }

    if (reports.length === 0) {
        logger.warn('⚠️ No se generaron reportes de vehículos');
        return;
    }

    const aggregatedPayload = {
        generadoEn: formatDateTimeLocal(new Date()),
        vehicles: reports
    };

    const aggregatedPath = path.join(OUTPUT_DIR, 'reporte_geocercas_rotativo_gps.json');
    fs.writeFileSync(aggregatedPath, JSON.stringify(aggregatedPayload, null, 2), 'utf8');

    logger.info('✅ Reportes generados correctamente', {
        vehiculosProcesados: reports.length,
        archivoGlobal: aggregatedPath
    });
}

if (require.main === module) {
    main().catch((error: unknown) => {
        logger.error('❌ Error generando el reporte geocercas + rotativo + GPS', { error });
        process.exitCode = 1;
    });
}



