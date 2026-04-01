/**
 * ✅ PLASMA: Servicio de Auditoría de Decisiones
 * 
 * Registra todas las decisiones importantes del sistema para transparencia y trazabilidad.
 * Permite auditar quién/quién decidió qué, cuándo y por qué.
 */

import { AuditLog, Prisma } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { createLogger } from '../utils/logger';

const logger = createLogger('AuditService');

export interface AuditLogParams {
    decision: string;           // Tipo de decisión (ej: "VALIDATE_SESSION", "DETECT_EVENT")
    who?: string;               // userId o "SYSTEM"
    what: Record<string, unknown>;  // Datos de la decisión (sessionId, result, details, etc.)
    why?: string;               // Razón de la decisión
    confidence?: number;        // Confianza de la decisión (0-1)
    organizationId?: string;    // ID de organización
    sessionId?: string;         // ID de sesión relacionada
}

/**
 * Registra una entrada de auditoría
 * 
 * @param params Parámetros de la auditoría
 * @returns ID del registro creado
 */
export async function logAudit(params: AuditLogParams): Promise<string> {
    try {
        // No pasar FKs vacías: Prisma valida FK y '' no existe en Organization/Session
        const organizationId = params.organizationId?.trim() || undefined;
        const sessionId = params.sessionId?.trim() || undefined;

        const auditLog = await prisma.auditLog.create({
            data: {
                decision: params.decision,
                who: params.who || 'SYSTEM',
                what: params.what as Prisma.InputJsonValue,
                why: params.why,
                confidence: params.confidence,
                organizationId,
                sessionId
            }
        });

        // Log solo en debug para no saturar logs
        logger.debug(`[AUDIT] ${params.decision} registrado`, {
            id: auditLog.id,
            who: auditLog.who,
            sessionId: params.sessionId
        });

        return auditLog.id;
    } catch (error: unknown) {
        const message = error instanceof Error ? error.message : String(error);
        // No fallar si la auditoría falla (no crítico)
        logger.warn(`Error registrando auditoría: ${message}`, {
            decision: params.decision,
            sessionId: params.sessionId
        });
        return '';
    }
}

/**
 * Obtiene registros de auditoría filtrados
 */
export async function getAuditLogs(filters: {
    decision?: string;
    organizationId?: string;
    sessionId?: string;
    who?: string;
    startDate?: Date;
    endDate?: Date;
    limit?: number;
}): Promise<AuditLog[]> {
    const where: { decision?: string; organizationId?: string; sessionId?: string; who?: string; when?: { gte?: Date; lte?: Date } } = {};

    if (filters.decision) {
        where.decision = filters.decision;
    }
    if (filters.organizationId) {
        where.organizationId = filters.organizationId;
    }
    if (filters.sessionId) {
        where.sessionId = filters.sessionId;
    }
    if (filters.who) {
        where.who = filters.who;
    }
    if (filters.startDate || filters.endDate) {
        where.when = {};
        if (filters.startDate) {
            where.when.gte = filters.startDate;
        }
        if (filters.endDate) {
            where.when.lte = filters.endDate;
        }
    }

    return await prisma.auditLog.findMany({
        where,
        orderBy: { when: 'desc' },
        take: filters.limit || 100
    });
}

/**
 * Tipos de decisiones comunes (para autocompletado y consistencia)
 */
export const AuditDecisionTypes = {
    VALIDATE_SESSION: 'VALIDATE_SESSION',
    DETECT_EVENT: 'DETECT_EVENT',
    APPLY_OFFSET: 'APPLY_OFFSET',
    CALCULATE_KPI: 'CALCULATE_KPI',
    CREATE_LENS: 'CREATE_LENS',
    UPDATE_LENS: 'UPDATE_LENS',
    PROCESS_FILE: 'PROCESS_FILE',
    CORRELATE_DATA: 'CORRELATE_DATA',
    SESSION_BULK_DELETE: 'SESSION_BULK_DELETE'
} as const;

export type AuditDecisionType = typeof AuditDecisionTypes[keyof typeof AuditDecisionTypes];
