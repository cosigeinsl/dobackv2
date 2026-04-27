import { prisma } from '../lib/prisma';
import { logger } from '../utils/logger';
import { MetricAggregationService } from './MetricAggregationService';
import { NotificationService } from './NotificationService';

export class PerformanceAlertService {
    private metricAggregationService: MetricAggregationService;
    private notificationService: NotificationService;

    constructor() {
        this.metricAggregationService = new MetricAggregationService();
        this.notificationService = new NotificationService();
    }

    /**
     * Evalúa reglas de alerta y crea alertas si se cumplen condiciones
     */
    async evaluateRules() {
        try {
            logger.debug('Evaluando reglas de alerta de performance');

            // Obtener métricas agregadas recientes (última hora)
            const oneHourAgo = new Date();
            oneHourAgo.setHours(oneHourAgo.getHours() - 1);

            // Verificar que el modelo esté disponible
            if (!prisma.metric_aggregations) {
                logger.warn('Modelo metric_aggregations no disponible en Prisma Client');
                return;
            }

            const recentAggregations = await prisma.metric_aggregations.findMany({
                where: {
                    timestamp: {
                        gte: oneHourAgo
                    },
                    name: 'http_request_duration',
                    period: 'hour'
                }
            });

            // Evaluar reglas para cada agregación
            for (const aggregation of recentAggregations) {
                await this.evaluateAggregationRules(aggregation);
            }

            // Evaluar métricas de sistema
            await this.evaluateSystemMetrics();

            logger.debug('Evaluación de reglas de alerta completada');
        } catch (error) {
            logger.error('Error evaluando reglas de alerta', { error });
        }
    }

    /**
     * Evalúa reglas para una agregación específica
     */
    private async evaluateAggregationRules(aggregation: {
        p95: number;
        p99: number;
        organizationId: string | null;
        [key: string]: unknown;
    }) {
        const rules = [
            {
                type: 'latency',
                metric: 'p95',
                threshold: 1000, // 1 segundo
                severity: aggregation.p95 > 2000 ? 'critical' : 'high',
                message: `Latencia p95 alta: ${aggregation.p95.toFixed(2)}ms (umbral: 1000ms)`
            },
            {
                type: 'latency',
                metric: 'p99',
                threshold: 2000, // 2 segundos
                severity: aggregation.p99 > 4000 ? 'critical' : 'high',
                message: `Latencia p99 alta: ${aggregation.p99.toFixed(2)}ms (umbral: 2000ms)`
            }
        ];

        for (const rule of rules) {
            const currentValue = aggregation[rule.metric];

            if (Number(currentValue) > rule.threshold) {
                await this.createAlert({
                    type: rule.type,
                    severity: rule.severity,
                    message: rule.message,
                    metric: rule.metric,
                    threshold: rule.threshold,
                    currentValue: Number(currentValue),
                    organizationId: aggregation.organizationId
                });
            }
        }
    }

    /**
     * Evalúa métricas de sistema (CPU, memoria)
     */
    private async evaluateSystemMetrics() {
        try {
            const memoryUsage = process.memoryUsage();
            const memoryPercentage = (memoryUsage.heapUsed / memoryUsage.heapTotal) * 100;

            // Alerta de memoria alta
            if (memoryPercentage > 90) {
                await this.createAlert({
                    type: 'memory',
                    severity: 'critical',
                    message: `Uso de memoria crítico: ${memoryPercentage.toFixed(2)}%`,
                    metric: 'memory_usage',
                    threshold: 90,
                    currentValue: memoryPercentage,
                    organizationId: null
                });
            } else if (memoryPercentage > 80) {
                await this.createAlert({
                    type: 'memory',
                    severity: 'high',
                    message: `Uso de memoria alto: ${memoryPercentage.toFixed(2)}%`,
                    metric: 'memory_usage',
                    threshold: 80,
                    currentValue: memoryPercentage,
                    organizationId: null
                });
            }

            // Alerta de tasa de errores (si hay métricas de errores)
            const oneHourAgo = new Date();
            oneHourAgo.setHours(oneHourAgo.getHours() - 1);

            // Obtener todas las métricas y filtrar en memoria (labels es JSON)
            const allMetrics = await prisma.metrics.findMany({
                where: {
                    timestamp: {
                        gte: oneHourAgo
                    },
                    name: 'http_requests_total'
                }
            });

            // Filtrar métricas que tengan 'status' en el path de labels
            const errorMetrics = allMetrics.filter(m => {
                const labels = m.labels as Record<string, unknown>;
                if (!labels || !labels['path']) return false;
                const labelPath = typeof labels['path'] === 'string' ? labels['path'] : JSON.stringify(labels['path']);
                return labelPath.includes('status');
            });

            // Calcular tasa de errores (simplificado)
            // En producción, esto debería ser más sofisticado
            const totalRequests = errorMetrics.length;
            const errorRequests = errorMetrics.filter(m => {
                const labels = m.labels as Record<string, unknown>;
                return labels?.['status'] && parseInt(String(labels['status'])) >= 500;
            }).length;

            if (totalRequests > 0) {
                const errorRate = (errorRequests / totalRequests) * 100;

                if (errorRate > 5) {
                    await this.createAlert({
                        type: 'error_rate',
                        severity: errorRate > 10 ? 'critical' : 'high',
                        message: `Tasa de errores alta: ${errorRate.toFixed(2)}%`,
                        metric: 'error_rate',
                        threshold: 5,
                        currentValue: errorRate,
                        organizationId: null
                    });
                }
            }
        } catch (error) {
            logger.error('Error evaluando métricas de sistema', { error });
        }
    }

    /**
     * Crea una alerta si no existe una similar activa
     */
    private async createAlert(data: {
        type: string;
        severity: string;
        message: string;
        metric: string;
        threshold: number;
        currentValue: number;
        organizationId: string | null;
    }) {
        try {
            // Verificar que el modelo esté disponible
            if (!prisma.performance_alerts) {
                logger.warn('Modelo performance_alerts no disponible en Prisma Client');
                return;
            }

            // Verificar si ya existe una alerta similar no resuelta
            const existingAlert = await prisma.performance_alerts.findFirst({
                where: {
                    type: data.type,
                    metric: data.metric,
                    organizationId: data.organizationId,
                    resolved: false,
                    createdAt: {
                        gte: new Date(Date.now() - 60 * 60 * 1000) // Última hora
                    }
                }
            });

            if (existingAlert) {
                // Actualizar alerta existente
                await prisma.performance_alerts.update({
                    where: { id: existingAlert.id },
                    data: {
                        currentValue: data.currentValue,
                        message: data.message,
                        severity: data.severity
                    }
                });
                logger.debug('Alerta actualizada', { alertId: existingAlert.id });
            } else {
                // Crear nueva alerta
                // Generar ID único para performance_alerts (requerido, no tiene default)
                const crypto = await import('crypto');
                const alert = await prisma.performance_alerts.create({
                    data: {
                        id: crypto.randomUUID(),
                        type: data.type,
                        severity: data.severity,
                        message: data.message,
                        metric: data.metric,
                        threshold: data.threshold,
                        currentValue: data.currentValue,
                        organizationId: data.organizationId,
                        acknowledged: false,
                        resolved: false
                    }
                });

                logger.info('Nueva alerta de performance creada', {
                    alertId: alert.id,
                    type: data.type,
                    severity: data.severity
                });

                // Enviar notificación
                await this.sendNotification(alert);
            }
        } catch (error) {
            logger.error('Error creando alerta', { error, data });
        }
    }

    /**
     * Envía notificación de alerta
     */
    private async sendNotification(alert: {
        id: string;
        type: string;
        severity: string;
        message: string;
        organizationId: string | null;
    }) {
        try {
            // Enviar email si la severidad es alta o crítica
            if (alert.severity === 'high' || alert.severity === 'critical') {
                // TODO: Obtener emails de administradores de la organización
                // Por ahora, solo loguear
                logger.warn('Alerta de performance', {
                    alertId: alert.id,
                    message: alert.message,
                    severity: alert.severity
                });

                // Crear notificación in-app
                if (alert.organizationId) {
                    // Obtener administradores de la organización
                    const admins = await prisma.user.findMany({
                        where: {
                            organizationId: alert.organizationId,
                            role: 'ADMIN'
                        }
                    });

                    if (admins.length > 0) {
                        const now = new Date();
                        await prisma.notification.createMany({
                            data: admins.map(admin => ({
                                userId: admin.id,
                                type: 'ALERT' as const,
                                channel: 'IN_APP' as const,
                                message: `Alerta de Performance: ${alert.type} - ${alert.message}`,
                                status: 'PENDING' as const,
                                updatedAt: now
                            }))
                        });
                    }
                }
            }
        } catch (error) {
            logger.error('Error enviando notificación de alerta', { error, alertId: alert.id });
        }
    }

    /**
     * Obtiene alertas activas
     */
    async getActiveAlerts(organizationId?: string) {
        // Verificar que el modelo esté disponible
        if (!prisma.performance_alerts) {
            logger.warn('Modelo performance_alerts no disponible en Prisma Client');
            return [];
        }

        const where: { resolved: boolean; organizationId?: string } = {
            resolved: false
        };

        if (organizationId) {
            where.organizationId = organizationId;
        }

        return await prisma.performance_alerts.findMany({
            where,
            orderBy: { createdAt: 'desc' }
        });
    }
}
