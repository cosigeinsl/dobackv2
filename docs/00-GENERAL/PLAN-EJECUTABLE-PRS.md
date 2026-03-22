# PLAN EJECUTABLE — PRs Atómicos (DobackSoft V3)

**Fecha:** 6 feb 2026  
**Base:** VISION-COMPLETA-SISTEMA-SSOT-CTO.md + PLAN-CTO-6-MESES.md  
**Objetivo:** Lista de PRs atómicos por fase, con archivos exactos, diff resumido, verificación (curls/grep) y DoD, para implementación ordenada.

---

# GATE 0 (Día 1) — Contención inmediata

**Objetivo:** Cerrar todas las puertas sin auth y eliminar forja de token.  
**Criterio de éxito:** Ningún endpoint P0 accesible sin auth; ningún fallback `JWT_SECRET || 'secret'`.

---

## PR-G0-1 — Proteger `processing.ts` (P0 máximo)

**Riesgo:** Exposición y borrado masivo cross-org si este router se monta.

| Campo | Valor |
|-------|--------|
| **Archivos** | `backend/src/routes/processing.ts` |
| **Diff** | Al inicio del archivo: importar `authenticate` y `requireOrg`. Añadir `router.use(authenticate)` y `router.use(requireOrg)` antes de las rutas. En cada handler que haga queries a Prisma, añadir `where: { organizationId: req.orgId }` (o equivalente vía Vehicle → Organization). Para `POST /reset`, además restringir a role ADMIN y/o `NODE_ENV === 'development'`. |
| **Verificación curl** | Si `processing.ts` está montado: `curl -s -o /dev/null -w "%{http_code}" http://localhost:9998/api/processing/stats` → 401 sin token. Con token de org A, GET /api/processing/sessions debe devolver solo sesiones de org A. |
| **DoD grep** | `grep -n "router.get\|router.post" backend/src/routes/processing.ts | head -20` → todas las rutas deben estar después de un bloque que contenga `authenticate` y `requireOrg`. |

---

## PR-G0-2 — Blindar `create-superadmin` (P0)

| Campo | Valor |
|-------|--------|
| **Archivos** | `backend/src/routes/auth.ts` |
| **Diff** | Envolver el handler de `POST /create-superadmin` en condición: `if (process.env.NODE_ENV !== 'production' && req.headers['x-internal-secret'] === process.env.INTERNAL_SEED_SECRET) { ... } else { return res.status(404).json({ error: 'Not Found' }); }`. O eliminar la ruta y dejar solo en script de seed. Alternativa mínima: añadir `authenticate` + comprobar `req.user.role === 'ADMIN'` y que solo exista un superadmin (no crear si ya hay). |
| **Verificación curl** | `curl -s -o /dev/null -w "%{http_code}" -X POST http://localhost:9998/api/auth/create-superadmin` → 404 en prod o 401 sin token (según opción). |
| **DoD grep** | `grep -A2 "create-superadmin" backend/src/routes/auth.ts` → no debe ser accesible sin condición de entorno o sin auth. |

---

## PR-G0-3 — Blindar `create-test-organization` (P0)

| Campo | Valor |
|-------|--------|
| **Archivos** | `backend/src/routes/auth.ts` |
| **Diff** | Misma estrategia que G0-2: solo en desarrollo con secret o 404. O `authenticate` + role ADMIN. |
| **Verificación curl** | `curl -s -o /dev/null -w "%{http_code}" -X POST http://localhost:9998/api/auth/create-test-organization` → 404 o 401. |
| **DoD grep** | `grep -A2 "create-test-organization" backend/src/routes/auth.ts` → protegido. |

---

## PR-G0-4 — Eliminar forja de token en `requireAuth` (P0)

| Campo | Valor |
|-------|--------|
| **Archivos** | `backend/src/middleware/auth.ts` |
| **Diff** | En `requireAuth` (línea ~296): reemplazar `process.env.JWT_SECRET || 'secret'` por uso del mismo secret que `authenticate` (p. ej. `config.jwt.secret` desde `../config/env`). Si no existe config, hacer `throw new Error('JWT_SECRET required')` o llamar a `authenticate` en su lugar. Objetivo: cero fallback a string literal `'secret'`. |
| **Verificación** | Con `JWT_SECRET` sin definir en .env, arrancar backend debe fallar o requireAuth no aceptar tokens firmados con 'secret'. |
| **DoD grep** | `grep -r "JWT_SECRET || 'secret'" backend/src/` → 0 resultados (o solo en tests con comentario). |

---

## PR-G0-5 — upload-unified: usar `authenticate` en lugar de `requireAuth` (P0)

| Campo | Valor |
|-------|--------|
| **Archivos** | `backend/src/routes/upload-unified.ts` |
| **Diff** | Sustituir `requireAuth` por `authenticate`. Añadir `requireOrg` al router (o a las rutas que toquen datos por tenant). En `GET /unified/quality/:sessionId` asegurar que la query de sesión incluya `where: { organizationId: req.orgId }`. |
| **Verificación curl** | `curl -s -o /dev/null -w "%{http_code}" -X POST http://localhost:9998/api/upload-unified/unified -H "Authorization: Bearer invalid"` → 401. Con token válido de org A, quality de sesión de org B debe 403 o 404. |
| **DoD grep** | `grep "requireAuth\|authenticate" backend/src/routes/upload-unified.ts` → debe usar `authenticate` y `requireOrg`. |

---

## PR-G0-6 — Añadir `requireOrg` a `POST /api/clean-all-sessions` (P1)

| Campo | Valor |
|-------|--------|
| **Archivos** | `backend/src/routes/index.ts` |
| **Diff** | En la línea donde se define `router.post('/clean-all-sessions', ...)`, añadir `requireOrg` entre `authenticate` y el handler: `router.post('/clean-all-sessions', authenticate, requireOrg, async (req, res) => { ... })`. |
| **Verificación curl** | Request con token sin org (si existe ese caso) → 403. Request con token org A → solo borra sesiones de org A. |
| **DoD grep** | `grep -n "clean-all-sessions" backend/src/routes/index.ts` → la línea debe incluir `requireOrg`. |

---

## PR-G0-7 — Prohibir fallback a `req.query.organizationId` en export/search/stats (P1)

| Campo | Valor |
|-------|--------|
| **Archivos** | `backend/src/middleware/export.ts`, `backend/src/middleware/search.ts`, `backend/src/middleware/stats.ts` |
| **Diff** | En cada uno, eliminar el fallback `?? req.query.organizationId`. Dejar solo `(req as any).orgId ?? (req as any).user?.organizationId`. Si no hay orgId, no asignar; dejar que el handler o requireOrg devuelva 403. Opcional: usar solo `req.orgId` y documentar que estos middlewares deben ir después de requireOrg. |
| **Verificación** | Request con query `?organizationId=otra-org` sin ser ADMIN no debe devolver datos de otra org. |
| **DoD grep** | `grep -n "req.query.organizationId" backend/src/middleware/export.ts backend/src/middleware/search.ts backend/src/middleware/stats.ts` → 0 resultados. |

---

## PR-G0-8 — Prohibir fallback a `req.query.organizationId` en reports/documentation/realtime/config (P1)

| Campo | Valor |
|-------|--------|
| **Archivos** | `backend/src/middleware/reports.ts`, `backend/src/middleware/documentation.ts`, `backend/src/middleware/realtime.ts`, `backend/src/middleware/config.ts` |
| **Diff** | Mismo criterio que G0-7: no usar `req.query.organizationId` como fuente de verdad; usar solo `req.orgId` o `req.user?.organizationId` cuando requireOrg ya haya corrido. |
| **DoD grep** | `grep -rn "req.query.organizationId" backend/src/middleware/reports.ts backend/src/middleware/documentation.ts backend/src/middleware/realtime.ts backend/src/middleware/config.ts` → 0 resultados. |

---

## PR-G0-9 — Verificación global: 0 endpoints P0 sin auth (DoD Gate 0)

| Campo | Valor |
|-------|--------|
| **Acción** | Script o checklist manual. |
| **Comandos** | 1) `curl -s -o /dev/null -w "%{http_code}" http://localhost:9998/api/auth/create-superadmin -X POST` → 404 o 401. 2) Idem create-test-organization. 3) Si existe ruta /api/processing/reset: sin token → 401. 4) `grep -r "JWT_SECRET || 'secret'" backend/src --include="*.ts"` → 0 (excl. tests). |
| **DoD** | Todos los curl devuelven 401/404; grep devuelve vacío. |

---

## Orden recomendado Gate 0 (por riesgo)

1. **PR-G0-4** (requireAuth secret) — corta forja de tokens.  
2. **PR-G0-2**, **PR-G0-3** (create-superadmin, create-test-organization).  
3. **PR-G0-1** (processing.ts).  
4. **PR-G0-5** (upload-unified).  
5. **PR-G0-6** (clean-all-sessions).  
6. **PR-G0-7**, **PR-G0-8** (fallbacks orgId).  
7. **PR-G0-9** (verificación final).

---

# MES 1 — GATE: Seguridad + Compilación + resolveOrg

**Objetivo:** Compilación limpia, 0 endpoints sin auth (excepciones documentadas), 0 pantallas con mocks visibles en menú, resolveOrg activo, 8 pantallas MANAGER OK.

---

## PR-M1-1 — Errores TypeScript blocking (compilación)

| Campo | Valor |
|-------|--------|
| **Archivos** | `frontend/src/components/Dashboard/DailyOperativeReportTab.tsx` (borrar props huérfanas L ~830-833), `backend/src/routes/index.ts` (borrar import duplicado `deleteAllVehicleData`), `backend/src/services/IngestionService.ts` (borrar método duplicado getOrCreateVehicle, ampliar return type si se accede a .name) |
| **Diff** | Eliminar líneas que provocan TS1382/TS2300/TS2393/TS2339. |
| **DoD** | `cd frontend && npx tsc --noEmit` y `cd backend && npx tsc --noEmit` → exit 0. |

---

## PR-M1-2 — Borrar debug fetch a 127.0.0.1:7242 y localhost:7777

| Campo | Valor |
|-------|--------|
| **Archivos** | `frontend/src/components/sessions/SessionsAndRoutesView.tsx`, `frontend/src/services/staticMapService.ts`, `frontend/src/components/reports/WebfleetReportGenerator.tsx` (usar API_BASE_URL o config en lugar de localhost:7777) |
| **DoD grep** | `grep -r "127.0.0.1:7242" frontend/` = 0. `grep -r "localhost:7777" frontend/` = 0. |

---

## PR-M1-3 — Middleware `resolveOrg()`: una sola fuente de orgId

| Campo | Valor |
|-------|--------|
| **Archivos** | `backend/src/middleware/requireOrg.ts` (refactorizar o crear `resolveOrg.ts`). Contrato: (1) User request: orgId desde JWT/BD; (2) Internal/job: orgId desde X-Organization-ID cuando X-Internal-Job-Secret válido. Rechazar con 403 si no se puede resolver de forma segura. |
| **Diff** | Implementar resolveOrg; sustituir requireOrg por resolveOrg donde corresponda; asegurar que todos los handlers de tenant usen solo `req.orgId`. |
| **DoD grep** | `grep -r "req\.user\.organizationId" backend/src/ --include="*.ts"` → 0 (o solo dentro de resolveOrg/requireOrg). |

---

## PR-M1-4 — Refactor: reemplazar `req.user?.organizationId` por `req.orgId` en handlers

| Campo | Valor |
|-------|--------|
| **Archivos** | Todos los controladores/rutas que usen `req.user?.organizationId` (TelemetryV2Controller, DashboardController, etc.) |
| **DoD grep** | `grep -rn "req\.user\.organizationId" backend/src/` → 0 resultados en handlers (solo permitido en middleware de org). |

---

## PR-M1-5 — Ocultar pantallas FAKE/PARCIAL del menú

| Campo | Valor |
|-------|--------|
| **Archivos** | `frontend/src/components/Navigation.tsx` |
| **Diff** | Ocultar (comentar o condicionar por feature-flag) enlaces a: /admin, /ai, /alerts (sub-tab), /maintenance (sub-tab), /reports (si no está ya en MVP). Mantener visibles según PLAN: 6 bloques ADMIN MVP + 8 MANAGER. |
| **DoD** | Login como ADMIN → menú no muestra IA, Admin (UnifiedAdmin), Alertas, Mantenimiento, Reportes hasta que estén OK. `grep -E "path:|to:" frontend/src/components/Navigation.tsx` → rutas visibles listadas; sobre esas rutas, grep de mocks/Math.random en componentes = 0 en las que sigan visibles. |

---

## PR-M1-6 — Añadir MANAGER a rolePermissions

| Campo | Valor |
|-------|--------|
| **Archivos** | `backend/src/middleware/permissions.ts` |
| **Diff** | Añadir entrada para role `MANAGER` con permisos equivalentes a VIEWER + los necesarios para 8 pantallas MANAGER (read:vehicles, read:sessions, read:events, read:telemetry, write:sessions para export, etc.). |
| **DoD** | Usuario con role MANAGER puede acceder a rutas protegidas con requirePermission que correspondan a su rol. |

---

## PR-M1-7 — Eliminar .catch(()=>{}) en core FE (sesiones, mapa estático)

| Campo | Valor |
|-------|--------|
| **Archivos** | `frontend/src/components/sessions/SessionsAndRoutesView.tsx`, `frontend/src/services/staticMapService.ts` |
| **Diff** | Reemplazar `.catch(() => {})` por `.catch((err) => { logger.error(...); throw err; })` o manejo que muestre error en UI / no silencie. |
| **DoD grep** | `grep -rn "\.catch(()\s*=>\s*{?\s*}") frontend/src/components/sessions/ frontend/src/services/staticMapService.ts` → 0. |

---

## PR-M1-8 — Seed script con demo dataset

| Campo | Valor |
|-------|--------|
| **Archivos** | `backend/src/database/seeds/initial.ts` o nuevo script en `backend/src/scripts/` |
| **DoD** | `npm run seed` (o comando documentado) crea al menos 1 org, usuarios, 10 vehículos, 30 sesiones, eventos; dashboard muestra KPIs coherentes. |

---

## PR-M1-9 — npm audit fix (alta severidad)

| Campo | Valor |
|-------|--------|
| **Archivos** | `frontend/package.json`, `backend/package.json` (y lockfiles) |
| **DoD** | `npm audit` sin high severity (o documentar excepciones). |

---

## Verificación GATE de salida Mes 1

- [ ] `tsc --noEmit` exit 0 frontend y backend  
- [ ] 0 endpoints sin authenticate excepto: GET /health, POST /api/auth/login, POST /api/auth/register, POST /api/auth/refresh  
- [ ] 0 queries críticas sin organizationId  
- [ ] 0 debug fetch a localhost en código  
- [ ] 0 pantallas con mocks visibles en menú  
- [ ] 8 pantallas MANAGER pasan checklist 5 pruebas  
- [ ] Demo dataset reproducible desde seed  
- [ ] resolveOrg activo; handlers usan solo req.orgId  

---

# MES 2 — Pantallas ROTAS + Alertas + Reportes reales

**Objetivo:** MaintenanceManager, AlertsManager, ReportesUnificadosPage con datos reales (0 mocks).

---

## PR-M2-1 — Backend: CRUD `/api/maintenance/tasks` y `/api/maintenance/schedules`

| Campo | Valor |
|-------|--------|
| **Archivos** | Nuevo o existente `backend/src/routes/maintenance.ts`, controlador, Prisma (modelo MaintenanceRecord si se reactiva o nuevo) |
| **DoD** | Endpoints create, read, update, delete, stats para tasks y schedules; filtro por organizationId. |

---

## PR-M2-2 — Frontend MaintenanceManager: conectar a APIs reales y borrar mocks

| Campo | Valor |
|-------|--------|
| **Archivos** | `frontend/src/pages/MaintenanceManager.tsx` |
| **DoD grep** | `grep -r "mock" MaintenanceManager.tsx` = 0. Pasa 5 pruebas. |

---

## PR-M2-3 — Backend: CRUD `/api/alert-rules`

| Campo | Valor |
|-------|--------|
| **Archivos** | Rutas alert-rules (o ampliar alerts), modelo AlertRule en Prisma ya existe |
| **DoD** | Create, read, update, delete, toggle; filtro organizationId. |

---

## PR-M2-4 — Frontend AlertsManager: reglas y acciones vía API

| Campo | Valor |
|-------|--------|
| **Archivos** | `frontend/src/pages/AlertsManager.tsx` |
| **DoD** | Borrar mockAlertRules; setTimeout reemplazado por llamadas API. `grep "mockAlertRules\|setTimeout" AlertsManager.tsx` = 0 para mocks. |

---

## PR-M2-5 — Frontend ReportesUnificadosPage: historial y plantillas reales

| Campo | Valor |
|-------|--------|
| **Archivos** | `frontend/src/pages/ReportesUnificadosPage.tsx` |
| **DoD** | Conectar historial a `/api/reports`; plantillas a API real. `grep "mockReports\|mockAutomated" ReportesUnificadosPage.tsx` = 0. |

---

# MES 2.5 / MES 3 — Hardening pipeline + Observabilidad

---

## PR-M2.5-1 — Pipeline: atomicidad sesión + metadata

| Campo | Valor |
|-------|--------|
| **Archivos** | `backend/src/services/upload/UnifiedFileProcessorV2.ts` |
| **Diff** | Incluir en la misma transacción Prisma la creación de sesión y el primer batch de metadata (o inserción mínima); batches siguientes con retry. |
| **DoD** | Subir mismo archivo dos veces no crea dos sesiones idénticas; crash tras crear sesión no deja sesión sin metadata mínima (o documento el comportamiento). |

---

## PR-M2.5-2 — Pipeline: retry/resume post-proceso

| Campo | Valor |
|-------|--------|
| **Archivos** | `backend/src/services/upload/UploadPostProcessor.ts`, `backend/src/services/IngestionService.ts` |
| **DoD** | Si post-proceso falla, hay reintento al menos 1 vez y estado visible (ProcessingLog o IngestionJob). |

---

## PR-M2.5-3 — Geofence events: deduplicación

| Campo | Valor |
|-------|--------|
| **Archivos** | Lógica de inserción de GeofenceEvent en UploadPostProcessor o GeofenceDetectorService |
| **DoD** | Re-ejecutar post-proceso para la misma sesión no crea duplicados (unique constraint o upsert por sessionId + tipo + timestamp). |

---

## PR-M3-1 — Observabilidad: bug de rutas /logs/export

| Campo | Valor |
|-------|--------|
| **Archivos** | `backend/src/routes/observability.ts` |
| **Diff** | Registrar `GET /logs/export` ANTES de `GET /logs/:id` para que Express no capture "export" como :id. |
| **DoD** | `curl http://localhost:9998/api/observability/logs/export` (con auth) devuelve export, no 404/400. |

---

## PR-M3-2 — Health endpoint ampliado

| Campo | Valor |
|-------|--------|
| **Archivos** | `backend/src/routes/health.ts` o handler de GET /health en app |
| **DoD** | GET /health devuelve JSON con status, checks: { database, redis si aplica, disk, uptime }, version, timestamp. |

---

## PR-M3-3 — Logs estructurados (requestId, organizationId, userId, duration)

| Campo | Valor |
|-------|--------|
| **Archivos** | `backend/src/app.ts` o middleware de logging |
| **DoD** | Cada request loguea requestId, organizationId, userId, durationMs; logs en JSON. |

---

## PR-M3-4 — Menu ADMIN: 6 bloques MVP

| Campo | Valor |
|-------|--------|
| **Archivos** | `frontend/src/components/Navigation.tsx` |
| **DoD** | Menu ADMIN tiene exactamente 6 categorías visibles (Vehiculos, Geofences, Usuarios/Org, Ingesta, Diagnóstico, Reportes); opcional bloque Seguridad/Accesos. Todas pasan 5 pruebas. |

---

# MES 4 — Tendencias + Limpiar parciales

---

## PR-M4-1 — Backend `/api/trends/kpis` (agregación 30/90/365 días)

| Campo | Valor |
|-------|--------|
| **DoD** | Devuelve series temporales reales; consumo desde daily_kpi o equivalente. |

---

## PR-M4-2 — Frontend: tab Tendencias en Dashboard

| Campo | Valor |
|-------|--------|
| **Archivos** | Componentes Dashboard, Recharts |
| **DoD** | Gráficas con datos reales; filtros fecha. |

---

## PR-M4-3 — Perfil y DailyOperativeReport: quitar mocks y hardcoded

| Campo | Valor |
|-------|--------|
| **Archivos** | `frontend/src/pages/Perfil.tsx`, `frontend/src/components/Dashboard/DailyOperativeReportTab.tsx`, `frontend/src/components/Dashboard/ExecutiveDashboard/hooks/useDashboardParks.ts`, `frontend/src/components/kpi/NewExecutiveKPIDashboardReal.tsx` |
| **DoD** | 0 mockActivities, 0 stabilityPercentage hardcoded 0, avgDistance/avgSpeed calculados correctamente; KPIs sin Math.random(). |

---

# MES 5 — Notificaciones + E2E

---

## PR-M5-1 — Modelo Notification + CRUD API y triggers

| Campo | Valor |
|-------|--------|
| **DoD** | Tabla Notification; endpoints; al menos 1 trigger (ej. evento crítico) crea notificación. |

---

## PR-M5-2 — Frontend: centro de notificaciones (badge, lista, marcar leído)

| Campo | Valor |
|-------|--------|
| **DoD** | Badge en header; lista con datos reales; marcar leído persiste. |

---

## PR-M5-3 — Tests E2E: 10 flujos críticos

| Campo | Valor |
|-------|--------|
| **Archivos** | Suite E2E (Playwright/Cypress) |
| **DoD** | Login, dashboard, sesiones, visor, upload, admin (6 bloques), filtros, tenant, export; 10 tests pasando en CI. |

---

# MES 6 — API documentada + Cierre

---

## PR-M6-1 — OpenAPI 3.0 + Swagger UI

| Campo | Valor |
|-------|--------|
| **DoD** | GET /api/docs sirve Swagger UI; 30+ endpoints documentados. |

---

## PR-M6-2 — Rate limiting en endpoints públicos

| Campo | Valor |
|-------|--------|
| **DoD** | 429 tras umbral en login/register. |

---

## PR-M6-3 — Backup + restore probado y documentación final

| Campo | Valor |
|-------|--------|
| **DoD** | Restore funciona en entorno limpio; documento "qué funciona, qué está oculto, qué falta" actualizado. |

---

# Resumen: PRs por fase

| Fase | PRs | Prioridad |
|------|-----|-----------|
| **Gate 0** | G0-1 a G0-9 | P0 primero (G0-4, G0-2, G0-3, G0-1, G0-5, G0-6, G0-7, G0-8, G0-9) |
| **Mes 1** | M1-1 a M1-9 + checklist GATE | M1-1 (compilación) y M1-3 (resolveOrg) críticos |
| **Mes 2** | M2-1 a M2-5 | Orden: backend maintenance → FE maintenance → backend alert-rules → FE alerts → FE reports |
| **Mes 2.5/3** | M2.5-1, M2.5-2, M2.5-3, M3-1 a M3-4 | Pipeline primero; luego observabilidad y menú |
| **Mes 4** | M4-1, M4-2, M4-3 | Tendencias + limpieza parciales |
| **Mes 5** | M5-1, M5-2, M5-3 | Notificaciones + E2E |
| **Mes 6** | M6-1, M6-2, M6-3 | Swagger, rate limit, backup, doc |

**Uso con Cursor:** Copiar la sección de la fase que toque (p. ej. Gate 0) y pedir: "Implementa estos PRs en orden; por cada uno indica archivos tocados, diff resumido y comando grep/curl de verificación."
