import * as fs from 'fs';
import * as path from 'path';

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
}

interface ReportData {
    vehicleId: string;
    samples?: CombinedRecord[];
}

const VEHICLES = ['DOBACK023', 'DOBACK027', 'DOBACK028'];

function analyzeUnclassified(vehicleId: string): void {
    const reportPath = path.join(
        process.cwd(),
        'temp',
        'analisis',
        'geocercas-rotativo-gps',
        vehicleId,
        `reporte_geocercas_rotativo_gps_${vehicleId}.json`
    );

    if (!fs.existsSync(reportPath)) {
        console.log(`❌ No se encontró el reporte para ${vehicleId}`);
        return;
    }

    const reportData: ReportData = JSON.parse(fs.readFileSync(reportPath, 'utf-8'));
    const samples = reportData.samples || [];

    const unclassified = samples.filter((s) => s.recommendedKey === 'sin_clasificar');

    console.log(`\n📊 ${vehicleId}:`);
    console.log(`   Total muestras: ${samples.length.toLocaleString()}`);
    console.log(`   Sin clasificar: ${unclassified.length.toLocaleString()} (${((unclassified.length / samples.length) * 100).toFixed(2)}%)`);

    // Análisis por causa
    const byCause = {
        sinRotativo: 0,
        sinGPS: 0,
        sinAmbos: 0,
        conAmbosPeroSinGeocerca: 0
    };

    const examples: Array<{
        timestamp: string;
        cause: string;
        rotativoState: number | null;
        rotativoConfidence: string;
        hasCoords: boolean;
    }> = [];

    for (const sample of unclassified) {
        const hasRotativo = sample.rotativoState !== null;
        const hasGPS = sample.latitude !== null && sample.longitude !== null;

        if (!hasRotativo && !hasGPS) {
            byCause.sinAmbos += 1;
            if (examples.length < 5 && examples.every((e) => e.cause !== 'sinAmbos')) {
                examples.push({
                    timestamp: sample.timestamp,
                    cause: 'sinAmbos',
                    rotativoState: sample.rotativoState,
                    rotativoConfidence: sample.rotativoConfidence,
                    hasCoords: hasGPS
                });
            }
        } else if (!hasRotativo) {
            byCause.sinRotativo += 1;
            if (examples.length < 10 && examples.every((e) => e.cause !== 'sinRotativo')) {
                examples.push({
                    timestamp: sample.timestamp,
                    cause: 'sinRotativo',
                    rotativoState: sample.rotativoState,
                    rotativoConfidence: sample.rotativoConfidence,
                    hasCoords: hasGPS
                });
            }
        } else if (!hasGPS) {
            byCause.sinGPS += 1;
            if (examples.length < 10 && examples.every((e) => e.cause !== 'sinGPS')) {
                examples.push({
                    timestamp: sample.timestamp,
                    cause: 'sinGPS',
                    rotativoState: sample.rotativoState,
                    rotativoConfidence: sample.rotativoConfidence,
                    hasCoords: hasGPS
                });
            }
        } else {
            byCause.conAmbosPeroSinGeocerca += 1;
            if (examples.length < 10 && examples.every((e) => e.cause !== 'conAmbosPeroSinGeocerca')) {
                examples.push({
                    timestamp: sample.timestamp,
                    cause: 'conAmbosPeroSinGeocerca',
                    rotativoState: sample.rotativoState,
                    rotativoConfidence: sample.rotativoConfidence,
                    hasCoords: hasGPS
                });
            }
        }
    }

    console.log(`\n   📋 Desglose por causa:`);
    console.log(`      Sin rotativo: ${byCause.sinRotativo.toLocaleString()}`);
    console.log(`      Sin GPS: ${byCause.sinGPS.toLocaleString()}`);
    console.log(`      Sin ambos: ${byCause.sinAmbos.toLocaleString()}`);
    console.log(`      Con ambos pero sin geocerca: ${byCause.conAmbosPeroSinGeocerca.toLocaleString()}`);

    if (examples.length > 0) {
        console.log(`\n   🔍 Ejemplos (primeros ${examples.length}):`);
        for (const ex of examples.slice(0, 10)) {
            console.log(`      ${ex.timestamp} | ${ex.cause} | rotativo: ${ex.rotativoState ?? 'null'} (${ex.rotativoConfidence}) | GPS: ${ex.hasCoords ? 'Sí' : 'No'}`);
        }
    }

    // Análisis por sesión
    const bySession = new Map<number, number>();
    for (const sample of unclassified) {
        const sid = sample.sessionId ?? 0;
        bySession.set(sid, (bySession.get(sid) || 0) + 1);
    }

    const topSessions = Array.from(bySession.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 5);

    if (topSessions.length > 0) {
        console.log(`\n   📈 Top 5 sesiones con más sin clasificar:`);
        for (const [sessionId, count] of topSessions) {
            console.log(`      Sesión ${sessionId}: ${count.toLocaleString()} muestras`);
        }
    }
}

console.log('🔍 Análisis de muestras "sin clasificar" por vehículo\n');
console.log('='.repeat(80));

for (const vehicleId of VEHICLES) {
    analyzeUnclassified(vehicleId);
}

console.log('\n' + '='.repeat(80));
console.log('✅ Análisis completado');

