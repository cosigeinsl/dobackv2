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
        // Only skip CSRF for public auth endpoints where no session exists yet
        const PUBLIC_AUTH_PATHS = [
            '/api/auth/login',
            '/api/auth/register',
            '/api/auth/google',
            '/api/auth/google/callback',
            '/api/auth/refresh-token',
            '/api/auth/refresh',
            '/api/auth/forgot-password',
            '/api/auth/reset-password',
            '/api/training/auth/start',
            '/api/training/auth/rfid',
            '/api/training/auth/refresh',
            '/api/training/auth/dev-login',
        ];
        return (
            PUBLIC_AUTH_PATHS.some(p => path === p || path.startsWith(p + '/')) ||
            path.endsWith('/csrf-token') ||
            path.endsWith('/health')
        );
    },
});

// Log once at module load, not per-request
if (config.security?.csrf === false) {
    logger.warn('[SECURITY] CSRF protection DISABLED. Set ENABLE_CSRF=true in production.');
}

// Rutas exentas de CSRF: solo pre-session endpoints (no state-changing post-login)
// IMPORTANT: /api/auth/logout and /api/auth/change-password are NOT exempt
const CSRF_EXEMPT_EXACT = new Set([
    '/api/auth/login',
    '/api/auth/register',
    '/api/auth/refresh-token',
    '/api/auth/google',
    '/api/auth/google/callback',
    '/api/auth/forgot-password',
    '/api/training/auth/login',
    '/api/training/auth/rfid',
    '/api/training/auth/refresh',
    '/api/training/health',
    '/api/health',
    '/api/csrf-token',
]);
const CSRF_EXEMPT_PREFIXES = [
    '/api/upload/',         // Upload de archivos (firmware, scripts, batch — Bearer token)
    '/api/fleetmind/',      // FleetMind AI — Bearer token only, no cookies
    '/api/ingestion/',      // Ingestion pipeline — internal/admin, Bearer token
];

export const csrfMiddleware = (req: Request, res: Response, next: NextFunction) => {
    if (config.security?.csrf === false) {
        return next();
    }
    // Skip CSRF for exempt paths (pre-session only, Bearer token auth)
    const url = req.originalUrl || req.url;
    const urlBase = url.split('?')[0]; // Strip query params for matching
    if (CSRF_EXEMPT_EXACT.has(urlBase) || CSRF_EXEMPT_PREFIXES.some(p => url.startsWith(p))) {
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
