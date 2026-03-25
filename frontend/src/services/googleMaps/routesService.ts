/**
 * Google Maps Routes API Service
 * 
 * Cálculo de rutas optimizadas, distancias y tiempos de viaje
 * Reemplaza Directions API + Distance Matrix API con mejor rendimiento
 */

import { GOOGLE_MAPS_CONFIG } from '../../config/api';
import { logger } from '../../utils/logger';
import { GoogleMapsServiceBase, LatLng, toLatLngLiteral } from './index';

// ===========================
// TIPOS Y INTERFACES
// ===========================

export interface RouteRequest {
    origin: LatLng;
    destination: LatLng;
    waypoints?: LatLng[];
    travelMode?: 'DRIVE' | 'BICYCLE' | 'WALK' | 'TWO_WHEELER' | 'TRANSIT';
    routingPreference?: 'TRAFFIC_AWARE' | 'TRAFFIC_AWARE_OPTIMAL' | 'TRAFFIC_UNAWARE';
    departureTime?: Date;
    computeAlternativeRoutes?: boolean;
    avoidTolls?: boolean;
    avoidHighways?: boolean;
    avoidFerries?: boolean;
}

export interface RouteResponse {
    routes: RouteDetail[];
    status: string;
}

export interface RouteDetail {
    distanceMeters: number;
    duration: string;  // ISO 8601 duration (ej: "PT1H30M")
    durationSeconds: number;
    polyline: string;  // Encoded polyline
    legs: RouteLeg[];
    warnings?: string[];
    viewport?: {
        low: LatLng;
        high: LatLng;
    };
}

export interface RouteLeg {
    distanceMeters: number;
    duration: string;
    durationSeconds: number;
    startLocation: LatLng;
    endLocation: LatLng;
    steps: RouteStep[];
}

export interface RouteStep {
    distanceMeters: number;
    duration: string;
    durationSeconds: number;
    startLocation: LatLng;
    endLocation: LatLng;
    navigationInstruction?: {
        maneuver?: string;
        instructions?: string;
    };
    polyline: string;
}

export interface DistanceMatrixRequest {
    origins: LatLng[];
    destinations: LatLng[];
    travelMode?: 'DRIVE' | 'BICYCLE' | 'WALK' | 'TWO_WHEELER' | 'TRANSIT';
    departureTime?: Date;
}

export interface DistanceMatrixResponse {
    rows: Array<{
        elements: Array<{
            distanceMeters: number;
            duration: string;
            durationSeconds: number;
            status: string;
        }>;
    }>;
}

// ===========================
// SERVICIO DE ROUTES
// ===========================

class GoogleRoutesService extends GoogleMapsServiceBase {
    
    /**
     * Calcula ruta entre origen y destino
     */
    async computeRoute(request: RouteRequest): Promise<RouteDetail | null> {
        this.checkApiKey();
        
        // Rate limiting
        await this.rateLimit(GOOGLE_MAPS_CONFIG.RATE_LIMITS.ROUTES);
        
        const body = {
            origin: {
                location: {
                    latLng: toLatLngLiteral(request.origin.lat, request.origin.lng),
                },
            },
            destination: {
                location: {
                    latLng: toLatLngLiteral(request.destination.lat, request.destination.lng),
                },
            },
            travelMode: request.travelMode || 'DRIVE',
            routingPreference: request.routingPreference || 'TRAFFIC_AWARE_OPTIMAL',
            computeAlternativeRoutes: request.computeAlternativeRoutes || false,
            routeModifiers: {
                avoidTolls: request.avoidTolls || false,
                avoidHighways: request.avoidHighways || false,
                avoidFerries: request.avoidFerries || false,
            },
            languageCode: GOOGLE_MAPS_CONFIG.LANGUAGE,
            units: 'METRIC',
        };
        
        // Añadir waypoints si existen
        if (request.waypoints && request.waypoints.length > 0) {
            (body as Record<string, unknown>).intermediates = request.waypoints.map((wp) => ({
                location: {
                    latLng: toLatLngLiteral(wp.lat, wp.lng),
                },
            }));
        }
        
        // Añadir departure time si existe
        if (request.departureTime) {
            (body as Record<string, unknown>).departureTime = request.departureTime.toISOString();
        }
        
        try {
            const response = await this.fetchAPI<any>(
                GOOGLE_MAPS_CONFIG.ROUTES_API,
                {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'X-Goog-Api-Key': this.apiKey,
                        'X-Goog-FieldMask': 'routes.duration,routes.distanceMeters,routes.polyline,routes.legs,routes.viewport,routes.warnings',
                    },
                    body: JSON.stringify(body),
                },
                true,
                GOOGLE_MAPS_CONFIG.CACHE_TTL.ROUTES
            );
            
            if (!response.routes || response.routes.length === 0) {
                logger.warn('Routes: No se encontró ruta', { request });
                return null;
            }
            
            return this.parseRoute(response.routes[0]);
            
        } catch (error: unknown) {
            logger.error('Routes: Error al calcular ruta', {
                request,
                error: (error as { message?: string }).message,
            });
            return null;
        }
    }
    
    /**
     * Calcula múltiples rutas alternativas
     */
    async computeAlternativeRoutes(request: RouteRequest): Promise<RouteDetail[]> {
        this.checkApiKey();
        
        const routeRequest = {
            ...request,
            computeAlternativeRoutes: true,
        };
        
        try {
            const result = await this.computeRoute(routeRequest);
            return result ? [result] : [];
            
        } catch (error: unknown) {
            logger.error('Routes: Error al calcular rutas alternativas', {
                request,
                error: (error as { message?: string }).message,
            });
            return [];
        }
    }
    
    /**
     * Calcula distancia y tiempo entre origen y destino (simplificado)
     */
    async getDistanceAndDuration(
        origin: LatLng,
        destination: LatLng,
        travelMode: 'DRIVE' | 'BICYCLE' | 'WALK' = 'DRIVE'
    ): Promise<{ distance: number; duration: number } | null> {
        const route = await this.computeRoute({
            origin,
            destination,
            travelMode,
            routingPreference: 'TRAFFIC_UNAWARE', // Más rápido sin tráfico
        });
        
        if (!route) {
            return null;
        }
        
        return {
            distance: route.distanceMeters,
            duration: route.durationSeconds,
        };
    }
    
    /**
     * Decodifica polyline a array de coordenadas
     */
    decodePolyline(encoded: string): LatLng[] {
        const points: LatLng[] = [];
        let index = 0;
        let lat = 0;
        let lng = 0;
        
        while (index < encoded.length) {
            let b;
            let shift = 0;
            let result = 0;
            
            do {
                b = encoded.charCodeAt(index++) - 63;
                result |= (b & 0x1f) << shift;
                shift += 5;
            } while (b >= 0x20);
            
            const dlat = (result & 1) !== 0 ? ~(result >> 1) : result >> 1;
            lat += dlat;
            
            shift = 0;
            result = 0;
            
            do {
                b = encoded.charCodeAt(index++) - 63;
                result |= (b & 0x1f) << shift;
                shift += 5;
            } while (b >= 0x20);
            
            const dlng = (result & 1) !== 0 ? ~(result >> 1) : result >> 1;
            lng += dlng;
            
            points.push({
                lat: lat / 1e5,
                lng: lng / 1e5,
            });
        }
        
        return points;
    }
    
    /**
     * Parsea duración ISO 8601 a segundos
     */
    private parseDuration(duration: string): number {
        // Formato: PT1H30M45S
        const regex = /PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+(?:\.\d+)?)S)?/;
        const matches = duration.match(regex);
        
        if (!matches) {
            return 0;
        }
        
        const hours = parseInt(matches[1] || '0', 10);
        const minutes = parseInt(matches[2] || '0', 10);
        const seconds = parseFloat(matches[3] || '0');
        
        return hours * 3600 + minutes * 60 + seconds;
    }
    
    /**
     * Parsea ruta de la respuesta de la API
     */
    private parseRoute(route: Record<string, unknown>): RouteDetail {
        const durationSeconds = this.parseDuration((route.duration as string) || 'PT0S');
        const viewport = route.viewport as { low: { latitude: number; longitude: number }; high: { latitude: number; longitude: number } } | undefined;
        const polyline = route.polyline as { encodedPolyline?: string } | undefined;

        return {
            distanceMeters: (route.distanceMeters as number) || 0,
            duration: (route.duration as string) || 'PT0S',
            durationSeconds,
            polyline: polyline?.encodedPolyline || '',
            legs: ((route.legs as Record<string, unknown>[]) || []).map((leg) => this.parseLeg(leg)),
            warnings: (route.warnings as string[] | undefined) || [],
            viewport: viewport
                ? {
                      low: {
                          lat: viewport.low.latitude,
                          lng: viewport.low.longitude,
                      },
                      high: {
                          lat: viewport.high.latitude,
                          lng: viewport.high.longitude,
                      },
                  }
                : undefined,
        };
    }

    /**
     * Parsea leg de la ruta
     */
    private parseLeg(leg: Record<string, unknown>): RouteLeg {
        const durationSeconds = this.parseDuration((leg.duration as string) || 'PT0S');
        type LatLngWrapper = { latLng?: { latitude?: number; longitude?: number } };
        const startLoc = leg.startLocation as LatLngWrapper | undefined;
        const endLoc = leg.endLocation as LatLngWrapper | undefined;

        return {
            distanceMeters: (leg.distanceMeters as number) || 0,
            duration: (leg.duration as string) || 'PT0S',
            durationSeconds,
            startLocation: {
                lat: startLoc?.latLng?.latitude || 0,
                lng: startLoc?.latLng?.longitude || 0,
            },
            endLocation: {
                lat: endLoc?.latLng?.latitude || 0,
                lng: endLoc?.latLng?.longitude || 0,
            },
            steps: ((leg.steps as Record<string, unknown>[]) || []).map((step) => this.parseStep(step)),
        };
    }

    /**
     * Parsea step de la ruta
     */
    private parseStep(step: Record<string, unknown>): RouteStep {
        const durationSeconds = this.parseDuration((step.duration as string) || 'PT0S');
        type LatLngWrapper = { latLng?: { latitude?: number; longitude?: number } };
        const startLoc = step.startLocation as LatLngWrapper | undefined;
        const endLoc = step.endLocation as LatLngWrapper | undefined;
        const stepPolyline = step.polyline as { encodedPolyline?: string } | undefined;

        return {
            distanceMeters: (step.distanceMeters as number) || 0,
            duration: (step.duration as string) || 'PT0S',
            durationSeconds,
            startLocation: {
                lat: startLoc?.latLng?.latitude || 0,
                lng: startLoc?.latLng?.longitude || 0,
            },
            endLocation: {
                lat: endLoc?.latLng?.latitude || 0,
                lng: endLoc?.latLng?.longitude || 0,
            },
            navigationInstruction: step.navigationInstruction as { maneuver?: string; instructions?: string } | undefined,
            polyline: stepPolyline?.encodedPolyline || '',
        };
    }
}

// Exportar instancia única (singleton)
export const googleRoutesService = new GoogleRoutesService();
export default googleRoutesService;

