/**
 * Google Maps Places API (New) Service
 * 
 * Búsqueda de lugares, puntos de interés y detalles
 * Versión nueva de la API con más de 200 millones de lugares
 */

import { GOOGLE_MAPS_CONFIG } from '../../config/api';
import { logger } from '../../utils/logger';
import { GoogleMapsServiceBase, LatLng } from './index';

// ===========================
// TIPOS Y INTERFACES
// ===========================

export interface Place {
    id: string;
    displayName: string;
    formattedAddress?: string;
    location: LatLng;
    types?: string[];
    rating?: number;
    userRatingCount?: number;
    businessStatus?: 'OPERATIONAL' | 'CLOSED_TEMPORARILY' | 'CLOSED_PERMANENTLY';
    priceLevel?: 'FREE' | 'INEXPENSIVE' | 'MODERATE' | 'EXPENSIVE' | 'VERY_EXPENSIVE';
    websiteUri?: string;
    phoneNumber?: string;
    openingHours?: {
        openNow?: boolean;
        weekdayDescriptions?: string[];
    };
}

export interface PlaceSearchRequest {
    location?: LatLng;
    radius?: number; // En metros (máximo 50,000)
    query?: string;
    types?: string[]; // Ej: ['restaurant', 'cafe', 'parking']
    maxResultCount?: number; // Máximo 20
    rankPreference?: 'RELEVANCE' | 'DISTANCE';
}

export interface NearbySearchRequest {
    location: LatLng;
    radius: number; // En metros
    types?: string[];
    maxResultCount?: number; // Máximo 20
    rankPreference?: 'POPULARITY' | 'DISTANCE';
}

// ===========================
// SERVICIO DE PLACES
// ===========================

class GooglePlacesService extends GoogleMapsServiceBase {
    
    /**
     * Busca lugares cercanos a una ubicación
     */
    async searchNearby(request: NearbySearchRequest): Promise<Place[]> {
        this.checkApiKey();
        
        await this.rateLimit(GOOGLE_MAPS_CONFIG.RATE_LIMITS.PLACES);
        
        const body: Record<string, unknown> = {
            locationRestriction: {
                circle: {
                    center: {
                        latitude: request.location.lat,
                        longitude: request.location.lng,
                    },
                    radius: Math.min(request.radius, 50000),
                },
            },
            maxResultCount: Math.min(request.maxResultCount || 20, 20),
            rankPreference: request.rankPreference || 'POPULARITY',
            languageCode: GOOGLE_MAPS_CONFIG.LANGUAGE,
        };
        
        if (request.types && request.types.length > 0) {
            body.includedTypes = request.types;
        }
        
        try {
            const response = await this.fetchAPI<Record<string, unknown>>(
                GOOGLE_MAPS_CONFIG.PLACES_NEARBY_API,
                {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'X-Goog-Api-Key': this.apiKey,
                        'X-Goog-FieldMask': 'places.id,places.displayName,places.formattedAddress,places.location,places.types,places.rating,places.userRatingCount',
                    },
                    body: JSON.stringify(body),
                },
                true,
                GOOGLE_MAPS_CONFIG.CACHE_TTL.PLACES
            );
            
            const places = response.places as Array<Record<string, unknown>> | undefined;
            if (!places || places.length === 0) {
                return [];
            }

            return places.map((place) => this.parsePlace(place));

        } catch (error: unknown) {
            const err = error as { message?: string };
            logger.error('Places: Error en búsqueda cercana', {
                request,
                error: err.message,
            });
            return [];
        }
    }
    
    /**
     * Busca lugares por texto
     */
    async searchText(query: string, location?: LatLng, radius?: number): Promise<Place[]> {
        this.checkApiKey();
        
        if (!query || query.trim().length === 0) {
            return [];
        }
        
        await this.rateLimit(GOOGLE_MAPS_CONFIG.RATE_LIMITS.PLACES);
        
        const body: Record<string, unknown> = {
            textQuery: query.trim(),
            maxResultCount: 20,
            languageCode: GOOGLE_MAPS_CONFIG.LANGUAGE,
            regionCode: GOOGLE_MAPS_CONFIG.REGION,
        };
        
        if (location && radius) {
            body.locationBias = {
                circle: {
                    center: {
                        latitude: location.lat,
                        longitude: location.lng,
                    },
                    radius: Math.min(radius, 50000),
                },
            };
        }
        
        try {
            const response = await this.fetchAPI<Record<string, unknown>>(
                `${GOOGLE_MAPS_CONFIG.PLACES_API}:searchText`,
                {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'X-Goog-Api-Key': this.apiKey,
                        'X-Goog-FieldMask': 'places.id,places.displayName,places.formattedAddress,places.location,places.types,places.rating,places.userRatingCount',
                    },
                    body: JSON.stringify(body),
                },
                true,
                GOOGLE_MAPS_CONFIG.CACHE_TTL.PLACES
            );
            
            const places = response.places as Array<Record<string, unknown>> | undefined;
            if (!places || places.length === 0) {
                return [];
            }

            return places.map((place) => this.parsePlace(place));

        } catch (error: unknown) {
            const err = error as { message?: string };
            logger.error('Places: Error en búsqueda de texto', {
                query,
                error: err.message,
            });
            return [];
        }
    }
    
    /**
     * Obtiene detalles de un lugar por su ID
     */
    async getPlaceDetails(placeId: string): Promise<Place | null> {
        this.checkApiKey();
        
        // Rate limiting
        await this.rateLimit(GOOGLE_MAPS_CONFIG.RATE_LIMITS.PLACES);
        
        try {
            const response = await this.fetchAPI<Record<string, unknown>>(
                `${GOOGLE_MAPS_CONFIG.PLACES_API}/${placeId}`,
                {
                    method: 'GET',
                    headers: {
                        'X-Goog-Api-Key': this.apiKey,
                        'X-Goog-FieldMask': 'id,displayName,formattedAddress,location,types,rating,userRatingCount,businessStatus,priceLevel,websiteUri,nationalPhoneNumber,currentOpeningHours',
                    },
                },
                true,
                GOOGLE_MAPS_CONFIG.CACHE_TTL.PLACES
            );
            
            return this.parsePlace(response);
            
        } catch (error: unknown) {
            const err = error as { message?: string };
            logger.error('Places: Error al obtener detalles del lugar', {
                placeId,
                error: err.message,
            });
            return null;
        }
    }
    
    /**
     * Busca parkings cercanos a una ubicación
     * Útil para operaciones de flota
     */
    async findNearbyParkings(location: LatLng, radius = 1000): Promise<Place[]> {
        return this.searchNearby({
            location,
            radius,
            types: ['parking'],
            maxResultCount: 20,
            rankPreference: 'DISTANCE',
        });
    }
    
    /**
     * Busca gasolineras cercanas
     * Útil para planificación de rutas
     */
    async findNearbyGasStations(location: LatLng, radius = 5000): Promise<Place[]> {
        return this.searchNearby({
            location,
            radius,
            types: ['gas_station'],
            maxResultCount: 20,
            rankPreference: 'DISTANCE',
        });
    }
    
    /**
     * Busca talleres mecánicos cercanos
     * Útil para mantenimiento de flota
     */
    async findNearbyRepairShops(location: LatLng, radius = 5000): Promise<Place[]> {
        return this.searchNearby({
            location,
            radius,
            types: ['car_repair'],
            maxResultCount: 20,
            rankPreference: 'DISTANCE',
        });
    }
    
    /**
     * Busca lugares por categoría personalizada
     */
    async findByCategory(
        location: LatLng,
        categories: string[],
        radius = 5000
    ): Promise<Place[]> {
        return this.searchNearby({
            location,
            radius,
            types: categories,
            maxResultCount: 20,
            rankPreference: 'POPULARITY',
        });
    }
    
    /**
     * Parsea respuesta de lugar a nuestro formato
     */
    private parsePlace(place: Record<string, unknown>): Place {
        const displayName = place.displayName as { text?: string } | undefined;
        const location = place.location as { latitude?: number; longitude?: number } | undefined;
        const openingHours = place.currentOpeningHours as { openNow?: boolean; weekdayDescriptions?: string[] } | undefined;
        return {
            id: place.id as string,
            displayName: displayName?.text || 'Sin nombre',
            formattedAddress: place.formattedAddress as string | undefined,
            location: {
                lat: location?.latitude || 0,
                lng: location?.longitude || 0,
            },
            types: (place.types as string[] | undefined) || [],
            rating: place.rating as number | undefined,
            userRatingCount: place.userRatingCount as number | undefined,
            businessStatus: place.businessStatus as Place['businessStatus'],
            priceLevel: place.priceLevel as Place['priceLevel'],
            websiteUri: place.websiteUri as string | undefined,
            phoneNumber: place.nationalPhoneNumber as string | undefined,
            openingHours: openingHours
                ? {
                      openNow: openingHours.openNow,
                      weekdayDescriptions: openingHours.weekdayDescriptions,
                  }
                : undefined,
        };
    }
}

// Exportar instancia única (singleton)
export const googlePlacesService = new GooglePlacesService();
export default googlePlacesService;

