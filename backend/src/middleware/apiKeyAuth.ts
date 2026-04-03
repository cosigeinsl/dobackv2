/**
 * apiKeyAuth — API Key authentication middleware for the Live Command Center
 *
 * Provides:
 *   - `apiKeyAuth`               — validates X-API-Key header against the DB
 *   - `authenticateApiKeyOrJwt`  — tries API key first, falls back to JWT + org
 *   - `commandCenterRateLimit`   — 1 000 req / 15 min per API key (or IP fallback)
 *
 * Multi-tenant contract: always sets req.orgId so downstream handlers only
 * read req.orgId — never req.query.organizationId.
 *
 * @version 1.0.0
 */

import { NextFunction, Request, Response } from 'express';
import rateLimit from 'express-rate-limit';
import { config } from '../config/env';
import { prisma } from '../lib/prisma';
import { authenticate } from '../middleware/auth';
import { requireOrg } from '../middleware/requireOrg';
import { UserRole } from '../types/auth';
import { hashApiKey } from '../utils/apiKey';
import { createLogger } from '../utils/logger';

const logger = createLogger('apiKeyAuth');

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

// Augment Express.Request so TypeScript recognises authType downstream
declare global {
    namespace Express {
        interface Request {
            authType?: 'jwt' | 'apikey';
        }
    }
}

// ---------------------------------------------------------------------------
// Core API Key middleware
// ---------------------------------------------------------------------------

/**
 * Reads the `X-API-Key` header, resolves the owning organization from the DB
 * and sets req.user / req.orgId exactly the way authenticate + requireOrg do,
 * so every downstream handler works transparently.
 */
export const apiKeyAuth = async (
    req: Request,
    res: Response,
    next: NextFunction
): Promise<void> => {
    const rawKey = req.headers['x-api-key'];

    if (!rawKey) {
        res.status(401).json({
            success: false,
            error: 'Autenticación requerida',
            message: 'Credenciales no proporcionadas'
        });
        return;
    }

    const apiKey = Array.isArray(rawKey) ? rawKey[0] : rawKey;

    // Basic format validation — reject obviously invalid keys early
    if (apiKey.length < 16 || apiKey.length > 128) {
        res.status(401).json({
            success: false,
            error: 'Autenticación requerida',
            message: 'Credenciales no proporcionadas'
        });
        return;
    }

    try {
        // Try hash-based lookup first (new keys), fall back to plaintext (legacy keys)
        const keyHash = hashApiKey(apiKey);
        let org = await prisma.organization.findUnique({
            where: { apiKeyHash: keyHash }
        });

        if (!org) {
            // Fallback: legacy plaintext lookup (pre-migration keys)
            org = await prisma.organization.findUnique({
                where: { apiKey }
            });
        }

        if (!org) {
            logger.warn('API Key inválida', { path: req.path, ip: req.ip });
            // Same error shape as "missing" to prevent enumeration
            res.status(401).json({
                success: false,
                error: 'Autenticación requerida',
                message: 'Credenciales no proporcionadas'
            });
            return;
        }

        // Synthetic user — prefix ensures no collision with real UUID-based user IDs
        req.user = {
            id: `apikey:${org.id}`,
            email: `apikey-${org.id}@system.internal`,
            role: 'VIEWER' as UserRole,
            organizationId: org.id
        };

        // Set orgId — the SINGLE source of truth for handlers
        req.orgId = org.id;
        req.org = { id: org.id, fromToken: false };
        req.authType = 'apikey';

        logger.info('Autenticado via API Key', {
            orgId: org.id,
            orgName: org.name,
            path: req.path
        });

        next();
    } catch (err: unknown) {
        logger.error('Error validando API Key', {
            error: err instanceof Error ? err.message : String(err),
            path: req.path
        });
        res.status(500).json({
            success: false,
            error: 'Error interno',
            message: 'Error validando credenciales'
        });
    }
};

// ---------------------------------------------------------------------------
// Dual authentication: API Key → JWT fallback
// ---------------------------------------------------------------------------

/**
 * Middleware chain that accepts either an API Key or a JWT Bearer token.
 *
 * Strategy:
 *   1. If X-API-Key header is present → use apiKeyAuth exclusively
 *   2. Otherwise → delegate to standard authenticate + requireOrg chain
 *
 * This keeps the implementation composable and avoids duplicating JWT logic.
 */
export const authenticateApiKeyOrJwt = (
    req: Request,
    res: Response,
    next: NextFunction
): void => {
    const hasApiKey = Boolean(req.headers['x-api-key']);

    if (hasApiKey) {
        // API Key path — already sets orgId, no need to run requireOrg
        apiKeyAuth(req, res, next);
        return;
    }

    // JWT path — chain authenticate then requireOrg sequentially
    authenticate(req, res, (authErr?: unknown) => {
        if (authErr) return next(authErr);
        req.authType = 'jwt';
        requireOrg(req, res, next);
    });
};

// ---------------------------------------------------------------------------
// Rate limiter
// ---------------------------------------------------------------------------

/**
 * 1 000 requests per 15 minutes per API key.
 * Falls back to IP-based keying when no API key is present (covers JWT clients
 * accessing the same command-center routes).
 */
export const commandCenterRateLimit = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: config.commandCenter.apiRateLimit,
    keyGenerator: (req: Request): string => {
        const rawKey = req.headers['x-api-key'];
        if (rawKey) {
            return Array.isArray(rawKey) ? rawKey[0] : rawKey;
        }
        return req.ip ?? 'unknown';
    },
    standardHeaders: true,
    legacyHeaders: false,
    message: {
        success: false,
        error: 'Too Many Requests',
        message: 'Límite de solicitudes alcanzado. Intentá de nuevo en 15 minutos.'
    },
    handler: (req: Request, res: Response) => {
        logger.warn('Rate limit superado para Command Center', {
            ip: req.ip,
            path: req.path,
            orgId: req.orgId
        });
        res.status(429).json({
            success: false,
            error: 'Too Many Requests',
            message: 'Límite de solicitudes alcanzado. Intentá de nuevo en 15 minutos.'
        });
    }
});
