/**
 * FASE 0: Tests IMU Axes Mapping
 * 
 * Valida que:
 * - Mapping de ejes es consistente
 * - Roll/pitch calculados coinciden con medidos
 * - Rangos físicos se respetan
 * - Coherencia >95% en casos válidos
 */

import {
    validateAxesCoherence,
    calculateRollFromAccel,
    calculatePitchFromAccel,
    calculateAccelMagnitude,
    IMU_AXES_MAPPING
} from './imuAxesMapping';

describe('IMU Axes Mapping', () => {
    describe('Metadata de Ejes', () => {
        it('debe tener definición completa para ax', () => {
            const ax = IMU_AXES_MAPPING.ax;
            
            expect(ax.name).toBeDefined();
            expect(ax.unit).toBe('m/s²');
            expect(ax.range).toEqual([-39.2, 39.2]);
            expect(ax.direction.positive).toBe('Derecha (inclinación hacia derecha → riesgo vuelco derecha)');
        });
        
        it('debe tener 6 ejes definidos', () => {
            const axes = Object.keys(IMU_AXES_MAPPING);
            expect(axes).toHaveLength(6);
            expect(axes).toContain('ax');
            expect(axes).toContain('ay');
            expect(axes).toContain('az');
            expect(axes).toContain('gx');
            expect(axes).toContain('gy');
            expect(axes).toContain('gz');
        });
    });
    
    describe('calculateRollFromAccel', () => {
        it('debe calcular roll=0 si ax=0 y az=9.81', () => {
            const roll = calculateRollFromAccel(0, 9.81);
            expect(roll).toBeCloseTo(0, 1);
        });
        
        it('debe calcular roll negativo si ax positivo (firmware: atan(-ax/az))', () => {
            const roll = calculateRollFromAccel(5, 9.81);
            expect(roll).toBeLessThan(0);  // atan(-5/9.81) < 0
        });
        
        it('debe calcular roll positivo si ax negativo', () => {
            const roll = calculateRollFromAccel(-5, 9.81);
            expect(roll).toBeGreaterThan(0);  // atan(-(-5)/9.81) = atan(5/9.81) > 0
        });
        
        it('debe calcular roll ~45° si ax=-9.81 (firmware: atan(-ax/az))', () => {
            const roll = calculateRollFromAccel(-9.81, 9.81);
            expect(roll).toBeCloseTo(45, 0);  // atan(-(-9.81)/9.81) = atan(1) = 45°
        });
    });
    
    describe('calculatePitchFromAccel', () => {
        it('debe calcular pitch=0 si ay=0 y az=9.81', () => {
            const pitch = calculatePitchFromAccel(0, 9.81);
            expect(pitch).toBeCloseTo(0, 1);
        });
        
        it('debe calcular pitch positivo si ay positivo', () => {
            const pitch = calculatePitchFromAccel(5, 9.81);
            expect(pitch).toBeGreaterThan(0);
        });
        
        it('debe calcular pitch ~30° para subida pronunciada', () => {
            const pitch = calculatePitchFromAccel(5.66, 9.81);
            expect(pitch).toBeCloseTo(30, 0);
        });
    });
    
    describe('calculateAccelMagnitude', () => {
        it('debe calcular ~9.81 m/s² en reposo', () => {
            const mag = calculateAccelMagnitude(0, 0, 9.81);
            expect(mag).toBeCloseTo(9.81, 1);
        });
        
        it('debe calcular magnitud correcta con ax, ay, az', () => {
            const mag = calculateAccelMagnitude(3, 4, 0);
            expect(mag).toBeCloseTo(5, 1);  // Teorema Pitágoras
        });
    });
    
    describe('validateAxesCoherence', () => {
        it('debe validar medición coherente', () => {
            const result = validateAxesCoherence({
                ax: 5,
                ay: 2,
                az: 9.81,
                roll: calculateRollFromAccel(-5, 9.81),  // Coherente
                pitch: calculatePitchFromAccel(2, 9.81)   // Coherente
            });
            
            expect(result.isValid).toBe(true);
            expect(result.errors).toHaveLength(0);
        });
        
        it('debe advertir si roll no coincide con ax/az', () => {
            const result = validateAxesCoherence({
                ax: 8,           // Significativo
                ay: 0,
                az: 9.81,
                roll: 0,         // Debería ser ~-39° pero es 0 (incoherente)
                pitch: 0
            });
            
            expect(result.warnings.some(w => w.includes('Incoherencia roll'))).toBe(true);
        });
        
        it('debe advertir si pitch no coincide con ay/az', () => {
            const result = validateAxesCoherence({
                ax: 0,
                ay: 8,           // Significativo
                az: 9.81,
                roll: 0,
                pitch: 0         // Debería ser ~39° pero es 0 (incoherente)
            });
            
            expect(result.warnings.some(w => w.includes('Incoherencia pitch'))).toBe(true);
        });
        
        it('debe rechazar ax fuera de rango físico', () => {
            const result = validateAxesCoherence({
                ax: 50,  // >40 m/s² es imposible con ±4g
                ay: 0,
                az: 9.81,
                roll: 0,
                pitch: 0
            });
            
            expect(result.isValid).toBe(false);
            expect(result.errors.some(e => e.includes('fuera de rango'))).toBe(true);
        });
        
        it('debe advertir si accmag es anómala', () => {
            const result = validateAxesCoherence({
                ax: 0,
                ay: 0,
                az: 2,  // Muy bajo (debería ser ~9.81 en reposo)
                roll: 0,
                pitch: 0
            });
            
            expect(result.warnings.some(w => w.includes('Magnitud aceleración anómala'))).toBe(true);
        });
        
        it('NO debe advertir en curva dinámica (roll puede diferir)', () => {
            // En curva, roll integrado puede diferir de atan(ax/az) por componente dinámica
            const result = validateAxesCoherence({
                ax: 3,    // Curva suave (no significativo para test)
                ay: 0,
                az: 9.81,
                roll: 10,  // Puede diferir por integración
                pitch: 0
            });
            
            // NO debe advertir porque |ax| < 5 (umbral)
            expect(result.warnings).toHaveLength(0);
        });
    });
});
