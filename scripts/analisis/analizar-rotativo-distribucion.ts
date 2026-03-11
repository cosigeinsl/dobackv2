import * as fs from 'fs';
import * as path from 'path';

const { logger } = require('../utils/logger');

interface RotativoEntry {
    timestamp: Date;
    state: number;
    sessionId: number;
    sourceFile: string;
}

interface CombinedEntry {
    timestamp: string;
    sessionId: number | null;
    rotativoState: number | null;
    rotativoConfidence: 'measured' | 'inferred' | 'held' | 'missing';
    recommendedKey: string;
}

const BASE_DIR = path.join(
    process.cwd(),
    'temp',
    'analisis',
    'geocercas-rotativo-gps'
);

function parseDateTime(dateStr: string): Date {
    const [datePart, timePart] = dateStr.split(' ');
    if (!datePart || !timePart) {
        throw new Error(`Formato inválido: ${dateStr}`);
    }
    const [day, month, year] = datePart.split('/').map(Number);
    const [hour, minute, second] = timePart.split(':').map(Number);
    return new Date(year, month - 1, day, hour, minute, second);
}

function loadRotativoRaw(vehicleId: string): RotativoEntry[] {
    const filePath = path.join(
        BASE_DIR,
        vehicleId,
        `reporte_geocercas_rotativo_gps_${vehicleId}.json`
    );
    const content = fs.readFileSync(filePath, 'utf-8');
    const json = JSON.parse(content);
    const raw: RotativoEntry[] = (json.rotativoRaw ?? []).map((entry: any) => ({
        timestamp: parseDateTime(entry.timestamp),
        state: entry.state,
        sessionId: entry.sessionId,
        sourceFile: entry.sourceFile
    }));
    return raw;
}

function loadCombined(vehicleId: string): CombinedEntry[] {
    const filePath = path.join(
        BASE_DIR,
        vehicleId,
        `reporte_geocercas_rotativo_gps_${vehicleId}.json`
    );
    const content = fs.readFileSync(filePath, 'utf-8');
    const json = JSON.parse(content);
    const combined: CombinedEntry[] = (json.samples ?? []).map((entry: any) => ({
        timestamp: entry.timestamp,
        sessionId: entry.sessionId ?? null,
        rotativoState: entry.rotativoState,
        rotativoConfidence: entry.rotativoConfidence,
        recommendedKey: entry.recommendedKey
    }));
    return combined;
}

function summarizeRotativoRaw(entries: RotativoEntry[]): Record<number, number> {
    const counts: Record<number, number> = {};
    for (const entry of entries) {
        counts[entry.state] = (counts[entry.state] ?? 0) + 1;
    }
    return counts;
}

function summarizeCombined(
    entries: CombinedEntry[]
): {
    byState: Record<string, number>;
    byConfidence: Record<string, number>;
    missingWithKey: Record<string, number>;
} {
    const byState: Record<string, number> = {};
    const byConfidence: Record<string, number> = {};
    const missingWithKey: Record<string, number> = {};

    for (const entry of entries) {
        const stateKey =
            entry.rotativoState === null ? 'null' : entry.rotativoState.toString();
        byState[stateKey] = (byState[stateKey] ?? 0) + 1;

        byConfidence[entry.rotativoConfidence] =
            (byConfidence[entry.rotativoConfidence] ?? 0) + 1;

        if (entry.rotativoState === null) {
            missingWithKey[entry.recommendedKey] =
                (missingWithKey[entry.recommendedKey] ?? 0) + 1;
        }
    }

    return { byState, byConfidence, missingWithKey };
}

function formatCounts(counts: Record<string | number, number>): string {
    const entries = Object.entries(counts);
    if (entries.length === 0) {
        return '   (sin datos)';
    }
    return entries
        .map(([key, value]) => `   ${key}: ${value.toLocaleString()}`)
        .join('\n');
}

function analyzeVehicle(vehicleId: string): void {
    logger.info('\n' + '='.repeat(100));
    logger.info(`📊 Distribución rotativo – ${vehicleId}`);
    logger.info('='.repeat(100));

    const rotativoRaw = loadRotativoRaw(vehicleId);
    const combined = loadCombined(vehicleId);

    logger.info(`Total lecturas rotativo brutas: ${rotativoRaw.length.toLocaleString()}`);
    logger.info('Por estado en rotativoRaw:');
    logger.info(formatCounts(summarizeRotativoRaw(rotativoRaw)));

    logger.info('\nTotal muestras combinadas: ' + combined.length.toLocaleString());
    const combinedSummary = summarizeCombined(combined);
    logger.info('Rotativo en muestras combinadas, por estado:');
    logger.info(formatCounts(combinedSummary.byState));

    logger.info('\nConfianza rotativo en combinadas:');
    logger.info(formatCounts(combinedSummary.byConfidence));

    if (Object.keys(combinedSummary.missingWithKey).length > 0) {
        logger.info('\nSin rotativo (state=null) repartido por clave recomendada:');
        logger.info(formatCounts(combinedSummary.missingWithKey));
    }
}

const vehicles = process.argv.slice(2);
if (vehicles.length === 0) {
    logger.error(
        'Uso: npx ts-node scripts/analisis/analizar-rotativo-distribucion.ts <vehiculo1> [vehiculo2 ...]'
    );
    process.exit(1);
}

for (const vehicleId of vehicles) {
    analyzeVehicle(vehicleId);
}

