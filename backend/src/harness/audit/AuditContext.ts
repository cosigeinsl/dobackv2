/**
 * Contexto de auditoría propagado por AsyncLocalStorage.
 *
 * Cada operación que entra al sistema (HTTP request, cron tick, worker job)
 * genera un contexto con requestId + actor + orgId que viaja por toda la
 * call chain. El Prisma middleware y el HTTP audit middleware lo leen para
 * correlacionar entries en AuditLog.
 *
 * El objeto es MUTABLE: se crea con requestId al inicio y se enriquece
 * con actor/orgId después de auth.
 */

import { AsyncLocalStorage } from 'node:async_hooks';
import { randomUUID } from 'node:crypto';

export interface AuditActor {
    type: 'user' | 'system' | 'cron' | 'worker';
    id: string;
}

export interface AuditContext {
    /** UUID único por request/job/cron-tick. Pegamento entre entries. */
    requestId: string;
    /** Quién ejecuta: usuario, sistema, cron o worker. Enriquecido post-auth. */
    actor?: AuditActor;
    /** Acción de negocio semántica (ej: 'session.ingest', 'vehicle.reassign'). Opcional, puesto por el servicio. */
    businessAction?: string;
    /** Org efectiva del request (req.orgId post-requireOrg). */
    organizationId?: string;
    /** Timestamp de inicio. */
    startedAt: Date;
}

/** Store global. Un contexto por async call chain. */
export const auditStore = new AsyncLocalStorage<AuditContext>();

/**
 * Crea un nuevo contexto de auditoría y ejecuta fn dentro de él.
 * Para HTTP: llamar en server.ts después de asignar requestId.
 * Para cron/worker: llamar al inicio del job.
 */
export function runWithAuditContext(
    seed: Pick<AuditContext, 'requestId'> & Partial<AuditContext>,
    fn: () => void,
): void {
    const ctx: AuditContext = {
        requestId: seed.requestId,
        actor: seed.actor,
        businessAction: seed.businessAction,
        organizationId: seed.organizationId,
        startedAt: seed.startedAt ?? new Date(),
    };
    auditStore.run(ctx, fn);
}

/**
 * Shortcut para cron/worker: genera requestId automático.
 * Preserva el return value de fn para que BullMQ workers no pierdan datos.
 */
export function runWithSystemContext<T = void>(
    actor: AuditActor,
    fn: () => Promise<T>,
): Promise<T> {
    return new Promise<T>((resolve, reject) => {
        const ctx: AuditContext = {
            requestId: randomUUID(),
            actor,
            startedAt: new Date(),
        };
        auditStore.run(ctx, () => fn().then(resolve, reject));
    });
}

/** Lee el contexto actual (puede ser undefined fuera de un run). */
export function getAuditContext(): AuditContext | undefined {
    return auditStore.getStore();
}

/** Enriquece el contexto actual. No-op si no hay contexto activo. */
export function enrichAuditContext(patch: Partial<Omit<AuditContext, 'requestId' | 'startedAt'>>): void {
    const ctx = auditStore.getStore();
    if (!ctx) return;
    if (patch.actor) ctx.actor = patch.actor;
    if (patch.organizationId !== undefined) ctx.organizationId = patch.organizationId;
    if (patch.businessAction) ctx.businessAction = patch.businessAction;
}
