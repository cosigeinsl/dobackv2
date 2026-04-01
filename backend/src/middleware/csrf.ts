/**
 * CSRF Protection - Double Submit Cookie Pattern
 *
 * Protección contra Cross-Site Request Forgery usando csrf-csrf.
 * Solo se activa cuando ENABLE_CSRF=true en configuración.
 *
 * El frontend debe:
 * 1. GET /api/csrf-token para obtener el token
 * 2. Incluir el token en header X-CSRF-Token en POST/PUT/PATCH/DELETE
 */

import { Request, Response, NextFunction } from 'express';
import cookieParser from 'cookie-parser';
import { doubleCsrf } from 'csrf-csrf';
import { config } from '../config/env';
import { logger } from '../utils/logger';

const CSRF_COOKIE_NAME = '__csrf';
const CSRF_HEADER_NAME = 'x-csrf-token';

const getSecret = () => {
    const secret = process.env.CSRF_SECRET || process.env.JWT_SECRET;
    if (!secret) {
        if (process.env.NODE_ENV === 'production') {
            throw new Error('CSRF_SECRET o JWT_SECRET debe estar definido en producción');
        }
        logger.warn('CSRF: Usando secret temporal para desarrollo. Definir CSRF_SECRET o JWT_SECRET en producción.');
        return 'csrf-secret-temp-dev-only-' + Date.now(); // Temporal para dev, cambia cada reinicio
    }
    return secret;
};

const getSessionIdentifier = (req: Request): string => {
    const authCookie = req.cookies?.auth_token || req.cookies?.token;
    if (authCookie && typeof authCookie === 'string') {
        return authCookie.slice(0, 32);
    }
    return req.requestId || req.ip || 'anonymous';
};

const {
    doubleCsrfProtection,
    generateCsrfToken,
} = doubleCsrf({
    getSecret: () => getSecret(),
    getSessionIdentifier,
    cookieName: CSRF_COOKIE_NAME,
    cookieOptions: {
        sameSite: 'lax',
        secure: process.env.NODE_ENV === 'production',
        httpOnly: true,
        path: '/',
    },
    getCsrfTokenFromRequest: (req) => {
        const header = req.headers[CSRF_HEADER_NAME];
        if (typeof header === 'string') return header;
        const body = req.body as Record<string, unknown> | undefined;
        if (body && typeof body._csrf === 'string') return body._csrf;
        return undefined;
    },
    size: 64,
    ignoredMethods: ['GET', 'HEAD', 'OPTIONS'],
    skipCsrfProtection: (req) => {
        const path = (req.originalUrl || req.url || req.path || '').split('?')[0];
        return (
            path.includes('/auth') ||
            path.endsWith('/csrf-token') ||
            path.endsWith('/health')
        );
    },
});

export const csrfMiddleware = (req: Request, res: Response, next: NextFunction) => {
    if (config.security?.csrf === false) {
        logger.warn('CSRF protection is DISABLED by configuration (ENABLE_CSRF=false). This is a security risk in production.');
        return next();
    }
    return doubleCsrfProtection(req, res, next);
};

export const csrfTokenRoute = (req: Request, res: Response) => {
    if (config.security?.csrf === false) {
        return res.json({ csrfToken: 'disabled', enabled: false });
    }
    try {
        const token = generateCsrfToken(req, res);
        res.json({ csrfToken: token, enabled: true });
    } catch (error) {
        logger.error('Error generando token CSRF', { error });
        res.status(500).json({ error: 'Error generando token CSRF' });
    }
};
