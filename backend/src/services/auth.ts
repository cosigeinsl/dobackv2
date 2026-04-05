import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { prisma } from '../lib/prisma';
import { logger } from '../utils/logger';
import { TokenBlocklistService } from './TokenBlocklistService';

interface LoginResponse {
    success: boolean;
    access_token?: string;
    refresh_token?: string;
    user?: {
        id: string;
        email: string;
        name: string;
        role: string;
        organizationId: string;
        status: string;
    };
    message?: string;
}

interface VerifyTokenResponse {
    success: boolean;
    data?: {
        user: {
            id: string;
            email: string;
            name: string;
            role: string;
            organizationId: string;
        };
        token: string;
    };
    message?: string;
}

interface RefreshTokenResponse {
    success: boolean;
    data?: {
        access_token: string;
        refresh_token: string;
    };
    message?: string;
}

interface TokenPayload {
    id: string;
    email: string;
    role: string;
    organizationId: string;
}

export class AuthService {
    private jwtSecret: string;
    private jwtRefreshSecret: string;
    private jwtExpiresIn: string;

    constructor() {
        if (!process.env.JWT_SECRET) throw new Error('JWT_SECRET no definido en variables de entorno');
        this.jwtSecret = process.env.JWT_SECRET;
        this.jwtRefreshSecret = process.env.JWT_REFRESH_SECRET ?? this.jwtSecret;
        this.jwtExpiresIn = process.env.JWT_EXPIRES_IN ?? '24h';
    }

    async login(email: string, password: string): Promise<LoginResponse> {
        try {
            // Buscar usuario por email
            const user = await prisma.user.findUnique({
                where: { email }
            });

            if (!user) {
                return {
                    success: false,
                    message: 'Usuario no encontrado'
                };
            }

            // Verificar contraseña
            const isPasswordValid = await bcrypt.compare(password, user.password);
            if (!isPasswordValid) {
                return {
                    success: false,
                    message: 'Contraseña incorrecta'
                };
            }

            // Verificar que el usuario esté activo
            if (user.status !== 'ACTIVE') {
                return {
                    success: false,
                    message: 'Usuario inactivo'
                };
            }

            // Generar tokens
            const tokenPayload = {
                id: user.id,
                email: user.email,
                role: user.role,
                organizationId: user.organizationId
            };

            const access_token = jwt.sign(tokenPayload, this.jwtSecret as jwt.Secret, {
                expiresIn: this.jwtExpiresIn
            } as jwt.SignOptions);

            const refresh_token = jwt.sign(tokenPayload, this.jwtRefreshSecret as jwt.Secret, {
                expiresIn: '7d'
            } as jwt.SignOptions);

            logger.info(`Usuario ${email} inició sesión correctamente`);

            return {
                success: true,
                access_token,
                refresh_token,
                user: {
                    id: user.id,
                    email: user.email,
                    name: user.name,
                    role: user.role,
                    organizationId: user.organizationId ?? '',
                    status: user.status
                }
            };
        } catch (error: unknown) {
            logger.error('Error en login:', error);
            return {
                success: false,
                message: 'Error al iniciar sesión'
            };
        }
    }

    async verifyToken(token: string): Promise<VerifyTokenResponse> {
        try {
            const decoded = jwt.verify(token, this.jwtSecret) as TokenPayload;

            const user = await prisma.user.findUnique({
                where: { id: decoded.id }
            });

            if (!user || user.status !== 'ACTIVE') {
                return {
                    success: false,
                    message: 'Token inválido o usuario inactivo'
                };
            }

            return {
                success: true,
                data: {
                    user: {
                        id: user.id,
                        email: user.email,
                        name: user.name,
                        role: user.role,
                        organizationId: user.organizationId ?? ''
                    },
                    token
                }
            };
        } catch (error: unknown) {
            logger.error('Error verificando token:', error);
            return {
                success: false,
                message: 'Token inválido'
            };
        }
    }

    async refreshToken(refresh_token: string): Promise<RefreshTokenResponse> {
        try {
            const decoded = jwt.verify(refresh_token, this.jwtRefreshSecret) as TokenPayload;

            const user = await prisma.user.findUnique({
                where: { id: decoded.id }
            });

            if (!user || user.status !== 'ACTIVE') {
                return {
                    success: false,
                    message: 'Usuario no encontrado o inactivo'
                };
            }

            // Generar nuevos tokens
            const tokenPayload = {
                id: user.id,
                email: user.email,
                role: user.role,
                organizationId: user.organizationId
            };

            const new_access_token = jwt.sign(tokenPayload, this.jwtSecret as jwt.Secret, {
                expiresIn: this.jwtExpiresIn
            } as jwt.SignOptions);

            const new_refresh_token = jwt.sign(tokenPayload, this.jwtRefreshSecret as jwt.Secret, {
                expiresIn: '7d'
            } as jwt.SignOptions);

            return {
                success: true,
                data: {
                    access_token: new_access_token,
                    refresh_token: new_refresh_token
                }
            };
        } catch (error: unknown) {
            logger.error('Error refrescando token:', error);
            return {
                success: false,
                message: 'Error al refrescar token'
            };
        }
    }

    async logout(token: string): Promise<void> {
        try {
            const decoded = jwt.decode(token) as { jti?: string; exp?: number } | null;
            if (decoded?.jti && decoded?.exp) {
                const ttlSeconds = Math.max(0, decoded.exp - Math.floor(Date.now() / 1000));
                await TokenBlocklistService.block(decoded.jti, ttlSeconds);
                logger.info('Token bloqueado en logout', { jti: decoded.jti, ttlSeconds });
            }
        } catch (error) {
            logger.error('Error bloqueando token en logout', { error });
        }
    }

    async getCurrentUser(userId: string): Promise<{
        success: boolean;
        data?: {
            id: string;
            email: string;
            name: string;
            role: string;
            organizationId: string | null;
            status: string;
            createdAt: Date;
            updatedAt: Date;
        };
        error?: string;
    }> {
        try {
            const user = await prisma.user.findUnique({ where: { id: userId } });
            if (!user) return { success: false, error: 'Usuario no encontrado' };
            return {
                success: true,
                data: {
                    id: user.id,
                    email: user.email,
                    name: user.name,
                    role: user.role,
                    organizationId: user.organizationId,
                    status: user.status,
                    createdAt: user.createdAt,
                    updatedAt: user.updatedAt,
                },
            };
        } catch (error: unknown) {
            logger.error('Error obteniendo usuario actual:', error);
            return { success: false, error: 'Error al obtener usuario' };
        }
    }
}

export const authService = new AuthService();

