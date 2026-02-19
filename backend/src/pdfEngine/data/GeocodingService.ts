/**
 * PDF Engine — Geocoding Service
 *
 * Geocodificación inversa unificada para informes PDF.
 * Usa Nominatim (OSM) via el backend existente con caché Redis.
 *
 * Garantías:
 *   - NUNCA devuelve coordenadas crudas (e.g. "40.4168, -3.7038")
 *   - Si falla, devuelve "Ubicación no disponible"
 *   - Rate limiting: 5 requests por 1.1 segundos (respeta Nominatim)
 *   - Cache: Redis con clave redondeada a 4 decimales (~11m precisión)
 */

// eslint-disable-next-line @typescript-eslint/ban-ts-comment
// @ts-ignore falta tipos
import fetch from 'node-fetch';
import { logger } from '../../utils/logger';

// ────────────────────────────────────────
// Types
// ────────────────────────────────────────

export interface GeocodedLocation {
    lat: number;
    lon: number;
    address: string;
    road?: string;
    city?: string;
    cached: boolean;
}

interface BatchResult {
    success: boolean;
    address?: string;
    road?: string;
    city?: string;
    cached?: boolean;
}

// ────────────────────────────────────────
// Constants
// ────────────────────────────────────────

const FALLBACK_TEXT = 'Ubicación no disponible';
const BATCH_SIZE = 50;        // Max coordinates per batch
const BATCH_DELAY_MS = 300;   // Delay between batches to respect rate limits
const REQUEST_TIMEOUT_MS = 15000;

// ────────────────────────────────────────
// Internal helpers
// ────────────────────────────────────────

function isValidCoordinate(lat: number, lon: number): boolean {
    return (
        typeof lat === 'number' && typeof lon === 'number' &&
        !isNaN(lat) && !isNaN(lon) &&
        lat >= -90 && lat <= 90 &&
        lon >= -180 && lon <= 180 &&
        // Exclude null island / (0,0)
        !(lat === 0 && lon === 0)
    );
}

function formatCoordinate(lat: number, lon: number): string {
    return `Coord: ${lat.toFixed(4)}, ${lon.toFixed(4)}`;
}

// ────────────────────────────────────────
// GeocodingService
// ────────────────────────────────────────

export class GeocodingService {
    /** Base URL for the backend geocoding endpoint */
    private static baseUrl: string = '';

    /**
     * Initialize with the backend base URL.
     * Call once at startup or before first use.
     */
    static init(backendBaseUrl: string): void {
        this.baseUrl = backendBaseUrl.replace(/\/$/, '');
    }

    /**
     * Reverse geocode a single coordinate.
     * Returns a human-readable address or fallback text.
     */
    static async reverseGeocode(lat: number, lon: number): Promise<string> {
        if (!isValidCoordinate(lat, lon)) {
            return FALLBACK_TEXT;
        }

        try {
            const results = await this.batchGeocode([{ lat, lon }]);
            return results[0]?.address ?? FALLBACK_TEXT;
        } catch {
            return FALLBACK_TEXT;
        }
    }

    /**
     * Batch reverse geocode multiple coordinates.
     * Returns array of addresses in same order as input.
     * Invalid coordinates get FALLBACK_TEXT without making API calls.
     */
    static async batchGeocode(
        coordinates: Array<{ lat: number; lon: number }>
    ): Promise<GeocodedLocation[]> {
        if (coordinates.length === 0) return [];

        const results: GeocodedLocation[] = coordinates.map(c => ({
            lat: c.lat,
            lon: c.lon,
            address: FALLBACK_TEXT,
            cached: false,
        }));

        // Separate valid vs invalid coordinates
        const validIndices: number[] = [];
        const validCoords: Array<{ lat: number; lng: number }> = [];

        for (let i = 0; i < coordinates.length; i++) {
            const { lat, lon } = coordinates[i];
            if (isValidCoordinate(lat, lon)) {
                validIndices.push(i);
                validCoords.push({ lat, lng: lon });
            }
        }

        if (validCoords.length === 0) return results;

        // Process in batches
        for (let batchStart = 0; batchStart < validCoords.length; batchStart += BATCH_SIZE) {
            const batch = validCoords.slice(batchStart, batchStart + BATCH_SIZE);
            const batchIndices = validIndices.slice(batchStart, batchStart + BATCH_SIZE);

            try {
                const batchResults = await this.fetchBatch(batch);

                for (let j = 0; j < batchResults.length; j++) {
                    const originalIdx = batchIndices[j];
                    const result = batchResults[j];

                    if (result.success && result.address) {
                        results[originalIdx] = {
                            ...results[originalIdx],
                            address: result.address,
                            road: result.road,
                            city: result.city,
                            cached: result.cached ?? false,
                        };
                    }
                    // If not successful, keeps FALLBACK_TEXT
                }
            } catch (error) {
                logger.warn('GeocodingService: batch failed, coordinates will use fallback', {
                    batchStart,
                    batchSize: batch.length,
                    error: error instanceof Error ? error.message : String(error),
                });
            }

            // Delay between batches to respect rate limits
            if (batchStart + BATCH_SIZE < validCoords.length) {
                await new Promise(resolve => setTimeout(resolve, BATCH_DELAY_MS));
            }
        }

        return results;
    }

    /**
     * Geocode a list of items that have lat/lon fields, populating a `location` field.
     * Generic helper for any event/violation/point data.
     */
    static async geocodeItems<T extends { lat: number; lon: number; location?: string }>(
        items: T[]
    ): Promise<T[]> {
        if (items.length === 0) return items;

        const coordinates = items.map(item => ({ lat: item.lat, lon: item.lon }));
        const geocoded = await this.batchGeocode(coordinates);

        return items.map((item, idx) => ({
            ...item,
            location: geocoded[idx]?.address ?? FALLBACK_TEXT,
        }));
    }

    // ── Private ──

    private static async fetchBatch(
        coordinates: Array<{ lat: number; lng: number }>
    ): Promise<BatchResult[]> {
        // Try internal batch endpoint first (direct function call in same process)
        try {
            return await this.fetchBatchViaAPI(coordinates);
        } catch (error) {
            logger.warn('GeocodingService: API batch failed, trying direct Nominatim', {
                error: error instanceof Error ? error.message : String(error),
            });
            return this.fetchBatchViaNominatim(coordinates);
        }
    }

    private static async fetchBatchViaAPI(
        coordinates: Array<{ lat: number; lng: number }>
    ): Promise<BatchResult[]> {
        if (!this.baseUrl) {
            throw new Error('GeocodingService not initialized (call GeocodingService.init())');
        }

        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

        const response = await fetch(`${this.baseUrl}/api/geocoding/reverse-batch`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ coordinates }),
            signal: controller.signal,
        });
        clearTimeout(timeout);

        if (!response.ok) {
            throw new Error(`Geocoding API returned ${response.status}`);
        }

        const data = await response.json();

        if (!data.results || !Array.isArray(data.results)) {
            throw new Error('Invalid geocoding API response');
        }

        return data.results.map((r: any) => ({
            success: r.success === true,
            address: r.address || undefined,
            road: r.road || undefined,
            city: r.city || undefined,
            cached: r.cached || false,
        }));
    }

    /**
     * Fallback: direct Nominatim reverse geocoding (one by one with rate limiting).
     */
    private static async fetchBatchViaNominatim(
        coordinates: Array<{ lat: number; lng: number }>
    ): Promise<BatchResult[]> {
        const results: BatchResult[] = [];

        for (const coord of coordinates) {
            try {
                const url = `https://nominatim.openstreetmap.org/reverse?format=json&lat=${coord.lat}&lon=${coord.lng}&zoom=18`;

                const controller = new AbortController();
                const timeout = setTimeout(() => controller.abort(), 5000);

                const res = await fetch(url, {
                    headers: {
                        'User-Agent': 'DobackSoft-PDFEngine/2.0',
                        'Accept-Language': 'es',
                    },
                    signal: controller.signal,
                });
                clearTimeout(timeout);

                if (res.ok) {
                    const data = await res.json();
                    const addr = data.address;
                    const road = addr?.road || addr?.pedestrian || addr?.path || '';
                    const city = addr?.city || addr?.town || addr?.village || '';
                    const address = [road, city].filter(Boolean).join(', ') || data.display_name?.split(',').slice(0, 3).join(',') || FALLBACK_TEXT;

                    results.push({ success: true, address, road, city, cached: false });
                } else {
                    results.push({ success: false });
                }

                // Nominatim rate limit: 1 request per second
                await new Promise(resolve => setTimeout(resolve, 1100));
            } catch {
                results.push({ success: false });
            }
        }

        return results;
    }
}
