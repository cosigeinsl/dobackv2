
import { Request, Response } from 'express';
import { prisma } from '../lib/prisma';
import { Prisma } from '@prisma/client';
import { logger } from '../utils/logger';

interface CreateZoneBody {
    name: string;
    type: string;
    geometry: unknown;
    parkId?: string;
}

export async function getZones(req: Request, res: Response) {
    try {
        const organizationId = req.orgId;
        const userRole = (req as unknown as { user?: { role: string } }).user?.role;
        const includeCount = req.query.includeCount === 'true';

        // Para usuarios ADMIN sin organización, devolver lista vacía
        if (!organizationId && userRole === 'ADMIN') {
            return res.json({
                success: true,
                data: []
            });
        }

        const zones = await prisma.zone.findMany({
            where: { organizationId },
            ...(includeCount && {
                include: {
                    Park: {
                        select: {
                            id: true,
                            name: true
                        }
                    },
                    _count: {
                        select: {
                            Event: true,
                            Session: true
                        }
                    }
                }
            })
        });

        res.json({
            success: true,
            data: zones,
            count: zones.length
        });
    } catch (err) {
        logger.error('Error obteniendo zonas:', err);
        res.status(500).json({
            success: false,
            error: 'Error al obtener zonas'
        });
    }
}

export async function getZone(req: Request, res: Response) {
    try {
        const zone = await prisma.zone.findFirst({
            where: { id: req.params.id, organizationId: req.orgId },
        });
        if (!zone) return res.status(404).json({ error: 'Zona no encontrada' });
        res.json(zone);
    } catch (err) {
        res.status(500).json({ error: 'Error al obtener zona' });
    }
}

export async function createZone(req: Request<never, never, CreateZoneBody>, res: Response) {
    try {
        const { name, type, geometry, parkId } = req.body;
        const zone = await prisma.zone.create({
            // eslint-disable-next-line @typescript-eslint/no-explicit-any -- Prisma v7 Without<> discriminated union
            data: {
                name,
                type,
                geometry: geometry as Prisma.InputJsonValue,
                parkId,
                organizationId: req.orgId!,
            } as any,
        });
        res.status(201).json(zone);
    } catch (err) {
        res.status(400).json({ error: 'Error al crear zona' });
    }
}

export async function updateZone(req: Request, res: Response) {
    try {
        const organizationId = req.orgId;
        const existing = await prisma.zone.findFirst({ where: { id: req.params.id, organizationId } });
        if (!existing) {
            return res.status(404).json({ error: 'Zona no encontrada' });
        }

        const { name, type, geometry, parkId } = req.body;
        const zone = await prisma.zone.update({
            where: { id: req.params.id },
            data: { name, type, geometry, parkId },
        });
        res.json(zone);
    } catch (err) {
        res.status(400).json({ error: 'Error al actualizar zona' });
    }
}

export async function deleteZone(req: Request, res: Response) {
    try {
        const organizationId = req.orgId;
        const existing = await prisma.zone.findFirst({ where: { id: req.params.id, organizationId } });
        if (!existing) {
            return res.status(404).json({ error: 'Zona no encontrada' });
        }

        await prisma.zone.delete({
            where: { id: req.params.id },
        });
        res.status(204).end();
    } catch (err) {
        res.status(400).json({ error: 'Error al eliminar zona' });
    }
} 
