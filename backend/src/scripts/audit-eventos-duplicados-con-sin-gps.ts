/**
 * Auditoría: Eventos duplicados con/sin GPS (solapamiento temporal)
 *
 * Detecta sesiones donde existen eventos con coordenadas (con GPS) y eventos sin
 * coordenadas (sin GPS) que se solapan en el tiempo, indicando posible doble conteo
 * del mismo episodio de inestabilidad.
 *
 * Uso:
 *   npm run audit:eventos-duplicados-gps
 *   npm run audit:eventos-duplicados-gps -- --sessions=50
 *   npm run audit:eventos-duplicados-gps -- --days=7
 */

import './regenerar-env';
import { prisma } from '../lib/prisma';
import { logger } from '../utils/logger';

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

/** Dos eventos se solapan si sus timestamps están a menos de 30s (episodio típico) */
const OVERLAP_TOLERANCE_MS = 30 * 1000;

async function main() {
    const { sessionsLimit, daysLimit } = parseArgs();

    logger.info('Iniciando auditoría de eventos duplicados con/sin GPS', {
        sessionsLimit,
        daysLimit: daysLimit ?? 'sin límite'
    });

    const sessionWhere: { startTime?: { gte: Date } } = {};
    if (daysLimit) {
        const since = new Date();
        since.setDate(since.getDate() - daysLimit);
        sessionWhere.startTime = { gte: since };
    }

    const sessions = await prisma.session.findMany({
        where: sessionWhere,
        select: { id: true, vehicleId: true, startTime: true },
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
            lat: true,
            lon: true,
            type: true,
            severity: true,
            details: true
        },
        orderBy: { timestamp: 'asc' }
    });

    // Agrupar por sesión
    const bySession = new Map<string, typeof events>();
    for (const e of events) {
        const list = bySession.get(e.session_id) || [];
        list.push(e);
        bySession.set(e.session_id, list);
    }

    const report: {
        sesionesAnalizadas: number;
        sesionesConEventos: number;
        sesionesConSolapamiento: string[];
        detalleSolapamientos: Array<{
            sessionId: string;
            eventoConGPS: { id: string; timestamp: string; lat: number; lon: number };
            eventoSinGPS: { id: string; timestamp: string };
            diffSegundos: number;
        }>;
        totalEventosConGPS: number;
        totalEventosSinGPS: number;
        recomendacion: string | null;
    } = {
        sesionesAnalizadas: sessions.length,
        sesionesConEventos: 0,
        sesionesConSolapamiento: [],
        detalleSolapamientos: [],
        totalEventosConGPS: 0,
        totalEventosSinGPS: 0,
        recomendacion: null
    };

    for (const [sessionId, sessionEvents] of bySession) {
        if (sessionEvents.length === 0) continue;
        report.sesionesConEventos++;

        const conGPS = sessionEvents.filter((e) => e.lat != null && e.lon != null);
        const sinGPS = sessionEvents.filter((e) => e.lat == null || e.lon == null);

        report.totalEventosConGPS += conGPS.length;
        report.totalEventosSinGPS += sinGPS.length;

        // Buscar solapamientos: evento con GPS y evento sin GPS con timestamp cercano
        for (const evCon of conGPS) {
            const tCon = evCon.timestamp.getTime();
            for (const evSin of sinGPS) {
                const tSin = evSin.timestamp.getTime();
                const diff = Math.abs(tCon - tSin);
                if (diff <= OVERLAP_TOLERANCE_MS) {
                    report.sesionesConSolapamiento.push(sessionId);
                    report.detalleSolapamientos.push({
                        sessionId: sessionId.substring(0, 8) + '...',
                        eventoConGPS: {
                            id: evCon.id.substring(0, 8) + '...',
                            timestamp: evCon.timestamp.toISOString(),
                            lat: evCon.lat!,
                            lon: evCon.lon!
                        },
                        eventoSinGPS: {
                            id: evSin.id.substring(0, 8) + '...',
                            timestamp: evSin.timestamp.toISOString()
                        },
                        diffSegundos: Math.round(diff / 1000)
                    });
                    break; // Un solapamiento por evento con GPS es suficiente
                }
            }
        }
    }

    report.sesionesConSolapamiento = [...new Set(report.sesionesConSolapamiento)];

    if (report.sesionesConSolapamiento.length > 0) {
        report.recomendacion =
            'Existen eventos con y sin GPS que se solapan en el tiempo. Considerar: ' +
            '(1) priorizar eventos con GPS y descartar sin GPS cuando solapan, o ' +
            '(2) fusionar episodios antes de generar eventos.';
    }

    logger.info('=== INFORME AUDITORÍA EVENTOS DUPLICADOS CON/SIN GPS ===');
    logger.info(JSON.stringify(report, null, 2));
    logger.info('=== FIN INFORME ===');

    await prisma.$disconnect();
}

main().catch((err) => {
    logger.error('Error en auditoría', { error: err });
    process.exit(1);
});
