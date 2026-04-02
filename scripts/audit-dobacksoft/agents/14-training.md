# Agent 14: Training Module

**Alias**: Training Module Specialist  
**Scope**: Módulo de Training separado del core DobackSoft

## Coverage

### Backend

**Routes:**
- `backend/src/routes/training.ts` - todas las rutas `/api/training`

**Controllers** (6):
- `backend/src/controllers/training/uploadController.ts` - subida de datos
- `backend/src/controllers/training/adminController.ts` - administración
- `backend/src/controllers/training/authController.ts` - autenticación training
- `backend/src/controllers/training/studentController.ts` - gestión estudiantes
- `backend/src/controllers/training/instructorController.ts` - gestión instructores
- `backend/src/controllers/training/sessionDataController.ts` - datos de sesiones

**Services** (4):
- `backend/src/services/training/WebfleetDriverResolver.ts` - integración Webfleet
- `backend/src/services/training/RfidUidResolver.ts` - resolución RFID
- `backend/src/services/training/DriverIdentityResolver.ts` - identidad drivers
- `backend/src/services/training/index.ts` - exports

**Middleware**:
- `backend/src/middleware/trainingAuth.ts` - autenticación JWT separada (121 líneas)

**Config**:
- `backend/src/config/env.ts` - `config.training.jwtSecret`

### Frontend

**Pages**:
- `frontend/src/pages/training/fireSimulator/` - simulador de fuego
- `frontend/src/pages/training/designTokens.ts` - tokens de diseño

**Config**:
- `frontend/src/config/api.ts` - TRAINING_TOKEN_STORAGE_KEY, helpers para training_token

## Audit Focus

### 1. Auth Separation (trainingAuth.ts)
- [ ] Usar `trainingAuth` middleware en todas las rutas `/api/training`
- [ ] NO usar `authenticate` + `requireOrg` del core
- [ ] Verificar que `verifyTrainingToken` y `verifyTrainingRefreshToken` funcionan correctamente
- [ ] Verificar que `requireTrainingRole` valida roles correctamente
- [ ] Tokens: access 2h, refresh 24h

### 2. Multi-tenant in Training
- [ ] Cada trainingUser tiene `organizationId` en el token
- [ ] Las queries filtran por `req.trainingUser.organizationId` (NO `req.orgId` del core)
- [ ] No mezclar `req.orgId` con `req.trainingOrgId`

### 3. Public Endpoints
- [ ] `/api/training/health` - health check público
- [ ] `/api/training/auth/start` - inicio de auth
- [ ] `/api/training/auth/rfid` - auth por RFID
- [ ] `/api/training/auth/dev-login` - solo si `TRAINING_DEV_LOGIN=true`

### 4. Business Logic
- [ ] Upload: validar archivos subidos, sanitizar nombres
- [ ] Session data: integridad de datos de sesiones de training
- [ ] Webfleet/RFID: manejo de errores cuando servicios externos fallan

### 5. Frontend Integration
- [ ] `TRAINING_TOKEN_STORAGE_KEY` usado correctamente
- [ ] Refresh token sincronizado con eventos `trainingTokenRefreshed`
- [ ] No hardcodear URLs de API (usar api.ts)

### 6. Security
- [ ] Secrets separados (`config.training.jwtSecret` vs `config.jwtSecret`)
- [ ] Rate limiting en endpoints de auth
- [ ] Validar que trainingUser está `active` antes de permitir acceso

## Known Patterns

### Token Payload
```typescript
interface TrainingTokenPayload {
  trainingUserId: string;
  role: TrainingRole;  // ADMIN, INSTRUCTOR, STUDENT
  organizationId: string;
  identifier: string;
}
```

### Middleware Usage
```typescript
// Correcto para training
router.use(trainingAuth);
router.post('/session', requireTrainingRole('INSTRUCTOR', 'ADMIN'), handler);

// INCORRECTO (core auth)
router.use(authenticate);  // NO en training
router.use(requireOrg);     // NO en training
```

### Request Objects
- `req.trainingUser` - { id, role, organizationId, identifier, displayName }
- `req.trainingOrgId` - shortcut para organizationId

## Debt to Look For

- Training users no marcados como `active` pero con token válido
- Mezcla de `req.orgId` (core) con `req.trainingOrgId`
- Tokens con `organizationId` que no coincide con el trainingUser real
- Missing validation en uploadController
- RFID/Webfleet resolvers sin manejo de errores

## Dependencies

- Prisma: `TrainingUser` model
- Config: `config.training.jwtSecret`
- External: Webfleet API (para DriverResolver)
