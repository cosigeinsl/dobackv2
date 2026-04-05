/**
 * Servicio centralizado para borrado de sesiones.
 * Guardrail: todo borrado de Session debe pasar por aquí para auditoría obligatoria.
 *
 * @see docs/00-GENERAL/CAUSA-RAIZ-BBDD-VACIA-2026-03.md
 */

import { PrismaClient } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { logAudit } from './AuditService';
import { logger } from '../utils/logger';

export interface SessionDeleteParams {
    organizationIds: string[];
    actorUserId?: string;
    reason?: string;
    source: 'clean-all-sessions' | 'observability-delete-all' | 'admin-delete-all-data' | 'script' | 'restore';
}

export interface SessionDeleteResult {
    sessions: number;
    stabilityEvents: number;
    speedViolations: number;
    segments: number;
    gps: number;
    can: number;
    rotativo: number;
    estabilidad: number;
    geofenceEvents: number;
    operationalKeys: number;
    dataQualityMetrics: number;
    ingestionJobs: number;
    ejecucionEvento: number;
    trainingUploadLogs: number;
    processingLogs: number;
    [key: string]: number;
}

const SESSION_BULK_DELETE = 'SESSION_BULK_DELETE';

/**
 * Borra todas las sesiones de las organizaciones indicadas.
 * Registra auditoría ANTES del borrado (sessionId=null para que no se pierda en cascade).
 */
export async function deleteSessionsByOrganizations(
    params: SessionDeleteParams,
    tx?: PrismaClient
): Promise<SessionDeleteResult> {
    const { organizationIds, actorUserId, reason, source } = params;

    const orgWhere = { organizationId: { in: organizationIds } } as const;
    const sessionWhere = { Session: { organizationId: { in: organizationIds } } } as const;

    const deletedCounts: SessionDeleteResult = {
        sessions: 0,
        stabilityEvents: 0,
        speedViolations: 0,
        segments: 0,
        gps: 0,
        can: 0,
        rotativo: 0,
        estabilidad: 0,
        geofenceEvents: 0,
        operationalKeys: 0,
        dataQualityMetrics: 0,
        ingestionJobs: 0,
        ejecucionEvento: 0,
        trainingUploadLogs: 0,
        processingLogs: 0
    };

    const executeWithClient = async (client: PrismaClient): Promise<SessionDeleteResult> => {
        let sessionCountBeforeDelete = 0;
        try {
            sessionCountBeforeDelete = await client.session.count({ where: orgWhere });
        } catch {
            // Ignorar si falla
        }

        // 1. Auditoría ANTES del borrado (sessionId=null para que no se pierda en cascade)
        await logAudit({
            decision: SESSION_BULK_DELETE,
            who: actorUserId ?? 'SYSTEM',
            what: {
                organizationIds,
                sessionCountBeforeDelete,
                source,
                reason: reason ?? 'No especificado'
            },
            why: reason ?? `Borrado masivo desde ${source}`,
            organizationId: organizationIds[0] ?? undefined,
            sessionId: undefined
        });

        logger.warn(`[SESSION_DELETE] Iniciando borrado de sesiones`, {
            organizationIds,
            sessionCountBeforeDelete,
            source,
            actorUserId
        });

        // 2. Eliminar dependientes en orden
        const seg = await client.operationalStateSegment.deleteMany({ where: sessionWhere });
        deletedCounts.segments = seg.count;

        try {
            const opk = await client.operationalKey.deleteMany({ where: sessionWhere });
            deletedCounts.operationalKeys = opk.count;
        } catch {
            // Tabla puede no existir
        }

        const stbEvents = await client.stability_events.deleteMany({ where: sessionWhere });
        deletedCounts.stabilityEvents = stbEvents.count;

        const speed = await client.speedViolation.deleteMany({ where: sessionWhere });
        deletedCounts.speedViolations = speed.count;

        const gfe = await client.geofenceEvent.deleteMany({ where: orgWhere });
        deletedCounts.geofenceEvents = gfe.count;

        try {
            const ij = await client.ingestionJob.deleteMany({ where: orgWhere });
            deletedCounts.ingestionJobs = ij.count;
        } catch {
            // Tabla puede no existir
        }

        const gps = await client.gpsMeasurement.deleteMany({ where: sessionWhere });
        deletedCounts.gps = gps.count;

        const can = await client.canMeasurement.deleteMany({ where: sessionWhere });
        deletedCounts.can = can.count;

        const rot = await client.rotativoMeasurement.deleteMany({ where: sessionWhere });
        deletedCounts.rotativo = rot.count;

        const stb = await client.stabilityMeasurement.deleteMany({ where: sessionWhere });
        deletedCounts.estabilidad = stb.count;

        try {
            const metrics = await client.dataQualityMetrics.deleteMany({ where: sessionWhere });
            deletedCounts.dataQualityMetrics = metrics.count;
        } catch {
            // Tabla puede no existir
        }

        // EjecucionEvento (AccionDisparada primero por FK)
        try {
            const ejecIds = (await client.ejecucionEvento.findMany({
                where: sessionWhere,
                select: { id: true }
            })).map((e) => e.id);
            if (ejecIds.length > 0) {
                await client.accionDisparada.deleteMany({ where: { ejecucionId: { in: ejecIds } } });
            }
            const evt = await client.ejecucionEvento.deleteMany({ where: sessionWhere });
            deletedCounts.ejecucionEvento = evt.count;
        } catch {
            // Tabla puede no existir
        }

        // TrainingUploadLog (onDelete: Restrict — MUST delete before sessions)
        try {
            const tul = await client.trainingUploadLog.deleteMany({ where: sessionWhere });
            deletedCounts.trainingUploadLogs = tul.count;
        } catch {
            // Tabla puede no existir
        }

        // ProcessingLog
        try {
            const pl = await client.processingLog.deleteMany({ where: sessionWhere });
            deletedCounts.processingLogs = pl.count;
        } catch {
            // Tabla puede no existir
        }

        // 3. Eliminar sesiones (tabla padre)
        const ses = await client.session.deleteMany({ where: orgWhere });
        deletedCounts.sessions = ses.count;

        logger.warn(`[SESSION_DELETE] Borrado completado`, {
            organizationIds,
            deletedCounts,
            source
        });

        return deletedCounts;
    };

    if (tx) {
        return executeWithClient(tx);
    }

    return await prisma.$transaction(
        (txInner) => executeWithClient(txInner as PrismaClient),
        { timeout: 600000, maxWait: 30000 }
    );
}
