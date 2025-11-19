import { prisma } from '../config/prisma';
import { logger } from '../utils/logger';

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
    events?: any[];
    narrative?: string;
}

interface Mission {
    sessionId: string;
    vehicleId: string;
    vehicleName?: string;
    startTime: Date;
    endTime: Date;
    rotativoStateAtStart: number | null;
    rotativoStateAtEnd: number | null;
    segments: MissionSegment[];
    totalDistanceMeters: number;
    totalDurationSeconds: number;
    stabilityEvents: any[];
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

    async analyzeDay(vehicleId: string, date: Date, organizationId?: string | null): Promise<Mission[]> {
        const startOfDay = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate(), 0, 0, 0));
        const endOfDay = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate(), 23, 59, 59));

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
            sessionCount: sessions.length,
            organizationId,
        });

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
            missionCount: missions.length,
        });

        return missions;
    }

    private async processSession(session: any): Promise<Mission | null> {
        const gpsMeasurements = await prisma.gpsMeasurement.findMany({
            where: { sessionId: session.id },
            orderBy: { timestamp: 'asc' },
        });

        if (!gpsMeasurements || gpsMeasurements.length === 0) {
            logger.warn(`Sesión ${session.id} sin GPS, se omite del análisis diario`);
            return null;
        }

        const cleanedGpsMeasurements = this.cleanGpsTrack(gpsMeasurements);

        if (cleanedGpsMeasurements.length < 2) {
            logger.warn('Sesión descartada tras limpiar GPS por falta de puntos útiles', {
                sessionId: session.id,
                originalPoints: gpsMeasurements.length,
                cleanedPoints: cleanedGpsMeasurements.length,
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

        logger.info('DailyMissionAnalyzer.processSession', {
            sessionId: session.id,
            gpsPoints: gpsMeasurements.length,
            rotativoPoints: rotativoMeasurements.length,
            stabilityEvents: stabilityEvents.length,
        });

        const segments = this.detectSegments(cleanedGpsMeasurements, rotativoMeasurements);

        const startState = this.normalizeRotativoState(rotativoMeasurements?.[0]?.state);
        const endState = this.normalizeRotativoState(rotativoMeasurements?.[rotativoMeasurements.length - 1]?.state);

        const mission: Mission = {
            sessionId: session.id,
            vehicleId: session.vehicleId,
            vehicleName: session.Vehicle?.name,
            startTime: session.startTime,
            endTime: session.endTime,
            rotativoStateAtStart: startState,
            rotativoStateAtEnd: endState,
            segments: [],
            totalDistanceMeters: 0,
            totalDurationSeconds: 0,
            stabilityEvents,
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

        if (!this.hasOperationalActivity(mission.segments)) {
            logger.info('Sesión omitida por falta de actividad operativa', {
                sessionId: session.id,
                vehicleId: session.vehicleId,
                segments: mission.segments.length,
            });
            return null;
        }

        const missionWindow = this.determineMissionWindow(mission.segments, rotativoMeasurements);
        if (missionWindow) {
            mission.startTime = missionWindow.start;
            mission.endTime = missionWindow.end;
            mission.totalDurationSeconds = Math.max(0, Math.round((mission.endTime.getTime() - mission.startTime.getTime()) / 1000));
            mission.rotativoStateAtStart = this.findRotativoStateAt(rotativoMeasurements, mission.startTime);
            mission.rotativoStateAtEnd = this.findRotativoStateAt(rotativoMeasurements, mission.endTime);
        }

        mission.totalDistanceMeters = mission.segments
            .filter(seg => seg.rotativoState === 1 || seg.type === 'transfer' || seg.type === 'arrival')
            .reduce((acc, seg) => acc + seg.distanceMeters, 0);

        this.attachEventsToSegments(mission.segments, stabilityEvents);

        const hasRotativoOffSegment = mission.segments.some(segment => segment.rotativoState === 0);
        const hasRotativoOffMeasurement = rotativoMeasurements.some((entry: any) => {
            const ts = new Date(entry.timestamp);
            return ts >= mission.startTime && ts <= mission.endTime && this.normalizeRotativoState(entry.state) === 0;
        });

        if (mission.rotativoStateAtStart === 1 && mission.rotativoStateAtEnd === 1 && !hasRotativoOffSegment && !hasRotativoOffMeasurement) {
            mission.notes.push('Rotativo encendido sin registro de apagado al cierre reportado');
        }

        if (!this.hasParkReturn(mission) && !hasRotativoOffMeasurement) {
            mission.notes.push('Sin evidencia clara de regreso al parque en esta sesión');
        }

        return mission;
    }

    private normalizeRotativoState(value: any): number | null {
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

    private detectSegments(gps: any[], rotativoMeasurements: any[]): MissionSegment[] {
        if (!gps || gps.length === 0) {
            return [];
        }

        const rawSegments: MissionSegment[] = [];
        const threshold = this.config.speedStopThresholdKmh;

        let currentPoints: any[] = [gps[0]];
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

    private finalizeSegment(points: any[], rotativoState: number | null): MissionSegment | null {
        if (!points || points.length === 0) {
            return null;
        }

        const startPoint = points[0];
        const endPoint = points[points.length - 1];

        const startTime = startPoint.timestamp;
        const endTime = endPoint.timestamp;
        const durationSeconds = (endTime.getTime() - startTime.getTime()) / 1000;
        const distanceMeters = this.calculateDistance(points);

        if (durationSeconds <= 0) {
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
            return {
                ...segment,
                startLocation: segment.startCoord ? `${segment.startCoord.lat.toFixed(4)}, ${segment.startCoord.lng.toFixed(4)}` : undefined,
                endLocation: segment.endCoord ? `${segment.endCoord.lat.toFixed(4)}, ${segment.endCoord.lng.toFixed(4)}` : undefined,
            };
        }

        const startAddress = this.shouldGeocodeLocation(segment, 'start')
            ? await this.lookupAddress(segment.startCoord)
            : undefined;
        const endAddress = this.shouldGeocodeLocation(segment, 'end')
            ? await this.lookupAddress(segment.endCoord)
            : undefined;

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

    private determineMissionWindow(segments: MissionSegment[], rotativoMeasurements: any[]): { start: Date; end: Date } | null {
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

        const firstRotativoOn = rotativoMeasurements.find((entry: any) => this.normalizeRotativoState(entry.state) === 1);
        if (firstRotativoOn) {
            const ts = new Date(firstRotativoOn.timestamp);
            if (!Number.isNaN(ts.getTime()) && start.getTime() - ts.getTime() <= maxRotativoLeadMs) {
                start = ts;
            }
        }

        const rotativoAfterStart = rotativoMeasurements.filter((entry: any) => {
            const ts = new Date(entry.timestamp);
            return !Number.isNaN(ts.getTime()) && ts.getTime() >= start.getTime();
        });

        const lastRotativoOff = [...rotativoAfterStart].reverse().find((entry: any) => this.normalizeRotativoState(entry.state) === 0);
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

    private findRotativoStateAt(rotativo: any[], timestamp: Date): number | null {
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

    private calculateDistance(points: any[]): number {
        if (points.length < 2) {
            return 0;
        }

        let total = 0;
        for (let i = 1; i < points.length; i++) {
            const prev = points[i - 1];
            const curr = points[i];
            const segmentDistance = this.haversine(prev.latitude, prev.longitude, curr.latitude, curr.longitude);
            const timeDiffSeconds = (curr.timestamp.getTime() - prev.timestamp.getTime()) / 1000;
            const instantSpeedKmh = timeDiffSeconds > 0 ? (segmentDistance / timeDiffSeconds) * 3.6 : Number.POSITIVE_INFINITY;

            if (segmentDistance > this.config.maxJumpDistanceMeters || instantSpeedKmh > this.config.maxInstantSpeedKmh) {
                logger.debug('Registro GPS descartado en cálculo de distancia', {
                    sessionId: prev.sessionId,
                    segmentDistance,
                    instantSpeedKmh,
                    prev: { lat: prev.latitude, lon: prev.longitude, ts: prev.timestamp },
                    curr: { lat: curr.latitude, lon: curr.longitude, ts: curr.timestamp },
                });
                continue;
            }

            total += segmentDistance;
        }
        return total;
    }

    private cleanGpsTrack(points: any[]): any[] {
        if (!points || points.length === 0) {
            return [];
        }

        const cleaned: any[] = [];
        let discardedInvalid = 0;
        let discardedOutOfSpain = 0;
        let discardedJumps = 0;
        let discardedSpikes = 0;

        const maxJumpDistance = this.config.maxJumpDistanceMeters;
        const maxInstantSpeed = this.config.maxInstantSpeedKmh;

        for (const point of points) {
            const latitude = Number(point.latitude);
            const longitude = Number(point.longitude);

            if (!this.isValidCoordinate(latitude, longitude)) {
                discardedInvalid++;
                logger.warn('GPS descartado por coordenada inválida', { latitude, longitude });
                continue;
            }

            const isInSpain = this.isCoordinateInSpain(latitude, longitude);
            if (!isInSpain && cleaned.length > 0) {
                const previous = cleaned[cleaned.length - 1];
                const distance = this.haversine(previous.latitude, previous.longitude, latitude, longitude);
                const timeDiff = (point.timestamp.getTime() - previous.timestamp.getTime()) / 1000;
                const instantSpeed = timeDiff > 0 ? (distance / timeDiff) * 3.6 : Number.POSITIVE_INFINITY;

                if (distance > maxJumpDistance || instantSpeed > maxInstantSpeed) {
                    discardedOutOfSpain++;
                    logger.warn('⚠️ Coordenada fuera de España descartada por salto irreal', {
                        latitude,
                        longitude,
                        distance,
                        instantSpeed,
                    });
                    continue;
                }

                logger.warn(`⚠️ Coordenada fuera de España pero válida: lat=${latitude}, lng=${longitude}`);
            }

            if (cleaned.length > 0) {
                const previous = cleaned[cleaned.length - 1];
                const distance = this.haversine(previous.latitude, previous.longitude, latitude, longitude);
                const timeDiff = (point.timestamp.getTime() - previous.timestamp.getTime()) / 1000;
                const instantSpeed = timeDiff > 0 ? (distance / timeDiff) * 3.6 : Number.POSITIVE_INFINITY;

                if (distance > maxJumpDistance || instantSpeed > maxInstantSpeed) {
                    discardedJumps++;
                    logger.warn('⚠️ Salto GPS descartado', {
                        sessionId: previous.sessionId,
                        distance,
                        instantSpeed,
                        maxJumpDistance,
                        maxInstantSpeed,
                    });
                    continue;
                }
            }

            cleaned.push(point);
        }

        if (cleaned.length >= 3) {
            const spikeFiltered: any[] = [];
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

                const isIsolatedSpike =
                    prevToCurrent > maxJumpDistance &&
                    currentToNext > maxJumpDistance &&
                    prevToNext < this.config.stopDistanceThresholdMeters;

                if (isIsolatedSpike) {
                    discardedSpikes++;
                    logger.warn('⚠️ Pico GPS descartado (ida y vuelta inmediata)', {
                        prevToCurrent,
                        currentToNext,
                        prevToNext,
                    });
                    continue;
                }

                spikeFiltered.push(current);
            }

            cleaned.splice(0, cleaned.length, ...spikeFiltered);
        }

        logger.info('Resultado de limpieza GPS', {
            totalOriginal: points.length,
            totalCleaned: cleaned.length,
            discardedInvalid,
            discardedOutOfSpain,
            discardedJumps,
            discardedSpikes,
        });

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
        const R = 6371000;
        const dLat = (lat2 - lat1) * Math.PI / 180;
        const dLon = (lon2 - lon1) * Math.PI / 180;
        const a = Math.sin(dLat / 2) ** 2 +
            Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
            Math.sin(dLon / 2) ** 2;
        const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
        return R * c;
    }

    private async lookupAddress(coord?: Coordinate): Promise<string | undefined> {
        if (!coord) {
            return undefined;
        }

        const cacheKey = `${coord.lat.toFixed(5)},${coord.lng.toFixed(5)}`;
        const cached = this.geocodeCache.get(cacheKey);
        if (cached && cached.expiresAt > Date.now()) {
            return cached.address;
        }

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

            const data = await response.json() as any;
            const address = data?.address ?? {};
            const result = this.composeStreetAddress(address, data?.display_name, coord);

            this.geocodeCache.set(cacheKey, {
                address: result,
                expiresAt: Date.now() + this.config.geocodeCacheTtlMs,
            });

            return result;
        } catch (error) {
            const isAbort = error instanceof Error && error.name === 'AbortError';
            logger.warn('Error al geocodificar punto', { coord, error: isAbort ? 'timeout' : error });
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
        if (segment.type === 'departure') {
            return position === 'start';
        }

        if (segment.type === 'arrival') {
            return position === 'end';
        }

        if (segment.type === 'return') {
            if (position === 'start') {
                return true;
            }
            if (position === 'end') {
                return segment.durationSeconds >= this.config.minReturnGeocodeDurationSeconds || segment.distanceMeters >= this.config.minTransferGeocodeDistanceMeters;
            }
            return false;
        }

        if (segment.type === 'transfer') {
            if (segment.rotativoState === 1 && position === 'end') {
                const longDistance = segment.distanceMeters >= this.config.minTransferGeocodeDistanceMeters;
                const longDuration = segment.durationSeconds >= this.config.minTransferGeocodeDurationSeconds;
                return longDistance || longDuration;
            }
            return false;
        }

        if (segment.type === 'idle') {
            return segment.rotativoState === 1 && position === 'start';
        }

        return false;
    }

    private hasParkReturn(mission: Mission): boolean {
        return mission.segments.some(segment => segment.type === 'return');
    }

    private attachEventsToSegments(segments: MissionSegment[], stabilityEvents: any[]): void {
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
        const vehicleLabel = mission.vehicleName ?? mission.vehicleId;

        if (index === 0) {
            lines.push(`🚒 Informe Operativo – ${vehicleLabel} — ${missionDate}`, '');
        }

        lines.push(`🔹 ${this.ordinalLabel(index + 1)} salida`, '');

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

        const firstSegment = mission.segments[0];
        if (firstSegment) {
            const startGap = firstSegment.startTime.getTime() - mission.startTime.getTime();
            if (startGap > 90 * 1000) {
                lines.push(`${timeFormatter.format(mission.startTime)} – Salida detectada por rotativo; todavía no hay posición GPS.`);
            }
        }

        let previousSegmentEnd: Date | null = null;

        mission.segments.forEach((segment) => {
            if (previousSegmentEnd) {
                const gapSeconds = (segment.startTime.getTime() - previousSegmentEnd.getTime()) / 1000;
                if (gapSeconds > this.config.maxGapBetweenPointsSeconds) {
                    const gapMinutes = Math.round(gapSeconds / 60);
                    lines.push(`${timeFormatter.format(previousSegmentEnd)} – Hueco de GPS (${gapMinutes} min). El rotativo quedó ${segment.rotativoState === 1 ? 'encendido' : 'apagado'}.`);
                }
            }

            const segmentLine = this.formatSegmentLine(segment, timeFormatter);
            if (segmentLine) {
                lines.push(segmentLine);
            }

            segment.events?.forEach(event => {
                if (event.type === 'stability') {
                    lines.push(`${timeFormatter.format(new Date(event.timestamp))} – Incidencia de estabilidad (${event.severity ?? 'sin severidad'}) en ${event.description ?? 'sin descripción'}.`);
                }
            });

            previousSegmentEnd = segment.endTime;
        });

        const lastSegment = mission.segments[mission.segments.length - 1];
        if (lastSegment) {
            const missionEndGap = mission.endTime.getTime() - lastSegment.endTime.getTime();
            if (missionEndGap > 90 * 1000) {
                lines.push(`${timeFormatter.format(lastSegment.endTime)} – Se corta el GPS. Último dato del rotativo a las ${timeFormatter.format(mission.endTime)}.`);
            } else if (!this.hasParkReturn(mission)) {
                lines.push(`${timeFormatter.format(lastSegment.endTime)} – No queda constancia clara de regreso al parque.`);
            }
        }

        return lines;
    }

    private formatSegmentLine(segment: MissionSegment, formatter: Intl.DateTimeFormat): string {
        const time = formatter.format(segment.startTime);
        const duration = this.formatDurationHuman(segment.durationSeconds);
        const distance = this.formatDistanceHuman(segment.distanceMeters);
        const destination = segment.endLocation ?? (segment.endCoord ? `${segment.endCoord.lat.toFixed(4)}, ${segment.endCoord.lng.toFixed(4)}` : 'sin datos');
        const origin = segment.startLocation ?? (segment.startCoord ? `${segment.startCoord.lat.toFixed(4)}, ${segment.startCoord.lng.toFixed(4)}` : 'sin datos');
        const rotativoText = segment.rotativoState === 1 ? 'rotativo encendido' : 'rotativo apagado';

        switch (segment.type) {
            case 'arrival':
                return `${time} – Llegada a la emergencia en ${destination}. Permanencia de ${duration} con el ${rotativoText}.`;
            case 'return':
                if (destination === origin) {
                    return `${time} – Inician regreso hacia el parque (último punto ${origin}). Trayecto de ${distance} con el ${rotativoText}.`;
                }
                return `${time} – Regreso hacia el parque desde ${origin} hasta ${destination}. ${distance} con el ${rotativoText}.`;
            case 'idle':
                return `${time} – Permanecen en ${destination} durante ${duration}, ${rotativoText}.`;
            case 'transfer':
                return `${time} – Traslado operativo hacia ${destination}. Recorrido de ${distance} con el ${rotativoText}.`;
            case 'departure':
                return `${time} – Salida del parque desde ${origin}. Recorrido de ${distance} con el ${rotativoText}.`;
            default:
                return `${time} – Movimiento operativo (${distance}, ${duration}) con el ${rotativoText}.`;
        }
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
            const vehicleLabel = intervention.vehicleName ?? intervention.vehicleId;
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

    private composeStreetAddress(address: any, displayName: string | undefined, coord: Coordinate): string {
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

