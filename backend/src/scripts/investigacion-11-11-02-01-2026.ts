/**
 * Investigación: vehículo 11.11, día 02/01/2026.
 * Verdad en BD: stability_events y speed_violations por sesión y por severidad.
 * Uso: npx ts-node --transpile-only src/scripts/investigacion-11-11-02-01-2026.ts
 */
import { prisma } from '../lib/prisma';
import { logger } from '../utils/logger';

const VEHICLE_NAME_OR_ID = '11.11';
const DAY_START = new Date('2026-01-02T00:00:00.000Z');
const DAY_END = new Date('2026-01-03T00:00:00.000Z');

async function main() {
    logger.info('\n========== INVESTIGACIÓN 11.11 - 02/01/2026 ==========\n');

    const vehicle = await prisma.vehicle.findFirst({
        where: {
            OR: [{ identifier: VEHICLE_NAME_OR_ID }, { name: VEHICLE_NAME_OR_ID }]
        },
        select: { id: true, name: true, identifier: true }
    });
    if (!vehicle) {
        logger.info('Vehículo no encontrado:', VEHICLE_NAME_OR_ID);
        process.exit(1);
    }
    logger.info('Vehículo:', vehicle.name, '| identifier:', vehicle.identifier, '| id:', vehicle.id);

    const sessions = await prisma.session.findMany({
        where: {
            vehicleId: vehicle.id,
            startTime: { gte: DAY_START, lt: DAY_END }
        },
        select: { id: true, startTime: true, endTime: true },
        orderBy: { startTime: 'asc' }
    });
    logger.info('\nSesiones el 02/01/2026:', sessions.length);
    const sessionIds = sessions.map(s => s.id);

    if (sessionIds.length === 0) {
        logger.info('No hay sesiones ese día. Fin.');
        process.exit(0);
    }

    // --- STABILITY EVENTS (raw) ---
    const stabilityEvents = await prisma.stability_events.findMany({
        where: {
            session_id: { in: sessionIds },
            timestamp: { gte: DAY_START, lt: DAY_END }
        },
        select: { id: true, session_id: true, timestamp: true, severity: true, type: true, details: true }
    });

    const severityValues = [...new Set(stabilityEvents.map(e => e.severity))];
    logger.info('\nValores de severity en stability_events:', severityValues);

    const bySessionStability: Record<string, { LEVE: number; MODERADA: number; GRAVE: number; [k: string]: number }> = {};
    for (const s of sessions) {
        bySessionStability[s.id] = { LEVE: 0, MODERADA: 0, GRAVE: 0 };
    }
    for (const e of stabilityEvents) {
        const sev = (e.severity || 'LEVE').toUpperCase();
        if (!bySessionStability[e.session_id][sev]) bySessionStability[e.session_id][sev] = 0;
        bySessionStability[e.session_id][sev]++;
    }

    logger.info('\n--- ESTABILIDAD por sesión (stability_events) ---');
    let totalLeve = 0, totalModerada = 0, totalGrave = 0;
    sessions.forEach((s, i) => {
        const counts = bySessionStability[s.id];
        const leve = counts.LEVE || 0;
        const mod = counts.MODERADA || 0;
        const grave = counts.GRAVE || 0;
        totalLeve += leve;
        totalModerada += mod;
        totalGrave += grave;
        const other = Object.entries(counts).filter(([k, v]) => !['LEVE', 'MODERADA', 'GRAVE'].includes(k) && v > 0);
        logger.info(`  Sesión ${i + 1} ${s.startTime.toISOString().slice(11, 19)}: leves ${leve}, moderadas ${mod}, graves ${grave}${other.length ? ' ' + JSON.stringify(Object.fromEntries(other)) : ''}`);
    });
    logger.info('  TOTAL ESTABILIDAD: leves', totalLeve, '| moderadas', totalModerada, '| graves', totalGrave, '| total eventos', stabilityEvents.length);

    // --- SPEED VIOLATIONS (velocidad) - modelo Prisma: speedViolation, sin campo severity (usa violationType) ---
    const speedViolations = await prisma.speedViolation.findMany({
        where: { sessionId: { in: sessionIds } },
        select: { id: true, sessionId: true, violationType: true }
    });
    const svBySession: Record<string, { leve: number; moderada: number; grave: number }> = {};
    for (const s of sessions) {
        svBySession[s.id] = { leve: 0, moderada: 0, grave: 0 };
    }
    for (const v of speedViolations) {
        const sev = (v.violationType || 'leve').toLowerCase();
        if (sev in svBySession[v.sessionId]) {
            const entry = svBySession[v.sessionId] as Record<string, number>;
            entry[sev]++;
        }
    }
    logger.info('\n--- VELOCIDAD por sesión (speed_violations / violationType) ---');
    sessions.forEach((s, i) => {
        const c = svBySession[s.id];
        logger.info(`  Sesión ${i + 1} ${s.startTime.toISOString().slice(11, 19)}: leves ${c.leve}, moderadas ${c.moderada}, graves ${c.grave}`);
    });
    const totalVelLeve = Object.values(svBySession).reduce((a, c) => a + c.leve, 0);
    const totalVelMod = Object.values(svBySession).reduce((a, c) => a + c.moderada, 0);
    const totalVelGrave = Object.values(svBySession).reduce((a, c) => a + c.grave, 0);
    logger.info('  TOTAL VELOCIDAD: leves', totalVelLeve, '| moderadas', totalVelMod, '| graves', totalVelGrave);

    // Muestra de eventos con severity distinto de LEVE (si hay)
    const noLeves = stabilityEvents.filter(e => (e.severity || '').toUpperCase() !== 'LEVE');
    if (noLeves.length > 0) {
        logger.info('\nEventos de estabilidad NO leves (muestra):', noLeves.length);
        noLeves.slice(0, 10).forEach(e => logger.info('  ', e.timestamp, e.severity, e.type));
    } else {
        logger.info('\nEn BD todos los eventos de estabilidad tienen severity LEVE (ninguno GRAVE/MODERADA).');
    }

    logger.info('\n========== FIN ==========\n');
    process.exit(0);
}

main().catch(e => {
    logger.error(e);
    process.exit(1);
});
