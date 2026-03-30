import bcrypt from 'bcrypt';
import request from 'supertest';
import { app, prisma, server, webSocketService } from '../../app';

describe('Auth Integration Tests', () => {
    let testOrganization: { id: string };
    let testUser: { id: string };
    let authToken: string;
    const TEST_EMAIL = `test-auth-${Date.now()}@example.com`;

    beforeAll(async () => {
        // Crear organización de prueba
        testOrganization = await prisma.organization.create({
            data: {
                name: 'Organización de Pruebas Auth',
                apiKey: 'test-api-key-auth-' + Date.now(),
                updatedAt: new Date()
            }
        });

        // Crear usuario de prueba
        const hashedPassword = await bcrypt.hash('password123', 10);
        testUser = await prisma.user.create({
            data: {
                email: TEST_EMAIL,
                name: 'Usuario de Prueba Auth',
                password: hashedPassword,
                role: 'ADMIN',
                organizationId: testOrganization.id,
                status: 'ACTIVE',
                updatedAt: new Date()
            }
        });
    });

    afterAll(async () => {
        try {
            await prisma.user.deleteMany({
                where: { organizationId: testOrganization.id }
            });
            await prisma.organization.delete({
                where: { id: testOrganization.id }
            });
        } catch { /* ignore cleanup errors */ }
        webSocketService.close();
        server.close();
        await prisma.$disconnect();
    });

    beforeEach(async () => {
        // Limpiar tokens antes de cada test
        authToken = '';
    });

    describe('POST /api/auth/login', () => {
        it('debe hacer login exitoso con credenciales válidas', async () => {
            // Act
            const response = await request(app)
                .post('/api/auth/login')
                .send({
                    email: TEST_EMAIL,
                    password: 'password123'
                });

            // Assert (API devuelve data.access_token, no data.token)
            expect(response.status).toBe(200);
            expect(response.body.success).toBe(true);
            expect(response.body.data).toHaveProperty('access_token');
            expect(response.body.data).toHaveProperty('user');
            expect(response.body.data.user.email).toBe(TEST_EMAIL);
            expect(response.body.data.user.role).toBe('ADMIN');

            authToken = response.body.data.access_token;
        });

        it('debe rechazar login con credenciales inválidas', async () => {
            // Act
            const response = await request(app)
                .post('/api/auth/login')
                .send({
                    email: TEST_EMAIL,
                    password: 'wrongpassword'
                });

            // Assert
            expect(response.status).toBe(401);
            expect(response.body.success).toBe(false);
            expect(response.body.error).toContain('Credenciales');
        });

        it('debe rechazar login con email inexistente', async () => {
            // Act
            const response = await request(app)
                .post('/api/auth/login')
                .send({
                    email: 'nonexistent@example.com',
                    password: 'password123'
                });

            // Assert
            expect(response.status).toBe(401);
            expect(response.body.success).toBe(false);
        });

        it('debe validar datos requeridos', async () => {
            const response = await request(app)
                .post('/api/auth/login')
                .send({});

            expect(response.status).toBeGreaterThanOrEqual(400);
            expect(response.body?.success === false || response.body?.error).toBeTruthy();
        });
    });

    describe('POST /api/auth/register', () => {
        it('debe registrar usuario exitosamente', async () => {
            const newEmail = `newuser-${Date.now()}@example.com`;
            const response = await request(app)
                .post('/api/auth/register')
                .send({
                    email: newEmail,
                    username: 'Nuevo Usuario',
                    password: 'password123',
                    role: 'VIEWER'
                });

            expect(response.status).toBe(201);
            expect(response.body.success).toBe(true);
            expect(response.body.user).toHaveProperty('id');
            expect(response.body.user.email).toBe(newEmail);
            expect(response.body.user.role).toBe('VIEWER');

            await prisma.user.delete({
                where: { email: newEmail }
            });
        });

        it('debe rechazar registro con email duplicado', async () => {
            const response = await request(app)
                .post('/api/auth/register')
                .send({
                    email: TEST_EMAIL,
                    username: 'Usuario Duplicado',
                    password: 'password123',
                    role: 'VIEWER'
                });

            expect(response.status).toBe(400);
            expect(response.body.success).toBe(false);
            expect(response.body.error).toContain('registrado');
        });

        it('debe validar datos requeridos en registro', async () => {
            const response = await request(app)
                .post('/api/auth/register')
                .send({ email: 'incomplete@example.com' });

            expect(response.status).toBe(400);
            expect(response.body.success).toBe(false);
        });
    });

    describe('POST /api/auth/change-password', () => {
        beforeEach(async () => {
            const loginResponse = await request(app)
                .post('/api/auth/login')
                .send({
                    email: TEST_EMAIL,
                    password: 'password123'
                });
            authToken = loginResponse.body.data?.access_token ?? '';
        });

        it('debe cambiar contraseña exitosamente', async () => {
            // Act
            const response = await request(app)
                .post('/api/auth/change-password')
                .set('Authorization', `Bearer ${authToken}`)
                .send({
                    currentPassword: 'password123',
                    newPassword: 'newpassword123'
                });

            // Assert
            expect(response.status).toBe(200);
            expect(response.body.success).toBe(true);
            expect(response.body.message).toContain('actualizada');

            // Restaurar contraseña original
            const hashedPassword = await bcrypt.hash('password123', 10);
            await prisma.user.update({
                where: { id: testUser.id },
                data: { password: hashedPassword }
            });
        });

        it('debe rechazar cambio con contraseña actual incorrecta', async () => {
            // Act
            const response = await request(app)
                .post('/api/auth/change-password')
                .set('Authorization', `Bearer ${authToken}`)
                .send({
                    currentPassword: 'wrongpassword',
                    newPassword: 'newpassword123'
                });

            // Assert
            expect(response.status).toBeGreaterThanOrEqual(400);
            expect(response.body.success).toBe(false);
        });

        it('debe requerir autenticación', async () => {
            // Act
            const response = await request(app)
                .post('/api/auth/change-password')
                .send({
                    currentPassword: 'password123',
                    newPassword: 'newpassword123'
                });

            // Assert
            expect(response.status).toBe(401);
        });
    });

    describe('POST /api/auth/reset-password', () => {
        it.skip('debe resetear contraseña exitosamente (endpoint no implementado)', async () => {
            const response = await request(app)
                .post('/api/auth/reset-password')
                .send({ email: TEST_EMAIL });
            expect(response.status).toBe(200);
        });

        it.skip('debe manejar email inexistente (endpoint no implementado)', async () => {
            const response = await request(app)
                .post('/api/auth/reset-password')
                .send({ email: 'nonexistent@example.com' });
            expect(response.status).toBeGreaterThanOrEqual(400);
        });
    });

    describe('POST /api/auth/logout', () => {
        beforeEach(async () => {
            const loginResponse = await request(app)
                .post('/api/auth/login')
                .send({
                    email: TEST_EMAIL,
                    password: 'password123'
                });
            authToken = loginResponse.body.data?.access_token ?? '';
        });

        it('debe hacer logout exitosamente', async () => {
            const response = await request(app)
                .post('/api/auth/logout')
                .set('Authorization', `Bearer ${authToken}`);

            expect(response.status).toBe(200);
            expect(response.body.success).toBe(true);
        });
    });

    describe('GET /api/auth/verify', () => {
        beforeEach(async () => {
            // Obtener token de autenticación
            const loginResponse = await request(app)
                .post('/api/auth/login')
                .send({
                    email: TEST_EMAIL,
                    password: 'password123'
                });
            authToken = loginResponse.body.data?.access_token ?? '';
        });

        it('debe validar token exitosamente', async () => {
            const response = await request(app)
                .get('/api/auth/verify')
                .set('Authorization', `Bearer ${authToken}`);

            expect(response.status).toBe(200);
            expect(response.body.success).toBe(true);
            expect(response.body.data?.valid === true || response.body.user).toBeTruthy();
        });

        it('debe rechazar token inválido', async () => {
            const response = await request(app)
                .get('/api/auth/verify')
                .set('Authorization', 'Bearer invalid-token');

            expect(response.status).toBe(401);
        });

        it('debe rechazar request sin token', async () => {
            const response = await request(app)
                .get('/api/auth/verify');

            expect(response.status).toBe(401);
        });
    });

    describe('Middleware de autenticación', () => {
        it('debe proteger rutas que requieren autenticación', async () => {
            // Use a known protected route (sessions requires auth + org)
            const response = await request(app)
                .get('/api/sessions');

            // Assert — either 401 (no token) or 403 (no org) is acceptable
            expect(response.status).toBeGreaterThanOrEqual(401);
            expect(response.status).toBeLessThanOrEqual(403);
        });

        it('debe permitir acceso con token válido', async () => {
            const loginResponse = await request(app)
                .post('/api/auth/login')
                .send({
                    email: TEST_EMAIL,
                    password: 'password123'
                });
            const token = loginResponse.body.data?.access_token ?? '';

            const response = await request(app)
                .get('/api/sessions')
                .set('Authorization', `Bearer ${token}`);

            // 200 or other success code; just verify auth passed
            expect(response.status).not.toBe(401);
        });
    });
});
