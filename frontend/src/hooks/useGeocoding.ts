import { useEffect, useState } from 'react';
import { GEOCODING_ENDPOINTS } from '../config/api';
import { logger } from '../utils/logger';

// Cache global para direcciones
const addressCache = new Map<string, string>();
const pendingRequests = new Set<string>();
let lastRequestTime = 0;
const MIN_REQUEST_INTERVAL = 800; // 800ms entre peticiones (balance entre velocidad y límites)
const MAX_RETRIES = 10; // Máximo de reintentos
const INITIAL_RETRY_DELAY = 1000; // 1 segundo inicial
const MAX_RETRY_DELAY = 30000; // 30 segundos máximo entre reintentos

interface UseGeocodingOptions {
    enabled?: boolean;
    fallbackToCoords?: boolean;
}

/**
 * Hook para obtener direcciones a partir de coordenadas GPS
 * Incluye rate limiting, caché y manejo de errores
 */
export const useGeocoding = (
    lat: number | null,
    lon: number | null,
    options: UseGeocodingOptions = {}
) => {
    const { enabled = true, fallbackToCoords = false } = options;
    const [address, setAddress] = useState<string | null>(null);
    const [loading, setLoading] = useState(false);

    useEffect(() => {
        // ✅ CORRECCIÓN: Validar también undefined y NaN, y convertir a números
        const numLat = lat != null ? Number(lat) : null;
        const numLon = lon != null ? Number(lon) : null;
        
        if (!enabled || numLat === null || numLon === null || 
            isNaN(numLat) || isNaN(numLon) ||
            numLat < -90 || numLat > 90 || numLon < -180 || numLon > 180) {
            setAddress(null);
            setLoading(false);
            return;
        }

        const key = `${numLat.toFixed(5)},${numLon.toFixed(5)}`;

        // Verificar caché primero
        if (addressCache.has(key)) {
            const cached = addressCache.get(key) ?? null;
            setAddress(cached || null);
            setLoading(false);
            return;
        }

        // Verificar si ya hay una petición pendiente
        if (pendingRequests.has(key)) {
            setLoading(true);
            return;
        }

        let cancelled = false;
        setLoading(true);

        // Rate limiting
        const now = Date.now();
        const timeSinceLastRequest = now - lastRequestTime;
        const delay = Math.max(0, MIN_REQUEST_INTERVAL - timeSinceLastRequest);

        const timeoutId = setTimeout(async () => {
            if (cancelled) return;

            pendingRequests.add(key);
            lastRequestTime = Date.now();

            // Función de reintento con backoff exponencial
            const attemptGeocoding = async (retryCount = 0): Promise<void> => {
                if (cancelled) return;

                try {
                    const controller = new AbortController();
                    const requestTimeout = setTimeout(() => controller.abort(), 10000); // 10 segundos timeout

                    // ✅ CORRECCIÓN: Usar valores numéricos validados
                    const response = await fetch(GEOCODING_ENDPOINTS.REVERSE, {
                        method: 'POST',
                        signal: controller.signal,
                        headers: {
                            'Content-Type': 'application/json',
                        },
                        body: JSON.stringify({ lat: numLat, lng: numLon })
                    });

                    clearTimeout(requestTimeout);

                    if (!response.ok) {
                        throw new Error(`HTTP ${response.status}`);
                    }

                    const data = await response.json();

                    if (cancelled) return;

                    // ✅ El backend ya devuelve la dirección formateada
                    const addr = data.address || null;

                    // Si no se encontró dirección y se permite fallback, usar coordenadas
                    const finalAddress = addr || (fallbackToCoords ? `${numLat.toFixed(4)}, ${numLon.toFixed(4)}` : null);

                    addressCache.set(key, finalAddress || '');
                    setAddress(finalAddress);
                    setLoading(false);
                    pendingRequests.delete(key);

                } catch (error: unknown) {
                    if (cancelled) return;
                    const errMsg = error instanceof Error ? error.message : String(error);
                    // Si aún tenemos reintentos disponibles, reintentar
                    if (retryCount < MAX_RETRIES) {
                        const retryDelay = Math.min(
                            INITIAL_RETRY_DELAY * Math.pow(2, retryCount),
                            MAX_RETRY_DELAY
                        );

                        logger.warn(`Error en geocodificación inversa (intento ${retryCount + 1}/${MAX_RETRIES + 1}), reintentando en ${retryDelay}ms:`, errMsg);

                        // Esperar antes de reintentar
                        await new Promise(resolve => setTimeout(resolve, retryDelay));

                        // Reintentar
                        return attemptGeocoding(retryCount + 1);
                    } else {
                        // Se agotaron los reintentos, usar fallback
                        logger.warn(`Error en geocodificación inversa después de ${MAX_RETRIES + 1} intentos, usando fallback:`, errMsg);
                        const fallback = fallbackToCoords ? `${numLat.toFixed(4)}, ${numLon.toFixed(4)}` : null;
                        addressCache.set(key, fallback || '');
                        setAddress(fallback);
                        setLoading(false);
                        pendingRequests.delete(key);
                    }
                }
            };

            // Iniciar el primer intento
            attemptGeocoding(0);
        }, delay);

        return () => {
            cancelled = true;
            clearTimeout(timeoutId);
        };
    }, [lat, lon, enabled, fallbackToCoords]);

    return { address, loading };
};

/**
 * Hook para obtener múltiples direcciones de forma eficiente
 */
export const useMultipleGeocoding = (coordinates: Array<{ lat: number, lng: number, id: string }>) => {
    const [addresses, setAddresses] = useState<Map<string, string>>(new Map());
    const [loading, setLoading] = useState(false);

    useEffect(() => {
        if (coordinates.length === 0) {
            setAddresses(new Map());
            setLoading(false);
            return;
        }

        let cancelled = false;
        setLoading(true);

        const processCoordinates = async () => {
            const newAddresses = new Map<string, string>();

            for (const coord of coordinates) {
                if (cancelled) break;

                // ✅ CORRECCIÓN: Validar coordenadas antes de procesar
                const numLat = coord.lat != null ? Number(coord.lat) : null;
                const numLng = coord.lng != null ? Number(coord.lng) : null;
                
                if (numLat === null || numLng === null || 
                    isNaN(numLat) || isNaN(numLng) ||
                    numLat < -90 || numLat > 90 || numLng < -180 || numLng > 180) {
                    logger.warn('Coordenadas inválidas en useMultipleGeocoding', { coord });
                    continue;
                }

                const key = `${numLat.toFixed(5)},${numLng.toFixed(5)}`;

                // Verificar caché
                if (addressCache.has(key)) {
                    const cached = addressCache.get(key) ?? undefined;
                    if (cached) {
                        newAddresses.set(coord.id, cached);
                    }
                    continue;
                }

                // Función de reintento con backoff exponencial para múltiples coordenadas
                const attemptGeocoding = async (retryCount = 0): Promise<void> => {
                    if (cancelled) return;

                    try {
                        // Rate limiting entre coordenadas
                        await new Promise(resolve => setTimeout(resolve, 200));

                        const controller = new AbortController();
                        const requestTimeout = setTimeout(() => controller.abort(), 10000);

                        // ✅ CORRECCIÓN: Usar valores numéricos validados
                        const response = await fetch(GEOCODING_ENDPOINTS.REVERSE, {
                            method: 'POST',
                            signal: controller.signal,
                            headers: {
                                'Content-Type': 'application/json',
                            },
                            body: JSON.stringify({ lat: numLat, lng: numLng })
                        });

                        clearTimeout(requestTimeout);

                        if (response.ok) {
                            const data = await response.json();
                            // ✅ El backend ya devuelve la dirección formateada
                            const addr = data.address || '';
                            addressCache.set(key, addr);
                            if (addr) {
                                newAddresses.set(coord.id, addr);
                            }
                        } else {
                            throw new Error(`HTTP ${response.status}`);
                        }
                    } catch (error: unknown) {
                        if (cancelled) return;
                        const errMsg = error instanceof Error ? error.message : String(error);
                        // Si aún tenemos reintentos disponibles, reintentar
                        if (retryCount < MAX_RETRIES) {
                            const retryDelay = Math.min(
                                INITIAL_RETRY_DELAY * Math.pow(2, retryCount),
                                MAX_RETRY_DELAY
                            );

                            logger.warn(`Error geocodificando coordenada ${coord.id} (intento ${retryCount + 1}/${MAX_RETRIES + 1}), reintentando en ${retryDelay}ms:`, errMsg);

                            // Esperar antes de reintentar
                            await new Promise(resolve => setTimeout(resolve, retryDelay));

                            // Reintentar
                            return attemptGeocoding(retryCount + 1);
                        } else {
                            // Se agotaron los reintentos
                            logger.warn(`Error geocodificando coordenada ${coord.id} después de ${MAX_RETRIES + 1} intentos:`, errMsg);
                        }
                    }
                };

                await attemptGeocoding(0);
            }

            if (!cancelled) {
                setAddresses(newAddresses);
                setLoading(false);
            }
        };

        processCoordinates();

        return () => {
            cancelled = true;
        };
    }, [coordinates]);

    return { addresses, loading };
};