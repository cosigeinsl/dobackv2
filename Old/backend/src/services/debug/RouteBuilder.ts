/**
 * 🗺️ RouteBuilder - Construcción de rutas para mapas
 * 
 * Extrae la lógica de construcción de rutas GPS del analizador diario.
 * 
 * @version 1.0
 * @date 2025-12-09
 */

import { logger } from '../../utils/logger';

export interface RoutePoint {
    lat: number;
    lon: number;
    speed: number;
    timestamp: string;
}

export interface StabilityEvent {
    lat: number;
    lon: number;
    tipo: string;
    severidad: string;
    timestamp: string;
    si: number;
}

export interface VelocityEvent {
    lat: number;
    lon: number;
    velocidad: number;
    limite: number;
    exceso: number;
    tipo: string;
    timestamp: string;
}

export interface RouteBounds {
    north: number;
    south: number;
    east: number;
    west: number;
}

export interface RouteData {
    puntos: RoutePoint[];
    eventosEstabilidad: StabilityEvent[];
    eventosVelocidad: VelocityEvent[];
    bounds: RouteBounds;
}

export class RouteBuilder {
    /**
     * Construye la ruta completa desde puntos GPS y eventos
     */
    static construir(
        gpsPuntos: Array<{ timestamp: Date; latitude: number; longitude: number; speed?: number }>,
        eventosEstabilidad?: Array<{
            timestamp: string;
            lat?: number;
            lon?: number;
            tipo: string;
            severidad: string;
            valores: Record<string, number>;
        }>,
        eventosVelocidad?: Array<{
            timestamp: string;
            lat?: number;
            lon?: number;
            velocidad: number;
            limite: number;
            exceso: number;
            tipo: string;
        }>
    ): RouteData {
        // Filtrar puntos válidos (coordenadas dentro de España)
        const puntosValidos = gpsPuntos.filter(p =>
            p.latitude >= 35 && p.latitude <= 45 &&
            p.longitude >= -10 && p.longitude <= 5
        );

        if (puntosValidos.length === 0) {
            return {
                puntos: [],
                eventosEstabilidad: [],
                eventosVelocidad: [],
                bounds: { north: 0, south: 0, east: 0, west: 0 }
            };
        }

        // ✅ OPTIMIZADO: Limitar a 2000 puntos para rendimiento del mapa y memoria
        // Usar muestreo inteligente para mantener representación precisa
        const MAX_POINTS = 2000;
        const skipFactor = puntosValidos.length > MAX_POINTS ? Math.ceil(puntosValidos.length / MAX_POINTS) : 1;

        const puntos: RoutePoint[] = puntosValidos
            .filter((_, idx) => idx % skipFactor === 0)
            .map(p => ({
                lat: p.latitude,
                lon: p.longitude,
                speed: p.speed || 0,
                timestamp: p.timestamp.toISOString()
            }));

        // Calcular bounds para centrar el mapa
        const lats = puntosValidos.map(p => p.latitude);
        const lons = puntosValidos.map(p => p.longitude);
        const bounds: RouteBounds = {
            north: Math.max(...lats),
            south: Math.min(...lats),
            east: Math.max(...lons),
            west: Math.min(...lons)
        };

        logger.info(`  🗺️ RUTA: ${puntos.length} puntos (de ${puntosValidos.length})`);

        // Añadir eventos de estabilidad con coordenadas
        const eventosEstabilidadFiltrados: StabilityEvent[] = [];
        if (eventosEstabilidad) {
            for (const e of eventosEstabilidad) {
                if (e.lat && e.lon) {
                    eventosEstabilidadFiltrados.push({
                        lat: e.lat,
                        lon: e.lon,
                        tipo: e.tipo,
                        severidad: e.severidad,
                        timestamp: e.timestamp,
                        si: e.valores?.si || 0
                    });
                }
            }
        }

        // Añadir eventos de velocidad con coordenadas
        const eventosVelocidadFiltrados: VelocityEvent[] = [];
        if (eventosVelocidad) {
            for (const v of eventosVelocidad) {
                if (v.lat && v.lon) {
                    eventosVelocidadFiltrados.push({
                        lat: v.lat,
                        lon: v.lon,
                        velocidad: v.velocidad,
                        limite: v.limite,
                        exceso: v.exceso,
                        tipo: v.tipo,
                        timestamp: v.timestamp
                    });
                }
            }
        }

        return {
            puntos,
            eventosEstabilidad: eventosEstabilidadFiltrados,
            eventosVelocidad: eventosVelocidadFiltrados,
            bounds
        };
    }
}

