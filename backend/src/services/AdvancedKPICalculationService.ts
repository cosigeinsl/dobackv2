/**
 * ADVANCED KPI CALCULATION SERVICE — Core Calculation Engine
 *
 * Rol: Motor principal de cálculo de KPIs avanzados por vehículo y día.
 * - Calcula KPIs desde datos GPS/Rotativo/Estabilidad raw
 * - Persiste resultados en advancedVehicleKPI (Prisma)
 * - Sincroniza con DailyKpiSyncService
 *
 * Usado por: AdvancedKPIService (facade), IngestionProcessor, AutoSessionProcessor,
 *            OptimalDataProcessor, postProcessSessions script
 * Para tipos compartidos y utilidades ver: KPIsCalculatorService.ts
 */

import { PrismaClient } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { logger } from '../utils/logger';
import { normalizeSI, resolveStabilitySeverityForEvent } from '../utils/severity';
import { triggerIncrementalIndex } from './fleetmind/indexingHooks';
import { PostGISGeometryService } from './PostGISGeometryService';
import { upsertDailyKpiFromAdvanced } from './DailyKpiSyncService';
import { isSpeedExceededForZone, speedExcessForZone } from './speedExceededPolicy';



interface VehicleState {
    timestamp: Date;
    lat: number;
    lon: number;
    speed: number;
    zone: 'parque' | 'taller' | 'fuera' | 'zona_sensible';
    rotativo: 'ON' | 'OFF';
    speedExceeded: boolean;
    speedExceededBy?: number;
}

interface AdvancedKPIData {
    // Estados básicos (en minutos)
    tiempoEnParque: number;
    tiempoEnTaller: number;
    tiempoFueraParque: number;
    tiempoEnZonaSensible: number;

    // Estados con rotativo (en minutos)
    tiempoEnParqueConRotativo: number;
    tiempoEnParqueSinRotativo: number;
    tiempoFueraParqueConRotativo: number;
    tiempoFueraParqueSinRotativo: number;
    tiempoEnTallerConRotativo: number;
    tiempoEnTallerSinRotativo: number;

    // Eventos por tipo
    eventosCriticos: number;
    eventosPeligrosos: number;
    eventosModerados: number;
    eventosLeves: number;

    // Eventos por ubicación
    eventosCriticosEnParque: number;
    eventosCriticosFueraParque: number;
    eventosCriticosEnTaller: number;
    eventosPeligrososEnParque: number;
    eventosPeligrososFueraParque: number;
    eventosPeligrososEnTaller: number;

    // Velocidad
    tiempoExcediendoVelocidad: number;
    tiempoExcediendoVelocidadEnParque: number;
    tiempoExcediendoVelocidadFueraParque: number;
    tiempoExcediendoVelocidadEnTaller: number;
    maxVelocidadAlcanzada: number;
    velocidadPromedio: number;

    // Detalles de velocidad
    excesosVelocidadLeves: number;
    excesosVelocidadModerados: number;
    excesosVelocidadGraves: number;
    excesosVelocidadMuyGraves: number;

    // Estadísticas adicionales
    totalPuntosGPS: number;
    totalTiempo: number;
    distanciaRecorrida: number;
    tiempoEnMovimiento: number;
    tiempoDetenido: number;

    // Claves operativas (compatibilidad)
    clave2Minutes: number;
    clave5Minutes: number;
    outOfParkMinutes: number;
    timeInWorkshop: number;
    eventsHigh: number;
    eventsModerate: number;
}

export class AdvancedKPICalculationService {
    private postGISService: PostGISGeometryService;
    private organizationId: string = '';
    private prisma: PrismaClient;

    constructor(customPrisma?: PrismaClient) {
        this.prisma = customPrisma ?? prisma;
        this.postGISService = new PostGISGeometryService(this.prisma);
    }

    /**
     * Calcula y almacena KPIs avanzados para un vehículo en una fecha específica
     */
    async calculateAndStoreDailyKPIs(vehicleId: string, date: Date, organizationId: string): Promise<AdvancedKPIData> {
        this.organizationId = organizationId;
        try {
            logger.info(`[AdvancedKPI] Iniciando cálculo de KPIs para vehículo ${vehicleId} en fecha ${date.toISOString().split('T')[0]}`);

            // 1. Verificar si ya existe un KPI calculado para esta fecha
            const existingKPI = await this.prisma.advancedVehicleKPI.findFirst({
                where: { vehicleId, date, organizationId }
            });

            if (existingKPI && existingKPI.isValid) {
                logger.info(`[AdvancedKPI] KPI ya existe y es válido para vehículo ${vehicleId} en fecha ${date.toISOString().split('T')[0]}`);
                const kd = this.mapToKPIData(existingKPI);
                await upsertDailyKpiFromAdvanced(this.prisma, {
                    vehicleId,
                    organizationId,
                    date,
                    kpi: {
                        tiempoEnParque: kd.tiempoEnParque,
                        tiempoEnTaller: kd.tiempoEnTaller,
                        tiempoFueraParque: kd.tiempoFueraParque,
                        tiempoEnZonaSensible: kd.tiempoEnZonaSensible,
                        distanciaRecorrida: kd.distanciaRecorrida,
                        eventosCriticos: kd.eventosCriticos,
                        eventosPeligrosos: kd.eventosPeligrosos,
                        eventosModerados: kd.eventosModerados,
                        eventosLeves: kd.eventosLeves,
                        clave2Minutes: kd.clave2Minutes,
                        clave5Minutes: kd.clave5Minutes,
                    },
                });
                return kd;
            }

            // 2. Obtener sesiones del día
            const sessions = await this.getSessionsForDate(vehicleId, date);
            if (sessions.length === 0) {
                logger.info(`[AdvancedKPI] No hay sesiones para vehículo ${vehicleId} en fecha ${date.toISOString().split('T')[0]}`);
                return this.getEmptyKPIData();
            }

            // 3. Obtener datos de las sesiones
            const sessionData = await this.getSessionData(sessions.map(s => s.id));

            // 4. Obtener zonas de la organización
            const zones = await this.getZones(organizationId);

            // 5. Calcular estados del vehículo
            const vehicleStates = await this.calculateVehicleStates(sessionData, zones);

            // 6. Calcular KPIs
            const kpiData = this.calculateKPIs(vehicleStates, sessionData.stabilityEvents, sessionData.speedViolations as Array<{ violationType: string; speed: number; speedLimit: number; excess: number; inPark: boolean; rotativoOn: boolean }>);

            // 7. Obtener y aplicar segmentos operacionales reales
            await this.applyOperationalSegments(sessions.map(s => s.id), kpiData);

            // 8. Almacenar en base de datos
            await this.storeKPIData(vehicleId, date, organizationId, kpiData);

            logger.info(`[AdvancedKPI] KPIs calculados y almacenados exitosamente para vehículo ${vehicleId}`);
            return kpiData;

        } catch (error) {
            logger.error(`[AdvancedKPI] Error calculando KPIs para vehículo ${vehicleId}:`, error);
            throw error;
        }
    }

    /**
     * Obtiene KPIs almacenados para un vehículo en una fecha
     */
    async getStoredKPIs(vehicleId: string, date: Date): Promise<AdvancedKPIData | null> {
        try {
            const kpi = await this.prisma.advancedVehicleKPI.findFirst({
                where: { vehicleId, date, organizationId: this.organizationId }
            });

            if (!kpi) {
                return null;
            }

            return this.mapToKPIData(kpi);
        } catch (error) {
            logger.error(`[AdvancedKPI] Error obteniendo KPIs almacenados:`, error);
            throw error;
        }
    }

    /**
     * Obtiene KPIs para múltiples vehículos en un rango de fechas
     */
    async getMultipleVehiclesKPIs(vehicleIds: string[], startDate: Date, endDate: Date, organizationId: string): Promise<AdvancedKPIData[]> {
        try {
            const kpis = await this.prisma.advancedVehicleKPI.findMany({
                where: {
                    vehicleId: { in: vehicleIds },
                    date: { gte: startDate, lte: endDate },
                    organizationId,
                    isValid: true
                },
                orderBy: [{ vehicleId: 'asc' }, { date: 'asc' }]
            });

            return kpis.map(kpi => this.mapToKPIData(kpi));
        } catch (error) {
            logger.error(`[AdvancedKPI] Error obteniendo KPIs de múltiples vehículos:`, error);
            throw error;
        }
    }

    /**
     * Obtiene sesiones para una fecha específica
     */
    private async getSessionsForDate(vehicleId: string, date: Date) {
        const startOfDay = new Date(date);
        startOfDay.setHours(0, 0, 0, 0);
        const endOfDay = new Date(date);
        endOfDay.setHours(23, 59, 59, 999);

        return await this.prisma.session.findMany({
            where: {
                vehicleId,
                organizationId: this.organizationId,
                startTime: { gte: startOfDay, lte: endOfDay },
                type: { not: 'TRAINING' }
            },
            select: { id: true, startTime: true, endTime: true }
        });
    }

    /**
     * Obtiene todos los datos necesarios de las sesiones
     */
    private async getSessionData(sessionIds: string[]) {
        const speedViolationsPromise = (this.prisma as unknown as Record<string, unknown>).speedViolation != null &&
            typeof (this.prisma as unknown as Record<string, { findMany?: unknown }>).speedViolation?.findMany === 'function'
            ? (this.prisma as unknown as Record<string, { findMany: (args: unknown) => Promise<unknown[]> }>).speedViolation.findMany({
                where: { sessionId: { in: sessionIds } }
            })
            : Promise.resolve([]);

        const [gpsPoints, rotativoEvents, stabilityEvents, speedViolations] = await Promise.all([
            this.prisma.gpsMeasurement.findMany({
                where: { sessionId: { in: sessionIds } },
                orderBy: { timestamp: 'asc' }
            }),
            this.prisma.rotativoMeasurement.findMany({
                where: { sessionId: { in: sessionIds } },
                orderBy: { timestamp: 'asc' }
            }),
            this.prisma.stability_events.findMany({
                where: { session_id: { in: sessionIds } },
                orderBy: { timestamp: 'asc' }
            }),
            speedViolationsPromise
        ]);

        // Filtrar y validar datos GPS
        const validGPSPoints = this.validateAndFilterGPSData(gpsPoints);

        logger.info(`[AdvancedKPI] Datos GPS: ${gpsPoints.length} originales, ${validGPSPoints.length} válidos`);
        logger.info(`[AdvancedKPI] Violaciones de velocidad persistidas: ${speedViolations.length}`);

        return { gpsPoints: validGPSPoints, rotativoEvents, stabilityEvents, speedViolations };
    }

    /**
     * Valida y filtra datos GPS para eliminar valores irreales
     */
    private validateAndFilterGPSData(gpsPoints: Array<{ latitude: number; longitude: number; speed: number; timestamp: Date }>): typeof gpsPoints {
        return gpsPoints.filter(point => {
            // Validar coordenadas
            if (point.latitude < -90 || point.latitude > 90) {
                logger.warn(`[AdvancedKPI] Punto GPS con latitud inválida: ${point.latitude}`);
                return false;
            }

            if (point.longitude < -180 || point.longitude > 180) {
                logger.warn(`[AdvancedKPI] Punto GPS con longitud inválida: ${point.longitude}`);
                return false;
            }

            // Validar velocidad
            if (point.speed > 200) {
                logger.warn(`[AdvancedKPI] Punto GPS con velocidad irreal: ${point.speed} km/h`);
                return false;
            }

            if (point.speed < 0) {
                logger.warn(`[AdvancedKPI] Punto GPS con velocidad negativa: ${point.speed} km/h`);
                return false;
            }

            // Validar timestamp
            const now = new Date();
            const oneYearAgo = new Date(now.getFullYear() - 1, now.getMonth(), now.getDate());
            const oneYearFromNow = new Date(now.getFullYear() + 1, now.getMonth(), now.getDate());

            if (point.timestamp < oneYearAgo || point.timestamp > oneYearFromNow) {
                logger.warn(`[AdvancedKPI] Punto GPS con timestamp inválido: ${point.timestamp.toISOString()}`);
                return false;
            }

            return true;
        });
    }

    /**
     * Obtiene las zonas de una organización
     */
    private async getZones(organizationId: string) {
        return await this.prisma.zone.findMany({
            where: { organizationId },
            select: { id: true, name: true, type: true, geometry: true }
        });
    }

    /**
     * Calcula los estados del vehículo basándose en los datos GPS y rotativo
     * BATCH N+1 FIX: Resuelve las zonas de todos los puntos en una sola query PostGIS
     */
    private async calculateVehicleStates(sessionData: { gpsPoints: Array<{ latitude: number; longitude: number; speed: number; timestamp: Date }>; rotativoEvents: Array<{ timestamp: Date; state: string }> }, zones: { id: string; name: string; type: string; geometry: unknown }[]): Promise<VehicleState[]> {
        const states: VehicleState[] = [];

        // BATCH: Resolver todas las zonas en una sola query en lugar de una por punto
        const zoneMap = await this.postGISService.batchFindZonesForPoints(
            sessionData.gpsPoints.map(p => ({ lat: p.latitude, lon: p.longitude })),
            this.organizationId
        );

        // Procesar cada punto GPS usando el mapa ya resuelto
        for (let i = 0; i < sessionData.gpsPoints.length; i++) {
            const gps = sessionData.gpsPoints[i];
            const zoneResult = zoneMap.get(i);
            const zone = this.mapZoneTypeToLabel(zoneResult?.type);
            const rotativo = this.getRotativoState(gps.timestamp, sessionData.rotativoEvents);

            // Calcular velocidad real basada en distancia y tiempo
            let realSpeed = gps.speed;
            if (i > 0) {
                const previousGps = sessionData.gpsPoints[i - 1];
                const calculatedSpeed = this.calculateRealSpeed(previousGps, gps);

                // Usar la velocidad calculada si es más realista
                if (calculatedSpeed > 0 && calculatedSpeed < 200) {
                    realSpeed = calculatedSpeed;
                }
            }

            const speedExceeded = isSpeedExceededForZone(realSpeed, zone);
            const speedExceededBy = speedExceeded ? speedExcessForZone(realSpeed, zone) : undefined;

            states.push({
                timestamp: gps.timestamp,
                lat: gps.latitude,
                lon: gps.longitude,
                speed: realSpeed,
                zone,
                rotativo,
                speedExceeded,
                speedExceededBy
            });
        }

        return states;
    }

    /**
     * Calcula la velocidad real basada en distancia y tiempo entre dos puntos GPS
     */
    private calculateRealSpeed(previousGps: { latitude: number; longitude: number; timestamp: Date }, currentGps: { latitude: number; longitude: number; timestamp: Date }): number {
        try {
            // Calcular distancia
            const distance = this.calculateDistance(
                previousGps.latitude,
                previousGps.longitude,
                currentGps.latitude,
                currentGps.longitude
            );

            // Calcular tiempo en horas
            const timeDiff = (currentGps.timestamp.getTime() - previousGps.timestamp.getTime()) / (1000 * 60 * 60);

            if (timeDiff <= 0) {
                return 0; // Tiempo inválido
            }

            // Calcular velocidad real en km/h (distancia/tiempo = velocidad media en el intervalo)
            // Para intervalos >30 min la velocidad media puede subestimar picos, pero es preferible a descartar
            const realSpeed = distance / timeDiff;

            // Limitar a valores realistas
            return Math.min(Math.max(realSpeed, 0), 200);

        } catch (error) {
            logger.warn(`[AdvancedKPI] Error calculando velocidad real:`, error);
            return 0;
        }
    }

    /**
     * Mapea el type de zona de la BD al label interno del dominio.
     * Sincrónico — se usa con el resultado del batch map.
     */
    private mapZoneTypeToLabel(type?: string): 'parque' | 'taller' | 'fuera' | 'zona_sensible' {
        if (type === 'PARK') return 'parque';
        if (type === 'WORKSHOP') return 'taller';
        if (type === 'SENSITIVE') return 'zona_sensible';
        return 'fuera';
    }

    /**
     * @deprecated Sustituido por batchFindZonesForPoints + mapZoneTypeToLabel.
     * Se conserva por si algún caller externo lo usa directamente.
     */
    private async determineZone(lat: number, lon: number, _zones: { id: string; name: string; type: string; geometry: unknown }[]): Promise<'parque' | 'taller' | 'fuera' | 'zona_sensible'> {
        const zone = await this.postGISService.findZoneForPoint(lon, lat, this.organizationId);
        return this.mapZoneTypeToLabel(zone?.type);
    }

    /**
     * Obtiene el estado del rotativo en un timestamp específico
     */
    private getRotativoState(timestamp: Date, rotativoEvents: Array<{ timestamp: Date; state: string }>): 'ON' | 'OFF' {
        let state: 'ON' | 'OFF' = 'OFF';

        for (const event of rotativoEvents) {
            if (event.timestamp <= timestamp) {
                state = event.state as 'ON' | 'OFF';
            } else {
                break;
            }
        }

        return state;
    }

    /**
     * Calcula los KPIs basándose en los estados del vehículo
     */
    private calculateKPIs(
        vehicleStates: VehicleState[],
        stabilityEvents: Awaited<ReturnType<typeof prisma.stability_events.findMany>>,
        speedViolations: Array<{
            violationType: string;
            speed: number;
            speedLimit: number;
            excess: number;
            inPark: boolean;
            rotativoOn: boolean;
        }> = []
    ): AdvancedKPIData {
        const kpi: AdvancedKPIData = {
            // Inicializar todos los valores en 0
            tiempoEnParque: 0, tiempoEnTaller: 0, tiempoFueraParque: 0, tiempoEnZonaSensible: 0,
            tiempoEnParqueConRotativo: 0, tiempoEnParqueSinRotativo: 0,
            tiempoFueraParqueConRotativo: 0, tiempoFueraParqueSinRotativo: 0,
            tiempoEnTallerConRotativo: 0, tiempoEnTallerSinRotativo: 0,
            eventosCriticos: 0, eventosPeligrosos: 0, eventosModerados: 0, eventosLeves: 0,
            eventosCriticosEnParque: 0, eventosCriticosFueraParque: 0, eventosCriticosEnTaller: 0,
            eventosPeligrososEnParque: 0, eventosPeligrososFueraParque: 0, eventosPeligrososEnTaller: 0,
            tiempoExcediendoVelocidad: 0, tiempoExcediendoVelocidadEnParque: 0,
            tiempoExcediendoVelocidadFueraParque: 0, tiempoExcediendoVelocidadEnTaller: 0,
            maxVelocidadAlcanzada: 0, velocidadPromedio: 0,
            excesosVelocidadLeves: 0, excesosVelocidadModerados: 0, excesosVelocidadGraves: 0, excesosVelocidadMuyGraves: 0,
            totalPuntosGPS: vehicleStates.length, totalTiempo: 0, distanciaRecorrida: 0,
            tiempoEnMovimiento: 0, tiempoDetenido: 0,
            clave2Minutes: 0, clave5Minutes: 0, outOfParkMinutes: 0, timeInWorkshop: 0,
            eventsHigh: 0, eventsModerate: 0
        };

        if (vehicleStates.length === 0) {
            return kpi;
        }

        // v15 T10-NEW-01: `velocidadPromedio` es media PONDERADA POR TIEMPO del intervalo.
        // Razón: los puntos GPS llegan con cadencia irregular (10 s a minutos según cobertura).
        // Un promedio aritmético simple pesa igual un intervalo de 10 s que uno de 20 min,
        // sesgando la métrica hacia tramos con mayor frecuencia de muestreo. Ponderar por
        // `intervalMinutes` devuelve la media física correcta. Además `current.speed` aquí
        // es `realSpeed` reconstruida (distancia/tiempo) en `calculateVehicleStates` — ver ADR-0017.
        let speedTimeWeight = 0;

        // Calcular tiempos por estado
        for (let i = 0; i < vehicleStates.length - 1; i++) {
            const current = vehicleStates[i];
            const next = vehicleStates[i + 1];
            const intervalMinutes = (next.timestamp.getTime() - current.timestamp.getTime()) / 60000;

            // Intervalos >30 min: se contabiliza el tiempo (asumimos estado estable) pero no la distancia
            const isLongInterval = intervalMinutes > 30;
            if (isLongInterval) {
                logger.debug(`[AdvancedKPI] Intervalo largo: ${intervalMinutes.toFixed(1)} min, contabilizando tiempo (no distancia)`);
            }

            // Actualizar velocidades
            kpi.maxVelocidadAlcanzada = Math.max(kpi.maxVelocidadAlcanzada, current.speed);
            // Ponderar por tiempo real del intervalo; excluir intervalos largos por coherencia
            // con distanciaRecorrida (la reconstrucción haversine pierde validez >30 min).
            if (!isLongInterval && intervalMinutes > 0) {
                kpi.velocidadPromedio += current.speed * intervalMinutes;
                speedTimeWeight += intervalMinutes;
            }

            // Determinar si está en movimiento
            if (current.speed > 5) {
                kpi.tiempoEnMovimiento += intervalMinutes;
            } else {
                kpi.tiempoDetenido += intervalMinutes;
            }

            // Acumular tiempos por zona
            switch (current.zone) {
                case 'parque':
                    kpi.tiempoEnParque += intervalMinutes;
                    if (current.rotativo === 'ON') {
                        kpi.tiempoEnParqueConRotativo += intervalMinutes;
                    } else {
                        kpi.tiempoEnParqueSinRotativo += intervalMinutes;
                    }
                    if (current.speedExceeded) {
                        kpi.tiempoExcediendoVelocidadEnParque += intervalMinutes;
                    }
                    break;
                case 'taller':
                    kpi.tiempoEnTaller += intervalMinutes;
                    if (current.rotativo === 'ON') {
                        kpi.tiempoEnTallerConRotativo += intervalMinutes;
                    } else {
                        kpi.tiempoEnTallerSinRotativo += intervalMinutes;
                    }
                    if (current.speedExceeded) {
                        kpi.tiempoExcediendoVelocidadEnTaller += intervalMinutes;
                    }
                    break;
                case 'zona_sensible':
                    kpi.tiempoEnZonaSensible += intervalMinutes;
                    break;
                default:
                    kpi.tiempoFueraParque += intervalMinutes;
                    if (current.rotativo === 'ON') {
                        kpi.tiempoFueraParqueConRotativo += intervalMinutes;
                    } else {
                        kpi.tiempoFueraParqueSinRotativo += intervalMinutes;
                    }
                    if (current.speedExceeded) {
                        kpi.tiempoExcediendoVelocidadFueraParque += intervalMinutes;
                    }
                    break;
            }

            // Acumular excesos de velocidad
            if (current.speedExceeded && current.speedExceededBy !== undefined) {
                kpi.tiempoExcediendoVelocidad += intervalMinutes;

                if (current.speedExceededBy <= 10) kpi.excesosVelocidadLeves++;
                else if (current.speedExceededBy <= 20) kpi.excesosVelocidadModerados++;
                else if (current.speedExceededBy <= 30) kpi.excesosVelocidadGraves++;
                else kpi.excesosVelocidadMuyGraves++;
            }

            // Calcular distancia solo para intervalos razonables (<30 min y máximo 10 km)
            const distance = this.calculateDistance(
                current.lat, current.lon,
                next.lat, next.lon
            );

            if (!isLongInterval && distance <= 10) {
                kpi.distanciaRecorrida += distance;
            } else if (distance > 10) {
                logger.warn(`[AdvancedKPI] Saltando distancia irreal: ${distance.toFixed(2)} km entre puntos consecutivos`);
            }
        }

        // Velocidad promedio ponderada por tiempo (ver comentario arriba + ADR-0017)
        kpi.velocidadPromedio = speedTimeWeight > 0
            ? kpi.velocidadPromedio / speedTimeWeight
            : 0;
        if (!Number.isFinite(kpi.velocidadPromedio)) kpi.velocidadPromedio = 0;

        // Calcular tiempo total
        kpi.totalTiempo = kpi.tiempoEnParque + kpi.tiempoEnTaller + kpi.tiempoFueraParque + kpi.tiempoEnZonaSensible;

        // Integrar violaciones persistidas.
        //
        // v15 T10-NEW-02: Regla de negocio explícita — los KPIs excesosVelocidad*
        // cuentan SOLO violaciones con límite OSM confirmado (leve / moderada / grave /
        // crítica). Los registros con violationType = 'SPEED_EXCESS_NO_EVIDENCE' son
        // excesos detectados sobre un tramo donde TomTom/Valhalla no devolvieron un
        // límite — el sistema los persiste para auditoría pero NO los reporta en KPIs
        // operativos porque no se puede validar la severidad sin el límite real.
        //
        // Si hace falta exponerlos, agregar un campo `excesosSinEvidencia` separado.
        // No mezclarlos con `leves` — contaminaría la categorización objetiva.
        if (speedViolations.length > 0) {
            const leves = speedViolations.filter(v => v.violationType === 'leve').length;
            const moderadas = speedViolations.filter(v => v.violationType === 'moderada').length;
            const graves = speedViolations.filter(v => v.violationType === 'grave').length;
            const criticas = speedViolations.filter(v => v.violationType === 'critica' || v.violationType === 'crítica').length;

            kpi.excesosVelocidadLeves = leves;
            kpi.excesosVelocidadModerados = moderadas;
            kpi.excesosVelocidadGraves = graves;
            kpi.excesosVelocidadMuyGraves = criticas;

            const maxPersistedSpeed = Math.max(...speedViolations.map(v => v.speed || 0));
            if (maxPersistedSpeed > kpi.maxVelocidadAlcanzada) {
                kpi.maxVelocidadAlcanzada = maxPersistedSpeed;
            }
        }

        // Procesar eventos de estabilidad con correlación de ubicación
        this.processStabilityEvents(stabilityEvents, kpi, vehicleStates);

        // Calcular claves operativas (estos valores se sobrescribirán si existen segmentos)
        kpi.clave2Minutes = kpi.tiempoFueraParqueConRotativo;
        kpi.clave5Minutes = kpi.tiempoFueraParqueSinRotativo;
        kpi.outOfParkMinutes = kpi.tiempoFueraParque;
        kpi.timeInWorkshop = kpi.tiempoEnTaller;
        kpi.eventsHigh = kpi.eventosCriticos + kpi.eventosPeligrosos + kpi.eventosModerados;
        kpi.eventsModerate = kpi.eventosModerados;

        return kpi;
    }

    /**
     * Aplica los segmentos operacionales reales a los KPIs
     */
    private async applyOperationalSegments(sessionIds: string[], kpiData: AdvancedKPIData): Promise<void> {
        try {
            // Obtener segmentos operacionales de las sesiones
            const segments = await this.prisma.operationalStateSegment.findMany({
                where: { sessionId: { in: sessionIds } },
                select: { clave: true, durationSeconds: true }
            });

            if (segments.length === 0) {
                logger.warn(`[AdvancedKPI] No hay segmentos operacionales para las sesiones`);
                return;
            }

            // Calcular minutos por clave
            let clave0 = 0; // En taller
            let clave1 = 0; // En parque
            let clave2 = 0; // Circulación con rotativo
            let clave5 = 0; // Circulación sin rotativo

            for (const segment of segments) {
                const minutes = segment.durationSeconds / 60;
                switch (segment.clave) {
                    case 0: clave0 += minutes; break;
                    case 1: clave1 += minutes; break;
                    case 2: clave2 += minutes; break;
                    case 5: clave5 += minutes; break;
                }
            }

            // Aplicar valores correctos
            kpiData.clave2Minutes = Math.round(clave2);
            kpiData.clave5Minutes = Math.round(clave5);
            kpiData.timeInWorkshop = Math.round(clave0);
            kpiData.outOfParkMinutes = Math.round(clave2 + clave5);

            logger.info(`[AdvancedKPI] Segmentos operacionales aplicados: clave2=${clave2.toFixed(1)}min, clave5=${clave5.toFixed(1)}min, taller=${clave0.toFixed(1)}min`);

        } catch (error) {
            logger.error(`[AdvancedKPI] Error aplicando segmentos operacionales:`, error);
        }
    }

    /**
     * Procesa eventos de estabilidad con correlación de ubicación
     */
    private processStabilityEvents(stabilityEvents: Awaited<ReturnType<typeof prisma.stability_events.findMany>>, kpi: AdvancedKPIData, vehicleStates: VehicleState[]) {
        for (const event of stabilityEvents) {
            const eventTime = new Date(event.timestamp).getTime();
            let closestState: VehicleState | null = null;
            let minDiff = Infinity;

            for (const state of vehicleStates) {
                const diff = Math.abs(state.timestamp.getTime() - eventTime);
                if (diff < minDiff) {
                    minDiff = diff;
                    closestState = state;
                }
                if (diff < 5000) break;
            }

            const zone = closestState?.zone || 'fuera';
            const d = event.details as { si?: number; valores?: { si?: number } } | undefined;
            const rawFromDetails = d?.valores?.si ?? d?.si;
            const rawSi =
                rawFromDetails != null && typeof rawFromDetails === 'number'
                    ? normalizeSI(rawFromDetails)
                    : (event as unknown as { raw_si?: number }).raw_si != null
                      ? normalizeSI((event as unknown as { raw_si: number }).raw_si)
                      : null;

            const sev = resolveStabilitySeverityForEvent({
                severity: event.severity,
                type: event.type,
                raw_si: rawSi ?? undefined,
                details: event.details
            });

            switch (sev) {
                case 'grave':
                    kpi.eventosCriticos++;
                    if (zone === 'parque') kpi.eventosCriticosEnParque++;
                    else if (zone === 'taller') kpi.eventosCriticosEnTaller++;
                    else kpi.eventosCriticosFueraParque++;
                    break;
                case 'peligrosa':
                    kpi.eventosPeligrosos++;
                    if (zone === 'parque') kpi.eventosPeligrososEnParque++;
                    else if (zone === 'taller') kpi.eventosPeligrososEnTaller++;
                    else kpi.eventosPeligrososFueraParque++;
                    break;
                case 'moderada':
                    kpi.eventosModerados++;
                    break;
                case 'leve':
                default:
                    kpi.eventosLeves++;
                    break;
            }
        }
    }

    /**
     * Calcula la distancia entre dos puntos usando la fórmula de Haversine
     */
    private calculateDistance(lat1: number, lon1: number, lat2: number, lon2: number): number {
        const R = 6371; // Radio de la Tierra en km
        const dLat = this.toRadians(lat2 - lat1);
        const dLon = this.toRadians(lon2 - lon1);
        const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
            Math.cos(this.toRadians(lat1)) * Math.cos(this.toRadians(lat2)) *
            Math.sin(dLon / 2) * Math.sin(dLon / 2);
        const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
        return R * c; // Distancia en km
    }

    /**
     * Convierte grados a radianes
     */
    private toRadians(degrees: number): number {
        return degrees * (Math.PI / 180);
    }

    /**
     * Almacena los datos de KPI en la base de datos
     */
    private async storeKPIData(vehicleId: string, date: Date, organizationId: string, kpiData: AdvancedKPIData) {
        const existingKPI = await this.prisma.advancedVehicleKPI.findFirst({
            where: { vehicleId, date, organizationId }
        });

        const data = {
            vehicleId,
            date,
            organizationId,
            ...kpiData,
            calculatedAt: new Date(),
            isValid: true,
            calculationVersion: '1.0',
            updatedAt: new Date()
        };

        if (existingKPI) {
            await this.prisma.advancedVehicleKPI.update({
                where: { id: existingKPI.id },
                data
            });
            triggerIncrementalIndex(organizationId, 'AdvancedVehicleKPI', existingKPI.id);
            logger.info(`[AdvancedKPI] KPI actualizado para vehículo ${vehicleId} en fecha ${date.toISOString().split('T')[0]}`);
        } else {
            const created = await this.prisma.advancedVehicleKPI.create({
                data: {
                    ...data,
                    createdAt: new Date()
                }
            });
            triggerIncrementalIndex(organizationId, 'AdvancedVehicleKPI', created.id);
            logger.info(`[AdvancedKPI] Nuevo KPI creado para vehículo ${vehicleId} en fecha ${date.toISOString().split('T')[0]}`);
        }

        await upsertDailyKpiFromAdvanced(this.prisma, {
            vehicleId,
            organizationId,
            date,
            kpi: {
                tiempoEnParque: kpiData.tiempoEnParque,
                tiempoEnTaller: kpiData.tiempoEnTaller,
                tiempoFueraParque: kpiData.tiempoFueraParque,
                tiempoEnZonaSensible: kpiData.tiempoEnZonaSensible,
                distanciaRecorrida: kpiData.distanciaRecorrida,
                eventosCriticos: kpiData.eventosCriticos,
                eventosPeligrosos: kpiData.eventosPeligrosos,
                eventosModerados: kpiData.eventosModerados,
                eventosLeves: kpiData.eventosLeves,
                clave2Minutes: kpiData.clave2Minutes,
                clave5Minutes: kpiData.clave5Minutes,
            },
        });
    }

    /**
     * Mapea los datos de la base de datos a la interfaz AdvancedKPIData
     */
    private mapToKPIData(kpi: NonNullable<Awaited<ReturnType<typeof prisma.advancedVehicleKPI.findFirst>>>): AdvancedKPIData {
        return {
            tiempoEnParque: kpi.tiempoEnParque,
            tiempoEnTaller: kpi.tiempoEnTaller,
            tiempoFueraParque: kpi.tiempoFueraParque,
            tiempoEnZonaSensible: kpi.tiempoEnZonaSensible,
            tiempoEnParqueConRotativo: kpi.tiempoEnParqueConRotativo,
            tiempoEnParqueSinRotativo: kpi.tiempoEnParqueSinRotativo,
            tiempoFueraParqueConRotativo: kpi.tiempoFueraParqueConRotativo,
            tiempoFueraParqueSinRotativo: kpi.tiempoFueraParqueSinRotativo,
            tiempoEnTallerConRotativo: kpi.tiempoEnTallerConRotativo,
            tiempoEnTallerSinRotativo: kpi.tiempoEnTallerSinRotativo,
            eventosCriticos: kpi.eventosCriticos,
            eventosPeligrosos: kpi.eventosPeligrosos,
            eventosModerados: kpi.eventosModerados,
            eventosLeves: kpi.eventosLeves,
            eventosCriticosEnParque: kpi.eventosCriticosEnParque,
            eventosCriticosFueraParque: kpi.eventosCriticosFueraParque,
            eventosCriticosEnTaller: kpi.eventosCriticosEnTaller,
            eventosPeligrososEnParque: kpi.eventosPeligrososEnParque,
            eventosPeligrososFueraParque: kpi.eventosPeligrososFueraParque,
            eventosPeligrososEnTaller: kpi.eventosPeligrososEnTaller,
            tiempoExcediendoVelocidad: kpi.tiempoExcediendoVelocidad,
            tiempoExcediendoVelocidadEnParque: kpi.tiempoExcediendoVelocidadEnParque,
            tiempoExcediendoVelocidadFueraParque: kpi.tiempoExcediendoVelocidadFueraParque,
            tiempoExcediendoVelocidadEnTaller: kpi.tiempoExcediendoVelocidadEnTaller,
            maxVelocidadAlcanzada: Number(kpi.maxVelocidadAlcanzada),
            velocidadPromedio: Number(kpi.velocidadPromedio),
            excesosVelocidadLeves: kpi.excesosVelocidadLeves,
            excesosVelocidadModerados: kpi.excesosVelocidadModerados,
            excesosVelocidadGraves: kpi.excesosVelocidadGraves,
            excesosVelocidadMuyGraves: kpi.excesosVelocidadMuyGraves,
            totalPuntosGPS: kpi.totalPuntosGPS,
            totalTiempo: kpi.totalTiempo,
            distanciaRecorrida: Number(kpi.distanciaRecorrida),
            tiempoEnMovimiento: kpi.tiempoEnMovimiento,
            tiempoDetenido: kpi.tiempoDetenido,
            clave2Minutes: kpi.clave2Minutes,
            clave5Minutes: kpi.clave5Minutes,
            outOfParkMinutes: kpi.outOfParkMinutes,
            timeInWorkshop: kpi.timeInWorkshop,
            eventsHigh: kpi.eventsHigh,
            eventsModerate: kpi.eventsModerate
        };
    }

    /**
     * Retorna un KPI vacío
     */
    private getEmptyKPIData(): AdvancedKPIData {
        return {
            tiempoEnParque: 0, tiempoEnTaller: 0, tiempoFueraParque: 0, tiempoEnZonaSensible: 0,
            tiempoEnParqueConRotativo: 0, tiempoEnParqueSinRotativo: 0,
            tiempoFueraParqueConRotativo: 0, tiempoFueraParqueSinRotativo: 0,
            tiempoEnTallerConRotativo: 0, tiempoEnTallerSinRotativo: 0,
            eventosCriticos: 0, eventosPeligrosos: 0, eventosModerados: 0, eventosLeves: 0,
            eventosCriticosEnParque: 0, eventosCriticosFueraParque: 0, eventosCriticosEnTaller: 0,
            eventosPeligrososEnParque: 0, eventosPeligrososFueraParque: 0, eventosPeligrososEnTaller: 0,
            tiempoExcediendoVelocidad: 0, tiempoExcediendoVelocidadEnParque: 0,
            tiempoExcediendoVelocidadFueraParque: 0, tiempoExcediendoVelocidadEnTaller: 0,
            maxVelocidadAlcanzada: 0, velocidadPromedio: 0,
            excesosVelocidadLeves: 0, excesosVelocidadModerados: 0, excesosVelocidadGraves: 0, excesosVelocidadMuyGraves: 0,
            totalPuntosGPS: 0, totalTiempo: 0, distanciaRecorrida: 0,
            tiempoEnMovimiento: 0, tiempoDetenido: 0,
            clave2Minutes: 0, clave5Minutes: 0, outOfParkMinutes: 0, timeInWorkshop: 0,
            eventsHigh: 0, eventsModerate: 0
        };
    }
}
