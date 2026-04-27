/**
 * Preferencias de usuario (Settings): lectura y guardado en UserConfig.
 */

import express, { Request, Response } from 'express';
import { authenticate } from '../middleware/auth';
import { requireOrg } from '../middleware/requireOrg';
import { validateBody } from '../middleware/validate';
import { updatePreferencesSchema } from '../middleware/schemas';
import { prisma } from '../lib/prisma';
import { logger } from '../utils/logger';

const router = express.Router();

router.use(authenticate);
router.use(requireOrg);

export interface UserPreferencesPayload {
    language?: string;
    unitsSystem?: string;
    darkMode?: boolean;
    notifications?: boolean;
    dataRefreshRate?: string;
    defaultVehicle?: string;
    alertThreshold?: string;
    rollAlertThreshold?: string;
    speedAlertThreshold?: string;
    accelerationAlertThreshold?: string;
}

/**
 * GET /api/settings/preferences
 * Devuelve las preferencias del usuario actual (UserConfig).
 */
router.get('/preferences', async (req: Request, res: Response) => {
    try {
        const userId = req.user?.id;
        if (!userId) {
            return res.status(401).json({ success: false, error: 'No autorizado' });
        }

        const config = await prisma.userConfig.findUnique({
            where: { userId },
        });

        const notificationPreferences = (config?.notificationPreferences as Record<string, unknown>) || {};
        const reportPreferences = (config?.reportPreferences as Record<string, unknown>) || {};

        const preferences: UserPreferencesPayload = {
            language: config?.language ?? 'es',
            unitsSystem: (reportPreferences.unitsSystem as string) ?? 'metric',
            darkMode: (reportPreferences.darkMode as boolean) ?? true,
            notifications: (notificationPreferences.notifications as boolean) ?? true,
            dataRefreshRate: (reportPreferences.dataRefreshRate as string) ?? '30',
            defaultVehicle: (reportPreferences.defaultVehicle as string) ?? '1',
            alertThreshold: (notificationPreferences.alertThreshold as string) ?? 'medium',
            rollAlertThreshold: (notificationPreferences.rollAlertThreshold as string) ?? '8',
            speedAlertThreshold: (notificationPreferences.speedAlertThreshold as string) ?? '80',
            accelerationAlertThreshold: (notificationPreferences.accelerationAlertThreshold as string) ?? '0.3',
        };

        res.json({ success: true, data: preferences });
    } catch (error: unknown) {
        const message = error instanceof Error ? error.message : String(error);
        logger.error('[Settings] Error GET /preferences', { error: message });
        res.status(500).json({ success: false, error: 'Error al cargar preferencias' });
    }
});

/**
 * PUT /api/settings/preferences
 * Guarda las preferencias del usuario (upsert UserConfig).
 */
router.put('/preferences', async (req: Request, res: Response) => {
    try {
        const userId = req.user?.id;
        if (!userId) {
            return res.status(401).json({ success: false, error: 'No autorizado' });
        }

        const body = req.body as UserPreferencesPayload;

        const notificationPreferences = {
            notifications: body.notifications ?? true,
            alertThreshold: body.alertThreshold ?? 'medium',
            rollAlertThreshold: body.rollAlertThreshold ?? '8',
            speedAlertThreshold: body.speedAlertThreshold ?? '80',
            accelerationAlertThreshold: body.accelerationAlertThreshold ?? '0.3',
        };

        const reportPreferences = {
            unitsSystem: body.unitsSystem ?? 'metric',
            darkMode: body.darkMode ?? true,
            dataRefreshRate: body.dataRefreshRate ?? '30',
            defaultVehicle: body.defaultVehicle ?? '1',
        };

        await prisma.userConfig.upsert({
            where: { userId },
            create: {
                userId,
                language: body.language ?? 'es',
                timezone: 'Europe/Madrid',
                notificationPreferences,
                reportPreferences,
                updatedAt: new Date(),
            },
            update: {
                language: body.language ?? undefined,
                notificationPreferences,
                reportPreferences,
                updatedAt: new Date(),
            },
        });

        res.json({ success: true, message: 'Preferencias guardadas' });
    } catch (error: unknown) {
        const message = error instanceof Error ? error.message : String(error);
        logger.error('[Settings] Error PUT /preferences', { error: message });
        res.status(500).json({ success: false, error: 'Error al guardar preferencias' });
    }
});

export default router;
