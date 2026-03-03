/**
 * Borra TODOS los datos de sesiones de TODAS las organizaciones.
 * BBDD limpia para restores sin conflictos.
 * Mantiene: organizaciones, usuarios, vehículos, geocercas.
 *
 * Plan completo: docs/PLAN-LIMPIEZA-SESIONES-COMPLETA.md
 * Uso: npm run clean-all-sessions-global
 */

import { prisma } from '../lib/prisma';
import { logger } from '../utils/logger';

const TX_TIMEOUT_MS = 600000; // 10 min

async function safeDelete(
    fn: () => Promise<{ count: number }>,
    name: string,
    counts: Record<string, number>
) {
    try {
        const r = await fn();
        counts[name] = r.count;
        return r.count;
    } catch {
        logger.warn(`Tabla ${name} no disponible o no existe`);
        counts[name] = 0;
        return 0;
    }
}

async function main() {
    if (process.env.CONFIRM_DELETE_ALL !== 'yes') {
        logger.error('❌ Ejecutar solo con CONFIRM_DELETE_ALL=yes. Esta operación borra TODAS las sesiones de TODAS las organizaciones.');
        process.exit(1);
    }
    logger.warn('⚠️ Iniciando borrado COMPLETO de sesiones - BBDD limpia');

    const deletedCounts: Record<string, number> = {};

    await prisma.$transaction(
        async (tx) => {
            // 1. Dependientes de Session
            deletedCounts.operationalSegments = (
                await tx.operationalStateSegment.deleteMany({})
            ).count;
            await safeDelete(() => tx.operationalKey.deleteMany({}), 'operationalKeys', deletedCounts);
            deletedCounts.stabilityEvents = (await tx.stability_events.deleteMany({})).count;
            await safeDelete(() => tx.speedViolation.deleteMany({}), 'speedViolations', deletedCounts);
            deletedCounts.geofenceEvents = (await tx.geofenceEvent.deleteMany({})).count;
            deletedCounts.gps = (await tx.gpsMeasurement.deleteMany({})).count;
            deletedCounts.can = (await tx.canMeasurement.deleteMany({})).count;
            deletedCounts.rotativo = (await tx.rotativoMeasurement.deleteMany({})).count;
            deletedCounts.stability = (await tx.stabilityMeasurement.deleteMany({})).count;
            await safeDelete(() => tx.dataQualityMetrics.deleteMany({}), 'dataQualityMetrics', deletedCounts);

            // 2. Evidencia, reportes, logs
            await tx.evidence.deleteMany({});
            await tx.sessionProcessingReport.deleteMany({});
            await tx.sessionUploadLog.deleteMany({});
            await tx.auditLog.deleteMany({});
            await tx.sugerenciaIA.deleteMany({});
            await tx.informeGenerado.deleteMany({});
            await tx.archivoSubido.deleteMany({});

            // 3. EjecucionEvento (AccionDisparada primero)
            const ejecIds = (await tx.ejecucionEvento.findMany({ select: { id: true } })).map(
                (e) => e.id
            );
            if (ejecIds.length > 0) {
                await tx.accionDisparada.deleteMany({ where: { ejecucionId: { in: ejecIds } } });
            }
            deletedCounts.ejecucionEvento = (await tx.ejecucionEvento.deleteMany({})).count;

            // 4. Formación (conductor_exercises antes de case_studies por FK)
            await safeDelete(() => tx.conductor_exercises.deleteMany({}), 'conductorExercises', deletedCounts);
            await tx.case_studies.deleteMany({});
            await tx.evaluations.deleteMany({});
            await tx.processing_log.deleteMany({});

            // 5. IngestionJob (sessionIds[]), KPIs derivados, observabilidad
            deletedCounts.ingestionJob = (await tx.ingestionJob.deleteMany({})).count;
            await safeDelete(() => tx.advancedVehicleKPI.deleteMany({}), 'advancedVehicleKPI', deletedCounts);
            await safeDelete(() => tx.vehicleKPI.deleteMany({}), 'vehicleKPI', deletedCounts);
            await safeDelete(() => tx.daily_kpi.deleteMany({}), 'dailyKpi', deletedCounts);
            await safeDelete(() => tx.conductor_progress.deleteMany({}), 'conductorProgress', deletedCounts);
            await safeDelete(() => tx.conductor_badges.deleteMany({}), 'conductorBadges', deletedCounts);

            // 6. Reportes y observabilidad
            await safeDelete(() => tx.dailyProcessingReport.deleteMany({}), 'dailyProcessingReport', deletedCounts);
            await safeDelete(() => tx.processingReport.deleteMany({}), 'processingReport', deletedCounts);
            await safeDelete(() => tx.qualityReport.deleteMany({}), 'qualityReport', deletedCounts);
            await safeDelete(() => tx.web_vitals.deleteMany({}), 'webVitals', deletedCounts);
            await safeDelete(() => tx.application_logs.deleteMany({}), 'applicationLogs', deletedCounts);
            await safeDelete(() => tx.metric_aggregations.deleteMany({}), 'metricAggregations', deletedCounts);
            await safeDelete(() => tx.metrics.deleteMany({}), 'metrics', deletedCounts);
            await safeDelete(() => tx.geofence_usage_logs.deleteMany({}), 'geofenceUsageLogs', deletedCounts);
            await safeDelete(() => tx.performance_alerts.deleteMany({}), 'performanceAlerts', deletedCounts);
            await safeDelete(() => tx.error_events.deleteMany({}), 'errorEvents', deletedCounts);

            // 7. Session (al final)
            deletedCounts.sessions = (await tx.session.deleteMany({})).count;

            logger.warn('✅ Borrado completado', deletedCounts);
        },
        { timeout: TX_TIMEOUT_MS, maxWait: 30000 }
    );

    logger.info('✅ BBDD limpia - todas las sesiones y datos relacionados eliminados', deletedCounts);
}

main()
    .catch((err) => {
        logger.error('❌ Error:', err);
        process.exit(1);
    })
    .finally(() => prisma.$disconnect());
