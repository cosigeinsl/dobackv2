/**
 * Test de Integración: Upload to Events Flow
 * 
 * Prueba el flujo completo desde subida de archivos hasta generación de eventos
 * con verificación de todos los campos nuevos.
 * 
 * @group integration
 */

import { PrismaClient } from '@prisma/client';
import * as fs from 'fs';
import * as path from 'path';
import request from 'supertest';
import { app, server, webSocketService } from '../../app';
import { createLogger } from '../../utils/logger';

const logger = createLogger('UploadToEventsTest');
const prisma = new PrismaClient();

// TODO: This test requires the full stack running (Redis, Express, file upload pipeline).
// It tests the upload-to-events flow end-to-end and needs proper test infrastructure
// with Redis mocking or a running Redis instance.
describe.skip('Upload to Events Flow', () => {
    let authToken: string;
    let organizationId: string;
    let userId: string;
    let testVehicleId: string;

    beforeAll(async () => {
        // Setup: Crear organización y usuario de prueba
        const organization = await prisma.organization.upsert({
            where: { apiKey: 'test-api-key-integration' },
            update: {},
            create: {
                name: 'Test Organization',
                apiKey: 'test-api-key-integration',
                updatedAt: new Date()
            }
        });
        organizationId = organization.id;

        const user = await prisma.user.upsert({
            where: { email: 'test-integration@doback.com' },
            update: {},
            create: {
                email: 'test-integration@doback.com',
                name: 'Integration Test User',
                password: 'test-password-hash',
                role: 'ADMIN',
                organizationId,
                status: 'ACTIVE',
                updatedAt: new Date()
            }
        });
        userId = user.id;

        // Crear vehículo de prueba
        const vehicle = await prisma.vehicle.upsert({
            where: { identifier: 'DOBACK999' },
            update: {},
            create: {
                identifier: 'DOBACK999',
                name: 'Test Vehicle',
                model: 'Test Model',
                licensePlate: 'TEST-999',
                type: 'FIRE_TRUCK',
                organizationId,
                userId,
                updatedAt: new Date()
            }
        });
        testVehicleId = vehicle.id;

        // Autenticarse para obtener token
        const loginResponse = await request(app)
            .post('/api/auth/login')
            .send({
                email: 'test-integration@doback.com',
                password: 'test-password'
            });

        if (loginResponse.body.token) {
            authToken = loginResponse.body.token;
        } else {
            // Si el login falla, usar token mock (ajustar según implementación)
            authToken = 'mock-token-for-testing';
        }
    });

    afterAll(async () => {
        try {
            if (testVehicleId) {
                await prisma.stability_events.deleteMany({
                    where: { Session: { vehicleId: testVehicleId } }
                });
                await prisma.stabilityMeasurement.deleteMany({
                    where: { Session: { vehicleId: testVehicleId } }
                });
                await prisma.gpsMeasurement.deleteMany({
                    where: { Session: { vehicleId: testVehicleId } }
                });
                await prisma.rotativoMeasurement.deleteMany({
                    where: { Session: { vehicleId: testVehicleId } }
                });
                await prisma.session.deleteMany({
                    where: { vehicleId: testVehicleId }
                });
                await prisma.vehicle.delete({
                    where: { id: testVehicleId }
                });
            }
            if (userId) {
                await prisma.user.delete({ where: { id: userId } });
            }
            if (organizationId) {
                await prisma.organization.delete({ where: { id: organizationId } });
            }
        } finally {
            webSocketService.close();
            server.close();
            await prisma.$disconnect();
        }
    });

    it('should process files and generate events with new fields', async () => {
        // PASO 1: Subir archivos
        const testDate = '20251201';
        const estabilidadBuffer = createMockEstabilidadFile();
        const gpsBuffer = createMockGPSFile();
        const rotativoBuffer = createMockRotativoFile();

        const uploadResponse = await request(app)
            .post('/api/upload-unified/unified')
            .set('Authorization', `Bearer ${authToken}`)
            .attach('files', estabilidadBuffer, `ESTABILIDAD_DOBACK999_${testDate}.txt`)
            .attach('files', gpsBuffer, `GPS_DOBACK999_${testDate}.txt`)
            .attach('files', rotativoBuffer, `ROTATIVO_DOBACK999_${testDate}.txt`);

        logger.info('Upload response:', uploadResponse.body);

        // Verificar que la subida fue exitosa
        expect(uploadResponse.status).toBe(200);
        expect(uploadResponse.body.success).toBe(true);
        expect(uploadResponse.body.data.sesionesCreadas).toBeGreaterThanOrEqual(1);

        const sessionIds = uploadResponse.body.data.sessionIds;
        expect(sessionIds).toBeDefined();
        expect(sessionIds.length).toBeGreaterThan(0);

        const sessionId = sessionIds[0];

        // PASO 2: Verificar que las mediciones fueron guardadas
        const stabilityCount = await prisma.stabilityMeasurement.count({
            where: { sessionId }
        });

        const gpsCount = await prisma.gpsMeasurement.count({
            where: { sessionId }
        });

        const rotativoCount = await prisma.rotativoMeasurement.count({
            where: { sessionId }
        });

        expect(stabilityCount).toBeGreaterThan(0);
        expect(gpsCount).toBeGreaterThan(0);
        expect(rotativoCount).toBeGreaterThan(0);

        logger.info('Measurements created:', {
            stability: stabilityCount,
            gps: gpsCount,
            rotativo: rotativoCount
        });

        // PASO 3: Esperar a que se generen eventos (post-procesamiento)
        await new Promise(resolve => setTimeout(resolve, 2000));

        // PASO 4: Verificar que los eventos fueron generados
        const events = await prisma.stability_events.findMany({
            where: { session_id: sessionId },
            orderBy: { timestamp: 'asc' }
        });

        expect(events.length).toBeGreaterThan(0);

        logger.info(`Events generated: ${events.length}`);

        // PASO 5: Verificar campos nuevos en eventos
        const eventWithTurn = events.find(e => e.turn_direction !== null);

        if (eventWithTurn) {
            // Verificar turn_direction
            expect(eventWithTurn.turn_direction).toBeDefined();
            expect(['derecha', 'izquierda', 'frontal', 'recto']).toContain(eventWithTurn.turn_direction);
            logger.info('✅ turn_direction verified:', eventWithTurn.turn_direction);

            // Verificar lateral_accel
            if (eventWithTurn.lateral_accel !== null) {
                expect(typeof eventWithTurn.lateral_accel).toBe('number');
                expect(eventWithTurn.lateral_accel).toBeGreaterThanOrEqual(-40);
                expect(eventWithTurn.lateral_accel).toBeLessThanOrEqual(40);
                logger.info('✅ lateral_accel verified:', eventWithTurn.lateral_accel);
            }

            // Verificar longitudinal_accel
            if (eventWithTurn.longitudinal_accel !== null) {
                expect(typeof eventWithTurn.longitudinal_accel).toBe('number');
                expect(eventWithTurn.longitudinal_accel).toBeGreaterThanOrEqual(-40);
                expect(eventWithTurn.longitudinal_accel).toBeLessThanOrEqual(40);
                logger.info('✅ longitudinal_accel verified:', eventWithTurn.longitudinal_accel);
            }

            // Verificar vertical_accel
            if (eventWithTurn.vertical_accel !== null) {
                expect(typeof eventWithTurn.vertical_accel).toBe('number');
                expect(eventWithTurn.vertical_accel).toBeGreaterThanOrEqual(-40);
                expect(eventWithTurn.vertical_accel).toBeLessThanOrEqual(40);
                logger.info('✅ vertical_accel verified:', eventWithTurn.vertical_accel);
            }

            // Verificar angular_velocity
            if (eventWithTurn.angular_velocity !== null) {
                expect(typeof eventWithTurn.angular_velocity).toBe('number');
                expect(eventWithTurn.angular_velocity).toBeGreaterThanOrEqual(0);
                logger.info('✅ angular_velocity verified:', eventWithTurn.angular_velocity);
            }
        }

        // Verificar que al menos un evento tiene todos los campos
        const completeEvent = events.find(e =>
            e.turn_direction !== null &&
            e.lateral_accel !== null &&
            e.longitudinal_accel !== null &&
            e.vertical_accel !== null &&
            e.angular_velocity !== null
        );

        expect(completeEvent).toBeDefined();
        logger.info('✅ Found event with all new fields:', {
            turn_direction: completeEvent?.turn_direction,
            lateral_accel: completeEvent?.lateral_accel,
            longitudinal_accel: completeEvent?.longitudinal_accel,
            vertical_accel: completeEvent?.vertical_accel,
            angular_velocity: completeEvent?.angular_velocity
        });

        // PASO 6: Verificar que los eventos son accesibles vía API
        const apiResponse = await request(app)
            .get(`/api/stability-events?sessionId=${sessionId}&includeGPS=true`)
            .set('Authorization', `Bearer ${authToken}`);

        expect(apiResponse.status).toBe(200);
        expect(apiResponse.body.success).toBe(true);
        expect(apiResponse.body.data).toBeDefined();
        expect(apiResponse.body.data.length).toBeGreaterThan(0);

        // Verificar que la API incluye turn_direction
        const apiEvent = apiResponse.body.data[0];
        expect(apiEvent.turn_direction).toBeDefined();

        logger.info('✅ Integration test passed successfully');
    }, 30000); // Timeout 30s para procesamiento
});

/**
 * Crea archivo mock de ESTABILIDAD con datos de prueba
 */
function createMockEstabilidadFile(): Buffer {
    const lines = [
        'ESTABILIDAD;01/12/2025 10:00:00;DOBACK999;Sesión:1;',
        'ax;ay;az;gx;gy;gz;roll;pitch;yaw;timeantwifi;usciclo1;usciclo2;usciclo3;usciclo4;usciclo5;si;accmag;microsds;k3',
        '10:00:00',
        '250;-50;980;5;10;2;2.5;-0.5;0.0;0;100;100;100;100;100;0.85;1002;500;0.1',
        '250;-50;980;5;10;2;2.5;-0.5;0.0;0;100;100;100;100;100;0.85;1002;500;0.1',
        '10:00:01',
        '300;-100;970;8;15;3;3.0;-1.0;0.1;0;100;100;100;100;100;0.75;1005;520;0.12',
        '300;-100;970;8;15;3;3.0;-1.0;0.1;0;100;100;100;100;100;0.75;1005;520;0.12',
        '10:00:02',
        '200;-30;985;3;8;1;1.8;-0.3;0.0;0;100;100;100;100;100;0.90;995;480;0.08',
        '200;-30;985;3;8;1;1.8;-0.3;0.0;0;100;100;100;100;100;0.90;995;480;0.08'
    ];

    return Buffer.from(lines.join('\n'), 'utf-8');
}

/**
 * Crea archivo mock de GPS con datos de prueba
 */
function createMockGPSFile(): Buffer {
    const lines = [
        'GPS;01/12/2025 10:00:00;DOBACK999;',
        'horaRaspberry;horaGPS;latitud;longitud;altitud;hdop;fix;satelites;velocidad',
        '01/12/2025 10:00:00;01/12/2025 09:00:00;40.4168;-3.7038;650.5;1.2;1;8;25.5',
        '01/12/2025 10:00:01;01/12/2025 09:00:01;40.4169;-3.7039;650.6;1.2;1;8;26.0',
        '01/12/2025 10:00:02;01/12/2025 09:00:02;40.4170;-3.7040;650.7;1.2;1;8;26.5'
    ];

    return Buffer.from(lines.join('\n'), 'utf-8');
}

/**
 * Crea archivo mock de ROTATIVO con datos de prueba
 */
function createMockRotativoFile(): Buffer {
    const lines = [
        'ROTATIVO;01/12/2025 10:00:00;DOBACK999;',
        'hora;estado',
        '01/12/2025 10:00:00;0',
        '01/12/2025 10:00:01;2',
        '01/12/2025 10:00:02;2'
    ];

    return Buffer.from(lines.join('\n'), 'utf-8');
}
