/**
 * 🔄 PROCESAR SESIONES EXISTENTES PARA GEOCERCAS (retroactivo)
 *
 * Ejecuta la detección de geocercas sobre sesiones que ya tienen GPS subido.
 * Idempotente: no duplica eventos si ya existen para esa sesión/geocerca/tipo/fecha.
 *
 * Uso:
 *   npx ts-node src/scripts/procesar-sesiones-para-geocercas.ts
 *   npx ts-node src/scripts/procesar-sesiones-para-geocercas.ts --org=459125d9-fd57-4cf6-a9b6-d172379673d7   # solo demo
 */

import { prisma } from '../lib/prisma';
import { geofenceDetectorService } from '../services/geoprocessing/GeofenceDetectorService';
import { logger } from '../utils/logger';

async function getExistingGeofenceEventKeys(sessionId: string): Promise<Set<string>> {
    const keys = new Set<string>();
    try {
        const rows = await prisma.$queryRaw<Array<{ geofenceId: string; type: string; timestamp: Date }>>`
            SELECT "geofenceId", type, timestamp FROM "GeofenceEvent" WHERE "sessionId" = ${sessionId}
        `;
        for (const r of rows) keys.add(`${r.geofenceId}|${r.type}|${new Date(r.timestamp).getTime()}`);
    } catch (e: unknown) {
        const err = e as { code?: string };
        if (err?.code === '42703') {
            try {
                const rows = await prisma.$queryRaw<Array<{ geofenceId: string; eventType: string; occurredAt: Date }>>`
                    SELECT "geofenceId", "eventType"::text as "eventType", "occurredAt"
                    FROM "GeofenceEvent" WHERE "sessionId" = ${sessionId}
                `;
                for (const r of rows) keys.add(`${r.geofenceId}|${r.eventType}|${new Date(r.occurredAt).getTime()}`);
            } catch {
                // ignore
            }
        }
    }
    return keys;
}

async function procesarSesionesParaGeocercas() {
    const orgIdArg = process.argv.find((a) => a.startsWith('--org='));
    const organizationId = orgIdArg ? orgIdArg.split('=')[1]?.trim() : undefined;

    logger.info('\n🔄 DETECCIÓN DE GEOCERCAS RETROACTIVA');
    logger.info('='.repeat(60));
    if (organizationId) logger.info('Filtro org:', organizationId);

    try {
        const geofences = await prisma.geofence.findMany({
            where: {
                enabled: true,
                ...(organizationId ? { organizationId } : {})
            },
            select: { id: true, name: true, organizationId: true }
        });

        const withPostgis = organizationId
            ? await prisma.$queryRaw<[{ n: bigint }]>`
                SELECT COUNT(*)::bigint n FROM "Geofence"
                WHERE enabled = true AND geometry_postgis IS NOT NULL AND "organizationId"::text = ${organizationId}
            `
            : await prisma.$queryRaw<[{ n: bigint }]>`
                SELECT COUNT(*)::bigint n FROM "Geofence"
                WHERE enabled = true AND geometry_postgis IS NOT NULL
            `;
        const countWithPostgis = Number(withPostgis[0]?.n ?? 0);
        if (countWithPostgis === 0 && geofences.length > 0) {
            logger.info('\n⚠️ Hay geocercas pero ninguna con geometry_postgis; la detección no generará eventos.');
        }

        logger.info('\n📍 Geocercas activas (con geometry_postgis):', countWithPostgis);
        geofences.slice(0, 10).forEach((g) => logger.info('   -', g.name));
        if (geofences.length > 10) logger.info('   ... y', geofences.length - 10, 'más');

        if (geofences.length === 0) {
            logger.info('\n❌ No hay geocercas activas para procesar.');
            return;
        }

        const sessionWhere = organizationId ? { organizationId } : {};
        const sessionsWithGps = await prisma.session.findMany({
            where: sessionWhere,
            select: { id: true, sessionNumber: true, vehicleId: true, organizationId: true, startTime: true, endTime: true },
            orderBy: { startTime: 'desc' }
        });

        const sessionIdsWithGps: string[] = [];
        for (const s of sessionsWithGps) {
            const count = await prisma.gpsMeasurement.count({ where: { sessionId: s.id } });
            if (count > 0) sessionIdsWithGps.push(s.id);
        }

        logger.info('\n🔍 Sesiones con GPS:', sessionIdsWithGps.length, 'de', sessionsWithGps.length);

        let processed = 0;
        let skipped = 0;
        let totalEvents = 0;

        for (const sessionId of sessionIdsWithGps) {
            const session = sessionsWithGps.find((s) => s.id === sessionId);
            if (!session) continue;

            const gpsPoints = await prisma.gpsMeasurement.findMany({
                where: { sessionId },
                select: { latitude: true, longitude: true, timestamp: true },
                orderBy: { timestamp: 'asc' }
            });
            if (gpsPoints.length === 0) continue;

            const events = await geofenceDetectorService.detectGeofenceEvents(
                sessionId,
                gpsPoints.map((p) => ({ lat: p.latitude, lon: p.longitude, timestamp: p.timestamp }))
            );

            const existingKeys = await getExistingGeofenceEventKeys(sessionId);
            const toInsert = events.filter((e) => {
                const key = `${e.geofenceId}|${e.type}|${e.timestamp.getTime()}`;
                return !existingKeys.has(key);
            });

            if (toInsert.length === 0) {
                if (events.length > 0) skipped++;
                processed++;
                continue;
            }

            let inserted = 0;
            for (const event of toInsert) {
                try {
                    await prisma.$executeRaw`
                        INSERT INTO "GeofenceEvent" (
                            id, "geofenceId", "vehicleId", "organizationId", "sessionId",
                            type, timestamp, latitude, longitude, status, "updatedAt"
                        ) VALUES (
                            (gen_random_uuid())::text,
                            ${event.geofenceId},
                            ${session.vehicleId},
                            ${session.organizationId},
                            ${sessionId},
                            ${event.type}::text::"GeofenceEventType",
                            ${event.timestamp},
                            ${event.lat},
                            ${event.lon},
                            'ACTIVE'::"GeofenceEventStatus",
                            NOW()
                        )
                    `;
                    inserted++;
                } catch (insertErr: unknown) {
                    const err = insertErr as { code?: string };
                    if (err?.code === '23505') continue;
                }
            }
            totalEvents += inserted;
            processed++;
            if (processed % 50 === 0) logger.info('   Procesadas', processed, 'sesiones,', totalEvents, 'eventos nuevos');
        }

        logger.info('\n📊 RESUMEN:');
        logger.info('   Sesiones procesadas:', processed);
        logger.info('   Sesiones ya con eventos (omitidas):', skipped);
        logger.info('   Eventos de geocerca insertados:', totalEvents);
        const totalInDb = await prisma.geofenceEvent.count();
        logger.info('   Total eventos en BD:', totalInDb);
        logger.info('\n✅ Listo. Puedes revisar en Geofences → Eventos de geocercas.');
    } catch (error) {
        logger.error('Error procesando sesiones:', error);
        throw error;
    } finally {
        await prisma.$disconnect();
    }
}

procesarSesionesParaGeocercas()
    .then(() => process.exit(0))
    .catch((e) => {
        logger.error(e);
        process.exit(1);
    });
