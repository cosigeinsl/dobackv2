/**
 * Requiere que la organización tenga formación habilitada.
 * Debe ejecutarse después de authenticate y requireOrg.
 */

import { Request, Response, NextFunction } from 'express';
import { prisma } from '../lib/prisma';
import { createLogger } from '../utils/logger';

const logger = createLogger('requireFormacion');

export const requireFormacion = async (req: Request, res: Response, next: NextFunction) => {
    try {
        const orgId = req.orgId;
        if (!orgId) {
            return res.status(400).json({
                success: false,
                error: 'Organización no determinada'
            });
        }

        const org = await prisma.organization.findUnique({
            where: { id: orgId },
            select: { formacionHabilitada: true, name: true }
        });

        const formacionHabilitada = org?.formacionHabilitada ?? false;
        const orgNameNorm = (org?.name ?? '').toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
        const isDemoOrFormacion = orgNameNorm === 'demo' || orgNameNorm.includes('formacion');

        if (!formacionHabilitada && !isDemoOrFormacion) {
            logger.info('Acceso a formación denegado: org sin formación habilitada', {
                orgId,
                path: req.path
            });
            return res.status(403).json({
                success: false,
                error: 'Formación no disponible',
                message: 'La formación no está habilitada para esta organización'
            });
        }

        next();
    } catch (error: unknown) {
        logger.error('Error en requireFormacion', { error: error instanceof Error ? error.message : String(error), path: req.path });
        return res.status(500).json({
            success: false,
            error: 'Error interno'
        });
    }
};
