import { PrismaClient } from '@prisma/client';
import { Request, Response, Router } from 'express';
import { authenticate } from '../middleware/auth';
import { requireOrg } from '../middleware/requireOrg';
import { logger } from '../utils/logger';

const prisma = new PrismaClient();
const router = Router();

router.use(authenticate);
router.use(requireOrg);

router.get('/', async (req: Request, res: Response) => {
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
                },
                UserConfig: {
                    select: {
                        language: true,
                        timezone: true
                    }
                }
            }
        });

        if (!user) {
            return res.status(404).json({ error: 'Usuario no encontrado' });
        }

        const settings = {
            language: user.UserConfig?.language ?? 'es',
            theme: 'light',
            timezone: user.UserConfig?.timezone ?? 'Europe/Madrid'
        };

        res.json({
            id: user.id,
            email: user.email,
            name: user.name,
            role: user.role,
            status: user.status,
            organization: user.Organization ?? null,
            settings
        });
    } catch (error) {
        logger.error('Error obteniendo perfil de usuario', { error });
        res.status(500).json({ error: 'Error interno del servidor' });
    }
});

export default router;
