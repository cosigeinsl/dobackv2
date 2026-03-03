/**
 * Importa datos desde producción a local.
 * - Usa DATABASE_URL (local) y DATABASE_URL_PROD (producción).
 * - Importa por columnas explícitas para manejar schemas distintos.
 * - Batches para tablas grandes (GPS, Rotativo, Stability).
 *
 * Uso: npm run import:from-production
 * Requiere: DATABASE_URL_PROD en .env
 *
 * @see scripts/import-from-production/README.md
 */

import { PrismaClient } from '@prisma/client';
import { logger } from '../utils/logger';

const BATCH_DAYS = 7;
const BATCH_SIZE = 50000;

async function main() {
    const prodUrl = process.env.DATABASE_URL_PROD;
    if (!prodUrl) {
        logger.error('DATABASE_URL_PROD no configurada. Añádela a backend/.env');
        process.exit(1);
    }

    const localPrisma = new PrismaClient();
    const prodPrisma = new PrismaClient({
        datasources: { db: { url: prodUrl } }
    });

    try {
        await localPrisma.$connect();
        await prodPrisma.$connect();
        logger.info('Conectado a local y producción');

        // 1. Session (orden: primero padres)
        const prodSessions = await prodPrisma.session.findMany({
            select: {
                id: true,
                vehicleId: true,
                userId: true,
                endTime: true,
                startTime: true,
                createdAt: true,
                sequence: true,
                sessionNumber: true,
                status: true,
                updatedAt: true,
                type: true,
                weatherConditions: true,
                organizationId: true,
                parkId: true,
                zoneId: true,
                source: true,
                matcheddistance: true,
                matchedduration: true,
                matchedgeometry: true,
                matchedconfidence: true,
                processingversion: true,
                trainingMetadata: true,
                conductorId: true
            }
        });

        const importedSessionIds: string[] = [];
        for (const s of prodSessions) {
            try {
                await localPrisma.session.upsert({
                    where: { id: s.id },
                    create: {
                        id: s.id,
                        vehicleId: s.vehicleId,
                        userId: s.userId,
                        endTime: s.endTime,
                        startTime: s.startTime,
                        createdAt: s.createdAt,
                        sequence: s.sequence,
                        sessionNumber: s.sessionNumber,
                        status: s.status,
                        updatedAt: s.updatedAt,
                        type: s.type,
                        weatherConditions: s.weatherConditions,
                        organizationId: s.organizationId,
                        parkId: s.parkId,
                        zoneId: s.zoneId,
                        source: s.source,
                        matcheddistance: s.matcheddistance,
                        matchedduration: s.matchedduration,
                        matchedgeometry: s.matchedgeometry,
                        matchedconfidence: s.matchedconfidence,
                        processingversion: s.processingversion ?? '1.0',
                        trainingMetadata: s.trainingMetadata,
                        conductorId: s.conductorId
                    },
                    update: {}
                });
                importedSessionIds.push(s.id);
            } catch (e: any) {
                if (e.code === 'P2003') {
                    logger.warn(`Session ${s.id} omitida: FK inexistente (vehicle/user/org)`);
                } else {
                    throw e;
                }
            }
        }
        logger.info(`Session: ${importedSessionIds.length}/${prodSessions.length} importadas`);

        // 2. GpsMeasurement en batches por tiempo (solo sesiones importadas)
        if (importedSessionIds.length > 0) {
            const gpsMinMax = await prodPrisma.gpsMeasurement.aggregate({
                where: { sessionId: { in: importedSessionIds } },
                _min: { timestamp: true },
                _max: { timestamp: true }
            });
            const minTs = gpsMinMax._min.timestamp;
            const maxTs = gpsMinMax._max.timestamp;
            if (minTs && maxTs) {
                let cursor = new Date(minTs);
                let totalGps = 0;
                while (cursor < maxTs) {
                    const endCursor = new Date(cursor);
                    endCursor.setDate(endCursor.getDate() + BATCH_DAYS);
                    const batch = await prodPrisma.gpsMeasurement.findMany({
                        where: {
                            timestamp: { gte: cursor, lt: endCursor },
                            sessionId: { in: importedSessionIds }
                        },
                        take: BATCH_SIZE
                    });
                    for (const g of batch) {
                        try {
                            await localPrisma.gpsMeasurement.upsert({
                                where: { id: g.id },
                                create: g as any,
                                update: {}
                            });
                            totalGps++;
                        } catch {
                            // Ignorar duplicados/FK
                        }
                    }
                    logger.info(`GpsMeasurement: batch hasta ${endCursor.toISOString()}, +${batch.length}`);
                    cursor = endCursor;
                }
                logger.info(`GpsMeasurement: ${totalGps} importadas`);
            }
        }

        // 3. RotativoMeasurement (streaming/batches si hay muchos)
        const rotCount = importedSessionIds.length > 0
            ? await prodPrisma.rotativoMeasurement.count({ where: { sessionId: { in: importedSessionIds } } })
            : 0;
        logger.info(`RotativoMeasurement: ${rotCount} en prod (ejecutar import manual si necesario)`);

        // 4. StabilityMeasurement
        const stbCount = importedSessionIds.length > 0
            ? await prodPrisma.stabilityMeasurement.count({ where: { sessionId: { in: importedSessionIds } } })
            : 0;
        logger.info(`StabilityMeasurement: ${stbCount} en prod`);

        logger.info('Importación base completada. Ejecutar: npm run regenerar:violaciones');
    } catch (err) {
        logger.error('Error en importación', err);
        process.exit(1);
    } finally {
        await localPrisma.$disconnect();
        await prodPrisma.$disconnect();
    }
}

main();
