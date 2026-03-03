/**
 * Script para borrar TODOS los datos de organizaciones.
 * Operación destructiva e irreversible.
 *
 * Uso:
 *   npx ts-node -r tsconfig-paths/register backend/src/scripts/clean-all-org-data.ts
 *   # o desde backend: npm run ts-node -- src/scripts/clean-all-org-data.ts
 *
 * Opcional: pasar orgId como argumento para borrar solo una organización:
 *   npx ts-node ... clean-all-org-data.ts <orgId>
 */

import { prisma } from '../lib/prisma';
import { logger } from '../utils/logger';

const TX_TIMEOUT_MS = 600000; // 10 min

export async function cleanAllOrgData(orgId?: string) {
    const whereOrg = orgId ? { organizationId: orgId } : {};

    // FUSE: abortar si BD está vacía (evitar ejecución accidental tras wipe)
    const [orgCount, sessionCount] = await Promise.all([
        prisma.organization.count(),
        prisma.session.count()
    ]);
    logger.warn('⚠️ Iniciando borrado de datos de organizaciones', {
        orgId: orgId || 'TODAS',
        orgCount,
        sessionCount,
        timestamp: new Date().toISOString()
    });
    if (orgCount === 0 || sessionCount === 0) {
        logger.error('❌ FUSE: Abortando. Organization.count=0 o Session.count=0. Posible BD vacía.');
        throw new Error('FUSE: BD vacía (Organizations=0 o Sessions=0). No ejecutar clean-all-org-data.');
    }

    if (!orgId) {
        logger.warn('⚠️ ATENCIÓN: borrando TODAS las organizaciones y sus datos.');
    }

    const deletedCounts: Record<string, number> = {
        geofenceEvents: 0,
        geofenceVehicleStates: 0,
        geofences: 0,
        stabilityEvents: 0,
        speedViolations: 0,
        operationalSegments: 0,
        operationalKeys: 0,
        gps: 0,
        can: 0,
        rotativo: 0,
        stability: 0,
        dataQualityMetrics: 0,
        ejecucionEvento: 0,
        sessions: 0,
        geofenceRules: 0,
        parks: 0,
        zones: 0,
        vehicles: 0,
        gestorDeEvento: 0,
        events: 0,
        users: 0,
        organizations: 0
    };

    await prisma.$transaction(
        async (tx) => {
            // GeofenceVehicleState tiene organizationId
            const gvs = await tx.geofenceVehicleState.deleteMany({
                where: whereOrg
            });
            deletedCounts.geofenceVehicleStates = gvs.count;

            const gfe = await tx.geofenceEvent.deleteMany({
                where: whereOrg
            });
            deletedCounts.geofenceEvents = gfe.count;

            const gf = await tx.geofence.deleteMany({ where: whereOrg });
            deletedCounts.geofences = gf.count;

            // Session dependientes
            const sessionWhere = orgId
                ? { Session: { organizationId: orgId } }
                : {};
            const sessionIds = await tx.session
                .findMany({
                    where: orgId ? { organizationId: orgId } : {},
                    select: { id: true }
                })
                .then((s) => s.map((x) => x.id));

            if (sessionIds.length > 0) {
                const stbEv = await tx.stability_events.deleteMany({
                    where: { session_id: { in: sessionIds } }
                });
                deletedCounts.stabilityEvents = stbEv.count;

                const sp = await tx.speedViolation.deleteMany({
                    where: { sessionId: { in: sessionIds } }
                });
                deletedCounts.speedViolations = sp.count;

                const seg = await tx.operationalStateSegment.deleteMany({
                    where: { sessionId: { in: sessionIds } }
                });
                deletedCounts.operationalSegments = seg.count;

                try {
                    const opk = await tx.operationalKey.deleteMany({
                        where: { sessionId: { in: sessionIds } }
                    });
                    deletedCounts.operationalKeys = opk.count;
                } catch {
                    /* tabla puede no existir */
                }

                const gps = await tx.gpsMeasurement.deleteMany({
                    where: { sessionId: { in: sessionIds } }
                });
                deletedCounts.gps = gps.count;

                const can = await tx.canMeasurement.deleteMany({
                    where: { sessionId: { in: sessionIds } }
                });
                deletedCounts.can = can.count;

                const rot = await tx.rotativoMeasurement.deleteMany({
                    where: { sessionId: { in: sessionIds } }
                });
                deletedCounts.rotativo = rot.count;

                const stb = await tx.stabilityMeasurement.deleteMany({
                    where: { sessionId: { in: sessionIds } }
                });
                deletedCounts.stability = stb.count;

                try {
                    const dqm = await tx.dataQualityMetrics.deleteMany({
                        where: { sessionId: { in: sessionIds } }
                    });
                    deletedCounts.dataQualityMetrics = dqm.count;
                } catch {
                    /* tabla puede no existir */
                }

                const ejecIds = (
                    await tx.ejecucionEvento.findMany({
                        where: { sessionId: { in: sessionIds } },
                        select: { id: true }
                    })
                ).map((e) => e.id);
                if (ejecIds.length > 0) {
                    await tx.accionDisparada.deleteMany({
                        where: { ejecucionId: { in: ejecIds } }
                    });
                }
                const ejec = await tx.ejecucionEvento.deleteMany({
                    where: { sessionId: { in: sessionIds } }
                });
                deletedCounts.ejecucionEvento = ejec.count;

                await tx.evidence.deleteMany({
                    where: { sessionId: { in: sessionIds } }
                });
                await tx.sessionProcessingReport.deleteMany({
                    where: { sessionId: { in: sessionIds } }
                });
                await tx.sessionUploadLog.deleteMany({
                    where: { sessionId: { in: sessionIds } }
                });
                await tx.auditLog.deleteMany({
                    where: { sessionId: { in: sessionIds } }
                });
                await tx.sugerenciaIA.deleteMany({
                    where: { sessionId: { in: sessionIds } }
                });
                await tx.informeGenerado.deleteMany({
                    where: { sessionId: { in: sessionIds } }
                });
                await tx.archivoSubido.deleteMany({
                    where: { sessionId: { in: sessionIds } }
                });
                if (orgId) {
                    await tx.conductor_exercises.deleteMany({ where: { organization_id: orgId } });
                }
                await tx.case_studies.deleteMany({
                    where: { session_id: { in: sessionIds } }
                });
                await tx.evaluations.deleteMany({
                    where: { session_id: { in: sessionIds } }
                });
                await tx.operationalStateSegment.deleteMany({
                    where: { sessionId: { in: sessionIds } }
                });
                await tx.processing_log.deleteMany({
                    where: { session_id: { in: sessionIds } }
                });
            }

            const ses = await tx.session.deleteMany({
                where: orgId ? { organizationId: orgId } : {}
            });
            deletedCounts.sessions = ses.count;

            // GeofenceRule, Park, Zone
            try {
                const gr = await tx.geofenceRule.deleteMany({
                    where: whereOrg
                });
                deletedCounts.geofenceRules = gr.count;
            } catch {
                /* puede no existir */
            }

            await tx.parkKPI.deleteMany({
                where: { Park: whereOrg }
            });
            const pk = await tx.park.deleteMany({ where: whereOrg });
            deletedCounts.parks = pk.count;

            await tx.zoneAudit.deleteMany({
                where: { Zone: whereOrg }
            });
            const z = await tx.zone.deleteMany({ where: whereOrg });
            deletedCounts.zones = z.count;

            // Vehicle y dependientes
            const vehicleIds = (
                await tx.vehicle.findMany({
                    where: whereOrg,
                    select: { id: true }
                })
            ).map((v) => v.id);

            if (vehicleIds.length > 0) {
                await tx.advancedVehicleKPI.deleteMany({
                    where: { vehicleId: { in: vehicleIds } }
                });
                await tx.vehicleKPI.deleteMany({
                    where: { vehicleId: { in: vehicleIds } }
                });
                await tx.daily_kpi.deleteMany({
                    where: { vehicleId: { in: vehicleIds } }
                });
                await tx.vehicleConfiguration.deleteMany({
                    where: { vehicleId: { in: vehicleIds } }
                });
                await tx.eventVehicle.deleteMany({
                    where: { vehicleId: { in: vehicleIds } }
                });
                // GeofenceVehicleState ya se borró arriba por organizationId
                await tx.gestorDeEventoVehicle.deleteMany({
                    where: { vehicleId: { in: vehicleIds } }
                });
                await tx.realtimePosition.deleteMany({
                    where: { vehicleId: { in: vehicleIds } }
                });
                await tx.maintenanceRecord.deleteMany({
                    where: { vehicleId: { in: vehicleIds } }
                });
                // GeofenceEvent ya se borró arriba por organizationId
            }

            // IngestionJob, FileState, ProcessingEvent (antes de Vehicle)
            if (orgId) {
                await tx.ingestionJob.deleteMany({ where: { organizationId: orgId } });
                await tx.fileState.deleteMany({ where: { organizationId: orgId } });
                await tx.processingEvent.deleteMany({ where: { organizationId: orgId } });
                await tx.dailyProcessingReport.deleteMany({ where: { organizationId: orgId } });
                await tx.missingFileAlert.deleteMany({ where: { organizationId: orgId } });
                await tx.alert.deleteMany({ where: { organizationId: orgId } });
                await tx.alertRule.deleteMany({ where: { organizationId: orgId } });
                await tx.knowledgeDocument.deleteMany({ where: { organizationId: orgId } });
            }

            const v = await tx.vehicle.deleteMany({ where: whereOrg });
            deletedCounts.vehicles = v.count;

            // conductores (conductor_exercises ya borrado en bloque Session)
            if (orgId) {
                const conductorIds = (await tx.conductores.findMany({ where: { organization_id: orgId }, select: { id: true } })).map((c) => c.id);
                if (conductorIds.length > 0) {
                    await tx.conductor_badges.deleteMany({ where: { conductor_id: { in: conductorIds } } });
                    await tx.conductor_progress.deleteMany({ where: { conductor_id: { in: conductorIds } } });
                }
                await tx.conductores.deleteMany({ where: { organization_id: orgId } });
            }

            // GestorDeEvento (antes Organization)
            const gde = await tx.gestorDeEvento.deleteMany({
                where: whereOrg
            });
            deletedCounts.gestorDeEvento = gde.count;

            const ev = await tx.event.deleteMany({ where: whereOrg });
            deletedCounts.events = ev.count;

            // Report y ScheduledReport (referencian User; deben borrarse antes)
            if (orgId) {
                await tx.report.deleteMany({ where: { organizationId: orgId } });
                await tx.scheduledReport.deleteMany({ where: { organizationId: orgId } });
                await tx.processingReport.deleteMany({ where: { organizationId: orgId } });
                const userIdsToDelete = (await tx.user.findMany({ where: { organizationId: orgId }, select: { id: true } })).map((u) => u.id);
                if (userIdsToDelete.length > 0) {
                    await tx.logAuditoria.deleteMany({ where: { userId: { in: userIdsToDelete } } });
                    await tx.userConfig.deleteMany({ where: { userId: { in: userIdsToDelete } } });
                    await tx.notification.deleteMany({ where: { userId: { in: userIdsToDelete } } });
                }
            }

            // Usuarios y organizaciones
            const u = await tx.user.deleteMany({
                where: whereOrg
            });
            deletedCounts.users = u.count;

            if (orgId) {
                await tx.organizationConfig.deleteMany({ where: { organizationId: orgId } });
            }
            const o = await tx.organization.deleteMany({
                where: orgId ? { id: orgId } : {}
            });
            deletedCounts.organizations = o.count;

            logger.warn('✅ Borrado completado', deletedCounts);
        },
        { timeout: TX_TIMEOUT_MS, maxWait: 30000 }
    );

    logger.info('✅ Script finalizado correctamente');
    return deletedCounts;
}

async function main() {
    const orgId = process.argv[2] || undefined;
    if (orgId) {
        logger.info(`Borrando solo organización: ${orgId}`);
    } else {
        logger.warn('Borrando TODAS las organizaciones');
    }

    try {
        const counts = await cleanAllOrgData(orgId);
        logger.info('Resumen:', counts);
    } catch (error) {
        logger.error('Error en el script:', error);
        process.exit(1);
    } finally {
        await prisma.$disconnect();
    }
}

if (require.main === module) {
    main();
}
