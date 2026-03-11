import * as fs from 'fs';
import * as path from 'path';

const { logger } = require('../utils/logger');

interface CombinedRecord {
    timestamp: string;
    sessionId: number | null;
    rotativoState: number | null;
    rotativoOn: boolean;
    rotativoConfidence: string;
    latitude: number | null;
    longitude: number | null;
    speedKmh: number | null;
    geofence: string | null;
    movement: string;
    recommendedKey: string;
    sourceFile?: string;
}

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
    sourceFile: string;
}

interface ReportData {
    vehicleId: string;
    samples?: CombinedRecord[];
    rotativoRaw?: RotativoRecord[];
    gpsRaw?: GpsRecord[];
}

const VEHICLES = ['DOBACK023', 'DOBACK027', 'DOBACK028'];
const ROTATIVO_STATE_HOLD_MS_ON = 5 * 60 * 1000; // 5 minutos
const ROTATIVO_STATE_HOLD_MS_OFF = 12 * 60 * 60 * 1000; // 12 horas

function getRotativoStateHoldMs(state: number): number {
    return state > 0 ? ROTATIVO_STATE_HOLD_MS_ON : ROTATIVO_STATE_HOLD_MS_OFF;
}

function parseDateTime(dateStr: string): Date {
    const parts = dateStr.split(' ');
    if (parts.length !== 2) {
        throw new Error(`Formato de fecha inválido: ${dateStr}`);
    }
    const [datePart, timePart] = parts;
    const [day, month, year] = datePart.split('/').map(Number);
    const [hour, minute, second] = timePart.split(':').map(Number);
    return new Date(year, month - 1, day, hour, minute, second);
}

function analyzeUnclassifiedDetailed(vehicleId: string, maxSamples: number = 20): void {
    const reportPath = path.join(
        process.cwd(),
        'temp',
        'analisis',
        'geocercas-rotativo-gps',
        vehicleId,
        `reporte_geocercas_rotativo_gps_${vehicleId}.json`
    );

    if (!fs.existsSync(reportPath)) {
        logger.info(`❌ No se encontró el reporte para ${vehicleId}`);
        return;
    }

    const reportData: ReportData = JSON.parse(fs.readFileSync(reportPath, 'utf-8'));
    const samples = reportData.samples || [];
    const rotativoRaw = (reportData.rotativoRaw || []).map((r) => ({
        ...r,
        timestamp: parseDateTime(r.timestamp as any)
    }));
    const gpsRaw = (reportData.gpsRaw || []).map((g) => ({
        ...g,
        timestamp: parseDateTime(g.timestamp as any)
    }));

    const unclassified = samples.filter((s) => s.recommendedKey === 'sin_clasificar').slice(0, maxSamples);

    logger.info(`\n${'='.repeat(100)}`);
    logger.info(`📊 ${vehicleId} - Análisis detallado de muestras sin clasificar`);
    logger.info(`${'='.repeat(100)}`);
    logger.info(`Total sin clasificar: ${samples.filter((s) => s.recommendedKey === 'sin_clasificar').length.toLocaleString()}`);
    logger.info(`Analizando primeras ${unclassified.length} muestras:\n`);

    for (let i = 0; i < unclassified.length; i++) {
        const sample = unclassified[i];
        const sampleTime = parseDateTime(sample.timestamp);

        logger.info(`\n${i + 1}. Muestra: ${sample.timestamp}`);
        const gpsStatus = sample.latitude !== null && sample.longitude !== null 
            ? `✅ (${sample.latitude.toFixed(6)}, ${sample.longitude.toFixed(6)})` 
            : '❌';
        logger.info(`   GPS: ${gpsStatus}`);
        const rotativoStatus = sample.rotativoState !== null 
            ? `✅ ${sample.rotativoState}` 
            : `❌ null (${sample.rotativoConfidence})`;
        logger.info(`   Rotativo: ${rotativoStatus}`);
        logger.info(`   Sesión: ${sample.sessionId ?? 'null'}`);

        // Buscar registros de rotativo cercanos
        const nearbyRotativo = rotativoRaw
            .map((r) => ({
                record: r,
                diffMs: Math.abs(r.timestamp.getTime() - sampleTime.getTime())
            }))
            .filter((r) => r.diffMs <= getRotativoStateHoldMs(r.record.state))
            .sort((a, b) => a.diffMs - b.diffMs)
            .slice(0, 3);

        if (nearbyRotativo.length > 0) {
            logger.info(`   ⚠️  Registros de rotativo cercanos encontrados (pero no asignados):`);
            for (const nr of nearbyRotativo) {
                const holdMs = getRotativoStateHoldMs(nr.record.state);
                const diffSec = nr.diffMs / 1000;
                logger.info(`      - ${nr.record.timestamp.toLocaleString('es-ES')} | Estado: ${nr.record.state} | Diferencia: ${diffSec.toFixed(1)}s (hold: ${holdMs / 1000}s) | Archivo: ${nr.record.sourceFile}`);
            }
        } else {
            // Buscar el más cercano sin importar la ventana
            const closestRotativo = rotativoRaw
                .map((r) => ({
                    record: r,
                    diffMs: Math.abs(r.timestamp.getTime() - sampleTime.getTime())
                }))
                .sort((a, b) => a.diffMs - b.diffMs)[0];

            if (closestRotativo) {
                const diffSec = closestRotativo.diffMs / 1000;
                const holdMs = getRotativoStateHoldMs(closestRotativo.record.state);
                logger.info(`   📍 Rotativo más cercano (fuera de ventana):`);
                logger.info(`      - ${closestRotativo.record.timestamp.toLocaleString('es-ES')} | Estado: ${closestRotativo.record.state} | Diferencia: ${diffSec.toFixed(1)}s (hold: ${holdMs / 1000}s) | Archivo: ${closestRotativo.record.sourceFile}`);
            } else {
                logger.info(`   ❌ No se encontraron registros de rotativo en absoluto`);
            }
        }

        // Buscar registros GPS cercanos
        const nearbyGps = gpsRaw
            .filter((g) => Math.abs(g.timestamp.getTime() - sampleTime.getTime()) <= 5000)
            .slice(0, 2);

        if (nearbyGps.length > 0) {
            logger.info(`   📡 GPS cercanos:`);
            for (const ng of nearbyGps) {
                const diffSec = Math.abs(ng.timestamp.getTime() - sampleTime.getTime()) / 1000;
                logger.info(`      - ${ng.timestamp.toLocaleString('es-ES')} | (${ng.latitude?.toFixed(6) ?? 'null'}, ${ng.longitude?.toFixed(6) ?? 'null'}) | Diferencia: ${diffSec.toFixed(1)}s | Archivo: ${ng.sourceFile}`);
            }
        }
    }

    logger.info(`\n${'='.repeat(100)}\n`);
}

logger.info('🔍 Revisión manual detallada de muestras "sin clasificar"\n');

for (const vehicleId of VEHICLES) {
    analyzeUnclassifiedDetailed(vehicleId, 10);
}

logger.info('✅ Revisión completada');

