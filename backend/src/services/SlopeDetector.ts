/**
 * FASE 2: Slope Detector
 * 
 * Detector de pendientes pronunciadas y situaciones peligrosas
 * relacionadas con la inclinación del terreno.
 * 
 * Usa el ángulo pitch (inclinación frontal) para detectar:
 * - Pendientes pronunciadas (subida/bajada)
 * - Frenadas en bajada peligrosas
 * - Aceleraciones en subida excesivas
 * 
 * @author DobackSoft
 * @version 1.0
 */

import { logger } from '../utils/logger';

export interface SlopeEvent {
    type: 'PENDIENTE_PRONUNCIADA' | 'FRENADA_BAJADA_PELIGROSA' | 'ACELERACION_SUBIDA_EXCESIVA';
    severity: 'LEVE' | 'MODERADA' | 'GRAVE';
    pitch: number;  // Ángulo pitch en grados
    longitudinalAccel: number;  // Aceleración longitudinal (ay) en m/s²
    speed?: number;  // Velocidad en km/h
    timestamp: Date;
    description: string;
}

export interface SlopeDetectorConfig {
    // Umbrales de pitch (en grados)
    steepUphillThreshold: number;      // default: 12°
    steepDownhillThreshold: number;    // default: -8°
    extremeUphillThreshold: number;    // default: 18°
    extremeDownhillThreshold: number;  // default: -12°
    
    // Umbrales de aceleración longitudinal (m/s²)
    moderateBrakingThreshold: number;  // default: -3.0 m/s²
    hardBrakingThreshold: number;      // default: -5.0 m/s²
    moderateAccelThreshold: number;    // default: 3.0 m/s²
    hardAccelThreshold: number;        // default: 5.0 m/s²
    
    // Velocidad mínima para detectar eventos (km/h)
    minSpeedKmh: number;               // default: 10 km/h
}

/**
 * Configuración por defecto del detector de pendientes
 */
export const DEFAULT_SLOPE_CONFIG: SlopeDetectorConfig = {
    steepUphillThreshold: 12,
    steepDownhillThreshold: -8,
    extremeUphillThreshold: 18,
    extremeDownhillThreshold: -12,
    moderateBrakingThreshold: -3.0,
    hardBrakingThreshold: -5.0,
    moderateAccelThreshold: 3.0,
    hardAccelThreshold: 5.0,
    minSpeedKmh: 10
};

/**
 * Detector de pendientes y situaciones peligrosas relacionadas
 */
export class SlopeDetector {
    private config: SlopeDetectorConfig;
    
    constructor(config: Partial<SlopeDetectorConfig> = {}) {
        this.config = { ...DEFAULT_SLOPE_CONFIG, ...config };
    }
    
    /**
     * Detecta eventos relacionados con pendientes
     * 
     * @param pitch - Ángulo pitch en grados (positivo = subida, negativo = bajada)
     * @param longitudinalAccel - Aceleración longitudinal (ay) en m/s²
     * @param speed - Velocidad en km/h
     * @param timestamp - Timestamp del evento
     * @returns Array de eventos detectados
     */
    detect(
        pitch: number,
        longitudinalAccel: number,
        speed: number,
        timestamp: Date
    ): SlopeEvent[] {
        const events: SlopeEvent[] = [];
        
        // Filtrar si velocidad es muy baja
        if (speed < this.config.minSpeedKmh) {
            return events;
        }
        
        // 1. Detectar pendiente pronunciada
        const slopeEvent = this.detectSteepSlope(pitch, timestamp);
        if (slopeEvent) {
            events.push(slopeEvent);
        }
        
        // 2. Detectar frenada en bajada peligrosa
        const downhillBraking = this.detectDownhillBraking(
            pitch,
            longitudinalAccel,
            speed,
            timestamp
        );
        if (downhillBraking) {
            events.push(downhillBraking);
        }
        
        // 3. Detectar aceleración en subida excesiva
        const uphillAccel = this.detectUphillAcceleration(
            pitch,
            longitudinalAccel,
            speed,
            timestamp
        );
        if (uphillAccel) {
            events.push(uphillAccel);
        }
        
        return events;
    }
    
    /**
     * Detecta pendientes pronunciadas (subida o bajada)
     */
    private detectSteepSlope(pitch: number, timestamp: Date): SlopeEvent | null {
        // Pendiente pronunciada hacia arriba
        if (pitch >= this.config.steepUphillThreshold) {
            const severity = pitch >= this.config.extremeUphillThreshold ? 'GRAVE' : 'MODERADA';
            const description = pitch >= this.config.extremeUphillThreshold
                ? `Pendiente extrema de subida: ${pitch.toFixed(1)}°`
                : `Pendiente pronunciada de subida: ${pitch.toFixed(1)}°`;
            
            return {
                type: 'PENDIENTE_PRONUNCIADA',
                severity,
                pitch,
                longitudinalAccel: 0,
                timestamp,
                description
            };
        }
        
        // Pendiente pronunciada hacia abajo
        if (pitch <= this.config.steepDownhillThreshold) {
            const severity = pitch <= this.config.extremeDownhillThreshold ? 'GRAVE' : 'MODERADA';
            const description = pitch <= this.config.extremeDownhillThreshold
                ? `Pendiente extrema de bajada: ${Math.abs(pitch).toFixed(1)}°`
                : `Pendiente pronunciada de bajada: ${Math.abs(pitch).toFixed(1)}°`;
            
            return {
                type: 'PENDIENTE_PRONUNCIADA',
                severity,
                pitch,
                longitudinalAccel: 0,
                timestamp,
                description
            };
        }
        
        return null;
    }
    
    /**
     * Detecta frenada peligrosa en bajada
     * 
     * Condición: pendiente de bajada (pitch < -8°) + frenada fuerte (ay < -3.0 m/s²)
     */
    private detectDownhillBraking(
        pitch: number,
        longitudinalAccel: number,
        speed: number,
        timestamp: Date
    ): SlopeEvent | null {
        // Solo detectar en bajadas
        if (pitch >= this.config.steepDownhillThreshold) {
            return null;
        }
        
        // Solo detectar si hay frenada
        if (longitudinalAccel >= this.config.moderateBrakingThreshold) {
            return null;
        }
        
        // Clasificar severidad según intensidad de frenada y pendiente
        let severity: 'LEVE' | 'MODERADA' | 'GRAVE';
        
        if (
            longitudinalAccel <= this.config.hardBrakingThreshold &&
            pitch <= this.config.extremeDownhillThreshold
        ) {
            severity = 'GRAVE';
        } else if (
            longitudinalAccel <= this.config.hardBrakingThreshold ||
            pitch <= this.config.extremeDownhillThreshold
        ) {
            severity = 'MODERADA';
        } else {
            severity = 'LEVE';
        }
        
        const description = `Frenada en bajada (${Math.abs(pitch).toFixed(1)}°, ${Math.abs(longitudinalAccel).toFixed(1)} m/s²)`;
        
        logger.info('Frenada en bajada detectada', {
            pitch,
            longitudinalAccel,
            speed,
            severity
        });
        
        return {
            type: 'FRENADA_BAJADA_PELIGROSA',
            severity,
            pitch,
            longitudinalAccel,
            speed,
            timestamp,
            description
        };
    }
    
    /**
     * Detecta aceleración excesiva en subida
     * 
     * Condición: pendiente de subida (pitch > 12°) + aceleración fuerte (ay > 3.0 m/s²)
     */
    private detectUphillAcceleration(
        pitch: number,
        longitudinalAccel: number,
        speed: number,
        timestamp: Date
    ): SlopeEvent | null {
        // Solo detectar en subidas
        if (pitch <= this.config.steepUphillThreshold) {
            return null;
        }
        
        // Solo detectar si hay aceleración significativa
        if (longitudinalAccel <= this.config.moderateAccelThreshold) {
            return null;
        }
        
        // Clasificar severidad
        let severity: 'LEVE' | 'MODERADA' | 'GRAVE';
        
        if (
            longitudinalAccel >= this.config.hardAccelThreshold &&
            pitch >= this.config.extremeUphillThreshold
        ) {
            severity = 'GRAVE';
        } else if (
            longitudinalAccel >= this.config.hardAccelThreshold ||
            pitch >= this.config.extremeUphillThreshold
        ) {
            severity = 'MODERADA';
        } else {
            severity = 'LEVE';
        }
        
        const description = `Aceleración en subida (${pitch.toFixed(1)}°, ${longitudinalAccel.toFixed(1)} m/s²)`;
        
        return {
            type: 'ACELERACION_SUBIDA_EXCESIVA',
            severity,
            pitch,
            longitudinalAccel,
            speed,
            timestamp,
            description
        };
    }
    
    /**
     * Calcula factor de riesgo adicional por pendiente (0-1)
     * Para ajuste contextual de severidad
     */
    getSlopeRiskFactor(pitch: number): number {
        const absPitch = Math.abs(pitch);
        
        if (absPitch < this.config.steepUphillThreshold) {
            return 0;  // Sin riesgo adicional
        }
        
        if (absPitch >= this.config.extremeUphillThreshold) {
            return 1;  // Riesgo máximo
        }
        
        // Interpolación lineal entre umbral pronunciado y extremo
        const range = this.config.extremeUphillThreshold - this.config.steepUphillThreshold;
        const factor = (absPitch - this.config.steepUphillThreshold) / range;
        
        return Math.min(Math.max(factor, 0), 1);
    }
}

/**
 * Instancia por defecto del detector
 */
export const slopeDetector = new SlopeDetector();
