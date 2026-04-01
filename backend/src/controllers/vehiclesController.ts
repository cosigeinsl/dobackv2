
import { Request, Response } from 'express';
import { prisma } from '../lib/prisma';
import { Prisma, VehicleType } from '@prisma/client';
import { logger } from '../utils/logger';

interface CreateVehicleBody {
    name: string;
    model: string;
    licensePlate: string;
    brand: string;
    identifier: string;
    type: string;
    parkId?: string;
}

export async function getVehicles(req: Request, res: Response) {
    try {
        const organizationId = req.orgId;
        const { parkId } = req.query;

        // Sin organizationId no devolver vehículos (evitar where vacío / filtraje omitido por Prisma)
        if (!organizationId) {
            return res.json({
                success: true,
                data: []
            });
        }

        const where: Record<string, unknown> = { organizationId };
        if (parkId) where.parkId = parkId;

        // Seleccionar explícitamente todos los campos incluyendo parkId
        const vehicles = await prisma.vehicle.findMany({
            where,
            select: {
                id: true,
                name: true,
                model: true,
                brand: true,
                identifier: true, // Correcto: identifier existe en el schema
                licensePlate: true,
                parkId: true,
                type: true,
                status: true,
                organizationId: true,
                createdAt: true,
                updatedAt: true
            }
        });

        // Adaptar al formato esperado por el frontend
        const vehiclesWithLocation = vehicles.map(vehicle => ({
            ...vehicle,
            dobackId: vehicle.identifier, // Mapear identifier a dobackId para compatibilidad
            plate: vehicle.licensePlate || 'Sin matrícula',
            location: null as null // No existe campo location, así que se pone null
        }));

        logger.info('🚗 [VEHICLES CONTROLLER] Devolviendo vehículos:', vehiclesWithLocation.length);
        logger.info('🚗 [VEHICLES CONTROLLER] Ejemplo con parkId:', {
            name: vehiclesWithLocation[0]?.name,
            parkId: vehiclesWithLocation[0]?.parkId
        });

        res.json({
            success: true,
            data: vehiclesWithLocation
        });
    } catch (err) {
        logger.error('Error obteniendo vehículos:', err);
        res.status(500).json({ success: false, error: 'Error al obtener vehículos' });
    }
}

export async function getVehicle(req: Request, res: Response) {
    try {
        const organizationId = req.orgId;
        const vehicle = await prisma.vehicle.findFirst({
            where: { id: req.params.id, organizationId },
        });
        if (!vehicle) return res.status(404).json({ success: false, error: 'Vehículo no encontrado' });
        res.json({ success: true, data: vehicle });
    } catch (err) {
        res.status(500).json({ success: false, error: 'Error al obtener vehículo' });
    }
}

export async function createVehicle(req: Request<never, never, CreateVehicleBody>, res: Response) {
    try {
        const organizationId = req.orgId;
        const { name, model, licensePlate, brand, identifier, type, parkId } = req.body;
        const vehicle = await prisma.vehicle.create({
            // eslint-disable-next-line @typescript-eslint/no-explicit-any -- Prisma v7 Without<> discriminated union
            data: {
                name,
                model,
                licensePlate,
                brand,
                identifier,
                type: type as VehicleType,
                parkId,
                organizationId: organizationId!,
            } as any,
        });
        res.status(201).json({ success: true, data: vehicle });
    } catch (err) {
        res.status(400).json({ success: false, error: 'Error al crear vehículo' });
    }
}

export async function updateVehicle(req: Request, res: Response) {
    try {
        const organizationId = req.orgId;
        const { name, model, licensePlate, brand, identifier, type, status, parkId, active } = req.body;
        const vehicle = await prisma.vehicle.updateMany({
            where: { id: req.params.id, organizationId },
            data: { name, model, licensePlate, brand, identifier, type, status, parkId, active },
        });
        if (vehicle.count === 0) {
            return res.status(404).json({ success: false, error: 'Vehículo no encontrado' });
        }
        const updated = await prisma.vehicle.findFirst({
            where: { id: req.params.id, organizationId },
        });
        res.json({ success: true, data: updated });
    } catch (err) {
        res.status(400).json({ success: false, error: 'Error al actualizar vehículo' });
    }
}

export async function deleteVehicle(req: Request, res: Response) {
    try {
        const organizationId = req.orgId;
        const vehicle = await prisma.vehicle.findFirst({
            where: { id: req.params.id, organizationId },
            select: { id: true }
        });
        if (!vehicle) {
            return res.status(404).json({ success: false, error: 'Vehículo no encontrado' });
        }
        const sessionCount = await prisma.session.count({ where: { vehicleId: vehicle.id } });
        if (sessionCount > 0) {
            return res.status(409).json({
                success: false,
                error: `No se puede eliminar: el vehículo tiene ${sessionCount} sesiones. Use desactivación en su lugar.`
            });
        }
        await prisma.vehicle.delete({ where: { id: vehicle.id } });
        res.json({ success: true, data: null, message: 'Vehículo eliminado' });
    } catch (err) {
        const msg = err instanceof Error ? err.message : 'Error al eliminar vehículo';
        if (msg.includes('Root delete blocked') || msg.includes('foreign key')) {
            return res.status(409).json({ success: false, error: msg });
        }
        res.status(400).json({ success: false, error: 'Error al eliminar vehículo' });
    }
} 
