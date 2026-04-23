/**
 * Golden tests para `detectStabilityEventType`.
 *
 * Propósito: proteger el refactor de `detectarTipoEventoM3` (antes imperativo en
 * StabilityEventService, ahora declarativo en stabilityDetectionRules). Los
 * casos cubren las 6 reglas + fallback + edge cases que el código legacy
 * manejaba. Si alguno cambia comportamiento, este test falla ANTES de que
 * llegue a producción.
 */

import {
    detectStabilityEventType,
    STABILITY_DETECTION_RULES,
    FALLBACK_TYPE,
    type DetectionContext,
} from '../stabilityDetectionRules';

const baseCurr = { si: 0.40, roll: 0, ay: 0, gz: 0 };
const ctx = (overrides: Partial<DetectionContext['curr']> = {}, prev?: DetectionContext['prev'], vehicleSpeed = 0): DetectionContext => ({
    curr: { ...baseCurr, ...overrides },
    prev,
    vehicleSpeed,
});

describe('stabilityDetectionRules', () => {
    describe('STABILITY_DETECTION_RULES integrity', () => {
        it('tiene 6 reglas declarativas', () => {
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

        it('los tipos son únicos (no hay duplicados)', () => {
            const types = STABILITY_DETECTION_RULES.map(r => r.type);
            expect(new Set(types).size).toBe(types.length);
        });
    });

    describe('VUELCO_INMINENTE', () => {
        it('dispara con si<0.10 y roll>10', () => {
            expect(detectStabilityEventType(ctx({ si: 0.05, roll: 15 }))).toBe('VUELCO_INMINENTE');
        });

        it('dispara con si<0.10 y gz>30 (aunque roll=0)', () => {
            expect(detectStabilityEventType(ctx({ si: 0.05, roll: 0, gz: 35 }))).toBe('VUELCO_INMINENTE');
        });

        it('NO dispara si si>=0.10 aunque roll>10', () => {
            // cae al fallback RIESGO_VUELCO (si<0.50)
            expect(detectStabilityEventType(ctx({ si: 0.15, roll: 15 }))).toBe('RIESGO_VUELCO');
        });

        it('maneja roll=null como 0 (no rompe)', () => {
            expect(detectStabilityEventType(ctx({ si: 0.05, roll: null, gz: 35 }))).toBe('VUELCO_INMINENTE');
        });

        it('usa |roll| (rolls negativos cuentan)', () => {
            expect(detectStabilityEventType(ctx({ si: 0.05, roll: -15 }))).toBe('VUELCO_INMINENTE');
        });
    });

    describe('DERIVA_PELIGROSA', () => {
        it('dispara con gz>45 y si<0.50', () => {
            expect(detectStabilityEventType(ctx({ si: 0.40, gz: 50 }))).toBe('DERIVA_PELIGROSA');
        });

        it('NO dispara si gz<=45', () => {
            expect(detectStabilityEventType(ctx({ si: 0.40, gz: 45 }))).toBe('RIESGO_VUELCO');
        });

        it('NO dispara con si>=0.50 (cae a DERIVA_LATERAL por yaw alto sin evento)', () => {
            // gz=50 > 45 pero si=0.60 no cumple. MANIOBRA_BRUSCA? ay=0 no.
            // DERIVA_LATERAL: |50 - 0/max(0,1)| = 50 > 0.15 → dispara
            expect(detectStabilityEventType(ctx({ si: 0.60, gz: 50 }))).toBe('DERIVA_LATERAL_SIGNIFICATIVA');
        });
    });

    describe('MANIOBRA_BRUSCA', () => {
        it('dispara con ay>3 (independiente de SI)', () => {
            expect(detectStabilityEventType(ctx({ si: 0.70, ay: 3.5 }))).toBe('MANIOBRA_BRUSCA');
        });

        it('usa |ay| (negativos cuentan)', () => {
            expect(detectStabilityEventType(ctx({ si: 0.40, ay: -3.5 }))).toBe('MANIOBRA_BRUSCA');
        });

        it('NO dispara con ay<=3', () => {
            expect(detectStabilityEventType(ctx({ si: 0.40, ay: 3 }))).toBe('RIESGO_VUELCO');
        });
    });

    describe('DERIVA_LATERAL_SIGNIFICATIVA', () => {
        it('dispara cuando |yaw - ay/v| > 0.15', () => {
            // gz=2, ay=1, v=10 → |2 - 0.1| = 1.9 > 0.15
            expect(detectStabilityEventType(ctx({ si: 0.40, ay: 1, gz: 2 }, undefined, 10)))
                .toBe('DERIVA_LATERAL_SIGNIFICATIVA');
        });

        it('trata v=0 como v=1 (no divide por cero)', () => {
            // gz=2, ay=1, v=0→max=1 → |2 - 1| = 1 > 0.15
            expect(detectStabilityEventType(ctx({ si: 0.40, ay: 1, gz: 2 }, undefined, 0)))
                .toBe('DERIVA_LATERAL_SIGNIFICATIVA');
        });

        it('NO dispara cuando el delta es pequeño', () => {
            // gz=0.1, ay=0, v=1 → |0.1 - 0| = 0.1 < 0.15
            expect(detectStabilityEventType(ctx({ si: 0.40, ay: 0, gz: 0.1 }, undefined, 1)))
                .toBe('RIESGO_VUELCO');
        });
    });

    describe('CAMBIO_CARGA', () => {
        it('dispara con deltaRoll>10, deltaSi>0.10 y si<0.50 (con prev)', () => {
            const prev = { si: 0.45, roll: 5, ay: 0, gz: 0 };
            const curr = { si: 0.30, roll: 20, ay: 0, gz: 0 };
            // Δroll = |20-5| = 15 > 10
            // ΔSI = |0.30-0.45| = 0.15 > 0.10
            // si = 0.30 < 0.50 ✓
            expect(detectStabilityEventType(ctx(curr, prev))).toBe('CAMBIO_CARGA');
        });

        it('NO dispara sin prev', () => {
            expect(detectStabilityEventType(ctx({ si: 0.30, roll: 20 }))).toBe('RIESGO_VUELCO');
        });

        it('NO dispara si deltaRoll<=10', () => {
            const prev = { si: 0.45, roll: 15, ay: 0, gz: 0 };
            const curr = { si: 0.30, roll: 20, ay: 0, gz: 0 };
            // Δroll = 5, no cumple
            expect(detectStabilityEventType(ctx(curr, prev))).toBe('RIESGO_VUELCO');
        });
    });

    describe('RIESGO_VUELCO (fallback específico y de salida)', () => {
        it('dispara con si<0.50 y ninguna otra regla', () => {
            expect(detectStabilityEventType(ctx({ si: 0.40 }))).toBe('RIESGO_VUELCO');
        });

        it('fallback final cuando si>=0.50 y ninguna regla matchea', () => {
            // preserva comportamiento legacy: retornar RIESGO_VUELCO siempre
            expect(detectStabilityEventType(ctx({ si: 0.80, roll: 0, ay: 0, gz: 0 }))).toBe(FALLBACK_TYPE);
            expect(FALLBACK_TYPE).toBe('RIESGO_VUELCO');
        });
    });

    describe('orden de evaluación (primera regla que matchea gana)', () => {
        it('VUELCO_INMINENTE gana sobre DERIVA_PELIGROSA cuando ambas aplican', () => {
            // si=0.05<0.10, roll=15>10 → VUELCO_INMINENTE
            // gz=50>45, si<0.50 → también DERIVA_PELIGROSA
            expect(detectStabilityEventType(ctx({ si: 0.05, roll: 15, gz: 50 }))).toBe('VUELCO_INMINENTE');
        });

        it('MANIOBRA_BRUSCA gana sobre DERIVA_LATERAL cuando ambas aplican', () => {
            // ay=4>3 → MANIOBRA_BRUSCA dispara primero
            // aunque |gz - ay/v| también superaría 0.15
            expect(detectStabilityEventType(ctx({ si: 0.40, ay: 4, gz: 2 }, undefined, 10)))
                .toBe('MANIOBRA_BRUSCA');
        });
    });
});
