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

describe('EventDetectorWithGPS - Integración Fases -1 y 0', () => {
    let detector: EventDetectorWithGPS;
    const TEST_SESSION_ID = 'test-session-sivalidator';
    
    beforeEach(() => {
        detector = new EventDetectorWithGPS();
        jest.clearAllMocks();
    });
    
    afterEach(async () => {
        // Limpiar eventos de test
        await prisma.stability_events.deleteMany({
            where: { session_id: TEST_SESSION_ID }
        });
    });
    
    describe('Integración siValidator', () => {
        it('debe clasificar SI=0 como GRAVE', async () => {
            // Arrange: Muestra con SI=0
            const mockData = [{
                timestamp: new Date('2025-01-15T10:00:00Z'),
                si: 0,  // SI=0 → GRAVE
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
            
            // Act
            const result = await detector.detectarYGuardarEventos(TEST_SESSION_ID);
            
            // Assert
            expect(result.guardados).toBe(1);
            
            const evento = await prisma.stability_events.findFirst({
                where: { session_id: TEST_SESSION_ID }
            });
            
            expect(evento).not.toBeNull();
            expect(evento!.severity).toBe('GRAVE');
            expect(evento!.details).toHaveProperty('si_raw', 0);
            expect(evento!.details).toHaveProperty('si_clamped', 0);
        });
        
        it('debe clasificar SI negativo como GRAVE (clamped a 0)', async () => {
            // Arrange: Muestra con SI negativo
            const mockData = [{
                timestamp: new Date('2025-01-15T10:01:00Z'),
                si: -0.15,  // SI negativo → clamp(0) → GRAVE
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
            
            // Act
            const result = await detector.detectarYGuardarEventos(TEST_SESSION_ID);
            
            // Assert
            expect(result.guardados).toBe(1);
            
            const evento = await prisma.stability_events.findFirst({
                where: { session_id: TEST_SESSION_ID }
            });
            
            expect(evento).not.toBeNull();
            expect(evento!.severity).toBe('GRAVE');
            expect(evento!.details).toHaveProperty('si_raw', -0.15);
            expect(evento!.details).toHaveProperty('si_clamped', 0);
        });
        
        it('debe convertir porcentaje 85 a 0.85 (NORMAL, no guarda)', async () => {
            // Arrange: SI en porcentaje
            const mockData = [{
                timestamp: new Date('2025-01-15T10:02:00Z'),
                si: 85,  // Porcentaje → 0.85 → NORMAL (no guarda)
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
            
            // Act
            const result = await detector.detectarYGuardarEventos(TEST_SESSION_ID);
            
            // Assert: NO debe guardar evento (SI >= 0.50)
            expect(result.guardados).toBe(0);
            
            const evento = await prisma.stability_events.findFirst({
                where: { session_id: TEST_SESSION_ID }
            });
            
            expect(evento).toBeNull();
        });
        
        it('debe clasificar SI=0.18 como GRAVE', async () => {
            // Arrange
            const mockData = [{
                timestamp: new Date('2025-01-15T10:03:00Z'),
                si: 0.18,  // GRAVE
                ax: 6.0,
                ay: -3.5,  // Frenada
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
            
            // Act
            const result = await detector.detectarYGuardarEventos(TEST_SESSION_ID);
            
            // Assert
            expect(result.guardados).toBe(1);
            
            const evento = await prisma.stability_events.findFirst({
                where: { session_id: TEST_SESSION_ID }
            });
            
            expect(evento).not.toBeNull();
            expect(evento!.severity).toBe('GRAVE');
            expect(evento!.type).toContain('FRENADA');  // ay < -3.0
        });
    });
    
    describe('Idempotencia con upsert', () => {
        it('NO debe duplicar evento si se ejecuta dos veces', async () => {
            // Arrange
            const mockData = [{
                timestamp: new Date('2025-01-15T10:04:00Z'),
                si: 0.25,  // MODERADA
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
            
            // Act: Ejecutar dos veces
            await detector.detectarYGuardarEventos(TEST_SESSION_ID);
            await detector.detectarYGuardarEventos(TEST_SESSION_ID);
            
            // Assert: Solo 1 evento (upsert previene duplicados)
            const count = await prisma.stability_events.count({
                where: { session_id: TEST_SESSION_ID }
            });
            
            expect(count).toBe(1);
        });
    });
    
    describe('turnDirection', () => {
        it('debe detectar giro a DERECHA usando roll (roll > 5°)', async () => {
            // Arrange: roll disponible y significativo (>5°) tiene prioridad sobre ax
            const mockData = [{
                timestamp: new Date('2025-01-15T10:05:00Z'),
                si: 0.30,  // MODERADA
                ax: 0.3,   // Bajo (no debería usarse si roll está disponible)
                ay: 1.0,
                az: 9.81,
                gx: 15,
                gy: 25,
                gz: 5,
                roll: 8,   // > 5° → debe usar roll, no ax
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
            
            // Act
            await detector.detectarYGuardarEventos(TEST_SESSION_ID);
            
            // Assert
            const evento = await prisma.stability_events.findFirst({
                where: { session_id: TEST_SESSION_ID }
            });
            
            expect(evento).not.toBeNull();
            expect(evento!.turn_direction).toBe('derecha');  // Debe usar roll (8° > 5°)
            expect(evento!.lateral_accel).toBe(0.3);  // ax se guarda pero no se usa para dirección
        });
        
        it('debe usar ax como fallback si roll no está disponible', async () => {
            // Arrange: roll null, debe usar ax
            const mockData = [{
                timestamp: new Date('2025-01-15T10:05:30Z'),
                si: 0.30,  // MODERADA
                ax: 6.5,   // Derecha (>0.5) - debe usarse como fallback
                ay: 1.0,
                az: 9.81,
                gx: 15,
                gy: 25,
                gz: 5,
                roll: null,  // No disponible → debe usar ax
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
            
            // Act
            await detector.detectarYGuardarEventos(TEST_SESSION_ID);
            
            // Assert
            const evento = await prisma.stability_events.findFirst({
                where: { session_id: TEST_SESSION_ID }
            });
            
            expect(evento).not.toBeNull();
            expect(evento!.turn_direction).toBe('derecha');  // Debe usar ax como fallback
            expect(evento!.lateral_accel).toBe(6.5);
        });
        
        it('debe detectar giro a IZQUIERDA usando roll (roll < -5°)', async () => {
            // Arrange: roll disponible y significativo (<-5°) tiene prioridad
            const mockData = [{
                timestamp: new Date('2025-01-15T10:06:00Z'),
                si: 0.32,  // MODERADA
                ax: 0.2,   // Bajo (no debería usarse si roll está disponible)
                ay: 0.5,
                az: 9.81,
                gx: 12,
                gy: 22,
                gz: 4,
                roll: -9,  // < -5° → debe usar roll, no ax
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
            
            // Act
            await detector.detectarYGuardarEventos(TEST_SESSION_ID);
            
            // Assert
            const evento = await prisma.stability_events.findFirst({
                where: { session_id: TEST_SESSION_ID }
            });
            
            expect(evento).not.toBeNull();
            expect(evento!.turn_direction).toBe('izquierda');  // Debe usar roll (-9° < -5°)
            expect(evento!.lateral_accel).toBe(0.2);  // ax se guarda pero no se usa para dirección
        });
        
        it('debe detectar movimiento FRONTAL (|ay| > 2.0, |ax| < 0.5, |roll| < 5°)', async () => {
            // Arrange: roll pequeño (<5°), ax pequeño (<0.5), ay grande (>2.0)
            const mockData = [{
                timestamp: new Date('2025-01-15T10:07:00Z'),
                si: 0.40,  // LEVE
                ax: 0.3,   // No lateral significativo
                ay: -4.5,  // Frenada fuerte
                az: 9.81,
                gx: 8,
                gy: 12,
                gz: 3,
                roll: 1,   // < 5° → no se usa para dirección lateral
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
            
            // Act
            await detector.detectarYGuardarEventos(TEST_SESSION_ID);
            
            // Assert
            const evento = await prisma.stability_events.findFirst({
                where: { session_id: TEST_SESSION_ID }
            });
            
            expect(evento).not.toBeNull();
            expect(evento!.turn_direction).toBe('frontal');  // Debe detectar movimiento frontal
            expect(evento!.type).toContain('FRENADA');
        });
    });
    
    describe('Filtrado SI > 0.50', () => {
        it('NO debe guardar evento con SI = 0.60', async () => {
            // Arrange: Muestra con SI > 0.50
            const mockData = [{
                timestamp: new Date('2025-01-15T10:10:00Z'),
                si: 0.60,  // SI > 0.50 → NO debe guardarse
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
            
            // Act
            const result = await detector.detectarYGuardarEventos(TEST_SESSION_ID);
            
            // Assert
            expect(result.guardados).toBe(0);  // NO debe guardar eventos con SI > 0.50
            
            const evento = await prisma.stability_events.findFirst({
                where: { session_id: TEST_SESSION_ID }
            });
            
            expect(evento).toBeNull();  // No debe existir evento
        });
        
        it('SÍ debe guardar evento con SI = 0.45 como LEVE', async () => {
            // Arrange: Muestra con SI <= 0.50
            const mockData = [{
                timestamp: new Date('2025-01-15T10:11:00Z'),
                si: 0.45,  // SI <= 0.50 → SÍ debe guardarse como LEVE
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
            
            // Act
            const result = await detector.detectarYGuardarEventos(TEST_SESSION_ID);
            
            // Assert
            expect(result.guardados).toBe(1);
            
            const evento = await prisma.stability_events.findFirst({
                where: { session_id: TEST_SESSION_ID }
            });
            
            expect(evento).not.toBeNull();
            expect(evento!.severity).toBe('LEVE');  // 0.35 < SI <= 0.50 → LEVE
        });
        
        it('SÍ debe guardar evento con SI = 0.25 como MODERADA', async () => {
            // Arrange: Muestra con SI en rango MODERADA
            const mockData = [{
                timestamp: new Date('2025-01-15T10:12:00Z'),
                si: 0.25,  // 0.20 < SI <= 0.35 → MODERADA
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
            
            // Act
            const result = await detector.detectarYGuardarEventos(TEST_SESSION_ID);
            
            // Assert
            expect(result.guardados).toBe(1);
            
            const evento = await prisma.stability_events.findFirst({
                where: { session_id: TEST_SESSION_ID }
            });
            
            expect(evento).not.toBeNull();
            expect(evento!.severity).toBe('MODERADA');  // 0.20 < SI <= 0.35 → MODERADA
        });
        
        it('SÍ debe guardar evento con SI = 0.15 como GRAVE', async () => {
            // Arrange: Muestra con SI en rango GRAVE
            const mockData = [{
                timestamp: new Date('2025-01-15T10:13:00Z'),
                si: 0.15,  // SI <= 0.20 → GRAVE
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
            
            // Act
            const result = await detector.detectarYGuardarEventos(TEST_SESSION_ID);
            
            // Assert
            expect(result.guardados).toBe(1);
            
            const evento = await prisma.stability_events.findFirst({
                where: { session_id: TEST_SESSION_ID }
            });
            
            expect(evento).not.toBeNull();
            expect(evento!.severity).toBe('GRAVE');  // SI <= 0.20 → GRAVE
        });
    });
});
