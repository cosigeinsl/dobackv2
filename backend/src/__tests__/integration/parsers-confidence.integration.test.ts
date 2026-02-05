/**
 * ✅ PLASMA: Tests de Integración para Parsers con Confidence
 */

import { parseGPSRobust } from '../../services/parsers/RobustGPSParser';
import { parseStabilityRobust } from '../../services/parsers/RobustStabilityParser';
import { setupTestDatabase, teardownTestDatabase, createCompleteTestData } from '../../test/utils/testDatabase';
import { getTestPrisma } from '../../test/utils/testDatabase';
import { UnifiedFileProcessorV2 } from '../../services/upload/UnifiedFileProcessorV2';

describe('Parsers - Confidence Integration', () => {
    let testData: {
        organizationId: string;
        userId: string;
        vehicleId: string;
        sessionId: string;
        lensId: string;
    };

    beforeAll(async () => {
        await setupTestDatabase();
        testData = await createCompleteTestData();
    });

    afterAll(async () => {
        await teardownTestDatabase();
    });

    describe('GPS Parser - Confidence', () => {
        it('debería calcular confidence al parsear GPS', () => {
            const gpsContent = `GPS;01/15/2024
10:00:00,40.4168,-3.7038,0,60.5,8,1.5,3D
10:00:01,40.4169,-3.7039,0,61.0,10,1.2,3D
10:00:02,40.4170,-3.7040,0,62.0,6,2.5,3D`;

            const buffer = Buffer.from(gpsContent, 'utf-8');
            const result = parseGPSRobust(buffer);

            expect(result.puntos.length).toBeGreaterThan(0);
            
            // Verificar que puntos tienen confidence
            result.puntos.forEach(punto => {
                expect(punto.confidence).toBeDefined();
                expect(punto.confidence).toBeGreaterThanOrEqual(0.0);
                expect(punto.confidence).toBeLessThanOrEqual(1.0);
            });

            // Punto con más satélites debería tener más confianza
            const puntoConMasSatelites = result.puntos.find(p => p.satellites >= 8);
            const puntoConMenosSatelites = result.puntos.find(p => p.satellites < 6);
            
            if (puntoConMasSatelites && puntoConMenosSatelites) {
                expect(puntoConMasSatelites.confidence).toBeGreaterThan(puntoConMenosSatelites.confidence);
            }
        });

        it('debería persistir confidence en GpsMeasurement', async () => {
            const gpsContent = `GPS;01/15/2024
10:00:00,40.4168,-3.7038,0,60.5,10,1.0,3D`;

            const buffer = Buffer.from(gpsContent, 'utf-8');
            const result = parseGPSRobust(buffer);

            expect(result.puntos.length).toBeGreaterThan(0);
            const punto = result.puntos[0];

            // Simular persistencia (en realidad se hace en UnifiedFileProcessorV2)
            const prisma = getTestPrisma();
            const measurement = await prisma.gpsMeasurement.create({
                data: {
                    sessionId: testData.sessionId,
                    timestamp: punto.timestamp,
                    latitude: punto.latitude,
                    longitude: punto.longitude,
                    altitude: punto.altitude,
                    speed: punto.speed,
                    satellites: punto.satellites,
                    hdop: punto.hdop,
                    confidence: punto.confidence
                }
            });

            expect(measurement.confidence).toBeDefined();
            expect(measurement.confidence).toBe(punto.confidence);
        });
    });

    describe('Stability Parser - Confidence', () => {
        it('debería calcular confidence al parsear Estabilidad', () => {
            const stabilityContent = `ESTABILIDAD;01/15/2024 10:00:00
10:00:00,500,300,9810,100,50,20,0,0,0,0,0,0,0,0,0,75,0,0
10:00:01,500,300,9810,100,50,20,0,0,0,0,0,0,0,0,0,80,0,0
10:00:02,500,300,9810,100,50,20,0,0,0,0,0,0,0,0,0,85,0,0`;

            const buffer = Buffer.from(stabilityContent, 'utf-8');
            const result = parseStabilityRobust(buffer);

            expect(result.mediciones.length).toBeGreaterThan(0);
            
            // Verificar que mediciones tienen confidence
            result.mediciones.forEach(medicion => {
                expect(medicion.confidence).toBeDefined();
                expect(medicion.confidence).toBeGreaterThanOrEqual(0.0);
                expect(medicion.confidence).toBeLessThanOrEqual(1.0);
            });
        });

        it('debería persistir confidence en StabilityMeasurement', async () => {
            const stabilityContent = `ESTABILIDAD;01/15/2024 10:00:00
10:00:00,500,300,9810,100,50,20,0,0,0,0,0,0,0,0,0,75,0,0`;

            const buffer = Buffer.from(stabilityContent, 'utf-8');
            const result = parseStabilityRobust(buffer);

            expect(result.mediciones.length).toBeGreaterThan(0);
            const medicion = result.mediciones[0];

            // Simular persistencia
            const prisma = getTestPrisma();
            const measurement = await prisma.stabilityMeasurement.create({
                data: {
                    sessionId: testData.sessionId,
                    timestamp: medicion.timestamp,
                    ax: medicion.ax,
                    ay: medicion.ay,
                    az: medicion.az,
                    gx: medicion.gx,
                    gy: medicion.gy,
                    gz: medicion.gz,
                    si: medicion.si,
                    confidence: medicion.confidence
                }
            });

            expect(measurement.confidence).toBeDefined();
            expect(measurement.confidence).toBe(medicion.confidence);
        });
    });

    describe('Rango de confidence válido', () => {
        it('debería asegurar que confidence está en [0.0, 1.0] para GPS', () => {
            const gpsContent = `GPS;01/15/2024
10:00:00,40.4168,-3.7038,0,60.5,2,10.0,3D`;

            const buffer = Buffer.from(gpsContent, 'utf-8');
            const result = parseGPSRobust(buffer);

            result.puntos.forEach(punto => {
                expect(punto.confidence).toBeGreaterThanOrEqual(0.0);
                expect(punto.confidence).toBeLessThanOrEqual(1.0);
            });
        });

        it('debería asegurar que confidence está en [0.0, 1.0] para Estabilidad', () => {
            const stabilityContent = `ESTABILIDAD;01/15/2024 10:00:00
10:00:00,500,300,9810,100,50,20,0,0,0,0,0,0,0,0,0,150,0,0`;

            const buffer = Buffer.from(stabilityContent, 'utf-8');
            const result = parseStabilityRobust(buffer);

            result.mediciones.forEach(medicion => {
                expect(medicion.confidence).toBeGreaterThanOrEqual(0.0);
                expect(medicion.confidence).toBeLessThanOrEqual(1.0);
            });
        });
    });
});
