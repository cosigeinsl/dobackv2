/**
 * Golden tests para el detector M4 (3 familias operativas).
 *
 * Cubre: MANIOBRA_BRUSCA, INCLINACION_LATERAL_EXCESIVA, CURVA_EXIGENTE
 * y sus variantes severas, orden de evaluación, null-handling, y el nuevo
 * contrato de `null` cuando ninguna regla dispara (no hay evento detectable).
 *
 * Recordatorio: estos umbrales son provisionales (ay en escala raw ≈ mg).
 * Si ajustás un umbral físico, actualizá también el caso de test correspondiente.
 */

import {
    detectStabilityEventType,
    STABILITY_DETECTION_RULES,
    getEventFamily,
    type DetectionContext,
} from '../stabilityDetectionRules';

const basePt = { si: 0.80, roll: 0, ay: 0, gy: 0 };
const ctx = (overrides: Partial<DetectionContext['curr']> = {}, prev?: DetectionContext['prev'], vehicleSpeed?: number): DetectionContext => ({
    curr: { ...basePt, ...overrides },
    prev,
    vehicleSpeed,
});

describe('stabilityDetectionRules M4', () => {
    describe('integridad del catálogo', () => {
        it('define exactamente 6 reglas (3 familias × 2 niveles)', () => {
            expect(STABILITY_DETECTION_RULES).toHaveLength(6);
        });

        it('cada regla tiene predicate + metadata completa', () => {
            for (const rule of STABILITY_DETECTION_RULES) {
                expect(typeof rule.predicate).toBe('function');
                expect(rule.type).toBeTruthy();
                expect(rule.label).toBeTruthy();
                expect(rule.condition).toBeTruthy();
                expect(rule.variables.length).toBeGreaterThan(0);
                expect(rule.description).toBeTruthy();
                expect(rule.source).toBeTruthy();
            }
        });

        it('los tipos son únicos', () => {
            const types = STABILITY_DETECTION_RULES.map(r => r.type);
            expect(new Set(types).size).toBe(types.length);
        });

        it('todas las variantes severas aparecen antes de su base (permite primary-match)', () => {
            const order = STABILITY_DETECTION_RULES.map(r => r.type);
            for (const fam of ['CURVA_EXIGENTE', 'INCLINACION_LATERAL_EXCESIVA', 'MANIOBRA_BRUSCA']) {
                const severe = order.findIndex(t => t.startsWith(fam) && t !== fam);
                const base = order.indexOf(fam);
                expect(severe).toBeGreaterThanOrEqual(0);
                expect(base).toBeGreaterThan(severe);
            }
        });
    });

    describe('MANIOBRA_BRUSCA', () => {
        it('dispara la variante base con |gy| > 15 y |roll| < 10', () => {
            expect(detectStabilityEventType(ctx({ gy: 20, roll: 5 }))).toBe('MANIOBRA_BRUSCA');
        });

        it('dispara la variante severa con |gy| >= 25', () => {
            expect(detectStabilityEventType(ctx({ gy: 30, roll: 5 }))).toBe('MANIOBRA_BRUSCA_SEVERA');
        });

        it('NO dispara si |roll| >= 10 (inclinación consolidada descarta maniobra pura)', () => {
            expect(detectStabilityEventType(ctx({ gy: 20, roll: 15 }))).toBeNull();
        });

        it('usa |gy| (negativos cuentan)', () => {
            expect(detectStabilityEventType(ctx({ gy: -30, roll: 0 }))).toBe('MANIOBRA_BRUSCA_SEVERA');
        });
    });

    describe('INCLINACION_LATERAL_EXCESIVA', () => {
        it('dispara la variante base con |roll| > 20 y baja dinámica', () => {
            expect(detectStabilityEventType(ctx({ roll: 25, ay: 50, gy: 1 }))).toBe('INCLINACION_LATERAL_EXCESIVA');
        });

        it('dispara la variante crítica con |roll| >= 30', () => {
            expect(detectStabilityEventType(ctx({ roll: 35, ay: 50, gy: 1 }))).toBe('INCLINACION_LATERAL_EXCESIVA_CRITICA');
        });

        it('NO dispara si hay aceleración lateral alta (|ay| >= 100)', () => {
            expect(detectStabilityEventType(ctx({ roll: 25, ay: 150, gy: 1 }))).toBeNull();
        });

        it('NO dispara si hay rotación (|gy| >= 3)', () => {
            expect(detectStabilityEventType(ctx({ roll: 25, ay: 50, gy: 5 }))).toBeNull();
        });

        it('maneja roll=null como 0 (sin disparar)', () => {
            expect(detectStabilityEventType(ctx({ roll: null, ay: 50, gy: 1 }))).toBeNull();
        });
    });

    describe('CURVA_EXIGENTE', () => {
        it('dispara la variante base con |ay| > 300, roll moderado, gy moderado', () => {
            expect(detectStabilityEventType(ctx({ ay: 320, roll: 15, gy: 5 }))).toBe('CURVA_EXIGENTE');
        });

        it('dispara la variante estricta con |ay| > 350', () => {
            expect(detectStabilityEventType(ctx({ ay: 400, roll: 15, gy: 5 }))).toBe('CURVA_EXIGENTE_ESTRICTA');
        });

        it('NO dispara si |roll| >= 20 (ya no es curva limpia)', () => {
            expect(detectStabilityEventType(ctx({ ay: 320, roll: 25, gy: 5 }))).toBeNull();
        });

        it('NO dispara si |gy| >= 10 (maniobra dominante)', () => {
            expect(detectStabilityEventType(ctx({ ay: 320, roll: 15, gy: 12 }))).toBeNull();
        });
    });

    describe('fallback: ninguna regla', () => {
        it('retorna null para muestra estable (SI alto, todo en 0)', () => {
            expect(detectStabilityEventType(ctx({ si: 0.9 }))).toBeNull();
        });

        it('SI bajo por sí solo NO dispara evento (ya no es gate)', () => {
            expect(detectStabilityEventType(ctx({ si: 0.10, roll: 5, ay: 10, gy: 2 }))).toBeNull();
        });
    });

    describe('orden de evaluación (mayor severidad gana)', () => {
        it('CURVA_EXIGENTE_ESTRICTA gana sobre CURVA_EXIGENTE cuando ambas aplican', () => {
            // ay=400 cumple >350 y >300
            expect(detectStabilityEventType(ctx({ ay: 400, roll: 10, gy: 5 }))).toBe('CURVA_EXIGENTE_ESTRICTA');
        });

        it('INCLINACION_CRITICA gana sobre INCLINACION base', () => {
            expect(detectStabilityEventType(ctx({ roll: 35, ay: 50, gy: 1 }))).toBe('INCLINACION_LATERAL_EXCESIVA_CRITICA');
        });

        it('MANIOBRA_SEVERA gana sobre MANIOBRA base', () => {
            expect(detectStabilityEventType(ctx({ gy: 30, roll: 5 }))).toBe('MANIOBRA_BRUSCA_SEVERA');
        });
    });

    describe('getEventFamily', () => {
        it('agrupa los 6 tipos en sus 3 familias', () => {
            expect(getEventFamily('MANIOBRA_BRUSCA')).toBe('MANIOBRA_BRUSCA');
            expect(getEventFamily('MANIOBRA_BRUSCA_SEVERA')).toBe('MANIOBRA_BRUSCA');
            expect(getEventFamily('INCLINACION_LATERAL_EXCESIVA')).toBe('INCLINACION_LATERAL_EXCESIVA');
            expect(getEventFamily('INCLINACION_LATERAL_EXCESIVA_CRITICA')).toBe('INCLINACION_LATERAL_EXCESIVA');
            expect(getEventFamily('CURVA_EXIGENTE')).toBe('CURVA_EXIGENTE');
            expect(getEventFamily('CURVA_EXIGENTE_ESTRICTA')).toBe('CURVA_EXIGENTE');
        });

        it('retorna null para tipos desconocidos o legacy', () => {
            expect(getEventFamily('VUELCO_INMINENTE')).toBeNull();
            expect(getEventFamily('ESTABILIDAD_BAJA')).toBeNull();
        });
    });
});
