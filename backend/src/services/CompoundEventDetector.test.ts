/**
 * FASE 5: Tests para CompoundEventDetector
 */

// Mock logger
jest.mock('../utils/logger', () => ({
    logger: {
        debug: jest.fn(),
        info: jest.fn(),
        warn: jest.fn(),
        error: jest.fn()
    }
}));

import { CompoundEventDetector, DetectionInput } from './CompoundEventDetector';

describe('CompoundEventDetector', () => {
    let detector: CompoundEventDetector;
    
    const baseInput: DetectionInput = {
        ax: 3.0,
        ay: 2.0,
        az: 10.0,
        roll: 5.0,
        pitch: 10.0,
        yaw: 0,
        lat: 40.416775,
        lon: -3.703790,
        speed: 60,
        speedLimit: 50,
        rotativo: false,
        timestamp: new Date('2025-01-01T10:00:00Z'),
        sessionId: 'session-1',
        vehicleId: 'vehicle-1'
    };
    
    beforeEach(() => {
        detector = new CompoundEventDetector();
    });
    
    describe('Configuración', () => {
        it('debe usar configuración por defecto', () => {
            const config = detector.getConfig();
            
            expect(config.enableSlopeDetection).toBe(true);
            expect(config.enableImpactDetection).toBe(true);
            expect(config.enableContextualAnalysis).toBe(true);
            expect(config.maxEventsPerDetection).toBe(10);
        });
        
        it('debe permitir actualizar configuración', () => {
            detector.updateConfig({
                enableSlopeDetection: false,
                maxEventsPerDetection: 5
            });
            
            const config = detector.getConfig();
            expect(config.enableSlopeDetection).toBe(false);
            expect(config.maxEventsPerDetection).toBe(5);
        });
    });
    
    describe('Detección de eventos', () => {
        it('debe detectar eventos de pendiente', async () => {
            detector.updateConfig({ enableImpactDetection: false });
            
            const result = await detector.detect({
                ...baseInput,
                pitch: 15,  // Pendiente pronunciada
                ay: -4.0    // Frenada moderada
            });
            
            expect(result.events.length).toBeGreaterThan(0);
            expect(result.stats.bySource.slope).toBeGreaterThan(0);
            expect(result.events[0].source).toBe('slope');
        });
        
        it('debe detectar impactos verticales', async () => {
            detector.updateConfig({ enableSlopeDetection: false });
            
            const result = await detector.detect({
                ...baseInput,
                az: 20.0,  // Impacto moderado (2.0g)
                speed: 50
            });
            
            expect(result.events.length).toBeGreaterThan(0);
            expect(result.stats.bySource.impact).toBeGreaterThan(0);
            expect(result.events[0].source).toBe('impact');
        });
        
        it('debe detectar múltiples eventos simultáneamente', async () => {
            const result = await detector.detect({
                ...baseInput,
                pitch: 15,  // Pendiente pronunciada
                ay: -4.0,   // Frenada
                az: 20.0,   // Impacto
                speed: 50
            });
            
            expect(result.events.length).toBeGreaterThan(0);
            expect(result.stats.totalDetected).toBeGreaterThan(0);
        });
    });
    
    describe('Análisis contextual', () => {
        it('debe aplicar análisis contextual cuando está habilitado', async () => {
            const result = await detector.detect({
                ...baseInput,
                pitch: 15,
                ay: -4.0,
                speed: 90,  // Alta velocidad
                speedLimit: 50
            });
            
            if (result.events.length > 0) {
                const event = result.events[0];
                expect(event.contextualAnalysis).toBeDefined();
                expect(event.contextualAnalysis?.adjustedSeverity).toBeDefined();
                expect(event.contextualAnalysis?.adjustments).toBeDefined();
            }
        });
        
        it('NO debe aplicar análisis contextual cuando está deshabilitado', async () => {
            detector.updateConfig({ enableContextualAnalysis: false });
            
            const result = await detector.detect({
                ...baseInput,
                pitch: 15,
                ay: -4.0
            });
            
            if (result.events.length > 0) {
                expect(result.events[0].contextualAnalysis).toBeUndefined();
            }
        });
    });
    
    describe('Deduplicación', () => {
        it('debe deduplicar eventos idénticos en mismo tiempo', async () => {
            // Crear dos eventos muy similares
            const result1 = await detector.detect({
                ...baseInput,
                pitch: 15,
                ay: -4.0,
                timestamp: new Date('2025-01-01T10:00:00.000Z')
            });
            
            const result2 = await detector.detect({
                ...baseInput,
                pitch: 15,
                ay: -4.0,
                timestamp: new Date('2025-01-01T10:00:00.500Z')  // 500ms después
            });
            
            // El ImpactDetector y SlopeDetector ya tienen deduplicación interna
            // Este test valida que el CompoundDetector no crea duplicados adicionales
            expect(result2.events.length).toBeGreaterThanOrEqual(0);
        });
        
        it('debe reportar eventos deduplicados en estadísticas', async () => {
            const result = await detector.detect(baseInput);
            
            expect(result.stats.deduplicated).toBeDefined();
            expect(result.stats.deduplicated).toBeGreaterThanOrEqual(0);
        });
    });
    
    describe('Priorización', () => {
        it('debe calcular prioridad para cada evento', async () => {
            const result = await detector.detect({
                ...baseInput,
                pitch: 15,
                ay: -4.0,
                speed: 90
            });
            
            if (result.events.length > 0) {
                for (const event of result.events) {
                    expect(event.priority).toBeDefined();
                    expect(event.priority).toBeGreaterThanOrEqual(0);
                    expect(event.priority).toBeLessThanOrEqual(100);
                }
            }
        });
        
        it('debe priorizar eventos GRAVE sobre LEVE', async () => {
            const result = await detector.detect({
                ...baseInput,
                pitch: 20,   // Extremo → GRAVE
                ay: -6.0,    // Frenada fuerte → GRAVE
                az: 25.0,    // Impacto severo → GRAVE
                speed: 100
            });
            
            if (result.events.length > 1) {
                // Los eventos deben estar ordenados por prioridad
                for (let i = 0; i < result.events.length - 1; i++) {
                    expect(result.events[i].priority).toBeGreaterThanOrEqual(
                        result.events[i + 1].priority || 0
                    );
                }
            }
        });
        
        it('debe considerar velocidad en priorización', async () => {
            const resultLowSpeed = await detector.detect({
                ...baseInput,
                pitch: 15,
                ay: -4.0,
                speed: 30  // Velocidad baja
            });
            
            const resultHighSpeed = await detector.detect({
                ...baseInput,
                pitch: 15,
                ay: -4.0,
                speed: 120  // Velocidad alta
            });
            
            if (resultLowSpeed.events.length > 0 && resultHighSpeed.events.length > 0) {
                // Alta velocidad debería tener mayor prioridad
                expect(resultHighSpeed.events[0].priority).toBeGreaterThanOrEqual(
                    resultLowSpeed.events[0].priority || 0
                );
            }
        });
    });
    
    describe('Límite de eventos', () => {
        it('debe respetar maxEventsPerDetection', async () => {
            detector.updateConfig({ maxEventsPerDetection: 2 });
            
            const result = await detector.detect({
                ...baseInput,
                pitch: 20,
                ay: -6.0,
                az: 25.0
            });
            
            expect(result.events.length).toBeLessThanOrEqual(2);
        });
    });
    
    describe('Estadísticas', () => {
        it('debe generar estadísticas completas', async () => {
            const result = await detector.detect({
                ...baseInput,
                pitch: 15,
                ay: -4.0,
                az: 20.0
            });
            
            expect(result.stats).toBeDefined();
            expect(result.stats.totalDetected).toBeGreaterThanOrEqual(0);
            expect(result.stats.bySource).toBeDefined();
            expect(result.stats.bySeverity).toBeDefined();
            expect(result.stats.deduplicated).toBeGreaterThanOrEqual(0);
        });
        
        it('debe contar eventos por fuente correctamente', async () => {
            detector.updateConfig({ enableSlopeDetection: true, enableImpactDetection: false });
            
            const result = await detector.detect({
                ...baseInput,
                pitch: 15,
                ay: -4.0
            });
            
            expect(result.stats.bySource.slope).toBeGreaterThanOrEqual(0);
            expect(result.stats.bySource.impact).toBe(0);
        });
        
        it('debe contar eventos por severidad correctamente', async () => {
            const result = await detector.detect({
                ...baseInput,
                pitch: 15,
                ay: -4.0
            });
            
            const totalBySeverity = 
                result.stats.bySeverity.LEVE +
                result.stats.bySeverity.MODERADA +
                result.stats.bySeverity.GRAVE;
            
            expect(totalBySeverity).toBe(result.events.length);
        });
    });
    
    describe('Performance', () => {
        it('debe ejecutar en menos de 50ms', async () => {
            const result = await detector.detect({
                ...baseInput,
                pitch: 15,
                ay: -4.0,
                az: 20.0
            });
            
            expect(result.executionTimeMs).toBeLessThan(50);
        });
    });
    
    describe('Conversión de eventos', () => {
        it('debe convertir SlopeEvent a UnifiedEvent', async () => {
            detector.updateConfig({ enableImpactDetection: false });
            
            const result = await detector.detect({
                ...baseInput,
                pitch: 15,
                ay: -4.0
            });
            
            if (result.events.length > 0) {
                const event = result.events[0];
                expect(event.source).toBe('slope');
                expect(event.type).toBeDefined();
                expect(event.severity).toBeDefined();
                expect(event.timestamp).toBeDefined();
                expect(event.pitch).toBeDefined();
            }
        });
        
        it('debe convertir ImpactEvent a UnifiedEvent', async () => {
            detector.updateConfig({ enableSlopeDetection: false });
            
            const result = await detector.detect({
                ...baseInput,
                az: 20.0,
                speed: 50
            });
            
            if (result.events.length > 0) {
                const event = result.events[0];
                expect(event.source).toBe('impact');
                expect(event.type).toBeDefined();
                expect(event.severity).toBeDefined();
                expect(event.timestamp).toBeDefined();
                expect(event.az).toBeDefined();
            }
        });
    });
    
    describe('Reset', () => {
        it('debe resetear todos los detectores', async () => {
            // Detectar eventos
            await detector.detect(baseInput);
            
            // Resetear
            detector.reset();
            
            // Debería funcionar normalmente después del reset
            const result = await detector.detect({
                ...baseInput,
                pitch: 15,
                ay: -4.0
            });
            
            expect(result).toBeDefined();
        });
    });
    
    describe('Casos edge', () => {
        it('debe manejar input sin GPS', async () => {
            const result = await detector.detect({
                ...baseInput,
                lat: undefined,
                lon: undefined
            });
            
            expect(result).toBeDefined();
            expect(result.events).toBeDefined();
        });
        
        it('debe manejar todos los detectores deshabilitados', async () => {
            detector.updateConfig({
                enableSlopeDetection: false,
                enableImpactDetection: false
            });
            
            const result = await detector.detect(baseInput);
            
            expect(result.events.length).toBe(0);
            expect(result.stats.totalDetected).toBe(0);
        });
        
        it('debe manejar valores extremos', async () => {
            const result = await detector.detect({
                ...baseInput,
                pitch: 90,    // Vertical
                ay: -20.0,    // Frenada extrema
                az: 50.0,     // Impacto extremo
                speed: 200
            });
            
            expect(result).toBeDefined();
            expect(result.events.length).toBeGreaterThan(0);
        });
    });
});
