import { prisma } from '../lib/prisma';
import type { Vehicle } from '../types/vehicle';
import { VehicleStatus } from '../types/enums';

/**
 * Repositorio de vehículos. Multi-tenant: en rutas por organización pasar siempre organizationId
 * para no exponer datos de otras organizaciones. No usar findAll/findById/update/delete sin
 * organizationId en APIs autenticadas por org.
 */
export class VehicleRepository {
    async findAll(organizationId?: string): Promise<Vehicle[]> {
        const rows = await prisma.vehicle.findMany({
            where: {
                active: true,
                ...(organizationId != null && { organizationId })
            },
            orderBy: {
                name: 'asc'
            }
        });
        return rows.map((v) => ({
            ...v,
            isActive: v.active,
            status: v.status as VehicleStatus
        })) as Vehicle[];
    }

    async findById(id: string, organizationId?: string): Promise<Vehicle | null> {
        const v = await prisma.vehicle.findFirst({
            where: {
                id,
                ...(organizationId != null && { organizationId })
            }
        });
        if (!v) return null;
        return { ...v, isActive: v.active, status: v.status as VehicleStatus } as Vehicle;
    }

    async create(data: Omit<Vehicle, 'id'> & { organizationId: string }): Promise<Vehicle> {
        return prisma.vehicle.create({
            data: {
                ...data,
                Organization: { connect: { id: data.organizationId } },
                updatedAt: new Date(),
                identifier: (data as { identifier?: string }).identifier ?? `${(data as { licensePlate?: string }).licensePlate}-${Date.now()}`
            } as never
        }) as unknown as Promise<Vehicle>;
    }

    async update(id: string, data: Partial<Vehicle>, organizationId?: string): Promise<Vehicle> {
        const payload = { ...data } as Record<string, unknown>;
        if (payload.isActive !== undefined) {
            payload.active = payload.isActive;
            delete payload.isActive;
        }
        const v = await prisma.vehicle.update({
            where: {
                id,
                ...(organizationId != null && { organizationId })
            },
            data: payload as never
        });
        return { ...v, isActive: v.active, status: v.status as VehicleStatus } as Vehicle;
    }

    async delete(id: string, organizationId?: string): Promise<Vehicle> {
        const v = await prisma.vehicle.update({
            where: {
                id,
                ...(organizationId != null && { organizationId })
            },
            data: { active: false, updatedAt: new Date() }
        });
        return { ...v, isActive: v.active, status: v.status as VehicleStatus } as Vehicle;
    }
}
