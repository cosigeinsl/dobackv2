/**
 * Consulta eventos de estabilidad enero 2026 para vehículo por identifier (ej. 41.11).
 * Uso: npx ts-node --transpile-only src/scripts/consultar-eventos-enero-2026-vehiculo.ts
 */
import { prisma } from '../lib/prisma';
import { logger } from '../utils/logger';

// Buscar por identifier (ej. DOBACK028) o por name (ej. 41.11)
const VEHICLE_IDENTIFIER_OR_NAME = '41.11';
const START = new Date('2026-01-01T00:00:00.000Z');
const END = new Date('2026-02-01T00:00:00.000Z');

async function main() {
    logger.info('\n=== Eventos estabilidad enero 2026 - Vehículo', VEHICLE_IDENTIFIER_OR_NAME, '===\n');

    const vehicle = await prisma.vehicle.findFirst({
        where: {
            OR: [
                { identifier: VEHICLE_IDENTIFIER_OR_NAME },
                { name: VEHICLE_IDENTIFIER_OR_NAME }
            ]
        },
        select: { id: true, name: true, identifier: true, licensePlate: true }
    });
    if (!vehicle) {
        logger.info('No se encontró vehículo con identifier o name:', VEHICLE_IDENTIFIER_OR_NAME);
        process.exit(1);
    }
    logger.info('Vehículo:', vehicle.name, '| identifier:', vehicle.identifier, '| id:', vehicle.id);

    const sessions = await prisma.session.findMany({
        where: {
            vehicleId: vehicle.id,
            startTime: { gte: START, lt: END }
        },
        select: { id: true, startTime: true, endTime: true },
        orderBy: { startTime: 'asc' }
    });
    logger.info('Sesiones en enero 2026:', sessions.length);
    if (sessions.length > 0) {
        logger.info('  Primera:', sessions[0].startTime);
        logger.info('  Última:', sessions[sessions.length - 1].startTime);
    }

    const sessionIds = sessions.map(s => s.id);

    const totalEvents = await prisma.stability_events.count({
        where: {
            session_id: { in: sessionIds },
            timestamp: { gte: START, lt: END }
        }
    });
    logger.info('\nTotal eventos estabilidad (enero 2026):', totalEvents);

    const bySeverity = await prisma.stability_events.groupBy({
        by: ['severity'],
        where: {
            session_id: { in: sessionIds },
            timestamp: { gte: START, lt: END }
        },
        _count: { id: true }
    });
    logger.info('\nPor severidad:');
    bySeverity.forEach(({ severity, _count }) => {
        logger.info('  ', (severity ?? 'NULL') + ':', _count.id);
    });

    const byType = await prisma.stability_events.groupBy({
        by: ['type'],
        where: {
            session_id: { in: sessionIds },
            timestamp: { gte: START, lt: END }
        },
        _count: { id: true }
    });
    logger.info('\nPor type (primeros 15):');
    byType
        .sort((a, b) => b._count.id - a._count.id)
        .slice(0, 15)
        .forEach(({ type, _count }) => {
            logger.info('  ', type + ':', _count.id);
        });

    const sampleLeves = await prisma.stability_events.findMany({
        where: {
            session_id: { in: sessionIds },
            timestamp: { gte: START, lt: END },
            severity: { in: ['LEVE', 'Leve', 'leve', 'L'] }
        },
        select: { id: true, timestamp: true, type: true, severity: true, details: true },
        orderBy: { timestamp: 'asc' },
        take: 20
    });
    logger.info('\nMuestra de eventos LEVES (hasta 20):');
    sampleLeves.forEach((e, i) => {
        const details = e.details as Record<string, unknown>;
        const valores = details?.valores as Record<string, unknown> | undefined;
        const si = valores?.si ?? details?.si ?? '?';
        logger.info('  ', i + 1, e.timestamp.toISOString(), e.type, 'severity:', e.severity, 'si:', si);
    });

    const rawSeverityValues = await prisma.stability_events.findMany({
        where: {
            session_id: { in: sessionIds },
            timestamp: { gte: START, lt: END }
        },
        select: { severity: true },
        take: 5000
    });
    const severitySet = new Set(rawSeverityValues.map(e => e.severity));
    logger.info('\nValores distintos de severity en BD:', Array.from(severitySet));

    logger.info('\n--- Fin ---\n');
    process.exit(0);
}

main().catch((e) => {
    logger.error(e);
    process.exit(1);
});
