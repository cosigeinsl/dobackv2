/**
 * Tests del resolvedor de límites de velocidad (plan Speed Limit Auditable System)
 */
import { mapToRoadTypeCode } from '../services/LocalSpeedLimitService';
import { getSpeedLimitForRoadType } from '../config/speedLimits';
import { isLimitPlausible } from '../services/speedAnalyzer';

describe('mapToRoadTypeCode', () => {
    it('living_street sin maxspeed → PLATAFORMA_UNICA (20)', () => {
        const code = mapToRoadTypeCode('living_street', 0);
        expect(code).toBe('PLATAFORMA_UNICA');
        expect(getSpeedLimitForRoadType(code)).toBe(20);
    });

    it('residential con maxspeed 30 → URBANA_1_CARRIL (30)', () => {
        const code = mapToRoadTypeCode('residential', 30);
        expect(code).toBe('URBANA_1_CARRIL');
        expect(getSpeedLimitForRoadType(code)).toBe(30);
    });

    it('motorway con maxspeed 120 → AUTOPISTA_AUTOVIA (90)', () => {
        const code = mapToRoadTypeCode('motorway', 120);
        expect(code).toBe('AUTOPISTA_AUTOVIA');
        expect(getSpeedLimitForRoadType(code)).toBe(90);
    });

    it('zone_maxspeed ES:urban → URBANA_1_CARRIL', () => {
        const code = mapToRoadTypeCode(null, 50, null, 'ES:urban');
        expect(code).toBe('URBANA_1_CARRIL');
    });

    it('zone_maxspeed ES:zone30 → URBANA_1_CARRIL', () => {
        const code = mapToRoadTypeCode(null, 50, null, 'ES:zone30');
        expect(code).toBe('URBANA_1_CARRIL');
    });
});

describe('isLimitPlausible', () => {
    it('20 en primary con velocidad 55 → false (bug Madrid centro)', () => {
        expect(isLimitPlausible(20, 'primary', 55)).toBe(false);
    });

    it('20 en tertiary con velocidad 45 → false', () => {
        expect(isLimitPlausible(20, 'tertiary', 45)).toBe(false);
    });

    it('30 en residential con velocidad 25 → true', () => {
        expect(isLimitPlausible(30, 'residential', 25)).toBe(true);
    });

    it('20 en living_street con velocidad 18 → true', () => {
        expect(isLimitPlausible(20, 'living_street', 18)).toBe(true);
    });

    it('20 con velocidad 65 → false (físicamente imposible)', () => {
        expect(isLimitPlausible(20, 'residential', 65)).toBe(false);
    });

    it('límite < 20 → false (OSM corrupto)', () => {
        expect(isLimitPlausible(15, 'residential', 25)).toBe(false);
    });
});
