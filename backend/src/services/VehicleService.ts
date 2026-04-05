import { PrismaClient, Vehicle, VehicleStatus, VehicleType } from '@prisma/client';
import { prisma } from '../lib/prisma';



export class VehicleService {
    async getVehicles(organizationId: string): Promise<Vehicle[]> {
        return prisma.vehicle.findMany({ where: { organizationId } });
    }

    async getVehicleDetails(id: string): Promise<Vehicle | null> {
        return prisma.vehicle.findUnique({ where: { id } });
    }

    async createVehicle(data: {
        name: string;
        model: string;
        licensePlate: string;
        brand: string;
        type: VehicleType;
        status?: VehicleStatus;
        organizationId: string;
    }): Promise<Vehicle> {
        const identifier = `${data.licensePlate}-${Date.now()}`;
        return prisma.vehicle.create({
            data: {
                name: data.name,
                model: data.model,
                licensePlate: data.licensePlate,
                brand: data.brand ?? '',
                type: data.type,
                status: data.status || 'ACTIVE',
                Organization: { connect: { id: data.organizationId } },
                identifier,
                updatedAt: new Date()
            }
        });
    }

    async updateVehicle(
        id: string,
        data: Partial<{
            name: string;
            model: string;
            licensePlate: string;
            brand: string;
            type: VehicleType;
            status: VehicleStatus;
        }>
    ): Promise<Vehicle> {
        return prisma.vehicle.update({
            where: { id },
            data: {
                ...data,
                updatedAt: new Date()
            }
        });
    }

    async createVehicleRaw(data: {
        name: string;
        model: string;
        licensePlate: string;
        brand: string;
        identifier: string;
        type: VehicleType;
        parkId?: string;
        organizationId: string;
    }) {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any -- Prisma v7 Without<> discriminated union
        return prisma.vehicle.create({ data: data as any });
    }

    async getVehiclesWithSelect(where: Record<string, unknown>) {
        return prisma.vehicle.findMany({
            where,
            select: {
                id: true,
                name: true,
                model: true,
                brand: true,
                identifier: true,
                licensePlate: true,
                parkId: true,
                type: true,
                status: true,
                organizationId: true,
                createdAt: true,
                updatedAt: true
            }
        });
    }

    async updateVehicleMany(id: string, organizationId: string, data: Record<string, unknown>) {
        return prisma.vehicle.updateMany({ where: { id, organizationId }, data });
    }

    async findVehicleIdByOrg(id: string, organizationId: string) {
        return prisma.vehicle.findFirst({ where: { id, organizationId }, select: { id: true } });
    }

    async countSessionsByVehicle(vehicleId: string) {
        return prisma.session.count({ where: { vehicleId } });
    }

    async findVehicleByIdAndOrg(id: string, organizationId: string) {
        return prisma.vehicle.findFirst({ where: { id, organizationId } });
    }

    async findVehicleByNameAndOrg(name: string, organizationId: string) {
        return prisma.vehicle.findFirst({ where: { name, organizationId } });
    }

    async getActiveVehicles(organizationId: string) {
        return prisma.vehicle.findMany({ where: { organizationId, active: true } });
    }

    async deleteVehicle(id: string): Promise<void> {
        const sessionCount = await prisma.session.count({ where: { vehicleId: id } });
        if (sessionCount > 0) {
            throw new Error(
                `Root delete blocked: Vehicle has ${sessionCount} sessions. Use deactivate or clean sessions first.`
            );
        }
        await prisma.vehicle.delete({
            where: { id }
        });
    }

    async getVehicleStatus(id: string): Promise<VehicleStatus> {
        const vehicle = await prisma.vehicle.findUnique({
            where: { id },
            select: { status: true }
        });
        return vehicle?.status || 'INACTIVE';
    }

    async getVehicleTelemetry(id: string): Promise<any> {
        // Implementar lógica de telemetría
        return { message: 'Telemetría no implementada aún' };
    }

    async getVehicleStability(id: string): Promise<any> {
        // Implementar lógica de estabilidad
        return { message: 'Estabilidad no implementada aún' };
    }

    async getVehicleEvents(id: string): Promise<any[]> {
        // Implementar lógica de eventos
        return [];
    }

    async getVehicleSessions(
        id: string,
        _options?: { startDate?: Date; endDate?: Date }
    ): Promise<any[]> {
        // Implementar lógica de sesiones (opciones de fecha para filtrado futuro)
        return [];
    }

    async activateVehicle(id: string): Promise<Vehicle> {
        return prisma.vehicle.update({
            where: { id },
            data: { status: 'ACTIVE' }
        });
    }

    async deactivateVehicle(id: string): Promise<Vehicle> {
        return prisma.vehicle.update({
            where: { id },
            data: { status: 'INACTIVE' }
        });
    }

    async getVehicleConfig(id: string): Promise<unknown> {
        // Implementar lógica de configuración
        return { message: 'Configuración no implementada aún' };
    }

    async updateVehicleConfig(id: string, config: Record<string, unknown>): Promise<unknown> {
        // Implementar lógica de actualización de configuración
        return { message: 'Actualización de configuración no implementada aún' };
    }

    async enableVehicleTelemetry(id: string): Promise<unknown> {
        // Implementar lógica de habilitar telemetría
        return { message: 'Habilitación de telemetría no implementada aún' };
    }

    async disableVehicleTelemetry(id: string): Promise<unknown> {
        // Implementar lógica de deshabilitar telemetría
        return { message: 'Deshabilitación de telemetría no implementada aún' };
    }

    async getVehicleMaintenance(id: string): Promise<unknown[]> {
        // Implementar lógica de mantenimiento
        return [];
    }

    async scheduleVehicleMaintenance(id: string, maintenance: Record<string, unknown>): Promise<unknown> {
        // Implementar lógica de programar mantenimiento
        return { message: 'Programación de mantenimiento no implementada aún' };
    }

    async updateVehicleMaintenance(id: string, data: Record<string, unknown>): Promise<unknown> {
        return { id, ...data, message: 'Mantenimiento actualizado (stub)' };
    }

    async deleteVehicleMaintenance(id: string): Promise<void> {
        // Stub: eliminar mantenimiento por id
    }

    async getVehicleStabilityReport(id: string): Promise<unknown> {
        return this.getVehicleStability(id);
    }

    async getVehiclePerformanceReport(id: string): Promise<unknown> {
        return { message: 'Reporte de rendimiento no implementado aún' };
    }

    async getVehicleMaintenanceReport(id: string): Promise<unknown[]> {
        return this.getVehicleMaintenance(id);
    }

    async getVehicleCustomReport(id: string, _reportParams?: Record<string, unknown>): Promise<unknown> {
        return { message: 'Reporte personalizado no implementado aún' };
    }
}

export const vehicleService = new VehicleService();
