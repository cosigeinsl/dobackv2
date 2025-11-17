import * as fs from 'fs';
import * as path from 'path';

interface GpsInterval {
    gapMs: number;
    start: string;
    end: string;
    sessionId: number;
    sourceFile: string;
}

interface VehicleReport {
    gpsIntervals?: GpsInterval[];
}

const REPORT_ROOT = path.join(
    process.cwd(),
    'temp',
    'analisis',
    'geocercas-rotativo-gps'
);

const VEHICLES = process.argv.slice(2);

if (VEHICLES.length === 0) {
    console.error('Uso: npx ts-node scripts/analisis/auditar-huecos-gps.ts <vehiculo1> [vehiculo2 ...]');
    process.exit(1);
}

const WARN_THRESHOLD_MIN = 5;
const CRITICAL_THRESHOLD_MIN = 15;

function loadReport(vehicleId: string): VehicleReport {
    const filePath = path.join(
        REPORT_ROOT,
        vehicleId,
        `reporte_geocercas_rotativo_gps_${vehicleId}.json`
    );
    if (!fs.existsSync(filePath)) {
        throw new Error(`No se encontró el reporte para ${vehicleId}`);
    }
    return JSON.parse(fs.readFileSync(filePath, 'utf8')) as VehicleReport;
}

function analyzeVehicle(vehicleId: string): void {
    const report = loadReport(vehicleId);
    const intervals = report.gpsIntervals ?? [];
    if (intervals.length === 0) {
        console.log('='.repeat(80));
        console.log(`📡 Vehículo ${vehicleId}: sin intervalos GPS`);
        console.log('='.repeat(80));
        return;
    }

    const gaps = intervals
        .filter((interval) => typeof interval.gapMs === 'number' && interval.gapMs > 0)
        .map((interval) => ({
            ...interval,
            gapMinutes: interval.gapMs / 60000
        }))
        .sort((a, b) => b.gapMinutes - a.gapMinutes);

    const totalGaps = gaps.length;
    const warnGaps = gaps.filter((gap) => gap.gapMinutes >= WARN_THRESHOLD_MIN).length;
    const criticalGaps = gaps.filter((gap) => gap.gapMinutes >= CRITICAL_THRESHOLD_MIN).length;
    const maxGap = gaps[0]?.gapMinutes ?? 0;

    console.log('='.repeat(80));
    console.log(`📡 Auditoría GPS – ${vehicleId}`);
    console.log('='.repeat(80));
    console.log(`Intervalos analizados: ${intervals.length.toLocaleString('es-ES')}`);
    console.log(`Gaps totales (>0): ${totalGaps.toLocaleString('es-ES')}`);
    console.log(
        `Gaps ≥ ${WARN_THRESHOLD_MIN} min: ${warnGaps.toLocaleString('es-ES')} · Gaps ≥ ${CRITICAL_THRESHOLD_MIN} min: ${criticalGaps.toLocaleString(
            'es-ES'
        )}`
    );
    console.log(`Hueco máximo: ${maxGap.toFixed(2)} minutos`);

    console.log('\nTop 5 huecos:');
    for (const gap of gaps.slice(0, 5)) {
        console.log(
            `  ${gap.gapMinutes.toFixed(2)} min · sesión ${gap.sessionId} · ${gap.start} → ${gap.end} · archivo ${gap.sourceFile}`
        );
    }
}

try {
    for (const vehicleId of VEHICLES) {
        analyzeVehicle(vehicleId);
    }
} catch (error) {
    console.error('Error en la auditoría:', (error as Error).message);
    process.exit(1);
}

