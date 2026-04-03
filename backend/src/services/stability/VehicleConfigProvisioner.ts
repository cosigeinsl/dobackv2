/**
 * VehicleConfigProvisioner — Auto-provisiona VehicleConfiguration desde catálogo
 *
 * Busca vehículos sin VehicleConfiguration y les asigna parámetros
 * basados en el modelo (VehicleCatalog) o defaults conservadores.
 *
 * Cada provisión queda registrada en AuditLog para trazabilidad.
 *
 * USO:
 *   await provisionMissingConfigs()          — provisiona todos los que faltan
 *   await provisionVehicleConfig(vehicleId)  — provisiona uno específico
 *
 * @version 1.0.0
 */

import { prisma } from '../../lib/prisma';
import { lookupVehicleSpec, VEHICLE_CATALOG } from './VehicleCatalog';
import { logger } from '../../utils/logger';

export interface ProvisionResult {
    vehicleId: string;
    identifier: string;
    model: string;
    source: 'CATALOG' | 'DEFAULT';
    catalogMatch: string | null;
    trackWidth: number;
    cgHeight: number;
    mass: number;
}

/**
 * Provisiona VehicleConfiguration para un vehículo específico.
 * Si ya tiene config, no hace nada y retorna null.
 */
export async function provisionVehicleConfig(vehicleId: string): Promise<ProvisionResult | null> {
    const vehicle = await prisma.vehicle.findUnique({
        where: { id: vehicleId },
        select: { id: true, name: true, identifier: true, model: true, brand: true },
    });

    if (!vehicle) {
        logger.warn('Vehicle not found for provisioning', { vehicleId });
        return null;
    }

    const existing = await prisma.vehicleConfiguration.findUnique({
        where: { vehicleId },
    });

    if (existing) {
        logger.debug('Vehicle already has configuration', { vehicleId, identifier: vehicle.identifier });
        return null;
    }

    // Buscar en catálogo por modelo
    const spec = lookupVehicleSpec(vehicle.model);
    const source: 'CATALOG' | 'DEFAULT' = spec ? 'CATALOG' : 'DEFAULT';
    const fallback = VEHICLE_CATALOG['DOBACK']!;

    const trackWidth = spec?.trackWidth ?? fallback.trackWidth;
    const cgHeight = spec?.cgHeight ?? fallback.cgHeight;
    const mass = spec?.mass ?? fallback.mass;
    const wheelbase = spec?.wheelbase ?? fallback.wheelbase;
    const maxSpeed = spec?.maxSpeed ?? fallback.maxSpeed;

    await prisma.vehicleConfiguration.create({
        data: {
            vehicleId,
            trackWidth,
            cgHeight,
            mass,
            wheelbase,
            maxSpeed,
            stabilityThresholds: {},
            telemetryThresholds: {},
            maintenanceSchedule: {},
            updatedAt: new Date(),
        },
    });

    // Audit trail
    await prisma.auditLog.create({
        data: {
            decision: 'VEHICLE_CONFIG_PROVISIONED',
            who: 'system:VehicleConfigProvisioner',
            what: {
                vehicleId,
                identifier: vehicle.identifier,
                model: vehicle.model,
                source,
                catalogMatch: spec ? vehicle.model : null,
                trackWidth,
                cgHeight,
                mass,
                sourceDoc: spec?.sourceDoc ?? 'Default conservador',
            },
            why: `Auto-provisioned from ${source === 'CATALOG' ? `catalog match: ${vehicle.model}` : 'default values (no catalog match)'}`,
        },
    });

    const result: ProvisionResult = {
        vehicleId,
        identifier: vehicle.identifier,
        model: vehicle.model,
        source,
        catalogMatch: spec ? vehicle.model : null,
        trackWidth,
        cgHeight,
        mass,
    };

    logger.info('VehicleConfiguration provisioned', result);
    return result;
}

/**
 * Provisiona VehicleConfiguration para TODOS los vehículos que no la tienen.
 * Retorna un resumen de lo provisionado.
 */
export async function provisionMissingConfigs(): Promise<{
    provisioned: ProvisionResult[];
    alreadyConfigured: number;
    failed: string[];
}> {
    const vehicles = await prisma.vehicle.findMany({
        where: {
            VehicleConfiguration: null, // Sin config
            status: 'ACTIVE',
        },
        select: { id: true, identifier: true, model: true },
    });

    logger.info(`Found ${vehicles.length} vehicles without configuration`);

    const provisioned: ProvisionResult[] = [];
    const failed: string[] = [];

    for (const vehicle of vehicles) {
        try {
            const result = await provisionVehicleConfig(vehicle.id);
            if (result) provisioned.push(result);
        } catch (error) {
            const msg = error instanceof Error ? error.message : String(error);
            logger.error('Failed to provision vehicle config', { vehicleId: vehicle.id, error: msg });
            failed.push(`${vehicle.identifier}: ${msg}`);
        }
    }

    const totalConfigured = await prisma.vehicleConfiguration.count();

    logger.info('Provisioning complete', {
        provisioned: provisioned.length,
        failed: failed.length,
        totalConfigured,
    });

    return {
        provisioned,
        alreadyConfigured: totalConfigured - provisioned.length,
        failed,
    };
}
