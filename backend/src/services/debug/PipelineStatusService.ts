/**
 * Pipeline Status Service
 *
 * Aggregates Prisma DB queries for the /api/debug/pipeline-status endpoint.
 * No business logic — pure data aggregation.
 *
 * @version 1.0
 */

import { prisma } from '../../lib/prisma';
import { logger } from '../../utils/logger';

export interface PipelineStatusResult {
    sessions: {
        total: number;
        byStatus: Array<{ status: string; _count: number }>;
        recent: Array<{
            id: string;
            vehicle: string;
            sessionNumber: number | null;
            startTime: Date | null;
            endTime: Date | null;
            status: string;
            measurements: {
                gps: number;
                stability: number;
                rotativo: number;
                events: number;
            };
        }>;
    };
    ingestion: {
        pending: number;
        processing: number;
        completed: number;
        failed: number;
    } | null;
}

class PipelineStatusService {
    async getStatus(orgId: string): Promise<PipelineStatusResult> {
        const [totalSessions, recentSessions, sessionsByStatus] = await Promise.all([
            prisma.session.count({
                where: { organizationId: orgId }
            }),
            prisma.session.findMany({
                where: { organizationId: orgId },
                orderBy: { createdAt: 'desc' },
                take: 10,
                include: {
                    Vehicle: { select: { identifier: true, name: true } },
                    _count: {
                        select: {
                            GpsMeasurement: true,
                            StabilityMeasurement: true,
                            RotativoMeasurement: true,
                            stability_events: true
                        }
                    }
                }
            }),
            prisma.session.groupBy({
                by: ['status'],
                where: { organizationId: orgId },
                _count: true
            })
        ]);

        let ingestionStats: PipelineStatusResult['ingestion'] = null;
        try {
            const [pending, processing, completed, failed] = await Promise.all([
                prisma.ingestionJob.count({ where: { organizationId: orgId, status: 'PENDING' } }),
                prisma.ingestionJob.count({ where: { organizationId: orgId, status: 'PROCESSING' } }),
                prisma.ingestionJob.count({ where: { organizationId: orgId, status: 'COMPLETED' } }),
                prisma.ingestionJob.count({ where: { organizationId: orgId, status: 'FAILED' } })
            ]);
            ingestionStats = { pending, processing, completed, failed };
        } catch {
            // Table does not exist yet — silently ignore
        }

        return {
            sessions: {
                total: totalSessions,
                byStatus: sessionsByStatus as Array<{ status: string; _count: number }>,
                recent: recentSessions.map(s => ({
                    id: s.id,
                    vehicle: s.Vehicle?.identifier || s.Vehicle?.name || 'Desconocido',
                    sessionNumber: s.sessionNumber,
                    startTime: s.startTime,
                    endTime: s.endTime,
                    status: s.status,
                    measurements: {
                        gps: s._count?.GpsMeasurement || 0,
                        stability: s._count?.StabilityMeasurement || 0,
                        rotativo: s._count?.RotativoMeasurement || 0,
                        events: s._count?.stability_events || 0
                    }
                }))
            },
            ingestion: ingestionStats
        };
    }
}

export const pipelineStatusService = new PipelineStatusService();
