/**
 * Borra en la BDD todo lo asociado al vehículo 41.11 (por identifier o name).
 * Uso: desde backend: npx ts-node --transpile-only src/scripts/borrar-vehiculo-41-11.ts
 */

import { prisma } from '../lib/prisma';
import { logger } from '../utils/logger';

const VEHICLE_IDENTIFIER_OR_NAME = '41.11';

async function main() {
    const vehicle = await prisma.vehicle.findFirst({
        where: {
            OR: [
                { identifier: VEHICLE_IDENTIFIER_OR_NAME },
                { name: VEHICLE_IDENTIFIER_OR_NAME },
            ],
        },
        select: { id: true, name: true, identifier: true },
    });

    if (!vehicle) {
        logger.warn('No se encontró vehículo con identifier o name:', VEHICLE_IDENTIFIER_OR_NAME);
        process.exit(0);
    }

    const vehicleId = vehicle.id;
    logger.info('Vehículo a borrar:', { id: vehicleId, name: vehicle.name, identifier: vehicle.identifier });

    const sessionIds = (
        await prisma.session.findMany({
            where: { vehicleId },
            select: { id: true },
        })
    ).map((s) => s.id);

    const TX_TIMEOUT_MS = 300000; // 5 min (muchos datos por sesión)
    await prisma.$transaction(async (tx) => {
        // —— 1. Datos que dependen de sesiones (por sessionId) ——
        if (sessionIds.length > 0) {
            await tx.evidence.deleteMany({ where: { sessionId: { in: sessionIds } } });
            await tx.stability_events.deleteMany({ where: { session_id: { in: sessionIds } } });
            await tx.speedViolation.deleteMany({ where: { sessionId: { in: sessionIds } } });
            await tx.operationalKey.deleteMany({ where: { sessionId: { in: sessionIds } } });
            await tx.processingLog.deleteMany({ where: { sessionId: { in: sessionIds } } });
            await tx.rotativoMeasurement.deleteMany({ where: { sessionId: { in: sessionIds } } });
            await tx.stabilityMeasurement.deleteMany({ where: { sessionId: { in: sessionIds } } });
            await tx.gpsMeasurement.deleteMany({ where: { sessionId: { in: sessionIds } } });
            await tx.canMeasurement.deleteMany({ where: { sessionId: { in: sessionIds } } });
            await tx.dataQualityMetrics.deleteMany({ where: { sessionId: { in: sessionIds } } });
            await tx.sessionProcessingReport.deleteMany({ where: { sessionId: { in: sessionIds } } });
            await tx.sessionUploadLog.deleteMany({ where: { sessionId: { in: sessionIds } } });
            await tx.auditLog.deleteMany({ where: { sessionId: { in: sessionIds } } });
            await tx.sugerenciaIA.deleteMany({ where: { sessionId: { in: sessionIds } } });
            await tx.informeGenerado.deleteMany({ where: { sessionId: { in: sessionIds } } });
            await tx.archivoSubido.deleteMany({ where: { sessionId: { in: sessionIds } } });

            const ejecucionIds = (
                await tx.ejecucionEvento.findMany({
                    where: { sessionId: { in: sessionIds } },
                    select: { id: true },
                })
            ).map((e) => e.id);
            if (ejecucionIds.length > 0) {
                await tx.accionDisparada.deleteMany({ where: { ejecucionId: { in: ejecucionIds } } });
                await tx.informeGenerado.deleteMany({ where: { ejecucionEventoId: { in: ejecucionIds } } });
            }
            await tx.ejecucionEvento.deleteMany({ where: { sessionId: { in: sessionIds } } });

            await tx.case_studies.deleteMany({ where: { session_id: { in: sessionIds } } });
            await tx.evaluations.deleteMany({ where: { session_id: { in: sessionIds } } });
            await tx.operationalStateSegment.deleteMany({ where: { sessionId: { in: sessionIds } } });
            await tx.processing_log.deleteMany({ where: { session_id: { in: sessionIds } } });
        }

        // —— 2. Sesiones del vehículo ——
        await tx.session.deleteMany({ where: { vehicleId } });

        // —— 3. Datos que dependen del vehículo (vehicleId / vehiculoId) ——
        await tx.advancedVehicleKPI.deleteMany({ where: { vehicleId } });
        await tx.vehicleKPI.deleteMany({ where: { vehicleId } });
        await tx.daily_kpi.deleteMany({ where: { vehicleId } });
        await tx.vehicleConfiguration.deleteMany({ where: { vehicleId } });
        await tx.eventVehicle.deleteMany({ where: { vehicleId } });
        await tx.geofenceEvent.deleteMany({ where: { vehicleId } });
        await tx.geofenceVehicleState.deleteMany({ where: { vehicleId } });
        await tx.gestorDeEventoVehicle.deleteMany({ where: { vehicleId } });
        await tx.realtimePosition.deleteMany({ where: { vehicleId } });
        await tx.maintenanceRecord.deleteMany({ where: { vehicleId } });
        // Alert: tabla puede no existir si no se aplicó migración add_alert_and_alert_rule
        await tx.informeGenerado.deleteMany({ where: { vehicleId } });
        await tx.sugerenciaIA.deleteMany({ where: { vehicleId } });
        await tx.ingestionJob.deleteMany({ where: { vehicleId } });
        await tx.archivoSubido.deleteMany({ where: { vehiculoId: vehicleId } });
        await tx.fileState.deleteMany({ where: { vehicleId } });
        await tx.missingFileAlert.deleteMany({ where: { vehicleId } });
        await tx.processingEvent.deleteMany({ where: { vehicleId } });
        await tx.ejecucionEvento.deleteMany({ where: { vehicleId } });
        await tx.speedViolation.deleteMany({ where: { vehicleId } });
        await tx.case_studies.deleteMany({
            where: { OR: [{ vehicle_id: vehicleId }, { vehicle_id: VEHICLE_IDENTIFIER_OR_NAME }] },
        });
        await tx.evaluations.deleteMany({
            where: { OR: [{ vehicle_id: vehicleId }, { vehicle_id: VEHICLE_IDENTIFIER_OR_NAME }] },
        });

        // —— 4. Vehículo ——
        await tx.vehicle.delete({ where: { id: vehicleId } });
    }, { timeout: TX_TIMEOUT_MS });

    logger.info('Borrado completado: todo lo asociado al vehículo 41.11 ha sido eliminado de la BDD.');
}

main()
    .catch((e) => {
        logger.error('Error al borrar vehículo 41.11', e);
        process.exit(1);
    })
    .finally(() => {
        prisma.$disconnect();
    });
