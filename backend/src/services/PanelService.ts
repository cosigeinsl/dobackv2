import { prisma } from '../utils/db';

/**
 * v15 T10-NEW-04: los métodos que leen sesiones excluyen TRAINING por defecto
 * (flota operativa, no formación). Si el caller necesita incluirlas, debe pasar
 * `type` explícito en el `where`.
 */
function withOperationalSessions(where: Record<string, unknown>): Record<string, unknown> {
    if ('type' in where) return where;
    return { ...where, type: { not: 'TRAINING' } };
}

export class PanelService {
    async countVehicles(where: Record<string, unknown>) {
        return prisma.vehicle.count({ where });
    }

    async getSessionsWithGps(where: Record<string, unknown>) {
        // v15 FINDING-V15-PANEL-TRAINING: excluir sesiones TRAINING del panel operativo.
        // Antes contaminaban km, GPS points y métricas agregadas del panel.
        return prisma.session.findMany({
            where: withOperationalSessions(where),
            include: { GpsMeasurement: true }
        });
    }

    async getEvents(where: Record<string, unknown>) {
        return prisma.event.findMany({ where });
    }

    async getEventsSelect(where: Record<string, unknown>) {
        return prisma.event.findMany({ where, select: { displayData: true } });
    }

    async getEventsOrdered(where: Record<string, unknown>, limit: number) {
        return prisma.event.findMany({
            where,
            orderBy: { timestamp: 'desc' },
            take: limit
        });
    }

    async getVehiclesWithSessions(orgId: string, dateFilter: Record<string, Date>) {
        // v15 FINDING-V15-PANEL-TRAINING: nested Session tampoco puede incluir TRAINING.
        return prisma.vehicle.findMany({
            where: { organizationId: orgId },
            include: {
                Session: {
                    where: { startTime: dateFilter, type: { not: 'TRAINING' } },
                    include: { GpsMeasurement: true, stability_events: true }
                }
            }
        });
    }
}

export const panelService = new PanelService();
