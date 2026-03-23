# Informe de Auditoría Técnica — Capa Backend del Módulo Training

**Proyecto:** DobackSoft (StabilSafe V3)  
**Fecha:** 2026-03-23  
**Alcance:** Capa backend del módulo Training (formación bomberos/opositores)

---

## 1. Resumen Ejecutivo

El módulo Training presenta una arquitectura coherente con autenticación propia (JWT separado), rate limiting en endpoints de auth, validación Zod en la mayoría de endpoints y uso consistente de `req.trainingOrgId`. Los puntos críticos son: **tests de integración que fallan por desincronización BBDD** (columna `existe` no existe), **uso extensivo de `err: any`** en controladores y **falta de validación del body** en algunos endpoints. La ruta `/health` de Training no está documentada en AGENTS.md como endpoint público permitido.

---

## 2. Rutas y Montaje

| Aspecto | Estado | Detalle |
|---------|--------|---------|
| Montaje | OK | `router.use('/training', trainingRoutes)` en `backend/src/routes/index.ts` |
| Prefijo completo | OK | Rutas expuestas en `/api/training/*` (app.ts monta rutas en `/api`) |
| Rutas públicas | OK | `GET /health`, `POST /auth/start`, `POST /auth/rfid`, `POST /auth/dev-login` (condicional) |
| Rate limiting auth | OK | `trainingAuthLimiter` aplicado a auth/start, auth/rfid, auth/dev-login |

**OK:** AGENTS.md incluye `GET /api/training/health` y los auth Training como endpoints públicos permitidos.

---

## 3. Controladores — Hallazgos

### 3.1 authController.ts

| Severidad | Archivo | Descripción | Sugerencia |
|-----------|---------|-------------|------------|
| MEDIA | authController | Uso de `err: any` en catch (líneas 64, 139, 209) | Sustituir por `err: unknown` y tipado seguro |
| MEDIA | authController | Error genérico `res.status(500).json({ error: 'Error interno' })` sin exponer detalles | Correcto; considerar log con stack en debug |

### 3.2 studentController.ts

| Severidad | Archivo | Descripción | Sugerencia |
|-----------|---------|-------------|------------|
| MEDIA | studentController | `err: any` en 3 catches | Misma corrección que authController |
| BAJA | studentController | Detección de errores por string (`err?.message === '...'`) frágil | Centralizar códigos/mensajes de negocio en constantes |

### 3.3 instructorController.ts

| Severidad | Archivo | Descripción | Sugerencia |
|-----------|---------|-------------|------------|
| MEDIA | instructorController | `err: any` en 7 catches | Sustituir por `err: unknown` |
| MEDIA | instructorController | `generateSessionPDF`: no existe schema Zod para `req.body.format`; se usa `req.body?.format === 'word'` sin validar | Añadir schema Zod para body `{ format?: 'pdf' \| 'word' }` |
| BAJA | instructorController | `downloadSessionPDF`: `REPORTS_DIR` leído de `process.env` en lugar de `config` | Usar `config` si existe; si no, documentar en env.ts |
| BAJA | instructorController | `downloadUrl` generada como `/api/training/instructor/sessions/${id}/pdf/download` — correcta para rutas montadas |

### 3.4 adminController.ts

| Severidad | Archivo | Descripción | Sugerencia |
|-----------|---------|-------------|------------|
| MEDIA | adminController | Uso masivo de `err: any` (24+ instancias) | Plan de refactor gradual a `err: unknown` |
| BAJA | adminController | `createUser`: `role as any` al pasar a Prisma (línea 465) | El schema ya valida `ALUMNO \| INSTRUCTOR \| ADMIN_TRAINING`; evitar `as any` usando tipo inferido del schema |
| MEDIA | adminController | `repairKiosk`: `config.training.adminPin` vacío si no se define `TRAINING_ADMIN_PIN`; cualquier PIN coincidente con `''` pasaría | Documentar que en producción `TRAINING_ADMIN_PIN` es obligatorio; considerar fallar 403 si está vacío |

### 3.5 uploadController.ts

| Severidad | Archivo | Descripción | Sugerencia |
|-----------|---------|-------------|------------|
| BAJA | uploadController | Sin validación explícita de tipos de archivo (solo multer fields) | Considerar validar extensiones o MIME si la política de seguridad lo exige |
| OK | uploadController | Requiere `adminUser` de la app principal para `userId` en procesamiento | Correcto |

### 3.6 sessionDataController.ts

| Severidad | Archivo | Descripción | Sugerencia |
|-----------|---------|-------------|------------|
| ALTA | sessionDataController | `getGpsTrack`: con >10.000 puntos, se cargan **todos los IDs** en memoria (`findMany` sin select de campos) y luego se reconsultan — O(n) en memoria y 2 queries | Usar `rawQuery` con `row_number() OVER (ORDER BY timestamp)` y sampling por offset, o `findMany` con `skip`/`take` calculados por sampling rate |
| BAJA | sessionDataController | No valida `sessionIdParamSchema` antes de consultas | Añadir validación Zod como en instructorController para consistencia |

---

## 4. Middleware y Auth Training

| Aspecto | Estado | Detalle |
|---------|--------|---------|
| trainingAuth | OK | Valida Bearer token, verifica TrainingUser activo, asigna `req.trainingUser` y `req.trainingOrgId` |
| requireTrainingRole | OK | Comprueba rol contra lista permitida |
| trainingAuthLimiter | OK | 30 intentos/15 min en dev deshabilitado; en prod limitado |
| JWT secret | OK | `TRAINING_JWT_SECRET ?? JWT_SECRET` en config |

**Sugerencia:** Si `TRAINING_JWT_SECRET` no está definido en producción, los tokens Training y main app comparten secret; documentar el riesgo.

---

## 5. Servicios

### TrainingService.ts

- **OK:** Uso de transacciones Prisma (`isolationLevel: 'Serializable'`) en `startSession`
- **OK:** Filtrado por `organizationId` en todas las consultas
- **OK:** Uso de `logger` sin `console.log`
- **BAJA:** `evaluateSession` invocado en bucle en `getStudentsList` (batch de 15); aceptable para listas pequeñas; monitorear si crece la org

### TrainingPDFService.ts

- **OK:** Delega a FormacionReportService con validación de sesión TRAINING
- **OK:** Excluye sesiones INVALIDATED

### TrainingExamService.ts

- **OK:** Configuración por org y por ruta; defaults coherentes
- **OK:** Sin `any` ni `console.log`

---

## 6. Validación y Contratos (schemas/training.ts)

| Schema | Estado | Nota |
|--------|--------|------|
| kioskStartSchema | OK | body.kioskCode requerido |
| rfidLoginSchema | OK | uid requerido, kioskCode opcional |
| devLoginSchema | OK | identifier, kioskCode requeridos |
| startSessionSchema | OK | routeId UUID, kioskVehicleId/kioskCode opcionales |
| finishSessionSchema | OK | params.id UUID, body.forceFinish opcional |
| invalidateSessionSchema | OK | reason min 20 chars, confirm literal 'ENTENDIDO' |
| assignSessionSchema | OK | routeId, studentId UUIDs |
| createKioskSchema, updateKioskSchema, repairKioskSchema | OK | — |
| createRouteSchema, updateRouteSchema | OK | — |
| createRfidSchema | OK | — |
| createTrainingUserSchema, updateTrainingUserSchema | OK | role enum validado |
| upsertExamConfigSchema | OK | — |

**Falta:** Schema para `generateSessionPDF` body (`format`).

---

## 7. Configuración (env.ts)

| Variable | Estado |
|----------|--------|
| TRAINING_DEV_LOGIN | OK |
| TRAINING_JWT_SECRET | OK (opcional, fallback a JWT_SECRET) |
| TRAINING_ADMIN_PIN | OK (opcional; vacío = sin protección en repair) |
| TRAINING_TIME_TOLERANCE_MINUTES | OK |
| TRAINING_ENGINE_ACTIVE_MINUTES | OK |
| TRAINING_MIN_DISTANCE_METERS | OK |
| TRAINING_SPEED_VIOLATION_AVG_SECONDS | OK |

---

## 8. Modelos Prisma Usados por Training

- **TrainingUser** — OK
- **TrainingRfidCard** — OK
- **TrainingRoute** — OK
- **TrainingKiosk** — OK
- **TrainingAuditLog** — OK
- **TrainingExamConfig** — OK (campo `maxStabilityLeve` — nomenclatura "Leve" por severidad)
- **Session** (campos training*) — OK

---

## 9. Cruce con App Principal

| Aspecto | Estado |
|---------|--------|
| Logger | OK — `logger` de `utils/logger` |
| Prisma | OK — `lib/prisma` |
| Errores HTTP | OK — respuestas JSON consistentes `{ error: string }` |
| Multi-tenant | OK — solo `req.trainingOrgId`, no `req.query.organizationId` |
| Rate limit general | OK — apiLimiter aplicado a `/api` |

---

## 10. Checklist

### 10.1 tsc Backend

| Verificación | Resultado |
|--------------|-----------|
| `npm run build` (backend) | **PASA** (exit code 0) |

### 10.2 Tests Training

| Verificación | Resultado |
|--------------|-----------|
| `npm run test:training` | **PASA** (28 tests) |

**Correcciones aplicadas (2026-03-23):**
- Script `migrate-test-db.js` aplica migraciones antes de los tests (`pretest:training`)
- Open handles mitigados: servicios omiten `setInterval` en `NODE_ENV=test` (CacheService, UnifiedCacheService, WebSocketService, AlertEscalationService, PushNotificationService)
- Test Training cierra `webSocketService`, `server` y `prisma.$disconnect()` en `afterAll`

### 10.3 Pruebas Manuales Recomendadas

| Flujo | Endpoints clave | Comprobación |
|-------|-----------------|--------------|
| **Kiosk** | POST /auth/start | kioskCode válido → vehicleId, organizationId |
| **RFID** | POST /auth/rfid | uid + kioskCode → token, me, routes |
| **Alumno** | GET /student/routes, POST /student/sessions/start, POST /student/sessions/:id/finish | Token ALUMNO; filtro por org |
| **Instructor** | GET /instructor/students, GET /instructor/sessions/:id/summary, POST /instructor/sessions/:id/pdf | Token INSTRUCTOR |
| **Admin** | CRUD kiosks, routes, users, RFID; unassigned, assign, upload | Token ADMIN_TRAINING |
| **Dev login** | POST /auth/dev-login (solo si TRAINING_DEV_LOGIN=true) | identifier + kioskCode |
| **Repair Kiosk** | POST /admin/kiosks/:id/repair | PIN correcto (TRAINING_ADMIN_PIN) |
| **Invalidar sesión** | POST /instructor/sessions/:id/invalidate | reason ≥20 chars, confirm='ENTENDIDO' |

---

## 11. Hallazgos Numerados (Resumen Accionable)

| # | Severidad | Archivo | Descripción | Sugerencia |
|---|-----------|---------|-------------|------------|
| 1 | ALTA | sessionDataController | `getGpsTrack` carga todos los IDs en memoria para sampling >10k puntos | Usar raw query con sampling por offset o `skip`/`take` |
| 2 | MEDIA | instructorController | Sin schema Zod para `format` en generateSessionPDF | Añadir `generateSessionPDFSchema` con format opcional |
| 3 | MEDIA | adminController | `repairKiosk` con `adminPin` vacío permite cualquier PIN | Fallar 403 si `config.training.adminPin` está vacío en prod |
| 4 | MEDIA | Varios controllers | Uso extensivo de `err: any` (35+ instancias) | Refactor gradual a `err: unknown` + type guards |
| 5 | BAJA | sessionDataController | Falta validación Zod de params en getGpsTrack, getMetrics, getSessionEvents | Añadir sessionIdParamSchema |
| 6 | BAJA | instructorController | REPORTS_DIR leído de process.env | Centralizar en config o documentar |
| 7 | BAJA | adminController | `role as any` en createUser | Evitar con tipo inferido del schema |
| 8 | INFO | AGENTS.md | Falta documentar GET /api/training/health como público | Añadir a lista de endpoints públicos |
| 9 | INFO | Tests | training.integration.test falla por BBDD desincronizada | Ejecutar migraciones; verificar TEST_DATABASE_URL |

---

## 12. Estado tras correcciones (2026-03-23)

| Hallazgo | Estado |
|----------|--------|
| getGpsTrack >10k puntos | **Corregido** — raw SQL con ROW_NUMBER y sampling |
| Schema Zod para generateSessionPDF | **Corregido** — `generateSessionPDFSchema` añadido |
| repairKiosk con adminPin vacío | **Corregido** — devuelve 403 si TRAINING_ADMIN_PIN vacío |
| REPORTS_DIR desde process.env | **Corregido** — usa `config.reports.dir` |
| role as any en createUser | **Corregido** — `role as TrainingRole` |
| err: any en auth/student/admin | **Parcial** — varios catches migrados a `err: unknown` |
| sessionIdParamSchema en getGpsTrack | **Corregido** |
| AGENTS.md endpoints públicos Training | **OK** — ya documentados |
| Tests Training fallan por BBDD | **Corregido** — migrate-test-db.js + pretest |
| Open handles en tests | **Corregido** — NODE_ENV=test omite setInterval; afterAll cierra server/ws/prisma |

**Tests de integración:** training, auth, vehicles y events incluyen cleanup en `afterAll` (webSocketService.close, server.close, prisma.$disconnect).

---

## 13. Conclusión

El módulo Training está bien estructurado, con auth separada, rate limiting y validación Zod en la mayoría de endpoints. Las correcciones aplicadas resuelven los puntos críticos (getGpsTrack, tests, open handles, validaciones). Pendiente gradual: reducir el uso restante de `err: any` en catches.
