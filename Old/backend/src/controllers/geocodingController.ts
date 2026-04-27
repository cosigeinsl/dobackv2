import { Request, Response } from 'express';
import { unifiedCache } from '../services/UnifiedCacheService';
import { logger } from '../utils/logger';

interface GeocodingRequest {
    lat: number;
    lng: number;
}

interface BatchGeocodingRequest {
    coordinates: Array<{ lat: number; lng: number }>;
}

interface NominatimResponse {
    address?: {
        road?: string;
        street?: string;
        highway?: string;
        city?: string;
        town?: string;
        village?: string;
        suburb?: string;
        state?: string;
        country?: string;
        house_number?: string;
    };
    display_name?: string;
}

interface GeocodeResult {
    address: string;
    quality: 'high' | 'medium' | 'low';
    cached: boolean;
}

/**
 * Construir dirección legible desde respuesta de Nominatim
 */
function buildAddress(addressData: { road?: string; house_number?: string; street?: string; highway?: string; city?: string; town?: string; village?: string; municipality?: string; state?: string }): string {
    const parts: string[] = [];

    // Calle + número
    if (addressData.road) {
        let street = addressData.road;
        if (addressData.house_number) {
            street += ` ${addressData.house_number}`;
        }
        parts.push(street);
    } else if (addressData.street) {
        parts.push(addressData.street);
    } else if (addressData.highway) {
        parts.push(addressData.highway);
    }

    // Ciudad/Pueblo
    const city = addressData.city || addressData.town || addressData.village || addressData.municipality;
    if (city) {
        parts.push(city);
    }

    // Provincia (solo si es diferente a la ciudad)
    if (addressData.state && addressData.state !== city) {
        parts.push(addressData.state);
    }

    return parts.length > 0 ? parts.join(', ') : 'Ubicación desconocida';
}

/**
 * Evaluar calidad del geocoding
 */
function assessQuality(addressData: { road?: string; house_number?: string; street?: string; highway?: string }): 'high' | 'medium' | 'low' {
    if (addressData.road && addressData.house_number) {
        return 'high'; // Calle + número
    }
    if (addressData.road || addressData.street || addressData.highway) {
        return 'medium'; // Solo calle
    }
    return 'low'; // Solo zona/barrio
}

/**
 * Geocodificar usando Nominatim (sin caché)
 */
async function geocodeFromNominatim(lat: number, lng: number): Promise<{ address: string; road: string; city: string; quality: 'high' | 'medium' | 'low' }> {
    const nominatimUrl = `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&zoom=18&addressdetails=1`;

    const response = await fetch(nominatimUrl, {
        headers: {
            'User-Agent': 'DobackSoft/1.0 (https://dobacksoft.com)',
            'Accept': 'application/json',
            'Accept-Language': 'es-ES,es;q=0.9,en;q=0.8'
        }
    });

    if (!response.ok) {
        throw new Error(`Nominatim API error: ${response.status} ${response.statusText}`);
    }

    const data = await response.json() as NominatimResponse;

    // Procesar la respuesta de Nominatim
    let address = '';
    let road = '';
    let city = '';

    if (data.address) {
        // Priorizar road, street, highway
        road = data.address.road || data.address.street || data.address.highway || '';

        // Priorizar city, town, village
        city = data.address.city || data.address.town || data.address.village || '';

        // Construir dirección completa
        address = buildAddress(data.address);
    }

    // Si no hay dirección específica, usar display_name
    if (!address && data.display_name) {
        address = data.display_name;
    }

    // Fallback si no hay nada
    if (!address) {
        address = `${lat.toFixed(4)}, ${lng.toFixed(4)}`;
    }

    const quality = data.address ? assessQuality(data.address) : 'low';

    return { address, road, city, quality };
}

/**
 * Endpoint para geocodificación inversa usando caché de BD
 * Esto evita problemas de CORS desde el frontend y mejora el rendimiento
 */
export const reverseGeocode = async (req: Request, res: Response) => {
    try {
        const { lat, lng }: GeocodingRequest = req.body;

        if (!lat || !lng || typeof lat !== 'number' || typeof lng !== 'number') {
            return res.status(400).json({
                error: 'Coordenadas inválidas. Se requieren lat y lng como números.'
            });
        }

        // Validar rango de coordenadas
        if (lat < -90 || lat > 90 || lng < -180 || lng > 180) {
            return res.status(400).json({
                error: 'Coordenadas fuera de rango válido.'
            });
        }

        // Redondear a 4 decimales (~11 metros de precisión) para el caché
        const latRounded = Math.round(lat * 10000) / 10000;
        const lonRounded = Math.round(lng * 10000) / 10000;
        const cacheKey = `${latRounded},${lonRounded}`;

        // ✅ PRIMERO: Buscar en caché de BD
        const cached = await unifiedCache.get<GeocodeResult>('geocode', cacheKey);

        if (cached && cached.address) {
            logger.debug('✅ Geocodificación desde caché', { lat, lng, address: cached.address });

            // Extraer road y city del address si es posible
            const parts = cached.address.split(', ');
            const road = parts[0] || '';
            const city = parts[1] || '';

            return res.json({
                address: cached.address,
                road,
                city,
                lat,
                lng,
                success: true,
                cached: true
            });
        }

        // ✅ NO está en caché: geocodificar con Nominatim
        logger.info('Geocodificando con Nominatim (no en caché)', { lat, lng });

        const { address, road, city, quality } = await geocodeFromNominatim(lat, lng);

        // ✅ Guardar en caché de BD
        await unifiedCache.set('geocode', cacheKey, {
            lat: latRounded,
            lon: lonRounded,
            address,
            quality
        });

        logger.info('Geocodificación completada y guardada en caché', {
            lat,
            lng,
            address,
            road,
            city,
            quality
        });

        res.json({
            address,
            road,
            city,
            lat,
            lng,
            success: true,
            cached: false
        });

    } catch (error) {
        logger.error('Error en geocodificación inversa', { error });

        res.status(500).json({
            error: 'Error interno del servidor en geocodificación',
            details: error instanceof Error ? error.message : 'Error desconocido'
        });
    }
};

/**
 * Endpoint batch para geocodificar múltiples coordenadas
 * Optimizado para rankings, mapas y PDFs
 */
export const reverseGeocodeBatch = async (req: Request, res: Response) => {
    try {
        const { coordinates }: BatchGeocodingRequest = req.body;

        if (!Array.isArray(coordinates) || coordinates.length === 0) {
            return res.status(400).json({
                error: 'Se requiere un array de coordenadas: [{ lat, lng }, ...]'
            });
        }

        if (coordinates.length > 100) {
            return res.status(400).json({
                error: 'Máximo 100 coordenadas por batch'
            });
        }

        logger.info(`Geocodificando batch de ${coordinates.length} coordenadas`);

        const results: Array<{
            lat: number;
            lng: number;
            address: string;
            road: string;
            city: string;
            cached: boolean;
            success: boolean;
        }> = [];

        // Procesar en lotes de 5 para respetar rate limiting de Nominatim
        const BATCH_SIZE = 5;
        const DELAY_BETWEEN_BATCHES = 1100; // 1.1 segundos entre lotes

        for (let i = 0; i < coordinates.length; i += BATCH_SIZE) {
            const batch = coordinates.slice(i, i + BATCH_SIZE);

            const batchPromises = batch.map(async ({ lat, lng }) => {
                // Validar coordenadas
                if (typeof lat !== 'number' || typeof lng !== 'number' ||
                    lat < -90 || lat > 90 || lng < -180 || lng > 180) {
                    return {
                        lat,
                        lng,
                        address: `${lat.toFixed(4)}, ${lng.toFixed(4)}`,
                        road: '',
                        city: '',
                        cached: false,
                        success: false
                    };
                }

                // Redondear para caché
                const latRounded = Math.round(lat * 10000) / 10000;
                const lonRounded = Math.round(lng * 10000) / 10000;
                const cacheKey = `${latRounded},${lonRounded}`;

                // Buscar en caché
                const cached = await unifiedCache.get<GeocodeResult>('geocode', cacheKey);

                if (cached && cached.address) {
                    const parts = cached.address.split(', ');
                    return {
                        lat,
                        lng,
                        address: cached.address,
                        road: parts[0] || '',
                        city: parts[1] || '',
                        cached: true,
                        success: true
                    };
                }

                // No está en caché: geocodificar
                try {
                    const { address, road, city, quality } = await geocodeFromNominatim(lat, lng);

                    // Guardar en caché
                    await unifiedCache.set('geocode', cacheKey, {
                        lat: latRounded,
                        lon: lonRounded,
                        address,
                        quality
                    });

                    return {
                        lat,
                        lng,
                        address,
                        road,
                        city,
                        cached: false,
                        success: true
                    };
                } catch (error) {
                    logger.warn('Error geocodificando coordenada en batch', { lat, lng, error });
                    return {
                        lat,
                        lng,
                        address: `${lat.toFixed(4)}, ${lng.toFixed(4)}`,
                        road: '',
                        city: '',
                        cached: false,
                        success: false
                    };
                }
            });

            const batchResults = await Promise.all(batchPromises);
            results.push(...batchResults);

            // Rate limiting: esperar entre lotes (excepto el último)
            if (i + BATCH_SIZE < coordinates.length) {
                await new Promise(resolve => setTimeout(resolve, DELAY_BETWEEN_BATCHES));
            }
        }

        const cachedCount = results.filter(r => r.cached).length;
        logger.info(`Batch completado: ${cachedCount}/${results.length} desde caché`);

        res.json({
            results,
            total: results.length,
            cached: cachedCount,
            success: true
        });

    } catch (error) {
        logger.error('Error en geocodificación batch', { error });

        res.status(500).json({
            error: 'Error interno del servidor en geocodificación batch',
            details: error instanceof Error ? error.message : 'Error desconocido'
        });
    }
};


