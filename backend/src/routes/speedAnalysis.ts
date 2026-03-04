import { Router } from 'express';
import { prisma } from '../lib/prisma';
import { authenticate } from '../middleware/auth';
import { unifiedCacheMiddleware } from '../middleware/optimization';
import { requireOrg } from '../middleware/requireOrg';
import { dashboardCache } from '../services/CacheService';
import { localSpeedLimitService } from '../services/LocalSpeedLimitService';
import { agruparPorEpisodios, speedAnalyzer } from '../services/speedAnalyzer';
import { sendError, sendSuccess, sendValidationError } from '../utils/apiResponse';
import { parseDateRangeForFilter } from '../utils/dateFormatters';
import { logger } from '../utils/logger';

const router = Router();

// Interface para exceso de velocidad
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

// Tolerancia de emergencia = 0: NINGÚN exceso de velocidad está justificado
// Incluso con rotativo encendido, superar el límite es infracción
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
    source?: string;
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
    // Tolerancia = 0: ningún exceso está justificado (siempre será 0)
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

// Función para clasificar exceso (MANDAMIENTO M6.2)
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

// ✅ MEJORA: Usar geocercas de BD en lugar de parques hardcodeados
// Cache de geocercas por organización para evitar consultas repetitivas
const geofenceCacheByOrg = new Map<string, {
    parques: Array<{ lat: number; lon: number; radius: number }>;
    timestamp: number;
}>();
const GEOFENCE_CACHE_TTL = 5 * 60 * 1000; // 5 minutos

/**
 * Obtiene los parques de la BD para una organización
 */
async function getParksFromDB(organizationId: string): Promise<Array<{ lat: number; lon: number; radius: number }>> {
    const now = Date.now();
    const cached = geofenceCacheByOrg.get(organizationId);

    if (cached && now - cached.timestamp < GEOFENCE_CACHE_TTL) {
        return cached.parques;
    }

    try {
        const geofences = await prisma.geofence.findMany({
            where: {
                organizationId,
                enabled: true,
                OR: [
                    { tag: { startsWith: 'PARQUE', mode: 'insensitive' } },
                    { tag: { equals: 'TALLER', mode: 'insensitive' } }
                ]
            },
            select: {
                geometryCenter: true,
                geometryRadius: true,
                type: true
            }
        });

        const parques: Array<{ lat: number; lon: number; radius: number }> = [];

        for (const gf of geofences) {
            if (gf.type === 'CIRCLE' && gf.geometryCenter && gf.geometryRadius) {
                const center = gf.geometryCenter as { lat?: number; lng?: number };
                if (center.lat && center.lng) {
                    parques.push({
                        lat: center.lat,
                        lon: center.lng,
                        // Convertir metros a grados (aproximación)
                        radius: gf.geometryRadius / 111320
                    });
                }
            }
        }

        geofenceCacheByOrg.set(organizationId, { parques, timestamp: now });
        logger.debug(`Geocercas (parques/talleres) cargadas para org ${organizationId}: ${parques.length}`);

        return parques;
    } catch (error) {
        logger.warn(`Error cargando geocercas para org ${organizationId}:`, error);
        return [];
    }
}

/**
 * Versión asíncrona que usa geocercas de BD
 */
async function isInParkAsync(lat: number, lng: number, organizationId: string): Promise<boolean> {
    const parks = await getParksFromDB(organizationId);

    if (parks.length === 0) {
        // Fallback: sin geocercas configuradas, no está en parque
        return false;
    }

    return parks.some(park => {
        const distance = Math.sqrt(
            Math.pow(lat - park.lat, 2) + Math.pow(lng - park.lon, 2)
        );
        return distance < park.radius;
    });
}

/**
 * Versión síncrona con fallback (DEPRECATED - usar isInParkAsync cuando sea posible)
 * Solo para compatibilidad con código existente donde no hay organizationId disponible
 */
function isInPark(lat: number, lng: number): boolean {
    // Sin organizationId, no podemos verificar geocercas
    // Retornamos false para evitar filtrar datos incorrectamente
    logger.warn('isInPark llamado sin organizationId - usando fallback que retorna false');
    return false;
}

/** Default limit for violations list in bootstrap/summary response */
const DEFAULT_VIOLATIONS_LIMIT = 1000;
/** Default limit for critical zones ranking */
const DEFAULT_ZONES_LIMIT = 10;

/**
 * Builds critical zones ranking from a list of SpeedViolations (clustering by proximity).
 * Used by GET /critical-zones and GET /summary.
 */
function buildRankingFromViolations(
    filteredViolations: SpeedViolation[],
    limit: number,
    violationFilter: string
): Array<{ rank: number; lat: number; lng: number; location: string; totalViolations: number; grave: number; moderada: number; leve: number; avgExcess: number; totalEvents: number; firstDate?: string; firstTime?: string; vehicleId?: string; vehicleName?: string }> {
    const clusterRadius = 0.01; // ~1km in degrees
    const clusters: Array<{ lat: number; lng: number; location: string; violations: SpeedViolation[] }> = [];

    filteredViolations.forEach((violation: SpeedViolation) => {
        let addedToCluster = false;
        for (const cluster of clusters) {
            const distance = Math.sqrt(
                Math.pow(violation.lat - cluster.lat, 2) +
                Math.pow(violation.lng - cluster.lng, 2)
            );
            if (distance < clusterRadius) {
                cluster.violations.push(violation);
                cluster.lat = cluster.violations.reduce((sum, v) => sum + v.lat, 0) / cluster.violations.length;
                cluster.lng = cluster.violations.reduce((sum, v) => sum + v.lng, 0) / cluster.violations.length;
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

    const zonesWithStats = clusters.map(cluster => {
        const graveCount = cluster.violations.filter(v => v.violationType === 'grave').length;
        const moderadaCount = cluster.violations.filter(v => v.violationType === 'moderada').length;
        const leveCount = cluster.violations.filter(v => v.violationType === 'leve').length;
        const totalViolations = graveCount + moderadaCount + leveCount;
        const avgExcess = totalViolations > 0
            ? cluster.violations
                .filter(v => v.violationType !== 'correcto')
                .reduce((sum, v) => sum + (v.excess || 0), 0) / totalViolations
            : 0;
        const firstViolation = cluster.violations[0];
        const firstTimestamp = firstViolation?.timestamp ? new Date(firstViolation.timestamp) : null;
        const firstDate = firstTimestamp && !isNaN(firstTimestamp.getTime())
            ? firstTimestamp.toISOString().slice(0, 10)
            : undefined;
        const firstTime = firstTimestamp && !isNaN(firstTimestamp.getTime())
            ? firstTimestamp.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit', hour12: false })
            : undefined;
        return {
            lat: cluster.lat,
            lng: cluster.lng,
            location: cluster.location,
            totalViolations,
            grave: graveCount,
            moderada: moderadaCount,
            leve: leveCount,
            avgExcess: Math.round(avgExcess * 10) / 10,
            totalEvents: cluster.violations.length,
            firstDate,
            firstTime,
            vehicleId: firstViolation?.vehicleId,
            vehicleName: firstViolation?.vehicleName
        };
    });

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
    filteredZones.sort((a, b) => b.totalViolations - a.totalViolations);
    return filteredZones.slice(0, limit).map((zone, index) => ({ rank: index + 1, ...zone }));
}

/**
 * GET /api/speed/violations
 * Obtiene violaciones de velocidad con clasificación DGT
 * ACTUALIZADO: Usa speedAnalyzer con límites correctos para camiones
 * ✅ CHATGPT P0 CRÍTICO: Validar organizationId antes de procesar
 */
router.get('/violations',
    authenticate,
    requireOrg,
    unifiedCacheMiddleware,
    async (req, res) => {
        const t0 = Date.now();
        try {
            // ✅ DEBUG: Log de parámetros recibidos
            logger.info('🔍 SPEED VIOLATIONS - Petición recibida', {
                query: req.query,
                forceRefresh: req.query.forceRefresh,
                refresh: req.query.refresh,
                vehicleIds: req.query.vehicleIds,
                startDate: req.query.startDate,
                endDate: req.query.endDate
            });

            const organizationId = (req as any).orgId || (req as any).user?.organizationId;

            if (!organizationId) {
                logger.error('❌ Organization ID not found in speed violations endpoint');
                return sendValidationError(res, 'Organization ID required');
            }
            // Aceptar ambos formatos: from/to y startDate/endDate
            const from = (req.query.from as string) || (req.query.startDate as string);
            const to = (req.query.to as string) || (req.query.endDate as string);
            const { dateFrom, dateToExclusive } = parseDateRangeForFilter(from, to);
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

            logger.info('Obteniendo excesos de velocidad', { organizationId, from, to, filters });

            const baseViolationWhere: any = {
                organizationId
            };

            // ✅ CORRECCIÓN: Incluir todo el día final (hasta 23:59:59.999)
            // Usar UTC explícitamente para evitar problemas de zona horaria
            if (dateFrom) {
                baseViolationWhere.timestamp = Object.assign(baseViolationWhere.timestamp || {}, { gte: dateFrom });
            }
            if (dateToExclusive) {
                // dateToExclusive ya es el día siguiente a las 00:00:00 UTC
                baseViolationWhere.timestamp = Object.assign(baseViolationWhere.timestamp || {}, { lt: dateToExclusive });
            }
            if (filters.vehicleIds && filters.vehicleIds.length > 0) {
                baseViolationWhere.vehicleId = { in: filters.vehicleIds };
            }
            // ✅ Aplicar filtro de rotativo en la consulta a BD (Con Rotativo / Sin Rotativo)
            if (filters.rotativoFilter && filters.rotativoFilter !== 'all') {
                baseViolationWhere.rotativoOn = filters.rotativoFilter === 'on';
            }
            // Plan PR4: Por defecto solo CONFIRMED; ?includeAudit=true incluye NOT_CONFIRMED/REJECTED
            if (req.query.includeAudit !== 'true') {
                baseViolationWhere.AND = baseViolationWhere.AND || [];
                baseViolationWhere.AND.push({
                    OR: [{ confirmationStatus: 'CONFIRMED' }, { confirmationStatus: null }]
                });
            }

            logger.debug(`Filtros de fecha aplicados:`, {
                dateFrom: dateFrom?.toISOString(),
                dateToExclusive: dateToExclusive?.toISOString(),
                hasDateFilter: !!dateFrom || !!dateToExclusive
            });

            // ✅ OPTIMIZACIÓN CRÍTICA: SIEMPRE usar datos guardados si existen
            // Solo recalcular en tiempo real si:
            // 1. No hay datos guardados Y se solicita explícitamente
            // 2. Se solicita forceRefresh explícitamente

            logger.info('🔍 SPEED VIOLATIONS DEBUG - baseViolationWhere:', JSON.stringify(baseViolationWhere, null, 2));
            logger.info('🔍 SPEED VIOLATIONS DEBUG - dateFrom:', dateFrom?.toISOString(), 'dateToExclusive:', dateToExclusive?.toISOString());
            logger.info('🔍 SPEED VIOLATIONS DEBUG - from string:', from, 'to string:', to);

            const tBeforeDb = Date.now();
            const storedViolations = await prisma.speedViolation.findMany({
                where: baseViolationWhere,
                orderBy: { timestamp: 'asc' },
                select: {
                    id: true,
                    sessionId: true,
                    vehicleId: true,
                    organizationId: true,
                    timestamp: true,
                    lat: true,
                    lon: true,
                    speed: true,
                    speedLimit: true,
                    excess: true,
                    violationType: true,
                    roadType: true,
                    source: true,
                    confidence: true,
                    rotativoOn: true,
                    inPark: true,
                    createdAt: true,
                    startTime: true,
                    endTime: true
                }
            });
            const timeDbMs = Date.now() - tBeforeDb;

            logger.info(`🔍 SPEED VIOLATIONS DEBUG - storedViolations found: ${storedViolations.length}`);

            // ✅ DIAGNÓSTICO: Verificar total de violaciones sin filtro de fecha
            if (storedViolations.length > 0) {
                const totalViolations = await prisma.speedViolation.count({
                    where: { organizationId }
                });
                logger.info(`Violaciones encontradas: ${storedViolations.length} (Total en BD: ${totalViolations})`, {
                    hasDateFilter: !!dateFrom || !!dateToExclusive,
                    dateFrom: dateFrom?.toISOString(),
                    dateToExclusive: dateToExclusive?.toISOString()
                });
            } else {
                // Debug: verificar qué hay sin filtros de fecha
                const violationsWithoutDateFilter = await prisma.speedViolation.count({
                    where: {
                        organizationId,
                        vehicleId: filters.vehicleIds && filters.vehicleIds.length > 0 ? { in: filters.vehicleIds } : undefined
                    }
                });
                logger.info(`🔍 SPEED VIOLATIONS DEBUG - violations without date filter: ${violationsWithoutDateFilter}`);

                // ✅ DIAGNÓSTICO: Verificar timestamps de violaciones existentes
                if (violationsWithoutDateFilter > 0) {
                    const sampleViolations = await prisma.speedViolation.findMany({
                        where: {
                            organizationId,
                            vehicleId: filters.vehicleIds && filters.vehicleIds.length > 0 ? { in: filters.vehicleIds } : undefined
                        },
                        select: { timestamp: true },
                        orderBy: { timestamp: 'desc' },
                        take: 5
                    });
                    logger.info(`🔍 SPEED VIOLATIONS DEBUG - Sample timestamps:`, {
                        samples: sampleViolations.map(v => v.timestamp.toISOString()),
                        dateFrom: dateFrom?.toISOString(),
                        dateToExclusive: dateToExclusive?.toISOString()
                    });
                }
            }

            // ✅ CORRECCIÓN: Usar datos guardados SIEMPRE que existan (a menos que se solicite forceRefresh)
            const shouldUseStoredData = storedViolations.length > 0 && req.query.forceRefresh !== 'true';

            if (shouldUseStoredData) {
                logger.info('Violaciones recuperadas desde speed_violations', {
                    count: storedViolations.length,
                    vehicleIds: filters.vehicleIds,
                    dateFrom: dateFrom?.toISOString(),
                    dateToExclusive: dateToExclusive?.toISOString(),
                    sampleViolations: storedViolations.slice(0, 3).map(v => ({
                        id: v.id,
                        vehicleId: v.vehicleId,
                        timestamp: v.timestamp.toISOString(),
                        speed: v.speed,
                        violationType: v.violationType
                    }))
                });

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
                    rotativoOn: v.rotativoOn ?? false,
                    inPark: v.inPark ?? false,
                    roadType: (v.roadType && isRoadTypeCode(v.roadType)) ? v.roadType as RoadTypeCode : 'RESTO_VIAS_FUERA_POBLADO',
                    excess: v.excess ?? 0,
                    source: (v as any).source
                }));

                // Si las violaciones ya están almacenadas como episodios (startTime/endTime), mapear directamente
                const firstStored = storedViolations[0] as { startTime?: Date | null; endTime?: Date | null };
                const isEpisodeFormat = firstStored?.startTime && firstStored?.endTime;

                let episodiosFromStored: Array<{
                    id: string;
                    vehicleId: string;
                    sessionId: string;
                    startTime: Date;
                    endTime: Date;
                    durationSeconds: number;
                    lat: number;
                    lon: number;
                    maxExcess: number;
                    maxSpeed: number;
                    avgExcess: number;
                    avgSpeed: number;
                    speedLimit: number;
                    severidad: 'GRAVE' | 'MODERADA' | 'LEVE';
                    violationType: 'grave' | 'moderada' | 'leve';
                    rotativoOn: boolean;
                    tipoVia: string;
                    totalViolations: number;
                    distanceKm: number;
                    limitSource?: string;
                }>;

                if (isEpisodeFormat) {
                    episodiosFromStored = storedViolations
                        .filter((v: any) => v.startTime && v.endTime)
                        .map((v: any) => {
                            const start = v.startTime instanceof Date ? v.startTime : new Date(v.startTime);
                            const end = v.endTime instanceof Date ? v.endTime : new Date(v.endTime);
                            const durationSeconds = Math.round((end.getTime() - start.getTime()) / 1000);
                            return {
                                id: v.id,
                                vehicleId: v.vehicleId,
                                sessionId: v.sessionId,
                                startTime: start,
                                endTime: end,
                                durationSeconds,
                                lat: v.lat,
                                lon: v.lon,
                                maxExcess: v.excess ?? 0,
                                maxSpeed: v.speed ?? 0,
                                avgExcess: v.excess ?? 0,
                                avgSpeed: v.speed ?? 0,
                                speedLimit: v.speedLimit ?? 0,
                                severidad: v.violationType === 'grave' ? 'GRAVE' as const : v.violationType === 'moderada' ? 'MODERADA' as const : 'LEVE' as const,
                                violationType: (v.violationType as 'grave' | 'moderada' | 'leve') ?? 'leve',
                                rotativoOn: v.rotativoOn ?? false,
                                tipoVia: v.roadType ?? 'RESTO_VIAS_FUERA_POBLADO',
                                totalViolations: 1,
                                distanceKm: 0,
                                limitSource: v.source
                            };
                        });
                    logger.info(`Violaciones en formato episodio: ${episodiosFromStored.length} (mapeo directo)`);
                } else {
                    // Convertir SpeedViolation a ExcesoVelocidad para poder agrupar (formato legacy punto a punto)
                    const excesosFromStored = baseViolations
                        .filter(v => !isNaN(new Date(v.timestamp).getTime()))
                        .map(v => {
                            const timestamp = new Date(v.timestamp);
                            return {
                                lat: v.lat,
                                lon: v.lng,
                                velocidad: v.speed ?? 0,
                                limite: v.speedLimit ?? 0,
                                exceso: v.excess ?? 0,
                                porcentajeExceso: v.speedLimit && v.speedLimit > 0 ? ((v.excess ?? 0) / v.speedLimit) * 100 : 0,
                                tipoVia: (v.roadType && isRoadTypeCode(v.roadType)) ? v.roadType as any : 'RESTO_VIAS_FUERA_POBLADO',
                                rotativoOn: v.rotativoOn ?? false,
                                justificado: false,
                                severidad: v.violationType === 'grave' ? 'GRAVE' as const : v.violationType === 'moderada' ? 'MODERADA' as const : 'LEVE' as const,
                                timestamp,
                                vehicleId: v.vehicleId,
                                sessionId: v.sessionId || '',
                                limitSource: (v.source as 'osm' | 'heuristic' | 'default' | 'fallback') ?? 'fallback'
                            };
                        });
                    episodiosFromStored = agruparPorEpisodios(excesosFromStored, 10, { minDurationSeconds: 0, minPoints: 0 });
                    logger.info(`Episodios generados desde cache: ${episodiosFromStored.length} (de ${baseViolations.length} violaciones legacy)`);
                }

                // ✅ DIAGNÓSTICO: Verificar clasificación de episodios
                const episodiosGraves = episodiosFromStored.filter(e => e.violationType === 'grave').length;
                const episodiosModeradas = episodiosFromStored.filter(e => e.violationType === 'moderada').length;
                const episodiosLeves = episodiosFromStored.filter(e => e.violationType === 'leve').length;
                logger.info(`📊 Clasificación de episodios: ${episodiosGraves} graves, ${episodiosModeradas} moderadas, ${episodiosLeves} leves`);

                // Pre-cargar parques de la BD para verificación síncrona
                const parksFromDB = await getParksFromDB(organizationId);
                const checkInParkSync = (lat: number, lon: number): boolean => {
                    return parksFromDB.some(park => {
                        const distance = Math.sqrt(Math.pow(lat - park.lat, 2) + Math.pow(lon - park.lon, 2));
                        return distance < park.radius;
                    });
                };

                // Convertir episodios de vuelta a SpeedViolation para compatibilidad
                const violationsFromEpisodios: SpeedViolation[] = episodiosFromStored
                    .filter(episodio => episodio.startTime) // Filtrar episodios sin startTime
                    .map(episodio => ({
                        id: episodio.id,
                        sessionId: episodio.sessionId,
                        vehicleId: episodio.vehicleId,
                        vehicleName: vehicleNameMap.get(episodio.vehicleId) || episodio.vehicleId,
                        timestamp: episodio.startTime ? episodio.startTime.toISOString() : new Date().toISOString(),
                        lat: episodio.lat,
                        lng: episodio.lon,
                        speed: episodio.maxSpeed ?? 0,
                        speedLimit: episodio.speedLimit ?? 0,
                        violationType: episodio.violationType ?? 'correcto',
                        rotativoOn: episodio.rotativoOn ?? false,
                        inPark: checkInParkSync(episodio.lat, episodio.lon),
                        roadType: isRoadTypeCode(episodio.tipoVia) ? episodio.tipoVia : 'RESTO_VIAS_FUERA_POBLADO',
                        excess: episodio.maxExcess ?? 0,
                        // Información adicional del episodio
                        durationSeconds: episodio.durationSeconds,
                        distanceKm: episodio.distanceKm,
                        totalViolations: episodio.totalViolations,
                        avgExcess: episodio.avgExcess,
                        avgSpeed: episodio.avgSpeed
                    } as any));

                logger.info('🔍 SPEED VIOLATIONS DEBUG - Applying filters', {
                    totalViolations: violationsFromEpisodios.length,
                    filters,
                    firstViolation: violationsFromEpisodios[0] ? {
                        id: violationsFromEpisodios[0].id,
                        vehicleId: violationsFromEpisodios[0].vehicleId,
                        violationType: violationsFromEpisodios[0].violationType,
                        rotativoOn: violationsFromEpisodios[0].rotativoOn,
                        inPark: violationsFromEpisodios[0].inPark
                    } : null
                });

                const filteredViolations = applyViolationFilters(violationsFromEpisodios, filters);
                const statsFromStored = buildStats(filteredViolations);
                const summaryFromStored = buildSummary(violationsFromEpisodios, filteredViolations);

                logger.info('🔍 SPEED VIOLATIONS DEBUG - After filtering', {
                    totalAfterFilter: filteredViolations.length,
                    stats: statsFromStored,
                    summary: summaryFromStored
                });

                logger.info('🔍 SPEED VIOLATIONS DEBUG - Sending response', {
                    totalViolations: filteredViolations.length,
                    totalBeforeFilter: violationsFromEpisodios.length,
                    filtersApplied: filters,
                    sampleViolations: filteredViolations.slice(0, 3).map(v => ({
                        id: v.id,
                        vehicleId: v.vehicleId,
                        timestamp: v.timestamp,
                        speed: v.speed,
                        violationType: v.violationType
                    }))
                });

                res.setHeader('X-Time-DB-ms', String(timeDbMs));
                res.setHeader('X-Time-Total-ms', String(Date.now() - t0));
                return sendSuccess(res, {
                    violations: filteredViolations,
                    stats: statsFromStored,
                    filters,
                    summary: summaryFromStored,
                    diagnostics: undefined
                });
            }

            // ✅ ADVERTENCIA: Solo recalcular si no hay datos guardados o si se solicita explícitamente
            if (storedViolations.length === 0) {
                logger.warn('⚠️ No hay violaciones guardadas en BD. Recalculando en tiempo real (esto puede tardar varios minutos)...', { organizationId, from, to });
                logger.warn('💡 RECOMENDACIÓN: Ejecutar post-procesamiento para guardar violaciones y acelerar futuras consultas');
            } else {
                logger.info('🔄 forceRefresh activo, recalculando violaciones (esto puede tardar varios minutos)...', { organizationId, from, to });
            }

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
                res.setHeader('X-Time-DB-ms', String(timeDbMs));
                res.setHeader('X-Time-Total-ms', String(Date.now() - t0));
                return sendSuccess(res, {
                    violations: [],
                    stats: { total: 0, graves: 0, moderadas: 0, leves: 0, correctos: 0, withRotativo: 0, withoutRotativo: 0, avgSpeedExcess: 0 },
                    filters,
                    summary: { velocidad_maxima: 0, velocidad_promedio: 0, excesos_totales: 0, excesos_graves: 0, excesos_justificados: 0 },
                    diagnostics: []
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

            // Pre-cargar parques de la BD para verificación síncrona
            const parksForRecalc = await getParksFromDB(organizationId);
            const checkInParkSyncRecalc = (lat: number, lon: number): boolean => {
                return parksForRecalc.some(park => {
                    const distance = Math.sqrt(Math.pow(lat - park.lat, 2) + Math.pow(lon - park.lon, 2));
                    return distance < park.radius;
                });
            };

            const speedViolations: SpeedViolation[] = episodios
                .filter(episodio => {
                    return isWithinMadridBounds(episodio.lat, episodio.lon) && episodio.startTime;
                })
                .map(episodio => {
                    const inPark = checkInParkSyncRecalc(episodio.lat, episodio.lon);
                    const roadType = isRoadTypeCode(episodio.tipoVia) ? episodio.tipoVia : 'RESTO_VIAS_FUERA_POBLADO';

                    return {
                        id: episodio.id,
                        sessionId: episodio.sessionId,
                        vehicleId: episodio.vehicleId,
                        vehicleName: vehiculosMap.get(episodio.vehicleId) || episodio.vehicleId,
                        timestamp: episodio.startTime ? episodio.startTime.toISOString() : new Date().toISOString(), // Usar startTime del episodio
                        lat: episodio.lat, // Ubicación del máximo exceso
                        lng: episodio.lon,
                        speed: episodio.maxSpeed ?? 0, // Velocidad máxima del episodio
                        speedLimit: episodio.speedLimit ?? 0,
                        violationType: episodio.violationType ?? 'correcto',
                        rotativoOn: episodio.rotativoOn ?? false,
                        inPark,
                        roadType,
                        excess: episodio.maxExcess ?? 0, // Máximo exceso del episodio
                        // Información adicional del episodio (startTime/endTime para reporte organizacional preciso)
                        startTime: episodio.startTime,
                        endTime: episodio.endTime,
                        durationSeconds: episodio.durationSeconds,
                        distanceKm: episodio.distanceKm,
                        totalViolations: episodio.totalViolations,
                        avgExcess: episodio.avgExcess,
                        avgSpeed: episodio.avgSpeed,
                        limitSource: episodio.limitSource // Para auditoría ante reclamaciones
                    } as any; // Usar 'as any' para incluir campos adicionales
                });

            logger.info(`Excesos convertidos (filtrados por rango): ${speedViolations.length}`);

            if (speedViolations.length > 0) {
                try {
                    await prisma.speedViolation.deleteMany({
                        where: {
                            organizationId,
                            ...(filters.vehicleIds && filters.vehicleIds.length > 0 ? { vehicleId: { in: filters.vehicleIds } } : {}),
                            ...(dateFrom ? { timestamp: { gte: dateFrom } } : {}),
                            ...(dateToExclusive ? { timestamp: Object.assign({}, dateFrom ? { gte: dateFrom } : {}, { lt: dateToExclusive }) } : {})
                        }
                    });

                    await prisma.speedViolation.createMany({
                        data: speedViolations.map(v => {
                            const limitSource = (v as { limitSource?: string }).limitSource ?? 'unknown';
                            const startTime = (v as { startTime?: Date }).startTime;
                            const endTime = (v as { endTime?: Date }).endTime;
                            return {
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
                                confidence: limitSource === 'osm' ? 'high' : limitSource === 'heuristic' ? 'medium' : 'low',
                                source: limitSource,
                                startTime: startTime ?? new Date(v.timestamp),
                                endTime: endTime ?? new Date(v.timestamp)
                            };
                        }),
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
                // Usar dateFrom/dateToExclusive del scope (parseDateRangeForFilter) para consistencia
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
                            const lim = await localSpeedLimitService.obtenerLimiteVelocidad(
                                p.latitude as number,
                                p.longitude as number,
                                Number(p.speed) || undefined
                            );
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

            res.setHeader('X-Time-DB-ms', String(timeDbMs));
            res.setHeader('X-Time-Total-ms', String(Date.now() - t0));
            sendSuccess(res, {
                violations: filteredViolations,
                stats,
                filters,
                summary,
                diagnostics
            });

        } catch (error) {
            const orgId = (req as any).orgId || (req as any).user?.organizationId;
            logger.error('Error obteniendo violaciones de velocidad:', {
                error: error instanceof Error ? error.message : String(error),
                stack: error instanceof Error ? error.stack : undefined,
                organizationId: orgId,
                query: req.query
            });
            res.setHeader('X-Time-Total-ms', String(Date.now() - t0));
            sendError(res, error instanceof Error ? error.message : String(error), 500, 'SPEED_VIOLATIONS_ERROR');
        }
    });

/**
 * GET /api/speed/summary
 * Bootstrap: una sola respuesta con violations (limitadas), stats, summary y criticalZones.
 * Misma clave de caché que violations (orgId + filtros). Incluye limit/offset para violations.
 */
router.get('/summary',
    authenticate,
    requireOrg,
    unifiedCacheMiddleware,
    async (req, res) => {
        const t0 = Date.now();
        try {
            const organizationId = (req as any).orgId || (req as any).user?.organizationId;
            if (!organizationId) {
                logger.error('❌ Organization ID not found in speed summary endpoint');
                return sendValidationError(res, 'Organization ID required');
            }
            const from = (req.query.from as string) || (req.query.startDate as string);
            const to = (req.query.to as string) || (req.query.endDate as string);
            const { dateFrom, dateToExclusive } = parseDateRangeForFilter(from, to);
            const normalizeRoadTypeQuery = (value: unknown): 'all' | RoadTypeCode => {
                if (typeof value !== 'string') return 'all';
                const upper = (value as string).toUpperCase();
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
            const limitNum = Math.min(parseInt(req.query.limit as string) || DEFAULT_VIOLATIONS_LIMIT, 5000);
            const offsetNum = Math.max(0, parseInt(req.query.offset as string) || 0);
            const zonesLimitNum = parseInt(req.query.zonesLimit as string) || DEFAULT_ZONES_LIMIT;

            const baseViolationWhere: any = { organizationId };
            if (dateFrom) {
                baseViolationWhere.timestamp = Object.assign(baseViolationWhere.timestamp || {}, { gte: dateFrom });
            }
            if (dateToExclusive) {
                baseViolationWhere.timestamp = Object.assign(baseViolationWhere.timestamp || {}, { lt: dateToExclusive });
            }
            if (filters.vehicleIds && filters.vehicleIds.length > 0) {
                baseViolationWhere.vehicleId = { in: filters.vehicleIds };
            }
            if (filters.rotativoFilter && filters.rotativoFilter !== 'all') {
                baseViolationWhere.rotativoOn = filters.rotativoFilter === 'on';
            }
            if (req.query.includeAudit !== 'true') {
                baseViolationWhere.AND = baseViolationWhere.AND || [];
                baseViolationWhere.AND.push({
                    OR: [{ confirmationStatus: 'CONFIRMED' }, { confirmationStatus: null }]
                });
            }

            const tDb = Date.now();
            const storedViolations = await prisma.speedViolation.findMany({
                where: baseViolationWhere,
                orderBy: { timestamp: 'asc' },
                select: {
                    id: true, sessionId: true, vehicleId: true, organizationId: true, timestamp: true,
                    lat: true, lon: true, speed: true, speedLimit: true, excess: true, violationType: true,
                    roadType: true, source: true, confidence: true, rotativoOn: true, inPark: true, createdAt: true,
                    startTime: true, endTime: true
                }
            });
            const timeDb = Date.now() - tDb;

            const shouldUseStored = storedViolations.length > 0 && req.query.forceRefresh !== 'true';
            if (!shouldUseStored) {
                res.setHeader('X-Time-DB-ms', String(timeDb));
                res.setHeader('X-Time-Total-ms', String(Date.now() - t0));
                return sendSuccess(res, {
                    violations: [],
                    stats: { total: 0, graves: 0, moderadas: 0, leves: 0, correctos: 0, withRotativo: 0, withoutRotativo: 0, avgSpeedExcess: 0 },
                    summary: { velocidad_maxima: 0, velocidad_promedio: 0, excesos_totales: 0, excesos_graves: 0, excesos_justificados: 0 },
                    criticalZones: [],
                    totalViolations: 0,
                    filters
                });
            }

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
                rotativoOn: v.rotativoOn ?? false,
                inPark: v.inPark ?? false,
                roadType: (v.roadType && isRoadTypeCode(v.roadType)) ? v.roadType as RoadTypeCode : 'RESTO_VIAS_FUERA_POBLADO',
                excess: v.excess ?? 0
            }));

            const excesosFromStored = baseViolations
                .filter(v => !isNaN(new Date(v.timestamp).getTime()))
                .map(v => {
                    const timestamp = new Date(v.timestamp);
                    return {
                        lat: v.lat, lon: v.lng, velocidad: v.speed ?? 0, limite: v.speedLimit ?? 0, exceso: v.excess ?? 0,
                        porcentajeExceso: v.speedLimit && v.speedLimit > 0 ? ((v.excess ?? 0) / v.speedLimit) * 100 : 0,
                        tipoVia: (v.roadType && isRoadTypeCode(v.roadType)) ? v.roadType as any : 'RESTO_VIAS_FUERA_POBLADO',
                        rotativoOn: v.rotativoOn ?? false, justificado: false,
                        severidad: v.violationType === 'grave' ? 'GRAVE' as const : v.violationType === 'moderada' ? 'MODERADA' as const : 'LEVE' as const,
                        timestamp, vehicleId: v.vehicleId, sessionId: v.sessionId || ''
                    };
                });
            // ✅ Usar minDurationSeconds:0, minPoints:0: las violaciones guardadas son ya puntos representativos de episodios;
            // re-agrupar con minPoints=5 filtraría todo (cada fila = 1 punto → episodios de 1 punto descartados)
            const episodiosFromStored = agruparPorEpisodios(excesosFromStored, 10, { minDurationSeconds: 0, minPoints: 0 });
            const parksFromDB = await getParksFromDB(organizationId);
            const checkInParkSync = (lat: number, lon: number): boolean =>
                parksFromDB.some(p => Math.sqrt(Math.pow(lat - p.lat, 2) + Math.pow(lon - p.lon, 2)) < p.radius);

            const violationsFromEpisodios: SpeedViolation[] = episodiosFromStored
                .filter(ep => ep.startTime)
                .map(ep => ({
                    id: ep.id,
                    sessionId: ep.sessionId,
                    vehicleId: ep.vehicleId,
                    vehicleName: vehicleNameMap.get(ep.vehicleId) || ep.vehicleId,
                    timestamp: ep.startTime ? ep.startTime.toISOString() : new Date().toISOString(),
                    lat: ep.lat,
                    lng: ep.lon,
                    speed: ep.maxSpeed ?? 0,
                    speedLimit: ep.speedLimit ?? 0,
                    violationType: ep.violationType ?? 'correcto',
                    rotativoOn: ep.rotativoOn ?? false,
                    inPark: checkInParkSync(ep.lat, ep.lon),
                    roadType: isRoadTypeCode(ep.tipoVia) ? ep.tipoVia : 'RESTO_VIAS_FUERA_POBLADO',
                    excess: ep.maxExcess ?? 0
                } as SpeedViolation));

            const filteredViolations = applyViolationFilters(violationsFromEpisodios, filters);
            const statsFromStored = buildStats(filteredViolations);
            const summaryFromStored = buildSummary(violationsFromEpisodios, filteredViolations);

            const tRanking = Date.now();
            const ranking = buildRankingFromViolations(filteredViolations, zonesLimitNum, filters.violationFilter || 'all');
            const timeRanking = Date.now() - tRanking;

            const violationsForResponse = filteredViolations.slice(offsetNum, offsetNum + limitNum);
            res.setHeader('X-Time-DB-ms', String(timeDb));
            res.setHeader('X-Time-Stats-ms', String(Date.now() - tDb - timeDb));
            res.setHeader('X-Time-Ranking-ms', String(timeRanking));
            res.setHeader('X-Time-Total-ms', String(Date.now() - t0));

            return sendSuccess(res, {
                violations: violationsForResponse,
                stats: statsFromStored,
                summary: summaryFromStored,
                criticalZones: ranking,
                totalViolations: filteredViolations.length,
                filters
            });
        } catch (error) {
            logger.error('Error en GET /api/speed/summary:', error);
            res.setHeader('X-Time-Total-ms', String(Date.now() - t0));
            sendError(res, error instanceof Error ? error.message : String(error), 500, 'SPEED_SUMMARY_ERROR');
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
router.get('/statistics', authenticate, requireOrg, async (req, res) => {
    try {
        // ✅ SEGURIDAD: Usar organizationId validado por middleware requireOrg
        const organizationId = (req as any).orgId || (req as any).user?.organizationId;
        if (!organizationId) {
            logger.error('❌ Organization ID not found in /statistics');
            return sendValidationError(res, 'Organization ID required');
        }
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
            const { dateFrom, dateToExclusive } = parseDateRangeForFilter(startDate, endDate);
            if (dateFrom && dateToExclusive) {
                whereConditions.timestamp = {
                    gte: dateFrom,
                    lt: dateToExclusive
                };
            }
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

        sendSuccess(res, {
            statistics: result,
            totalVehicles: vehicles.length,
            filters: { vehicleId, startDate, endDate }
        });

    } catch (error) {
        logger.error('Error obteniendo estadísticas de velocidad:', error);
        sendError(res, (error as Error).message || 'Error interno del servidor', 500, 'SPEED_STATISTICS_ERROR');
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
    requireOrg,
    unifiedCacheMiddleware,
    async (req, res) => {
        const t0 = Date.now();
        try {
            const organizationId = (req as any).orgId || (req as any).user?.organizationId;

            if (!organizationId) {
                logger.error('❌ Organization ID not found in speed critical-zones endpoint');
                return sendValidationError(res, 'Organization ID required');
            }
            const limit = parseInt(req.query.limit as string) || 10;
            const rotativoFilter = req.query.rotativoOn as string || 'all';
            const violationFilter = req.query.violationType as string || 'all';
            const vehicleIds = req.query.vehicleIds ? (req.query.vehicleIds as string).split(',') : undefined;
            const startDate = req.query.startDate as string;
            const endDate = req.query.endDate as string;

            logger.info('Obteniendo zonas críticas de velocidad (usando episodios)', { organizationId, limit });

            // ✅ CORRECCIÓN CRÍTICA: Usar los mismos filtros que /violations (parseDateRangeForFilter → Madrid para un día)
            const from = startDate;
            const to = endDate;
            const { dateFrom, dateToExclusive } = parseDateRangeForFilter(from, to);

            const filters: SpeedFilters = {
                rotativoFilter: rotativoFilter as any || 'all',
                violationFilter: violationFilter as any || 'all',
                vehicleIds: vehicleIds,
                startDate: from,
                endDate: to
            };

            // ✅ OPTIMIZACIÓN CRÍTICA: Usar datos guardados en speed_violations (igual que /violations)
            const baseViolationWhere: any = {
                organizationId
            };

            // ✅ CORRECCIÓN: Incluir todo el día final (parseDateRangeForFilter → Madrid para un día)
            if (dateFrom || dateToExclusive) {
                baseViolationWhere.timestamp = {};
                if (dateFrom) {
                    baseViolationWhere.timestamp.gte = dateFrom;
                }
                if (dateToExclusive) {
                    baseViolationWhere.timestamp.lt = dateToExclusive;
                }
            }
            if (filters.vehicleIds && filters.vehicleIds.length > 0) {
                baseViolationWhere.vehicleId = { in: filters.vehicleIds };
            }
            if (req.query.includeAudit !== 'true') {
                baseViolationWhere.AND = baseViolationWhere.AND || [];
                baseViolationWhere.AND.push({
                    OR: [{ confirmationStatus: 'CONFIRMED' }, { confirmationStatus: null }]
                });
            }

            const storedViolations = await prisma.speedViolation.findMany({
                where: baseViolationWhere,
                orderBy: { timestamp: 'asc' },
                select: {
                    id: true,
                    sessionId: true,
                    vehicleId: true,
                    organizationId: true,
                    timestamp: true,
                    lat: true,
                    lon: true,
                    speed: true,
                    speedLimit: true,
                    excess: true,
                    violationType: true,
                    roadType: true,
                    source: true,
                    confidence: true,
                    rotativoOn: true,
                    inPark: true,
                    createdAt: true,
                    startTime: true,
                    endTime: true
                }
            });

            logger.info(`Violaciones guardadas encontradas para zonas críticas: ${storedViolations.length}`, {
                dateFrom: dateFrom?.toISOString(),
                dateToExclusive: dateToExclusive?.toISOString(),
                vehicleIds: filters.vehicleIds
            });

            if (storedViolations.length === 0) {
                logger.info('No hay violaciones guardadas para zonas críticas');
                res.setHeader('X-Time-Total-ms', String(Date.now() - t0));
                return sendSuccess(res, {
                    ranking: [],
                    total: 0,
                    filters: {
                        rotativo: rotativoFilter,
                        violationType: violationFilter,
                        limit
                    }
                });
            }

            // Si violaciones están en formato episodio (startTime/endTime), mapear directamente
            const firstViol = storedViolations[0] as { startTime?: Date | null; endTime?: Date | null };
            const isEpisodeFormat = firstViol?.startTime && firstViol?.endTime;

            let episodios: Array<{
                id: string;
                vehicleId: string;
                sessionId: string;
                startTime: Date;
                endTime: Date;
                durationSeconds: number;
                lat: number;
                lon: number;
                maxExcess: number;
                maxSpeed: number;
                speedLimit?: number;
                tipoVia: string;
                violationType: string;
                rotativoOn: boolean;
                distanceKm?: number;
                totalViolations?: number;
                avgExcess?: number;
                avgSpeed?: number;
            }>;

            if (isEpisodeFormat) {
                episodios = storedViolations
                    .filter((v: any) => v.startTime && v.endTime)
                    .map((v: any) => {
                        const start = v.startTime instanceof Date ? v.startTime : new Date(v.startTime);
                        const end = v.endTime instanceof Date ? v.endTime : new Date(v.endTime);
                        const durationSeconds = Math.round((end.getTime() - start.getTime()) / 1000);
                        return {
                            id: v.id,
                            vehicleId: v.vehicleId,
                            sessionId: v.sessionId,
                            startTime: start,
                            endTime: end,
                            durationSeconds,
                            lat: v.lat,
                            lon: v.lon,
                            maxExcess: v.excess ?? 0,
                            maxSpeed: v.speed ?? 0,
                            avgExcess: v.excess ?? 0,
                            avgSpeed: v.speed ?? 0,
                            speedLimit: v.speedLimit ?? 0,
                            tipoVia: v.roadType ?? 'RESTO_VIAS_FUERA_POBLADO',
                            violationType: v.violationType ?? 'leve',
                            rotativoOn: v.rotativoOn ?? false,
                            totalViolations: 1,
                            distanceKm: 0
                        };
                    });
                logger.info(`Violaciones en formato episodio para ranking: ${episodios.length}`);
            } else {
                const excesosFiltrados = storedViolations
                    .filter(v => !isNaN(new Date(v.timestamp).getTime()))
                    .map(v => {
                        const timestamp = new Date(v.timestamp);
                        return {
                            lat: v.lat,
                            lon: v.lon,
                            velocidad: v.speed ?? 0,
                            limite: v.speedLimit ?? 0,
                            exceso: v.excess ?? 0,
                            porcentajeExceso: v.speedLimit && v.speedLimit > 0 ? ((v.excess ?? 0) / v.speedLimit) * 100 : 0,
                            tipoVia: (v.roadType && isRoadTypeCode(v.roadType)) ? v.roadType as any : 'RESTO_VIAS_FUERA_POBLADO',
                            rotativoOn: v.rotativoOn ?? false,
                            justificado: false,
                            severidad: v.violationType === 'grave' ? 'GRAVE' as const :
                                v.violationType === 'moderada' ? 'MODERADA' as const : 'LEVE' as const,
                            timestamp,
                            vehicleId: v.vehicleId,
                            sessionId: v.sessionId || ''
                        };
                    });
                episodios = agruparPorEpisodios(excesosFiltrados, 10, { minDurationSeconds: 0, minPoints: 0 });
                logger.info(`Episodios generados para ranking: ${episodios.length}`);
            }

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

            // Pre-cargar parques de la BD para verificación síncrona
            const parksForCriticalZones = await getParksFromDB(organizationId);
            const checkInParkSyncCZ = (lat: number, lon: number): boolean => {
                return parksForCriticalZones.some(park => {
                    const distance = Math.sqrt(Math.pow(lat - park.lat, 2) + Math.pow(lon - park.lon, 2));
                    return distance < park.radius;
                });
            };

            const speedViolations: SpeedViolation[] = episodios
                .filter(episodio => {
                    return isWithinMadridBounds(episodio.lat, episodio.lon) && episodio.startTime;
                })
                .map(episodio => {
                    const inPark = checkInParkSyncCZ(episodio.lat, episodio.lon);
                    const roadType = isRoadTypeCode(episodio.tipoVia) ? episodio.tipoVia : 'RESTO_VIAS_FUERA_POBLADO';

                    return {
                        id: episodio.id,
                        sessionId: episodio.sessionId,
                        vehicleId: episodio.vehicleId,
                        vehicleName: vehiculosMap.get(episodio.vehicleId) || episodio.vehicleId,
                        timestamp: episodio.startTime ? episodio.startTime.toISOString() : new Date().toISOString(),
                        lat: episodio.lat,
                        lng: episodio.lon,
                        speed: episodio.maxSpeed ?? 0,
                        speedLimit: episodio.speedLimit ?? 0,
                        violationType: episodio.violationType ?? 'correcto',
                        rotativoOn: episodio.rotativoOn ?? false,
                        inPark,
                        roadType,
                        excess: episodio.maxExcess ?? 0,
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

            // Procesar clusters para obtener estadísticas + primera fecha/hora y vehículo (para el ranking en frontend)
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

                // Primera violación del cluster para Fecha, Hora y Vehículo en el ranking
                const firstViolation = cluster.violations[0];
                const firstTimestamp = firstViolation?.timestamp ? new Date(firstViolation.timestamp) : null;
                const firstDate = firstTimestamp && !isNaN(firstTimestamp.getTime())
                    ? firstTimestamp.toISOString().slice(0, 10)
                    : undefined;
                const firstTime = firstTimestamp && !isNaN(firstTimestamp.getTime())
                    ? firstTimestamp.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit', hour12: false })
                    : undefined;
                const vehicleId = firstViolation?.vehicleId ?? undefined;
                const vehicleName = firstViolation?.vehicleName ?? (vehicleId ? vehiculosMap.get(vehicleId) : undefined);

                return {
                    lat: cluster.lat,
                    lng: cluster.lng,
                    location: cluster.location,
                    totalViolations,
                    grave: graveCount,
                    moderada: moderadaCount,
                    leve: leveCount,
                    avgExcess: Math.round(avgExcess * 10) / 10,
                    totalEvents: cluster.violations.length,
                    firstDate,
                    firstTime,
                    vehicleId,
                    vehicleName: vehicleName || vehicleId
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

            res.setHeader('X-Time-Total-ms', String(Date.now() - t0));
            sendSuccess(res, {
                ranking,
                total: filteredZones.length,
                filters: {
                    rotativo: rotativoFilter,
                    violationType: violationFilter,
                    limit
                }
            });

        } catch (error) {
            const organizationId = (req as any).orgId || (req as any).user?.organizationId;
            logger.error('Error obteniendo zonas críticas de velocidad:', {
                error: error instanceof Error ? error.message : String(error),
                stack: error instanceof Error ? error.stack : undefined,
                organizationId: organizationId || 'unknown',
                query: req.query
            });
            res.setHeader('X-Time-Total-ms', String(Date.now() - t0));
            sendError(res, error instanceof Error ? error.message : String(error), 500, 'SPEED_VIOLATIONS_ERROR');
        }
    });

/**
 * ✅ TEMPORAL: Endpoint para limpiar cache de violations
 * GET /api/speed/clear-cache
 */
router.get('/clear-cache',
    authenticate,
    requireOrg,
    async (req, res) => {
        try {
            const stats = await dashboardCache.getStats();
            const cleared = stats?.totalEntries ?? 0;
            await dashboardCache.clear();

            logger.info('Cache de violations limpiado', {
                totalEntries: cleared,
                cleared
            });

            return sendSuccess(res, {
                message: 'Cache de violations limpiado',
                cleared,
                totalEntries: cleared
            });
        } catch (error) {
            logger.error('Error limpiando cache de violations', error);
            return sendError(res, 'Error limpiando cache', 500);
        }
    }
);

export default router;

// ============================================================================
// ⚠️ CÓDIGO DEPRECADO - COMENTADO POR SEGURIDAD (Auditoría 2026-01-05)
// Los siguientes endpoints estaban después del export y además tenían
// vulnerabilidades de seguridad (fallback a 'default-org' sin autenticación).
// Se mantienen comentados para referencia histórica.
// ============================================================================

/*
// ⚠️ DEPRECATED: Endpoint legacy no usado
router.get('/diagnostics', authenticate, requireOrg, async (req, res) => {
    try {
        const organizationId = (req as any).orgId || (req as any).user?.organizationId;
        if (!organizationId) {
            return res.status(400).json({ success: false, error: 'Organization ID required' });
        }
        // ... código deprecado eliminado ...
        res.status(410).json({ success: false, error: 'Endpoint deprecado' });
    } catch (error) {
        res.status(410).json({ success: false, error: 'Endpoint deprecado' });
    }
});

// ⚠️ DEPRECATED: /quick-sample - Endpoint legacy no usado
router.get('/quick-sample', authenticate, requireOrg, async (req, res) => {
    // Endpoint deprecado - devolver 410 Gone
    res.status(410).json({ success: false, error: 'Endpoint deprecado' });
});
*/
