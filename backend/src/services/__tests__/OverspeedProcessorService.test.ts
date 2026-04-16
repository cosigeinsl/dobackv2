import { PrismaClient } from '@prisma/client';
import { OverspeedProcessorService } from '../OverspeedProcessorService';

// ------------------------------------------------------------
// MOCKS — siguen el patrón establecido por AuthService.test.ts
// y el resto de tests bajo backend/src/services/__tests__/.
// ------------------------------------------------------------

jest.mock('../../lib/prisma', () => ({
    prisma: {
        gpsMeasurement: {
            findMany: jest.fn()
        },
        stability_events: {
            create: jest.fn(),
            deleteMany: jest.fn()
        },
        session: {
            findMany: jest.fn()
        },
        $queryRaw: jest.fn()
    }
}));

jest.mock('../SpeedLimitCorrectionService', () => ({
    speedLimitCorrectionService: {
        getCorrectedSpeedLimit: jest.fn(),
        correctSpeedLimit: jest.fn()
    }
}));

jest.mock('../../utils/logger', () => ({
    logger: {
        info: jest.fn(),
        warn: jest.fn(),
        error: jest.fn(),
        debug: jest.fn()
    }
}));

import { prisma } from '../../lib/prisma';
import { speedLimitCorrectionService } from '../SpeedLimitCorrectionService';

// Helpers tipados para acceso a mocks con ergonomía
const mockGpsFindMany = prisma.gpsMeasurement.findMany as jest.Mock;
const mockEventCreate = prisma.stability_events.create as jest.Mock;
const mockEventDeleteMany = prisma.stability_events.deleteMany as jest.Mock;
const mockSessionFindMany = prisma.session.findMany as jest.Mock;
const mockQueryRaw = prisma.$queryRaw as jest.Mock;
const mockGetCorrected = speedLimitCorrectionService.getCorrectedSpeedLimit as jest.Mock;
const mockCorrect = speedLimitCorrectionService.correctSpeedLimit as jest.Mock;

// Fixture builder: un punto GPS válido con valores por defecto razonables
const gpsPoint = (overrides: Partial<{
    timestamp: Date;
    latitude: number | null;
    longitude: number | null;
    speed: number | null;
}> = {}) => ({
    timestamp: new Date('2026-04-16T10:00:00Z'),
    latitude: 40.4168,
    longitude: -3.7038,
    speed: 50,
    ...overrides
});

describe('OverspeedProcessorService', () => {
    let service: OverspeedProcessorService;
    const sessionId = 'session-test-123';

    beforeEach(() => {
        jest.clearAllMocks();
        // Valores por defecto: el corrector devuelve null por defecto (sin override)
        // para que cada test explicite la configuración de límites.
        mockGetCorrected.mockResolvedValue(null);
        mockCorrect.mockImplementation((limit: number) => limit);
        mockQueryRaw.mockResolvedValue([]);

        // Instancia con los defaults del sistema (tolerancia 3 km/h, radio 50 m)
        service = new OverspeedProcessorService({} as PrismaClient);
    });

    // ================================================================
    // GRUPO 1 — Filtrado de puntos GPS de entrada
    // ================================================================
    describe('processSession — filtrado de puntos inválidos', () => {
        it('devuelve 0 y no inserta eventos si la sesión no tiene puntos GPS', async () => {
            mockGpsFindMany.mockResolvedValue([]);

            const result = await service.processSession(sessionId);

            expect(result).toBe(0);
            expect(mockEventCreate).not.toHaveBeenCalled();
        });

        it('ignora puntos GPS con latitud null', async () => {
            mockGpsFindMany.mockResolvedValue([
                gpsPoint({ latitude: null, speed: 120 })
            ]);
            mockGetCorrected.mockResolvedValue(50);

            const result = await service.processSession(sessionId);

            expect(result).toBe(0);
            expect(mockGetCorrected).not.toHaveBeenCalled();
            expect(mockEventCreate).not.toHaveBeenCalled();
        });

        it('ignora puntos GPS con longitud null', async () => {
            mockGpsFindMany.mockResolvedValue([
                gpsPoint({ longitude: null, speed: 120 })
            ]);

            const result = await service.processSession(sessionId);

            expect(result).toBe(0);
            expect(mockEventCreate).not.toHaveBeenCalled();
        });

        it('ignora puntos GPS con velocidad null', async () => {
            mockGpsFindMany.mockResolvedValue([
                gpsPoint({ speed: null })
            ]);

            const result = await service.processSession(sessionId);

            expect(result).toBe(0);
            expect(mockEventCreate).not.toHaveBeenCalled();
        });

        it('ignora puntos con velocidad por debajo del umbral mínimo (5 km/h)', async () => {
            mockGpsFindMany.mockResolvedValue([
                gpsPoint({ speed: 4 }),
                gpsPoint({ speed: 0 }),
                gpsPoint({ speed: 4.999 })
            ]);

            const result = await service.processSession(sessionId);

            expect(result).toBe(0);
            expect(mockGetCorrected).not.toHaveBeenCalled();
            expect(mockEventCreate).not.toHaveBeenCalled();
        });

        it('procesa puntos con velocidad igual o superior a 5 km/h', async () => {
            // Un punto a 5 km/h debería ser procesado (aunque no genere evento si no excede)
            mockGpsFindMany.mockResolvedValue([
                gpsPoint({ speed: 5 })
            ]);
            mockGetCorrected.mockResolvedValue(50);

            await service.processSession(sessionId);

            expect(mockGetCorrected).toHaveBeenCalledTimes(1);
        });
    });

    // ================================================================
    // GRUPO 2 — Lógica de tolerancia y detección de exceso
    // ================================================================
    describe('processSession — detección de exceso con tolerancia', () => {
        it('NO genera evento cuando la velocidad iguala el límite', async () => {
            mockGpsFindMany.mockResolvedValue([gpsPoint({ speed: 50 })]);
            mockGetCorrected.mockResolvedValue(50);

            const result = await service.processSession(sessionId);

            expect(result).toBe(0);
            expect(mockEventCreate).not.toHaveBeenCalled();
        });

        it('NO genera evento cuando el exceso está dentro de la tolerancia (3 km/h)', async () => {
            // Tolerancia por defecto: 3 km/h. Velocidad 52 sobre límite 50 → exceso de 2 km/h → NO dispara
            mockGpsFindMany.mockResolvedValue([gpsPoint({ speed: 52 })]);
            mockGetCorrected.mockResolvedValue(50);

            const result = await service.processSession(sessionId);

            expect(result).toBe(0);
            expect(mockEventCreate).not.toHaveBeenCalled();
        });

        it('NO genera evento cuando el exceso iguala exactamente la tolerancia', async () => {
            // Velocidad 53 sobre límite 50 → exceso de 3 km/h → exactamente en la frontera: NO dispara
            // (la condición en código es > no >=)
            mockGpsFindMany.mockResolvedValue([gpsPoint({ speed: 53 })]);
            mockGetCorrected.mockResolvedValue(50);

            const result = await service.processSession(sessionId);

            expect(result).toBe(0);
            expect(mockEventCreate).not.toHaveBeenCalled();
        });

        it('genera evento cuando el exceso supera la tolerancia', async () => {
            // Velocidad 54 sobre límite 50 → exceso de 4 km/h → SÍ dispara
            mockGpsFindMany.mockResolvedValue([gpsPoint({ speed: 54 })]);
            mockGetCorrected.mockResolvedValue(50);

            const result = await service.processSession(sessionId);

            expect(result).toBe(1);
            expect(mockEventCreate).toHaveBeenCalledTimes(1);
        });

        it('genera eventos múltiples para puntos con exceso sucesivos', async () => {
            mockGpsFindMany.mockResolvedValue([
                gpsPoint({ speed: 70 }),
                gpsPoint({ speed: 80 }),
                gpsPoint({ speed: 90 })
            ]);
            mockGetCorrected.mockResolvedValue(50);

            const result = await service.processSession(sessionId);

            expect(result).toBe(3);
            expect(mockEventCreate).toHaveBeenCalledTimes(3);
        });

        it('respeta una tolerancia personalizada pasada al constructor', async () => {
            // Constructor con tolerancia de 10 km/h
            const customService = new OverspeedProcessorService(
                {} as PrismaClient,
                10 /* toleranceKmh */
            );

            // Velocidad 60 sobre límite 50 → exceso de 10 km/h → con tolerancia 10 NO dispara
            mockGpsFindMany.mockResolvedValue([gpsPoint({ speed: 60 })]);
            mockGetCorrected.mockResolvedValue(50);

            const result = await customService.processSession(sessionId);
            expect(result).toBe(0);
            expect(mockEventCreate).not.toHaveBeenCalled();
        });
    });

    // ================================================================
    // GRUPO 3 — Interacción con el servicio de corrección de límites
    // ================================================================
    describe('processSession — resolución de límite de velocidad', () => {
        it('usa getCorrectedSpeedLimit como primera vía de búsqueda', async () => {
            mockGpsFindMany.mockResolvedValue([gpsPoint({ speed: 80 })]);
            mockGetCorrected.mockResolvedValue(50);

            await service.processSession(sessionId);

            expect(mockGetCorrected).toHaveBeenCalledWith(40.4168, -3.7038);
            // No debería haberse llamado al método raw porque el corregido ya devolvió valor
            expect(mockQueryRaw).not.toHaveBeenCalled();
        });

        it('recurre a la búsqueda raw + corrección cuando getCorrectedSpeedLimit devuelve null', async () => {
            mockGpsFindMany.mockResolvedValue([gpsPoint({ speed: 80 })]);
            mockGetCorrected.mockResolvedValue(null);
            mockQueryRaw.mockResolvedValue([{ speed_limit: 50 }]);
            mockCorrect.mockReturnValue(50);

            const result = await service.processSession(sessionId);

            expect(mockGetCorrected).toHaveBeenCalledTimes(1);
            expect(mockQueryRaw).toHaveBeenCalled();
            expect(mockCorrect).toHaveBeenCalledWith(50);
            expect(result).toBe(1);
        });

        it('omite el punto sin registrar evento cuando no se encuentra límite en ninguna fuente', async () => {
            mockGpsFindMany.mockResolvedValue([gpsPoint({ speed: 200 })]);
            mockGetCorrected.mockResolvedValue(null);
            mockQueryRaw.mockResolvedValue([]); // ningún radio encuentra nada

            const result = await service.processSession(sessionId);

            expect(result).toBe(0);
            expect(mockEventCreate).not.toHaveBeenCalled();
        });
    });

    // ================================================================
    // GRUPO 4 — Persistencia del evento generado
    // ================================================================
    describe('processSession — formato del evento persistido', () => {
        it('inserta evento con tipo "limite_superado_velocidad" y estructura esperada', async () => {
            const point = gpsPoint({ speed: 70.456 });
            mockGpsFindMany.mockResolvedValue([point]);
            mockGetCorrected.mockResolvedValue(50);

            await service.processSession(sessionId);

            expect(mockEventCreate).toHaveBeenCalledWith({
                data: expect.objectContaining({
                    session_id: sessionId,
                    timestamp: point.timestamp,
                    lat: point.latitude,
                    lon: point.longitude,
                    type: 'limite_superado_velocidad',
                    details: expect.objectContaining({
                        tipos: ['limite_superado_velocidad'],
                        valores: {
                            velocidad_vehiculo: 70.5, // redondeado a 1 decimal
                            limite_via: 50
                        },
                        level: 'warning',
                        // (70.456 - 50) / 50 * 100 = 40.912 → Math.round = 41
                        perc: 41
                    })
                })
            });
        });

        it('redondea la velocidad del vehículo a 1 decimal en el payload', async () => {
            mockGpsFindMany.mockResolvedValue([gpsPoint({ speed: 77.77 })]);
            mockGetCorrected.mockResolvedValue(50);

            await service.processSession(sessionId);

            const createArgs = mockEventCreate.mock.calls[0][0];
            expect(createArgs.data.details.valores.velocidad_vehiculo).toBe(77.8);
        });

        it('calcula el porcentaje de exceso redondeado a entero', async () => {
            // 60 sobre 50 → (60-50)/50 * 100 = 20 → perc: 20
            mockGpsFindMany.mockResolvedValue([gpsPoint({ speed: 60 })]);
            mockGetCorrected.mockResolvedValue(50);

            await service.processSession(sessionId);

            const createArgs = mockEventCreate.mock.calls[0][0];
            expect(createArgs.data.details.perc).toBe(20);
        });
    });

    // ================================================================
    // GRUPO 5 — Manejo de errores
    // ================================================================
    describe('processSession — manejo de errores', () => {
        it('propaga errores de consulta a la base de datos', async () => {
            mockGpsFindMany.mockRejectedValue(new Error('DB connection lost'));

            await expect(service.processSession(sessionId)).rejects.toThrow('DB connection lost');
        });

        it('continúa procesando el resto si un punto no logra resolver su límite (devuelve null)', async () => {
            // Punto 1: sin límite → se salta. Punto 2: con límite y exceso → se inserta
            mockGpsFindMany.mockResolvedValue([
                gpsPoint({ speed: 200 }),
                gpsPoint({ speed: 80 })
            ]);
            mockGetCorrected
                .mockResolvedValueOnce(null)
                .mockResolvedValueOnce(50);
            mockQueryRaw.mockResolvedValue([]);

            const result = await service.processSession(sessionId);

            expect(result).toBe(1);
        });
    });

    // ================================================================
    // GRUPO 6 — Métodos auxiliares
    // ================================================================
    describe('processVehicleSessions', () => {
        it('agrega eventos procesando todas las sesiones del vehículo', async () => {
            const vehicleId = 'vehicle-test-1';
            mockSessionFindMany.mockResolvedValue([
                { id: 'session-1' },
                { id: 'session-2' }
            ]);

            // Cada sesión devuelve 2 puntos en exceso
            mockGpsFindMany.mockResolvedValue([
                gpsPoint({ speed: 80 }),
                gpsPoint({ speed: 90 })
            ]);
            mockGetCorrected.mockResolvedValue(50);

            const result = await service.processVehicleSessions(vehicleId);

            expect(mockSessionFindMany).toHaveBeenCalledWith({
                where: { vehicleId },
                select: { id: true }
            });
            // 2 puntos × 2 sesiones = 4 eventos
            expect(result).toBe(4);
        });

        it('devuelve 0 cuando el vehículo no tiene sesiones asociadas', async () => {
            mockSessionFindMany.mockResolvedValue([]);

            const result = await service.processVehicleSessions('vehicle-orphan');

            expect(result).toBe(0);
            expect(mockGpsFindMany).not.toHaveBeenCalled();
        });
    });

    describe('clearSessionOverspeedEvents', () => {
        it('elimina solo eventos del tipo limite_superado_velocidad de la sesión indicada', async () => {
            mockEventDeleteMany.mockResolvedValue({ count: 7 });

            await service.clearSessionOverspeedEvents(sessionId);

            expect(mockEventDeleteMany).toHaveBeenCalledWith({
                where: {
                    session_id: sessionId,
                    type: 'limite_superado_velocidad'
                }
            });
        });

        it('propaga errores de la capa de persistencia', async () => {
            mockEventDeleteMany.mockRejectedValue(new Error('delete failed'));

            await expect(service.clearSessionOverspeedEvents(sessionId)).rejects.toThrow(
                'delete failed'
            );
        });
    });
});
