/**
 * Tests for SI normalization — ensures the double-normalization bug
 * (SI=0.15 GRAVE → 1.0 STABLE) never returns.
 */
import { normalizeSI } from '../../services/UnifiedMetricsService';

describe('normalizeSI', () => {
    it('passes through values in [0,1] range unchanged', () => {
        expect(normalizeSI(0.87)).toBe(0.87);
        expect(normalizeSI(0.50)).toBe(0.50);
        expect(normalizeSI(0.93)).toBe(0.93);
        expect(normalizeSI(1.0)).toBe(1.0);
        expect(normalizeSI(0)).toBe(0);
    });

    it('CRITICAL: does NOT re-scale low SI values (the old bug)', () => {
        // SI=0.15 is GRAVE severity — must NOT become 1.0
        expect(normalizeSI(0.15)).toBe(0.15);
        expect(normalizeSI(0.05)).toBe(0.05);
        expect(normalizeSI(0.19)).toBe(0.19);
        expect(normalizeSI(0.01)).toBe(0.01);
    });

    it('converts percentage values (>1) to decimal', () => {
        expect(normalizeSI(90)).toBe(0.90);
        expect(normalizeSI(87)).toBe(0.87);
        expect(normalizeSI(50)).toBe(0.50);
        expect(normalizeSI(100)).toBe(1.0);
    });

    it('clamps values > 120 to 1.0', () => {
        expect(normalizeSI(687)).toBe(1.0); // The corrupted value from Nov 15
        expect(normalizeSI(1174)).toBe(1.0);
        expect(normalizeSI(200)).toBe(1.0);
    });

    it('returns null for invalid inputs', () => {
        expect(normalizeSI(null)).toBeNull();
        expect(normalizeSI(undefined)).toBeNull();
        expect(normalizeSI(-1)).toBeNull();
        expect(normalizeSI(NaN)).toBeNull();
        expect(normalizeSI('abc')).toBeNull();
    });

    it('severity classification is preserved', () => {
        // These values should map to correct severity after normalization
        const grave = normalizeSI(0.15);     // SI < 0.20 = GRAVE
        const moderada = normalizeSI(0.30);  // 0.20-0.35 = MODERADA
        const leve = normalizeSI(0.45);      // 0.35-0.50 = LEVE
        const normal = normalizeSI(0.85);    // > 0.50 = NORMAL

        expect(grave).toBeLessThan(0.20);
        expect(moderada).toBeGreaterThanOrEqual(0.20);
        expect(moderada).toBeLessThan(0.35);
        expect(leve).toBeGreaterThanOrEqual(0.35);
        expect(leve).toBeLessThan(0.50);
        expect(normal).toBeGreaterThanOrEqual(0.50);
    });
});
