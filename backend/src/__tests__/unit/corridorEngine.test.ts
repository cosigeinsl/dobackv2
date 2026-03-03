/**
 * Tests para CorridorEngine — Speed Engine v3.0
 * Capa de continuidad topológica.
 */
import {
    buildCorridors,
    assignCorridorToPoints,
    roadClassCompatible,
    wayIdCompatible,
    MIN_CORRIDOR_DISTANCE_M,
    MIN_CORRIDOR_TIME_S,
    CONFLICT_THRESHOLD_KMH,
    SPEED_FOR_MAIN_ROAD_KMH
} from '../../services/CorridorEngine';
import type { TrajectoryPoint } from '../../services/CorridorEngine';

function makePoint(
    idx: number,
    lat: number,
    lon: number,
    speed: number,
    wayId: number | null,
    roadClass: string | null,
    speedLimit: number,
    source: string = 'valhalla',
    secondsOffset: number = 0
): TrajectoryPoint {
    return {
        idx,
        lat,
        lon,
        timestamp: new Date(1000 + secondsOffset * 1000),
        speed,
        wayId,
        roadClass,
        effectiveCanonical: { speedLimit, source, ruleApplied: 'VALHALLA_EDGE_SPEED_LIMIT' }
    };
}

/** Aprox 0.001 deg ≈ 111 m en latitud */
const DEG_111M = 0.001;

describe('CorridorEngine', () => {
    describe('roadClassCompatible', () => {
        it('motorway y motorway_link son compatibles', () => {
            expect(roadClassCompatible('motorway', 'motorway_link')).toBe(true);
        });
        it('motorway y residential no son compatibles', () => {
            expect(roadClassCompatible('motorway', 'residential')).toBe(false);
        });
        it('primary y primary_link son compatibles', () => {
            expect(roadClassCompatible('primary', 'primary_link')).toBe(true);
        });
    });

    describe('wayIdCompatible', () => {
        it('mismo wayId es compatible', () => {
            expect(wayIdCompatible(123, 123, 'motorway', 'motorway')).toBe(true);
        });
        it('wayIds distintos pero roadClass compatible', () => {
            expect(wayIdCompatible(123, 456, 'motorway', 'motorway_link')).toBe(true);
        });
        it('wayIds distintos y roadClass incompatible', () => {
            expect(wayIdCompatible(123, 456, 'motorway', 'residential')).toBe(false);
        });
    });

    describe('buildCorridors', () => {
        it('caso M-50: trayectoria motorway 80, punto aislado con limit 30 pero roadClass motorway_link → corredor dominante 80', () => {
            const base = 40.5;
            const points: TrajectoryPoint[] = [];
            for (let i = 0; i < 30; i++) {
                const limit = i === 15 ? 30 : 80;
                const secs = i;
                points.push(makePoint(i, base + i * DEG_111M * 0.5, -3.9, 90, 1000 + i, 'motorway_link', limit, 'valhalla', secs));
            }
            const corridors = buildCorridors(points);
            expect(corridors.length).toBeGreaterThanOrEqual(1);
            const main = corridors[0];
            expect(main.dominantSpeedLimit).toBe(80);
            expect(main.pointIndices.length).toBeGreaterThanOrEqual(20);
        });

        it('salida real a vía urbana: heading cambia, velocidad baja, nuevo corredor con límite 30', () => {
            const base = 40.5;
            const points: TrajectoryPoint[] = [];
            for (let i = 0; i < 25; i++) {
                const limit = i < 15 ? 80 : 30;
                const roadClass = i < 15 ? 'motorway' : 'residential';
                const speed = i < 15 ? 90 : 35;
                points.push(makePoint(i, base + i * DEG_111M * 0.3, -3.9 + (i >= 15 ? (i - 15) * 0.002 : 0), speed, 1000, roadClass, limit, 'valhalla', i));
            }
            const corridors = buildCorridors(points);
            expect(corridors.length).toBe(2);
            expect(corridors[0].dominantSpeedLimit).toBe(80);
            expect(corridors[1].dominantSpeedLimit).toBe(30);
        });

        it('intercambio sin persistencia: segmentos < 200 m → corredores cortos o fusionados', () => {
            const base = 40.5;
            const points: TrajectoryPoint[] = [];
            for (let i = 0; i < 5; i++) {
                points.push(makePoint(i, base + i * 0.0001, -3.9, 80, 1000, 'motorway', 80, 'valhalla', i));
            }
            const corridors = buildCorridors(points);
            expect(corridors.length).toBe(0);
        });
    });

    describe('assignCorridorToPoints', () => {
        it('corridorConflict=true cuando punto limit 30, corridor dominant 80, speed > 60', () => {
            const base = 40.5;
            const points: TrajectoryPoint[] = [];
            for (let i = 0; i < 30; i++) {
                const limit = i === 15 ? 30 : 80;
                points.push(makePoint(i, base + i * DEG_111M * 0.5, -3.9, 90, 1000, 'motorway_link', limit, 'valhalla', i));
            }
            const corridors = buildCorridors(points);
            const map = assignCorridorToPoints(points, corridors);
            const info15 = map.get(15);
            expect(info15).toBeDefined();
            expect(info15!.corridorConflict).toBe(true);
            expect(info15!.corridorDominantLimit).toBe(80);
        });

        it('corridorConflict=false cuando speed < 60', () => {
            const base = 40.5;
            const points: TrajectoryPoint[] = [];
            for (let i = 0; i < 30; i++) {
                const limit = i === 15 ? 30 : 80;
                points.push(makePoint(i, base + i * DEG_111M * 0.5, -3.9, 50, 1000, 'motorway_link', limit, 'valhalla', i));
            }
            const corridors = buildCorridors(points);
            const map = assignCorridorToPoints(points, corridors);
            const info15 = map.get(15);
            expect(info15).toBeDefined();
            expect(info15!.corridorConflict).toBe(false);
        });
    });

    describe('constantes', () => {
        it('MIN_CORRIDOR_DISTANCE_M debe ser 200', () => {
            expect(MIN_CORRIDOR_DISTANCE_M).toBe(200);
        });
        it('MIN_CORRIDOR_TIME_S debe ser 20', () => {
            expect(MIN_CORRIDOR_TIME_S).toBe(20);
        });
        it('CONFLICT_THRESHOLD_KMH debe ser 30', () => {
            expect(CONFLICT_THRESHOLD_KMH).toBe(30);
        });
        it('SPEED_FOR_MAIN_ROAD_KMH debe ser 60', () => {
            expect(SPEED_FOR_MAIN_ROAD_KMH).toBe(60);
        });
    });
});
