/**
 * FASE 4: Tests para ContextualEngine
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

import { ContextualEngine } from './ContextualEngine';

describe('ContextualEngine', () => {
    let engine: ContextualEngine;
    
    beforeEach(() => {
        engine = new ContextualEngine();
    });
    
    afterEach(() => {
        engine.clearAllCache();
    });
    
    describe('Análisis básico', () => {
        it('debe analizar evento con contexto mínimo', () => {
            const result = engine.analyze('LEVE', {});
            
            expect(result).toHaveProperty('severityResult');
            expect(result).toHaveProperty('riskFactors');
            expect(result).toHaveProperty('recommendations');
            expect(result).toHaveProperty('analysisTimestamp');
            expect(result).toHaveProperty('cacheHit');
        });
        
        it('debe usar ContextualSeverityAdjuster para ajustar severidad', () => {
            const result = engine.analyze('LEVE', {
                pitch: 15,  // Pendiente pronunciada
                speed: 90,
                speedLimit: 50
            });
            
            expect(result.severityResult.baseSeverity).toBe('LEVE');
            expect(result.severityResult.adjustedSeverity).toBe('MODERADA');
            expect(result.severityResult.adjustments.length).toBeGreaterThan(0);
        });
    });
    
    describe('Factores de riesgo', () => {
        it('debe calcular factor de riesgo por pendiente', () => {
            const result = engine.analyze('MODERADA', {
                pitch: 15  // Pendiente pronunciada
            });
            
            expect(result.riskFactors.slope).toBeDefined();
            expect(result.riskFactors.slope).toBeGreaterThan(0);
        });
        
        it('debe calcular factor de riesgo por fatiga', () => {
            const result = engine.analyze('MODERADA', {
                sessionDuration: 18000  // 5 horas
            });
            
            expect(result.riskFactors.fatigue).toBeDefined();
            expect(result.riskFactors.fatigue).toBeGreaterThan(0.5);
        });
        
        it('debe calcular riesgo total (overall)', () => {
            const result = engine.analyze('MODERADA', {
                pitch: 15,
                sessionDuration: 18000
            });
            
            expect(result.riskFactors.overall).toBeDefined();
            expect(result.riskFactors.overall).toBeGreaterThan(0);
        });
        
        it('debe retornar overall=0 si no hay factores de riesgo', () => {
            const result = engine.analyze('LEVE', {});
            
            expect(result.riskFactors.overall).toBe(0);
        });
    });
    
    describe('Recomendaciones', () => {
        it('debe generar recomendaciones para severidad GRAVE', () => {
            const result = engine.analyze('GRAVE', {});
            
            expect(result.recommendations.length).toBeGreaterThan(0);
            expect(result.recommendations[0]).toContain('Revisar');
        });
        
        it('debe generar recomendación por pendiente pronunciada', () => {
            const result = engine.analyze('LEVE', {
                pitch: 20  // Pendiente extrema
            });
            
            const slopeRec = result.recommendations.find(r => r.includes('pendiente'));
            expect(slopeRec).toBeDefined();
        });
        
        it('debe generar recomendación por exceso de velocidad', () => {
            const result = engine.analyze('LEVE', {
                speed: 120,
                speedLimit: 50
            });
            
            const speedRec = result.recommendations.find(r => r.includes('velocidad'));
            expect(speedRec).toBeDefined();
        });
        
        it('debe generar recomendación por fatiga', () => {
            const result = engine.analyze('LEVE', {
                sessionDuration: 21600  // 6 horas
            });
            
            const fatigueRec = result.recommendations.find(r => r.includes('Sesión prolongada'));
            expect(fatigueRec).toBeDefined();
        });
        
        it('debe generar recomendación por múltiples eventos', () => {
            const result = engine.analyze('LEVE', {
                previousEvents: 10
            });
            
            const multipleRec = result.recommendations.find(r => r.includes('Múltiples eventos'));
            expect(multipleRec).toBeDefined();
        });
    });
    
    describe('Cache de sesión', () => {
        it('NO debe usar cache en primer análisis', () => {
            const result = engine.analyze('LEVE', {
                sessionId: 'session-1',
                vehicleId: 'vehicle-1'
            });
            
            expect(result.cacheHit).toBe(false);
        });
        
        it('debe usar cache en segundo análisis de misma sesión', () => {
            engine.analyze('LEVE', {
                sessionId: 'session-1',
                vehicleId: 'vehicle-1'
            });
            
            const result2 = engine.analyze('MODERADA', {
                sessionId: 'session-1'
            });
            
            expect(result2.cacheHit).toBe(true);
        });
        
        it('debe cachear contexto de vehículo y sesión', () => {
            engine.analyze('LEVE', {
                sessionId: 'session-1',
                vehicleId: 'vehicle-1',
                vehicleType: 'ambulancia',
                sessionDuration: 3600
            });
            
            const stats = engine.getCacheStats();
            expect(stats.size).toBe(1);
            expect(stats.entries[0].sessionId).toBe('session-1');
        });
        
        it('debe limpiar cache de sesión específica', () => {
            engine.analyze('LEVE', { sessionId: 'session-1' });
            engine.clearSessionCache('session-1');
            
            const stats = engine.getCacheStats();
            expect(stats.size).toBe(0);
        });
        
        it('debe limpiar todo el cache', () => {
            engine.analyze('LEVE', { sessionId: 'session-1' });
            engine.analyze('LEVE', { sessionId: 'session-2' });
            
            engine.clearAllCache();
            
            const stats = engine.getCacheStats();
            expect(stats.size).toBe(0);
        });
    });
    
    describe('Estadísticas de cache', () => {
        it('debe retornar estadísticas correctas', () => {
            engine.analyze('LEVE', { sessionId: 'session-1' });
            engine.analyze('LEVE', { sessionId: 'session-2' });
            
            const stats = engine.getCacheStats();
            
            expect(stats.size).toBe(2);
            expect(stats.maxSize).toBe(100);
            expect(stats.entries.length).toBe(2);
        });
        
        it('debe incrementar hitCount en cache hits', () => {
            // Primer análisis crea cache (hitCount = 0)
            engine.analyze('LEVE', { sessionId: 'session-1', vehicleId: 'v1' });
            
            // Segundo análisis usa cache (hitCount = 1)
            engine.analyze('LEVE', { sessionId: 'session-1' });
            
            // Tercer análisis usa cache (hitCount = 2)
            engine.analyze('LEVE', { sessionId: 'session-1' });
            
            const stats = engine.getCacheStats();
            // hitCount es 2 porque hubo 2 hits después de la creación
            expect(stats.entries[0].hitCount).toBeGreaterThanOrEqual(1);
        });
    });
    
    describe('Contexto enriquecido', () => {
        it('debe manejar todos los campos de contexto', () => {
            const result = engine.analyze('LEVE', {
                vehicleId: 'vehicle-1',
                vehicleType: 'ambulancia',
                sessionId: 'session-1',
                sessionDuration: 3600,
                sessionDistance: 50,
                timestamp: new Date(),
                timeOfDay: 'noche',
                dayOfWeek: 5,
                previousEvents: 3,
                averageSI: 0.25,
                pitch: 10,
                speed: 80,
                speedLimit: 50,
                rotativo: true
            });
            
            expect(result).toBeDefined();
            expect(result.severityResult).toBeDefined();
        });
        
        it('debe funcionar con contexto parcial', () => {
            const result = engine.analyze('MODERADA', {
                pitch: 15
            });
            
            expect(result).toBeDefined();
            expect(result.riskFactors.slope).toBeGreaterThan(0);
        });
    });
    
    describe('Integración con otros detectores', () => {
        it('debe usar SlopeDetector para calcular factor de riesgo', () => {
            const result = engine.analyze('LEVE', {
                pitch: 20  // Pendiente extrema
            });
            
            expect(result.riskFactors.slope).toBeGreaterThan(0.5);
        });
        
        it('debe calcular riesgo combinado correctamente', () => {
            const result = engine.analyze('LEVE', {
                pitch: 20,
                sessionDuration: 21600  // 6 horas
            });
            
            expect(result.riskFactors.overall).toBeGreaterThan(0);
            expect(result.riskFactors.slope).toBeDefined();
            expect(result.riskFactors.fatigue).toBeDefined();
        });
    });
});
