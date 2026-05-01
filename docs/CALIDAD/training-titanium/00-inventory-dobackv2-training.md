# Inventario training submodule (dobackv2)

> Producido como insumo de la auditoría adversarial **training-titanium**.
> Fuente: exploración guiada por agente Explore + verificación cruzada con `docs/CALIDAD/AUDIT-v15-KARPATHY/wave2-T8-training.md`.
> NO es la verdad final. Pasa por el doble juicio (`02-cross-refutation.md`) antes de servir como base del blueprint.

---

## 1. Localización

- **Total**: 61 archivos en el árbol training (52 de código).
- Backend: 20 archivos bajo `backend/src/**/training**` (controllers, services, middleware, routes, types, schemas).
- Frontend: 30 páginas/componentes en `frontend/src/pages/training/**` + contexto `frontend/src/contexts/TrainingAuthContext.tsx`.
- Prisma: 10 modelos `Training*` + `SessionEvaluation` + `TrainingEvaluationRule` y 7 migraciones específicas.
- Tests: 2 suites (integración + unit) + `npm run test:training`.
- Scripts: 2 scripts diagnóstico.
- Docs: `docs/sistema/training.md`, `docs/CALIDAD/AUDIT-2026-04-13/T8-training.md`, `docs/CALIDAD/AUDIT-v15-KARPATHY/wave2-T8-training.md`.

## 2. Backend

**Montaje**: `/api/training/*` en `backend/src/routes/training.ts` (125 líneas).

### Controllers (≈2 482 LOC)

| Controller | LOC | Responsabilidad |
|---|---|---|
| `authController.ts` | 282 | kioskStart, rfidLogin, devLogin (solo no-prod), refreshToken, me |
| `adminController.ts` | 947 | 18 endpoints: vehicles, kiosks, routes, users, RFID, sessions unassigned, audit log, exam config |
| `instructorController.ts` | 370 | 10 endpoints: students, sessions, PDF, invalidación, override evaluación |
| `studentController.ts` | 181 | 4 endpoints: routes, history, start/finish session |
| `uploadController.ts` | 315 | CSV/TXT/BIN (GPS, ESTABILIDAD, ROTATIVO) |
| `sessionDataController.ts` | 193 | GPS track, metrics, eventos |
| `auditTrailController.ts` | 194 | Helper, no usado directamente en `routes.ts` |

### Servicios (`backend/src/services/training/`)

- `TrainingKioskService.ts` — resolución kiosko → vehículo → org.
- `TrainingRouteService.ts` — rutas, órdenes, geometrías KMZ.
- `RfidUidResolver.ts` — UID → TrainingUser.
- `DriverIdentityResolver.ts` — stub.
- `WebfleetDriverResolver.ts` — stub.
- `index.ts` — barrel.

### Middleware & Auth (`backend/src/middleware/trainingAuth.ts`, ≈120 LOC)

- `signTrainingToken(payload)` → JWT 2 h.
- `signTrainingRefreshToken(trainingUserId)` → JWT 24 h.
- `trainingAuth` — Bearer, popula `req.trainingUser`.
- `requireTrainingRole('ALUMNO'|'INSTRUCTOR'|'ADMIN_TRAINING')` — RBAC.

### Schemas (`backend/src/schemas/training.ts`)

Zod: `kioskStartSchema`, `rfidLoginSchema`, `devLoginSchema`.

## 3. Endpoints expuestos (47 únicos)

| Método | Ruta | Auth | Rol(es) | Descripción |
|---|---|---|---|---|
| GET | `/api/training/health` | ✗ | público | Health check |
| POST | `/api/training/auth/start` | ✗ | público | kioskCode → vehicleId+orgId |
| POST | `/api/training/auth/rfid` | ✗ | público | RFID UID → training_token |
| POST | `/api/training/auth/refresh` | ✗ | público | refresh_token → access_token |
| POST | `/api/training/auth/dev-login` | ✗ | público (dev only) | kioskCode + identifier (NO prod) |
| GET | `/api/training/me` | ✓ | ALUMNO/INSTRUCTOR/ADMIN_TRAINING | Perfil |
| GET | `/api/training/student/routes` | ✓ | ALUMNO | Rutas disponibles |
| GET | `/api/training/student/sessions` | ✓ | ALUMNO | Historial |
| POST | `/api/training/student/sessions/start` | ✓ | ALUMNO | Inicia sesión |
| POST | `/api/training/student/sessions/:id/finish` | ✓ | ALUMNO | Termina sesión |
| GET | `/api/training/sessions/:id/gps-track` | ✓ | INSTRUCTOR/ADMIN | Track GPS |
| GET | `/api/training/sessions/:id/metrics` | ✓ | INSTRUCTOR/ADMIN | Métricas |
| GET | `/api/training/sessions/:id/events` | ✓ | INSTRUCTOR/ADMIN | Eventos críticos |
| GET | `/api/training/instructor/students` | ✓ | INSTRUCTOR/ADMIN | Lista alumnos org |
| GET | `/api/training/instructor/students/:id` | ✓ | INSTRUCTOR/ADMIN | Detalle alumno |
| GET | `/api/training/instructor/sessions` | ✓ | INSTRUCTOR/ADMIN | Sesiones org |
| GET | `/api/training/instructor/sessions/:id/summary` | ✓ | INSTRUCTOR/ADMIN | Resumen sesión |
| GET | `/api/training/instructor/sessions/:id/exam-result` | ✓ | INSTRUCTOR/ADMIN | APTO/SUSPENSO |
| POST | `/api/training/instructor/sessions/:id/pdf` | ✓ | INSTRUCTOR/ADMIN | Genera PDF |
| GET | `/api/training/instructor/sessions/:id/pdf/download` | ✓ | INSTRUCTOR/ADMIN | Descarga PDF |
| POST | `/api/training/instructor/sessions/:id/invalidate` | ✓ | INSTRUCTOR/ADMIN | Invalida |
| POST | `/api/training/instructor/sessions/:id/evaluation-override` | ✓ | INSTRUCTOR/ADMIN | Override |
| GET | `/api/training/admin/vehicles` | ✓ | ADMIN | Vehículos |
| GET | `/api/training/admin/kiosks` | ✓ | ADMIN | Kioscos |
| POST | `/api/training/admin/kiosks` | ✓ | ADMIN | Crea kiosko |
| PUT | `/api/training/admin/kiosks/:id` | ✓ | ADMIN | Actualiza |
| POST | `/api/training/admin/kiosks/:id/repair` | ✓ | ADMIN | Repara (PIN) |
| GET | `/api/training/admin/routes` | ✓ | ADMIN | Rutas |
| POST | `/api/training/admin/routes` | ✓ | ADMIN | Crea |
| PUT | `/api/training/admin/routes/:id` | ✓ | ADMIN | Actualiza |
| DELETE | `/api/training/admin/routes/:id` | ✓ | ADMIN | Elimina |
| GET | `/api/training/admin/users` | ✓ | ADMIN | Usuarios |
| POST | `/api/training/admin/users` | ✓ | ADMIN | Crea |
| PUT | `/api/training/admin/users/:id` | ✓ | ADMIN | Actualiza |
| PUT | `/api/training/admin/users/:id/vehicle` | ✓ | ADMIN | Asigna vehículo default |
| GET | `/api/training/admin/rfid` | ✓ | ADMIN | Tarjetas |
| POST | `/api/training/admin/rfid` | ✓ | ADMIN | Asigna |
| DELETE | `/api/training/admin/rfid/:id` | ✓ | ADMIN | Desactiva |
| GET | `/api/training/admin/sessions/unassigned` | ✓ | ADMIN | Sesiones sin alumno |
| POST | `/api/training/admin/sessions/:id/assign` | ✓ | ADMIN | Asigna a alumno |
| POST | `/api/training/admin/sessions/:id/reprocess` | ✓ | ADMIN | Reprocesa |
| POST | `/api/training/admin/sessions/:id/validate` | ✓ | ADMIN | Valida |
| GET | `/api/training/admin/audit-log` | ✓ | ADMIN | Audit trail |
| GET | `/api/training/admin/exam-config` | ✓ | ADMIN | Umbrales examen |
| PUT | `/api/training/admin/exam-config` | ✓ | ADMIN | Actualiza umbrales |
| POST | `/api/training/admin/upload` | ✓ | ADMIN | Sube GPS/EST/ROT |

## 4. Modelos Prisma (dominio training)

Líneas ≈1221-2550 de `prisma/schema.prisma`.

1. **TrainingUser** — `id, organizationId, role (TrainingRole), displayName, identifier (UNIQUE per org), active, createdAt/updatedAt`. FK Organization, Vehicle (default), TrainingAuditLog, TrainingUploadLog, TrainingRfidCard, TrainingSession, SessionEvaluation. Índices org+role, org+active.
2. **TrainingRfidCard** — `id, uid (UNIQUE GLOBAL — no por org), trainingUserId, active, assignedAt/updatedAt`. FK TrainingUser onDelete Cascade.
3. **TrainingRoute** — `id, code, name, description, order, active, createdAt, organizationId, routeUrl, geometry (JSON), kmzFileKey, vehicleId, updatedAt`. Unique org+code. FK Organization, Vehicle, TrainingExamConfig, TrainingEvaluationRule, Session, TrainingSession.
4. **TrainingKiosk** — `id, kioskCode, vehicleId, organizationId, active, lastSeenAt, createdAt/updatedAt`. Unique org+kioskCode (código local). FK Vehicle onDelete Cascade.
5. **TrainingAuditLog** — `id, action (TrainingAuditAction), actorTrainingUserId, sessionId, metadata (JSON), createdAt, organizationId`. Índices action, sessionId, createdAt, org+createdAt.
6. **TrainingUploadLog** — `id, sessionId, organizationId, fileHash, fileName, fileType, uploadedBy, createdAt`. Unique sessionId+fileHash.
7. **TrainingExamConfig** — `id, organizationId, trainingRouteId (null = config global org), maxStabilityLeve/Moderada/Grave, maxSpeedLeve/Moderada/GraveSeconds, createdAt/updatedAt`. Unique org+trainingRouteId.
8. **TrainingSession** — puente Session↔training: `id, sessionId (UNIQUE → Session), studentId, routeId, organizationId, status (TrainingSessionStatus), startedAt, closedAt, identityMethod (TrainingIdentityMethod), webfleetDriverId, createdAt/updatedAt`. Cascade desde Session.
9. **SessionEvaluation** — `id, trainingSessionId, evaluatedAt, rulesVersion (int), rulesSnapshot (JSON inmutable), inputSnapshot (JSON), result (EvaluationResult), resultDetail (JSON), evaluatedBy (EvaluationSource), overriddenBy (FK TrainingUser nullable), overrideReason, createdAt`.
10. **TrainingEvaluationRule** — versión persistida: `id, organizationId, routeId nullable, version (int), effectiveDate, expiryDate, deprecated, maxStability*/maxSpeed*, createdBy, createdAt`. Snapshot automático ante cambio de TrainingExamConfig.

**Enums**: `TrainingRole {ALUMNO, INSTRUCTOR, ADMIN_TRAINING}`, `TrainingStatus`, `TrainingAuditAction` (20 valores), `TrainingSessionStatus {OPEN, RUNNING, CLOSED, EVALUATED, INVALIDATED}`, `TrainingIdentityMethod {RFID_UID, WEBFLEET_DRIVER}`, `EvaluationResult {APTO, SUSPENSO, PENDING}`, `EvaluationSource {AUTOMATIC, MANUAL_OVERRIDE, BACKFILL}`.

## 5. Frontend (30 archivos)

**Páginas core**: `KioskPage.tsx`, `StudentPage.tsx`, `TrainingViewerPage.tsx`, `TrainingSessionViewer.tsx`.

**Admin**: `AdminKiosksPage`, `AdminRoutesPage`, `AdminUsersPage`, `AdminRfidPage`, `AdminUploadPage`, `AdminUnassignedPage`, `AdminExamConfigPage`, `AdminComparatorPage`, `AuditLogPage`.

**Instructor**: `StudentsListPage`, `StudentDetailPage`, `SessionDetailPage`.

**Otros**: `components/PageHeader.tsx`, `fireSimulator/`, `layout/TrainingHeader.tsx`, `designTokens.ts`, `.interface-design/system.md`.

**Auth**: `frontend/src/contexts/TrainingAuthContext.tsx`.

**Endpoints en `frontend/src/config/api.ts`**: `TRAINING_ENDPOINTS.{HEALTH, AUTH_*, ME, STUDENT_*, INSTRUCTOR_*, ADMIN_*}`.

**Estilos**: `styles/training-layout.css`.

## 6. Tests

- `backend/src/__tests__/integration/training.integration.test.ts` — health, auth, RBAC por rol, lifecycle de sesión.
- `backend/src/__tests__/unit/trainingFilterDataPaths.test.ts`.
- `backend/src/types/trainingMetadata.test.ts`.
- Frontend Vitest sin tests específicos del módulo training (salvo infraestructura).
- Comando: `cd backend && npm run test:training` (con `pretest:training` = `scripts/migrate-test-db.js`).

## 7. Documentación

- `docs/sistema/training.md` — flujo, roles, umbrales, audit, seguridad.
- `docs/CALIDAD/AUDIT-2026-04-13/T8-training.md`.
- `docs/CALIDAD/AUDIT-v15-KARPATHY/wave2-T8-training.md` — auditoría detallada del aislamiento JWT, exclusión de KPIs, schema onDelete, RISK-08 PanelController.
- `scripts/audit-dobacksoft/agents/14-training.md` — agente.

## 8. Señales de duplicación con `cosigein/training` (Flask)

- Conceptos análogos en ambos lados: User, Session, Route, RfidCard, AuditLog, Kiosko, sesiones RUNNING→FINISHED→PROCESSED.
- Riesgos de drift detectados:
  1. Cambios en umbrales examen sólo en TS → Flask desincronizado.
  2. Nuevos `TrainingAuditAction` no reflejados en Flask.
  3. ¿Histórico de sesiones en ambas DBs? Migración parcial sin closure.
  4. `SessionEvaluation` con snapshot versionado **no existe** en Flask.
- Hipótesis a validar en Fase 2: Flask es el legacy en migración hacia el submódulo TS dentro de dobackv2; el iOS nuevo apunta al backend Flask aunque el TS es el "futuro".

## 9. Resumen ejecutivo

61 archivos · 47 endpoints en `/api/training/*` · JWT separado (2h + refresh 24h) · RBAC 3 roles · 10 modelos Prisma + 7 enums · 30 páginas frontend · 2 suites de test + suite de integración con DB de prueba. Aislamiento de KPIs ya verificado en v15-KARPATHY (filtros `type: { not: 'TRAINING' }` en 17 servicios) — RISK-08 (PanelController) era el gap pendiente. Duplicación funcional con repo Flask: probable migración inacabada que es justo lo que esta auditoría debe resolver con el blueprint titanium.
