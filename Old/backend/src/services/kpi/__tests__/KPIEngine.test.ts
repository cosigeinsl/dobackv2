/**
 * Tests for KPIEngine
 */

import { KPIEngine } from '../KPIEngine';

describe('KPIEngine', () => {
    let engine: KPIEngine;

    beforeEach(() => {
        engine = new KPIEngine();
    });

    describe('calculateForVehicle', () => {
        it('should be defined', () => {
            expect(engine.calculateForVehicle).toBeDefined();
        });
    });

    describe('computeMetrics', () => {
        // Access private method via any
        let computeMetrics: (sessions: any[]) => any;

        beforeEach(() => {
            computeMetrics = (engine as any).computeMetrics.bind(engine);
        });

        it('should return zero metrics for empty sessions', () => {
            const result = computeMetrics([]);
            
            expect(result).toEqual({
                totalDistance: 0,
                totalDrivingTime: 0,
                avgSpeed: 0,
                maxSpeed: 0,
                fuelEfficiency: 0,
                safetyScore: 100,
                stabilityScore: 100,
            });
        });

        it('should calculate metrics for sessions with GPS points', () => {
            const sessions = [
                {
                    startTime: new Date('2024-01-01T10:00:00'),
                    endTime: new Date('2024-01-01T11:00:00'),
                    gpsPoints: [
                        { latitude: 40.4168, longitude: -3.7038, speed: 50 },
                        { latitude: 40.4169, longitude: -3.7039, speed: 55 },
                        { latitude: 40.4170, longitude: -3.7040, speed: 60 },
                    ],
                    stabilityEvents: [],
                },
            ];

            const result = computeMetrics(sessions);
            
            expect(result.totalDrivingTime).toBe(60); // 1 hour in minutes
            expect(result.maxSpeed).toBe(60);
            expect(result.avgSpeed).toBe(55);
            expect(result.safetyScore).toBe(100); // No events
            expect(result.stabilityScore).toBe(100); // No events
        });

        it('should penalize safety score for stability events', () => {
            const sessions = [
                {
                    startTime: new Date('2024-01-01T10:00:00'),
                    endTime: new Date('2024-01-01T11:00:00'),
                    gpsPoints: [
                        { latitude: 40.4168, longitude: -3.7038, speed: 50 },
                        { latitude: 40.4170, longitude: -3.7040, speed: 60 },
                    ],
                    stabilityEvents: [{}, {}, {}], // 3 events
                },
            ];

            const result = computeMetrics(sessions);
            
            expect(result.safetyScore).toBeLessThan(100);
            expect(result.stabilityScore).toBeLessThan(100);
        });
    });

    describe('haversine', () => {
        let haversine: (lat1: number, lon1: number, lat2: number, lon2: number) => number;

        beforeEach(() => {
            haversine = (engine as any).haversine.bind(engine);
        });

        it('should calculate distance between two points', () => {
            // Madrid to Barcelona ~500km
            const distance = haversine(40.4168, -3.7038, 41.3874, 2.1686);
            
            expect(distance).toBeGreaterThan(400000); // > 400km
            expect(distance).toBeLessThan(600000); // < 600km
        });

        it('should return 0 for same point', () => {
            const distance = haversine(40.4168, -3.7038, 40.4168, -3.7038);
            expect(distance).toBe(0);
        });
    });

    describe('calculateSafetyScore', () => {
        let calculateSafetyScore: (events: number, distance: number) => number;

        beforeEach(() => {
            calculateSafetyScore = (engine as any).calculateSafetyScore.bind(engine);
        });

        it('should return 100 for no events', () => {
            expect(calculateSafetyScore(0, 100)).toBe(100);
        });

        it('should penalize for events per km', () => {
            const score = calculateSafetyScore(5, 10); // 0.5 events per km
            expect(score).toBeLessThan(100);
            expect(score).toBeGreaterThanOrEqual(0);
        });

        it('should not return negative scores', () => {
            const score = calculateSafetyScore(1000, 1); // Many events
            expect(score).toBeGreaterThanOrEqual(0);
        });
    });

    describe('calculateStabilityScore', () => {
        let calculateStabilityScore: (events: number, sessionCount: number) => number;

        beforeEach(() => {
            calculateStabilityScore = (engine as any).calculateStabilityScore.bind(engine);
        });

        it('should return 100 for no events', () => {
            expect(calculateStabilityScore(0, 10)).toBe(100);
        });

        it('should penalize for events per session', () => {
            const score = calculateStabilityScore(10, 2); // 5 events per session
            expect(score).toBeLessThan(100);
            expect(score).toBeGreaterThanOrEqual(0);
        });
    });
});