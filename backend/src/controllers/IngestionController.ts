/**
 * Ingestion Controller - Controlador para Estado de Ingesta
 *
 * Proporciona endpoints para consultar el estado de la ingesta automática:
 * - Resumen general de ingesta
 * - Estado detallado por vehículo y día
 * - Historial de archivos procesados
 */

import { Request, Response } from 'express';
import { prisma } from '../lib/prisma';
import { logger } from '../utils/logger';

interface IngestionStatus {
    vehicleId: string;
    vehicleName: string;
    date: string; // YYYY-MM-DD
    expectedFiles: string[]; // ['CAN', 'GPS', 'ESTABILIDAD', 'ROTATIVO']
    uploadedFiles: string[];
    missingFiles: string[];
    hasCompleteSession: boolean;
    sessionId?: string;
    processingStatus: 'PENDING' | 'PROCESSING' | 'COMPLETED' | 'FAILED';
    lastUpdate: string;
    alerts?: {
        id: string;
        severity: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
        message: string;
    }[];
}

interface IngestionSummary {
    totalVehicles: number;
    vehiclesWithCompleteData: number;
    vehiclesWithMissingFiles: number;
    vehiclesWithErrors: number;
    totalSessionsCreated: number;
    pendingFiles: number;
    dateRange: {
        from: string;
        to: string;
    };
}

export class IngestionController {
    /**
     * GET /api/ingestion/summary
     * Obtiene resumen general del estado de ingesta
     */
    static async getSummary(req: Request, res: Response): Promise<void> {
        try {
            logger.debug('IngestionController.getSummary - req.orgId:', req.orgId);
            logger.debug('IngestionController.getSummary - req.user:', req.user);

            const organizationId = req.orgId!;
            if (!organizationId) {
                logger.error('IngestionController.getSummary - No organizationId found');
                res.status(401).json({ error: 'Organización no encontrada' });
                return;
            }

            const { vehicleIds, from, to } = req.query;

            // Parsear fechas
            const startDate = from ? new Date(from as string) : new Date(Date.now() - 30 * 24 * 60 * 60 * 1000); // 30 días atrás
            const endDate = to ? new Date(to as string) : new Date();

            // Asegurar que las fechas estén en formato YYYY-MM-DD
            const startDateStr = startDate.toISOString().split('T')[0];
            const endDateStr = endDate.toISOString().split('T')[0];

            // Filtrar vehículos
            let vehicleFilter: Record<string, unknown> = { organizationId };
            if (vehicleIds) {
                const ids = Array.isArray(vehicleIds) ? vehicleIds : [vehicleIds];
                vehicleFilter.id = { in: ids as string[] };
            }

            // Obtener vehículos activos
            const vehicles = await prisma.vehicle.findMany({
                where: {
                    ...vehicleFilter,
                    active: true
                },
                select: {
                    id: true,
                    name: true
                }
            });

            // Obtener sesiones creadas en el período
            const sessions = await prisma.session.findMany({
                where: {
                    organizationId,
                    vehicleId: vehicleIds ? { in: Array.isArray(vehicleIds) ? vehicleIds as string[] : [vehicleIds as string] } : undefined,
                    createdAt: {
                        gte: startDate,
                        lte: endDate
                    }
                },
                select: {
                    id: true,
                    vehicleId: true,
                    createdAt: true
                }
            });

            // Obtener archivos subidos en el período
            const uploadedFiles = await prisma.archivoSubido.findMany({
                where: {
                    vehiculoId: vehicleIds ? { in: Array.isArray(vehicleIds) ? vehicleIds as string[] : [vehicleIds as string] } : undefined,
                    fechaSubida: {
                        gte: startDate,
                        lte: endDate
                    }
                },
                select: {
                    vehiculoId: true,
                    tipo: true,
                    fechaSubida: true
                }
            });

            // Obtener jobs pendientes de ingesta
            const pendingJobs = await prisma.ingestionJob.findMany({
                where: {
                    organizationId,
                    status: 'PENDING',
                    vehicleId: vehicleIds ? { in: Array.isArray(vehicleIds) ? vehicleIds as string[] : [vehicleIds as string] } : undefined
                },
                select: {
                    id: true
                }
            });

            // Calcular métricas
            const totalVehicles = vehicles.length;
            const totalSessionsCreated = sessions.length;
            const pendingFiles = pendingJobs.length;

            // Agrupar archivos por vehículo y día
            const filesByVehicleDate = new Map<string, Set<string>>();
            uploadedFiles.forEach(file => {
                const date = (file as { fechaSubida: Date; vehiculoId: string; tipo: string }).fechaSubida.toISOString().split('T')[0];
                const key = `${(file as { vehiculoId: string }).vehiculoId}_${date}`;
                if (!filesByVehicleDate.has(key)) {
                    filesByVehicleDate.set(key, new Set());
                }
                filesByVehicleDate.get(key)!.add((file as { tipo: string }).tipo);
            });

            // Calcular vehículos con datos completos vs incompletos
            let vehiclesWithCompleteData = 0;
            let vehiclesWithMissingFiles = 0;
            let vehiclesWithErrors = 0;

            // Para cada vehículo, verificar si tiene datos completos en al menos un día del período
            vehicles.forEach(vehicle => {
                let hasCompleteData = false;
                let hasMissingFiles = false;

                // Verificar cada día del período
                const currentDate = new Date(startDate);
                while (currentDate <= endDate) {
                    const dateStr = currentDate.toISOString().split('T')[0];
                    const key = `${vehicle.id}_${dateStr}`;
                    const uploadedTypes = filesByVehicleDate.get(key) || new Set();

                    const hasRequired = uploadedTypes.has('CAN') && uploadedTypes.has('GPS') && uploadedTypes.has('ESTABILIDAD');
                    const hasSession = sessions.some(s => s.vehicleId === vehicle.id && s.createdAt.toISOString().split('T')[0] === dateStr);

                    if (hasRequired && hasSession) {
                        hasCompleteData = true;
                    } else if (uploadedTypes.size > 0 && (!hasRequired || !hasSession)) {
                        hasMissingFiles = true;
                    }

                    currentDate.setDate(currentDate.getDate() + 1);
                }

                if (hasCompleteData) {
                    vehiclesWithCompleteData++;
                }
                if (hasMissingFiles) {
                    vehiclesWithMissingFiles++;
                }
            });

            const summary: IngestionSummary = {
                totalVehicles,
                vehiclesWithCompleteData,
                vehiclesWithMissingFiles,
                vehiclesWithErrors,
                totalSessionsCreated,
                pendingFiles,
                dateRange: {
                    from: startDateStr,
                    to: endDateStr
                }
            };

            logger.info('Resumen de ingesta generado', summary);

            res.json(summary);

        } catch (error: unknown) {
            const msg = error instanceof Error ? error.message : String(error);
            logger.error('Error obteniendo resumen de ingesta', error);
            res.status(500).json({
                error: 'Error interno del servidor',
                message: msg
            });
        }
    }

    /**
     * GET /api/ingestion/status
     * Obtiene estado detallado de ingesta por vehículo y día
     */
    static async getStatus(req: Request, res: Response): Promise<void> {
        try {
            logger.debug('IngestionController.getStatus - req.orgId:', req.orgId);
            logger.debug('IngestionController.getStatus - req.user:', req.user);

            const organizationId = req.orgId!;
            if (!organizationId) {
                logger.error('IngestionController.getStatus - No organizationId found');
                res.status(401).json({ error: 'Organización no encontrada' });
                return;
            }

            const { vehicleIds, from, to } = req.query;

            // Parsear fechas
            const startDate = from ? new Date(from as string) : new Date(Date.now() - 7 * 24 * 60 * 60 * 1000); // 7 días atrás
            const endDate = to ? new Date(to as string) : new Date();

            // Filtrar vehículos
            let vehicleFilter: Record<string, unknown> = { organizationId };
            if (vehicleIds) {
                const ids = Array.isArray(vehicleIds) ? vehicleIds : [vehicleIds];
                vehicleFilter.id = { in: ids as string[] };
            }

            // Obtener vehículos
            const vehicles = await prisma.vehicle.findMany({
                where: {
                    ...vehicleFilter,
                    active: true
                },
                select: {
                    id: true,
                    name: true
                }
            });

            const resolvedVehicleIds = vehicles.map(v => v.id);

            // BATCH QUERIES: fetch ALL data upfront instead of per-vehicle-per-day (fixes N+1)
            const [allUploadedFiles, allIngestionJobs, allSessions, allAlerts] = await Promise.all([
                prisma.archivoSubido.findMany({
                    where: {
                        vehiculoId: { in: resolvedVehicleIds },
                        tipo: { in: ['ROTATIVO', 'GPS', 'ESTABILIDAD'] }
                    },
                    select: { vehiculoId: true, tipo: true, nombre: true, fechaSubida: true }
                }),
                prisma.ingestionJob.findMany({
                    where: {
                        organizationId,
                        vehicleId: { in: resolvedVehicleIds },
                        fileType: { in: ['ROTATIVO', 'GPS', 'ESTABILIDAD'] },
                        status: { in: ['PENDING', 'PROCESSING', 'COMPLETED'] }
                    },
                    select: { vehicleId: true, fileType: true, fileName: true, detectedAt: true, status: true }
                }),
                prisma.session.findMany({
                    where: {
                        vehicleId: { in: resolvedVehicleIds },
                        createdAt: { gte: startDate, lte: endDate }
                    },
                    select: { id: true, vehicleId: true, createdAt: true }
                }),
                prisma.missingFileAlert.findMany({
                    where: {
                        vehicleId: { in: resolvedVehicleIds },
                        date: { gte: startDate, lte: endDate },
                        status: 'PENDING'
                    },
                    select: { id: true, vehicleId: true, date: true, severity: true, missingFiles: true }
                })
            ]);

            const statusData: IngestionStatus[] = [];

            for (const vehicle of vehicles) {
                const currentDate = new Date(startDate);
                while (currentDate <= endDate) {
                    const dateStr = currentDate.toISOString().split('T')[0];
                    const dateToken = dateStr.replace(/-/g, '');

                    // Filter from pre-fetched data instead of querying per vehicle per day
                    const uploadedFiles = allUploadedFiles.filter(f =>
                        f.vehiculoId === vehicle.id && f.nombre?.includes(dateToken)
                    );
                    const ingestionJobs = allIngestionJobs.filter(j =>
                        j.vehicleId === vehicle.id && j.fileName?.includes(dateToken)
                    );
                    const session = allSessions.find(s => {
                        const sDate = s.createdAt.toISOString().split('T')[0];
                        return s.vehicleId === vehicle.id && sDate === dateStr;
                    });
                    const alerts = allAlerts.filter(a => {
                        const aDate = a.date.toISOString().split('T')[0];
                        return a.vehicleId === vehicle.id && aDate === dateStr;
                    });

                    const uploadedTypes = [...new Set([
                        ...uploadedFiles.map(f => f.tipo),
                        ...ingestionJobs.map(j => j.fileType)
                    ])];
                    const expectedFiles = ['ROTATIVO', 'GPS', 'ESTABILIDAD'];
                    const missingFiles = expectedFiles.filter(type => !uploadedTypes.includes(type));

                    let processingStatus: IngestionStatus['processingStatus'] = 'PENDING';
                    const hasAnyFiles = uploadedTypes.length > 0;
                    const hasPendingOrProcessing = ingestionJobs.some(j =>
                        j.status === 'PENDING' || j.status === 'PROCESSING'
                    );

                    if (session) {
                        processingStatus = 'COMPLETED';
                    } else if (hasAnyFiles && missingFiles.length === 0 && hasPendingOrProcessing) {
                        processingStatus = 'PROCESSING';
                    } else if (hasAnyFiles && missingFiles.length === 0) {
                        processingStatus = 'PROCESSING';
                    } else if (hasAnyFiles && missingFiles.length > 0) {
                        processingStatus = 'FAILED';
                    }

                    const lastFileUpdate = uploadedFiles.length > 0
                        ? new Date(Math.max(...uploadedFiles.map(f => f.fechaSubida.getTime())))
                        : null;
                    const lastJobUpdate = ingestionJobs.length > 0
                        ? new Date(Math.max(...ingestionJobs.map(j => j.detectedAt.getTime())))
                        : null;
                    const lastSessionUpdate = session ? session.createdAt : null;
                    const lastUpdateCandidates = [lastFileUpdate, lastJobUpdate, lastSessionUpdate].filter(Boolean) as Date[];
                    const lastUpdate = lastUpdateCandidates.length > 0
                        ? new Date(Math.max(...lastUpdateCandidates.map(d => d.getTime())))
                        : new Date();

                    const status: IngestionStatus = {
                        vehicleId: vehicle.id,
                        vehicleName: vehicle.name,
                        date: dateStr,
                        expectedFiles,
                        uploadedFiles: uploadedTypes,
                        missingFiles,
                        hasCompleteSession: !!session,
                        sessionId: session?.id,
                        processingStatus,
                        lastUpdate: lastUpdate.toISOString(),
                        alerts: alerts.map(alert => ({
                            id: alert.id,
                            severity: alert.severity as IngestionStatus['alerts'][number]['severity'],
                            message: `Faltan archivos obligatorios: ${alert.missingFiles.join(', ')}`
                        }))
                    };

                    statusData.push(status);
                    currentDate.setDate(currentDate.getDate() + 1);
                }
            }

            // Ordenar por fecha descendente, luego por vehículo
            statusData.sort((a, b) => {
                const dateCompare = b.date.localeCompare(a.date);
                if (dateCompare !== 0) return dateCompare;
                return a.vehicleName.localeCompare(b.vehicleName);
            });

            logger.info(`Estado de ingesta generado para ${vehicles.length} vehículos, ${statusData.length} registros`);

            res.json(statusData);

        } catch (error: unknown) {
            const msg = error instanceof Error ? error.message : String(error);
            logger.error('Error obteniendo estado de ingesta', error);
            res.status(500).json({
                error: 'Error interno del servidor',
                message: msg
            });
        }
    }
}