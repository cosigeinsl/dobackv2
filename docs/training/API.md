# Training Module — API Reference

> Actualizado: 2026-03-18. Fuente de verdad: `backend/src/routes/training.ts`.

Base: `/api/training`

Headers para rutas protegidas: `Authorization: Bearer <training_token>`

---

## Público

### GET /health

**Respuesta**: `{ ok: true }`

### POST /auth/start

**Body**: `{ kioskCode: string }`

**Respuesta OK**: `{ vehicleId, organizationId, kioskCode }`

Rate-limited.

---

## Auth

### POST /auth/rfid

**Body**: `{ uid: string, kioskCode?: string }`

**Respuesta OK**: `{ token, me: { id, role, organizationId, identifier, displayName }, kioskVehicleId, kioskCode, routes: [{ id, code, name, order, routeUrl }] }`

**Audit**: `RFID_LOGIN_OK` o `RFID_LOGIN_FAIL`

Rate-limited.

---

### POST /auth/dev-login

**Solo si `TRAINING_DEV_LOGIN=true`**. Si flag OFF → endpoint no montado (404).

**Body**: `{ identifier: string, kioskCode: string }`

**Respuesta OK**: igual que rfid.

**Audit**: `DEV_LOGIN_USED`

Rate-limited.

---

### GET /me

**Auth**: trainingAuth

**Respuesta**: `{ me: { id, role, organizationId, identifier, displayName } }`

---

## Student (ALUMNO)

### GET /student/routes

**Auth**: trainingAuth, role ALUMNO

**Respuesta**: `{ routes: [{ id, code, name, order, trainingStatus, sessionId? }] }`

---

### POST /student/sessions/start

**Auth**: trainingAuth, role ALUMNO

**Body**: `{ routeId: string (UUID), vehicleId: string (UUID) }`

**Respuesta**: `{ session: { id, trainingRouteId, trainingStatus, startTime }, reused: boolean }`

**Regla**: Si existe RUNNING del alumno → devolver existente (reused: true), no crear segunda.

**Audit**: `SESSION_START`

---

### POST /student/sessions/:id/finish

**Auth**: trainingAuth, role ALUMNO

**Respuesta**: `{ session: { id, trainingRouteId, trainingStatus, startTime, endTime } }`

**Transición**: RUNNING → FINISHED. Si canary > 0 → PROCESSED inmediato.

**Audit**: `SESSION_FINISH`, `SESSION_PROCESSED` (si canary)

---

## Session Data (INSTRUCTOR, ADMIN_TRAINING)

### GET /sessions/:id/gps-track

**Auth**: trainingAuth, role INSTRUCTOR o ADMIN_TRAINING

**Respuesta**: Track GPS de la sesión.

---

### GET /sessions/:id/metrics

**Auth**: trainingAuth, role INSTRUCTOR o ADMIN_TRAINING

**Respuesta**: Métricas de estabilidad de la sesión.

---

### GET /sessions/:id/events

**Auth**: trainingAuth, role INSTRUCTOR o ADMIN_TRAINING

**Respuesta**: Eventos de la sesión.

---

## Instructor (INSTRUCTOR, ADMIN_TRAINING)

### GET /instructor/students

**Auth**: trainingAuth, role INSTRUCTOR o ADMIN_TRAINING

**Respuesta**: `{ students: [{ id, identifier, displayName, sessionCount }] }`

---

### GET /instructor/students/:id

**Auth**: trainingAuth, role INSTRUCTOR o ADMIN_TRAINING

**Respuesta**: `{ id, identifier, displayName, sessions: [{ id, trainingRouteId, trainingRouteCode, trainingRouteName, trainingStatus, startTime, endTime, hasMetrics }] }`

---

### GET /instructor/sessions

**Auth**: trainingAuth, role INSTRUCTOR o ADMIN_TRAINING

**Respuesta**: Lista paginada de todas las sesiones de training.

---

### GET /instructor/sessions/:id/summary

**Auth**: trainingAuth, role INSTRUCTOR o ADMIN_TRAINING

**Respuesta**: `{ sessionId, trainingRouteCode, trainingRouteName, trainingStatus, studentIdentifier, studentDisplayName, startTime, endTime, stabilityBySeverity, speedViolationCount, speedOverLimitSecondsApprox, speedIsApprox, hasMetrics }`

---

### GET /instructor/sessions/:id/exam-result

**Auth**: trainingAuth, role INSTRUCTOR o ADMIN_TRAINING

**Respuesta**: Resultado del examen para la sesión.

---

### POST /instructor/sessions/:id/pdf

**Auth**: trainingAuth, role INSTRUCTOR o ADMIN_TRAINING

**Respuesta**: `{ success: true, fileName, size, downloadUrl }`

**Audit**: `PDF_GENERATED`

---

### GET /instructor/sessions/:id/pdf/download

**Auth**: trainingAuth, role INSTRUCTOR o ADMIN_TRAINING

**Query**: `?fileName=...`

**Respuesta**: Archivo PDF (download).

---

### POST /instructor/sessions/:id/invalidate

**Auth**: trainingAuth, role INSTRUCTOR o ADMIN_TRAINING

**Body**: `{ reason: string, confirm: "ENTENDIDO" }`

**Validación**: `reason` ≥ 20 caracteres, `confirm` exacto "ENTENDIDO".

**Respuesta**: `{ success: true }`

**Audit**: `SESSION_INVALIDATED`

---

## Admin (ADMIN_TRAINING only)

### GET /admin/vehicles

**Respuesta**: `{ vehicles: [{ id, identifier, name }] }`

---

### GET /admin/kiosks

**Respuesta**: `{ kiosks: [{ id, kioskCode, vehicleId, vehicle, active, lastSeenAt, createdAt }] }`

---

### POST /admin/kiosks

**Body**: `{ kioskCode: string, vehicleId: string (UUID) }`

**Respuesta**: `{ kiosk: {...} }`

---

### PUT /admin/kiosks/:id

**Body**: `{ active?: boolean }`

**Respuesta**: `{ kiosk: {...} }`

---

### POST /admin/kiosks/:id/repair

**Body**: `{ vehicleId: string (UUID), pin: string }`

**Respuesta**: `{ success: true }`

**Audit**: `KIOSK_REPAIRED`

---

### GET /admin/routes

**Respuesta**: `{ routes: [{ id, code, name, description, order, active, vehicleId, vehicle, routeUrl, geometry, ... }] }`

---

### POST /admin/routes

**Body**: `{ code: string, name: string, description?: string, order?: int, vehicleId?: string, routeUrl?: string, kmzBase64?: string }`

**Respuesta**: `{ route: {...} }`

---

### PUT /admin/routes/:id

**Body**: mismos campos que POST (todos opcionales).

**Respuesta**: `{ route: {...} }`

---

### DELETE /admin/routes/:id

**Respuesta**: `{ success: true }` (soft delete: active=false)

---

### GET /admin/users

**Respuesta**: `{ users: [{ id, identifier, displayName, role, defaultVehicleId, defaultVehicle }] }`

---

### POST /admin/users

**Body**: `{ identifier: string, displayName: string, role: ALUMNO | INSTRUCTOR | ADMIN_TRAINING, defaultVehicleId?: string (UUID) | null }`

**Respuesta**: `{ user: {...} }`

---

### PUT /admin/users/:id

**Body**: `{ displayName?: string, role?: ALUMNO | INSTRUCTOR | ADMIN_TRAINING, active?: boolean, defaultVehicleId?: string (UUID) | null }` (todos opcionales)

**Respuesta**: `{ user: {...} }`

---

### PUT /admin/users/:id/vehicle

**Body**: `{ vehicleId?: string (UUID) | null }`

**Respuesta**: `{ success: true }`

---

### GET /admin/rfid

**Respuesta**: `{ cards: [{ id, uid, trainingUserId, active, TrainingUser }] }`

---

### POST /admin/rfid

**Body**: `{ uid: string, trainingUserId: string (UUID) }`

**Respuesta**: `{ card: {...} }`

---

### DELETE /admin/rfid/:id

**Respuesta**: `{ success: true }` (soft delete: active=false)

---

### GET /admin/sessions/unassigned

**Query**: `?page=1&limit=50`

**Respuesta**: `{ items: [...], total, page, limit }`

---

### POST /admin/sessions/:id/assign

**Body**: `{ routeId: string (UUID), studentId: string (UUID) }`

**Respuesta**: `{ success: true }`

**Audit**: `SESSION_ASSIGNED`

---

### POST /admin/sessions/:id/reprocess

**Condición**: Solo si trainingStatus IN (ERROR, FINISHED).

**Respuesta**: `{ success: true, trainingStatus }`

**Audit**: `REPROCESS_REQUESTED`

---

### POST /admin/sessions/:id/validate

**Condición**: Solo si trainingStatus = INVALIDATED.

**Respuesta**: `{ success: true, trainingStatus }`

**Audit**: `SESSION_VALIDATED`

---

### GET /admin/audit-log

**Query**: `?page=1&limit=50&sessionId=...`

**Respuesta**: `{ items: [...], total, page, limit }`

---

### GET /admin/exam-config

**Query**: `?routeId=...`

**Respuesta**: Configuración de examen (global o por ruta).

---

### PUT /admin/exam-config

**Body**: `{ trainingRouteId?: string, maxStabilityLeve?: int, maxStabilityModerada?: int, maxStabilityGrave?: int, maxSpeedLeveSeconds?: int, maxSpeedModeradaSeconds?: int, maxSpeedGraveSeconds?: int }`

**Respuesta**: `{ success: true }`

---

### POST /admin/upload

**Content-Type**: `multipart/form-data`

**Fields**: `GPS` (max 20), `ESTABILIDAD` (max 20), `ROTATIVO` (max 20)

**Límite**: 100 MB por archivo.

---

## Códigos de error

| Código | Significado |
|--------|-------------|
| 400 | Parámetros inválidos (validación Zod), confirm ≠ ENTENDIDO |
| 401 | No autenticado, token inválido |
| 403 | Rol insuficiente, PIN incorrecto |
| 404 | Recurso no encontrado, endpoint dev-login con flag OFF |
| 429 | Rate limit excedido (auth endpoints) |
| 500 | Error interno |
