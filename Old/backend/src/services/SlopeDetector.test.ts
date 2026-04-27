/**
 * FASE 2: Tests para SlopeDetector
 */

import { SlopeDetector, DEFAULT_SLOPE_CONFIG } from './SlopeDetector';

describe('SlopeDetector', () => {
    let detector: SlopeDetector;
    
    beforeEach(() => {
        detector = new SlopeDetector();
    });
    
    describe('Detección de pendientes pronunciadas', () => {
        it('debe detectar pendiente pronunciada de subida (pitch > 12°)', () => {
            const events = detector.detect(
                15,    // pitch = 15°
                0,     // longitudinalAccel
                50,    // speed = 50 km/h
                new Date()
            );
            
            expect(events.length).toBe(1);
            expect(events[0].type).toBe('PENDIENTE_PRONUNCIADA');
            expect(events[0].severity).toBe('MODERADA');
            expect(events[0].pitch).toBe(15);
        });
        
        it('debe detectar pendiente extrema de subida (pitch > 18°)', () => {
            const events = detector.detect(
                20,
                0,
                50,
                new Date()
            );
            
            expect(events.length).toBe(1);
            expect(events[0].type).toBe('PENDIENTE_PRONUNCIADA');
            expect(events[0].severity).toBe('GRAVE');
        });
        
        it('debe detectar pendiente pronunciada de bajada (pitch < -8°)', () => {
            const events = detector.detect(
                -10,   // pitch = -10°
                0,
                50,
                new Date()
            );
            
            expect(events.length).toBe(1);
            expect(events[0].type).toBe('PENDIENTE_PRONUNCIADA');
            expect(events[0].severity).toBe('MODERADA');
            expect(events[0].pitch).toBe(-10);
        });
        
        it('debe detectar pendiente extrema de bajada (pitch < -12°)', () => {
            const events = detector.detect(
                -15,
                0,
                50,
                new Date()
            );
            
            expect(events.length).toBe(1);
            expect(events[0].severity).toBe('GRAVE');
        });
        
        it('NO debe detectar pendiente leve (|pitch| < 12°)', () => {
            const events = detector.detect(
                8,     // pitch leve
                0,
                50,
                new Date()
            );
            
            expect(events.length).toBe(0);
        });
    });
    
    describe('Detección de frenada en bajada peligrosa', () => {
        it('debe detectar frenada LEVE en bajada pronunciada (ambos moderados)', () => {
            const events = detector.detect(
                -10,   // bajada pronunciada (moderada, no extrema)
                -4.0,  // frenada fuerte (moderada, no extrema)
                50,
                new Date()
            );
            
            // Debe detectar: 1) pendiente + 2) frenada en bajada
            expect(events.length).toBe(2);
            
            const frenadaEvent = events.find(e => e.type === 'FRENADA_BAJADA_PELIGROSA');
            expect(frenadaEvent).toBeDefined();
            expect(frenadaEvent?.severity).toBe('LEVE');  // Ambos moderados → LEVE
            expect(frenadaEvent?.pitch).toBe(-10);
            expect(frenadaEvent?.longitudinalAccel).toBe(-4.0);
        });
        
        it('debe detectar frenada MODERADA con un extremo', () => {
            const events = detector.detect(
                -15,   // bajada extrema (< -12°)
                -4.0,  // frenada moderada
                50,
                new Date()
            );
            
            const frenadaEvent = events.find(e => e.type === 'FRENADA_BAJADA_PELIGROSA');
            expect(frenadaEvent).toBeDefined();
            expect(frenadaEvent?.severity).toBe('MODERADA');  // Un extremo → MODERADA
        });
        
        it('debe detectar frenada GRAVE en bajada extrema', () => {
            const events = detector.detect(
                -15,   // bajada extrema (< -12°)
                -6.0,  // frenada muy fuerte (< -5.0)
                50,
                new Date()
            );
            
            const frenadaEvent = events.find(e => e.type === 'FRENADA_BAJADA_PELIGROSA');
            expect(frenadaEvent).toBeDefined();
            expect(frenadaEvent?.severity).toBe('GRAVE');
        });
        
        it('NO debe detectar frenada si NO hay bajada pronunciada', () => {
            const events = detector.detect(
                -5,    // bajada leve (no cumple umbral -8°)
                -4.0,  // frenada fuerte
                50,
                new Date()
            );
            
            const frenadaEvent = events.find(e => e.type === 'FRENADA_BAJADA_PELIGROSA');
            expect(frenadaEvent).toBeUndefined();
        });
        
        it('NO debe detectar frenada si NO hay frenada significativa', () => {
            const events = detector.detect(
                -10,   // bajada pronunciada
                -1.0,  // frenada leve (no cumple umbral -3.0)
                50,
                new Date()
            );
            
            const frenadaEvent = events.find(e => e.type === 'FRENADA_BAJADA_PELIGROSA');
            expect(frenadaEvent).toBeUndefined();
        });
    });
    
    describe('Detección de aceleración en subida excesiva', () => {
        it('debe detectar aceleración LEVE en subida pronunciada (ambos moderados)', () => {
            const events = detector.detect(
                15,    // subida pronunciada (moderada, no extrema)
                4.0,   // aceleración fuerte (moderada, no extrema)
                50,
                new Date()
            );
            
            const accelEvent = events.find(e => e.type === 'ACELERACION_SUBIDA_EXCESIVA');
            expect(accelEvent).toBeDefined();
            expect(accelEvent?.severity).toBe('LEVE');  // Ambos moderados → LEVE
        });
        
        it('debe detectar aceleración MODERADA con un extremo', () => {
            const events = detector.detect(
                20,    // subida extrema (> 18°)
                4.0,   // aceleración moderada
                50,
                new Date()
            );
            
            const accelEvent = events.find(e => e.type === 'ACELERACION_SUBIDA_EXCESIVA');
            expect(accelEvent).toBeDefined();
            expect(accelEvent?.severity).toBe('MODERADA');  // Un extremo → MODERADA
        });
        
        it('debe detectar aceleración GRAVE en subida extrema', () => {
            const events = detector.detect(
                20,    // subida extrema (> 18°)
                6.0,   // aceleración muy fuerte (> 5.0)
                50,
                new Date()
            );
            
            const accelEvent = events.find(e => e.type === 'ACELERACION_SUBIDA_EXCESIVA');
            expect(accelEvent).toBeDefined();
            expect(accelEvent?.severity).toBe('GRAVE');
        });
        
        it('NO debe detectar aceleración si NO hay subida pronunciada', () => {
            const events = detector.detect(
                8,     // subida leve
                4.0,   // aceleración fuerte
                50,
                new Date()
            );
            
            const accelEvent = events.find(e => e.type === 'ACELERACION_SUBIDA_EXCESIVA');
            expect(accelEvent).toBeUndefined();
        });
    });
    
    describe('Filtro por velocidad mínima', () => {
        it('NO debe detectar eventos si velocidad < umbral (10 km/h)', () => {
            const events = detector.detect(
                15,    // pendiente pronunciada
                0,
                5,     // velocidad muy baja (< 10 km/h)
                new Date()
            );
            
            expect(events.length).toBe(0);
        });
        
        it('debe detectar eventos si velocidad >= umbral', () => {
            const events = detector.detect(
                15,
                0,
                15,    // velocidad >= 10 km/h
                new Date()
            );
            
            expect(events.length).toBeGreaterThan(0);
        });
    });
    
    describe('Factor de riesgo por pendiente', () => {
        it('debe retornar 0 para pendientes leves (< 12°)', () => {
            const risk = detector.getSlopeRiskFactor(8);
            expect(risk).toBe(0);
        });
        
        it('debe retornar 1 para pendientes extremas (>= 18°)', () => {
            const risk = detector.getSlopeRiskFactor(20);
            expect(risk).toBe(1);
        });
        
        it('debe interpolar entre 12° y 18°', () => {
            const risk15 = detector.getSlopeRiskFactor(15);
            expect(risk15).toBeGreaterThan(0);
            expect(risk15).toBeLessThan(1);
            expect(risk15).toBeCloseTo(0.5, 1);  // 15° está a mitad entre 12° y 18°
        });
        
        it('debe funcionar con pitch negativo', () => {
            const risk = detector.getSlopeRiskFactor(-15);
            expect(risk).toBeGreaterThan(0);
            expect(risk).toBeLessThan(1);
        });
    });
    
    describe('Eventos múltiples', () => {
        it('puede detectar pendiente + frenada en bajada simultáneamente', () => {
            const events = detector.detect(
                -10,
                -4.0,
                50,
                new Date()
            );
            
            expect(events.length).toBe(2);
            expect(events.map(e => e.type)).toContain('PENDIENTE_PRONUNCIADA');
            expect(events.map(e => e.type)).toContain('FRENADA_BAJADA_PELIGROSA');
        });
        
        it('puede detectar pendiente + aceleración en subida simultáneamente', () => {
            const events = detector.detect(
                15,
                4.0,
                50,
                new Date()
            );
            
            expect(events.length).toBe(2);
            expect(events.map(e => e.type)).toContain('PENDIENTE_PRONUNCIADA');
            expect(events.map(e => e.type)).toContain('ACELERACION_SUBIDA_EXCESIVA');
        });
    });
    
    describe('Configuración personalizada', () => {
        it('debe permitir configuración personalizada de umbrales', () => {
            const customDetector = new SlopeDetector({
                steepUphillThreshold: 10,  // Más sensible (antes 12°)
                moderateBrakingThreshold: -2.5  // Más sensible (antes -3.0)
            });
            
            const events = customDetector.detect(
                11,    // Detectaría con umbral 10°, no con 12°
                0,
                50,
                new Date()
            );
            
            expect(events.length).toBeGreaterThan(0);
        });
    });
});
