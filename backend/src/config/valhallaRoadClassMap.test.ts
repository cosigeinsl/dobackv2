/**
 * Plan PR2: Tests para mapValhallaRoadClassToTipoVia e isLowRoadClass
 */
import { mapValhallaRoadClassToTipoVia, isLowRoadClass } from './valhallaRoadClassMap';

describe('mapValhallaRoadClassToTipoVia', () => {
    it('motorway/trunk → AUTOPISTA_AUTOVIA', () => {
        expect(mapValhallaRoadClassToTipoVia('motorway')).toBe('AUTOPISTA_AUTOVIA');
        expect(mapValhallaRoadClassToTipoVia('trunk')).toBe('AUTOPISTA_AUTOVIA');
    });
    it('primary/secondary/tertiary → CONVENCIONAL_INTERURBANO', () => {
        expect(mapValhallaRoadClassToTipoVia('primary')).toBe('CONVENCIONAL_INTERURBANO');
        expect(mapValhallaRoadClassToTipoVia('secondary')).toBe('CONVENCIONAL_INTERURBANO');
    });
    it('residential/living_street/service → URBANA_1_CARRIL', () => {
        expect(mapValhallaRoadClassToTipoVia('residential')).toBe('URBANA_1_CARRIL');
        expect(mapValhallaRoadClassToTipoVia('living_street')).toBe('URBANA_1_CARRIL');
    });
    it('unclassified/track → NO_PAVIMENTADA', () => {
        expect(mapValhallaRoadClassToTipoVia('unclassified')).toBe('NO_PAVIMENTADA');
        expect(mapValhallaRoadClassToTipoVia('track')).toBe('NO_PAVIMENTADA');
    });
    it('null/empty → URBANA_2_CARRILES (default)', () => {
        expect(mapValhallaRoadClassToTipoVia(null)).toBe('URBANA_2_CARRILES');
        expect(mapValhallaRoadClassToTipoVia('')).toBe('URBANA_2_CARRILES');
    });
});

describe('isLowRoadClass', () => {
    it('residential, living_street, service → true', () => {
        expect(isLowRoadClass('residential')).toBe(true);
        expect(isLowRoadClass('living_street')).toBe(true);
        expect(isLowRoadClass('service')).toBe(true);
    });
    it('motorway, primary → false', () => {
        expect(isLowRoadClass('motorway')).toBe(false);
        expect(isLowRoadClass('primary')).toBe(false);
    });
    it('null/empty → false', () => {
        expect(isLowRoadClass(null)).toBe(false);
        expect(isLowRoadClass('')).toBe(false);
    });
});
