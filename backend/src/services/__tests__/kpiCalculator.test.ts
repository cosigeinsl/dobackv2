/**
 * Unit Tests for kpiCalculator
 *
 * Tests all exported public methods: pure KPI calculation functions
 * that query Prisma and return computed results.
 */

// ============================================================================
// MOCKS — must be before imports
// ============================================================================

const mockPrisma = {
  rotativoMeasurement: { findMany: jest.fn() },
  gpsMeasurement: { findMany: jest.fn() },
  stabilityMeasurement: { aggregate: jest.fn() },
  session: { findMany: jest.fn(), count: jest.fn() },
  operationalStateSegment: { findMany: jest.fn() },
  stability_events: { findMany: jest.fn() },
};

jest.mock('../../lib/prisma', () => ({
  prisma: mockPrisma,
}));

jest.mock('../../utils/logger', () => ({
  createLogger: jest.fn(() => ({
    debug: jest.fn(),
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
  })),
}));

jest.mock('../keyCalculator', () => ({
  calcularTiemposPorClave: jest.fn().mockResolvedValue({
    clave0_segundos: 3600,
    clave0_formateado: '01:00:00',
    clave1_segundos: 1800,
    clave1_formateado: '00:30:00',
    clave2_segundos: 900,
    clave2_formateado: '00:15:00',
    clave3_segundos: 600,
    clave3_formateado: '00:10:00',
    clave5_segundos: 300,
    clave5_formateado: '00:05:00',
    total_segundos: 7200,
    total_formateado: '02:00:00',
  }),
}));

jest.mock('../KPICacheService', () => ({
  kpiCacheService: {
    get: jest.fn().mockResolvedValue(null),
    set: jest.fn().mockResolvedValue(undefined),
  },
}));

jest.mock('../speedAnalyzer', () => ({
  speedAnalyzer: {
    analizarVelocidades: jest.fn().mockResolvedValue({
      velocidad_maxima: 80,
      velocidad_promedio: 45,
      excesos_totales: 2,
      excesos_graves: 0,
      excesos_justificados: 1,
    }),
  },
}));

// ============================================================================
// IMPORTS
// ============================================================================

import {
  haversineDistanceLegacy,
  calcularTiempoRotativo,
  calcularKilometrosRecorridos,
  calcularIndiceEstabilidad,
  calcularVelocidades,
  calcularHorasConduccion,
  calcularDisponibilidad,
  calcularClavesOperacionalesReales,
  calcularKPIsCompletos,
} from '../kpiCalculator';

// ============================================================================
// HELPERS
// ============================================================================

function makeGpsPoint(overrides: Partial<{
  sessionId: string;
  latitude: number;
  longitude: number;
  timestamp: Date;
  speed: number;
  fix: string;
  satellites: number;
}> = {}) {
  return {
    id: 'gps-1',
    sessionId: overrides.sessionId ?? 'session-1',
    latitude: overrides.latitude ?? 40.4168,
    longitude: overrides.longitude ?? -3.7038,
    altitude: 0,
    speed: overrides.speed ?? 30,
    heading: 0,
    fix: overrides.fix ?? '1',
    satellites: overrides.satellites ?? 8,
    hdop: 1.0,
    timestamp: overrides.timestamp ?? new Date('2025-01-01T10:00:00Z'),
    createdAt: new Date(),
  };
}

// ============================================================================
// haversineDistanceLegacy (pure function — no mocks needed)
// ============================================================================

describe('haversineDistanceLegacy', () => {
  it('should return 0 for identical points', () => {
    expect(haversineDistanceLegacy(40.4168, -3.7038, 40.4168, -3.7038)).toBe(0);
  });

  it('should calculate distance between two known Madrid points', () => {
    // Puerta del Sol → Plaza de Cibeles (~600m)
    const distance = haversineDistanceLegacy(40.4168, -3.7038, 40.4194, -3.6930);
    expect(distance).toBeGreaterThan(500);
    expect(distance).toBeLessThan(1200);
  });

  it('should be symmetric', () => {
    const d1 = haversineDistanceLegacy(40.4168, -3.7038, 40.45, -3.68);
    const d2 = haversineDistanceLegacy(40.45, -3.68, 40.4168, -3.7038);
    expect(d1).toBeCloseTo(d2, 5);
  });

  test.each([
    [0, 0, 0, 1, 111195, 500],   // ~1 degree longitude at equator
    [0, 0, 1, 0, 111195, 500],   // ~1 degree latitude
  ])('haversine(%d,%d → %d,%d) ≈ %d ±%d m', (lat1, lon1, lat2, lon2, expected, tolerance) => {
    const result = haversineDistanceLegacy(lat1, lon1, lat2, lon2);
    expect(result).toBeGreaterThan(expected - tolerance);
    expect(result).toBeLessThan(expected + tolerance);
  });
});

// ============================================================================
// calcularTiempoRotativo
// ============================================================================

describe('calcularTiempoRotativo', () => {
  beforeEach(() => jest.clearAllMocks());

  it('should calculate time from ON samples (state 1 and 2)', async () => {
    mockPrisma.rotativoMeasurement.findMany.mockResolvedValue([
      { state: '1' },
      { state: '2' },
      { state: '1' },
      { state: '0' },
    ]);

    const result = await calcularTiempoRotativo(['s1']);

    expect(result.muestras_on).toBe(3);
    expect(result.muestras_off).toBe(1);
    // 3 samples * 15 seconds / 60 = 0.75 minutes
    expect(result.tiempo_minutos).toBe(0.75);
    expect(result.tiempo_horas).toBeCloseTo(0.0125, 4);
    expect(result.porcentaje_on).toBe(75);
    expect(result.tiempo_formateado).toBe('00:00:45');
  });

  it('should return zeros when no data', async () => {
    mockPrisma.rotativoMeasurement.findMany.mockResolvedValue([]);

    const result = await calcularTiempoRotativo(['s1']);

    expect(result.muestras_on).toBe(0);
    expect(result.muestras_off).toBe(0);
    expect(result.tiempo_minutos).toBe(0);
    expect(result.porcentaje_on).toBe(0);
    expect(result.tiempo_formateado).toBe('00:00:00');
  });

  it('should handle all ON samples (100%)', async () => {
    mockPrisma.rotativoMeasurement.findMany.mockResolvedValue([
      { state: '1' },
      { state: '2' },
    ]);

    const result = await calcularTiempoRotativo(['s1']);

    expect(result.porcentaje_on).toBe(100);
    expect(result.muestras_on).toBe(2);
    expect(result.muestras_off).toBe(0);
  });

  it('should handle all OFF samples (0%)', async () => {
    mockPrisma.rotativoMeasurement.findMany.mockResolvedValue([
      { state: '0' },
      { state: '0' },
    ]);

    const result = await calcularTiempoRotativo(['s1']);

    expect(result.porcentaje_on).toBe(0);
    expect(result.muestras_on).toBe(0);
    expect(result.tiempo_minutos).toBe(0);
  });

  it('should format time correctly for larger values', async () => {
    // 480 ON samples * 15s = 7200s = 2 hours
    const samples = Array.from({ length: 480 }, () => ({ state: '1' }));
    mockPrisma.rotativoMeasurement.findMany.mockResolvedValue(samples);

    const result = await calcularTiempoRotativo(['s1']);

    expect(result.tiempo_horas).toBe(2);
    expect(result.tiempo_formateado).toBe('02:00:00');
  });
});

// ============================================================================
// calcularKilometrosRecorridos
// ============================================================================

describe('calcularKilometrosRecorridos', () => {
  beforeEach(() => jest.clearAllMocks());

  it('should return SIN_GPS when no GPS data', async () => {
    mockPrisma.gpsMeasurement.findMany.mockResolvedValue([]);

    const result = await calcularKilometrosRecorridos(['s1']);

    expect(result.km_total).toBe(0);
    expect(result.gps_quality_alert).toBe('SIN_GPS');
    expect(result.puntos_gps_validos).toBe(0);
  });

  it('should filter out GPS points outside Madrid bounds', async () => {
    mockPrisma.gpsMeasurement.findMany.mockResolvedValue([
      makeGpsPoint({ latitude: 40.4168, longitude: -3.7038, timestamp: new Date('2025-01-01T10:00:00Z') }),
      // New York - outside Madrid
      makeGpsPoint({ latitude: 40.7128, longitude: -74.0060, timestamp: new Date('2025-01-01T10:00:05Z') }),
    ]);

    const result = await calcularKilometrosRecorridos(['s1']);

    // Only 1 valid point (Madrid), so no distance can be calculated between points
    expect(result.puntos_gps_validos).toBe(1);
    expect(result.puntos_gps_invalidos).toBe(1);
    expect(result.km_total).toBe(0);
  });

  it('should filter out (0,0) coordinates', async () => {
    mockPrisma.gpsMeasurement.findMany.mockResolvedValue([
      makeGpsPoint({ latitude: 0, longitude: 0 }),
    ]);

    const result = await calcularKilometrosRecorridos(['s1']);

    expect(result.puntos_gps_validos).toBe(0);
    expect(result.puntos_gps_invalidos).toBe(1);
  });

  it('should calculate distance between consecutive valid points', async () => {
    // Two close points in Madrid (~100m apart)
    mockPrisma.gpsMeasurement.findMany.mockResolvedValue([
      makeGpsPoint({
        sessionId: 's1',
        latitude: 40.4168,
        longitude: -3.7038,
        timestamp: new Date('2025-01-01T10:00:00Z'),
        speed: 30,
      }),
      makeGpsPoint({
        sessionId: 's1',
        latitude: 40.4170,
        longitude: -3.7035,
        timestamp: new Date('2025-01-01T10:00:05Z'),
        speed: 30,
      }),
    ]);

    const result = await calcularKilometrosRecorridos(['s1']);

    expect(result.km_total).toBeGreaterThan(0);
    expect(result.km_con_gps).toBeGreaterThan(0);
    expect(result.porcentaje_cobertura).toBe(100);
  });

  it('should not calculate distance between different sessions', async () => {
    mockPrisma.gpsMeasurement.findMany.mockResolvedValue([
      makeGpsPoint({
        sessionId: 's1',
        latitude: 40.4168,
        longitude: -3.7038,
        timestamp: new Date('2025-01-01T10:00:00Z'),
      }),
      makeGpsPoint({
        sessionId: 's2',
        latitude: 40.45,
        longitude: -3.68,
        timestamp: new Date('2025-01-01T10:00:05Z'),
      }),
    ]);

    const result = await calcularKilometrosRecorridos(['s1', 's2']);

    // Each session has only 1 point — no distance calculable
    expect(result.km_con_gps).toBe(0);
  });

  it('should set GPS_CRITICO alert when coverage < 30%', async () => {
    // 1 valid Madrid point + 9 invalid points = 10% coverage
    const points = [
      makeGpsPoint({ latitude: 40.4168, longitude: -3.7038 }),
      ...Array.from({ length: 9 }, () =>
        makeGpsPoint({ latitude: 0, longitude: 0 })
      ),
    ];
    mockPrisma.gpsMeasurement.findMany.mockResolvedValue(points);

    const result = await calcularKilometrosRecorridos(['s1']);

    expect(result.gps_quality_alert).toBe('GPS_CRITICO');
    expect(result.porcentaje_cobertura).toBe(10);
  });

  it('should set GPS_BAJO alert when coverage between 30-50%', async () => {
    // 4 valid + 6 invalid = 40% coverage
    const validPoints = Array.from({ length: 4 }, (_, i) =>
      makeGpsPoint({
        latitude: 40.4168,
        longitude: -3.7038,
        timestamp: new Date(`2025-01-01T10:00:0${i}Z`),
      })
    );
    const invalidPoints = Array.from({ length: 6 }, () =>
      makeGpsPoint({ latitude: 0, longitude: 0 })
    );
    mockPrisma.gpsMeasurement.findMany.mockResolvedValue([...validPoints, ...invalidPoints]);

    const result = await calcularKilometrosRecorridos(['s1']);

    expect(result.gps_quality_alert).toBe('GPS_BAJO');
  });

  it('should have no alert when coverage > 50%', async () => {
    const points = Array.from({ length: 6 }, (_, i) =>
      makeGpsPoint({
        latitude: 40.4168 + i * 0.0001,
        longitude: -3.7038,
        timestamp: new Date(`2025-01-01T10:00:0${i}Z`),
      })
    );
    mockPrisma.gpsMeasurement.findMany.mockResolvedValue(points);

    const result = await calcularKilometrosRecorridos(['s1']);

    expect(result.gps_quality_alert).toBeUndefined();
    expect(result.porcentaje_cobertura).toBe(100);
  });
});

// ============================================================================
// calcularIndiceEstabilidad
// ============================================================================

describe('calcularIndiceEstabilidad', () => {
  beforeEach(() => jest.clearAllMocks());

  test.each([
    [0.95, 'EXCELENTE', '⭐⭐⭐'],
    [0.90, 'EXCELENTE', '⭐⭐⭐'],
    [0.89, 'BUENA', '⭐⭐'],
    [0.88, 'BUENA', '⭐⭐'],
    [0.86, 'ACEPTABLE', '⭐'],
    [0.85, 'ACEPTABLE', '⭐'],
    [0.84, 'DEFICIENTE', '⚠️'],
    [0.50, 'DEFICIENTE', '⚠️'],
  ])('SI avg %f → %s %s', async (si, expectedCalif, expectedEstrellas) => {
    mockPrisma.stabilityMeasurement.aggregate.mockResolvedValue({
      _avg: { si },
      _count: { si: 100 },
    });

    const result = await calcularIndiceEstabilidad(['s1']);

    expect(result.calificacion).toBe(expectedCalif);
    expect(result.estrellas).toBe(expectedEstrellas);
    expect(result.total_muestras).toBe(100);
  });

  it('should return 0 and DEFICIENTE when no data', async () => {
    mockPrisma.stabilityMeasurement.aggregate.mockResolvedValue({
      _avg: { si: null },
      _count: { si: 0 },
    });

    const result = await calcularIndiceEstabilidad(['s1']);

    expect(result.indice_promedio).toBe(0);
    expect(result.calificacion).toBe('DEFICIENTE');
    expect(result.total_muestras).toBe(0);
  });

  it('should round indice_promedio to 3 decimal places', async () => {
    mockPrisma.stabilityMeasurement.aggregate.mockResolvedValue({
      _avg: { si: 0.91234567 },
      _count: { si: 50 },
    });

    const result = await calcularIndiceEstabilidad(['s1']);

    expect(result.indice_promedio).toBe(0.912);
  });
});

// ============================================================================
// calcularVelocidades
// ============================================================================

describe('calcularVelocidades', () => {
  beforeEach(() => jest.clearAllMocks());

  it('should calculate max and average speeds', async () => {
    mockPrisma.gpsMeasurement.findMany.mockResolvedValue([
      { speed: 40 },
      { speed: 60 },
      { speed: 80 },
    ]);

    const result = await calcularVelocidades(['s1']);

    expect(result.velocidad_maxima).toBe(80);
    expect(result.velocidad_promedio).toBe(60);
    expect(result.total_muestras).toBe(3);
  });

  it('should return zeros when no speed data', async () => {
    mockPrisma.gpsMeasurement.findMany.mockResolvedValue([]);

    const result = await calcularVelocidades(['s1']);

    expect(result.velocidad_maxima).toBe(0);
    expect(result.velocidad_promedio).toBe(0);
    expect(result.total_muestras).toBe(0);
  });

  it('should round to 1 decimal place', async () => {
    mockPrisma.gpsMeasurement.findMany.mockResolvedValue([
      { speed: 33.33 },
      { speed: 66.67 },
    ]);

    const result = await calcularVelocidades(['s1']);

    expect(result.velocidad_maxima).toBe(66.7);
    // (33.33 + 66.67) / 2 = 50
    expect(result.velocidad_promedio).toBe(50);
  });

  it('should handle single speed measurement', async () => {
    mockPrisma.gpsMeasurement.findMany.mockResolvedValue([{ speed: 55 }]);

    const result = await calcularVelocidades(['s1']);

    expect(result.velocidad_maxima).toBe(55);
    expect(result.velocidad_promedio).toBe(55);
    expect(result.total_muestras).toBe(1);
  });
});

// ============================================================================
// calcularHorasConduccion
// ============================================================================

describe('calcularHorasConduccion', () => {
  beforeEach(() => jest.clearAllMocks());

  it('should calculate driving hours from GPS samples with speed > 5', async () => {
    // 720 GPS samples * 5 seconds each = 3600s = 1 hour
    const gpsSamples = Array.from({ length: 720 }, () => ({
      id: 'gps-1',
      timestamp: new Date(),
    }));

    mockPrisma.session.findMany.mockResolvedValue([
      {
        id: 's1',
        startTime: new Date('2025-01-01T10:00:00Z'),
        endTime: new Date('2025-01-01T12:00:00Z'),
        GpsMeasurement: gpsSamples,
      },
    ]);

    const result = await calcularHorasConduccion(['s1']);

    expect(result.horas).toBe(1);
    expect(result.horas_formateado).toBe('01:00:00');
    expect(result.sesiones_con_movimiento).toBe(1);
  });

  it('should return zeros with no sessions', async () => {
    mockPrisma.session.findMany.mockResolvedValue([]);

    const result = await calcularHorasConduccion(['s1']);

    expect(result.horas).toBe(0);
    expect(result.sesiones_con_movimiento).toBe(0);
    expect(result.horas_formateado).toBe('00:00:00');
  });

  it('should skip sessions without start/end time', async () => {
    mockPrisma.session.findMany.mockResolvedValue([
      {
        id: 's1',
        startTime: null,
        endTime: null,
        GpsMeasurement: [{ id: 'gps-1', timestamp: new Date() }],
      },
    ]);

    const result = await calcularHorasConduccion(['s1']);

    expect(result.sesiones_con_movimiento).toBe(0);
    expect(result.horas).toBe(0);
  });

  it('should not count sessions with less than 1 minute of movement', async () => {
    // 10 samples * 5s = 50s < 1 minute threshold
    const gpsSamples = Array.from({ length: 10 }, () => ({
      id: 'gps-1',
      timestamp: new Date(),
    }));

    mockPrisma.session.findMany.mockResolvedValue([
      {
        id: 's1',
        startTime: new Date('2025-01-01T10:00:00Z'),
        endTime: new Date('2025-01-01T10:05:00Z'),
        GpsMeasurement: gpsSamples,
      },
    ]);

    const result = await calcularHorasConduccion(['s1']);

    // 10 * 5 / 3600 = 0.0139 hours < 0.0167 threshold
    expect(result.sesiones_con_movimiento).toBe(0);
    expect(result.horas).toBe(0);
  });

  it('should count multiple sessions correctly', async () => {
    // Session 1: 720 samples = 1 hour, Session 2: 1440 samples = 2 hours
    mockPrisma.session.findMany.mockResolvedValue([
      {
        id: 's1',
        startTime: new Date('2025-01-01T08:00:00Z'),
        endTime: new Date('2025-01-01T10:00:00Z'),
        GpsMeasurement: Array.from({ length: 720 }, () => ({ id: 'g1', timestamp: new Date() })),
      },
      {
        id: 's2',
        startTime: new Date('2025-01-01T12:00:00Z'),
        endTime: new Date('2025-01-01T15:00:00Z'),
        GpsMeasurement: Array.from({ length: 1440 }, () => ({ id: 'g2', timestamp: new Date() })),
      },
    ]);

    const result = await calcularHorasConduccion(['s1', 's2']);

    expect(result.horas).toBe(3);
    expect(result.sesiones_con_movimiento).toBe(2);
    expect(result.horas_formateado).toBe('03:00:00');
  });
});

// ============================================================================
// calcularDisponibilidad
// ============================================================================

describe('calcularDisponibilidad', () => {
  beforeEach(() => jest.clearAllMocks());

  it('should return 0 when no session IDs provided', async () => {
    const result = await calcularDisponibilidad([]);

    expect(result.porcentaje).toBe(0);
    expect(result.sesiones_validas).toBe(0);
    expect(result.sesiones_totales).toBe(0);
  });

  it('should calculate percentage of valid sessions', async () => {
    mockPrisma.session.count.mockResolvedValue(3);

    const result = await calcularDisponibilidad(['s1', 's2', 's3', 's4']);

    expect(result.porcentaje).toBe(75);
    expect(result.sesiones_validas).toBe(3);
    expect(result.sesiones_totales).toBe(4);
  });

  it('should return 100% when all sessions are valid', async () => {
    mockPrisma.session.count.mockResolvedValue(5);

    const result = await calcularDisponibilidad(['s1', 's2', 's3', 's4', 's5']);

    expect(result.porcentaje).toBe(100);
  });

  it('should return 0% when no sessions are valid', async () => {
    mockPrisma.session.count.mockResolvedValue(0);

    const result = await calcularDisponibilidad(['s1', 's2']);

    expect(result.porcentaje).toBe(0);
    expect(result.sesiones_validas).toBe(0);
  });

  it('should round percentage to 2 decimal places', async () => {
    mockPrisma.session.count.mockResolvedValue(1);

    const result = await calcularDisponibilidad(['s1', 's2', 's3']);

    // 1/3 * 100 = 33.333... → 33.33
    expect(result.porcentaje).toBe(33.33);
  });
});

// ============================================================================
// calcularClavesOperacionalesReales
// ============================================================================

describe('calcularClavesOperacionalesReales', () => {
  beforeEach(() => jest.clearAllMocks());

  it('should return empty when sessionIds is empty', async () => {
    const result = await calcularClavesOperacionalesReales([]);

    expect(result.total_claves).toBe(0);
    expect(result.por_tipo).toEqual({});
    expect(result.claves_recientes).toEqual([]);
  });

  it('should aggregate keys by type with durations', async () => {
    mockPrisma.operationalStateSegment.findMany.mockResolvedValue([
      { id: 'c1', sessionId: 's1', clave: 2, startTime: new Date(), endTime: new Date(), durationSeconds: 120 },
      { id: 'c2', sessionId: 's1', clave: 2, startTime: new Date(), endTime: new Date(), durationSeconds: 180 },
      { id: 'c3', sessionId: 's1', clave: 3, startTime: new Date(), endTime: new Date(), durationSeconds: 60 },
    ]);

    const result = await calcularClavesOperacionalesReales(['s1']);

    expect(result.total_claves).toBe(3);
    expect(result.por_tipo[2]).toEqual({
      cantidad: 2,
      duracion_total: 300,
      duracion_promedio: 150,
    });
    expect(result.por_tipo[3]).toEqual({
      cantidad: 1,
      duracion_total: 60,
      duracion_promedio: 60,
    });
  });

  it('should return max 10 recent keys', async () => {
    const claves = Array.from({ length: 15 }, (_, i) => ({
      id: `c${i}`,
      sessionId: 's1',
      clave: 2,
      startTime: new Date(`2025-01-01T10:${String(i).padStart(2, '0')}:00Z`),
      endTime: new Date(`2025-01-01T10:${String(i).padStart(2, '0')}:30Z`),
      durationSeconds: 30,
    }));
    mockPrisma.operationalStateSegment.findMany.mockResolvedValue(claves);

    const result = await calcularClavesOperacionalesReales(['s1']);

    expect(result.claves_recientes).toHaveLength(10);
    expect(result.total_claves).toBe(15);
  });

  it('should handle null durationSeconds gracefully', async () => {
    mockPrisma.operationalStateSegment.findMany.mockResolvedValue([
      { id: 'c1', sessionId: 's1', clave: 1, startTime: new Date(), endTime: new Date(), durationSeconds: null },
    ]);

    const result = await calcularClavesOperacionalesReales(['s1']);

    expect(result.por_tipo[1]).toEqual({
      cantidad: 1,
      duracion_total: 0,
      duracion_promedio: 0,
    });
  });

  it('should map fields correctly in claves_recientes', async () => {
    const start = new Date('2025-01-01T10:00:00Z');
    const end = new Date('2025-01-01T10:05:00Z');

    mockPrisma.operationalStateSegment.findMany.mockResolvedValue([
      { id: 'c1', sessionId: 's1', clave: 3, startTime: start, endTime: end, durationSeconds: 300 },
    ]);

    const result = await calcularClavesOperacionalesReales(['s1']);
    const recent = result.claves_recientes[0];

    expect(recent.id).toBe('c1');
    expect(recent.sessionId).toBe('s1');
    expect(recent.keyType).toBe(3);
    expect(recent.startTime).toEqual(start);
    expect(recent.endTime).toEqual(end);
    expect(recent.duration).toBe(300);
    expect(recent.startLat).toBeNull();
    expect(recent.startLon).toBeNull();
    expect(recent.endLat).toBeNull();
    expect(recent.endLon).toBeNull();
    expect(recent.rotativoState).toBeNull();
    expect(recent.geofenceId).toBeNull();
  });

  it('should catch errors and return empty result', async () => {
    mockPrisma.operationalStateSegment.findMany.mockRejectedValue(new Error('DB error'));

    const result = await calcularClavesOperacionalesReales(['s1']);

    expect(result.total_claves).toBe(0);
    expect(result.por_tipo).toEqual({});
    expect(result.claves_recientes).toEqual([]);
  });
});

// ============================================================================
// calcularKPIsCompletos
// ============================================================================

describe('calcularKPIsCompletos', () => {
  beforeEach(() => {
    jest.clearAllMocks();

    // Re-set keyCalculator mock after clearAllMocks
    const { calcularTiemposPorClave } = require('../keyCalculator');
    calcularTiemposPorClave.mockResolvedValue({
      clave0_segundos: 3600,
      clave0_formateado: '01:00:00',
      clave1_segundos: 1800,
      clave1_formateado: '00:30:00',
      clave2_segundos: 900,
      clave2_formateado: '00:15:00',
      clave3_segundos: 600,
      clave3_formateado: '00:10:00',
      clave5_segundos: 300,
      clave5_formateado: '00:05:00',
      total_segundos: 7200,
      total_formateado: '02:00:00',
    });

    // Re-set speedAnalyzer mock
    const { speedAnalyzer } = require('../speedAnalyzer');
    speedAnalyzer.analizarVelocidades.mockResolvedValue({
      velocidad_maxima: 80,
      velocidad_promedio: 45,
      excesos_totales: 2,
      excesos_graves: 0,
      excesos_justificados: 1,
    });

    // Re-set cache mock
    const { kpiCacheService } = require('../KPICacheService');
    kpiCacheService.get.mockResolvedValue(null);
    kpiCacheService.set.mockResolvedValue(undefined);

    // Default mock setup for the full KPI pipeline
    mockPrisma.session.findMany.mockResolvedValue([
      {
        id: 's1',
        startTime: new Date('2025-01-01T08:00:00Z'),
        endTime: new Date('2025-01-01T10:00:00Z'),
        vehicleId: 'v1',
        GpsMeasurement: Array.from({ length: 720 }, () => ({ id: 'g1', timestamp: new Date() })),
      },
    ]);

    mockPrisma.stability_events.findMany.mockResolvedValue([
      { type: 'FRENADA_BRUSCA', session_id: 's1' },
      { type: 'FRENADA_BRUSCA', session_id: 's1' },
      { type: 'ACELERACION_BRUSCA', session_id: 's1' },
    ]);

    mockPrisma.rotativoMeasurement.findMany.mockResolvedValue([
      { state: '1' },
      { state: '0' },
    ]);

    mockPrisma.gpsMeasurement.findMany.mockResolvedValue([]);

    mockPrisma.stabilityMeasurement.aggregate.mockResolvedValue({
      _avg: { si: 0.92 },
      _count: { si: 1000 },
    });

    mockPrisma.session.count.mockResolvedValue(1);

    mockPrisma.operationalStateSegment.findMany.mockResolvedValue([]);
  });

  it('should return empty structure when no sessions found', async () => {
    mockPrisma.session.findMany.mockResolvedValue([]);

    const result = await calcularKPIsCompletos({
      organizationId: 'org-1',
    });

    expect(result.states.total_time_seconds).toBe(0);
    expect(result.activity.km_total).toBe(0);
    expect(result.quality.calificacion).toBe('SIN DATOS');
  });

  it('should return cached result when available', async () => {
    const { kpiCacheService } = require('../KPICacheService');
    const cachedResult = { cached: true, states: {}, activity: {} };
    kpiCacheService.get.mockResolvedValue(cachedResult);

    const result = await calcularKPIsCompletos({ organizationId: 'org-1' });

    expect(result).toEqual(cachedResult);
    // Should not query sessions
    expect(mockPrisma.session.findMany).not.toHaveBeenCalled();
  });

  it('should aggregate events by type', async () => {
    const result = await calcularKPIsCompletos({ organizationId: 'org-1' });

    expect(result.stability.total_incidents).toBe(3);
    expect(result.stability.por_tipo).toEqual({
      FRENADA_BRUSCA: 2,
      ACELERACION_BRUSCA: 1,
    });
  });

  it('should include operational keys in result', async () => {
    mockPrisma.operationalStateSegment.findMany.mockResolvedValue([
      { id: 'c1', sessionId: 's1', clave: 2, startTime: new Date(), endTime: new Date(), durationSeconds: 100 },
    ]);

    const result = await calcularKPIsCompletos({ organizationId: 'org-1' });

    expect(result.operationalKeys).toBeDefined();
    expect(result.operationalKeys.total).toBe(1);
  });

  it('should include metadata with GPS coverage', async () => {
    const result = await calcularKPIsCompletos({ organizationId: 'org-1' });

    expect(result.metadata).toBeDefined();
    expect(result.metadata.sesiones_analizadas).toBe(1);
    expect(typeof result.metadata.cobertura_gps).toBe('number');
  });

  it('should save result to cache', async () => {
    const { kpiCacheService } = require('../KPICacheService');

    await calcularKPIsCompletos({ organizationId: 'org-1' });

    expect(kpiCacheService.set).toHaveBeenCalledTimes(1);
  });

  it('should propagate errors', async () => {
    mockPrisma.session.findMany.mockRejectedValue(new Error('Connection lost'));

    await expect(
      calcularKPIsCompletos({ organizationId: 'org-1' })
    ).rejects.toThrow('Connection lost');
  });

  it('should filter by vehicleIds when provided', async () => {
    mockPrisma.session.findMany.mockResolvedValue([]);

    await calcularKPIsCompletos({
      organizationId: 'org-1',
      vehicleIds: ['v1', 'v2'],
    });

    const callArgs = mockPrisma.session.findMany.mock.calls[0][0];
    expect(callArgs.where.vehicleId).toEqual({ in: ['v1', 'v2'] });
  });

  it('should filter by date range when provided', async () => {
    mockPrisma.session.findMany.mockResolvedValue([]);

    const from = new Date('2025-01-01');
    const to = new Date('2025-01-31');

    await calcularKPIsCompletos({
      organizationId: 'org-1',
      from,
      to,
    });

    const callArgs = mockPrisma.session.findMany.mock.calls[0][0];
    expect(callArgs.where.startTime.gte).toBe(from.toISOString());
    expect(callArgs.where.startTime.lte).toBe(to.toISOString());
  });
});
