# Training Module — API Reference

Base: `/api/training`

Headers para rutas protegidas: `Authorization: Bearer <training_token>`

---

## Público

### GET /health

**Respuesta**: `{ ok: true }`

---

## Auth

### POST /auth/rfid

**Body**: `{ uid: string }`

**Respuesta OK**: `{ token, me: { id, role, organizationId, identifier, displayName }, routes: [...] }`

**Audit**: `RFID_LOGIN_OK` o `RFID_LOGIN_FAIL`

---

### POST /auth/dev-login

**Solo si `TRAINING_DEV_LOGIN=true`**. Si flag OFF → endpoint no montado (404).

**Body**: `{ identifier: string }`

**Respuesta OK**: igual que rfid.

**Audit**: `DEV_LOGIN_USED`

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

### GET /student/vehicles

**Auth**: trainingAuth, role ALUMNO

**Respuesta**: `{ vehicles: [{ id, identifier, name }] }`

---

### POST /student/sessions/start

**Auth**: trainingAuth, role ALUMNO

**Body**: `{ routeId: string, vehicleId: string }`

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

## Instructor (INSTRUCTOR, ADMIN_TRAINING)

### GET /instructor/students

**Auth**: trainingAuth, role INSTRUCTOR o ADMIN_TRAINING

**Respuesta**: `{ students: [{ id, identifier, displayName, sessionCount }] }`

---

### GET /instructor/students/:id

**Auth**: trainingAuth, role INSTRUCTOR o ADMIN_TRAINING

**Respuesta**: `{ id, identifier, displayName, sessions: [{ id, trainingRouteId, trainingRouteCode, trainingRouteName, trainingStatus, startTime, endTime, hasMetrics }] }`

---

### GET /instructor/sessions/:id/summary

**Auth**: trainingAuth, role INSTRUCTOR o ADMIN_TRAINING

**Respuesta**: `{ sessionId, trainingRouteCode, trainingRouteName, trainingStatus, studentIdentifier, studentDisplayName, startTime, endTime, stabilityBySeverity, speedViolationCount, speedOverLimitSecondsApprox, speedIsApprox, hasMetrics }`

---

### POST /instructor/sessions/:id/pdf

**Auth**: trainingAuth, role INSTRUCTOR o ADMIN_TRAINING

**Respuesta**: `{ success: true, fileName, size, downloadUrl }`

**Audit**: `PDF_GENERATED`

---

### GET /instructor/sessions/:id/pdf/download?fileName=...

**Auth**: trainingAuth, role INSTRUCTOR o ADMIN_TRAINING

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

### POST /admin/sessions/:id/reprocess

**Auth**: trainingAuth, role ADMIN_TRAINING

**Condición**: Solo si trainingStatus IN (ERROR, FINISHED).

**Respuesta**: `{ success: true, trainingStatus }`

**Audit**: `REPROCESS_REQUESTED`

---

### GET /admin/audit-log

**Auth**: trainingAuth, role ADMIN_TRAINING

**Query**: `?page=1&limit=50&sessionId=...`

**Respuesta**: `{ items: [...], total, page, limit }`

---

## Códigos de error

| Código | Significado |
|--------|-------------|
| 400 | Parámetros inválidos, confirm distinto de ENTENDIDO |
| 401 | No autenticado, token inválido |
| 403 | Rol insuficiente |
| 404 | Recurso no encontrado, endpoint dev-login con flag OFF |
