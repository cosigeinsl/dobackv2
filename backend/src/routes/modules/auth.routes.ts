/**
 * 🔐 MÓDULO DE AUTENTICACIÓN Y USUARIOS
 * 
 * Consolida:
 * - auth.ts
 * - users.ts
 * - userProfile.ts
 */

import { Router } from 'express';
import { AuthController } from '../../controllers/AuthController';
import { authenticate } from '../../middleware/auth';
import { requireOrg } from '../../middleware/requireOrg';
import { authLimiter } from '../../middleware/rateLimit';
import { logger } from '../../utils/logger';
import { prisma } from '../../lib/prisma';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { config } from '../../config/env';

const router = Router();
const authController = new AuthController();

// ============================================================================
// RUTAS PÚBLICAS
// ============================================================================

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

router.post('/login', authLimiter, authController.login);

router.post('/register', async (req, res) => {
    logger.info('🔧 Endpoint /register llamado', { body: req.body });
    try {
        const { username, email, password, firstName, lastName, role } = req.body;
        const name = firstName && lastName ? `${firstName} ${lastName}` : (username || email.split('@')[0]);

        if (!email || !password || !name) {
            return res.status(400).json({
                success: false,
                message: 'Email, contraseña y nombre son obligatorios'
            });
        }

        // Verificar si el usuario ya existe
        const existingUser = await prisma.user.findFirst({
            where: { email: email.toLowerCase() }
        });

        if (existingUser) {
            return res.status(400).json({
                success: false,
                message: 'El email ya está registrado'
            });
        }

        // Hash de contraseña
        const hashedPassword = await bcrypt.hash(password, 10);

        // Crear usuario
        const user = await prisma.user.create({
            data: {
                email: email.toLowerCase(),
                password: hashedPassword,
                name,
                role: role || 'MANAGER',
                status: 'ACTIVE',
                updatedAt: new Date()
            }
        });

        logger.info('✅ Usuario registrado exitosamente', { userId: user.id, email: user.email });

        res.status(201).json({
            success: true,
            message: 'Usuario registrado exitosamente',
            user: {
                id: user.id,
                email: user.email,
                name: user.name,
                role: user.role
            }
        });
    } catch (error: any) {
        logger.error('❌ Error registrando usuario:', error);
        res.status(500).json({
            success: false,
            message: 'Error al registrar usuario',
            error: error.message
        });
    }
});

router.get('/verify', authenticate, (req, res) => {
    res.json({
        success: true,
        user: (req as any).user
    });
});

router.post('/logout', authenticate, (req, res) => {
    res.json({
        success: true,
        message: 'Sesión cerrada exitosamente'
    });
});

// ============================================================================
// RUTAS PROTEGIDAS - PERFIL DE USUARIO
// ============================================================================

router.get('/profile', authenticate, requireOrg, async (req, res) => {
    try {
        const userId = (req as any).user?.id;
        if (!userId) {
            return res.status(401).json({ error: 'Usuario no autenticado' });
        }

        const user = await prisma.user.findUnique({
            where: { id: userId },
            include: {
                Organization: {
                    select: {
                        id: true,
                        name: true
                    }
                }
            }
        });

        if (!user) {
            return res.status(404).json({ error: 'Usuario no encontrado' });
        }

        res.json({
            id: user.id,
            email: user.email,
            name: user.name,
            role: user.role,
            organization: user.Organization
        });
    } catch (error: any) {
        logger.error('Error obteniendo perfil:', error);
        res.status(500).json({ error: 'Error obteniendo perfil de usuario' });
    }
});

router.put('/profile', authenticate, requireOrg, async (req, res) => {
    try {
        const userId = (req as any).user?.id;
        const { name, email } = req.body;

        if (!userId) {
            return res.status(401).json({ error: 'Usuario no autenticado' });
        }

        const updatedUser = await prisma.user.update({
            where: { id: userId },
            data: {
                ...(name && { name }),
                ...(email && { email: email.toLowerCase() })
            },
            select: {
                id: true,
                email: true,
                name: true,
                role: true
            }
        });

        res.json({
            success: true,
            user: updatedUser
        });
    } catch (error: any) {
        logger.error('Error actualizando perfil:', error);
        res.status(500).json({ error: 'Error actualizando perfil' });
    }
});

// ============================================================================
// RUTAS PROTEGIDAS - GESTIÓN DE USUARIOS (SOLO ADMIN)
// ============================================================================

router.get('/users', authenticate, requireOrg, async (req, res) => {
    try {
        const user = (req as any).user;
        if (user.role !== 'ADMIN') {
            return res.status(403).json({ error: 'Solo administradores pueden ver usuarios' });
        }

        const orgId = (req as any).orgId;
        const users = await prisma.user.findMany({
            where: {
                organizationId: orgId
            },
            select: {
                id: true,
                email: true,
                name: true,
                role: true,
                status: true,
                createdAt: true
            }
        });

        res.json({
            success: true,
            users
        });
    } catch (error: any) {
        logger.error('Error obteniendo usuarios:', error);
        res.status(500).json({ error: 'Error obteniendo usuarios' });
    }
});

export default router;
