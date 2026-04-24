/**
 * Tests del detector compuesto (RIESGO_COMPUESTO_DE_VUELCO).
 *
 * Cubre las tres condiciones de disparo (C1, C2, C3) y validación del
 * contrato: SI nunca dispara por sí solo sin al menos una familia primaria
 * presente en la ventana.
 */

import {
    evaluateCompoundEvent,
    type PrimaryEventInput,
    type CompoundContext,
} from '../compoundEventDetector';

const t0 = new Date('2026-04-23T12:00:00Z').getTime();
const at = (secondsOffset: number) => t0 + secondsOffset * 1000;

const maniobra: PrimaryEventInput = { id: 'm1', type: 'MANIOBRA_BRUSCA', timestamp: at(0), roll: 5 };
const carga: PrimaryEventInput = { id: 'c1', type: 'CARGA_LATERAL_ELEVADA', timestamp: at(1.5), roll: 15 };
const inclinacion: PrimaryEventInput = { id: 'i1', type: 'INCLINACION_LATERAL_EXCESIVA_CRITICA', timestamp: at(2), roll: 32 };

const flatTimeline: CompoundContext = {
    timeline: Array.from({ length: 30 }, (_, k) => ({
        timestamp: at(-3 + k * 0.2),
        si: 0.8,
        roll: 2,
    })),
};

describe('compoundEventDetector', () => {
    describe('C1: múltiples familias en la ventana con ≥2 eventos distintos', () => {
        it('dispara cuando coexisten 2 familias en 2 eventos separados en ±3s', () => {
            const res = evaluateCompoundEvent(maniobra, [maniobra, carga], flatTimeline);
            expect(res.fired).toBe(true);
            expect(res.triggers).toContain('multi_family');
            expect(res.metrics.familiesInWindow).toBe(2);
            expect(res.metrics.uniqueEventTimestamps).toBe(2);
        });

        it('dispara con 3 familias distintas en 3 eventos', () => {
            const res = evaluateCompoundEvent(maniobra, [maniobra, carga, inclinacion], flatTimeline);
            expect(res.fired).toBe(true);
            expect(res.triggers).toContain('multi_family');
            expect(res.metrics.familiesInWindow).toBe(3);
            expect(res.metrics.uniqueEventTimestamps).toBe(3);
        });

        it('NO dispara si 2 familias coexisten pero comparten el mismo timestamp', () => {
            // Caso real en producción: un evento canonicalizado se expande a N
            // primarios con igual `timestamp`. No hay coocurrencia temporal.
            const twoFamiliesSameEvent = [
                { ...maniobra, type: 'MANIOBRA_BRUSCA' },
                { ...maniobra, type: 'INCLINACION_LATERAL_EXCESIVA' },
            ];
            const res = evaluateCompoundEvent(maniobra, twoFamiliesSameEvent, flatTimeline);
            expect(res.triggers).not.toContain('multi_family');
            expect(res.metrics.familiesInWindow).toBe(2);
            expect(res.metrics.uniqueEventTimestamps).toBe(1);
        });

        it('NO dispara con un solo primario y SI/roll sin tendencia', () => {
            const res = evaluateCompoundEvent(maniobra, [maniobra], flatTimeline);
            expect(res.fired).toBe(false);
            expect(res.triggers).toEqual([]);
        });
    });

    describe('C2: SI empeorando + 1 primario', () => {
        it('dispara cuando ΔSI ≤ -0.05 y hay una familia primaria', () => {
            const worsening: CompoundContext = {
                timeline: [
                    { timestamp: at(-2), si: 0.80, roll: 2 },
                    { timestamp: at(-1), si: 0.70, roll: 2 },
                    { timestamp: at(0),  si: 0.60, roll: 2 },
                    { timestamp: at(1),  si: 0.55, roll: 2 },
                ],
            };
            const res = evaluateCompoundEvent(maniobra, [maniobra], worsening);
            expect(res.fired).toBe(true);
            expect(res.triggers).toContain('si_worsening');
            expect(res.metrics.siDeltaInWindow).toBeLessThan(0);
        });

        it('NO dispara si SI empeora pero no hay primario', () => {
            const worsening: CompoundContext = {
                timeline: [
                    { timestamp: at(-1), si: 0.80 },
                    { timestamp: at(1),  si: 0.55 },
                ],
            };
            const res = evaluateCompoundEvent(
                { type: 'OUT_OF_WINDOW', timestamp: at(60) },
                [],
                worsening,
            );
            expect(res.fired).toBe(false);
        });
    });

    describe('C3: roll creciente + 1 primario', () => {
        it('dispara con ≥3 muestras consecutivas de roll creciente', () => {
            const rising: CompoundContext = {
                timeline: [
                    { timestamp: at(-1), roll: 2 },
                    { timestamp: at(-0.5), roll: 5 },
                    { timestamp: at(0),  roll: 8 },
                    { timestamp: at(0.5), roll: 12 },
                    { timestamp: at(1),  roll: 15 },
                ],
            };
            const res = evaluateCompoundEvent(maniobra, [maniobra], rising);
            expect(res.fired).toBe(true);
            expect(res.triggers).toContain('roll_rising');
            expect(res.metrics.maxRollRisingRun).toBeGreaterThanOrEqual(3);
        });

        it('NO dispara con roll plano aunque haya primario', () => {
            const res = evaluateCompoundEvent(maniobra, [maniobra], flatTimeline);
            expect(res.fired).toBe(false);
        });
    });

    describe('contrato SI no-gate', () => {
        it('SI empeorando sin ninguna familia en la ventana → no dispara', () => {
            const worseningButFar: CompoundContext = {
                timeline: [
                    { timestamp: at(100), si: 0.80 },
                    { timestamp: at(101), si: 0.50 },
                ],
            };
            // Pivote en t=0, primarios sin presencia real:
            const res = evaluateCompoundEvent(maniobra, [], worseningButFar);
            expect(res.fired).toBe(false);
        });
    });
});
