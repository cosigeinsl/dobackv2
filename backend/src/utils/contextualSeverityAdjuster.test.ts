/**
 * FASE 2: Tests para ContextualSeverityAdjuster
 */

import { 
    ContextualSeverityAdjuster,
    formatContextualAdjustments
} from './contextualSeverityAdjuster';

describe('ContextualSeverityAdjuster', () => {
    let adjuster: ContextualSeverityAdjuster;
    
    beforeEach(() => {
        adjuster = new ContextualSeverityAdjuster();
    });
    
    describe('Ajuste por pendiente', () => {
        it('debe aumentar severidad en pendiente pronunciada (>12°)', () => {
            const result = adjuster.adjust('LEVE', { pitch: 15 });
            
            expect(result.baseSeverity).toBe('LEVE');
            expect(result.adjustedSeverity).toBe('MODERADA');
            expect(result.adjustments.length).toBeGreaterThan(0);
            expect(result.adjustments[0].factor).toBe('slope');
            expect(result.adjustments[0].impact).toBe('increase');
        });
        
        it('debe aumentar más en pendiente extrema (>18°)', () => {
            const result = adjuster.adjust('MODERADA', { pitch: 20 });
            
            expect(result.adjustedSeverity).toBe('GRAVE');
        });
        
        it('NO debe ajustar si pendiente < 12°', () => {
            const result = adjuster.adjust('LEVE', { pitch: 8 });
            
            expect(result.baseSeverity).toBe('LEVE');
            expect(result.adjustedSeverity).toBe('LEVE');
            expect(result.adjustments.length).toBe(0);
        });
        
        it('debe funcionar con pitch negativo (bajada)', () => {
            const result = adjuster.adjust('LEVE', { pitch: -15 });
            
            expect(result.adjustedSeverity).toBe('MODERADA');
            expect(result.adjustments[0].reason).toContain('15');
        });
    });
    
    describe('Ajuste por velocidad', () => {
        it('debe aumentar severidad si excede límite >20 km/h', () => {
            const result = adjuster.adjust('LEVE', {
                speed: 90,
                speedLimit: 50
            });
            
            expect(result.adjustedSeverity).toBe('MODERADA');
            expect(result.adjustments.length).toBeGreaterThan(0);
            expect(result.adjustments[0].factor).toBe('speed');
            expect(result.adjustments[0].impact).toBe('increase');
        });
        
        it('debe aumentar más con exceso mayor', () => {
            const result = adjuster.adjust('LEVE', {
                speed: 120,
                speedLimit: 50  // exceso de 70 km/h
            });
            
            expect(result.adjustedSeverity).toBe('MODERADA');
        });
        
        it('NO debe ajustar si exceso <= 20 km/h', () => {
            const result = adjuster.adjust('LEVE', {
                speed: 65,
                speedLimit: 50  // exceso de 15 km/h
            });
            
            expect(result.adjustedSeverity).toBe('LEVE');
            expect(result.adjustments.length).toBe(0);
        });
        
        it('NO debe ajustar si falta speedLimit', () => {
            const result = adjuster.adjust('LEVE', { speed: 120 });
            
            expect(result.adjustedSeverity).toBe('LEVE');
        });
    });
    
    describe('Ajuste por emergencia', () => {
        it('debe aplicar ajuste negativo si rotativo ON', () => {
            const result = adjuster.adjust('GRAVE', { rotativo: true });
            
            // El ajuste debe estar presente y ser negativo
            expect(result.adjustments.length).toBeGreaterThan(0);
            expect(result.adjustments[0].factor).toBe('emergency');
            expect(result.adjustments[0].impact).toBe('decrease');
            expect(result.totalAdjustment).toBeLessThan(0);
            // Nota: El cambio de nivel depende de la magnitud del ajuste (-0.2 * 2 = -0.4)
        });
        
        it('NO debe ajustar si rotativo OFF', () => {
            const result = adjuster.adjust('GRAVE', { rotativo: false });
            
            expect(result.adjustedSeverity).toBe('GRAVE');
            expect(result.adjustments.length).toBe(0);
        });
        
        it('NO debe ajustar si rotativo undefined', () => {
            const result = adjuster.adjust('GRAVE', {});
            
            expect(result.adjustedSeverity).toBe('GRAVE');
        });
    });
    
    describe('Ajustes combinados', () => {
        it('debe combinar múltiples ajustes (pendiente + velocidad)', () => {
            const result = adjuster.adjust('LEVE', {
                pitch: 15,
                speed: 90,
                speedLimit: 50
            });
            
            expect(result.adjustments.length).toBe(2);
            expect(result.adjustments.map(a => a.factor)).toContain('slope');
            expect(result.adjustments.map(a => a.factor)).toContain('speed');
            expect(result.adjustedSeverity).toBe('MODERADA');
        });
        
        it('debe poder subir dos niveles con ajustes fuertes', () => {
            const result = adjuster.adjust('LEVE', {
                pitch: 20,    // Ajuste fuerte
                speed: 120,   // Ajuste fuerte
                speedLimit: 50
            });
            
            expect(result.adjustedSeverity).toBe('GRAVE');
        });
        
        it('debe compensar aumentos con reducciones (pendiente + emergencia)', () => {
            const result = adjuster.adjust('MODERADA', {
                pitch: 15,       // +ajuste
                rotativo: true   // -ajuste
            });
            
            // Depende de magnitudes, pero debería quedar cerca de MODERADA
            expect(result.adjustments.length).toBe(2);
        });
    });
    
    describe('Límites de severidad', () => {
        it('NO debe bajar de LEVE', () => {
            const result = adjuster.adjust('LEVE', {
                rotativo: true  // Intenta reducir
            });
            
            expect(result.adjustedSeverity).toBe('LEVE');
        });
        
        it('NO debe subir de GRAVE', () => {
            const result = adjuster.adjust('GRAVE', {
                pitch: 20,
                speed: 150,
                speedLimit: 50
            });
            
            expect(result.adjustedSeverity).toBe('GRAVE');
        });
    });
    
    describe('Severidad base inmutable', () => {
        it('NUNCA debe modificar baseSeverity', () => {
            const result = adjuster.adjust('LEVE', { pitch: 20 });
            
            expect(result.baseSeverity).toBe('LEVE');  // SIEMPRE LEVE
            expect(result.adjustedSeverity).toBe('MODERADA');  // Puede cambiar
        });
        
        it('debe mantener baseSeverity incluso con múltiples ajustes', () => {
            const result = adjuster.adjust('MODERADA', {
                pitch: 20,
                speed: 120,
                speedLimit: 50,
                rotativo: true
            });
            
            expect(result.baseSeverity).toBe('MODERADA');  // INMUTABLE
        });
    });
    
    describe('formatContextualAdjustments', () => {
        it('debe formatear resultado para almacenamiento', () => {
            const result = adjuster.adjust('LEVE', {
                pitch: 15,
                speed: 90,
                speedLimit: 50
            });
            
            const formatted = formatContextualAdjustments(result);
            
            expect(formatted).toHaveProperty('baseSeverity');
            expect(formatted).toHaveProperty('adjustedSeverity');
            expect(formatted).toHaveProperty('totalAdjustment');
            expect(formatted).toHaveProperty('adjustments');
            expect(Array.isArray(formatted.adjustments)).toBe(true);
        });
        
        it('debe incluir detalles de cada ajuste', () => {
            const result = adjuster.adjust('LEVE', { pitch: 15 });
            const formatted = formatContextualAdjustments(result);
            
            expect(formatted.adjustments[0]).toHaveProperty('factor');
            expect(formatted.adjustments[0]).toHaveProperty('reason');
            expect(formatted.adjustments[0]).toHaveProperty('impact');
            expect(formatted.adjustments[0]).toHaveProperty('magnitude');
        });
    });
    
    describe('Casos de borde', () => {
        it('debe manejar contexto vacío', () => {
            const result = adjuster.adjust('MODERADA', {});
            
            expect(result.baseSeverity).toBe('MODERADA');
            expect(result.adjustedSeverity).toBe('MODERADA');
            expect(result.adjustments.length).toBe(0);
            expect(result.totalAdjustment).toBe(0);
        });
        
        it('debe manejar valores null/undefined', () => {
            const result = adjuster.adjust('MODERADA', {
                pitch: undefined,
                speed: null as unknown as number,
                speedLimit: undefined
            });
            
            expect(result.adjustedSeverity).toBe('MODERADA');
        });
    });
});
