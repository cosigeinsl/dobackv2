import { PrismaClient } from '@prisma/client';
import { Router } from 'express';
import { authenticate } from '../middleware/auth';
import { requireOrg } from '../middleware/requireOrg';
import { logger } from '../utils/logger';

const router = Router();
const prisma = new PrismaClient();

router.use(authenticate, requireOrg);

/**
 * GET /api/fire-stations
 * Devuelve los parques (Park) de la organización. Compatible con /api/parks.
 */
router.get('/', async (req, res) => {
    try {
        const organizationId = (req as any).orgId ?? (req as any).user?.organizationId;
        if (!organizationId) {
            return res.status(400).json({
                success: false,
                error: 'Organization ID is required'
            });
        }

        const parks = await prisma.park.findMany({
            where: { organizationId },
            orderBy: { name: 'asc' },
            include: {
                _count: { select: { Vehicle: true, Zone: true } }
            }
        });

        res.json({
            success: true,
            data: parks,
            count: parks.length,
            timestamp: new Date().toISOString()
        });
    } catch (error) {
        logger.error('Error obteniendo fire-stations (parques)', { error });
        res.status(500).json({
            success: false,
            error: 'Error interno del servidor'
        });
    }
});

/**
 * GET /api/fire-stations/:id
 * Detalle de un parque de la organización.
 */
router.get('/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const organizationId = (req as any).orgId ?? (req as any).user?.organizationId;
        if (!organizationId) {
            return res.status(400).json({
                success: false,
                error: 'Organization ID is required'
            });
        }

        const park = await prisma.park.findFirst({
            where: { id, organizationId },
            include: {
                Vehicle: true,
                Zone: true,
                _count: { select: { Vehicle: true, Zone: true, Session: true } }
            }
        });

        if (!park) {
            return res.status(404).json({
                success: false,
                error: 'Parque no encontrado'
            });
        }

        res.json({
            success: true,
            data: park,
            timestamp: new Date().toISOString()
        });
    } catch (error) {
        logger.error('Error obteniendo fire-station (parque)', { error });
        res.status(500).json({
            success: false,
            error: 'Error interno del servidor'
        });
    }
});

export default router;
