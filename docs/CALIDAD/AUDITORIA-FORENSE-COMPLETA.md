# AUDITORIA FORENSE COMPLETA — DobackSoft V3

**Fecha:** 2026-04-01
**Version:** v7.0-STRATEGIC (doble ciego contra auditoria anterior v6.0)
**Scope:** Backend (872 TS) + Frontend (767 TS/TSX) + Prisma (92 modelos) + Infra (Docker/CI/CD)
**Metodologia:** 8 agentes autonomos (5 tecnicos + 3 estrategicos) con cross-validation
**Auditoria anterior:** 84 findings, 16 CRITICAL, score 3.6/10 (2026-04-01 v6.0)

---

## RESUMEN EJECUTIVO

DobackSoft V3 es una plataforma SaaS multi-tenant de telemetria vehicular para flotas (bomberos, operadores). Tiene un pipeline de ingesta funcional y modulos tecnicamente solidos (Speed Analysis 4/5, Stability Events 4/5). Sin embargo, presenta **14 vulnerabilidades CRITICAS activas**, incluyendo 4 superficies de fuga multi-tenant, datos fabricados en dashboards ejecutivos, reportes de emergencia generados con `Math.random()`, y una infraestructura de CI/CD que es puro teatro.

### Numeros clave

| Metrica | Valor |
|---------|-------|
| Findings totales | 58 |
| CRITICAL | 14 |
| HIGH | 27 |
| MEDIUM | 15 |
| LOW | 2 |
| Score tecnico | **2.7 / 10** |
| Madurez de producto | **2.7 / 5.0** |
| Auditabilidad | **2.5 / 10** |

### Comparacion con auditoria anterior (v6.0)

| Metrica | v6.0 (anterior) | v7.0 (esta) | Delta |
|---------|-----------------|-------------|-------|
| Findings totales | 84 | 58 | -26 (mas focalizados) |
| CRITICAL | 16 | 14 | -2 (3 cerrados, 1 nuevo) |
| Score | 3.6/10 | 2.7/10 | -0.9 (evaluacion mas rigurosa) |

**CRITICALs cerrados desde la auditoria anterior:**
1. SQL injection en FleetMind IndexingService cursor — FIXED
2. Email hardcodeado en 10 auth checks — FIXED (ahora usa env)
3. UploadsController 19 endpoints mock → ahora retornan 501 honesto

**CRITICALs NUEVOS descubiertos:**
1. `emergencyReportsService.ts` genera datos con `Math.random()` — reportes fraudulentos
2. `responseTimeService.ts` — idem, tiempos de respuesta inventados
3. Modelo `gpt-5` en FleetMind no existe en OpenAI API

---

## SCORE TECNICO DETALLADO

```
Score = SUM(peso x score_area) / SUM(pesos) = 27 / 10 = 2.7 / 10

  Architecture    (peso 2) = 3/10  — route double-mount, god files, 15 KPI services
  Code Quality    (peso 1) = 2/10  — strict:false, 298 any, require() en TS
  Data Pipeline   (peso 2) = 3/10  — N+1 PostGIS, timestamp corruption, PostGIS planar
  Security        (peso 3) = 3/10  — 4 fugas multi-tenant, SQL injection, ADMIN sin audit
  Testing/CI      (peso 1) = 1/10  — CI teatro, hooks muertos, E2E ficcion
  Operations      (peso 1) = 3/10  — FleetMind worker muerto, shutdown incompleto
```

---

## PARTE 1: FINDINGS TECNICOS (T1-T5)

### CRITICAL (14)

#### FINDING-T1-2: Prisma Client v7.6.0 vs CLI v6.19.2 — Version Mismatch
**Files:** `backend/package.json` (L102, L171)
**Root cause:** `@prisma/client` bumped a v7 sin actualizar CLI
**Business impact:** Runtime failures silenciosos, data corruption en queries complejas, migrations con motor v6 contra schema v7
**Fix:** Alinear ambos a v7.6.0, actualizar `docker-compose.yml` para remover `@6`
**Effort:** 2 horas

#### FINDING-T1-4: Redis Password `changeme` en Docker Compose Produccion
**Files:** `docker-compose.yml` (L62-64)
**Root cause:** Fallback de conveniencia nunca reemplazado
**Business impact:** BullMQ job queues legibles/escribibles desde cualquier container. Token replay attacks posibles.
**Fix:** `${REDIS_PASSWORD:?REDIS_PASSWORD must be set}` — fail fast sin default
**Effort:** 1 hora

#### FINDING-T1-6: ParkKPI, VehicleKPI, RealtimePosition, QualityReport — Sin organizationId
**Files:** `prisma/schema.prisma` (L880-893, L971-991, L1534-1549)
**Root cause:** Modelos agregados sin checklist multi-tenant
**Business impact:** Cross-org data leak. Command Center GPS positions de una org visibles para otra.
**Fix:** Agregar `organizationId` FK + index a los 4 modelos, backfill via JOIN
**Effort:** 1 dia

#### FINDING-T2-1: TypeScript strict:false — 1,907 Errores Suprimidos
**Files:** `backend/tsconfig.json` (L10-13)
**Root cause:** Crecimiento rapido sin disciplina de tipos
**Business impact:** `null` organizationId puede propagarse a queries Prisma sin deteccion
**Fix:** Habilitar `noImplicitAny` por archivo, usar `ts-migrate` para bulk-annotate
**Effort:** 4-8 dias

#### FINDING-T2-7: Multi-tenant Bypass via `req.user?.organizationId`
**Files:** `WebfleetReportController.ts` (L50,140,211,286,359), `executiveDashboardController.ts` (L11)
**Root cause:** Adopcion inconsistente de `requireOrg`
**Business impact:** Si `requireOrg` falta en una ruta, el controller usa orgId del JWT sin validar
**Fix:** Reemplazar todos `req.user?.organizationId` con `req.orgId`
**Effort:** 1-2 dias

#### FINDING-T2-8: $queryRawUnsafe SQL Injection en TelemetryV2Controller
**Files:** `TelemetryV2Controller.ts` (L95-107), `DatabaseOptimizationService.ts` (L212,248)
**Root cause:** Escape hatch de Prisma usado para filtros dinamicos
**Business impact:** Inyeccion SQL en endpoint de sesiones — lectura cross-org posible
**Fix:** Migrar a `Prisma.sql` tagged templates
**Effort:** 2-3 dias

#### FINDING-T3-2: ADMIN Cross-Org Sin Audit Trail
**Files:** `backend/src/middleware/requireOrg.ts` (L86-122)
**Root cause:** ADMIN tratado como superusuario global sin requisitos de auditoria
**Business impact:** Un ADMIN comprometido = acceso a TODOS los tenants. Violacion GDPR Art. 32.
**Fix:** Emitir `logger.warn` + `logAudit()` en cada acceso cross-org
**Effort:** 2 horas (audit log), 1-2 dias (scope tokens)

#### FINDING-T3-3: Registro Publico Asigna Org Random via findFirst()
**Files:** `backend/src/routes/modules/auth.routes.ts` (L93-99)
**Root cause:** Logica single-tenant nunca actualizada para multi-tenant
**Business impact:** Nuevo usuario registrado entra en org existente — data breach automatico
**Fix:** En multi-tenant, registro requiere `invitationToken` o crea org nueva, nunca `findFirst()`
**Effort:** 3 horas

#### FINDING-T3-5: OrganizationController — Sin Tenant Isolation en :id
**Files:** `OrganizationController.ts` (L9-100)
**Root cause:** Endpoints para admin de plataforma expuestos a ADMIN de tenant
**Business impact:** ADMIN de Org A puede renombrar, reconfigurar o eliminar Org B
**Fix:** Agregar `if (req.orgId && id !== req.orgId) return 403`
**Effort:** 2 horas

#### FINDING-T4-1: N+1 PostGIS — 28,800 SQL Calls por Sesion
**Files:** `AdvancedKPICalculationService.ts` (L313-349), `PostGISGeometryService.ts` (L91-123)
**Root cause:** `determineZone()` llamado en loop por cada GPS point
**Business impact:** KPI tarda minutos por vehiculo/dia. DB saturada bajo carga concurrente.
**Fix:** Batch query con LATERAL join o resolucion in-memory con bounding box
**Effort:** 4-8 horas

#### FINDING-T4-2: Race Condition en Session Number Assignment
**Files:** `AutoSessionProcessor.ts` (L491-511)
**Root cause:** Read-then-write sin transaccion ni lock
**Business impact:** Session numbers duplicados, analytics corruptos, timeline roto
**Fix:** `SELECT FOR UPDATE` o unique constraint con retry P2002
**Effort:** 2-4 horas

#### FINDING-T4-3: Timestamp Corrupto → new Date() Inyectado como Evento
**Files:** `AutoSessionProcessor.ts` (L727-755)
**Root cause:** Fallback "resiliente" que corrompe integridad temporal
**Business impact:** KPIs de tiempo-en-zona incorrectos. Sesiones stretecheadas horas/dias.
**Fix:** Retornar `null`, filtrar antes de insercion, log warning
**Effort:** 1-2 horas

#### FINDING-T5-1: CI Pipeline Es Teatro — Todos los Gates Son Opcionales
**Files:** `.github/workflows/ci.yml` (L63-70, L98-99, L135-149)
**Root cause:** `continue-on-error: true` en CADA step (build, test, lint)
**Business impact:** Codigo roto mergea a main sin deteccion
**Fix:** Remover `continue-on-error: true` de backend-check y tests
**Effort:** 30 minutos

#### FINDING-T5-2: Pre-commit Hooks No Ejecutables
**Files:** `.husky/pre-commit`, `.husky/commit-msg`, `.husky/pre-push`
**Root cause:** Permisos 644, nunca `chmod +x`
**Business impact:** Zero enforcement local. Cualquier push bypasea lint y tests.
**Fix:** `chmod +x .husky/*`
**Effort:** 5 minutos

---

### HIGH (27)

| # | Finding | Agent | Files | Effort |
|---|---------|-------|-------|--------|
| T1-1 | 11 route groups double-mounted | T1 | `routes/index.ts` | 2h |
| T1-3 | 12 ghost route files never registered | T1 | `routes/*.ts` | 4h |
| T1-5 | Geofence routes: 2s setTimeout hack, race condition | T1 | `routes/index.ts:331` | 4h |
| T1-7 | Puppeteer (300MB) in frontend prod deps | T1 | `frontend/package.json` | 30m |
| T2-2 | 298 `: any` / `as any` in production | T2 | 38+ files | 3-5d |
| T2-3 | God file: UnifiedFileProcessorV2.ts (2,433 lines) | T2 | `upload/UnifiedFileProcessorV2.ts` | 5-8d |
| T2-4 | 15 KPI services, no canonical | T2 | `services/kpi*.ts` | 3-4d |
| T2-5 | KPI routes double-mounted | T2 | `routes/index.ts:309-310` | 1d |
| T2-6 | 33+ controllers bypass service layer (direct Prisma) | T2 | controllers/ | 8-12d |
| T2-9 | `new PrismaClient()` in PostProcessingValidator | T2 | `upload/PostProcessingValidator.ts:17` | 30m |
| T2-10 | God file: IngestionService.ts (3,088 lines) + silent catches | T2 | `IngestionService.ts` | 8-12d |
| T3-1 | Auth rate limiter bypassed in dev | T3 | `rateLimit.ts:27-32` | 30m |
| T3-4 | $queryRawUnsafe with unvalidated vehicleIds | T3 | `TelemetryV2Controller.ts` | 4h |
| T3-7 | Hardcoded weak passwords in seed scripts | T3 | `scripts/*.ts` | 1-3h |
| T3-11 | Route groups without top-level auth guards | T3 | `routes/index.ts` | 3h |
| T4-4 | Orphan sessions on parser failure | T4 | `AutoSessionProcessor.ts:253-279` | 4-6h |
| T4-5 | KPI queries missing organizationId filter | T4 | `AdvancedKPICalculationService.ts:101` | 2-4h |
| T4-6 | $queryRawUnsafe coordinate interpolation | T4 | `LocalSpeedLimitService.ts:302-315` | 3-5h |
| T4-7 | Silent file parse errors → GPS-less sessions | T4 | `AutoSessionProcessor.ts:393-462` | 2-4h |
| T4-8 | PostGIS planar geometry → 30% distance error at Spain latitude | T4 | `PostGISGeometryService.ts:222-235` | 2-3h |
| T4-9 | KPI cache bypasses org check | T4 | `AdvancedKPICalculationService.ts:101-126` | 3-4h |
| T4-10 | isProcessing flag not in finally → pipeline deadlock | T4 | `AutoSessionProcessor.ts:159-184` | 30m |
| T5-3 | E2E auth tests = `expect(true).toBe(true)` | T5 | `tests/e2e/authentication.test.ts` | 3-5d |
| T5-4 | Hardcoded expired JWT in test source code | T5 | `backend/__tests__/parks.e2e.test.ts` | 2h |
| T5-5 | No coverage thresholds, ~1:17 test-to-service ratio | T5 | `jest.config.js` | 10m config |
| T5-6 | FleetMind indexing worker never started | T5 | `workers/fleetmindIndexingWorker.ts` | 30m |
| T5-7 | Graceful shutdown leaks 2 WS servers + cron jobs | T5 | `index.ts:103-135` | 2h |
| T5-8 | Root Dockerfile wrong entry point + Node 18 EOL | T5 | `Dockerfile` | 1h |

### MEDIUM (15)

| # | Finding | Agent | Files |
|---|---------|-------|-------|
| T1-8 | 3 PDF libraries (jsPDF + pdfkit + Puppeteer) | T1 | `package.json` |
| T2-11 | Dead EnhancedAuthContext.tsx | T2 | `contexts/EnhancedAuthContext.tsx` |
| T2-12 | 7 event detector implementations | T2 | `services/eventDetector*.ts` |
| T2-13 | Executive dashboard: fabricated compliance (Math.max(60,...)) | T2 | `executiveDashboardController.ts` |
| T2-14 | `require()` in TypeScript controllers | T2 | `SessionsUploadController.ts:756` |
| T2-15 | Logger silences auth/dashboard endpoint logs | T2 | `utils/logger.ts:284-295` |
| T3-6 | OAuth JWT bypasses blocklist; sameSite:lax | T3 | `auth.routes.ts:157-169` |
| T3-8 | Weak SESSION_SECRET has default value | T3 | `config/env.ts:116` |
| T3-9 | diagnostics.ts: new PrismaClient() + platform-wide counts leak | T3 | `routes/diagnostics.ts` |
| T3-10 | updateVehicle TOCTOU: findUnique without org filter | T3 | `vehiclesController.ts:111-128` |
| T4-11 | Interpolated GPS points not flagged in DB | T4 | `parsers/RobustGPSParser.ts:746-788` |
| T4-12 | "Peligroso" severity never incremented → events downgraded | T4 | `AdvancedKPICalculationService.ts:697` |
| T4-13 | ST_Buffer with degrees → ellipse instead of circle | T4 | `PostGISGeometryService.ts:28-41` |
| T5-9 | 3 WebSocket servers, no unified limits | T5 | `index.ts:32-34` |
| T5-10 | Cron mutex in-memory only, cleanup is no-op | T5 | `cron/index.ts:22-35` |

### LOW (2)

| # | Finding | Agent |
|---|---------|-------|
| T2-15 | Logger silences frequent endpoint info logs | T2 |
| T5-11 | Hardcoded migration rollbacks in deploy workflow | T5 |

---

## PARTE 2: ASSESSMENT ESTRATEGICO

### MADUREZ POR SUBSISTEMA (S1)

| Subsistema | Madurez | Production Ready | Riesgo | Valor |
|------------|---------|-----------------|--------|-------|
| Dashboard | 2/5 | PARCIAL | ALTO | ALTO |
| Ingesta/Upload | 3/5 | PARCIAL | ALTO | ALTO |
| Eventos Estabilidad | 4/5 | PARCIAL | MEDIO | ALTO |
| KPIs | 3/5 | PARCIAL | ALTO | ALTO |
| Geocercas | 3/5 | PARCIAL | MEDIO | ALTO |
| Alertas | 3/5 | PARCIAL | MEDIO | ALTO |
| Reportes/PDF | 3/5 | PARCIAL | MEDIO | MEDIO |
| AI/FleetMind | 2/5 | NO | CRITICO | ALTO |
| Command Center | 3/5 | PARCIAL | MEDIO | MEDIO |
| Speed Analysis | 4/5 | PARCIAL | MEDIO | ALTO |
| Training/Evaluacion | 3/5 | PARCIAL | MEDIO | MEDIO |
| Admin/Usuarios | 1/5 | NO | CRITICO | ALTO |

**Madurez global ponderada: 2.7 / 5.0**

**Top 3 mas cerca de produccion:**
1. Speed Analysis (4/5) — Viterbi HMM, limites para camiones de bomberos, GPS quality scoring
2. Stability Events (4/5) — Anomaly detection calibrado en 332K samples, SI reconstruction
3. Training/Evaluacion (3/5) — Multi-tenant correcto, `rulesSnapshot` patron ejemplar

**Top 3 mas lejos de produccion:**
1. Admin/Usuarios (1/5) — TODO es mock data, `prisma.user.create` comentado
2. AI/FleetMind (2/5) — Worker nunca arranca, modelo `gpt-5` no existe en OpenAI
3. Dashboard (2/5) — LTR/SSF/DRS hardcodeados, compliance floor 60%, comparacion por hash

---

### AUDITABILIDAD Y TRAZABILIDAD (S2)

**Score: 2.5 / 10**

| Dimension | Score | Estado |
|-----------|-------|--------|
| Reproducibilidad de resultados | 1/10 | `calculationVersion: '1.0'` hardcoded, nunca cambia |
| Inmutabilidad de datos raw | 3/10 | GPS/stability mutables, sin checksums |
| Versionado de reglas | 3/10 | Training SI tiene `rulesSnapshot`, plataforma principal NO |
| Trazabilidad E2E | 4/10 | Cadena parcial, joins clave faltantes |
| Calidad de audit log | 3/10 | `auditMiddleware` existe pero NUNCA se monta en rutas |
| Explicabilidad | 1/10 | Zero endpoints, `eventosPeligrosos` siempre 0, datos random |

**Descubrimiento CRITICO (S2):**
`emergencyReportsService.ts` y `responseTimeService.ts` generan TODOS sus datos con `Math.random()`. Incidentes, tiempos de respuesta, eficiencia vehicular, niveles de riesgo por zona, casualidades — ninguno viene de datos reales. Si estos reportes se presentan a direccion de bomberos para decisiones operativas o regulatorias, constituyen **datos de seguridad fabricados**.

**Top 3 gaps de auditabilidad:**
1. No se snapshottean parametros de calculo con el KPI resultado
2. `auditMiddleware` es codigo muerto — capa HTTP completamente sin auditar
3. Reportes de emergencia son datos random presentados como metricas reales

---

### RIESGO Y VALOR (S3)

#### Mapa de riesgo del pipeline de datos

```
GPS Device / OBD
      |
      v
[1] INGESTA
      |-- SILENCIOSO: timestamp corrupto → new Date() (CRITICAL)
      |-- SILENCIOSO: GPS parcial aceptado como completo (HIGH)
      |-- RACE: session numbers duplicados (CRITICAL)
      v
[2] PROCESAMIENTO
      |-- SILENCIOSO: N+1 PostGIS satura DB bajo carga (CRITICAL)
      |-- SILENCIOSO: PostGIS planar → error 30% en distancias (HIGH)
      |-- SILENCIOSO: "peligroso" clasificado como "leve" (MEDIUM)
      v
[3] KPI AGREGACION
      |-- SILENCIOSO: cache sin org check → cross-tenant (HIGH)
      |-- SILENCIOSO: ParkKPI/VehicleKPI sin organizationId (CRITICAL)
      v
[4] DASHBOARD / REPORTES
      |-- Compliance fabricado (Math.max(60,...))
      |-- Emergency reports = Math.random()
      |-- Exportados sobre datos corruptos
```

**Propiedad mas peligrosa:** Las fallas se acumulan silenciosamente. Un timestamp corrupto en etapa 1 fluye a KPI en etapa 3 y aparece en un reporte en etapa 4. No hay capa de validacion entre etapas.

#### Exposicion GDPR — ALTA
4 superficies API sin filtro de tenant. Registro publico asigna org random. ADMIN cross-org sin audit trail. Datos incluyen historial GPS, patrones operativos de personal, registros de respuesta a incidentes.

#### Responsabilidad de seguridad — CRITICA
1. "Peligroso" severity silenciado → eventos de conduccion peligrosa nunca llegan al dashboard
2. Compliance fabricado → si se usa para certificacion, los documentos son fraudulentos
3. Emergency reports con Math.random() → decisiones operativas basadas en ficcion

---

## PARTE 3: CROSS-VALIDATION

### T3 (Security) x S1 (Maturity)
T3 encontro 3 CRITICALs de aislamiento multi-tenant. S1 confirma que Admin/Usuarios (1/5) es todo mock — lo que significa que no hay panel funcional para gestionar permisos, hacer que la mitigacion sea aun mas urgente.

### T4 (Pipeline) x S2 (Auditability)
T4 encontro timestamp corruption y GPS interpolation sin flag. S2 confirma que no hay mecanismo para distinguir datos reales de sinteticos/corruptos en la base de datos.

### T2 (Architecture) x S3 (Risk)
T2 encontro dashboard ejecutivo con metricas fabricadas. S3 cuantifica el riesgo: si un departamento de bomberos usa estos datos para compliance, es fraude involuntario.

### T5 (CI) x T2 (Code Quality)
T5 confirmo que CI es teatro (continue-on-error). T2 encontro 1,907 errores TS suprimidos. La combinacion explica por que: sin gates funcionales, la deuda de tipos se acumula sin friccion.

---

## PARTE 4: PLAN DE REMEDIACION PRIORIZADO

### Semana 1: Cerrar Riesgos Activos (Urgente & Critico)

| # | Accion | Finding | Effort | Impacto |
|---|--------|---------|--------|---------|
| 1 | Fix `findFirst()` en registro publico | T3-3 | 3h | Cierra data breach automatico |
| 2 | Agregar `organizationId` a ParkKPI/VehicleKPI/RealtimePosition/QualityReport | T1-6 | 1d | Cierra 4 superficies cross-org |
| 3 | Agregar org check a KPI cache | T4-9 | 4h | Cierra leak via cache |
| 4 | Fix Redis password en docker-compose.yml | T1-4 | 30m | Cierra credential exposure |
| 5 | Fix timestamp fallback → retornar null | T4-3 | 2h | Detiene corrupcion temporal |
| 6 | Fix `isProcessing` flag con `finally` | T4-10 | 30m | Previene deadlock de pipeline |
| 7 | `chmod +x .husky/*` | T5-2 | 5m | Activa enforcement local |
| 8 | Remover `continue-on-error: true` de CI | T5-1 | 30m | Activa enforcement en CI |
| 9 | Emergency/response reports → 501 | S2 | 1h | Detiene datos fraudulentos |

**Total semana 1: ~3 dias**

### Semanas 2-3: Desbloquear Valor (Importante & Desbloqueador)

| # | Accion | Finding | Effort |
|---|--------|---------|--------|
| 10 | Reemplazar metricas fabricadas del dashboard ejecutivo | T2-13, S1 | 5-8d |
| 11 | PostGIS → geography type para distancia/velocidad | T4-8, T4-13 | 2-3d |
| 12 | Fix "peligroso" severity en KPI calculation | T4-12 | 1d |
| 13 | Reemplazar `req.user?.organizationId` con `req.orgId` | T2-7 | 2d |
| 14 | ADMIN audit trail en requireOrg | T3-2 | 1d |
| 15 | Alinear Prisma client/CLI a v7.6.0 | T1-2 | 2h |
| 16 | Arrancar FleetMind worker + fix modelo gpt-5 → gpt-4o | T5-6, S1 | 30m |
| 17 | Montar `auditMiddleware` en rutas sensibles | S2 | 2h |

### Mes 2+: Mejoras Estructurales (No Urgente)

- TypeScript strict:true migration gradual (T2-1)
- God files decomposition (T2-3, T2-10)
- KPI service consolidation: 15 → 1 (T2-4)
- Route double-mount cleanup (T1-1, T2-5)
- Controller → Service layering enforcement (T2-6)
- E2E test implementation real (T5-3)
- WebSocket unification (T5-9)
- N+1 PostGIS batch optimization (T4-1)

---

## PARTE 5: FOCO 30 DIAS

### Frente 1: Cerrar Holes de Tenant Isolation (Dias 1-4)
**Entregable:** Todos los filtros `organizationId` faltantes agregados y testeados. Bug de `findFirst()` arreglado. KPI cache con org key. ADMIN audit trail activo.
**Criterio de exito:** Un token valido de Org A no puede recuperar datos de Org B por ninguna superficie API.

### Frente 2: Reemplazar Metricas Fabricadas con Datos Reales (Dias 5-15)
**Entregable:** Dashboard ejecutivo KPIs sourced de agregaciones reales de sesiones/KPIs. Emergency reports deshabilitados (501) o conectados a datos reales. Zero valores hardcodeados.
**Criterio de exito:** Misma metrica computada contra org de test con datos conocidos = resultado correcto verificable.

### Frente 3: Fix PostGIS + Severidad "Peligroso" (Dias 16-22)
**Entregable:** Todas las llamadas `ST_Distance`/`ST_Buffer` usan geography type. Eventos "peligroso" correctamente almacenados y visibles en dashboard.
**Criterio de exito:** Medicion de distancia entre 2 coordenadas conocidas coincide con valor esperado ±1%. Evento "peligroso" creado via test harness aparece en dashboard.

---

## APENDICE A: INVENTARIO COMPLETO DE RUTAS

**90+ grupos de rutas registrados**
- 12 grupos double-mounted
- 12+ archivos ghost (existen pero nunca montados)
- ~15 rutas con `authenticate + requireOrg` confirmado
- 2+ ghost routes con `authenticate` sin `requireOrg`

(Ver output completo de T1 para tabla detallada)

## APENDICE B: PRISMA SCHEMA — COMPLIANCE MULTI-TENANT

**92 modelos totales:**
- ~42 fully compliant (organizationId FK + index)
- 6 CRITICAL violations (sin organizationId directo)
- ~15 indirect isolation via parent joins (aceptable para time-series, riesgoso para agregaciones)
- 2 global intentional (GeocodeCache, road_speed_limits)

## APENDICE C: METRICAS DEL CODEBASE

| Metrica | Valor |
|---------|-------|
| Backend TypeScript files | 872 |
| Frontend TSX files | 454 |
| Frontend TS files | 313 |
| Prisma models | 92 |
| Prisma enums | 38 |
| Route files | 100+ |
| Controllers | 57+ |
| Services | 150+ |
| Test files (real) | ~15 |
| `: any` occurrences | 152 |
| `as any` occurrences | 146 |
| `$queryRawUnsafe` usages | 20+ |
| PDF libraries | 3 |
| KPI services | 15 |
| Event detectors | 7 |
| WebSocket servers | 3 |
| Cron jobs | 9+ |

---

## CONCLUSION

DobackSoft V3 tiene un pipeline de ingesta funcional, modulos tecnicamente solidos (Speed Analysis, Stability Events), y una arquitectura que con trabajo puede ser production-ready. El problema no es la fundacion — es la capa de correctitud encima.

**4 features producen outputs activamente incorrectos o fabricados.** 4 superficies API no tienen aislamiento de tenant. El camino de estado actual a producto defendible no es un rewrite — son aproximadamente **22 dias focalizados de fixes quirurgicos** en archivos y lineas conocidas.

El riesgo de no hacer nada no es degradacion hipotetica. Es: un ticket de soporte de un cliente exponiendo datos de otro cliente, o una auditoria externa de certificados de compliance, o un reclamo de seguro involucrando un evento "peligroso" que fue silenciosamente descartado. Cualquiera de estos eventos, en el estado actual, es indefendible.

---

*Generado por audit-dobacksoft v7.0-STRATEGIC | 8 agentes autonomos | Cross-validated*
*Auditoria anterior: v6.0 (84 findings, 16 CRITICAL, 3.6/10) | Esta: v7.0 (58 findings, 14 CRITICAL, 2.7/10)*
