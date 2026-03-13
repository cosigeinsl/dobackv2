/**
 * SNAPSHOT COMPLETO DE ESTADÍSTICAS - Organización CMadrid
 *
 * Genera un reporte exhaustivo ANTES de borrar y re-subir, para comparar después.
 * Incluye: sesiones, mediciones, eventos, violaciones, KPIs, jobs de ingesta, anomalías.
 *
 * Uso:
 *   cd backend && npx ts-node --transpile-only scripts/snapshot-org-cmadrid.ts
 *   cd backend && npx ts-node --transpile-only scripts/snapshot-org-cmadrid.ts --output reports/snapshot-cmadrid-2026-03-11.json
 *
 * Opciones:
 *   --output <path>   Guardar JSON en archivo (para comparación posterior)
 *   --org <id|name>   Organización por ID o nombre (default: cmadrid)
 */

import * as dotenv from 'dotenv';
import * as fs from 'fs';
import * as path from 'path';

dotenv.config({ path: path.join(__dirname, '../.env') });
dotenv.config({ path: path.join(__dirname, '../../.env') });

import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

const args = process.argv.slice(2);
const outputIdx = args.indexOf('--output');
const outputPath = outputIdx >= 0 && args[outputIdx + 1] ? args[outputIdx + 1] : undefined;
const orgArgIdx = args.indexOf('--org');
const orgArg = orgArgIdx >= 0 && args[orgArgIdx + 1] ? args[orgArgIdx + 1] : 'cmadrid';

interface Snapshot {
    timestamp: string;
    organization: { id: string; name: string };
    summary: Record<string, number | Record<string, number>>;
    byVehicle: Array<Record<string, unknown>>;
    byDate: Array<Record<string, unknown>>;
    ingestionJobs: Record<string, number>;
    anomalies: string[];
    sessionDetails: Array<Record<string, unknown>>;
}

async function main() {
    const snapshot: Snapshot = {
        timestamp: new Date().toISOString(),
        organization: { id: '', name: '' },
        summary: {},
        byVehicle: [],
        byDate: [],
        ingestionJobs: {},
        anomalies: [],
        sessionDetails: []
    };

    // Resolver organización (por ID o nombre)
    const org = await prisma.organization.findFirst({
        where: orgArg.length === 36 && orgArg.includes('-')
            ? { id: orgArg }
            : { name: { contains: orgArg, mode: 'insensitive' } },
        select: { id: true, name: true }
    });

    if (!org) {
        console.error(`❌ Organización no encontrada: ${orgArg}`);
        process.exit(1);
    }

    snapshot.organization = { id: org.id, name: org.name };
    console.log(`\n📊 SNAPSHOT COMPLETO: ${org.name} (${org.id})\n`);
    console.log('='.repeat(80));

    const orgId = org.id;

    // 1. Conteos globales
    const [
        sessionCount,
        vehicleCount,
        stabilityCount,
        gpsCount,
        rotativoCount,
        eventsCount,
        violationsCount,
        segmentsCount,
        geofenceEventsCount,
        kpiCount,
        ingestionJobCount
    ] = await Promise.all([
        prisma.session.count({ where: { organizationId: orgId, type: { not: 'TRAINING' } } }),
        prisma.vehicle.count({ where: { organizationId: orgId } }),
        prisma.stabilityMeasurement.count({ where: { Session: { organizationId: orgId } } }),
        prisma.gpsMeasurement.count({ where: { Session: { organizationId: orgId } } }),
        prisma.rotativoMeasurement.count({ where: { Session: { organizationId: orgId } } }),
        prisma.stability_events.count({ where: { Session: { organizationId: orgId } } }),
        prisma.speedViolation.count({ where: { Session: { organizationId: orgId } } }),
        prisma.operationalStateSegment.count({ where: { Session: { organizationId: orgId } } }),
        prisma.geofenceEvent.count({ where: { organizationId: orgId } }),
        prisma.advancedVehicleKPI.count({ where: { organizationId: orgId } }),
        prisma.ingestionJob.count({ where: { organizationId: orgId } })
    ]);

    snapshot.summary = {
        sessions: sessionCount,
        vehicles: vehicleCount,
        stabilityMeasurements: stabilityCount,
        gpsMeasurements: gpsCount,
        rotativoMeasurements: rotativoCount,
        stabilityEvents: eventsCount,
        speedViolations: violationsCount,
        operationalSegments: segmentsCount,
        geofenceEvents: geofenceEventsCount,
        advancedVehicleKPIs: kpiCount,
        ingestionJobs: ingestionJobCount
    };

    console.log('\n📈 CONTEO GLOBAL');
    console.log(`   Sesiones (no TRAINING):     ${sessionCount}`);
    console.log(`   Vehículos:                  ${vehicleCount}`);
    console.log(`   StabilityMeasurement:      ${stabilityCount}`);
    console.log(`   GpsMeasurement:            ${gpsCount}`);
    console.log(`   RotativoMeasurement:       ${rotativoCount}`);
    console.log(`   stability_events:           ${eventsCount}`);
    console.log(`   speed_violations:           ${violationsCount}`);
    console.log(`   operational_state_segments: ${segmentsCount}`);
    console.log(`   GeofenceEvent:             ${geofenceEventsCount}`);
    console.log(`   AdvancedVehicleKPI:        ${kpiCount}`);
    console.log(`   IngestionJob:              ${ingestionJobCount}`);

    // 2. IngestionJob por status
    const jobsByStatus = await prisma.ingestionJob.groupBy({
        by: ['status'],
        where: { organizationId: orgId },
        _count: { id: true }
    });
    snapshot.ingestionJobs = Object.fromEntries(jobsByStatus.map((j) => [j.status, j._count.id]));
    console.log('\n📋 INGESTION JOBS POR STATUS');
    for (const j of jobsByStatus) {
        console.log(`   ${j.status}: ${j._count.id}`);
    }

    // 3. IngestionJob por fileType
    const jobsByType = await prisma.ingestionJob.groupBy({
        by: ['fileType'],
        where: { organizationId: orgId },
        _count: { id: true }
    });
    console.log('\n📋 INGESTION JOBS POR TIPO');
    for (const j of jobsByType) {
        console.log(`   ${j.fileType}: ${j._count.id}`);
    }

    // 4. Eventos por severidad
    const eventsBySeverity = await prisma.$queryRaw<
        Array<{ severity: string; count: bigint }>
    >`
        SELECT severity, COUNT(*)::bigint as count
        FROM stability_events se
        JOIN "Session" s ON s.id = se.session_id
        WHERE s."organizationId" = ${orgId}
        GROUP BY severity
    `;
    const severityCounts = Object.fromEntries(eventsBySeverity.map((e) => [e.severity, Number(e.count)]));
    snapshot.summary.eventsBySeverity = severityCounts;
    console.log('\n📊 EVENTOS POR SEVERIDAD');
    for (const e of eventsBySeverity) {
        console.log(`   ${e.severity}: ${e.count}`);
    }

    // 5. Por vehículo
    const vehicles = await prisma.vehicle.findMany({
        where: { organizationId: orgId },
        select: { id: true, name: true, identifier: true }
    });

    console.log('\n🚗 POR VEHÍCULO');
    for (const v of vehicles) {
        const [sessions, gps, stability, events, violations, segments, withDistance] = await Promise.all([
            prisma.session.count({ where: { vehicleId: v.id, type: { not: 'TRAINING' } } }),
            prisma.gpsMeasurement.count({ where: { Session: { vehicleId: v.id } } }),
            prisma.stabilityMeasurement.count({ where: { Session: { vehicleId: v.id } } }),
            prisma.stability_events.count({ where: { Session: { vehicleId: v.id } } }),
            prisma.speedViolation.count({ where: { Session: { vehicleId: v.id } } }),
            prisma.operationalStateSegment.count({ where: { Session: { vehicleId: v.id } } }),
            prisma.session.count({ where: { vehicleId: v.id, matcheddistance: { not: null, gt: 0 } } })
        ]);
        const row = {
            vehicleId: v.id,
            identifier: v.identifier,
            name: v.name,
            sessions,
            gpsMeasurements: gps,
            stabilityMeasurements: stability,
            events,
            violations,
            segments,
            sessionsWithDistance: withDistance
        };
        snapshot.byVehicle.push(row);
        console.log(`   ${v.identifier}: ${sessions} sesiones, ${gps} GPS, ${events} eventos, ${violations} violaciones, ${withDistance} con distancia`);
    }

    // 6. Sesiones sin GPS
    const [noGpsCount, sessionsWithoutGps] = await Promise.all([
        prisma.$queryRaw<Array<{ count: bigint }>>`
            SELECT COUNT(*)::bigint as count FROM "Session" s
            WHERE s."organizationId" = ${orgId}
              AND s.type != 'TRAINING'
              AND NOT EXISTS (SELECT 1 FROM "GpsMeasurement" g WHERE g."sessionId" = s.id)
        `,
        prisma.$queryRaw<Array<{ id: string; vehicleId: string; startTime: Date }>>`
            SELECT s.id, s."vehicleId", s."startTime"
            FROM "Session" s
            WHERE s."organizationId" = ${orgId}
              AND s.type != 'TRAINING'
              AND NOT EXISTS (SELECT 1 FROM "GpsMeasurement" g WHERE g."sessionId" = s.id)
            ORDER BY s."startTime" DESC
            LIMIT 100
        `
    ]);
    const totalNoGps = Number(noGpsCount[0]?.count ?? 0);
    if (totalNoGps > 0) {
        snapshot.anomalies.push(`${totalNoGps} sesiones sin GpsMeasurement`);
        console.log(`\n⚠️ SESIONES SIN GPS: ${totalNoGps} (muestra 10)`);
        for (const s of sessionsWithoutGps.slice(0, 10)) {
            console.log(`   ${s.id} | vehicleId=${s.vehicleId} | startTime=${s.startTime?.toISOString()}`);
        }
    }

    // 7. Sesiones sin segmentos
    const sessionsWithoutSegments = await prisma.$queryRaw<
        Array<{ count: bigint }>
    >`
        SELECT COUNT(*)::bigint as count
        FROM "Session" s
        WHERE s."organizationId" = ${orgId}
          AND s.type != 'TRAINING'
          AND EXISTS (SELECT 1 FROM "GpsMeasurement" g WHERE g."sessionId" = s.id)
          AND NOT EXISTS (SELECT 1 FROM operational_state_segments oss WHERE oss."sessionId" = s.id)
    `;
    const noSegCount = Number(sessionsWithoutSegments[0]?.count ?? 0);
    if (noSegCount > 0) {
        snapshot.anomalies.push(`${noSegCount} sesiones con GPS pero sin segmentos operacionales`);
        console.log(`\n⚠️ SESIONES CON GPS SIN SEGMENTOS: ${noSegCount}`);
    }

    // 8. Sesiones sin matcheddistance
    const sessionsNoDistance = await prisma.session.count({
        where: {
            organizationId: orgId,
            type: { not: 'TRAINING' },
            OR: [{ matcheddistance: null }, { matcheddistance: 0 }]
        }
    });
    if (sessionsNoDistance > 0) {
        snapshot.anomalies.push(`${sessionsNoDistance} sesiones sin matcheddistance`);
        console.log(`\n⚠️ SESIONES SIN MATCHEDDISTANCE: ${sessionsNoDistance}`);
    }

    // 9. Jobs PENDING o FAILED con detalle (para diagnosticar por qué no sube una sesión)
    const pendingJobs = await prisma.ingestionJob.findMany({
        where: { organizationId: orgId, status: { in: ['PENDING', 'FAILED'] } },
        select: { id: true, fileName: true, fileType: true, filePath: true, status: true, errorMessage: true, errorDetails: true },
        orderBy: { detectedAt: 'desc' },
        take: 200
    });
    snapshot.summary.pendingOrFailedJobs = pendingJobs.length;
    if (pendingJobs.length > 0) {
        snapshot.anomalies.push(`${pendingJobs.length} jobs PENDING/FAILED`);
        console.log(`\n⚠️ JOBS PENDING/FAILED: ${pendingJobs.length}`);
        for (const j of pendingJobs.slice(0, 15)) {
            const err = j.errorMessage || (j.errorDetails as any)?.blockedReason || (j.errorDetails as any)?.error || '-';
            console.log(`   ${j.fileName} | ${j.status} | ${err}`);
        }
        // Guardar lista completa en snapshot para comparación
        (snapshot as any).failedJobsDetail = pendingJobs.map((j) => ({
            fileName: j.fileName,
            filePath: j.filePath,
            fileType: j.fileType,
            status: j.status,
            errorMessage: j.errorMessage,
            errorDetails: j.errorDetails
        }));
    }

    // 10. Por fecha (agrupado por día) - consulta simplificada
    const byDateRaw = await prisma.$queryRaw<
        Array<{ date: string; sessions: bigint }>
    >`
        SELECT DATE(s."startTime")::text as date,
               COUNT(DISTINCT s.id)::bigint as sessions
        FROM "Session" s
        WHERE s."organizationId" = ${orgId}
          AND s.type != 'TRAINING'
        GROUP BY DATE(s."startTime")
        ORDER BY date DESC
        LIMIT 90
    `;
    snapshot.byDate = byDateRaw.map((r) => ({
        date: r.date,
        sessions: Number(r.sessions)
    }));
    console.log(`\n📅 ÚLTIMOS 90 DÍAS (por fecha): ${byDateRaw.length} días con datos`);

    // 11. Detalle de sesiones (muestra para diagnóstico)
    const sampleSessions = await prisma.session.findMany({
        where: { organizationId: orgId, type: { not: 'TRAINING' } },
        select: {
            id: true,
            vehicleId: true,
            startTime: true,
            matcheddistance: true,
            source: true
        },
        orderBy: { startTime: 'desc' },
        take: 200
    });

    for (const s of sampleSessions) {
        const [gps, stability, events, violations, segments] = await Promise.all([
            prisma.gpsMeasurement.count({ where: { sessionId: s.id } }),
            prisma.stabilityMeasurement.count({ where: { sessionId: s.id } }),
            prisma.stability_events.count({ where: { session_id: s.id } }),
            prisma.speedViolation.count({ where: { sessionId: s.id } }),
            prisma.operationalStateSegment.count({ where: { sessionId: s.id } })
        ]);
        snapshot.sessionDetails.push({
            sessionId: s.id,
            vehicleId: s.vehicleId,
            startTime: s.startTime?.toISOString(),
            matcheddistance: s.matcheddistance,
            source: s.source,
            gpsCount: gps,
            stabilityCount: stability,
            eventsCount: events,
            violationsCount: violations,
            segmentsCount: segments,
            hasGps: gps > 0,
            hasSegments: segments > 0
        });
    }
    console.log(`\n📋 DETALLE SESIONES (muestra 200): guardado en snapshot`);

    // 12. Guardar JSON
    if (outputPath) {
        const dir = path.dirname(outputPath);
        if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(outputPath, JSON.stringify(snapshot, null, 2), 'utf-8');
        console.log(`\n✅ Snapshot guardado en: ${outputPath}`);
    }

    console.log('\n' + '='.repeat(80));
    console.log('📌 INSTRUCCIONES PARA RE-SUBIDA CON LOGS MÁXIMOS:');
    console.log('   1. REGENERATION_VERBOSE=1 en backend/.env');
    console.log('   2. REGENERATION_LOG_FILE=logs/regeneration.log en backend/.env');
    console.log('   3. Tras borrar: escanear (POST /api/ingestion/scan) y procesar');
    console.log('   4. Revisar logs del backend para: sesiones omitidas, errores de archivo, post-proceso');
    console.log('   5. Ejecutar este script de nuevo tras re-subida para comparar');
    console.log('='.repeat(80) + '\n');

    await prisma.$disconnect();
}

main().catch((e) => {
    console.error(e);
    process.exit(1);
});
