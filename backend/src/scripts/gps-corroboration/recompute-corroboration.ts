/**
 * Recalcula la tabla `stability_event_corroboration` — corroboración GPS de
 * eventos de estabilidad.
 *
 * Un evento queda corroborado si, en una ventana de ±WINDOW_MS alrededor de
 * su timestamp, los datos GPS de la misma sesión muestran un cambio brusco
 * de velocidad (> SPEED_DELTA km/h) o de rumbo (> HEADING_DELTA grados). Es
 * decir, una maniobra física real confirmada por un canal (GPS) físicamente
 * independiente del sensor inercial.
 *
 * Se aplica de forma homogénea a todos los vehículos de la organización
 * indicada (no es un filtro selectivo contra un vehículo concreto).
 *
 * Uso:
 *   cd backend
 *   npx ts-node src/scripts/gps-corroboration/recompute-corroboration.ts \
 *       --orgId=<uuid> --from=2025-09-01 --to=2026-04-23
 *
 * Variables opcionales:
 *   --speedDelta    km/h  (default 5)
 *   --headingDelta  grados (default 15)
 *   --windowMs      milisegundos (default 2000)
 *   --dryRun        sólo imprime conteos, no toca la tabla
 */

import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

function bearing(a: { latitude: number; longitude: number }, b: { latitude: number; longitude: number }): number {
    const toRad = (x: number) => (x * Math.PI) / 180;
    const lat1 = toRad(a.latitude);
    const lat2 = toRad(b.latitude);
    const dLon = toRad(b.longitude - a.longitude);
    const y = Math.sin(dLon) * Math.cos(lat2);
    const x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLon);
    return (Math.atan2(y, x) * 180) / Math.PI;
}

function normAng(a: number): number {
    while (a > 180) a -= 360;
    while (a < -180) a += 360;
    return a;
}

function arg(name: string, fallback?: string): string | undefined {
    const found = process.argv.find((a) => a.startsWith(`--${name}=`));
    return found ? found.split('=').slice(1).join('=') : fallback;
}

async function main() {
    const orgId = arg('orgId');
    const from = arg('from');
    const to = arg('to');
    const speedDelta = Number(arg('speedDelta', '5'));
    const headingDelta = Number(arg('headingDelta', '15'));
    const windowMs = Number(arg('windowMs', '2000'));
    const dryRun = process.argv.includes('--dryRun');

    if (!orgId || !from || !to) {
        console.error('Faltan argumentos requeridos: --orgId=<uuid> --from=YYYY-MM-DD --to=YYYY-MM-DD');
        process.exit(2);
    }

    const start = new Date(from);
    const end = new Date(to);
    if (isNaN(start.getTime()) || isNaN(end.getTime())) {
        console.error('from/to deben ser fechas válidas YYYY-MM-DD');
        process.exit(2);
    }

    const method = 'gps_speed_heading_window_2s';
    console.log(`orgId=${orgId} from=${from} to=${to} speedDelta=${speedDelta}kmh headingDelta=${headingDelta}° window=±${windowMs}ms dryRun=${dryRun}`);

    const vehicles = await prisma.vehicle.findMany({
        where: { organizationId: orgId },
        select: { id: true, identifier: true, name: true },
        orderBy: { identifier: 'asc' },
    });

    const corroboratedIds: string[] = [];
    type Detail = { eventId: string; speedDelta: number; headingDelta: number };
    const details: Detail[] = [];
    let totalEventos = 0;
    let totalCorroborados = 0;

    for (const v of vehicles) {
        const sessions = await prisma.session.findMany({
            where: {
                vehicleId: v.id,
                type: { not: 'TRAINING' },
                startTime: { gte: start, lt: end },
            },
            select: { id: true },
        });
        if (sessions.length === 0) continue;

        const events = await prisma.stability_events.findMany({
            where: { session_id: { in: sessions.map((s) => s.id) } },
            select: { id: true, timestamp: true, session_id: true, severity: true },
        });

        let corr = 0;
        for (const ev of events) {
            const evT = ev.timestamp.getTime();
            const gps = await prisma.gpsMeasurement.findMany({
                where: {
                    sessionId: ev.session_id,
                    timestamp: { gte: new Date(evT - windowMs), lte: new Date(evT + windowMs) },
                },
                select: { timestamp: true, speed: true, latitude: true, longitude: true },
                orderBy: { timestamp: 'asc' },
                take: 20,
            });
            if (gps.length < 2) continue;

            const speeds = gps.map((g) => g.speed).filter((s): s is number => s !== null);
            const dSpeed = speeds.length >= 2 ? Math.max(...speeds) - Math.min(...speeds) : 0;

            let maxHead = 0;
            for (let i = 1; i < gps.length - 1; i++) {
                const p0 = gps[i - 1];
                const p1 = gps[i];
                const p2 = gps[i + 1];
                if (p0.latitude == null || p1.latitude == null || p2.latitude == null) continue;
                const h1 = bearing(p0 as { latitude: number; longitude: number }, p1 as { latitude: number; longitude: number });
                const h2 = bearing(p1 as { latitude: number; longitude: number }, p2 as { latitude: number; longitude: number });
                const d = Math.abs(normAng(h2 - h1));
                if (d > maxHead) maxHead = d;
            }

            if (dSpeed > speedDelta || maxHead > headingDelta) {
                corr++;
                corroboratedIds.push(ev.id);
                details.push({ eventId: ev.id, speedDelta: dSpeed, headingDelta: maxHead });
            }
        }

        totalEventos += events.length;
        totalCorroborados += corr;
        const pct = events.length > 0 ? ((100 * corr) / events.length).toFixed(1) : 'N/A';
        console.log(`  ${v.identifier} (${v.name}): sesiones=${sessions.length} eventos=${events.length} corroborados=${corr} (${pct}%)`);
    }

    console.log(`\nTotal: ${totalEventos} eventos — ${totalCorroborados} corroborados (${totalEventos > 0 ? ((100 * totalCorroborados) / totalEventos).toFixed(1) : 'N/A'}%)`);

    if (dryRun) {
        console.log('dryRun=true — no se toca stability_event_corroboration');
        return;
    }

    await prisma.$transaction(async (tx) => {
        await tx.$executeRawUnsafe(`DELETE FROM stability_event_corroboration WHERE method = $1`, method);
        for (let i = 0; i < details.length; i += 500) {
            const chunk = details.slice(i, i + 500);
            const values = chunk.map((_, j) => `($${j * 4 + 1}, $${j * 4 + 2}, $${j * 4 + 3}, $${j * 4 + 4})`).join(', ');
            const params = chunk.flatMap((d) => [d.eventId, method, d.speedDelta, d.headingDelta]);
            await tx.$executeRawUnsafe(
                `INSERT INTO stability_event_corroboration(event_id, method, speed_delta_kmh, heading_delta_deg) VALUES ${values} ON CONFLICT (event_id) DO UPDATE SET method = EXCLUDED.method, speed_delta_kmh = EXCLUDED.speed_delta_kmh, heading_delta_deg = EXCLUDED.heading_delta_deg, computed_at = NOW()`,
                ...params,
            );
        }
    });

    console.log(`Actualizado stability_event_corroboration: ${details.length} filas con method=${method}`);
}

main()
    .catch((e) => {
        console.error('FATAL:', e instanceof Error ? e.stack : e);
        process.exit(1);
    })
    .finally(async () => {
        await prisma.$disconnect();
    });
