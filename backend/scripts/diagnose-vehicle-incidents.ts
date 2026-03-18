/**
 * Diagnóstico de incidencias por vehículo (SI, az, GPS, eventos).
 *
 * Uso:
 *   cd backend && npx ts-node --transpile-only scripts/diagnose-vehicle-incidents.ts <vehicleId>
 *   npx ts-node --transpile-only scripts/diagnose-vehicle-incidents.ts --identifier DOBACK024
 *   npx ts-node --transpile-only scripts/diagnose-vehicle-incidents.ts <vehicleId> --from-date 2025-01-01 --to-date 2025-12-31
 *   --output reports/diag-vehicle.json
 */

import * as dotenv from 'dotenv';
import * as fs from 'fs';
import * as path from 'path';

dotenv.config({ path: path.join(__dirname, '../.env') });
dotenv.config({ path: path.join(__dirname, '../../.env') });

import { Prisma, PrismaClient } from '@prisma/client';
import { normalizeSI, resolveStabilitySeverityForEvent } from '../src/utils/severity';
import { logger } from '../src/utils/logger';

const prisma = new PrismaClient();

function parseArgs() {
    const args = process.argv.slice(2);
    const idIdx = args.findIndex((a) => a === '--identifier');
    const identifier = idIdx >= 0 && args[idIdx + 1] ? args[idIdx + 1] : undefined;
    const fromIdx = args.indexOf('--from-date');
    const toIdx = args.indexOf('--to-date');
    const fromDate =
        fromIdx >= 0 && args[fromIdx + 1] ? new Date(args[fromIdx + 1] + 'T00:00:00.000Z') : undefined;
    const toDate =
        toIdx >= 0 && args[toIdx + 1] ? new Date(args[toIdx + 1] + 'T23:59:59.999Z') : undefined;
    const outIdx = args.indexOf('--output');
    const outputPath = outIdx >= 0 && args[outIdx + 1] ? args[outIdx + 1] : undefined;
    const vehicleId = args.find((a) => !a.startsWith('--') && a !== identifier) || process.env.VEHICLE_ID;
    return { vehicleId, identifier, fromDate, toDate, outputPath };
}

async function main() {
    const { vehicleId: vidArg, identifier, fromDate, toDate, outputPath } = parseArgs();

    let vehicle = null as Awaited<ReturnType<typeof prisma.vehicle.findFirst>>;
    if (identifier) {
        vehicle = await prisma.vehicle.findFirst({
            where: {
                OR: [
                    { identifier: { equals: identifier, mode: 'insensitive' } },
                    { licensePlate: { equals: identifier, mode: 'insensitive' } },
                    { name: { contains: identifier, mode: 'insensitive' } }
                ]
            },
            select: { id: true, name: true, identifier: true, licensePlate: true, organizationId: true }
        });
    } else if (vidArg) {
        vehicle = await prisma.vehicle.findUnique({
            where: { id: vidArg },
            select: { id: true, name: true, identifier: true, licensePlate: true, organizationId: true }
        });
    }

    if (!vehicle) {
        logger.error('Uso: vehicleId o --identifier <id|matricula|nombre>');
        process.exit(1);
    }

    const sessionWhere: Prisma.SessionWhereInput = { vehicleId: vehicle.id };
    if (fromDate || toDate) {
        sessionWhere.startTime = {};
        if (fromDate) (sessionWhere.startTime as { gte?: Date }).gte = fromDate;
        if (toDate) (sessionWhere.startTime as { lte?: Date }).lte = toDate;
    }

    const sessions = await prisma.session.findMany({
        where: sessionWhere,
        select: { id: true, startTime: true }
    });
    const sessionIds = sessions.map((s) => s.id);

    const report: Record<string, unknown> = {
        generatedAt: new Date().toISOString(),
        vehicle,
        sessionCount: sessions.length,
        dateFilter: { fromDate: fromDate?.toISOString(), toDate: toDate?.toISOString() }
    };

    if (sessionIds.length === 0) {
        report.warning = 'Sin sesiones en el rango';
        logger.info(JSON.stringify(report, null, 2));
        if (outputPath) {
            const p = path.isAbsolute(outputPath) ? outputPath : path.join(process.cwd(), outputPath);
            fs.mkdirSync(path.dirname(p), { recursive: true });
            fs.writeFileSync(p, JSON.stringify(report, null, 2), 'utf-8');
        }
        await prisma.$disconnect();
        return;
    }

    const [siAgg, below50, azAvg, gpsTotal, eventsGrouped, dqRows] = await Promise.all([
        prisma.stabilityMeasurement.aggregate({
            where: { sessionId: { in: sessionIds } },
            _min: { si: true },
            _max: { si: true },
            _avg: { si: true },
            _count: { si: true }
        }),
        prisma.stabilityMeasurement.count({
            where: { sessionId: { in: sessionIds }, si: { lt: 0.5 } }
        }),
        prisma.stabilityMeasurement.aggregate({
            where: { sessionId: { in: sessionIds } },
            _avg: { az: true }
        }),
        prisma.gpsMeasurement.count({ where: { sessionId: { in: sessionIds } } }),
        prisma.stability_events.groupBy({
            by: ['type', 'severity'],
            where: { session_id: { in: sessionIds } },
            _count: true
        }),
        prisma.dataQualityMetrics.findMany({
            where: { sessionId: { in: sessionIds } },
            select: { sessionId: true, porcentajeGPSValido: true }
        })
    ]);

    const totalSi = siAgg._count.si;
    const pctBelow50 = totalSi > 0 ? ((below50 / totalSi) * 100).toFixed(2) + '%' : 'n/a';
    const azMean = azAvg._avg.az != null ? Number(azAvg._avg.az) : null;
    const gpsValidSamples = dqRows.map((r) => r.porcentajeGPSValido).filter((x) => x != null) as number[];
    const gpsValidAvg =
        gpsValidSamples.length > 0
            ? gpsValidSamples.reduce((a, b) => a + b, 0) / gpsValidSamples.length
            : null;

    const sampleEvents = await prisma.stability_events.findMany({
        where: { session_id: { in: sessionIds } },
        take: 500,
        select: { type: true, severity: true, details: true }
    });
    const resolvedBuckets = { grave: 0, moderada: 0, leve: 0 };
    for (const ev of sampleEvents) {
        const d = ev.details as { si?: number; valores?: { si?: number } } | null;
        const raw = d?.valores?.si ?? d?.si;
        const rawSi =
            raw != null && typeof raw === 'number' ? normalizeSI(raw) : null;
        const sev = resolveStabilitySeverityForEvent({
            severity: ev.severity,
            type: ev.type,
            raw_si: rawSi ?? undefined,
            details: ev.details
        });
        resolvedBuckets[sev]++;
    }

    const totalEvents = await prisma.stability_events.count({
        where: { session_id: { in: sessionIds } }
    });

    report.stabilityMeasurements = {
        count: totalSi,
        siMin: siAgg._min.si != null ? Number(siAgg._min.si) : null,
        siMax: siAgg._max.si != null ? Number(siAgg._max.si) : null,
        siAvg: siAgg._avg.si != null ? Number(siAgg._avg.si) : null,
        samplesWithSiBelow0_50: below50,
        pctSamplesSiBelow0_50: pctBelow50,
        azAvg_m_s2: azMean,
        azExpectedGravity_m_s2: 9.81,
        azDeltaFromGravity: azMean != null ? Number((azMean - 9.81).toFixed(4)) : null
    };
    report.gps = {
        totalPoints: gpsTotal,
        sessionsWithDataQuality: dqRows.length,
        avgPorcentajeGPSValido: gpsValidAvg != null ? Number(gpsValidAvg.toFixed(2)) : null
    };
    report.stabilityEvents = {
        total: totalEvents,
        topTypes: eventsGrouped
            .map((r) => ({
                type: r.type,
                severity: r.severity,
                count: r._count._all
            }))
            .sort((a, b) => b.count - a.count)
            .slice(0, 50),
        resolvedSeveritySampleFirst500: resolvedBuckets,
        note: 'resolvedSeveritySampleFirst500 usa resolveStabilitySeverityForEvent (misma lógica que panel/KPIs)'
    };

    if (totalSi > 0 && below50 === totalSi) {
        report.warnings = [
            ...(Array.isArray(report.warnings) ? (report.warnings as string[]) : []),
            'Todas las muestras tienen SI < 0.5: revisar escala firmware/sensor'
        ];
    }
    if (azMean != null && Math.abs(azMean - 9.81) > 3) {
        report.warnings = [
            ...(Array.isArray(report.warnings) ? (report.warnings as string[]) : []),
            `az medio (${azMean.toFixed(2)}) alejado de 9.81 m/s²: posible descalibración`
        ];
    }

    const text = JSON.stringify(report, null, 2);
    logger.info(text);
    if (outputPath) {
        const p = path.isAbsolute(outputPath) ? outputPath : path.join(process.cwd(), outputPath);
        fs.mkdirSync(path.dirname(p), { recursive: true });
        fs.writeFileSync(p, text, 'utf-8');
        logger.info(`Guardado: ${p}`);
    }

    await prisma.$disconnect();
}

main().catch((e) => {
    logger.error('diagnose-vehicle-incidents', e);
    process.exit(1);
});
