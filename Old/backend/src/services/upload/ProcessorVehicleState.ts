import { CorrelatedSession } from './types/CorrelatedSession';
import { calculateDuration } from './utils/formatters';

export interface VehicleStateInfo {
    lastEndTime: Date | null;
    accumulatedContinuitySeconds: number;
    lastKnownPosition?: {
        latitude: number;
        longitude: number;
        altitude?: number;
        timestamp: Date;
        source: 'GPS' | 'INFERRED';
    };
}

export interface ContinuityResult {
    sessionAjustada: CorrelatedSession;
    applied: boolean;
    seconds: number;
    notes: string[];
}

const CONTINUITY_MAX_GAP_SECONDS = 30 * 60; // 30 minutos
const CONTINUITY_RESET_SECONDS = 4 * 60 * 60; // 4 horas

export function obtenerEstadoVehiculo(
    vehicleStates: Record<string, VehicleStateInfo>,
    vehicleId: string
): VehicleStateInfo {
    if (!vehicleStates[vehicleId]) {
        vehicleStates[vehicleId] = {
            lastEndTime: null,
            accumulatedContinuitySeconds: 0
        };
    }
    return vehicleStates[vehicleId];
}

export function aplicarContinuidad(
    vehicleStates: Record<string, VehicleStateInfo>,
    vehicleId: string,
    session: CorrelatedSession
): ContinuityResult {
    const state = obtenerEstadoVehiculo(vehicleStates, vehicleId);
    const notes: string[] = [];

    if (!state.lastEndTime) {
        const sessionClone: CorrelatedSession = {
            ...session,
            observations: [...session.observations]
        };
        return {
            sessionAjustada: sessionClone,
            applied: false,
            seconds: 0,
            notes
        };
    }

    const gapSeconds = (session.startTime.getTime() - state.lastEndTime.getTime()) / 1000;

    if (gapSeconds <= 0) {
        const sessionClone: CorrelatedSession = {
            ...session,
            observations: [...session.observations]
        };
        return {
            sessionAjustada: sessionClone,
            applied: false,
            seconds: 0,
            notes
        };
    }

    if (gapSeconds > CONTINUITY_RESET_SECONDS) {
        const sessionClone: CorrelatedSession = {
            ...session,
            observations: [
                ...session.observations,
                `⏱️ Reinicio de continuidad tras ${Math.round(gapSeconds / 60)} minutos.`
            ]
        };
        return {
            sessionAjustada: sessionClone,
            applied: false,
            seconds: 0,
            notes: [`Reinicio detectado tras ${Math.round(gapSeconds / 60)} minutos sin actividad.`]
        };
    }

    if (gapSeconds > CONTINUITY_MAX_GAP_SECONDS) {
        const sessionClone: CorrelatedSession = {
            ...session,
            observations: [
                ...session.observations,
                `⏱️ Hueco de ${Math.round(gapSeconds / 60)} minutos sin cubrir (mayor que umbral).`
            ]
        };
        return {
            sessionAjustada: sessionClone,
            applied: false,
            seconds: 0,
            notes: [`No se aplicó continuidad: hueco de ${Math.round(gapSeconds / 60)} minutos supera el umbral.`]
        };
    }

    const adjustedStartTime = state.lastEndTime;
    const sessionClone: CorrelatedSession = {
        ...session,
        startTime: adjustedStartTime,
        durationSeconds: calculateDuration(adjustedStartTime, session.endTime),
        observations: [
            ...session.observations,
            `🔄 Continuidad aplicada: se cubrió hueco de ${Math.round(gapSeconds / 60)} minutos sin datos.`
        ]
    };

    notes.push(`Continuidad aplicada para ${gapSeconds} segundos sin datos.`);

    return {
        sessionAjustada: sessionClone,
        applied: true,
        seconds: gapSeconds,
        notes
    };
}

export function actualizarEstadoVehiculo(
    vehicleStates: Record<string, VehicleStateInfo>,
    vehicleId: string,
    newEndTime: Date,
    continuitySeconds: number,
    lastGpsPoint?: {
        latitude: number;
        longitude: number;
        altitude?: number;
        timestamp: Date;
        source: 'GPS' | 'INFERRED';
    }
): void {
    const state = obtenerEstadoVehiculo(vehicleStates, vehicleId);
    state.lastEndTime = newEndTime;
    state.accumulatedContinuitySeconds += continuitySeconds;
    if (lastGpsPoint && (lastGpsPoint.latitude !== 0 || lastGpsPoint.longitude !== 0 || lastGpsPoint.source === 'GPS')) {
        state.lastKnownPosition = {
            latitude: lastGpsPoint.latitude,
            longitude: lastGpsPoint.longitude,
            altitude: lastGpsPoint.altitude,
            timestamp: lastGpsPoint.timestamp,
            source: lastGpsPoint.source
        };
    }
    vehicleStates[vehicleId] = state;
}

export function generarPuntosGPSInferidos(
    startTime: Date,
    endTime: Date,
    reference: {
        latitude: number;
        longitude: number;
        altitude?: number;
    }
): Array<{
    timestamp: Date;
    latitude: number;
    longitude: number;
    altitude: number;
    hdop: number;
    speed: number;
    satellites: number;
    source: 'INFERRED';
}> {
    const altitude = reference.altitude ?? 0;
    const safeEndTime =
        endTime.getTime() === startTime.getTime()
            ? new Date(endTime.getTime() + 1000)
            : endTime;

    return [
        {
            timestamp: startTime,
            latitude: reference.latitude,
            longitude: reference.longitude,
            altitude,
            hdop: 99,
            speed: 0,
            satellites: 0,
            source: 'INFERRED'
        },
        {
            timestamp: safeEndTime,
            latitude: reference.latitude,
            longitude: reference.longitude,
            altitude,
            hdop: 99,
            speed: 0,
            satellites: 0,
            source: 'INFERRED'
        }
    ];
}
