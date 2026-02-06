/**
 * Servicio para borrar todos los datos de un vehículo en la BDD.
 * Usado por la página de ingesta y por scripts.
 */

import { prisma } from '../lib/prisma';
import { logger } from '../utils/logger';

const TX_TIMEOUT_MS = 300000; // 5 min

export interface DeleteVehicleDataResult {
    success: boolean;
    message: string;
    vehicleName?: string;
    vehicleIdentifier?: string;
}

/**
 * Borra en la BDD todo lo asociado a un vehículo por su id.
 * Si se pasa orgId, verifica que el vehículo pertenezca a esa organización.
 */
export async function deleteAllVehicleData(
    vehicleId: string,
    orgId?: string
): Promise<DeleteVehicleDataResult> {
    const vehicle = await prisma.vehicle.findUnique({
        where: { id: vehicleId },
        select: { id: true, name: true, identifier: true, organizationId: true },
    });

    if (!vehicle) {
        return { success: false, message: 'Vehículo no encontrado.' };
    }

    if (orgId != null && vehicle.organizationId !== orgId) {
        logger.warn('Intento de borrar vehículo de otra organización', {
            vehicleId,
            vehicleOrgId: vehicle.organizationId,
            requestOrgId: orgId,
        });
        return { success: false, message: 'El vehículo no pertenece a tu organización.' };
    }

    const identifier = vehicle.identifier;

    const sessionIds = (
        await prisma.session.findMany({
            where: { vehicleId },
            select: { id: true },
        })
    ).map((s) => s.id);

    await prisma.$transaction(
        async (tx) => {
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

            await tx.session.deleteMany({ where: { vehicleId } });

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
                where: { OR: [{ vehicle_id: vehicleId }, { vehicle_id: identifier }] },
            });
            await tx.evaluations.deleteMany({
                where: { OR: [{ vehicle_id: vehicleId }, { vehicle_id: identifier }] },
            });

            await tx.vehicle.delete({ where: { id: vehicleId } });
        },
        { timeout: TX_TIMEOUT_MS }
    );

    logger.info('Borrado completado para vehículo', {
        vehicleId,
        name: vehicle.name,
        identifier: vehicle.identifier,
    });

    return {
        success: true,
        message: `Todos los datos del vehículo "${vehicle.name}" (${vehicle.identifier}) han sido eliminados.`,
        vehicleName: vehicle.name,
        vehicleIdentifier: vehicle.identifier,
    };
}
