import { DataCorrelationService } from '../DataCorrelationService';

// ── Mocks ──────────────────────────────────────────────────────────────

jest.mock('../../lib/prisma', () => ({
    prisma: {
        gpsMeasurement: { findMany: jest.fn() },
        stabilityMeasurement: { findMany: jest.fn() },
        rotativoMeasurement: { findMany: jest.fn() },
        session: { findUnique: jest.fn() },
        evidence: { create: jest.fn() }
    }
}));

jest.mock('../../utils/logger', () => ({
    createLogger: jest.fn(() => ({
        info: jest.fn(),
        error: jest.fn(),
        warn: jest.fn(),
        debug: jest.fn()
    }))
}));

jest.mock('../AuditService', () => ({
    logAudit: jest.fn().mockResolvedValue('audit-id'),
    AuditDecisionTypes: {
        APPLY_OFFSET: 'APPLY_OFFSET'
    }
}));

jest.mock('../parsers/RobustRotativoParser', () => ({
    crearMapaRotativo: jest.fn().mockReturnValue(new Map<number, string>()),
    encontrarEstadoMasCercano: jest.fn().mockReturnValue(null)
}));

import { prisma } from '../../lib/prisma';
import { logAudit } from '../AuditService';
import { crearMapaRotativo, encontrarEstadoMasCercano } from '../parsers/RobustRotativoParser';

// ── Helpers ────────────────────────────────────────────────────────────

const ts = (offset: number): Date => new Date(Date.UTC(2026, 2, 29, 10, 0, 0) + offset * 1000);

function makeGPS(count: number, startOffset = 0) {
    return Array.from({ length: count }, (_, i) => ({
        id: `gps-${i}`,
        timestamp: ts(startOffset + i),
        latitude: 40.4168 + i * 0.0001,
        longitude: -3.7038 + i * 0.0001,
        speed: 30 + i,
        fix: '3D',
        satellites: 8
    }));
}

function makeStability(count: number, startOffset = 0) {
    return Array.from({ length: count }, (_, i) => ({
        id: `stab-${i}`,
        timestamp: ts(startOffset + i),
        ax: 0.1 * i,
        ay: 0.2 * i,
        az: 9.8,
        gx: 0.01,
        gy: 0.02,
        gz: 0.03,
        roll: 1.0,
        pitch: 2.0,
        yaw: 3.0,
        si: 0.5,
        sif: 0.3,
        accmag: 9.81
    }));
}

function makeRotativo(count: number, startOffset = 0) {
    return Array.from({ length: count }, (_, i) => ({
        id: `rot-${i}`,
        timestamp: ts(startOffset + i * 5),
        state: i % 2 === 0 ? '1' : '0'
    }));
}

// ── Tests ──────────────────────────────────────────────────────────────

describe('DataCorrelationService', () => {
    let service: DataCorrelationService;

    const mockGpsFindMany = prisma.gpsMeasurement.findMany as jest.Mock;
    const mockStabFindMany = prisma.stabilityMeasurement.findMany as jest.Mock;
    const mockRotFindMany = prisma.rotativoMeasurement.findMany as jest.Mock;
    const mockSessionFindUnique = prisma.session.findUnique as jest.Mock;
    const mockEvidenceCreate = prisma.evidence.create as jest.Mock;

    beforeEach(() => {
        service = new DataCorrelationService();
        jest.clearAllMocks();
        (logAudit as jest.Mock).mockResolvedValue('audit-id');

        // Default: session with start/end time
        mockSessionFindUnique.mockResolvedValue({
            startTime: ts(0),
            endTime: ts(100)
        });

        // Default rotativo mock behaviour
        (crearMapaRotativo as jest.Mock).mockReturnValue(new Map<number, string>());
        (encontrarEstadoMasCercano as jest.Mock).mockReturnValue(null);

        mockEvidenceCreate.mockResolvedValue({ id: 'evidence-1' });
    });

    // ── correlacionarSesion ────────────────────────────────────────────

    describe('correlacionarSesion', () => {
        it('should return empty results when session has no data', async () => {
            mockGpsFindMany.mockResolvedValue([]);
            mockStabFindMany.mockResolvedValue([]);
            mockRotFindMany.mockResolvedValue([]);

            const result = await service.correlacionarSesion('session-empty');

            expect(result.gpsConRotativo).toEqual([]);
            expect(result.estabilidadConGPS).toEqual([]);
            expect(result.estadisticas.puntosGPS).toBe(0);
            expect(result.estadisticas.muestrasEstabilidad).toBe(0);
            expect(result.estadisticas.cambiosRotativo).toBe(0);
        });

        it('should correlate GPS with rotativo data', async () => {
            const gps = makeGPS(5);
            const rotativo = makeRotativo(2);
            const rotMap = new Map<number, string>([[ts(0).getTime(), '1'], [ts(5).getTime(), '0']]);

            mockGpsFindMany.mockResolvedValue(gps);
            mockStabFindMany.mockResolvedValue([]);
            mockRotFindMany.mockResolvedValue(rotativo);
            (crearMapaRotativo as jest.Mock).mockReturnValue(rotMap);
            (encontrarEstadoMasCercano as jest.Mock).mockReturnValue('1');

            const result = await service.correlacionarSesion('session-gps-rot');

            expect(result.gpsConRotativo).toHaveLength(5);
            expect(result.gpsConRotativo[0].rotativoOn).toBe(true);
            expect(result.estadisticas.correlacionesGPSRotativo).toBe(5);
        });

        it('should correlate stability with GPS (happy path, valid coords in Spain)', async () => {
            const gps = makeGPS(20);
            const stability = makeStability(20);

            mockGpsFindMany.mockResolvedValue(gps);
            mockStabFindMany.mockResolvedValue(stability);
            mockRotFindMany.mockResolvedValue([]);

            const result = await service.correlacionarSesion('session-corr');

            // All stability points should match GPS (same timestamps, valid coords in Spain)
            expect(result.estabilidadConGPS.length).toBeGreaterThan(0);
            expect(result.estadisticas.correlacionesEstabilidadGPS).toBeGreaterThan(0);

            // Each correlated point should have valid lat/lon
            for (const punto of result.estabilidadConGPS) {
                expect(punto.lat).toBeGreaterThanOrEqual(35);
                expect(punto.lat).toBeLessThanOrEqual(45);
                expect(punto.lon).toBeGreaterThanOrEqual(-10);
                expect(punto.lon).toBeLessThanOrEqual(5);
            }
        });

        it('should filter out stability points with GPS coords at 0,0', async () => {
            const gps = [{
                id: 'gps-0',
                timestamp: ts(0),
                latitude: 0,
                longitude: 0,
                speed: 0,
                fix: '3D',
                satellites: 8
            }];
            const stability = makeStability(1);

            mockGpsFindMany.mockResolvedValue(gps);
            mockStabFindMany.mockResolvedValue(stability);
            mockRotFindMany.mockResolvedValue([]);

            const result = await service.correlacionarSesion('session-zero-gps');

            expect(result.estabilidadConGPS).toHaveLength(0);
            // Should be in estabilidadSinGPS instead
            expect(result.estabilidadSinGPS).toBeDefined();
            expect(result.estabilidadSinGPS!).toHaveLength(1);
        });

        it('should filter out stability points with GPS outside geo range', async () => {
            const gps = [{
                id: 'gps-0',
                timestamp: ts(0),
                latitude: 60.0, // Northern Europe, outside Spain range
                longitude: 20.0,
                speed: 30,
                fix: '3D',
                satellites: 8
            }];
            const stability = makeStability(1);

            mockGpsFindMany.mockResolvedValue(gps);
            mockStabFindMany.mockResolvedValue(stability);
            mockRotFindMany.mockResolvedValue([]);

            const result = await service.correlacionarSesion('session-out-range');

            expect(result.estabilidadConGPS).toHaveLength(0);
            expect(result.estabilidadSinGPS).toBeDefined();
            expect(result.estabilidadSinGPS!).toHaveLength(1);
        });

        it('should put stability without GPS match into estabilidadSinGPS', async () => {
            // GPS at t=0, stability at t=60 (outside 5s window)
            const gps = makeGPS(1, 0);
            const stability = makeStability(1, 60);

            mockGpsFindMany.mockResolvedValue(gps);
            mockStabFindMany.mockResolvedValue(stability);
            mockRotFindMany.mockResolvedValue([]);

            const result = await service.correlacionarSesion('session-no-match');

            expect(result.estabilidadConGPS).toHaveLength(0);
            expect(result.estabilidadSinGPS).toBeDefined();
            expect(result.estabilidadSinGPS!).toHaveLength(1);
            expect(result.estabilidadSinGPS![0].id).toBe('stab-0');
        });

        it('should not include estabilidadSinGPS when all stability points match GPS', async () => {
            const gps = makeGPS(5);
            const stability = makeStability(5);

            mockGpsFindMany.mockResolvedValue(gps);
            mockStabFindMany.mockResolvedValue(stability);
            mockRotFindMany.mockResolvedValue([]);

            const result = await service.correlacionarSesion('session-all-match');

            // estabilidadSinGPS should be undefined (empty array => undefined)
            expect(result.estabilidadSinGPS).toBeUndefined();
        });

        it('should calculate puntosGPSValidos with strict range and satellite filter', async () => {
            const gps = [
                // Valid: in strict range [-5,-1] and >=4 satellites
                { id: 'g1', timestamp: ts(0), latitude: 40.4, longitude: -3.7, speed: 30, fix: '3D', satellites: 8 },
                // Invalid: longitude outside strict range [-5,-1]
                { id: 'g2', timestamp: ts(1), latitude: 40.4, longitude: 3.0, speed: 30, fix: '3D', satellites: 8 },
                // Invalid: too few satellites
                { id: 'g3', timestamp: ts(2), latitude: 40.4, longitude: -3.7, speed: 30, fix: '3D', satellites: 2 }
            ];

            mockGpsFindMany.mockResolvedValue(gps);
            mockStabFindMany.mockResolvedValue([]);
            mockRotFindMany.mockResolvedValue([]);

            const result = await service.correlacionarSesion('session-gps-valid');

            expect(result.estadisticas.puntosGPSValidos).toBe(1);
        });

        it('should handle session without startTime/endTime by computing duration from data', async () => {
            mockSessionFindUnique.mockResolvedValue(null);

            const gps = makeGPS(10, 0);
            const stability = makeStability(10, 0);

            mockGpsFindMany.mockResolvedValue(gps);
            mockStabFindMany.mockResolvedValue(stability);
            mockRotFindMany.mockResolvedValue([]);

            // Should not throw
            const result = await service.correlacionarSesion('session-no-times');
            expect(result.estadisticas.puntosGPS).toBe(10);
        });

        it('should handle rotativoOn=false when encontrarEstadoMasCercano returns null', async () => {
            const gps = makeGPS(3);
            mockGpsFindMany.mockResolvedValue(gps);
            mockStabFindMany.mockResolvedValue([]);
            mockRotFindMany.mockResolvedValue(makeRotativo(1));
            (encontrarEstadoMasCercano as jest.Mock).mockReturnValue(null);

            const result = await service.correlacionarSesion('session-no-rot');

            for (const punto of result.gpsConRotativo) {
                expect(punto.rotativoOn).toBe(false);
            }
            expect(result.estadisticas.correlacionesGPSRotativo).toBe(0);
        });

        it('should correctly populate estadisticas fields', async () => {
            const gps = makeGPS(15);
            const stability = makeStability(15);
            const rotativo = makeRotativo(3);

            mockGpsFindMany.mockResolvedValue(gps);
            mockStabFindMany.mockResolvedValue(stability);
            mockRotFindMany.mockResolvedValue(rotativo);

            const result = await service.correlacionarSesion('session-stats');

            expect(result.estadisticas.puntosGPS).toBe(15);
            expect(result.estadisticas.muestrasEstabilidad).toBe(15);
            expect(result.estadisticas.muestrasEstabilidadSinFiltro).toBe(15);
            expect(result.estadisticas.cambiosRotativo).toBe(3);
        });

        it('should handle DB error from GPS query', async () => {
            mockGpsFindMany.mockRejectedValue(new Error('DB connection lost'));
            mockStabFindMany.mockResolvedValue([]);
            mockRotFindMany.mockResolvedValue([]);

            await expect(service.correlacionarSesion('session-db-error')).rejects.toThrow('DB connection lost');
        });

        it('should handle DB error from stability query', async () => {
            mockGpsFindMany.mockResolvedValue([]);
            mockStabFindMany.mockRejectedValue(new Error('Timeout'));
            mockRotFindMany.mockResolvedValue([]);

            await expect(service.correlacionarSesion('session-stab-error')).rejects.toThrow('Timeout');
        });
    });

    // ── correlacionarSesionesMultiples ──────────────────────────────────

    describe('correlacionarSesionesMultiples', () => {
        it('should correlate multiple sessions in parallel', async () => {
            // Setup: each call returns simple empty data
            mockGpsFindMany.mockResolvedValue([]);
            mockStabFindMany.mockResolvedValue([]);
            mockRotFindMany.mockResolvedValue([]);

            const result = await service.correlacionarSesionesMultiples(['s1', 's2', 's3']);

            expect(result.size).toBe(3);
            expect(result.has('s1')).toBe(true);
            expect(result.has('s2')).toBe(true);
            expect(result.has('s3')).toBe(true);
        });

        it('should handle empty session list', async () => {
            const result = await service.correlacionarSesionesMultiples([]);
            expect(result.size).toBe(0);
        });

        it('should skip failed sessions and continue with others', async () => {
            // First call succeeds, second fails, third succeeds
            let callCount = 0;
            mockGpsFindMany.mockImplementation(() => {
                callCount++;
                if (callCount === 2) return Promise.reject(new Error('Boom'));
                return Promise.resolve([]);
            });
            mockStabFindMany.mockResolvedValue([]);
            mockRotFindMany.mockResolvedValue([]);

            const result = await service.correlacionarSesionesMultiples(['s1', 's2', 's3']);

            // s2 should fail silently, s1 and s3 should succeed
            expect(result.size).toBe(2);
            expect(result.has('s2')).toBe(false);
        });

        it('should return results keyed by sessionId', async () => {
            mockGpsFindMany.mockResolvedValue(makeGPS(3));
            mockStabFindMany.mockResolvedValue(makeStability(3));
            mockRotFindMany.mockResolvedValue([]);

            const result = await service.correlacionarSesionesMultiples(['session-A']);

            expect(result.has('session-A')).toBe(true);
            const data = result.get('session-A')!;
            expect(data.gpsConRotativo).toHaveLength(3);
            expect(data.estadisticas.puntosGPS).toBe(3);
        });
    });

    // ── Exported singleton ─────────────────────────────────────────────

    describe('exported singleton', () => {
        it('should export dataCorrelationService instance', () => {
            // eslint-disable-next-line @typescript-eslint/no-require-imports
            const mod = require('../DataCorrelationService');
            expect(mod.dataCorrelationService).toBeInstanceOf(DataCorrelationService);
        });
    });
});
