import fs from 'fs';
import path from 'path';
import { createLogger } from '../../backend/dist/src/utils/logger.js';

interface RotativoRecord {
    timestamp: Date;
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

interface SyncedSample extends GpsRecord {
    rotativoState: number | null;
    rotativoMeasured: boolean;
    key: 'clave1' | 'clave2' | 'clave3' | 'clave5' | 'sin_clasificar';
    geofence: string | null;
    distanceFromPrevKm: number;
    gapMsFromPrev: number;
}

interface CoverageAccumulator {
    total: number;
    measured: number;
}

interface SummaryAccumulator {
    muestras: number;
    duracionSegundos: number;
    distanciaKm: number;
    rotativoEncendido: number;
}

const logger = createLogger('AuditoriaIndependiente');

const CMADRID_ROOT = path.join('backend', 'data', 'datosDoback', 'CMadrid');
const OUTPUT_DIR = path.join('temp', 'analisis', 'auditoria');
const ROTATIVO_SYNC_WINDOW_MS = 1000;
const GAP_THRESHOLD_MS = 5 * 60 * 1000;
const OFFLINE_EVENT_THRESHOLD_MS = 15 * 60 * 1000;
const MOVEMENT_SPEED_THRESHOLD_KMH = 5;
const MAX_DISTANCE_BETWEEN_POINTS_KM = 0.3;
const MAX_REASONABLE_SPEED_KMH = 200;

const GEO_FENCES: Array<{ name: string; polygon: Array<[number, number]> }> = [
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

function ensureDirectory(directoryPath: string): void {
    if (!fs.existsSync(directoryPath)) {
        fs.mkdirSync(directoryPath, { recursive: true });
    }
}

function formatDateTimeLocal(date: Date): string {
    const parts = LOCAL_DATE_FORMATTER.formatToParts(date);
    const part = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
    return `${part('day')}/${part('month')}/${part('year')} ${part('hour')}:${part('minute')}:${part('second')}`;
}

function readFileWithFallback(filePath: string): string {
    const encodings: BufferEncoding[] = ['utf8', 'latin1'];
    for (const encoding of encodings) {
        try {
            return fs.readFileSync(filePath, { encoding });
        } catch (error) {
            logger.warn('⚠️ Error leyendo archivo con encoding', { filePath, encoding, error: (error as Error).message });
        }
    }
    const buffer = fs.readFileSync(filePath);
    return buffer.toString('utf8');
}

function detectDelimiter(line: string): string {
    if (line.includes(';')) {
        return ';';
    }
    if (line.includes('\t')) {
        return '\t';
    }
    return ',';
}

function parseDateTime(fechaRaw: string, horaRaw: string): Date | null {
    const fecha = fechaRaw.trim();
    const hora = horaRaw.trim();
    if (!fecha || !hora || fecha.includes('sin datos') || hora.includes('sin datos')) {
        return null;
    }
    const dateParts = fecha.split(/[\/\-]/);
    const timeParts = hora.split(':');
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
    return value;
}

function pointInPolygon(lat: number, lon: number, polygon: Array<[number, number]>): boolean {
    let inside = false;
    for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
        const xi = polygon[i][0];
        const yi = polygon[i][1];
        const xj = polygon[j][0];
        const yj = polygon[j][1];
        const intersect = (yi > lat) !== (yj > lat) &&
            lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi;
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

function parseRotativoFile(filePath: string): RotativoRecord[] {
    const content = readFileWithFallback(filePath);
    const lines = content.split(/\r?\n/).map((line) => line.trim()).filter((line) => line.length > 0);
    const records: RotativoRecord[] = [];
    let currentSession = 0;

    for (const line of lines) {
        if (line.startsWith('ROTATIVO;')) {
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
        const [fechaPart, horaPart] = timestampRaw.split('-');
        if (!fechaPart || !horaPart) {
            continue;
        }
        const timestamp = parseDateTime(fechaPart, horaPart);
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

    return records.sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime());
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

    return records.sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime());
}

function loadRotativoRecords(rotativoDir: string): RotativoRecord[] {
    if (!fs.existsSync(rotativoDir)) {
        return [];
    }
    const files = fs.readdirSync(rotativoDir).filter((file) => file.toLowerCase().endsWith('.txt'));
    let records: RotativoRecord[] = [];
    for (const file of files) {
        const filePath = path.join(rotativoDir, file);
        records = records.concat(parseRotativoFile(filePath));
    }
    return records;
}

function loadGpsRecords(gpsDir: string): GpsRecord[] {
    if (!fs.existsSync(gpsDir)) {
        return [];
    }
    const files = fs.readdirSync(gpsDir).filter((file) => file.toLowerCase().endsWith('.txt'));
    let records: GpsRecord[] = [];
    for (const file of files) {
        const filePath = path.join(gpsDir, file);
        records = records.concat(parseGpsFile(filePath));
    }
    return records;
}

function classifyKey(sample: GpsRecord & { rotativoState: number | null; geofence: string | null }): SyncedSample['key'] {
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

function synchronizeSamples(gpsRecords: GpsRecord[], rotativoRecords: RotativoRecord[]): SyncedSample[] {
    const synced: SyncedSample[] = [];
    if (gpsRecords.length === 0) {
        return synced;
    }
    let rotIndex = 0;
    for (const gps of gpsRecords) {
        while (rotIndex < rotativoRecords.length && rotativoRecords[rotIndex].timestamp.getTime() < gps.timestamp.getTime() - ROTATIVO_SYNC_WINDOW_MS) {
            rotIndex += 1;
        }
        const candidates: Array<{ record: RotativoRecord; diff: number }> = [];
        if (rotIndex < rotativoRecords.length) {
            const diff = Math.abs(rotativoRecords[rotIndex].timestamp.getTime() - gps.timestamp.getTime());
            candidates.push({ record: rotativoRecords[rotIndex], diff });
        }
        if (rotIndex - 1 >= 0) {
            const prevRecord = rotativoRecords[rotIndex - 1];
            const diff = Math.abs(prevRecord.timestamp.getTime() - gps.timestamp.getTime());
            candidates.push({ record: prevRecord, diff });
        }
        let matched: RotativoRecord | null = null;
        let measured = false;
        if (candidates.length > 0) {
            candidates.sort((a, b) => a.diff - b.diff);
            if (candidates[0].diff <= ROTATIVO_SYNC_WINDOW_MS) {
                matched = candidates[0].record;
                measured = true;
            }
        }
        const geofence = findGeofence(gps.latitude, gps.longitude);
        const key = classifyKey({
            ...gps,
            rotativoState: matched ? matched.state : null,
            geofence
        });
        synced.push({
            ...gps,
            rotativoState: matched ? matched.state : null,
            rotativoMeasured: measured,
            geofence,
            key,
            distanceFromPrevKm: 0,
            gapMsFromPrev: 0
        });
    }
    return synced;
}

function accumulateMetrics(samples: SyncedSample[], rotativoRecords: RotativoRecord[]) {
    if (samples.length === 0) {
        return {
            rotativoMeasuredRatio: 0,
            rotativoMeasuredRatioByKey: { '2': 0, '3': 0, otros: 0 },
            offlineDurationMaxMin: 0,
            offlineEventsCount: 0,
            gapsOverFiveCount: 0,
            resumen: []
        };
    }

    const coverageByKey: Record<'2' | '3' | 'otros', CoverageAccumulator> = {
        '2': { total: 0, measured: 0 },
        '3': { total: 0, measured: 0 },
        otros: { total: 0, measured: 0 }
    };
    const summaryByKey: Record<SyncedSample['key'], SummaryAccumulator> = {
        clave1: { muestras: 0, duracionSegundos: 0, distanciaKm: 0, rotativoEncendido: 0 },
        clave2: { muestras: 0, duracionSegundos: 0, distanciaKm: 0, rotativoEncendido: 0 },
        clave3: { muestras: 0, duracionSegundos: 0, distanciaKm: 0, rotativoEncendido: 0 },
        clave5: { muestras: 0, duracionSegundos: 0, distanciaKm: 0, rotativoEncendido: 0 },
        sin_clasificar: { muestras: 0, duracionSegundos: 0, distanciaKm: 0, rotativoEncendido: 0 }
    };

    let measuredCount = 0;
    let maximumGapMs = 0;
    let offlineEventsCount = 0;
    let gapsOverFiveCount = 0;

    let previous: SyncedSample | null = null;

    for (const sample of samples) {
        const keySummary = summaryByKey[sample.key];
        keySummary.muestras += 1;
        if (sample.rotativoState === 1) {
            keySummary.rotativoEncendido += 1;
        }

        let coverageKey: '2' | '3' | 'otros' = 'otros';
        if (sample.key === 'clave2') {
            coverageKey = '2';
        } else if (sample.key === 'clave3') {
            coverageKey = '3';
        }
        coverageByKey[coverageKey].total += 1;
        if (sample.rotativoMeasured) {
            coverageByKey[coverageKey].measured += 1;
            measuredCount += 1;
        }

        if (previous) {
            const deltaMs = sample.timestamp.getTime() - previous.timestamp.getTime();
            if (deltaMs > 0) {
                previous.gapMsFromPrev = deltaMs;
                if (deltaMs > GAP_THRESHOLD_MS) {
                    gapsOverFiveCount += 1;
                    if (deltaMs >= OFFLINE_EVENT_THRESHOLD_MS) {
                        offlineEventsCount += 1;
                    }
                    maximumGapMs = Math.max(maximumGapMs, deltaMs);
                } else if (deltaMs > maximumGapMs) {
                    maximumGapMs = deltaMs;
                }

                const durationSec = deltaMs / 1000;
                summaryByKey[previous.key].duracionSegundos += durationSec;

                let distanceKm = 0;
                if (
                    previous.latitude !== null &&
                    previous.longitude !== null &&
                    sample.latitude !== null &&
                    sample.longitude !== null &&
                    deltaMs <= GAP_THRESHOLD_MS
                ) {
                    const rawDistanceKm = haversineKm(previous.latitude, previous.longitude, sample.latitude, sample.longitude);
                    const speedCandidate = sample.speedKmh ?? previous.speedKmh ?? 0;
                    if (rawDistanceKm <= MAX_DISTANCE_BETWEEN_POINTS_KM && speedCandidate <= MAX_REASONABLE_SPEED_KMH) {
                        distanceKm = rawDistanceKm;
                    }
                }
                previous.distanceFromPrevKm = distanceKm;
                summaryByKey[previous.key].distanciaKm += distanceKm;
            }
        }

        previous = sample;
    }

    const rotativoMeasuredRatio = samples.length > 0 ? measuredCount / samples.length : 0;
    const rotativoMeasuredRatioByKey = {
        '2': coverageByKey['2'].total > 0 ? coverageByKey['2'].measured / coverageByKey['2'].total : 0,
        '3': coverageByKey['3'].total > 0 ? coverageByKey['3'].measured / coverageByKey['3'].total : 0,
        otros: coverageByKey.otros.total > 0 ? coverageByKey.otros.measured / coverageByKey.otros.total : 0
    };

    const resumen = (Object.keys(summaryByKey) as SyncedSample['key'][]).map((clave) => ({
        clave,
        muestras: summaryByKey[clave].muestras,
        duracionSegundos: summaryByKey[clave].duracionSegundos,
        distanciaKm: summaryByKey[clave].distanciaKm,
        rotativoEncendido: summaryByKey[clave].rotativoEncendido
    }));

    return {
        rotativoMeasuredRatio,
        rotativoMeasuredRatioByKey,
        offlineDurationMaxMin: maximumGapMs / 60000,
        offlineEventsCount,
        gapsOverFiveCount,
        resumen
    };
}

function auditVehicle(vehicleDirName: string): void {
    const vehicleRoot = path.join(CMADRID_ROOT, vehicleDirName);
    const rotativoDir = path.join(vehicleRoot, 'ROTATIVO');
    const gpsDir = path.join(vehicleRoot, 'GPS');

    if (!fs.existsSync(vehicleRoot)) {
        logger.warn('⚠️ Vehículo sin carpeta raíz', { vehicleDirName, vehicleRoot });
        return;
    }

    const rotativoRecords = loadRotativoRecords(rotativoDir);
    const gpsRecords = loadGpsRecords(gpsDir);

    if (gpsRecords.length === 0) {
        logger.warn('⚠️ Vehículo sin registros GPS válidos', { vehicleDirName });
        return;
    }

    const samples = synchronizeSamples(gpsRecords, rotativoRecords);
    const metrics = accumulateMetrics(samples, rotativoRecords);

    const payload = {
        schemaVersion: '3.0.0',
        generadoEn: formatDateTimeLocal(new Date()),
        vehicleId: vehicleDirName,
        totals: {
            muestras: samples.length,
            rotativoMedido: samples.filter((sample) => sample.rotativoMeasured).length,
            archivosGps: fs.existsSync(gpsDir) ? fs.readdirSync(gpsDir).length : 0,
            archivosRotativo: fs.existsSync(rotativoDir) ? fs.readdirSync(rotativoDir).length : 0
        },
        rotativoMeasuredRatio: metrics.rotativoMeasuredRatio,
        rotativoMeasuredRatioByKey: metrics.rotativoMeasuredRatioByKey,
        offlineDurationMaxMin: metrics.offlineDurationMaxMin,
        offlineEventsCount: metrics.offlineEventsCount,
        gpsGapCountOver5Min: metrics.gapsOverFiveCount,
        resumen: metrics.resumen
    };

    ensureDirectory(OUTPUT_DIR);
    const outputPath = path.join(OUTPUT_DIR, `auditoria_independiente_${vehicleDirName}.json`);
    fs.writeFileSync(outputPath, JSON.stringify(payload, null, 2), 'utf8');
    logger.info('✅ Auditoría independiente generada', { vehicleId: vehicleDirName, outputPath });
}

function parseVehicleFilters(): Set<string> | null {
    const vehicleArg = process.argv.find((value) => value.startsWith('--vehicle='));
    if (!vehicleArg) {
        return null;
    }
    const value = vehicleArg.split('=').slice(1).join('=');
    if (!value) {
        return null;
    }
    return new Set(
        value
            .split(',')
            .map((item) => item.trim())
            .filter((item) => item.length > 0)
    );
}

function main(): void {
    logger.info('🚀 Iniciando auditoría independiente de datos vs aplicación');

    if (!fs.existsSync(CMADRID_ROOT)) {
        logger.error('❌ Carpeta de datos no encontrada', { CMADRID_ROOT });
        process.exitCode = 1;
        return;
    }

    const filters = parseVehicleFilters();
    const vehicleDirs = fs.readdirSync(CMADRID_ROOT).filter((entry) => {
        const fullPath = path.join(CMADRID_ROOT, entry);
        return fs.statSync(fullPath).isDirectory();
    });

    if (vehicleDirs.length === 0) {
        logger.warn('⚠️ No se encontraron vehículos en la fuente de datos');
        return;
    }

    let processed = 0;
    for (const dirName of vehicleDirs) {
        if (filters && !filters.has(dirName)) {
            continue;
        }
        auditVehicle(dirName);
        processed += 1;
    }

    if (processed === 0 && filters) {
        logger.warn('⚠️ No se encontraron vehículos que coincidan con el filtro', { filters: Array.from(filters) });
    }
}

if (require.main === module) {
    main();
}


