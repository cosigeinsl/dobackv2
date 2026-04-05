import { Request, Response } from 'express';
import { AppError } from '../middleware/error';
import { AuthService } from '../services/AuthService';
import { NotificationService } from '../services/NotificationService';
import { AuthRequest, AuthResponse, UserWithoutPassword } from '../types/auth';
import { ApiError } from '../utils/ApiError';
import { logger } from '../utils/logger';

export class AuthController {
    private authService: AuthService;

    constructor() {
        const notificationService = new NotificationService();
        this.authService = new AuthService(notificationService);
    }

    public login = async (req: Request, res: Response) => {
        try {
            const { email, password } = req.body;
            const result = await this.authService.login({ email, password });

            logger.info('AuthController login result', {
                hasResult: !!result,
                hasData: !!result.data,
                resultKeys: Object.keys(result || {}),
                dataKeys: result.data ? Object.keys(result.data) : [],
                resultString: JSON.stringify(result)
            });

            // ✅ HIGH-06: Set JWT as httpOnly cookie for security
            if (result.data?.access_token) {
                res.cookie('token', result.data.access_token, {
                    httpOnly: true,
                    secure: process.env.NODE_ENV === 'production',
                    sameSite: 'lax',
                    maxAge: 24 * 60 * 60 * 1000 // 24 hours
                });
            }

            res.json(result);
        } catch (error) {
            logger.error('Error en login', { error });
            if (error instanceof ApiError) {
                res.status(error.statusCode).json({
                    success: false,
                    error: error.message
                });
            } else if (error instanceof AppError) {
                res.status(error.statusCode).json({
                    success: false,
                    error: error.message,
                    details: error.details
                });
            } else {
                res.status(500).json({
                    success: false,
                    error: 'Error interno del servidor'
                });
            }
        }
    };

    public verify = async (req: Request, res: Response) => {
        try {
            const token = req.headers.authorization?.split(' ')[1];

            if (!token) {
                throw new AppError('Token no proporcionado', 401);
            }

            const valid = await this.authService.verifyToken(token);

            res.json({
                success: true,
                data: { valid }
            });
        } catch (error) {
            logger.error('Error en verificación de token', { error });
            if (error instanceof AppError) {
                res.status(error.statusCode).json({
                    success: false,
                    error: error.message,
                    details: error.details
                });
            } else {
                res.status(500).json({
                    success: false,
                    error: 'Error interno del servidor'
                });
            }
        }
    };

    /**
     * @deprecated REMOVED — T3-01 audit finding: this method accepted organizationId
     * from req.body, allowing any unauthenticated caller to register into an arbitrary
     * organization. Use POST /auth/register (inline handler in auth.routes.ts) instead,
     * which creates a new org per registration.
     */
    public register = async (_req: Request, res: Response) => {
        res.status(410).json({
            success: false,
            message: 'This registration endpoint has been removed for security reasons. Use POST /auth/register instead.',
            data: null
        });
    };

    public forgotPassword = async (req: Request, res: Response) => {
        try {
            const { email } = req.body;
            await this.authService.forgotPassword(email);

            res.json({
                success: true,
                message: 'Password reset instructions sent to email'
            });
        } catch (error) {
            logger.error('Error during forgot password', { error });
            throw error;
        }
    };

    public resetPassword = async (req: Request, res: Response) => {
        try {
            const { token, password } = req.body;
            await this.authService.resetPassword(token, password);

            res.json({
                success: true,
                message: 'Password reset successfully'
            });
        } catch (error) {
            logger.error('Error during password reset', { error });
            throw error;
        }
    };

    public verifyEmail = async (req: Request, res: Response) => {
        try {
            const { token } = req.params;
            await this.authService.verifyEmail(token);

            res.json({
                success: true,
                message: 'Email verified successfully'
            });
        } catch (error) {
            logger.error('Error during email verification', { error });
            throw error;
        }
    };

    public getCurrentUser = async (req: AuthRequest, res: Response) => {
        try {
            if (!req.user?.id) {
                return res.status(401).json({
                    success: false,
                    error: 'No autorizado'
                });
            }

            const userData = await this.authService.getCurrentUser(req.user.id);
            res.json({
                success: true,
                data: userData
            });
        } catch (error) {
            logger.error('Error al obtener usuario actual', { error });
            if (error instanceof AppError) {
                res.status(error.statusCode).json({
                    success: false,
                    error: error.message,
                    details: error.details
                });
            } else {
                res.status(500).json({
                    success: false,
                    error: 'Error interno del servidor'
                });
            }
        }
    };

    public updateCurrentUser = async (req: AuthRequest, res: Response) => {
        try {
            const userData = req.body;
            const user = await this.authService.updateUser(req.user!.id, userData);

            res.json({
                success: true,
                data: user
            });
        } catch (error) {
            logger.error('Error updating current user', { error });
            throw error;
        }
    };

    public updatePassword = async (req: Request, res: Response) => {
        try {
            const { currentPassword, newPassword } = req.body;

            if (!currentPassword || !newPassword) {
                return res.status(400).json({
                    success: false,
                    message: 'La contraseña actual y la nueva contraseña son obligatorias'
                });
            }

            if (newPassword.length < 8) {
                return res.status(400).json({
                    success: false,
                    message: 'La nueva contraseña debe tener al menos 8 caracteres'
                });
            }

            await this.authService.changePassword((req as AuthRequest).user!.id, currentPassword, newPassword);

            res.json({
                success: true,
                message: 'Contraseña actualizada correctamente'
            });
        } catch (error: unknown) {
            logger.error('Error updating password', { error });
            if (error instanceof AppError) {
                return res.status(error.statusCode).json({
                    success: false,
                    message: error.message
                });
            }
            const msg = error instanceof Error ? error.message : 'Error al actualizar la contraseña';
            return res.status(500).json({
                success: false,
                message: msg
            });
        }
    };

    public logout = async (req: Request, res: Response) => {
        try {
            const token = req.headers.authorization?.split(' ')[1];
            await this.authService.logout(token || '');

            // ✅ HIGH-06: Clear JWT cookie on logout
            res.clearCookie('token', {
                httpOnly: true,
                secure: process.env.NODE_ENV === 'production',
                sameSite: 'lax'
            });

            res.json({
                success: true
            });
        } catch (error) {
            logger.error('Error en logout', { error });
            if (error instanceof AppError) {
                res.status(error.statusCode).json({
                    success: false,
                    error: error.message,
                    details: error.details
                });
            } else {
                res.status(500).json({
                    success: false,
                    error: 'Error interno del servidor'
                });
            }
        }
    };

    public refreshToken = async (req: Request, res: Response) => {
        try {
            const { refresh_token } = req.body;
            const result = await this.authService.refreshToken(refresh_token);

            res.json({
                success: true,
                data: result.data
            });
        } catch (error) {
            logger.error('Error en refresh token', { error });
            if (error instanceof ApiError) {
                res.status(error.statusCode).json({
                    success: false,
                    error: error.message,
                    details: error.details
                });
            } else if (error instanceof AppError) {
                res.status(error.statusCode).json({
                    success: false,
                    error: error.message,
                    details: error.details
                });
            } else {
                res.status(500).json({
                    success: false,
                    error: 'Error interno del servidor'
                });
            }
        }
    };

    public verifyToken = async (req: Request, res: Response) => {
        try {
            const token = req.headers.authorization?.split(' ')[1];
            if (!token) {
                throw new ApiError(401, 'Token no proporcionado');
            }

            const isValid = await this.authService.verifyToken(token);

            res.json({
                success: true,
                data: { valid: isValid }
            });
        } catch (error) {
            logger.error('Error al verificar token', { error });
            if (error instanceof ApiError) {
                res.status(error.statusCode).json({
                    success: false,
                    error: error.message
                });
            } else {
                res.status(500).json({
                    success: false,
                    error: 'Error interno del servidor'
                });
            }
        }
    };

    public getSessions = async (req: AuthRequest, res: Response) => {
        try {
            const sessions = await this.authService.getUserSessions(req.user!.id);

            res.json({
                success: true,
                data: sessions
            });
        } catch (error) {
            logger.error('Error getting user sessions', { error });
            throw error;
        }
    };

    public revokeSession = async (req: AuthRequest, res: Response) => {
        try {
            const { sessionId } = req.params;
            await this.authService.revokeSession(req.user!.id, sessionId);

            res.json({
                success: true,
                message: 'Session revoked successfully'
            });
        } catch (error) {
            logger.error('Error revoking session', { error });
            throw error;
        }
    };

    public revokeAllSessions = async (req: AuthRequest, res: Response) => {
        try {
            await this.authService.revokeAllSessions(req.user!.id);

            res.json({
                success: true,
                message: 'All sessions revoked successfully'
            });
        } catch (error) {
            logger.error('Error revoking all sessions', { error });
            throw error;
        }
    };

    public getProfile = async (req: AuthRequest, res: Response<AuthResponse>) => {
        try {
            if (!req.user?.id) {
                return res.status(401).json({
                    success: false,
                    error: 'No autorizado'
                });
            }

            const userData = await this.authService.getCurrentUser(req.user.id);

            return res.json({
                success: true,
                data: {
                    user: userData as UserWithoutPassword,
                    access_token: '',
                    refresh_token: ''
                }
            });
        } catch (error) {
            logger.error('Error al obtener perfil:', error);
            return res.status(404).json({
                success: false,
                error: error instanceof Error ? error.message : 'Error al obtener el perfil'
            });
        }
    };
}
