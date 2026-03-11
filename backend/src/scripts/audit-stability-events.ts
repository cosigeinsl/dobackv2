/**
 * Script de auditoría de eventos de estabilidad
 *
 * Consulta stability_events de las últimas N sesiones y genera estadísticas:
 * - Distribución por severidad (grave, moderada, leve)
 * - Distribución por tipo de evento
 * - Distribución por SI (rango)
 * - Sesiones con más eventos
 * - Patrones de sobre-estimación
 *
 * Uso:
 *   npm run audit:stability-events
 *   npm run audit:stability-events -- --sessions=50
 *   npm run audit:stability-events -- --days=7
 */

import './regenerar-env';
import { prisma } from '../lib/prisma';
import { logger } from '../utils/logger';
import { resolveStabilitySeverityForEvent } from '../utils/severity';

type RawSi = number | string | null | undefined;

function normalizeSiValue(raw: RawSi): number {
    if (raw === null || raw === undefined) return 0;
    const value = Number(raw);
    if (!Number.isFinite(value)) return 0;
    if (value > 1 && value <= 120) return Math.min(Math.max(value / 100, 0), 1);
    if (value > 0 && value < 0.2) {
        const scaled = value * 100;
        if (scaled <= 1.2) return Math.min(Math.max(scaled, 0), 1);
    }
    if (value < 0) return 0;
    return Math.min(Math.max(value, 0), 1);
}

function extractSi(details: unknown): number | null {
    const d = details as { si?: number; valores?: { si?: number } } | null | undefined;
    const raw = d?.valores?.si ?? d?.si ?? null;
    if (raw == null) return null;
    const si = normalizeSiValue(raw);
    return si > 0 ? si : null;
}

interface AuditArgs {
    sessionsLimit: number;
    daysLimit: number | null;
}

function parseArgs(): AuditArgs {
    const args = process.argv.slice(2);
    let sessionsLimit = 100;
    let daysLimit: number | null = null;

    for (const arg of args) {
        if (arg.startsWith('--sessions=')) {
            sessionsLimit = parseInt(arg.split('=')[1], 10) || 100;
        } else if (arg.startsWith('--days=')) {
            daysLimit = parseInt(arg.split('=')[1], 10) || 7;
        }
    }

    return { sessionsLimit, daysLimit };
}

async function main() {
    const { sessionsLimit, daysLimit } = parseArgs();

    logger.info('Iniciando auditoría de eventos de estabilidad', {
        sessionsLimit,
        daysLimit: daysLimit ?? 'sin límite'
    });

    // Obtener sesiones recientes
    const sessionWhere: { startTime?: { gte: Date } } = {};
    if (daysLimit) {
        const since = new Date();
        since.setDate(since.getDate() - daysLimit);
        sessionWhere.startTime = { gte: since };
    }

    const sessions = await prisma.session.findMany({
        where: sessionWhere,
        select: { id: true, vehicleId: true, startTime: true, organizationId: true },
        orderBy: { startTime: 'desc' },
        take: sessionsLimit
    });

    const sessionIds = sessions.map((s) => s.id);

    if (sessionIds.length === 0) {
        logger.warn('No se encontraron sesiones');
        process.exit(0);
    }

    const events = await prisma.stability_events.findMany({
        where: { session_id: { in: sessionIds } },
        select: {
            id: true,
            session_id: true,
            timestamp: true,
            type: true,
            severity: true,
            details: true,
            confidence: true
        },
        orderBy: { timestamp: 'asc' }
    });

    logger.info(`Sesiones analizadas: ${sessions.length}, Eventos totales: ${events.length}`);

    // Distribución por severidad (usando resolveStabilitySeverityForEvent)
    const bySeverity: Record<string, number> = { grave: 0, moderada: 0, leve: 0 };
    const byType: Record<string, number> = {};
    const bySiBucket: Record<string, number> = {
        'SI<0.20': 0,
        '0.20<=SI<0.35': 0,
        '0.35<=SI<0.50': 0,
        'SI>=0.50': 0,
        'SI_null': 0
    };
    const eventsPerSession: Record<string, number> = {};
    const siValues: number[] = [];

    for (const event of events) {
        const sev = resolveStabilitySeverityForEvent({
            severity: event.severity,
            details: event.details,
            type: event.type
        });
        bySeverity[sev] = (bySeverity[sev] ?? 0) + 1;

        const types = (event.type || '').split(',').map((t) => t.trim()).filter(Boolean);
        for (const t of types) {
            byType[t] = (byType[t] ?? 0) + 1;
        }
        if (types.length === 0) {
            byType['SIN_TIPO'] = (byType['SIN_TIPO'] ?? 0) + 1;
        }

        const si = extractSi(event.details);
        if (si !== null) {
            siValues.push(si);
            if (si < 0.2) bySiBucket['SI<0.20']++;
            else if (si < 0.35) bySiBucket['0.20<=SI<0.35']++;
            else if (si < 0.5) bySiBucket['0.35<=SI<0.50']++;
            else bySiBucket['SI>=0.50']++;
        } else {
            bySiBucket['SI_null']++;
        }

        eventsPerSession[event.session_id] = (eventsPerSession[event.session_id] ?? 0) + 1;
    }

    // Top sesiones con más eventos
    const topSessions = Object.entries(eventsPerSession)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 10);

    // Estadísticas SI
    const siStats =
        siValues.length > 0
            ? {
                  min: Math.min(...siValues),
                  max: Math.max(...siValues),
                  mean: siValues.reduce((a, b) => a + b, 0) / siValues.length,
                  count: siValues.length
              }
            : null;

    const report = {
        resumen: {
            sesionesAnalizadas: sessions.length,
            eventosTotales: events.length,
            eventosPorSesionPromedio:
                sessions.length > 0 ? (events.length / sessions.length).toFixed(2) : 0
        },
        porSeveridad: bySeverity,
        porSeveridadPorcentaje: {
            grave: events.length > 0 ? ((bySeverity.grave / events.length) * 100).toFixed(1) + '%' : '0%',
            moderada: events.length > 0 ? ((bySeverity.moderada / events.length) * 100).toFixed(1) + '%' : '0%',
            leve: events.length > 0 ? ((bySeverity.leve / events.length) * 100).toFixed(1) + '%' : '0%'
        },
        porTipo: Object.entries(byType)
            .sort((a, b) => b[1] - a[1])
            .slice(0, 20)
            .reduce((acc, [k, v]) => ({ ...acc, [k]: v }), {} as Record<string, number>),
        porSiBucket: bySiBucket,
        siStats,
        topSesionesConMasEventos: topSessions.map(([sid, count]) => {
            const s = sessions.find((x) => x.id === sid);
            return {
                sessionId: sid.substring(0, 8) + '...',
                vehicleId: s?.vehicleId ?? '?',
                eventos: count
            };
        }),
        recomendaciones: [] as string[]
    };

    // Generar recomendaciones
    const pctLeve = events.length > 0 ? (bySeverity.leve / events.length) * 100 : 0;
    if (pctLeve > 70) {
        report.recomendaciones.push(
            `Más del 70% de eventos son LEVES. Considerar filtro minSeverity=moderada para vistas operativas.`
        );
    }
    if (byType['RIESGO_VUELCO'] && byType['RIESGO_VUELCO'] > events.length * 0.5) {
        report.recomendaciones.push(
            `RIESGO_VUELCO representa >50% de tipos. Condición SI<0.30 puede ser demasiado amplia.`
        );
    }
    if (bySiBucket['SI_null'] > events.length * 0.1) {
        report.recomendaciones.push(
            `Más del 10% de eventos tienen SI null. Revisar persistencia de details.si.`
        );
    }

    logger.info('=== INFORME AUDITORÍA EVENTOS ESTABILIDAD ===');
    logger.info(JSON.stringify(report, null, 2));
    logger.info('=== FIN INFORME ===');

    await prisma.$disconnect();
}

main().catch((err) => {
    logger.error('Error en auditoría', { error: err });
    process.exit(1);
});
