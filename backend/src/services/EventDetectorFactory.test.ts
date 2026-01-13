/**
 * FASE -1: Tests Event Detector Factory e Idempotencia
 * 
 * Valida que:
 * - Factory devuelve detector canónico
 * - Constraint único previene duplicados
 * - Upsert con update:{} es inmutable
 * - Solo 1 detector activo en producción
 */

import { EventDetectorFactory } from './EventDetectorFactory';
import { prisma } from '../lib/prisma';

describe('Event Detector Factory', () => {
    describe('Detector Canónico', () => {
        it('debe devolver EventDetectorWithGPS por defecto', () => {
            const detector = EventDetectorFactory.createDetector();
            
            expect(detector).toBeDefined();
            expect(detector.constructor.name).toBe('EventDetectorWithGPS');
        });
        
        it('debe devolver EventDetectorWithGPS en modo production', () => {
            const detector = EventDetectorFactory.createDetector('production');
            
            expect(detector.constructor.name).toBe('EventDetectorWithGPS');
        });
        
        it('debe devolver nombre canónico correcto', () => {
            const name = EventDetectorFactory.getCanonicalName();
            
            expect(name).toBe('EventDetectorWithGPS');
        });
        
        it('debe verificar si detector es canónico', () => {
            expect(EventDetectorFactory.isCanonical('EventDetectorWithGPS')).toBe(true);
            expect(EventDetectorFactory.isCanonical('AdvancedEventDetector')).toBe(false);
            expect(EventDetectorFactory.isCanonical('EventDetector')).toBe(false);
        });
    });
    
    describe('Feature Flag Experimental', () => {
        beforeEach(() => {
            delete process.env.USE_ADVANCED_DETECTOR;
        });
        
        it('debe usar EventDetectorWithGPS si flag no está activo', () => {
            const detector = EventDetectorFactory.createDetector('experimental');
            
            expect(detector.constructor.name).toBe('EventDetectorWithGPS');
        });
        
        it('debe usar AdvancedEventDetector si flag activo', () => {
            process.env.USE_ADVANCED_DETECTOR = 'true';
            
            const detector = EventDetectorFactory.createDetector('experimental');
            
            expect(detector.constructor.name).toBe('AdvancedEventDetector');
        });
        
        afterEach(() => {
            delete process.env.USE_ADVANCED_DETECTOR;
        });
    });
});

/**
 * NOTA: Tests de idempotencia requieren BD real con constraint aplicado
 * Estos tests están marcados como SKIP hasta que se configure BD de test
 * 
 * Para ejecutar con BD real:
 * 1. Configurar DATABASE_URL en .env
 * 2. Aplicar constraint único
 * 3. Descomentar tests
 */
describe.skip('Event Generation Idempotency (Requiere BD Real)', () => {
    let testSessionId: string;
    
    beforeEach(async () => {
        // Crear sesión de prueba con todos los campos obligatorios
        const now = new Date();
        const session = await prisma.session.create({
            data: {
                vehicleId: 'test-vehicle',
                userId: 'test-user',
                organizationId: 'test-org',
                date: now,
                startTime: now,
                duration: 3600,
                distance: 10000,
                sequence: 1,
                sessionNumber: 1,
                type: 'STABILITY',
                source: 'TEST'
            }
        });
        testSessionId = session.id;
    });
    
    afterEach(async () => {
        // Limpiar
        await prisma.stability_events.deleteMany({
            where: { session_id: testSessionId }
        });
        await prisma.session.delete({
            where: { id: testSessionId }
        });
    });
    
    describe('Constraint Único', () => {
        it('NO debe crear eventos duplicados (constraint previene)', async () => {
            const evento = {
                session_id: testSessionId,
                timestamp: new Date('2025-01-01T10:00:00.000Z'),
                type: 'CURVA_PELIGROSA',
                severity: 'GRAVE',
                details: { si: 0.15, ax: 8.5 }
            };
            
            // Primera inserción: OK
            await prisma.stability_events.create({ data: evento });
            
            // Segunda inserción: DEBE FALLAR por constraint único
            await expect(
                prisma.stability_events.create({ data: evento })
            ).rejects.toThrow();
        });
        
        it('debe permitir mismo tipo en timestamp diferente', async () => {
            await prisma.stability_events.create({
                data: {
                    session_id: testSessionId,
                    timestamp: new Date('2025-01-01T10:00:00.000Z'),
                    type: 'CURVA_PELIGROSA',
                    severity: 'GRAVE',
                    details: {}
                }
            });
            
            // Mismo tipo, timestamp diferente: OK
            await expect(
                prisma.stability_events.create({
                    data: {
                        session_id: testSessionId,
                        timestamp: new Date('2025-01-01T10:00:01.000Z'),  // +1s
                        type: 'CURVA_PELIGROSA',
                        severity: 'GRAVE',
                        details: {}
                    }
                })
            ).resolves.not.toThrow();
        });
        
        it('debe permitir tipo diferente en mismo timestamp', async () => {
            await prisma.stability_events.create({
                data: {
                    session_id: testSessionId,
                    timestamp: new Date('2025-01-01T10:00:00.000Z'),
                    type: 'CURVA_PELIGROSA',
                    severity: 'GRAVE',
                    details: {}
                }
            });
            
            // Mismo timestamp, tipo diferente: OK
            await expect(
                prisma.stability_events.create({
                    data: {
                        session_id: testSessionId,
                        timestamp: new Date('2025-01-01T10:00:00.000Z'),
                        type: 'FRENADA_BRUSCA',  // Tipo diferente
                        severity: 'MODERADA',
                        details: {}
                    }
                })
            ).resolves.not.toThrow();
        });
    });
    
    describe('Upsert Inmutable (update: {})', () => {
        it('debe crear evento en primera ejecución', async () => {
            const evento = {
                session_id: testSessionId,
                timestamp: new Date('2025-01-01T10:00:00.000Z'),
                type: 'CURVA_PELIGROSA',
                severity: 'GRAVE' as const,
                details: { si: 0.15, version: 1 }
            };
            
            const result = await prisma.stability_events.upsert({
                where: {
                    unique_event_per_session: {
                        session_id: testSessionId,
                        timestamp: evento.timestamp,
                        type: evento.type
                    }
                },
                create: evento,
                update: {}  // Inmutable: no cambiar si existe
            });
            
            expect(result.severity).toBe('GRAVE');
            expect((result.details as any).version).toBe(1);
        });
        
        it('NO debe cambiar evento en segunda ejecución (inmutable)', async () => {
            const timestamp = new Date('2025-01-01T10:00:00.000Z');
            const type = 'CURVA_PELIGROSA';
            
            // Primera versión
            await prisma.stability_events.upsert({
                where: {
                    unique_event_per_session: {
                        session_id: testSessionId,
                        timestamp,
                        type
                    }
                },
                create: {
                    session_id: testSessionId,
                    timestamp,
                    type,
                    severity: 'GRAVE',
                    details: { si: 0.15, version: 1 }
                },
                update: {}
            });
            
            // Segunda ejecución con datos diferentes
            const result = await prisma.stability_events.upsert({
                where: {
                    unique_event_per_session: {
                        session_id: testSessionId,
                        timestamp,
                        type
                    }
                },
                create: {
                    session_id: testSessionId,
                    timestamp,
                    type,
                    severity: 'MODERADA',  // Diferente
                    details: { si: 0.25, version: 2 }  // Diferente
                },
                update: {}  // NO actualiza
            });
            
            // Debe mantener primera versión
            expect(result.severity).toBe('GRAVE');  // No cambió
            expect((result.details as any).version).toBe(1);  // No cambió
        });
    });
    
    describe('Verificación Sin Duplicados', () => {
        it('NO debe haber duplicados tras múltiples upserts', async () => {
            const timestamp = new Date('2025-01-01T10:00:00.000Z');
            const type = 'CURVA_PELIGROSA';
            
            // Ejecutar upsert 5 veces
            for (let i = 0; i < 5; i++) {
                await prisma.stability_events.upsert({
                    where: {
                        unique_event_per_session: {
                            session_id: testSessionId,
                            timestamp,
                            type
                        }
                    },
                    create: {
                        session_id: testSessionId,
                        timestamp,
                        type,
                        severity: 'GRAVE',
                        details: { iteration: i }
                    },
                    update: {}
                });
            }
            
            // Verificar que solo hay 1 evento
            const count = await prisma.stability_events.count({
                where: {
                    session_id: testSessionId,
                    timestamp,
                    type
                }
            });
            
            expect(count).toBe(1);
        });
        
        it('NO debe haber eventos con (session, timestamp, type) duplicados', async () => {
            // Crear varios eventos
            await Promise.all([
                prisma.stability_events.upsert({
                    where: {
                        unique_event_per_session: {
                            session_id: testSessionId,
                            timestamp: new Date('2025-01-01T10:00:00.000Z'),
                            type: 'CURVA_PELIGROSA'
                        }
                    },
                    create: {
                        session_id: testSessionId,
                        timestamp: new Date('2025-01-01T10:00:00.000Z'),
                        type: 'CURVA_PELIGROSA',
                        severity: 'GRAVE',
                        details: {}
                    },
                    update: {}
                }),
                prisma.stability_events.upsert({
                    where: {
                        unique_event_per_session: {
                            session_id: testSessionId,
                            timestamp: new Date('2025-01-01T10:00:01.000Z'),
                            type: 'FRENADA_BRUSCA'
                        }
                    },
                    create: {
                        session_id: testSessionId,
                        timestamp: new Date('2025-01-01T10:00:01.000Z'),
                        type: 'FRENADA_BRUSCA',
                        severity: 'MODERADA',
                        details: {}
                    },
                    update: {}
                })
            ]);
            
            // Verificar que no hay duplicados
            const duplicates = await prisma.$queryRaw<Array<{ count: number }>>`
                SELECT COUNT(*) as count
                FROM (
                    SELECT session_id, timestamp, type, COUNT(*) as cnt
                    FROM stability_events
                    WHERE session_id = ${testSessionId}
                    GROUP BY session_id, timestamp, type
                    HAVING COUNT(*) > 1
                ) duplicates
            `;
            
            expect(Number(duplicates[0]?.count || 0)).toBe(0);
        });
    });
});
