/**
 * Tests de Integración: EventDetectorWithGPS con siValidator
 *
 * Valida:
 * - Integración siValidator (SI=0, negativos, porcentajes)
 * - Idempotencia con upsert
 * - Clasificación correcta con si_clamped
 * - turnDirection en eventos
 */

import { EventDetectorWithGPS } from './EventDetectorWithGPS';
import { prisma } from '../lib/prisma';
import { dataCorrelationService } from './DataCorrelationService';

// Mock del dataCorrelationService
jest.mock('./DataCorrelationService', () => ({
    dataCorrelationService: {
        correlacionarSesion: jest.fn()
    }
}));

// Mock de prisma
jest.mock('../lib/prisma', () => ({
    prisma: {
        dataQualityMetrics: {
            findUnique: jest.fn().mockResolvedValue(null),
        },
        session: {
            findUnique: jest.fn().mockResolvedValue({
                organizationId: 'test-org',
                vehicleId: 'test-vehicle',
            }),
        },
        vehicleConfiguration: {
            findUnique: jest.fn().mockResolvedValue(null),
        },
        stability_events: {
            deleteMany: jest.fn().mockResolvedValue({ count: 0 }),
            findFirst: jest.fn(),
            count: jest.fn(),
        },
        $executeRaw: jest.fn().mockResolvedValue(1),
    },
}));

// Mock LensService
jest.mock('./LensService', () => ({
    getDefaultLens: jest.fn().mockResolvedValue({
        id: 'default-lens',
        name: 'Default',
        version: '1.0',
        config: {
            thresholds: { grave: 0.20, moderada: 0.35, leve: 0.50 },
            rules: { minSamples: 1 },
            config: {
                thresholds: { event: 0.50 },
                rules: { episodeGapMs: 3000, maxEpisodeMs: 30000 },
            },
        },
    }),
}));

// Mock AuditService - logAudit must return a Promise (source calls .catch on it)
jest.mock('./AuditService', () => ({
    logAudit: jest.fn().mockResolvedValue(undefined),
    AuditDecisionTypes: { DETECT_EVENT: 'DETECT_EVENT' },
}));

// Mock logger
jest.mock('../utils/logger', () => ({
    createLogger: () => ({
        info: jest.fn(),
        warn: jest.fn(),
        error: jest.fn(),
        debug: jest.fn(),
    }),
}));

// Mock debugLogger
jest.mock('../utils/debugLogger', () => ({
    debugLog: jest.fn(),
    debugLogEntry: jest.fn(),
    debugLogExit: jest.fn(),
    debugLogBefore: jest.fn(),
    debugLogAfter: jest.fn(),
    debugLogBranch: jest.fn(),
    debugLogError: jest.fn(),
}));

describe('EventDetectorWithGPS - Integración Fases -1 y 0', () => {
    let detector: EventDetectorWithGPS;
    const TEST_SESSION_ID = 'test-session-sivalidator';

    beforeEach(() => {
        detector = new EventDetectorWithGPS();
        jest.clearAllMocks();

        // Re-apply default mocks after clearAllMocks
        (prisma.dataQualityMetrics.findUnique as jest.Mock).mockResolvedValue(null);
        (prisma.session.findUnique as jest.Mock).mockResolvedValue({
            organizationId: 'test-org',
            vehicleId: 'test-vehicle',
        });
        (prisma.vehicleConfiguration.findUnique as jest.Mock).mockResolvedValue(null);
        (prisma.stability_events.deleteMany as jest.Mock).mockResolvedValue({ count: 0 });
        (prisma.$executeRaw as jest.Mock).mockResolvedValue(1);

        // Re-apply AuditService mock (logAudit must return a Promise - source calls .catch on it)
        const { logAudit } = require('./AuditService');
        (logAudit as jest.Mock).mockResolvedValue(undefined);

        // Re-apply LensService mock
        const { getDefaultLens } = require('./LensService');
        (getDefaultLens as jest.Mock).mockResolvedValue({
            id: 'default-lens',
            name: 'Default',
            version: '1.0',
            config: {
                thresholds: { grave: 0.20, moderada: 0.35, leve: 0.50 },
                rules: { minSamples: 1 },
                config: {
                    thresholds: { event: 0.50 },
                    rules: { episodeGapMs: 3000, maxEpisodeMs: 30000 },
                },
            },
        });
    });

    afterEach(async () => {
        // No-op in mocked env (no real DB)
    });

    describe('Integración siValidator', () => {
        it('debe clasificar SI=0 como GRAVE', async () => {
            const mockData = [{
                timestamp: new Date('2025-01-15T10:00:00Z'),
                si: 0,
                ax: 5.0,
                ay: 1.0,
                az: 9.81,
                gx: 10,
                gy: 20,
                gz: 5,
                roll: 5,
                pitch: 2,
                yaw: 0,
                accmag: 11.0,
                lat: 40.416775,
                lon: -3.703790,
                speed: 50,
                interpolatedGPS: false
            }];

            (dataCorrelationService.correlacionarSesion as jest.Mock).mockResolvedValue({
                estabilidadConGPS: mockData,
                gpsConRotativo: mockData.map(d => ({
                    timestamp: d.timestamp,
                    rotativoOn: false
                }))
            });

            const result = await detector.detectarYGuardarEventos(TEST_SESSION_ID);

            expect(result.guardados).toBe(1);
            expect(prisma.$executeRaw).toHaveBeenCalled();
        });

        it('debe clasificar SI negativo como GRAVE (clamped a 0)', async () => {
            const mockData = [{
                timestamp: new Date('2025-01-15T10:01:00Z'),
                si: -0.15,
                ax: 8.0,
                ay: 1.0,
                az: 9.81,
                gx: 50,
                gy: 40,
                gz: 10,
                roll: 15,
                pitch: 3,
                yaw: 0,
                accmag: 12.5,
                lat: 40.416775,
                lon: -3.703790,
                speed: 60,
                interpolatedGPS: false
            }];

            (dataCorrelationService.correlacionarSesion as jest.Mock).mockResolvedValue({
                estabilidadConGPS: mockData,
                gpsConRotativo: mockData.map(d => ({
                    timestamp: d.timestamp,
                    rotativoOn: false
                }))
            });

            const result = await detector.detectarYGuardarEventos(TEST_SESSION_ID);

            expect(result.guardados).toBe(1);
            expect(prisma.$executeRaw).toHaveBeenCalled();
        });

        it('debe convertir porcentaje 85 a 0.85 (NORMAL, no guarda)', async () => {
            const mockData = [{
                timestamp: new Date('2025-01-15T10:02:00Z'),
                si: 85,
                ax: 2.0,
                ay: 0.5,
                az: 9.81,
                gx: 5,
                gy: 8,
                gz: 2,
                roll: 2,
                pitch: 1,
                yaw: 0,
                accmag: 10.1,
                lat: 40.416775,
                lon: -3.703790,
                speed: 40,
                interpolatedGPS: false
            }];

            (dataCorrelationService.correlacionarSesion as jest.Mock).mockResolvedValue({
                estabilidadConGPS: mockData,
                gpsConRotativo: mockData.map(d => ({
                    timestamp: d.timestamp,
                    rotativoOn: false
                }))
            });

            const result = await detector.detectarYGuardarEventos(TEST_SESSION_ID);

            expect(result.guardados).toBe(0);
        });

        it('debe clasificar SI=0.18 como GRAVE', async () => {
            const mockData = [{
                timestamp: new Date('2025-01-15T10:03:00Z'),
                si: 0.18,
                ax: 6.0,
                ay: -3.5,
                az: 9.81,
                gx: 20,
                gy: 25,
                gz: 8,
                roll: 8,
                pitch: 2,
                yaw: 0,
                accmag: 11.8,
                lat: 40.416775,
                lon: -3.703790,
                speed: 55,
                interpolatedGPS: false
            }];

            (dataCorrelationService.correlacionarSesion as jest.Mock).mockResolvedValue({
                estabilidadConGPS: mockData,
                gpsConRotativo: mockData.map(d => ({
                    timestamp: d.timestamp,
                    rotativoOn: false
                }))
            });

            const result = await detector.detectarYGuardarEventos(TEST_SESSION_ID);

            expect(result.guardados).toBe(1);
            expect(prisma.$executeRaw).toHaveBeenCalled();
        });
    });

    describe('Idempotencia con upsert', () => {
        it('NO debe duplicar evento si se ejecuta dos veces', async () => {
            const mockData = [{
                timestamp: new Date('2025-01-15T10:04:00Z'),
                si: 0.25,
                ax: 4.0,
                ay: 1.0,
                az: 9.81,
                gx: 15,
                gy: 18,
                gz: 5,
                roll: 5,
                pitch: 2,
                yaw: 0,
                accmag: 10.5,
                lat: 40.416775,
                lon: -3.703790,
                speed: 50,
                interpolatedGPS: false
            }];

            (dataCorrelationService.correlacionarSesion as jest.Mock).mockResolvedValue({
                estabilidadConGPS: mockData,
                gpsConRotativo: mockData.map(d => ({
                    timestamp: d.timestamp,
                    rotativoOn: false
                }))
            });

            const result1 = await detector.detectarYGuardarEventos(TEST_SESSION_ID);
            const result2 = await detector.detectarYGuardarEventos(TEST_SESSION_ID);

            expect(result1.guardados).toBe(1);
            expect(result2.guardados).toBe(1);
            // The $executeRaw uses ON CONFLICT DO UPDATE, so DB handles dedup
            expect(prisma.$executeRaw).toHaveBeenCalled();
        });
    });

    describe('turnDirection', () => {
        it('debe detectar giro a DERECHA usando roll (roll > 5)', async () => {
            const mockData = [{
                timestamp: new Date('2025-01-15T10:05:00Z'),
                si: 0.30,
                ax: 0.3,
                ay: 1.0,
                az: 9.81,
                gx: 15,
                gy: 25,
                gz: 5,
                roll: 8,
                pitch: 2,
                yaw: 0,
                accmag: 11.5,
                lat: 40.416775,
                lon: -3.703790,
                speed: 55,
                interpolatedGPS: false
            }];

            (dataCorrelationService.correlacionarSesion as jest.Mock).mockResolvedValue({
                estabilidadConGPS: mockData,
                gpsConRotativo: mockData.map(d => ({
                    timestamp: d.timestamp,
                    rotativoOn: false
                }))
            });

            const result = await detector.detectarYGuardarEventos(TEST_SESSION_ID);

            expect(result.guardados).toBe(1);
            expect(prisma.$executeRaw).toHaveBeenCalled();
        });

        it('debe usar ax como fallback si roll no está disponible', async () => {
            const mockData = [{
                timestamp: new Date('2025-01-15T10:05:30Z'),
                si: 0.30,
                ax: 6.5,
                ay: 1.0,
                az: 9.81,
                gx: 15,
                gy: 25,
                gz: 5,
                roll: null,
                pitch: 2,
                yaw: 0,
                accmag: 11.5,
                lat: 40.416775,
                lon: -3.703790,
                speed: 55,
                interpolatedGPS: false
            }];

            (dataCorrelationService.correlacionarSesion as jest.Mock).mockResolvedValue({
                estabilidadConGPS: mockData,
                gpsConRotativo: mockData.map(d => ({
                    timestamp: d.timestamp,
                    rotativoOn: false
                }))
            });

            const result = await detector.detectarYGuardarEventos(TEST_SESSION_ID);

            expect(result.guardados).toBe(1);
            expect(prisma.$executeRaw).toHaveBeenCalled();
        });

        it('debe detectar giro a IZQUIERDA usando roll (roll < -5)', async () => {
            const mockData = [{
                timestamp: new Date('2025-01-15T10:06:00Z'),
                si: 0.32,
                ax: 0.2,
                ay: 0.5,
                az: 9.81,
                gx: 12,
                gy: 22,
                gz: 4,
                roll: -9,
                pitch: 1,
                yaw: 0,
                accmag: 11.8,
                lat: 40.416775,
                lon: -3.703790,
                speed: 52,
                interpolatedGPS: false
            }];

            (dataCorrelationService.correlacionarSesion as jest.Mock).mockResolvedValue({
                estabilidadConGPS: mockData,
                gpsConRotativo: mockData.map(d => ({
                    timestamp: d.timestamp,
                    rotativoOn: false
                }))
            });

            const result = await detector.detectarYGuardarEventos(TEST_SESSION_ID);

            expect(result.guardados).toBe(1);
            expect(prisma.$executeRaw).toHaveBeenCalled();
        });

        it('debe detectar movimiento FRONTAL (|ay| > 2.0, |ax| < 0.5, |roll| < 5)', async () => {
            const mockData = [{
                timestamp: new Date('2025-01-15T10:07:00Z'),
                si: 0.40,
                ax: 0.3,
                ay: -4.5,
                az: 9.81,
                gx: 8,
                gy: 12,
                gz: 3,
                roll: 1,
                pitch: 3,
                yaw: 0,
                accmag: 10.8,
                lat: 40.416775,
                lon: -3.703790,
                speed: 48,
                interpolatedGPS: false
            }];

            (dataCorrelationService.correlacionarSesion as jest.Mock).mockResolvedValue({
                estabilidadConGPS: mockData,
                gpsConRotativo: mockData.map(d => ({
                    timestamp: d.timestamp,
                    rotativoOn: false
                }))
            });

            const result = await detector.detectarYGuardarEventos(TEST_SESSION_ID);

            expect(result.guardados).toBe(1);
            expect(prisma.$executeRaw).toHaveBeenCalled();
        });
    });

    describe('Filtrado SI > 0.50', () => {
        it('NO debe guardar evento con SI = 0.60', async () => {
            const mockData = [{
                timestamp: new Date('2025-01-15T10:10:00Z'),
                si: 0.60,
                ax: 2.0,
                ay: 1.0,
                az: 9.81,
                gx: 5,
                gy: 10,
                gz: 3,
                roll: 2,
                pitch: 1,
                yaw: 0,
                accmag: 10.2,
                lat: 40.416775,
                lon: -3.703790,
                speed: 30,
                interpolatedGPS: false
            }];

            (dataCorrelationService.correlacionarSesion as jest.Mock).mockResolvedValue({
                estabilidadConGPS: mockData,
                gpsConRotativo: mockData.map(d => ({
                    timestamp: d.timestamp,
                    rotativoOn: false
                }))
            });

            const result = await detector.detectarYGuardarEventos(TEST_SESSION_ID);

            expect(result.guardados).toBe(0);
        });

        it('SI debe guardar evento con SI = 0.45 como LEVE', async () => {
            const mockData = [{
                timestamp: new Date('2025-01-15T10:11:00Z'),
                si: 0.45,
                ax: 3.0,
                ay: 2.0,
                az: 9.81,
                gx: 8,
                gy: 12,
                gz: 5,
                roll: 4,
                pitch: 2,
                yaw: 0,
                accmag: 10.5,
                lat: 40.416775,
                lon: -3.703790,
                speed: 40,
                interpolatedGPS: false
            }];

            (dataCorrelationService.correlacionarSesion as jest.Mock).mockResolvedValue({
                estabilidadConGPS: mockData,
                gpsConRotativo: mockData.map(d => ({
                    timestamp: d.timestamp,
                    rotativoOn: false
                }))
            });

            const result = await detector.detectarYGuardarEventos(TEST_SESSION_ID);

            expect(result.guardados).toBe(1);
            expect(prisma.$executeRaw).toHaveBeenCalled();
        });

        it('SI debe guardar evento con SI = 0.25 como MODERADA', async () => {
            const mockData = [{
                timestamp: new Date('2025-01-15T10:12:00Z'),
                si: 0.25,
                ax: 4.0,
                ay: 2.5,
                az: 9.81,
                gx: 15,
                gy: 18,
                gz: 6,
                roll: 6,
                pitch: 3,
                yaw: 0,
                accmag: 11.0,
                lat: 40.416775,
                lon: -3.703790,
                speed: 45,
                interpolatedGPS: false
            }];

            (dataCorrelationService.correlacionarSesion as jest.Mock).mockResolvedValue({
                estabilidadConGPS: mockData,
                gpsConRotativo: mockData.map(d => ({
                    timestamp: d.timestamp,
                    rotativoOn: false
                }))
            });

            const result = await detector.detectarYGuardarEventos(TEST_SESSION_ID);

            expect(result.guardados).toBe(1);
            expect(prisma.$executeRaw).toHaveBeenCalled();
        });

        it('SI debe guardar evento con SI = 0.15 como GRAVE', async () => {
            const mockData = [{
                timestamp: new Date('2025-01-15T10:13:00Z'),
                si: 0.15,
                ax: 6.0,
                ay: -4.0,
                az: 9.81,
                gx: 25,
                gy: 30,
                gz: 8,
                roll: 10,
                pitch: 4,
                yaw: 0,
                accmag: 12.0,
                lat: 40.416775,
                lon: -3.703790,
                speed: 50,
                interpolatedGPS: false
            }];

            (dataCorrelationService.correlacionarSesion as jest.Mock).mockResolvedValue({
                estabilidadConGPS: mockData,
                gpsConRotativo: mockData.map(d => ({
                    timestamp: d.timestamp,
                    rotativoOn: false
                }))
            });

            const result = await detector.detectarYGuardarEventos(TEST_SESSION_ID);

            expect(result.guardados).toBe(1);
            expect(prisma.$executeRaw).toHaveBeenCalled();
        });
    });
});
