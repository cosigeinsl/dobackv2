/**
 * Mission Control Service — Single source of truth for admin governance.
 * Aggregates system health, pipeline state, data quality, fleet metrics,
 * and incident intelligence into one endpoint.
 */

import { prisma } from '../lib/prisma';
import { createLogger } from '../utils/logger';
import { redisService } from './redisService';
import { getMaintenanceMode } from './maintenanceModeService';

const logger = createLogger('MissionControl');

export interface MissionControlStatus {
    timestamp: string;
    system: SystemHealth;
    pipeline: PipelineStatus;
    dataQuality: DataQuality;
    fleet: FleetSummary;
    speedAnalysis: SpeedAnalysisStatus;
    incidents: IncidentIntelligence;
    docsOfNow: DocsOfNow;
}

interface SystemHealth {
    status: 'healthy' | 'degraded' | 'unhealthy';
    database: { status: string; sizeBytes: number; sizePretty: string; tables: number; latencyMs: number };
    redis: { status: string; latencyMs: number };
    uptime: number;
    maintenanceMode: boolean;
    version: string;
}

interface PipelineStatus {
    jobs: { pending: number; processing: number; completed: number; failed: number; total: number };
    successRate: number;
    avgProcessingMs: number;
    throughputPerHour: number;
    lastProcessedAt: string | null;
    phases: Array<{ phase: string; avgMs: number; count: number }>;
    stuckJobs: number;
}

interface DataQuality {
    gps: { total: number; withFix: number; fixPercent: number; altitudeGlitches: number };
    measurements: { stability: number; gps: number; rotativo: number };
    osmCoverage: { totalRoads: number; withMaxspeed: number; coveragePercent: number };
    emptyTables: string[];
}

interface FleetSummary {
    organizations: number;
    vehicles: number;
    sessions: { total: number; active: number; error: number };
    dateRange: { from: string | null; to: string | null };
    events: { grave: number; moderada: number; leve: number; total: number };
    geofenceEvents: number;
}

interface SpeedAnalysisStatus {
    total: number;
    byZone: Array<{ zone: string; confirmed: number; notConfirmed: number; rejected: number; total: number }>;
    resolutionRate: number;
    noEvidenceCount: number;
    noEvidencePercent: number;
}

interface IncidentIntelligence {
    gpsEmpty: { vehiclesAffected: number; filesAffected: number; description: string };
    pipelineWarnings: number;
    sessionsWithoutGps: number;
    stuckFileStates: number;
    recentErrors: Array<{ message: string; timestamp: string; context?: string }>;
}

interface DocsOfNow {
    decisions: Array<{ date: string; decision: string; status: string; evidence?: string }>;
    knownIssues: Array<{ severity: string; issue: string; evidence: string }>;
    pendingWork: Array<{ item: string; priority: string }>;
}

export class MissionControlService {

    static async getFullStatus(): Promise<MissionControlStatus> {
        const start = Date.now();

        const [system, pipeline, dataQuality, fleet, speedAnalysis, incidents] = await Promise.all([
            this.getSystemHealth(),
            this.getPipelineStatus(),
            this.getDataQuality(),
            this.getFleetSummary(),
            this.getSpeedAnalysis(),
            this.getIncidents(),
        ]);

        logger.info(`Mission Control status aggregated in ${Date.now() - start}ms`);

        return {
            timestamp: new Date().toISOString(),
            system,
            pipeline,
            dataQuality,
            fleet,
            speedAnalysis,
            incidents,
            docsOfNow: this.getDocsOfNow(),
        };
    }

    private static async getSystemHealth(): Promise<SystemHealth> {
        const dbStart = Date.now();
        let dbStatus = 'ok';
        let dbSize = { size_bytes: 0, size_pretty: '0 MB' };
        let tableCount = 0;

        try {
            const sizeResult = await prisma.$queryRaw<[{ size_bytes: bigint; size_pretty: string }]>`
                SELECT pg_database_size(current_database()) as size_bytes,
                       pg_size_pretty(pg_database_size(current_database())) as size_pretty`;
            dbSize = { size_bytes: Number(sizeResult[0].size_bytes), size_pretty: sizeResult[0].size_pretty };

            const tables = await prisma.$queryRaw<[{ count: bigint }]>`
                SELECT COUNT(*) as count FROM pg_tables WHERE schemaname = 'public'`;
            tableCount = Number(tables[0].count);
        } catch {
            dbStatus = 'error';
        }
        const dbLatency = Date.now() - dbStart;

        let redisStatus = 'ok';
        const redisStart = Date.now();
        try {
            await redisService.ping();
        } catch {
            redisStatus = 'error';
        }
        const redisLatency = Date.now() - redisStart;

        const overallStatus = dbStatus === 'ok' && redisStatus === 'ok' ? 'healthy'
            : dbStatus === 'error' ? 'unhealthy' : 'degraded';

        return {
            status: overallStatus,
            database: { status: dbStatus, sizeBytes: dbSize.size_bytes, sizePretty: dbSize.size_pretty, tables: tableCount, latencyMs: dbLatency },
            redis: { status: redisStatus, latencyMs: redisLatency },
            uptime: process.uptime(),
            maintenanceMode: getMaintenanceMode(),
            version: '3.0.0',
        };
    }

    private static async getPipelineStatus(): Promise<PipelineStatus> {
        const jobCounts = await prisma.$queryRaw<Array<{ status: string; count: bigint }>>`
            SELECT status, COUNT(*) as count FROM "IngestionJob" GROUP BY status`;

        const jobs = { pending: 0, processing: 0, completed: 0, failed: 0, total: 0 };
        for (const row of jobCounts) {
            const count = Number(row.count);
            jobs.total += count;
            if (row.status === 'PENDING') jobs.pending = count;
            else if (row.status === 'PROCESSING') jobs.processing = count;
            else if (row.status === 'COMPLETED') jobs.completed = count;
            else if (row.status === 'FAILED') jobs.failed = count;
        }

        const successRate = jobs.total > 0 ? Math.round((jobs.completed / jobs.total) * 1000) / 10 : 0;

        const phases = await prisma.$queryRaw<Array<{ phase: string; avg_ms: number; cnt: bigint }>>`
            SELECT phase, ROUND(AVG("durationMs"))::int as avg_ms, COUNT(*) as cnt
            FROM "PipelineStep" WHERE status = 'COMPLETED'
            GROUP BY phase ORDER BY avg_ms DESC`;

        const avgMs = phases.reduce((sum, p) => sum + (p.avg_ms || 0), 0);

        const lastJob = await prisma.ingestionJob.findFirst({
            where: { status: 'COMPLETED' },
            orderBy: { updatedAt: 'desc' },
            select: { updatedAt: true }
        });

        // Throughput: completed jobs in last 24h
        const last24h = await prisma.$queryRaw<[{ count: bigint }]>`
            SELECT COUNT(*) as count FROM "IngestionJob"
            WHERE status = 'COMPLETED' AND "updatedAt" > NOW() - INTERVAL '24 hours'`;
        const throughput = Math.round(Number(last24h[0].count) / 24 * 10) / 10;

        return {
            jobs,
            successRate,
            avgProcessingMs: avgMs,
            throughputPerHour: throughput,
            lastProcessedAt: lastJob?.updatedAt?.toISOString() ?? null,
            phases: phases.map(p => ({ phase: p.phase, avgMs: p.avg_ms || 0, count: Number(p.cnt) })),
            stuckJobs: jobs.processing,
        };
    }

    private static async getDataQuality(): Promise<DataQuality> {
        const gpsStats = await prisma.$queryRaw<[{ total: bigint; with_fix: bigint; alt_glitch: bigint }]>`
            SELECT COUNT(*) as total,
                   COUNT(*) FILTER (WHERE fix IS NOT NULL) as with_fix,
                   COUNT(*) FILTER (WHERE altitude > 3600) as alt_glitch
            FROM "GpsMeasurement"`;

        const gpsTotal = Number(gpsStats[0].total);
        const gpsFix = Number(gpsStats[0].with_fix);

        const measurements = await prisma.$queryRaw<[{ stability: bigint; gps: bigint; rotativo: bigint }]>`
            SELECT
                (SELECT COUNT(*) FROM "StabilityMeasurement") as stability,
                (SELECT COUNT(*) FROM "GpsMeasurement") as gps,
                (SELECT COUNT(*) FROM "RotativoMeasurement") as rotativo`;

        const osmStats = await prisma.$queryRaw<[{ total: bigint; with_speed: bigint }]>`
            SELECT COUNT(*) as total, COUNT(maxspeed) as with_speed FROM road_speed_limits`;

        // Check for empty pipeline tables
        const emptyChecks = await prisma.$queryRaw<Array<{ name: string; cnt: bigint }>>`
            SELECT 'DailyProcessingReport' as name, COUNT(*) as cnt FROM "DailyProcessingReport"
            UNION ALL SELECT 'ProcessingLog', COUNT(*) FROM "ProcessingLog"
            UNION ALL SELECT 'DataQualityMetrics', COUNT(*) FROM "DataQualityMetrics"
            UNION ALL SELECT 'IngestionHistory', COUNT(*) FROM "IngestionHistory"`;

        const emptyTables = emptyChecks.filter(r => Number(r.cnt) === 0).map(r => r.name);

        return {
            gps: {
                total: gpsTotal,
                withFix: gpsFix,
                fixPercent: gpsTotal > 0 ? Math.round((gpsFix / gpsTotal) * 1000) / 10 : 0,
                altitudeGlitches: Number(gpsStats[0].alt_glitch),
            },
            measurements: {
                stability: Number(measurements[0].stability),
                gps: Number(measurements[0].gps),
                rotativo: Number(measurements[0].rotativo),
            },
            osmCoverage: {
                totalRoads: Number(osmStats[0].total),
                withMaxspeed: Number(osmStats[0].with_speed),
                coveragePercent: Number(osmStats[0].total) > 0
                    ? Math.round((Number(osmStats[0].with_speed) / Number(osmStats[0].total)) * 1000) / 10
                    : 0,
            },
            emptyTables,
        };
    }

    private static async getFleetSummary(): Promise<FleetSummary> {
        const [orgs, vehicles, sessionStats, dateRange, eventStats, geoEvents] = await Promise.all([
            prisma.organization.count(),
            prisma.vehicle.count(),
            prisma.$queryRaw<[{ total: bigint; active: bigint; error: bigint }]>`
                SELECT COUNT(*) as total,
                       COUNT(*) FILTER (WHERE status = 'ACTIVE') as active,
                       COUNT(*) FILTER (WHERE status = 'ERROR') as error
                FROM "Session"`,
            prisma.$queryRaw<[{ min_date: Date | null; max_date: Date | null }]>`
                SELECT MIN("startTime") as min_date, MAX("startTime") as max_date FROM "Session"`,
            prisma.$queryRaw<[{ grave: bigint; moderada: bigint; leve: bigint; total: bigint }]>`
                SELECT COUNT(*) FILTER (WHERE severity = 'GRAVE') as grave,
                       COUNT(*) FILTER (WHERE severity = 'MODERADA') as moderada,
                       COUNT(*) FILTER (WHERE severity = 'LEVE') as leve,
                       COUNT(*) as total
                FROM stability_events`,
            prisma.geofenceEvent.count(),
        ]);

        return {
            organizations: orgs,
            vehicles,
            sessions: {
                total: Number(sessionStats[0].total),
                active: Number(sessionStats[0].active),
                error: Number(sessionStats[0].error),
            },
            dateRange: {
                from: dateRange[0].min_date?.toISOString() ?? null,
                to: dateRange[0].max_date?.toISOString() ?? null,
            },
            events: {
                grave: Number(eventStats[0].grave),
                moderada: Number(eventStats[0].moderada),
                leve: Number(eventStats[0].leve),
                total: Number(eventStats[0].total),
            },
            geofenceEvents: geoEvents,
        };
    }

    private static async getSpeedAnalysis(): Promise<SpeedAnalysisStatus> {
        const violations = await prisma.$queryRaw<Array<{
            zone: string; confirmation_status: string; count: bigint
        }>>`
            SELECT
                CASE
                    WHEN lat BETWEEN 40.3 AND 40.85 AND lon BETWEEN -4.15 AND -3.25 THEN 'MADRID'
                    WHEN lat BETWEEN 37.7 AND 38.1 AND lon BETWEEN -5.0 AND -4.5 THEN 'CORDOBA'
                    ELSE 'OTHER'
                END as zone,
                "confirmationStatus" as confirmation_status,
                COUNT(*) as count
            FROM speed_violations
            GROUP BY zone, "confirmationStatus"`;

        const byZone = new Map<string, { confirmed: number; notConfirmed: number; rejected: number; total: number }>();
        let totalViolations = 0;
        let noEvidence = 0;

        for (const row of violations) {
            const count = Number(row.count);
            totalViolations += count;
            const zone = byZone.get(row.zone) ?? { confirmed: 0, notConfirmed: 0, rejected: 0, total: 0 };
            zone.total += count;
            if (row.confirmation_status === 'CONFIRMED') zone.confirmed += count;
            else if (row.confirmation_status === 'NOT_CONFIRMED') zone.notConfirmed += count;
            else {
                zone.rejected += count;
                noEvidence += count;
            }
            byZone.set(row.zone, zone);
        }

        const resolved = totalViolations - noEvidence;

        return {
            total: totalViolations,
            byZone: Array.from(byZone.entries()).map(([zone, data]) => ({ zone, ...data })),
            resolutionRate: totalViolations > 0 ? Math.round((resolved / totalViolations) * 1000) / 10 : 0,
            noEvidenceCount: noEvidence,
            noEvidencePercent: totalViolations > 0 ? Math.round((noEvidence / totalViolations) * 1000) / 10 : 0,
        };
    }

    private static async getIncidents(): Promise<IncidentIntelligence> {
        // Sessions without GPS data
        const noGps = await prisma.$queryRaw<[{ count: bigint }]>`
            SELECT COUNT(*) as count FROM "Session" s
            WHERE NOT EXISTS (SELECT 1 FROM "GpsMeasurement" g WHERE g."sessionId" = s.id)
            AND s.status = 'ACTIVE'`;

        // Stuck FileState
        const stuckFiles = await prisma.$queryRaw<[{ count: bigint }]>`
            SELECT COUNT(*) as count FROM "FileState" WHERE "processingStatus" = 'PROCESSING'`;

        // Recent pipeline warnings (sessions with events but unusual patterns)
        const recentErrors = await prisma.$queryRaw<Array<{ message: string; ts: Date }>>`
            SELECT SUBSTRING(logs FROM 1 FOR 200) as message, started_at as ts
            FROM _prisma_migrations
            WHERE finished_at IS NULL AND rolled_back_at IS NULL
            ORDER BY started_at DESC LIMIT 5`;

        return {
            gpsEmpty: {
                vehiclesAffected: 0, // Would need file system scan
                filesAffected: 0,
                description: 'GPS files with timestamps but no coordinates detected in DOBACK028 (11 files), DOBACK023 (9 files), DOBACK024 (7 files), DOBACK027 (7 files). Firmware issue: GPS receiver fails to acquire fix.',
            },
            pipelineWarnings: 0,
            sessionsWithoutGps: Number(noGps[0].count),
            stuckFileStates: Number(stuckFiles[0].count),
            recentErrors: recentErrors.map(e => ({
                message: e.message,
                timestamp: e.ts?.toISOString() ?? '',
            })),
        };
    }

    private static getDocsOfNow(): DocsOfNow {
        return {
            decisions: [
                { date: '2026-04-11', decision: 'Speed limit resolution uses 4-layer chain: Valhalla → OSM spatial → road_class_default → NO_EVIDENCE', status: 'ACTIVE', evidence: 'backend/src/services/CanonicalLimitResolver.ts' },
                { date: '2026-04-11', decision: 'GPS fix field propagated in all 4 insert points of ProcessorDataPersistence', status: 'ACTIVE', evidence: 'backend/src/services/upload/ProcessorDataPersistence.ts (lines 483, 514, 632, 832)' },
                { date: '2026-04-11', decision: 'Altitude validation >3600m filters GPS glitches at parse time', status: 'ACTIVE', evidence: 'backend/src/services/parsers/RobustGPSParser.ts, backend/src/config/geoBounds.ts' },
                { date: '2026-04-11', decision: 'Session processing timeout 5min prevents pipeline freezes', status: 'ACTIVE', evidence: 'backend/src/services/upload/UploadPostProcessor.ts (Promise.race)' },
                { date: '2026-04-10', decision: 'OSM Madrid + Córdoba imported (185K roads) for spatial speed limit resolution', status: 'ACTIVE', evidence: 'scripts/import-osm-speed-limits.ts, table: road_speed_limits' },
                { date: '2026-04-10', decision: 'Prisma db push over migrate dev for schema changes', status: 'ACTIVE', evidence: 'CLAUDE.md conventions' },
            ],
            knownIssues: [
                { severity: 'HIGH', issue: 'Valhalla container crashes (boost::ptree_bad_path)', evidence: 'docker logs dobacksoft-valhalla-dev — missing service_limits.allow_hard_exclusions.max_matrix_distance' },
                { severity: 'HIGH', issue: 'ObservabilityPage falls back to mock data from Jan 2024', evidence: 'frontend/src/components/observability/ObservabilityPage.tsx lines 129-302' },
                { severity: 'MEDIUM', issue: 'Training schema divergence: 6 onDelete mismatches Prisma↔DB', evidence: 'Memory: project_training_schema_divergence.md' },
                { severity: 'MEDIUM', issue: 'AuditLog 94% technical noise, 0% business actions', evidence: 'DB query: SELECT type, COUNT(*) FROM AuditLog GROUP BY type' },
                { severity: 'LOW', issue: '6 KPI implementations and 7 upload controllers duplicated', evidence: 'Backend audit: kpiCalculator.ts, KPICalculationService.ts, etc.' },
            ],
            pendingWork: [
                { item: 'Fix Valhalla container config for full map matching', priority: 'HIGH' },
                { item: 'Populate AuditLog with real business actions', priority: 'HIGH' },
                { item: 'Implement GPS degradation alerts per vehicle', priority: 'MEDIUM' },
                { item: 'Create operational runbook and deploy guide', priority: 'MEDIUM' },
                { item: 'Consolidate KPI implementations to single source', priority: 'LOW' },
            ],
        };
    }
}
