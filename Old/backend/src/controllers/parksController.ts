
import { Request, Response } from 'express';
import { Prisma } from '@prisma/client';
import { parkService } from '../services/ParkService';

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

        const parks = await parkService.getParks(organizationId!);
        res.json(parks);
    } catch (err) {
        res.status(500).json({ error: 'Error al obtener parques' });
    }
}

export async function getPark(req: Request, res: Response) {
    try {
        const park = await parkService.getPark(req.params.id, req.organizationId!);
        if (!park) return res.status(404).json({ error: 'Parque no encontrado' });
        res.json(park);
    } catch (err) {
        res.status(500).json({ error: 'Error al obtener parque' });
    }
}

export async function createPark(req: Request<never, never, CreateParkBody>, res: Response) {
    try {
        const { name, identifier, geometry } = req.body;
        const park = await parkService.createPark({
            name,
            identifier,
            geometry: geometry as Prisma.InputJsonValue,
            organizationId: req.orgId!,
        });
        res.status(201).json(park);
    } catch (err) {
        res.status(400).json({ error: 'Error al crear parque' });
    }
}

export async function updatePark(req: Request, res: Response) {
    try {
        const organizationId = req.orgId;
        const existing = await parkService.getPark(req.params.id, organizationId!);
        if (!existing) {
            return res.status(404).json({ success: false, error: 'Parque no encontrado' });
        }

        const { name, identifier, geometry } = req.body;
        const park = await parkService.updatePark(req.params.id, { name, identifier, geometry });
        res.json(park);
    } catch (err) {
        res.status(400).json({ error: 'Error al actualizar parque' });
    }
}

export async function deletePark(req: Request, res: Response) {
    try {
        const organizationId = req.orgId;
        const existing = await parkService.getPark(req.params.id, organizationId!);
        if (!existing) {
            return res.status(404).json({ success: false, error: 'Parque no encontrado' });
        }

        await parkService.deletePark(req.params.id);
        res.status(204).send();
    } catch (err) {
        res.status(400).json({ error: 'Error al eliminar parque' });
    }
}
