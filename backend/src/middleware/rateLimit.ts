import express from 'express';
import rateLimit from 'express-rate-limit';
import { logger } from '../utils/logger';

// Límite general de peticiones
export const generalLimiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutos
    max: 100, // Límite de 100 peticiones por ventana
    message: 'Demasiadas peticiones desde esta IP, por favor intente más tarde',
    ...({ trustProxy: true } as Record<string, unknown>),
    keyGenerator: (req) => {
        // Usar IP del request o una clave por defecto si no está disponible
        return req.ip || req.socket.remoteAddress || 'unknown';
    },
    handler: (req, res) => {
        logger.warn('Rate limit excedido', {
            ip: req.ip,
            path: req.path
        });
        res.status(429).json({
            error: 'Demasiadas peticiones desde esta IP, por favor intente más tarde'
        });
    }
});

// Límite para autenticación (solo en producción; en desarrollo no se limita)
const authLimiterMiddleware = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutos
    max: 20,
    message: {
        error: 'Too many login attempts, please try again later.'
    },
    ...({ trustProxy: true } as Record<string, unknown>),
    keyGenerator: (req) => {
        return req.ip || req.socket.remoteAddress || 'unknown';
    },
    handler: (req, res, next, options) => {
        logger.warn('Auth rate limit exceeded', {
            ip: req.ip,
            path: req.path
        });
        res.status(429).json(options.message);
    },
    standardHeaders: true,
    legacyHeaders: false
});

export const authLimiter: express.RequestHandler = (req, res, next) => {
    if (process.env.NODE_ENV === 'development') {
        return next();
    }
    return authLimiterMiddleware(req, res, next);
};

// Límite para API
export const apiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutos
    max: 100, // límite de 100 peticiones por ventana
    message: {
        error: 'Too many requests, please try again later.'
    },
    ...({ trustProxy: true } as Record<string, unknown>),
    keyGenerator: (req) => {
        // Usar IP del request o una clave por defecto si no está disponible
        return req.ip || req.socket.remoteAddress || 'unknown';
    },
    handler: (req, res, next, options) => {
        logger.warn('Rate limit exceeded', {
            ip: req.ip,
            path: req.path,
            method: req.method
        });
        res.status(429).json(options.message);
    },
    standardHeaders: true,
    legacyHeaders: false
});

/** Límite para auth Training (kiosk start, RFID, dev-login) — protección brute force */
const trainingAuthLimiterMiddleware = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutos
    max: 30, // 30 intentos por ventana (kiosk puede tener varios usuarios)
    message: { error: 'Demasiados intentos de acceso. Intente más tarde.' },
    ...({ trustProxy: true } as Record<string, unknown>),
    keyGenerator: (req) => req.ip || req.socket.remoteAddress || 'unknown',
    handler: (req, res, _next, options) => {
        logger.warn('Training auth rate limit exceeded', { ip: req.ip, path: req.path });
        res.status(429).json(options.message);
    },
    standardHeaders: true,
    legacyHeaders: false,
});

/** Límite más permisivo para desarrollo (evita falsos positivos en dev, pero no elimina protección) */
const trainingAuthLimiterDevMiddleware = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutos
    max: 300, // 10x más permisivo en dev
    message: { error: 'Demasiados intentos de acceso (dev). Intente más tarde.' },
    keyGenerator: (req) => req.ip || req.socket.remoteAddress || 'unknown',
    standardHeaders: true,
    legacyHeaders: false,
});

// SECURITY: El rate limit nunca se deshabilita completamente — en dev se usa un límite más permisivo.
// Deshabilitar rate limit en dev permite brute-force de UIDs RFID si el entorno apunta a datos reales.
export const trainingAuthLimiter: express.RequestHandler = (req, res, next) => {
    if (process.env.NODE_ENV === 'development') return trainingAuthLimiterDevMiddleware(req, res, next);
    return trainingAuthLimiterMiddleware(req, res, next);
};

/** Límite estricto para operaciones sensibles con PIN (kiosk repair) — 5 intentos/15min */
const kioskRepairLimiterMiddleware = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 5,
    message: { error: 'Demasiados intentos de PIN. Intente más tarde.' },
    ...({ trustProxy: true } as Record<string, unknown>),
    keyGenerator: (req) => req.ip || req.socket.remoteAddress || 'unknown',
    handler: (req, res, _next, options) => {
        logger.warn('Kiosk repair PIN rate limit exceeded', { ip: req.ip, path: req.path, endpoint: req.originalUrl });
        res.status(429).json(options.message);
    },
    standardHeaders: true,
    legacyHeaders: false,
});

/** Límite permisivo para desarrollo — sigue activo para detectar errores de integración */
const kioskRepairLimiterDevMiddleware = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 50, // 10x más permisivo que prod, pero nunca deshabilitado
    message: { error: 'Demasiados intentos de PIN (dev). Intente más tarde.' },
    keyGenerator: (req) => req.ip || req.socket.remoteAddress || 'unknown',
    standardHeaders: true,
    legacyHeaders: false,
});

// SECURITY: El rate limit nunca se deshabilita — en dev se usa un límite más permisivo
// para evitar falsos positivos, pero la protección brute-force sigue activa.
export const kioskRepairLimiter: express.RequestHandler = (req, res, next) => {
    if (process.env.NODE_ENV === 'development') return kioskRepairLimiterDevMiddleware(req, res, next);
    return kioskRepairLimiterMiddleware(req, res, next);
};

/** Límite para upload de archivos — operación CPU/DB intensiva: 10 req/15min */
const uploadLimiterMiddleware = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 10,
    message: { error: 'Demasiadas subidas. Intente más tarde.' },
    ...({ trustProxy: true } as Record<string, unknown>),
    keyGenerator: (req) => req.ip || req.socket.remoteAddress || 'unknown',
    handler: (req, res, _next, options) => {
        logger.warn('Upload rate limit exceeded', { ip: req.ip, path: req.path });
        res.status(429).json(options.message);
    },
    standardHeaders: true,
    legacyHeaders: false,
});

export const trainingUploadLimiter: express.RequestHandler = (req, res, next) => {
    if (process.env.NODE_ENV === 'development') return next();
    return uploadLimiterMiddleware(req, res, next);
};

export const webhookLimiter = rateLimit({
    windowMs: 60 * 1000, // 1 minuto
    max: 60, // límite de 60 peticiones por minuto
    message: {
        error: 'Too many webhook requests, please try again later.'
    },
    ...({ trustProxy: true } as Record<string, unknown>),
    keyGenerator: (req) => {
        // Usar IP del request o una clave por defecto si no está disponible
        return req.ip || req.socket.remoteAddress || 'unknown';
    },
    handler: (req, res, next, options) => {
        logger.warn('Webhook rate limit exceeded', {
            ip: req.ip,
            path: req.path
        });
        res.status(429).json(options.message);
    },
    standardHeaders: true,
    legacyHeaders: false
});
