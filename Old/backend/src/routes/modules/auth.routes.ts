/**
 * 🔐 MÓDULO DE AUTENTICACIÓN Y USUARIOS
 * 
 * Consolida:
 * - auth.ts
 * - users.ts
 * - userProfile.ts
 */

import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { AuthController } from '../../controllers/AuthController';
import { authenticate } from '../../middleware/auth';
import { requireOrg } from '../../middleware/requireOrg';
import { requireRole } from '../../middleware/authorization';
import { validateBody } from '../../middleware/validate';
import { UserRole } from '../../types/domain';
import { authLimiter } from '../../middleware/rateLimit';
import { logger } from '../../utils/logger';
import { prisma } from '../../lib/prisma';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { generateApiKey } from '../../utils/apiKey';
import passport from 'passport';
import { config } from '../../config/env';
import { sendError, sendForbiddenError, sendNotFoundError, sendUnauthorizedError, sendValidationError } from '../../utils/apiResponse';

const router = Router();
const authController = new AuthController();

const resolveUserViewMode = (userViewModeOverride: string | null | undefined, organizationViewMode: string | null | undefined) => {
    return userViewModeOverride ?? organizationViewMode ?? 'STANDARD';
};

logger.info('Módulo auth cargado', {
    nodeEnv: config.app.env,
    allowPublicRegisterProd: config.features.allowPublicRegisterInProduction
});

// ============================================================================
// RUTAS PÚBLICAS
// ============================================================================

// Smoke test endpoints — solo disponibles fuera de producción
if (config.app.env !== 'production') {
    router.get('/test-simple', (req, res) => {
        res.json({
            status: 'OK',
            message: 'Backend funcionando correctamente',
            timestamp: new Date().toISOString(),
            routes: {
                login: 'POST /api/auth/login',
                register: 'POST /api/auth/register',
                verify: 'GET /api/auth/verify',
                logout: 'POST /api/auth/logout'
            }
        });
    });

    router.get('/test', (req, res) => {
        res.json({
            success: true,
            message: 'Endpoint de autenticación funcionando correctamente',
            timestamp: new Date().toISOString()
        });
    });
}

router.post('/login', authLimiter, authController.login);

router.post('/register', authLimiter, async (req, res) => {
    if (config.app.env === 'production' && !config.features.allowPublicRegisterInProduction) {
        return sendForbiddenError(res, 'El registro público está deshabilitado. Contacte con un administrador.');
    }
    if (config.app.env !== 'production' && !config.features.registration) {
        return sendForbiddenError(res, 'El registro está deshabilitado en este entorno.');
    }
    logger.info('Endpoint /register', { email: req.body?.email });
    try {
        const { username, email, password, firstName, lastName, role } = req.body;
        const name = firstName && lastName ? `${firstName} ${lastName}` : (username || email.split('@')[0]);

        if (!email || !password || !name) {
            return sendValidationError(res, 'Email, contraseña y nombre son obligatorios');
        }

        if (password.length < 8) {
            return sendValidationError(res, 'La contraseña debe tener al menos 8 caracteres');
        }

        const existingUser = await prisma.user.findUnique({ where: { email } });
        if (existingUser) {
            return sendValidationError(res, 'El email ya está registrado');
        }

        // SECURITY: Public registration ALWAYS creates a new organization.
        // Never assign to existing org — that would be a tenant boundary violation.
        const { raw: rawApiKey, hash: apiKeyHash, prefix: apiKeyPrefix } = generateApiKey();
        const organization = await prisma.organization.create({
            data: {
                name: `Org-${Date.now()}`,
                apiKey: rawApiKey,
                apiKeyHash,
                apiKeyPrefix,
                updatedAt: new Date()
            }
        });

        // Whitelist de roles permitidos en registro público — ADMIN nunca desde body
        const ALLOWED_REGISTER_ROLES = ['MANAGER', 'VIEWER'] as const;
        type AllowedRegisterRole = typeof ALLOWED_REGISTER_ROLES[number];
        const safeRole: AllowedRegisterRole = ALLOWED_REGISTER_ROLES.includes(role) ? role : 'VIEWER';

        const hashedPassword = await bcrypt.hash(password, 10);
        const newUser = await prisma.user.create({
            data: {
                name,
                email,
                password: hashedPassword,
                role: safeRole,
                status: 'ACTIVE',
                Organization: { connect: { id: organization.id } },
                updatedAt: new Date()
            },
            select: {
                id: true,
                name: true,
                email: true,
                role: true,
                status: true,
                createdAt: true
            }
        });

        res.status(201).json({
            success: true,
            message: 'Usuario creado exitosamente',
            user: newUser
        });
    } catch (error) {
        logger.error('Error creando usuario:', error);
        sendError(res, 'Error interno del servidor', 500);
    }
});

// ============================================================================
// GOOGLE OAUTH 2.0
// ============================================================================

router.get('/google', passport.authenticate('google', { scope: ['profile', 'email'] }));

router.get('/google/callback', passport.authenticate('google', { session: false, failureRedirect: '/login?error=oauth_failed' }), async (req, res) => {
    try {
        const user = req.user;
        if (!user) {
            logger.error('Usuario no encontrado después de OAuth');
            const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:5174';
            return res.redirect(`${frontendUrl}/login?error=user_not_found`);
        }

        // OAuth bootstrap: req.orgId no existe aquí — requireOrg necesita un JWT que estamos creando ahora
        const token = jwt.sign(
            { id: user.id, email: user.email, role: user.role, organizationId: user.organizationId },
            config.jwt.secret,
            { expiresIn: '24h' }
        );

        logger.info('JWT generado para usuario OAuth', { userId: user.id, email: user.email });

        res.cookie('token', token, {
            httpOnly: true,
            secure: process.env.NODE_ENV === 'production',
            sameSite: 'lax',
            maxAge: 24 * 60 * 60 * 1000
        });

        const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:5174';
        // Token ya seteado en cookie httpOnly — no exponer en URL
        res.redirect(`${frontendUrl}/dashboard`);
    } catch (error) {
        logger.error('Error en callback de Google OAuth', { error });
        const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:5174';
        res.redirect(`${frontendUrl}/login?error=oauth_error`);
    }
});

// ============================================================================
// RUTAS PROTEGIDAS - VERIFICACIÓN Y LOGOUT
// ============================================================================

router.get('/verify', authenticate, requireOrg, authController.verifyToken);

router.post('/logout', authenticate, requireOrg, authController.logout);

// ============================================================================
// RUTAS PROTEGIDAS - PERFIL DE USUARIO
// ============================================================================

router.get('/profile', authenticate, requireOrg, async (req, res) => {
    try {
        const userId = req.user?.id;
        if (!userId) {
            return sendUnauthorizedError(res, 'Usuario no autenticado');
        }

        const userRow = await prisma.user.findUnique({
            where: { id: userId },
            select: {
                id: true,
                email: true,
                name: true,
                role: true,
                organizationId: true,
                status: true,
                createdAt: true,
                updatedAt: true,
                viewModeOverride: true,
                Organization: { select: { name: true, formacionHabilitada: true, viewMode: true, anonymize: true } }
            }
        });

        if (!userRow) {
            return sendNotFoundError(res, 'Usuario');
        }

        const { Organization, ...user } = userRow;

        res.json({
            success: true,
            data: {
                id: user.id,
                email: user.email,
                name: user.name,
                role: user.role,
                organizationId: req.orgId,
                organizationName: Organization?.name ?? null,
                formacionHabilitada: Organization?.formacionHabilitada ?? false,
                viewMode: resolveUserViewMode(user.viewModeOverride, Organization?.viewMode),
                anonymize: Organization?.anonymize ?? false,
                status: user.status,
                settings: { language: 'es', theme: 'light', timezone: 'Europe/Madrid' }
            }
        });
    } catch (error) {
        logger.error('Error en endpoint /profile', { error });
        sendError(res, 'Error interno del servidor', 500);
    }
});

router.post('/refresh-profile', authenticate, requireOrg, async (req, res) => {
    try {
        const userId = req.user?.id;
        if (!userId) {
            return sendUnauthorizedError(res, 'Usuario no autenticado');
        }

        logger.info('Forzando actualización de perfil para usuario:', userId);

        const userRow = await prisma.user.findUnique({
            where: { id: userId },
            select: {
                id: true,
                email: true,
                name: true,
                role: true,
                organizationId: true,
                status: true,
                createdAt: true,
                updatedAt: true,
                viewModeOverride: true,
                Organization: { select: { id: true, name: true, formacionHabilitada: true, viewMode: true, anonymize: true } }
            }
        });

        if (!userRow) {
            return sendNotFoundError(res, 'Usuario');
        }

        const { Organization, ...user } = userRow;
        const data = {
            ...user,
            organizationName: Organization?.name ?? null,
            formacionHabilitada: Organization?.formacionHabilitada ?? false,
            viewMode: resolveUserViewMode(user.viewModeOverride, Organization?.viewMode),
            anonymize: Organization?.anonymize ?? false
        };

        logger.info('Perfil actualizado forzosamente:', { email: user.email, role: user.role });

        res.json({ success: true, message: 'Perfil actualizado exitosamente', data });
    } catch (error) {
        logger.error('Error forzando actualización de perfil', error);
        sendError(res, 'Error interno del servidor', 500);
    }
});

router.get('/me', authenticate, requireOrg, authController.getCurrentUser);

router.put('/me/organization-settings', authenticate, requireOrg, async (req, res) => {
    try {
        const orgId = req.orgId;
        if (!orgId) {
            return res.status(403).json({ success: false, error: 'Usuario sin organización asignada' });
        }
        const body = req.body as { viewMode?: string; anonymize?: boolean };
        const validViewModes = ['STANDARD', 'OPERATIVO', 'EVALUACION', 'ANALISTA', 'OPERACIONES', 'GEOFENCES', 'GESTION', 'COMPLETO'];
        const organizationData: Record<string, unknown> = {};

        if (body.viewMode !== undefined) {
            const vm = String(body.viewMode).toUpperCase();
            if (!validViewModes.includes(vm)) {
                return res.status(400).json({ success: false, error: `viewMode debe ser uno de: ${validViewModes.join(', ')}` });
            }
            organizationData.viewMode = vm;
        }
        if (body.anonymize !== undefined) {
            organizationData.anonymize = Boolean(body.anonymize);
        }
        if (Object.keys(organizationData).length === 0) {
            return res.status(400).json({ success: false, error: 'Debe enviar viewMode y/o anonymize' });
        }
        organizationData.updatedAt = new Date();

        const organization = await prisma.organization.update({
            where: { id: orgId },
            data: organizationData
        });

        return res.json({ success: true, data: organization });
    } catch (error) {
        logger.error('Error actualizando configuración de organización', { error });
        sendError(res, error instanceof Error ? error.message : 'Error interno del servidor', 500);
    }
});

// ============================================================================
// RUTAS PROTEGIDAS - GESTIÓN DE USUARIOS (SOLO ADMIN)
// ============================================================================

router.get('/users', authenticate, requireOrg, requireRole([UserRole.ADMIN]), async (req, res) => {
    try {
        const orgId = req.orgId;
        const users = await prisma.user.findMany({
            where: { organizationId: orgId },
            select: { id: true, email: true, name: true, role: true, status: true, createdAt: true }
        });
        res.json({ success: true, users });
    } catch (error) {
        logger.error('Error obteniendo usuarios:', error);
        res.status(500).json({ error: 'Error obteniendo usuarios' });
    }
});

// ============================================================================
// RUTAS PROTEGIDAS - TOKEN Y CONTRASEÑA
// ============================================================================

router.post('/refresh-token', authLimiter, authController.refreshToken);
router.post('/refresh', authLimiter, authController.refreshToken);
router.post('/change-password', authenticate, requireOrg, authController.updatePassword);

router.post('/switch-role', authenticate, requireOrg, validateBody(z.object({ role: z.enum(['ADMIN', 'MANAGER']) }).strict()), async (req, res) => {
    try {
        const { role } = req.body;
        const user = req.user;

        if (!user) {
            return sendUnauthorizedError(res, 'Usuario no autenticado');
        }

        // requireRole no aplica: un admin con tempRole=MANAGER (originalRole='ADMIN') debe poder usar este endpoint
        const isAdmin = user.role === 'ADMIN' || user.originalRole === 'ADMIN';
        if (!isAdmin) {
            return sendForbiddenError(res, 'Solo los administradores pueden cambiar de rol');
        }

        if (!['ADMIN', 'MANAGER'].includes(role)) {
            return sendValidationError(res, 'Rol no válido. Solo se permite ADMIN o MANAGER');
        }

        if (user.role === role) {
            return sendValidationError(res, 'Ya tienes ese rol asignado');
        }

        logger.info('Cambio temporal de rol solicitado', {
            userId: user.id, email: user.email, fromRole: user.role, toRole: role, originalRole: user.originalRole
        });

        const isRestoringAdmin = role === 'ADMIN' && (user.originalRole === 'ADMIN' || user.role === 'MANAGER');
        const payload: Record<string, unknown> = { id: user.id, email: user.email, role, organizationId: req.orgId };
        if (isRestoringAdmin) {
            payload.tempRole = false;
        } else {
            payload.tempRole = true;
            payload.originalRole = user.role === 'ADMIN' ? user.role : (user.originalRole || user.role);
        }

        const newToken = jwt.sign(payload, config.jwt.secret, { expiresIn: '24h' });

        res.cookie('token', newToken, {
            httpOnly: true,
            secure: process.env.NODE_ENV === 'production',
            sameSite: 'lax',
            maxAge: 24 * 60 * 60 * 1000
        });

        logger.info('Cambio temporal de rol completado', { userId: user.id, newRole: role, tempRole: !isRestoringAdmin });

        res.json({
            success: true,
            message: isRestoringAdmin ? 'Rol restaurado a ADMIN' : `Rol cambiado temporalmente a ${role}`,
            data: {
                role,
                tempRole: !isRestoringAdmin,
                originalRole: isRestoringAdmin ? undefined : (user.role === 'ADMIN' ? user.role : user.originalRole),
                accessToken: newToken
            }
        });
    } catch (error) {
        logger.error('Error cambiando rol temporalmente:', error);
        sendError(res, 'Error interno del servidor', 500);
    }
});

// ============================================================================
// DIAGNÓSTICO Y DEV
// ============================================================================

router.get('/diagnose', authenticate, requireOrg, async (req, res) => {
    try {
        const user = req.user;
        const userFromDB = await prisma.user.findUnique({
            where: { id: user?.id },
            select: { id: true, email: true, name: true, role: true, organizationId: true, status: true }
        });

        res.json({
            success: true,
            diagnosis: {
                userFromToken: user,
                userFromDB: userFromDB,
                tokenValid: !!user,
                roleMatch: user?.role === userFromDB?.role,
                timestamp: new Date().toISOString()
            }
        });
    } catch (error) {
        logger.error('Error en diagnóstico', error);
        sendError(res, 'Error en diagnóstico', 500);
    }
});

// Dev-only endpoints
const devOnlyWithSecret = (req: Request, res: Response): boolean => {
    if (process.env.NODE_ENV === 'production') {
        sendNotFoundError(res, 'Endpoint');
        return false;
    }
    const secret = process.env.INTERNAL_SEED_SECRET;
    if (!secret || req.headers['x-internal-seed-secret'] !== secret) {
        sendNotFoundError(res, 'Endpoint');
        return false;
    }
    return true;
};

if (process.env.NODE_ENV !== 'production') {
router.post('/create-superadmin', async (req, res) => {
    if (!devOnlyWithSecret(req, res)) return;
    try {
        const existingSuperAdmin = await prisma.user.findUnique({ where: { email: 'superadmin@dobacksoft.com' } });

        if (existingSuperAdmin) {
            return res.json({
                success: true,
                message: 'Usuario Super Admin ya existe',
                user: { id: existingSuperAdmin.id, name: existingSuperAdmin.name, email: existingSuperAdmin.email, role: existingSuperAdmin.role }
            });
        }

        const superAdminPassword = await bcrypt.hash(process.env.DEV_SUPERADMIN_PASSWORD ?? 'superadmin123', 10);
        const superAdmin = await prisma.user.create({
            data: {
                email: 'superadmin@dobacksoft.com',
                name: 'Super Administrador',
                password: superAdminPassword,
                role: 'ADMIN',
                status: 'ACTIVE',
                updatedAt: new Date()
            }
        });

        res.json({
            success: true,
            message: 'Usuario Super Admin creado exitosamente',
            user: { id: superAdmin.id, name: superAdmin.name, email: superAdmin.email, role: superAdmin.role }
        });
    } catch (error) {
        logger.error('Error creando Super Admin:', error);
        sendError(res, error instanceof Error ? error.message : 'Error al crear usuario Super Admin', 500);
    }
});

} // end create-superadmin guard

if (process.env.NODE_ENV !== 'production') {
router.post('/create-test-organization', async (req, res) => {
    if (!devOnlyWithSecret(req, res)) return;
    try {
        logger.info('Creando organización de prueba...');

        const { raw: testRawKey, hash: testKeyHash, prefix: testKeyPrefix } = generateApiKey();
        const organization = await prisma.organization.create({
            data: { name: 'Empresa de Pruebas S.L.', apiKey: testRawKey, apiKeyHash: testKeyHash, apiKeyPrefix: testKeyPrefix, updatedAt: new Date() }
        });

        const devPass = process.env.DEV_TEST_USER_PASSWORD ?? 'test1234';
        const users = [
            { email: 'admin@pruebas.com', name: 'Administrador Pruebas', role: 'ADMIN' as const, password: devPass },
            { email: 'usuario@pruebas.com', name: 'Usuario Normal', role: 'VIEWER' as const, password: devPass },
            { email: 'operador@pruebas.com', name: 'Operador Pruebas', role: 'OPERATOR' as const, password: devPass }
        ];

        const createdUsers: { id: string }[] = [];
        for (const userData of users) {
            const hashedPassword = await bcrypt.hash(userData.password, 10);
            const user = await prisma.user.create({
                data: {
                    email: userData.email,
                    name: userData.name,
                    password: hashedPassword,
                    role: userData.role,
                    organizationId: organization.id,
                    status: 'ACTIVE',
                    updatedAt: new Date()
                }
            });
            createdUsers.push(user);
        }

        const vehicles = [
            { name: 'Vehículo Prueba 01', model: 'Ford Transit', licensePlate: 'PR-001-TE', brand: 'Ford', identifier: 'PRUEBA_001', type: 'CAR' as const },
            { name: 'Vehículo Prueba 02', model: 'Volkswagen Crafter', licensePlate: 'PR-002-TE', brand: 'Volkswagen', identifier: 'PRUEBA_002', type: 'TRUCK' as const }
        ];

        const createdVehicles: { id: string; name: string; licensePlate: string; model: string }[] = [];
        for (const vehicleData of vehicles) {
            const vehicle = await prisma.vehicle.create({
                data: {
                    name: vehicleData.name,
                    model: vehicleData.model,
                    licensePlate: vehicleData.licensePlate,
                    brand: vehicleData.brand,
                    identifier: vehicleData.identifier,
                    type: vehicleData.type,
                    Organization: { connect: { id: organization.id } },
                    User: { connect: { id: createdUsers[1].id } },
                    status: 'ACTIVE',
                    updatedAt: new Date()
                }
            });
            createdVehicles.push(vehicle);
        }

        const sessions = [
            { vehicleId: createdVehicles[0].id, userId: createdUsers[1].id, startTime: new Date(Date.now() - 24 * 60 * 60 * 1000), endTime: new Date(Date.now() - 23 * 60 * 60 * 1000), sessionNumber: 1, sequence: 1 },
            { vehicleId: createdVehicles[1].id, userId: createdUsers[1].id, startTime: new Date(Date.now() - 12 * 60 * 60 * 1000), endTime: new Date(Date.now() - 11 * 60 * 60 * 1000), sessionNumber: 1, sequence: 1 }
        ];

        for (const sessionData of sessions) {
            await prisma.session.create({
                data: {
                    Vehicle: { connect: { id: sessionData.vehicleId } },
                    User: { connect: { id: sessionData.userId } },
                    Organization: { connect: { id: organization.id } },
                    startTime: sessionData.startTime,
                    endTime: sessionData.endTime,
                    sessionNumber: sessionData.sessionNumber,
                    sequence: sessionData.sequence,
                    type: 'ROUTINE',
                    source: 'test',
                    status: 'ACTIVE',
                    updatedAt: new Date()
                }
            });
        }

        res.json({
            success: true,
            message: 'Organización de prueba creada exitosamente',
            organization: { id: organization.id, name: organization.name, apiKey: organization.apiKey },
            users: users.map((u) => ({ email: u.email, role: u.role, name: u.name })),
            vehicles: createdVehicles.map((v) => ({ name: v.name, licensePlate: v.licensePlate, model: v.model })),
            testInstructions: { loginAs: 'usuario@pruebas.com', note: 'Password set via DEV_TEST_USER_PASSWORD env var', shouldOnlySee: 'Vehículos de "Empresa de Pruebas S.L."' }
        });
    } catch (error) {
        logger.error('Error creando organización de prueba:', error);
        sendError(res, error instanceof Error ? error.message : 'Error al crear organización de prueba', 500);
    }
});

} // end create-test-organization NODE_ENV guard

export default router;
