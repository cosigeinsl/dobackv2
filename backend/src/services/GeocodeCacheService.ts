/**
 * 📍 GEOCODE CACHE SERVICE
 * 
 * Servicio para cachear direcciones geocodificadas en PostgreSQL
 * Evita llamadas repetidas a Nominatim y acelera generación de narrativas
 * 
 * @version 1.0
 * @date 2026-01-08
 */

import { prisma } from '../lib/prisma';
import { logger } from '../utils/logger';

interface GeocodeResult {
    address: string;
    quality: 'high' | 'medium' | 'low';
    cached: boolean;
}

class GeocodeCacheService {
    private pendingRequests: Map<string, Promise<GeocodeResult | null>> = new Map();
    private readonly MAX_CONCURRENT = 5; // ✅ NUEVO: Máximo 5 requests paralelas

    /**
     * ✅ NUEVO: Geocodificar múltiples coordenadas en batch con paralelización
     */
    async getAddressBatch(
        coordinates: Array<{ lat: number; lon: number }>
    ): Promise<Map<string, string>> {
        const results = new Map<string, string>();
        const promises: Promise<void>[] = [];
        
        // Procesar en lotes de MAX_CONCURRENT
        for (let i = 0; i < coordinates.length; i += this.MAX_CONCURRENT) {
            const batch = coordinates.slice(i, i + this.MAX_CONCURRENT);
            
            const batchPromises = batch.map(async ({ lat, lon }) => {
                const key = `${lat.toFixed(4)},${lon.toFixed(4)}`;
                try {
                    const result = await this.getAddress(lat, lon);
                    if (result?.address) {
                        results.set(key, result.address);
                    } else {
                        results.set(key, `${lat.toFixed(4)}°, ${lon.toFixed(4)}°`);
                    }
                } catch (error: any) {
                    results.set(key, `${lat.toFixed(4)}°, ${lon.toFixed(4)}°`);
                }
            });
            
            // Esperar que este lote complete antes de continuar
            await Promise.all(batchPromises);
            
            // Rate limiting: esperar 200ms entre lotes para respetar Nominatim
            if (i + this.MAX_CONCURRENT < coordinates.length) {
                await new Promise(resolve => setTimeout(resolve, 200));
            }
        }
        
        return results;
    }

    /**
     * Obtener dirección del cache o geocodificar si no existe
     */
    async getAddress(lat: number, lon: number): Promise<GeocodeResult | null> {
        // Redondear a 4 decimales (~11 metros de precisión)
        const latRounded = Math.round(lat * 10000) / 10000;
        const lonRounded = Math.round(lon * 10000) / 10000;

        try {
            // 1. Buscar en cache
            const cached = await prisma.$queryRaw<Array<{
                address: string;
                quality: string;
            }>>`
                SELECT address, quality
                FROM "GeocodeCache"
                WHERE latitude = ${latRounded}
                  AND longitude = ${lonRounded}
                LIMIT 1
            `;

            if (cached && cached.length > 0) {
                if (process.env.NODE_ENV === 'development') {
                    logger.debug('✅ Geocode cache HIT', { lat: latRounded, lon: lonRounded });
                }
                return {
                    address: cached[0].address,
                    quality: cached[0].quality as 'high' | 'medium' | 'low',
                    cached: true
                };
            }

            // 2. No está en cache, geocodificar
            if (process.env.NODE_ENV === 'development') {
                logger.debug('❌ Geocode cache MISS', { lat: latRounded, lon: lonRounded });
            }
            
            const geocoded = await this.geocode(lat, lon);
            
            if (!geocoded) {
                return null;
            }

            // 3. Guardar en cache para próximas veces
            await this.saveToCache(latRounded, lonRounded, geocoded.address, geocoded.quality);

            return {
                ...geocoded,
                cached: false
            };

        } catch (error: any) {
            logger.error('Error en geocode cache', { 
                error: error.message,
                lat: latRounded,
                lon: lonRounded
            });
            return null;
        }
    }

    /**
     * Geocodificar usando Nominatim
     */
    private async geocode(lat: number, lon: number): Promise<Omit<GeocodeResult, 'cached'> | null> {
        try {
            const url = `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lon}&addressdetails=1`;
            
            const response = await fetch(url, {
                headers: {
                    'User-Agent': 'DobackSoft/1.0 (Vehicle Tracking System)'
                }
            });

            if (!response.ok) {
                logger.warn('Nominatim API error', { status: response.status });
                return null;
            }

            const data = await response.json();

            if (!data || data.error) {
                return null;
            }

            // Construir dirección legible
            const address = this.buildAddress(data.address);
            const quality = this.assessQuality(data.address);

            return { address, quality };

        } catch (error: any) {
            logger.warn('Error geocodificando', { error: error.message, lat, lon });
            return null;
        }
    }

    /**
     * Construir dirección legible desde respuesta de Nominatim
     */
    private buildAddress(addressData: any): string {
        const parts: string[] = [];

        // Calle + número
        if (addressData.road) {
            let street = addressData.road;
            if (addressData.house_number) {
                street += ` ${addressData.house_number}`;
            }
            parts.push(street);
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
    private assessQuality(addressData: any): 'high' | 'medium' | 'low' {
        if (addressData.road && addressData.house_number) {
            return 'high'; // Calle + número
        }
        if (addressData.road) {
            return 'medium'; // Solo calle
        }
        return 'low'; // Solo zona/barrio
    }

    /**
     * Guardar en cache
     */
    private async saveToCache(
        lat: number, 
        lon: number, 
        address: string, 
        quality: 'high' | 'medium' | 'low'
    ): Promise<void> {
        try {
            await prisma.$executeRaw`
                INSERT INTO "GeocodeCache" (latitude, longitude, address, quality)
                VALUES (${lat}, ${lon}, ${address}, ${quality})
                ON CONFLICT (latitude, longitude) 
                DO UPDATE SET 
                    address = EXCLUDED.address,
                    quality = EXCLUDED.quality,
                    "updatedAt" = NOW()
            `;

            if (process.env.NODE_ENV === 'development') {
                logger.debug('💾 Geocode guardado en cache', { lat, lon, address });
            }

        } catch (error: any) {
            logger.error('Error guardando en geocode cache', { 
                error: error.message,
                lat,
                lon
            });
        }
    }

    /**
     * Limpiar cache antiguo (opcional, para mantenimiento)
     * Elimina entradas con más de X días
     */
    async cleanOldCache(daysOld: number = 90): Promise<number> {
        try {
            const result = await prisma.$executeRaw`
                DELETE FROM "GeocodeCache"
                WHERE "createdAt" < NOW() - INTERVAL '${daysOld} days'
            `;

            logger.info(`🧹 Geocode cache limpiado: ${result} entradas eliminadas`);
            return Number(result);

        } catch (error: any) {
            logger.error('Error limpiando geocode cache', { error: error.message });
            return 0;
        }
    }

    /**
     * Obtener estadísticas del cache
     */
    async getStats(): Promise<{
        total: number;
        byQuality: { high: number; medium: number; low: number };
        oldestEntry: Date | null;
        newestEntry: Date | null;
    }> {
        try {
            const [stats] = await prisma.$queryRaw<Array<{
                total: bigint;
                high: bigint;
                medium: bigint;
                low: bigint;
                oldest: Date | null;
                newest: Date | null;
            }>>`
                SELECT 
                    COUNT(*) as total,
                    SUM(CASE WHEN quality = 'high' THEN 1 ELSE 0 END) as high,
                    SUM(CASE WHEN quality = 'medium' THEN 1 ELSE 0 END) as medium,
                    SUM(CASE WHEN quality = 'low' THEN 1 ELSE 0 END) as low,
                    MIN("createdAt") as oldest,
                    MAX("createdAt") as newest
                FROM "GeocodeCache"
            `;

            return {
                total: Number(stats?.total || 0),
                byQuality: {
                    high: Number(stats?.high || 0),
                    medium: Number(stats?.medium || 0),
                    low: Number(stats?.low || 0)
                },
                oldestEntry: stats?.oldest || null,
                newestEntry: stats?.newest || null
            };

        } catch (error: any) {
            logger.error('Error obteniendo stats de geocode cache', { error: error.message });
            return {
                total: 0,
                byQuality: { high: 0, medium: 0, low: 0 },
                oldestEntry: null,
                newestEntry: null
            };
        }
    }
}

// Exportar instancia única (singleton)
export const geocodeCacheService = new GeocodeCacheService();
