/**
 * Audit Trail automático via Prisma $extends (query component).
 *
 * Intercepta mutaciones en tablas críticas y las logea en AuditLog con:
 * - requestId (correlación con HTTP request / cron job / worker)
 * - actor (user / system / cron / worker)
 * - organizationId (del contexto, no solo de los args)
 * - type: 'technical' + decision: TECHNICAL:{Model}.{ACTION}
 *
 * Fire-and-forget: nunca bloquea ni rompe la operación original.
 *
 * Usa $extends (Prisma 4.16+) en vez de $use (deprecated, eliminado en Prisma 7.x).
 */

import { Prisma, PrismaClient } from '@prisma/client';
import { createLogger } from '../../utils/logger';
import { getAuditContext } from './AuditContext';

const logger = createLogger('AuditTrail');

/** Tablas con datos de negocio que DEBEN auditarse. */
const AUDITED_MODELS = new Set([
    'Session',
    'Vehicle',
    'Organization',
    'User',
    'StabilityMeasurement',
    'GpsMeasurement',
    'CanMeasurement',
    'RotativoMeasurement',
    'SpeedViolation',
    'stability_events',
    'Geofence',
    'GeofenceEvent',
    'IngestionJob',
    'AdvancedVehicleKPI',
    'OperationalKey',
    'OperationalStateSegment',
    'Lens',
    'Evidence',
]);

/** Acciones que representan mutaciones de datos. */
const MUTATION_ACTIONS = new Set([
    'create',
    'update',
    'delete',
    'upsert',
    'createMany',
    'updateMany',
    'deleteMany',
]);

/** Extrae resumen compacto de args. Evita payloads enormes. */
function summarizeArgs(action: string, args: Record<string, unknown>): Record<string, unknown> {
    const summary: Record<string, unknown> = {};

    if (args.where) {
        summary.where = args.where;
    }

    if (args.data && (action === 'create' || action === 'upsert')) {
        const data = args.data as Record<string, unknown>;
        const compact: Record<string, unknown> = {};
        for (const [key, value] of Object.entries(data)) {
            if (Array.isArray(value)) {
                compact[key] = `[Array(${value.length})]`;
            } else if (typeof value === 'object' && value !== null && !(value instanceof Date)) {
                compact[key] = '[Object]';
            } else {
                compact[key] = value;
            }
        }
        summary.data = compact;
    }

    if (action === 'createMany' && args.data && Array.isArray(args.data)) {
        summary.count = (args.data as unknown[]).length;
    }

    if (args.data && (action === 'update' || action === 'updateMany')) {
        summary.updatedFields = Object.keys(args.data as Record<string, unknown>);
    }

    return summary;
}

function extractOrgIdFromArgs(args: Record<string, unknown>): string | undefined {
    const where = args.where as Record<string, unknown> | undefined;
    const data = args.data as Record<string, unknown> | undefined;
    return (where?.organizationId ?? data?.organizationId) as string | undefined;
}

function extractResultId(result: unknown): string | undefined {
    if (result && typeof result === 'object' && 'id' in result) {
        return String((result as Record<string, unknown>).id);
    }
    return undefined;
}

/**
 * Fire-and-forget: logea una mutación en AuditLog.
 * Usa el PrismaClient BASE (sin extensiones) para evitar recursión infinita.
 */
function logMutation(
    basePrisma: PrismaClient,
    model: string,
    action: string,
    args: Record<string, unknown>,
    result: unknown,
): void {
    const ctx = getAuditContext();

    setImmediate(() => {
        const argsSummary = summarizeArgs(action, args);
        const resultId = extractResultId(result);

        if (resultId) argsSummary.resultId = resultId;
        if (result && typeof result === 'object' && 'count' in result) {
            argsSummary.rowsAffected = (result as { count: number }).count;
        }

        const orgId = ctx?.organizationId ?? extractOrgIdFromArgs(args);

        basePrisma.auditLog
            .create({
                data: {
                    decision: `TECHNICAL:${model}.${action.toUpperCase()}`,
                    who: ctx?.actor?.id ?? 'SYSTEM',
                    what: {
                        type: 'technical',
                        requestId: ctx?.requestId ?? null,
                        actorType: ctx?.actor?.type ?? 'system',
                        businessAction: ctx?.businessAction ?? null,
                        model,
                        action,
                        ...argsSummary,
                    } as Prisma.InputJsonValue,
                    organizationId: orgId?.trim() || undefined,
                },
            })
            .catch((err: unknown) => {
                logger.debug('Audit trail log failed', {
                    model,
                    action,
                    error: err instanceof Error ? err.message : String(err),
                });
            });
    });
}

/**
 * Crea un query handler para un modelo auditado.
 * Intercepta mutaciones y logea sin bloquear.
 */
function createAuditHandler(basePrisma: PrismaClient) {
    return {
        async $allOperations({ model, operation, args, query }: {
            model: string;
            operation: string;
            args: Record<string, unknown>;
            query: (args: Record<string, unknown>) => Promise<unknown>;
        }) {
            const result = await query(args);

            if (model && AUDITED_MODELS.has(model) && MUTATION_ACTIONS.has(operation)) {
                logMutation(basePrisma, model, operation, args, result);
            }

            return result;
        },
    };
}

/**
 * Aplica audit trail via $extends y retorna el client extendido.
 * El client base se guarda para escribir audit logs sin recursión.
 */
export function createAuditedPrismaClient(basePrisma: PrismaClient) {
    if (process.env.NODE_ENV === 'test') {
        logger.info('Audit trail desactivado en entorno de test');
        return basePrisma;
    }

    const extended = basePrisma.$extends({
        query: {
            $allModels: createAuditHandler(basePrisma),
        },
    });

    logger.info(`Audit trail activo — ${AUDITED_MODELS.size} modelos, ${MUTATION_ACTIONS.size} acciones`);

    return extended;
}
