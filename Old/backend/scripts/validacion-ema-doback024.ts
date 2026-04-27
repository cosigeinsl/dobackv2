/**
 * Validación: efecto del suavizado EMA sobre episodios del vehículo 11.11 (DOBACK024)
 * Compara RAW vs EMA(5) para verificar que la tasa quede en rango 1-7 inc/h
 */
import * as dotenv from 'dotenv';
import * as path from 'path';
dotenv.config({ path: path.join(__dirname, '../.env') });
dotenv.config({ path: path.join(__dirname, '../../.env') });

import { prisma } from '../src/lib/prisma';
import { dataCorrelationService } from '../src/services/DataCorrelationService';
import { getDefaultLens } from '../src/services/LensService';
import { applySISmoothing, buildEpisodes } from '../src/services/EventDetectorWithGPS';

const DEFAULT_MIN_SAMPLES = 3;
const ORG_ID = '9d91c088-5941-40d7-8ff0-7bcd104fd563';
const SAMPLE_SESSIONS = 30;

async function runValidation(vehicleId: string, vehicleName: string) {
    const sessions = await prisma.session.findMany({
        where: {
            vehicleId,
            startTime: { gte: new Date('2025-10-01'), lt: new Date('2026-03-01') }
        },
        select: { id: true, startTime: true },
        orderBy: { startTime: 'desc' },
        take: SAMPLE_SESSIONS
    });

    if (sessions.length === 0) return null;

    const lens = await getDefaultLens(ORG_ID);
    const lensConfig = lens.config as any;
    const minSamples = lensConfig?.rules?.minSamples ?? DEFAULT_MIN_SAMPLES;

    let totalRaw = 0;
    const totalsByWindow: Record<number, number> = { 5: 0, 7: 0, 8: 0 };
    let totalDriveSeconds = 0;

    for (const session of sessions) {
        try {
            const result = await dataCorrelationService.correlacionarSesion(session.id);
            const { estabilidadConGPS = [], estabilidadSinGPS = [] } = result;

            const conGPS = Array.isArray(estabilidadConGPS) ? estabilidadConGPS : [];
            const sinGPS = Array.isArray(estabilidadSinGPS) ? estabilidadSinGPS : [];

            // Formato para buildEpisodes: { timestamp, si, ... }
            const toMuestra = (m: any) => ({
                ...m,
                timestamp: m.timestamp instanceof Date ? m.timestamp : new Date(m.timestamp),
                si: Number(m.si)
            });

            const rawCon = conGPS.map(toMuestra).sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime());
            const rawSin = sinGPS.map(toMuestra).sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime());

            const rawEpCon = buildEpisodes(rawCon, lens).filter(e => e.samples.length >= minSamples);
            const rawEpSin = buildEpisodes(rawSin, lens).filter(e => e.samples.length >= minSamples);
            const rawCount = rawEpCon.length + rawEpSin.length;
            totalRaw += rawCount;

            for (const w of [5, 7, 8]) {
                const smoothCon = applySISmoothing(rawCon, w);
                const smoothSin = applySISmoothing(rawSin, w);
                const smoothEpCon = buildEpisodes(smoothCon, lens).filter(e => e.samples.length >= minSamples);
                const smoothEpSin = buildEpisodes(smoothSin, lens).filter(e => e.samples.length >= minSamples);
                totalsByWindow[w] += smoothEpCon.length + smoothEpSin.length;
            }

            const sessionInfo = await prisma.session.findUnique({
                where: { id: session.id },
                select: { startTime: true, endTime: true }
            });
            const durMs = sessionInfo?.endTime && sessionInfo?.startTime
                ? new Date(sessionInfo.endTime).getTime() - new Date(sessionInfo.startTime).getTime()
                : 0;
            totalDriveSeconds += Math.max(0, durMs / 1000);
        } catch (e) {
            console.warn(`Error sesión ${session.id}:`, (e as Error).message);
        }
    }

    const totalHours = totalDriveSeconds / 3600;
    return { vehicleName, sessions: sessions.length, totalHours, totalRaw, totalsByWindow };
}

async function main() {
    const vehicles = await prisma.vehicle.findMany({
        where: { organizationId: ORG_ID, name: { in: ['11.11', '41.11'] } },
        select: { id: true, name: true }
    });
    const v1111 = vehicles.find(v => v.name === '11.11');
    const v4111 = vehicles.find(v => v.name === '41.11');
    if (!v1111 || !v4111) {
        console.error('Vehículos no encontrados');
        process.exit(1);
    }

    console.log('=== VALIDACIÓN EMA: 11.11 (anómalo) vs 41.11 (control) ===\n');

    process.stdout.write('11.11... ');
    const res1111 = await runValidation(v1111.id, '11.11');
    console.log('ok');
    process.stdout.write('41.11... ');
    const res4111 = await runValidation(v4111.id, '41.11');
    console.log('ok\n');

    function printResult(r: NonNullable<Awaited<ReturnType<typeof runValidation>>>) {
        const h = r.totalHours;
        console.log(`--- ${r.vehicleName} (${r.sessions} sesiones, ${h.toFixed(1)}h) ---`);
        console.log(`RAW: ${r.totalRaw} → ${(r.totalRaw / h).toFixed(1)} inc/h`);
        for (const w of [5, 7, 8]) {
            const cnt = r.totalsByWindow[w];
            const reduc = r.totalRaw > 0 ? (((r.totalRaw - cnt) / r.totalRaw) * 100).toFixed(1) : '0';
            console.log(`EMA(${w}): ${cnt} → ${(cnt / h).toFixed(1)} inc/h (reducción ${reduc}%)`);
        }
    }

    if (res1111) printResult(res1111);
    if (res4111) printResult(res4111);

    if (res1111 && res4111) {
        const reduc1111 = ((res1111.totalRaw - res1111.totalsByWindow[7]) / res1111.totalRaw) * 100;
        const abs1111 = res1111.totalRaw - res1111.totalsByWindow[7];
        const reduc4111 = ((res4111.totalRaw - res4111.totalsByWindow[7]) / res4111.totalRaw) * 100;
        const abs4111 = res4111.totalRaw - res4111.totalsByWindow[7];
        console.log('\n--- CERTEZA ---');
        console.log(`EMA(7) reduce 11.11: ${reduc1111.toFixed(1)}% (${abs1111} episodios menos)`);
        console.log(`EMA(7) reduce 41.11: ${reduc4111.toFixed(1)}% (${abs4111} episodios menos)`);
        if (abs4111 <= 5 && abs1111 > 30) {
            console.log('\n✅ Efecto selectivo: 41.11 pierde ≤5 episodios (negligible). 11.11 pierde >30 (ruido real).');
            console.log('   No es suposición: el suavizado solo impacta donde hay ruido.');
        } else if (abs4111 > 20) {
            console.log('\n⚠️ EMA(7) elimina >20 episodios del 41.11. Revisar si son falsos positivos o sobre-suavizado.');
        }
    }
    await prisma.$disconnect();
}

main().catch(e => { console.error(e); process.exit(1); });
