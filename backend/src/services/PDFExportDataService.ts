import { Prisma } from '@prisma/client';
import { prisma } from '../lib/prisma';

export class PDFExportDataService {
    async getSpeedViolationsForPDF(params: {
        organizationId: string;
        vehicleIds?: string[];
        from?: Date;
        to?: Date;
        limit: number;
    }) {
        return prisma.$queryRaw<Array<{
            id: string;
            sessionId: string;
            vehicleId: string;
            timestamp: Date;
            speed: number;
            speedLimit: number;
            violationType: string;
            rotativoOn: boolean;
            lat: number;
            lon: number;
        }>>`
            SELECT id, "sessionId", "vehicleId", timestamp, speed, "speedLimit",
                   "violationType", "rotativoOn", lat, lon
            FROM speed_violations
            WHERE "organizationId" = ${params.organizationId}
                AND "confirmationStatus" = 'CONFIRMED'
                AND "speedLimit" > 0
                AND "roadType" IS DISTINCT FROM 'unknown'
                AND "violationType" IN ('grave', 'moderada', 'leve')
                ${params.vehicleIds && params.vehicleIds.length > 0
                ? Prisma.sql`AND "vehicleId" = ANY(${params.vehicleIds}::text[])`
                : Prisma.empty}
                ${params.from ? Prisma.sql`AND timestamp >= ${params.from}` : Prisma.empty}
                ${params.to ? Prisma.sql`AND timestamp <= ${params.to}` : Prisma.empty}
            ORDER BY timestamp DESC
            LIMIT ${params.limit}
        `;
    }

    async getSessionIdsForOrg(params: {
        organizationId: string;
        vehicleIds?: string[];
        from?: Date;
        to?: Date;
    }) {
        const sessions = await prisma.session.findMany({
            where: {
                organizationId: params.organizationId,
                type: { not: 'TRAINING' },
                ...(params.vehicleIds && params.vehicleIds.length > 0 ? { vehicleId: { in: params.vehicleIds } } : {}),
                ...((params.from || params.to) ? {
                    startTime: {
                        ...(params.from ? { gte: params.from } : {}),
                        ...(params.to ? { lte: params.to } : {})
                    }
                } : {})
            },
            select: { id: true }
        });
        return sessions.map(s => s.id);
    }

    async getStabilityEventsForPDF(params: {
        sessionIds: string[];
        severity?: string[];
        limit: number;
    }) {
        return prisma.$queryRaw<Array<{
            id: string;
            session_id: string;
            timestamp: Date;
            type: string;
            si: number;
            severity: string;
            lat: number;
            lng: number;
        }>>`
            SELECT id, session_id, timestamp, type, si, severity, lat, lng
            FROM stability_events
            WHERE session_id = ANY(${params.sessionIds}::text[])
                ${params.severity && params.severity.length > 0
                ? Prisma.sql`AND severity = ANY(${params.severity}::text[])`
                : Prisma.empty}
            ORDER BY timestamp DESC
            LIMIT ${params.limit}
        `;
    }
}

export const pdfExportDataService = new PDFExportDataService();
