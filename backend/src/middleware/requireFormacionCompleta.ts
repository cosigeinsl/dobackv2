/**
 * Requiere que la organización tenga formación completa habilitada.
 * Usa el campo formacionHabilitada del schema (no el nombre de la org).
 * Conductores y Evaluación solo disponibles si formacionHabilitada=true.
 * Debe ejecutarse después de authenticate y requireOrg.
 */

import { Request, Response, NextFunction } from 'express';
import { prisma } from '../lib/prisma';
import { createLogger } from '../utils/logger';

const logger = createLogger('requireFormacionCompleta');

export const requireFormacionCompleta = async (req: Request, res: Response, next: NextFunction) => {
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
            select: { name: true, formacionHabilitada: true }
        });

        const formacionHabilitada = org?.formacionHabilitada ?? false;

        if (!formacionHabilitada) {
            logger.info('Acceso a formación completa denegado: formacionHabilitada=false', {
                orgId,
                orgName: org?.name,
                path: req.path
            });
            return res.status(403).json({
                success: false,
                error: 'Formación no disponible',
                message: 'Conductores y Evaluación requieren que la organización tenga formación habilitada. Contacte al administrador.'
            });
        }

        next();
    } catch (error: unknown) {
        logger.error('Error en requireFormacionCompleta', { error: error instanceof Error ? error.message : String(error), path: req.path });
        return res.status(500).json({
            success: false,
            error: 'Error interno'
        });
    }
};
