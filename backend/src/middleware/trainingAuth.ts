/**
 * Middleware de autenticación para el módulo Training
 * Usa JWT separado (training_token) con payload: trainingUserId, role, organizationId
 */
import { NextFunction, Request, Response } from 'express';
import jwt, { JwtPayload } from 'jsonwebtoken';
import { config } from '../config/env';
import { prisma } from '../lib/prisma';
import { logger } from '../utils/logger';
import { TrainingRole } from '@prisma/client';

export interface TrainingTokenPayload {
    trainingUserId: string;
    role: TrainingRole;
    organizationId: string;
    identifier: string;
}

declare global {
    namespace Express {
        interface Request {
            trainingUser?: {
                id: string;
                role: TrainingRole;
                organizationId: string;
                identifier: string;
                displayName: string;
            };
            trainingOrgId?: string;
        }
    }
}

const secret = config.training.jwtSecret;

export function signTrainingToken(payload: TrainingTokenPayload): string {
    return jwt.sign(payload, secret, { expiresIn: '2h' });
}

export interface TrainingRefreshTokenPayload {
    trainingUserId: string;
    type: 'refresh';
}

export function signTrainingRefreshToken(trainingUserId: string): string {
    const payload: TrainingRefreshTokenPayload = { trainingUserId, type: 'refresh' };
    return jwt.sign(payload, secret, { expiresIn: '24h' });
}

export function verifyTrainingRefreshToken(token: string): TrainingRefreshTokenPayload {
    const decoded = jwt.verify(token, secret) as JwtPayload & TrainingRefreshTokenPayload;
    if (decoded.type !== 'refresh') {
        throw new Error('Token inválido: type !== refresh');
    }
    return {
        trainingUserId: decoded.trainingUserId,
        type: decoded.type,
    };
}

export function verifyTrainingToken(token: string): TrainingTokenPayload {
    const decoded = jwt.verify(token, secret) as JwtPayload & TrainingTokenPayload;
    return {
        trainingUserId: decoded.trainingUserId,
        role: decoded.role,
        organizationId: decoded.organizationId,
        identifier: decoded.identifier,
    };
}

export const trainingAuth = async (req: Request, res: Response, next: NextFunction) => {
    try {
        if (req.method === 'OPTIONS') return next();

        const authHeader = req.headers.authorization;
        if (!authHeader || !authHeader.startsWith('Bearer ')) {
            return res.status(401).json({ error: 'Token de autorización requerido' });
        }

        const token = authHeader.split(' ')[1];
        if (!token) {
            return res.status(401).json({ error: 'Token vacío' });
        }

        const decoded = verifyTrainingToken(token);

        const user = await prisma.trainingUser.findUnique({
            where: { id: decoded.trainingUserId },
        });

        if (!user || !user.active) {
            logger.warn('Training user no encontrado o inactivo', { trainingUserId: decoded.trainingUserId });
            return res.status(401).json({ error: 'Usuario no válido' });
        }

        req.trainingUser = {
            id: user.id,
            role: user.role,
            organizationId: user.organizationId,
            identifier: user.identifier,
            displayName: user.displayName,
        };
        req.trainingOrgId = user.organizationId;
        next();
    } catch (err: unknown) {
        logger.warn('Training auth error', { error: err instanceof Error ? err.message : String(err) });
        return res.status(401).json({ error: 'Token inválido' });
    }
};

export function requireTrainingRole(...roles: TrainingRole[]) {
    return (req: Request, res: Response, next: NextFunction) => {
        if (!req.trainingUser) {
            return res.status(401).json({ error: 'No autenticado' });
        }
        if (!roles.includes(req.trainingUser.role)) {
            return res.status(403).json({ error: 'Sin permisos para esta acción' });
        }
        next();
    };
}
