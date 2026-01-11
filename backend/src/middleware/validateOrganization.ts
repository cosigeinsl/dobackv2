/**
 * 🔐 MIDDLEWARE: Validación de Organización
 * 
 * @deprecated Usar requireOrg de './requireOrg' en su lugar
 * Este middleware se mantiene por compatibilidad pero delega al nuevo.
 * 
 * MIGRACIÓN:
 * - Antes:  router.get('/x', authenticate, validateOrganization, handler)
 * - Ahora:  router.get('/x', authenticate, requireOrg, handler)
 * 
 * Propuesta original: ChatGPT Auditoría DobackSoft
 * Criticidad: P0 - SEGURIDAD CRÍTICA
 */

import { Request, Response, NextFunction } from 'express';
import { logger } from '../utils/logger';
import { requireOrg, requireOrgExplicit } from './requireOrg';

/**
 * @deprecated Usar requireOrg en su lugar
 * Middleware para validar acceso a organización
 */
export const validateOrganization = (req: Request, res: Response, next: NextFunction) => {
    logger.debug('⚠️ validateOrganization es deprecated, usando requireOrg internamente', {
        path: req.path
    });
    return requireOrg(req, res, next);
};

/**
 * @deprecated Usar requireOrgExplicit en su lugar
 * Variante estricta: Siempre requiere organizationId explícito
 */
export const requireOrganizationId = (req: Request, res: Response, next: NextFunction) => {
    logger.debug('⚠️ requireOrganizationId es deprecated, usando requireOrgExplicit internamente', {
        path: req.path
    });
    return requireOrgExplicit(req, res, next);
};

