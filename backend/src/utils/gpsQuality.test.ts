/**
 * Plan PR1: Tests para computeGpsQuality
 * fix siempre NULL en BD → ignorado; BAD ultra-estricto (hdop>=10, sats<4)
 */
import { computeGpsQuality } from './gpsQuality';

describe('computeGpsQuality', () => {
    it('hdop=2, sats=4..6 => GOOD', () => {
        expect(computeGpsQuality(2, 4)).toBe('GOOD');
        expect(computeGpsQuality(2, 5)).toBe('GOOD');
        expect(computeGpsQuality(2, 6)).toBe('GOOD');
    });

    it('hdop=6, sats=4 => OK', () => {
        expect(computeGpsQuality(6, 4)).toBe('OK');
    });

    it('hdop=12 => BAD (evidencia dura)', () => {
        expect(computeGpsQuality(12, 10)).toBe('BAD');
    });

    it('sats=3 => BAD (evidencia dura)', () => {
        expect(computeGpsQuality(1, 3)).toBe('BAD');
    });

    it('hdop=null, sats=null => OK (nunca BAD por ausencia)', () => {
        expect(computeGpsQuality(null, null)).toBe('OK');
        expect(computeGpsQuality(undefined, undefined)).toBe('OK');
    });

    it('fix ignorado (siempre NULL en BD)', () => {
        expect(computeGpsQuality(2, 8, null)).toBe('GOOD');
        expect(computeGpsQuality(2, 8, 0)).toBe('GOOD');
    });

    it('hdop null pero sats existen', () => {
        expect(computeGpsQuality(null, 8, null)).toBe('GOOD');
        expect(computeGpsQuality(null, 5, null)).toBe('OK');
        expect(computeGpsQuality(null, 3, null)).toBe('BAD');
    });

    it('sats null pero hdop existe', () => {
        expect(computeGpsQuality(1, null, null)).toBe('GOOD');
        expect(computeGpsQuality(5, null, null)).toBe('OK');
        expect(computeGpsQuality(10, null, null)).toBe('BAD');
    });
});
