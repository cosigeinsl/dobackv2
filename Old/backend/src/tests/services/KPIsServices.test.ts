/**
 * Tests unitarios para servicios de KPIs
 *
 * @version 1.1 - Fixed mocks for KPIsCalculatorService constants and logAudit
 */

// Mock logger + debugLogger before any service import
jest.mock('../../utils/logger', () => ({
    createLogger: jest.fn(() => ({
        debug: jest.fn(),
        info: jest.fn(),
        warn: jest.fn(),
        error: jest.fn(),
    })),
    logger: { debug: jest.fn(), info: jest.fn(), warn: jest.fn(), error: jest.fn() },
}));

jest.mock('../../utils/debugLogger', () => ({
    debugLog: jest.fn(),
    debugLogEntry: jest.fn(),
    debugLogExit: jest.fn(),
    debugLogBefore: jest.fn(),
    debugLogAfter: jest.fn(),
    debugLogBranch: jest.fn(),
    debugLogError: jest.fn(),
}));

jest.mock('../../services/AuditService', () => ({
    logAudit: jest.fn(() => Promise.resolve()),
    AuditDecisionTypes: {},
}));

jest.mock('../../repositories/KPIsRepository');

// Only mock functions from KPIsCalculatorService, keep real constants
jest.mock('../../services/KPIsCalculatorService', () => {
    const actual = jest.requireActual('../../services/KPIsCalculatorService');
    return {
        ...actual,
        calculateDailySummariesForKPIs: jest.fn(),
    };
});

jest.mock('../../services/VehicleStateTracker', () => ({
    VehicleStateTracker: {
        getState: jest.fn(),
    },
}));

jest.mock('../../services/kpis/KPIsPrecomputedService', () => ({
    kpisPrecomputedService: {
        tryGetPrecomputedSummary: jest.fn().mockResolvedValue(null),
    },
}));

import { kpiTimelineService } from '../../services/kpis/KPITimelineService';
import { kpiActivityService } from '../../services/kpis/KPIActivityService';
import { kpiStabilityService } from '../../services/kpis/KPIStabilityService';
import { kpiQualityService } from '../../services/kpis/KPIQualityService';
import { kpisSummaryService } from '../../services/kpis/KPIsSummaryService';
import { kpisRepository } from '../../repositories/KPIsRepository';
import { calculateDailySummariesForKPIs } from '../../services/KPIsCalculatorService';
import { logAudit } from '../../services/AuditService';

describe('KPIs Services', () => {
    beforeEach(() => {
        jest.clearAllMocks();
        // Restore mocks that resetMocks (jest config) wipes between tests
        (logAudit as jest.Mock).mockReturnValue(Promise.resolve());
    });

    describe('KPITimelineService', () => {
        it('debe calcular estados correctamente', async () => {
            const mockTimelineResult = {
                durations: { 0: 0, 1: 3600, 2: 7200, 3: 1800, 5: 900 },
                counts: { 0: 0, 1: 1, 2: 2, 3: 1, 5: 1 },
                totalSeconds: 13500,
                totalGapSeconds: 0,
                gapSecondsByVehicle: new Map(),
                perDayTotals: [],
            };

            jest.spyOn(kpiTimelineService, 'getOperationalTimelineAggregation').mockResolvedValue(mockTimelineResult);

            const result = await kpiTimelineService.getStates({
                organizationId: 'org-1',
                sessionIds: ['session-1'],
                dateFrom: new Date('2026-01-01'),
                dateToExclusive: new Date('2026-01-02'),
            });

            expect(result).toHaveProperty('states');
            expect(result).toHaveProperty('total_time_seconds');
            expect(result).toHaveProperty('time_outside_station');
            expect(result.states.length).toBeGreaterThan(0);
        });
    });

    describe('KPIActivityService', () => {
        it('debe calcular actividad con datos válidos', async () => {
            const mockDurations = { 0: 0, 1: 3600, 2: 7200, 3: 1800, 5: 900 };
            const mockCounts = { 0: 0, 1: 1, 2: 2, 3: 1, 5: 1 };

            (calculateDailySummariesForKPIs as jest.Mock).mockResolvedValue([
                { totalDistanceKm: 50, totalDurationSeconds: 7200 },
            ]);

            (kpisRepository.fetchSegmentsOutsidePark as jest.Mock).mockResolvedValue([
                {
                    sessionId: 'session-1',
                    startTime: new Date('2026-01-01T10:00:00Z'),
                    endTime: new Date('2026-01-01T11:00:00Z'),
                },
            ]);

            (kpisRepository.fetchRotativoMeasurements as jest.Mock).mockResolvedValue([
                {
                    sessionId: 'session-1',
                    state: '1',
                    timestamp: new Date('2026-01-01T10:00:00Z'),
                },
            ]);

            (kpisRepository.fetchOperationalSegmentsForTransitions as jest.Mock).mockResolvedValue([
                { clave: 1, startTime: new Date('2026-01-01T09:00:00Z') },
                { clave: 2, startTime: new Date('2026-01-01T10:00:00Z') },
            ]);

            const result = await kpiActivityService.computeActivity({
                organizationId: 'org-1',
                sessionIds: ['session-1'],
                durations: mockDurations,
                counts: mockCounts,
                movementSeconds: 7200,
                timeOutside: 9900,
            });

            expect(result).toHaveProperty('km_total');
            expect(result).toHaveProperty('driving_hours');
            expect(result).toHaveProperty('rotativo_on_seconds');
            expect(result).toHaveProperty('emergency_departures');
            expect(result.emergency_departures).toBe(1); // Transicion de 1 a 2
        });
    });

    describe('KPIStabilityService', () => {
        it('debe calcular estabilidad correctamente', async () => {
            const mockEvents = [
                {
                    session_id: 'session-1',
                    bucket: new Date('2026-01-01T10:00:00Z'),
                    type: 'hard_braking',
                    severity: 'GRAVE',
                    raw_si: 0.15,
                    vehicle_identifier: 'V-001',
                    vehicle_name: 'Vehiculo 1',
                    session_start: new Date('2026-01-01T09:00:00Z'),
                },
            ];

            (kpisRepository.fetchStabilityEventsForCounts as jest.Mock).mockResolvedValue(mockEvents);

            const result = await kpiStabilityService.computeStability({
                organizationId: 'org-1',
                sessionIds: ['session-1'],
                dateFrom: new Date('2026-01-01'),
                dateToExclusive: new Date('2026-01-02'),
            });

            expect(result).toHaveProperty('total_incidents');
            expect(result).toHaveProperty('critical');
            expect(result).toHaveProperty('moderate');
            expect(result).toHaveProperty('light');
            expect(result.total_incidents).toBeGreaterThanOrEqual(0);
        });
    });

    describe('KPIQualityService', () => {
        it('debe calcular quality correctamente', async () => {
            (kpisRepository.aggregateSI as jest.Mock).mockResolvedValue({
                _avg: { si: 0.85 },
                _count: { si: 1000 },
            });

            const result = await kpiQualityService.computeQuality({
                sessionIds: ['session-1'],
            });

            expect(result).toHaveProperty('indice_promedio');
            expect(result).toHaveProperty('calificacion');
            expect(result).toHaveProperty('estrellas');
            expect(result).toHaveProperty('total_muestras');
            expect(result.calificacion).toBe('BUENA');
        });
    });

    describe('KPIsSummaryService', () => {
        it('debe generar resumen completo', async () => {
            const mockTimelineResult = {
                durations: { 0: 0, 1: 3600, 2: 7200, 3: 1800, 5: 900 },
                counts: { 0: 0, 1: 1, 2: 2, 3: 1, 5: 1 },
                totalSeconds: 13500,
                totalGapSeconds: 0,
                gapSecondsByVehicle: new Map(),
                perDayTotals: [],
            };

            jest.spyOn(kpiTimelineService, 'getOperationalTimelineAggregation').mockResolvedValue(mockTimelineResult);
            jest.spyOn(kpiActivityService, 'computeActivity').mockResolvedValue({
                km_total: 50,
                driving_hours: 2.75,
                driving_hours_formatted: '0d:02h:45m',
                rotativo_on_seconds: 9000,
                rotativo_on_percentage: 90.9,
                rotativo_on_formatted: '0d:02h:30m',
                emergency_departures: 2,
                average_speed: 18.2,
            });
            jest.spyOn(kpiStabilityService, 'computeStability').mockResolvedValue({
                total_incidents: 5,
                critical: 1,
                moderate: 2,
                light: 2,
                por_tipo: {},
                eventos_detallados: { critical: [], moderate: [], light: [] },
            });
            jest.spyOn(kpiQualityService, 'computeQuality').mockResolvedValue({
                indice_promedio: 0.85,
                calificacion: 'BUENA',
                estrellas: '****',
                total_muestras: 1000,
            });

            const result = await kpisSummaryService.getSummary({
                organizationId: 'org-1',
                sessionIds: ['session-1'],
                dateFrom: new Date('2026-01-01'),
                dateToExclusive: new Date('2026-01-02'),
            });

            expect(result).toHaveProperty('states');
            expect(result).toHaveProperty('activity');
            expect(result).toHaveProperty('stability');
            expect(result).toHaveProperty('quality');
            expect(result).toHaveProperty('metadata');
            expect(result.states.states.length).toBe(5); // Claves 0, 1, 2, 3, 5
        });

        it('debe retornar resumen vacio si no hay sesiones', async () => {
            const result = await kpisSummaryService.getSummary({
                organizationId: 'org-1',
                sessionIds: [],
            });

            expect(result.states.total_time_seconds).toBe(0);
            expect(result.activity.km_total).toBe(0);
            expect(result.stability.total_incidents).toBe(0);
        });
    });
});
