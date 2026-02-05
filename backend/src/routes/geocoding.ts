import { Router } from 'express';
import { reverseGeocode, reverseGeocodeBatch } from '../controllers/geocodingController';

const router = Router();

/**
 * POST /api/geocoding/reverse
 * Geocodificación inversa usando caché de BD + Nominatim como fallback
 * 
 * Body: { lat: number, lng: number }
 * Response: { address: string, road?: string, city?: string, success: boolean, cached: boolean }
 */
router.post('/reverse', reverseGeocode);

/**
 * POST /api/geocoding/reverse-batch
 * Geocodificación inversa batch para múltiples coordenadas
 * Optimizado para rankings, mapas y PDFs
 * 
 * Body: { coordinates: [{ lat: number, lng: number }, ...] }
 * Response: { results: [...], total: number, cached: number, success: boolean }
 */
router.post('/reverse-batch', reverseGeocodeBatch);

export default router;
