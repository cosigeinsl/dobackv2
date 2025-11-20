/**
 * Calculadora de distancia GPS con smoothing
 * 
 * Implementa:
 * - Haversine para cálculo de distancia
 * - Smoothing simple (EMA) para reducir ruido GPS
 * - Filtros validados (Madrid, satélites, saltos, rebotes)
 */

import { logger } from './logger';

interface GPSPoint {
    latitude: number;
    longitude: number;
    timestamp: Date;
    speed?: number | null;
    satellites?: number | null;
    sessionId: string;
}

interface SmoothingState {
    lat: number;
    lon: number;
    timestamp: Date;
}

/**
 * Smoothing simple usando media móvil exponencial (EMA)
 * 
 * @param point Punto GPS actual
 * @param previousSmoothed Punto suavizado anterior (null si es el primero)
 * @param alpha Factor de suavizado (0-1). Menor = más suavizado. Default: 0.3
 * @returns Punto suavizado
 */
function smoothGPSPoint(
    point: GPSPoint,
    previousSmoothed: SmoothingState | null,
    alpha: number = 0.3
): SmoothingState {
    if (!previousSmoothed) {
        return {
            lat: point.latitude,
            lon: point.longitude,
            timestamp: point.timestamp
        };
    }

    return {
        lat: alpha * point.latitude + (1 - alpha) * previousSmoothed.lat,
        lon: alpha * point.longitude + (1 - alpha) * previousSmoothed.lon,
        timestamp: point.timestamp
    };
}

/**
 * Calcular distancia usando fórmula de Haversine
 */
function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
    const R = 6371; // Radio de la Tierra en km
    const toRad = (deg: number) => (deg * Math.PI) / 180;

    const dLat = toRad(lat2 - lat1);
    const dLon = toRad(lon2 - lon1);
    const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
        Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) *
        Math.sin(dLon / 2) * Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

    return R * c;
}

/**
 * Calcular distancia total desde puntos GPS con smoothing y filtros
 * 
 * @param gpsPoints Array de puntos GPS ordenados por sesión y timestamp
 * @param options Opciones de cálculo
 * @returns Distancia total en km
 */
export function calculateDistanceFromGPS(
    gpsPoints: GPSPoint[],
    options: {
        enableSmoothing?: boolean;
        smoothingAlpha?: number;
        minLat?: number;
        maxLat?: number;
        minLon?: number;
        maxLon?: number;
        minSatellites?: number;
        maxJumpKm?: number;
        maxReasonableSpeedKmh?: number;
    } = {}
): {
    totalDistanceKm: number;
    stats: {
        totalPoints: number;
        validPoints: number;
        filteredPoints: {
            invalid: number;
            outsideZone: number;
            lowSatellites: number;
            rebound: number;
            jump: number;
        };
    };
} {
    const {
        enableSmoothing = true,
        smoothingAlpha = 0.3,
        minLat = 40.15,
        maxLat = 40.80,
        minLon = -4.10,
        maxLon = -3.30,
        minSatellites = 4,
        maxJumpKm = 10,
        maxReasonableSpeedKmh = 160
    } = options;

    let totalDistanceKm = 0;
    let previousPoint: GPSPoint | null = null;
    let previousSmoothed: SmoothingState | null = null;

    const stats = {
        totalPoints: gpsPoints.length,
        validPoints: 0,
        filteredPoints: {
            invalid: 0,
            outsideZone: 0,
            lowSatellites: 0,
            rebound: 0,
            jump: 0
        }
    };

    for (const point of gpsPoints) {
        // Validar coordenadas básicas
        if (!point || typeof point.latitude !== 'number' || typeof point.longitude !== 'number') {
            stats.filteredPoints.invalid++;
            continue;
        }

        // Resetear si cambia de sesión
        if (previousPoint && previousPoint.sessionId !== point.sessionId) {
            previousPoint = null;
            previousSmoothed = null;
        }

        // Filtro: Zona Madrid
        const coordsValid = point.latitude >= minLat && point.latitude <= maxLat &&
                           point.longitude >= minLon && point.longitude <= maxLon &&
                           point.latitude !== 0 && point.longitude !== 0;

        if (!coordsValid) {
            stats.filteredPoints.outsideZone++;
            continue;
        }

        // Filtro: Satélites
        const satellitesCount = typeof point.satellites === 'number' ? point.satellites : null;
        const satellitesValid = satellitesCount === null || satellitesCount >= minSatellites;

        if (!satellitesValid) {
            stats.filteredPoints.lowSatellites++;
            continue;
        }

        // Filtro: Rebotes GPS (velocidad > 160 km/h)
        const speedValid = !point.speed || point.speed <= maxReasonableSpeedKmh;

        if (!speedValid) {
            stats.filteredPoints.rebound++;
            continue;
        }

        stats.validPoints++;

        // Aplicar smoothing si está habilitado
        const currentPoint = enableSmoothing
            ? smoothGPSPoint(point, previousSmoothed, smoothingAlpha)
            : {
                lat: point.latitude,
                lon: point.longitude,
                timestamp: point.timestamp
            };

        if (previousPoint && previousPoint.sessionId === point.sessionId) {
            // Calcular distancia entre puntos
            const segmentKm = haversineKm(
                previousSmoothed ? previousSmoothed.lat : previousPoint.latitude,
                previousSmoothed ? previousSmoothed.lon : previousPoint.longitude,
                currentPoint.lat,
                currentPoint.lon
            );

            // Filtro: Saltos > 10 km
            if (segmentKm > maxJumpKm) {
                stats.filteredPoints.jump++;
            } else {
                totalDistanceKm += segmentKm;
            }
        }

        previousPoint = point;
        previousSmoothed = currentPoint;
    }

    return {
        totalDistanceKm,
        stats
    };
}

/**
 * Calcular distancia desde GPS sin smoothing (para comparación)
 */
export function calculateDistanceFromGPSRaw(gpsPoints: GPSPoint[]): number {
    const result = calculateDistanceFromGPS(gpsPoints, { enableSmoothing: false });
    return result.totalDistanceKm;
}

