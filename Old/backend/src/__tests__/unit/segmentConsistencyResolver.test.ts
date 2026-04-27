/**
 * Tests para SegmentConsistencyResolver — Speed Engine v3.0
 */
import {
    resolveByConsistency,
    computeWindowConsistency,
    WINDOW_SIZE,
    DOMINANT_RATIO_THRESHOLD,
    MEDIAN_MATCH_DISTANCE_THRESHOLD_M
} from '../../services/SegmentConsistencyResolver';
import type { SegmentCandidate } from '../../types/speedLimit';

describe('SegmentConsistencyResolver', () => {
    const motorway80: SegmentCandidate = {
        source: 'osm_spatial',
        speedLimit: 80,
        roadType: 'AUTOPISTA_AUTOVIA',
        matchDistance: 2.27,
        ruleApplied: 'OSM_MAXSPEED_EXPLICIT'
    };

    const residential30: SegmentCandidate = {
        source: 'valhalla_way',
        wayId: 12345,
        roadClass: 'residential',
        speedLimit: 30,
        roadType: 'URBANA_1_CARRIL',
        matchDistance: 25,
        ruleApplied: 'OSM_FROM_VALHALLA_WAY'
    };

    const motorway90: SegmentCandidate = {
        source: 'osm_spatial',
        speedLimit: 90,
        roadType: 'AUTOPISTA_AUTOVIA',
        matchDistance: 8.8,
        ruleApplied: 'OSM_MAXSPEED_EXPLICIT'
    };

    describe('computeWindowConsistency', () => {
        it('debe calcular dominantSpeedLimit y dominantRatio correctamente', () => {
            const window: SegmentCandidate[] = Array(15).fill(motorway80).concat(Array(5).fill(residential30));
            const wc = computeWindowConsistency(window);
            expect(wc.dominantSpeedLimit).toBe(80);
            expect(wc.dominantRatio).toBe(0.75);
            expect(wc.hasConflict).toBe(true);
        });

        it('debe devolver hasConflict false cuando todos tienen el mismo límite', () => {
            const window: SegmentCandidate[] = Array(20).fill(motorway80);
            const wc = computeWindowConsistency(window);
            expect(wc.dominantSpeedLimit).toBe(80);
            expect(wc.dominantRatio).toBe(1);
            expect(wc.hasConflict).toBe(false);
        });
    });

    describe('resolveByConsistency', () => {
        it('caso M-50: ventana dominante motorway 80, wayId (natural) residential 30 a 2m, espacial motorway a 2.27m → override a 80', () => {
            const window: SegmentCandidate[] = Array(18).fill(motorway80).concat(Array(2).fill(residential30));
            const residentialClose: SegmentCandidate = { ...residential30, source: 'valhalla_way', matchDistance: 2 };
            const motorwayClose: SegmentCandidate = { ...motorway80, matchDistance: 2.27 };
            const candidates: SegmentCandidate[] = [residentialClose, motorwayClose];
            const decision = resolveByConsistency(candidates, window);
            expect(decision.overrideApplied).toBe(true);
            expect(decision.resolvedCandidate.speedLimit).toBe(80);
        });

        it('caso urbano: ventana dominante 30 estable, natural es residential (matchDistance menor) → no override', () => {
            const window: SegmentCandidate[] = Array(20).fill(residential30);
            const residentialClose: SegmentCandidate = { ...residential30, matchDistance: 3 };
            const motorwayFar: SegmentCandidate = { ...motorway80, matchDistance: 20 };
            const candidates: SegmentCandidate[] = [motorwayFar, residentialClose];
            const decision = resolveByConsistency(candidates, window);
            expect(decision.overrideApplied).toBe(false);
            expect(decision.resolvedCandidate.speedLimit).toBe(30);
        });

        it('caso intercambio sin dominante: dominantRatio 0.5 → no override', () => {
            const window: SegmentCandidate[] = Array(10).fill(motorway80).concat(Array(10).fill(residential30));
            const candidates: SegmentCandidate[] = [residential30, motorway80];
            const decision = resolveByConsistency(candidates, window);
            expect(decision.overrideApplied).toBe(false);
            expect(decision.resolvedCandidate.speedLimit).toBe(2.27 < 25 ? 80 : 30);
        });

        it('caso matchDistance > 30 en ventana: medianMatchDistance > 30 → no override', () => {
            const farMotorway: SegmentCandidate = { ...motorway80, matchDistance: 35 };
            const window: SegmentCandidate[] = Array(18).fill(farMotorway).concat(Array(2).fill(residential30));
            const candidates: SegmentCandidate[] = [residential30, farMotorway];
            const decision = resolveByConsistency(candidates, window);
            expect(decision.overrideApplied).toBe(false);
        });

        it('un solo candidato → retorna sin override', () => {
            const candidates: SegmentCandidate[] = [motorway80];
            const window: SegmentCandidate[] = Array(20).fill(motorway80);
            const decision = resolveByConsistency(candidates, window);
            expect(decision.overrideApplied).toBe(false);
            expect(decision.resolvedCandidate.speedLimit).toBe(80);
        });

        it('candidato natural coincide con dominante → no override', () => {
            const candidates: SegmentCandidate[] = [motorway80, motorway90];
            const window: SegmentCandidate[] = Array(20).fill(motorway80);
            const decision = resolveByConsistency(candidates, window);
            expect(decision.overrideApplied).toBe(false);
            expect(decision.resolvedCandidate.speedLimit).toBe(80);
        });

        it('ventana vacía → no override', () => {
            const candidates: SegmentCandidate[] = [motorway80, residential30];
            const decision = resolveByConsistency(candidates, []);
            expect(decision.overrideApplied).toBe(false);
            expect(decision.resolvedCandidate.speedLimit).toBe(80);
        });
    });

    describe('constantes', () => {
        it('WINDOW_SIZE debe ser 20', () => {
            expect(WINDOW_SIZE).toBe(20);
        });
        it('DOMINANT_RATIO_THRESHOLD debe ser 0.7', () => {
            expect(DOMINANT_RATIO_THRESHOLD).toBe(0.7);
        });
        it('MEDIAN_MATCH_DISTANCE_THRESHOLD_M debe ser 30', () => {
            expect(MEDIAN_MATCH_DISTANCE_THRESHOLD_M).toBe(30);
        });
    });
});
