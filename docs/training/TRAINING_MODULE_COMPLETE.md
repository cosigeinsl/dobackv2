# DobackSoft — Módulo Training — Documentación Completa

Documento único de referencia del módulo Training desde cero. Incluye arquitectura, schema, API, flujos, configuración y QA.

---

## 1. Estado de migraciones

**Migración Training aplicada:** Sí. El schema está actualizado.

```bash
npx prisma migrate status --schema=prisma/schema.prisma
# Database schema is up to date!
```

**Migración principal:** `20260226200000_training_kiosk`

- Crea tabla `TrainingKiosk`
- Añade valores al enum `TrainingAuditAction`: `KIOSK_REPAIRED`, `MANUAL_UPLOAD_USED`, `AMBIGUOUS_MATCH`
- Añade columna `trainingKioskCode` a `Session`

---

## 2. Arquitectura general

Training es un módulo **aislado** de la app principal DobackSoft:

- Autenticación propia (JWT `training_token`)
- Rutas bajo `/training/*`
- API bajo `/api/training/*`
- Sin menú ni layout de la app principal
- Filtrado estricto por `organizationId`

```mermaid
flowchart TB
    subgraph Frontend
        Kiosk[KioskPage]
        Student[StudentPage]
        Instructor[StudentsListPage]
        Admin[Admin Panel]
        Viewer[TrainingViewerPage]
        Comparator[TrainingComparatorPage]
    end
    
    subgraph Backend
        Auth[Auth: RFID / Dev / Kiosk Start]
        StudentAPI[Student API]
        InstructorAPI[Instructor API]
        AdminAPI[Admin API]
        SessionData[Session Data API]
    end
    
    subgraph DB
        TrainingKiosk[(TrainingKiosk)]
        TrainingUser[(TrainingUser)]
        TrainingRoute[(TrainingRoute)]
        Session[(Session)]
    end
    
    Kiosk --> Auth
    Student --> StudentAPI
    Instructor --> InstructorAPI
    Admin --> AdminAPI
    Viewer --> SessionData
    Comparator --> SessionData
    
    Auth --> TrainingKiosk
    StudentAPI --> Session
    AdminAPI --> TrainingRoute
```

---

## 3. Schema de base de datos

### 3.1 Modelos Training

| Modelo | Descripción |
|--------|-------------|
| `TrainingUser` | Usuarios del módulo (ALUMNO, INSTRUCTOR, ADMIN_TRAINING) |
| `TrainingRfidCard` | Tarjetas RFID asociadas a alumnos |
| `TrainingRoute` | Rutas de formación (R1–R20) con `routeUrl`, `geometry`, `kmzFileKey` |
| `TrainingKiosk` | Dispositivos tablet → vehículo (kioskCode único) |
| `TrainingAuditLog` | Auditoría de acciones Training |

### 3.2 Campos Training en Session

| Campo | Tipo | Descripción |
|-------|------|-------------|
| `trainingMetadata` | Json? | Metadatos adicionales |
| `trainingRouteId` | String? | FK TrainingRoute |
| `trainingStudentId` | String? | FK TrainingUser |
| `trainingStatus` | TrainingStatus? | RUNNING, FINISHED, PROCESSED, ERROR, INVALIDATED, UNASSIGNED |
| `trainingInvalidatedAt` | DateTime? | Fecha de invalidación |
| `trainingInvalidatedById` | String? | Usuario que invalidó |
| `trainingInvalidationReason` | String? | Motivo (≥20 caracteres) |
| `trainingKioskCode` | String? | Kiosk que inició la sesión |

### 3.3 Enums

**TrainingRole:** `ALUMNO` | `INSTRUCTOR` | `ADMIN_TRAINING`

**TrainingStatus:** `RUNNING` | `FINISHED` | `PROCESSED` | `ERROR` | `INVALIDATED` | `UNASSIGNED`

**TrainingAuditAction:** `RFID_LOGIN_OK`, `RFID_LOGIN_FAIL`, `DEV_LOGIN_USED`, `SESSION_START`, `SESSION_FINISH`, `SESSION_PROCESSED`, `SESSION_ERROR`, `SESSION_ALREADY_PROCESSED`, `PDF_GENERATED`, `SESSION_INVALIDATED`, `SESSION_UNASSIGNED`, `SESSION_ASSIGNED`, `SESSION_AUTO_INVALIDATED`, `REPROCESS_REQUESTED`, `KIOSK_REPAIRED`, `MANUAL_UPLOAD_USED`, `AMBIGUOUS_MATCH`

---

## 4. API Backend

Base: `/api/training`

### 4.1 Públicas (sin auth)

| Método | Ruta | Descripción |
|--------|------|-------------|
| GET | `/health` | Health check |
| POST | `/auth/start` | `{ kioskCode }` → `{ vehicleId, organizationId, kioskCode }` |
| POST | `/auth/rfid` | `{ uid, kioskCode? }` → token + me + routes + kioskVehicleId |
| POST | `/auth/dev-login` | `{ identifier, kioskCode? }` (solo si `TRAINING_DEV_LOGIN=true`) |

### 4.2 Protegidas (Bearer token)

**Alumno (ALUMNO):**

| Método | Ruta | Descripción |
|--------|------|-------------|
| GET | `/me` | Usuario actual |
| GET | `/student/routes` | Rutas con estado por sesión |
| POST | `/student/sessions/start` | `{ routeId, kioskVehicleId?, kioskCode? }` |
| POST | `/student/sessions/:id/finish` | Finalizar sesión |

**Instructor (INSTRUCTOR, ADMIN_TRAINING):**

| Método | Ruta | Descripción |
|--------|------|-------------|
| GET | `/instructor/students` | Lista alumnos |
| GET | `/instructor/students/:id` | Detalle alumno + sesiones |
| GET | `/instructor/sessions/:id/summary` | Resumen sesión |
| POST | `/instructor/sessions/:id/pdf` | Generar PDF |
| GET | `/instructor/sessions/:id/pdf/download` | Descargar PDF |
| POST | `/instructor/sessions/:id/invalidate` | Invalidar sesión |

**Datos de sesión (INSTRUCTOR, ADMIN_TRAINING):**

| Método | Ruta | Descripción |
|--------|------|-------------|
| GET | `/sessions/:id/gps-track` | Track GPS (muestreo si >10k puntos) |
| GET | `/sessions/:id/metrics` | Métricas de sesión |

**Admin (ADMIN_TRAINING):**

| Método | Ruta | Descripción |
|--------|------|-------------|
| GET | `/admin/vehicles` | Vehículos de la org |
| GET | `/admin/kiosks` | Lista kiosks |
| POST | `/admin/kiosks` | Crear kiosk |
| PUT | `/admin/kiosks/:id` | Actualizar kiosk |
| POST | `/admin/kiosks/:id/repair` | Re-pair kiosk (body: `vehicleId`, `pin`) |
| GET | `/admin/routes` | Rutas |
| POST | `/admin/routes` | Crear ruta |
| PUT | `/admin/routes/:id` | Actualizar ruta |
| DELETE | `/admin/routes/:id` | Desactivar ruta |
| GET | `/admin/users` | Usuarios Training |
| PUT | `/admin/users/:id/vehicle` | Asignar vehículo por defecto |
| GET | `/admin/rfid` | Tarjetas RFID |
| POST | `/admin/rfid` | Crear RFID |
| DELETE | `/admin/rfid/:id` | Desactivar RFID |
| GET | `/admin/sessions/unassigned` | Sesiones UNASSIGNED |
| POST | `/admin/sessions/:id/assign` | Asignar sesión (routeId, studentId) |
| POST | `/admin/sessions/:id/reprocess` | Reprocesar sesión |
| GET | `/admin/audit-log` | Log de auditoría |
| POST | `/admin/upload` | Subida manual (multipart: GPS, ESTABILIDAD, ROTATIVO) |

---

## 5. Rutas Frontend

Todas bajo `/training`, con `TrainingLayout` y `TrainingAuthProvider`.

| Ruta | Página | Roles |
|------|--------|-------|
| `/training` | Redirect → kiosk | — |
| `/training/kiosk` | KioskPage | Público (login) |
| `/training/student` | StudentPage | ALUMNO |
| `/training/instructor/students` | StudentsListPage | INSTRUCTOR, ADMIN_TRAINING |
| `/training/instructor/students/:id` | StudentDetailPage | INSTRUCTOR, ADMIN_TRAINING |
| `/training/instructor/sessions/:id` | SessionDetailPage | INSTRUCTOR, ADMIN_TRAINING |
| `/training/viewer/:sessionId` | TrainingViewerPage | INSTRUCTOR, ADMIN_TRAINING |
| `/training/comparator` | TrainingComparatorPage | INSTRUCTOR, ADMIN_TRAINING |
| `/training/admin` | Redirect → routes | ADMIN_TRAINING |
| `/training/admin/routes` | AdminRoutesPage | ADMIN_TRAINING |
| `/training/admin/rfid` | AdminRfidPage | ADMIN_TRAINING |
| `/training/admin/kiosks` | AdminKiosksPage | ADMIN_TRAINING |
| `/training/admin/sessions/unassigned` | AdminUnassignedPage | ADMIN_TRAINING |
| `/training/admin/subida-manual` | AdminUploadPage | ADMIN_TRAINING |
| `/training/admin/audit-log` | AuditLogPage | ADMIN_TRAINING |

---

## 6. Flujos principales

### 6.1 Flujo alumno (tablet en vehículo)

1. **Kiosk:** Tablet con `VITE_TRAINING_KIOSK_CODE=KIOSK_07` (o sin código en dev).
2. **Start:** Al cargar, `POST /auth/start` con `kioskCode` → obtiene `vehicleId`, `organizationId`.
3. **Login:** RFID (`uid`) o dev (`identifier`). Se envía `kioskCode` si existe.
4. **Respuesta:** `token`, `me`, `kioskVehicleId`, `kioskCode`, `routes`.
5. **StudentPage:** Grid de rutas. Solo puede iniciar si no hay RUNNING.
6. **Iniciar ruta:** Click en ruta PENDING → `POST /student/sessions/start` con `routeId`, `kioskVehicleId`, `kioskCode`.
7. **En curso:** Botón "Abrir navegación" (routeUrl o Google Maps), botón "Finalizar".
8. **Finalizar:** `POST /student/sessions/:id/finish`. Si vehículo activo → error "Apague el vehículo para cerrar sesión".
9. **Post-finalizar:** Mensaje "Apaga el vehículo para terminar ruta y sesión. Los datos se procesarán automáticamente."
10. **Logout:** Deshabilitado si hay sesión RUNNING. Solo power-cycle (apagar/encender).

### 6.2 Flujo kiosk (producción)

- Cada tablet tiene `VITE_TRAINING_KIOSK_CODE` fijo (MDM).
- `TrainingKiosk` asocia `kioskCode` → `vehicleId` + `organizationId`.
- El alumno nunca ve ni elige vehículo.
- Re-pair: `/training/admin/kiosks` → Re-pair con PIN (`TRAINING_ADMIN_PIN`).

### 6.3 Máquina de estados (sesión)

```
RUNNING → finishSession → FINISHED (nunca directo a PROCESSED)
FINISHED → ingesta completa → PROCESSED
* → error procesamiento → ERROR
RUNNING/FINISHED/PROCESSED → invalidate → INVALIDATED (irreversible)
```

- **INVALIDATED:** No se puede cambiar a otro estado.
- **PROCESSED:** Solo ADMIN_TRAINING puede invalidar.

### 6.4 Correlación automática (ingesta)

- Archivos diarios: `DOBACK777`, `Sesión:1`, etc.
- Matching: `vehicleId` (desde kiosk o ruta), ventana temporal ±5 min (`TRAINING_TIME_TOLERANCE_MINUTES`).
- Si 0 match → UNASSIGNED.
- Si 1 match → OK.
- Si >1 match → AMBIGUOUS_MATCH (audit).

---

## 7. Configuración

### 7.1 Variables de entorno (backend)

| Variable | Default | Descripción |
|---------|---------|-------------|
| `TRAINING_DEV_LOGIN` | `false` | Habilita login por identifier (dev) |
| `TRAINING_TIME_TOLERANCE_MINUTES` | `5` | Tolerancia matching temporal (min) |
| `TRAINING_ENGINE_ACTIVE_MINUTES` | `10` | Minutos para considerar motor activo |
| `TRAINING_MIN_DISTANCE_METERS` | `500` | Distancia mínima para validar sesión |
| `TRAINING_ADMIN_PIN` | — | PIN para re-pair kiosk |

### 7.2 Variables de entorno (frontend)

| Variable | Descripción |
|---------|-------------|
| `VITE_TRAINING_KIOSK_CODE` | Código del kiosk (producción) |
| `VITE_TRAINING_DEV_LOGIN` | `true` para mostrar modo pruebas en KioskPage |

### 7.3 Ejemplo `.env` (desarrollo)

```env
# Backend
TRAINING_DEV_LOGIN=true
TRAINING_ADMIN_PIN=1234

# Frontend (opcional, para kiosk fijo)
# VITE_TRAINING_KIOSK_CODE=KIOSK_01
# VITE_TRAINING_DEV_LOGIN=true
```

---

## 8. Aislamiento por organización

- Todas las queries filtran por `organizationId` del token (`req.trainingOrgId`).
- `sessionDataController`: si `session.organizationId !== req.trainingUser.organizationId` → 403.
- Visor y comparador usan solo `TrainingLayout`; no cargan menú de la app principal.
- Rutas, vehículos, usuarios, sesiones, audit log: siempre scoped por org.

---

## 9. Seed de datos

Ejecutar:

```powershell
Set-Location "C:\Users\Cosigein SL\Desktop\DobackSoft\backend"
npx prisma db seed
```

Crea (org Demo/Formación):

- Rutas R1–R20
- Instructor: `instructor-1`
- Admin: `admin-training-1`
- Alumnos: `167`, `102`
- RFID dummy: `dummy-rfid-167`, `dummy-rfid-102`
- Vehículo formación: `TRAIN-01-*`
- Kiosks: `KIOSK_01`, `KIOSK_02` (asignados al vehículo formación)

---

## 10. Archivos principales

### Backend

| Archivo | Descripción |
|---------|-------------|
| `backend/src/routes/training.ts` | Rutas API |
| `backend/src/middleware/trainingAuth.ts` | JWT Training |
| `backend/src/controllers/training/authController.ts` | kioskStart, rfidLogin, devLogin |
| `backend/src/controllers/training/studentController.ts` | getRoutes, startSession, finishSession |
| `backend/src/controllers/training/instructorController.ts` | students, session summary, PDF, invalidate |
| `backend/src/controllers/training/adminController.ts` | kiosks, routes, users, RFID, sessions, audit |
| `backend/src/controllers/training/uploadController.ts` | Subida manual |
| `backend/src/controllers/training/sessionDataController.ts` | GPS track, métricas |
| `backend/src/services/TrainingService.ts` | Lógica de negocio |

### Frontend

| Archivo | Descripción |
|---------|-------------|
| `frontend/src/contexts/TrainingAuthContext.tsx` | Auth Training, kioskVehicleId, kioskCode |
| `frontend/src/pages/training/KioskPage.tsx` | Login RFID / dev |
| `frontend/src/pages/training/StudentPage.tsx` | Grid rutas, iniciar/finalizar |
| `frontend/src/pages/training/TrainingLayout.tsx` | Layout Training |
| `frontend/src/pages/training/instructor/StudentsListPage.tsx` | Lista alumnos |
| `frontend/src/pages/training/instructor/StudentDetailPage.tsx` | Detalle alumno + sesiones |
| `frontend/src/pages/training/instructor/SessionDetailPage.tsx` | Detalle sesión |
| `frontend/src/pages/training/TrainingSessionViewer.tsx` | Visor mapa + métricas |
| `frontend/src/pages/training/TrainingSessionComparator.tsx` | Comparador sesiones |
| `frontend/src/pages/training/admin/*` | Admin: rutas, RFID, kiosks, unassigned, subida, audit |

---

## 11. QA — Validaciones obligatorias

Antes de merge:

- [ ] T1: Alumno no puede seleccionar vehículo
- [ ] T2: No se muestran vehículos de otra org
- [ ] T3: Visor no carga menú principal
- [ ] T4: No hay 2 RUNNING para mismo alumno
- [ ] T5: INVALIDATED no se puede cambiar
- [ ] T6: Subida manual registra MANUAL_UPLOAD_USED
- [ ] T7: Sin scroll horizontal
- [ ] T8: Cross-org → 403 en sessionDataController

---

## 12. Inicio del sistema

Usar `iniciar.ps1` (no iniciar backend/frontend manualmente).

- Backend: puerto 9998
- Frontend: puerto 5174
- Training: `http://localhost:5174/training`

---

*Documento generado para DobackSoft Training Module. Última actualización: 2026-02-26.*
