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
                estabilidadConGPS: mockData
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
                estabilidadConGPS: mockData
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
                estabilidadConGPS: mockData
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
                estabilidadConGPS: mockData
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
                estabilidadConGPS: mockData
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
        it('debe detectar giro a DERECHA (ax > 0.5)', async () => {
            // Arrange
            const mockData = [{
                timestamp: new Date('2025-01-15T10:05:00Z'),
                si: 0.30,  // MODERADA
                ax: 6.5,   // Derecha (>0.5)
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
                estabilidadConGPS: mockData
            });
            
            // Act
            await detector.detectarYGuardarEventos(TEST_SESSION_ID);
            
            // Assert
            const evento = await prisma.stability_events.findFirst({
                where: { session_id: TEST_SESSION_ID }
            });
            
            expect(evento).not.toBeNull();
            expect(evento!.turn_direction).toBe('derecha');
            expect(evento!.lateral_accel).toBe(6.5);
        });
        
        it('debe detectar giro a IZQUIERDA (ax < -0.5)', async () => {
            // Arrange
            const mockData = [{
                timestamp: new Date('2025-01-15T10:06:00Z'),
                si: 0.32,  // MODERADA
                ax: -7.2,  // Izquierda (<-0.5)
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
                estabilidadConGPS: mockData
            });
            
            // Act
            await detector.detectarYGuardarEventos(TEST_SESSION_ID);
            
            // Assert
            const evento = await prisma.stability_events.findFirst({
                where: { session_id: TEST_SESSION_ID }
            });
            
            expect(evento).not.toBeNull();
            expect(evento!.turn_direction).toBe('izquierda');
            expect(evento!.lateral_accel).toBe(-7.2);
        });
        
        it('debe detectar movimiento FRONTAL (|ay| > 2.0, |ax| < 0.5)', async () => {
            // Arrange
            const mockData = [{
                timestamp: new Date('2025-01-15T10:07:00Z'),
                si: 0.40,  // LEVE
                ax: 0.3,   // No lateral
                ay: -4.5,  // Frenada fuerte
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
                estabilidadConGPS: mockData
            });
            
            // Act
            await detector.detectarYGuardarEventos(TEST_SESSION_ID);
            
            // Assert
            const evento = await prisma.stability_events.findFirst({
                where: { session_id: TEST_SESSION_ID }
            });
            
            expect(evento).not.toBeNull();
            expect(evento!.turn_direction).toBe('frontal');
            expect(evento!.type).toContain('FRENADA');
        });
    });
});
