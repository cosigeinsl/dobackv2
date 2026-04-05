
import { logger } from '../utils/logger';
import { prisma } from '../lib/prisma';



interface GeofenceZoneKPI {
    id?: string;
    type?: string;
    name?: string;
    geometry?: { coordinates: number[][][] };
}

interface StabilityEventKPI {
    type?: string;
}

interface RotativoEventKPI {
    timestamp: Date;
    state: string | number | boolean;
}

interface KPICalculationResult {
    clave2Minutes: number;
    clave5Minutes: number;
    outOfParkMinutes: number;
    timeInWorkshop: number;
    eventsHigh: number;
    eventsModerate: number;
}

export class KPIService {

    /**
     * Calcula los KPIs de un vehículo para una fecha específica
     */
    async calculateVehicleKPI(vehicleId: string, date: Date, organizationId: string): Promise<KPICalculationResult> {
        logger.info(`[KPI] Iniciando cálculo para vehículo ${vehicleId} en fecha ${date.toISOString().slice(0, 10)}`);

        try {
            // 1. Obtener zonas de la organización
            const zones = await this.getZones(organizationId);

            // 2. Obtener sesiones del vehículo en la fecha
            const sessions = await this.getSessions(vehicleId, date);

            if (sessions.length === 0) {
                logger.info(`[KPI] No hay sesiones para el vehículo ${vehicleId} en la fecha ${date.toISOString().slice(0, 10)}`);
                return this.getEmptyKPI();
            }

            // 3. Obtener datos de la sesión
            const sessionIds = sessions.map(s => s.id);
            const sessionData = await this.getSessionData(sessionIds);

            // 4. Calcular KPIs desde segmentos operacionales
            const kpiResult = await this.calculateKPIs(sessionData, zones as unknown as GeofenceZoneKPI[], sessionIds);

            // 5. Guardar resultado
            await this.saveVehicleKPI(vehicleId, date, kpiResult);

            logger.info(`[KPI] KPI calculado exitosamente para vehículo ${vehicleId}:`, kpiResult);
            return kpiResult;

        } catch (error) {
            logger.error(`[KPI] Error calculando KPI para vehículo ${vehicleId}:`, error);
            throw error;
        }
    }

    /**
     * Obtiene las zonas de una organización
     */
    private async getZones(organizationId: string) {
        const zones = await prisma.zone.findMany({
            where: { organizationId },
            select: { id: true, name: true, type: true, geometry: true }
        });

        logger.info(`[KPI] Zonas encontradas: ${zones.length}`, zones.map(z => ({ name: z.name, type: z.type })));
        return zones;
    }

    /**
     * Obtiene las sesiones de un vehículo en una fecha
     */
    private async getSessions(vehicleId: string, date: Date) {
        const startOfDay = new Date(date);
        startOfDay.setHours(0, 0, 0, 0);
        const endOfDay = new Date(date);
        endOfDay.setHours(23, 59, 59, 999);

        const sessions = await prisma.session.findMany({
            where: {
                vehicleId,
                startTime: { gte: startOfDay, lte: endOfDay }
            },
            select: { id: true, startTime: true, endTime: true }
        });

        logger.info(`[KPI] Sesiones encontradas: ${sessions.length}`);
        return sessions;
    }

    /**
     * Obtiene todos los datos necesarios de las sesiones
     */
    private async getSessionData(sessionIds: string[]) {
        const [gpsPoints, rotativoEvents, stabilityEvents] = await Promise.all([
            prisma.gpsMeasurement.findMany({
                where: { sessionId: { in: sessionIds } },
                orderBy: { timestamp: 'asc' }
            }),
            prisma.rotativoMeasurement.findMany({
                where: { sessionId: { in: sessionIds } },
                orderBy: { timestamp: 'asc' }
            }),
            prisma.stability_events.findMany({
                where: { session_id: { in: sessionIds } },
                orderBy: { timestamp: 'asc' }
            })
        ]);

        logger.info(`[KPI] Datos obtenidos: GPS=${gpsPoints.length}, Rotativo=${rotativoEvents.length}, Estabilidad=${stabilityEvents.length}`);

        return { gpsPoints, rotativoEvents, stabilityEvents };
    }

    /**
     * Calcula los KPIs basándose en segmentos operacionales (CORREGIDO)
     * ✅ Ahora usa operational_state_segments en lugar de calcular desde GPS
     */
    private async calculateKPIs(sessionData: { gpsPoints: Array<{ timestamp: Date; latitude: number; longitude: number }>; rotativoEvents: RotativoEventKPI[]; stabilityEvents: StabilityEventKPI[] }, zones: GeofenceZoneKPI[], sessionIds: string[]): Promise<KPICalculationResult> {
        const { stabilityEvents } = sessionData;

        // ✅ CORREGIDO: Calcular desde segmentos operacionales
        let tiempoEnParque = 0; // Clave 1
        let tiempoEnTaller = 0; // Clave 0
        let clave2Minutes = 0; // Clave 2
        let clave5Minutes = 0; // Clave 5
        let tiempoFueraParque = 0; // Clave 2 + Clave 5

        try {
            // Obtener segmentos operacionales de las sesiones
            const segments = await prisma.$queryRaw<Array<{
                clave: number;
                durationSeconds: number;
            }>>`
                SELECT clave, SUM("durationSeconds") as "durationSeconds"
                FROM operational_state_segments
                WHERE "sessionId"::text = ANY(${sessionIds}::text[])
                GROUP BY clave
            `;

            // Calcular tiempos por clave
            for (const segment of segments) {
                const minutes = segment.durationSeconds / 60;
                switch (segment.clave) {
                    case 0:
                        tiempoEnTaller += minutes;
                        break;
                    case 1:
                        tiempoEnParque += minutes;
                        break;
                    case 2:
                        clave2Minutes += minutes;
                        tiempoFueraParque += minutes;
                        break;
                    case 5:
                        clave5Minutes += minutes;
                        tiempoFueraParque += minutes;
                        break;
                }
            }

            logger.info(`[KPI] Segmentos operacionales procesados:`, {
                segmentos: segments.length,
                tiempoEnParque: Math.round(tiempoEnParque),
                tiempoEnTaller: Math.round(tiempoEnTaller),
                clave2: Math.round(clave2Minutes),
                clave5: Math.round(clave5Minutes)
            });
        } catch (error) {
            logger.warn(`[KPI] Error obteniendo segmentos operacionales, usando cálculo fallback desde GPS:`, error);

            // Fallback: calcular desde GPS si no hay segmentos (compatibilidad)
            const { gpsPoints, rotativoEvents } = sessionData;
        if (gpsPoints.length > 1) {
            for (let i = 0; i < gpsPoints.length - 1; i++) {
                const p1 = gpsPoints[i];
                const p2 = gpsPoints[i + 1];
                    const intervalo = (p2.timestamp.getTime() - p1.timestamp.getTime()) / 60000;

                const zona = this.getZoneForPoint(p1.latitude, p1.longitude, zones);
                const rotativo = this.getRotativoState(p1.timestamp, rotativoEvents);
                const fueraDelParque = !zona || (zona.type !== 'parque' && zona.type !== 'taller');

                if (zona?.type === 'taller') {
                    tiempoEnTaller += intervalo;
                } else if (zona?.type === 'parque') {
                    tiempoEnParque += intervalo;
                } else {
                    tiempoFueraParque += intervalo;
                }

                if (rotativo === 'ON' && fueraDelParque) {
                    clave2Minutes += intervalo;
                } else if (rotativo === 'OFF' && fueraDelParque) {
                    clave5Minutes += intervalo;
                    }
                }
            }
        }

        // Calcular eventos
        const { eventsHigh, eventsModerate } = this.calculateEvents(stabilityEvents);

        const result: KPICalculationResult = {
            clave2Minutes: Math.round(clave2Minutes),
            clave5Minutes: Math.round(clave5Minutes),
            outOfParkMinutes: Math.round(tiempoFueraParque),
            timeInWorkshop: Math.round(tiempoEnTaller),
            eventsHigh,
            eventsModerate
        };

        logger.info(`[KPI] Resultados calculados desde segmentos:`, result);
        return result;
    }

    /**
     * Determina la zona para un punto GPS usando ray-casting (point-in-polygon)
     */
    private getZoneForPoint(lat: number, lon: number, zones: GeofenceZoneKPI[]): GeofenceZoneKPI | null {
        for (const zone of zones) {
            if (!zone.geometry || !zone.geometry.coordinates) continue;

            try {
                const coords = zone.geometry.coordinates[0];
                if (!coords || coords.length < 3) continue;

                if (this.isPointInPolygon(lat, lon, coords)) {
                    return zone;
                }
            } catch (error) {
                logger.warn(`[KPI] Error verificando zona ${zone.id}:`, error);
            }
        }
        return null;
    }

    /**
     * Ray-casting algorithm — point-in-polygon.
     * coords are GeoJSON [lon, lat] pairs.
     */
    private isPointInPolygon(lat: number, lon: number, polygon: number[][]): boolean {
        let inside = false;
        for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
            const xi = polygon[i][0]; // lon
            const yi = polygon[i][1]; // lat
            const xj = polygon[j][0];
            const yj = polygon[j][1];
            const intersect = ((yi > lat) !== (yj > lat))
                && (lon < (xj - xi) * (lat - yi) / (yj - yi) + xi);
            if (intersect) inside = !inside;
        }
        return inside;
    }

    /**
     * Obtiene el estado del rotativo para un timestamp
     */
    private getRotativoState(timestamp: Date, rotativoEvents: RotativoEventKPI[]): 'ON' | 'OFF' {
        let state: 'ON' | 'OFF' = 'OFF';

        for (const event of rotativoEvents) {
            if (event.timestamp <= timestamp) {
                // Normalizar el estado
                if (typeof event.state === 'number') {
                    state = event.state === 1 ? 'ON' : 'OFF';
                } else {
                    state = (event.state === 'ON' || event.state === '1' || event.state === 'true') ? 'ON' : 'OFF';
                }
            } else {
                break;
            }
        }

        return state;
    }

    /**
     * Calcula los eventos críticos y moderados
     */
    private calculateEvents(stabilityEvents: StabilityEventKPI[]): { eventsHigh: number, eventsModerate: number } {
        let eventsHigh = 0, eventsModerate = 0;

        for (const event of stabilityEvents) {
            const type = (event.type || '').toString().toLowerCase();

            // Clasificar eventos
            if (type.includes('curva_brusca') || type.includes('punto_interes') || type.includes('critico')) {
                eventsHigh++;
            } else if (type.includes('moderado') || type.includes('warning')) {
                eventsModerate++;
            }
        }

        return { eventsHigh, eventsModerate };
    }

    /**
     * Guarda el KPI calculado en la base de datos
     */
    private async saveVehicleKPI(vehicleId: string, date: Date, kpiData: KPICalculationResult) {
        await prisma.vehicleKPI.upsert({
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            where: { vehicleId_date: { vehicleId, date } } as any,
            update: { ...kpiData, updatedAt: new Date() },
            create: {
                vehicleId,
                date,
                ...kpiData,
                createdAt: new Date(),
                updatedAt: new Date()
            }
        });
        logger.info(`[KPI] KPI guardado para vehículo ${vehicleId}`);
    }

    /**
     * Retorna un KPI vacío
     */
    private getEmptyKPI(): KPICalculationResult {
        return {
            clave2Minutes: 0,
            clave5Minutes: 0,
            outOfParkMinutes: 0,
            timeInWorkshop: 0,
            eventsHigh: 0,
            eventsModerate: 0
        };
    }

    /**
     * Calcula los KPIs de todos los vehículos de una organización
     */
    async calculateAllVehiclesKPI(date: Date = new Date(), organizationId?: string) {
        if (!organizationId) {
            logger.warn('[KPI] calculateAllVehiclesKPI llamado sin organizationId; no se devuelven datos');
            return;
        }
        const vehicles = await prisma.vehicle.findMany({ where: { organizationId } });

        logger.info(`[KPI] Calculando KPIs para ${vehicles.length} vehículos`);

        // ✅ CRITICAL-03 FIX: Parallel batch processing en lugar de sequentially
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
}

// Exportar instancia del servicio
export const kpiService = new KPIService();

// Funciones de compatibilidad para mantener la API existente
export async function calculateVehicleKPI(vehicleId: string, date: Date, organizationId: string) {
    return kpiService.calculateVehicleKPI(vehicleId, date, organizationId);
}

export async function calculateAllVehiclesKPI(date: Date = new Date(), organizationId?: string) {
    return kpiService.calculateAllVehiclesKPI(date, organizationId);
} 
