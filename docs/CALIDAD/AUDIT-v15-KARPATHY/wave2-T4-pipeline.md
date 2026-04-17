# Part IV — Data Pipeline & Integrity
**Agente:** T4 | **Ciclo:** v15-KARPATHY | **HEAD:** 8c579120 | **Fecha:** 2026-04-17

---

## Contrato del agente — T4

**Objetivo:** Determinar si el pipeline E2E (ingesta → parsers → sesiones → eventos → KPIs) produce datos correctos, completos y aislados por organización en HEAD `8c579120`. Responder si el timeout de 300s oculta un problema estructural, si hay training sessions contaminando KPIs operativos, y si los `Math.random()` encontrados en v14 siguen activos en rutas accesibles.

**Evidencia revisada:**
- `backend/src/services/IngestionService.ts` — scanAndEnqueue, loop de organizaciones
- `backend/src/services/IngestionProcessor.ts` — processPendingJobs, filtro organizationId (T4-01), dedup startTime (T4-05)
- `backend/src/services/upload/UnifiedFileProcessorV2.ts` — orquestador, flujo CAN skip
- `backend/src/services/upload/ProcessorDataPersistence.ts` — guardarSesion, transacción 300s, merge path
- `backend/src/services/upload/ProcessorDataPersistence.ts:715` — getOptimalBatchSize
- `backend/src/services/EventDetectorWithGPS.ts` — detectarYGuardarEventos, TRAINING filter check
- `backend/src/services/AdvancedKPICalculationService.ts` — getSessionsForDate (TRAINING filter ✅), getStoredKPIs (organizationId mutable)
- `backend/src/services/AdvancedKPIService.ts` — getSessionsInRange, getAllSessions (TRAINING filter ausente)
- `backend/src/services/KPICalculationService.ts` — legacy facade, precomputados
- `backend/src/services/LensService.ts` — getDefaultLens, fallback hardcodeado
- `backend/src/services/LensVersioningService.ts` — versionado append-only
- `backend/src/services/PostGISGeometryService.ts` — batchFindZonesForPoints, queries parametrizadas
- `backend/src/services/emergencyReportsService.ts` — Math.random() activo
- `backend/src/services/riskZoneAnalysisService.ts` — Math.random() activo
- `backend/src/routes/emergencyReports.ts` — estado real de los endpoints
- `backend/src/routes/modules/reports.routes.ts` — montaje
- `prisma/schema.prisma` — onDelete constraints
- `git show 8c579120` — diff del commit de timeout

**Preguntas que responde:**
1. ¿El timeout 300s en la transacción es un parche o cierra el problema raíz?
2. ¿Las sesiones TRAINING contaminan los KPIs operativos en algún path de cálculo?
3. ¿Hay Math.random() sirviendo datos reales a endpoints accesibles?
4. ¿Hay N+1 queries no resueltos en el pipeline de ingesta?
5. ¿El path de merge training inserta fuera de transacción?
6. ¿T4-01 y T4-05 de v14 siguen cerrados?
7. ¿`AdvancedKPICalculationService.getStoredKPIs` puede retornar datos de otra org?

**Criterios de cierre:**
- [x] Bloque "Contrato del agente" al inicio
- [x] Todos los archivos listados efectivamente revisados
- [x] Verificación explícita del cierre de T4-01 y T4-05
- [x] Findings CRITICAL/HIGH/MEDIUM con 4 ejes
- [x] Inferencias marcadas con `INFERENCIA:`
- [x] Silencios del repo declarados
- [x] Cross-refs a otros agentes donde corresponde
- [x] Risk Register RISK-12 evaluado

**Lo que este agente NO responde:** Seguridad de endpoints HTTP (T3), calidad del frontend de KPIs (T10 — consistencia dashboard vs BD), tests coverage (T5), módulo training en profundidad (T8), UX/responsive (T11), completitud de funcionalidades de producto (T9).

---

## Verificación de findings cerrados en v14

### T4-01: processPendingJobs per-org filter — ✅ CONFIRMED CLOSED
**Evidencia:** `IngestionProcessor.ts:152-168` — el parámetro `organizationId` existe y se aplica en `where`:
```ts
const pendingJobs = await prisma.ingestionJob.findMany({
    where: {
        status: 'PENDING',
        ...(organizationId ? { organizationId } : {})
    },
    // ...
});
```
El caller en `IngestionService` itera per-org y pasa `org.id` en cada llamada. Cerrado correctamente.

### T4-05: Session dedup por startTime — ✅ CONFIRMED CLOSED
**Evidencia:** `ProcessorDataPersistence.ts:415-446` — dedup primario usa `startTime + endTime + sessionNumber`, y el check de race condition (P2002) en líneas 583-608 también verifica con los mismos campos. Cerrado correctamente.

### T10-03: Speed convergence — fuera de scope T4 (cross-ref T10).
### T10-05: Madrid TZ — fuera de scope T4 (cross-ref T10).

---

## Evaluación del commit 8c579120 (timeout 300s)

El commit aumenta `timeout: 60000 → 300000` en la transacción de `guardarSesion`. La justificación del mensaje de commit es correcta: sesiones de 150k+ mediciones de estabilidad tardaban >250s.

**Análisis del root cause:** La transacción incluye en su interior múltiples `createMany` en loops de batch 1000 (líneas 502-570). Para 150k mediciones de estabilidad = 150 llamadas a `tx.stabilityMeasurement.createMany` dentro de la misma transacción de Postgres. El timeout 60s era insuficiente. El timeout 300s pasa en casos actuales pero no resuelve el root cause: el volumen de inserciones dentro de la transacción crece linealmente con el tamaño de la sesión.

**Evaluación:** El timeout aumento es un workaround correcto de emergencia (evitaba un error reproducible). El root cause subyacente — toda la medición dentro de una sola transacción — es una deuda de arquitectura conocida pero no reportada como RISK. Se reporta como MEDIUM aquí.

---

## FINDING-T4-01: TRAINING sessions contaminan KPIs en path range/alltime

**Severity:** HIGH
**Domain:** data-integrity
**Action:** FIX
**Classification:** problema real
**Files:** `backend/src/services/AdvancedKPIService.ts` (lines 272-303)
**Block:** B4

### Qué está mal

`AdvancedKPIService.getSessionsInRange` y `getAllSessions` no excluyen sesiones con `type = 'TRAINING'`. Cuando un vehículo tiene sesiones de entrenamiento y se calcula su KPI en rango de fechas o "alltime", las mediciones de training (GPS, Rotativo, Estabilidad, CAN) se mezclan con las operativas.

### Código evidencia

```ts
// AdvancedKPIService.ts:278-285 — getSessionsInRange
const sessions = await prisma.session.findMany({
    where: {
        vehicleId,
        organizationId,
        startTime: { gte: startOfRange, lte: endOfRange }
        // ❌ FALTA: type: { not: 'TRAINING' }
    },
    select: { id: true, startTime: true, endTime: true }
});

// AdvancedKPIService.ts:295-302 — getAllSessions
const sessions = await prisma.session.findMany({
    where: { vehicleId, organizationId },
    // ❌ FALTA: type: { not: 'TRAINING' }
    select: { id: true, startTime: true, endTime: true },
    orderBy: { startTime: 'asc' }
});
```

**Contraste:** `AdvancedKPICalculationService.getSessionsForDate` (línea 232) sí tiene el filtro correcto:
```ts
type: { not: 'TRAINING' }
```

También lo tienen: `KPIsCalculatorService.ts:255`, `kpiCalculator.ts:564-566`, `DashboardService.ts:45`, `ExecutiveDashboardService.ts:71`, `KPIEngine.ts:57`, `CSVExportService.ts:33`.

### Root cause

`AdvancedKPIService` es una clase paralela/facade que implementa los paths `range` y `alltime` con su propia lógica, sin reusar `getSessionsForDate` del service interno. Al no compartir código, el filtro de training se omitió.

### Impacto de negocio

Los KPIs de un vehículo que participó en sesiones de training (p. ej. formación de conductor nuevo) incluirán kilómetros, tiempo, excesos de velocidad y eventos de training en sus métricas operativas. Los informes de flota mostrarán números inflados o incorrectos. En clientes con uso activo del módulo training, este es un problema real hoy.

### Solución propuesta

```ts
// AdvancedKPIService.ts — getSessionsInRange
const sessions = await prisma.session.findMany({
    where: {
        vehicleId,
        organizationId,
        startTime: { gte: startOfRange, lte: endOfRange },
        type: { not: 'TRAINING' }  // ✅ ADD
    },
    select: { id: true, startTime: true, endTime: true }
});

// AdvancedKPIService.ts — getAllSessions
const sessions = await prisma.session.findMany({
    where: {
        vehicleId,
        organizationId,
        type: { not: 'TRAINING' }  // ✅ ADD
    },
    select: { id: true, startTime: true, endTime: true },
    orderBy: { startTime: 'asc' }
});
```

### Criterio de verificación

```bash
grep -n "type.*not.*TRAINING\|not.*TRAINING" backend/src/services/AdvancedKPIService.ts
# Debe mostrar al menos 2 líneas (una en getSessionsInRange, una en getAllSessions)
```

### Esfuerzo estimado

30 min — 2 líneas en un archivo. No requiere migración ni cambio de schema.

---

## FINDING-T4-02: Math.random() activo en endpoint accesible `/api/reports/emergency`

**Severity:** HIGH
**Domain:** data-integrity
**Action:** FIX
**Classification:** problema real
**Files:** `backend/src/services/emergencyReportsService.ts` (lines 136-155), `backend/src/routes/emergencyReports.ts`, `backend/src/routes/modules/reports.routes.ts:42`
**Block:** B4

### Qué está mal

El router del módulo de reportes de emergencia monta `emergencyReportsRoutes` en `/api/reports/emergency` (via `reports.routes.ts:42`). Los endpoints `POST /daily-summary`, `POST /incident-analysis`, `POST /response-time`, `POST /vehicle-efficiency`, `POST /zone-risk` invocan funciones de `emergencyReportsService` que generan datos completamente ficticios con `Math.random()`.

El archivo `emergencyReports.ts` tiene un comentario en línea 3-5 que dice "todos los endpoints retornan 501" — **esto es falso**. El código real devuelve `200`/`201` con datos aleatorios. El comentario es un artefacto de una intención no implementada.

### Código evidencia

```ts
// emergencyReports.ts:96-116 — POST /daily-summary — devuelve 201, NO 501
const report = await emergencyReportsService.generateDailySummaryReport(reportDate);
res.status(201).json({ success: true, data: report, ... });

// emergencyReportsService.ts:136-155 — datos generados
const sampleData = {
    totalIncidents: Math.floor(Math.random() * 20) + 5,
    criticalIncidents: Math.floor(Math.random() * 5) + 1,
    averageResponseTime: Math.floor(Math.random() * 10) + 5,
    vehiclesDeployed: Math.floor(Math.random() * 15) + 8,
    // ...
```

**El GET `/api/reports/emergency` también devuelve datos en memoria (en-memory Map), no 501.**

### Root cause

La intención documentada (retornar 501 hasta reimplementar con datos reales) no se ejecutó. Los endpoints están activos y retornan datos aleatorios sin ningún indicador al consumidor de que son ficticios.

### Impacto de negocio

Un cliente o integración que consuma `/api/reports/emergency/daily-summary` recibe datos de incidentes, tiempos de respuesta y costos generados con `Math.random()`. Estos varían en cada request. Cualquier decisión operativa basada en estos datos es incorrecta. El comentario falso aumenta el riesgo: un developer que revise el archivo creerá que está deshabilitado.

### Solución propuesta

**Opción A (FIX mínimo — retornar 501 real):**
```ts
// Añadir al inicio de cada handler en emergencyReports.ts:
res.status(501).json({
    success: false,
    error: 'Not implemented — datos reales pendientes de implementación',
    tracking: 'v7.0-audit-finding'
});
return;
```

**Opción B (FIX completo):** Reimplementar `generateDailySummaryReport` consultando `stability_events`, `Session`, `advancedVehicleKPI` de la organización real. Scope de ~1-2 días de desarrollo.

**Acción inmediata recomendada:** Opción A (30 min), luego planificar Opción B.

### Criterio de verificación

```bash
# Verificar que todos los POST handlers retornan 501
curl -s -X POST http://localhost:9998/api/reports/emergency/daily-summary \
  -H "Authorization: Bearer $TOKEN" | jq '.success'
# Debe devolver false con status 501
```

### Esfuerzo estimado

FIX mínimo (Opción A): 30 min, 1 archivo (`emergencyReports.ts`). FIX completo (Opción B): 2-3 días, nuevos queries en el service.

---

## FINDING-T4-03: N+1 en scanAndEnqueue — findMany + loop findUnique por organización

**Severity:** MEDIUM
**Domain:** performance
**Action:** FIX
**Classification:** mejora deseable
**Files:** `backend/src/services/IngestionService.ts` (lines 122-138)
**Block:** B2

### Qué está mal

`scanAndEnqueue` sin `organizationId` ejecuta:
1. `prisma.organization.findMany({ select: { id: true } })` — N organizaciones
2. Para cada org en el loop: `prisma.organization.findUnique({ where: { id: org.id }, select: { name: true } })` — una query por organización

Esto es un N+1: se cargan todas las IDs y luego se hace una query por cada una para obtener el nombre, cuando podría hacerse en una sola query con `{ select: { id: true, name: true } }`.

### Código evidencia

```ts
// IngestionService.ts:122-133
const organizations = organizationId
    ? [{ id: organizationId }]
    : await prisma.organization.findMany({ select: { id: true } }); // Query 1

for (const org of organizations) {
    // Query 2, 3, ..., N — una por organización
    const orgData = await prisma.organization.findUnique({
        where: { id: org.id },
        select: { name: true }
    });
```

### Root cause

El `findMany` inicial selecciona solo `id` por economía, pero luego el nombre se necesita y se busca individualmente. Refactor simple no aplicado.

### Impacto de negocio

En producción con pocas organizaciones (~1-5), el impacto es mínimo (microsegundos adicionales). Si la plataforma escala a más orgs, el cron de ingesta (6h interval) suma N queries extra por ejecución. No es un problema de datos.

### Solución propuesta

```ts
const organizations = organizationId
    ? await prisma.organization.findMany({
          where: { id: organizationId },
          select: { id: true, name: true }
      })
    : await prisma.organization.findMany({ select: { id: true, name: true } });

for (const org of organizations) {
    // org.name ya disponible — sin query adicional
    const folderName = getFolderNameForOrganization(org.name);
    // ...
}
```

### Criterio de verificación

```bash
grep -A 5 "findMany.*select.*id.*true" backend/src/services/IngestionService.ts
# La primera findMany debe tener { id: true, name: true }
# La findUnique dentro del loop no debe existir
```

### Esfuerzo estimado

15 min — 1 archivo, refactor trivial.

---

## FINDING-T4-04: Training merge path inserta GPS fuera de transacción

**Severity:** MEDIUM
**Domain:** data-integrity
**Action:** FIX
**Classification:** problema real
**Files:** `backend/src/services/upload/ProcessorDataPersistence.ts` (lines 621-648)
**Block:** B2

### Qué está mal

Cuando `mergeSessionId` está presente (path de training merge), los puntos GPS del nuevo upload se insertan con `prisma.gpsMeasurement.createMany(...)` (línea 636) **fuera de cualquier transacción**. Si la inserción de GPS falla a mitad (OOM, timeout, interrupción), la sesión de training queda en estado inconsistente: tiene la sesión creada pero GPS parcial o ausente. No hay cleanup automático en este path.

Este comportamiento estaba documentado en v14 como **RISK-12 (out-of-transaction training merge measurements)**. La evaluación v15 confirma que el RISK-12 sigue activo en HEAD.

### Código evidencia

```ts
// ProcessorDataPersistence.ts:621-648 — TRAINING MERGE PATH
if (mergeSessionId && puntosGPS.length > 0) {
    const firstGps = puntosGPS.slice(0, FIRST_METADATA_BATCH_SIZE);
    const data = firstGps.map((p) => ({ ... }));
    await prisma.gpsMeasurement.createMany({ data, skipDuplicates: true }); // ❌ fuera de tx
    try {
        await prisma.$executeRaw`UPDATE "GpsMeasurement" SET geog = ...`; // ❌ fuera de tx
    } catch (_) { /* geog no crítico */ }
}
// ... (estabilidad y rotativo NO se insertan aquí — pasan por el path normal de mergeSessionId=undefined)
```

**Contraste:** El path normal (non-merge) tiene toda la inserción dentro de `prisma.$transaction(...)` con `timeout: 300000`.

### Root cause

El path de merge de training es un caso especial donde `dbSession = { id: mergeSessionId }` (línea 449-451) y el bloque de transacción se salta completo (la condición `if (mergeSessionId) { dbSession = { id: mergeSessionId } }` precede al bloque `prisma.$transaction`). El GPS del merge se agrega después de la transacción, sin wrapper.

### Impacto de negocio

Si un upload de training falla durante la inserción de GPS (muy probable en sesiones largas en el VPS 512MB), la sesión de training queda con `estabilidad` pero sin `gps`, o con GPS parcial. Los eventos de la sesión de training no tendrán coordenadas. Difícil de detectar porque no hay error visible al usuario — `createMany` con `skipDuplicates: true` en un retry simplemente no inserta nada nuevo.

### Solución propuesta

Envolver los inserts del merge path en una transacción:

```ts
if (mergeSessionId && puntosGPS.length > 0) {
    await prisma.$transaction(async (tx) => {
        const batchSize = 1000;
        for (let i = 0; i < puntosGPS.length; i += batchSize) {
            const batch = puntosGPS.slice(i, i + batchSize);
            const data = batch.map((p) => ({ sessionId: dbSession.id, ...p }));
            await tx.gpsMeasurement.createMany({ data, skipDuplicates: true });
        }
        try {
            await tx.$executeRaw`
                UPDATE "GpsMeasurement"
                SET geog = ST_SetSRID(ST_MakePoint(longitude, latitude), 4326)::geography
                WHERE "sessionId" = ${dbSession.id}
                  AND latitude IS NOT NULL AND longitude IS NOT NULL
                  AND latitude BETWEEN -90 AND 90 AND longitude BETWEEN -180 AND 180
                  AND geog IS NULL
            `;
        } catch (_) { /* geog no crítico */ }
    }, { timeout: 60000, maxWait: 10000, isolationLevel: 'ReadCommitted' });
}
```

### Criterio de verificación

```bash
# La línea de prisma.gpsMeasurement.createMany en el merge path debe estar dentro de $transaction
grep -n "mergeSessionId.*puntosGPS\|createMany.*skipDuplicates" backend/src/services/upload/ProcessorDataPersistence.ts
# Verificar que el createMany en el bloque mergeSessionId está dentro de un tx block
```

### Esfuerzo estimado

1-2h — 1 archivo. Requiere test manual con un upload de training de sesión larga.

---

## FINDING-T4-05: 300s transaction oculta N inserts secuenciales sin resolución de root cause

**Severity:** MEDIUM
**Domain:** performance
**Action:** DESIGN
**Classification:** mejora deseable
**Files:** `backend/src/services/upload/ProcessorDataPersistence.ts` (lines 454-580)
**Block:** B2

### Qué está mal

La transacción de `guardarSesion` contiene loops de `createMany` en batches de 1000 para GPS, estabilidad y rotativo — todos dentro del mismo `$transaction`. Para una sesión de 150k mediciones de estabilidad: 150 llamadas a `tx.stabilityMeasurement.createMany` más las de GPS y rotativo, todo en una sola transacción Postgres que puede durar >250s.

El commit `8c579120` solucionó el síntoma (timeout de 60s insuficiente) pero no el root cause: el diseño pone todo en una sola transacción larga.

### Código evidencia

```ts
// ProcessorDataPersistence.ts:454-580
dbSession = await prisma.$transaction(async (tx) => {
    const created = await tx.session.create({ ... });

    // Batch GPS dentro de tx — puede ser N calls
    const batchSize = 1000;
    for (let i = 0; i < remainingGps.length; i += batchSize) {
        await tx.gpsMeasurement.createMany({ ... }); // loops N/1000 veces
    }
    await tx.$executeRaw`UPDATE GpsMeasurement SET geog = ...`;

    // Batch estabilidad dentro de tx — para 150k: 150 createMany calls
    for (let i = 0; i < medicionesEstabilidad.length; i += batchSize) {
        await tx.stabilityMeasurement.createMany({ ... }); // ← causa del timeout 60s
    }

    // Batch rotativo dentro de tx
    for (let i = 0; i < medicionesRotativo.length; i += batchSize) {
        await tx.rotativoMeasurement.createMany({ ... });
    }

    return created;
}, {
    timeout: 300000, // workaround: 5 minutos
    maxWait: 30000,
    isolationLevel: 'ReadCommitted'
});
```

### Root cause

La transacción garantiza atomicidad (si algo falla, la sesión no queda huérfana). Pero incluir las inserciones de mediciones (potencialmente 200k rows) dentro de la misma transacción que crea la sesión hace que la transacción crezca con el tamaño del archivo.

INFERENCIA: El timeout de 300s puede volver a ser insuficiente si los archivos de sesión crecen más (el mensaje de commit menciona 250s+). El umbral actual es frágil.
`Cómo verificar con el owner:` revisar logs de producción para sesiones con >200k mediciones de estabilidad (por encima de 150k) — ¿hay errores de timeout incluso con 300s?

### Impacto de negocio

En el VPS con 512MB de RAM para el backend y `maxWait: 30000`, una sesión muy larga puede:
1. Mantener una conexión de BD ocupada durante 5 minutos completos
2. Bloquear otras transacciones concurrentes que necesiten las mismas filas
3. Fallar si el servidor de BD tiene `statement_timeout` o `lock_timeout` configurado más bajo que 300s

### Solución propuesta

DESIGN (no es un FIX puntual porque requiere cambio de contrato):

Separar la transacción en dos fases:
1. **Tx atómica pequeña:** solo `session.create` + primeros 100 GPS (para tener coordenadas iniciales). Duración: <2s.
2. **Inserts out-of-tx en batches:** GPS restante, estabilidad, rotativo con `getOptimalBatchSize`. Si falla, la sesión existe con `status: 'PARTIAL'` y se puede reintentar solo los inserts.
3. **Update final:** `session.update({ status: 'ACTIVE' })` cuando todo termina.

Este patrón ya está en el código para otras funciones (`guardarMedicionesEstabilidadArray`, `guardarMedicionesGPSArray` fuera de transacción), pero no para el path principal. La sesión ya tiene `status: 'PAUSED' → 'ACTIVE'` que permite implementar esto.

### Criterio de verificación

```bash
# Session creation transaction should complete in < 5s
# Measurement inserts are out-of-transaction and idempotent (skipDuplicates: true)
# No more timeout: 300000 needed — default 30s should suffice for session.create only
```

### Esfuerzo estimado

1-2 días — refactor significativo de ProcessorDataPersistence. Requiere prueba con sesión real de 150k+ mediciones.

---

## FINDING-T4-06: AdvancedKPICalculationService.getStoredKPIs sin organizationId parámetro

**Severity:** LOW
**Domain:** multi-tenant
**Action:** FIX
**Classification:** mejora deseable
**Files:** `backend/src/services/AdvancedKPICalculationService.ts` (lines 176-194)
**Block:** B4

### Qué está mal

`getStoredKPIs(vehicleId, date)` usa `this.organizationId` (campo de instancia) como filtro de org en la query. Este campo se inicializa a `''` en el constructor y solo se actualiza cuando se llama `calculateAndStoreDailyKPIs(vehicleId, date, organizationId)` primero.

Si `getStoredKPIs` es llamada en una instancia fresca (sin previo `calculateAndStoreDailyKPIs`), la query usa `organizationId: ''` — lo que equivale a buscar sin filtro de org real.

### Código evidencia

```ts
// AdvancedKPICalculationService.ts:97
private organizationId: string = ''; // ← inicializado a cadena vacía

// línea 109 — SOLO se actualiza aquí:
async calculateAndStoreDailyKPIs(vehicleId: string, date: Date, organizationId: string) {
    this.organizationId = organizationId; // mutable side-effect

// línea 179 — getStoredKPIs NO recibe organizationId como parámetro
async getStoredKPIs(vehicleId: string, date: Date): Promise<AdvancedKPIData | null> {
    const kpi = await this.prisma.advancedVehicleKPI.findFirst({
        where: { vehicleId, date, organizationId: this.organizationId } // ← puede ser ''
    });
```

### Root cause

El campo `organizationId` es mutable en la instancia, lo que crea estado implícito. `getStoredKPIs` debería recibir `organizationId` como parámetro explícito.

INFERENCIA: En el uso actual, `getStoredKPIs` solo se llama después de `calculateAndStoreDailyKPIs` en el mismo request (no se encontró un caller directo con `grep`). Si el patrón de uso cambia o se reutiliza la instancia, el leak es posible.
`Cómo verificar con el owner:` confirmar que no existe ningún caller que invoque `getStoredKPIs` directamente sin haber llamado antes `calculateAndStoreDailyKPIs` en la misma instancia.

### Impacto de negocio

Bajo en escenario actual. Si `getStoredKPIs` se llama sin el prerequisito: `findFirst` con `organizationId: ''` retornará `null` (ningún KPI tiene organizationId vacío), lo que causa un recálculo innecesario — no un data leak. Sin embargo, el diseño con estado mutable es frágil.

### Solución propuesta

```ts
// AdvancedKPICalculationService.ts
async getStoredKPIs(vehicleId: string, date: Date, organizationId: string): Promise<AdvancedKPIData | null> {
    const kpi = await this.prisma.advancedVehicleKPI.findFirst({
        where: { vehicleId, date, organizationId } // ← parámetro explícito
    });
    // ...
}
```

Actualizar todos los callers para pasar `organizationId` explícitamente.

### Criterio de verificación

```bash
grep -n "getStoredKPIs" backend/src/services/AdvancedKPICalculationService.ts
# La firma debe incluir organizationId: string como parámetro
```

### Esfuerzo estimado

30 min — 1 archivo + actualizar callers.

---

## FINDING-T4-07: riskZoneAnalysisService con Math.random() en datos de predicción accesibles

**Severity:** LOW
**Domain:** data-integrity
**Action:** FIX
**Classification:** problema real
**Files:** `backend/src/services/riskZoneAnalysisService.ts` (lines 378-444)
**Block:** B4

### Qué está mal

`riskZoneAnalysisService.generateHistoricalIncidents()` y `analyzeZoneRisk()` generan datos ficticios usando `Math.random()` para incidentes históricos y predicciones de riesgo futuro.

A diferencia de `emergencyReportsService`, el router de mounting de este servicio no fue encontrado en el grep de rutas. Sin embargo, el service está importado/disponible.

INFERENCIA: No se encontró un router que monte `riskZoneAnalysisService` directamente como endpoint HTTP. Si no está montado, el impacto es bajo (el service existe pero no es accesible). Pero el comentario en `emergencyReports.ts` indicaba que estaba "deshabilitado" cuando en realidad no lo estaba — el mismo patrón puede repetirse aquí.
`Cómo verificar con el owner:` buscar en todos los routers si `riskZoneAnalysisService` se usa en algún endpoint activo.

### Código evidencia

```ts
// riskZoneAnalysisService.ts:378-393
private generateHistoricalIncidents(zoneId: string): HistoricalIncident[] {
    const incidentCount = Math.floor(Math.random() * 20) + 10;
    for (let i = 0; i < incidentCount; i++) {
        const incident = {
            type: ['FIRE', 'RESCUE', ...][Math.floor(Math.random() * 6)],
            casualties: { fatalities: Math.floor(Math.random() * 3), ... },
            // ...
        };
    }
}

// riskZoneAnalysisService.ts:441-444
const predictions = {
    nextMonth: Math.max(0, totalRisk + (Math.random() - 0.5) * 10),
    nextQuarter: Math.max(0, totalRisk + (Math.random() - 0.5) * 15),
    nextYear: Math.max(0, totalRisk + (Math.random() - 0.5) * 20)
};
```

### Impacto de negocio

Si el servicio está expuesto: predicciones de riesgo son aleatorias → decisiones de seguridad incorrectas. Si no está expuesto: riesgo bajo pero el código existe y podría exponerse en el futuro.

### Solución propuesta

Marcar el servicio explícitamente con un header de clase:
```ts
/**
 * @deprecated DEMO DATA — Math.random() activo. NO usar en producción sin reimplementar.
 * Ver: AUDIT-v15-KARPATHY FINDING-T4-07
 */
```

Y añadir guardia en constructor:
```ts
constructor() {
    if (process.env.NODE_ENV === 'production') {
        throw new Error('RiskZoneAnalysisService no implementado para producción');
    }
}
```

### Criterio de verificación

```bash
grep -rn "riskZoneAnalysisService\|RiskZoneAnalysis" backend/src/routes/
# Debe retornar 0 resultados si no está montado
```

### Esfuerzo estimado

30 min para el guardia de producción. Implementación real: 2-3 días.

---

## Áreas sin findings — justificación explícita

### N+1 en `AdvancedKPICalculationService.calculateVehicleStates` — RESUELTO

La función usa `batchFindZonesForPoints` (un solo spatial join con `unnest`) en lugar de `findZoneForPoint` por punto. Líneas 332-336. El método `determineZone` marcado `@deprecated` existe pero no tiene callers activos (confirmado con grep). **0 findings**.

### SQL injection en `$queryRaw` — LIMPIO

Todos los usos de `$queryRaw` en los servicios revisados usan template literals tagueados de Prisma (sintaxis `` prisma.$queryRaw`SELECT ... WHERE id = ${param}` ``) o `Prisma.sql` con parametrización explícita. No se encontraron concatenaciones de strings sin parametrizar. **0 findings**.

### Lens Service — fallback funcional con advertencia documentada

`getDefaultLens` tiene un fallback hardcodeado cuando la tabla `Lens` no existe (líneas 122-141). El fallback usa `id: 'default-hardcoded'` que no es una FK válida en BD — esto podría causar un fallo de FK si se intenta persistir un evento con `lensId: 'default-hardcoded'`. Sin embargo, el código de `EventDetectorWithGPS` usa el `lens.config` sin persistir el `lensId` en el evento directamente (los eventos usan `lensVersion` como string). Se declara como pregunta abierta: ¿se persiste `lensId` de algún evento con el valor `'default-hardcoded'`?

### RISK-12 (out-of-transaction training merge) — CONFIRMADO ACTIVO

El RISK-12 está activo en HEAD. Se reporta aquí como FINDING-T4-04 porque el v15 re-audita desde HEAD sin heredar Risk Register. RISK-12 debe actualizarse como OPEN/FIX.

### Timestamp assumptions / hardcoded Madrid TZ — fuera de scope T4

El finding T10-05 (Madrid TZ) fue cerrado en v14. La verificación está en scope de T10, no T4.

### Schema onDelete Prisma↔DB divergence (6 mismatches)

Los 6 mismatches documentados en memoria (`project_training_schema_divergence`) son del módulo Training. Están en scope de T8 (Training Module) y T1 (schema audit). **Cross-ref T8**: los `onDelete: Restrict` en `TrainingUploadLog.session`, `TrainingSession.student/route/organization` y `TrainingEvaluationRule` implican que borrar una Session, TrainingUser o Organization puede fallar silenciosamente si hay training data asociada. Este es un riesgo real en operaciones de admin.

---

## Resumen de findings v15-T4

| ID | Severity | Domain | Action | Área | Estado |
|----|----------|--------|--------|------|--------|
| FINDING-T4-01 | HIGH | data-integrity | FIX | AdvancedKPIService.getSessionsInRange/getAllSessions | ✅ CLOSED 2026-04-17 (commit f4c85db5 + test 10317a27) |
| FINDING-T4-02 | HIGH | data-integrity | FIX | emergencyReportsService + routes | ✅ CLOSED 2026-04-17 — servicio y router ELIMINADOS (1015 líneas de dead code con Math.random sobre data fake). `reports.routes.ts` limpia el import y el mount. Frontend `EmergencyModulesStatus.tsx` trata 404 como "inactive" (ya lo hacía), así que el indicador UI sigue siendo correcto |
| FINDING-T4-03 | MEDIUM | performance | FIX | IngestionService.scanAndEnqueue | OPEN |
| FINDING-T4-04 | MEDIUM | data-integrity | FIX | ProcessorDataPersistence training merge path | OPEN |
| FINDING-T4-05 | MEDIUM | performance | DESIGN | ProcessorDataPersistence 300s tx root cause | OPEN |
| FINDING-T4-06 | LOW | multi-tenant | FIX | AdvancedKPICalculationService.getStoredKPIs | ✅ CLOSED 2026-04-17 — método ELIMINADO (0 callers en backend; la fragilidad del `this.organizationId` mutable queda sin superficie expuesta). Si en el futuro hace falta leer KPIs persistidos, usar `getMultipleVehiclesKPIs(ids, start, end, orgId)` que ya recibe `organizationId` explícito |
| FINDING-T4-07 | LOW | data-integrity | FIX | riskZoneAnalysisService Math.random | ✅ CLOSED 2026-04-17 — servicio ELIMINADO (692 líneas dead code, 0 callers en backend ni frontend). Confirma la INFERENCIA original de la auditoría — no estaba montado en ningún router. Mismo patrón que T4-02 |

**T4-01 v14:** CLOSED ✅ | **T4-05 v14:** CLOSED ✅

---

## Cross-refs para otros agentes

- **T8 (Training Module):** `onDelete: Restrict` en modelos training (`TrainingUploadLog`, `TrainingSession`, `TrainingEvaluationRule`) puede bloquear operaciones de admin. Verificar si hay un test o warning en la UI cuando se intenta borrar una org/session con training data.
- **T10 (Data Consistency):** FINDING-T4-01 (training sessions en KPIs range/alltime) puede explicar discrepancias entre dashboard y valores raw que T10 observaría. Coordinar.
- **T9 (Functional Completeness):** FINDING-T4-02 (emergency reports con Math.random activo) es también un finding de T9 (feature fake). T9 debe documentar el endpoint como no implementado.
- **T3 (Security):** `emergencyReports.ts` monta correctamente `authenticate + requireOrg` (líneas 15-17) — el problema es de data quality, no de auth.

---

*Auditoría T4 — v15-KARPATHY — 2026-04-17*
