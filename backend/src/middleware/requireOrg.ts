/**
 * 🔐 MIDDLEWARE UNIFICADO: Validación de Organización
 * 
 * Este middleware REEMPLAZA la duplicidad de:
 * - attachOrg.ts
 * - validateOrganization.ts
 * 
 * FLUJO OBLIGATORIO para todas las rutas API:
 *   router.use(authenticate) → router.use(requireOrg)
 * 
 * REGLAS:
 * - Requiere que `authenticate` se haya ejecutado antes
 * - GLOBAL_ADMIN: Puede acceder a cualquier organización (cross-org, logged to AuditLog)
 * - ADMIN: Admin de su propia organización (NO puede cross-org)
 * - MANAGER/USER: Solo puede acceder a su propia organización
 * - Siempre asigna `req.orgId` para uso downstream
 *
 * FUENTE ÚNICA: En handlers usar solo `req.orgId`. No usar `req.user.organizationId`.
 * 
 * @version 2.0 - Unificado (Auditoría 2026-01-05)
 */

import { Request, Response, NextFunction } from 'express';
import { enrichAuditContext } from '../harness/audit/AuditContext';
import { prisma } from '../lib/prisma';
import { createLogger } from '../utils/logger';

const logger = createLogger('requireOrg');

// Extender la interfaz Request
declare global {
    namespace Express {
        interface Request {
            orgId?: string;
            org?: {
                id: string;
                fromToken: boolean;
            };
        }
    }
}

/**
 * Middleware unificado para validación de organización
 * 
 * IMPORTANTE: Debe ejecutarse DESPUÉS de `authenticate`
 */
export const requireOrg = (req: Request, res: Response, next: NextFunction) => {
    try {
        const user = req.user;

        // 1. Verificar que el usuario esté autenticado
        if (!user) {
            logger.warn('❌ requireOrg: Usuario no autenticado', {
                path: req.path,
                ip: req.ip
            });
            return res.status(401).json({
                success: false,
                error: 'No autorizado',
                message: 'Debe estar autenticado para acceder a este recurso'
            });
        }

        // 2. Obtener organizationId del usuario (BD/token)
        const userOrgId = user.organizationId;

        if (!userOrgId) {
            // v15 T3-02: Solo GLOBAL_ADMIN (superadmin de plataforma) puede acceder sin orgId.
            // ADMIN con organizationId null es un error de datos, no un estado legítimo —
            // permitir x-organization-id desde cualquier ADMIN convierte esa brecha en IDOR universal.
            if (user.role === 'GLOBAL_ADMIN') {
                const explicitOrgId = req.get('x-organization-id') as string | undefined;
                if (explicitOrgId) {
                    // T3-01 FIX: auditar acceso cross-org también cuando ADMIN sin orgId usa header
                    prisma.auditLog.create({
                        data: {
                            decision: 'CROSS_ORG_ACCESS',
                            who: user.id,
                            what: {
                                email: user.email,
                                sourceOrgId: null,
                                targetOrgId: explicitOrgId,
                                endpoint: req.method + ' ' + req.originalUrl,
                                ip: req.ip,
                                via: 'x-organization-id header (no user org)'
                            },
                            why: `${user.role} cross-org access (user has no orgId)`,
                            organizationId: explicitOrgId
                        }
                    }).catch((err: unknown) => {
                        logger.error('Failed to write cross-org AuditLog (no-orgId path)', { error: err });
                    });

                    logger.warn(`${user.role} cross-org access (no user orgId)`, {
                        adminUserId: user.id,
                        adminEmail: user.email,
                        targetOrgId: explicitOrgId,
                        endpoint: req.method + ' ' + req.originalUrl
                    });

                    req.orgId = explicitOrgId;
                    req.org = { id: explicitOrgId, fromToken: false };
                    if (req.user) req.user.organizationId = explicitOrgId;
                    return next();
                }
                // T3-01 FIX: auditar también cuando se accede sin orgId (listado global)
                logger.warn(`${user.role} global access without orgId`, {
                    adminUserId: user.id,
                    adminEmail: user.email,
                    endpoint: req.method + ' ' + req.originalUrl,
                    ip: req.ip
                });
                // Allow access with undefined orgId ONLY for org-listing endpoints
                req.orgId = undefined;
                req.org = { id: '', fromToken: true };
                if (req.user) req.user.organizationId = null;
                return next();
            }
            logger.warn('❌ requireOrg: Usuario sin organización', {
                userId: user.id,
                email: user.email,
                path: req.path
            });
            return res.status(403).json({
                success: false,
                error: 'Organización no encontrada',
                message: 'Su cuenta no está asociada a ninguna organización'
            });
        }

        // 3. Verificar si se solicita otra organización (query, body o header X-Organization-ID)
        const requestedOrgId = (req.query.organizationId as string) ||
                              (req.body?.organizationId as string) ||
                              (req.get('x-organization-id') as string);

        // 4. Determinar orgId final según rol
        let finalOrgId: string;

        if (requestedOrgId && requestedOrgId !== userOrgId) {
            // Se solicita otra organización — SOLO GLOBAL_ADMIN puede
            if (user.role === 'GLOBAL_ADMIN') {
                finalOrgId = requestedOrgId;

                // Audit trail persistente en DB (no solo logs)
                prisma.auditLog.create({
                    data: {
                        decision: 'CROSS_ORG_ACCESS',
                        who: user.id,
                        what: {
                            email: user.email,
                            sourceOrgId: userOrgId,
                            targetOrgId: requestedOrgId,
                            endpoint: req.method + ' ' + req.originalUrl,
                            ip: req.ip
                        },
                        why: 'GLOBAL_ADMIN cross-org access',
                        organizationId: requestedOrgId
                    }
                }).catch((err: unknown) => {
                    logger.error('Failed to write cross-org AuditLog', { error: err });
                });

                logger.warn('GLOBAL_ADMIN cross-org access', {
                    adminUserId: user.id,
                    adminEmail: user.email,
                    sourceOrgId: userOrgId,
                    targetOrgId: requestedOrgId,
                    endpoint: req.method + ' ' + req.originalUrl
                });
            } else {
                // ADMIN, MANAGER, OPERATOR, VIEWER — NO pueden cross-org
                logger.warn('Intento de acceso cross-org bloqueado', {
                    userId: user.id,
                    userRole: user.role,
                    userOrgId,
                    requestedOrgId,
                    path: req.path,
                    ip: req.ip
                });
                return res.status(403).json({
                    success: false,
                    error: 'Acceso denegado',
                    message: 'No tiene permisos para acceder a datos de otra organización'
                });
            }
        } else {
            // Usar organización del usuario
            finalOrgId = userOrgId;
        }

        // 5. Asignar orgId al request (para uso downstream)
        req.orgId = finalOrgId;
        req.org = {
            id: finalOrgId,
            fromToken: finalOrgId === userOrgId
        };

        // 6. También asignar a user para compatibilidad con código existente
        if (req.user) req.user.organizationId = finalOrgId;

        // 7. Enriquecer AuditContext con org efectiva
        enrichAuditContext({ organizationId: finalOrgId });

        next();

    } catch (error: unknown) {
        const appError = error instanceof Error ? error : null;
        logger.error('❌ Error en requireOrg', {
            error: appError?.message,
            stack: appError?.stack,
            path: req.path
        });
        return res.status(500).json({
            success: false,
            error: 'Error interno',
            message: 'Error validando permisos de organización'
        });
    }
};

/**
 * Alias para compatibilidad con código existente
 * @deprecated Usar requireOrg directamente
 */
export const attachOrg = requireOrg;

/**
 * Alias para compatibilidad con código existente
 * @deprecated Usar requireOrg directamente
 */
export const validateOrganization = requireOrg;
