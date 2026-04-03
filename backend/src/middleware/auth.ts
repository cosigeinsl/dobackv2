
import bcrypt from 'bcrypt';
import { NextFunction, Request, Response } from 'express';
import jwt, { JwtPayload, SignOptions } from 'jsonwebtoken';
import { config } from '../config/env';
import { enrichAuditContext } from '../harness/audit/AuditContext';
import { prisma, withPrismaReconnect } from '../lib/prisma'; // ✅ SINGLETON DE PRISMA + WRAPPER
import { TokenBlocklistService } from '../services/TokenBlocklistService';
import { TokenPayload, UserRole } from '../types/auth';
import { ApiError } from '../utils/ApiError';
import { logger } from '../utils/logger';
import { AppError } from './error';



interface AuthConfig {
    secret: string;
    expiresIn: string;
    refreshExpiresIn: string;
    saltRounds: number;
}

interface DecodedToken extends JwtPayload {
    userId: string;
    email: string;
    role: string;
}

declare global {
    namespace Express {
        interface Request {
            organization?: {
                id: string;
                name: string;
            };
        }
    }
}

// Configuración por defecto
const defaultConfig: AuthConfig = {
    secret: config.jwt.secret,
    expiresIn: config.jwt.expiresIn,
    refreshExpiresIn: config.jwt.refreshExpiresIn,
    saltRounds: 10
};

// Generar token JWT
const generateToken = (payload: TokenPayload, expiresIn: string = defaultConfig.expiresIn): string => {
    const options: SignOptions = { expiresIn: expiresIn as SignOptions['expiresIn'], algorithm: 'HS256' };
    return jwt.sign(payload, defaultConfig.secret, options);
};

// Verificar token JWT
const verifyToken = (token: string): TokenPayload => {
    try {
        return jwt.verify(token, defaultConfig.secret, { algorithms: ['HS256'] }) as TokenPayload;
    } catch (error) {
        throw new ApiError(401, 'Token inválido');
    }
};

// Middleware de autenticación
export const authenticate = async (req: Request, res: Response, next: NextFunction) => {
    try {
        // Permitir solicitudes OPTIONS sin autenticación (CORS preflight)
        if (req.method === 'OPTIONS') {
            return next();
        }

        logger.debug(`🔐 AUTH: Procesando ${req.method} ${req.path}`, {
            headers: req.headers.authorization ? 'HAS_AUTH_HEADER' : 'NO_AUTH_HEADER',
            userAgent: req.headers['user-agent']?.substring(0, 50) || 'UNKNOWN'
        });
        const authHeader = req.headers.authorization;

        if (!authHeader || !authHeader.startsWith('Bearer ')) {
            logger.warn(`❌ AUTH: Token de autorización no proporcionado o formato incorrecto para ${req.method} ${req.path}`);
            return res.status(401).json({ error: 'Token de autorización requerido' });
        }

        const token = authHeader.split(' ')[1];

        if (!token) {
            logger.warn(`❌ AUTH: Token vacío en header de autorización para ${req.method} ${req.path}`);
            return res.status(401).json({ error: 'Token vacío' });
        }

        // Verificar el token JWT
        const decoded = verifyToken(token) as TokenPayload;

        // Check if user's tokens have been globally revoked (logout)
        if (decoded.id && decoded.iat) {
            const isBlocked = await TokenBlocklistService.isUserBlocked(decoded.id, decoded.iat);
            if (isBlocked) {
                return res.status(401).json({ error: 'Token revocado' });
            }
        }

        // Buscar el usuario en la base de datos para validar que existe y está activo
        // ✅ WRAPPED con withPrismaReconnect para manejar desconexiones
        const user = await withPrismaReconnect(() => prisma.user.findUnique({
            where: { id: decoded.id },
            include: {
                Organization: true
            }
        }));

        if (!user) {
            logger.warn('Usuario no encontrado', { userId: decoded.id });
            return res.status(401).json({ error: 'Usuario no válido' });
        }

        if (user.status !== 'ACTIVE') {
            logger.warn('Usuario inactivo', { userId: decoded.id, status: user.status });
            return res.status(401).json({ error: 'Usuario inactivo' });
        }

        // Establecer la información del usuario: rol efectivo desde JWT si hay rol temporal (para "volver a ADMIN")
        const decodedPayload = decoded as TokenPayload & { originalRole?: string; tempRole?: boolean };
        const effectiveRole = decodedPayload.role ?? user.role;
        req.user = {
            id: user.id,
            email: user.email,
            role: effectiveRole,
            organizationId: user.organizationId ?? null,
            ...(decodedPayload.originalRole != null && { originalRole: decodedPayload.originalRole }),
            ...(decodedPayload.tempRole != null && { tempRole: decodedPayload.tempRole })
        };

        // Enriquecer AuditContext con actor autenticado
        enrichAuditContext({ actor: { type: 'user', id: user.id } });

        logger.info(`✅ AUTH: Usuario autenticado correctamente para ${req.method} ${req.path}`, {
            userId: user.id,
            email: user.email,
            role: user.role,
            organizationId: req.user.organizationId
        });

        if (user.Organization) {
            req.organization = {
                id: user.Organization.id,
                name: user.Organization.name
            };
        }

        logger.info('Usuario autenticado correctamente', {
            userId: user.id,
            email: user.email,
            organizationId: req.user.organizationId
        });

        next();
    } catch (error) {
        if (error instanceof Error && error.message === 'Token inválido o expirado') {
            logger.warn('Token JWT inválido o expirado');
            return res.status(401).json({ error: 'Token inválido o expirado' });
        }

        logger.error('Error en autenticación', { error });
        res.status(401).json({ error: 'Error de autenticación' });
    }
};

// Middleware de autorización
export const authorize = (roles: UserRole[]) => {
    return (req: Request, res: Response, next: NextFunction) => {
        if (!req.user) {
            throw new AppError('Usuario no autenticado', 401);
        }

        const hasRole = roles.includes(req.user.role);
        if (!hasRole) {
            throw new AppError('No tiene permisos para realizar esta acción', 403);
        }

        next();
    };
};

// Middleware de autenticación básica
export const basicAuthMiddleware = async (req: Request, res: Response, next: NextFunction) => {
    try {
        const authHeader = req.headers.authorization;

        if (!authHeader || !authHeader.startsWith('Basic ')) {
            throw new AppError('Autenticación básica requerida', 401);
        }

        const [email, password] = Buffer.from(authHeader.split(' ')[1], 'base64')
            .toString()
            .split(':');

        // ✅ WRAPPED con withPrismaReconnect para manejar desconexiones
        const user = await withPrismaReconnect(() => prisma.user.findUnique({
            where: { email }
        }));

        if (!user || !await bcrypt.compare(password, user.password)) {
            throw new AppError('Credenciales inválidas', 401);
        }

        req.user = {
            id: user.id,
            email: user.email,
            role: user.role as UserRole,
            organizationId: user.organizationId !== null && user.organizationId !== undefined ? String(user.organizationId) : ''
        };

        next();
    } catch (error) {
        next(error);
    }
};

// Middleware de autenticación API Key
export const apiKeyMiddleware = async (req: Request, res: Response, next: NextFunction) => {
    try {
        const apiKey = req.headers['x-api-key'];

        if (!apiKey) {
            throw new AppError('API Key requerida', 401);
        }

        const organization = await prisma.organization.findFirst({
            where: { apiKey: apiKey as string }
        });

        if (!organization) {
            throw new AppError('API Key inválida', 401);
        }

        req.organization = { id: organization.id, name: organization.name };
        next();
    } catch (error) {
        next(error);
    }
};

/**
 * @deprecated REMOVED — T3-04 audit finding: this middleware accepted ANY bearer
 * token without actual OAuth validation. Use Passport strategies for OAuth.
 * Keeping the export signature to avoid import errors but it now rejects all requests.
 */
export const oauthMiddleware = (_provider: string) => {
    return async (_req: Request, res: Response, _next: NextFunction) => {
        res.status(501).json({
            error: 'OAuth middleware not implemented. Use Passport OAuth strategies instead.',
        });
    };
};

// Funciones de utilidad
export const hashPassword = async (password: string, saltRounds: number = defaultConfig.saltRounds!) => {
    return bcrypt.hash(password, saltRounds);
};

export const comparePassword = async (password: string, hash: string) => {
    return bcrypt.compare(password, hash);
};

export const generateAuthTokens = (user: TokenPayload) => {
    return {
        accessToken: generateToken(user, defaultConfig.expiresIn),
        refreshToken: generateToken(user, defaultConfig.refreshExpiresIn)
    };
};

/**
 * @deprecated Use requireOrg middleware instead. checkOrganization depends on
 * req.orgId being set by requireOrg first, making it redundant.
 */
export const checkOrganization = async (req: Request, res: Response, next: NextFunction) => {
    try {
        if (!req.user) {
            return res.status(401).json({ error: 'Unauthorized' });
        }

        const { organizacionId } = req.params;

        if (req.user.role === 'GLOBAL_ADMIN' || req.user.role === 'ADMIN') {
            return next();
        }

        // Use user's organizationId from JWT token directly instead of req.orgId
        // which may not be set if requireOrg hasn't run yet
        const userOrgId = req.orgId ?? req.user.organizationId;
        if (userOrgId !== organizacionId) {
            return res.status(403).json({ error: 'Forbidden' });
        }

        next();
    } catch (error) {
        logger.error('Organization check error', { error });
        return res.status(500).json({ error: 'Internal server error' });
    }
};

// Middleware para permitir solo a ADMIN
export function requireAdmin(req: Request, res: Response, next: NextFunction) {
    const user = req.user;
    if (!user || (user.role !== 'ADMIN' && user.role !== 'GLOBAL_ADMIN')) {
        return res.status(403).json({ error: 'Permiso denegado: solo ADMIN' });
    }
    next();
} 