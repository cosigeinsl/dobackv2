# Part VII — Testing, CI & Operations
**Agente:** T5 | **Ciclo:** v15-KARPATHY | **HEAD:** 8c579120 | **Fecha:** 2026-04-17

---

## Contrato del agente — T5

**Objetivo:** Determinar cuánto podemos confiar en el sistema desde el punto de vista de red de seguridad: cobertura real de tests en rutas críticas, estado de los gates de CI, configuración de Docker/VPS en producción, comportamiento de cron jobs y workers en fallo, y estado de los findings T5-01 y T5-06 al HEAD actual.

**Evidencia revisada:**
- `docker-compose.yml` — todos los servicios, mem_limits, restart policies, healthchecks
- `.github/workflows/ci.yml` — jobs, services, continue-on-error
- `.github/workflows/guardrails.yml` — estado del scanner AST
- `.github/workflows/deploy.yml` — gate CI → deploy, paso de migraciones, ausencia de post-deploy healthcheck
- `.github/workflows/pr-validation.yml` — validaciones de PR
- `.github/workflows/scheduled-tasks.yml` — tareas programadas en CI
- `backend/jest.config.js` — thresholds de coverage, testMatch
- `backend/src/__tests__/` — todos los archivos de test (integration + unit)
- `backend/src/services/__tests__/` — tests de servicios críticos
- `backend/src/websocket/__tests__/` — tests de WebSocket
- `backend/src/workers/reportWorker.ts` — worker BullMQ con retry config
- `backend/src/workers/fleetmindIndexingWorker.ts` — worker FleetMind
- `backend/src/services/ReportQueueService.ts` — configuración de cola BullMQ
- `backend/src/cron/index.ts` — todos los cron jobs + overlap protection
- `.husky/pre-commit`, `.husky/pre-push`, `.husky/commit-msg`
- `scripts/guardrails/reports/summary.json` — último scan guardrails (2026-04-16)
- `scripts/guardrails/reports/organizationid-violations.json` — 132 violaciones detalladas

**Preguntas que este agente responde:**
1. ¿T5-01 (mem_limits 2GB VPS) sigue cerrado en HEAD?
2. ¿El scanner de guardrails (T5-06) bloquea el CI o sigue siendo informativo?
3. ¿Qué % de las rutas críticas tiene cobertura de test?
4. ¿Los tests skipeados encubren gaps reales?
5. ¿Los cron jobs tienen overlap protection?
6. ¿Los workers BullMQ tienen retry y qué pasa con jobs que fallan N veces?
7. ¿El deploy tiene post-deploy health check?
8. ¿El DB (Postgres) tiene `mem_limit` en producción?

**Criterios de cierre:**
- [x] Bloque "Contrato del agente" al inicio
- [x] T5-01 verificado en docker-compose.yml HEAD
- [x] T5-06 verificado en guardrails.yml HEAD
- [x] Critical Path Gap Table completada
- [x] Todos los cron jobs inventariados con análisis de error handling
- [x] Workers BullMQ: retry, backoff, DLQ verificados
- [x] Inferencias marcadas con `INFERENCIA:`
- [x] Silencios del repo declarados
- [x] Findings fuera de scope derivados

**Lo que este agente NO responde:** Correctitud de la lógica de negocio dentro de los servicios (T2), validación de seguridad de cada endpoint (T3), correctitud del pipeline de datos CAN/GPS (T4), calidad del código frontend (T6), integraciones AI (T7), módulo de training en profundidad (T8), consistencia de datos en producción (T10).

---

## Sección A — Testing

### A.1: Inventario de Tests

| Categoría | Archivos | Notas |
|-----------|----------|-------|
| Backend unit (`unit/`) | 7 | Multitenancy, siNormalization, zodSchemas, corridorEngine, etc. |
| Backend integration (`integration/`) | 10 | Auth, vehicles, events, multitenancy, parsers, event-detector-plasma |
| Backend services `__tests__` | 26 | StabilityProcessor, kpiCalculator, EventDetectorWithGPS, AlertService, etc. |
| Backend misc (utils, controllers, routes) | 20 | middleware, validators, routes, fleetmind |
| Backend services co-located | 13 | ContextualEngine, ImpactDetector, SlopeDetector, parsers, upload |
| Frontend tests | 16 | Hooks, stores, components, integration |
| **Total backend** | **86** | |
| **Total frontend** | **16** | |
| **Total** | **102** | Distinto de los 144 de v14 — el conteo anterior incluía archivos de config/tipos; este solo cuenta `*.test.ts / *.test.tsx` |

**Ratio tests/código backend:** 86 test files / 820 source files = **~10.5%** de archivos tienen test asociado.

### A.2: Tests Skipeados (cobertura declarada vs real)

Los siguientes bloques tienen `describe.skip` — el test se escribe, se parsea, pero **no ejecuta**:

| Archivo | Block skipeado | Razón declarada |
|---------|----------------|-----------------|
| `src/__tests__/integration/events.integration.test.ts` | `describe.skip('Events Integration Tests...')` | "API Event schema difiere del test - pendiente adaptar" |
| `src/__tests__/integration/vehicles.integration.test.ts` | `describe.skip('Vehicles Integration Tests')` | No se dice explícitamente |
| `src/test/integration/upload-to-events.test.ts` | `describe.skip('Upload to Events Flow')` | "hasta configurar infraestructura de test" |

Estos tres archivos aparecen en la cobertura de archivos de test pero **no aportan ninguna assertion ejecutada**. Son deuda de testing declarada, no cubierta.

### A.3: Critical Path Gap Table

| Flujo | Unit | Integration | E2E | Veredicto |
|-------|------|-------------|-----|-----------|
| Auth (login, registro, refresh) | Parcial (AuthService mock) | ✅ `auth.integration.test.ts` activo | ❌ 0 Playwright | MEDIO — E2E ausente (RISK-09) |
| Multi-tenant isolation | ✅ `multitenancy.unit.test.ts` activo | ✅ `multitenancy.integration.test.ts` activo | ❌ 0 Playwright | BUENO para capas 1-2 |
| Upload + procesamiento CAN/GPS | ❌ 0 tests | `upload-to-events.test.ts` **SKIPPED** | ❌ 0 Playwright | **GAP CRÍTICO** |
| KPI calculation | Parcial (`kpiCalculator.test.ts` con Prisma mock) | ❌ 0 tests de integración activos | ❌ 0 Playwright | MEDIO — solo mock, sin DB real |
| Event detection (SI/EventDetector) | ✅ `EventDetectorWithGPS.test.ts` (parcial) | ✅ `event-detector-plasma.integration.test.ts` activo | ❌ 0 Playwright | BUENO para capas 1-2 |
| Alert triggering | ✅ `AlertService.test.ts` (mock Prisma) | ❌ 0 integración activa | ❌ 0 Playwright | BAJO |
| StabilityProcessor (SI calc) | ✅ Golden tests activos con valores hand-calculated | ❌ 0 integración activa | ❌ 0 Playwright | BUENO para capa 1 |
| Training evaluation | ❌ 0 unit activos | ✅ `training.integration.test.ts` activo | ❌ 0 Playwright | MEDIO |
| PDF generation (puppeteer) | ❌ 0 tests | ❌ 0 integración | ❌ 0 Playwright | **GAP: 0 cobertura** |
| Ingestion cron (6h scan+process) | ❌ 0 unit | ❌ 0 integración | ❌ 0 Playwright | **GAP: 0 cobertura** |

**Estimación de cobertura en rutas críticas (metodología):**
- Se contaron los flujos donde hay al menos un test activo (no skipeado) que cubre la lógica nuclear del flujo.
- Flujos sin ningún test activo: Upload/CAN (0/1), PDF generation (0/1), Ingestion cron (0/1) = 3 flujos con 0 cobertura.
- Flujos con cobertura parcial (solo unit mock): KPI calc, Alert triggering.
- Flujos con cobertura razonable: Auth, multi-tenant, EventDetector, StabilityProcessor, Training integration.
- **Estimación: ~40% de los flujos críticos tienen cobertura funcional activa** (5 de 10 flujos en la tabla). El resto tiene 0 o solo mocks que no ejercen código real.

### A.4: Tests que validan funcionalidad con mocks opacos

El test `backend/src/__tests__/unit/multitenancy.unit.test.ts` (marcado como unit) testea únicamente el comportamiento del middleware `requireOrg` — que es correcto. Sin embargo, el bloque `describe('Endpoints Protected Tests')` (líneas 262–291) **no hace ningún request HTTP real**: declara una lista de endpoints protegidos y verifica con `toBe(true)` que el array tiene longitud > 0. No testea que esos endpoints realmente devuelven 401 sin token. El comentario interno lo reconoce: `// NOTE: Para tests reales con supertest:`.

---

## Sección B — CI/CD & Guardrails

### B.1: Pre-commit Hooks

`.husky/pre-commit` ejecuta `tsc --noEmit` y si detecta errores TypeScript **sale con `exit 0`** — nunca bloquea el commit. El texto incluso explica: *"Si your changes are clean, commit with: `git commit --no-verify`"* — enseña el bypass en el propio hook.

`.husky/pre-push` es literalmente `echo "Pre-push: OK"` — no hace nada.

`.husky/commit-msg` sí es funcional: corre `commitlint` — convencional commits OK.

### B.2: CI Pipeline — Estado en HEAD

| Job | ¿Bloqueante? | Notas |
|-----|-------------|-------|
| `dependency-audit` | ✅ Sí | `npm audit --audit-level=moderate` vía `audit-all.mjs` |
| `backend-check` (tsc) | ✅ Sí | Bloquea merge si `tsc` falla |
| `frontend-check` (build) | ✅ Sí | Build bloquea; ESLint con `continue-on-error: true` |
| `tests` (unit + integration) | ✅ Sí | Sin `continue-on-error` desde T5-02 CLOSED |
| `plasma-tests` | ❌ DESHABILITADO | `if: false` — falla hace meses, workaround inestable |
| `database-check` (prisma validate) | ✅ Sí | Valida schema |
| `training-env-check` | ✅ Sí | Verifica .env.example sin valores inseguros |
| `guardrails-scan` | ❌ Informativo | `continue-on-error: true` — nunca bloquea merge |
| `deploy` (post-CI) | ✅ Gate via `ci-gate` job | Solo despliega si CI passed |

**Ausencia de post-deploy verification:** El job `deploy` termina después de `docker compose up -d` + limpieza de imágenes. No hay ningún step que verifique `GET /api/health → 200 OK` después de que el contenedor esté up. El healthcheck de Docker Compose existe (interval 10s, retries 10) pero **el pipeline no espera ni verifica que el healthcheck pase antes de declarar deploy exitoso**.

### B.3: T5-06 Guardrails Scanner — Estado en HEAD

Verificado en `guardrails.yml` línea 39: `continue-on-error: true`.

El último report en `scripts/guardrails/reports/summary.json` (timestamp `2026-04-16T21:33:52.841Z`):
- `totalViolations: 349`
- Console Logs: **0 violaciones** (CLOSED)
- Hardcoded URLs: **47 violaciones** (HIGH)
- OrganizationId Filters: **170 violaciones** (CRITICAL)
- Component Size: **132 violaciones** (MEDIUM)

El reporte detallado `organizationid-violations.json` tiene timestamp `2026-04-16T23:12:52.838Z` con `totalViolations: 132` afectando **42 archivos**, todos con severity `critical`. La discrepancia (170 vs 132) sugiere que hay dos ejecuciones del scanner en el mismo día con resultados distintos — el summary y el detalle no corresponden exactamente.

**El scanner detecta 132+ violaciones críticas de orgId y no bloquea CI.** Esto es el finding T5-06 aún en estado PARTIAL/no-bloqueante.

---

## Sección C — Workers & Cron

### C.1: Worker Inventory

**Worker: `reportWorker`** (`backend/src/workers/reportWorker.ts`)
- **¿Qué hace?** Procesa jobs de la cola `reports` (BullMQ): genera PDFs via `ReportsController.processReportAsync`.
- **Retry logic:** `attempts: 3`, `backoff: { type: 'exponential', delay: 2000 }` — configurado en `ReportQueueService.ts` líneas 61-64.
- **DLQ:** No existe un Dead Letter Queue explícito. Los jobs fallidos se retienen 7 días (`removeOnFail: { age: 7 * 24 * 3600 }`) pero son solo datos pasivos en Redis — no hay listener ni alarma que procese esos jobs fallidos ni los re-enrute. RISK-10 activo en Risk Register.
- **Timeout:** No hay timeout explícito en el worker. Si `processReportAsync` se cuelga (puppeteer hang), el job queda en estado `active` indefinidamente hasta que BullMQ lo marque como `stalled` (hay listener `worker.on('stalled')`).
- **Idempotencia:** Sí — usa `updateMany({ where: { id: jobId, status: 'PENDING' }, data: { status: 'PROCESSING' }})`. Si el job se re-ejecuta y el reporte ya es `PROCESSING`, retorna `{ success: false, reason: 'en estado PROCESSING...' }` sin duplicar.
- **Concurrencia:** `concurrency: 3`, limiter `max: 10 por 60s` — puede generar hasta 3 reports en paralelo con puppeteer (cada uno ~400MB). En VPS 2GB esto es riesgo OOM si los 3 reportes son pesados simultáneamente. INFERENCIA: no se puede medir en runtime desde este agente; requiere monitoring de producción.

**Worker: `fleetmindIndexingWorker`** (`backend/src/workers/fleetmindIndexingWorker.ts`)
- **¿Qué hace?** Indexa datos de la base en embeddings para FleetMind RAG.
- **Retry:** `attempts: 3`, `backoff: { type: 'exponential', delay: 5000 }` — configurado en `FleetMindQueueService.ts` líneas 47-50.
- **DLQ:** No existe DLQ explícito. Mismo patrón que reportWorker.
- **Guard de feature flag:** `if (!isFleetMindEnabled()) return;` en el cron de re-index diario — correcto.

### C.2: Cron Jobs Inventory

Todos los cron jobs registrados en `backend/src/cron/index.ts`:

| Job | Schedule | Overlap protection | Error handling |
|-----|----------|--------------------|----------------|
| Alert check (×6 horas) | `0 7,9,11,13,15,17 * * *` | ✅ Redis lock (`withMutex`) | try/catch + logger.error |
| Ingestion scan+process | `0 */6 * * *` | ✅ Redis lock (`withMutex`) | try/catch + logger.error |
| Data cleanup (MissingFileAlert) | `0 3 * * 0` (Domingos 03:00) | ❌ Sin Redis lock | try/catch + logger.error |
| Metric hourly aggregation | `0 * * * *` | ✅ Redis lock (`withMutex`) | try/catch + logger.error |
| Metric daily aggregation | `0 1 * * *` | ✅ Redis lock (`withMutex`) | try/catch + logger.error |
| Metric cleanup | `0 2 * * 0` (Domingos 02:00) | ✅ Redis lock (`withMutex`) | try/catch + logger.error |
| Performance alerts | `*/5 * * * *` | ✅ Redis lock (`withMutex`) | try/catch + logger.error |
| FleetMind re-index | `0 4 * * *` | ❌ Sin Redis lock (usa feature flag) | try/catch + logger.error por org |

**Observación sobre `withMutex`:** Si Redis no está disponible, `withMutex` loguea un warning y **retorna sin ejecutar el job** (`if (!redisService.isConnected()) { logger.warn('Skipping cron...'); return; }`). Esto significa que si Redis cae, todos los cron jobs con mutex se silencian — incluyendo el scan de ingesta. Es una decisión de diseño válida pero no documentada como comportamiento esperado ante fallo de Redis.

**Scheduling adicional fuera de `cron/index.ts`:**
- `ScheduledReportService` — registra crons en runtime leyendo de BD, no en el registry central
- `ReportScheduler` — ídem, crons dinámicos basados en configuración
- `DailyProcessingService` — tiene su propio `cron.schedule` independiente

Estos jobs dinámicos **no están en el `scheduledTasks` registry** y por tanto no se detienen en `stopAllCronJobs()` durante el graceful shutdown. Cross-ref T2 (architecture) para el análisis de shutdown.

### C.3: Tests de Cron Jobs

No existe ningún test para el comportamiento de los cron jobs. `AlertService.checkMissingFiles()` tiene tests unitarios (con Prisma mock), pero el scheduling en sí, el `withMutex`, y el comportamiento en fallo de Redis **no tienen coverage**. El repo no lo dice → se declara como silencio.

---

## Sección D — WebSocket

### D.1: Auth & Isolation

`commandCenterWebSocket` tiene un test unitario (`commandCenterWebSocket.test.ts`) que verifica el comportamiento del módulo.

`alertWebSocket.ts` y `vehicleWebSocket.ts` **no tienen tests**. No hay ningún archivo de test que las mencione.

### D.2: Resource Management

Los WebSockets tienen `heartbeatTimer = setInterval(...)` con cleanup (`clearInterval`) en el `shutdown()`. T5-04 (unsubscribers) fue cerrado en v14. No se re-audita.

---

## Sección E — Git History (resumen)

No se ejecutó análisis Git completo en esta auditoría — la evidencia de git archaeology está en T1 (wave 1). Cross-ref T1 para top archivos por churn.

---

## FINDINGS

---

### FINDING-T5-01: PostgreSQL (db) no tiene `mem_limit` en docker-compose.yml
**Severity:** HIGH
**Domain:** operations
**Action:** FIX
**Classification:** problema real
**Files:** `docker-compose.yml` (líneas 5-26)
**Block:** B7

#### Que esta mal
El servicio `db` (PostgreSQL + PostGIS) no tiene `mem_limit` ni `mem_reservation` en `docker-compose.yml`. Los demás contenedores suman exactamente los límites máximos posibles para el VPS de 2GB:

| Servicio | mem_limit |
|----------|-----------|
| valhalla | 1g (1024MB) |
| backend | 512m |
| frontend | 256m |
| db-backup | 256m |
| **Total capped** | **2048MB** |
| db (PostgreSQL) | **sin límite** |
| redis | **sin mem_limit Docker** (solo maxmemory interno: 256MB) |

PostgreSQL es el servicio con mayor riesgo de OOM bajo carga de consultas pesadas (34M mediciones, queries de KPI, ventanas temporales). Sin `mem_limit`, puede consumir toda la RAM del host y causar OOM del sistema operativo, matando contenedores que SÍ tienen límite.

#### Codigo evidencia
```yaml
# docker-compose.yml:5-26
  db:
    build:
      context: ./config/docker/postgres
      dockerfile: Dockerfile
    # ...
    restart: unless-stopped
    # ← NO hay mem_limit ni mem_reservation aquí
```
Contraste con backend (línea 116): `mem_limit: 512m`

#### Root cause
El T5-01 de v14 cerró los límites de los contenedores de aplicación (backend, frontend, db-backup) pero no incluyó el servicio de base de datos. Es probable que se dejó sin límite intencionalmente para no matar PostgreSQL bajo consultas pesadas, pero sin documentar esa decisión.

#### Impacto de negocio
En producción (VPS srv844849.hstgr.cloud, 2GB RAM), si PostgreSQL sube su memoria bajo carga (ej. queries de ventana en datos de telemetría o migraciones pesadas), puede consumir toda la RAM del host y provocar OOM del kernel — lo que mataría el contenedor de backend o Redis, desconectando flotas activas.

#### Solucion propuesta
Añadir `mem_limit` al servicio `db` con un valor conservador. Dado que el presupuesto total ya suma 2GB, la solución require rebalancear:

```yaml
  db:
    # ... (resto igual)
    restart: unless-stopped
    mem_limit: 512m        # ← añadir
    mem_reservation: 256m  # ← añadir
    # Ajuste compensatorio: bajar valhalla de 1g a 512m si la carga de routing lo permite
```

También añadir `mem_limit: 256m` a `redis` a nivel Docker para doble capa de protección (además del `--maxmemory 256mb` interno).

INFERENCIA: El valor exacto para PostgreSQL depende del perfil de consultas en producción. `docker stats` en el VPS revelaría el uso real. Cómo verificar con el owner: `ssh dobacksoft-vps && docker stats --no-stream`.

#### Criterio de verificacion
```bash
grep "mem_limit" docker-compose.yml
# debe mostrar mem_limit para: valhalla, backend, frontend, db-backup, db, redis
```

#### Esfuerzo estimado
1h — editar docker-compose.yml + monitorizar durante 24h en producción.

---

### FINDING-T5-02: Upload+CAN pipeline tiene 0 tests activos — ruta crítica no protegida
**Severity:** HIGH
**Domain:** data-integrity
**Action:** FIX
**Classification:** problema real
**Files:** `backend/src/test/integration/upload-to-events.test.ts`, `backend/src/services/CANDecoderService.ts`, `backend/src/services/IngestionProcessor.ts`, `backend/src/services/IngestionService.ts`
**Block:** B7

#### Que esta mal
El flujo upload → CAN parsing → sesión → eventos → KPIs es **la ruta de ingesta central del producto** (archivos ROTATIVO/GPS/ESTABILIDAD desde dispositivos Doback). Actualmente:

1. `upload-to-events.test.ts` está marcado con `describe.skip` con el comentario "hasta configurar infraestructura de test".
2. `CANDecoderService.ts` — **0 tests** (ningún archivo de test lo importa).
3. `IngestionProcessor.ts` — **0 tests**.
4. `IngestionService.ts` — **0 tests**.

El scanner de cobertura reporta `functions: 46%` / `lines: 39%` global, pero esos porcentajes incluyen funciones de servicios auxiliares. Las funciones más críticas del pipeline de ingesta no contribuyen a ese porcentaje — están excluidas implícitamente por la falta de test.

#### Codigo evidencia
```bash
# Verificado con grep en todos los *.test.ts del repo:
grep -r "CANDecoderService\|IngestionProcessor\|IngestionService" backend/src --include="*.test.ts"
# Resultado: sin output (0 matches)
```

```typescript
// backend/src/test/integration/upload-to-events.test.ts:21-22
// Está saltado (describe.skip) hasta configurar infraestructura de test.
describe.skip('Upload to Events Flow', () => {
```

#### Root cause
La infraestructura de test con base de datos real (PostgreSQL+PostGIS) se completó en T5-02 de v14. El test skipeado `upload-to-events.test.ts` precede a esa infraestructura y no fue reactivado.

#### Impacto de negocio
Una regresión en el parsing CAN o en la lógica de procesamiento de sesiones pasaría a producción sin detección. Los datos de telemetría de vehículos de emergencia podrían corromperse silenciosamente.

#### Solucion propuesta
1. Reactivar `upload-to-events.test.ts`: remover `describe.skip`, adaptar setup a la infraestructura actual (`testDatabase.ts` + `testDataFactory.ts`).
2. Añadir al menos un test smoke para `CANDecoderService` que verifique que un archivo CAN real (o fixture) produce el número correcto de señales decodificadas.

#### Criterio de verificacion
```bash
# Después del fix:
grep -r "describe.skip" backend/src/test/integration/upload-to-events.test.ts
# debe: 0 matches (no hay skip)
npx jest --testPathPattern="upload-to-events" --passWithNoTests
# debe: tests ejecutan y pasan
```

#### Esfuerzo estimado
4-8h — reactivar test + adaptar setup + crear fixture de archivo CAN mínimo.

---

### FINDING-T5-03: `events.integration.test.ts` y `vehicles.integration.test.ts` están skipeados — dos rutas críticas sin integración activa
**Severity:** MEDIUM
**Domain:** data-integrity
**Action:** FIX
**Classification:** problema real
**Files:** `backend/src/__tests__/integration/events.integration.test.ts` (línea 5), `backend/src/__tests__/integration/vehicles.integration.test.ts` (línea 7)
**Block:** B7

#### Que esta mal
```typescript
// events.integration.test.ts:5
describe.skip('Events Integration Tests (API Event schema difiere del test - pendiente adaptar)', () => {

// vehicles.integration.test.ts:7
describe.skip('Vehicles Integration Tests', () => {
```

Los tests de integración de eventos y vehículos están completamente skipeados. El comentario del de eventos indica que hay una divergencia entre el schema de la API y el test — esto es una señal de que el test se quedó desactualizado y nadie lo adaptó.

#### Root cause
En v14 se cerró T5-02 (infraestructura de CI para integration tests), pero los tests que ya existían en estado `describe.skip` no fueron actualizados. La infraestructura está disponible; los tests no se adaptaron.

#### Impacto de negocio
Los endpoints de vehículos y eventos son dos de los más usados en la plataforma. Una regresión en CRUD de vehículos o en la API de eventos no sería detectada por CI.

#### Solucion propuesta
Para `events.integration.test.ts`: actualizar el setup para que coincida con el schema actual de `Event` en Prisma (revisar `prisma/schema.prisma` y el controller correspondiente). Para `vehicles.integration.test.ts`: remover el `describe.skip` del wrapper externo; los sub-`describe.skip` internos (endpoints no implementados) son correctos y pueden quedarse.

#### Criterio de verificacion
```bash
grep "describe.skip" backend/src/__tests__/integration/events.integration.test.ts
# debe: 0 matches
grep "describe.skip" backend/src/__tests__/integration/vehicles.integration.test.ts
# debe: 0 matches en el describe principal (el outer wrapper)
npx jest --testPathPattern="(events|vehicles).integration" --passWithNoTests
# debe: tests ejecutan
```

#### Esfuerzo estimado
2-4h por archivo. Total: ~1 día.

---

### FINDING-T5-04: Guardrails scanner (T5-06) con `continue-on-error: true` — 132 violaciones críticas de orgId no bloquean CI
**Severity:** MEDIUM
**Domain:** multi-tenant
**Action:** FIX
**Classification:** problema real
**Files:** `.github/workflows/guardrails.yml` (línea 39), `scripts/guardrails/reports/organizationid-violations.json`
**Block:** B7
**Estado:** ✅ CLOSED 2026-04-17 (commits 3b2ac76c + 6c89a515)

#### Resolución (2026-04-17)

Mecanismo ratchet combinado con scanner tuning:

1. **Reducción de deuda real (commit 3b2ac76c — T5-06 PARTIAL):** se agregaron
   `ORG_LESS_TABLES` (7 modelos chain-safe vía vehicleId/sessionId) y
   `SYSTEM_ADMIN_FILES` (8 archivos admin/system con guard ADMIN/SYSTEM) al
   scanner. 132 → 62 violaciones críticas (53% reducción).
2. **Ratchet gate (commit 6c89a515):**
   - Nuevo `scripts/guardrails/baseline.json` congela el máximo admisible
     por scanner `critical`. Valor actual: Console Logs 0, OrganizationId
     Filters 62.
   - `scripts/guardrails/run-guardrails.ts` compara cada scanner `critical`
     contra el baseline: FAIL si un PR introduce violaciones **nuevas** sobre
     el baseline; PASS si igual o menor; si menor, imprime nudge para bajar
     el baseline en el mismo PR.
   - `.github/workflows/guardrails.yml` retira `continue-on-error: true`.
     El scan es ahora un gate REAL: una 63ª violación orgId hace
     `process.exit(1)` y bloquea el merge.

Política: sólo scanners `critical` se ratchetean. Hardcoded URLs (high) y
Component Size (medium) se siguen reportando sin bloquear CI.

#### Que esta mal
El scanner de guardrails detecta 132 violaciones críticas de `organizationId` en 42 archivos (queries Prisma sin filtro de org) y el workflow tiene `continue-on-error: true`. Un desarrollador puede subir código que introduce nuevas violaciones de aislamiento multi-tenant y CI lo aprueba sin aviso bloqueante.

El comentario en `guardrails.yml` línea 36-38 explica la razón:
```yaml
# Sigue informativo porque hoy el repo tiene 175 violaciones críticas pre-existentes
# (5 console.* + 170 organizationId). Retirar continue-on-error cuando bajen a 0 —
# tracking en Audit v14 T5-06 / Sprint 3.
```

Esto es correcto como estado transitorio, pero **sin un mecanismo que detecte nuevas violaciones vs pre-existentes**, el `continue-on-error` es ciego: no distingue entre "violación pre-existente" y "violación nueva introducida por este commit".

#### Codigo evidencia
```yaml
# guardrails.yml:35-39
      - name: 🔍 Run Guardrails Scanners
        id: scan
        continue-on-error: true  # ← nunca bloquea
        run: |
          npx ts-node -P scripts/guardrails/tsconfig.json scripts/guardrails/run-guardrails.ts scan
```

Último scan (2026-04-16):
- OrganizationId violations: **132 en 42 archivos** — todos severity `critical`
- Archivos con > 5 violaciones: `systemStatus.ts` (11), `ReportsService.ts` (10), `IngestionProcessor.ts` (14), `ProcessingTrackingService.ts` (7), `FileStateManager.ts` (7)

#### Root cause
El `continue-on-error` es la decisión correcta mientras el repo tenga violaciones pre-existentes (no se puede bloquear en 0 de golpe). El gap es que no hay un mecanismo de "ratchet" para el scanner — equivalente a lo que se hizo con coverage thresholds (functions/lines). Hoy el scanner solo informa el total, pero no compara con un baseline para detectar si el último commit subió el número.

#### Impacto de negocio
Un nuevo desarrollador o una refactorización puede introducir una nueva query sin `organizationId` y CI no lo detecta. En un sistema multi-tenant con datos de flotas de emergencia, un data leak cross-org es un incidente grave.

#### Solucion propuesta
Implementar un "violation count ratchet" para el scanner de orgId:
1. Guardar el baseline actual (132) en un archivo `scripts/guardrails/ci/org-baseline.json`.
2. En el CI step, comparar: si `totalViolations > baseline`, salir con código de error.
3. Si `totalViolations <= baseline`, pasar (la deuda pre-existente no bloquea, pero el incremento sí).
4. Remover `continue-on-error` cuando el ratchet esté activo.

```bash
# ci step conceptual
CURRENT=$(cat scripts/guardrails/reports/organizationid-violations.json | jq '.totalViolations')
BASELINE=$(cat scripts/guardrails/ci/org-baseline.json | jq '.baseline')
if [ "$CURRENT" -gt "$BASELINE" ]; then
  echo "ERROR: OrgId violations increased ($BASELINE → $CURRENT)"
  exit 1
fi
```

#### Criterio de verificacion
```bash
# Después del fix:
grep "continue-on-error" .github/workflows/guardrails.yml
# debe: 0 matches (o solo para el scanner de component-size, que es MEDIUM)
# Introducir una query sin orgId en un test branch y verificar que CI falla
```

#### Esfuerzo estimado
4h — implementar ratchet script + actualizar guardrails.yml + crear baseline JSON.

---

### FINDING-T5-05: Pre-commit hook no bloquea — TypeScript errors siempre son `exit 0`
**Severity:** LOW
**Domain:** operations
**Action:** FIX
**Classification:** mejora deseable
**Files:** `.husky/pre-commit` (línea 3-9)
**Block:** B7

#### Que esta mal
```bash
# .husky/pre-commit:3-9
cd backend && npx tsc --noEmit 2>&1 | grep -q "error TS" && {
  echo "TypeScript errors detected..."
  echo "If your changes are clean, commit with: git commit --no-verify"
  exit 0  # ← sale OK aunque haya errores TS
} || exit 0
```

El hook SIEMPRE termina con `exit 0`. El condicional `&& { ... exit 0 } || exit 0` significa: "si hay errores TS → mostrar mensaje → exit 0; si no hay errores → exit 0". En ningún caso bloquea. Además, el mensaje enseña explícitamente el bypass con `--no-verify`.

`.husky/pre-push` es `echo "Pre-push: OK"` — literalmente no hace nada útil.

#### Root cause
El hook fue escrito así para no bloquear dada la deuda de TS errors pre-existentes (1907 errores según T1). Es una decisión pragmática, pero el efecto es que el hook es una ilusión de safety.

#### Impacto de negocio
Un desarrollador puede commitear código TypeScript roto. Esto ya lo atrapa el CI (tsc es bloqueante en `backend-check`), por lo que el impacto es feedback tardío (minutos de CI vs segundos de hook local) en lugar de pérdida de datos. Es una mejora de DX, no un riesgo de producción.

#### Solucion propuesta
Opción mínima: dejar el hook como está y documentar que es decorativo. El CI es el gate real.
Opción mejor (cuando la deuda TS baje): cambiar `exit 0` a `exit 1` cuando hay errores.

Para `.husky/pre-push`: añadir al menos un `npx jest --passWithNoTests --testPathPattern="unit/"` que es rápido (~5s).

#### Criterio de verificacion
El hook se puede dejar como está dado que CI ya tiene el gate. Si se modifica: `git commit` con error TS intencional debe retornar exit code != 0.

#### Esfuerzo estimado
30min — solo si se decide activar. No urgente mientras CI bloquee.

---

### FINDING-T5-06: Deploy sin post-deploy health check — CI declara success antes de verificar que backend responde
**Severity:** MEDIUM
**Domain:** operations
**Action:** FIX
**Classification:** problema real
**Files:** `.github/workflows/deploy.yml` (sección deploy, post `docker compose up -d`)
**Block:** B7

#### Que esta mal
El pipeline de deploy termina con `docker compose up -d backend` y `docker image prune`. No hay ningún step que:
1. Espere que el healthcheck de Docker Compose pase para el backend (el container puede estar "up" pero no "healthy").
2. Haga una verificación externa `GET /api/health → 200` para confirmar que el servicio responde.

Si la nueva imagen falla al arrancar (por ejemplo: error de Prisma en startup, OOM, crash en inicialización) el deploy reporta "success" en GitHub Actions aunque el backend esté reiniciando en bucle.

#### Codigo evidencia
```bash
# deploy.yml — último step del job deploy:
# 7) Up selectivo
docker compose up -d backend
# ...
# 8) Limpieza
docker image prune -af --filter "until=168h"
# FIN — sin verificación post-up
```

El Docker Compose healthcheck existe (`interval: 10s, retries: 10, start_period: 60s`) pero el pipeline no espera que pase.

#### Root cause
El deploy se diseñó con la asunción de que `docker compose up -d` + restart policy `unless-stopped` son suficientes. El healthcheck de Docker es interno al contenedor — el runner no lo inspecciona.

#### Impacto de negocio
Un deploy roto puede pasar como "success" en GitHub. El error se detecta solo cuando un usuario reporta el problema o cuando se revisa manualmente el VPS.

#### Solucion propuesta
Añadir un step post-deploy al final del script de deploy:

```bash
# 9) Post-deploy health check (esperar que backend responda)
echo "🔍 Verificando health del backend..."
MAX_ATTEMPTS=30
ATTEMPT=0
until curl -sf http://127.0.0.1:9998/api/health > /dev/null 2>&1 || [ $ATTEMPT -ge $MAX_ATTEMPTS ]; do
  echo "Esperando backend (intento $ATTEMPT/$MAX_ATTEMPTS)..."
  ATTEMPT=$((ATTEMPT + 1))
  sleep 5
done
if [ $ATTEMPT -ge $MAX_ATTEMPTS ]; then
  echo "❌ Backend no responde después de ${MAX_ATTEMPTS} intentos (health check failed)"
  docker compose logs backend --tail=50
  exit 1
fi
echo "✅ Backend responde correctamente"
```

#### Criterio de verificacion
```bash
# Simular deploy con imagen rota:
# El pipeline debe fallar y mostrar logs del backend
# La verificación se puede hacer en staging primero
grep "Post-deploy health" .github/workflows/deploy.yml
# debe: match del nuevo step
```

#### Esfuerzo estimado
1h — añadir el step + probar en staging.

---

### FINDING-T5-07: Coverage thresholds extremadamente bajos (branches 19%, lines 39%) — ratchet insuficiente para producto comercial
**Severity:** LOW
**Domain:** operations
**Action:** ACCEPT
**Classification:** mejora deseable
**Files:** `backend/jest.config.js` (líneas 53-55)
**Block:** B7

#### Que esta mal
Los thresholds de coverage actuales:
```javascript
coverageThreshold: {
    global: { branches: 19, functions: 46, lines: 39, statements: 36 }
}
```

`branches: 19%` significa que el 81% de las ramas de código no están testadas. El objetivo final declarado en el ratchet es 40/60 (branches 40%, lines 60%). Para un sistema en producción con datos de telemetría de flotas de emergencia, estos valores son bajos — pero son el resultado de un ratchet progresivo correcto desde valores aún más bajos.

#### Root cause
El sistema tiene 820 archivos fuente con servicios muy complejos. La cobertura baja es consecuencia de no haber tenido test desde el inicio. El ratchet progresivo es la estrategia correcta.

#### Impacto de negocio
Las regresiones en lógica de negocio no cubierta (ramas de error handling, edge cases de KPI) pueden llegar a producción. El riesgo es real pero la mitigación (ratchet + subida gradual) es la apropiada.

#### Solucion propuesta
ACCEPT como estado actual. Continuar el ratchet: el próximo bump debería ser `branches: 20` (cuando el medido esté > 20%) y `lines: 40` (cuando medido > 40%). Los FINDING-T5-02 y T5-03 (activar tests skipeados) subirán estos thresholds de forma orgánica.

#### Criterio de verificacion
El threshold actual es auto-verificado por Jest en CI. El siguiente bump manual es el criterio.

#### Esfuerzo estimado
Cero esfuerzo adicional — depende del cierre de T5-02 y T5-03.

---

## Resumen: Verificación de T5-01 y T5-06

### T5-01 (mem_limits backend/frontend/db-backup) — PARCIALMENTE CLOSED

Los contenedores **backend** (`512m`), **frontend** (`256m`), **db-backup** (`256m`), y **valhalla** (`1g`) tienen `mem_limit` en HEAD. El T5-01 original auditaba que el total de mem_limits no superara los 2GB del VPS.

Sin embargo, **`db` (PostgreSQL) no tiene `mem_limit`** — fue excluido del fix original. Esto es un nuevo finding (FINDING-T5-01 en este ciclo). T5-01 original queda como PARTIALLY CLOSED; se abre FINDING-T5-01 de v15 para el gap de PostgreSQL.

**Redis**: tiene `--maxmemory 256mb` a nivel de aplicación pero no `mem_limit` Docker. Es un gap menor porque el proceso Redis mismo respeta los 256MB; el risk es el overhead del proceso Docker (~20-30MB extra). No se abre finding separado — se incluye en la solución de FINDING-T5-01.

### T5-06 (guardrails scanner) — PARTIAL, no bloqueante en CI

`continue-on-error: true` confirmado en `guardrails.yml` línea 39. El scanner corre correctamente, genera reports en `scripts/guardrails/reports/`, y publica comentarios en PRs. Pero no bloquea CI. El último scan detecta 132 violaciones orgId críticas en 42 archivos. Se abre FINDING-T5-04 (este ciclo) para el mecanismo de ratchet que haría el scanner útil como gate sin bloquear en deuda pre-existente.

---

## Critical Path Coverage Estimation

| Flujo | Coverage activa | Notas |
|-------|----------------|-------|
| Auth | ✅ (integration activa) | |
| Multi-tenant | ✅ (unit + integration activos) | |
| Upload/CAN pipeline | ❌ 0 tests activos | FINDING-T5-02 |
| KPI calculation | ⚠️ Solo mock Prisma | No ejercita queries reales |
| Event detection | ✅ (unit + integration activos) | |
| Alert triggering | ⚠️ Solo mock Prisma | |
| StabilityProcessor (SI) | ✅ Golden tests maths | No ejercita DB |
| Training | ⚠️ Integration parcial | |
| PDF generation | ❌ 0 tests activos | |
| Ingestion cron | ❌ 0 tests | |

**Estimación de % cobertura funcional en rutas críticas: ~40%**
Metodología: 10 flujos críticos identificados; 4 con cobertura activa razonable (Auth, Multi-tenant, EventDetector, StabilityProcessor math), 2 con cobertura parcial/mock (KPI, Alert), 4 con 0 cobertura activa (Upload/CAN, PDF, Ingestion cron, Vehicles integration skipeada).

---

## Cross-refs para otros agentes

- T2 (Architecture): Los cron jobs dinámicos (`ScheduledReportService`, `ReportScheduler`, `DailyProcessingService`) no están en el registry `scheduledTasks` y no se detienen en `stopAllCronJobs()`.
- T3 (Security): Las 132 violaciones de orgId en `organizationid-violations.json` son candidatos a revisión de seguridad real — T3 tiene el scope para determinar cuáles son falsos positivos del scanner vs gaps reales.
- T7 (AI): `fleetmindIndexingWorker` tiene DLQ ausente y concurrencia no limitada — T7 tiene el scope para auditar la robustez del pipeline FleetMind.

---

*T5 Testing, CI & Operations — v15-KARPATHY — 2026-04-17*
