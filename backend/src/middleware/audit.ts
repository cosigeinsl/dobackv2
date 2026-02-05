import { NextFunction, Request, Response } from 'express';
import { prisma } from '../lib/prisma';
import { logger } from '../utils/logger';

interface AuditLogData {
    userId?: string;
    action: string;
    resource: string;
    resourceId?: string;
    details?: object;
    ip?: string;
    userAgent?: string;
}

// Crear registro de auditoría (mapeado al modelo Prisma AuditLog: decision, who, when, what)
const createAuditLog = async (data: AuditLogData) => {
    try {
        await prisma.auditLog.create({
            data: {
                decision: data.action,
                who: data.userId ?? null,
                when: new Date(),
                what: {
                    resource: data.resource,
                    resourceId: data.resourceId,
                    details: data.details ?? {},
                    ip: data.ip,
                    userAgent: data.userAgent
                } as object
            }
        });
    } catch (error) {
        logger.error('Error creando registro de auditoría', { error, data });
    }
};

// Middleware de auditoría
export const auditMiddleware = (resourceType: string) => {
    return (req: Request, res: Response, next: NextFunction) => {
        const user = (req as any).user;
        const originalEnd = res.end.bind(res);

        res.end = function (this: Response, ...args: any[]) {
            const runAudit = () => {
                try {
                    const auditData: AuditLogData = {
                        userId: user?.id,
                        action: req.method,
                        resource: resourceType,
                        resourceId: req.params.id != null ? String(req.params.id) : undefined,
                        details: {
                            query: req.query,
                            body: req.method !== 'GET' ? req.body : undefined,
                            status: res.statusCode
                        },
                        ip: req.ip,
                        userAgent: req.get('user-agent')
                    };
                    createAuditLog(auditData).catch((err) =>
                        logger.error('Error en middleware de auditoría', { error: err })
                    );
                } catch (error) {
                    logger.error('Error en middleware de auditoría', { error });
                }
            };
            runAudit();
            return originalEnd(...args);
        };

        next();
    };
};

// Middleware para auditar cambios sensibles
export const auditSensitiveChanges = () => {
    return (req: Request, res: Response, next: NextFunction) => {
        const user = (req as any).user;
        const originalBody = { ...req.body };
        const details: { before?: unknown; after?: unknown } = {
            before: originalBody,
            after: undefined
        };
        const auditData: AuditLogData = {
            userId: user?.id as string | undefined,
            action: 'SENSITIVE_CHANGE',
            resource: req.path,
            details,
            ip: req.ip,
            userAgent: req.get('user-agent')
        };

        const originalSend = res.send.bind(res);
        res.send = function (this: Response, body: any) {
            details.after = body;
            createAuditLog({ ...auditData, details }).catch((err) =>
                logger.error('Error auditando cambio sensible', { error: err })
            );
            return originalSend.call(this, body);
        };

        next();
    };
};

// Middleware para auditar accesos
export const auditAccess = () => {
    return async (req: Request, res: Response, next: NextFunction) => {
        const user = (req as any).user;

        const auditData: AuditLogData = {
            userId: user?.id as string | undefined,
            action: 'ACCESS',
            resource: req.path,
            details: {
                method: req.method,
                query: req.query
            },
            ip: req.ip,
            userAgent: req.get('user-agent')
        };

        await createAuditLog(auditData);
        next();
    };
};
