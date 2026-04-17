/**
 * Tests for AdvancedKPICalculationService.calculateKPIs — velocidadPromedio.
 *
 * Regression guard for audit v15-KARPATHY FINDING-T10-NEW-01:
 * velocidadPromedio MUST be a time-weighted average over VehicleState intervals,
 * not a simple arithmetic mean (which was biased by irregular GPS sampling).
 *
 * See ADR-0017 (docs/fundamentos/adr/0017-velocidad-promedio-ponderada-tiempo.md).
 */
import { AdvancedKPICalculationService } from '../../services/AdvancedKPICalculationService';

type VehicleState = {
    timestamp: Date;
    lat: number;
    lon: number;
    speed: number;
    zone: 'parque' | 'taller' | 'fuera' | 'zona_sensible';
    rotativo: 'ON' | 'OFF';
    speedExceeded: boolean;
    speedExceededBy?: number;
};

function mkState(minutesFromStart: number, speed: number): VehicleState {
    return {
        timestamp: new Date(2026, 0, 1, 10, minutesFromStart, 0),
        lat: 40.4,
        lon: -3.7,
        speed,
        zone: 'fuera',
        rotativo: 'OFF',
        speedExceeded: false,
    };
}

describe('AdvancedKPICalculationService — velocidadPromedio (ADR-0017)', () => {
    const service = new AdvancedKPICalculationService();
    // calculateKPIs is private; access via index signature for regression testing.
    const calculateKPIs = (states: VehicleState[]) =>
        (service as unknown as {
            calculateKPIs: (s: VehicleState[], e: unknown[], v: unknown[]) => { velocidadPromedio: number };
        }).calculateKPIs(states, [], []);

    it('returns 0 when there are no states', () => {
        const kpi = calculateKPIs([]);
        expect(kpi.velocidadPromedio).toBe(0);
    });

    it('returns a time-weighted average, not arithmetic', () => {
        // 3 states → 2 intervals:
        //   interval 0→1  (1 min) at 10 km/h
        //   interval 1→11 (10 min) at 50 km/h
        // Arithmetic mean of the two leading speeds = (10 + 50) / 2 = 30
        // Time-weighted    = (10*1 + 50*10) / (1+10) = 510/11 ≈ 46.36
        const states = [mkState(0, 10), mkState(1, 50), mkState(11, 99)];
        const kpi = calculateKPIs(states);
        expect(kpi.velocidadPromedio).toBeCloseTo(510 / 11, 3);
        expect(kpi.velocidadPromedio).not.toBeCloseTo(30, 1);
    });

    it('excludes intervals >30 min (matches distanciaRecorrida rule)', () => {
        // Two intervals:
        //   0→10 min  at 60 km/h  → counted
        //   10→70 min at 99 km/h  → EXCLUDED (60 min > 30)
        // Expected = 60 (only the valid interval contributes)
        const states = [mkState(0, 60), mkState(10, 99), mkState(70, 10)];
        const kpi = calculateKPIs(states);
        expect(kpi.velocidadPromedio).toBeCloseTo(60, 3);
    });

    it('returns 0 when every interval is a long gap (no usable weight)', () => {
        // Sparse day: only 2 points 8 h apart — the reconstructed speed would be
        // meaningless, so the KPI correctly degenerates to 0 instead of a phantom value.
        const states = [mkState(0, 50), mkState(480, 50)];
        const kpi = calculateKPIs(states);
        expect(kpi.velocidadPromedio).toBe(0);
    });

    it('stays finite with zero-duration intervals (defensive)', () => {
        // Duplicate timestamps (possible with clock skew on ingest) must not produce NaN.
        const ts = new Date(2026, 0, 1, 10, 0, 0);
        const dup: VehicleState = { ...mkState(0, 40), timestamp: ts };
        const dup2: VehicleState = { ...mkState(0, 60), timestamp: ts };
        const states = [dup, dup2, mkState(5, 80)];
        const kpi = calculateKPIs(states);
        expect(Number.isFinite(kpi.velocidadPromedio)).toBe(true);
    });
});
