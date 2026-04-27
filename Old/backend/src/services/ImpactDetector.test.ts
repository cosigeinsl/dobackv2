/**
 * FASE 3A: Tests para ImpactDetector
 */

import { ImpactDetector, DEFAULT_IMPACT_CONFIG } from './ImpactDetector';

describe('ImpactDetector', () => {
    let detector: ImpactDetector;
    
    beforeEach(() => {
        detector = new ImpactDetector();
    });
    
    describe('Clasificación de impactos', () => {
        it('debe detectar impacto LEVE (>= 14.7 m/s²)', () => {
            const impact = detector.detect(
                15.0,  // az = 15.0 m/s² (1.53g)
                50,    // 50 km/h
                new Date()
            );
            
            expect(impact).not.toBeNull();
            expect(impact?.type).toBe('IMPACTO_BACHE_LEVE');
            expect(impact?.severity).toBe('LEVE');
            expect(impact?.verticalAccel).toBe(15.0);
        });
        
        it('debe detectar impacto MODERADO (>= 19.6 m/s²)', () => {
            const impact = detector.detect(
                20.0,  // az = 20.0 m/s² (2.04g)
                50,
                new Date()
            );
            
            expect(impact).not.toBeNull();
            expect(impact?.type).toBe('IMPACTO_BACHE_MODERADO');
            expect(impact?.severity).toBe('MODERADA');
        });
        
        it('debe detectar impacto SEVERO (>= 24.5 m/s²)', () => {
            const impact = detector.detect(
                25.0,  // az = 25.0 m/s² (2.55g)
                50,
                new Date()
            );
            
            expect(impact).not.toBeNull();
            expect(impact?.type).toBe('IMPACTO_BACHE_SEVERO');
            expect(impact?.severity).toBe('GRAVE');
        });
        
        it('NO debe detectar si az < umbral leve', () => {
            const impact = detector.detect(
                10.0,  // az = 10.0 m/s² (1.02g) - por debajo de 14.7
                50,
                new Date()
            );
            
            expect(impact).toBeNull();
        });
        
        it('debe usar valor absoluto de az (funciona con negativos)', () => {
            const impact = detector.detect(
                -20.0,  // az negativo
                50,
                new Date()
            );
            
            expect(impact).not.toBeNull();
            expect(impact?.type).toBe('IMPACTO_BACHE_MODERADO');
            expect(impact?.verticalAccel).toBe(20.0);  // Guardado como positivo
        });
    });
    
    describe('Filtro por velocidad', () => {
        it('NO debe detectar si velocidad < umbral (5 km/h)', () => {
            const impact = detector.detect(
                20.0,  // az alto
                3,     // velocidad muy baja
                new Date()
            );
            
            expect(impact).toBeNull();
        });
        
        it('debe detectar si velocidad >= umbral', () => {
            const impact = detector.detect(
                20.0,
                10,    // velocidad >= 5 km/h
                new Date()
            );
            
            expect(impact).not.toBeNull();
        });
    });
    
    describe('Deduplicación temporal', () => {
        it('debe deduplicar impactos en ventana de 1 segundo', () => {
            const timestamp1 = new Date('2025-01-01T10:00:00.000Z');
            const timestamp2 = new Date('2025-01-01T10:00:00.500Z');  // 500ms después
            
            const impact1 = detector.detect(20.0, 50, timestamp1);
            const impact2 = detector.detect(20.0, 50, timestamp2);
            
            expect(impact1).not.toBeNull();
            expect(impact2).toBeNull();  // Deduplicado
        });
        
        it('NO debe deduplicar si pasa la ventana temporal', () => {
            const timestamp1 = new Date('2025-01-01T10:00:00.000Z');
            const timestamp2 = new Date('2025-01-01T10:00:01.500Z');  // 1.5 segundos después
            
            const impact1 = detector.detect(20.0, 50, timestamp1);
            const impact2 = detector.detect(20.0, 50, timestamp2);
            
            expect(impact1).not.toBeNull();
            expect(impact2).not.toBeNull();  // NO deduplicado
        });
        
        it('debe resetear deduplicación al llamar reset()', () => {
            const timestamp1 = new Date('2025-01-01T10:00:00.000Z');
            const timestamp2 = new Date('2025-01-01T10:00:00.500Z');
            
            detector.detect(20.0, 50, timestamp1);
            detector.reset();  // Reset
            const impact2 = detector.detect(20.0, 50, timestamp2);
            
            expect(impact2).not.toBeNull();  // NO deduplicado tras reset
        });
    });
    
    describe('Campos del evento', () => {
        it('debe incluir verticalAccel y verticalAccelGs', () => {
            const impact = detector.detect(19.62, 50, new Date());
            
            expect(impact).not.toBeNull();
            expect(impact?.verticalAccel).toBe(19.62);
            expect(impact?.verticalAccelGs).toBeCloseTo(2.0, 1);  // 19.62 / 9.81 ≈ 2.0g
        });
        
        it('debe incluir speed si se proporciona', () => {
            const impact = detector.detect(20.0, 65, new Date());
            
            expect(impact?.speed).toBe(65);
        });
        
        it('debe incluir coordenadas GPS si se proporcionan', () => {
            const impact = detector.detect(
                20.0,
                50,
                new Date(),
                40.4168,   // lat
                -3.7038    // lon
            );
            
            expect(impact?.lat).toBe(40.4168);
            expect(impact?.lon).toBe(-3.7038);
        });
        
        it('debe incluir descripción legible', () => {
            const impact = detector.detect(19.62, 50, new Date());
            
            expect(impact?.description).toContain('Impacto moderado');
            expect(impact?.description).toContain('2.0');  // gs
            expect(impact?.description).toContain('19.6');  // m/s²
        });
    });
    
    describe('Umbrales en el borde', () => {
        it('debe clasificar 14.7 m/s² como LEVE (justo en umbral)', () => {
            const impact = detector.detect(14.7, 50, new Date());
            
            expect(impact?.type).toBe('IMPACTO_BACHE_LEVE');
        });
        
        it('debe clasificar 19.6 m/s² como MODERADO (justo en umbral)', () => {
            const impact = detector.detect(19.6, 50, new Date());
            
            expect(impact?.type).toBe('IMPACTO_BACHE_MODERADO');
        });
        
        it('debe clasificar 24.5 m/s² como SEVERO (justo en umbral)', () => {
            const impact = detector.detect(24.5, 50, new Date());
            
            expect(impact?.type).toBe('IMPACTO_BACHE_SEVERO');
        });
    });
    
    describe('Configuración personalizada', () => {
        it('debe permitir umbrales personalizados', () => {
            const customDetector = new ImpactDetector({
                leveThreshold: 12.0,     // Más sensible
                moderadoThreshold: 16.0,
                severoThreshold: 20.0
            });
            
            const impact = customDetector.detect(13.0, 50, new Date());
            
            expect(impact).not.toBeNull();
            expect(impact?.type).toBe('IMPACTO_BACHE_LEVE');
        });
        
        it('debe permitir ventana de deduplicación personalizada', () => {
            const customDetector = new ImpactDetector({
                deduplicationWindowMs: 2000  // 2 segundos
            });
            
            const timestamp1 = new Date('2025-01-01T10:00:00.000Z');
            const timestamp2 = new Date('2025-01-01T10:00:01.500Z');  // 1.5 segundos
            
            customDetector.detect(20.0, 50, timestamp1);
            const impact2 = customDetector.detect(20.0, 50, timestamp2);
            
            expect(impact2).toBeNull();  // Deduplicado con ventana de 2s
        });
        
        it('debe permitir velocidad mínima personalizada', () => {
            const customDetector = new ImpactDetector({
                minSpeedKmh: 20  // 20 km/h mínimo
            });
            
            const impact = customDetector.detect(20.0, 15, new Date());
            
            expect(impact).toBeNull();  // No detecta a 15 km/h
        });
    });
    
    describe('Método getLastImpactTimestamp', () => {
        it('debe retornar null inicialmente', () => {
            expect(detector.getLastImpactTimestamp()).toBeNull();
        });
        
        it('debe retornar timestamp del último impacto', () => {
            const timestamp = new Date('2025-01-01T10:00:00.000Z');
            detector.detect(20.0, 50, timestamp);
            
            expect(detector.getLastImpactTimestamp()).toEqual(timestamp);
        });
        
        it('debe retornar null después de reset', () => {
            detector.detect(20.0, 50, new Date());
            detector.reset();
            
            expect(detector.getLastImpactTimestamp()).toBeNull();
        });
    });
});
