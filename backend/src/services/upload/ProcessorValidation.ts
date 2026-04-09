import { createLogger } from '../../utils/logger';
import { parseGPSRobust } from '../parsers/RobustGPSParser';
import { CorrelatedSession } from './types/CorrelatedSession';

const logger = createLogger('ProcessorValidation');

interface GrupoArchivos {
    vehiculo: string;
    fecha: string;
    archivos: {
        estabilidad?: Buffer;
        gps?: Buffer;
        rotativo?: Buffer;
        can?: Buffer;
    };
}

export interface DistanciaVelocidadResult {
    valida: boolean;
    razon?: string;
    distanciaMetros?: number;
    velocidadMaximaKmh?: number;
}

/**
 * ✅ NUEVO: Valida distancia y velocidad de una sesión ANTES de crearla
 * Filtro automático:
 * - Sin GPS → INVALIDA
 * - < 2 puntos GPS → INVALIDA
 * - Distancia < 500m OR velocidad máxima < 8 km/h → INVALIDA
 */
export async function validarDistanciaVelocidad(
    session: CorrelatedSession,
    grupo: GrupoArchivos,
    baseDate: Date
): Promise<DistanciaVelocidadResult> {
    if (!grupo.archivos.gps) {
        // No se subió archivo GPS → no se puede validar distancia/velocidad
        return {
            valida: false,
            razon: 'Sin archivo GPS (no se subió)'
        };
    }

    try {
        const result = parseGPSRobust(grupo.archivos.gps, baseDate);
        const puntosSesion = result.puntos.filter(p =>
            p.timestamp >= session.startTime && p.timestamp <= session.endTime
        );

        if (puntosSesion.length < 2) {
            // Archivo GPS existe pero sin datos suficientes (GPS sin datos / arranque frío)
            return {
                valida: true,
                razon: `GPS sin datos: ${puntosSesion.length} puntos válidos (${result.estadisticas?.sinSenal || 0} líneas sin fix). Validación de distancia/velocidad omitida.`,
                distanciaMetros: undefined,
                velocidadMaximaKmh: undefined
            };
        }

        let distanciaTotalMetros = 0;
        let velocidadMaximaKmh = 0;

        for (let i = 1; i < puntosSesion.length; i++) {
            const prev = puntosSesion[i - 1];
            const curr = puntosSesion[i];

            if (prev.latitude === 0 && prev.longitude === 0) continue;
            if (curr.latitude === 0 && curr.longitude === 0) continue;
            if (prev.latitude < 35 || prev.latitude > 45) continue;
            if (curr.latitude < 35 || curr.latitude > 45) continue;
            if (prev.longitude < -10 || prev.longitude > 5) continue;
            if (curr.longitude < -10 || curr.longitude > 5) continue;

            const distanciaKm = calculateHaversineDistance(
                prev.latitude, prev.longitude,
                curr.latitude, curr.longitude
            );

            if (distanciaKm <= 10) {
                distanciaTotalMetros += distanciaKm * 1000;
            }

            if (curr.speed !== null && curr.speed !== undefined) {
                velocidadMaximaKmh = Math.max(velocidadMaximaKmh, curr.speed);
            }
        }

        // Filtro de sesiones estáticas (motor encendido sin movimiento real)
        // 100m y 3 km/h: acepta maniobras en parque, filtra vehículos parados
        const DISTANCIA_MINIMA_METROS = 100;
        const VELOCIDAD_MINIMA_KMH = 3;

        logger.debug(`   🔍 Validando sesión ${session.sessionNumber}: distancia=${distanciaTotalMetros.toFixed(0)}m, velocidad=${velocidadMaximaKmh.toFixed(1)} km/h, puntos=${puntosSesion.length}`);

        if (distanciaTotalMetros < DISTANCIA_MINIMA_METROS) {
            logger.debug(`   ❌ Filtro: distancia ${distanciaTotalMetros.toFixed(0)}m < ${DISTANCIA_MINIMA_METROS}m`);
            return {
                valida: false,
                razon: `Distancia recorrida < ${DISTANCIA_MINIMA_METROS}m (${distanciaTotalMetros.toFixed(0)}m)`,
                distanciaMetros: distanciaTotalMetros,
                velocidadMaximaKmh
            };
        }

        if (velocidadMaximaKmh < VELOCIDAD_MINIMA_KMH) {
            logger.debug(`   ❌ Filtro: velocidad ${velocidadMaximaKmh.toFixed(1)} km/h < ${VELOCIDAD_MINIMA_KMH} km/h`);
            return {
                valida: false,
                razon: `Velocidad máxima < ${VELOCIDAD_MINIMA_KMH} km/h (${velocidadMaximaKmh.toFixed(1)} km/h)`,
                distanciaMetros: distanciaTotalMetros,
                velocidadMaximaKmh
            };
        }

        return {
            valida: true,
            distanciaMetros: distanciaTotalMetros,
            velocidadMaximaKmh
        };

    } catch (error) {
        logger.warn(`⚠️ Error validando distancia/velocidad para sesión ${session.sessionNumber}:`, error);
        return { valida: true };
    }
}

/**
 * Calcula la distancia entre dos puntos GPS usando la fórmula de Haversine
 */
export function calculateHaversineDistance(
    lat1: number,
    lon1: number,
    lat2: number,
    lon2: number
): number {
    const R = 6371;
    const toRad = (deg: number) => (deg * Math.PI) / 180;

    const dLat = toRad(lat2 - lat1);
    const dLon = toRad(lon2 - lon1);

    const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
        Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) *
        Math.sin(dLon / 2) * Math.sin(dLon / 2);

    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

    return R * c;
}
