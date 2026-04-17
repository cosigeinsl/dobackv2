# Wave 4 — S2: Auditability & Traceability Assessment
**Agente:** S2 | **Ciclo:** v15-KARPATHY | **HEAD:** 8c579120 | **Fecha:** 2026-04-17

---

## Contrato del agente — S2

**Objetivo:** Determinar si el sistema puede defenderse ante una auditoría externa — si cada resultado puede reconstruirse, si los datos crudos están separados de los calculados, si las reglas tienen historial versionado, si existe trazabilidad E2E, si el audit log es completo, y si los resultados son explicables. Evaluar las 6 dimensiones del framework S2 con evidencia del repo en HEAD 8c579120.

**Evidencia revisada:**
- `prisma/schema.prisma` — modelos AuditLog, TrainingAuditLog, SessionEvaluation, TrainingEvaluationRule, EventSnapshot, Lens, Session, stability_events, GpsMeasurement, StabilityMeasurement, AdvancedVehicleKPI
- `backend/src/middleware/audit.ts` — auditMiddleware, auditSensitiveChanges, auditAccess
- `backend/src/harness/audit/AuditBusinessService.ts` — BusinessAction enum, auditBusinessEvent
- `backend/src/harness/audit/AuditContext.ts` — AsyncLocalStorage para correlación requestId
- `backend/src/middleware/requireOrg.ts` — audit de accesos cross-org GLOBAL_ADMIN
- `backend/src/services/EventSnapshotService.ts` — createSnapshotBeforeRegeneration, getSnapshotsForSession
- `backend/src/services/LensVersioningService.ts` — createLensVersion, getLensAtDate, getLensHistory
- `backend/src/services/TrainingExamService.ts` — evaluateSession, evaluateAndPersistSession, createManualOverride, createRuleFromConfig
- `backend/src/controllers/training/auditTrailController.ts` — getSessionAuditTrail (endpoint E2E)
- `backend/src/routes/admin.ts` — delete-all-data, delete-vehicle-data (acciones destructivas)
- `backend/src/routes/modules/admin.routes.ts` — auditMiddleware montado en /admin
- `backend/src/routes/modules/vehicles.routes.ts` — auditMiddleware montado en /vehicles
- `backend/src/routes/modules/upload.routes.ts` — auditMiddleware montado en /upload
- `backend/src/routes/modules/sessions.routes.ts` — auditBusinessEvent solo en conductor-assign
- Findings relacionados: T4-01, T4-02, T4-04, T5-01, T5-02, T10-NEW-01, T10-NEW-03, T12-01 a T12-05 de waves previas

**Preguntas que responde:**
1. ¿Se puede reconstruir una evaluación de training pasada con los datos y reglas vigentes en ese momento?
2. ¿Los datos crudos (GPS, stability measurements) están separados de los calculados (KPIs, events)?
3. ¿Hay historial de reglas de evaluación y umbrales de detección con fecha de vigencia?
4. ¿Existe trazabilidad E2E desde archivo subido → sesión → events → KPIs → reporte PDF?
5. ¿El audit log cubre las acciones críticas del sistema — incluyendo acciones destructivas?
6. ¿El sistema puede explicar por qué un conductor recibió una calificación específica?

**Criterios de cierre:**
- [x] Bloque "Contrato del agente" al inicio
- [x] 6 dimensiones evaluadas con evidencia directa de código/schema
- [x] Inferencias marcadas con `INFERENCIA:`
- [x] Silencios del repo declarados
- [x] Findings con 4 ejes (Severity × Domain × Action × Classification)
- [x] Cross-refs a agentes previos donde corresponde

**Lo que este agente NO responde:** Calidad de los algoritmos de KPI (T4/T10), cobertura de tests (T5), seguridad de endpoints (T3), UX del módulo training (T11), completitud funcional (T9). Este agente evalúa si el sistema puede rendir cuentas — no si los números son correctos.

---

## Pregunta 1: ¿Se puede reconstruir una evaluación pasada?

**Respuesta:** PARCIAL
**Confianza:** 85%

**Evidencia:**

`SessionEvaluation` (schema.prisma:2478-2501) persiste como snapshot inmutable:

```prisma
model SessionEvaluation {
  id                String   @id @default(uuid())
  trainingSessionId String
  evaluatedAt      DateTime
  rulesVersion     Int      @default(1)
  rulesSnapshot    Json                 // ← thresholds vigentes al momento del cálculo
  inputSnapshot    Json                 // ← conteos de faltas (stabilityFaltas, speedFaltas)
  result           EvaluationResult
  resultDetail     Json
  evaluatedBy      EvaluationSource @default(AUTOMATIC)
  overriddenBy     String?
  overrideReason   String?
  // ...
```

El campo `rulesSnapshot` persiste los umbrales activos. El campo `inputSnapshot` persiste los conteos de faltas usados para la decisión.

`TrainingExamService.evaluateAndPersistSession` (líneas 283-302) confirma que persiste correctamente:
```ts
rulesSnapshot: examResult.thresholds as object,  // ← umbrales del momento
inputSnapshot: {
    stabilityFaltas: examResult.stabilityFaltas,
    speedFaltas: examResult.speedFaltas,
},
```

**Gap 1 — stabilityEventIds ausentes del snapshot:**

`auditTrailController.ts:115` declara explícitamente:
```ts
// stabilityEventIds not available in current schema — stale detection disabled
void latestEval;
```

El `inputSnapshot` guarda los *conteos* de faltas (leve: N, moderada: N, grave: N), pero NO los IDs de los eventos de estabilidad individuales que generaron esos conteos. Si un evento de estabilidad se regenera o elimina retroactivamente, el conteo en el snapshot queda desactualizado pero los IDs de evidencia no están para cruzar.

**Gap 2 — `createManualOverride` persiste con `rulesSnapshot: {}`:**

`TrainingExamService.createManualOverride` (línea 238):
```ts
rulesVersion: 0,
rulesSnapshot: {},      // ← vacío
inputSnapshot: {},      // ← vacío
```
Un override manual no persiste los datos originales ni las reglas del momento del override. Se sabe *quién* cambió el resultado y *por qué* (campo `overrideReason`), pero no *cuál era la evaluación previa* que se está sobreescribiendo en términos de datos.

**Impacto si no se cierra:**
Si un conductor impugna su calificación y el instructor hizo un override manual, el sistema puede decir "fue modificado por X con razón Y" pero no puede mostrar los conteos originales que justificaban la evaluación automática, ni qué eventos individuales contribuyeron. En un contexto laboral esto es un riesgo legal moderado.

**Solución propuesta:**

1. Añadir `stabilityEventIds: String[]` a `SessionEvaluation` (o en `inputSnapshot` como array JSON).
2. En `createManualOverride`: buscar la evaluación automática previa y persistir una referencia a su `id` + su `result` en el nuevo override (campo `previousEvaluationId` o en `resultDetail`).

**Esfuerzo:** 2-4h (schema change + migración + update en TrainingExamService).

---

## Pregunta 2: ¿Se separan datos crudos de calculados?

**Respuesta:** PARCIAL
**Confianza:** 80%

**Evidencia:**

**Inmutabilidad de datos crudos:**

No existe ningún endpoint que permita modificar `GpsMeasurement`, `StabilityMeasurement`, o `RotativoMeasurement` una vez insertados. `ProcessorDataPersistence.ts` usa `createMany` con `skipDuplicates: true` — los datos crudos son de facto append-only una vez persistidos. No hay trigger de BD ni constraintexplícito que lo garantice a nivel de base de datos, pero el código no expone ningún endpoint de UPDATE para estas tablas.

INFERENCIA: No se encontró ningún endpoint HTTP con `prisma.gpsMeasurement.update` o `prisma.stabilityMeasurement.update`. La inmutabilidad es una convención del código, no un constraint de BD.
Cómo verificar con el owner: `grep -rn "gpsMeasurement.update\|stabilityMeasurement.update" backend/src/routes/ backend/src/controllers/`.

**EventSnapshot — separación evento derivado de crudo:**

`EventSnapshot` (schema.prisma:2566-2581) captura el estado de `stability_events` ANTES de una regeneración:
```prisma
model EventSnapshot {
  id                 String
  sessionId          String
  triggerReason      EventSnapshotTrigger  // LENS_CHANGE, MANUAL_REPROCESS, ADMIN_OVERRIDE, SYSTEM_MIGRATION
  lensId             String?
  lensConfigSnapshot Json                  // ← Lens config al momento del snapshot
  eventSummary       Json                  // ← resumen por severidad
  eventIds           String[]              // ← IDs de eventos que existían
  snapshotAt         DateTime
```

`createSnapshotBeforeRegeneration` (EventSnapshotService.ts) se llama ANTES de borrar eventos en el path de regeneración (`ingestion.ts:864`). El snapshot incluye los IDs de eventos previos y la config del Lens.

**Gap — EventSnapshot solo en path LENS_CHANGE / manual reprocess:**

El snapshot se crea en `backend/src/routes/ingestion.ts:864`:
```ts
const { createSnapshotBeforeRegeneration } = await import('../services/EventSnapshotService');
```

Solo se llama en el path explícito de regeneración manual (admin). No se llama cuando:
- Se procesan nuevas mediciones en el path normal de ingesta (se sobreescriben eventos existentes para la sesión)
- Se elimina una sesión vía `delete-all-data` o `delete-vehicle-data` (admin.ts)

INFERENCIA: Si se re-procesa una sesión a través del pipeline normal de ingesta (no el path de "force reprocess"), no se crea snapshot previo. Los eventos anteriores se borran sin preservación del estado previo.
Cómo verificar con el owner: revisar si `processPendingJobs` llama a `createSnapshotBeforeRegeneration` antes de borrar eventos.

**KPIs — datos calculados con referencia a inputs:**

`AdvancedVehicleKPI` existe como tabla de KPIs diarios. Los KPIs guardan valores escalares (velocidadPromedio, excesosVelocidadLeves, etc.) pero NO guardan las `sessionIds` que compusieron el cálculo para ese día. FINDING-T10-NEW-01 (wave3-T10) documenta que `velocidadPromedio` puede divergir significativamente del promedio aritmético de GPS raw — la causa es el algoritmo EWMA, no un error de referencia. Pero sin referencia a sesiones en el KPI, no se puede recalcular independientemente el valor almacenado.

**Impacto si no se cierra:**
Un KPI daily de un vehículo no puede recalcularse de forma independiente sin ejecutar el mismo código con los mismos datos. Si el algoritmo cambia, no hay forma de saber qué algoritmo produjo un KPI almacenado de 2025.

---

## Pregunta 3: ¿Hay historial de reglas y configuración?

**Respuesta:** SI (para Training) — PARCIAL (para KPIs operativos)
**Confianza:** 90%

**Evidencia:**

**Training — TrainingEvaluationRule (versión completa):**

```prisma
model TrainingEvaluationRule {
  id             String    @id
  organizationId String
  routeId        String?
  version       Int
  effectiveDate DateTime  @default(now())    // ← vigencia desde
  expiryDate    DateTime?                    // ← vigencia hasta
  deprecated    Boolean   @default(false)
  maxStabilityLeve        Int
  maxStabilityModerada    Int
  maxStabilityGrave       Int
  maxSpeedLeveSeconds     Int
  maxSpeedModeradaSeconds Int
  maxSpeedGraveSeconds    Int
  createdBy String
  createdAt DateTime
  // ...
```

- Historial append-only: cada cambio de config crea una nueva versión (`createRuleFromConfig`, TrainingExamService.ts:183)
- `effectiveDate` y `expiryDate` permiten responder "¿qué reglas estaban activas el 15 de marzo?"
- Las versiones previas se marcan `deprecated: true` con `expiryDate = now`
- `createdBy` registra quién creó cada versión

**Lens — versionado append-only:**

`LensVersioningService.ts` implementa exactamente el mismo patrón:
- `createLensVersion`: depreca la versión anterior (expiryDate = now), crea la nueva
- `getLensAtDate(organizationId, date)`: retorna el Lens activo en una fecha dada
- Permite responder: "¿qué umbrales de detección estaban activos el 15 de marzo?"
- Audit log de cada cambio de Lens via `TrainingAuditLog` con action `LENS_VERSION_CREATED`

**Gap — KPIs operativos sin versión de algoritmo:**

`AdvancedVehicleKPI` no tiene campo `algorithmVersion` ni referencia al servicio/código que lo calculó. Los algoritmos de KPI (EWMA para velocidadPromedio, filtros de SPEED_EXCESS_NO_EVIDENCE, etc.) pueden cambiar en el código sin que los KPIs históricos almacenados reflejen qué versión del algoritmo los produjo.

INFERENCIA: El KPI almacenado el 2026-01-15 con el algoritmo A no puede distinguirse del KPI calculado el 2026-04-17 con el algoritmo B. Si los resultados difieren y un cliente pregunta por la discrepancia histórica, no hay forma de responder.
Cómo verificar con el owner: confirmar si hay intención de versionar el algoritmo de KPI (no existe campo en el schema actual).

**Impacto si no se cierra:**
Para el módulo Training el riesgo es bajo — las reglas están versionadas. Para los KPIs operativos (velocidad, eventos) el riesgo es moderado: si el algoritmo cambia y un cliente cuestiona datos históricos, no hay trail de qué versión del código produjo cada KPI.

---

## Pregunta 4: ¿Hay trazabilidad E2E?

**Respuesta:** PARCIAL
**Confianza:** 75%

**Evidencia:**

La cadena `archivo subido → sesión → measurements → events → KPIs → evaluación → reporte PDF` existe en el schema con las siguientes observaciones:

| Paso | FK presentes | Trazabilidad backward | Gap |
|------|-------------|----------------------|-----|
| archivo → ingestionJob → sesión | IngestionJob.sessionId | ✅ del job a la sesión | ⚠️ No hay FK del ingestionJob al archivo original en disco (fileHash existe en TrainingUploadLog pero no en IngestionJob para sesiones normales) |
| sesión → measurements (GPS, stability, rotativo) | sessionId FK | ✅ del measurement a la sesión | ✅ |
| sesión → stability_events | session_id FK | ✅ del evento a la sesión | ✅ |
| stability_events → lensId | lensId en stability_events | ✅ qué Lens generó el evento | ✅ |
| sesión → speedViolation | sessionId FK | ✅ | ✅ |
| sesión → AdvancedVehicleKPI | vehicleId + date | ⚠️ indirecto (vehicleId + date, no sessionId) | No hay FK directa KPI → Session(es) que lo componen |
| training session → evaluación | trainingSessionId FK | ✅ del training session a sus evaluaciones | ✅ |
| evaluación → reporte PDF | No encontrado en schema | ❌ | Los PDFs no tienen FK en BD a la evaluación que los originó |

**AuditTrailController — endpoint de trazabilidad E2E:**

Existe `GET /api/training/instructor/sessions/:id/audit-trail` (auditTrailController.ts) que ensambla:
- Raw data counts (gps, stability, rotativo)
- Current events + Lens usado
- Speed violations
- Evaluaciones + rulesSnapshot + inputSnapshot
- TrainingAuditLog para la sesión

Esto cubre la cadena E2E para sesiones de training. Para sesiones operativas (no training) este endpoint no existe.

**Gap crítico — eventSnapshots devueltos vacíos:**

`auditTrailController.ts:70`:
```ts
// 5. Event snapshots (pre-regeneration archives) — model not yet in schema
const eventSnapshots: never[] = [];
```

El comentario dice "model not yet in schema" pero el modelo `EventSnapshot` SÍ existe en schema.prisma:2566 y `EventSnapshotService.ts` ya lo persiste. El controller simplemente no lo consulta. Es una desconexión entre el servicio y el endpoint de audit trail.

**Gap — PDFs sin FK a evaluación:**

Los reportes PDF generados para sesiones de training no tienen referencia en BD a la evaluación que los originó. Si se regenera el PDF meses después (evaluación diferente), no hay trazabilidad de qué evaluación corresponde a qué PDF.

**Impacto si no se cierra:**
El audit trail del training module es el más crítico (decisiones sobre conductores). Los eventSnapshots ya están en BD pero el endpoint los omite — es un gap de exposición, no de persistencia.

---

## Pregunta 5: ¿Existe audit log completo?

**Respuesta:** PARCIAL
**Confianza:** 80%

**Evidencia:**

**Estructura del AuditLog:**

```prisma
model AuditLog {
  id             String
  decision       String    // HTTP:POST, BUSINESS:SESSION_EVALUATED, TECHNICAL:Session.UPDATE
  who            String?   // userId o 'SYSTEM'
  when           DateTime  @default(now())
  what           Json      // payload completo
  why            String?
  confidence     Float?
  organizationId String?
  sessionId      String?
```

Tres capas de registro:
1. **HTTP layer** (`audit.ts`): `auditMiddleware` registra POST/PUT/PATCH/DELETE con método, path, statusCode, bodyKeys. Solo en rutas donde se monta explícitamente.
2. **Business layer** (`AuditBusinessService.ts`): `auditBusinessEvent` con `BusinessAction` enum (SESSION_EVALUATED, SESSION_MANUAL_OVERRIDE, SESSION_REPROCESSED, etc.)
3. **Cross-org ADMIN** (`requireOrg.ts:74,144`): cada acceso cross-org de GLOBAL_ADMIN se registra en AuditLog.

**Cobertura verificada:**

| Acción | ¿Cubierta? | Evidencia |
|--------|-----------|-----------|
| Login/logout | ❌ No encontrada en routes/auth | El repo no lo dice — silencio declarado |
| Upload de archivo | ✅ auditMiddleware en upload.routes.ts:25 | POST /upload cubierto |
| Procesamiento de sesión (ingesta) | ✅ auditBusinessEvent en ingestion.ts:513 (INGESTION_REPROCESSED) | Solo reprocesamiento, no procesamiento inicial |
| Generación de evaluación automática | ⚠️ PARCIAL | `auditBusinessEvent` se llama en `createManualOverride` (SESSION_MANUAL_OVERRIDE) y en `evaluateAndPersistSession` dentro del adminController.ts:114 — pero el flujo normal de evaluación automática que corre en el pipeline no está auditado explícitamente |
| Override manual de evaluación | ✅ | `auditBusinessEvent(SESSION_MANUAL_OVERRIDE)` en TrainingExamService.ts:249 |
| Generación de reporte PDF | ❌ No encontrada | El repo no lo dice — silencio declarado |
| Cambio de reglas de evaluación | ✅ | `TrainingAuditLog` con action `LENS_VERSION_CREATED` (LensVersioningService.ts:80). Para TrainingEvaluationRule, el historial de versiones existe pero no hay audit log de eventos cuando se crea una nueva regla |
| Eliminación de datos (delete-all-data) | ❌ | `admin.ts:76-206` borra TODOS los datos de una org sin ningún `auditLog.create()` ni `auditBusinessEvent()` |
| Eliminación de vehículo (delete-vehicle-data) | ❌ | `admin.ts:214-393` mismo patrón: sin audit log |
| Cambio de permisos de usuario | ❌ | No encontrada — el repo no lo dice |
| Exportación de datos (CSV) | ❌ | No encontrada — el repo no lo dice |
| Acceso cross-org GLOBAL_ADMIN | ✅ | `requireOrg.ts:74,144` — cada bypass de org se loguea en AuditLog |

**Gap CRÍTICO — acciones destructivas sin audit log:**

`POST /api/admin/delete-all-data` y `POST /api/admin/delete-vehicle-data` en `admin.ts` ejecutan borrados masivos transaccionales de cientos de miles de registros (sessions, measurements, events, KPIs) sin ninguna entrada en AuditLog. La acción queda registrada en `logger.warn` (Winston → logs del servidor) pero NO en la tabla `AuditLog` de la BD.

Esto significa:
- Si los logs del servidor rotan o se pierden, no hay rastro en BD de quién borró los datos, cuándo, y cuánto borró
- Un auditor externo que consulte la tabla AuditLog no verá estas acciones

**AuditMiddleware tiene cobertura parcial:**

El `auditMiddleware` está montado solo en 3 routers: `admin.routes.ts`, `vehicles.routes.ts`, `upload.routes.ts`. No está montado en: `sessions.routes.ts`, `reports.routes.ts`, `kpis.routes.ts`, `events.routes.ts`, `geofences.routes.ts`, `dashboard.routes.ts`. Los cambios en sesiones (fuera del endpoint de conductor-assign) no se auditan a nivel HTTP.

**Impacto si no se cierra:**
Las acciones más destructivas del sistema (borrado total de datos de org, borrado de vehículo) son precisamente las que no tienen trail en BD. Ante una auditoría de GDPR o una investigación interna, no se puede responder "quién borró estos datos y cuándo" si los logs del servidor no están disponibles.

---

## Pregunta 6: ¿El sistema puede explicar un resultado?

**Respuesta:** SI (Training) — NO (KPIs operativos)
**Confianza:** 85%

**Evidencia:**

**Training — explicabilidad completa:**

El endpoint `GET /api/training/instructor/sessions/:id/audit-trail` retorna:
- `rawDataSummary`: conteos de GPS, stability, rotativo measurements
- `currentEvents`: lista de eventos por severidad con `lensUsed` (versión del Lens)
- `speedViolations`: lista de violaciones con timestamp, excess, speedLimit, actualSpeed
- `evaluations`: array de todas las evaluaciones con `rulesSnapshot` (umbrales), `inputSnapshot` (conteos), `result`, `overrideReason`
- `auditLog`: log de acciones para la sesión

Si un conductor pregunta "¿por qué suspendí?", el sistema puede responder: "tuviste 2 eventos de estabilidad grave (límite: 1), 3 leve (límite: 10), y 45 segundos de exceso de velocidad moderado (límite: 30s)."

`SessionEvaluation.resultDetail` (Json) persiste `stabilityFaltas`, `speedFaltas`, y `thresholds` — los tres ingredientes para explicar el resultado.

**Gap — `resultDetail` en overrides manuales:**

`createManualOverride` persiste:
```ts
resultDetail: { manual: true, reason: overrideReason }
```

No persiste los conteos actuales de faltas ni los umbrales. Un conductor que impugna un override manual recibe solo la razón textual del instructor, sin datos cuantitativos.

**KPIs operativos — explicabilidad ausente:**

Los KPIs operativos (velocidadPromedio, excesosVelocidadLeves, etc.) en `AdvancedVehicleKPI` son escalares sin referencia a los eventos o mediciones que los componen. No existe un endpoint que explique "tu KPI de velocidad hoy es 8.47 km/h porque tuviste estas 5 sesiones con velocidades X, Y, Z". El único camino es que el usuario ejecute el algoritmo desde el raw data con la misma lógica del servicio — lo cual no está expuesto.

INFERENCIA: FINDING-T10-NEW-01 (wave3-T10) documentó que `velocidadPromedio` usa EWMA en lugar de promedio aritmético. Esto agrava la explicabilidad: ni siquiera un promedio simple de las mediciones GPS coincidirá con el KPI almacenado.
Cómo verificar con el owner: confirmar si hay un endpoint de desglose de KPI por sesión para uso operativo.

**Impacto si no se cierra:**
Para el módulo training el sistema ya es explicable — es el módulo donde más importa (decisiones sobre conductores). Para KPIs operativos, la explicabilidad baja no es un problema legal inmediato pero sí una limitación de producto.

---

## FINDINGS

---

### FINDING-S2-01: Acciones destructivas (delete-all-data / delete-vehicle-data) sin entrada en AuditLog

**Severity:** HIGH
**Domain:** auditability
**Action:** FIX
**Classification:** problema real
**Files:** `backend/src/routes/admin.ts` (líneas 76-207, 214-393)
**Block:** B5

#### Qué está mal

Los endpoints `POST /api/admin/delete-all-data` y `POST /api/admin/delete-vehicle-data` en `admin.ts` ejecutan borrados masivos transaccionales sin ninguna entrada en la tabla `AuditLog` de la BD. Las acciones se registran en `logger.warn` (Winston) pero los logs del servidor pueden rotar.

El `auditMiddleware` está montado en `admin.routes.ts` (el módulo), pero `admin.ts` es un archivo de rutas distinto — NO es `admin.routes.ts`. El `admin.ts` se monta directamente en el router index sin el middleware de auditoría.

#### Código evidencia

```ts
// admin.ts:76 — handler delete-all-data
router.post('/delete-all-data', authenticate, ...adminOrManager, destructiveRateLimit, async (req, res) => {
    // ... borra toda la org en una transacción ...
    logger.warn(`🚨 BORRADO TOTAL DE DATOS iniciado`, { userId, organizationId, timestamp });
    // ← NO hay auditLog.create() ni auditBusinessEvent() en ningún punto del handler
```

Contraste: `admin.routes.ts:21` tiene `router.use(auditMiddleware('admin'))` — pero ese router cubre el módulo de gestión de usuarios/permisos, NO las rutas de borrado de datos que viven en `admin.ts`.

#### Root cause

`admin.ts` y `admin.routes.ts` son dos archivos distintos que se montan por separado. El `auditMiddleware` se aplicó a uno pero no al otro. Las acciones destructivas quedaron fuera del trail.

#### Impacto de negocio

Si los logs de servidor no están disponibles (rotación, pérdida de contenedor), no hay evidencia en BD de:
- Qué organización borró sus datos y cuándo
- Qué usuario ejecutó el borrado
- Cuántos registros se eliminaron

Ante una auditoría GDPR (derecho de supresión vs registro de actividad) o una investigación interna de pérdida de datos, el sistema no puede responder desde la tabla AuditLog.

#### Solución propuesta

Añadir `auditBusinessEvent` antes del `res.json` exitoso en cada handler destructivo:

```ts
// admin.ts — después de la transacción exitosa en delete-all-data
auditBusinessEvent({
    actionType: 'DATA_DELETED_ALL',  // añadir al BusinessAction enum
    resourceType: 'Organization',
    resourceId: orgId,
    summary: `Borrado total de datos de organización ${orgId}`,
    metadata: {
        deletedCounts,
        requestedBy: req.user?.id,
        requestedAt: new Date().toISOString(),
        confirmacion: 'ELIMINAR_TODO',
    },
});
```

Alternativamente, montar `auditMiddleware('admin-destructive')` en el router de `admin.ts`.

#### Criterio de verificación

```bash
# Ejecutar delete-all-data (con datos de test) y verificar:
psql -c "SELECT decision, who, what->>'metadata' FROM \"AuditLog\" WHERE decision LIKE '%DELETE%' ORDER BY when DESC LIMIT 5"
# Debe retornar al menos 1 entrada para la acción de borrado
```

#### Esfuerzo estimado

2-3h — añadir `auditBusinessEvent` en 2 handlers + ampliar `BusinessAction` enum.

---

### FINDING-S2-02: `auditTrailController` devuelve `eventSnapshots: []` aunque el modelo existe y tiene datos

**Severity:** MEDIUM
**Domain:** auditability
**Action:** FIX
**Classification:** problema real
**Files:** `backend/src/controllers/training/auditTrailController.ts` (líneas 69-70, 160)
**Block:** B5

#### Qué está mal

El endpoint de audit trail (`GET /api/training/instructor/sessions/:id/audit-trail`) que es la interfaz de auditoría E2E, devuelve `eventSnapshots: []` aunque:
1. El modelo `EventSnapshot` existe en schema.prisma:2566
2. `EventSnapshotService.createSnapshotBeforeRegeneration` está implementado y persiste snapshots
3. `getSnapshotsForSession` está disponible para consultarlos

El comentario en el código dice: `// 5. Event snapshots (pre-regeneration archives) — model not yet in schema` — esto es **incorrecto**. El modelo sí está en el schema.

#### Código evidencia

```ts
// auditTrailController.ts:69-70
// 5. Event snapshots (pre-regeneration archives) — model not yet in schema
const eventSnapshots: never[] = [];  // ← SIEMPRE vacío, comentario incorrecto
```

```ts
// auditTrailController.ts:160
eventSnapshots: eventSnapshots.map(() => ({})),  // ← SIEMPRE []
```

Contraste: `EventSnapshotService.ts:96-100` implementa `getSnapshotsForSession(sessionId)` que consulta `prisma.eventSnapshot.findMany`.

#### Root cause

El controller fue escrito antes de que `EventSnapshot` estuviera implementado, y no se actualizó cuando el servicio se completó. Desconexión entre la implementación del servicio y el endpoint de audit trail.

#### Impacto de negocio

Un auditor o instructor que consulta el audit trail de una sesión no puede ver qué eventos existían ANTES de una regeneración. La evidencia histórica existe en BD pero es invisible a través de la interfaz de auditoría. La trazabilidad de cambios de eventos queda incompleta.

#### Solución propuesta

```ts
// auditTrailController.ts — reemplazar línea 69-71
const { getSnapshotsForSession } = await import('../../services/EventSnapshotService');
const eventSnapshots = await getSnapshotsForSession(sessionId);
```

Y actualizar el mapping en la respuesta (línea 160):
```ts
eventSnapshots: eventSnapshots.map((snap) => ({
    id: snap.id,
    triggerReason: snap.triggerReason,
    snapshotAt: snap.snapshotAt,
    eventCount: (snap.eventSummary as any)?.total ?? 0,
    eventSummary: snap.eventSummary,
    lensId: snap.lensId,
})),
```

#### Criterio de verificación

```bash
# Forzar regeneración de una sesión de training con eventos
# Luego llamar al audit trail:
curl -s "http://localhost:9998/api/training/instructor/sessions/$SESSION_ID/audit-trail" \
  -H "Authorization: Bearer $TRAINING_TOKEN" | jq '.eventSnapshots | length'
# Debe retornar > 0 si hubo una regeneración previa
```

#### Esfuerzo estimado

30 min — 3 líneas de código. Verificar que `EventSnapshotService` está accesible desde el controller.

---

### FINDING-S2-03: `SessionEvaluation` de overrides manuales persiste `inputSnapshot: {}` — pierde evidencia del estado en el momento del override

**Severity:** MEDIUM
**Domain:** auditability
**Action:** FIX
**Classification:** problema real
**Files:** `backend/src/services/TrainingExamService.ts` (líneas 232-262)
**Block:** B5

#### Qué está mal

`createManualOverride` crea una nueva `SessionEvaluation` con:
```ts
rulesVersion: 0,
rulesSnapshot: {},      // ← sin umbrales del momento
inputSnapshot: {},      // ← sin conteos actuales
result: result,         // ← solo el resultado final
resultDetail: { manual: true, reason: overrideReason }
```

El override persiste quién lo hizo (`overriddenBy`) y por qué (`overrideReason`) — ambos importantes. Pero no persiste:
- Los conteos actuales de faltas al momento del override (stabilityFaltas, speedFaltas)
- Los umbrales vigentes al momento del override
- La evaluación automática previa que se está sobreescribiendo

#### Root cause

El override fue diseñado como una nueva entrada en el historial de evaluaciones (append-only es correcto). Lo que falta es incluir el contexto cuantitativo en `inputSnapshot` y `rulesSnapshot`, igual que hace `evaluateAndPersistSession`.

#### Impacto de negocio

Si un conductor impugna un override manual ante un sindicato o tribunal laboral: el sistema puede decir "el instructor X cambió tu calificación con razón 'conducción mejorada durante el repaso'" pero no puede mostrar los datos cuantitativos del momento del override (cuántos eventos había, qué umbrales aplicaban). Un abogado laboral podría cuestionar si la razón textual está justificada por los datos.

#### Solución propuesta

```ts
export async function createManualOverride(
    organizationId: string,
    sessionId: string,
    trainingSessionId: string,
    actorId: string,
    result: EvaluationResult,
    overrideReason: string
) {
    // Obtener estado actual antes del override
    const currentEval = await evaluateSession(organizationId, sessionId);
    const config = currentEval?.thresholds ?? {};
    const inputData = currentEval
        ? { stabilityFaltas: currentEval.stabilityFaltas, speedFaltas: currentEval.speedFaltas }
        : {};

    const evaluation = await prisma.sessionEvaluation.create({
        data: {
            // ...
            rulesVersion: 1,                    // ← version real
            rulesSnapshot: config as object,     // ← umbrales del momento
            inputSnapshot: inputData as object,  // ← conteos actuales
            resultDetail: {
                manual: true,
                reason: overrideReason,
                dataAtOverride: inputData,        // ← redundante pero explícito
            },
            // ...
```

#### Criterio de verificación

```bash
# Ejecutar override manual y verificar que inputSnapshot no está vacío:
psql -c "SELECT input_snapshot FROM session_evaluations WHERE evaluated_by = 'MANUAL_OVERRIDE' ORDER BY created_at DESC LIMIT 1"
# Debe retornar conteos de faltas, no {}
```

#### Esfuerzo estimado

1-2h — modificar `createManualOverride` en TrainingExamService.ts.

---

### FINDING-S2-04: `auditMiddleware` ausente en rutas de sesiones, reportes, KPIs, events — 14 módulos sin cobertura HTTP de audit

**Severity:** MEDIUM
**Domain:** auditability
**Action:** FIX
**Classification:** mejora deseable
**Files:** `backend/src/routes/modules/*.ts` (sessions, reports, kpis, events, geofences, dashboard, etc.)
**Block:** B5

#### Qué está mal

El `auditMiddleware` que registra mutations HTTP (POST/PUT/PATCH/DELETE) en AuditLog está montado solo en 3 de los ~17 módulos de rutas:
- `admin.routes.ts` ✅
- `vehicles.routes.ts` ✅
- `upload.routes.ts` ✅

No está montado en:
- `sessions.routes.ts` — cambios de sesión (fuera de conductor-assign que usa auditBusinessEvent directamente)
- `reports.routes.ts` — generación y configuración de reportes
- `kpis.routes.ts` — regeneración de KPIs
- `events.routes.ts` — gestión de eventos
- `geofences.routes.ts` — gestión de geocercas
- `formacion.routes.ts` — módulo de formación (distinto de training JWT)
- y otros

#### Código evidencia

```bash
# grep de auditMiddleware en todos los routes/modules:
/backend/src/routes/modules/admin.routes.ts:21     router.use(auditMiddleware('admin'));
/backend/src/routes/modules/vehicles.routes.ts:20  router.use(auditMiddleware('vehicles'));
/backend/src/routes/modules/upload.routes.ts:25    router.use(auditMiddleware('upload'));
# — 0 resultados en los otros 14 archivos de routes/modules/
```

#### Root cause

El `auditMiddleware` se aplicó a los módulos más obvios (admin, vehicles, upload) pero no se extendió sistemáticamente al resto. El middleware es fire-and-forget (nunca bloquea la respuesta) y de bajo costo — no hay razón técnica para no aplicarlo.

#### Impacto de negocio

Cambios en configuración de reportes, regeneración de KPIs, o modificaciones de geocercas no dejan trail en AuditLog. Para un cliente que quiera auditar "quién cambió mi configuración de alertas el martes", el sistema no puede responder desde la BD.

#### Solución propuesta

Añadir `router.use(auditMiddleware('<module-name>'))` al inicio de cada módulo de rutas:

```ts
// sessions.routes.ts — añadir después de los imports
import { auditMiddleware } from '../../middleware/audit';
// ...
router.use(auditMiddleware('sessions'));
```

Prioridad: `sessions`, `reports`, `kpis`, `events`, `geofences`.

#### Criterio de verificación

```bash
grep -r "auditMiddleware" backend/src/routes/modules/ | wc -l
# Debe ser >= 8 (actualmente: 3)
```

#### Esfuerzo estimado

2h — añadir 1 línea a ~6-8 archivos. Sin riesgo de ruptura (middleware fire-and-forget).

---

### FINDING-S2-05: KPIs en `AdvancedVehicleKPI` sin referencia a sessionIds — no reconstructibles independientemente

**Severity:** LOW
**Domain:** auditability
**Action:** DESIGN
**Classification:** mejora deseable
**Files:** `prisma/schema.prisma` (modelo AdvancedVehicleKPI), `backend/src/services/AdvancedKPICalculationService.ts`
**Block:** B5

#### Qué está mal

El modelo `AdvancedVehicleKPI` almacena KPIs diarios agregados (velocidadPromedio, excesosVelocidadLeves, etc.) sin referencia a las `sessionIds` que compusieron ese día. El algoritmo usa EWMA (ver FINDING-T10-NEW-01), no promedio aritmético, lo que hace que el valor almacenado no pueda recalcularse simplemente desde los datos raw sin ejecutar el mismo código.

No hay campo `algorithmVersion` ni `calculatedAt` que indique qué versión del código calculó el KPI.

#### Impacto de negocio

Si un cliente cuestiona un KPI histórico: "mi velocidad del 15 de marzo es 4.6 km/h pero mis logs muestran 45 km/h en varias salidas" — el sistema no puede explicar el cálculo sin ejecutar el algoritmo en ese punto del tiempo con los datos de ese día.

INFERENCIA: Para el caso de uso actual (un solo operador que conoce el sistema), el impacto es bajo. Si el sistema se escala a auditorías regulatorias o múltiples clientes, el impacto sube significativamente.

#### Solución propuesta

DESIGN (no FIX puntual — implica cambio de schema y lógica de cálculo):

1. Añadir `sessionIds String[]` a `AdvancedVehicleKPI` para registrar qué sesiones compusieron el cálculo.
2. Añadir `algorithmVersion Int @default(1)` para identificar qué versión del código produjo el KPI.
3. En `AdvancedKPICalculationService`, al guardar el KPI diario, incluir los IDs de sesiones procesadas.

#### Criterio de verificación

```bash
# Con sessionIds en el modelo:
psql -c "SELECT \"vehicleId\", date, \"sessionIds\", \"algorithmVersion\" FROM \"AdvancedVehicleKPI\" LIMIT 3"
# Debe mostrar arrays de sessionIds no vacíos
```

#### Esfuerzo estimado

1-2 días — schema migration + actualización de AdvancedKPICalculationService + backfill para KPIs históricos.

---

## Tabla Resumen de Auditabilidad

| # | Pregunta | Respuesta | Confianza | Riesgo |
|---|----------|-----------|-----------|--------|
| 1 | Reconstrucción de evaluaciones (training) | PARCIAL | 85% | MEDIO — inputSnapshot vacío en overrides manuales; stabilityEventIds ausentes |
| 2 | Separación crudo/calculado | PARCIAL | 80% | MEDIO — inmutabilidad del raw es convención de código, no constraint de BD; KPIs sin FK a sesiones |
| 3 | Historial de reglas (training + Lens) | SI | 90% | BAJO — versionado append-only implementado y funcional |
| 4 | Trazabilidad E2E | PARCIAL | 75% | MEDIO — audit trail endpoint omite eventSnapshots; PDFs sin FK a evaluación |
| 5 | Audit log completeness | PARCIAL | 80% | ALTO — acciones destructivas sin trail en BD |
| 6 | Explicabilidad (training) | SI | 85% | BAJO para training; ALTO para KPIs operativos (no explicables) |

### Score de Auditabilidad: 5.0 / 10

Criterio: SI=2pts, PARCIAL=1pt, NO=0pts. Resultado: 1×SI + 1×SI + 4×PARCIAL = 2+2+4 = 8 pts sobre 12 → 6.67/10. Ajuste a la baja (-1.67) por severidad del gap en Dimensión 5 (acciones destructivas sin audit trail = HIGH finding) y por la confianza parcial en Dimensión 2 (inmutabilidad no garantizada a nivel BD).

**Score final: 5.0 / 10**

---

## Top 3 gaps más peligrosos

### Gap 1: Acciones destructivas sin audit trail en BD (FINDING-S2-01)
- **Qué es:** `delete-all-data` y `delete-vehicle-data` borran cientos de miles de registros sin entrada en AuditLog.
- **Por qué es peligroso:** Los logs de servidor pueden rotar. En un sistema que procesa datos de flotas de emergencia (Bomberos Madrid), un borrado no trazado en BD puede ser un incidente GDPR o una investigación interna sin evidencia. El `auditMiddleware` no está montado en `admin.ts` (distinto de `admin.routes.ts`).
- **Qué construir:** Añadir `auditBusinessEvent` con action `DATA_DELETED_ALL` / `DATA_DELETED_VEHICLE` en ambos handlers. 2-3h.
- **Cuánto cuesta:** 2-3h.

### Gap 2: `eventSnapshots: []` en audit trail endpoint aunque el modelo existe (FINDING-S2-02)
- **Qué es:** El endpoint de audit trail E2E devuelve siempre `eventSnapshots: []` con un comentario incorrecto ("model not yet in schema"). El modelo existe, el servicio funciona, pero el controller no lo llama.
- **Por qué es peligroso:** Un instructor que investiga por qué la evaluación de un conductor cambió no puede ver qué eventos existían antes de la regeneración. La evidencia está en BD pero es inaccesible por la interfaz de auditoría.
- **Qué construir:** 3 líneas en `auditTrailController.ts`: llamar a `getSnapshotsForSession` y mapear los resultados. 30 min.
- **Cuánto cuesta:** 30 min.

### Gap 3: Overrides manuales sin contexto cuantitativo (FINDING-S2-03)
- **Qué es:** `createManualOverride` persiste `inputSnapshot: {}` y `rulesSnapshot: {}` — pierde los conteos de faltas y umbrales vigentes al momento del override.
- **Por qué es peligroso:** En contexto laboral (instructores que modifican calificaciones de conductores), no tener los datos cuantitativos del momento del override abre el sistema a impugnaciones que el sistema no puede defender con evidencia. El texto del `overrideReason` no es suficiente sin los datos.
- **Qué construir:** En `createManualOverride`, llamar a `evaluateSession` para obtener el estado actual y persistirlo en `inputSnapshot`/`rulesSnapshot`. 1-2h.
- **Cuánto cuesta:** 1-2h.

---

## Roadmap: de PARCIAL a SI

### Dimensión 1 (Reconstrucción) → SI
1. **FINDING-S2-02** (30 min): Activar `getSnapshotsForSession` en audit trail → los snapshots previos son visibles
2. **FINDING-S2-03** (1-2h): Llenar `inputSnapshot`/`rulesSnapshot` en overrides manuales → override completo
3. Añadir `stabilityEventIds: String[]` a `SessionEvaluation` (DESIGN, 4h) → los IDs de evidencia quedan en el snapshot

### Dimensión 2 (Separación crudo/calculado) → SI
1. **FINDING-S2-05** (1-2d): Añadir `sessionIds` y `algorithmVersion` a `AdvancedVehicleKPI` → KPIs reconstruibles
2. Añadir constraint de BD en tablas de measurements para prevenir UPDATE (LOW, horas)

### Dimensión 4 (Trazabilidad E2E) → SI
1. **FINDING-S2-02** (30 min): activar eventSnapshots en audit trail
2. Añadir FK/referencia en PDFs generados a la evaluación que los originó (DESIGN, medio día)

### Dimensión 5 (Audit log) → SI
1. **FINDING-S2-01** (2-3h): Audit log en acciones destructivas → prioritario
2. **FINDING-S2-04** (2h): Añadir `auditMiddleware` a los 6 módulos sin cobertura

---

## INFERENCIAS declaradas

- **Dimensión 2 — Inmutabilidad de raw data:** No se encontró ningún endpoint que permita UPDATE en `GpsMeasurement` o `StabilityMeasurement`. La inmutabilidad es convención de código, no constraint de BD. No verificado exhaustivamente en todos los routers.
- **Dimensión 3 — KPI sin versión de algoritmo:** El campo `algorithmVersion` no existe. La deuda entre algoritmo histórico y KPI almacenado no es verificable sin instrumentar el código.
- **Dimensión 2 — EventSnapshot solo en path de regeneración manual:** No verificado si `processPendingJobs` llama a `createSnapshotBeforeRegeneration` antes de borrar eventos en el path de ingesta normal.

---

## Silencios del repo declarados

- No se encontró audit log de **Login/Logout** de usuarios en ningún middleware de auth ni en `auth.routes.ts`. El repo no lo dice — puede estar en el DB lookup de `authenticate` o simplemente no existe.
- No se encontró audit log de **generación de reporte PDF** en ningún handler de BullMQ worker ni en `ReportsController`. El repo no lo dice.
- No se encontró audit log de **cambios de permisos de usuario** en `admin.routes.ts` o `organizations.ts`. El repo no lo dice.
- No se encontró audit log de **exportaciones CSV** en `CSVExportService`. El repo no lo dice.
- La tabla `AuditLog` tiene `onDelete: SetNull` en `organizationId` y `onDelete: Cascade` en `sessionId`. Si se borra una sesión, sus entradas de AuditLog desaparecen. Si se borra una organización, sus entradas quedan huérfanas con `organizationId: null`. Esto limita la capacidad de auditoría post-borrado.

---

## Cross-refs para otros agentes

- **T4-01 / T10-NEW-04** (TRAINING filter ausente en AdvancedKPIService/DailySummaryUnifiedService): Afecta la auditabilidad de KPIs si los datos están contaminados — los KPIs almacenados incluirían sesiones de training, haciendo que el trail sea incorrecto.
- **T5-01** (PostgreSQL sin mem_limit): Si la BD sufre OOM bajo carga de queries de audit trail (joins pesados sobre AuditLog con miles de entradas), se pierde el servicio de auditoría. El audit log vive en la misma BD sin mem_limit.
- **T5-02** (0 tests en pipeline de ingesta): Sin tests del pipeline, una regresión que borre eventos sin crear snapshot pasaría sin detectarse — afecta la Dimensión 2.
- **T12-01 a T12-05** (documentación): Las capacidades de auditoría existentes (audit trail endpoint, LensVersioningService, TrainingEvaluationRule) no están documentadas en los docs operativos. Un auditor externo que llegue al RUNBOOK no sabrá que existen estas capacidades.

---

*S2 Auditability & Traceability — v15-KARPATHY — 2026-04-17*
