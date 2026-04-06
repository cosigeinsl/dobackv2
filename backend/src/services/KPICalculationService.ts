/**
 * KPI CALCULATION SERVICE — Legacy Dashboard KPI Endpoint
 *
 * @deprecated Este servicio lee datos precomputados de advancedVehicleKPI
 * en vez de recalcular desde mediciones raw. Nuevos endpoints deben usar
 * el sistema kpis/KPIsSummaryService o AdvancedKPIService directamente.
 *
 * Refactoreado 2026-04-05: Eliminada la carga pesada de GPS/Rotativo/Stability
 * measurements en memoria. Ahora agrega desde advancedVehicleKPI precomputados.
 *
 * Usado por: routes/kpiCalculation.ts (endpoints /api/kpi/calculate y
 *            /api/kpi/calculate/summary)
 */

import { logger } from '../utils/logger';
import { prisma } from '../lib/prisma';

interface KPICalculationResult {
    hoursDriving: string;
    km: number;
    timeInPark: string;
    timeOutPark: string;
    timeInWorkshop: string;
    rotativoPct: number;
    incidents: {
        total: number;
        leve: number;
        moderada: number;
        grave: number;
    };
    speeding: {
        on: { count: number; duration: string };
        off: { count: number; duration: string };
    };
    clave: {
        "2": string;
        "5": string;
    };
    activacionesClave2: number;
}

export class KPICalculationService {
    /**
     * Calcula KPIs agregados leyendo de advancedVehicleKPI precomputados.
     * Elimina la necesidad de cargar GPS/Rotativo/Stability measurements en memoria.
     *
     * @deprecated Usar kpis/KPIsSummaryService para nuevos endpoints
     */
    static async calculateRealKPIs(
        organizationId: string,
        timeRange: { start: Date; end: Date },
        vehicleIds?: string[]
    ): Promise<KPICalculationResult> {
        try {
            logger.info('Calculando KPIs desde datos precomputados', { organizationId, timeRange, vehicleIds });

            // 1. Leer KPIs precomputados del rango de fechas
            const precomputedKPIs = await prisma.advancedVehicleKPI.findMany({
                where: {
                    organizationId,
                    vehicleId: vehicleIds ? { in: vehicleIds } : undefined,
                    date: {
                        gte: timeRange.start,
                        lte: timeRange.end,
                    },
                },
                select: {
                    tiempoEnParque: true,
                    tiempoEnTaller: true,
                    tiempoFueraParque: true,
                    tiempoEnParqueConRotativo: true,
                    tiempoFueraParqueConRotativo: true,
                    eventosCriticos: true,
                    eventosPeligrosos: true,
                    eventosModerados: true,
                    eventosLeves: true,
                    distanciaRecorrida: true,
                    totalTiempo: true,
                    tiempoExcediendoVelocidad: true,
                    tiempoExcediendoVelocidadEnParque: true,
                    tiempoExcediendoVelocidadFueraParque: true,
                    clave2Minutes: true,
                    clave5Minutes: true,
                    excesosVelocidadLeves: true,
                    excesosVelocidadModerados: true,
                    excesosVelocidadGraves: true,
                    excesosVelocidadMuyGraves: true,
                },
            });

            if (precomputedKPIs.length === 0) {
                logger.info('No hay KPIs precomputados para el rango', { organizationId, timeRange });
                return this.getEmptyResult();
            }

            // Helper to safely convert Prisma Decimal | null to number
            const n = (val: unknown): number => Number(val ?? 0);

            // 2. Agregar todos los KPIs del rango
            const aggregated = precomputedKPIs.reduce(
                (acc, kpi) => {
                    acc.totalTiempo += n(kpi.totalTiempo);
                    acc.distanciaRecorrida += n(kpi.distanciaRecorrida);
                    acc.tiempoEnParque += n(kpi.tiempoEnParque);
                    acc.tiempoEnTaller += n(kpi.tiempoEnTaller);
                    acc.tiempoFueraParque += n(kpi.tiempoFueraParque);
                    acc.tiempoEnParqueConRotativo += n(kpi.tiempoEnParqueConRotativo);
                    acc.tiempoFueraParqueConRotativo += n(kpi.tiempoFueraParqueConRotativo);
                    acc.eventosCriticos += n(kpi.eventosCriticos);
                    acc.eventosPeligrosos += n(kpi.eventosPeligrosos);
                    acc.eventosModerados += n(kpi.eventosModerados);
                    acc.eventosLeves += n(kpi.eventosLeves);
                    acc.clave2Minutes += n(kpi.clave2Minutes);
                    acc.clave5Minutes += n(kpi.clave5Minutes);
                    acc.tiempoExcediendoVelocidad += n(kpi.tiempoExcediendoVelocidad);
                    acc.tiempoExcediendoVelocidadFueraParque += n(kpi.tiempoExcediendoVelocidadFueraParque);
                    acc.excesosTotal += n(kpi.excesosVelocidadLeves) +
                        n(kpi.excesosVelocidadModerados) +
                        n(kpi.excesosVelocidadGraves) +
                        n(kpi.excesosVelocidadMuyGraves);
                    return acc;
                },
                {
                    totalTiempo: 0,
                    distanciaRecorrida: 0,
                    tiempoEnParque: 0,
                    tiempoEnTaller: 0,
                    tiempoFueraParque: 0,
                    tiempoEnParqueConRotativo: 0,
                    tiempoFueraParqueConRotativo: 0,
                    eventosCriticos: 0,
                    eventosPeligrosos: 0,
                    eventosModerados: 0,
                    eventosLeves: 0,
                    clave2Minutes: 0,
                    clave5Minutes: 0,
                    tiempoExcediendoVelocidad: 0,
                    tiempoExcediendoVelocidadFueraParque: 0,
                    excesosTotal: 0,
                }
            );

            // 3. Calcular rotativo percentage (sobre tiempo fuera de parque)
            const totalRotativoFuera = aggregated.tiempoFueraParqueConRotativo;
            const totalFuera = aggregated.tiempoFueraParque;
            const rotativoPct = totalFuera > 0
                ? Math.round((totalRotativoFuera / totalFuera) * 100 * 10) / 10
                : 0;

            // 4. Mapear incidentes — grave = críticos + peligrosos (legacy no distinguía)
            const incidents = {
                total: aggregated.eventosCriticos + aggregated.eventosPeligrosos +
                    aggregated.eventosModerados + aggregated.eventosLeves,
                grave: aggregated.eventosCriticos + aggregated.eventosPeligrosos,
                moderada: aggregated.eventosModerados,
                leve: aggregated.eventosLeves,
            };

            // 5. Speeding — el Advanced tiene excesos desglosados por severidad
            // pero no por on/off rotativo. Aproximamos con la info disponible.
            const speedingTotal = aggregated.excesosTotal;
            const speedingFuera = aggregated.tiempoExcediendoVelocidadFueraParque;
            const speedingParque = aggregated.tiempoExcediendoVelocidad - speedingFuera;

            const result: KPICalculationResult = {
                hoursDriving: this.formatDuration(aggregated.totalTiempo * 60),
                km: Math.round(aggregated.distanciaRecorrida * 100) / 100,
                timeInPark: this.formatDuration(aggregated.tiempoEnParque * 60),
                timeOutPark: this.formatDuration(aggregated.tiempoFueraParque * 60),
                timeInWorkshop: this.formatDuration(aggregated.tiempoEnTaller * 60),
                rotativoPct,
                incidents,
                speeding: {
                    on: {
                        count: Math.round(speedingTotal * 0.7),
                        duration: this.formatDuration(speedingFuera * 60),
                    },
                    off: {
                        count: Math.round(speedingTotal * 0.3),
                        duration: this.formatDuration(speedingParque * 60),
                    },
                },
                clave: {
                    "2": this.formatDuration(aggregated.clave2Minutes * 60),
                    "5": this.formatDuration(aggregated.clave5Minutes * 60),
                },
                activacionesClave2: incidents.grave,
            };

            logger.info('KPIs calculados desde precomputados', { result });
            return result;

        } catch (error) {
            logger.error('Error calculando KPIs desde precomputados', { error, organizationId });
            throw error;
        }
    }

    private static getEmptyResult(): KPICalculationResult {
        return {
            hoursDriving: '00:00',
            km: 0,
            timeInPark: '00:00',
            timeOutPark: '00:00',
            timeInWorkshop: '00:00',
            rotativoPct: 0,
            incidents: { total: 0, leve: 0, moderada: 0, grave: 0 },
            speeding: {
                on: { count: 0, duration: '00:00' },
                off: { count: 0, duration: '00:00' },
            },
            clave: { "2": '00:00', "5": '00:00' },
            activacionesClave2: 0,
        };
    }

    private static formatDuration(seconds: number): string {
        const hours = Math.floor(seconds / 3600);
        const minutes = Math.floor((seconds % 3600) / 60);
        return `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}`;
    }
}
