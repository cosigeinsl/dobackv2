/**
 * FASE 0: Tests SI Validator
 * 
 * Valida que:
 * - NO existe si_normalized
 * - SI=0 se maneja correctamente
 * - SI<0 se clampea a 0
 * - Porcentajes (85, 150, 200) se convierten
 * - Clasificación usa si_clamped
 */

import { validateAndNormalizeSI, formatSIForStorage } from './siValidator';

describe('SI Validator', () => {
    describe('Valores Normales', () => {
        it('debe aceptar SI válido en rango [0, 1]', () => {
            const result = validateAndNormalizeSI(0.65);
            
            expect(result.is_valid).toBe(true);
            expect(result.si_raw).toBe(0.65);
            expect(result.si_clamped).toBe(0.65);
            expect(result.warnings).toHaveLength(0);
        });
        
        it('debe aceptar SI = 1 (máxima estabilidad)', () => {
            const result = validateAndNormalizeSI(1);
            
            expect(result.is_valid).toBe(true);
            expect(result.si_clamped).toBe(1);
            expect(result.warnings).toHaveLength(0);
        });
    });
    
    describe('SI = 0 (Inclinación Crítica)', () => {
        it('debe manejar SI = 0 como válido', () => {
            const result = validateAndNormalizeSI(0);
            
            expect(result.is_valid).toBe(true);
            expect(result.si_raw).toBe(0);
            expect(result.si_clamped).toBe(0);
            expect(result.warnings).toContain('SI = 0. Inclinacion critica.');
        });
        
        it('SI = 0 debe clasificarse como GRAVE', () => {
            const result = validateAndNormalizeSI(0);
            // SI = 0 <= 0.20 (umbral GRAVE)
            expect(result.si_clamped).toBeLessThanOrEqual(0.20);
        });
    });
    
    describe('SI Negativo (Giro Extremo)', () => {
        it('debe clampear SI negativo a 0', () => {
            const result = validateAndNormalizeSI(-0.15);
            
            expect(result.is_valid).toBe(true);
            expect(result.si_raw).toBe(-0.15);
            expect(result.si_clamped).toBe(0);
            expect(result.warnings.some(w => w.includes('negativo'))).toBe(true);
        });
        
        it('SI negativo debe clasificarse como GRAVE', () => {
            const result = validateAndNormalizeSI(-0.3);
            expect(result.si_clamped).toBe(0);  // 0 <= 0.20 (GRAVE)
        });
    });
    
    describe('Regla Porcentaje (SIN CAP 120)', () => {
        it('debe convertir SI = 85 desde porcentaje', () => {
            const result = validateAndNormalizeSI(85);
            
            expect(result.si_raw).toBe(85);
            expect(result.si_clamped).toBe(0.85);
            expect(result.warnings.some(w => w.includes('porcentaje'))).toBe(true);
        });
        
        it('debe convertir SI = 150 desde porcentaje', () => {
            const result = validateAndNormalizeSI(150);
            
            expect(result.si_raw).toBe(150);
            expect(result.si_clamped).toBe(1);  // 150/100 = 1.5 → clamp a 1
            expect(result.warnings.some(w => w.includes('porcentaje'))).toBe(true);
            // 150/100 = 1.5 (no > 1.5), así que NO debe tener warning adicional
        });
        
        it('debe convertir SI = 200 desde porcentaje', () => {
            const result = validateAndNormalizeSI(200);
            
            expect(result.si_raw).toBe(200);
            expect(result.si_clamped).toBe(1);  // 200/100 = 2.0 → clamp a 1
            expect(result.warnings.some(w => w.includes('porcentaje'))).toBe(true);
        });
        
        it('debe manejar SI = 1.6 como porcentaje', () => {
            const result = validateAndNormalizeSI(1.6);
            
            expect(result.si_clamped).toBe(0.016);
            expect(result.warnings.some(w => w.includes('porcentaje'))).toBe(true);
        });
    });
    
    describe('Clamp [0, 1]', () => {
        it('debe clampear SI > 1 a 1', () => {
            const result = validateAndNormalizeSI(1.3);
            
            expect(result.si_clamped).toBe(1);
            expect(result.warnings.some(w => w.includes('Clampeado a 1'))).toBe(true);
        });
        
        it('debe clampear valores muy pequeños positivos', () => {
            const result = validateAndNormalizeSI(0.001);
            
            expect(result.si_clamped).toBe(0.001);
            expect(result.is_valid).toBe(true);
        });
    });
    
    describe('Valores Inválidos', () => {
        it('debe rechazar NaN', () => {
            const result = validateAndNormalizeSI(NaN);
            
            expect(result.is_valid).toBe(false);
            expect(result.si_clamped).toBe(0);
            expect(result.warnings).toContain('SI no es numero valido');
        });
        
        it('debe rechazar Infinity', () => {
            const result = validateAndNormalizeSI(Infinity);
            
            expect(result.is_valid).toBe(false);
        });
        
        it('debe rechazar undefined', () => {
            const result = validateAndNormalizeSI(undefined);
            
            expect(result.is_valid).toBe(false);
        });
        
        it('debe manejar null como 0 (Number(null) = 0)', () => {
            const result = validateAndNormalizeSI(null);
            
            // Number(null) = 0, que es válido (SI=0 → GRAVE)
            expect(result.is_valid).toBe(true);
            expect(result.si_raw).toBe(0);
            expect(result.si_clamped).toBe(0);
        });
        
        it('debe rechazar string no numérico', () => {
            const result = validateAndNormalizeSI('abc');
            
            expect(result.is_valid).toBe(false);
        });
    });
    
    describe('formatSIForStorage', () => {
        it('debe formatear para BD con si_clamped', () => {
            const validation = validateAndNormalizeSI(85);
            const formatted = formatSIForStorage(validation);
            
            expect(formatted.si).toBe(0.85);       // Para clasificación
            expect(formatted.si_raw).toBe(85);     // Para análisis
            expect(formatted.si_warnings).toBeDefined();
        });
        
        it('debe omitir warnings si no hay', () => {
            const validation = validateAndNormalizeSI(0.65);
            const formatted = formatSIForStorage(validation);
            
            expect(formatted.si_warnings).toBeUndefined();
        });
    });
    
    describe('NO existe si_normalized', () => {
        it('resultado NO debe contener si_normalized', () => {
            const result = validateAndNormalizeSI(0.65);
            
            expect((result as Record<string, unknown>).si_normalized).toBeUndefined();
            expect(Object.keys(result)).not.toContain('si_normalized');
        });
    });
});
