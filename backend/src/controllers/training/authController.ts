import crypto from 'crypto';
import { Request, Response } from 'express';
import { z, ZodError } from 'zod';
import { prisma } from '../../lib/prisma';
import { logger } from '../../utils/logger';
import { signTrainingToken, signTrainingRefreshToken, verifyTrainingRefreshToken } from '../../middleware/trainingAuth';
import { TrainingAuditAction } from '@prisma/client';
import { kioskStartSchema, rfidLoginSchema, devLoginSchema } from '../../schemas/training';
import { RfidUidResolver } from '../../services/training';

/** Hash de UID de tarjeta RFID para audit log y logger (no se guarda el UID en plaintext). */
function hashRfidUid(uid: string): string {
    return crypto.createHash('sha256').update(uid).digest('hex').substring(0, 16);
}

async function writeAuditLog(
    action: TrainingAuditAction,
    actorTrainingUserId: string | null,
    sessionId: string | null,
    metadata: Record<string, unknown>,
    organizationId?: string | null
) {
    await prisma.trainingAuditLog.create({
        data: {
            action,
            actorTrainingUserId,
            sessionId,
            metadata: metadata as object,
            organizationId: organizationId ?? undefined,
        },
    });
}

export async function health(_req: Request, res: Response) {
    res.json({ ok: true });
}

/** POST /auth/start — público: recibe kioskCode, devuelve vehicleId + organizationId */
export async function kioskStart(req: Request, res: Response) {
    try {
        let kioskCode: string;
        try {
            const parsed = kioskStartSchema.parse({ body: req.body });
            kioskCode = parsed.body.kioskCode;
        } catch (e) {
            if (e instanceof ZodError) {
                return res.status(400).json({ error: e.errors.map((err) => err.message).join('; ') });
            }
            throw e;
        }

        const kiosk = await prisma.trainingKiosk.findFirst({
            where: { kioskCode, active: true },
            select: { id: true, vehicleId: true, organizationId: true, kioskCode: true },
        });

        if (!kiosk) {
            return res.status(404).json({ error: 'Kiosk no válido o inactivo' });
        }

        await prisma.trainingKiosk.update({
            where: { id: kiosk.id },
            data: { lastSeenAt: new Date() },
        });

        res.json({
            vehicleId: kiosk.vehicleId,
            organizationId: kiosk.organizationId,
            kioskCode: kiosk.kioskCode,
        });
    } catch (err: unknown) {
        logger.error('Kiosk start error', { error: (err as Error)?.message });
        res.status(500).json({ error: 'Error interno' });
    }
}

export async function rfidLogin(req: Request, res: Response) {
    try {
        let uid: string;
        let kioskCode: string | undefined;
        try {
            const parsed = rfidLoginSchema.parse({ body: req.body });
            uid = parsed.body.uid;
            kioskCode = parsed.body.kioskCode;
        } catch (e) {
            if (e instanceof ZodError) {
                return res.status(400).json({ error: e.errors.map((err) => err.message).join('; ') });
            }
            throw e;
        }

        const resolver = new RfidUidResolver(prisma);
        const resolved = await resolver.resolveByUid(uid);

        if (!resolved) {
            // SECURITY: nunca loguear el UID real — usar hash para correlacionar sin exponer dato sensible
            const uidHash = hashRfidUid(uid);
            await writeAuditLog('RFID_LOGIN_FAIL', null, null, { uidHash }, null);
            logger.warn('RFID login fail', { uidHash });
            return res.status(401).json({ error: 'Tarjeta no válida' });
        }

        const user = resolved.user;
        let kioskVehicleId: string | null = null;
        let resolvedKioskCode: string | null = null;

        if (kioskCode && typeof kioskCode === 'string') {
            const kiosk = await prisma.trainingKiosk.findFirst({
                where: { kioskCode: kioskCode.trim(), active: true, organizationId: user.organizationId },
                select: { vehicleId: true, kioskCode: true },
            });
            if (kiosk) {
                kioskVehicleId = kiosk.vehicleId;
                resolvedKioskCode = kiosk.kioskCode;
            }
        }

        const token = signTrainingToken({
            trainingUserId: user.id,
            role: user.role,
            organizationId: user.organizationId,
            identifier: user.identifier,
        });
        const refreshToken = signTrainingRefreshToken(user.id);

        // SECURITY: nunca loguear el UID real — usar hash para correlacionar sin exponer dato sensible
        const uidHash = hashRfidUid(uid);
        await writeAuditLog('RFID_LOGIN_OK', user.id, null, { uidHash, kioskCode: resolvedKioskCode ?? undefined }, user.organizationId);

        const routes = await prisma.trainingRoute.findMany({
            where: { organizationId: user.organizationId, active: true },
            orderBy: { order: 'asc' },
            select: { id: true, code: true, name: true, order: true, routeUrl: true },
        });

        res.json({
            token,
            refreshToken,
            me: {
                id: user.id,
                role: user.role,
                organizationId: user.organizationId,
                identifier: user.identifier,
                displayName: user.displayName,
            },
            kioskVehicleId,
            kioskCode: resolvedKioskCode,
            routes: routes.map((r) => ({ id: r.id, code: r.code, name: r.name, order: r.order, routeUrl: r.routeUrl })),
        });
    } catch (err: unknown) {
        logger.error('RFID login error', { error: (err as Error)?.message });
        res.status(500).json({ error: 'Error interno' });
    }
}

export async function devLogin(req: Request, res: Response) {
    try {
        let identifier: string;
        let kioskCode: string;
        try {
            const parsed = devLoginSchema.parse({ body: req.body });
            identifier = parsed.body.identifier;
            kioskCode = parsed.body.kioskCode;
        } catch (e) {
            if (e instanceof ZodError) {
                return res.status(400).json({ error: e.errors.map((err) => err.message).join('; ') });
            }
            throw e;
        }

        const kiosk = await prisma.trainingKiosk.findFirst({
            where: { kioskCode, active: true },
            select: { organizationId: true, vehicleId: true, kioskCode: true },
        });

        if (!kiosk) {
            return res.status(404).json({ error: 'Kiosk no válido o inactivo' });
        }

        const user = await prisma.trainingUser.findFirst({
            where: {
                identifier,
                organizationId: kiosk.organizationId,
                active: true,
            },
        });

        if (!user) {
            return res.status(401).json({ error: 'Identificador no válido' });
        }

        const token = signTrainingToken({
            trainingUserId: user.id,
            role: user.role,
            organizationId: user.organizationId,
            identifier: user.identifier,
        });
        const refreshToken = signTrainingRefreshToken(user.id);

        await writeAuditLog('DEV_LOGIN_USED', user.id, null, { identifier, kioskCode }, user.organizationId);

        const routes = await prisma.trainingRoute.findMany({
            where: { organizationId: user.organizationId, active: true },
            orderBy: { order: 'asc' },
            select: { id: true, code: true, name: true, order: true, routeUrl: true },
        });

        res.json({
            token,
            refreshToken,
            me: {
                id: user.id,
                role: user.role,
                organizationId: user.organizationId,
                identifier: user.identifier,
                displayName: user.displayName,
            },
            kioskVehicleId: kiosk.vehicleId,
            kioskCode: kiosk.kioskCode,
            routes: routes.map((r) => ({ id: r.id, code: r.code, name: r.name, order: r.order, routeUrl: r.routeUrl })),
        });
    } catch (err: unknown) {
        logger.error('Dev login error', { error: (err as Error)?.message });
        res.status(500).json({ error: 'Error interno' });
    }
}

const refreshTokenSchema = z.object({
    body: z.object({
        refreshToken: z.string().min(1, 'refreshToken requerido'),
    }),
});

export async function refreshToken(req: Request, res: Response) {
    let incomingRefreshToken: string;
    try {
        const parsed = refreshTokenSchema.parse({ body: req.body });
        incomingRefreshToken = parsed.body.refreshToken;
    } catch (e) {
        if (e instanceof ZodError) return res.status(400).json({ error: e.errors.map((err) => err.message).join('; ') });
        throw e;
    }

    try {
        const payload = verifyTrainingRefreshToken(incomingRefreshToken);

        const user = await prisma.trainingUser.findUnique({
            where: { id: payload.trainingUserId },
        });

        if (!user || !user.active) {
            return res.status(401).json({ error: 'Usuario inactivo o no encontrado' });
        }

        const newAccessToken = signTrainingToken({
            trainingUserId: user.id,
            organizationId: user.organizationId,
            role: user.role,
            identifier: user.identifier,
        });
        const newRefreshToken = signTrainingRefreshToken(user.id);

        return res.json({ token: newAccessToken, refreshToken: newRefreshToken });
    } catch {
        return res.status(401).json({ error: 'Refresh token inválido o expirado' });
    }
}

export async function me(req: Request, res: Response) {
    if (!req.trainingUser) {
        return res.status(401).json({ error: 'No autenticado' });
    }
    res.json({
        me: {
            id: req.trainingUser.id,
            role: req.trainingUser.role,
            organizationId: req.trainingUser.organizationId,
            identifier: req.trainingUser.identifier,
            displayName: req.trainingUser.displayName,
        },
    });
}
