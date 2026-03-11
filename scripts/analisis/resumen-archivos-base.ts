import * as fs from 'fs';
import * as path from 'path';

const { logger } = require('../utils/logger');

interface GpsRecord {
    timestamp: Date;
    latitude: number | null;
    longitude: number | null;
    speedKmh: number | null;
}

interface RotativoRecord {
    timestamp: Date;
    state: number;
}

const CMADRID_ROOT = path.join('backend', 'data', 'datosDoback', 'CMadrid');
const VEHICLES_FROM_ARGS = process.argv.slice(2);
const MAX_REASONABLE_SPEED_KMH = 200;
const MAX_DISTANCE_BETWEEN_POINTS_KM = 0.3;

function ensureVehicleDirExists(vehicleId: string): void {
    const gpsDir = path.join(CMADRID_ROOT, vehicleId, 'GPS');
    const rotDir = path.join(CMADRID_ROOT, vehicleId, 'ROTATIVO');
    if (!fs.existsSync(gpsDir) || !fs.existsSync(rotDir)) {
        throw new Error(`Faltan directorios GPS/ROTATIVO para ${vehicleId}`);
    }
}

function detectDelimiter(lines: string[]): string {
    const candidates = [',', ';', '\t'];
    let bestDelimiter = ',';
    let bestScore = 0;

    for (const candidate of candidates) {
        let score = 0;
        for (const line of lines) {
            if (!line.includes(candidate)) {
                continue;
            }
            const parts = line.split(candidate);
            score = Math.max(score, parts.length);
        }
        if (score > bestScore) {
            bestScore = score;
            bestDelimiter = candidate;
        }
    }

    return bestDelimiter;
}

function parseDateTime(dateTime: string): Date | null {
    const trimmed = dateTime.trim();
    if (!trimmed) {
        return null;
    }
    const parts = trimmed.split(/[ T]/);
    if (parts.length < 2) {
        return null;
    }
    const [datePart, timePart] = parts;
    const [day, month, year] = datePart.split('/').map(Number);
    const [hour, minute, second] = timePart.split(':').map(Number);
    if (
        Number.isNaN(day) ||
        Number.isNaN(month) ||
        Number.isNaN(year) ||
        Number.isNaN(hour) ||
        Number.isNaN(minute) ||
        Number.isNaN(second)
    ) {
        return null;
    }
    return new Date(year, month - 1, day, hour, minute, second);
}

function normalizeLatitude(raw: string): number | null {
    const trimmed = raw.trim();
    if (!trimmed || trimmed.toLowerCase() === 'sin datos') {
        return null;
    }
    const candidate = trimmed.replace(',', '.');
    const value = Number.parseFloat(candidate);
    if (Number.isNaN(value)) {
        return null;
    }
    if (value >= 35 && value <= 45) {
        return value;
    }
    if (value >= 3500 && value <= 4500) {
        return value / 100;
    }
    return null;
}

function normalizeLongitude(raw: string): number | null {
    const trimmed = raw.trim();
    if (!trimmed || trimmed.toLowerCase() === 'sin datos') {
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
    if (!trimmed || trimmed.toLowerCase().includes('sin datos')) {
        return null;
    }
    const candidate = trimmed.replace(',', '.');
    let value = Number.parseFloat(candidate);
    if (Number.isNaN(value)) {
        return null;
    }
    if (value > MAX_REASONABLE_SPEED_KMH && value > 100) {
        value /= 10;
    }
    return value;
}

function haversineKm(
    lat1: number,
    lon1: number,
    lat2: number,
    lon2: number
): number {
    const R = 6371;
    const dLat = ((lat2 - lat1) * Math.PI) / 180;
    const dLon = ((lon2 - lon1) * Math.PI) / 180;
    const a =
        Math.sin(dLat / 2) * Math.sin(dLat / 2) +
        Math.cos((lat1 * Math.PI) / 180) *
            Math.cos((lat2 * Math.PI) / 180) *
            Math.sin(dLon / 2) *
            Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
}

function parseGpsFile(filePath: string): GpsRecord[] {
    const content = fs.readFileSync(filePath, 'utf8');
    const lines = content.split(/\r?\n/).filter((line) => line.trim().length > 0);
    if (lines.length === 0) {
        return [];
    }
    const delimiter = detectDelimiter(lines.slice(0, 20));
    const records: GpsRecord[] = [];

    for (const line of lines) {
        const parts = line.split(delimiter);
        if (parts.length < 10) {
            continue;
        }
        const hasLatLon = parts.length >= 9;
        if (!hasLatLon) {
            continue;
        }

        const timestamp = parseDateTime(`${parts[1]} ${parts[2]}`);
        if (!timestamp) {
            continue;
        }

        const latitude = normalizeLatitude(parts[3]);
        const longitude = normalizeLongitude(parts[4]);
        const speedKmh = normalizeSpeed(parts[9] ?? '');

        records.push({
            timestamp,
            latitude,
            longitude,
            speedKmh
        });
    }

    return records.sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime());
}

function summarizeGpsRecords(records: GpsRecord[]): {
    count: number;
    start?: Date;
    end?: Date;
    distanceKm: number;
} {
    if (records.length === 0) {
        return { count: 0, distanceKm: 0 };
    }

    let totalDistance = 0;
    let previous: GpsRecord | null = null;

    for (const record of records) {
        if (
            previous &&
            previous.latitude !== null &&
            previous.longitude !== null &&
            record.latitude !== null &&
            record.longitude !== null
        ) {
            const distanceKm = haversineKm(
                previous.latitude,
                previous.longitude,
                record.latitude,
                record.longitude
            );
            const timeDiffMs = record.timestamp.getTime() - previous.timestamp.getTime();

            const speedCandidate = record.speedKmh ?? previous.speedKmh ?? 0;
            if (
                distanceKm <= MAX_DISTANCE_BETWEEN_POINTS_KM &&
                speedCandidate <= MAX_REASONABLE_SPEED_KMH &&
                timeDiffMs >= 0
            ) {
                totalDistance += distanceKm;
            }
        }
        previous = record;
    }

    return {
        count: records.length,
        start: records[0].timestamp,
        end: records[records.length - 1].timestamp,
        distanceKm: totalDistance
    };
}

function parseRotativoFile(filePath: string): RotativoRecord[] {
    const content = fs.readFileSync(filePath, 'utf8');
    const lines = content.split(/\r?\n/).filter((line) => line.trim().length > 0);
    if (lines.length === 0) {
        return [];
    }
    const delimiter = detectDelimiter(lines.slice(0, 5));
    const records: RotativoRecord[] = [];

    for (const line of lines) {
        const parts = line.split(delimiter);
        if (parts.length < 2) {
            continue;
        }
        const [datePartRaw, timePartRaw] = parts[0].split('-');
        if (!datePartRaw || !timePartRaw) {
            continue;
        }
        const timestamp = parseDateTime(`${datePartRaw} ${timePartRaw}`);
        const stateRaw = (parts[1] ?? '').trim();
        if (!timestamp) {
            continue;
        }
        const state = Number.parseInt(stateRaw, 10);
        if (Number.isNaN(state)) {
            continue;
        }
        records.push({
            timestamp,
            state
        });
    }

    return records.sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime());
}

function summarizeRotativoRecords(records: RotativoRecord[]): {
    count: number;
    byState: Record<number, number>;
    start?: Date;
    end?: Date;
} {
    if (records.length === 0) {
        return { count: 0, byState: {} };
    }
    const byState: Record<number, number> = {};
    for (const record of records) {
        byState[record.state] = (byState[record.state] ?? 0) + 1;
    }
    return {
        count: records.length,
        byState,
        start: records[0].timestamp,
        end: records[records.length - 1].timestamp
    };
}

function formatDateRange(start?: Date, end?: Date): string {
    if (!start || !end) {
        return '-';
    }
    const formatter = new Intl.DateTimeFormat('es-ES', {
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit'
    });
    return `${formatter.format(start)} → ${formatter.format(end)}`;
}

function summarizeVehicle(vehicleId: string): void {
    ensureVehicleDirExists(vehicleId);
    const gpsDir = path.join(CMADRID_ROOT, vehicleId, 'GPS');
    const rotDir = path.join(CMADRID_ROOT, vehicleId, 'ROTATIVO');

    let totalGpsRecords = 0;
    let totalGpsDistance = 0;
    let gpsFiles = 0;

    logger.info('='.repeat(100));
    logger.info(`🚗 Vehículo ${vehicleId}`);
    logger.info('-'.repeat(100));
    logger.info('GPS');

    const gpsFileNames = fs.readdirSync(gpsDir).filter((file) => file.toLowerCase().endsWith('.txt'));
    for (const fileName of gpsFileNames.sort()) {
        const filePath = path.join(gpsDir, fileName);
        const records = parseGpsFile(filePath);
        const summary = summarizeGpsRecords(records);
        gpsFiles += 1;
        totalGpsRecords += summary.count;
        totalGpsDistance += summary.distanceKm;
        logger.info(
            `  ${fileName.padEnd(35)} · registros ${summary.count
                .toLocaleString('es-ES')
                .padStart(7)} · distancia ${summary.distanceKm.toFixed(3).padStart(8)} km · ${formatDateRange(
                summary.start,
                summary.end
            )}`
        );
    }

    logger.info(
        `  Total GPS: archivos=${gpsFiles} · registros=${totalGpsRecords.toLocaleString('es-ES')} · distancia=${totalGpsDistance.toFixed(3)} km`
    );

    logger.info('\nROTATIVO');
    const rotFileNames = fs.readdirSync(rotDir).filter((file) => file.toLowerCase().endsWith('.txt'));
    let totalRotRecords = 0;
    const totalRotByState: Record<number, number> = {};
    for (const fileName of rotFileNames.sort()) {
        const filePath = path.join(rotDir, fileName);
        const records = parseRotativoFile(filePath);
        const summary = summarizeRotativoRecords(records);
        totalRotRecords += summary.count;
        for (const [state, count] of Object.entries(summary.byState)) {
            const numericState = Number(state);
            totalRotByState[numericState] = (totalRotByState[numericState] ?? 0) + count;
        }
        const statesSummary = Object.entries(summary.byState)
            .map(([state, count]) => `${state}:${count.toLocaleString('es-ES')}`)
            .join(', ');
        logger.info(
            `  ${fileName.padEnd(35)} · registros ${summary.count
                .toLocaleString('es-ES')
                .padStart(7)} · estados {${statesSummary || '-'}} · ${formatDateRange(summary.start, summary.end)}`
        );
    }
    const statesTotalsFormatted = Object.entries(totalRotByState)
        .map(([state, count]) => `${state}:${count.toLocaleString('es-ES')}`)
        .join(', ');
    logger.info(
        `  Total ROTATIVO: archivos=${rotFileNames.length} · registros=${totalRotRecords.toLocaleString(
            'es-ES'
        )} · estados {${statesTotalsFormatted || '-'}}`
    );
}

function main(): void {
    const vehicles =
        VEHICLES_FROM_ARGS.length > 0 ? VEHICLES_FROM_ARGS : fs.readdirSync(CMADRID_ROOT);
    for (const vehicleId of vehicles) {
        if (!vehicleId || vehicleId.startsWith('.')) {
            continue;
        }
        try {
            summarizeVehicle(vehicleId);
        } catch (error) {
            logger.error(`Error auditando ${vehicleId}: ${(error as Error).message}`);
        }
    }
    logger.info('='.repeat(100));
    logger.info('✅ Resumen completado');
}

main();

