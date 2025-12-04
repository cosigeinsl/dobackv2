import { Router } from 'express';
import { prisma } from '../lib/prisma';
import { authenticate } from '../middleware/auth';
import { validateOrganization } from '../middleware/validateOrganization';
import { agruparPorEpisodios, speedAnalyzer } from '../services/speedAnalyzer';
import { tomtomSpeedLimitsService } from '../services/TomTomSpeedLimitsService';
import { logger } from '../utils/logger';

const router = Router();

// Interface para violación de velocidad
type RoadTypeCode =
    | 'AUTOPISTA_AUTOVIA'
    | 'AUTOPISTA_URBANA'
    | 'CARRETERA_ARCEN_PAVIMENTADO'
    | 'RESTO_VIAS_FUERA_POBLADO'
    | 'CONVENCIONAL_SEPARACION_FISICA'
    | 'CONVENCIONAL_SIN_SEPARACION'
    | 'VIA_SIN_PAVIMENTAR';

const ROAD_TYPE_CODES: RoadTypeCode[] = [
    'AUTOPISTA_AUTOVIA',
    'AUTOPISTA_URBANA',
    'CARRETERA_ARCEN_PAVIMENTADO',
    'RESTO_VIAS_FUERA_POBLADO',
    'CONVENCIONAL_SEPARACION_FISICA',
    'CONVENCIONAL_SIN_SEPARACION',
    'VIA_SIN_PAVIMENTAR'
];

const isRoadTypeCode = (value: unknown): value is RoadTypeCode =>
    typeof value === 'string' && ROAD_TYPE_CODES.includes(value as RoadTypeCode);

const TOLERANCIA_EMERGENCIA = 0;

interface SpeedViolation {
    id: string;
    vehicleId: string;
    vehicleName: string;
    timestamp: string;
    lat: number;
    lng: number;
    speed: number;
    speedLimit: number;
    violationType: 'grave' | 'moderada' | 'leve' | 'correcto';
    rotativoOn: boolean;
    inPark: boolean;
    roadType: RoadTypeCode;
    excess: number;
    sessionId?: string;
}

// Interface para filtros de velocidad
interface SpeedFilters {
    rotativoFilter?: 'all' | 'on' | 'off';
    parkFilter?: 'all' | 'in' | 'out';
    violationFilter?: 'all' | 'grave' | 'moderada' | 'leve' | 'correcto';
    roadTypeFilter?: 'all' | RoadTypeCode;
    vehicleIds?: string[];
    startDate?: string;
    endDate?: string;
    minSpeed?: number;
}

// Categorías DGT (simplificadas para el backend)
const DGT_CATEGORIES = {
    'vehiculo_emergencia': {
        urban: 50,
        interurban: 90,
        highway: 120,
        emergency_urban: 80,
        emergency_interurban: 120,
        emergency_highway: 140
    },
    'default': {
        urban: 50,
        interurban: 90,
        highway: 120,
        emergency_urban: 80,
        emergency_interurban: 120,
        emergency_highway: 140
    }
};

function applyViolationFilters(violations: SpeedViolation[], filters: SpeedFilters): SpeedViolation[] {
    let filtered = violations;

    if (filters.rotativoFilter !== 'all') {
        filtered = filtered.filter(v => (filters.rotativoFilter === 'on' ? v.rotativoOn : !v.rotativoOn));
    }

    if (filters.parkFilter !== 'all') {
        filtered = filtered.filter(v => (filters.parkFilter === 'in' ? v.inPark : !v.inPark));
    }

    if (filters.violationFilter !== 'all') {
        filtered = filtered.filter(v => v.violationType === filters.violationFilter);
    }

    if (filters.roadTypeFilter && filters.roadTypeFilter !== 'all') {
        filtered = filtered.filter(v => v.roadType === filters.roadTypeFilter);
    }

    if (filters.minSpeed && filters.minSpeed > 0) {
        filtered = filtered.filter(v => v.speed >= filters.minSpeed!);
    }

    return filtered;
}

function buildStats(violations: SpeedViolation[]) {
    return {
        total: violations.length,
        graves: violations.filter(v => v.violationType === 'grave').length,
        moderadas: violations.filter(v => v.violationType === 'moderada').length,
        leves: violations.filter(v => v.violationType === 'leve').length,
        correctos: violations.filter(v => v.violationType === 'correcto').length,
        withRotativo: violations.filter(v => v.rotativoOn).length,
        withoutRotativo: violations.filter(v => !v.rotativoOn).length,
        avgSpeedExcess: (() => {
            const valid = violations
                .filter(v => v.violationType !== 'correcto')
                .map(v => v.excess)
                .filter(e => Number.isFinite(e) && e >= 0 && e <= 80);
            if (valid.length === 0) return 0;
            return Math.round((valid.reduce((s, e) => s + e, 0) / valid.length) * 10) / 10;
        })()
    };
}

function buildSummary(baseViolations: SpeedViolation[], filteredViolations: SpeedViolation[]) {
    const velocidadMaxima = filteredViolations.length > 0
        ? Math.max(...filteredViolations.map(v => v.speed))
        : 0;
    const velocidadPromedio = filteredViolations.length > 0
        ? Math.round((filteredViolations.reduce((s, v) => s + v.speed, 0) / filteredViolations.length) * 10) / 10
        : 0;

    const excesosTotales = baseViolations.length;
    const excesosGraves = baseViolations.filter(v => v.violationType === 'grave').length;
    const excesosJustificados = baseViolations.filter(v => v.rotativoOn && v.excess <= TOLERANCIA_EMERGENCIA).length;

    return {
        velocidad_maxima: velocidadMaxima,
        velocidad_promedio: velocidadPromedio,
        excesos_totales: excesosTotales,
        excesos_graves: excesosGraves,
        excesos_justificados: excesosJustificados
    };
}

// Función para obtener límite de velocidad
function getSpeedLimit(vehicleId: string, roadType: 'urban' | 'interurban' | 'highway', rotativoOn: boolean, inPark: boolean): number {
    if (inPark) return 20; // km/h dentro del parque

    const category = DGT_CATEGORIES['vehiculo_emergencia']; // Todos los vehículos DobackSoft son de emergencia

    if (rotativoOn) {
        return category[`emergency_${roadType}` as keyof typeof category];
    }

    return category[roadType];
}

// Función para clasificar violación (MANDAMIENTO M6.2)
function classifySpeedViolation(
    speed: number,
    speedLimit: number
): 'correcto' | 'leve' | 'moderada' | 'grave' {
    const excess = speed - speedLimit;

    if (excess <= 0) return 'correcto';
    if (excess <= 10) return 'leve';      // 0-10 km/h
    if (excess <= 20) return 'moderada';  // 10-20 km/h ✅ OBLIGATORIO
    return 'grave';                       // >20 km/h
}

// Función para determinar tipo de vía
function getRoadType(speed: number, inPark: boolean): 'urban' | 'interurban' | 'highway' {
    if (inPark) return 'urban';
    if (speed > 100) return 'highway';
    if (speed > 70) return 'interurban';
    return 'urban';
}

// Función para determinar si está en parque
function isInPark(lat: number, lng: number): boolean {
    const parks = [
        { name: 'Alcobendas', lat: 40.5419, lng: -3.6319, radius: 0.01 },
        { name: 'Las Rozas', lat: 40.4919, lng: -3.8738, radius: 0.01 }
    ];

    return parks.some(park => {
        const distance = Math.sqrt(
            Math.pow(lat - park.lat, 2) + Math.pow(lng - park.lng, 2)
        );
        return distance < park.radius;
    });
}

/**
 * GET /api/speed/violations
 * Obtiene violaciones de velocidad con clasificación DGT
 * ACTUALIZADO: Usa speedAnalyzer con límites correctos para camiones
 * ✅ CHATGPT P0 CRÍTICO: Validar organizationId antes de procesar
 */
router.get('/violations',
    authenticate,
    validateOrganization,
    async (req, res) => {
        try {
            const organizationId = (req as any).user?.organizationId;

            if (!organizationId) {
                logger.error('❌ Organization ID not found in speed violations endpoint');
                return res.status(400).json({
                    success: false,
                    error: 'Organization ID required'
                });
            }
            // Aceptar ambos formatos: from/to y startDate/endDate
            const from = (req.query.from as string) || (req.query.startDate as string);
            const to = (req.query.to as string) || (req.query.endDate as string);
            // Hacer 'to' inclusivo convirtiéndolo a límite exclusivo (lt next day)
            const dateFrom = from ? new Date(from) : undefined;
            const dateToExclusive = to ? (() => { const d = new Date(to as string); d.setDate(d.getDate() + 1); return d; })() : undefined;
            const minLatMadrid = 40.15;
            const maxLatMadrid = 40.80;
            const minLonMadrid = -4.10;
            const maxLonMadrid = -3.30;

            const normalizeRoadTypeQuery = (value: unknown): 'all' | RoadTypeCode => {
                if (typeof value !== 'string') return 'all';
                const upper = value.toUpperCase();
                return isRoadTypeCode(upper) ? upper : 'all';
            };

            const filters: SpeedFilters = {
                rotativoFilter: req.query.rotativoOn as any || 'all',
                parkFilter: req.query.inPark as any || 'all',
                violationFilter: req.query.violationType as any || 'all',
                roadTypeFilter: normalizeRoadTypeQuery(req.query.roadType),
                vehicleIds: req.query.vehicleIds ? (req.query.vehicleIds as string).split(',') : undefined,
                startDate: from,
                endDate: to,
                minSpeed: parseInt(req.query.minSpeed as string) || 0
            };

            logger.info('Obteniendo violaciones de velocidad', { organizationId, from, to, filters });

            const baseViolationWhere: any = {
                organizationId
            };

            if (dateFrom) {
                baseViolationWhere.timestamp = Object.assign(baseViolationWhere.timestamp || {}, { gte: dateFrom });
            }
            if (dateToExclusive) {
                baseViolationWhere.timestamp = Object.assign(baseViolationWhere.timestamp || {}, { lt: dateToExclusive });
            }
            if (filters.vehicleIds && filters.vehicleIds.length > 0) {
                baseViolationWhere.vehicleId = { in: filters.vehicleIds };
            }

            const storedViolations = await prisma.speed_violations.findMany({
                where: baseViolationWhere,
                orderBy: { timestamp: 'asc' }
            });

            const shouldSkipRealtimeProcessing = storedViolations.length > 0 && req.query.forceRefresh !== 'true';
            if (shouldSkipRealtimeProcessing) {
                logger.info('Violaciones recuperadas desde speed_violations', { count: storedViolations.length });

                const uniqueVehicleIds = Array.from(new Set(storedViolations.map(v => v.vehicleId)));
                const vehiclesFromDb = uniqueVehicleIds.length > 0
                    ? await prisma.vehicle.findMany({
                        where: { id: { in: uniqueVehicleIds } },
                        select: { id: true, name: true, identifier: true }
                    })
                    : [];
                const vehicleNameMap = new Map(vehiclesFromDb.map(v => [v.id, v.name || v.identifier]));

                const baseViolations: SpeedViolation[] = storedViolations.map(v => ({
                    id: v.id,
                    sessionId: v.sessionId,
                    vehicleId: v.vehicleId,
                    vehicleName: vehicleNameMap.get(v.vehicleId) || v.vehicleId,
                    timestamp: v.timestamp.toISOString(),
                    lat: v.lat,
                    lng: v.lon,
                    speed: v.speed,
                    speedLimit: v.speedLimit,
                    violationType: (v.violationType as any) ?? 'correcto',
                    rotativoOn: v.rotativoOn,
                    inPark: v.inPark,
                    roadType: v.roadType as RoadTypeCode,
                    excess: v.excess
                }));

                // ✅ Aplicar agrupación por episodios también a violaciones cacheadas
                logger.info(`Agrupando ${baseViolations.length} violaciones cacheadas en episodios...`);

                // Convertir SpeedViolation a ExcesoVelocidad para poder agrupar
                const excesosFromStored = baseViolations
                    .filter(v => {
                        // Validar que tenga timestamp válido
                        const ts = new Date(v.timestamp);
                        return !isNaN(ts.getTime());
                    })
                    .map(v => {
                        const timestamp = new Date(v.timestamp);
                        return {
                            lat: v.lat,
                            lon: v.lng,
                            velocidad: v.speed,
                            limite: v.speedLimit,
                            exceso: v.excess,
                            porcentajeExceso: (v.excess / v.speedLimit) * 100,
                            tipoVia: v.roadType as any,
                            rotativoOn: v.rotativoOn,
                            justificado: false,
                            severidad: v.violationType === 'grave' ? 'GRAVE' as const :
                                v.violationType === 'moderada' ? 'MODERADA' as const : 'LEVE' as const,
                            timestamp: timestamp,
                            vehicleId: v.vehicleId,
                            sessionId: v.sessionId || ''
                        };
                    });

                logger.debug(`Convertidos ${excesosFromStored.length} violaciones a excesos (de ${baseViolations.length} totales)`);

                const episodiosFromStored = agruparPorEpisodios(excesosFromStored);
                logger.info(`Episodios generados desde cache: ${episodiosFromStored.length} (reducción de ${baseViolations.length} a ${episodiosFromStored.length})`);

                // Convertir episodios de vuelta a SpeedViolation para compatibilidad
                const violationsFromEpisodios: SpeedViolation[] = episodiosFromStored.map(episodio => ({
                    id: episodio.id,
                    sessionId: episodio.sessionId,
                    vehicleId: episodio.vehicleId,
                    vehicleName: vehicleNameMap.get(episodio.vehicleId) || episodio.vehicleId,
                    timestamp: episodio.startTime.toISOString(),
                    lat: episodio.lat,
                    lng: episodio.lon,
                    speed: episodio.maxSpeed,
                    speedLimit: episodio.speedLimit,
                    violationType: episodio.violationType,
                    rotativoOn: episodio.rotativoOn,
                    inPark: isInPark(episodio.lat, episodio.lon),
                    roadType: isRoadTypeCode(episodio.tipoVia) ? episodio.tipoVia : 'RESTO_VIAS_FUERA_POBLADO',
                    excess: episodio.maxExcess,
                    // Información adicional del episodio
                    durationSeconds: episodio.durationSeconds,
                    distanceKm: episodio.distanceKm,
                    totalViolations: episodio.totalViolations,
                    avgExcess: episodio.avgExcess,
                    avgSpeed: episodio.avgSpeed
                } as any));

                const filteredViolations = applyViolationFilters(violationsFromEpisodios, filters);
                const statsFromStored = buildStats(filteredViolations);
                const summaryFromStored = buildSummary(violationsFromEpisodios, filteredViolations);

                return res.json({
                    success: true,
                    data: {
                        violations: filteredViolations,
                        stats: statsFromStored,
                        filters,
                        summary: summaryFromStored,
                        diagnostics: undefined
                    }
                });
            }

            logger.info('Violaciones no cacheadas o forceRefresh activo, ejecutando análisis', { organizationId, from, to, filters });

            // Construir filtros para sesiones
            const sessionsWhere: any = { organizationId };

            if (filters.vehicleIds && filters.vehicleIds.length > 0) {
                sessionsWhere.vehicleId = { in: filters.vehicleIds };
            }

            // No filtrar por startTime de sesión; se filtrará por timestamp de medición (excesos) en rango

            // Obtener sesiones con puntos GPS en el rango para evitar analizar sesiones vacías

            const gpsSessionWhere: any = {
                timestamp: {},
                Session: { organizationId }  // ✅ Mayúscula
            };
            if (dateFrom) (gpsSessionWhere.timestamp as any).gte = dateFrom;
            if (dateToExclusive) (gpsSessionWhere.timestamp as any).lt = dateToExclusive;
            if (filters.vehicleIds && filters.vehicleIds.length > 0) {
                (gpsSessionWhere.Session as any).vehicleId = { in: filters.vehicleIds };  // ✅ Mayúscula
            }
            // MANDAMIENTO M6.5: Sin límites artificiales
            const gpsSessions = await prisma.gpsMeasurement.findMany({
                where: gpsSessionWhere,
                select: { sessionId: true },
                distinct: ['sessionId']
                // ✅ Sin take - procesar TODAS las sesiones
            });

            const sessionIds = gpsSessions.map(r => r.sessionId);

            logger.info(`📊 Analizando velocidades en ${sessionIds.length} sesiones (con GPS en rango)`);
            if (sessionIds.length === 0) {
                return res.json({
                    success: true,
                    data: {
                        violations: [],
                        stats: { total: 0, graves: 0, moderadas: 0, leves: 0, correctos: 0, withRotativo: 0, withoutRotativo: 0, avgSpeedExcess: 0 },
                        filters,
                        summary: { velocidad_maxima: 0, velocidad_promedio: 0, excesos_totales: 0, excesos_graves: 0, excesos_justificados: 0 },
                        diagnostics: []
                    }
                });
            }

            // MANDAMIENTO M6.5: Procesar TODAS las sesiones (sin límites)
            logger.info(`📦 Procesando ${sessionIds.length} sesiones completas`);

            const analisisVelocidad = await speedAnalyzer.analizarVelocidades(
                sessionIds, // ✅ TODAS las sesiones
                dateFrom,
                dateToExclusive ? new Date(dateToExclusive.getTime() - 1) : undefined
            );
            const dateToIncl = dateToExclusive ? new Date(dateToExclusive.getTime() - 1) : undefined;
            const excesosFiltrados = (analisisVelocidad.excesos || []).filter(ex => {
                if (!dateFrom || !dateToIncl) return true;
                const ts = ex.timestamp instanceof Date ? ex.timestamp : new Date(ex.timestamp);
                return ts >= dateFrom && ts < (dateToExclusive as Date);
            });

            // ✅ NUEVO: Agrupar excesos por episodios (reduce 275 violaciones a ~10-20 episodios)
            logger.info(`Agrupando ${excesosFiltrados.length} excesos en episodios...`);
            const episodios = agruparPorEpisodios(excesosFiltrados);
            logger.info(`Episodios generados: ${episodios.length} (reducción de ${excesosFiltrados.length} a ${episodios.length})`);

            // Obtener nombres de vehículos
            const vehiculos = await prisma.vehicle.findMany({
                where: { organizationId },
                select: { id: true, name: true, identifier: true }
            });
            const vehiculosMap = new Map(vehiculos.map(v => [v.id, v.name || v.identifier]));

            // Utilidades de saneo
            const isValidSpeed = (s: number) => Number.isFinite(s) && s >= 0 && s <= 160;
            const clampExcess = (speed: number, limit: number) => Math.max(0, speed - limit);

            // Convertir episodios a formato SpeedViolation (usando el punto de máximo exceso)
            const isWithinMadridBounds = (lat: number, lon: number) =>
                Number.isFinite(lat) &&
                Number.isFinite(lon) &&
                lat >= minLatMadrid &&
                lat <= maxLatMadrid &&
                lon >= minLonMadrid &&
                lon <= maxLonMadrid;

            const speedViolations: SpeedViolation[] = episodios
                .filter(episodio => {
                    return isWithinMadridBounds(episodio.lat, episodio.lon);
                })
                .map(episodio => {
                    const inPark = isInPark(episodio.lat, episodio.lon);
                    const roadType = isRoadTypeCode(episodio.tipoVia) ? episodio.tipoVia : 'RESTO_VIAS_FUERA_POBLADO';

                    return {
                        id: episodio.id,
                        sessionId: episodio.sessionId,
                        vehicleId: episodio.vehicleId,
                        vehicleName: vehiculosMap.get(episodio.vehicleId) || episodio.vehicleId,
                        timestamp: episodio.startTime.toISOString(), // Usar startTime del episodio
                        lat: episodio.lat, // Ubicación del máximo exceso
                        lng: episodio.lon,
                        speed: episodio.maxSpeed, // Velocidad máxima del episodio
                        speedLimit: episodio.speedLimit,
                        violationType: episodio.violationType,
                        rotativoOn: episodio.rotativoOn,
                        inPark,
                        roadType,
                        excess: episodio.maxExcess, // Máximo exceso del episodio
                        // Información adicional del episodio
                        durationSeconds: episodio.durationSeconds,
                        distanceKm: episodio.distanceKm,
                        totalViolations: episodio.totalViolations,
                        avgExcess: episodio.avgExcess,
                        avgSpeed: episodio.avgSpeed
                    } as any; // Usar 'as any' para incluir campos adicionales
                });

            logger.info(`Excesos convertidos (filtrados por rango): ${speedViolations.length}`);

            if (speedViolations.length > 0) {
                try {
                    await prisma.speed_violations.deleteMany({
                        where: {
                            organizationId,
                            ...(filters.vehicleIds && filters.vehicleIds.length > 0 ? { vehicleId: { in: filters.vehicleIds } } : {}),
                            ...(dateFrom ? { timestamp: { gte: dateFrom } } : {}),
                            ...(dateToExclusive ? { timestamp: Object.assign({}, dateFrom ? { gte: dateFrom } : {}, { lt: dateToExclusive }) } : {})
                        }
                    });

                    await prisma.speed_violations.createMany({
                        data: speedViolations.map(v => ({
                            id: v.id,
                            sessionId: v.sessionId ?? v.id.split('_')[0],
                            timestamp: new Date(v.timestamp),
                            lat: v.lat,
                            lon: v.lng,
                            speed: v.speed,
                            speedLimit: v.speedLimit,
                            excess: v.excess,
                            violationType: v.violationType,
                            roadType: v.roadType,
                            rotativoOn: v.rotativoOn,
                            inPark: v.inPark,
                            vehicleId: v.vehicleId,
                            organizationId,
                            confidence: 'calculated',
                            source: 'speedAnalyzer'
                        })),
                        skipDuplicates: true
                    });
                    logger.info('Violaciones persistidas en speed_violations', { count: speedViolations.length });
                } catch (persistError) {
                    logger.warn('No se pudieron persistir las violaciones de velocidad', { error: persistError instanceof Error ? persistError.message : persistError });
                }
            }

            // Aplicar filtros adicionales
            const filteredViolations = applyViolationFilters(speedViolations, filters);

            // Calcular estadísticas (sin outliers)
            const stats = {
                total: filteredViolations.length,
                graves: filteredViolations.filter(v => v.violationType === 'grave').length,
                moderadas: filteredViolations.filter(v => v.violationType === 'moderada').length,
                leves: filteredViolations.filter(v => v.violationType === 'leve').length,
                correctos: filteredViolations.filter(v => v.violationType === 'correcto').length,
                withRotativo: filteredViolations.filter(v => v.rotativoOn).length,
                withoutRotativo: filteredViolations.filter(v => !v.rotativoOn).length,
                avgSpeedExcess: (() => {
                    const valid = filteredViolations
                        .filter(v => v.violationType !== 'correcto')
                        .map(v => v.excess)
                        .filter(e => Number.isFinite(e) && e >= 0 && e <= 80);
                    if (valid.length === 0) return 0;
                    return Math.round((valid.reduce((s, e) => s + e, 0) / valid.length) * 10) / 10;
                })()
            };

            logger.info('Violaciones procesadas', {
                total: stats.total,
                graves: stats.graves,
                moderadas: stats.moderadas,
                leves: stats.leves,
                correctos: stats.correctos
            });

            // Diagnóstico: muestreo de puntos (speed vs. límite TomTom) cuando diag=true
            const diag = (req.query.diag as string) === 'true';
            let diagnostics: Array<{ ts: string; speed: number; limit: number; excess: number; lat: number; lon: number; source: string }> | undefined;
            if (diag) {
                const dateFrom = filters.startDate ? new Date(filters.startDate) : undefined;
                const dateToExclusive = filters.endDate ? (() => { const d = new Date(filters.endDate as string); d.setDate(d.getDate() + 1); return d; })() : undefined;
                try {
                    const gpsDiag = await prisma.gpsMeasurement.findMany({
                        where: {
                            sessionId: { in: sessionIds },
                            speed: { gt: 0 },
                            ...(dateFrom && dateToExclusive ? { timestamp: { gte: dateFrom, lt: dateToExclusive } } : {})
                        },
                        select: { timestamp: true, latitude: true, longitude: true, speed: true },
                        orderBy: { timestamp: 'asc' },
                        take: 200
                    });

                    const step = Math.max(1, Math.ceil(gpsDiag.length / 50));
                    const sample = gpsDiag.filter((_, idx) => idx % step === 0).slice(0, 50);
                    diagnostics = [];

                    for (const p of sample) {
                        try {
                            const lim = await tomtomSpeedLimitsService.obtenerLimiteVelocidad(p.latitude as number, p.longitude as number);
                            const limitVal = Number(lim.speedLimit) || 0;
                            const speedVal = Number(p.speed) || 0;
                            const excess = speedVal - limitVal;
                            logger.info('[DiagSpeed] Punto', {
                                ts: p.timestamp,
                                speed: speedVal,
                                limit: limitVal,
                                excess,
                                lat: p.latitude,
                                lon: p.longitude,
                                source: lim.source
                            });
                            diagnostics.push({ ts: p.timestamp.toISOString(), speed: speedVal, limit: limitVal, excess, lat: p.latitude as number, lon: p.longitude as number, source: lim.source });
                        } catch (e: any) {
                            logger.warn('[DiagSpeed] Error obteniendo límite', { error: e?.message });
                        }
                    }
                } catch (e: any) {
                    logger.warn('[DiagSpeed] Error muestreando puntos', { error: e?.message });
                }
            }

            const summary = buildSummary(speedViolations, filteredViolations);

            res.json({
                success: true,
                data: {
                    violations: filteredViolations,
                    stats,
                    filters,
                    summary,
                    diagnostics
                }
            });

        } catch (error) {
            logger.error('Error obteniendo violaciones de velocidad:', error);
            res.status(500).json({
                success: false,
                error: 'Error interno del servidor',
                details: (error as Error).message
            });
        }
    });

/**
 * ⚠️ DEPRECATED: Endpoint legacy no usado por el frontend actual.
 * Pendiente de eliminación en una fase futura.
 * Solo accesible por ADMIN si tiene algún uso residual interno del equipo.
 * 
 * GET /api/speed/statistics
 * Obtiene estadísticas de velocidad por vehículo
 */
router.get('/statistics', async (req, res) => {
    try {
        // ⚠️ DEPRECATED: Usa 'default-org' como fallback (no seguro)
        const organizationId = req.query.organizationId as string || 'default-org';
        const vehicleId = req.query.vehicleId as string;
        const startDate = req.query.startDate as string;
        const endDate = req.query.endDate as string;

        logger.info('Obteniendo estadísticas de velocidad', { organizationId, vehicleId });

        // Construir condiciones
        const whereConditions: any = {
            Session: {
                organizationId
            },
            speed: { not: null }
        };

        if (vehicleId) {
            whereConditions.session.vehicleId = vehicleId;
        }

        if (startDate && endDate) {
            whereConditions.timestamp = {
                gte: new Date(startDate),
                lte: new Date(endDate)
            };
        }

        // Obtener eventos de estabilidad con velocidad

        const events = await prisma.stability_events.findMany({
            where: whereConditions,
            include: {
                Session: {
                    include: {
                        Vehicle: true
                    }
                }
            }
        });

        logger.info(`Procesando estadísticas de ${events.length} eventos`);

        // Agrupar eventos por vehículo y estado de rotativo
        const statsMap = new Map<string, {
            vehicleId: string;
            vehicleName: string;
            rotativoOn: boolean;
            speeds: number[];
        }>();

        events.forEach((event: any) => {
            const rotativoOn = event.rotativoState ? event.rotativoState > 0 : false;
            const key = `${event.Session.vehicleId}-${rotativoOn}`;

            if (!statsMap.has(key)) {
                statsMap.set(key, {
                    vehicleId: event.Session.vehicleId,
                    vehicleName: event.Session.Vehicle.name,
                    rotativoOn,
                    speeds: []
                });
            }

            const stat = statsMap.get(key)!;
            if (event.speed) {
                stat.speeds.push(event.speed);
            }
        });

        // Calcular estadísticas
        const result = Array.from(statsMap.values()).map(stat => ({
            vehicleId: stat.vehicleId,
            vehicleName: stat.vehicleName,
            rotativoOn: stat.rotativoOn,
            avgSpeed: stat.speeds.length > 0
                ? Math.round((stat.speeds.reduce((a, b) => a + b, 0) / stat.speeds.length) * 10) / 10
                : 0,
            maxSpeed: stat.speeds.length > 0
                ? Math.max(...stat.speeds)
                : 0,
            eventCount: stat.speeds.length
        }));

        // Obtener total de vehículos
        const vehicles = await prisma.vehicle.findMany({
            where: { organizationId },
            select: {
                id: true,
                name: true
            }
        });

        res.json({
            success: true,
            data: {
                statistics: result,
                totalVehicles: vehicles.length,
                filters: { vehicleId, startDate, endDate }
            }
        });

    } catch (error) {
        logger.error('Error obteniendo estadísticas de velocidad:', error);
        res.status(500).json({
            success: false,
            error: 'Error interno del servidor',
            details: (error as Error).message
        });
    }
});

/**
 * GET /api/speed/critical-zones
 * Obtiene ranking de tramos con más excesos de velocidad
 * ✅ CORRECCIÓN CRÍTICA: Usa los mismos episodios que /violations para consistencia
 * ✅ CHATGPT P0 CRÍTICO: Validar organizationId antes de procesar
 */
router.get('/critical-zones',
    authenticate,
    validateOrganization,
    async (req, res) => {
        try {
            const organizationId = (req as any).user?.organizationId;

            if (!organizationId) {
                logger.error('❌ Organization ID not found in speed critical-zones endpoint');
                return res.status(400).json({
                    success: false,
                    error: 'Organization ID required'
                });
            }
            const limit = parseInt(req.query.limit as string) || 10;
            const rotativoFilter = req.query.rotativoOn as string || 'all';
            const violationFilter = req.query.violationType as string || 'all';
            const vehicleIds = req.query.vehicleIds ? (req.query.vehicleIds as string).split(',') : undefined;
            const startDate = req.query.startDate as string;
            const endDate = req.query.endDate as string;

            logger.info('Obteniendo zonas críticas de velocidad (usando episodios)', { organizationId, limit });

            // ✅ CORRECCIÓN CRÍTICA: Usar los mismos filtros y lógica que /violations
            const from = startDate;
            const to = endDate;
            const dateFrom = from ? new Date(from) : undefined;
            const dateToExclusive = to ? (() => { const d = new Date(to as string); d.setDate(d.getDate() + 1); return d; })() : undefined;

            const filters: SpeedFilters = {
                rotativoFilter: rotativoFilter as any || 'all',
                violationFilter: violationFilter as any || 'all',
                vehicleIds: vehicleIds,
                startDate: from,
                endDate: to
            };

            // ✅ CORRECCIÓN CRÍTICA: Obtener episodios usando la misma lógica que /violations
            const sessionsWhere: any = { organizationId };
            if (filters.vehicleIds && filters.vehicleIds.length > 0) {
                sessionsWhere.vehicleId = { in: filters.vehicleIds };
            }

            const gpsSessionWhere: any = {
                timestamp: {},
                Session: { organizationId }
            };
            if (dateFrom) (gpsSessionWhere.timestamp as any).gte = dateFrom;
            if (dateToExclusive) (gpsSessionWhere.timestamp as any).lt = dateToExclusive;
            if (filters.vehicleIds && filters.vehicleIds.length > 0) {
                (gpsSessionWhere.Session as any).vehicleId = { in: filters.vehicleIds };
            }

            const gpsSessions = await prisma.gpsMeasurement.findMany({
                where: gpsSessionWhere,
                select: { sessionId: true },
                distinct: ['sessionId']
            });

            const sessionIds = gpsSessions.map(r => r.sessionId);

            if (sessionIds.length === 0) {
                return res.json({
                    success: true,
                    data: {
                        ranking: [],
                        total: 0,
                        filters: {
                            rotativo: rotativoFilter,
                            violationType: violationFilter,
                            limit
                        }
                    }
                });
            }

            // ✅ CORRECCIÓN CRÍTICA: Usar speedAnalyzer para obtener episodios (igual que /violations)
            const analisisVelocidad = await speedAnalyzer.analizarVelocidades(
                sessionIds,
                dateFrom,
                dateToExclusive ? new Date(dateToExclusive.getTime() - 1) : undefined
            );
            const dateToIncl = dateToExclusive ? new Date(dateToExclusive.getTime() - 1) : undefined;
            const excesosFiltrados = (analisisVelocidad.excesos || []).filter(ex => {
                if (!dateFrom || !dateToIncl) return true;
                const ts = ex.timestamp instanceof Date ? ex.timestamp : new Date(ex.timestamp);
                return ts >= dateFrom && ts < (dateToExclusive as Date);
            });

            // ✅ CORRECCIÓN CRÍTICA: Agrupar en episodios (igual que /violations)
            logger.info(`Agrupando ${excesosFiltrados.length} excesos en episodios para ranking...`);
            const episodios = agruparPorEpisodios(excesosFiltrados);
            logger.info(`Episodios generados para ranking: ${episodios.length}`);

            // Obtener nombres de vehículos
            const vehiculos = await prisma.vehicle.findMany({
                where: { organizationId },
                select: { id: true, name: true, identifier: true }
            });
            const vehiculosMap = new Map(vehiculos.map(v => [v.id, v.name || v.identifier]));

            // Convertir episodios a violaciones (igual que /violations)
            const minLatMadrid = 40.15;
            const maxLatMadrid = 40.80;
            const minLonMadrid = -4.10;
            const maxLonMadrid = -3.30;

            const isWithinMadridBounds = (lat: number, lon: number) =>
                Number.isFinite(lat) &&
                Number.isFinite(lon) &&
                lat >= minLatMadrid &&
                lat <= maxLatMadrid &&
                lon >= minLonMadrid &&
                lon <= maxLonMadrid;

            const speedViolations: SpeedViolation[] = episodios
                .filter(episodio => {
                    return isWithinMadridBounds(episodio.lat, episodio.lon);
                })
                .map(episodio => {
                    const inPark = isInPark(episodio.lat, episodio.lon);
                    const roadType = isRoadTypeCode(episodio.tipoVia) ? episodio.tipoVia : 'RESTO_VIAS_FUERA_POBLADO';

                    return {
                        id: episodio.id,
                        sessionId: episodio.sessionId,
                        vehicleId: episodio.vehicleId,
                        vehicleName: vehiculosMap.get(episodio.vehicleId) || episodio.vehicleId,
                        timestamp: episodio.startTime.toISOString(),
                        lat: episodio.lat,
                        lng: episodio.lon,
                        speed: episodio.maxSpeed,
                        speedLimit: episodio.speedLimit,
                        violationType: episodio.violationType,
                        rotativoOn: episodio.rotativoOn,
                        inPark,
                        roadType,
                        excess: episodio.maxExcess,
                        durationSeconds: episodio.durationSeconds,
                        distanceKm: episodio.distanceKm,
                        totalViolations: episodio.totalViolations,
                        avgExcess: episodio.avgExcess,
                        avgSpeed: episodio.avgSpeed
                    } as any;
                });

            // ✅ CORRECCIÓN CRÍTICA: Aplicar filtros (igual que /violations)
            const filteredViolations = applyViolationFilters(speedViolations, filters);

            logger.info(`Violaciones filtradas para ranking: ${filteredViolations.length} de ${speedViolations.length} episodios`);

            // ✅ CORRECCIÓN CRÍTICA: Agrupar violaciones por proximidad geográfica (clustering de episodios)
            const clusterRadius = 0.01; // ~1km en grados
            const clusters: Array<{
                lat: number;
                lng: number;
                location: string;
                violations: typeof filteredViolations;
            }> = [];

            filteredViolations.forEach((violation: SpeedViolation) => {
                let addedToCluster = false;

                for (const cluster of clusters) {
                    const distance = Math.sqrt(
                        Math.pow(violation.lat - cluster.lat, 2) +
                        Math.pow(violation.lng - cluster.lng, 2)
                    );

                    if (distance < clusterRadius) {
                        cluster.violations.push(violation);
                        // Actualizar centro del cluster (promedio)
                        cluster.lat = cluster.violations.reduce((sum: any, v: any) => sum + v.lat, 0) / cluster.violations.length;
                        cluster.lng = cluster.violations.reduce((sum: any, v: any) => sum + v.lng, 0) / cluster.violations.length;
                        addedToCluster = true;
                        break;
                    }
                }

                if (!addedToCluster) {
                    clusters.push({
                        lat: violation.lat,
                        lng: violation.lng,
                        location: `${violation.lat.toFixed(4)}, ${violation.lng.toFixed(4)}`,
                        violations: [violation]
                    });
                }
            });

            logger.info(`Clusters de episodios creados: ${clusters.length}`);

            // Procesar clusters para obtener estadísticas
            const zonesWithStats = clusters.map(cluster => {
                const graveCount = cluster.violations.filter((v: any) => v.violationType === 'grave').length;
                const moderadaCount = cluster.violations.filter((v: any) => v.violationType === 'moderada').length;
                const leveCount = cluster.violations.filter((v: any) => v.violationType === 'leve').length;
                const totalViolations = graveCount + moderadaCount + leveCount;

                // ✅ CORRECCIÓN: Calcular exceso promedio desde episodios (no desde puntos individuales)
                const avgExcess = totalViolations > 0
                    ? cluster.violations
                        .filter((v: any) => v.violationType !== 'correcto')
                        .reduce((sum: any, v: any) => sum + (v.avgExcess || v.excess || 0), 0) / totalViolations
                    : 0;

                return {
                    lat: cluster.lat,
                    lng: cluster.lng,
                    location: cluster.location,
                    totalViolations,
                    grave: graveCount,
                    moderada: moderadaCount,
                    leve: leveCount,
                    avgExcess: Math.round(avgExcess * 10) / 10,
                    totalEvents: cluster.violations.length
                };
            });

            // Filtrar por tipo de violación si se especifica
            let filteredZones = zonesWithStats.filter(zone => zone.totalViolations > 0);

            if (violationFilter === 'grave') {
                filteredZones = filteredZones.filter(zone => zone.grave > 0);
            } else if (violationFilter === 'moderada') {
                filteredZones = filteredZones.filter(zone => zone.moderada > 0);
            } else if (violationFilter === 'leve') {
                filteredZones = filteredZones.filter(zone => zone.leve > 0);
            } else if (violationFilter === 'correcto') {
                filteredZones = zonesWithStats.filter(zone => zone.totalEvents > 0 && zone.totalViolations === 0);
            }

            // Ordenar por total de violaciones y asignar ranking
            filteredZones.sort((a, b) => b.totalViolations - a.totalViolations);

            const ranking = filteredZones.slice(0, limit).map((zone, index) => ({
                rank: index + 1,
                ...zone
            }));

            logger.info(`Zonas críticas procesadas: ${ranking.length} zonas de ${filteredZones.length} totales`);

            res.json({
                success: true,
                data: {
                    ranking,
                    total: filteredZones.length,
                    filters: {
                        rotativo: rotativoFilter,
                        violationType: violationFilter,
                        limit
                    }
                }
            });

        } catch (error) {
            logger.error('Error obteniendo zonas críticas de velocidad:', error);
            res.status(500).json({
                success: false,
                error: 'Error interno del servidor',
                details: (error as Error).message
            });
        }
    });

export default router;

/**
 * ⚠️ DEPRECATED: Endpoint legacy no usado por el frontend actual.
 * Pendiente de eliminación en una fase futura.
 * Solo accesible por ADMIN si tiene algún uso residual interno del equipo.
 * 
 * Diagnóstico de velocidad con TomTom: muestra puntos speed vs limit
 */
router.get('/diagnostics', async (req, res) => {
    try {
        // ⚠️ DEPRECATED: Usa 'default-org' como fallback (no seguro)
        const organizationId = (req.query.organizationId as string) || 'default-org';
        const from = (req.query.from as string) || (req.query.startDate as string);
        const to = (req.query.to as string) || (req.query.endDate as string);
        const vehicleIds = req.query.vehicleIds ? (req.query.vehicleIds as string).split(',') : undefined;
        const limit = Number.isFinite(parseInt(req.query.limit as string)) ? Math.max(1, parseInt(req.query.limit as string)) : 50;

        // Tomar puntos GPS directamente filtrando por organización (vía relación Session) y rango
        const whereGPS: any = {
            session: {
                organizationId,
                ...(vehicleIds && vehicleIds.length > 0 ? { vehicleId: { in: vehicleIds } } : {})
            }
        };
        if (from && to) {
            const dFrom = new Date(from);
            const dToEx = new Date(to);
            dToEx.setDate(dToEx.getDate() + 1);
            whereGPS.timestamp = { gte: dFrom, lt: dToEx };
        }

        const gpsPoints = await prisma.gpsMeasurement.findMany({
            where: whereGPS,
            select: { timestamp: true, latitude: true, longitude: true, speed: true },
            orderBy: { timestamp: 'asc' },
            take: limit * 10
        });

        const step = Math.max(1, Math.ceil(gpsPoints.length / limit));
        const sample = gpsPoints.filter((_, idx) => idx % step === 0).slice(0, limit);

        const samples: Array<{ ts: string; lat: number; lon: number; speed: number; limit: number; excess: number; source: string }> = [];
        for (const p of sample) {
            let limitVal = 0;
            let source = 'tomtom';
            try {
                const lim = await tomtomSpeedLimitsService.obtenerLimiteVelocidad(p.latitude as number, p.longitude as number);
                limitVal = Number(lim.speedLimit) || 0;
                source = (lim as any).source || 'tomtom';
            } catch (e: any) {
                logger.warn('[Diagnostics] Error TomTom', { error: e?.message });
            }
            const speedVal = Number(p.speed) || 0;
            if (!limitVal || limitVal <= 0) {
                const inPark = isInPark(p.latitude as number, p.longitude as number);
                const rt = getRoadType(speedVal || 0, inPark);
                limitVal = getSpeedLimit('', rt, false, inPark);
                source = 'fallback';
            }
            samples.push({ ts: p.timestamp.toISOString(), lat: p.latitude as number, lon: p.longitude as number, speed: speedVal, limit: limitVal, excess: speedVal - limitVal, source });
        }

        logger.info('[Diagnostics] Muestreados', { totalPointsConsidered: gpsPoints.length, samples: samples.length });
        res.json({ success: true, data: { samples, totalPointsConsidered: gpsPoints.length } });
    } catch (error) {
        logger.error('Error en /api/speed/diagnostics', error);
        res.status(500).json({ success: false, error: 'Error interno en diagnóstico' });
    }
});

/**
 * ⚠️ DEPRECATED: Endpoint legacy no usado por el frontend actual.
 * Pendiente de eliminación en una fase futura.
 * Solo accesible por ADMIN si tiene algún uso residual interno del equipo.
 * 
 * Muestra rápida de puntos GPS con velocidad (Haversine) y límite fallback
 */
router.get('/quick-sample', async (req, res) => {
    try {
        // ⚠️ DEPRECATED: Usa 'default-org' como fallback (no seguro)
        const organizationId = (req.query.organizationId as string) || 'default-org';
        const from = (req.query.from as string) || (req.query.startDate as string);
        const to = (req.query.to as string) || (req.query.endDate as string);
        const vehicleIds = req.query.vehicleIds ? (req.query.vehicleIds as string).split(',') : undefined;
        const limit = Number.isFinite(parseInt(req.query.limit as string)) ? Math.max(1, parseInt(req.query.limit as string)) : 50;

        const whereGPS: any = {
            session: {
                organizationId,
                ...(vehicleIds && vehicleIds.length > 0 ? { vehicleId: { in: vehicleIds } } : {})
            }
        };
        if (from && to) {
            const dFrom = new Date(from);
            const dToEx = new Date(to);
            dToEx.setDate(dToEx.getDate() + 1);
            whereGPS.timestamp = { gte: dFrom, lt: dToEx };
        }

        const gpsPoints = await prisma.gpsMeasurement.findMany({
            where: whereGPS,
            select: { sessionId: true, timestamp: true, latitude: true, longitude: true, speed: true },
            orderBy: { timestamp: 'asc' },
            take: limit * 5
        });

        const toRad = (deg: number) => (deg * Math.PI) / 180;
        const haversineKm = (lat1: number, lon1: number, lat2: number, lon2: number): number => {
            const R = 6371;
            const dLat = toRad(lat2 - lat1);
            const dLon = toRad(lon2 - lon1);
            const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
            const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
            return R * c;
        };

        const out: Array<{ ts: string; lat: number; lon: number; speed: number; limit: number; excess: number; source: string; sid: string }> = [];
        for (let i = 0; i < gpsPoints.length; i++) {
            const p = gpsPoints[i];
            const prev = i > 0 && gpsPoints[i - 1].sessionId === p.sessionId ? gpsPoints[i - 1] : null;
            let speedVal = Number(p.speed) || 0;
            if ((!Number.isFinite(speedVal) || speedVal <= 0 || speedVal > 160) && prev) {
                const dtSec = Math.max(0, Math.floor((new Date(p.timestamp).getTime() - new Date(prev.timestamp).getTime()) / 1000));
                if (dtSec > 0 && dtSec <= 120) {
                    const dKm = haversineKm(prev.latitude as number, prev.longitude as number, p.latitude as number, p.longitude as number);
                    const calcKmh = dKm * (3600 / dtSec);
                    if (Number.isFinite(calcKmh)) speedVal = calcKmh;
                }
            }
            if (!Number.isFinite(speedVal) || speedVal < 0) speedVal = 0;
            let limitVal = 0;
            let source = 'tomtom';
            try {
                const lim = await tomtomSpeedLimitsService.obtenerLimiteVelocidad(p.latitude as number, p.longitude as number);
                limitVal = Number(lim.speedLimit) || 0;
                source = (lim as any).source || 'tomtom';
            } catch (e: any) {
                logger.warn('[QuickSample] Error TomTom', { error: e?.message });
            }
            if (!limitVal || limitVal <= 0) {
                const inPark = isInPark(p.latitude as number, p.longitude as number);
                const rt = getRoadType(speedVal || 0, inPark);
                limitVal = getSpeedLimit('', rt, false, inPark);
                source = 'fallback';
            }
            out.push({ ts: new Date(p.timestamp).toISOString(), lat: p.latitude as number, lon: p.longitude as number, speed: Math.round(speedVal * 10) / 10, limit: limitVal, excess: Math.round((speedVal - limitVal) * 10) / 10, source, sid: p.sessionId });
            if (out.length >= limit) break;
        }

        logger.info('[QuickSample] Respuesta', { totalPoints: gpsPoints.length, returned: out.length });
        res.json({ success: true, data: { sample: out, totalPoints: gpsPoints.length } });
    } catch (error) {
        logger.error('Error en /api/speed/quick-sample', error);
        res.status(500).json({ success: false, error: 'Error interno en quick-sample' });
    }
});

