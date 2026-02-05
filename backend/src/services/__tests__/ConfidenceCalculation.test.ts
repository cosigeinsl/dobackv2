/**
 * ✅ PLASMA: Tests Unitarios para Cálculo de Confianza
 */

import {
    calculateEventConfidence,
    calculateGPSConfidence,
    calculateStabilityConfidence
} from '../../utils/confidenceCalculators';

describe('ConfidenceCalculation', () => {
    describe('calculateEventConfidence', () => {
        it('debería calcular confianza con GPS válido', () => {
            const confidence = calculateEventConfidence({
                gpsQuality: 85.5,
                gpsProximitySeconds: 3,
                siQuality: 'validated',
                gpsSatellites: 8,
                gpsHdop: 1.5,
                interpolatedGPS: false
            });

            expect(confidence).toBeGreaterThan(0.7);
            expect(confidence).toBeLessThanOrEqual(1.0);
            expect(confidence).toBeGreaterThanOrEqual(0.0);
        });

        it('debería calcular confianza sin GPS', () => {
            const confidence = calculateEventConfidence({
                gpsQuality: 0,
                gpsProximitySeconds: null,
                siQuality: 'validated',
                gpsSatellites: null,
                gpsHdop: null,
                interpolatedGPS: false
            });

            // Sin GPS, confianza base más baja pero aún válida
            expect(confidence).toBeGreaterThanOrEqual(0.6);
            expect(confidence).toBeLessThanOrEqual(1.0);
        });

        it('debería retornar confianza en rango [0.0, 1.0]', () => {
            // Caso extremo: todo perfecto
            const maxConfidence = calculateEventConfidence({
                gpsQuality: 100,
                gpsProximitySeconds: 1,
                siQuality: 'validated',
                gpsSatellites: 12,
                gpsHdop: 0.5,
                interpolatedGPS: false
            });

            expect(maxConfidence).toBeLessThanOrEqual(1.0);
            expect(maxConfidence).toBeGreaterThanOrEqual(0.0);

            // Caso extremo: todo malo
            const minConfidence = calculateEventConfidence({
                gpsQuality: 0,
                gpsProximitySeconds: 100,
                siQuality: 'raw',
                gpsSatellites: 2,
                gpsHdop: 10,
                interpolatedGPS: true
            });

            expect(minConfidence).toBeLessThanOrEqual(1.0);
            expect(minConfidence).toBeGreaterThanOrEqual(0.0);
        });

        it('debería aumentar confianza con GPS cercano (≤5s)', () => {
            const closeGPS = calculateEventConfidence({
                gpsQuality: 80,
                gpsProximitySeconds: 3,
                siQuality: 'validated'
            });

            const farGPS = calculateEventConfidence({
                gpsQuality: 80,
                gpsProximitySeconds: 20,
                siQuality: 'validated'
            });

            expect(closeGPS).toBeGreaterThan(farGPS);
        });

        it('debería aumentar confianza con SI validado', () => {
            const validated = calculateEventConfidence({
                gpsQuality: 80,
                gpsProximitySeconds: 5,
                siQuality: 'validated'
            });

            const raw = calculateEventConfidence({
                gpsQuality: 80,
                gpsProximitySeconds: 5,
                siQuality: 'raw'
            });

            expect(validated).toBeGreaterThan(raw);
        });

        it('debería penalizar GPS interpolado', () => {
            const interpolated = calculateEventConfidence({
                gpsQuality: 80,
                gpsProximitySeconds: 5,
                siQuality: 'validated',
                interpolatedGPS: true
            });

            const notInterpolated = calculateEventConfidence({
                gpsQuality: 80,
                gpsProximitySeconds: 5,
                siQuality: 'validated',
                interpolatedGPS: false
            });

            expect(notInterpolated).toBeGreaterThan(interpolated);
        });
    });

    describe('calculateGPSConfidence', () => {
        it('debería calcular confianza basada en satélites', () => {
            const highSatellites = calculateGPSConfidence(10, 1.5, 50);
            const lowSatellites = calculateGPSConfidence(3, 1.5, 50);

            expect(highSatellites).toBeGreaterThan(lowSatellites);
        });

        it('debería calcular confianza basada en HDOP', () => {
            const lowHdop = calculateGPSConfidence(8, 0.8, 50);
            const highHdop = calculateGPSConfidence(8, 4.0, 50);

            expect(lowHdop).toBeGreaterThan(highHdop);
        });

        it('debería retornar confianza en rango [0.0, 1.0]', () => {
            const confidence = calculateGPSConfidence(8, 1.5, 50);
            
            expect(confidence).toBeGreaterThanOrEqual(0.0);
            expect(confidence).toBeLessThanOrEqual(1.0);
        });

        it('debería penalizar velocidades imposibles', () => {
            const normalSpeed = calculateGPSConfidence(8, 1.5, 80);
            const impossibleSpeed = calculateGPSConfidence(8, 1.5, 250);

            expect(normalSpeed).toBeGreaterThan(impossibleSpeed);
        });

        it('debería penalizar si hay menos de 4 satélites', () => {
            const enoughSatellites = calculateGPSConfidence(6, 1.5, 50);
            const fewSatellites = calculateGPSConfidence(2, 1.5, 50);

            expect(enoughSatellites).toBeGreaterThan(fewSatellites);
        });
    });

    describe('calculateStabilityConfidence', () => {
        it('debería calcular confianza basada en SI validado', () => {
            const validated = calculateStabilityConfidence(0.75, true);
            const raw = calculateStabilityConfidence(0.75, false);

            expect(validated).toBeGreaterThan(raw);
        });

        it('debería retornar confianza en rango [0.0, 1.0]', () => {
            const confidence = calculateStabilityConfidence(0.80, true);
            
            expect(confidence).toBeGreaterThanOrEqual(0.0);
            expect(confidence).toBeLessThanOrEqual(1.0);
        });

        it('debería penalizar SI fuera de rango', () => {
            const validSI = calculateStabilityConfidence(0.75, true);
            const invalidSI = calculateStabilityConfidence(1.5, true);

            expect(validSI).toBeGreaterThan(invalidSI);
        });

        it('debería aumentar confianza para SI en rango típico (0.5-1.0)', () => {
            const typicalSI = calculateStabilityConfidence(0.80, true);
            const lowSI = calculateStabilityConfidence(0.30, true);

            // Ambos validados, pero typicalSI está en rango típico
            expect(typicalSI).toBeGreaterThan(lowSI);
        });
    });
});
