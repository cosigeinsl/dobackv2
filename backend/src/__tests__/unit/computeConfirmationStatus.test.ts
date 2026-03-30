/**
 * Plan PR4: Tests para computeConfirmationStatusAndReasons
 */

import { computeConfirmationStatusAndReasons } from '../../services/speedAnalyzer';
import type { SpeedLimitDecision } from '../../types/speedLimit';
import type { TipoVia } from '../../services/speedAnalyzer';

describe('computeConfirmationStatusAndReasons', () => {
    it('debe retornar CONFIRMED cuando source valhalla, match OK, gps OK, speed OK, roadType y limit OK', () => {
        const result = computeConfirmationStatusAndReasons({
            decision: { source: 'valhalla', ruleApplied: 'VALHALLA_EDGE_SPEED_LIMIT' } as unknown as SpeedLimitDecision,
            limitSource: 'valhalla',
            matchQuality: { acceptable: true, matchDistance: 10, matchType: 'matched', roadClass: 'primary' },
            gpsQuality: 'GOOD',
            speedQuality: 'VALID',
            tipoVia: 'AUTOPISTA_AUTOVIA',
            speedLimit: 90
        });
        expect(result.confirmationStatus).toBe('CONFIRMED');
        expect(result.reasonCodes).toEqual([]);
    });

    it('debe retornar REJECTED cuando antiParallelRejected', () => {
        const result = computeConfirmationStatusAndReasons({
            decision: { source: 'default', ruleApplied: 'FALLBACK_URBANA_50' } as unknown as SpeedLimitDecision,
            limitSource: 'fallback',
            matchQuality: { acceptable: false, matchDistance: 30, matchType: 'matched', roadClass: 'residential' },
            gpsQuality: 'GOOD',
            speedQuality: 'VALID',
            antiParallelRejected: true
        });
        expect(result.confirmationStatus).toBe('REJECTED');
        expect(result.reasonCodes).toContain('ANTI_PARALLEL_ROAD');
    });

    it('debe retornar REJECTED cuando gpsQuality BAD', () => {
        const result = computeConfirmationStatusAndReasons({
            decision: { source: 'valhalla' } as unknown as SpeedLimitDecision,
            limitSource: 'valhalla',
            matchQuality: { acceptable: true },
            gpsQuality: 'BAD',
            speedQuality: 'VALID'
        });
        expect(result.confirmationStatus).toBe('REJECTED');
        expect(result.reasonCodes).toContain('GPS_QUALITY_BAD');
    });

    it('debe retornar NOT_CONFIRMED cuando fallback limit', () => {
        const result = computeConfirmationStatusAndReasons({
            decision: { source: 'default', ruleApplied: 'FALLBACK_URBANA_50' } as unknown as SpeedLimitDecision,
            limitSource: 'fallback',
            matchQuality: { acceptable: false },
            gpsQuality: 'GOOD',
            speedQuality: 'VALID'
        });
        expect(result.confirmationStatus).toBe('NOT_CONFIRMED');
        expect(result.reasonCodes).toContain('FALLBACK_LIMIT');
    });

    it('debe retornar REJECTED cuando ruleApplied NO_EVIDENCE', () => {
        const result = computeConfirmationStatusAndReasons({
            decision: { source: 'default', ruleApplied: 'NO_EVIDENCE' } as unknown as SpeedLimitDecision,
            limitSource: 'fallback',
            matchQuality: { acceptable: true },
            gpsQuality: 'GOOD',
            speedQuality: 'VALID'
        });
        expect(result.confirmationStatus).toBe('REJECTED');
        expect(result.reasonCodes).toContain('NO_EVIDENCE');
    });

    it('MATCH_DISTANCE_HIGH solo => NOT_CONFIRMED (no REJECTED)', () => {
        const result = computeConfirmationStatusAndReasons({
            decision: { source: 'valhalla' } as unknown as SpeedLimitDecision,
            limitSource: 'valhalla',
            matchQuality: { acceptable: false, matchDistance: 35, matchType: 'matched', roadClass: 'primary' },
            gpsQuality: 'GOOD',
            speedQuality: 'VALID'
        });
        expect(result.confirmationStatus).toBe('NOT_CONFIRMED');
        expect(result.reasonCodes).toContain('MATCH_DISTANCE_HIGH');
        expect(result.reasonCodes).not.toContain('ANTI_PARALLEL_ROAD');
    });

    it('matchDistance=35, matchType=matched, gps OK => NOT_CONFIRMED (zona gris 25–40m)', () => {
        const result = computeConfirmationStatusAndReasons({
            decision: { source: 'valhalla' } as unknown as SpeedLimitDecision,
            limitSource: 'valhalla',
            matchQuality: { acceptable: false, matchDistance: 35, matchType: 'matched', roadClass: 'residential' },
            gpsQuality: 'GOOD',
            speedQuality: 'VALID',
            antiParallelRejected: false
        });
        expect(result.confirmationStatus).toBe('NOT_CONFIRMED');
        expect(result.reasonCodes).toContain('MATCH_DISTANCE_HIGH');
    });

    it('MATCH_DISTANCE_HIGH + consistencia de tramo => CONFIRMED (promotedBySegmentConsistency)', () => {
        const result = computeConfirmationStatusAndReasons({
            decision: { source: 'valhalla', ruleApplied: 'VALHALLA_EDGE_SPEED_LIMIT' } as unknown as SpeedLimitDecision,
            limitSource: 'valhalla',
            matchQuality: { acceptable: false, matchDistance: 35, matchType: 'matched', roadClass: 'primary' },
            gpsQuality: 'GOOD',
            speedQuality: 'VALID',
            tipoVia: 'AUTOPISTA_AUTOVIA',
            speedLimit: 90,
            episodeConsistentPoints: 5,
            episodeMedianMatchDistance: 32
        });
        expect(result.confirmationStatus).toBe('CONFIRMED');
        expect(result.reasonCodes).not.toContain('MATCH_DISTANCE_HIGH');
        expect(result.promotedBySegmentConsistency).toBe(true);
    });

    it('tipoVia=unknown => NOT_CONFIRMED con MISSING_ROADTYPE', () => {
        const result = computeConfirmationStatusAndReasons({
            decision: { source: 'valhalla', ruleApplied: 'VALHALLA_EDGE_SPEED_LIMIT' } as unknown as SpeedLimitDecision,
            limitSource: 'valhalla',
            matchQuality: { acceptable: true, matchDistance: 10, matchType: 'matched', roadClass: 'primary' },
            gpsQuality: 'GOOD',
            speedQuality: 'VALID',
            tipoVia: 'unknown' as unknown as TipoVia,
            speedLimit: 90
        });
        expect(result.confirmationStatus).toBe('NOT_CONFIRMED');
        expect(result.reasonCodes).toContain('MISSING_ROADTYPE');
    });

    it('highway=path + speed>40 => REJECTED con ANTI_PARALLEL_ROAD', () => {
        const result = computeConfirmationStatusAndReasons({
            decision: {
                source: 'osm_explicit',
                ruleApplied: 'MIN_TRUCK_AND_ROAD',
                rawOsmTags: { highway: 'path' }
            } as unknown as SpeedLimitDecision,
            limitSource: 'osm_explicit',
            matchQuality: { acceptable: true, matchDistance: 5, matchType: 'matched', roadClass: 'path' },
            gpsQuality: 'GOOD',
            speedQuality: 'VALID',
            tipoVia: 'NO_PAVIMENTADA',
            speedLimit: 30,
            maxSpeed: 50
        });
        expect(result.confirmationStatus).toBe('REJECTED');
        expect(result.reasonCodes).toContain('ANTI_PARALLEL_ROAD');
    });

    it('speedLimit=0 => NOT_CONFIRMED con MISSING_LIMIT', () => {
        const result = computeConfirmationStatusAndReasons({
            decision: { source: 'valhalla', ruleApplied: 'VALHALLA_EDGE_SPEED_LIMIT' } as unknown as SpeedLimitDecision,
            limitSource: 'valhalla',
            matchQuality: { acceptable: true, matchDistance: 10, matchType: 'matched', roadClass: 'primary' },
            gpsQuality: 'GOOD',
            speedQuality: 'VALID',
            tipoVia: 'AUTOPISTA_AUTOVIA',
            speedLimit: 0
        });
        expect(result.confirmationStatus).toBe('NOT_CONFIRMED');
        expect(result.reasonCodes).toContain('MISSING_LIMIT');
    });

    it('MATCH_DISTANCE_HIGH sin consistencia suficiente => NOT_CONFIRMED', () => {
        const result = computeConfirmationStatusAndReasons({
            decision: { source: 'valhalla' } as unknown as SpeedLimitDecision,
            limitSource: 'valhalla',
            matchQuality: { acceptable: false, matchDistance: 35, matchType: 'matched' },
            gpsQuality: 'GOOD',
            speedQuality: 'VALID',
            episodeConsistentPoints: 2,
            episodeMedianMatchDistance: 25
        });
        expect(result.confirmationStatus).toBe('NOT_CONFIRMED');
        expect(result.reasonCodes).toContain('MATCH_DISTANCE_HIGH');
    });
});
