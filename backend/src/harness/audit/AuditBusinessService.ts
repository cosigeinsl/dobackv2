/**
 * Auditoría funcional (de negocio).
 *
 * Registra ACCIONES DE NEGOCIO con semántica real:
 * no "update Session" sino "SESSION_DRIVER_REASSIGNED".
 *
 * Formato de decision normalizado: BUSINESS:{ACTION}
 * (vs TECHNICAL:{Model}.{ACTION} y HTTP:{METHOD})
 */

import { Prisma } from '@prisma/client';
import { prisma } from '../../lib/prisma';
import { createLogger } from '../../utils/logger';
import { getAuditContext } from './AuditContext';

const logger = createLogger('AuditBusiness');

// ─── Acciones de negocio ─────────────────────────────────────────────────

export const BusinessAction = {
    /** Evaluación automática persistida (cuando exista el flujo evaluate→persist). */
    SESSION_EVALUATED: 'SESSION_EVALUATED',
    /** Evaluación sobreescrita manualmente por un instructor. */
    SESSION_MANUAL_OVERRIDE: 'SESSION_MANUAL_OVERRIDE',
    /** Sesión reprocesada administrativamente (FINISHED → PROCESSED). */
    SESSION_REPROCESSED: 'SESSION_REPROCESSED',
    /** Conductor asignado a una sesión (antes no tenía). */
    SESSION_DRIVER_ASSIGNED: 'SESSION_DRIVER_ASSIGNED',
    /** Conductor reasignado a una sesión (tenía otro). */
    SESSION_DRIVER_REASSIGNED: 'SESSION_DRIVER_REASSIGNED',
    /** Conductor desasignado de una sesión. */
    SESSION_DRIVER_UNASSIGNED: 'SESSION_DRIVER_UNASSIGNED',
    /** Ingesta reprocesada manualmente (admin/manager). */
    INGESTION_REPROCESSED: 'INGESTION_REPROCESSED',
    /** Borrado masivo: todos los datos de una organización (v15 S2-01). */
    DATA_DELETED_ALL: 'DATA_DELETED_ALL',
    /** Borrado masivo: todos los datos de un vehículo (v15 S2-01). */
    DATA_DELETED_VEHICLE: 'DATA_DELETED_VEHICLE',
} as const;

export type BusinessActionType = typeof BusinessAction[keyof typeof BusinessAction];

// ─── Tipos de recurso ────────────────────────────────────────────────────

export const ResourceType = {
    SESSION: 'Session',
    TRAINING_SESSION: 'TrainingSession',
    SESSION_EVALUATION: 'SessionEvaluation',
    VEHICLE: 'Vehicle',
    INGESTION_JOB: 'IngestionJob',
    ORGANIZATION: 'Organization',
} as const;

export type ResourceTypeValue = typeof ResourceType[keyof typeof ResourceType];

// ─── Interfaz del evento ─────────────────────────────────────────────────

export interface BusinessEventParams {
    actionType: BusinessActionType;
    resourceType: ResourceTypeValue;
    resourceId: string;
    summary: string;
    metadata?: Record<string, unknown>;
}

// ─── Función principal ───────────────────────────────────────────────────

/**
 * Registra un evento de negocio en AuditLog.
 * decision: BUSINESS:{actionType}
 * what.type: 'business'
 */
export function auditBusinessEvent(params: BusinessEventParams): void {
    try {
        const ctx = getAuditContext();

        const what: Record<string, unknown> = {
            type: 'business',
            requestId: ctx?.requestId ?? null,
            actorType: ctx?.actor?.type ?? 'system',
            actionType: params.actionType,
            resourceType: params.resourceType,
            resourceId: params.resourceId,
            summary: params.summary,
        };

        if (params.metadata) {
            what.metadata = params.metadata;
        }

        prisma.auditLog
            .create({
                data: {
                    decision: `BUSINESS:${params.actionType}`,
                    who: ctx?.actor?.id ?? 'SYSTEM',
                    what: what as Prisma.InputJsonValue,
                    organizationId: ctx?.organizationId?.trim() || undefined,
                },
            })
            .catch((err: unknown) => {
                logger.debug('Business audit event failed', {
                    actionType: params.actionType,
                    resourceId: params.resourceId,
                    error: err instanceof Error ? err.message : String(err),
                });
            });
    } catch {
        // Silencioso: auditoría NUNCA rompe la app
    }
}
