/**
 * Utilidades de Estadísticas Avanzadas para Reportes
 * 
 * Proporciona análisis estadísticos avanzados:
 * - Distribución temporal (por hora, día, semana)
 * - Distribución por vehículo
 * - Detección de patrones y tendencias
 * - Análisis de correlaciones
 */

import { logger } from '../logger';

export interface TemporalDistribution {
    byHour: Array<{ hour: number; count: number; percentage: number }>;
    byDayOfWeek: Array<{ day: string; count: number; percentage: number }>;
    byDay: Array<{ date: string; count: number; percentage: number }>;
    peakHours: Array<{ hour: number; count: number }>;
    peakDays: Array<{ day: string; count: number }>;
}

export interface VehicleDistribution {
    vehicleId: string;
    vehicleName: string;
    totalEvents: number;
    percentage: number;
    byType: {
        stability: number;
        speed: number;
        geofence: number;
        operational: number;
    };
    bySeverity: {
        grave: number;
        moderada: number;
        leve: number;
    };
    avgSpeed: number;
    maxSpeed: number;
    totalDistance: number;
    totalDuration: number;
}

export interface PatternAnalysis {
    clusters: Array<{
        center: { lat: number; lon: number };
        radius: number;
        eventCount: number;
        severity: 'grave' | 'moderada' | 'leve';
        description: string;
    }>;
    trends: Array<{
        metric: string;
        direction: 'increasing' | 'decreasing' | 'stable';
        change: number;
        description: string;
    }>;
    correlations: Array<{
        variable1: string;
        variable2: string;
        correlation: number;
        description: string;
    }>;
}

export interface AdvancedStatistics {
    temporal: TemporalDistribution;
    byVehicle: VehicleDistribution[];
    patterns: PatternAnalysis;
    summary: {
        totalEvents: number;
        avgEventsPerHour: number;
        mostActiveVehicle: string;
        mostActiveHour: number;
        mostActiveDay: string;
        riskLevel: 'low' | 'medium' | 'high' | 'critical';
    };
}

/**
 * Calcula distribución temporal de eventos
 */
export function calculateTemporalDistribution(
    events: Array<{ timestamp: string | Date; type?: string; severity?: string }>
): TemporalDistribution {
    const byHour: Record<number, number> = {};
    const byDayOfWeek: Record<string, number> = {};
    const byDay: Record<string, number> = {};

    const dayNames = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];

    events.forEach(event => {
        const date = new Date(event.timestamp);
        const hour = date.getHours();
        const dayOfWeek = dayNames[date.getDay()];
        const dayKey = date.toISOString().split('T')[0];

        byHour[hour] = (byHour[hour] || 0) + 1;
        byDayOfWeek[dayOfWeek] = (byDayOfWeek[dayOfWeek] || 0) + 1;
        byDay[dayKey] = (byDay[dayKey] || 0) + 1;
    });

    const total = events.length;

    // Convertir a arrays ordenados
    const byHourArray = Object.entries(byHour)
        .map(([hour, count]) => ({
            hour: Number(hour),
            count,
            percentage: total > 0 ? (count / total) * 100 : 0
        }))
        .sort((a, b) => a.hour - b.hour);

    const byDayOfWeekArray = dayNames
        .map(day => ({
            day,
            count: byDayOfWeek[day] || 0,
            percentage: total > 0 ? ((byDayOfWeek[day] || 0) / total) * 100 : 0
        }));

    const byDayArray = Object.entries(byDay)
        .map(([date, count]) => ({
            date,
            count,
            percentage: total > 0 ? (count / total) * 100 : 0
        }))
        .sort((a, b) => a.date.localeCompare(b.date));

    // Identificar horas pico (top 3)
    const peakHours = byHourArray
        .sort((a, b) => b.count - a.count)
        .slice(0, 3);

    // Identificar días pico (top 3)
    const peakDays = byDayOfWeekArray
        .sort((a, b) => b.count - a.count)
        .slice(0, 3);

    return {
        byHour: byHourArray,
        byDayOfWeek: byDayOfWeekArray,
        byDay: byDayArray,
        peakHours,
        peakDays
    };
}

/**
 * Calcula distribución por vehículo
 */
export function calculateVehicleDistribution(
    events: Array<{
        vehicleId?: string;
        vehicleName?: string;
        type?: string;
        severity?: string;
        speed?: number;
        distance?: number;
        duration?: number;
    }>,
    vehicles: Array<{ id: string; name: string }> = []
): VehicleDistribution[] {
    const vehicleMap = new Map<string, VehicleDistribution>();

    events.forEach(event => {
        const vehicleId = event.vehicleId || 'unknown';
        const vehicleName = event.vehicleName || 
            vehicles.find(v => v.id === vehicleId)?.name || 
            'Vehículo Desconocido';

        if (!vehicleMap.has(vehicleId)) {
            vehicleMap.set(vehicleId, {
                vehicleId,
                vehicleName,
                totalEvents: 0,
                percentage: 0,
                byType: {
                    stability: 0,
                    speed: 0,
                    geofence: 0,
                    operational: 0
                },
                bySeverity: {
                    grave: 0,
                    moderada: 0,
                    leve: 0
                },
                avgSpeed: 0,
                maxSpeed: 0,
                totalDistance: 0,
                totalDuration: 0
            });
        }

        const vehicle = vehicleMap.get(vehicleId)!;
        vehicle.totalEvents++;

        // Clasificar por tipo
        const type = (event.type || '').toLowerCase();
        if (type.includes('estabilidad') || type.includes('stability') || type.includes('si')) {
            vehicle.byType.stability++;
        } else if (type.includes('velocidad') || type.includes('speed') || type.includes('violation')) {
            vehicle.byType.speed++;
        } else if (type.includes('geofence') || type.includes('geocerca') || type.includes('zona')) {
            vehicle.byType.geofence++;
        } else if (type.includes('operacional') || type.includes('operational') || type.includes('clave')) {
            vehicle.byType.operational++;
        }

        // Clasificar por severidad
        const severity = (event.severity || '').toLowerCase();
        if (severity === 'grave' || severity === 'critical' || severity === 'high') {
            vehicle.bySeverity.grave++;
        } else if (severity === 'moderada' || severity === 'moderate' || severity === 'medium') {
            vehicle.bySeverity.moderada++;
        } else {
            vehicle.bySeverity.leve++;
        }

        // Acumular velocidad
        if (event.speed && event.speed > 0) {
            vehicle.avgSpeed = (vehicle.avgSpeed * (vehicle.totalEvents - 1) + event.speed) / vehicle.totalEvents;
            vehicle.maxSpeed = Math.max(vehicle.maxSpeed, event.speed);
        }

        // Acumular distancia y duración
        if (event.distance) vehicle.totalDistance += event.distance;
        if (event.duration) vehicle.totalDuration += event.duration;
    });

    const total = events.length;
    const result = Array.from(vehicleMap.values())
        .map(vehicle => ({
            ...vehicle,
            percentage: total > 0 ? (vehicle.totalEvents / total) * 100 : 0
        }))
        .sort((a, b) => b.totalEvents - a.totalEvents);

    return result;
}

/**
 * Detecta patrones y clusters de eventos
 */
export function detectPatterns(
    events: Array<{
        timestamp: string | Date;
        lat?: number;
        lon?: number;
        severity?: string;
        type?: string;
        speed?: number;
    }>
): PatternAnalysis {
    const clusters: PatternAnalysis['clusters'] = [];
    const trends: PatternAnalysis['trends'] = [];
    const correlations: PatternAnalysis['correlations'] = [];

    // Detectar clusters geográficos (eventos cercanos)
    const eventsWithLocation = events.filter(e => e.lat && e.lon);
    if (eventsWithLocation.length > 0) {
        // Agrupar eventos cercanos (dentro de 100m)
        const CLUSTER_RADIUS = 0.001; // ~100m en grados
        const processed = new Set<number>();

        eventsWithLocation.forEach((event, idx) => {
            if (processed.has(idx)) return;

            const cluster: number[] = [idx];
            const centerLat = event.lat!;
            const centerLon = event.lon!;

            eventsWithLocation.forEach((other, otherIdx) => {
                if (idx === otherIdx || processed.has(otherIdx)) return;

                const distance = Math.sqrt(
                    Math.pow((other.lat! - centerLat) * 111000, 2) +
                    Math.pow((other.lon! - centerLon) * 111000 * Math.cos(centerLat * Math.PI / 180), 2)
                );

                if (distance < 100) { // 100 metros
                    cluster.push(otherIdx);
                    processed.add(otherIdx);
                }
            });

            if (cluster.length >= 3) { // Mínimo 3 eventos para considerar cluster
                const clusterEvents = cluster.map(i => eventsWithLocation[i]);
                const avgLat = clusterEvents.reduce((sum, e) => sum + e.lat!, 0) / clusterEvents.length;
                const avgLon = clusterEvents.reduce((sum, e) => sum + e.lon!, 0) / clusterEvents.length;
                
                const severities = clusterEvents.map(e => (e.severity || '').toLowerCase());
                const graveCount = severities.filter(s => s === 'grave' || s === 'critical').length;
                const dominantSeverity = graveCount > clusterEvents.length / 2 ? 'grave' :
                    severities.filter(s => s === 'moderada' || s === 'moderate').length > clusterEvents.length / 2 ? 'moderada' : 'leve';

                clusters.push({
                    center: { lat: avgLat, lon: avgLon },
                    radius: 100, // metros
                    eventCount: clusterEvents.length,
                    severity: dominantSeverity as 'grave' | 'moderada' | 'leve',
                    description: `Zona de riesgo con ${clusterEvents.length} eventos concentrados`
                });

                cluster.forEach(i => processed.add(i));
            }
        });
    }

    // Detectar tendencias temporales
    if (events.length > 10) {
        const sortedEvents = [...events].sort((a, b) => 
            new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()
        );

        // Dividir en mitades para comparar
        const firstHalf = sortedEvents.slice(0, Math.floor(sortedEvents.length / 2));
        const secondHalf = sortedEvents.slice(Math.floor(sortedEvents.length / 2));

        const firstHalfCount = firstHalf.length;
        const secondHalfCount = secondHalf.length;

        if (secondHalfCount > 0) {
            const change = ((secondHalfCount - firstHalfCount) / firstHalfCount) * 100;
            if (Math.abs(change) > 10) {
                trends.push({
                    metric: 'Frecuencia de Eventos',
                    direction: change > 0 ? 'increasing' : 'decreasing',
                    change: Math.abs(change),
                    description: change > 0
                        ? `Aumento del ${change.toFixed(1)}% en la frecuencia de eventos en la segunda mitad del período`
                        : `Reducción del ${Math.abs(change).toFixed(1)}% en la frecuencia de eventos en la segunda mitad del período`
                });
            }
        }

        // Análisis de severidad
        const firstHalfGrave = firstHalf.filter(e => (e.severity || '').toLowerCase() === 'grave').length;
        const secondHalfGrave = secondHalf.filter(e => (e.severity || '').toLowerCase() === 'grave').length;

        if (firstHalf.length > 0 && secondHalf.length > 0) {
            const graveChange = ((secondHalfGrave / secondHalf.length) - (firstHalfGrave / firstHalf.length)) * 100;
            if (Math.abs(graveChange) > 5) {
                trends.push({
                    metric: 'Eventos Graves',
                    direction: graveChange > 0 ? 'increasing' : 'decreasing',
                    change: Math.abs(graveChange),
                    description: graveChange > 0
                        ? `Aumento del ${graveChange.toFixed(1)}% en eventos graves`
                        : `Reducción del ${graveChange.toFixed(1)}% en eventos graves`
                });
            }
        }
    }

    // Análisis de correlaciones simples
    const eventsWithSpeed = events.filter(e => e.speed && e.speed > 0);
    if (eventsWithSpeed.length > 10) {
        const speeds = eventsWithSpeed.map(e => e.speed!);
        const avgSpeed = speeds.reduce((a, b) => a + b, 0) / speeds.length;
        const graveEventsWithSpeed = eventsWithSpeed.filter(e => 
            (e.severity || '').toLowerCase() === 'grave'
        ).length;

        const correlation = graveEventsWithSpeed / eventsWithSpeed.length;
        if (correlation > 0.3) {
            correlations.push({
                variable1: 'Velocidad',
                variable2: 'Eventos Graves',
                correlation: correlation,
                description: `Correlación positiva entre velocidad alta (promedio ${avgSpeed.toFixed(1)} km/h) y eventos graves`
            });
        }
    }

    return {
        clusters,
        trends,
        correlations
    };
}

/**
 * Calcula estadísticas avanzadas completas
 */
export function calculateAdvancedStatistics(
    events: Array<{
        timestamp: string | Date;
        vehicleId?: string;
        vehicleName?: string;
        type?: string;
        severity?: string;
        lat?: number;
        lon?: number;
        speed?: number;
        distance?: number;
        duration?: number;
    }>,
    vehicles: Array<{ id: string; name: string }> = []
): AdvancedStatistics {
    const temporal = calculateTemporalDistribution(events);
    const byVehicle = calculateVehicleDistribution(events, vehicles);
    const patterns = detectPatterns(events);

    // Calcular resumen
    const totalEvents = events.length;
    const hours = temporal.byHour.map(h => h.count).reduce((a, b) => a + b, 0);
    const avgEventsPerHour = hours > 0 ? totalEvents / (temporal.byHour.length || 1) : 0;

    const mostActiveVehicle = byVehicle.length > 0 ? byVehicle[0].vehicleName : 'N/A';
    const mostActiveHour = temporal.peakHours.length > 0 ? temporal.peakHours[0].hour : -1;
    const mostActiveDay = temporal.peakDays.length > 0 ? temporal.peakDays[0].day : 'N/A';

    // Calcular nivel de riesgo
    const graveEvents = events.filter(e => 
        (e.severity || '').toLowerCase() === 'grave' || 
        (e.severity || '').toLowerCase() === 'critical'
    ).length;
    const gravePercentage = totalEvents > 0 ? (graveEvents / totalEvents) * 100 : 0;

    let riskLevel: 'low' | 'medium' | 'high' | 'critical';
    if (gravePercentage > 30 || totalEvents > 100) {
        riskLevel = 'critical';
    } else if (gravePercentage > 15 || totalEvents > 50) {
        riskLevel = 'high';
    } else if (gravePercentage > 5 || totalEvents > 20) {
        riskLevel = 'medium';
    } else {
        riskLevel = 'low';
    }

    return {
        temporal,
        byVehicle,
        patterns,
        summary: {
            totalEvents,
            avgEventsPerHour,
            mostActiveVehicle,
            mostActiveHour,
            mostActiveDay,
            riskLevel
        }
    };
}
