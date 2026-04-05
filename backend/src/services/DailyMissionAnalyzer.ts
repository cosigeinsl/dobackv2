import { prisma } from '../lib/prisma';
import { logger } from '../utils/logger';
import { haversineDistance } from '../utils/geo';

interface GpsMeasurementRow {
    timestamp: Date;
    latitude: number;
    longitude: number;
    speed?: number | null;
    [key: string]: unknown;
}

interface RotativoMeasurementRow {
    timestamp: Date;
    state: unknown;
    [key: string]: unknown;
}

interface StabilityEventRow {
    timestamp: Date | string;
    severity?: string;
    type?: string;
    lat?: number | null;
    lon?: number | null;
    [key: string]: unknown;
}

interface NominatimAddress {
    road?: string;
    pedestrian?: string;
    path?: string;
    footway?: string;
    highway?: string;
    neighbourhood?: string;
    house_number?: string;
    [key: string]: string | undefined;
}

interface DailyMissionConfig {
    speedStopThresholdKmh?: number;
    minStopDurationSeconds?: number;
    maxGapBetweenPointsSeconds?: number;
    stopDistanceThresholdMeters?: number;
    geocodeCacheTtlMs?: number;
    geocodeTimeoutMs?: number;
    geocodePauseMs?: number;
    minReturnGeocodeDurationSeconds?: number;
    minTransferGeocodeDistanceMeters?: number;
    minTransferGeocodeDurationSeconds?: number;
    minOperationalDistanceMeters?: number;
    minOperationalDurationSeconds?: number;
    maxJumpDistanceMeters?: number;
    minNarrativeDistanceMeters?: number;
    minNarrativeDurationSeconds?: number;
    maxInstantSpeedKmh?: number;
    skipGeocoding?: boolean; // Desactivar geocodificación para mejorar velocidad
}

interface Coordinate {
    lat: number;
    lng: number;
}

interface MissionSegment {
    type: 'departure' | 'arrival' | 'transfer' | 'return' | 'idle' | 'unknown';
    startTime: Date;
    endTime: Date;
    durationSeconds: number;
    startCoord?: Coordinate;
    endCoord?: Coordinate;
    startLocation?: string;
    endLocation?: string;
    distanceMeters: number;
    avgSpeedKmh: number;
    maxSpeedKmh: number;
    rotativoState?: number | null;
    events?: StabilityEventRow[];
    narrative?: string;
}

interface Mission {
    sessionId: string;
    vehicleId: string;
    vehicleName?: string;
    startTime: Date;
    endTime: Date | null;
    rotativoStateAtStart: number | null;
    rotativoStateAtEnd: number | null;
    segments: MissionSegment[];
    totalDistanceMeters: number;
    totalDurationSeconds: number;
    stabilityEvents: StabilityEventRow[];
    timeline: string[];
    notes: string[];
}

interface InterventionSummary {
    startTime: Date;
    endTime: Date;
    durationSeconds: number;
    location?: string;
}

export class DailyMissionAnalyzer {
    private config: Required<DailyMissionConfig>;
    private geocodeCache: Map<string, { address: string; expiresAt: number }> = new Map();
    private lastGeocodeRequestAt = 0;

    constructor(config: DailyMissionConfig = {}) {
        this.config = {
            speedStopThresholdKmh: config.speedStopThresholdKmh ?? 5,
            minStopDurationSeconds: config.minStopDurationSeconds ?? 120,
            maxGapBetweenPointsSeconds: config.maxGapBetweenPointsSeconds ?? 600,
            stopDistanceThresholdMeters: config.stopDistanceThresholdMeters ?? 50,
            geocodeCacheTtlMs: config.geocodeCacheTtlMs ?? 12 * 60 * 60 * 1000, // 12 horas
            geocodeTimeoutMs: config.geocodeTimeoutMs ?? 7000,
            geocodePauseMs: config.geocodePauseMs ?? 1100,
            minReturnGeocodeDurationSeconds: config.minReturnGeocodeDurationSeconds ?? 180,
            minTransferGeocodeDistanceMeters: config.minTransferGeocodeDistanceMeters ?? 500,
            minTransferGeocodeDurationSeconds: config.minTransferGeocodeDurationSeconds ?? 120,
            minOperationalDistanceMeters: config.minOperationalDistanceMeters ?? 800,
            minOperationalDurationSeconds: config.minOperationalDurationSeconds ?? 240,
            maxJumpDistanceMeters: config.maxJumpDistanceMeters ?? 1200,
            minNarrativeDistanceMeters: config.minNarrativeDistanceMeters ?? 30,
            minNarrativeDurationSeconds: config.minNarrativeDurationSeconds ?? 60,
            maxInstantSpeedKmh: config.maxInstantSpeedKmh ?? 110,
            skipGeocoding: config.skipGeocoding ?? false,
        };
    }

    async analyzeDay(
        vehicleId: string,
        date: Date,
        organizationId?: string | null,
        bounds?: { start: Date; end: Date }
    ): Promise<Mission[]> {
        let startOfDay: Date;
        let endOfDay: Date;

        if (bounds) {
            startOfDay = bounds.start;
            endOfDay = bounds.end;
        } else {
            // Fallback: UTC (legacy)
            const dateUTC = new Date(Date.UTC(
                date.getUTCFullYear() || date.getFullYear(),
                date.getUTCMonth() || date.getMonth(),
                date.getUTCDate() || date.getDate(),
                0, 0, 0, 0
            ));
            startOfDay = new Date(Date.UTC(
                dateUTC.getUTCFullYear(),
                dateUTC.getUTCMonth(),
                dateUTC.getUTCDate(),
                0, 0, 0, 0
            ));
            endOfDay = new Date(Date.UTC(
                dateUTC.getUTCFullYear(),
                dateUTC.getUTCMonth(),
                dateUTC.getUTCDate(),
                23, 59, 59, 999
            ));
        }

        logger.info('Rango de fechas para análisis diario', {
            vehicleId,
            inputDate: date.toISOString(),
            startOfDay: startOfDay.toISOString(),
            endOfDay: endOfDay.toISOString(),
            organizationId
        });

        const vehicle = await prisma.vehicle.findFirst({
            where: {
                OR: [
                    { id: vehicleId },
                    { identifier: vehicleId.toLowerCase() },
                    { licensePlate: vehicleId.toUpperCase() },
                    { name: vehicleId.toLowerCase() },
                ],
                ...(organizationId
                    ? { organizationId }
                    : {}),
            },
        });

        if (!vehicle) {
            logger.warn('Vehículo no encontrado para análisis diario', { vehicleId });
            return [];
        }

        const sessions = await prisma.session.findMany({
            where: {
                vehicleId: vehicle.id,
                ...(organizationId
                    ? { organizationId }
                    : {}),
                startTime: {
                    gte: startOfDay,
                    lte: endOfDay,
                },
            },
            include: {
                Vehicle: true,
            },
            orderBy: { startTime: 'asc' },
        });

        logger.info('DailyMissionAnalyzer.analyzeDay', {
            vehicleId,
            resolvedVehicleId: vehicle.id,
            date: date.toISOString(),
            dateString: date.toISOString().split('T')[0],
            sessionCount: sessions.length,
            organizationId,
        });

        if (sessions.length === 0) {
            logger.warn('DailyMissionAnalyzer.analyzeDay: No hay sesiones en la base de datos para esta fecha', {
                vehicleId,
                resolvedVehicleId: vehicle.id,
                date: date.toISOString(),
                dateString: date.toISOString().split('T')[0],
                startOfDay: startOfDay.toISOString(),
                endOfDay: endOfDay.toISOString(),
                organizationId,
            });
            return [];
        }

        const missions: Mission[] = [];

        for (const session of sessions) {
            const mission = await this.processSession(session);
            if (mission) {
                missions.push(mission);
            }
        }

        this.populateTimelines(missions);

        logger.info('DailyMissionAnalyzer.analyzeDay result', {
            vehicleId,
            dateString: date.toISOString().split('T')[0],
            sessionCount: sessions.length,
            missionCount: missions.length,
            sessionsProcessed: sessions.length,
            missionsCreated: missions.length,
        });

        return missions;
    }

    private async processSession(session: { id: string; vehicleId: string; startTime: Date; endTime: Date | null; Vehicle?: unknown }): Promise<Mission | null> {
        const gpsMeasurements = await prisma.gpsMeasurement.findMany({
            where: { sessionId: session.id },
            orderBy: { timestamp: 'asc' },
        });

        if (!gpsMeasurements || gpsMeasurements.length === 0) {
            logger.warn(`Sesión ${session.id} sin GPS, se omite del análisis diario`);
            return null;
        }

        const cleanedGpsMeasurements = this.cleanGpsTrack(gpsMeasurements);

        // ✅ CORRECCIÓN: Aceptar sesiones con pocos puntos si tenían muchos originales
        // Esto evita descartar sesiones válidas que tienen algunos saltos GPS grandes
        const minPointsRequired = gpsMeasurements.length > 100
            ? Math.max(2, Math.floor(gpsMeasurements.length * 0.01)) // Al menos 1% si hay >100 puntos
            : 2; // Mínimo 2 puntos para sesiones pequeñas

        if (cleanedGpsMeasurements.length < minPointsRequired) {
            const discardRate = gpsMeasurements.length > 0
                ? ((gpsMeasurements.length - cleanedGpsMeasurements.length) / gpsMeasurements.length * 100).toFixed(1)
                : '0';
            logger.error('Sesión descartada tras limpiar GPS por falta de puntos útiles', {
                sessionId: session.id,
                originalPoints: gpsMeasurements.length,
                cleanedPoints: cleanedGpsMeasurements.length,
                minPointsRequired,
                discardRate: `${discardRate}%`,
                vehicleId: session.vehicleId,
                startTime: session.startTime,
            });
            return null;
        }

        const rotativoMeasurements = await prisma.rotativoMeasurement.findMany({
            where: { sessionId: session.id },
            orderBy: { timestamp: 'asc' },
        });

        const stabilityEvents = await prisma.stability_events.findMany({
            where: { session_id: session.id },
            orderBy: { timestamp: 'asc' },
        });

        // Logging reducido - solo para debugging si es necesario
        // logger.info('DailyMissionAnalyzer.processSession', {
        //     sessionId: session.id,
        //     gpsPoints: gpsMeasurements.length,
        //     rotativoPoints: rotativoMeasurements.length,
        //     stabilityEvents: stabilityEvents.length,
        // });

        const segments = this.detectSegments(cleanedGpsMeasurements, rotativoMeasurements);

        // Logging reducido - solo si no hay segmentos (caso anómalo)
        if (segments.length === 0) {
            logger.warn('DailyMissionAnalyzer.processSession: No se detectaron segmentos', {
                sessionId: session.id,
                cleanedGpsPoints: cleanedGpsMeasurements.length
            });
        }

        const startState = this.normalizeRotativoState(rotativoMeasurements?.[0]?.state);
        const endState = this.normalizeRotativoState(rotativoMeasurements?.[rotativoMeasurements.length - 1]?.state);

        // ✅ CORRECCIÓN: Asegurar que vehicleName siempre tenga un valor legible (licensePlate, name o identifier)
        const vehicle = session.Vehicle as { licensePlate?: string; name?: string; identifier?: string } | undefined;
        const vehicleName = vehicle?.licensePlate ||
            vehicle?.name ||
            vehicle?.identifier ||
            session.vehicleId; // Último fallback al ID

        const mission: Mission = {
            sessionId: session.id,
            vehicleId: session.vehicleId,
            vehicleName,
            startTime: session.startTime,
            endTime: session.endTime,
            rotativoStateAtStart: startState,
            rotativoStateAtEnd: endState,
            segments: [],
            totalDistanceMeters: 0,
            totalDurationSeconds: 0,
            stabilityEvents: stabilityEvents as unknown as StabilityEventRow[],
            timeline: [],
            notes: [],
        };

        const enrichedSegments: MissionSegment[] = [];
        for (const segment of segments) {
            const enriched = await this.enrichSegment(segment);
            if (enriched) {
                enrichedSegments.push(enriched);
                mission.totalDistanceMeters += enriched.distanceMeters;
                mission.totalDurationSeconds += enriched.durationSeconds;
            }
        }

        mission.segments = this.normalizeSegmentsForNarrative(enrichedSegments);

        // Sin logging detallado aquí - solo se loggea si se descarta por falta de actividad

        if (!this.hasOperationalActivity(mission.segments)) {
            logger.warn('Sesión omitida por falta de actividad operativa', {
                sessionId: session.id,
                vehicleId: session.vehicleId,
                segments: mission.segments.length,
                totalDistanceMeters: mission.totalDistanceMeters,
                totalDurationSeconds: mission.totalDurationSeconds,
                cleanedGpsPoints: cleanedGpsMeasurements.length,
                segmentTypes: mission.segments.map(s => s.type),
                rotativoStates: mission.segments.map(s => s.rotativoState),
            });
            return null;
        }

        const missionWindow = this.determineMissionWindow(mission.segments, rotativoMeasurements);
        if (missionWindow) {
            mission.startTime = missionWindow.start;
            mission.endTime = missionWindow.end;
            mission.totalDurationSeconds = Math.max(0, Math.round((missionWindow.end.getTime() - mission.startTime.getTime()) / 1000));
            mission.rotativoStateAtStart = this.findRotativoStateAt(rotativoMeasurements, mission.startTime);
            mission.rotativoStateAtEnd = this.findRotativoStateAt(rotativoMeasurements, missionWindow.end);
        }

        // ✅ CORRECCIÓN: Calcular distancia total de todos los segmentos operativos
        // Incluir todos los segmentos que representan movimiento real (departure, transfer, arrival, return)
        mission.totalDistanceMeters = mission.segments
            .filter(seg =>
                seg.type === 'departure' ||
                seg.type === 'transfer' ||
                seg.type === 'arrival' ||
                seg.type === 'return' ||
                (seg.rotativoState === 1 && seg.distanceMeters > 0)
            )
            .reduce((acc, seg) => acc + seg.distanceMeters, 0);

        this.attachEventsToSegments(mission.segments, stabilityEvents as unknown as StabilityEventRow[]);

        const hasRotativoOffSegment = mission.segments.some(segment => segment.rotativoState === 0);
        const hasRotativoOffMeasurement = rotativoMeasurements.some((entry) => {
            const ts = new Date(entry.timestamp);
            return ts >= mission.startTime && (mission.endTime == null || ts <= mission.endTime) && this.normalizeRotativoState(entry.state) === 0;
        });

        if (mission.rotativoStateAtStart === 1 && mission.rotativoStateAtEnd === 1 && !hasRotativoOffSegment && !hasRotativoOffMeasurement) {
            mission.notes.push('Rotativo encendido sin registro de apagado al cierre reportado');
        }

        if (!this.hasParkReturn(mission) && !hasRotativoOffMeasurement) {
            mission.notes.push('Sin evidencia clara de regreso al parque en esta sesión');
        }

        return mission;
    }

    private normalizeRotativoState(value: unknown): number | null {
        if (value === null || value === undefined) {
            return null;
        }

        if (typeof value === 'number' && !Number.isNaN(value)) {
            return value;
        }

        if (typeof value === 'boolean') {
            return value ? 1 : 0;
        }

        if (typeof value === 'string') {
            const trimmed = value.trim().toLowerCase();
            if (trimmed === 'on' || trimmed === 'true') return 1;
            if (trimmed === 'off' || trimmed === 'false') return 0;
            const parsed = Number(trimmed);
            return Number.isNaN(parsed) ? null : parsed;
        }

        return null;
    }

    private detectSegments(gps: GpsMeasurementRow[], rotativoMeasurements: RotativoMeasurementRow[]): MissionSegment[] {
        if (!gps || gps.length === 0) {
            return [];
        }

        const rawSegments: MissionSegment[] = [];
        const threshold = this.config.speedStopThresholdKmh;

        let currentPoints: GpsMeasurementRow[] = [gps[0]];
        let currentRotativoState = this.findRotativoStateAt(rotativoMeasurements, gps[0].timestamp);
        let currentMoving = (gps[0].speed || 0) >= threshold;

        for (let i = 1; i < gps.length; i++) {
            const prevPoint = gps[i - 1];
            const currentPoint = gps[i];
            const timeDiff = (currentPoint.timestamp.getTime() - prevPoint.timestamp.getTime()) / 1000;
            const rotativoState = this.findRotativoStateAt(rotativoMeasurements, currentPoint.timestamp);
            const moving = (currentPoint.speed || 0) >= threshold;

            const rotativoChange = rotativoState !== currentRotativoState;
            const movingChange = moving !== currentMoving;
            const gapExceeded = timeDiff > this.config.maxGapBetweenPointsSeconds;

            if (rotativoChange || movingChange || gapExceeded) {
                const segment = this.finalizeSegment(currentPoints, currentRotativoState);
                if (segment) {
                    rawSegments.push(segment);
                }
                currentPoints = [currentPoint];
                currentRotativoState = rotativoState;
                currentMoving = moving;
            } else {
                currentPoints.push(currentPoint);
            }
        }

        const lastSegment = this.finalizeSegment(currentPoints, currentRotativoState);
        if (lastSegment) {
            rawSegments.push(lastSegment);
        }

        return this.mergeSegments(rawSegments);
    }

    private finalizeSegment(points: GpsMeasurementRow[], rotativoState: number | null): MissionSegment | null {
        if (!points || points.length === 0) {
            return null;
        }

        const startPoint = points[0];
        const endPoint = points[points.length - 1];

        // Asegurarse de que los timestamps sean objetos Date
        const startTime = startPoint.timestamp instanceof Date ? startPoint.timestamp : new Date(startPoint.timestamp);
        const endTime = endPoint.timestamp instanceof Date ? endPoint.timestamp : new Date(endPoint.timestamp);
        const durationSeconds = (endTime.getTime() - startTime.getTime()) / 1000;
        const distanceMeters = this.calculateDistance(points);

        if (durationSeconds <= 0) {
            // Sin logging individual para evitar spam - solo casos críticos
            return null;
        }

        const avgSpeed = distanceMeters > 0 && durationSeconds > 0 ? (distanceMeters / 1000) / (durationSeconds / 3600) : 0;
        const maxSpeed = points.reduce((max, p) => Math.max(max, p.speed ?? 0), 0);
        const isStopped = distanceMeters <= this.config.stopDistanceThresholdMeters &&
            avgSpeed < this.config.speedStopThresholdKmh &&
            durationSeconds >= this.config.minStopDurationSeconds;

        const normalizedRotativo = this.normalizeRotativoState(rotativoState);

        let segmentType: MissionSegment['type'] = 'unknown';

        if (normalizedRotativo === 1 && isStopped) {
            segmentType = 'arrival';
        } else if (normalizedRotativo === 1 && !isStopped) {
            segmentType = 'transfer';
        } else if (normalizedRotativo === 0 && isStopped) {
            segmentType = 'idle';
        } else if (normalizedRotativo === 0 && !isStopped) {
            segmentType = 'return';
        } else if (avgSpeed >= this.config.speedStopThresholdKmh) {
            segmentType = 'departure';
        }

        if (segmentType === 'unknown') {
            segmentType = isStopped ? 'idle' : 'transfer';
        }

        const startCoord: Coordinate = {
            lat: startPoint.latitude,
            lng: startPoint.longitude,
        };
        const endCoord: Coordinate = {
            lat: endPoint.latitude,
            lng: endPoint.longitude,
        };

        return {
            type: segmentType,
            startTime,
            endTime,
            durationSeconds,
            startCoord,
            endCoord,
            distanceMeters,
            avgSpeedKmh: avgSpeed,
            maxSpeedKmh: maxSpeed,
            rotativoState: normalizedRotativo,
            events: [],
        };
    }

    private mergeSegments(segments: MissionSegment[]): MissionSegment[] {
        if (segments.length === 0) {
            return [];
        }

        const merged: MissionSegment[] = [];

        for (const segment of segments) {
            const last = merged[merged.length - 1];
            if (
                last &&
                last.type === segment.type &&
                last.rotativoState === segment.rotativoState &&
                segment.events?.length === 0
            ) {
                const durationSeconds = last.durationSeconds + segment.durationSeconds;
                const distanceMeters = last.distanceMeters + segment.distanceMeters;

                merged[merged.length - 1] = {
                    ...last,
                    endTime: segment.endTime,
                    endCoord: segment.endCoord,
                    durationSeconds,
                    distanceMeters,
                    avgSpeedKmh: durationSeconds > 0 ? (distanceMeters / 1000) / (durationSeconds / 3600) : 0,
                    maxSpeedKmh: Math.max(last.maxSpeedKmh, segment.maxSpeedKmh),
                    events: [...(last.events || []), ...(segment.events || [])],
                };
            } else {
                merged.push({
                    ...segment,
                    events: [...(segment.events || [])],
                });
            }
        }

        return merged;
    }

    private async enrichSegment(segment: MissionSegment | null): Promise<MissionSegment | null> {
        if (!segment) {
            return null;
        }

        // Si la geocodificación está desactivada, usar coordenadas directamente
        if (this.config.skipGeocoding) {
            logger.debug('Geocodificación desactivada, usando coordenadas', { segmentType: segment.type });
            return {
                ...segment,
                startLocation: segment.startCoord ? `${segment.startCoord.lat.toFixed(4)}, ${segment.startCoord.lng.toFixed(4)}` : undefined,
                endLocation: segment.endCoord ? `${segment.endCoord.lat.toFixed(4)}, ${segment.endCoord.lng.toFixed(4)}` : undefined,
            };
        }

        const shouldGeocodeStart = this.shouldGeocodeLocation(segment, 'start');
        const shouldGeocodeEnd = this.shouldGeocodeLocation(segment, 'end');

        logger.debug('Enriqueciendo segmento con geocodificación', {
            segmentType: segment.type,
            shouldGeocodeStart,
            shouldGeocodeEnd,
            hasStartCoord: !!segment.startCoord,
            hasEndCoord: !!segment.endCoord,
        });

        const startAddress = shouldGeocodeStart && segment.startCoord
            ? await this.lookupAddress(segment.startCoord)
            : undefined;
        const endAddress = shouldGeocodeEnd && segment.endCoord
            ? await this.lookupAddress(segment.endCoord)
            : undefined;

        logger.debug('Geocodificación completada para segmento', {
            segmentType: segment.type,
            startLocation: startAddress || 'no geocodificado',
            endLocation: endAddress || 'no geocodificado',
        });

        return {
            ...segment,
            startLocation: startAddress,
            endLocation: endAddress,
        };
    }

    private normalizeSegmentsForNarrative(segments: MissionSegment[]): MissionSegment[] {
        if (!segments || segments.length === 0) {
            return segments;
        }

        const normalized: MissionSegment[] = segments.map(segment => ({
            ...segment,
            events: [...(segment.events || [])],
        }));

        const first = normalized[0];
        if (first.type === 'return' || first.type === 'idle') {
            first.type = 'departure';
        }

        return normalized;
    }

    private hasOperationalActivity(segments: MissionSegment[]): boolean {
        if (!segments || segments.length === 0) {
            return false;
        }

        const operationalSegments = segments.filter(segment => this.isSegmentOperational(segment));

        if (operationalSegments.length === 0) {
            return false;
        }

        const totalOperationalDistance = operationalSegments.reduce((acc, segment) => acc + segment.distanceMeters, 0);
        const totalOperationalDuration = operationalSegments.reduce((acc, segment) => acc + segment.durationSeconds, 0);
        const hasMeaningfulMovement = operationalSegments.some(segment =>
            segment.distanceMeters >= this.config.minNarrativeDistanceMeters && this.isTransitSegment(segment)
        );
        const hasEmergencyStop = operationalSegments.some(segment => this.isEmergencyStopSegment(segment));

        if (!hasMeaningfulMovement && !hasEmergencyStop) {
            return false;
        }

        if (
            (!hasMeaningfulMovement && totalOperationalDistance < this.config.minOperationalDistanceMeters) ||
            (
                totalOperationalDistance < this.config.minOperationalDistanceMeters &&
                totalOperationalDuration < this.config.minOperationalDurationSeconds &&
                !hasEmergencyStop
            )
        ) {
            return false;
        }

        return true;
    }

    private determineMissionWindow(segments: MissionSegment[], rotativoMeasurements: RotativoMeasurementRow[]): { start: Date; end: Date } | null {
        if (!segments || segments.length === 0) {
            return null;
        }

        const operationalSegments = segments.filter(segment => this.isSegmentOperational(segment));
        if (operationalSegments.length === 0) {
            return null;
        }

        const maxRotativoLeadMs = 15 * 60 * 1000;
        const maxRotativoTrailMs = 20 * 60 * 1000;

        const firstMovement = operationalSegments.find(segment => this.isTransitSegment(segment)) ?? operationalSegments[0];
        const lastMovement = [...operationalSegments].reverse().find(segment => this.isTransitSegment(segment)) ?? operationalSegments[operationalSegments.length - 1];

        let start = new Date(firstMovement.startTime);
        let end = new Date(lastMovement.endTime);

        const firstRotativoOn = rotativoMeasurements.find((entry) => this.normalizeRotativoState(entry.state) === 1);
        if (firstRotativoOn) {
            const ts = new Date(firstRotativoOn.timestamp);
            if (!Number.isNaN(ts.getTime()) && start.getTime() - ts.getTime() <= maxRotativoLeadMs) {
                start = ts;
            }
        }

        const rotativoAfterStart = rotativoMeasurements.filter((entry) => {
            const ts = new Date(entry.timestamp);
            return !Number.isNaN(ts.getTime()) && ts.getTime() >= start.getTime();
        });

        const lastRotativoOff = [...rotativoAfterStart].reverse().find((entry) => this.normalizeRotativoState(entry.state) === 0);
        if (lastRotativoOff) {
            const ts = new Date(lastRotativoOff.timestamp);
            if (!Number.isNaN(ts.getTime()) && ts.getTime() - end.getTime() <= maxRotativoTrailMs) {
                end = ts;
            }
        } else {
            const lastRotativo = [...rotativoAfterStart].reverse()[0];
            if (lastRotativo) {
                const ts = new Date(lastRotativo.timestamp);
                if (!Number.isNaN(ts.getTime()) && ts.getTime() - end.getTime() <= maxRotativoTrailMs) {
                    end = ts;
                }
            }
        }

        const fallbackEnd = new Date(operationalSegments[operationalSegments.length - 1].endTime);
        if (end.getTime() < fallbackEnd.getTime()) {
            end = fallbackEnd;
        }

        if (end.getTime() < start.getTime()) {
            end = fallbackEnd;
        }

        return { start, end };
    }

    private isSegmentOperational(segment: MissionSegment): boolean {
        return segment.rotativoState === 1 ||
            this.isTransitSegment(segment) ||
            segment.type === 'arrival';
    }

    private isTransitSegment(segment: MissionSegment): boolean {
        return segment.type === 'transfer' ||
            segment.type === 'return' ||
            segment.type === 'departure';
    }

    private extractInterventionsFromSegments(segments: MissionSegment[]): InterventionSummary[] {
        if (!segments || segments.length === 0) {
            return [];
        }

        const interventions: InterventionSummary[] = [];
        let current: InterventionSummary | null = null;
        const maxGapMs = this.config.maxGapBetweenPointsSeconds * 1000;

        for (const segment of segments) {
            if (this.isEmergencyStopSegment(segment)) {
                if (!current) {
                    current = {
                        startTime: segment.startTime,
                        endTime: segment.endTime,
                        durationSeconds: segment.durationSeconds,
                        location: segment.endLocation ?? segment.startLocation,
                    };
                } else {
                    const gap = segment.startTime.getTime() - current.endTime.getTime();
                    if (gap <= maxGapMs) {
                        current.endTime = segment.endTime;
                        current.durationSeconds += segment.durationSeconds;
                        if (!current.location && (segment.endLocation || segment.startLocation)) {
                            current.location = segment.endLocation ?? segment.startLocation;
                        }
                    } else {
                        interventions.push(current);
                        current = {
                            startTime: segment.startTime,
                            endTime: segment.endTime,
                            durationSeconds: segment.durationSeconds,
                            location: segment.endLocation ?? segment.startLocation,
                        };
                    }
                }
            } else if (current) {
                interventions.push(current);
                current = null;
            }
        }

        if (current) {
            interventions.push(current);
        }

        return interventions;
    }

    private findRotativoStateAt(rotativo: RotativoMeasurementRow[], timestamp: Date): number | null {
        let state: number | null = null;

        for (const entry of rotativo) {
            if (entry.timestamp <= timestamp) {
                state = this.normalizeRotativoState(entry.state);
            } else {
                break;
            }
        }

        return state;
    }

    private calculateDistance(points: GpsMeasurementRow[]): number {
        if (points.length < 2) {
            return 0;
        }

        let total = 0;
        let discardedCount = 0;
        for (let i = 1; i < points.length; i++) {
            const prev = points[i - 1];
            const curr = points[i];

            // Asegurarse de que los timestamps sean objetos Date
            const prevTimestamp = prev.timestamp instanceof Date ? prev.timestamp : new Date(prev.timestamp);
            const currTimestamp = curr.timestamp instanceof Date ? curr.timestamp : new Date(curr.timestamp);

            const segmentDistance = this.haversine(prev.latitude, prev.longitude, curr.latitude, curr.longitude);
            const timeDiffSeconds = (currTimestamp.getTime() - prevTimestamp.getTime()) / 1000;

            // ✅ CORRECCIÓN CRÍTICA: Los puntos ya fueron limpiados por cleanGpsTrack
            // NO debemos filtrar de nuevo aquí, solo calcular la distancia
            // Solo descartar saltos REALMENTE extremos que pudieron pasar el primer filtro
            // (por ejemplo, si hay un error en la limpieza o datos corruptos)

            // Solo descartar si la distancia es ABSURDAMENTE grande (> 10000m = 10km)
            // Esto es más permisivo que cleanGpsTrack porque los puntos ya fueron validados
            // pero aún filtra saltos realmente extremos
            if (segmentDistance > 10000) {
                discardedCount++;
                // Sin logging individual para evitar spam
                continue;
            }

            total += segmentDistance;
        }

        // Solo loggear si la distancia total es 0 y hay muchos puntos (caso anómalo)
        if (total === 0 && points.length >= 10) {
            logger.warn('calculateDistance: Distancia total es 0 con muchos puntos', {
                pointsCount: points.length,
                discardedCount
            });
        }

        return total;
    }

    private cleanGpsTrack(points: GpsMeasurementRow[]): GpsMeasurementRow[] {
        if (!points || points.length === 0) {
            logger.warn('cleanGpsTrack: No hay puntos GPS para limpiar');
            return [];
        }

        // Sin logging inicial para evitar spam - solo se loggea si hay problemas graves

        const cleaned: GpsMeasurementRow[] = [];
        let discardedInvalid = 0;
        let discardedOutOfSpain = 0;
        let discardedJumps = 0;
        let discardedSpikes = 0;

        const maxJumpDistance = this.config.maxJumpDistanceMeters;
        const maxInstantSpeed = this.config.maxInstantSpeedKmh;

        for (let i = 0; i < points.length; i++) {
            const point = points[i];

            // Manejar diferentes formatos de coordenadas (number, string, null, undefined)
            let latitude: number;
            let longitude: number;

            if (point.latitude !== null && point.latitude !== undefined) {
                latitude = Number(point.latitude);
            } else if (point.lat !== null && point.lat !== undefined) {
                latitude = Number(point.lat);
            } else {
                discardedInvalid++;
                continue;
            }

            if (point.longitude !== null && point.longitude !== undefined) {
                longitude = Number(point.longitude);
            } else if (point.lng !== null && point.lng !== undefined) {
                longitude = Number(point.lng);
            } else {
                discardedInvalid++;
                continue;
            }

            // Validar coordenadas
            if (!this.isValidCoordinate(latitude, longitude)) {
                discardedInvalid++;
                // Sin logging individual para evitar spam - solo resumen al final
                continue;
            }

            // Normalizar coordenadas en el punto para uso posterior
            point.latitude = latitude;
            point.longitude = longitude;

            // ✅ CORRECCIÓN CRÍTICA: El primer punto válido SIEMPRE se añade
            // Solo los puntos siguientes se filtran por saltos o ubicación
            if (cleaned.length === 0) {
                // Primer punto válido - siempre se añade (sin logging para evitar spam)
                cleaned.push(point);
                continue;
            }

            // Para puntos siguientes, verificar saltos y ubicación
            const previous = cleaned[cleaned.length - 1];

            // Validar que los timestamps sean válidos y convertir si es necesario
            if (!(point.timestamp instanceof Date)) {
                point.timestamp = new Date(point.timestamp);
            }
            if (!(previous.timestamp instanceof Date)) {
                previous.timestamp = new Date(previous.timestamp);
            }

            const distance = this.haversine(previous.latitude, previous.longitude, latitude, longitude);
            const timeDiff = (point.timestamp.getTime() - previous.timestamp.getTime()) / 1000;

            // ✅ CORRECCIÓN CRÍTICA: Si timeDiff <= 0, aceptar el punto (mismo timestamp o orden incorrecto)
            // No calcular velocidad si no hay diferencia temporal válida
            if (timeDiff <= 0) {
                // Aceptar punto sin logging para evitar spam
                cleaned.push(point);
                continue;
            }

            const instantSpeed = (distance / timeDiff) * 3.6;

            // ✅ CORRECCIÓN: Lógica mejorada para no descartar puntos válidos
            // 1. Si la distancia es muy pequeña (< 50m), siempre aceptar (ruido GPS normal)
            if (distance < 50) {
                cleaned.push(point);
                continue;
            }

            // 2. Si hay un salto temporal grande (> 10 min), aceptar (vehículo pudo estar parado)
            if (timeDiff > 600) {
                cleaned.push(point);
                continue;
            }

            // 3. Verificar si está fuera de España (solo informativo, no descartar por esto)
            const isInSpain = this.isCoordinateInSpain(latitude, longitude);

            // 4. Filtrar saltos irrealistas pero permitir movimientos normales
            // Lógica realista basada en tiempo y velocidad:
            // - Si el tiempo es corto (< 60s), permitir hasta 500m (movimiento normal en ciudad, ~30 km/h)
            // - Si el tiempo es moderado (60-300s), permitir hasta 2000m (movimiento en carretera, ~24-120 km/h)
            // - Si el tiempo es largo (> 300s), permitir hasta 5000m (gaps temporales)
            // - Velocidad máxima razonable: 150 km/h (autopista)
            // - Descartar si: distancia > límite para el tiempo O velocidad > 150 km/h O salto extremo > 10km
            const isShortTime = timeDiff < 60; // Menos de 1 minuto
            const isModerateTime = timeDiff >= 60 && timeDiff <= 300; // 1-5 minutos
            const isLongTime = timeDiff > 300; // Más de 5 minutos

            const maxDistanceForTime = isShortTime ? 500 : (isModerateTime ? 2000 : 5000);
            const isUnrealisticDistance = distance > maxDistanceForTime;
            const isUnrealisticSpeed = instantSpeed > 150; // Máximo 150 km/h (velocidad razonable en autopista)
            const isExtremeJump = distance > 10000; // Saltos extremos > 10km siempre se descartan

            // Descartar si: salto extremo O distancia irrealista O velocidad irrealista
            if (isExtremeJump || isUnrealisticDistance || isUnrealisticSpeed) {
                discardedJumps++;
                // Sin logging individual para evitar spam - solo resumen al final
                continue;
            }

            // Si está fuera de España pero el salto es razonable, aceptar igualmente

            // Punto válido - añadir
            cleaned.push(point);
        }

        // Sin logging intermedio para evitar spam

        if (cleaned.length >= 3) {
            const spikeFiltered: GpsMeasurementRow[] = [];
            for (let i = 0; i < cleaned.length; i++) {
                const current = cleaned[i];

                if (i === 0 || i === cleaned.length - 1) {
                    spikeFiltered.push(current);
                    continue;
                }

                const prev = cleaned[i - 1];
                const next = cleaned[i + 1];
                const prevToCurrent = this.haversine(prev.latitude, prev.longitude, current.latitude, current.longitude);
                const currentToNext = this.haversine(current.latitude, current.longitude, next.latitude, next.longitude);
                const prevToNext = this.haversine(prev.latitude, prev.longitude, next.latitude, next.longitude);

                // ✅ CORRECCIÓN: Usar umbral razonable (2000m) para detectar spikes
                // Solo descartar si hay un salto extremo en ambas direcciones Y el punto anterior y siguiente están muy cerca
                // Esto evita descartar puntos válidos con ruido GPS normal pero filtra spikes reales
                const isIsolatedSpike =
                    prevToCurrent > 2000 && // 2km
                    currentToNext > 2000 && // 2km
                    prevToNext < this.config.stopDistanceThresholdMeters;

                if (isIsolatedSpike) {
                    discardedSpikes++;
                    // Sin logging individual para evitar spam - solo resumen al final
                    continue;
                }

                spikeFiltered.push(current);
            }

            // Sin logging intermedio para evitar spam
            cleaned.splice(0, cleaned.length, ...spikeFiltered);
        }

        // Loggear resumen si se descartaron puntos (para diagnóstico)
        const discardRate = (discardedInvalid + discardedOutOfSpain + discardedJumps + discardedSpikes) / points.length;
        const totalDiscarded = discardedInvalid + discardedOutOfSpain + discardedJumps + discardedSpikes;

        // Solo loggear si hay descartes significativos (más del 10% o más de 100 puntos)
        if (discardRate > 0.1 || totalDiscarded > 100) {
            logger.warn('Limpieza GPS: Puntos descartados', {
                totalOriginal: points.length,
                totalCleaned: cleaned.length,
                discardRate: `${(discardRate * 100).toFixed(1)}%`,
                discardedInvalid,
                discardedOutOfSpain,
                discardedJumps,
                discardedSpikes,
            });
        }

        // Si se descartaron TODOS o casi todos los puntos, es un problema grave
        if (cleaned.length === 0 && points.length > 0) {
            logger.error('Limpieza GPS: TODOS los puntos fueron descartados', {
                totalOriginal: points.length,
                discardedInvalid,
                discardedOutOfSpain,
                discardedJumps,
                discardedSpikes,
            });
        } else if (cleaned.length < 2 && points.length >= 10) {
            logger.error('Limpieza GPS: Casi todos los puntos fueron descartados', {
                totalOriginal: points.length,
                totalCleaned: cleaned.length,
                discardedInvalid,
                discardedOutOfSpain,
                discardedJumps,
                discardedSpikes,
            });
        }

        return cleaned;
    }

    private isValidCoordinate(lat: number, lng: number): boolean {
        return Number.isFinite(lat) &&
            Number.isFinite(lng) &&
            Math.abs(lat) <= 90 &&
            Math.abs(lng) <= 180 &&
            !(lat === 0 && lng === 0);
    }

    private isCoordinateInSpain(lat: number, lng: number): boolean {
        return lat >= 36 && lat <= 44 && lng >= -10 && lng <= 5;
    }

    private haversine(lat1: number, lon1: number, lat2: number, lon2: number): number {
        // @deprecated Usar haversineDistance de src/utils/geo.ts
        return haversineDistance(lat1, lon1, lat2, lon2);
    }

    private async lookupAddress(coord?: Coordinate): Promise<string | undefined> {
        if (!coord) {
            return undefined;
        }

        // ✅ CORRECCIÓN: Usar caché en memoria primero (rápido)
        const cacheKey = `${coord.lat.toFixed(5)},${coord.lng.toFixed(5)}`;
        const cached = this.geocodeCache.get(cacheKey);
        if (cached && cached.expiresAt > Date.now()) {
            return cached.address;
        }

        // ✅ CORRECCIÓN: Usar UnifiedCacheService para aprovechar caché de BD
        try {
            const { unifiedCache } = await import('./UnifiedCacheService');
            
            // Redondear a 4 decimales para coincidir con el formato del caché
            const latRounded = Math.round(coord.lat * 10000) / 10000;
            const lonRounded = Math.round(coord.lng * 10000) / 10000;
            const dbCacheKey = `${latRounded},${lonRounded}`;
            
            // Buscar en caché de BD
            const dbCached = await unifiedCache.get<{ address: string; quality: string }>('geocode', dbCacheKey);
            
            if (dbCached && dbCached.address) {
                // Guardar también en caché en memoria para acceso rápido
                this.geocodeCache.set(cacheKey, {
                    address: dbCached.address,
                    expiresAt: Date.now() + this.config.geocodeCacheTtlMs,
                });
                
                logger.debug('Geocodificación desde caché de BD', { coord, address: dbCached.address });
                return dbCached.address;
            }
        } catch (error) {
            logger.warn('Error accediendo a caché unificado, usando Nominatim directo', {
                error: error instanceof Error ? error.message : String(error)
            });
        }

        // Si no está en caché, usar Nominatim directamente (con throttling)
        await this.throttleGeocode();

        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), this.config.geocodeTimeoutMs);

        try {
            const emailParam = 'contacto@dobacksoft.com';
            const url = `https://nominatim.openstreetmap.org/reverse?format=json&lat=${coord.lat}&lon=${coord.lng}&zoom=18&addressdetails=1&email=${encodeURIComponent(emailParam)}`;
            const response = await fetch(url, {
                headers: {
                    'User-Agent': 'DobackSoft/1.0 (contacto@dobacksoft.com)',
                    'Accept': 'application/json',
                    'Accept-Language': 'es-ES,es;q=0.9,en;q=0.8',
                },
                signal: controller.signal,
            });

            if (!response.ok) {
                throw new Error(`Reverse geocode error ${response.status}`);
            }

            const data = await response.json() as { address?: NominatimAddress; display_name?: string };
            const address = data?.address ?? {};
            const result = this.composeStreetAddress(address, data?.display_name, coord);

            // Solo loggear si el resultado es una coordenada (fallback) para detectar problemas
            if (result.includes(',') && result.match(/^-?\d+\.\d+, -?\d+\.\d+$/)) {
                logger.debug('Geocodificación devolvió coordenadas (fallback)', {
                    coord,
                    addressKeys: Object.keys(address),
                    displayName: data?.display_name
                });
            } else {
                logger.debug('Geocodificación exitosa', { coord, result });
            }

            // Guardar en caché en memoria
            this.geocodeCache.set(cacheKey, {
                address: result,
                expiresAt: Date.now() + this.config.geocodeCacheTtlMs,
            });

            // ✅ CORRECCIÓN: Guardar también en caché de BD para persistencia
            try {
                const { unifiedCache } = await import('./UnifiedCacheService');
                const latRounded = Math.round(coord.lat * 10000) / 10000;
                const lonRounded = Math.round(coord.lng * 10000) / 10000;
                const dbCacheKey = `${latRounded},${lonRounded}`;
                
                // Determinar calidad basada en el resultado
                const quality = result.includes(',') && result.match(/^-?\d+\.\d+, -?\d+\.\d+$/) 
                    ? 'low' 
                    : (address.road && address.house_number ? 'high' : (address.road ? 'medium' : 'low'));
                
                await unifiedCache.set('geocode', dbCacheKey, {
                    lat: latRounded,
                    lon: lonRounded,
                    address: result,
                    quality
                });
            } catch (cacheError) {
                logger.warn('Error guardando en caché de BD', {
                    error: cacheError instanceof Error ? cacheError.message : String(cacheError)
                });
            }

            return result;
        } catch (error) {
            const isAbort = error instanceof Error && error.name === 'AbortError';
            logger.warn('Error al geocodificar punto', {
                coord,
                error: isAbort ? 'timeout' : (error instanceof Error ? error.message : String(error)),
                timeout: this.config.geocodeTimeoutMs
            });
            return `${coord.lat.toFixed(4)}, ${coord.lng.toFixed(4)}`;
        } finally {
            clearTimeout(timeout);
        }
    }

    private async throttleGeocode(): Promise<void> {
        const elapsed = Date.now() - this.lastGeocodeRequestAt;
        if (elapsed < this.config.geocodePauseMs) {
            await new Promise((resolve) => setTimeout(resolve, this.config.geocodePauseMs - elapsed));
        }
        this.lastGeocodeRequestAt = Date.now();
    }

    private shouldGeocodeLocation(segment: MissionSegment, position: 'start' | 'end'): boolean {
        // ✅ Siempre geocodificar puntos de inicio y final de segmentos importantes para el informe
        if (segment.type === 'departure') {
            return position === 'start' || position === 'end';
        }

        if (segment.type === 'arrival') {
            return position === 'start' || position === 'end';
        }

        if (segment.type === 'return') {
            // Siempre geocodificar inicio y final de regreso
            return true;
        }

        if (segment.type === 'transfer') {
            // Geocodificar si es operativo (rotativo encendido) o si es un trayecto largo
            if (segment.rotativoState === 1) {
                return true;
            }
            const longDistance = segment.distanceMeters >= this.config.minTransferGeocodeDistanceMeters;
            const longDuration = segment.durationSeconds >= this.config.minTransferGeocodeDurationSeconds;
            return longDistance || longDuration;
        }

        if (segment.type === 'idle') {
            // Geocodificar si el rotativo está encendido (intervención)
            return segment.rotativoState === 1;
        }

        // Para otros tipos, geocodificar si es un trayecto significativo
        return segment.distanceMeters >= this.config.minTransferGeocodeDistanceMeters ||
            segment.durationSeconds >= this.config.minTransferGeocodeDurationSeconds;
    }

    private hasParkReturn(mission: Mission): boolean {
        return mission.segments.some(segment => segment.type === 'return');
    }

    private attachEventsToSegments(segments: MissionSegment[], stabilityEvents: StabilityEventRow[]): void {
        for (const segment of segments) {
            segment.events = [];

            const segmentStart = segment.startTime.getTime();
            const segmentEnd = segment.endTime.getTime();

            stabilityEvents.forEach(event => {
                const eventTime = new Date(event.timestamp).getTime();
                if (eventTime >= segmentStart && eventTime <= segmentEnd) {
                    segment.events?.push({
                        type: 'stability',
                        severity: event.severity,
                        description: event.type,
                        timestamp: event.timestamp,
                        location: event.lat && event.lon ? { lat: event.lat, lng: event.lon } : undefined,
                    });
                }
            });
        }
    }

    private populateTimelines(missions: Mission[]): void {
        if (missions.length === 0) {
            return;
        }

        const interventionsByMission = missions.map(mission => this.extractInterventionsFromSegments(mission.segments));

        const interventionsFlat = interventionsByMission.flatMap((interventions, missionIndex) => {
            const mission = missions[missionIndex];
            return interventions.map(intervention => ({
                missionId: mission.sessionId,
                vehicleId: mission.vehicleId,
                vehicleName: mission.vehicleName,
                startTime: intervention.startTime,
                endTime: intervention.endTime,
                durationSeconds: intervention.durationSeconds,
                location: intervention.location,
            }));
        });

        const gpsGaps = missions.reduce((acc, mission) => acc + this.countGpsGaps(mission), 0);
        const earlyRotativoOff = missions.reduce((acc, mission) => {
            const hasEarlyOff = mission.segments.some(segment => segment.type === 'return' && segment.rotativoState === 0);
            return acc + (hasEarlyOff ? 1 : 0);
        }, 0);
        const openMissions = missions.filter(mission => !this.hasParkReturn(mission)).length;

        missions.forEach((mission, index) => {
            mission.timeline = this.buildMissionNarrative(mission, index, interventionsByMission[index] || []);
        });

        const summary = this.composeDaySummary({
            interventions: interventionsFlat,
            gpsGaps,
            earlyRotativoOff,
            openMissions,
            missionsCount: missions.length,
        });

        const lastMission = missions[missions.length - 1];
        if (summary.length > 0) {
            lastMission.timeline = [...lastMission.timeline, '', ...summary];
        }
    }

    private buildMissionNarrative(mission: Mission, index: number, interventions: InterventionSummary[] = []): string[] {
        const lines: string[] = [];
        const timeFormatter = new Intl.DateTimeFormat('es-ES', {
            hour: '2-digit',
            minute: '2-digit',
        });

        const dateFormatter = new Intl.DateTimeFormat('es-ES', {
            day: '2-digit',
            month: '2-digit',
            year: 'numeric',
        });

        const missionDate = dateFormatter.format(mission.startTime);
        const vehicleLabel = mission.vehicleName || 'Vehículo desconocido';

        if (index === 0) {
            lines.push(`🚒 Informe Operativo – ${vehicleLabel} — ${missionDate}`, '');
        }

        lines.push(`🔹 ${this.ordinalLabel(index + 1)} salida`, '');

        // Mostrar resumen de intervenciones al inicio
        if (interventions.length > 0) {
            interventions.forEach((intervention, interventionIndex) => {
                const startLabel = timeFormatter.format(intervention.startTime);
                const endLabel = timeFormatter.format(intervention.endTime);
                const locationLabel = intervention.location && intervention.location.trim().length > 0
                    ? intervention.location
                    : 'ubicación pendiente';
                lines.push(`• Intervención ${interventionIndex + 1}: ${startLabel} – ${endLabel} en ${locationLabel} (${this.formatDurationHuman(intervention.durationSeconds)}).`);
            });
            lines.push('');
        }

        // Construir línea de tiempo ordenada cronológicamente
        interface TimelineEvent {
            time: Date;
            text: string;
        }

        const timelineEvents: TimelineEvent[] = [];

        // Procesar todos los segmentos
        let previousSegmentEnd: Date | null = null;
        let previousSegment: MissionSegment | null = null;

        for (const segment of mission.segments) {
            // Detectar paradas significativas entre segmentos (>5 minutos)
            if (previousSegmentEnd) {
                const gapSeconds = (segment.startTime.getTime() - previousSegmentEnd.getTime()) / 1000;
                const gapMinutes = Math.round(gapSeconds / 60);
                
                if (gapSeconds > 300) { // Más de 5 minutos
                    const stopLocation = previousSegment?.endLocation ?? 
                        (previousSegment?.endCoord ? `${previousSegment.endCoord.lat.toFixed(4)}, ${previousSegment.endCoord.lng.toFixed(4)}` : 'ubicación desconocida');
                    const rotativoAtStop = previousSegment?.rotativoState === 1 ? 'encendido' : 'apagado';
                    const rotativoAfterStop = segment.rotativoState === 1 ? 'encendido' : 'apagado';
                    
                    // Mostrar parada
                    if (previousSegment?.rotativoState !== segment.rotativoState) {
                        if (previousSegment?.rotativoState === 1 && segment.rotativoState === 0) {
                            timelineEvents.push({
                                time: previousSegmentEnd,
                                text: `Paran en ${stopLocation} y apagan el rotativo.`
                            });
                        } else if (previousSegment?.rotativoState === 0 && segment.rotativoState === 1) {
                            timelineEvents.push({
                                time: previousSegmentEnd,
                                text: `Paran en ${stopLocation} y encienden el rotativo.`
                            });
                        }
                    } else {
                        timelineEvents.push({
                            time: previousSegmentEnd,
                            text: `Paran en ${stopLocation} durante ${gapMinutes} minutos. Rotativo ${rotativoAtStop}.`
                        });
                    }
                    
                    // Mostrar reanudación
                    timelineEvents.push({
                        time: segment.startTime,
                        text: `Reanudan la marcha ${rotativoAfterStop === 'encendido' ? 'con rotativo encendido' : 'con rotativo apagado'}.`
                    });
                }
            }

            // Agregar el segmento
            const segmentText = this.formatSegmentLineSimple(segment);
            if (segmentText) {
                timelineEvents.push({
                    time: segment.startTime,
                    text: segmentText
                });
            }

            previousSegmentEnd = segment.endTime;
            previousSegment = segment;
        }

        // Agregar fin de sesión
        const lastSegment = mission.segments[mission.segments.length - 1];
        if (lastSegment && mission.endTime != null) {
            const endLocation = lastSegment.endLocation ??
                (lastSegment.endCoord ? `${lastSegment.endCoord.lat.toFixed(4)}, ${lastSegment.endCoord.lng.toFixed(4)}` : 'sin datos');
            const endRotativoState = mission.rotativoStateAtEnd === 1 ? 'encendido' : 'apagado';
            const missionEndGap = mission.endTime.getTime() - lastSegment.endTime.getTime();

            if (missionEndGap > 90 * 1000) {
                timelineEvents.push({
                    time: lastSegment.endTime,
                    text: `Se pierde la señal GPS. Último dato del rotativo a las ${timeFormatter.format(mission.endTime)}. Rotativo ${endRotativoState}.`
                });
            } else {
                timelineEvents.push({
                    time: mission.endTime,
                    text: `Llegan a ${endLocation}. Rotativo ${endRotativoState}.`
                });
            }
        }

        // Ordenar cronológicamente
        timelineEvents.sort((a, b) => a.time.getTime() - b.time.getTime());

        // Convertir a líneas de texto con formato claro
        timelineEvents.forEach(event => {
            lines.push(`${timeFormatter.format(event.time)} – ${event.text}`);
        });

        return lines;
    }

    private formatSegmentLineSimple(segment: MissionSegment): string {
        const distance = this.formatDistanceHuman(segment.distanceMeters);
        const duration = this.formatDurationHuman(segment.durationSeconds);
        const destination = segment.endLocation ?? 
            (segment.endCoord ? `${segment.endCoord.lat.toFixed(4)}, ${segment.endCoord.lng.toFixed(4)}` : 'sin datos');
        const origin = segment.startLocation ?? 
            (segment.startCoord ? `${segment.startCoord.lat.toFixed(4)}, ${segment.startCoord.lng.toFixed(4)}` : 'sin datos');
        
        const rotativoEstado = segment.rotativoState === 1 ? 'con rotativo encendido' : 'con rotativo apagado';

        switch (segment.type) {
            case 'departure':
                return `Salen del parque desde ${origin}. Recorren ${distance} ${rotativoEstado}.`;
            
            case 'transfer':
                return `Se dirigen a ${destination}. Recorren ${distance} ${rotativoEstado}.`;
            
            case 'arrival':
                return `Llegan a ${destination} y permanecen ${duration} ${rotativoEstado}.`;
            
            case 'return':
                if (destination === origin || segment.distanceMeters < 100) {
                    return `Regresan al parque. Recorren ${distance} ${rotativoEstado}.`;
                }
                return `Regresan al parque desde ${origin} hasta ${destination}. Recorren ${distance} ${rotativoEstado}.`;
            
            case 'idle':
                return `Permanecen en ${destination} durante ${duration} ${rotativoEstado}.`;
            
            default:
                return `Se desplazan ${distance} en ${duration} ${rotativoEstado}.`;
        }
    }

    // Método legacy - mantener por compatibilidad pero usar formatSegmentLineSimple
    private formatSegmentLine(segment: MissionSegment, formatter: Intl.DateTimeFormat): string {
        return this.formatSegmentLineSimple(segment);
    }

    private composeDaySummary(context: {
        interventions: Array<{
            missionId: string;
            vehicleId: string;
            vehicleName?: string;
            startTime: Date;
            endTime: Date;
            durationSeconds: number;
            location?: string;
        }>;
        gpsGaps: number;
        earlyRotativoOff: number;
        openMissions: number;
        missionsCount: number;
    }): string[] {
        const lines: string[] = ['🧾 Resumen operativo del día', ''];

        lines.push(`${context.interventions.length} intervención(es) registradas durante el día.`);

        const timeFormatter = new Intl.DateTimeFormat('es-ES', {
            hour: '2-digit',
            minute: '2-digit',
        });

        context.interventions.forEach((intervention, index) => {
            const start = timeFormatter.format(intervention.startTime);
            const end = timeFormatter.format(intervention.endTime);
            const location = intervention.location && intervention.location.trim().length > 0
                ? intervention.location
                : 'ubicación pendiente';
            // ✅ CORRECCIÓN: vehicleName ya debería tener un valor legible siempre
            const vehicleLabel = intervention.vehicleName || 'Vehículo desconocido';
            lines.push(`• Intervención ${index + 1} (${vehicleLabel}): ${start} – ${end} en ${location} (${this.formatDurationHuman(intervention.durationSeconds)}).`);
        });

        if (context.gpsGaps > 0) {
            lines.push(`Detectamos ${context.gpsGaps} hueco(s) de GPS; el rotativo ayudó a mantener el relato.`);
        }

        if (context.earlyRotativoOff > 0) {
            lines.push(`${context.earlyRotativoOff} regreso(s) con el rotativo apagado antes de entrar al parque (patrón habitual).`);
        }

        if (context.openMissions > 0) {
            lines.push(`${context.openMissions} misión(es) pendientes de confirmar llegada al parque.`);
        }

        if (context.missionsCount > 1) {
            lines.push(`${context.missionsCount} bloque(s) operativos en la jornada.`);
        }

        return lines;
    }

    private countGpsGaps(mission: Mission): number {
        if (mission.segments.length < 2) {
            return 0;
        }
        let gaps = 0;
        for (let i = 1; i < mission.segments.length; i++) {
            const prev = mission.segments[i - 1];
            const curr = mission.segments[i];
            const gapSeconds = (curr.startTime.getTime() - prev.endTime.getTime()) / 1000;
            if (gapSeconds > this.config.maxGapBetweenPointsSeconds) {
                gaps += 1;
            }
        }
        return gaps;
    }

    private formatDurationHuman(seconds: number): string {
        const minutes = Math.round(seconds / 60);
        if (minutes < 1) {
            return 'menos de 1 min';
        }
        if (minutes === 1) {
            return '1 min';
        }
        if (minutes < 60) {
            return `${minutes} min`;
        }
        const hours = Math.floor(minutes / 60);
        const remainingMinutes = minutes % 60;
        if (remainingMinutes === 0) {
            return `${hours} h`;
        }
        return `${hours} h ${remainingMinutes} min`;
    }

    private formatDistanceHuman(meters: number): string {
        const km = meters / 1000;
        if (km < 0.1) {
            return `${Math.round(meters)} m`;
        }
        return `${km.toFixed(1)} km`;
    }

    private ordinalLabel(position: number): string {
        switch (position) {
            case 1:
                return 'Primera';
            case 2:
                return 'Segunda';
            case 3:
                return 'Tercera';
            case 4:
                return 'Cuarta';
            case 5:
                return 'Quinta';
            default:
                return `${position}ª`;
        }
    }

    private isEmergencyStopSegment(segment: MissionSegment): boolean {
        if (segment.rotativoState !== 1) {
            return false;
        }

        if (segment.type === 'arrival') {
            return true;
        }

        if (segment.type === 'idle') {
            return segment.durationSeconds >= this.config.minTransferGeocodeDurationSeconds;
        }

        if (segment.type === 'transfer') {
            const lowSpeed = segment.avgSpeedKmh <= this.config.speedStopThresholdKmh;
            const longDuration = segment.durationSeconds >= this.config.minTransferGeocodeDurationSeconds;
            return lowSpeed || longDuration;
        }

        return false;
    }

    private composeStreetAddress(address: NominatimAddress, displayName: string | undefined, coord: Coordinate): string {
        const candidates = [
            address.road,
            address.pedestrian,
            address.path,
            address.footway,
            address.highway,
            address.neighbourhood,
        ].filter((value): value is string => typeof value === 'string' && value.trim().length > 0);

        let base = candidates.length > 0 ? candidates[0] : undefined;
        const houseNumber = typeof address.house_number === 'string' ? address.house_number.trim() : '';

        if (!base && typeof displayName === 'string') {
            base = displayName.split(',')[0];
        }

        if (!base) {
            return `${coord.lat.toFixed(4)}, ${coord.lng.toFixed(4)}`;
        }

        const simplified = this.shortenStreetName(base.trim());
        return houseNumber ? `${simplified} ${houseNumber}` : simplified;
    }

    private shortenStreetName(value: string): string {
        const lower = value.toLowerCase();
        const replacements: Array<{ match: string; replace: string }> = [
            { match: 'calle ', replace: 'C/' },
            { match: 'avenida ', replace: 'Av.' },
            { match: 'paseo ', replace: 'P.º ' },
            { match: 'plaza ', replace: 'Pl.' },
            { match: 'camino ', replace: 'Cam. ' },
            { match: 'carretera ', replace: 'Ctra. ' },
            { match: 'autovía ', replace: 'Autovía ' },
            { match: 'autopista ', replace: 'Autopista ' },
        ];

        for (const rule of replacements) {
            if (lower.startsWith(rule.match)) {
                return rule.replace + value.substring(rule.match.length);
            }
        }

        return value;
    }
}

