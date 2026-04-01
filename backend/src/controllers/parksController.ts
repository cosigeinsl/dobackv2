
import { Request, Response } from 'express';
import { prisma } from '../lib/prisma';
import { Prisma } from '@prisma/client';

interface CreateParkBody {
    name: string;
    identifier: string;
    geometry: unknown;
}

export async function getParks(req: Request, res: Response) {
    try {
        const organizationId = req.organizationId;
        const userRole = req.user?.role;

        // Para usuarios ADMIN sin organización, devolver lista vacía
        if (!organizationId && userRole === 'ADMIN') {
            return res.json([]);
        }

        const parks = await prisma.park.findMany({
            where: { organizationId },
        });
        res.json(parks);
    } catch (err) {
        res.status(500).json({ error: 'Error al obtener parques' });
    }
}

export async function getPark(req: Request, res: Response) {
    try {
        const park = await prisma.park.findFirst({
            where: { id: req.params.id, organizationId: req.organizationId },
        });
        if (!park) return res.status(404).json({ error: 'Parque no encontrado' });
        res.json(park);
    } catch (err) {
        res.status(500).json({ error: 'Error al obtener parque' });
    }
}

export async function createPark(req: Request<never, never, CreateParkBody>, res: Response) {
    try {
        const { name, identifier, geometry } = req.body;
        const park = await prisma.park.create({
            // eslint-disable-next-line @typescript-eslint/no-explicit-any -- Prisma v7 Without<> discriminated union
            data: {
                name,
                identifier,
                geometry: geometry as Prisma.InputJsonValue,
                organizationId: req.orgId!,
            } as any,
        });
        res.status(201).json(park);
    } catch (err) {
        res.status(400).json({ error: 'Error al crear parque' });
    }
}

export async function updatePark(req: Request, res: Response) {
    try {
        const organizationId = req.orgId;
        const existing = await prisma.park.findFirst({ where: { id: req.params.id, organizationId } });
        if (!existing) {
            return res.status(404).json({ success: false, error: 'Parque no encontrado' });
        }

        const { name, identifier, geometry } = req.body;
        const park = await prisma.park.update({
            where: { id: req.params.id },
            data: { name, identifier, geometry },
        });
        res.json(park);
    } catch (err) {
        res.status(400).json({ error: 'Error al actualizar parque' });
    }
}

export async function deletePark(req: Request, res: Response) {
    try {
        const organizationId = req.orgId;
        const existing = await prisma.park.findFirst({ where: { id: req.params.id, organizationId } });
        if (!existing) {
            return res.status(404).json({ success: false, error: 'Parque no encontrado' });
        }

        await prisma.park.delete({ where: { id: req.params.id } });
        res.status(204).send();
    } catch (err) {
        res.status(400).json({ error: 'Error al eliminar parque' });
    }
} 
