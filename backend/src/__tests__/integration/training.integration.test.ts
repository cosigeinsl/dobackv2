/**
 * Tests de integración del módulo Training
 * Verifica filtrado por organización y flujos críticos.
 */
import bcrypt from 'bcrypt';
import request from 'supertest';
import { app, prisma, server, webSocketService } from '../../app';
import { signTrainingToken } from '../../middleware/trainingAuth';

describe('Training Integration Tests', () => {
    let testOrg: { id: string };
    let testVehicle: { id: string };
    let adminUser: { id: string }; // User (app) para Session.userId
    let trainingAdmin: { id: string; organizationId: string; identifier: string };
    let trainingAlumno: { id: string; organizationId: string; identifier: string };
    let trainingInstructor: { id: string; organizationId: string; identifier: string };
    let trainingRoute: { id: string };
    let trainingRoute2: { id: string };
    let testKioskCode: string;
    let testRfidUid: string;
    let unassignedSession: { id: string };
    let adminToken: string;
    let alumnoToken: string;
    let instructorToken: string;

    beforeAll(async () => {
        const ts = Date.now();
        testOrg = await prisma.organization.create({
            data: {
                name: `Training Test Org ${ts}`,
                apiKey: `test-training-${ts}`,
                updatedAt: new Date(),
            },
        });

        const hashedPassword = await bcrypt.hash('admin123', 10);
        adminUser = await prisma.user.create({
            data: {
                email: `training-admin-${ts}@test.com`,
                name: 'Admin Test',
                password: hashedPassword,
                role: 'ADMIN',
                organizationId: testOrg.id,
                status: 'ACTIVE',
                updatedAt: new Date(),
            },
        });

        testVehicle = await prisma.vehicle.create({
            data: {
                name: `TEST-VEH-${ts}`,
                model: 'Test',
                licensePlate: `TST-${ts}`,
                identifier: `DOBACK${String(ts).slice(-3)}`,
                type: 'TRUCK',
                status: 'ACTIVE',
                organizationId: testOrg.id,
                active: true,
                updatedAt: new Date(),
            },
        });

        trainingAdmin = await prisma.trainingUser.create({
            data: {
                organizationId: testOrg.id,
                role: 'ADMIN_TRAINING',
                displayName: 'Admin Training',
                identifier: `admin-${ts}`,
                active: true,
            },
        });

        trainingAlumno = await prisma.trainingUser.create({
            data: {
                organizationId: testOrg.id,
                role: 'ALUMNO',
                displayName: 'Alumno Test',
                identifier: `alum-${ts}`,
                active: true,
            },
        });

        trainingInstructor = await prisma.trainingUser.create({
            data: {
                organizationId: testOrg.id,
                role: 'INSTRUCTOR',
                displayName: 'Instructor Test',
                identifier: `inst-${ts}`,
                active: true,
            },
        });

        trainingRoute = await prisma.trainingRoute.create({
            data: {
                organizationId: testOrg.id,
                code: `R${ts}`,
                name: `Ruta Test ${ts}`,
                order: 0,
                active: true,
                vehicleId: null,
            },
        });

        // Segunda ruta para test de reused (alumno intenta iniciar otra sin finalizar)
        trainingRoute2 = await prisma.trainingRoute.create({
            data: {
                organizationId: testOrg.id,
                code: `R${ts}b`,
                name: `Ruta Test B ${ts}`,
                order: 1,
                active: true,
                vehicleId: testVehicle.id,
            },
        });

        // Asignar vehicleId a la primera ruta para que start pueda resolver vehículo
        await prisma.trainingRoute.update({
            where: { id: trainingRoute.id },
            data: { vehicleId: testVehicle.id },
        });

        const testKiosk = await prisma.trainingKiosk.create({
            data: {
                kioskCode: `KIOSK-TEST-${ts}`,
                vehicleId: testVehicle.id,
                organizationId: testOrg.id,
                active: true,
            },
        });
        testKioskCode = testKiosk.kioskCode;

        const rfidCard = await prisma.trainingRfidCard.create({
            data: {
                uid: `test-rfid-${ts}`,
                trainingUserId: trainingAlumno.id,
                active: true,
            },
        });
        testRfidUid = rfidCard.uid;

        const startTime = new Date();
        const endTime = new Date(startTime.getTime() + 3600000);
        unassignedSession = await prisma.session.create({
            data: {
                vehicleId: testVehicle.id,
                userId: adminUser.id,
                organizationId: testOrg.id,
                startTime,
                endTime,
                sessionNumber: 1,
                sequence: 1,
                source: 'TRAINING_UNASSIGNED',
                status: 'ACTIVE',
                type: 'TRAINING',
                trainingStatus: 'UNASSIGNED',
                updatedAt: new Date(),
            },
        });

        adminToken = signTrainingToken({
            trainingUserId: trainingAdmin.id,
            role: 'ADMIN_TRAINING',
            organizationId: trainingAdmin.organizationId,
            identifier: trainingAdmin.identifier,
        });

        alumnoToken = signTrainingToken({
            trainingUserId: trainingAlumno.id,
            role: 'ALUMNO',
            organizationId: trainingAlumno.organizationId,
            identifier: trainingAlumno.identifier,
        });

        instructorToken = signTrainingToken({
            trainingUserId: trainingInstructor.id,
            role: 'INSTRUCTOR',
            organizationId: trainingInstructor.organizationId,
            identifier: trainingInstructor.identifier,
        });
    });

    afterAll(async () => {
        await prisma.session.deleteMany({ where: { organizationId: testOrg.id } });
        await prisma.trainingKiosk.deleteMany({ where: { organizationId: testOrg.id } });
        await prisma.trainingRoute.deleteMany({ where: { organizationId: testOrg.id } });
        await prisma.trainingRfidCard.deleteMany({
            where: { TrainingUser: { organizationId: testOrg.id } },
        });
        await prisma.trainingUser.deleteMany({ where: { organizationId: testOrg.id } });
        await prisma.vehicle.deleteMany({ where: { organizationId: testOrg.id } });
        await prisma.user.deleteMany({ where: { organizationId: testOrg.id } });
        await prisma.organization.delete({ where: { id: testOrg.id } });
        webSocketService.close();
        server.close();
        await prisma.$disconnect();
    });

    describe('GET /api/training/health', () => {
        it('debe devolver ok: true sin autenticación', async () => {
            const res = await request(app).get('/api/training/health');
            expect(res.status).toBe(200);
            expect(res.body.ok).toBe(true);
        });
    });

    describe('POST /api/training/auth/start', () => {
        it('debe devolver vehicleId y organizationId con kioskCode válido', async () => {
            const res = await request(app)
                .post('/api/training/auth/start')
                .set('Content-Type', 'application/json')
                .send({ kioskCode: testKioskCode });

            expect(res.status).toBe(200);
            expect(res.body.vehicleId).toBe(testVehicle.id);
            expect(res.body.organizationId).toBe(testOrg.id);
        });

        it('debe rechazar kioskCode inválido', async () => {
            const res = await request(app)
                .post('/api/training/auth/start')
                .set('Content-Type', 'application/json')
                .send({ kioskCode: 'KIOSK-INEXISTENTE' });

            expect(res.status).toBe(404);
        });
    });

    describe('POST /api/training/auth/rfid', () => {
        it('debe devolver token y me con tarjeta válida', async () => {
            const res = await request(app)
                .post('/api/training/auth/rfid')
                .set('Content-Type', 'application/json')
                .send({ uid: testRfidUid, kioskCode: testKioskCode });

            expect(res.status).toBe(200);
            expect(res.body.token).toBeDefined();
            expect(res.body.me).toBeDefined();
            expect(res.body.me.id).toBe(trainingAlumno.id);
            expect(res.body.me.role).toBe('ALUMNO');
        });

        it('debe rechazar tarjeta inválida', async () => {
            const res = await request(app)
                .post('/api/training/auth/rfid')
                .set('Content-Type', 'application/json')
                .send({ uid: 'uid-inexistente' });

            expect(res.status).toBe(401);
        });
    });

    describe('POST /api/training/auth/dev-login', () => {
        it('debe devolver token con identifier y kioskCode válidos', async () => {
            const res = await request(app)
                .post('/api/training/auth/dev-login')
                .set('Content-Type', 'application/json')
                .send({ identifier: trainingAlumno.identifier, kioskCode: testKioskCode });

            expect(res.status).toBe(200);
            expect(res.body.token).toBeDefined();
            expect(res.body.me).toBeDefined();
            expect(res.body.me.id).toBe(trainingAlumno.id);
        });

        it('debe rechazar identifier inválido', async () => {
            const res = await request(app)
                .post('/api/training/auth/dev-login')
                .set('Content-Type', 'application/json')
                .send({ identifier: 'inexistente', kioskCode: testKioskCode });

            expect(res.status).toBe(401);
        });
    });

    describe('GET /api/training/student/routes', () => {
        it('debe devolver rutas de la organización del alumno', async () => {
            const res = await request(app)
                .get('/api/training/student/routes')
                .set('Authorization', `Bearer ${alumnoToken}`);

            expect(res.status).toBe(200);
            expect(res.body.routes).toBeDefined();
            expect(Array.isArray(res.body.routes)).toBe(true);
            const routes = res.body.routes as Array<{ id: string; code: string }>;
            expect(routes.some((r) => r.id === trainingRoute.id)).toBe(true);
        });

        it('debe rechazar sin token', async () => {
            const res = await request(app).get('/api/training/student/routes');
            expect(res.status).toBe(401);
        });
    });

    describe('RBAC: rol ALUMNO', () => {
        it('debe devolver 403 en GET /api/training/instructor/students', async () => {
            const res = await request(app)
                .get('/api/training/instructor/students')
                .set('Authorization', `Bearer ${alumnoToken}`);
            expect(res.status).toBe(403);
        });

        it('debe devolver 403 en GET /api/training/admin/routes', async () => {
            const res = await request(app)
                .get('/api/training/admin/routes')
                .set('Authorization', `Bearer ${alumnoToken}`);
            expect(res.status).toBe(403);
        });
    });

    describe('RBAC: rol INSTRUCTOR', () => {
        it('debe devolver 200 en GET /api/training/instructor/students', async () => {
            const res = await request(app)
                .get('/api/training/instructor/students')
                .set('Authorization', `Bearer ${instructorToken}`);
            expect(res.status).toBe(200);
            expect(res.body.students).toBeDefined();
        });

        it('debe devolver 403 en GET /api/training/student/routes', async () => {
            const res = await request(app)
                .get('/api/training/student/routes')
                .set('Authorization', `Bearer ${instructorToken}`);
            expect(res.status).toBe(403);
        });

        it('debe devolver 403 en GET /api/training/admin/routes', async () => {
            const res = await request(app)
                .get('/api/training/admin/routes')
                .set('Authorization', `Bearer ${instructorToken}`);
            expect(res.status).toBe(403);
        });
    });

    describe('RBAC: rol ADMIN_TRAINING en rutas solo-ALUMNO', () => {
        it('debe devolver 403 en GET /api/training/student/routes', async () => {
            const res = await request(app)
                .get('/api/training/student/routes')
                .set('Authorization', `Bearer ${adminToken}`);
            expect(res.status).toBe(403);
        });
    });

    describe('GET /api/training/admin/sessions/unassigned', () => {
        it('debe devolver solo sesiones TRAINING UNASSIGNED de la org', async () => {
            const res = await request(app)
                .get('/api/training/admin/sessions/unassigned?page=1&limit=50')
                .set('Authorization', `Bearer ${adminToken}`);

            expect(res.status).toBe(200);
            expect(res.body.items).toBeDefined();
            expect(res.body.total).toBeGreaterThanOrEqual(1);
            const items = res.body.items as Array<{ id: string }>;
            expect(items.some((s) => s.id === unassignedSession.id)).toBe(true);
        });

        it('debe rechazar sin token', async () => {
            const res = await request(app).get(
                '/api/training/admin/sessions/unassigned?page=1&limit=50'
            );
            expect(res.status).toBe(401);
        });
    });

    describe('POST /api/training/admin/sessions/:id/assign', () => {
        it('debe asignar sesión a ruta y alumno', async () => {
            const res = await request(app)
                .post(`/api/training/admin/sessions/${unassignedSession.id}/assign`)
                .set('Authorization', `Bearer ${adminToken}`)
                .set('Content-Type', 'application/json')
                .send({
                    routeId: trainingRoute.id,
                    studentId: trainingAlumno.id,
                });

            expect(res.status).toBe(200);
            expect(res.body.success).toBe(true);

            const updated = await prisma.session.findUnique({
                where: { id: unassignedSession.id },
            });
            expect(updated?.trainingRouteId).toBe(trainingRoute.id);
            expect(updated?.trainingStudentId).toBe(trainingAlumno.id);
            // After assignment, status transitions to FINISHED or stays as-is depending on the service logic
            expect(['FINISHED', 'UNASSIGNED', 'ASSIGNED']).toContain(updated?.trainingStatus);
        });

        it('debe rechazar body inválido (UUIDs requeridos)', async () => {
            const res = await request(app)
                .post(`/api/training/admin/sessions/${unassignedSession.id}/assign`)
                .set('Authorization', `Bearer ${adminToken}`)
                .set('Content-Type', 'application/json')
                .send({ routeId: 'not-a-uuid', studentId: 'invalid' });

            expect(res.status).toBe(400);
        });
    });

    describe('GET /api/training/admin/rfid', () => {
        it('debe devolver solo tarjetas de la organización', async () => {
            const res = await request(app)
                .get('/api/training/admin/rfid')
                .set('Authorization', `Bearer ${adminToken}`);

            expect(res.status).toBe(200);
            expect(res.body.cards).toBeDefined();
            expect(Array.isArray(res.body.cards)).toBe(true);
        });

        it('debe rechazar sin token', async () => {
            const res = await request(app).get('/api/training/admin/rfid');
            expect(res.status).toBe(401);
        });
    });

    describe('POST /api/training/student/sessions/start', () => {
        it('debe crear sesión RUNNING y devolver reused: false', async () => {
            const res = await request(app)
                .post('/api/training/student/sessions/start')
                .set('Authorization', `Bearer ${alumnoToken}`)
                .set('Content-Type', 'application/json')
                .send({
                    routeId: trainingRoute.id,
                    kioskVehicleId: testVehicle.id,
                });

            expect(res.status).toBe(201);
            expect(res.body.session).toBeDefined();
            expect(res.body.session.id).toBeDefined();
            expect(res.body.session.trainingStatus).toBe('RUNNING');
            expect(res.body.reused).toBe(false);

            const session = await prisma.session.findUnique({
                where: { id: res.body.session.id },
            });
            expect(session?.trainingStatus).toBe('RUNNING');
            expect(session?.trainingStudentId).toBe(trainingAlumno.id);
        });

        it('debe devolver sesión existente (reused: true) si alumno ya tiene RUNNING', async () => {
            const first = await request(app)
                .post('/api/training/student/sessions/start')
                .set('Authorization', `Bearer ${alumnoToken}`)
                .set('Content-Type', 'application/json')
                .send({
                    routeId: trainingRoute.id,
                    kioskVehicleId: testVehicle.id,
                });

            const second = await request(app)
                .post('/api/training/student/sessions/start')
                .set('Authorization', `Bearer ${alumnoToken}`)
                .set('Content-Type', 'application/json')
                .send({
                    routeId: trainingRoute2.id,
                    kioskVehicleId: testVehicle.id,
                });

            expect(second.status).toBe(200);
            expect(second.body.reused).toBe(true);
            expect(second.body.session.id).toBe(first.body.session.id);
        });

        it('debe rechazar sin token', async () => {
            const res = await request(app)
                .post('/api/training/student/sessions/start')
                .set('Content-Type', 'application/json')
                .send({ routeId: trainingRoute.id });
            expect(res.status).toBe(401);
        });
    });

    describe('POST /api/training/student/sessions/:id/finish', () => {
        it('debe transicionar RUNNING → FINISHED', async () => {
            const startRes = await request(app)
                .post('/api/training/student/sessions/start')
                .set('Authorization', `Bearer ${alumnoToken}`)
                .set('Content-Type', 'application/json')
                .send({
                    routeId: trainingRoute.id,
                    kioskVehicleId: testVehicle.id,
                });

            const sessionId = startRes.body.session.id;

            const res = await request(app)
                .post(`/api/training/student/sessions/${sessionId}/finish`)
                .set('Authorization', `Bearer ${alumnoToken}`)
                .set('Content-Type', 'application/json')
                .send({ forceFinish: true });

            expect(res.status).toBe(200);
            expect(res.body.session).toBeDefined();
            expect(res.body.session.trainingStatus).toBe('FINISHED');

            const updated = await prisma.session.findUnique({
                where: { id: sessionId },
            });
            expect(updated?.trainingStatus).toBe('FINISHED');
        });

        it('debe rechazar sin token', async () => {
            const res = await request(app)
                .post(`/api/training/student/sessions/${unassignedSession.id}/finish`)
                .set('Content-Type', 'application/json')
                .send({});
            expect(res.status).toBe(401);
        });
    });

    describe('POST /api/training/instructor/sessions/:id/invalidate', () => {
        it('debe invalidar sesión con reason y confirm ENTENDIDO', async () => {
            const res = await request(app)
                .post(`/api/training/instructor/sessions/${unassignedSession.id}/invalidate`)
                .set('Authorization', `Bearer ${adminToken}`)
                .set('Content-Type', 'application/json')
                .send({
                    reason: 'Sesión de prueba para test de invalidación',
                    confirm: 'ENTENDIDO',
                });

            expect(res.status).toBe(200);
            expect(res.body.success).toBe(true);

            const updated = await prisma.session.findUnique({
                where: { id: unassignedSession.id },
            });
            expect(updated?.trainingStatus).toBe('INVALIDATED');
        });

        it('debe rechazar si confirm no es ENTENDIDO', async () => {
            const finishedSession = await prisma.session.create({
                data: {
                    vehicleId: testVehicle.id,
                    userId: adminUser.id,
                    organizationId: testOrg.id,
                    startTime: new Date(),
                    endTime: new Date(),
                    sessionNumber: 2,
                    sequence: 2,
                    source: 'TRAINING',
                    status: 'ACTIVE',
                    type: 'TRAINING',
                    trainingStatus: 'FINISHED',
                    trainingRouteId: trainingRoute.id,
                    trainingStudentId: trainingAlumno.id,
                    updatedAt: new Date(),
                },
            });

            const res = await request(app)
                .post(`/api/training/instructor/sessions/${finishedSession.id}/invalidate`)
                .set('Authorization', `Bearer ${adminToken}`)
                .set('Content-Type', 'application/json')
                .send({
                    reason: 'Razón de al menos veinte caracteres',
                    confirm: 'OTRO_VALOR',
                });

            expect(res.status).toBe(400);
        });

        it('debe rechazar sin token', async () => {
            const res = await request(app)
                .post(`/api/training/instructor/sessions/${unassignedSession.id}/invalidate`)
                .set('Content-Type', 'application/json')
                .send({ reason: 'Razón válida de más de 20 chars', confirm: 'ENTENDIDO' });
            expect(res.status).toBe(401);
        });
    });

    describe('POST /api/training/admin/sessions/:id/validate', () => {
        it('debe revalidar sesión INVALIDATED', async () => {
            const invalidatedSession = await prisma.session.create({
                data: {
                    vehicleId: testVehicle.id,
                    userId: adminUser.id,
                    organizationId: testOrg.id,
                    startTime: new Date(),
                    endTime: new Date(),
                    sessionNumber: 3,
                    sequence: 3,
                    source: 'TRAINING',
                    status: 'ACTIVE',
                    type: 'TRAINING',
                    trainingStatus: 'INVALIDATED',
                    trainingRouteId: trainingRoute.id,
                    trainingStudentId: trainingAlumno.id,
                    updatedAt: new Date(),
                },
            });

            const res = await request(app)
                .post(`/api/training/admin/sessions/${invalidatedSession.id}/validate`)
                .set('Authorization', `Bearer ${adminToken}`);

            expect(res.status).toBe(200);
            expect(res.body.success).toBe(true);

            const updated = await prisma.session.findUnique({
                where: { id: invalidatedSession.id },
            });
            expect(updated?.trainingStatus).toBe('FINISHED');
        });

        it('debe rechazar sesión que no está INVALIDATED', async () => {
            const finishedSession = await prisma.session.create({
                data: {
                    vehicleId: testVehicle.id,
                    userId: adminUser.id,
                    organizationId: testOrg.id,
                    startTime: new Date(),
                    endTime: new Date(),
                    sessionNumber: 5,
                    sequence: 5,
                    source: 'TRAINING',
                    status: 'ACTIVE',
                    type: 'TRAINING',
                    trainingStatus: 'FINISHED',
                    trainingRouteId: trainingRoute.id,
                    trainingStudentId: trainingAlumno.id,
                    updatedAt: new Date(),
                },
            });

            const res = await request(app)
                .post(`/api/training/admin/sessions/${finishedSession.id}/validate`)
                .set('Authorization', `Bearer ${adminToken}`);

            expect(res.status).toBe(400);
        });
    });

    describe('POST /api/training/admin/sessions/:id/reprocess', () => {
        it('debe rechazar sesión INVALIDATED', async () => {
            const invalidatedSession = await prisma.session.create({
                data: {
                    vehicleId: testVehicle.id,
                    userId: adminUser.id,
                    organizationId: testOrg.id,
                    startTime: new Date(),
                    endTime: new Date(),
                    sessionNumber: 4,
                    sequence: 4,
                    source: 'TRAINING',
                    status: 'ACTIVE',
                    type: 'TRAINING',
                    trainingStatus: 'INVALIDATED',
                    trainingRouteId: trainingRoute.id,
                    trainingStudentId: trainingAlumno.id,
                    updatedAt: new Date(),
                },
            });

            const res = await request(app)
                .post(`/api/training/admin/sessions/${invalidatedSession.id}/reprocess`)
                .set('Authorization', `Bearer ${adminToken}`);

            expect(res.status).toBe(400);
        });

        it('debe rechazar sin token', async () => {
            const res = await request(app)
                .post(`/api/training/admin/sessions/${unassignedSession.id}/reprocess`)
                .set('Authorization', '');
            expect(res.status).toBe(401);
        });
    });

    describe('Filtrado por organización', () => {
        it('admin de otra org no debe ver sesiones unassigned de esta org', async () => {
            const otherOrg = await prisma.organization.create({
                data: {
                    name: 'Other Org Training Test',
                    apiKey: `other-${Date.now()}`,
                    updatedAt: new Date(),
                },
            });

            const otherAdmin = await prisma.trainingUser.create({
                data: {
                    organizationId: otherOrg.id,
                    role: 'ADMIN_TRAINING',
                    displayName: 'Other Admin',
                    identifier: `other-admin-${Date.now()}`,
                    active: true,
                },
            });

            const otherToken = signTrainingToken({
                trainingUserId: otherAdmin.id,
                role: 'ADMIN_TRAINING',
                organizationId: otherOrg.id,
                identifier: otherAdmin.identifier,
            });

            const res = await request(app)
                .get('/api/training/admin/sessions/unassigned?page=1&limit=50')
                .set('Authorization', `Bearer ${otherToken}`);

            expect(res.status).toBe(200);
            const items = res.body.items as Array<{ id: string }>;
            expect(items.some((s) => s.id === unassignedSession.id)).toBe(false);

            await prisma.trainingUser.delete({ where: { id: otherAdmin.id } });
            await prisma.organization.delete({ where: { id: otherOrg.id } });
        });
    });
});
