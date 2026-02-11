import { Request, Response } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { AuthRequest } from '../types/auth';
import { logger } from '../utils/logger';
import { prisma } from '../lib/prisma';
import { ErrorTrackingService } from '../services/ErrorTrackingService';
import { redisService } from '../services/redisService';
import { kpiCacheService } from '../services/KPICacheService';

const errorTrackingService = new ErrorTrackingService();

export class ObservabilityController {
    // Gestión de logs
    getLogs = async (req: Request, res: Response) => {
        try {
            const { level, orgId, userId, route, from, to, search, limit = 20, offset = 0 } = req.query;
            const currentOrgId = req.orgId!;

            const where: any = {
                organizationId: currentOrgId
            };

            if (level) {
                where.level = level;
            }

            if (userId) {
                where.userId = userId as string;
            }

            if (route) {
                where.route = { contains: route as string };
            }

            if (from || to) {
                where.timestamp = {};
                if (from) where.timestamp.gte = new Date(from as string);
                if (to) where.timestamp.lte = new Date(to as string);
            }

            // Búsqueda en mensaje (si se proporciona)
            if (search) {
                where.message = { contains: search as string };
            }

            const logs = await prisma.application_logs.findMany({
                where,
                orderBy: { timestamp: 'desc' },
                take: Number(limit),
                skip: Number(offset)
            });

            const total = await prisma.application_logs.count({ where });

            res.json({
                success: true,
                data: logs,
                meta: {
                    total,
                    limit: Number(limit),
                    offset: Number(offset)
                }
            });

        } catch (error) {
            logger.error('Error obteniendo logs', { error, orgId: req.orgId });
            res.status(500).json({
                success: false,
                error: 'Error interno del servidor'
            });
        }
    };

    getLog = async (req: Request, res: Response) => {
        try {
            const { id } = req.params;
            const orgId = req.orgId!;

            // Mock log para desarrollo
            const mockLog = {
                id,
                timestamp: '2024-01-15T10:30:00Z',
                level: 'info',
                message: 'User login successful',
                requestId: 'req-123',
                orgId,
                userId: 'user-1',
                route: '/api/auth/login',
                method: 'POST',
                statusCode: 200,
                duration: 150,
                ipAddress: '192.168.1.100',
                userAgent: 'Mozilla/5.0...',
                tags: ['authentication', 'success'],
                metadata: {
                    sessionId: 'session-123',
                    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
                    referer: 'https://app.dobacksoft.com/login',
                    headers: {
                        'content-type': 'application/json',
                        'authorization': 'Bearer ***'
                    }
                }
            };

            res.json({
                success: true,
                data: mockLog
            });

        } catch (error) {
            logger.error('Error obteniendo log', { error, logId: req.params.id });
            res.status(500).json({
                success: false,
                error: 'Error interno del servidor'
            });
        }
    };

    exportLogs = async (req: Request, res: Response) => {
        try {
            const { format = 'json', from, to, level, limit = '1000' } = req.query;
            const orgId = req.orgId!;

            // ✅ IMPLEMENTADO: Exportación real de logs desde ApplicationLog
            const where: any = {
                organizationId: orgId
            };

            if (level) {
                where.level = level;
            }

            if (from || to) {
                where.timestamp = {};
                if (from) where.timestamp.gte = new Date(from as string);
                if (to) where.timestamp.lte = new Date(to as string);
            }

            const logs = await prisma.application_logs.findMany({
                where,
                orderBy: { timestamp: 'desc' },
                take: Math.min(Number(limit), 10000) // Máximo 10,000 logs por exportación
            });

            const total = logs.length;

            if (format === 'csv') {
                // Generar CSV
                const csvHeader = 'timestamp,level,message,route,method,statusCode,userId,requestId\n';
                const csvRows = logs.map(log => {
                    const timestamp = log.timestamp.toISOString();
                    const level = (log.level || '').replace(/,/g, ';');
                    const message = (log.message || '').replace(/,/g, ';').replace(/\n/g, ' ');
                    const route = (log.route || '').replace(/,/g, ';');
                    const method = (log.method || '').replace(/,/g, ';');
                    const statusCode = log.statusCode || '';
                    const userId = (log.userId || '').replace(/,/g, ';');
                    const requestId = (log.requestId || '').replace(/,/g, ';');
                    return `${timestamp},${level},${message},${route},${method},${statusCode},${userId},${requestId}`;
                }).join('\n');

                res.setHeader('Content-Type', 'text/csv; charset=utf-8');
                res.setHeader('Content-Disposition', `attachment; filename=logs-${orgId}-${new Date().toISOString().split('T')[0]}.csv`);
                res.send('\ufeff' + csvHeader + csvRows); // BOM para Excel
            } else {
                res.setHeader('Content-Type', 'application/json');
                res.setHeader('Content-Disposition', `attachment; filename=logs-${orgId}-${new Date().toISOString().split('T')[0]}.json`);
                res.json({
                    logs: logs.map(log => ({
                        id: log.id,
                        timestamp: log.timestamp.toISOString(),
                        level: log.level,
                        message: log.message,
                        route: log.route,
                        method: log.method,
                        statusCode: log.statusCode,
                        userId: log.userId,
                        requestId: log.requestId,
                        organizationId: log.organizationId,
                        duration: log.duration,
                        context: log.context
                    })),
                    exportedAt: new Date().toISOString(),
                    total,
                    filters: { from, to, level, limit }
                });
            }

        } catch (error) {
            logger.error('Error exportando logs', { error, orgId: req.orgId });
            res.status(500).json({
                success: false,
                error: 'Error interno del servidor'
            });
        }
    };

    // Gestión de métricas
    getMetrics = async (req: Request, res: Response) => {
        try {
            const { type, name, from, to, limit = 20, offset = 0 } = req.query;
            const orgId = req.orgId!;

            // Mock metrics para desarrollo
            const mockMetrics = [
                {
                    id: 'metric-1',
                    name: 'cpu.usage',
                    type: 'gauge',
                    value: 45,
                    unit: 'percentage',
                    labels: { instance: 'server-1' },
                    timestamp: '2024-01-15T10:30:00Z',
                    description: 'CPU usage percentage'
                },
                {
                    id: 'metric-2',
                    name: 'memory.used',
                    type: 'gauge',
                    value: 2048,
                    unit: 'MB',
                    labels: { instance: 'server-1' },
                    timestamp: '2024-01-15T10:30:00Z',
                    description: 'Memory usage in MB'
                },
                {
                    id: 'metric-3',
                    name: 'requests.total',
                    type: 'counter',
                    value: 1250,
                    unit: 'count',
                    labels: { method: 'GET', status: '200' },
                    timestamp: '2024-01-15T10:30:00Z',
                    description: 'Total number of requests'
                }
            ];

            // Aplicar filtros
            let filteredMetrics = mockMetrics;

            if (type) {
                filteredMetrics = filteredMetrics.filter(m => m.type === type);
            }

            if (name) {
                filteredMetrics = filteredMetrics.filter(m => m.name.includes(name as string));
            }

            if (from || to) {
                filteredMetrics = filteredMetrics.filter(m => {
                    const timestamp = new Date(m.timestamp);
                    if (from && timestamp < new Date(from as string)) return false;
                    if (to && timestamp > new Date(to as string)) return false;
                    return true;
                });
            }

            // Aplicar paginación
            const total = filteredMetrics.length;
            const paginatedMetrics = filteredMetrics.slice(Number(offset), Number(offset) + Number(limit));

            res.json({
                success: true,
                data: paginatedMetrics,
                meta: {
                    total,
                    limit: Number(limit),
                    offset: Number(offset)
                }
            });

        } catch (error) {
            logger.error('Error obteniendo métricas', { error, orgId: req.orgId });
            res.status(500).json({
                success: false,
                error: 'Error interno del servidor'
            });
        }
    };

    getSystemMetrics = async (req: Request, res: Response) => {
        try {
            const orgId = req.orgId!;

            // Mock system metrics para desarrollo
            const mockSystemMetrics = {
                timestamp: '2024-01-15T10:30:00Z',
                uptime: 86400, // 24 horas
                memory: {
                    used: 2048,
                    total: 8192,
                    percentage: 25
                },
                cpu: {
                    usage: 45,
                    load: [1.2, 1.5, 1.8]
                },
                disk: {
                    used: 150,
                    total: 500,
                    percentage: 30
                },
                network: {
                    bytesIn: 1024000,
                    bytesOut: 512000,
                    connections: 25
                },
                database: {
                    connections: 5,
                    maxConnections: 100,
                    queryTime: 45,
                    slowQueries: 2
                },
                cache: {
                    hits: 1250,
                    misses: 150,
                    hitRate: 89.3,
                    size: 50
                },
                queue: {
                    pending: 3,
                    processing: 1,
                    completed: 1250,
                    failed: 5
                }
            };

            res.json({
                success: true,
                data: mockSystemMetrics
            });

        } catch (error) {
            logger.error('Error obteniendo métricas del sistema', { error, orgId: req.orgId });
            res.status(500).json({
                success: false,
                error: 'Error interno del servidor'
            });
        }
    };

    getPerformanceMetrics = async (req: Request, res: Response) => {
        try {
            const orgId = req.orgId!;

            // Mock performance metrics para desarrollo
            const mockPerformanceMetrics = {
                timestamp: '2024-01-15T10:30:00Z',
                requests: {
                    total: 1250,
                    successful: 1200,
                    failed: 50,
                    averageResponseTime: 250,
                    p50: 180,
                    p95: 800,
                    p99: 1200
                },
                endpoints: [
                    {
                        path: '/api/telemetry/sessions',
                        method: 'GET',
                        requests: 450,
                        averageResponseTime: 180,
                        errorRate: 2.5
                    },
                    {
                        path: '/api/panel/kpis',
                        method: 'GET',
                        requests: 300,
                        averageResponseTime: 120,
                        errorRate: 1.0
                    },
                    {
                        path: '/api/ai/explanations',
                        method: 'POST',
                        requests: 200,
                        averageResponseTime: 800,
                        errorRate: 5.0
                    }
                ],
                database: {
                    queries: 5000,
                    averageQueryTime: 45,
                    slowQueries: 25,
                    connections: 5
                },
                cache: {
                    operations: 2000,
                    hitRate: 89.3,
                    averageResponseTime: 5
                },
                external: {
                    apiCalls: 150,
                    averageResponseTime: 300,
                    errorRate: 3.0
                }
            };

            res.json({
                success: true,
                data: mockPerformanceMetrics
            });

        } catch (error) {
            logger.error('Error obteniendo métricas de rendimiento', { error, orgId: req.orgId });
            res.status(500).json({
                success: false,
                error: 'Error interno del servidor'
            });
        }
    };

    exportMetrics = async (req: Request, res: Response) => {
        try {
            const { format = 'json', from, to, name, limit = '1000' } = req.query;
            const orgId = req.orgId!;

            // ✅ IMPLEMENTADO: Exportación real de métricas desde Metric
            const where: any = {
                organizationId: orgId
            };

            if (name) {
                where.name = name;
            }

            if (from || to) {
                where.timestamp = {};
                if (from) where.timestamp.gte = new Date(from as string);
                if (to) where.timestamp.lte = new Date(to as string);
            }

            const metrics = await prisma.metrics.findMany({
                where,
                orderBy: { timestamp: 'desc' },
                take: Math.min(Number(limit), 10000) // Máximo 10,000 métricas por exportación
            });

            const total = metrics.length;

            if (format === 'csv') {
                // Generar CSV
                const csvHeader = 'timestamp,name,value,type,organizationId,labels\n';
                const csvRows = metrics.map(metric => {
                    const timestamp = metric.timestamp.toISOString();
                    const name = (metric.name || '').replace(/,/g, ';');
                    const value = metric.value || 0;
                    const type = (metric.type || '').replace(/,/g, ';');
                    const organizationId = (metric.organizationId || '').replace(/,/g, ';');
                    const labels = JSON.stringify(metric.labels || {}).replace(/,/g, ';');
                    return `${timestamp},${name},${value},${type},${organizationId},"${labels}"`;
                }).join('\n');

                res.setHeader('Content-Type', 'text/csv; charset=utf-8');
                res.setHeader('Content-Disposition', `attachment; filename=metrics-${orgId}-${new Date().toISOString().split('T')[0]}.csv`);
                res.send('\ufeff' + csvHeader + csvRows); // BOM para Excel
            } else {
                res.setHeader('Content-Type', 'application/json');
                res.setHeader('Content-Disposition', `attachment; filename=metrics-${orgId}-${new Date().toISOString().split('T')[0]}.json`);
                res.json({
                    metrics: metrics.map(metric => ({
                        id: metric.id,
                        name: metric.name,
                        value: metric.value,
                        type: metric.type,
                        labels: metric.labels,
                        timestamp: metric.timestamp.toISOString(),
                        organizationId: metric.organizationId
                    })),
                    exportedAt: new Date().toISOString(),
                    total,
                    filters: { from, to, name, limit }
                });
            }

        } catch (error) {
            logger.error('Error exportando métricas', { error, orgId: req.orgId });
            res.status(500).json({
                success: false,
                error: 'Error interno del servidor'
            });
        }
    };

    // Health checks
    getHealth = async (req: Request, res: Response) => {
        try {
            const orgId = req.orgId!;

            // Mock system health para desarrollo
            const mockSystemHealth = {
                status: 'healthy',
                timestamp: '2024-01-15T10:30:00Z',
                uptime: 86400, // 24 horas
                version: '1.0.0',
                environment: 'production',
                checks: [
                    {
                        name: 'database',
                        status: 'healthy',
                        message: 'Database connection successful',
                        duration: 15,
                        lastCheck: '2024-01-15T10:30:00Z',
                        details: { connections: 5, maxConnections: 100 }
                    },
                    {
                        name: 'redis',
                        status: 'healthy',
                        message: 'Redis connection successful',
                        duration: 8,
                        lastCheck: '2024-01-15T10:30:00Z',
                        details: { memory: '2.5MB', keys: 1250 }
                    },
                    {
                        name: 'external-api',
                        status: 'degraded',
                        message: 'High response time detected',
                        duration: 2500,
                        lastCheck: '2024-01-15T10:30:00Z',
                        details: { responseTime: 2500, threshold: 1000 }
                    }
                ],
                summary: {
                    total: 3,
                    healthy: 2,
                    unhealthy: 0,
                    degraded: 1
                }
            };

            res.json({
                success: true,
                data: mockSystemHealth
            });

        } catch (error) {
            logger.error('Error obteniendo estado de salud', { error, orgId: req.orgId });
            res.status(500).json({
                success: false,
                error: 'Error interno del servidor'
            });
        }
    };

    getHealthCheck = async (req: Request, res: Response) => {
        try {
            const { checkName } = req.params;
            const orgId = req.orgId!;

            // Mock health check para desarrollo
            const mockHealthCheck = {
                name: checkName,
                status: 'healthy',
                message: `${checkName} is working properly`,
                duration: 15,
                lastCheck: '2024-01-15T10:30:00Z',
                details: {
                    responseTime: 15,
                    status: 'ok',
                    version: '1.0.0'
                }
            };

            res.json({
                success: true,
                data: mockHealthCheck
            });

        } catch (error) {
            logger.error('Error obteniendo health check', { error, checkName: req.params.checkName });
            res.status(500).json({
                success: false,
                error: 'Error interno del servidor'
            });
        }
    };

    // Gestión de alertas
    getAlerts = async (req: Request, res: Response) => {
        try {
            const { type, severity, status, from, to, limit = 20, offset = 0 } = req.query;
            const orgId = req.orgId!;

            // Construir filtros para Prisma
            const where: any = {
                organizationId: orgId
            };

            if (type) {
                where.type = type as string;
            }

            if (severity) {
                where.severity = severity as string;
            }

            if (status === 'resolved') {
                where.resolved = true;
            } else if (status === 'acknowledged') {
                where.acknowledged = true;
                where.resolved = false;
            } else if (status === 'active') {
                where.resolved = false;
            }

            if (from || to) {
                where.createdAt = {};
                if (from) {
                    where.createdAt.gte = new Date(from as string);
                }
                if (to) {
                    where.createdAt.lte = new Date(to as string);
                }
            }

            // ✅ Verificar si el modelo performance_alerts existe en Prisma
            if (!prisma.performance_alerts) {
                logger.warn('Modelo performance_alerts no disponible en Prisma Client');
                return res.json({
                    success: true,
                    data: [],
                    meta: {
                        total: 0,
                        limit: Number(limit),
                        offset: Number(offset)
                    }
                });
            }

            // Obtener alertas de la base de datos
            const alerts = await prisma.performance_alerts.findMany({
                where,
                orderBy: { createdAt: 'desc' },
                take: Number(limit),
                skip: Number(offset)
            });

            const total = await prisma.performance_alerts.count({ where });

            // Formatear alertas para el frontend
            const formattedAlerts = alerts.map(alert => ({
                id: alert.id,
                name: alert.message,
                type: alert.type,
                severity: alert.severity,
                status: alert.resolved ? 'resolved' : alert.acknowledged ? 'acknowledged' : 'active',
                message: alert.message,
                description: `${alert.metric} está en ${alert.currentValue}, umbral: ${alert.threshold}`,
                source: 'performance-alert-service',
                metric: alert.metric,
                threshold: alert.threshold,
                currentValue: alert.currentValue,
                triggeredAt: alert.createdAt.toISOString(),
                resolvedAt: alert.resolvedAt?.toISOString(),
                acknowledged: alert.acknowledged,
                resolved: alert.resolved,
                labels: { organizationId: alert.organizationId },
                annotations: {
                    severity: alert.severity,
                    type: alert.type
                }
            }));

            res.json({
                success: true,
                data: formattedAlerts,
                meta: {
                    total,
                    limit: Number(limit),
                    offset: Number(offset)
                }
            });

        } catch (error) {
            logger.error('Error obteniendo alertas', { error, orgId: req.orgId });
            res.status(500).json({
                success: false,
                error: 'Error interno del servidor'
            });
        }
    };

    getAlert = async (req: Request, res: Response) => {
        try {
            const { id } = req.params;
            const orgId = req.orgId!;

            // ✅ Verificar si el modelo performance_alerts existe
            if (!prisma.performance_alerts) {
                return res.status(404).json({
                    success: false,
                    error: 'Modelo performance_alerts no disponible'
                });
            }

            // Obtener alerta real de la base de datos
            const alert = await prisma.performance_alerts.findFirst({
                where: {
                    id,
                    organizationId: orgId
                }
            });

            if (!alert) {
                return res.status(404).json({
                    success: false,
                    error: 'Alerta no encontrada'
                });
            }

            // Formatear respuesta
            const alertData = {
                id: alert.id,
                name: alert.message,
                type: alert.type,
                severity: alert.severity,
                status: alert.resolved ? 'resolved' : alert.acknowledged ? 'acknowledged' : 'active',
                message: alert.message,
                description: `${alert.metric} está en ${alert.currentValue}, umbral: ${alert.threshold}`,
                source: 'performance-alert-service',
                metric: alert.metric,
                threshold: alert.threshold,
                currentValue: alert.currentValue,
                triggeredAt: alert.createdAt.toISOString(),
                resolvedAt: alert.resolvedAt?.toISOString(),
                acknowledged: alert.acknowledged,
                resolved: alert.resolved,
                labels: { organizationId: alert.organizationId },
                annotations: { 
                    severity: alert.severity,
                    type: alert.type
                }
            };

            res.json({
                success: true,
                data: alertData
            });

        } catch (error) {
            logger.error('Error obteniendo alerta', { error, alertId: req.params.id });
            res.status(500).json({
                success: false,
                error: 'Error interno del servidor'
            });
        }
    };

    acknowledgeAlert = async (req: Request, res: Response) => {
        try {
            const { id } = req.params;
            const { message } = req.body;
            const orgId = req.orgId!;
            const userId = (req as AuthRequest).user?.id!;

            // ✅ Verificar si el modelo performance_alerts existe
            if (!prisma.performance_alerts) {
                return res.status(500).json({
                    success: false,
                    error: 'Modelo performance_alerts no disponible'
                });
            }

            // ✅ IMPLEMENTADO: Reconocimiento de alerta
            const alert = await prisma.performance_alerts.findFirst({
                where: {
                    id,
                    organizationId: orgId
                }
            });

            if (!alert) {
                return res.status(404).json({
                    success: false,
                    error: 'Alerta no encontrada'
                });
            }

            const acknowledgedAlert = await prisma.performance_alerts.update({
                where: { id },
                data: {
                    acknowledged: true
                }
            });

            logger.info('Alerta reconocida', { alertId: id, userId, organizationId: orgId });

            res.json({
                success: true,
                data: {
                    id: acknowledgedAlert.id,
                    status: 'acknowledged',
                    acknowledged: acknowledgedAlert.acknowledged,
                    acknowledgedAt: new Date().toISOString(),
                    message
                }
            });

        } catch (error) {
            logger.error('Error reconociendo alerta', { error, alertId: req.params.id });
            res.status(500).json({
                success: false,
                error: 'Error interno del servidor'
            });
        }
    };

    resolveAlert = async (req: Request, res: Response) => {
        try {
            const { id } = req.params;
            const { message } = req.body;
            const orgId = req.orgId!;
            const userId = (req as AuthRequest).user?.id!;

            // ✅ Verificar si el modelo performance_alerts existe
            if (!prisma.performance_alerts) {
                return res.status(500).json({
                    success: false,
                    error: 'Modelo performance_alerts no disponible'
                });
            }

            // ✅ IMPLEMENTADO: Resolución de alerta
            const alert = await prisma.performance_alerts.findFirst({
                where: {
                    id,
                    organizationId: orgId
                }
            });

            if (!alert) {
                return res.status(404).json({
                    success: false,
                    error: 'Alerta no encontrada'
                });
            }

            const resolvedAlert = await prisma.performance_alerts.update({
                where: { id },
                data: {
                    resolved: true,
                    resolvedAt: new Date()
                }
            });

            logger.info('Alerta resuelta', { alertId: id, userId, organizationId: orgId });

            res.json({
                success: true,
                data: {
                    id: resolvedAlert.id,
                    status: 'resolved',
                    resolved: resolvedAlert.resolved,
                    resolvedAt: resolvedAlert.resolvedAt?.toISOString(),
                    message
                }
            });

        } catch (error) {
            logger.error('Error resolviendo alerta', { error, alertId: req.params.id });
            res.status(500).json({
                success: false,
                error: 'Error interno del servidor'
            });
        }
    };

    // Gestión de tests
    getTestSuites = async (req: Request, res: Response) => {
        try {
            const orgId = req.orgId!;

            // Mock test suites para desarrollo
            const mockTestSuites = [
                {
                    id: 'suite-1',
                    name: 'Unit Tests',
                    type: 'unit',
                    status: 'passed',
                    duration: 45000,
                    startedAt: '2024-01-15T10:00:00Z',
                    completedAt: '2024-01-15T10:00:45Z',
                    tests: [],
                    summary: {
                        total: 150,
                        passed: 148,
                        failed: 2,
                        skipped: 0,
                        coverage: {
                            lines: 85,
                            functions: 90,
                            branches: 80,
                            statements: 87
                        }
                    },
                    environment: {
                        nodeVersion: '18.17.0',
                        platform: 'linux',
                        arch: 'x64',
                        memory: 8192
                    }
                },
                {
                    id: 'suite-2',
                    name: 'E2E Tests',
                    type: 'e2e',
                    status: 'failed',
                    duration: 120000,
                    startedAt: '2024-01-15T09:30:00Z',
                    completedAt: '2024-01-15T09:32:00Z',
                    tests: [],
                    summary: {
                        total: 25,
                        passed: 23,
                        failed: 2,
                        skipped: 0
                    },
                    environment: {
                        nodeVersion: '18.17.0',
                        platform: 'linux',
                        arch: 'x64',
                        memory: 8192
                    }
                }
            ];

            res.json({
                success: true,
                data: mockTestSuites
            });

        } catch (error) {
            logger.error('Error obteniendo suites de tests', { error, orgId: req.orgId });
            res.status(500).json({
                success: false,
                error: 'Error interno del servidor'
            });
        }
    };

    getTestSuite = async (req: Request, res: Response) => {
        try {
            const { id } = req.params;
            const orgId = req.orgId!;

            // Mock test suite para desarrollo
            const mockTestSuite = {
                id,
                name: 'Unit Tests',
                type: 'unit',
                status: 'passed',
                duration: 45000,
                startedAt: '2024-01-15T10:00:00Z',
                completedAt: '2024-01-15T10:00:45Z',
                tests: [
                    {
                        id: 'test-1',
                        name: 'should create user successfully',
                        type: 'unit',
                        status: 'passed',
                        duration: 150,
                        startedAt: '2024-01-15T10:00:00Z',
                        completedAt: '2024-01-15T10:00:00.15Z'
                    },
                    {
                        id: 'test-2',
                        name: 'should validate email format',
                        type: 'unit',
                        status: 'failed',
                        duration: 200,
                        startedAt: '2024-01-15T10:00:00Z',
                        completedAt: '2024-01-15T10:00:00.2Z',
                        errors: [
                            {
                                test: 'should validate email format',
                                message: 'Expected valid email but got invalid format',
                                stack: 'Error: Expected valid email...'
                            }
                        ]
                    }
                ],
                summary: {
                    total: 150,
                    passed: 148,
                    failed: 2,
                    skipped: 0,
                    coverage: {
                        lines: 85,
                        functions: 90,
                        branches: 80,
                        statements: 87
                    }
                },
                environment: {
                    nodeVersion: '18.17.0',
                    platform: 'linux',
                    arch: 'x64',
                    memory: 8192
                }
            };

            res.json({
                success: true,
                data: mockTestSuite
            });

        } catch (error) {
            logger.error('Error obteniendo suite de tests', { error, suiteId: req.params.id });
            res.status(500).json({
                success: false,
                error: 'Error interno del servidor'
            });
        }
    };

    runTestSuite = async (req: Request, res: Response) => {
        try {
            const { type } = req.body;
            const orgId = req.orgId!;
            const userId = (req as AuthRequest).user?.id!;

            // TODO: Implementar ejecución real de tests
            const newTestSuite = {
                id: uuidv4(),
                name: `${type} Tests`,
                type,
                status: 'running',
                startedAt: new Date().toISOString(),
                tests: [],
                summary: {
                    total: 0,
                    passed: 0,
                    failed: 0,
                    skipped: 0
                },
                environment: {
                    nodeVersion: '18.17.0',
                    platform: 'linux',
                    arch: 'x64',
                    memory: 8192
                }
            };

            res.json({
                success: true,
                data: newTestSuite
            });

        } catch (error) {
            logger.error('Error ejecutando suite de tests', { error, orgId: req.orgId });
            res.status(500).json({
                success: false,
                error: 'Error interno del servidor'
            });
        }
    };

    getTestResult = async (req: Request, res: Response) => {
        try {
            const { id } = req.params;
            const orgId = req.orgId!;

            // Mock test result para desarrollo
            const mockTestResult = {
                id,
                name: 'should create user successfully',
                type: 'unit',
                status: 'passed',
                duration: 150,
                startedAt: '2024-01-15T10:00:00Z',
                completedAt: '2024-01-15T10:00:00.15Z',
                coverage: {
                    lines: 100,
                    functions: 100,
                    branches: 100,
                    statements: 100
                },
                results: {
                    total: 1,
                    passed: 1,
                    failed: 0,
                    skipped: 0
                }
            };

            res.json({
                success: true,
                data: mockTestResult
            });

        } catch (error) {
            logger.error('Error obteniendo resultado de test', { error, testId: req.params.id });
            res.status(500).json({
                success: false,
                error: 'Error interno del servidor'
            });
        }
    };

    // Estadísticas de observabilidad
    getObservabilityStats = async (req: Request, res: Response) => {
        try {
            const orgId = req.orgId!;

            // Mock observability stats para desarrollo
            const mockStats = {
                logs: {
                    total: 12500,
                    byLevel: {
                        error: 150,
                        warn: 300,
                        info: 11000,
                        debug: 1050
                    },
                    byRoute: [
                        { route: '/api/telemetry/sessions', count: 4500 },
                        { route: '/api/panel/kpis', count: 3000 },
                        { route: '/api/auth/login', count: 2000 }
                    ],
                    errorRate: 2.5,
                    averageResponseTime: 250
                },
                metrics: {
                    total: 50,
                    byType: {
                        counter: 20,
                        gauge: 15,
                        histogram: 10,
                        summary: 5
                    },
                    topMetrics: [
                        { name: 'cpu.usage', value: 45, unit: 'percentage' },
                        { name: 'memory.used', value: 2048, unit: 'MB' },
                        { name: 'requests.total', value: 1250, unit: 'count' }
                    ]
                },
                alerts: {
                    total: 25,
                    active: 5,
                    bySeverity: {
                        critical: 1,
                        high: 2,
                        medium: 2,
                        low: 0
                    },
                    byType: {
                        metric: 20,
                        log: 3,
                        health: 2
                    }
                },
                tests: {
                    total: 175,
                    passed: 171,
                    failed: 4,
                    coverage: 85,
                    lastRun: '2024-01-15T10:00:00Z'
                },
                performance: {
                    averageResponseTime: 250,
                    errorRate: 2.5,
                    throughput: 1250,
                    uptime: 99.9
                }
            };

            res.json({
                success: true,
                data: mockStats
            });

        } catch (error) {
            logger.error('Error obteniendo estadísticas de observabilidad', { error, orgId: req.orgId });
            res.status(500).json({
                success: false,
                error: 'Error interno del servidor'
            });
        }
    };

    // Métricas de caché y BullMQ
    getCacheAndQueueMetrics = async (req: Request, res: Response) => {
        try {
            const orgId = req.orgId!;

            // Obtener estadísticas de Redis
            const redisStats = await redisService.getStats();

            // Obtener estadísticas de BullMQ
            let queueStats = null;
            try {
                const { getQueueStats } = await import('../services/ReportQueueService');
                queueStats = await getQueueStats();
            } catch (error: any) {
                logger.warn('BullMQ no disponible para métricas', { error: error.message });
            }

            // Obtener estadísticas de KPICache
            const kpiCacheStats = await kpiCacheService.getStats();

            res.json({
                success: true,
                data: {
                    redis: {
                        connected: redisStats.connected,
                        dbSize: redisStats.dbSize,
                        usedMemory: redisStats.usedMemory,
                        hitRate: redisStats.hitRate ? `${redisStats.hitRate.toFixed(2)}%` : 'N/A'
                    },
                    queue: queueStats || {
                        waiting: 0,
                        active: 0,
                        completed: 0,
                        failed: 0,
                        delayed: 0,
                        available: false
                    },
                    kpiCache: {
                        entries: kpiCacheStats.entries,
                        totalSize: kpiCacheStats.totalSize
                    }
                }
            });
        } catch (error) {
            logger.error('Error obteniendo métricas de caché y cola', { error, orgId: req.orgId });
            res.status(500).json({
                success: false,
                error: 'Error interno del servidor'
            });
        }
    };

    // Configuración de observabilidad
    getObservabilitySettings = async (req: Request, res: Response) => {
        try {
            const orgId = req.orgId!;

            // Mock observability settings para desarrollo
            const mockSettings = {
                logging: {
                    level: 'info',
                    format: 'json',
                    retention: 30,
                    maxSize: 100,
                    compression: true,
                    rotation: {
                        enabled: true,
                        maxFiles: 10,
                        maxSize: 100
                    }
                },
                metrics: {
                    enabled: true,
                    interval: 60,
                    retention: 90,
                    aggregation: {
                        enabled: true,
                        interval: 5
                    }
                },
                alerts: {
                    enabled: true,
                    channels: [
                        {
                            type: 'email',
                            config: { recipients: ['admin@example.com'] }
                        }
                    ],
                    rules: [
                        {
                            name: 'High CPU Usage',
                            condition: 'cpu.usage > 80',
                            severity: 'high',
                            enabled: true
                        }
                    ]
                },
                healthchecks: {
                    enabled: true,
                    interval: 30,
                    timeout: 10,
                    checks: [
                        {
                            name: 'database',
                            type: 'database',
                            config: { timeout: 5 },
                            enabled: true
                        }
                    ]
                },
                testing: {
                    enabled: true,
                    coverage: {
                        threshold: 80,
                        enforce: true
                    },
                    e2e: {
                        enabled: true,
                        browser: 'chromium',
                        headless: true
                    },
                    performance: {
                        enabled: true,
                        threshold: 1000
                    }
                }
            };

            res.json({
                success: true,
                data: mockSettings
            });

        } catch (error) {
            logger.error('Error obteniendo configuración de observabilidad', { error, orgId: req.orgId });
            res.status(500).json({
                success: false,
                error: 'Error interno del servidor'
            });
        }
    };

    updateObservabilitySettings = async (req: Request, res: Response) => {
        try {
            const settings = req.body;
            const orgId = req.orgId!;

            // TODO: Validar configuración
            // TODO: Guardar en base de datos
            // TODO: Aplicar cambios en tiempo real

            res.json({
                success: true,
                data: settings
            });

        } catch (error) {
            logger.error('Error actualizando configuración de observabilidad', { error, orgId: req.orgId });
            res.status(500).json({
                success: false,
                error: 'Error interno del servidor'
            });
        }
    };

    // Captura errores de frontend
    captureError = async (req: Request, res: Response) => {
        try {
            const errorData = req.body;
            const userId = (req as any).userId;
            const orgId = req.orgId!;

            await errorTrackingService.captureError(
                new Error(errorData.message),
                {
                    route: errorData.route,
                    method: errorData.method,
                    userId,
                    organizationId: orgId,
                    userAgent: errorData.userAgent,
                    ipAddress: req.ip,
                    stack: errorData.stack
                }
            );

            res.json({ success: true });
        } catch (error) {
            logger.error('Error capturando error de frontend', { error });
            res.status(500).json({
                success: false,
                error: 'Error interno del servidor'
            });
        }
    };

    // Obtiene errores agrupados
    getErrors = async (req: Request, res: Response) => {
        try {
            const { resolved, limit = 50, offset = 0 } = req.query;
            const orgId = req.orgId!;

            const result = await errorTrackingService.getErrors({
                organizationId: orgId,
                resolved: resolved === 'true' ? true : resolved === 'false' ? false : undefined,
                limit: Number(limit),
                offset: Number(offset)
            });

            res.json({
                success: true,
                data: result.errors,
                meta: {
                    total: result.total,
                    limit: result.limit,
                    offset: result.offset
                }
            });
        } catch (error) {
            logger.error('Error obteniendo errores', { error, orgId: req.orgId });
            res.status(500).json({
                success: false,
                error: 'Error interno del servidor'
            });
        }
    };

    // Resuelve un error
    resolveError = async (req: Request, res: Response) => {
        try {
            const { id } = req.params;
            await errorTrackingService.resolveError(id);
            res.json({ success: true });
        } catch (error) {
            logger.error('Error resolviendo error', { error, errorId: req.params.id });
            res.status(500).json({
                success: false,
                error: 'Error interno del servidor'
            });
        }
    };

    // Borrar todas las sesiones y datos relacionados
    deleteAllSessions = async (req: Request, res: Response) => {
        try {
            const orgId = req.orgId!;
            const userId = (req as AuthRequest).user?.id!;

            // Verificar que el usuario es ADMIN o MANAGER
            const userRole = (req as AuthRequest).user?.role;
            if (userRole !== 'ADMIN' && userRole !== 'MANAGER') {
                logger.warn(`⚠️ Intento de borrado de sesiones por usuario no autorizado: ${userId} (rol: ${userRole})`);
                return res.status(403).json({
                    success: false,
                    error: 'Solo usuarios ADMIN o MANAGER pueden ejecutar esta acción'
                });
            }

            logger.warn(`⚠️ Iniciando borrado de todas las sesiones - OPERACIÓN DESTRUCTIVA`);
            logger.warn(`⚠️ Esta acción eliminará TODAS las sesiones de la organización ${orgId}`);

            // Objeto para contar registros eliminados
            const deletedCounts = {
                sessions: 0,
                events: 0,
                segments: 0,
                gps: 0,
                can: 0,
                rotativo: 0,
                estabilidad: 0,
                geofenceEvents: 0,
                operationalKeys: 0,
                dataQualityMetrics: 0,
                speedViolations: 0,
                stabilityEvents: 0
            };

            // ✅ Usar transacción para seguridad (todo o nada)
            await prisma.$transaction(async (tx) => {
                // ORDEN CORRECTO: Eliminar tablas dependientes primero, padres al final

                // 1. Eliminar eventos de estabilidad (dependen de Session)
                const stbEvents = await tx.stability_events.deleteMany({
                    where: { Session: { organizationId: orgId } }
                });
                deletedCounts.stabilityEvents = stbEvents.count;

                // 2. Eliminar violaciones de velocidad (dependen de Session)
                const speed = await tx.speedViolation.deleteMany({
                    where: { Session: { organizationId: orgId } }
                });
                deletedCounts.speedViolations = speed.count;

                // 3. Eliminar segmentos operacionales (dependen de Session)
                // Primero obtener IDs de sesiones de la organización
                const sessionIds = await tx.session.findMany({
                    where: { organizationId: orgId },
                    select: { id: true }
                }).then(sessions => sessions.map(s => s.id));
                
                const seg = await tx.operationalStateSegment.deleteMany({
                    where: { sessionId: { in: sessionIds } }
                });
                deletedCounts.segments = seg.count;

                // 3b. Eliminar GeofenceEvent (vinculados por organizationId, no por Session)
                const gfe = await tx.geofenceEvent.deleteMany({
                    where: { organizationId: orgId }
                });
                deletedCounts.geofenceEvents = gfe.count;

                // 4. Eliminar OperationalKeys (dependen de Session)
                try {
                    const opk = await tx.operationalKey.deleteMany({
                        where: { Session: { organizationId: orgId } }
                    });
                    deletedCounts.operationalKeys = opk.count;
                } catch (e) {
                    logger.warn('No se pudieron eliminar OperationalKeys (tabla puede no existir)');
                }

                // 5. Eliminar mediciones GPS (dependen de Session)
                const gps = await tx.gpsMeasurement.deleteMany({
                    where: { Session: { organizationId: orgId } }
                });
                deletedCounts.gps = gps.count;

                // 6. Eliminar mediciones CAN (dependen de Session)
                const can = await tx.canMeasurement.deleteMany({
                    where: { Session: { organizationId: orgId } }
                });
                deletedCounts.can = can.count;

                // 7. Eliminar mediciones Rotativo (dependen de Session)
                const rot = await tx.rotativoMeasurement.deleteMany({
                    where: { Session: { organizationId: orgId } }
                });
                deletedCounts.rotativo = rot.count;

                // 8. Eliminar mediciones de Estabilidad (dependen de Session)
                const stb = await tx.stabilityMeasurement.deleteMany({
                    where: { Session: { organizationId: orgId } }
                });
                deletedCounts.estabilidad = stb.count;

                // 9. Eliminar métricas de calidad (dependen de Session)
                try {
                    const metrics = await tx.dataQualityMetrics.deleteMany({
                        where: { Session: { organizationId: orgId } }
                    });
                    deletedCounts.dataQualityMetrics = metrics.count;
                } catch (e) {
                    logger.warn('No se pudieron eliminar DataQualityMetrics (tabla puede no existir)');
                }

                // 10. Eliminar EjecucionEvento (dependen de Session)
                const events = await tx.ejecucionEvento.deleteMany({
                    where: { Session: { organizationId: orgId } }
                });
                deletedCounts.events = events.count;

                // 11. Eliminar sesiones (tabla padre, al final)
                const ses = await tx.session.deleteMany({
                    where: { organizationId: orgId }
                });
                deletedCounts.sessions = ses.count;

                logger.warn(`✅ Borrado completado exitosamente para org ${orgId}:`, deletedCounts);
            }, {
                timeout: 60000, // 60 segundos
                maxWait: 10000
            });

            // Invalidar caché de KPIs
            try {
                await kpiCacheService.invalidateAllByOrg(orgId);
                logger.info('✅ Caché de KPIs invalidada');
            } catch (cacheError) {
                logger.error('Error invalidando caché (no crítico):', cacheError);
            }

            logger.info('✅ Todas las sesiones eliminadas exitosamente', { orgId, userId });

            res.json({
                success: true,
                data: {
                    message: 'Todas las sesiones y datos relacionados han sido eliminados exitosamente',
                    organizationId: orgId,
                    deleted: deletedCounts
                }
            });

        } catch (error: any) {
            logger.error('❌ Error borrando todas las sesiones:', error);
            res.status(500).json({
                success: false,
                error: 'Error interno del servidor',
                details: error.message
            });
        }
    };

    // Captura Web Vitals
    captureWebVital = async (req: Request, res: Response) => {
        // ✅ Declarar variables fuera del try para que estén disponibles en el catch
        let name: string | undefined;
        let value: number | undefined;
        let route: string | undefined;
        
        try {
            ({ name, value, route } = req.body);
            const userId = (req as any).userId;
            const orgId = (req as any).orgId;

            // Validar datos requeridos
            if (!name || value === undefined) {
                return res.status(400).json({
                    success: false,
                    error: 'Nombre y valor son requeridos'
                });
            }

            // ✅ CRÍTICO: El modelo en el schema es `web_vitals` (con guión bajo)
            // Prisma lo mapea a camelCase como `web_vitals` (no `webVital`)
            // También necesita un `id` (requerido, no tiene default)
            const crypto = await import('crypto');
            await prisma.web_vitals.create({
                data: {
                    id: crypto.randomUUID(),
                    name,
                    value,
                    route: route || req.path,
                    userId: userId || undefined,
                    organizationId: orgId || undefined,
                    timestamp: new Date()
                }
            });

            res.json({ success: true });
        } catch (error: any) {
            logger.error('Error capturando Web Vital', { 
                error: error?.message || error, 
                name: name || 'N/A', 
                value: value ?? 'N/A', 
                route: route || req.path || 'N/A' 
            });
            
            // Si el error es porque el modelo no existe, dar mensaje más claro
            if (error.message && error.message.includes('webVital')) {
                return res.status(500).json({
                    success: false,
                    error: 'Modelo webVital no disponible. Ejecutar: npx prisma generate y reiniciar backend'
                });
            }
            
            res.status(500).json({
                success: false,
                error: 'Error interno del servidor'
            });
        }
    };
}
