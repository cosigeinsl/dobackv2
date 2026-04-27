/**
 * @deprecated Usar requireOrg de './requireOrg' en su lugar
 * Este middleware se mantiene por compatibilidad pero delega al nuevo.
 * 
 * MIGRACIÓN:
 * - Antes:  router.get('/x', authenticate, attachOrg, handler)
 * - Ahora:  router.get('/x', authenticate, requireOrg, handler)
 */

import { NextFunction, Request, Response } from 'express';
import { logger } from '../utils/logger';
import { requireOrg } from './requireOrg';

// Extender la interfaz Request para incluir orgId
declare global {
    namespace Express {
        interface Request {
            orgId?: string;
        }
    }
}

/**
 * @deprecated Usar requireOrg en su lugar
 */
export const attachOrg = (req: Request, res: Response, next: NextFunction) => {
    logger.debug('⚠️ attachOrg es deprecated, usando requireOrg internamente', {
        path: req.path
    });
    return requireOrg(req, res, next);
};
