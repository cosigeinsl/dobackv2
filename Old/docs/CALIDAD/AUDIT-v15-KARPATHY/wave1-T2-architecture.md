# Wave 1 — T2: Backend Code & Architecture Forensics
**Auditoría:** v15-KARPATHY | **Agente:** T2 | **Fecha:** 2026-04-17
**Commit HEAD:** `8c579120` | **Scope:** B2 (Ingestion), B3 (API Surface), B4 (Data Layer)

---

## Contrato del agente — T2

**Objetivo:** Determinar si la arquitectura backend de DobackSoft V3 (capas controller/service/data, patrones de duplicación, type safety, error handling y dead code) cumple con lo que promete — y qué problemas concretos impiden la mantenibilidad o producen fallos reales en producción.

**Evidencia revisada:**
- `backend/src/controllers/` — todos los archivos (23 287 LOC total); lectura completa de los 5 más grandes: `ReportsController.ts` (1895), `TelemetryV2Controller.ts` (1324), `StabilityController.ts` (1000), `ObservabilityController.ts` (888), `PanelController.ts` (642)
- `backend/src/services/` — top 10 por tamaño, con lectura completa de secciones clave; `IngestionProcessor.ts` (1723), `OperationalKeyCalculator.ts` (1648), `KPIsCalculatorService.ts` (656)
- `backend/src/routes/ingestion.ts` (1966 LOC) — lectura completa de handlers clave
- `backend/src/routes/debug.ts` (2247 LOC) — verificación de autenticación
- `backend/src/routes/modules/kpis.routes.ts` — árbol completo de montaje KPI
- `backend/src/routes/reprocess.ts` + import de `keyCalculatorBackup.ts`
- `backend/tsconfig.json` — exclusions, strict mode, noImplicitAny
- `backend/src/middleware/errorHandler.ts` — handler global + installGlobalErrorHandlers
- `backend/src/services/upload/ProcessorDataPersistence.ts` — transacciones Prisma con timeout
- `backend/src/utils/geo.ts`, `kpisTime.ts`, `distanceCalculator.ts`, `pdfEngine/data/MetricsCalculator.ts` — implementaciones haversine
- `backend/src/controllers/PanelController.ts` lines 57-553 — respuestas mock con `Math.random()`
- `backend/src/controllers/AIController.ts` lines 205-295 — método `performAnalysisOld` con mock data
- `backend/src/controllers/StabilityController.ts` lines 933-966 — exportHeatmapPDF stub
- `backend/src/controllers/TelemetryV2Controller.ts` lines 665-708 — getGeofences mock
- `backend/src/controllers/AutomatedReportsController.ts` lines 336-376 — getAutoTemplates hardcoded
- `grep -rn "prisma\."` en controllers — layer violations
- `grep -rn ": any"` y `"as any"` en código de producción (excluidos scripts/tests)
- `find` de archivos excluidos en tsconfig que aún existen en disco (3940 LOC muerto)
- `git show HEAD --stat` — commit que motivó el ciclo v15

**Preguntas que este agente responde:**
1. ¿Los controllers contienen lógica de negocio o acceden directamente a Prisma? ¿En qué archivos?
2. ¿El cluster de servicios KPI tiene duplicación funcional? ¿Con qué impacto de datos?
3. ¿El count de `: any` en producción es el reportado en v14 (~9)? ¿Subió o bajó?
4. ¿Hay endpoints en producción que retornan datos ficticios (`Math.random()`, mocks) al cliente real?
5. ¿El dead code tsconfig-excluded todavía ocupa disco? ¿Cuánto?
6. ¿El error handling expone `error.message` interno a las respuestas HTTP?
7. ¿`ingestion.ts` (route file, 1966 LOC) contiene queries Prisma directas?

**Criterios de cierre (exit criteria del agente):**
- [x] Controllers top-5 inspeccionados para layer violations y DB access directo
- [x] Cluster KPI enumerado: 7 servicios + 5 routes totalizando ~4737 LOC de calculadores
- [x] Count `: any` en prod verificado: 7 ocurrencias (vs ~9 v14)
- [x] `Math.random()` en 3+ endpoints productivos confirmado con evidencia
- [x] Dead code excluido de tsconfig cuantificado: 8 archivos, 3940 LOC
- [x] `error.message` leak en HTTP responses confirmado en `ingestion.ts`
- [x] Inferencias marcadas con `INFERENCIA:`
- [x] Findings fuera de scope (frontend, security) derivados a T6/T3

**Lo que este agente NO responde:** Seguridad de auth/JWT/CSRF (→ T3), calidad de tests (→ T5), arquitectura frontend (→ T6), costos OpenAI/fallbacks AI (→ T7), módulo training en profundidad (→ T8). No audita scripts en `backend/src/scripts/` (herramientas operativas, no código de producto).

---

## Sección 1 — Layer Analysis: ¿La arquitectura cumple sus promesas?

### FINDING-T2-01: `ingestion.ts` route con 49 queries Prisma directas — capa de datos en capa de rutas

**Severity:** HIGH
**Domain:** architecture
**Action:** REFACTOR
**Classification:** mejora deseable
**Files:** `backend/src/routes/ingestion.ts` (1966 LOC, ~49 llamadas `prisma.*`)
**Block:** B2, B3

#### Qué está mal

`backend/src/routes/ingestion.ts` es formalmente un archivo de rutas (`router.get/post`) pero contiene 49 queries Prisma directas dentro de los handlers. El archivo mezcla tres responsabilidades que deberían estar en capas distintas: routing (Express), orquestación de negocio (¿qué hacer con la ingesta?) y acceso a datos (queries sobre `ingestionJob`, `session`, `gpsMeasurement`, `stability_events`).

Esto fue señalado en v14 como parte de T2-01 (Sprint 3) y continúa sin cambios.

#### Código evidencia

```typescript
// backend/src/routes/ingestion.ts:41-48 — handler GET /summary con Prisma directa
router.get('/summary', async (req: Request, res: Response) => {
    try {
        // ...
        await prisma.ingestionJob.findFirst({ take: 1 });
        // ...
        prisma.ingestionJob.count({ where: { organizationId: orgId, status: 'pending' } }),
        // ... (50 más en el mismo archivo)
```

```typescript
// backend/src/routes/ingestion.ts:437-441 — error.message expuesto en HTTP response
    } catch (error) {
        logger.error('Error ejecutando escaneo manual', error);
        res.status(500).json({
            success: false,
            error: error.message  // ← type unsafe + leaks internal info
        });
    }
```

#### Root cause

El archivo `ingestion.ts` creció orgánicamente durante desarrollo acelerado. La `IngestionService` (`996 LOC`) y `IngestionProcessor` (`1723 LOC`) existen pero no cubren todos los endpoints de diagnóstico/admin que fueron añadidos directamente en el route handler.

#### Impacto de negocio

Cualquier lógica de ingesta que requiera reutilización (desde un job BullMQ, un script de mantenimiento, o un test unitario) no puede consumir estas queries porque están embebidas en el handler Express. El único path de prueba es E2E. Cuando el schema Prisma cambia, hay que tocar `ingestion.ts` en lugar de un servicio aislado.

#### Solución propuesta

`REFACTOR` justificado: son >10 archivos conceptuales (IngestionService + IngestionProcessor ya existen, hay que mover los 49 handlers al servicio existente). Un FIX puntual no alcanza porque la deuda está distribuida por todo el archivo.

Approach concreto:
1. Crear `IngestionQueryService` (o extender `IngestionService`) con los métodos `getSummary()`, `getJobs()`, `getDailySummary()`, `getPipelineStatus()`, `getExpectedVsActual()`
2. Mover los 49 `prisma.*` desde `ingestion.ts` a ese servicio
3. Los handlers quedan: `parseRequest → callService → formatResponse`

#### Criterio de verificación

```bash
grep -c "prisma\." backend/src/routes/ingestion.ts
# Resultado esperado: 0 (o solo comentarios)
```

#### Esfuerzo estimado

3–4 días. Archivos a tocar: `ingestion.ts`, `IngestionService.ts` (extender), nuevo `IngestionQueryService.ts`.

---

### FINDING-T2-02: `ObservabilityController` y `ProcessingTrackingController` acceden a Prisma directamente (14 + 4 queries)

**Severity:** MEDIUM
**Domain:** architecture
**Action:** FIX
**Classification:** mejora deseable
**Files:** `backend/src/controllers/ObservabilityController.ts` (lines 172, 229, 234, 335, 374, 671–676), `backend/src/controllers/ProcessingTrackingController.ts` (lines 607, 621, 635, 653)
**Block:** B3, B4

#### Qué está mal

`ObservabilityController` importa `observabilityService` pero lo bypasea en 14 lugares, llamando a `prisma.metrics`, `prisma.web_vitals`, `prisma.performance_alerts`, `prisma.application_logs` y `prisma.$queryRaw` directamente. `ProcessingTrackingController` hace lo mismo con `prisma.session`, `prisma.gpsMeasurement`, `prisma.stability_events`, `prisma.rotativoMeasurement`.

#### Código evidencia

```typescript
// backend/src/controllers/ObservabilityController.ts:171-179
const [metrics, total] = await Promise.all([
    prisma.metrics.findMany({
        where,
        orderBy: { timestamp: 'desc' },
        take: Number(limit),
        skip: Number(offset)
    }),
    prisma.metrics.count({ where })
]);
```

```typescript
// backend/src/controllers/ProcessingTrackingController.ts:607-664
const session = await prisma.session.findFirst({
    where: { id: sessionId, organizationId },
    // ...
});
const [gpsPoints, estabilidadPoints, rotativoPoints] = await Promise.all([
    prisma.gpsMeasurement.findMany({ ... }),
    prisma.stability_events.findMany({ ... }),
    prisma.rotativoMeasurement.findMany({ ... })
]);
```

#### Root cause

`ObservabilityController` tiene un servicio de soporte (`observabilityService`) pero fue complementado con queries ad-hoc en lugar de extender el servicio. `ProcessingTrackingController` tiene `ProcessingTrackingService` que no cubre estos raw data endpoints.

#### Impacto de negocio

FIX justificado: son ≤5 archivos afectados, cada caso es mover una query a un método de servicio. La ausencia de servicio en el controller hace que los tests unitarios del controller requieran mock de Prisma en lugar de mock de servicio.

#### Solución propuesta

Para cada query directa en el controller: extraer a un método del servicio correspondiente y llamar al servicio desde el controller. Ejemplo:

```typescript
// ObservabilityController — ANTES
const [metrics, total] = await Promise.all([
    prisma.metrics.findMany({ where, ... }),
    prisma.metrics.count({ where })
]);

// ObservabilityController — DESPUÉS
const { metrics, total } = await observabilityService.getMetrics({ where, limit, offset });
```

#### Criterio de verificación

```bash
grep -n "prisma\." backend/src/controllers/ObservabilityController.ts
grep -n "prisma\." backend/src/controllers/ProcessingTrackingController.ts
# Resultado esperado: 0 líneas (o solo en comentarios)
```

#### Esfuerzo estimado

4–6 horas. Archivos: `ObservabilityController.ts`, `ObservabilityService.ts` (extender), `ProcessingTrackingController.ts`, `ProcessingTrackingService.ts` (extender).

---

### FINDING-T2-03: `ReportsController` instancia Puppeteer directamente en el controller (1895 LOC)

**Severity:** MEDIUM
**Domain:** architecture
**Action:** FIX
**Classification:** mejora deseable
**Files:** `backend/src/controllers/ReportsController.ts` (lines 591–615, 1839–1892)
**Block:** B3

#### Qué está mal

`ReportsController` lanza instancias de Puppeteer (`puppeteer.launch(...)`, `browser.newPage()`, `page.pdf()`) directamente dentro de métodos del controller. El controller también define 5 interfaces de dominio (`ReportJobDTO`, `ReportParams`, `ReportOptions`, `WebfleetContentParams`, `WebfleetPDFOptions`) que deberían vivir en tipos/DTOs del servicio o en capa de tipos.

Un controller debería: parsear request → llamar servicio → formatear response. Aquí el controller orquesta una sesión completa de Chromium.

#### Código evidencia

```typescript
// backend/src/controllers/ReportsController.ts:591-615
const browser = await puppeteer.launch({
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox']
});
const page = await browser.newPage();
await page.setContent(html, { waitUntil: 'networkidle0' });
const pdfBuffer = await page.pdf({
    format: 'A4',
    printBackground: true,
    margin: { top: '20mm', right: '20mm', bottom: '20mm', left: '20mm' }
});
await browser.close();
```

#### Root cause

`ReportsController` creció al incorporar generación de PDFs antes de que existiera un `PDFService` dedicado (que sí existe ahora en `services/PDFService.ts` y `services/PDFExportService.ts`).

#### Impacto de negocio

Si Puppeteer lanza una excepción antes de `browser.close()`, el browser queda abierto y consume ~100MB de RAM en un servidor con 2GB de límite. Al no estar encapsulado en un servicio, no hay retry centralizado ni cierre garantizado por `finally`.

FIX justificado: la lógica de Puppeteer puede delegarse a `PDFExportService` que ya existe.

#### Solución propuesta

```typescript
// ReportsController — DESPUÉS
private async generatePDFFromHTML(html: string): Promise<Buffer> {
    return pdfExportService.renderHTMLtoPDF(html, {
        format: 'A4',
        margin: { top: '20mm', right: '20mm', bottom: '20mm', left: '20mm' }
    });
}
```

`PDFExportService` ya tiene infraestructura Puppeteer y manejo de `finally`. Añadir un método `renderHTMLtoPDF(html, opts)` si no existe.

#### Criterio de verificación

```bash
grep -n "puppeteer\.launch" backend/src/controllers/ReportsController.ts
# Resultado esperado: 0 líneas
```

#### Esfuerzo estimado

2–3 horas. Archivos: `ReportsController.ts`, `PDFExportService.ts` (extender con 1 método).

---

## Sección 2 — Duplication Clusters

### FINDING-T2-04: KPI calculator cluster — 7 servicios, 4000 LOC, duplicación estructural activa (v14 T2-04 parcial)

**Severity:** HIGH
**Domain:** architecture
**Action:** REFACTOR
**Classification:** mejora deseable
**Files:** `backend/src/services/kpiCalculator.ts` (841), `backend/src/services/KPICalculationService.ts` (222), `backend/src/services/KPIsCalculatorService.ts` (656), `backend/src/services/AdvancedKPIService.ts` (1082), `backend/src/services/AdvancedKPICalculationService.ts` (863), `backend/src/services/calculateVehicleKPI.ts` (132), `backend/src/services/kpi/KPIEngine.ts` (204)
**Block:** B4

#### Qué está mal

Existen 7 archivos que calculan KPIs vehiculares de forma paralela. El cluster suma ~4000 LOC. Adicionalmente hay 5 archivos de rutas KPI: `kpis.ts` (389), `kpiRoutes.ts` (22), `kpiCalculation.ts` (169), `kpis-temp.ts` (107, **no importado en ningún lugar**), `modules/kpis.routes.ts` (28) — más `ParkKPIService.ts` y `DailyKpiSyncService.ts`.

El problema concreto: `KPIEngine.ts` (la implementación más reciente) define métodos con `sessions: any[]` y `gpsPoints: any[]` — pérdida de seguridad tipada precisamente en la interfaz de entrada del cálculo central:

```typescript
// backend/src/services/kpi/KPIEngine.ts:86
computeMetrics(sessions: any[]): KPIResult['metrics'] {

// backend/src/services/kpi/KPIEngine.ts:140
calculateDistance(gpsPoints: any[]): number {
```

Y `kpiCalculator.ts` exporta `haversineDistanceLegacy` marcada como `@deprecated` desde un sprint anterior, pero sigue siendo importada:

```typescript
// backend/src/services/kpiCalculator.ts:55
/** @deprecated Usar haversineDistance de src/utils/geo.ts */
export function haversineDistanceLegacy(...)
```

El finding T2-04 de v14 fue marcado como PARTIAL en Sprint 2. El estado actual muestra que el módulo `services/kpi/` fue creado pero no consolidó las rutas ni eliminó los servicios legados.

#### Root cause

El refactor de KPIs fue incremental: cada sprint añadió un nuevo calculador sin eliminar el anterior. El patrón de "no borrar hasta validar" dejó el cluster activo indefinidamente.

#### Impacto de negocio

`REFACTOR` justificado (>5 archivos, deuda acumulada multi-sprint): si una regla de negocio cambia (ej: redefinición de "tiempo rotativo" o de "distancia válida"), hay que encontrar cuál de los 7 calculadores aplica a cada endpoint. Un error en uno y los dashboards muestran cifras distintas para la misma sesión según el path de cómputo.

Nota: este finding hereda de T2-04 v14 (PARTIAL). El cluster KPI no es un riesgo aceptado en el Risk Register — estaba en Sprint 2/3 activo.

#### Solución propuesta

1. Confirmar que `services/kpi/KPIEngine.ts` + `services/kpis/` es la arquitectura destino
2. Tipar correctamente `computeMetrics` y `calculateDistance` (ver FINDING-T2-06 para los `: any`)
3. Deprecar y eliminar: `kpiCalculator.ts`, `KPICalculationService.ts`, `AdvancedKPIService.ts`, `AdvancedKPICalculationService.ts`, `calculateVehicleKPI.ts`
4. Borrar `kpis-temp.ts` (no referenciado en ningún lugar — confirmado por grep)

#### Criterio de verificación

```bash
ls backend/src/services/kpiCalculator.ts \
   backend/src/services/KPICalculationService.ts \
   backend/src/services/AdvancedKPIService.ts \
   backend/src/services/AdvancedKPICalculationService.ts \
   backend/src/services/calculateVehicleKPI.ts
# Resultado esperado: todos borrados (o ENOENT)

ls backend/src/routes/kpis-temp.ts
# Resultado esperado: ENOENT
```

#### Esfuerzo estimado

Sprint 3 completo (estimado 5–7 días). Archivos: 7 servicios + 1 route muerta + redirección de imports en controllers que los consumen.

---

### FINDING-T2-05: Cuatro implementaciones `haversine` independientes en prod — riesgo de divergencia de distancias

**Severity:** MEDIUM
**Domain:** data-integrity
**Action:** FIX
**Classification:** mejora deseable
**Files:** `backend/src/pdfEngine/data/MetricsCalculator.ts` (line 19), `backend/src/routes/debug.ts` (line 38, deprecated pero activo), `backend/src/services/HotspotClusteringService.ts` (line 67), `backend/src/services/UnifiedMetricsService.ts` (line 195), `backend/src/utils/geo.ts` (canonical)
**Block:** B4

#### Qué está mal

`utils/geo.ts` declara ser la "única fuente de verdad para cálculos de distancia". Sin embargo, `pdfEngine/data/MetricsCalculator.ts` tiene su propia implementación local `haversineMeters` con el mismo valor de radio (6371000 m) pero con lógica inline no delegada:

```typescript
// pdfEngine/data/MetricsCalculator.ts:19-27
const EARTH_RADIUS_M = 6371000;  // hardcoded
function haversineMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
    const dLat = (lat2 - lat1) * Math.PI / 180;
    // ... cálculo completo inline
}
```

Versus:

```typescript
// utils/geo.ts:27-48 (canonical)
export function haversineDistance(lat1, lon1, lat2, lon2): number {
    const R = GPS_CALCULATION.EARTH_RADIUS_METERS; // 6371000 via config
    // ... mismo cálculo
}
```

Las implementaciones en `kpisTime.ts`, `distanceCalculator.ts`, `HotspotClusteringService.ts`, `UnifiedMetricsService.ts`, `sessions.routes.ts` delegan a `geo.ts` (correcto, con `@deprecated` wrapper). La excepción activa es `MetricsCalculator.ts`.

#### Root cause

`MetricsCalculator.ts` fue creado como un módulo de PDF Engine autocontenido con su propia haversine local. El comentario en el archivo ("Fuente única de verdad para distancia") contradice que no use `utils/geo.ts`.

#### Impacto de negocio

FIX justificado (1 archivo): si el radio terrestre o el algoritmo se actualiza en `utils/geo.ts`, el PDF Engine seguirá usando el valor hardcoded `6371000`. Los reportes PDF mostrarían distancias distintas a las del dashboard para la misma sesión. Actualmente los valores son idénticos (riesgo latente, no activo).

#### Solución propuesta

```typescript
// pdfEngine/data/MetricsCalculator.ts — ANTES
const EARTH_RADIUS_M = 6371000;
function haversineMeters(...) { /* implementación local */ }

// pdfEngine/data/MetricsCalculator.ts — DESPUÉS
import { haversineDistance } from '../../utils/geo';
// Eliminar haversineMeters y EARTH_RADIUS_M
// Reemplazar usos: total += haversineDistance(p1.lat, p1.lon, p2.lat, p2.lon);
```

#### Criterio de verificación

```bash
grep -n "function haversineMeters\|EARTH_RADIUS_M" backend/src/pdfEngine/data/MetricsCalculator.ts
# Resultado esperado: 0 líneas
```

#### Esfuerzo estimado

30 minutos. 1 archivo.

---

## Sección 3 — Type Safety

### FINDING-T2-06: `: any` en producción — 7 ocurrencias, reducción significativa desde v14

**Severity:** LOW
**Domain:** architecture
**Action:** FIX
**Classification:** mejora deseable
**Files:** `backend/src/services/ai/PatternDetectionEngine.ts` (lines 353, 432, 534), `backend/src/services/kpi/KPIEngine.ts` (lines 86, 140), `backend/src/services/puppeteerMapService.ts` (line 24), `backend/src/controllers/training/auditTrailController.ts` (line 78)
**Block:** B3, B4

#### Qué está mal

v14 reportó ~9 `: any` en producción. El conteo actual (excluyendo scripts, tests, `*Backup.ts` excluidos por tsconfig) es **7 ocurrencias** en 5 archivos de prod. Reducción confirmada.

Los casos más problemáticos (funciones que propagan `any` a sus callers):

```typescript
// PatternDetectionEngine.ts:353
private async detectAnomalies(input: PatternInput, stats: any): Promise<Anomaly[]>
// stats: any → cualquier acceso a propiedades de stats evade type checking

// PatternDetectionEngine.ts:534
private buildWhereSQL(where: any): any
// retorna any → el caller tampoco tiene tipo

// KPIEngine.ts:86
computeMetrics(sessions: any[]): KPIResult['metrics']
// sessions: any[] → el método principal del calculador no valida su entrada
```

El campo `statistics` en la interfaz (line 432):
```typescript
statistics: any;  // en un interface de dominio — debería tener tipo concreto
```

#### Root cause

`tsconfig.json` tiene `"noImplicitAny": true` comentado con la nota: `// ⚠️ Desactivado temporalmente - 1907 errores encontrados`. Estas 7 instancias son las que sobrevivieron después de que `strict: false` quedó permanente.

`KPIEngine.ts` es el módulo nuevo de KPIs — los `any[]` en la interfaz pública sugieren que fue creado sin conocer los tipos exactos de sesión de Prisma.

#### Solución propuesta

```typescript
// PatternDetectionEngine.ts — stats: any → tipo concreto
interface PatternStats {
    mean: number;
    stddev: number;
    min: number;
    max: number;
    count: number;
}
private async detectAnomalies(input: PatternInput, stats: PatternStats): Promise<Anomaly[]>

// KPIEngine.ts — sessions: any[] → usar tipo Prisma
import type { Session } from '@prisma/client';
computeMetrics(sessions: Session[]): KPIResult['metrics']

// auditTrailController.ts — evaluations: any[]
// Reemplazar con el tipo de retorno de EvaluationService
let evaluations: Awaited<ReturnType<typeof evaluationService.getEvaluationsBySession>>
```

#### Criterio de verificación

```bash
grep -rn ": any" backend/src/services/ai/PatternDetectionEngine.ts \
  backend/src/services/kpi/KPIEngine.ts \
  backend/src/services/puppeteerMapService.ts \
  backend/src/controllers/training/auditTrailController.ts
# Resultado esperado: 0 líneas
```

#### Esfuerzo estimado

2–3 horas. 5 archivos.

**Nota:** `as any` (casts, no declaraciones de tipo) suma ~204 ocurrencias en código no-script. Éstas no se reportan individualmente aquí porque el Risk Register RISK-01 acepta la deuda de type safety bajo `strict: false`. Se registran como contexto para cuando se active `noImplicitAny`.

---

## Sección 4 — Error Handling

### FINDING-T2-07: `error.message` expuesto directamente en respuestas HTTP en `ingestion.ts`

**Severity:** MEDIUM
**Domain:** security
**Action:** FIX
**Classification:** problema real
**Files:** `backend/src/routes/ingestion.ts` (lines 204, 235, 339, 363, 440, 542, 630, 667, 706, 799, 900 — ~11 ocurrencias)
**Block:** B2, B3

#### Qué está mal

`ingestion.ts` retorna `error.message` directamente al cliente HTTP en los catch blocks, sin distinción entre entornos ni sanitización:

```typescript
// backend/src/routes/ingestion.ts:437-441
} catch (error) {
    logger.error('Error ejecutando escaneo manual', error);
    res.status(500).json({
        success: false,
        error: error.message  // ← potencial leak de info interna
    });
}
```

El problema tiene dos dimensiones:

**Dimensión 1 — Type safety:** `error` en TypeScript 4+ es `unknown`. Acceder a `error.message` sin `instanceof Error` es un error de tipo que pasa porque `noImplicitAny` está desactivado. En runtime, si la excepción no es un `Error` (ej: un string thrown, un objeto de Prisma), `error.message` retorna `undefined`.

**Dimensión 2 — Information disclosure:** El `errorHandler` global en `middleware/errorHandler.ts` SÍ sanitiza mensajes en producción (`process.env.NODE_ENV === 'production' ? 'Error interno del servidor' : err.message`). Pero estos catch blocks en `ingestion.ts` BYPASEAN el errorHandler y retornan el mensaje crudo directamente.

Mensajes típicos de Prisma que pueden aparecer en prod: `"The table 'public.IngestionJob' does not exist in the current database."`, `"Transaction already closed: 60236 ms passed since start"`.

#### Root cause

Los handlers de `ingestion.ts` usan el patrón `try/catch` manual en lugar de usar `asyncHandler` (que delega al `errorHandler`). El `errorHandler` ya tiene la lógica correcta para sanitizar; estos handlers la duplican mal.

FIX justificado (cambio puntual, no requiere decisión arquitectónica): usar `asyncHandler` + rethrow, o sanitizar el mensaje con el patrón ya establecido.

#### Solución propuesta

**Opción A (mínima — FIX local):** Reemplazar el patrón en cada catch:
```typescript
// ANTES
res.status(500).json({ success: false, error: error.message });

// DESPUÉS
const msg = error instanceof Error ? error.message : String(error);
const safeMsg = process.env.NODE_ENV === 'production' ? 'Error interno del servidor' : msg;
res.status(500).json({ success: false, error: safeMsg });
```

**Opción B (correcta):** Migrar los handlers a `asyncHandler` y hacer `throw error` — el `errorHandler` global lo toma desde ahí.

#### Criterio de verificación

```bash
grep -n "error\.message" backend/src/routes/ingestion.ts
# Resultado esperado: 0 líneas (o solo en comentarios)
```

Cross-ref: → T3 (information disclosure en respuestas HTTP es también un hallazgo de seguridad; T3 puede confirmarlo en su scope)

#### Esfuerzo estimado

2–3 horas. 1 archivo, ~11 catch blocks.

---

### FINDING-T2-08: Dos empty catch blocks en código de producción — silent failures

**Severity:** LOW
**Domain:** architecture
**Action:** FIX
**Classification:** problema real
**Files:** `backend/src/config/server.ts` (line 91), `backend/src/utils/report/tileStaticMap.ts` (line 15)
**Block:** B3

#### Qué está mal

```typescript
// backend/src/config/server.ts:90-92 — catch vacío en UI de Swagger
try { el.click(); } catch (_) {
    try { el.dispatchEvent(new MouseEvent(...))); } catch (_) {}
}
// El catch inner vacío swallows la excepción si dispatchEvent falla
```

```typescript
// backend/src/utils/report/tileStaticMap.ts:15
function debugLog(payload: Record<string, unknown>) {
    try { fs.appendFileSync(DEBUG_LOG_PATH, ...); } catch (_) {}
    // Sin log del fallo — si el path de debug no existe, se pierde silenciosamente
}
```

#### Root cause

`server.ts`: código JavaScript embebido en string para Swagger UI — un catch vacío en UI JavaScript del navegador es aceptable en ese contexto. `tileStaticMap.ts`: función de debug logging — intencionalmente no-bloqueante.

#### Impacto de negocio

`server.ts` line 91 está en un string de JavaScript inyectado en el browser (Swagger UI). No es código Node.js en producción — es detalle cosmético en ese contexto.

`tileStaticMap.ts` line 15: el `debugLog` escribe en `.cursor/debug.log`. Si falla, el tile map se renderiza igual — no hay impacto funcional.

Severity rebajada a LOW (detalle cosmético no reportable como HIGH/MEDIUM según contrato Karpathy). Se reporta para completar el registro.

#### Solución propuesta

```typescript
// tileStaticMap.ts — opcional:
function debugLog(payload: Record<string, unknown>) {
    try { fs.appendFileSync(DEBUG_LOG_PATH, JSON.stringify({...payload, timestamp: Date.now()}) + '\n'); } 
    catch (_) { /* intentionally silent — debug log failure must not break tile rendering */ }
}
```

Agregar comentario que documente la intencionalidad.

#### Criterio de verificación

Comentario de intención añadido. No hay cambio funcional requerido.

#### Esfuerzo estimado

15 minutos.

---

## Sección 5 — Dead Code & Stubs

### FINDING-T2-09: `PanelController.getTimeStats/getSpeedStats/getGeofenceStats` retornan `Math.random()` en endpoints productivos

**Severity:** HIGH
**Domain:** data-integrity
**Action:** FIX
**Classification:** problema real
**Files:** `backend/src/controllers/PanelController.ts` (lines 57–59, 195, 463–466, 500–508, 544–553)
**Block:** B3

#### Qué está mal

Tres endpoints del panel — `GET /api/dashboard/panel/time/stats`, `GET /api/dashboard/panel/speed/stats`, `GET /api/dashboard/panel/geofence/stats` — retornan datos generados con `Math.random()`. Los endpoints están **registrados en `panel.ts` routes**, son consumidos por el **frontend en producción** (`frontend/src/api/panel.ts:148, 174, 200`), y los datos cambian en cada refresh:

```typescript
// backend/src/controllers/PanelController.ts:462-466
// Mock data por ahora
const timeStats: TimeStats = {
    inYard: Math.floor(Math.random() * 1000) + 500,    // ← dato falso
    outYard: Math.floor(Math.random() * 2000) + 1000,  // ← dato falso
    inWorkshop: Math.floor(Math.random() * 200) + 100, // ← dato falso
    total: Math.floor(Math.random() * 3000) + 1500      // ← dato falso
};
```

```typescript
// backend/src/controllers/PanelController.ts:499-508
const speedStats: SpeedStats = {
    totalViolations: Math.floor(Math.random() * 100) + 50,    // ← dato falso
    avgViolationSpeed: Math.floor(Math.random() * 20) + 80,   // ← dato falso
    maxViolationSpeed: Math.floor(Math.random() * 30) + 120,  // ← dato falso
    topViolationZones: [{
        lat: 40.4168 + (Math.random() - 0.5) * 0.1,           // ← coordenada falsa
        // ...
    }]
};
```

El frontend muestra estos valores con la misma presentación que los datos reales. El usuario ve KPIs de tiempo en parque y violaciones de velocidad que son inventados — y cambian cada vez que recarga la página.

El mismo problema existe dentro del handler principal de `getDashboardStats` (line 57–59): `timeInYard`, `timeOutYard`, `timeInWorkshop` se calculan con `Math.random()` dentro de una respuesta que mezcla datos reales (sesiones de Prisma) con ficticios.

#### Root cause

Estos métodos fueron añadidos como scaffolding ("mock data por ahora") durante el desarrollo de la UI, con intención de implementarlos después. No se implementaron y llegaron a producción.

FIX justificado: el dato existe en la base de datos (sesiones, eventos de velocidad, geocercas). Es una implementación faltante, no un refactor de arquitectura.

#### Solución propuesta

Para `getTimeStats`:
- Calcular tiempo en parque/taller desde segmentos operativos (`OperationalKeyCalculator`) usando la clave operacional correspondiente (key=0 para parado, key=3 para taller según configuración).
- Si no existe la lógica de geocerca necesaria todavía: retornar `null` o `{ implemented: false }` en lugar de datos falsos.

Para `getSpeedStats`:
- Usar `speedViolation` de Prisma (ya calculado por el pipeline).
- `topViolationZones` → usar `HotspotClusteringService` ya existente.

Para `getGeofenceStats`:
- Usar `geofenceService.getGeofencesByOrganization()` + eventos de geocerca ya existentes.

**Mientras no se implementa:** retornar 501 Not Implemented o `{ data: null, implemented: false }` en lugar de datos falsos.

#### Criterio de verificación

```bash
grep -n "Math\.random()" backend/src/controllers/PanelController.ts
# Resultado esperado: 0 líneas
```

#### Esfuerzo estimado

1–2 días para implementar los tres endpoints. Si solo se quiere eliminar el dato falso: 1 hora (retornar null/501).

---

### FINDING-T2-10: `AIController.performAnalysisOld` — método con mock data activo en el controller

**Severity:** LOW
**Domain:** architecture
**Action:** FIX
**Classification:** detalle cosmético
**Files:** `backend/src/controllers/AIController.ts` (lines 205–295)
**Block:** B3

#### Qué está mal

`performAnalysisOld` es un método con `mock data` embebido (40+ líneas de objeto ficticio con `confidence: 88`, `processingTime: 2000`, etc.). Está declarado como clase property en `AIController` pero no está referenciado en ninguna ruta ni importado en ningún otro archivo:

```bash
grep -rn "performAnalysisOld" backend/src/
# Resultado: solo su declaración en AIController.ts:206
```

El comentario dice "MÉTODO ANTERIOR CON MOCK (COMENTADO PARA REFERENCIA)". No está comentado — está activo en la clase y ocupa 90 líneas.

#### Root cause

Quedó como referencia de desarrollo al migrar al método real `performAnalysis`.

#### Impacto de negocio

Detalle cosmético: no tiene callers, no sirve responses reales. Pero aumenta el tamaño del controller en 90 líneas y confunde a quien lo lee (¿está en uso? ¿es un fallback?).

#### Solución propuesta

Eliminar el método `performAnalysisOld` del controller.

#### Criterio de verificación

```bash
grep -n "performAnalysisOld" backend/src/controllers/AIController.ts
# Resultado esperado: 0 líneas
```

#### Esfuerzo estimado

5 minutos. Borrar líneas 205–295.

---

### FINDING-T2-11: 8 archivos excluidos de TSC (3940 LOC) siguen en disco — confusión y riesgo de reactivación

**Severity:** MEDIUM
**Domain:** architecture
**Action:** FIX
**Classification:** mejora deseable
**Files:** `backend/src/services/optimizedVehicleService.ts` (302), `backend/src/services/IngestionHistoryService.ts` (305), `backend/src/services/pushNotificationService.ts` (741), `backend/src/services/riskZoneAnalysisService.ts` (692), `backend/src/services/FileStateManager.ts` (515), `backend/src/services/realTimeGPSService.ts` (406), `backend/src/services/intelligentAlertsService.ts` (704), `backend/src/routes/emergencyDashboard.ts` (275)
**Block:** B3, B4

#### Qué está mal

`tsconfig.json` excluye explícitamente estos 8 archivos (total: 3940 LOC) de la compilación TypeScript. Sin embargo, siguen existiendo en disco. Los archivos no son compilados — ningún error de tipos los protege — pero pueden ser importados por `require()` en runtime (Node.js no pasa por TSC al ejecutar desde `dist/`).

Ejemplo concreto: `backend/src/routes/reprocess.ts` **importa** `keyCalculatorBackup.ts` (excluido de TSC por la regla `**/*Backup.ts`), y ese route sí está montado en producción vía `processing.routes.ts`:

```typescript
// backend/src/routes/reprocess.ts:9
import { calcularYGuardarSegmentos } from '../services/keyCalculatorBackup';
// keyCalculatorBackup.ts está excluido de TSC → sus tipos no se validan
// pero se importa y ejecuta en producción
```

Los otros 8 archivos no tienen importers activos conocidos — pero su presencia en disco genera ambigüedad: ¿son features planeadas? ¿son code paths desactivados? ¿hay runtime require() no rastreados?

#### Root cause

La estrategia de "excluir del TSC en vez de borrar" fue usada como mecanismo de desactivación temporal. Se volvió permanente.

#### Impacto de negocio

FIX justificado: 3940 LOC que no se compilan pero existen en disco son una trampa cognitiva. Un desarrollador nuevo (o un agente de IA) puede asumir que están activos y construir lógica sobre ellos.

El caso de `keyCalculatorBackup.ts` + `reprocess.ts` es el más crítico: código sin type checking en producción.

#### Solución propuesta

1. Para `keyCalculatorBackup.ts`: el `calcularYGuardarSegmentos` que `reprocess.ts` importa debería migrar a `OperationalKeyCalculator.ts` o `KPIsCalculatorService.ts` (ambos compilados y tipados). Entonces eliminar `keyCalculatorBackup.ts`.
2. Para los otros 7 archivos: verificar con el owner que no hay runtime require() no rastreado. Si confirmado, borrar o mover a `/legacy/` con documentación de estado.

#### Criterio de verificación

```bash
ls backend/src/services/keyCalculatorBackup.ts
# Resultado esperado: ENOENT

grep -n "keyCalculatorBackup" backend/src/routes/reprocess.ts
# Resultado esperado: 0 líneas
```

#### Esfuerzo estimado

Para el caso `keyCalculatorBackup` + `reprocess.ts`: 2–3 horas (migrar la función a servicio compilado).
Para los otros 7: 30 minutos de verificación + borrado.

---

### FINDING-T2-12: `StabilityController.exportHeatmapPDF` retorna texto plano como `application/pdf`

**Severity:** HIGH
**Domain:** data-integrity
**Action:** FIX
**Classification:** problema real
**Files:** `backend/src/controllers/StabilityController.ts` (lines 933–966)
**Block:** B3

#### Qué está mal

El endpoint `GET /api/stability/events/heatmap/export` está registrado en producción, consumido por `frontend/src/components/kpi/ExecutiveKPIDashboard.tsx:174`, y retorna un buffer de texto plano con `Content-Type: application/pdf`:

```typescript
// backend/src/controllers/StabilityController.ts:961-966
// Simular PDF
const pdfBuffer = Buffer.from(pdfContent, 'utf8');  // texto plano, NO es PDF

res.setHeader('Content-Type', 'application/pdf');
res.setHeader('Content-Disposition', `attachment; filename="puntos-negros-${...}.pdf"`);
res.send(pdfBuffer);
```

El `pdfContent` es un string de texto con formato tipo "reporte de consola" (título, estadísticas simples, coma `Calle Serrano (Madrid)` hardcodeada). El frontend lo descarga con `toast.success('PDF exportado correctamente')` — el usuario cree que tiene un PDF real.

Si el usuario intenta abrir el archivo descargado con Acrobat/Preview, el lector de PDF retornará "archivo corrupto o no reconocido".

#### Root cause

El endpoint fue añadido como scaffold antes de integrar Puppeteer/PDF engine para este path específico.

FIX justificado: `PDFExportService` y `PDFEngineController` ya tienen la infraestructura para generar PDFs reales. El endpoint puede delegarse a uno de esos servicios.

#### Solución propuesta

**Opción A — Delegar a PDFEngineController** (recomendada):
```typescript
// StabilityController — refactorizar exportHeatmapPDF
exportHeatmapPDF = asyncHandler(async (req, res) => {
    const { from, to, vehicleId, timeRange, eventType } = req.query;
    const orgId = req.orgId!;
    const data = await stabilityService.getHeatmapData({ orgId, from, to, vehicleId, eventType });
    return pdfEngineController.generateBlackSpotsPDF(req, res);  // ya existe este endpoint
});
```

**Opción B — Retornar 501 hasta implementar:**
```typescript
res.status(501).json({ success: false, error: 'PDF export not yet implemented for heatmap' });
```

#### Criterio de verificación

```bash
# Descargar el endpoint y verificar firma PDF
curl -s http://localhost:9998/api/stability/events/heatmap/export | head -c 4
# Resultado esperado: %PDF  (magic bytes de PDF real)
```

#### Esfuerzo estimado

Si se usa Opción B: 15 minutos.
Si se implementa PDF real con PDFEngine: 3–4 horas.

---

### FINDING-T2-13: `AutomatedReportsController.getAutoTemplates` retorna plantillas hardcoded con emails de ejemplo

**Severity:** LOW
**Domain:** architecture
**Action:** FIX
**Classification:** detalle cosmético
**Files:** `backend/src/controllers/AutomatedReportsController.ts` (lines 344–366)
**Block:** B3

#### Qué está mal

```typescript
// backend/src/controllers/AutomatedReportsController.ts:345-365
const templates = [
    {
        id: 'weekly-executive',
        recipients: ['admin@empresa.com'],  // ← email ficticio de otra empresa
        // ...
    },
    {
        id: 'monthly-fleet',
        recipients: ['operaciones@empresa.com'],  // ← email ficticio
        // ...
    },
];
```

El endpoint está registrado en producción. Un cliente podría ver `admin@empresa.com` como destinatario sugerido de sus reportes automáticos. No es un riesgo de seguridad, pero es un artefacto de desarrollo visible al cliente.

#### Solución propuesta

Retornar array vacío hasta que se implemente el almacenamiento de plantillas en BD, o retornar plantillas por defecto sin emails específicos:
```typescript
const templates: AutoReportTemplate[] = [];  // vacío hasta implementar
```

#### Criterio de verificación

```bash
curl -s http://localhost:9998/api/automated-reports/templates | jq '.data[].recipients'
# Resultado esperado: null o []
```

#### Esfuerzo estimado

5 minutos.

---

## Sección 6 — Findings Summary

### Resumen ejecutivo

| ID | Severity | Domain | Action | Classification | Título |
|----|----------|--------|--------|----------------|--------|
| T2-01 | HIGH | architecture | REFACTOR | mejora deseable | `ingestion.ts` route con 49 queries Prisma (hereda v14 T2-01) |
| T2-02 | MEDIUM | architecture | FIX | mejora deseable | ObservabilityController + ProcessingTrackingController con Prisma directo |
| T2-03 | MEDIUM | architecture | FIX | mejora deseable | ReportsController instancia Puppeteer en controller |
| T2-04 | HIGH | architecture | REFACTOR | mejora deseable | KPI cluster 7 servicios / 4000 LOC (hereda v14 T2-04 PARTIAL) |
| T2-05 | MEDIUM | data-integrity | FIX | mejora deseable | 4 implementaciones haversine — MetricsCalculator.ts independiente |
| T2-06 | LOW | architecture | FIX | mejora deseable | 7 `: any` en prod (reducción desde v14 ~9) |
| T2-07 | MEDIUM | security | FIX | problema real | `error.message` interno expuesto en HTTP responses (ingestion.ts) |
| T2-08 | LOW | architecture | FIX | problema real | 2 empty catch blocks — server.ts y tileStaticMap.ts |
| **T2-09** | **HIGH** | **data-integrity** | **FIX** | **problema real** | **3 endpoints productivos con `Math.random()` — datos ficticios al cliente** |
| T2-10 | LOW | architecture | FIX | detalle cosmético | performAnalysisOld — 90 LOC de mock data en AIController |
| T2-11 | MEDIUM | architecture | FIX | mejora deseable | 8 archivos excluidos de TSC / 3940 LOC en disco + reprocess.ts sin typecheck |
| **T2-12** | **HIGH** | **data-integrity** | **FIX** | **problema real** | **exportHeatmapPDF retorna texto plano como application/pdf** |
| T2-13 | LOW | architecture | FIX | detalle cosmético | AutomatedReports con emails hardcoded (admin@empresa.com) |

**Totales:**
- CRITICAL: 0
- HIGH: 3 (T2-01, T2-04, T2-09, T2-12) — 3 son HIGH activos; T2-01 y T2-04 son continuación de v14 Sprint 3
- MEDIUM: 5
- LOW: 5
- Inferencias marcadas: 0 (todos los findings tienen evidencia directa de código)

**Problemas reales (problema real, usuario impactado):** T2-07, T2-08, T2-09, T2-12 — 4 findings
**Mejoras deseables:** T2-01, T2-02, T2-03, T2-04, T2-05, T2-06, T2-11 — 7 findings
**Detalles cosméticos:** T2-10, T2-13 — 2 findings

### Estado de findings heredados de v14

| Finding v14 | Estado en v15 |
|------------|---------------|
| T2-01 ingestion.ts refactor | OPEN — sin cambios en HEAD v15 |
| T2-02 auth guard extraction | El repo no dice si se cerró — T3 confirma en su scope (→ T3 cross-ref) |
| T2-04 KPI layers deprecated | PARTIAL — `services/kpi/` creado pero legacy no eliminado |

### Cross-refs para otros agentes

- **→ T3 (Security):** T2-07 (`error.message` en HTTP responses) tiene dimensión de information disclosure. T3 debe confirmar si otros controllers tienen el mismo patrón y si el `errorHandler` global cubre todos los paths.
- **→ T4 (Data Pipeline):** T2-09 (`Math.random()` en PanelController) impacta datos que T4 audita. Los valores de `timeInYard/outYard` son ficticios — T4 debe verificar si el pipeline real produce estos datos y si hay discrepancia con lo mostrado.
- **→ T5 (Testing/CI):** T2-11 (`keyCalculatorBackup` importado sin typecheck) implica que `reprocess.ts` no puede tener tests tipados. T5 debe verificar cobertura de ese path.
- **→ T6 (Frontend):** T2-09 y T2-12 afectan directamente la experiencia del usuario — T6 debe verificar qué componentes consumen los endpoints con datos ficticios y cómo los muestran.
- **→ T8 (Training):** La `training/adminController.ts` tiene 947 LOC con queries Prisma directas (~40+ llamadas). Está fuera del scope B2-B4 pero T8 debe auditarlo.

---

## Área limpia — confirmaciones positivas

Las siguientes áreas, inspeccionadas para este scope, están limpias o mejoraron respecto a v14:

- **Global error handler:** `errorHandler.ts` + `installGlobalErrorHandlers()` correctamente instalado en `index.ts:14`. Captura `unhandledRejection` y `uncaughtException`. Sanitiza mensajes en producción. ✅
- **Debug routes:** Protegidas con `authenticate + requireOrg + requireRole(ADMIN)` Y `ENABLE_DEBUG_API=false` por defecto. ✅
- **Implementaciones haversine legacy:** `kpisTime.ts`, `distanceCalculator.ts`, `HotspotClusteringService.ts`, `sessions.routes.ts` — todas delegan a `utils/geo.ts` mediante wrappers `@deprecated`. Convergencia correcta. ✅
- **Prisma transaction timeout:** HEAD commit (`8c579120`) aumentó timeout de `60s → 300s` con `maxWait: 30s` e `isolationLevel: ReadCommitted` para sesiones de >150k mediciones. Fix correcto para el error observado. ✅
- **Count `: any` en producción:** 7 ocurrencias (mejora desde ~9 en v14). Concentradas en 5 archivos no-críticos. ✅
- **KPI route tree:** `modules/kpis.routes.ts` consolida los routes de KPIs correctamente. `kpis-temp.ts` no está importado (candidato a borrado). ✅

---

*T2 — Backend Code & Architecture Forensics — v15-KARPATHY — 2026-04-17*
