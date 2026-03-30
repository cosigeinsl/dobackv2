/**
 * CRUD /api/maintenance/tasks y /api/maintenance/schedules
 * Multi-tenant: todos los endpoints filtran por organizationId = req.orgId (vía Vehicle).
 * GET/POST/PUT/DELETE por id usan findFirst(where: { id, Vehicle: { organizationId: orgId } }) antes de operar; evita cross-org.
 */

import {
    MaintenancePriority,
    MaintenanceStatus,
    MaintenanceType,
    Prisma
} from '@prisma/client';
import { Request, Response, Router } from 'express';
import { prisma } from '../lib/prisma';
import { authenticate } from '../middleware/auth';
import { requireOrg } from '../middleware/requireOrg';
import { logger } from '../utils/logger';
import { triggerIncrementalIndex } from '../services/fleetmind/indexingHooks';

const router = Router();
router.use(authenticate);
router.use(requireOrg);

function orgWhere(orgId: string): Prisma.MaintenanceRecordWhereInput {
    return { Vehicle: { organizationId: orgId } };
}

function scheduleOrgWhere(orgId: string): Prisma.MaintenanceScheduleWhereInput {
    return { Vehicle: { organizationId: orgId } };
}

// ---------- TASKS (MaintenanceRecord) ----------

/** GET /api/maintenance/tasks */
router.get('/tasks', async (req: Request, res: Response) => {
    try {
        const orgId = req.orgId;
        if (!orgId) {
            return res.status(400).json({ success: false, error: 'Organization ID requerido' });
        }
        const { vehicleId, type, status, limit = '50', offset = '0' } = req.query;
        const where: Prisma.MaintenanceRecordWhereInput = orgWhere(orgId);
        if (vehicleId && typeof vehicleId === 'string') where.vehicleId = vehicleId;
        if (type && type !== 'ALL' && Object.values(MaintenanceType).includes(type as MaintenanceType)) {
            where.tipo = type as MaintenanceType;
        }
        if (status && status !== 'ALL' && Object.values(MaintenanceStatus).includes(status as MaintenanceStatus)) {
            where.estado = status as MaintenanceStatus;
        }
        const [records, total] = await Promise.all([
            prisma.maintenanceRecord.findMany({
                where,
                include: { Vehicle: true, User: { select: { id: true, name: true } } },
                orderBy: { fecha: 'desc' },
                take: Math.min(parseInt(limit as string) || 50, 200),
                skip: parseInt(offset as string) || 0
            }),
            prisma.maintenanceRecord.count({ where })
        ]);
        const transformed = records.map(r => ({
            id: r.id,
            vehicleId: r.vehicleId,
            vehicleName: r.Vehicle.name,
            type: r.tipo,
            title: r.descripcion,
            description: r.notas || r.descripcion,
            priority: r.prioridad,
            status: r.estado,
            scheduledDate: r.fecha.toISOString(),
            completedDate: r.estado === MaintenanceStatus.COMPLETED ? r.updatedAt.toISOString() : undefined,
            assignedTo: r.User?.name || 'Sin asignar',
            department: 'Mantenimiento',
            cost: r.costo != null ? parseFloat(r.costo.toString()) : undefined,
            parts: Array.isArray(r.partes) ? r.partes : [],
            notes: r.notas || '',
            createdAt: r.createdAt.toISOString(),
            updatedAt: r.updatedAt.toISOString()
        }));
        const stats = {
            total,
            scheduled: records.filter(r => r.estado === MaintenanceStatus.PENDING).length,
            in_progress: records.filter(r => r.estado === MaintenanceStatus.IN_PROGRESS).length,
            completed: records.filter(r => r.estado === MaintenanceStatus.COMPLETED).length,
            cancelled: records.filter(r => r.estado === MaintenanceStatus.CANCELLED).length,
            totalCost: records.reduce((s, r) => s + (r.costo ? parseFloat(r.costo.toString()) : 0), 0)
        };
        res.json({
            success: true,
            data: {
                records: transformed,
                pagination: {
                    total,
                    limit: parseInt(limit as string) || 50,
                    offset: parseInt(offset as string) || 0,
                    hasMore: (parseInt(offset as string) || 0) + records.length < total
                },
                stats
            }
        });
    } catch (e) {
        logger.error('[Maintenance] GET /tasks', e);
        res.status(500).json({ success: false, error: e instanceof Error ? e.message : 'Error interno' });
    }
});

/** GET /api/maintenance/stats */
router.get('/stats', async (req: Request, res: Response) => {
    try {
        const orgId = req.orgId;
        if (!orgId) {
            return res.status(400).json({ success: false, error: 'Organization ID requerido' });
        }
        const where = orgWhere(orgId);
        const [total, scheduled, in_progress, completed, cancelled, costAgg] = await Promise.all([
            prisma.maintenanceRecord.count({ where }),
            prisma.maintenanceRecord.count({ where: { ...where, estado: MaintenanceStatus.PENDING } }),
            prisma.maintenanceRecord.count({ where: { ...where, estado: MaintenanceStatus.IN_PROGRESS } }),
            prisma.maintenanceRecord.count({ where: { ...where, estado: MaintenanceStatus.COMPLETED } }),
            prisma.maintenanceRecord.count({ where: { ...where, estado: MaintenanceStatus.CANCELLED } }),
            prisma.maintenanceRecord.aggregate({ where, _sum: { costo: true } })
        ]);
        res.json({
            success: true,
            data: {
                total,
                scheduled,
                in_progress,
                completed,
                cancelled,
                totalCost: costAgg._sum.costo != null ? parseFloat(costAgg._sum.costo.toString()) : 0
            }
        });
    } catch (e) {
        logger.error('[Maintenance] GET /stats', e);
        res.status(500).json({ success: false, error: e instanceof Error ? e.message : 'Error interno' });
    }
});

/** POST /api/maintenance/tasks */
router.post('/tasks', async (req: Request, res: Response) => {
    try {
        const orgId = req.orgId;
        if (!orgId) {
            return res.status(400).json({ success: false, error: 'Organization ID requerido' });
        }
        const { vehicleId, type, title, description, scheduledDate, priority, cost, notes, parts } = req.body;
        if (!vehicleId || !title) {
            return res.status(400).json({ success: false, error: 'vehicleId y title requeridos' });
        }
        const vehicle = await prisma.vehicle.findFirst({
            where: { id: vehicleId, organizationId: orgId }
        });
        if (!vehicle) {
            return res.status(404).json({ success: false, error: 'Vehículo no encontrado' });
        }
        const fecha = scheduledDate ? new Date(scheduledDate) : new Date();
        const tipo = (type && Object.values(MaintenanceType).includes(type)) ? type : MaintenanceType.PREVENTIVE;
        const prioridad = (priority && Object.values(MaintenancePriority).includes(priority)) ? priority : MaintenancePriority.MEDIUM;
        const record = await prisma.maintenanceRecord.create({
            data: {
                vehicleId,
                userId: req.user?.id,
                tipo,
                descripcion: title,
                fecha,
                costo: cost != null ? parseFloat(cost) : null,
                estado: MaintenanceStatus.PENDING,
                prioridad,
                notas: notes || null,
                partes: parts || null,
                updatedAt: new Date()
            },
            include: { Vehicle: true, User: { select: { name: true } } }
        });
        triggerIncrementalIndex(orgId, 'MaintenanceRecord', record.id);
        res.status(201).json({
            success: true,
            data: {
                id: record.id,
                vehicleId: record.vehicleId,
                vehicleName: record.Vehicle.name,
                type: record.tipo,
                title: record.descripcion,
                description: record.notas || record.descripcion,
                priority: record.prioridad,
                status: record.estado,
                scheduledDate: record.fecha.toISOString(),
                assignedTo: record.User?.name || 'Sin asignar',
                department: 'Mantenimiento',
                cost: record.costo != null ? parseFloat(record.costo.toString()) : undefined,
                parts: Array.isArray(record.partes) ? record.partes : [],
                notes: record.notas || '',
                createdAt: record.createdAt.toISOString(),
                updatedAt: record.updatedAt.toISOString()
            }
        });
    } catch (e) {
        logger.error('[Maintenance] POST /tasks', e);
        res.status(500).json({ success: false, error: e instanceof Error ? e.message : 'Error interno' });
    }
});

/** GET /api/maintenance/tasks/:id */
router.get('/tasks/:id', async (req: Request, res: Response) => {
    try {
        const orgId = req.orgId;
        const id = req.params.id;
        const record = await prisma.maintenanceRecord.findFirst({
            where: { id, Vehicle: { organizationId: orgId } },
            include: { Vehicle: true, User: { select: { name: true } } }
        });
        if (!record) {
            return res.status(404).json({ success: false, error: 'Tarea no encontrada' });
        }
        res.json({
            success: true,
            data: {
                id: record.id,
                vehicleId: record.vehicleId,
                vehicleName: record.Vehicle.name,
                type: record.tipo,
                title: record.descripcion,
                description: record.notas || record.descripcion,
                priority: record.prioridad,
                status: record.estado,
                scheduledDate: record.fecha.toISOString(),
                completedDate: record.estado === MaintenanceStatus.COMPLETED ? record.updatedAt.toISOString() : undefined,
                assignedTo: record.User?.name || 'Sin asignar',
                department: 'Mantenimiento',
                cost: record.costo != null ? parseFloat(record.costo.toString()) : undefined,
                parts: Array.isArray(record.partes) ? record.partes : [],
                notes: record.notas || '',
                createdAt: record.createdAt.toISOString(),
                updatedAt: record.updatedAt.toISOString()
            }
        });
    } catch (e) {
        logger.error('[Maintenance] GET /tasks/:id', e);
        res.status(500).json({ success: false, error: e instanceof Error ? e.message : 'Error interno' });
    }
});

/** PUT /api/maintenance/tasks/:id */
router.put('/tasks/:id', async (req: Request, res: Response) => {
    try {
        const orgId = req.orgId;
        const id = req.params.id;
        const existing = await prisma.maintenanceRecord.findFirst({
            where: { id, Vehicle: { organizationId: orgId } }
        });
        if (!existing) {
            return res.status(404).json({ success: false, error: 'Tarea no encontrada' });
        }
        const { type, title, description, scheduledDate, status, priority, cost, notes, parts } = req.body;
        const data: Prisma.MaintenanceRecordUpdateInput = {
            updatedAt: new Date()
        };
        if (type && Object.values(MaintenanceType).includes(type)) data.tipo = type;
        if (title != null) data.descripcion = title;
        if (description != null) data.notas = description;
        if (scheduledDate != null) data.fecha = new Date(scheduledDate);
        if (status != null && Object.values(MaintenanceStatus).includes(status)) data.estado = status;
        if (priority != null && Object.values(MaintenancePriority).includes(priority)) data.prioridad = priority;
        if (cost != null) data.costo = parseFloat(cost);
        if (notes != null) data.notas = notes;
        if (parts != null) data.partes = parts;
        const record = await prisma.maintenanceRecord.update({
            where: { id },
            data,
            include: { Vehicle: true, User: { select: { name: true } } }
        });
        res.json({
            success: true,
            data: {
                id: record.id,
                vehicleId: record.vehicleId,
                vehicleName: record.Vehicle.name,
                type: record.tipo,
                title: record.descripcion,
                description: record.notas || record.descripcion,
                priority: record.prioridad,
                status: record.estado,
                scheduledDate: record.fecha.toISOString(),
                completedDate: record.estado === MaintenanceStatus.COMPLETED ? record.updatedAt.toISOString() : undefined,
                assignedTo: record.User?.name || 'Sin asignar',
                department: 'Mantenimiento',
                cost: record.costo != null ? parseFloat(record.costo.toString()) : undefined,
                parts: Array.isArray(record.partes) ? record.partes : [],
                notes: record.notas || '',
                createdAt: record.createdAt.toISOString(),
                updatedAt: record.updatedAt.toISOString()
            }
        });
    } catch (e) {
        logger.error('[Maintenance] PUT /tasks/:id', e);
        res.status(500).json({ success: false, error: e instanceof Error ? e.message : 'Error interno' });
    }
});

/** DELETE /api/maintenance/tasks/:id */
router.delete('/tasks/:id', async (req: Request, res: Response) => {
    try {
        const orgId = req.orgId;
        const id = req.params.id;
        const existing = await prisma.maintenanceRecord.findFirst({
            where: { id, Vehicle: { organizationId: orgId } }
        });
        if (!existing) {
            return res.status(404).json({ success: false, error: 'Tarea no encontrada' });
        }
        await prisma.maintenanceRecord.delete({ where: { id } });
        res.status(204).send();
    } catch (e) {
        logger.error('[Maintenance] DELETE /tasks/:id', e);
        res.status(500).json({ success: false, error: e instanceof Error ? e.message : 'Error interno' });
    }
});

// ---------- SCHEDULES (MaintenanceSchedule) ----------

/** GET /api/maintenance/schedules */
router.get('/schedules', async (req: Request, res: Response) => {
    try {
        const orgId = req.orgId;
        if (!orgId) {
            return res.status(400).json({ success: false, error: 'Organization ID requerido' });
        }
        const { vehicleId, isActive } = req.query;
        const where: Prisma.MaintenanceScheduleWhereInput = scheduleOrgWhere(orgId);
        if (vehicleId && typeof vehicleId === 'string') where.vehicleId = vehicleId;
        if (isActive !== undefined) where.isActive = isActive === 'true';
        const list = await prisma.maintenanceSchedule.findMany({
            where,
            include: { Vehicle: true },
            orderBy: { nextDue: 'asc' }
        });
        res.json({
            success: true,
            data: list.map(s => ({
                id: s.id,
                vehicleId: s.vehicleId,
                vehicleName: s.Vehicle.name,
                type: s.type,
                interval: s.interval,
                intervalValue: s.intervalValue,
                lastPerformed: s.lastPerformed?.toISOString() ?? null,
                nextDue: s.nextDue.toISOString(),
                isActive: s.isActive,
                description: s.description ?? '',
                department: s.department ?? ''
            }))
        });
    } catch (e) {
        logger.error('[Maintenance] GET /schedules', e);
        res.status(500).json({ success: false, error: e instanceof Error ? e.message : 'Error interno' });
    }
});

/** POST /api/maintenance/schedules */
router.post('/schedules', async (req: Request, res: Response) => {
    try {
        const orgId = req.orgId;
        if (!orgId) {
            return res.status(400).json({ success: false, error: 'Organization ID requerido' });
        }
        const { vehicleId, type, interval, intervalValue, nextDue, isActive, description, department } = req.body;
        if (!vehicleId || !interval || !nextDue) {
            return res.status(400).json({ success: false, error: 'vehicleId, interval y nextDue requeridos' });
        }
        const vehicle = await prisma.vehicle.findFirst({
            where: { id: vehicleId, organizationId: orgId }
        });
        if (!vehicle) {
            return res.status(404).json({ success: false, error: 'Vehículo no encontrado' });
        }
        const schedule = await prisma.maintenanceSchedule.create({
            data: {
                vehicleId,
                type: type || 'preventive',
                interval,
                intervalValue: intervalValue ?? 1,
                nextDue: new Date(nextDue),
                isActive: isActive !== false,
                description: description ?? null,
                department: department ?? null,
                updatedAt: new Date()
            },
            include: { Vehicle: true }
        });
        res.status(201).json({
            success: true,
            data: {
                id: schedule.id,
                vehicleId: schedule.vehicleId,
                vehicleName: schedule.Vehicle.name,
                type: schedule.type,
                interval: schedule.interval,
                intervalValue: schedule.intervalValue,
                lastPerformed: schedule.lastPerformed?.toISOString() ?? null,
                nextDue: schedule.nextDue.toISOString(),
                isActive: schedule.isActive,
                description: schedule.description ?? '',
                department: schedule.department ?? ''
            }
        });
    } catch (e) {
        logger.error('[Maintenance] POST /schedules', e);
        res.status(500).json({ success: false, error: e instanceof Error ? e.message : 'Error interno' });
    }
});

/** GET /api/maintenance/schedules/:id */
router.get('/schedules/:id', async (req: Request, res: Response) => {
    try {
        const orgId = req.orgId;
        const id = req.params.id;
        const schedule = await prisma.maintenanceSchedule.findFirst({
            where: { id, Vehicle: { organizationId: orgId } },
            include: { Vehicle: true }
        });
        if (!schedule) {
            return res.status(404).json({ success: false, error: 'Programación no encontrada' });
        }
        res.json({
            success: true,
            data: {
                id: schedule.id,
                vehicleId: schedule.vehicleId,
                vehicleName: schedule.Vehicle.name,
                type: schedule.type,
                interval: schedule.interval,
                intervalValue: schedule.intervalValue,
                lastPerformed: schedule.lastPerformed?.toISOString() ?? null,
                nextDue: schedule.nextDue.toISOString(),
                isActive: schedule.isActive,
                description: schedule.description ?? '',
                department: schedule.department ?? ''
            }
        });
    } catch (e) {
        logger.error('[Maintenance] GET /schedules/:id', e);
        res.status(500).json({ success: false, error: e instanceof Error ? e.message : 'Error interno' });
    }
});

/** PUT /api/maintenance/schedules/:id */
router.put('/schedules/:id', async (req: Request, res: Response) => {
    try {
        const orgId = req.orgId;
        const id = req.params.id;
        const existing = await prisma.maintenanceSchedule.findFirst({
            where: { id, Vehicle: { organizationId: orgId } }
        });
        if (!existing) {
            return res.status(404).json({ success: false, error: 'Programación no encontrada' });
        }
        const { type, interval, intervalValue, lastPerformed, nextDue, isActive, description, department } = req.body;
        const data: Prisma.MaintenanceScheduleUpdateInput = { updatedAt: new Date() };
        if (type != null) data.type = type;
        if (interval != null) data.interval = interval;
        if (intervalValue != null) data.intervalValue = intervalValue;
        if (lastPerformed !== undefined) data.lastPerformed = lastPerformed ? new Date(lastPerformed) : null;
        if (nextDue != null) data.nextDue = new Date(nextDue);
        if (isActive !== undefined) data.isActive = isActive;
        if (description !== undefined) data.description = description;
        if (department !== undefined) data.department = department;
        const schedule = await prisma.maintenanceSchedule.update({
            where: { id },
            data,
            include: { Vehicle: true }
        });
        res.json({
            success: true,
            data: {
                id: schedule.id,
                vehicleId: schedule.vehicleId,
                vehicleName: schedule.Vehicle.name,
                type: schedule.type,
                interval: schedule.interval,
                intervalValue: schedule.intervalValue,
                lastPerformed: schedule.lastPerformed?.toISOString() ?? null,
                nextDue: schedule.nextDue.toISOString(),
                isActive: schedule.isActive,
                description: schedule.description ?? '',
                department: schedule.department ?? ''
            }
        });
    } catch (e) {
        logger.error('[Maintenance] PUT /schedules/:id', e);
        res.status(500).json({ success: false, error: e instanceof Error ? e.message : 'Error interno' });
    }
});

/** DELETE /api/maintenance/schedules/:id */
router.delete('/schedules/:id', async (req: Request, res: Response) => {
    try {
        const orgId = req.orgId;
        const id = req.params.id;
        const existing = await prisma.maintenanceSchedule.findFirst({
            where: { id, Vehicle: { organizationId: orgId } }
        });
        if (!existing) {
            return res.status(404).json({ success: false, error: 'Programación no encontrada' });
        }
        await prisma.maintenanceSchedule.delete({ where: { id } });
        res.status(204).send();
    } catch (e) {
        logger.error('[Maintenance] DELETE /schedules/:id', e);
        res.status(500).json({ success: false, error: e instanceof Error ? e.message : 'Error interno' });
    }
});

export default router;
