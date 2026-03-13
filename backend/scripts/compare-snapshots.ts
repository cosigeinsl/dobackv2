/**
 * Compara dos snapshots JSON (ANTES vs DESPUÉS) de snapshot-org-cmadrid
 *
 * Uso:
 *   npx ts-node --transpile-only scripts/compare-snapshots.ts reports/snapshot-ANTES.json reports/snapshot-DESPUES.json
 */

import * as fs from 'fs';
import * as path from 'path';

const args = process.argv.slice(2);
const beforePath = args[0];
const afterPath = args[1];

if (!beforePath || !afterPath) {
    console.error('Uso: npx ts-node scripts/compare-snapshots.ts <snapshot-ANTES.json> <snapshot-DESPUES.json>');
    process.exit(1);
}

function loadJson(p: string): any {
    const abs = path.isAbsolute(p) ? p : path.join(process.cwd(), p);
    if (!fs.existsSync(abs)) {
        console.error(`Archivo no encontrado: ${abs}`);
        process.exit(1);
    }
    return JSON.parse(fs.readFileSync(abs, 'utf-8'));
}

const before = loadJson(beforePath);
const after = loadJson(afterPath);

console.log('\n📊 COMPARACIÓN DE SNAPSHOTS');
console.log('='.repeat(60));
console.log(`ANTES:  ${before.timestamp} | ${before.organization?.name}`);
console.log(`DESPUÉS: ${after.timestamp} | ${after.organization?.name}`);
console.log('='.repeat(60));

const summaryKeys = [
    'sessions', 'vehicles', 'stabilityMeasurements', 'gpsMeasurements',
    'rotativoMeasurements', 'stabilityEvents', 'speedViolations',
    'operationalSegments', 'geofenceEvents', 'advancedVehicleKPIs',
    'ingestionJobs', 'pendingOrFailedJobs'
];

console.log('\n📈 SUMMARY (diferencias)');
for (const k of summaryKeys) {
    const b = (before.summary as any)?.[k];
    const a = (after.summary as any)?.[k];
    if (b === undefined && a === undefined) continue;
    const diff = typeof a === 'number' && typeof b === 'number' ? a - b : '-';
    const sign = typeof diff === 'number' ? (diff > 0 ? '+' : '') : '';
    console.log(`   ${k}: ${b ?? '-'} → ${a ?? '-'} (${sign}${diff})`);
}

console.log('\n⚠️ ANOMALÍAS');
console.log('   ANTES:', before.anomalies?.length ?? 0, before.anomalies?.slice(0, 5) || []);
console.log('   DESPUÉS:', after.anomalies?.length ?? 0, after.anomalies?.slice(0, 5) || []);

const beforeFailed = (before as any).failedJobsDetail?.length ?? 0;
const afterFailed = (after as any).failedJobsDetail?.length ?? 0;
console.log('\n📋 Jobs PENDING/FAILED');
console.log(`   ANTES: ${beforeFailed} | DESPUÉS: ${afterFailed}`);

console.log('\n✅ Comparación completada\n');
