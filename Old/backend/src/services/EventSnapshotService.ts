/**
 * EventSnapshotService — Captura el estado de events antes de regeneración.
 *
 * Antes de borrar stability_events para una sesión (regeneración por cambio
 * de Lens o reprocesamiento manual), este servicio guarda un snapshot con:
 * - Resumen de events por severidad
 * - IDs de los events que existían
 * - Config del Lens usado para generarlos
 *
 * Esto permite responder: "¿qué events existían el 15 de marzo?"
 */
import { EventSnapshotTrigger } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { createLogger } from '../utils/logger';

const logger = createLogger('EventSnapshotService');

/**
 * Crea un snapshot de los events actuales de una sesión ANTES de regenerar.
 * Llamar ANTES de DELETE FROM stability_events WHERE session_id = X.
 */
export async function createSnapshotBeforeRegeneration(
    sessionId: string,
    triggerReason: EventSnapshotTrigger,
    triggeredBy?: string
): Promise<string | null> {
    const events = await prisma.stability_events.findMany({
        where: { session_id: sessionId },
        select: { id: true, severity: true, lensId: true },
    });

    if (events.length === 0) {
        logger.info(`No events to snapshot for session ${sessionId}`);
        return null;
    }

    // Obtener config del Lens usado
    const lensId = events[0]?.lensId ?? null;
    const lens = lensId
        ? await prisma.lens.findUnique({
              where: { id: lensId },
              select: { id: true, version: true, config: true, effectiveDate: true },
          })
        : null;

    // Resumen por severidad
    const summary = {
        grave: events.filter((e) => e.severity?.toUpperCase().includes('GRAVE')).length,
        moderada: events.filter((e) => e.severity?.toUpperCase().includes('MODERAD')).length,
        leve: events.filter(
            (e) => !e.severity?.toUpperCase().includes('GRAVE') && !e.severity?.toUpperCase().includes('MODERAD')
        ).length,
        total: events.length,
    };

    const snapshot = await prisma.eventSnapshot.create({
        data: {
            sessionId,
            triggerReason,
            triggeredBy,
            lensId,
            lensConfigSnapshot: lens ? (lens as object) : {},
            eventSummary: summary as object,
            eventIds: events.map((e) => e.id),
        },
    });

    // Audit log
    await prisma.trainingAuditLog.create({
        data: {
            action: 'EVENTS_SNAPSHOT_CREATED',
            sessionId,
            metadata: {
                snapshotId: snapshot.id,
                triggerReason,
                triggeredBy,
                eventCount: events.length,
                summary,
            } as object,
        },
    });

    logger.info(`EventSnapshot created for session ${sessionId}`, {
        snapshotId: snapshot.id,
        eventCount: events.length,
        triggerReason,
    });

    return snapshot.id;
}

/**
 * Obtiene todos los snapshots para una sesión, ordenados por fecha.
 */
export async function getSnapshotsForSession(sessionId: string) {
    return prisma.eventSnapshot.findMany({
        where: { sessionId },
        orderBy: { snapshotAt: 'desc' },
    });
}
