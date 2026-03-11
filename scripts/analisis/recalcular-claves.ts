import * as fs from 'fs';
import * as path from 'path';

const { logger } = require('../utils/logger');

interface GpsRecord {
    timestamp: Date;
    latitude: number;
    longitude: number;
    speedKmh: number | null;
    sourceFile: string;
}

interface RotativoRecord {
    timestamp: Date;
    state: number;
    sourceFile: string;
}

type ClaveType = 'clave1' | 'clave2' | 'clave3' | 'clave5' | 'sin_clasificar';
type MovementStatus = 'moving' | 'stationary';

interface ClassifiedSample {
    timestamp: Date;
    latitude: number;
    longitude: number;
    speedKmh: number | null;
    rotativoState: number | null;
    rotativoConfidence: 'measured' | 'held' | 'missing';
    movement: MovementStatus;
    geofence: string | null;
    clave: ClaveType;
    distanceFromPrevKm: number;
    sourceGpsFile: string;
    sourceRotativoFile?: string;
}

const CMADRID_ROOT = path.join('backend', 'data', 'datosDoback', 'CMadrid');
const GEOFENCE_DEFINITIONS: Array<{ name: string; polygon: Array<[number, number]> }> = [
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
            [-3.6183107041426084, 40.534786535971836],
            [-3.6180060154366824, 40.53535205015554],
            [-3.6182157851212655, 40.536219940618956]
        ]
    }
];

const ROTATIVO_STATE_HOLD_MS_ON = 5 * 60 * 1000;
const ROTATIVO_STATE_HOLD_MS_OFF = 12 * 60 * 60 * 1000;
const MAX_DISTANCE_BETWEEN_POINTS_KM = 0.3;
const MAX_REASONABLE_SPEED_KMH = 200;
const MOVEMENT_SPEED_THRESHOLD_KMH = 5;
const STATIONARY_DISTANCE_THRESHOLD_KM = 0.01;

function readVehicleDirectories(vehicleId: string): { gpsDir: string; rotDir: string } {
    const gpsDir = path.join(CMADRID_ROOT, vehicleId, 'GPS');
    const rotDir = path.join(CMADRID_ROOT, vehicleId, 'ROTATIVO');
    if (!fs.existsSync(gpsDir) || !fs.existsSync(rotDir)) {
        throw new Error(`Faltan directorios GPS/ROTATIVO para ${vehicleId}`);
    }
    return { gpsDir, rotDir };
}

function detectDelimiter(line: string): string {
    if (line.includes(',')) {
        return ',';
    }
    if (line.includes(';')) {
        return ';';
    }
    return ';';
}

function parseDateTime(rawDate: string, rawTime: string): Date | null {
    const datePart = rawDate.replace('Hora GPS-', '').trim();
    const timePart = rawTime.replace('Hora Raspberry-', '').trim();
    const combined = `${datePart} ${timePart}`;
    const [day, month, year] = datePart.split('/').map(Number);
    const [hour, minute, second] = timePart.split(':').map(Number);
    if ([day, month, year, hour, minute, second].some((value) => Number.isNaN(value))) {
        return null;
    }
    return new Date(year, month - 1, day, hour, minute, second);
}

function normalizeLatitude(raw: string): number | null {
    const trimmed = raw.trim();
    if (!trimmed || trimmed.toLowerCase() === 'sin datos gps') {
        return null;
    }
    const value = Number.parseFloat(trimmed.replace(',', '.'));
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
    if (!trimmed || trimmed.toLowerCase() === 'sin datos gps') {
        return null;
    }
    let value = Number.parseFloat(trimmed.replace(',', '.'));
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
    let value = Number.parseFloat(trimmed.replace(',', '.'));
    if (Number.isNaN(value)) {
        return null;
    }
    if (value > MAX_REASONABLE_SPEED_KMH && value > 100) {
        value /= 10;
    }
    return value;
}

function parseGpsFile(filePath: string): GpsRecord[] {
    const content = fs.readFileSync(filePath, 'utf8');
    const lines = content.split(/\r?\n/).filter((line) => line.trim().length > 0);
    if (lines.length < 3) {
        return [];
    }
    const delimiter = detectDelimiter(lines[2]);
    const records: GpsRecord[] = [];
    for (let i = 2; i < lines.length; i += 1) {
        const line = lines[i];
        const parts = line.split(delimiter);
        if (parts.length < 9) {
            continue;
        }
        const datePartRaw = parts[1]?.trim();
        const timePartRaw = parts[2]?.trim();
        const latitudeRaw = parts[3]?.trim();
        const longitudeRaw = parts[4]?.trim();
        const speedRaw = parts[9] ?? parts[8] ?? '';
        const timestamp = parseDateTime(datePartRaw, timePartRaw);
        if (!timestamp) {
            continue;
        }
        const latitude = normalizeLatitude(latitudeRaw);
        const longitude = normalizeLongitude(longitudeRaw);
        if (latitude === null || longitude === null) {
            continue;
        }
        const speedKmh = normalizeSpeed(speedRaw);
        records.push({
            timestamp,
            latitude,
            longitude,
            speedKmh,
            sourceFile: path.basename(filePath)
        });
    }
    return records.sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime());
}

function parseRotativoFile(filePath: string): RotativoRecord[] {
    const content = fs.readFileSync(filePath, 'utf8');
    const lines = content.split(/\r?\n/).filter((line) => line.trim().length > 0);
    if (lines.length < 3) {
        return [];
    }
    const delimiter = detectDelimiter(lines[2]);
    const records: RotativoRecord[] = [];
    for (let i = 2; i < lines.length; i += 1) {
        const line = lines[i];
        const parts = line.split(delimiter);
        if (parts.length < 1) {
            continue;
        }
        const [datePartRaw, timePartRaw] = parts[0].split('-');
        if (!datePartRaw) {
            continue;
        }
        const timestamp = parseDateTime(datePartRaw, timePartRaw ?? '');
        if (!timestamp) {
            continue;
        }
        const stateRaw = parts[1]?.trim();
        if (!stateRaw) {
            continue;
        }
        const state = Number.parseInt(stateRaw, 10);
        if (Number.isNaN(state)) {
            continue;
        }
        records.push({
            timestamp,
            state,
            sourceFile: path.basename(filePath)
        });
    }
    return records.sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime());
}

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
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

function pointInPolygon(lat: number, lon: number, polygon: Array<[number, number]>): boolean {
    let inside = false;
    const y = lat;
    const x = lon;
    for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i, i += 1) {
        const xi = polygon[i][0];
        const yi = polygon[i][1];
        const xj = polygon[j][0];
        const yj = polygon[j][1];
        const intersect =
            yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi + 0.0000001) + xi;
        if (intersect) {
            inside = !inside;
        }
    }
    return inside;
}

function findGeofence(lat: number, lon: number): string | null {
    for (const geofence of GEOFENCE_DEFINITIONS) {
        if (pointInPolygon(lat, lon, geofence.polygon)) {
            return geofence.name;
        }
    }
    return null;
}

function getRotativoHoldMs(state: number): number {
    return state > 0 ? ROTATIVO_STATE_HOLD_MS_ON : ROTATIVO_STATE_HOLD_MS_OFF;
}

function classifyMovement(speedKmh: number | null): MovementStatus {
    if (speedKmh !== null && speedKmh >= MOVEMENT_SPEED_THRESHOLD_KMH) {
        return 'moving';
    }
    return 'stationary';
}

function determineKey(geofence: string | null, rotativoState: number | null, movement: MovementStatus): ClaveType {
    if (geofence) {
        return 'clave1';
    }
    if (rotativoState === null) {
        return 'sin_clasificar';
    }
    if (rotativoState > 0) {
        return movement === 'moving' ? 'clave2' : 'clave3';
    }
    if (rotativoState === 0) {
        return 'clave5';
    }
    return 'sin_clasificar';
}

function integrateData(gpsRecords: GpsRecord[], rotativoRecords: RotativoRecord[]): ClassifiedSample[] {
    const classified: ClassifiedSample[] = [];
    if (gpsRecords.length === 0) {
        return classified;
    }

    let rotativoIndex = 0;
    let lastRotativoState: number | null = null;
    let lastRotativoTime: Date | null = null;
    let lastRotativoSource: string | undefined;
    let previousSample: ClassifiedSample | null = null;

    for (const gpsRecord of gpsRecords) {
        while (
            rotativoIndex < rotativoRecords.length &&
            rotativoRecords[rotativoIndex].timestamp.getTime() <= gpsRecord.timestamp.getTime()
        ) {
            lastRotativoState = rotativoRecords[rotativoIndex].state;
            lastRotativoTime = rotativoRecords[rotativoIndex].timestamp;
            lastRotativoSource = rotativoRecords[rotativoIndex].sourceFile;
            rotativoIndex += 1;
        }

        let rotativoState: number | null = lastRotativoState;
        let rotativoConfidence: 'measured' | 'held' | 'missing' = 'missing';
        if (lastRotativoState !== null && lastRotativoTime) {
            const diffMs = gpsRecord.timestamp.getTime() - lastRotativoTime.getTime();
            const holdMs = getRotativoHoldMs(lastRotativoState);
            if (diffMs <= holdMs) {
                rotativoConfidence = diffMs <= 1000 ? 'measured' : 'held';
            } else {
                rotativoState = null;
                rotativoConfidence = 'missing';
            }
        }

        const geofence = findGeofence(gpsRecord.latitude, gpsRecord.longitude);
        let sampleMovement = classifyMovement(gpsRecord.speedKmh);
        let sampleClave = determineKey(geofence, rotativoState, sampleMovement);
        let distanceFromPrevKm = 0;
        if (previousSample) {
            const distance = haversineKm(
                previousSample.latitude,
                previousSample.longitude,
                gpsRecord.latitude,
                gpsRecord.longitude
            );
            const speedCandidate = gpsRecord.speedKmh ?? previousSample.speedKmh ?? 0;
            const deltaMs = gpsRecord.timestamp.getTime() - previousSample.timestamp.getTime();
            if (
                distance <= MAX_DISTANCE_BETWEEN_POINTS_KM &&
                speedCandidate <= MAX_REASONABLE_SPEED_KMH &&
                deltaMs <= 5 * 60 * 1000
            ) {
                distanceFromPrevKm = distance;
            }
        }

        if (
            sampleClave === 'clave3' &&
            sampleMovement === 'stationary' &&
            gpsRecord.speedKmh !== null &&
            gpsRecord.speedKmh >= MOVEMENT_SPEED_THRESHOLD_KMH
        ) {
            sampleMovement = 'moving';
            sampleClave = 'clave2';
        }

        if (previousSample && previousSample.clave !== sampleClave) {
            distanceFromPrevKm = 0;
        } else if (previousSample && previousSample.geofence !== geofence) {
            distanceFromPrevKm = 0;
        }

        const sample: ClassifiedSample = {
            timestamp: gpsRecord.timestamp,
            latitude: gpsRecord.latitude,
            longitude: gpsRecord.longitude,
            speedKmh: gpsRecord.speedKmh,
            rotativoState,
            rotativoConfidence,
            movement: sampleMovement,
            geofence,
            clave: sampleClave,
            distanceFromPrevKm,
            sourceGpsFile: gpsRecord.sourceFile,
            sourceRotativoFile: lastRotativoSource
        };

        classified.push(sample);
        previousSample = sample;
    }
    return classified;
}

function summarizeByClave(samples: ClassifiedSample[]): void {
    const totals: Record<ClaveType, { samples: number; distanceKm: number; durationSec: number }> = {
        clave1: { samples: 0, distanceKm: 0, durationSec: 0 },
        clave2: { samples: 0, distanceKm: 0, durationSec: 0 },
        clave3: { samples: 0, distanceKm: 0, durationSec: 0 },
        clave5: { samples: 0, distanceKm: 0, durationSec: 0 },
        sin_clasificar: { samples: 0, distanceKm: 0, durationSec: 0 }
    };
    let lastTimestamp: Date | null = null;
    let lastClave: ClaveType | null = null;
    let lastGeofence: string | null = null;

    for (const sample of samples) {
        const claveTotals = totals[sample.clave];
        claveTotals.samples += 1;
        claveTotals.distanceKm += sample.distanceFromPrevKm;

        if (lastTimestamp && lastClave === sample.clave && lastGeofence === sample.geofence) {
            const deltaSec = (sample.timestamp.getTime() - lastTimestamp.getTime()) / 1000;
            if (deltaSec > 0 && deltaSec < 600) {
                claveTotals.durationSec += deltaSec;
            }
        }

        lastTimestamp = sample.timestamp;
        lastClave = sample.clave;
        lastGeofence = sample.geofence;
    }

    logger.info('Resumen por clave (recalculado desde archivos brutos)');
    logger.info('----------------------------------------------------');
    (Object.keys(totals) as ClaveType[]).forEach((clave) => {
        const entry = totals[clave];
        logger.info(
            `${clave.padEnd(14)} · muestras=${entry.samples.toLocaleString('es-ES').padStart(8)} · distancia=${entry.distanceKm.toFixed(
                3
            ).padStart(9)} km · duración≈${(entry.durationSec / 3600).toFixed(2)} h`
        );
    });
}

function main(): void {
    const vehicleId = process.argv[2];
    if (!vehicleId) {
        logger.error('Uso: npx ts-node scripts/analisis/recalcular-claves.ts <VEHICULO>');
        process.exit(1);
    }

    const { gpsDir, rotDir } = readVehicleDirectories(vehicleId);
    const gpsFiles = fs.readdirSync(gpsDir).filter((file) => file.toLowerCase().endsWith('.txt'));
    const rotFiles = fs.readdirSync(rotDir).filter((file) => file.toLowerCase().endsWith('.txt'));

    const gpsRecords: GpsRecord[] = [];
    const rotRecords: RotativoRecord[] = [];

    logger.info(`📂 Cargando archivos de ${vehicleId}...`);
    for (const fileName of gpsFiles.sort()) {
        const filePath = path.join(gpsDir, fileName);
        const parsed = parseGpsFile(filePath);
        gpsRecords.push(...parsed);
    }

    for (const fileName of rotFiles.sort()) {
        const filePath = path.join(rotDir, fileName);
        const parsed = parseRotativoFile(filePath);
        rotRecords.push(...parsed);
    }

    logger.info(`  GPS: ${gpsRecords.length.toLocaleString('es-ES')} registros`);
    logger.info(`  Rotativo: ${rotRecords.length.toLocaleString('es-ES')} registros`);

    const classified = integrateData(gpsRecords, rotRecords);
    summarizeByClave(classified);

    const outputDir = path.join('temp', 'analisis', 'recalculo-claves');
    fs.mkdirSync(outputDir, { recursive: true });
    const outputPath = path.join(outputDir, `recalculo_claves_${vehicleId}.json`);
    fs.writeFileSync(
        outputPath,
        JSON.stringify(
            classified.map((sample) => ({
                timestamp: sample.timestamp.toISOString(),
                latitude: sample.latitude,
                longitude: sample.longitude,
                speedKmh: sample.speedKmh,
                rotativoState: sample.rotativoState,
                rotativoConfidence: sample.rotativoConfidence,
                movement: sample.movement,
                geofence: sample.geofence,
                clave: sample.clave,
                distanceFromPrevKm: sample.distanceFromPrevKm,
                sourceGpsFile: sample.sourceGpsFile,
                sourceRotativoFile: sample.sourceRotativoFile
            })),
            null,
            2
        ),
        'utf8'
    );
    logger.info(`📄 Detalle guardado en ${outputPath}`);
}

main();

