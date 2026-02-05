import { EventStatus, EventType } from '@prisma/client';
import { NextFunction, Request, Response } from 'express';
import { prisma } from '../lib/prisma';
import { AppError } from './error';

interface AlertConfig {
    vehicleId?: string;
    organizationId?: string;
    type: 'stability' | 'maintenance' | 'system';
    severity: 'LOW' | 'MEDIUM' | 'HIGH';
    threshold?: number;
}

interface AlertRuleMapped {
    id: string;
    type: string;
    condition: string;
    threshold: number;
    severity: string;
    message: string;
}

// Evaluar condición de alerta
const evaluateAlertCondition = (condition: string, value: number, threshold: number): boolean => {
    switch (condition) {
        case '>':
            return value > threshold;
        case '<':
            return value < threshold;
        case '>=':
            return value >= threshold;
        case '<=':
            return value <= threshold;
        case '=':
            return value === threshold;
        default:
            return false;
    }
};

// Procesar alerta de estabilidad (Event usa data/displayData; vehículo vía EventVehicle)
const processStabilityAlert = async (data: { vehicleId?: string; organizationId?: string; [k: string]: unknown }, rules: AlertRuleMapped[]) => {
    const alerts: Array<{ type: EventType; organizationId: string; vehicleId?: string; displayData: Record<string, unknown> }> = [];
    for (const rule of rules) {
        const value = data[rule.type.toLowerCase()] as number | undefined;
        if (value !== undefined && evaluateAlertCondition(rule.condition, value, rule.threshold)) {
            alerts.push({
                type: EventType.STABILITY,
                organizationId: data.organizationId as string,
                vehicleId: data.vehicleId as string | undefined,
                displayData: { severity: rule.severity, description: rule.message.replace('{value}', value.toFixed(2)), vehicleId: data.vehicleId }
            });
        }
    }
    return alerts;
};

// Procesar alerta de mantenimiento
const processMaintenanceAlert = async (data: { vehicleId?: string; organizationId?: string; [k: string]: unknown }, rules: AlertRuleMapped[]) => {
    const alerts: Array<{ type: EventType; organizationId: string; vehicleId?: string; displayData: Record<string, unknown> }> = [];
    for (const rule of rules) {
        const value = data[rule.type.toLowerCase()] as number | undefined;
        if (value !== undefined && evaluateAlertCondition(rule.condition, value, rule.threshold)) {
            alerts.push({
                type: EventType.MAINTENANCE,
                organizationId: data.organizationId as string,
                vehicleId: data.vehicleId as string | undefined,
                displayData: { severity: rule.severity, description: rule.message.replace('{value}', String(value)), vehicleId: data.vehicleId }
            });
        }
    }
    return alerts;
};

// Middleware para procesar alertas
export const alertProcessorMiddleware = async (req: Request, res: Response, next: NextFunction) => {
    try {
        const config: AlertConfig = req.body;
        const data = req.body.data;

        // Obtener reglas de alerta (Prisma: alertRule)
        const orgId = config.organizationId ? String(config.organizationId) : undefined;
        const rows = await prisma.alertRule.findMany({
            where: {
                enabled: true,
                ...(orgId && { organizationId: orgId })
            }
        });
        const rules: AlertRuleMapped[] = rows.map((rule) => {
            const cond = rule.conditions as Record<string, unknown> | null;
            const threshold = typeof cond?.threshold === 'number' ? cond.threshold : 0;
            const condition = typeof cond?.operator === 'string' ? String(cond.operator) : '>';
            return {
                id: rule.id,
                type: rule.name.split('.')[0] || rule.type,
                condition,
                threshold,
                severity: rule.severity,
                message: rule.description || ''
            };
        });

        // Procesar alertas según el tipo
        let alerts;
        switch (config.type) {
            case 'stability':
                alerts = await processStabilityAlert(data, rules);
                break;
            case 'maintenance':
                alerts = await processMaintenanceAlert(data, rules);
                break;
            default:
                throw new AppError('Tipo de alerta no soportado', 400);
        }

        // Crear eventos de alerta (Event: data/displayData y EventVehicle; Organization connect)
        for (const alert of alerts) {
            const orgId = String(alert.organizationId);
            const event = await prisma.event.create({
                data: {
                    type: alert.type,
                    status: EventStatus.ACTIVE,
                    Organization: { connect: { id: orgId } },
                    timestamp: new Date(),
                    updatedAt: new Date(),
                    data: alert.displayData as object,
                    displayData: alert.displayData as object
                }
            });
            if (alert.vehicleId) {
                await prisma.eventVehicle.create({
                    data: { eventId: event.id, vehicleId: String(alert.vehicleId), updatedAt: new Date() }
                });
            }
        }

        (req as any).alerts = alerts;
        next();
    } catch (error) {
        next(error);
    }
};

// Middleware para verificar alertas (Event no tiene vehicleId; filtrar por EventVehicle)
export const alertCheckerMiddleware = async (req: Request, res: Response, next: NextFunction) => {
    try {
        const vehicleId = req.params.vehicleId;
        if (!vehicleId) {
            throw new AppError('ID de vehículo inválido', 400);
        }

        const vehicleIdStr = String(vehicleId);
        const activeAlerts = await prisma.event.findMany({
            where: {
                EventVehicle: { some: { vehicleId: vehicleIdStr } },
                status: EventStatus.ACTIVE
            },
            include: { EventVehicle: true },
            orderBy: { createdAt: 'desc' }
        });

        // Filtrar por severidad en displayData (HIGH/MEDIUM)
        const filtered = activeAlerts.filter((e) => {
            const d = e.displayData as Record<string, unknown> | null;
            const sev = d?.severity as string | undefined;
            return sev === 'HIGH' || sev === 'MEDIUM';
        });

        const alertsByType = filtered.reduce((acc, alert) => {
            const t = String(alert.type);
            if (!acc[t]) acc[t] = [];
            acc[t].push(alert);
            return acc;
        }, {} as Record<string, typeof activeAlerts>);

        // Almacenar alertas en la respuesta
        (req as any).activeAlerts = {
            total: activeAlerts.length,
            byType: alertsByType
        };

        next();
    } catch (error) {
        next(error);
    }
};

// Middleware para actualizar alertas (Event no tiene description; usar displayData)
export const alertUpdateMiddleware = async (req: Request, res: Response, next: NextFunction) => {
    try {
        const alertId = req.params.alertId;
        const { status, notes } = req.body;

        if (!alertId) {
            throw new AppError('ID de alerta inválido', 400);
        }

        const existing = await prisma.event.findUnique({ where: { id: alertId } });
        const displayData = (existing?.displayData as Record<string, unknown>) || {};
        if (notes) {
            displayData.description = `${notes} (${new Date().toISOString()})`;
        }

        await prisma.event.update({
            where: { id: alertId },
            data: {
                status: status as EventStatus | undefined,
                displayData: displayData as object
            }
        });

        next();
    } catch (error) {
        next(error);
    }
};
