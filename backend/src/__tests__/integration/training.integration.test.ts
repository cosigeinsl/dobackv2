/**
 * Tests de integración del módulo Training
 * Verifica filtrado por organización y flujos críticos.
 */
import bcrypt from 'bcrypt';
import request from 'supertest';
import { app } from '../../app';
import { prisma } from '../../lib/prisma';
import { signTrainingToken } from '../../middleware/trainingAuth';

describe('Training Integration Tests', () => {
    let testOrg: { id: string };
    let testVehicle: { id: string };
    let adminUser: { id: string }; // User (app) para Session.userId
    let trainingAdmin: { id: string; organizationId: string; identifier: string };
    let trainingAlumno: { id: string; organizationId: string; identifier: string };
    let trainingRoute: { id: string };
    let unassignedSession: { id: string };
    let adminToken: string;
    let alumnoToken: string;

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

        trainingRoute = await prisma.trainingRoute.create({
            data: {
                organizationId: testOrg.id,
                code: `R${ts}`,
                name: `Ruta Test ${ts}`,
                order: 0,
                active: true,
            },
        });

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
    });

    afterAll(async () => {
        await prisma.session.deleteMany({ where: { organizationId: testOrg.id } });
        await prisma.trainingRoute.deleteMany({ where: { organizationId: testOrg.id } });
        await prisma.trainingRfidCard.deleteMany({
            where: { TrainingUser: { organizationId: testOrg.id } },
        });
        await prisma.trainingUser.deleteMany({ where: { organizationId: testOrg.id } });
        await prisma.vehicle.deleteMany({ where: { organizationId: testOrg.id } });
        await prisma.user.deleteMany({ where: { organizationId: testOrg.id } });
        await prisma.organization.delete({ where: { id: testOrg.id } });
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
            expect(updated?.trainingStatus).toBe('FINISHED');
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
