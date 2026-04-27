/**
 * Diagnóstico: anomalía vehículo 11.11 en reporte organizacional
 *
 * Compara sesiones, eventos y ratios por vehículo para detectar:
 * - Sesiones duplicadas (mismo vehículo, fechas solapadas)
 * - Eventos por hora de conducción
 * - Distribución de severidad
 *
 * Uso: npx ts-node -r tsconfig-paths/register backend/scripts/diagnostico-vehiculo-11-11.ts
 */

import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

const ORG_NAME = 'CMadrid';
const FROM = '2025-10-01';
const TO = '2026-03-01';

async function main() {
    const org = await prisma.organization.findFirst({
        where: { name: { contains: ORG_NAME, mode: 'insensitive' } },
        select: { id: true, name: true },
    });
    if (!org) {
        console.error('Organización no encontrada:', ORG_NAME);
        process.exit(1);
    }

    const fromDate = new Date(FROM + 'T00:00:00.000Z');
    const toDate = new Date(TO + 'T00:00:00.000Z');

    const vehicles = await prisma.vehicle.findMany({
        where: { organizationId: org.id },
        select: { id: true, name: true, identifier: true },
    });

    console.log('\n=== DIAGNÓSTICO VEHÍCULO 11.11 ===\n');
    console.log(`Organización: ${org.name} (${org.id})`);
    console.log(`Rango: ${FROM} – ${TO}\n`);

    for (const v of vehicles) {
        const sessions = await prisma.session.findMany({
            where: {
                vehicleId: v.id,
                startTime: { lt: toDate },
                endTime: { gt: fromDate },
                type: { not: 'TRAINING' },
            },
            select: {
                id: true,
                startTime: true,
                endTime: true,
                _count: { select: { stability_events: true } },
            },
            orderBy: { startTime: 'asc' },
        });

        const eventCount = sessions.reduce((s, ses) => s + ses._count.stability_events, 0);
        let drivingSeconds = 0;
        for (const s of sessions) {
            const start = s.startTime > fromDate ? s.startTime : fromDate;
            const end = s.endTime && s.endTime < toDate ? s.endTime : toDate;
            if (end && start) drivingSeconds += Math.max(0, (end.getTime() - start.getTime()) / 1000);
        }
        const drivingHours = drivingSeconds / 3600;
        const eventsPerHour = drivingHours > 0 ? eventCount / drivingHours : 0;

        const severityCounts = await prisma.$queryRaw<
            Array<{ severity: string | null; count: bigint }>
        >`
            SELECT se.severity, COUNT(se.id)::bigint AS count
            FROM stability_events se
            JOIN "Session" s ON se.session_id = s.id
            WHERE s."vehicleId" = ${v.id}
              AND se.timestamp >= ${fromDate}::timestamptz
              AND se.timestamp < ${toDate}::timestamptz
            GROUP BY se.severity
        `;

        const leve = Number(severityCounts.find((r) => r.severity === 'LEVE')?.count ?? 0);
        const moderada = Number(severityCounts.find((r) => r.severity === 'MODERADA')?.count ?? 0);
        const grave = Number(severityCounts.find((r) => r.severity === 'GRAVE')?.count ?? 0);

        console.log(`--- ${v.name} (${v.identifier || v.id}) ---`);
        console.log(`  Sesiones: ${sessions.length}`);
        console.log(`  Tiempo conducción: ${drivingHours.toFixed(1)} h`);
        console.log(`  Eventos estabilidad: ${eventCount}`);
        console.log(`  Eventos/hora: ${eventsPerHour.toFixed(2)}`);
        console.log(`  Severidad: LEVE=${leve}, MODERADA=${moderada}, GRAVE=${grave}`);
        console.log('');
    }

    // Buscar sesiones solapadas (posible duplicación)
    console.log('=== SESIONES SOLAPADAS (mismo vehículo) ===\n');
    for (const v of vehicles) {
        const sessions = await prisma.session.findMany({
            where: {
                vehicleId: v.id,
                startTime: { lt: toDate },
                type: { not: 'TRAINING' },
            },
            select: { id: true, startTime: true, endTime: true },
            orderBy: { startTime: 'asc' },
        });

        let overlaps = 0;
        for (let i = 0; i < sessions.length - 1; i++) {
            const a = sessions[i];
            const b = sessions[i + 1];
            const aEnd = a.endTime ?? new Date(a.startTime.getTime() + 86400000);
            if (b.startTime < aEnd) {
                overlaps++;
                if (overlaps <= 3) {
                    console.log(`  ${v.name}: solapamiento ${a.startTime.toISOString()} – ${b.startTime.toISOString()}`);
                }
            }
        }
        if (overlaps > 0) {
            console.log(`  ${v.name}: ${overlaps} solapamientos detectados`);
        }
    }

    // Eventos por sesión (media)
    console.log('\n=== EVENTOS POR SESIÓN (media) ===\n');
    const byVehicle = await prisma.$queryRaw<
        Array<{ vehicle_name: string; session_count: bigint; event_count: bigint; avg_per_session: number }>
    >`
        SELECT v.name AS vehicle_name,
               COUNT(DISTINCT s.id)::bigint AS session_count,
               COUNT(se.id)::bigint AS event_count,
               CASE WHEN COUNT(DISTINCT s.id) > 0
                    THEN COUNT(se.id)::float / COUNT(DISTINCT s.id)::float
                    ELSE 0 END AS avg_per_session
        FROM "Vehicle" v
        LEFT JOIN "Session" s ON s."vehicleId" = v.id
          AND s."startTime" < ${toDate}::timestamptz
          AND (s."endTime" IS NULL OR s."endTime" > ${fromDate}::timestamptz)
          AND s.type != 'TRAINING'
        LEFT JOIN stability_events se ON se.session_id = s.id
          AND se.timestamp >= ${fromDate}::timestamptz
          AND se.timestamp < ${toDate}::timestamptz
        WHERE v."organizationId" = ${org.id}
        GROUP BY v.id, v.name
    `;

    for (const r of byVehicle) {
        console.log(`  ${r.vehicle_name}: ${r.session_count} sesiones, ${r.event_count} eventos, media ${Number(r.avg_per_session).toFixed(1)} ev/sesión`);
    }

    console.log('\n=== FIN DIAGNÓSTICO ===\n');
}

main()
    .catch((e) => {
        console.error(e);
        process.exit(1);
    })
    .finally(() => prisma.$disconnect());
