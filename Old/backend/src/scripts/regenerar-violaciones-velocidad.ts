/**
 * 🔄 SCRIPT DE REGENERACIÓN DE VIOLACIONES DE VELOCIDAD
 *
 * Usa SpeedViolationPostProcessor (mismo motor que ingesta automática).
 *
 * Uso:
 *   npx tsx src/scripts/regenerar-violaciones-velocidad.ts [organizationId] [--truncate]
 *   npx tsx src/scripts/regenerar-violaciones-velocidad.ts --audit-session <sessionId>
 *
 * --truncate       Vacía speed_violations al inicio (libera espacio en disco)
 * --concurrency N  Chunks de sesiones en paralelo (default: 2)
 * --skip-spatial   Omite consultas OSM espaciales (solo wayIds; evita bloqueos en road_speed_limits)
 * --audit-session  Procesa solo esa sesión y guarda payload completo en backend/audit/
 */

import * as fs from 'fs';
import * as path from 'path';
import { prisma } from '../lib/prisma';
import {
    agruparPorEpisodios,
    computeConfirmationStatusAndReasons,
    detectarExcesosSesion,
    excesoToPointAuditRecord
} from '../services/speedAnalyzer';
import { processSessionsWithAdvancedViolations, type ProcessOptions } from '../services/SpeedViolationPostProcessor';
import { logger } from '../utils/logger';
import './regenerar-env'; // PRIMERO: carga .env y ajusta pool Prisma (connection_limit=5, connect_timeout=30)

async function regenerarViolacionesVelocidad(
    organizationId?: string,
    truncateFirst = false,
    maxSessions?: number,
    concurrency = 2,
    skipSpatial = false,
    episodeOptions?: { minDurationSeconds?: number; minPoints?: number },
    fromDate?: Date,
    verbose = false,
    vehicleId?: string
) {
    logger.info('🔄 Iniciando regeneración de violaciones de velocidad...');

    try {
        // FUSE: abortar si BD está vacía (evitar ejecución accidental tras wipe)
        const [orgCount, sessionCount] = await Promise.all([
            prisma.organization.count(),
            prisma.session.count()
        ]);
        logger.info(`📊 Recuento pre-ejecución: ${orgCount} organizaciones, ${sessionCount} sesiones`);
        if (orgCount === 0 || sessionCount === 0) {
            logger.error('❌ FUSE: Abortando. Organization.count=0 o Session.count=0. Posible BD vacía por cascada.');
            throw new Error('FUSE: BD vacía (Organizations=0 o Sessions=0). No ejecutar regeneración.');
        }

        if (truncateFirst) {
            const countBefore = await prisma.speedViolation.count();
            logger.info(`🗑️ Truncando speed_violations (${countBefore} registros actuales, libera espacio en disco)...`);
            await prisma.$executeRawUnsafe('TRUNCATE speed_violations RESTART IDENTITY');
            logger.info('✅ Tabla truncada');
        }

        const whereClause: Record<string, unknown> = {};
        if (organizationId) {
            whereClause.organizationId = organizationId;
            logger.info(`📋 Filtrando por organización: ${organizationId}`);
        }
        if (fromDate) {
            whereClause.startTime = { gte: fromDate };
            logger.info(`📅 Filtrando sesiones desde: ${fromDate.toISOString().split('T')[0]}`);
        }
        if (vehicleId) {
            whereClause.vehicleId = vehicleId;
            logger.info(`🚗 Filtrando por vehículo: ${vehicleId}`);
        }

        const allSessions = await prisma.session.findMany({
            where: whereClause,
            select: {
                id: true,
                vehicleId: true,
                organizationId: true,
                startTime: true
            },
            orderBy: { startTime: 'desc' }
        });

        const sessions = maxSessions != null ? allSessions.slice(0, maxSessions) : allSessions;
        if (maxSessions != null) {
            logger.info(`📊 Encontradas ${allSessions.length} sesiones, procesando ${sessions.length} (--limit ${maxSessions})`);
        } else {
            logger.info(`📊 Encontradas ${sessions.length} sesiones para procesar`);
        }

        if (sessions.length === 0) {
            logger.warn('⚠️ No se encontraron sesiones para procesar');
            return;
        }

        if (skipSpatial) {
            logger.info('⏭️ Modo --skip-spatial: omitiendo consultas OSM espaciales (solo wayIds)');
        }

        const processOptions: ProcessOptions = {
            skipSpatial,
            minDurationSeconds: episodeOptions?.minDurationSeconds,
            minPoints: episodeOptions?.minPoints
        };

        let totalViolations = 0;
        let totalSessionsWithViolations = 0;
        const allErrors: string[] = [];

        for (let i = 0; i < sessions.length; i += concurrency) {
            const chunk = sessions.slice(i, i + concurrency);
            const chunkIds = chunk.map((s) => s.id);
            const result = await processSessionsWithAdvancedViolations(chunkIds, processOptions);
            totalViolations += result.totalViolations;
            totalSessionsWithViolations += result.sessionsWithViolations;
            allErrors.push(...result.errors);
            if (verbose) {
                for (let j = 0; j < chunk.length; j++) {
                    logger.info(`   [${i + j + 1}/${sessions.length}] sessionId=${chunk[j].id} | vehicleId=${chunk[j].vehicleId}`);
                }
            }
            if ((i + chunk.length) % 10 === 0 || i + chunk.length >= sessions.length) {
                logger.info(
                    `📊 Progreso: ${Math.min(i + chunk.length, sessions.length)}/${sessions.length} sesiones (${totalSessionsWithViolations} con violaciones, ${totalViolations} total)`
                );
            }
        }

        logger.info('✅ Regeneración de violaciones de velocidad completada');
        logger.info('📊 RESUMEN:');
        logger.info(`   - Sesiones procesadas: ${sessions.length}`);
        logger.info(`   - Sesiones con violaciones: ${totalSessionsWithViolations}`);
        logger.info(`   - Total violaciones guardadas: ${totalViolations}`);
        logger.info(`   - Errores: ${allErrors.length}`);
        if (allErrors.length > 0) {
            logger.warn('⚠️ Errores encontrados:');
            allErrors.slice(0, 10).forEach((err) => logger.warn(`   - ${err}`));
            if (allErrors.length > 10) {
                logger.warn(`   ... y ${allErrors.length - 10} errores más`);
            }
        }
    } catch (error: unknown) {
        logger.error('❌ Error crítico en regeneración de violaciones:', error);
        throw error;
    } finally {
        await prisma.$disconnect();
    }
}

const args = process.argv.slice(2);
const auditSessionId = args.includes('--audit-session')
    ? args[args.indexOf('--audit-session') + 1]
    : undefined;
const limitIdx = args.indexOf('--limit');
const maxSessions = limitIdx >= 0 && args[limitIdx + 1] ? parseInt(args[limitIdx + 1], 10) : undefined;
const concurrencyIdx = args.indexOf('--concurrency');
const concurrency = concurrencyIdx >= 0 && args[concurrencyIdx + 1]
    ? Math.max(1, parseInt(args[concurrencyIdx + 1], 10))
    : 2;
const skipSpatial = args.includes('--skip-spatial');
const episodeMinDurationIdx = args.indexOf('--episode-min-duration');
const episodeMinDuration = episodeMinDurationIdx >= 0 && args[episodeMinDurationIdx + 1]
    ? parseInt(args[episodeMinDurationIdx + 1], 10) : undefined;
const episodeMinPointsIdx = args.indexOf('--episode-min-points');
const episodeMinPoints = episodeMinPointsIdx >= 0 && args[episodeMinPointsIdx + 1]
    ? parseInt(args[episodeMinPointsIdx + 1], 10) : undefined;
const episodeOptions =
    (episodeMinDuration != null || episodeMinPoints != null)
        ? { minDurationSeconds: episodeMinDuration, minPoints: episodeMinPoints }
        : undefined;
const fromDateIdx = args.indexOf('--from-date');
const fromDateStr = fromDateIdx >= 0 && args[fromDateIdx + 1] ? args[fromDateIdx + 1] : undefined;
const fromDate = fromDateStr ? (() => {
    const d = new Date(fromDateStr);
    d.setHours(0, 0, 0, 0);
    return isNaN(d.getTime()) ? undefined : d;
})() : undefined;
const vehicleIdIdx = args.indexOf('--vehicle-id');
const vehicleId = vehicleIdIdx >= 0 && args[vehicleIdIdx + 1] ? args[vehicleIdIdx + 1] : undefined;

const verbose = args.includes('--verbose') || args.includes('-v') || process.env.REGENERATION_VERBOSE === '1';
const skipArgs = new Set([
    '--truncate',
    '--audit-session',
    '--limit',
    '--concurrency',
    '--skip-spatial',
    '--episode-min-duration',
    '--episode-min-points',
    '--from-date',
    '--vehicle-id',
    '--verbose',
    '-v',
    auditSessionId
].filter(Boolean));
if (limitIdx >= 0 && args[limitIdx + 1]) skipArgs.add(args[limitIdx + 1]);
if (concurrencyIdx >= 0 && args[concurrencyIdx + 1]) skipArgs.add(args[concurrencyIdx + 1]);
if (episodeMinDurationIdx >= 0 && args[episodeMinDurationIdx + 1]) skipArgs.add(args[episodeMinDurationIdx + 1]);
if (episodeMinPointsIdx >= 0 && args[episodeMinPointsIdx + 1]) skipArgs.add(args[episodeMinPointsIdx + 1]);
if (fromDateIdx >= 0 && args[fromDateIdx + 1]) skipArgs.add(args[fromDateIdx + 1]);
if (vehicleIdIdx >= 0 && args[vehicleIdIdx + 1]) skipArgs.add(args[vehicleIdIdx + 1]);
const organizationId = args.find((a) => !skipArgs.has(a) && !a.startsWith('--'));
const truncateFirst = args.includes('--truncate');

async function runAuditSession(sessionId: string): Promise<void> {
    const { getTraceAttributes } = await import('../services/MapMatchingService');
    const { excesos, valhallaFailed } = await detectarExcesosSesion(sessionId);
    const episodios = agruparPorEpisodios(excesos);

    const session = await prisma.session.findUnique({
        where: { id: sessionId },
        select: { id: true, vehicleId: true, organizationId: true, startTime: true }
    });
    if (!session) {
        logger.error(`Sesión ${sessionId} no encontrada`);
        process.exit(1);
    }

    const gpsRows = await prisma.$queryRawUnsafe<
        Array<{ latitude: number; longitude: number; timestamp: Date }>
    >(
        'SELECT latitude, longitude, timestamp FROM "GpsMeasurement" WHERE "sessionId" = $1 ORDER BY timestamp ASC',
        sessionId
    );
    const tracePoints = gpsRows.map((r) => ({ lat: r.latitude, lon: r.longitude }));
    const valhallaResponse = await getTraceAttributes(tracePoints);

    const auditDir = path.join(__dirname, '../audit');
    if (!fs.existsSync(auditDir)) fs.mkdirSync(auditDir, { recursive: true });
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const auditPath = path.join(auditDir, `${sessionId}-${timestamp}.json`);

    const auditPayload = {
        sessionId,
        vehicleId: session.vehicleId,
        organizationId: session.organizationId,
        startTime: session.startTime,
        auditTimestamp: new Date().toISOString(),
        valhallaFailed: valhallaFailed ?? false,
        payload: {
            tracePointsCount: tracePoints.length,
            tracePointsSample: tracePoints.slice(0, 5),
            valhallaResponse: valhallaResponse.valhallaFailed
                ? { errorStatus: valhallaResponse.errorStatus, errorBody: valhallaResponse.errorBody }
                : { resultsSample: valhallaResponse.results?.slice(0, 5) }
        },
        excesos: excesos.map((e) => ({
            lat: e.lat,
            lon: e.lon,
            timestamp: e.timestamp,
            velocidad: e.velocidad,
            limite: e.limite,
            exceso: e.exceso,
            limitSource: e.limitSource,
            wayId: e.wayId,
            decision: e.decision
        })),
        points: excesos.map((e) => excesoToPointAuditRecord(e)),
        episodios: episodios.map((ep) => {
            const { confirmationStatus, reasonCodes } = computeConfirmationStatusAndReasons(ep);
            return {
                lat: ep.lat,
                lon: ep.lon,
                startTime: ep.startTime,
                endTime: ep.endTime,
                speedLimit: ep.speedLimit,
                maxExcess: ep.maxExcess,
                limitSource: ep.limitSource,
                decision: ep.decision,
                confirmationStatus,
                reasonCodes
            };
        })
    };

    fs.writeFileSync(auditPath, JSON.stringify(auditPayload, null, 2), 'utf-8');
    logger.info(`✅ Audit guardado en ${auditPath}`);
}

if (auditSessionId) {
    runAuditSession(auditSessionId)
        .then(() => process.exit(0))
        .catch((err) => {
            logger.error('❌ Audit falló:', err);
            process.exit(1);
        });
} else if (organizationId && organizationId !== '--help' && organizationId !== '-h') {
    regenerarViolacionesVelocidad(organizationId, truncateFirst, maxSessions, concurrency, skipSpatial, episodeOptions, fromDate, verbose, vehicleId)
        .then(() => {
            logger.info('✅ Script completado exitosamente');
            process.exit(0);
        })
        .catch((error) => {
            logger.error('❌ Script falló:', error);
            process.exit(1);
        });
} else if (args.includes('--help') || args.includes('-h')) {
    logger.info(`
🔄 SCRIPT DE REGENERACIÓN DE VIOLACIONES DE VELOCIDAD

Uso:
  npx tsx src/scripts/regenerar-violaciones-velocidad.ts [organizationId] [--truncate] [--limit N] [--concurrency N] [--skip-spatial]
  npx tsx src/scripts/regenerar-violaciones-velocidad.ts --audit-session <sessionId>

  --truncate       Vacía speed_violations al inicio (libera espacio en disco)
  --limit N        Procesa solo las primeras N sesiones (útil para pruebas)
  --concurrency N  Sesiones en paralelo (default: 2, máx recomendado: 2-3 por pool DB)
  --skip-spatial   Omite consultas OSM espaciales (evita bloqueos en road_speed_limits)
  --episode-min-duration N  Duración mínima episodio en segundos (default: 8)
  --episode-min-points N    Mínimo puntos por episodio (default: 5)
  --from-date YYYY-MM-DD    Solo sesiones con startTime >= fecha
  --audit-session  Procesa solo esa sesión y guarda payload completo en backend/audit/
  --verbose, -v    Log máximo: cada sesión con sessionId completo, violaciones y errores

Ejemplos:
  npm run regenerar:violaciones -- --truncate
  npm run regenerar:violaciones -- a5dfb0b4-c608-4a9e-b47b-d57a2e4d8c26 --truncate
  npm run regenerar:violaciones -- 9d91c088-5941-40d7-8ff0-7bcd104fd563 --limit 10
  npm run regenerar:violaciones -- --audit-session abc-123-session-id
    `);
    process.exit(0);
} else {
    regenerarViolacionesVelocidad(undefined, truncateFirst, maxSessions, concurrency, skipSpatial, episodeOptions, fromDate, verbose, vehicleId)
        .then(() => {
            logger.info('✅ Script completado exitosamente');
            process.exit(0);
        })
        .catch((error) => {
            logger.error('❌ Script falló:', error);
            process.exit(1);
        });
}
