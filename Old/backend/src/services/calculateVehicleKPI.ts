/**
 * VEHICLE KPI SERVICE — Thin wrapper over AdvancedKPICalculationService
 *
 * @deprecated Este servicio es un wrapper de compatibilidad.
 * Nuevos consumidores deben usar AdvancedKPICalculationService directamente.
 *
 * Mantiene la API existente (calculateVehicleKPI/calculateAllVehiclesKPI)
 * y sigue escribiendo a la tabla legacy vehicleKPI para ParkKPIService.
 *
 * Consumidores:
 * - SessionsUploadController.ts (dynamic import)
 * - IndependentDataProcessor.ts (require)
 * - scripts/calculateAllKPI.ts
 *
 * Migración futura: cuando ParkKPIService y dashboard.ts migren a
 * advancedVehicleKPI, este archivo se puede eliminar.
 */

import { logger } from '../utils/logger';
import { prisma } from '../lib/prisma';
import { AdvancedKPICalculationService } from './AdvancedKPICalculationService';

interface KPICalculationResult {
    clave2Minutes: number;
    clave5Minutes: number;
    outOfParkMinutes: number;
    timeInWorkshop: number;
    eventsHigh: number;
    eventsModerate: number;
}

const EMPTY_KPI: KPICalculationResult = {
    clave2Minutes: 0,
    clave5Minutes: 0,
    outOfParkMinutes: 0,
    timeInWorkshop: 0,
    eventsHigh: 0,
    eventsModerate: 0,
};

export class KPIService {
    private advancedService = new AdvancedKPICalculationService();

    /**
     * @deprecated Usar AdvancedKPICalculationService.calculateAndStoreDailyKPIs
     */
    async calculateVehicleKPI(vehicleId: string, date: Date, organizationId: string): Promise<KPICalculationResult> {
        logger.info(`[KPI] Delegando cálculo a AdvancedKPICalculationService para vehículo ${vehicleId}`);

        try {
            const advancedData = await this.advancedService.calculateAndStoreDailyKPIs(vehicleId, date, organizationId);

            const result: KPICalculationResult = {
                clave2Minutes: Math.round(advancedData.clave2Minutes),
                clave5Minutes: Math.round(advancedData.clave5Minutes),
                outOfParkMinutes: Math.round(advancedData.outOfParkMinutes),
                timeInWorkshop: Math.round(advancedData.timeInWorkshop),
                eventsHigh: advancedData.eventsHigh,
                eventsModerate: advancedData.eventsModerate,
            };

            // Sync legacy vehicleKPI table for ParkKPIService consumers
            await this.syncLegacyTable(vehicleId, date, result);

            return result;
        } catch (error) {
            logger.error(`[KPI] Error calculando KPI para vehículo ${vehicleId}:`, error);
            throw error;
        }
    }

    /**
     * @deprecated Usar AdvancedKPIService.calculateAdvancedAllVehiclesKPI
     */
    async calculateAllVehiclesKPI(date: Date = new Date(), organizationId?: string) {
        if (!organizationId) {
            logger.warn('[KPI] calculateAllVehiclesKPI llamado sin organizationId; no se devuelven datos');
            return;
        }
        const vehicles = await prisma.vehicle.findMany({ where: { organizationId } });

        logger.info(`[KPI] Calculando KPIs para ${vehicles.length} vehículos (delegando a Advanced)`);

        const BATCH_SIZE = 10;
        for (let i = 0; i < vehicles.length; i += BATCH_SIZE) {
            const batch = vehicles.slice(i, i + BATCH_SIZE);
            await Promise.allSettled(
                batch.map(async (vehicle) => {
                    try {
                        await this.calculateVehicleKPI(vehicle.id, date, vehicle.organizationId);
                        logger.info(`✅ KPI calculado para vehículo ${vehicle.name}`);
                    } catch (error) {
                        logger.error(`❌ Error calculando KPI para vehículo ${vehicle.name}:`, error);
                    }
                })
            );
            logger.info(`[KPI] Lote ${Math.floor(i / BATCH_SIZE) + 1}/${Math.ceil(vehicles.length / BATCH_SIZE)} completado`);
        }
    }

    private async syncLegacyTable(vehicleId: string, date: Date, kpiData: KPICalculationResult) {
        try {
            await prisma.vehicleKPI.upsert({
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                where: { vehicleId_date: { vehicleId, date } } as any,
                update: { ...kpiData, updatedAt: new Date() },
                create: {
                    vehicleId,
                    date,
                    ...kpiData,
                    createdAt: new Date(),
                    updatedAt: new Date(),
                },
            });
        } catch (error) {
            // Non-fatal: legacy table sync failure should not break the main flow
            logger.warn(`[KPI] Error syncing legacy vehicleKPI table for ${vehicleId}:`, error);
        }
    }
}

export const kpiService = new KPIService();

/** @deprecated Usar AdvancedKPICalculationService.calculateAndStoreDailyKPIs */
export async function calculateVehicleKPI(vehicleId: string, date: Date, organizationId: string) {
    return kpiService.calculateVehicleKPI(vehicleId, date, organizationId);
}

/** @deprecated Usar AdvancedKPIService.calculateAdvancedAllVehiclesKPI */
export async function calculateAllVehiclesKPI(date: Date = new Date(), organizationId?: string) {
    return kpiService.calculateAllVehiclesKPI(date, organizationId);
}
