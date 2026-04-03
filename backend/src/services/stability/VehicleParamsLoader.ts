/**
 * VehicleParamsLoader — Carga parámetros físicos del vehículo desde VehicleConfiguration.
 *
 * Si el vehículo no tiene configuración, retorna defaults conservadores.
 * Siempre indica si los params son reales o defaults (para quality flag).
 *
 * @version 1.0.0
 */

import { prisma } from '../../lib/prisma';
import { VehicleStabilityParams, DEFAULT_VEHICLE_PARAMS } from '../StabilityProcessor';
import { VehiclePhysicalLimits, URBAN_TRANSPORT_LIMITS, HEAVY_VEHICLE_LIMITS, LIGHT_VEHICLE_LIMITS } from './MeasurementSanitizer';
import { logger } from '../../utils/logger';

export interface VehicleParamsResult {
    stabilityParams: VehicleStabilityParams;
    physicalLimits: VehiclePhysicalLimits;
    isDefault: boolean;
}

/**
 * Carga parámetros del vehículo desde VehicleConfiguration.
 * Si no existe configuración, retorna defaults.
 */
export async function loadVehicleParams(vehicleId: string): Promise<VehicleParamsResult> {
    try {
        const config = await prisma.vehicleConfiguration.findUnique({
            where: { vehicleId },
            select: {
                trackWidth: true,
                cgHeight: true,
                mass: true,
                Vehicle: {
                    select: { type: true, name: true, identifier: true }
                }
            }
        });

        if (!config || !config.trackWidth || !config.cgHeight) {
            logger.debug('No VehicleConfiguration found, using defaults', { vehicleId });
            return {
                stabilityParams: { ...DEFAULT_VEHICLE_PARAMS, vehicleId },
                physicalLimits: URBAN_TRANSPORT_LIMITS,
                isDefault: true,
            };
        }

        // Determinar límites físicos según masa del vehículo
        const mass = config.mass ?? 3500;
        let physicalLimits: VehiclePhysicalLimits;
        if (mass > 7500) {
            physicalLimits = HEAVY_VEHICLE_LIMITS;    // Camión pesado
        } else if (mass > 3500) {
            physicalLimits = URBAN_TRANSPORT_LIMITS;   // Bus, furgón grande
        } else {
            physicalLimits = LIGHT_VEHICLE_LIMITS;     // Turismo, furgoneta
        }

        logger.debug('VehicleConfiguration loaded', {
            vehicleId,
            identifier: config.Vehicle?.identifier,
            trackWidth: config.trackWidth,
            cgHeight: config.cgHeight,
            mass,
            limitsProfile: mass > 7500 ? 'HEAVY' : mass > 3500 ? 'URBAN' : 'LIGHT',
        });

        return {
            stabilityParams: {
                trackWidth: config.trackWidth,
                cgHeight: config.cgHeight,
                vehicleId,
            },
            physicalLimits,
            isDefault: false,
        };
    } catch (error) {
        logger.error('Error loading VehicleConfiguration, using defaults', {
            vehicleId,
            error: error instanceof Error ? error.message : String(error),
        });
        return {
            stabilityParams: { ...DEFAULT_VEHICLE_PARAMS, vehicleId },
            physicalLimits: URBAN_TRANSPORT_LIMITS,
            isDefault: true,
        };
    }
}
