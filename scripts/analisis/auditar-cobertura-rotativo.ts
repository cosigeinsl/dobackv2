import * as fs from 'fs';
import * as path from 'path';

const { logger } = require('../utils/logger');

interface CombinedSample {
    rotativoConfidence: 'measured' | 'held' | 'inferred' | 'missing';
    rotativoState: number | null;
    recommendedKey: string;
}

interface RotativoRawEntry {
    state: number;
}

interface VehicleReport {
    samples?: CombinedSample[];
    rotativoRaw?: RotativoRawEntry[];
}

const REPORTS_DIR = path.join(
    process.cwd(),
    'temp',
    'analisis',
    'geocercas-rotativo-gps'
);

const VEHICLES = process.argv.slice(2);

if (VEHICLES.length === 0) {
    logger.error('Uso: npx ts-node scripts/analisis/auditar-cobertura-rotativo.ts <vehiculo1> [vehiculo2 ...]');
    process.exit(1);
}

function loadReport(vehicleId: string): VehicleReport {
    const filePath = path.join(
        REPORTS_DIR,
        vehicleId,
        `reporte_geocercas_rotativo_gps_${vehicleId}.json`
    );
    if (!fs.existsSync(filePath)) {
        throw new Error(`No se encontró el reporte para ${vehicleId} (${filePath})`);
    }
    return JSON.parse(fs.readFileSync(filePath, 'utf8')) as VehicleReport;
}

function formatPercent(value: number, decimals = 1): string {
    return `${(value * 100).toFixed(decimals)} %`;
}

function analyzeVehicle(vehicleId: string): void {
    const report = loadReport(vehicleId);
    const samples = report.samples ?? [];
    const totalSamples = samples.length;

    const countsByConfidence: Record<string, number> = {
        measured: 0,
        held: 0,
        inferred: 0,
        missing: 0
    };

    for (const sample of samples) {
        countsByConfidence[sample.rotativoConfidence] =
            (countsByConfidence[sample.rotativoConfidence] ?? 0) + 1;
    }

    const measuredRatio = totalSamples > 0 ? countsByConfidence.measured / totalSamples : 0;

    const countsByKey: Record<string, { total: number; measured: number }> = {};
    for (const sample of samples) {
        if (!countsByKey[sample.recommendedKey]) {
            countsByKey[sample.recommendedKey] = { total: 0, measured: 0 };
        }
        countsByKey[sample.recommendedKey].total += 1;
        if (sample.rotativoConfidence === 'measured') {
            countsByKey[sample.recommendedKey].measured += 1;
        }
    }

    const rawEntries = report.rotativoRaw ?? [];
    const rawCounts: Record<number, number> = {};
    for (const entry of rawEntries) {
        rawCounts[entry.state] = (rawCounts[entry.state] ?? 0) + 1;
    }

    logger.info('='.repeat(80));
    logger.info(`📊 Cobertura rotativo – ${vehicleId}`);
    logger.info('='.repeat(80));
    logger.info(`Muestras combinadas: ${totalSamples.toLocaleString('es-ES')}`);
    logger.info('Distribución por confianza:');
    for (const [confidence, count] of Object.entries(countsByConfidence)) {
        const ratio = totalSamples > 0 ? count / totalSamples : 0;
        logger.info(`  ${confidence.padEnd(8)}: ${count.toLocaleString('es-ES')} (${formatPercent(ratio)})`);
    }
    logger.info(`Cobertura medida (global): ${formatPercent(measuredRatio, 1)}`);

    if (Object.keys(countsByKey).length > 0) {
        logger.info('\nCobertura por clave:');
        for (const [key, { total, measured }] of Object.entries(countsByKey)) {
            const ratio = total > 0 ? measured / total : 0;
            logger.info(
                `  ${key.padEnd(12)} · total ${total.toLocaleString('es-ES').padStart(8)} · medido ${measured
                    .toLocaleString('es-ES')
                    .padStart(8)} · cobertura ${formatPercent(ratio, 1)}`
            );
        }
    }

    if (rawEntries.length > 0) {
        logger.info('\nEstados presentes en rotativoRaw:');
        for (const [state, count] of Object.entries(rawCounts)) {
            logger.info(`  estado ${state}: ${count.toLocaleString('es-ES')} lecturas`);
        }
    } else {
        logger.info('\nrotativoRaw: sin datos en el reporte');
    }
}

try {
    for (const vehicleId of VEHICLES) {
        analyzeVehicle(vehicleId);
    }
} catch (error) {
    logger.error('Error en la auditoría:', (error as Error).message);
    process.exit(1);
}

