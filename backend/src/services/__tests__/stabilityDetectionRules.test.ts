/**
 * Golden tests — detectores primarios de la taxonomía final (español).
 *
 * Cubre MANIOBRA_BRUSCA, CARGA_LATERAL_ELEVADA, INCLINACION_LATERAL_EXCESIVA
 * + variantes severas. Verifica:
 *   · Eje yaw leído desde config (DYNAMIC_ROTATION_AXIS='gy').
 *   · Contrato de `null` cuando ninguna regla dispara.
 *   · Orden severo-antes-de-base.
 *   · Umbrales provisionales (pueden ajustarse editando EVENT_THRESHOLDS).
 *
 * RECORDATORIO: los umbrales en `config/eventDetection.ts` son provisionales.
 * Si ajustás un valor, actualizá también aquí el caso correspondiente.
 */

import {
    detectStabilityEventType,
    STABILITY_DETECTION_RULES,
    getEventFamily,
    type DetectionContext,
} from '../stabilityDetectionRules';

const basePt = { si: 0.80, roll: 0, ay: 0, gy: 0, gz: 0 };
const ctx = (overrides: Partial<DetectionContext['curr']> = {}): DetectionContext => ({
    curr: { ...basePt, ...overrides },
});

describe('stabilityDetectionRules — taxonomía final', () => {
    describe('integridad del catálogo', () => {
        it('define exactamente 6 reglas (3 primarias × 2 niveles)', () => {
            expect(STABILITY_DETECTION_RULES).toHaveLength(6);
        });

        it('cada regla trae predicate + metadata completa', () => {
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

        it('cada familia tiene su variante severa ANTES de la base', () => {
            const order = STABILITY_DETECTION_RULES.map(r => r.type);
            const pairs: Array<[string, string]> = [
                ['INCLINACION_LATERAL_EXCESIVA_CRITICA', 'INCLINACION_LATERAL_EXCESIVA'],
                ['CARGA_LATERAL_ELEVADA_ESTRICTA', 'CARGA_LATERAL_ELEVADA'],
                ['MANIOBRA_BRUSCA_SEVERA', 'MANIOBRA_BRUSCA'],
            ];
            for (const [severe, base] of pairs) {
                expect(order.indexOf(severe)).toBeLessThan(order.indexOf(base));
                expect(order.indexOf(severe)).toBeGreaterThanOrEqual(0);
            }
        });
    });

    describe('MANIOBRA_BRUSCA', () => {
        it('base: |gy| > 15 con roll bajo', () => {
            expect(detectStabilityEventType(ctx({ gy: 20, roll: 5 }))).toBe('MANIOBRA_BRUSCA');
        });

        it('severa: |gy| >= 25 con roll bajo', () => {
            expect(detectStabilityEventType(ctx({ gy: 30, roll: 5 }))).toBe('MANIOBRA_BRUSCA_SEVERA');
        });

        it('no dispara con roll >= 10 (inclinación consolidada)', () => {
            expect(detectStabilityEventType(ctx({ gy: 20, roll: 15 }))).toBeNull();
        });

        it('usa |gy| (negativos cuentan)', () => {
            expect(detectStabilityEventType(ctx({ gy: -30, roll: 0 }))).toBe('MANIOBRA_BRUSCA_SEVERA');
        });

        it('NO usa gz como yaw rate (validación de DYNAMIC_ROTATION_AXIS)', () => {
            // gz alto pero gy=0: no dispara; si el detector usara gz, fallaría.
            expect(detectStabilityEventType(ctx({ gy: 0, gz: 40, roll: 5 }))).toBeNull();
        });
    });

    describe('CARGA_LATERAL_ELEVADA', () => {
        it('base: |ay| > 3.0 m/s² con roll y yaw bajos', () => {
            expect(detectStabilityEventType(ctx({ ay: 3.2, roll: 15, gy: 5 }))).toBe('CARGA_LATERAL_ELEVADA');
        });

        it('estricta: |ay| > 3.5 m/s²', () => {
            expect(detectStabilityEventType(ctx({ ay: 4.0, roll: 15, gy: 5 }))).toBe('CARGA_LATERAL_ELEVADA_ESTRICTA');
        });

        it('no dispara con roll >= 20', () => {
            expect(detectStabilityEventType(ctx({ ay: 3.2, roll: 25, gy: 5 }))).toBeNull();
        });

        it('no dispara con yaw >= 10 (maniobra dominante)', () => {
            expect(detectStabilityEventType(ctx({ ay: 3.2, roll: 15, gy: 12 }))).toBeNull();
        });
    });

    describe('INCLINACION_LATERAL_EXCESIVA', () => {
        it('base: |roll| > 20 en baja dinámica (ay<1, yaw<3)', () => {
            expect(detectStabilityEventType(ctx({ roll: 25, ay: 0.5, gy: 1 }))).toBe('INCLINACION_LATERAL_EXCESIVA');
        });

        it('crítica: |roll| >= 30', () => {
            expect(detectStabilityEventType(ctx({ roll: 35, ay: 0.5, gy: 1 }))).toBe('INCLINACION_LATERAL_EXCESIVA_CRITICA');
        });

        it('no dispara si |ay| >= 1.0 m/s² (dinámica alta)', () => {
            expect(detectStabilityEventType(ctx({ roll: 25, ay: 1.5, gy: 1 }))).toBeNull();
        });

        it('no dispara si |gy| >= 3 (rotación presente)', () => {
            expect(detectStabilityEventType(ctx({ roll: 25, ay: 0.5, gy: 5 }))).toBeNull();
        });

        it('maneja roll=null como 0 (sin disparar)', () => {
            expect(detectStabilityEventType(ctx({ roll: null, ay: 0.5, gy: 1 }))).toBeNull();
        });
    });

    describe('fallback: ninguna regla', () => {
        it('retorna null para muestra estable', () => {
            expect(detectStabilityEventType(ctx({ si: 0.9 }))).toBeNull();
        });

        it('SI bajo por sí solo NO dispara (ya no es gate)', () => {
            expect(detectStabilityEventType(ctx({ si: 0.10, roll: 5, ay: 0.1, gy: 2 }))).toBeNull();
        });
    });

    describe('getEventFamily', () => {
        it('agrupa los 6 tipos en sus 3 familias', () => {
            expect(getEventFamily('MANIOBRA_BRUSCA')).toBe('MANIOBRA_BRUSCA');
            expect(getEventFamily('MANIOBRA_BRUSCA_SEVERA')).toBe('MANIOBRA_BRUSCA');
            expect(getEventFamily('CARGA_LATERAL_ELEVADA')).toBe('CARGA_LATERAL_ELEVADA');
            expect(getEventFamily('CARGA_LATERAL_ELEVADA_ESTRICTA')).toBe('CARGA_LATERAL_ELEVADA');
            expect(getEventFamily('INCLINACION_LATERAL_EXCESIVA')).toBe('INCLINACION_LATERAL_EXCESIVA');
            expect(getEventFamily('INCLINACION_LATERAL_EXCESIVA_CRITICA')).toBe('INCLINACION_LATERAL_EXCESIVA');
        });

        it('RIESGO_COMPUESTO_DE_VUELCO es su propia familia', () => {
            expect(getEventFamily('RIESGO_COMPUESTO_DE_VUELCO')).toBe('RIESGO_COMPUESTO_DE_VUELCO');
        });

        it('retorna null para tipos desconocidos o legacy', () => {
            expect(getEventFamily('VUELCO_INMINENTE')).toBeNull();
            expect(getEventFamily('ESTABILIDAD_BAJA')).toBeNull();
        });
    });
});
