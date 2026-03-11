import * as fs from 'fs';
import * as path from 'path';

const { logger } = require('../utils/logger');

// ============================================================================
// TIPOS Y CONSTANTES
// ============================================================================

type ClaveType = 'clave1' | 'clave2' | 'clave3' | 'clave5' | 'sin_clasificar';
type MovementStatus = 'moving' | 'stationary';
type RotativoConfidence = 'measured' | 'held' | 'inferred' | 'missing';

interface GpsRecordRaw {
    timestamp: Date;
    sessionId: number;
    latitude: number | null;
    longitude: number | null;
    speedKmh: number | null;
    sourceFile: string;
}

interface RotativoRecordRaw {
    timestamp: Date;
    state: number;
    sessionId: number;
    sourceFile: string;
}

interface ReconstructedSample {
    timestamp: Date;
    sessionId: number | null;
    latitude: number | null;
    longitude: number | null;
    speedKmh: number | null;
    rotativoState: number | null;
    rotativoConfidence: RotativoConfidence;
    geofence: string | null;
    movement: MovementStatus;
    key: ClaveType;
    distanceFromPrevKm: number;
    sourceFile: string;
}

interface KeyMetrics {
    samples: number;
    distanceKm: number;
    durationSeconds: number;
    rotativoOnSamples: number;
}

interface ComparisonResult {
    vehicleId: string;
    key: ClaveType;
    reportMetrics: KeyMetrics;
    reconstructedMetrics: KeyMetrics;
    difference: {
        samples: number;
        distanceKm: number;
        durationSeconds: number;
        rotativoOnSamples: number;
    };
    discrepancies: string[];
}

const CMADRID_ROOT = path.join('backend', 'data', 'datosDoback', 'CMadrid');
const OUTPUT_DIR = path.join('temp', 'analisis', 'geocercas-rotativo-gps');
const MOVEMENT_SPEED_THRESHOLD_KMH = 5;
const STATIONARY_DISTANCE_THRESHOLD_KM = 0.01;
const MAX_REASONABLE_SPEED_KMH = 200;
const MAX_DISTANCE_BETWEEN_POINTS_KM = 0.3;
const ROTATIVO_MATCH_WINDOW_MS = 1 * 1000;
const ROTATIVO_STATE_HOLD_MS_ON = 5 * 60 * 1000;
const ROTATIVO_STATE_HOLD_MS_OFF = 12 * 60 * 60 * 1000;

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

// ============================================================================
// FUNCIONES DE PARSING (copiadas del script principal)
// ============================================================================

function readFileWithFallback(filePath: string): string {
    const encodings: BufferEncoding[] = ['utf8', 'latin1'];
    for (const encoding of encodings) {
        try {
            return fs.readFileSync(filePath, { encoding });
        } catch (error) {
            // Continuar con siguiente encoding
        }
    }
    const buffer = fs.readFileSync(filePath);
    return buffer.toString('utf8');
}

function detectDelimiter(line: string): string {
    if (line.includes(',')) return ',';
    if (line.includes(';')) return ';';
    if (line.includes('\t')) return '\t';
    return ',';
}

function parseDateTime(dateStr: string, timeStr: string): Date | null {
    const dateParts = dateStr.trim().split('/');
    const timeParts = timeStr.trim().split(':');
    if (dateParts.length !== 3 || timeParts.length < 2) return null;
    const day = Number.parseInt(dateParts[0], 10);
    const month = Number.parseInt(dateParts[1], 10) - 1;
    const year = Number.parseInt(dateParts[2], 10);
    const hours = Number.parseInt(timeParts[0], 10);
    const minutes = Number.parseInt(timeParts[1], 10);
    const seconds = timeParts.length > 2 ? Number.parseInt(timeParts[2], 10) : 0;
    if ([day, month, year, hours, minutes, seconds].some((v) => Number.isNaN(v))) return null;
    if (hours > 23 || minutes > 59 || seconds > 59) return null;
    return new Date(year, month, day, hours, minutes, seconds);
}

function parseRotativoTimestamp(value: string): Date | null {
    const [datePart, timePart] = value.split('-');
    if (!datePart || !timePart) return null;
    return parseDateTime(datePart, timePart);
}

function normalizeLatitude(value: string): number | null {
    const num = Number.parseFloat(value.replace(',', '.'));
    if (!Number.isFinite(num)) return null;
    if (num < 35 || num > 45) return null;
    return num;
}

function normalizeLongitude(value: string): number | null {
    const num = Number.parseFloat(value.replace(',', '.'));
    if (!Number.isFinite(num)) return null;
    if (num < -10 || num > 5) return null;
    return num;
}

function normalizeSpeed(value: string): number | null {
    const num = Number.parseFloat(value.replace(',', '.'));
    if (!Number.isFinite(num)) return null;
    if (num < 0 || num > 200) return null;
    return num;
}

function parseRotativoFile(filePath: string): { records: RotativoRecordRaw[]; vehicleId: string | null } {
    const content = readFileWithFallback(filePath);
    const lines = content.split(/\r?\n/).map((l) => l.trim()).filter((l) => l.length > 0);
    const records: RotativoRecordRaw[] = [];
    let currentSession = 0;
    let vehicleId: string | null = null;

    for (const line of lines) {
        if (line.startsWith('ROTATIVO;')) {
            const headerParts = line.split(';');
            if (headerParts.length >= 3) {
                const candidate = headerParts[2]?.trim();
                if (candidate) vehicleId = candidate;
            }
            const sessionMatch = line.match(/Sesión[:=](\d+)/i);
            currentSession = sessionMatch ? Number.parseInt(sessionMatch[1], 10) : 0;
            continue;
        }
        if (line.startsWith('Fecha-Hora') || !line.includes(';')) continue;
        const [timestampRaw, stateRaw] = line.split(';');
        if (!timestampRaw || !stateRaw) continue;
        const timestamp = parseRotativoTimestamp(timestampRaw);
        const state = Number.parseInt(stateRaw, 10);
        if (!timestamp || Number.isNaN(state)) continue;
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

function parseGpsFile(filePath: string): GpsRecordRaw[] {
    const content = readFileWithFallback(filePath);
    const lines = content.split(/\r?\n/);
    const records: GpsRecordRaw[] = [];
    let currentSession = 0;
    let detectedDelimiter: string | null = null;

    for (const rawLine of lines) {
        const line = rawLine.trim();
        if (line.length === 0) continue;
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
        if (parts.length < 10) continue;

        const horaRaspberryRaw = parts[0]?.includes('-') ? parts[0].split('-')[1] : parts[0];
        const fechaRaw = parts[1];
        const latitudRaw = parts[3];
        const longitudRaw = parts[4];
        const speedRaw = parts[9] ?? '';

        const timestamp = parseDateTime(fechaRaw, horaRaspberryRaw);
        if (!timestamp) continue;

        const latitude = normalizeLatitude(latitudRaw);
        const longitude = normalizeLongitude(longitudRaw);
        const speedKmh = normalizeSpeed(speedRaw);

        records.push({
            timestamp,
            sessionId: currentSession,
            latitude,
            longitude,
            speedKmh,
            sourceFile: path.basename(filePath)
        });
    }

    records.sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime());
    return records;
}

// ============================================================================
// FUNCIONES DE CÁLCULO
// ============================================================================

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
        if (intersect) inside = !inside;
    }
    return inside;
}

function findGeofence(latitude: number | null, longitude: number | null): string | null {
    if (latitude === null || longitude === null) return null;
    for (const geofence of GEO_FENCES) {
        if (pointInPolygon(latitude, longitude, geofence.polygon)) {
            return geofence.name;
        }
    }
    return null;
}

function determineMovement(
    speedKmh: number | null,
    distanceKm: number,
    prevLat: number | null,
    prevLon: number | null,
    currLat: number | null,
    currLon: number | null
): MovementStatus {
    if (speedKmh !== null && speedKmh >= MOVEMENT_SPEED_THRESHOLD_KMH) {
        return 'moving';
    }
    if (distanceKm > STATIONARY_DISTANCE_THRESHOLD_KM) {
        return 'moving';
    }
    return 'stationary';
}

function getRotativoStateHoldMs(state: number): number {
    return state > 0 ? ROTATIVO_STATE_HOLD_MS_ON : ROTATIVO_STATE_HOLD_MS_OFF;
}

function findNearestRotativo(
    timestamp: Date,
    rotativoRecords: RotativoRecordRaw[],
    sessionId: number | null
): { record: RotativoRecordRaw; confidence: RotativoConfidence } | null {
    if (rotativoRecords.length === 0) return null;

    const target = timestamp.getTime();
    let best: RotativoRecordRaw | null = null;
    let bestDiff = Number.POSITIVE_INFINITY;
    let bestConfidence: RotativoConfidence = 'missing';

    for (const rotRecord of rotativoRecords) {
        const diff = Math.abs(rotRecord.timestamp.getTime() - target);
        const holdMs = getRotativoStateHoldMs(rotRecord.state);

        if (diff <= holdMs) {
            const preferSameSession = sessionId !== null && rotRecord.sessionId === sessionId;
            const isExactMatch = diff <= ROTATIVO_MATCH_WINDOW_MS;

            if (best === null || diff < bestDiff || (diff === bestDiff && preferSameSession)) {
                best = rotRecord;
                bestDiff = diff;
                bestConfidence = isExactMatch ? 'measured' : 'held';
            }
        }
    }

    if (best === null) return null;
    return { record: best, confidence: bestConfidence };
}

function determineKey(
    geofence: string | null,
    rotativoState: number | null,
    rotativoConfidence: RotativoConfidence,
    speedKmh: number | null
): ClaveType {
    if (geofence) return 'clave1';
    if (rotativoState === null || rotativoConfidence === 'missing') return 'sin_clasificar';
    if (typeof rotativoState === 'number' && rotativoState > 0) {
        // Lógica igual a classifyOperationalKey: usar speedKmh directamente
        if ((speedKmh ?? 0) > MOVEMENT_SPEED_THRESHOLD_KMH) {
            return 'clave2';
        }
        return 'clave3';
    }
    if (rotativoState === 0) return 'clave5';
    return 'sin_clasificar';
}

// ============================================================================
// RECONSTRUCCIÓN DESDE CERO
// ============================================================================

function reconstructFromRaw(
    vehicleId: string,
    gpsRecords: GpsRecordRaw[],
    rotativoRecords: RotativoRecordRaw[]
): ReconstructedSample[] {
    const reconstructed: ReconstructedSample[] = [];
    let lastEffectiveRotativoState: number | null = null;
    let lastEffectiveRotativoTimestamp: Date | null = null;

    for (let i = 0; i < gpsRecords.length; i++) {
        const gps = gpsRecords[i];
        const prevGps = i > 0 ? gpsRecords[i - 1] : null;

        // Buscar rotativo más cercano
        const rotativoMatch = findNearestRotativo(gps.timestamp, rotativoRecords, gps.sessionId);
        let rotativoState: number | null = null;
        let rotativoConfidence: RotativoConfidence = 'missing';

        if (rotativoMatch) {
            rotativoState = rotativoMatch.record.state;
            rotativoConfidence = rotativoMatch.confidence;
            lastEffectiveRotativoState = rotativoState;
            lastEffectiveRotativoTimestamp = gps.timestamp;
        } else if (lastEffectiveRotativoState !== null && lastEffectiveRotativoTimestamp !== null) {
            const timeSinceLastState = gps.timestamp.getTime() - lastEffectiveRotativoTimestamp.getTime();
            const holdMs = getRotativoStateHoldMs(lastEffectiveRotativoState);
            if (timeSinceLastState <= holdMs) {
                rotativoState = lastEffectiveRotativoState;
                rotativoConfidence = 'held';
            } else {
                lastEffectiveRotativoState = null;
                lastEffectiveRotativoTimestamp = null;
            }
        }

        // Calcular distancia desde anterior
        let distanceKm = 0;
        if (
            prevGps &&
            prevGps.latitude !== null &&
            prevGps.longitude !== null &&
            gps.latitude !== null &&
            gps.longitude !== null
        ) {
            const rawDistanceKm = haversineKm(
                prevGps.latitude,
                prevGps.longitude,
                gps.latitude,
                gps.longitude
            );
            const speedCandidate = gps.speedKmh ?? prevGps.speedKmh ?? 0;
            if (rawDistanceKm <= MAX_DISTANCE_BETWEEN_POINTS_KM && speedCandidate <= MAX_REASONABLE_SPEED_KMH) {
                distanceKm = rawDistanceKm;
            }
        }

        // Determinar movimiento
        const movement = determineMovement(
            gps.speedKmh,
            distanceKm,
            prevGps?.latitude ?? null,
            prevGps?.longitude ?? null,
            gps.latitude,
            gps.longitude
        );

        // Encontrar geocerca
        const geofence = findGeofence(gps.latitude, gps.longitude);

        // Determinar clave (usar speedKmh directamente, no movement)
        const key = determineKey(geofence, rotativoState, rotativoConfidence, gps.speedKmh);

        // Solo acumular distancia si misma clave y misma geocerca
        if (i > 0) {
            const prevSample = reconstructed[i - 1];
            if (prevSample.key !== key || prevSample.geofence !== geofence) {
                distanceKm = 0;
            }
        }

        reconstructed.push({
            timestamp: gps.timestamp,
            sessionId: gps.sessionId,
            latitude: gps.latitude,
            longitude: gps.longitude,
            speedKmh: gps.speedKmh,
            rotativoState,
            rotativoConfidence,
            geofence,
            movement,
            key,
            distanceFromPrevKm: distanceKm,
            sourceFile: gps.sourceFile
        });
    }

    return reconstructed;
}

function computeMetricsFromReconstructed(samples: ReconstructedSample[]): Record<ClaveType, KeyMetrics> {
    const metrics: Record<ClaveType, KeyMetrics> = {
        clave1: { samples: 0, distanceKm: 0, durationSeconds: 0, rotativoOnSamples: 0 },
        clave2: { samples: 0, distanceKm: 0, durationSeconds: 0, rotativoOnSamples: 0 },
        clave3: { samples: 0, distanceKm: 0, durationSeconds: 0, rotativoOnSamples: 0 },
        clave5: { samples: 0, distanceKm: 0, durationSeconds: 0, rotativoOnSamples: 0 },
        sin_clasificar: { samples: 0, distanceKm: 0, durationSeconds: 0, rotativoOnSamples: 0 }
    };

    let previous: ReconstructedSample | null = null;

    for (const sample of samples) {
        const key = sample.key;
        const acc = metrics[key];

        acc.samples += 1;

        if (sample.rotativoState === 1) {
            acc.rotativoOnSamples += 1;
        }

        // Lógica igual a computeMetricsFromSamples: acumular duración y distancia
        // para la clave del registro ANTERIOR (previous), no del actual
        if (previous) {
            const deltaMs = sample.timestamp.getTime() - previous.timestamp.getTime();
            if (deltaMs > 0) {
                const deltaSeconds = deltaMs / 1000;
                const prevAcc = metrics[previous.key];
                
                // Duración se acumula para la clave anterior
                prevAcc.durationSeconds += deltaSeconds;

                // Distancia: usar distanceFromPrevKm del sample actual, pero solo si
                // la clave y geocerca no cambian
                let distanceKm = sample.distanceFromPrevKm;

                if (previous.key !== sample.key) {
                    distanceKm = 0;
                } else if (previous.geofence !== sample.geofence) {
                    distanceKm = 0;
                }

                // Distancia se acumula para la clave anterior
                prevAcc.distanceKm += distanceKm;
            }
        }

        previous = sample;
    }

    return metrics;
}

// ============================================================================
// COMPARACIÓN CON REPORTE
// ============================================================================

function loadReportMetrics(vehicleId: string): Record<ClaveType, KeyMetrics> | null {
    const reportPath = path.join(
        OUTPUT_DIR,
        vehicleId,
        `reporte_geocercas_rotativo_gps_${vehicleId}.json`
    );

    if (!fs.existsSync(reportPath)) {
        return null;
    }

    const report = JSON.parse(fs.readFileSync(reportPath, 'utf-8'));
    const metrics: Record<ClaveType, KeyMetrics> = {
        clave1: { samples: 0, distanceKm: 0, durationSeconds: 0, rotativoOnSamples: 0 },
        clave2: { samples: 0, distanceKm: 0, durationSeconds: 0, rotativoOnSamples: 0 },
        clave3: { samples: 0, distanceKm: 0, durationSeconds: 0, rotativoOnSamples: 0 },
        clave5: { samples: 0, distanceKm: 0, durationSeconds: 0, rotativoOnSamples: 0 },
        sin_clasificar: { samples: 0, distanceKm: 0, durationSeconds: 0, rotativoOnSamples: 0 }
    };

    for (const entry of report.resumen || []) {
        const key = entry.clave as ClaveType;
        if (metrics[key] !== undefined) {
            metrics[key] = {
                samples: entry.muestras || 0,
                distanceKm: entry.distanciaKm || 0,
                durationSeconds: entry.duracionSegundos || 0,
                rotativoOnSamples: entry.rotativoEncendido || 0
            };
        }
    }

    return metrics;
}

function compareMetrics(
    vehicleId: string,
    reportMetrics: Record<ClaveType, KeyMetrics>,
    reconstructedMetrics: Record<ClaveType, KeyMetrics>
): ComparisonResult[] {
    const results: ComparisonResult[] = [];
    const keys: ClaveType[] = ['clave1', 'clave2', 'clave3', 'clave5', 'sin_clasificar'];

    for (const key of keys) {
        const report = reportMetrics[key];
        const reconstructed = reconstructedMetrics[key];

        const diff = {
            samples: reconstructed.samples - report.samples,
            distanceKm: reconstructed.distanceKm - report.distanceKm,
            durationSeconds: reconstructed.durationSeconds - report.durationSeconds,
            rotativoOnSamples: reconstructed.rotativoOnSamples - report.rotativoOnSamples
        };

        const discrepancies: string[] = [];

        if (Math.abs(diff.samples) > 0) {
            discrepancies.push(`Muestras: reporte=${report.samples}, reconstruido=${reconstructed.samples}, diferencia=${diff.samples}`);
        }
        if (Math.abs(diff.distanceKm) > 0.01) {
            discrepancies.push(`Distancia: reporte=${report.distanceKm.toFixed(3)} km, reconstruido=${reconstructed.distanceKm.toFixed(3)} km, diferencia=${diff.distanceKm.toFixed(3)} km`);
        }
        if (Math.abs(diff.durationSeconds) > 1) {
            discrepancies.push(`Duración: reporte=${report.durationSeconds.toFixed(1)} s, reconstruido=${reconstructed.durationSeconds.toFixed(1)} s, diferencia=${diff.durationSeconds.toFixed(1)} s`);
        }
        if (Math.abs(diff.rotativoOnSamples) > 0) {
            discrepancies.push(`Rotativo ON: reporte=${report.rotativoOnSamples}, reconstruido=${reconstructed.rotativoOnSamples}, diferencia=${diff.rotativoOnSamples}`);
        }

        results.push({
            vehicleId,
            key,
            reportMetrics: report,
            reconstructedMetrics: reconstructed,
            difference: diff,
            discrepancies
        });
    }

    return results;
}

// ============================================================================
// MAIN
// ============================================================================

function auditVehicle(vehicleId: string): void {
    logger.info(`\n${'='.repeat(80)}`);
    logger.info(`🔍 AUDITORÍA EXHAUSTIVA: ${vehicleId}`);
    logger.info(`${'='.repeat(80)}\n`);

    const vehicleDir = vehicleId.toLowerCase();
    const gpsDir = path.join(CMADRID_ROOT, vehicleDir, 'GPS');
    const rotativoDir = path.join(CMADRID_ROOT, vehicleDir, 'ROTATIVO');

    if (!fs.existsSync(gpsDir) || !fs.existsSync(rotativoDir)) {
        logger.info(`❌ No se encontraron directorios para ${vehicleId}`);
        return;
    }

    // 1. Leer archivos brutos
    logger.info('📂 Leyendo archivos brutos...');
    const gpsFiles = fs.readdirSync(gpsDir).filter(f => f.toLowerCase().endsWith('.txt'));
    const rotativoFiles = fs.readdirSync(rotativoDir).filter(f => f.toLowerCase().endsWith('.txt'));

    logger.info(`   GPS: ${gpsFiles.length} archivos`);
    logger.info(`   ROTATIVO: ${rotativoFiles.length} archivos`);

    let allGpsRecords: GpsRecordRaw[] = [];
    let allRotativoRecords: RotativoRecordRaw[] = [];

    for (const file of gpsFiles) {
        const filePath = path.join(gpsDir, file);
        const records = parseGpsFile(filePath);
        allGpsRecords = allGpsRecords.concat(records);
    }

    for (const file of rotativoFiles) {
        const filePath = path.join(rotativoDir, file);
        const parsed = parseRotativoFile(filePath);
        allRotativoRecords = allRotativoRecords.concat(parsed.records);
    }

    logger.info(`   Total registros GPS: ${allGpsRecords.length.toLocaleString()}`);
    logger.info(`   Total registros ROTATIVO: ${allRotativoRecords.length.toLocaleString()}\n`);

    // 2. Reconstruir desde cero
    logger.info('🔨 Reconstruyendo desde cero...');
    const reconstructed = reconstructFromRaw(vehicleId, allGpsRecords, allRotativoRecords);
    logger.info(`   Muestras reconstruidas: ${reconstructed.length.toLocaleString()}\n`);

    // 3. Calcular métricas reconstruidas
    logger.info('📊 Calculando métricas reconstruidas...');
    const reconstructedMetrics = computeMetricsFromReconstructed(reconstructed);

    // 4. Cargar métricas del reporte
    logger.info('📋 Cargando métricas del reporte...');
    const reportMetrics = loadReportMetrics(vehicleId);
    if (!reportMetrics) {
        logger.info(`❌ No se encontró el reporte para ${vehicleId}`);
        return;
    }

    // 5. Comparar
    logger.info('⚖️  Comparando métricas...\n');
    const comparisons = compareMetrics(vehicleId, reportMetrics, reconstructedMetrics);

    // 6. Mostrar resultados
    for (const comp of comparisons) {
        if (comp.discrepancies.length > 0) {
            logger.info(`\n⚠️  ${comp.key.toUpperCase()}:`);
            logger.info(`   Reporte:      ${comp.reportMetrics.samples.toLocaleString()} muestras, ${comp.reportMetrics.distanceKm.toFixed(3)} km, ${comp.reportMetrics.durationSeconds.toFixed(1)} s`);
            logger.info(`   Reconstruido:  ${comp.reconstructedMetrics.samples.toLocaleString()} muestras, ${comp.reconstructedMetrics.distanceKm.toFixed(3)} km, ${comp.reconstructedMetrics.durationSeconds.toFixed(1)} s`);
            logger.info(`   Diferencias:`);
            for (const disc of comp.discrepancies) {
                logger.info(`      - ${disc}`);
            }
        } else {
            logger.info(`✅ ${comp.key}: Coincide perfectamente`);
        }
    }

    // 7. Resumen
    logger.info(`\n${'='.repeat(80)}`);
    logger.info(`📈 RESUMEN ${vehicleId}:`);
    logger.info(`${'='.repeat(80)}`);
    for (const comp of comparisons) {
        const hasIssues = comp.discrepancies.length > 0;
        const icon = hasIssues ? '⚠️' : '✅';
        logger.info(`${icon} ${comp.key.padEnd(20)} | Reporte: ${comp.reportMetrics.distanceKm.toFixed(3)} km | Reconstruido: ${comp.reconstructedMetrics.distanceKm.toFixed(3)} km | Diff: ${comp.difference.distanceKm.toFixed(3)} km`);
    }
}

// ============================================================================
// EJECUCIÓN
// ============================================================================

const VEHICLES = ['DOBACK023', 'DOBACK027', 'DOBACK028'];

logger.info('🚀 INICIANDO AUDITORÍA EXHAUSTIVA DESDE CERO');
logger.info('='.repeat(80));
logger.info('Este script reconstruye todas las claves desde los archivos brutos');
logger.info('y compara kilómetro por kilómetro con el reporte generado.\n');

for (const vehicleId of VEHICLES) {
    try {
        auditVehicle(vehicleId);
    } catch (error) {
        logger.error(`❌ Error auditando ${vehicleId}:`, error);
    }
}

logger.info(`\n${'='.repeat(80)}`);
logger.info('✅ AUDITORÍA COMPLETADA');
logger.info(`${'='.repeat(80)}\n`);

