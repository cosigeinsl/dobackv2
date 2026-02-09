import { NextFunction, Request, Response } from 'express';
import { prisma } from '../lib/prisma';
import { logger } from '../utils/logger';
import { AppError } from './error';
import type { RequestUser } from '../types/auth';

interface AuthRequest extends Request {
    user?: RequestUser;
}

// Roles y sus permisos (VIEWER = USER; MANAGER = VIEWER + export/sessions)
const rolePermissions = {
    ADMIN: ['*'],
    MANAGER: [
        'read:vehicles',
        'read:sessions',
        'write:sessions',
        'read:events',
        'read:telemetry',
        'read:geofences',
        'read:reports',
        'read:stability',
        'read:operational-keys'
    ],
    OPERATOR: [
        'read:vehicles',
        'write:vehicles',
        'read:sessions',
        'write:sessions',
        'read:events',
        'write:events',
        'read:telemetry'
    ],
    USER: ['read:vehicles', 'read:sessions', 'read:events', 'read:telemetry']
};

// Verificar si un rol tiene un permiso específico
const hasPermission = (role: string, permission: string): boolean => {
    const permissions = rolePermissions[role as keyof typeof rolePermissions] || [];
    return permissions.includes('*') || permissions.includes(permission);
};

// Middleware para verificar permisos
export const requirePermission = (permission: string) => {
    return (req: AuthRequest, res: Response, next: NextFunction) => {
        try {
            const user = req.user;

            if (!user) {
                throw new AppError('No autenticado', 401);
            }

            if (!hasPermission(user.role, permission)) {
                logger.warn('Intento de acceso no autorizado', {
                    userId: user.id,
                    role: user.role,
                    permission,
                    path: req.path
                });
                throw new AppError('No autorizado', 403);
            }

            next();
        } catch (error) {
            next(error);
        }
    };
};

// Middleware para verificar propiedad de organización
export const requireOrganizationAccess = () => {
    return (req: AuthRequest, res: Response, next: NextFunction) => {
        try {
            const user = req.user;
            const organizationId = req.params.organizationId as string;

            if (!user) {
                throw new AppError('No autenticado', 401);
            }

            if (user.role !== 'ADMIN' && user.organizationId !== organizationId) {
                logger.warn('Intento de acceso a organización no autorizada', {
                    userId: user.id,
                    userOrganizationId: user.organizationId,
                    requestedOrganizationId: organizationId,
                    path: req.path
                });
                throw new AppError('No autorizado para acceder a esta organización', 403);
            }

            next();
        } catch (error) {
            next(error);
        }
    };
};

// Middleware para verificar propiedad de vehículo
export const requireVehicleAccess = () => {
    return async (req: AuthRequest, res: Response, next: NextFunction) => {
        try {
            const user = req.user;
            const vehicleId = req.params.vehicleId as string;

            if (!user) {
                throw new AppError('No autenticado', 401);
            }

            // Verificar si el vehículo pertenece a la organización del usuario
            const vehicle = await prisma.vehicle.findFirst({
                where: {
                    id: vehicleId,
                    ...(user.role !== 'ADMIN' && user.organizationId ? { organizationId: user.organizationId } : {})
                }
            });

            if (!vehicle) {
                throw new AppError('Vehículo no encontrado', 404);
            }

            if (user.role !== 'ADMIN' && user.organizationId !== vehicle.organizationId) {
                logger.warn('Intento de acceso a vehículo no autorizado', {
                    userId: user.id,
                    userOrganizationId: user.organizationId,
                    vehicleOrganizationId: vehicle.organizationId,
                    vehicleId,
                    path: req.path
                });
                throw new AppError('No autorizado para acceder a este vehículo', 403);
            }

            next();
        } catch (error) {
            next(error);
        }
    };
};
