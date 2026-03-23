# Auditoría de flujos del módulo Training

**Fecha:** 2026-02-26  
**Objetivo:** Mapa de flujos, endpoints y checklist de filtrado por organización.

---

## 1. Mapa de endpoints y roles

| Método | Ruta | Controlador | Rol | Filtro org |
|--------|------|-------------|-----|------------|
| GET | `/health` | authController.health | Público | N/A |
| POST | `/auth/start` | authController.kioskStart | Público | Por kiosk |
| POST | `/auth/rfid` | authController.rfidLogin | Público | Por tarjeta→usuario |
| POST | `/auth/dev-login` | authController.devLogin | Público (dev) | Por kiosk |
| GET | `/me` | authController.me | Cualquiera | ✅ req.trainingOrgId |
| **Student** | | | | |
| GET | `/student/routes` | studentController.getRoutes | ALUMNO | ✅ orgId |
| POST | `/student/sessions/start` | studentController.startSession | ALUMNO | ✅ orgId |
| POST | `/student/sessions/:id/finish` | studentController.finishSession | ALUMNO | ✅ orgId |
| **Session data** | | | | |
| GET | `/sessions/:id/gps-track` | sessionDataController.getGpsTrack | INSTRUCTOR, ADMIN | ✅ orgId |
| GET | `/sessions/:id/metrics` | sessionDataController.getMetrics | INSTRUCTOR, ADMIN | ✅ orgId |
| GET | `/sessions/:id/events` | sessionDataController.getSessionEvents | INSTRUCTOR, ADMIN | ✅ orgId |
| **Instructor** | | | | |
| GET | `/instructor/students` | instructorController.getStudents | INSTRUCTOR, ADMIN | ✅ orgId |
| GET | `/instructor/students/:id` | instructorController.getStudentDetail | INSTRUCTOR, ADMIN | ✅ orgId |
| GET | `/instructor/sessions` | instructorController.getSessionsList | INSTRUCTOR, ADMIN | ✅ orgId |
| GET | `/instructor/sessions/:id/summary` | instructorController.getSessionSummary | INSTRUCTOR, ADMIN | ✅ orgId |
| POST | `/instructor/sessions/:id/pdf` | instructorController.generateSessionPDF | INSTRUCTOR, ADMIN | ✅ orgId |
| GET | `/instructor/sessions/:id/pdf/download` | instructorController.downloadSessionPDF | INSTRUCTOR, ADMIN | ✅ orgId |
| POST | `/instructor/sessions/:id/invalidate` | instructorController.invalidateSession | INSTRUCTOR, ADMIN | ✅ orgId |
| **Admin** | | | | |
| GET | `/admin/vehicles` | adminController.getVehicles | ADMIN_TRAINING | ✅ orgId |
| GET | `/admin/kiosks` | adminController.getKiosks | ADMIN_TRAINING | ✅ orgId |
| POST | `/admin/kiosks` | adminController.createKiosk | ADMIN_TRAINING | ✅ orgId |
| PUT | `/admin/kiosks/:id` | adminController.updateKiosk | ADMIN_TRAINING | ✅ orgId |
| POST | `/admin/kiosks/:id/repair` | adminController.repairKiosk | ADMIN_TRAINING | ✅ orgId |
| GET | `/admin/routes` | adminController.getRoutes | ADMIN_TRAINING | ✅ orgId |
| POST | `/admin/routes` | adminController.createRoute | ADMIN_TRAINING | ✅ orgId |
| PUT | `/admin/routes/:id` | adminController.updateRoute | ADMIN_TRAINING | ✅ orgId |
| DELETE | `/admin/routes/:id` | adminController.deleteRoute | ADMIN_TRAINING | ✅ orgId |
| GET | `/admin/users` | adminController.getUsers | ADMIN_TRAINING | ✅ orgId |
| POST | `/admin/users` | adminController.createUser | ADMIN_TRAINING | ✅ orgId |
| PUT | `/admin/users/:id` | adminController.updateUser | ADMIN_TRAINING | ✅ orgId |
| PUT | `/admin/users/:id/vehicle` | adminController.updateUserVehicle | ADMIN_TRAINING | ✅ orgId (updateMany) |
| GET | `/admin/rfid` | adminController.getRfid | ADMIN_TRAINING | ✅ orgId |
| POST | `/admin/rfid` | adminController.createRfid | ADMIN_TRAINING | ✅ orgId |
| DELETE | `/admin/rfid/:id` | adminController.deleteRfid | ADMIN_TRAINING | ✅ orgId (TrainingUser) |
| GET | `/admin/sessions/unassigned` | adminController.getUnassignedSessions | ADMIN_TRAINING | ✅ orgId |
| POST | `/admin/sessions/:id/assign` | adminController.assignSession | ADMIN_TRAINING | ✅ orgId |
| POST | `/admin/sessions/:id/reprocess` | adminController.reprocessSession | ADMIN_TRAINING | ✅ orgId |
| POST | `/admin/sessions/:id/validate` | adminController.validateSession | ADMIN_TRAINING | ✅ orgId |
| GET | `/admin/audit-log` | adminController.getAuditLog | ADMIN_TRAINING | ✅ orgId |
| POST | `/admin/upload` | uploadController.uploadFiles | ADMIN_TRAINING | ✅ orgId |

---

## 2. Flujos detallados

### 2.1 Rutas para alumnos

**Flujo:** Alumno inicia sesión (RFID o dev) → ve rutas disponibles → selecciona ruta → inicia sesión de conducción.

| Paso | Endpoint | Filtro org | Notas |
|------|----------|------------|-------|
| 1. Login | POST `/auth/rfid` o `/auth/dev-login` | Tarjeta/usuario tiene organizationId | ✅ |
| 2. Rutas | GET `/student/routes` | `TrainingService.getRoutesForStudent(orgId, studentId)` | ✅ Rutas por org |
| 3. Iniciar | POST `/student/sessions/start` | `startSession(orgId, studentId, routeId)` | ✅ |
| 4. Finalizar | POST `/student/sessions/:id/finish` | `finishSession(orgId, studentId, id)` | ✅ |

**Posible causa de "alumnos no ven rutas":** Rutas solo existen para la org de formación (seed). Si el alumno está en otra org (ej. CMadrid), no verá rutas. Verificar que existan rutas con `organizationId` del alumno.

---

### 2.2 Subida manual → Sin asignar

**Flujo:** Admin sube archivos → UnifiedFileProcessorV2 con `trainingMode: true` → sesiones `type: TRAINING`, `trainingStatus: UNASSIGNED` → aparecen en GET unassigned → Admin asigna ruta + alumno.

| Paso | Endpoint/Componente | Filtro org | Notas |
|------|---------------------|------------|-------|
| 1. Subir | POST `/admin/upload` | `orgId = req.trainingOrgId` | ✅ |
| 2. Procesar | UnifiedFileProcessorV2.guardarSesion | `organizationId` en create | ✅ |
| 3. Listar | GET `/admin/sessions/unassigned` | `organizationId: orgId` | ✅ |
| 4. Asignar | POST `/admin/sessions/:id/assign` | Session, route, student validados por org | ✅ |

**Corrección aplicada (2026-02-26):** Subida manual ahora usa `trainingMode: true` → sesiones TRAINING UNASSIGNED visibles en Sin asignar.

---

### 2.3 Tarjetas RFID

**Flujo:** Admin lista tarjetas → crea/revoca. Alumno pasa tarjeta en kiosk → login.

| Paso | Endpoint | Filtro org | Notas |
|------|----------|------------|-------|
| 1. Listar | GET `/admin/rfid` | `TrainingUser.organizationId = orgId` | ✅ |
| 2. Crear | POST `/admin/rfid` | `trainingUserId` debe ser de la org | ✅ |
| 3. Revocar | DELETE `/admin/rfid/:id` | ⚠️ No valida que la tarjeta sea de la org | Ver hallazgos |
| 4. Login | POST `/auth/rfid` | Tarjeta → usuario → org implícita | ✅ |

---

### 2.4 Detalle de sesión (métricas)

**Flujo:** Instructor/Admin abre detalle de sesión → ve excesos, incidencias, km.

| Paso | Endpoint | Filtro org | Notas |
|------|----------|------------|-------|
| 1. Resumen | GET `/instructor/sessions/:id/summary` | `getSessionSummary(orgId, id)` | ✅ Incluye UNASSIGNED |
| 2. GPS | GET `/sessions/:id/gps-track` | Verifica `session.organizationId === orgId` | ✅ |
| 3. Métricas | GET `/sessions/:id/metrics` | Verifica `session.organizationId === orgId` | ✅ |

**Nota:** Desde 2026-02-26, sesiones UNASSIGNED también devuelven resumen, GPS y métricas. PDF e invalidar funcionan para UNASSIGNED.

---

## 3. Hallazgos (acciones pendientes)

### 3.1 Críticos (corregidos 2026-02-26)

| ID | Endpoint | Problema | Estado |
|----|----------|----------|--------|
| H1 | DELETE `/admin/rfid/:id` | No valida que la tarjeta pertenezca a la org. | ✅ Corregido: `updateMany` con `where: { id, TrainingUser: { organizationId: orgId } }` |
| H2 | PUT `/admin/users/:id/vehicle` | No valida que el usuario `id` pertenezca a la org. | ✅ Corregido: `updateMany` con `where: { id, organizationId: orgId }` |

### 3.2 Menores

| ID | Descripción | Estado |
|----|-------------|--------|
| H3 | Rutas vacías para alumnos | Ver `docs/training/SEED_RUTAS_ORG.md` – rutas deben crearse para cada org con alumnos. |
| H4 | getSessionSummary excluye UNASSIGNED | ✅ Corregido 2026-02-26: filtro relajado; sesiones UNASSIGNED muestran resumen. Botón "Ver" en AdminUnassignedPage. |

---

## 4. Checklist por flujo

### Rutas para alumnos
- [x] GET `/student/routes` filtra por `organizationId`
- [x] `getRoutesForStudent` usa `orgId` en TrainingRoute y Session
- [x] Documentado: `SEED_RUTAS_ORG.md` – rutas por org

### Subida manual
- [x] POST `/admin/upload` usa `req.trainingOrgId`
- [x] UnifiedFileProcessorV2 con `trainingMode: true` crea TRAINING UNASSIGNED
- [x] GET unassigned filtra por `organizationId`
- [x] POST assign valida session, route, student por org

### RFID
- [x] GET `/admin/rfid` filtra por `TrainingUser.organizationId`
- [x] POST create valida `trainingUserId` en la org
- [x] DELETE valida que la tarjeta sea de la org (H1 corregido)

### Detalle sesión
- [x] GET summary filtra por org (incluye UNASSIGNED desde 2026-02-26)
- [x] sessionDataController verifica `session.organizationId === orgId`
- [x] Frontend muestra excesos, incidencias, km
- [x] AdminUnassignedPage: botón "Ver" para ver detalle antes de asignar

### Admin usuarios
- [x] PUT `/admin/users/:id/vehicle` valida org del usuario (H2 corregido)

---

## 5. Fuente de organizationId

- **Middleware:** `trainingAuth` asigna `req.trainingOrgId = user.organizationId` desde `TrainingUser`.
- **Token JWT:** Contiene `organizationId` pero se revalida contra BD en cada request.
- **Controladores:** Todos usan `req.trainingOrgId` (no `decoded.organizationId`).

---

## 6. Referencias

- `backend/src/routes/training.ts` – Rutas
- `backend/src/middleware/trainingAuth.ts` – Auth y `trainingOrgId`
- `backend/src/services/TrainingService.ts` – Lógica de negocio
- `docs/plans/2026-02-26-training-audit-validation-tests-plan.md` – Plan de fases
