import { prisma } from '../../lib/prisma';
import { logger } from '../../utils/logger';
import { parseKmzBase64ToGeometry } from '../../utils/kmzParser';

type ServiceError = { error: string; status: number };

function serviceError(error: string, status: number): ServiceError {
    return { error, status };
}

export class TrainingRouteService {
    async getRoutes(orgId: string, page: number, limit: number) {
        const skip = (page - 1) * limit;
        const where = { organizationId: orgId, active: true };
        const [routes, total] = await Promise.all([
            prisma.trainingRoute.findMany({
                where,
                orderBy: { order: 'asc' },
                include: { vehicle: { select: { id: true, identifier: true, name: true } } },
                skip,
                take: limit,
            }),
            prisma.trainingRoute.count({ where }),
        ]);
        return { routes, total };
    }

    async createRoute(orgId: string, params: {
        code: string;
        name: string;
        description?: string;
        order: number;
        kmzBase64?: string;
        routeUrl?: string | null;
        vehicleId?: string | null;
    }) {
        const { code, name, description, order, kmzBase64, routeUrl, vehicleId } = params;

        let geometry: object | null = null;
        if (kmzBase64 && typeof kmzBase64 === 'string') {
            geometry = await parseKmzBase64ToGeometry(kmzBase64);
        }

        let resolvedVehicleId: string | null = null;
        if (vehicleId && typeof vehicleId === 'string' && vehicleId.trim()) {
            const v = await prisma.vehicle.findFirst({
                where: { id: vehicleId.trim(), organizationId: orgId },
                select: { id: true },
            });
            if (v) resolvedVehicleId = v.id;
        }

        const route = await prisma.trainingRoute.create({
            data: {
                organizationId: orgId,
                code: String(code).trim(),
                name: String(name).trim(),
                description: description ? String(description).trim() : null,
                order: order != null ? Number(order) : 0,
                routeUrl: routeUrl ? String(routeUrl).trim() : null,
                geometry: geometry as object | undefined,
                vehicleId: resolvedVehicleId,
                active: true,
            },
        });
        return { route };
    }

    async updateRoute(orgId: string, id: string, params: {
        code?: string;
        name?: string;
        description?: string | null;
        order?: number;
        kmzBase64?: string | null;
        routeUrl?: string | null;
        vehicleId?: string | null;
    }): Promise<ServiceError | { route: object | null }> {
        const { code, name, description, order, kmzBase64, routeUrl, vehicleId } = params;

        const data: Record<string, unknown> = {};
        if (code !== undefined) data.code = String(code).trim();
        if (name !== undefined) data.name = String(name).trim();
        if (description !== undefined) data.description = description ? String(description).trim() : null;
        if (order !== undefined) data.order = Number(order);
        if (routeUrl !== undefined) data.routeUrl = routeUrl ? String(routeUrl).trim() : null;

        if (vehicleId !== undefined) {
            if (!vehicleId || (typeof vehicleId === 'string' && !vehicleId.trim())) {
                data.vehicleId = null;
            } else {
                const v = await prisma.vehicle.findFirst({
                    where: { id: String(vehicleId).trim(), organizationId: orgId },
                    select: { id: true },
                });
                data.vehicleId = v ? v.id : null;
            }
        }

        if (kmzBase64 !== undefined) {
            if (kmzBase64 === null || kmzBase64 === '') {
                data.geometry = null;
            } else if (typeof kmzBase64 === 'string') {
                const geometry = await parseKmzBase64ToGeometry(kmzBase64);
                data.geometry = geometry ?? undefined;
            }
        }

        const result = await prisma.trainingRoute.updateMany({
            where: { id, organizationId: orgId },
            data,
        });
        if (result.count === 0) return serviceError('Ruta no encontrada', 404);

        const updated = await prisma.trainingRoute.findFirst({
            where: { id, organizationId: orgId },
        });
        return { route: updated };
    }

    async deleteRoute(orgId: string, id: string): Promise<ServiceError | { success: true }> {
        const result = await prisma.trainingRoute.updateMany({
            where: { id, organizationId: orgId },
            data: { active: false },
        });
        if (result.count === 0) return serviceError('Ruta no encontrada', 404);
        return { success: true };
    }
}

export const trainingRouteService = new TrainingRouteService();
