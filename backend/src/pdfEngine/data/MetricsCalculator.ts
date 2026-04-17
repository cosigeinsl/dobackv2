/**
 * PDF Engine — Metrics Calculator
 *
 * Calcula métricas de sesión desde datos crudos.
 * Fuente única de verdad para distancia, duración, velocidad, rotativo.
 *
 * PRINCIPIO: Los mismos puntos GPS usados aquí son los del mapa.
 */

import type { GPSPoint, SessionMetrics, OperationalSegment } from '../types';
import { logger } from '../../utils/logger';
import { haversineDistance } from '../../utils/geo';

// ────────────────────────────────────────
// Haversine distance
// ────────────────────────────────────────
// v15 T2-05: el PDF Engine usaba haversineMeters inline con EARTH_RADIUS 6371000 hardcoded
// en paralelo a utils/geo.ts (que declara ser "única fuente de verdad"). Riesgo latente:
// si el radio o el algoritmo cambian en geo.ts, el PDF mostraría distancias distintas al
// dashboard para la misma sesión. Ahora delega al canonical.
function haversineMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
    return haversineDistance(lat1, lon1, lat2, lon2);
}

// ────────────────────────────────────────
// MetricsCalculator
// ────────────────────────────────────────

export class MetricsCalculator {
    /**
     * Calculate total distance in km from ordered GPS points.
     */
    static calculateDistanceKm(points: GPSPoint[]): number {
        if (points.length < 2) return 0;
        let total = 0;
        for (let i = 1; i < points.length; i++) {
            total += haversineMeters(
                points[i - 1].lat, points[i - 1].lon,
                points[i].lat, points[i].lon
            );
        }
        return total / 1000;
    }

    /**
     * Calculate duration in seconds from first to last point.
     */
    static calculateDurationSeconds(startTime: Date, endTime: Date | null): number {
        if (!endTime) return 0;
        return Math.max(0, Math.floor((endTime.getTime() - startTime.getTime()) / 1000));
    }

    /**
     * Calculate average speed from distance and duration.
     */
    static calculateAvgSpeedKmh(distanceKm: number, durationSeconds: number): number {
        if (durationSeconds <= 0) return 0;
        return distanceKm / (durationSeconds / 3600);
    }

    /**
     * Calculate max speed from GPS speed readings.
     */
    static calculateMaxSpeedKmh(points: GPSPoint[]): number {
        if (points.length === 0) return 0;
        const speeds = points
            .map(p => p.speedKmh ?? 0)
            .filter(s => s > 0 && s < 300); // Filter unrealistic values
        return speeds.length > 0 ? Math.max(...speeds) : 0;
    }

    /**
     * Calculate rotativo (beacon) ON time in seconds.
     *
     * Strategy:
     * 1. Use RotativoMeasurement records (primary source)
     * 2. If empty, fallback to OperationalKey (clave 2 = rotativo ON + fuera parque)
     */
    static calculateRotativoTime(
        rotativoMeasurements: Array<{ timestamp: Date; state: string | boolean }>,
        operationalKeys: Array<{ clave: number; durationSeconds: number; startTime: Date; endTime: Date }>,
        sessionStart: Date,
        sessionEnd: Date
    ): number {
        // Primary: from RotativoMeasurement
        if (rotativoMeasurements.length > 0) {
            let totalSeconds = 0;
            let lastState: 'ON' | 'OFF' = 'OFF';
            let lastTimestamp = sessionStart;

            for (const m of rotativoMeasurements) {
                const state = typeof m.state === 'boolean'
                    ? (m.state ? 'ON' : 'OFF')
                    : (String(m.state).toUpperCase() === 'ON' ? 'ON' : 'OFF');

                if (lastState === 'ON') {
                    const duration = (m.timestamp.getTime() - lastTimestamp.getTime()) / 1000;
                    if (duration > 0 && duration < 86400) { // Sanity: max 24h
                        totalSeconds += duration;
                    }
                }

                lastState = state;
                lastTimestamp = m.timestamp;
            }

            // If last state was ON, count until session end
            if (lastState === 'ON') {
                const duration = (sessionEnd.getTime() - lastTimestamp.getTime()) / 1000;
                if (duration > 0 && duration < 86400) {
                    totalSeconds += duration;
                }
            }

            return totalSeconds;
        }

        // Fallback: from OperationalKey
        // Claves with rotativo ON: 2 (traslado con rotativo), 3 (intervención con rotativo)
        const rotativoClaves = operationalKeys.filter(k => k.clave === 2 || k.clave === 3);
        if (rotativoClaves.length > 0) {
            logger.debug('MetricsCalculator: using OperationalKey fallback for rotativo time');
            return rotativoClaves.reduce((sum, k) => sum + (k.durationSeconds || 0), 0);
        }

        return 0;
    }

    /**
     * Calculate operational segment breakdown.
     */
    static calculateSegments(
        operationalKeys: Array<{ clave: number; durationSeconds: number; startTime: Date; endTime: Date }>,
        totalDurationSeconds: number
    ): OperationalSegment[] {
        const SEGMENT_NAMES: Record<number, string> = {
            0: 'Clave 0 - Mantenimiento',
            1: 'Clave 1 - Base',
            2: 'Clave 2 - Traslado con Rotativo',
            3: 'Clave 3 - Intervención',
            4: 'Clave 4 - Disponible',
            5: 'Clave 5 - Traslado sin Rotativo',
        };

        const durations: Record<number, number> = {};
        for (const key of operationalKeys) {
            durations[key.clave] = (durations[key.clave] || 0) + (key.durationSeconds || 0);
        }

        return Object.entries(durations).map(([clave, seconds]) => ({
            clave: Number(clave),
            name: SEGMENT_NAMES[Number(clave)] ?? `Clave ${clave}`,
            durationSeconds: seconds,
            percentage: totalDurationSeconds > 0 ? (seconds / totalDurationSeconds) * 100 : 0,
        }));
    }

    /**
     * Count events by severity from a list of severity strings.
     */
    static countBySeverity(severities: string[]): { grave: number; moderada: number; leve: number } {
        const counts = { grave: 0, moderada: 0, leve: 0 };
        for (const s of severities) {
            const norm = s?.toUpperCase?.() ?? '';
            if (norm.startsWith('GRAV') || norm.startsWith('CRIT') || norm === 'G') counts.grave++;
            else if (norm.startsWith('MOD') || norm === 'M') counts.moderada++;
            else counts.leve++;
        }
        return counts;
    }

    /**
     * Format duration in seconds to human-readable string.
     */
    static formatDuration(seconds: number): string {
        const h = Math.floor(seconds / 3600);
        const m = Math.floor((seconds % 3600) / 60);
        const s = Math.floor(seconds % 60);
        if (h > 0) return `${h}h ${m}m ${s}s`;
        if (m > 0) return `${m}m ${s}s`;
        return `${s}s`;
    }

    /**
     * Format speed to string with 1 decimal.
     */
    static formatSpeed(kmh: number): string {
        return `${kmh.toFixed(1)} km/h`;
    }

    /**
     * Format distance to string with 2 decimals.
     */
    static formatDistance(km: number): string {
        return `${km.toFixed(2)} km`;
    }

    /**
     * Format percentage to string with 1 decimal.
     */
    static formatPercentage(pct: number): string {
        return `${pct.toFixed(1)}%`;
    }
}
