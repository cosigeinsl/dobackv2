/**
 * Requiere que la organización sea Formación (completa).
 * Solo org Formación tiene Conductores y Evaluación; Demo tiene formación básica (Visor, Casos, Comparador, Subida).
 * Debe ejecutarse después de authenticate y requireOrg.
 */

import { Request, Response, NextFunction } from 'express';
import { prisma } from '../lib/prisma';
import { createLogger } from '../utils/logger';

const logger = createLogger('requireFormacionCompleta');

export const requireFormacionCompleta = async (req: Request, res: Response, next: NextFunction) => {
    try {
        const orgId = (req as any).orgId;
        if (!orgId) {
            return res.status(400).json({
                success: false,
                error: 'Organización no determinada'
            });
        }

        const org = await prisma.organization.findUnique({
            where: { id: orgId },
            select: { name: true }
        });

        const orgNameNorm = (org?.name ?? '').toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
        const isFormacionOrg = orgNameNorm.includes('formacion');

        if (!isFormacionOrg) {
            logger.info('Acceso a formación completa denegado: solo org Formación', {
                orgId,
                orgName: org?.name,
                path: req.path
            });
            return res.status(403).json({
                success: false,
                error: 'Formación no disponible',
                message: 'Conductores y Evaluación solo están disponibles para la organización Formación'
            });
        }

        next();
    } catch (error: any) {
        logger.error('Error en requireFormacionCompleta', { error: error.message, path: req.path });
        return res.status(500).json({
            success: false,
            error: 'Error interno'
        });
    }
};
