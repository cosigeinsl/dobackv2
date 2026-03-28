import { prisma } from '../lib/prisma';
import { logger } from '../utils/logger';

export class MetricAggregationService {
    /**
     * Agrega métricas por hora
     */
    async aggregateHourly() {
        try {
            // Verificar que los modelos estén disponibles
            if (!prisma.metrics || !prisma.metric_aggregations) {
                logger.warn('Modelos de métricas no disponibles en Prisma Client');
                return;
            }

            const oneHourAgo = new Date();
            oneHourAgo.setHours(oneHourAgo.getHours() - 1);

            // Obtener todas las métricas de la última hora
            const metrics = await prisma.metrics.findMany({
                where: {
                    timestamp: {
                        gte: oneHourAgo
                    },
                    name: 'http_request_duration'
                },
                orderBy: {
                    timestamp: 'asc'
                }
            });

            if (metrics.length === 0) {
                logger.debug('No hay métricas para agregar en la última hora');
                return;
            }

            // Agrupar por organización y ruta
            const grouped = new Map<string, typeof metrics>();
            
            for (const metric of metrics) {
                const route = (metric.labels as Record<string, unknown>)?.route || 'unknown';
                const orgId = metric.organizationId || 'global';
                const key = `${orgId}:${route}`;
                
                if (!grouped.has(key)) {
                    grouped.set(key, []);
                }
                grouped.get(key)!.push(metric);
            }

            // Calcular estadísticas para cada grupo
            for (const [key, groupMetrics] of grouped.entries()) {
                const [orgId, route] = key.split(':');
                const values = groupMetrics.map(m => m.value).sort((a, b) => a - b);
                
                if (values.length === 0) continue;

                const p50 = this.percentile(values, 50);
                const p95 = this.percentile(values, 95);
                const p99 = this.percentile(values, 99);
                const avg = values.reduce((a, b) => a + b, 0) / values.length;
                const min = values[0];
                const max = values[values.length - 1];

                // Guardar agregación
                // Generar ID único para metric_aggregations (requerido, no tiene default)
                const crypto = await import('crypto');
                await prisma.metric_aggregations.create({
                    data: {
                        id: crypto.randomUUID(),
                        name: 'http_request_duration',
                        period: 'hour',
                        p50,
                        p95,
                        p99,
                        avg,
                        min,
                        max,
                        count: values.length,
                        timestamp: new Date(),
                        organizationId: orgId !== 'global' ? orgId : null
                    }
                });
            }

            logger.info(`Agregación horaria completada: ${grouped.size} grupos procesados`);
        } catch (error) {
            logger.error('Error en agregación horaria', { error });
            throw error;
        }
    }

    /**
     * Agrega métricas por día
     */
    async aggregateDaily() {
        try {
            const oneDayAgo = new Date();
            oneDayAgo.setDate(oneDayAgo.getDate() - 1);
            oneDayAgo.setHours(0, 0, 0, 0);

            const now = new Date();
            now.setHours(0, 0, 0, 0);

            // Obtener todas las métricas del día anterior
            const metrics = await prisma.metrics.findMany({
                where: {
                    timestamp: {
                        gte: oneDayAgo,
                        lt: now
                    },
                    name: 'http_request_duration'
                },
                orderBy: {
                    timestamp: 'asc'
                }
            });

            if (metrics.length === 0) {
                logger.debug('No hay métricas para agregar del día anterior');
                return;
            }

            // Agrupar por organización y ruta
            const grouped = new Map<string, typeof metrics>();
            
            for (const metric of metrics) {
                const route = (metric.labels as Record<string, unknown>)?.route || 'unknown';
                const orgId = metric.organizationId || 'global';
                const key = `${orgId}:${route}`;
                
                if (!grouped.has(key)) {
                    grouped.set(key, []);
                }
                grouped.get(key)!.push(metric);
            }

            // Calcular estadísticas para cada grupo
            for (const [key, groupMetrics] of grouped.entries()) {
                const [orgId, route] = key.split(':');
                const values = groupMetrics.map(m => m.value).sort((a, b) => a - b);
                
                if (values.length === 0) continue;

                const p50 = this.percentile(values, 50);
                const p95 = this.percentile(values, 95);
                const p99 = this.percentile(values, 99);
                const avg = values.reduce((a, b) => a + b, 0) / values.length;
                const min = values[0];
                const max = values[values.length - 1];

                // Guardar agregación
                // Generar ID único para metric_aggregations (requerido, no tiene default)
                const crypto = await import('crypto');
                await prisma.metric_aggregations.create({
                    data: {
                        id: crypto.randomUUID(),
                        name: 'http_request_duration',
                        period: 'day',
                        p50,
                        p95,
                        p99,
                        avg,
                        min,
                        max,
                        count: values.length,
                        timestamp: oneDayAgo,
                        organizationId: orgId !== 'global' ? orgId : null
                    }
                });
            }

            logger.info(`Agregación diaria completada: ${grouped.size} grupos procesados`);
        } catch (error) {
            logger.error('Error en agregación diaria', { error });
            throw error;
        }
    }

    /**
     * Limpia métricas antiguas (>30 días)
     */
    async cleanupOldMetrics() {
        try {
            // Verificar que el modelo esté disponible
            if (!prisma.metrics) {
                logger.warn('Modelo metrics no disponible en Prisma Client');
                return 0;
            }

            const thirtyDaysAgo = new Date();
            thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

            const result = await prisma.metrics.deleteMany({
                where: {
                    timestamp: {
                        lt: thirtyDaysAgo
                    }
                }
            });

            logger.info(`Limpieza de métricas: ${result.count} métricas eliminadas (más de 30 días)`);
            return result.count;
        } catch (error) {
            logger.error('Error limpiando métricas antiguas', { error });
            throw error;
        }
    }

    /**
     * Calcula el percentil de un array ordenado
     */
    private percentile(sortedValues: number[], percentile: number): number {
        if (sortedValues.length === 0) return 0;
        const index = Math.ceil((percentile / 100) * sortedValues.length) - 1;
        return sortedValues[Math.max(0, index)];
    }
}
