import { prisma } from '../lib/prisma';
import type { Vehicle } from '../types/vehicle';
import { VehicleStatus } from '../types/enums';

export class VehicleRepository {
    async findAll(): Promise<Vehicle[]> {
        const rows = await prisma.vehicle.findMany({
            where: {
                active: true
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

    async findById(id: string): Promise<Vehicle | null> {
        const v = await prisma.vehicle.findUnique({
            where: { id }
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
        }) as Promise<Vehicle>;
    }

    async update(id: string, data: Partial<Vehicle>): Promise<Vehicle> {
        const payload = { ...data } as Record<string, unknown>;
        if (payload.isActive !== undefined) {
            payload.active = payload.isActive;
            delete payload.isActive;
        }
        const v = await prisma.vehicle.update({
            where: { id },
            data: payload as never
        });
        return { ...v, isActive: v.active, status: v.status as VehicleStatus } as Vehicle;
    }

    async delete(id: string): Promise<Vehicle> {
        const v = await prisma.vehicle.update({
            where: { id },
            data: { active: false, updatedAt: new Date() }
        });
        return { ...v, isActive: v.active, status: v.status as VehicleStatus } as Vehicle;
    }
}
