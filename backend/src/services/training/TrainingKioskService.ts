import { prisma } from '../../lib/prisma';
import { logger } from '../../utils/logger';

type ServiceError = { error: string; status: number };

function serviceError(error: string, status: number): ServiceError {
    return { error, status };
}

export class TrainingKioskService {
    async getKiosks(orgId: string) {
        const kiosks = await prisma.trainingKiosk.findMany({
            where: { organizationId: orgId },
            orderBy: { kioskCode: 'asc' },
            include: { Vehicle: { select: { id: true, identifier: true, name: true } } },
        });
        return kiosks.map((k) => ({
            id: k.id,
            kioskCode: k.kioskCode,
            vehicleId: k.vehicleId,
            vehicle: k.Vehicle,
            active: k.active,
            lastSeenAt: k.lastSeenAt,
            createdAt: k.createdAt,
        }));
    }

    async createKiosk(orgId: string, kioskCode: string, vehicleId: string): Promise<ServiceError | { kiosk: object }> {
        const vehicle = await prisma.vehicle.findFirst({
            where: { id: vehicleId, organizationId: orgId, active: true },
        });
        if (!vehicle) return serviceError('Vehículo no encontrado o no pertenece a la organización', 404);
        const kiosk = await prisma.trainingKiosk.create({
            data: {
                kioskCode,
                vehicleId: vehicle.id,
                organizationId: orgId,
                active: true,
            },
            include: { Vehicle: { select: { id: true, identifier: true, name: true } } },
        });
        return { kiosk: kiosk as object };
    }

    async updateKiosk(orgId: string, id: string, active: boolean): Promise<ServiceError | { kiosk: object | null }> {
        const r = await prisma.trainingKiosk.updateMany({
            where: { id, organizationId: orgId },
            data: { active },
        });
        if (r.count === 0) return serviceError('Kiosk no encontrado', 404);
        const kiosk = await prisma.trainingKiosk.findFirst({
            where: { id, organizationId: orgId },
            include: { Vehicle: { select: { id: true, identifier: true, name: true } } },
        });
        return { kiosk };
    }

    /**
     * Ejecuta la reparación de asociación de vehículo en el kiosk.
     * El PIN ya fue verificado en el controller antes de llamar a este método.
     */
    async repairKiosk(orgId: string, id: string, vehicleId: string, actorId: string, requestMeta: { ip?: string; endpoint?: string }): Promise<ServiceError | { success: true }> {
        const vehicle = await prisma.vehicle.findFirst({
            where: { id: vehicleId, organizationId: orgId, active: true },
        });
        if (!vehicle) return serviceError('Vehículo no encontrado o no pertenece a la organización', 404);

        const kiosk = await prisma.trainingKiosk.findFirst({
            where: { id, organizationId: orgId },
        });
        if (!kiosk) return serviceError('Kiosk no encontrado', 404);

        const previousVehicleId = kiosk.vehicleId;
        await prisma.trainingKiosk.update({
            where: { id },
            data: { vehicleId: vehicle.id },
        });
        await prisma.trainingAuditLog.create({
            data: {
                action: 'KIOSK_REPAIRED',
                actorTrainingUserId: actorId,
                sessionId: null,
                metadata: { kioskId: id, kioskCode: kiosk.kioskCode, previousVehicleId, newVehicleId: vehicle.id } as object,
                organizationId: orgId,
            },
        });
        return { success: true };
    }

    async logFailedPinAttempt(orgId: string, id: string, actorId: string, requestMeta: { ip?: string; endpoint?: string }) {
        await prisma.trainingAuditLog.create({
            data: {
                action: 'KIOSK_REPAIR_FAILED_PIN',
                actorTrainingUserId: actorId,
                sessionId: null,
                metadata: { kioskId: id, ip: requestMeta.ip, endpoint: requestMeta.endpoint } as object,
                organizationId: orgId,
            },
        });
    }

    async getVehicles(orgId: string) {
        return prisma.vehicle.findMany({
            where: { organizationId: orgId, active: true },
            select: { id: true, identifier: true, name: true },
            orderBy: { identifier: 'asc' },
        });
    }
}

export const trainingKioskService = new TrainingKioskService();
