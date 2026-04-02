/**
 * HTTP Audit Middleware — registra requests HTTP en AuditLog con correlación.
 *
 * Escribe entries con type: 'http' y el requestId del AuditContext,
 * permitiendo correlacionar con entries type: 'technical' del Prisma middleware.
 *
 * Solo logea mutaciones (POST, PUT, PATCH, DELETE) por defecto.
 * GET no se logea para evitar ruido.
 */

import { NextFunction, Request, Response } from 'express';
import { Prisma } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { logger } from '../utils/logger';
import { getAuditContext } from '../harness/audit/AuditContext';

/** Métodos HTTP que representan mutaciones. GETs no se auditan. */
const AUDITED_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

/**
 * Middleware de auditoría HTTP.
 * Logea requests de mutación con requestId para correlación con audit trail Prisma.
 */
export const auditMiddleware = (resourceType: string) => {
    return (req: Request, res: Response, next: NextFunction) => {
        if (!AUDITED_METHODS.has(req.method)) {
            return next();
        }

        const originalEnd = res.end.bind(res);

        res.end = function (this: Response, ...args: unknown[]) {
            // Fire-and-forget: nunca bloquea la respuesta
            try {
                const ctx = getAuditContext();

                const what: Record<string, unknown> = {
                    type: 'http',
                    requestId: ctx?.requestId ?? req.requestId ?? null,
                    method: req.method,
                    path: req.originalUrl || req.path,
                    resourceType,
                    statusCode: res.statusCode,
                    ip: req.ip,
                    userAgent: req.get('user-agent'),
                };

                // Body solo para mutaciones, truncado si es muy grande
                if (req.body && typeof req.body === 'object') {
                    const bodyKeys = Object.keys(req.body);
                    if (bodyKeys.length <= 20) {
                        what.bodyKeys = bodyKeys;
                    } else {
                        what.bodyKeys = bodyKeys.slice(0, 20);
                        what.bodyKeysTruncated = true;
                    }
                }

                // Params de ruta (ej: :id)
                if (req.params && Object.keys(req.params).length > 0) {
                    what.params = req.params;
                }

                prisma.auditLog
                    .create({
                        data: {
                            decision: `HTTP:${req.method}`,
                            who: ctx?.actor?.id ?? req.user?.id ?? null,
                            what: what as Prisma.InputJsonValue,
                            organizationId: ctx?.organizationId ?? req.orgId ?? undefined,
                        },
                    })
                    .catch((err: unknown) => {
                        logger.debug('HTTP audit log failed', {
                            error: err instanceof Error ? err.message : String(err),
                        });
                    });
            } catch {
                // Silencioso
            }

            return originalEnd(...args);
        };

        next();
    };
};

/**
 * Middleware para auditar cambios sensibles (admin, delete, config).
 * Registra body completo ANTES de la operación.
 */
export const auditSensitiveChanges = () => {
    return (req: Request, res: Response, next: NextFunction) => {
        const ctx = getAuditContext();

        const what: Record<string, unknown> = {
            type: 'http-sensitive',
            requestId: ctx?.requestId ?? req.requestId ?? null,
            method: req.method,
            path: req.originalUrl || req.path,
            ip: req.ip,
            userAgent: req.get('user-agent'),
            bodySnapshot: req.body,
        };

        prisma.auditLog
            .create({
                data: {
                    decision: 'SENSITIVE_CHANGE',
                    who: ctx?.actor?.id ?? req.user?.id ?? null,
                    what: what as Prisma.InputJsonValue,
                    organizationId: ctx?.organizationId ?? req.orgId ?? undefined,
                },
            })
            .catch((err: unknown) => {
                logger.debug('Sensitive audit log failed', {
                    error: err instanceof Error ? err.message : String(err),
                });
            });

        next();
    };
};

/**
 * Middleware para auditar accesos a recursos sensibles.
 */
export const auditAccess = () => {
    return (req: Request, res: Response, next: NextFunction) => {
        const ctx = getAuditContext();

        prisma.auditLog
            .create({
                data: {
                    decision: 'ACCESS',
                    who: ctx?.actor?.id ?? req.user?.id ?? null,
                    what: {
                        type: 'access',
                        requestId: ctx?.requestId ?? req.requestId ?? null,
                        method: req.method,
                        path: req.originalUrl || req.path,
                        query: req.query,
                    } as Prisma.InputJsonValue,
                    organizationId: ctx?.organizationId ?? req.orgId ?? undefined,
                },
            })
            .catch((err: unknown) => {
                logger.debug('Access audit log failed', {
                    error: err instanceof Error ? err.message : String(err),
                });
            });

        next();
    };
};
