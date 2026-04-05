import { Prisma } from '@prisma/client';
import { prisma } from '../lib/prisma';

export class ObservabilityService {
    async getLogs(params: {
        organizationId: string;
        where: Record<string, unknown>;
        limit: number;
        offset: number;
    }) {
        const [logs, total] = await Promise.all([
            prisma.application_logs.findMany({
                where: params.where,
                orderBy: { timestamp: 'desc' },
                take: params.limit,
                skip: params.offset
            }),
            prisma.application_logs.count({ where: params.where })
        ]);
        return { logs, total };
    }

    async getLog(id: string, organizationId: string) {
        return prisma.application_logs.findFirst({
            where: { id, organizationId }
        });
    }

    async exportLogs(params: {
        where: Record<string, unknown>;
        limit: number;
    }) {
        return prisma.application_logs.findMany({
            where: params.where,
            orderBy: { timestamp: 'desc' },
            take: Math.min(params.limit, 10000)
        });
    }

    async exportMetrics(params: {
        where: Record<string, unknown>;
        limit: number;
    }) {
        return prisma.metrics.findMany({
            where: params.where,
            orderBy: { timestamp: 'desc' },
            take: Math.min(params.limit, 10000)
        });
    }

    async getPerformanceAlerts(params: {
        where: Record<string, unknown>;
        limit: number;
        offset: number;
    }) {
        if (!prisma.performance_alerts) return null;
        const [alerts, total] = await Promise.all([
            prisma.performance_alerts.findMany({
                where: params.where,
                orderBy: { createdAt: 'desc' },
                take: params.limit,
                skip: params.offset
            }),
            prisma.performance_alerts.count({ where: params.where })
        ]);
        return { alerts, total };
    }

    async getPerformanceAlert(id: string, organizationId: string) {
        if (!prisma.performance_alerts) return null;
        return prisma.performance_alerts.findFirst({
            where: { id, organizationId }
        });
    }

    async acknowledgeAlert(id: string) {
        if (!prisma.performance_alerts) return null;
        return prisma.performance_alerts.update({
            where: { id },
            data: { acknowledged: true }
        });
    }

    async resolveAlert(id: string) {
        if (!prisma.performance_alerts) return null;
        return prisma.performance_alerts.update({
            where: { id },
            data: { resolved: true, resolvedAt: new Date() }
        });
    }

    async getObservabilitySettings(organizationId: string) {
        return prisma.observabilitySettings.findUnique({
            where: { organizationId }
        });
    }

    async upsertObservabilitySettings(params: {
        id: string;
        organizationId: string;
        logging: Prisma.InputJsonValue;
        metrics: Prisma.InputJsonValue;
        alerts: Prisma.InputJsonValue;
        retention: Prisma.InputJsonValue;
    }) {
        return prisma.observabilitySettings.upsert({
            where: { organizationId: params.organizationId },
            create: {
                id: params.id,
                organizationId: params.organizationId,
                logging: params.logging,
                metrics: params.metrics,
                alerts: params.alerts,
                retention: params.retention
            },
            update: {
                logging: params.logging,
                metrics: params.metrics,
                alerts: params.alerts,
                retention: params.retention
            }
        });
    }

    async createWebVital(params: {
        id: string;
        name: string;
        value: number;
        route: string;
        userId?: string;
        organizationId?: string;
    }) {
        return prisma.web_vitals.create({
            data: {
                id: params.id,
                name: params.name,
                value: params.value,
                route: params.route,
                userId: params.userId,
                organizationId: params.organizationId,
                timestamp: new Date()
            }
        });
    }
}

export const observabilityService = new ObservabilityService();
