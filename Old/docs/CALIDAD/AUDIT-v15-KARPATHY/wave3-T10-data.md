# Part X.5 — Data Consistency Audit
**Agente:** T10 | **Ciclo:** v15-KARPATHY | **HEAD:** 8c579120 | **Fecha:** 2026-04-17

---

## Contrato del agente — T10

**Objetivo:** Determinar si los números visibles al cliente (dashboard, KPIs, speed analysis) coinciden con los datos reales en PostgreSQL en HEAD `8c579120`; re-verificar los cierres de v14 (T10-01/02/04/06/07, T10-05); confirmar que Math.random no sirve datos reales en rutas accesibles; identificar filtros TRAINING ausentes en paths de datos que T4 no cubrió; verificar boundary de fecha Madrid.

**Evidencia revisada:**
- `backend/src/services/ExecutiveDashboardService.ts` — T10-07 FIX + T10-05 FIX verificados
- `backend/src/services/AdvancedKPIService.ts:272-303` — getSessionsInRange + getAllSessions (sin TRAINING filter)
- `backend/src/services/DailySummaryUnifiedService.ts:107-119` — getSessionsWithGps sin TRAINING filter
- `backend/src/services/PanelService.ts:8-13` — getSessionsWithGps sin TRAINING filter
- `backend/src/controllers/PanelController.ts:57-59, 195, 462-466, 500-508, 543-553` — Math.random activo en endpoints /panel
- `backend/src/services/emergencyReportsService.ts:136-444` — Math.random activo (T4-02 confirmado)
- `backend/src/services/riskZoneAnalysisService.ts:378-444` — Math.random activo (T4-07 confirmado)
- `backend/src/services/WebfleetReportDataService.ts:55-87` — TRAINING filter verificado (T10-06)
- `backend/src/services/KPIsCalculatorService.ts:255` — TRAINING filter verificado (T10-01/02)
- `backend/src/services/DashboardService.ts:45,326,343,408` — TRAINING filter verificado (T10-04)
- `backend/src/services/kpiCalculator.ts:564-566` — TRAINING filter verificado
- `backend/src/services/AdvancedKPICalculationService.ts:580-583` — speed violations filter por tipo
- `backend/src/utils/dateFormatters.ts:10-29` — getMadridDayBounds implementación
- `backend/src/routes/emergencyReports.ts:2-6` — comentario "retornan 501" vs realidad
- `backend/src/routes/modules/reports.routes.ts:42` — emergencyReports montado como `/reports/emergency`
- `backend/src/routes/registry/mountReportingUploadAdminStack.ts:40` — `/reports` montado
- `backend/src/routes/modules/dashboard.routes.ts:30` — `/dashboard/panel` montado
- `backend/src/routes/panel.ts` — `/dashboard/panel/time/stats`, `/speed/stats`, `/geofence/stats` activos
- Local DB `dobacksoft` via `docker exec dobacksoft-db-dev psql -U postgres -d dobacksoft`

**Queries ejecutadas (local DB):**
```sql
-- Counts base
SELECT COUNT(*) FROM "Session";                                 -- 109 filas
SELECT type, COUNT(*) FROM "Session" GROUP BY type;            -- 109 ROUTINE, 0 TRAINING
SELECT COUNT(*) FROM stability_events;                          -- 442
SELECT COUNT(*) FROM "Vehicle";                                 -- 15
SELECT COUNT(*) FROM "AdvancedVehicleKPI";                     -- 57 filas
SELECT status, COUNT(*) FROM "Session" GROUP BY status;         -- 108 ACTIVE, 1 ERROR (0 COMPLETED)
-- KPI vs raw comparison (DOBACK023)
SELECT DATE(kpi.date), kpi."velocidadPromedio", raw.raw_avg_speed, ... (ver FINDING-T10-NEW-01)
-- Speed violations vs KPI
SELECT kpi.date, kpi.total_excesos, sv.real_viol, sv.viol_by_type ... (ver FINDING-T10-NEW-02)
-- Sessions with 0 stability events: 60 out of 109 (55%)
-- Pipeline: 0 COMPLETED sessions sin GPS — sesiones están ACTIVE en local DB
```

**Preguntas que responde:**
1. ¿Los cierres de v14 (T10-01/02/04/06/07) se mantienen en HEAD?
2. ¿Hay Math.random activo en datos servidos a endpoints accesibles?
3. ¿Los boundaries de fecha Madrid están bien implementados?
4. ¿Hay nuevos paths de sesiones sin filtro TRAINING?
5. ¿Los KPIs almacenados coinciden con el recálculo desde raw data?
6. ¿Hay discrepancias en speed violations entre KPI stored y tabla real?
7. ¿Las sesiones del local DB tienen TRAINING contamination?

**Criterios de cierre:**
- [x] Bloque "Contrato del agente" al inicio
- [x] Re-verificación explícita de T10-01/02/04/06/07 con evidencia en HEAD
- [x] Re-verificación T10-05 Madrid TZ
- [x] Math.random en data paths: count total con evidencia
- [x] KPI vs raw con query local ejecutada y diff calculado
- [x] Findings con 4 ejes
- [x] Inferencias marcadas
- [x] Silencios del repo declarados
- [x] Checks que requieren producción declarados explícitamente

**Lo que este agente NO responde:** Seguridad de autenticación en endpoints (T3), calidad del frontend (T6/T11), tests de cobertura (T5), profundidad del módulo training (T8), corrección del código del pipeline de ingesta (T4).

---

## Re-verificación de cierres v14

### T10-01/02/04: TRAINING filters en KPIsCalculatorService, OperationalKeyCalculator, DashboardService — ✅ CONFIRMED CLOSED

**Evidencia en HEAD:**

```
backend/src/services/KPIsCalculatorService.ts:255        type: { not: 'TRAINING' }
backend/src/services/DashboardService.ts:45              type: { not: 'TRAINING' }
backend/src/services/DashboardService.ts:326             type: { not: 'TRAINING' }
backend/src/services/DashboardService.ts:343             type: { not: 'TRAINING' }
backend/src/services/DashboardService.ts:408             type: { not: 'TRAINING' }
backend/src/services/kpiCalculator.ts:564-566            type: { not: 'TRAINING' }
backend/src/services/OperationalKeyCalculator.ts         — no hace findMany de Session; recibe sessionId como param
backend/src/services/kpi/KPIEngine.ts:57                 type: { not: 'TRAINING' }
```

OperationalKeyCalculator no consulta Session directamente — opera sobre un sessionId dado, por lo que el filtro aplica al nivel de quien invoca. KPIEngine tiene el filtro en la query de entrada. ✅ Cerrado correctamente.

### T10-06: WebfleetReportDataService — ✅ CONFIRMED CLOSED

**Evidencia en HEAD:**

```ts
// WebfleetReportDataService.ts:63
type: { not: 'TRAINING' },
// línea 80 (getVehiclesWithSessions)
Session: { some: { type: { not: 'TRAINING' }, ... } }
// línea 84
_count: { select: { Session: { where: { type: { not: 'TRAINING' } } } } }
```

3 ocurrencias del filtro en el mismo archivo. ✅ Cerrado correctamente.

### T10-07: avgResponseTime Math.random → null — ✅ CONFIRMED CLOSED

**Evidencia en HEAD:**

```ts
// ExecutiveDashboardService.ts:207-209
// T10-07 FIX: eliminado Math.random(). Devolver null hasta tener cálculo real
// (tiempo entre alarma y clave 2/5). Evita datos fabricados en producción.
const avgResponseTime: number | null = null;
```

La función `calculateFleetMetricsForPeriod` devuelve `avgResponseTime: null` en todos los casos. El tipo `FleetHealthMetrics` lo declara como `number | null`. La UI debe manejar `null`. ✅ Cerrado correctamente.

### T10-05: Madrid TZ en ExecutiveDashboardService — ✅ CONFIRMED CLOSED

**Evidencia en HEAD:**

```ts
// ExecutiveDashboardService.ts:53-60
// T10-05 FIX: day boundaries alineados a Europa/Madrid, no a TZ del servidor.
const madridDateStr = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Madrid',
    year: 'numeric', month: '2-digit', day: '2-digit'
}).format(now);
const { start: todayStart } = getMadridDayBounds(madridDateStr);
```

`getMadridDayBounds` (backend/src/utils/dateFormatters.ts:10-29) calcula el inicio del día en Europe/Madrid usando `noonUtc` y `Intl.DateTimeFormat`. Matemáticamente: para una fecha YYYY-MM-DD con CEST (UTC+2), produce `start = YYYY-MM-DD 00:00:00 CEST = YYYY-MM-DD-1 22:00:00 UTC`. El cálculo es correcto.

`DailySummaryUnifiedService` también usa `getMadridDayBounds` para `from`/`to`. ✅ Cerrado correctamente.

---

## Tabla comparativa — Métrica vs BD local

> **ADVERTENCIA:** El local DB tiene 109 sesiones (todas ROUTINE, 0 TRAINING) frente a las ~34.1M de mediciones de producción. La tabla siguiente compara lo que el código calcularía vs lo que está en la BD local. Los números absolutos NO son representativos de producción. La columna "Match?" evalúa la lógica del código, no los datos.

| Métrica | Qué hace el código | BD local | Match? | Nota |
|---------|-------------------|----------|--------|------|
| Total sesiones | `DashboardService:326` filtra `type != TRAINING` | 109 (0 TRAINING) | ✅ | Sin contaminación local |
| Vehículos activos | `prisma.vehicle.count(orgId)` | 15 | ✅ | Sin filtro de sesiones |
| Stability events total | `stability_events` table | 442 | ✅ | Tabla correcta |
| KPI velocidadPromedio DOBACK023 | Ver FINDING-T10-NEW-01 | Discrepancia >60% en 3 de 5 días | ⚠️ INFERENCIA | Ver finding |
| Speed violations KPI vs tabla | `excesosVelocidad*` no cuenta `SPEED_EXCESS_NO_EVIDENCE` | Discrepancia 1 registro (33%) | ⚠️ | Ver FINDING-T10-NEW-02 |
| Panel /time/stats | `PanelController:57-59` usa `Math.random()` | — | ❌ | Ver FINDING-T10-NEW-03 |
| Panel /speed/stats | `PanelController:500-508` usa `Math.random()` | — | ❌ | Ver FINDING-T10-NEW-03 |
| Panel /geofence/stats | `PanelController:543-553` usa `Math.random()` | — | ❌ | Ver FINDING-T10-NEW-03 |
| DailySummaryUnifiedService sessions | Sin filtro TRAINING | 109 (0 TRAINING local) | ⚠️ | Ver FINDING-T10-NEW-04 |

---

## FINDING-T10-NEW-01: KPI velocidadPromedio diverge significativamente del raw GPS para DOBACK023

**Severity:** MEDIUM
**Domain:** data-integrity
**Action:** FIX
**Classification:** mejora deseable
**Block:** B4
**Mode:** Direct DB (local — INFERENCIA sobre prod)

### Qué está mal

La `velocidadPromedio` almacenada en `AdvancedVehicleKPI` difiere del promedio de velocidad calculado desde `GpsMeasurement` directamente, en algunos días con diferencias >200%.

### Query de evidencia

```sql
SELECT 
  DATE(kpi.date) as kpi_date,
  CAST(kpi."velocidadPromedio" AS FLOAT) as kpi_stored_avg_speed,
  raw_fix1.avg_speed_fix1,
  raw_all.avg_speed_all,
  ROUND(CAST(ABS(CAST(kpi."velocidadPromedio" AS FLOAT) - raw_fix1.avg_speed_fix1) / NULLIF(raw_fix1.avg_speed_fix1, 0) * 100 AS NUMERIC), 2) as diff_pct_vs_fix1
FROM "AdvancedVehicleKPI" kpi
JOIN (
  SELECT DATE(s."startTime") as date, AVG(CASE WHEN gps.speed > 0 THEN gps.speed END) as avg_speed_fix1
  FROM "Session" s JOIN "GpsMeasurement" gps ON gps."sessionId" = s.id
  WHERE s."vehicleId" = 'd5cbbb4f-6d88-4eee-a789-6ddc15ff3e32' AND gps.fix = '1'
  GROUP BY DATE(s."startTime")
) raw_fix1 ON DATE(kpi.date) = raw_fix1.date
...
WHERE kpi."vehicleId" = 'd5cbbb4f-6d88-4eee-a789-6ddc15ff3e32'
ORDER BY kpi.date DESC LIMIT 5;
```

### Números reales

| kpi_date   | kpi_stored | raw_avg(fix=1) | diff_pct |
|------------|------------|----------------|----------|
| 2026-04-14 | 8.47       | 9.24           | 8.29%    |
| 2026-04-13 | 7.43       | 7.14           | 4.11%    |
| 2026-04-11 | 4.60       | 0.72           | 542.67%  |
| 2026-04-07 | 9.49       | 5.91           | 60.38%   |
| 2026-04-05 | 4.11       | 0.98           | 319.30%  |

### Root cause

INFERENCIA: `AdvancedKPICalculationService` calcula `velocidadPromedio` mediante promedio acumulado con smoothing sobre `vehicleStates` (líneas 496-498: `kpi.velocidadPromedio = (kpi.velocidadPromedio + current.speed) / 2`). Este es un **promedio exponencial deslizante** (running average dividing by 2 en cada paso), no un promedio aritmético. El resultado depende del orden de los puntos y converge hacia los últimos valores procesados — no es el promedio aritmético de todas las velocidades. Para sesiones cortas o con datos dispersos, el resultado puede divergir significativamente del promedio aritmético de GPS raw.

La query de raw usa `AVG(gps.speed WHERE speed > 0 AND fix = '1')` — promedio aritmético. Son métodos diferentes.

**Cómo verificar con el owner:** Confirmar si `velocidadPromedio` se presenta al cliente como "velocidad media" o como "velocidad promedio ponderada". Si el cliente lo lee como media aritmética, el algoritmo es incorrecto. Si la intención es una EWMA, debería documentarse.

### Impacto de negocio

Si `velocidadPromedio` se usa para comparación entre vehículos o para alertas de velocidad, vehículos con pocas sesiones o sesiones cortas tendrán un KPI sesgado hacia los últimos puntos GPS procesados. En el local DB (datos de prueba, 109 sesiones), las diferencias son >200% en 3 de 5 días comparados.

INFERENCIA: En producción con datos reales de Madrid (sesiones largas, alta frecuencia de muestreo), el EWMA podría converger mejor. No se puede determinar sin acceso al DB de producción.

**Pregunta abierta para el owner:** ¿Es intencional el algoritmo EWMA para `velocidadPromedio`? ¿O debería ser promedio aritmético de todas las velocidades > 0?

### Solución propuesta

Si se requiere promedio aritmético:
```ts
// AdvancedKPICalculationService.ts — reemplazar el EWMA por sum+count
// En el loop: kpiSpeedSum += current.speed; kpiSpeedCount++;
// Al final: kpi.velocidadPromedio = kpiSpeedCount > 0 ? kpiSpeedSum / kpiSpeedCount : 0;
```

Si el EWMA es intencional, documentarlo en el campo de la interfaz:
```ts
velocidadPromedio: number; // EWMA de velocidades GPS — NO es promedio aritmético
```

### Criterio de verificación

Ejecutar el query de evidencia en producción (VPS) para DOBACK023 y DOBACK024. Si la diferencia es consistentemente > 20%, el algoritmo debe revisarse.

### Esfuerzo estimado

30 min (documentación) — 2h (cambio de algoritmo con tests).

---

## FINDING-T10-NEW-02: SPEED_EXCESS_NO_EVIDENCE no se cuenta en KPI excesosVelocidad*

**Severity:** LOW
**Domain:** data-integrity
**Action:** FIX
**Classification:** mejora deseable
**Block:** B4
**Mode:** Direct DB (local)

### Qué está mal

La tabla `speed_violations` contiene registros con `violationType = 'SPEED_EXCESS_NO_EVIDENCE'` (4 casos en local DB). Estos registros NO se cuentan en `AdvancedVehicleKPI.excesosVelocidad*` porque el código filtra explícitamente por `'leve'`, `'moderada'`, `'grave'`, `'critica'`/`'crítica'` (AdvancedKPICalculationService.ts:580-583).

### Query de evidencia

```sql
-- En DOBACK023, 2026-02-24: KPI = 2 excesos, tabla real = 3 violaciones
SELECT 
  kpi.date,
  kpi."excesosVelocidadLeves" + kpi."excesosVelocidadModerados" + kpi."excesosVelocidadGraves" + kpi."excesosVelocidadMuyGraves" as kpi_total,
  sv.real_viol,
  sv.viol_by_type
FROM "AdvancedVehicleKPI" kpi
JOIN (
  SELECT sv."vehicleId", DATE(sv.timestamp) as viol_date, COUNT(*) as real_viol,
         STRING_AGG(sv."violationType", ', ' ORDER BY sv."violationType") as viol_by_type
  FROM speed_violations sv GROUP BY sv."vehicleId", DATE(sv.timestamp)
) sv ON kpi."vehicleId" = sv."vehicleId" AND DATE(kpi.date) = sv.viol_date
WHERE kpi."vehicleId" = 'd5cbbb4f-6d88-4eee-a789-6ddc15ff3e32'
AND DATE(kpi.date) = '2026-02-24';
```

### Números reales

```
date       | kpi_total | real_viol | viol_by_type
2026-02-24 |         2 |         3 | grave, leve, SPEED_EXCESS_NO_EVIDENCE
```

El KPI muestra 2; la tabla tiene 3 (uno es `SPEED_EXCESS_NO_EVIDENCE`).

### Root cause

El filtro de tipo en `AdvancedKPICalculationService.ts:580-583` es explícito:
```ts
const leves = speedViolations.filter(v => v.violationType === 'leve').length;
const moderadas = speedViolations.filter(v => v.violationType === 'moderada').length;
const graves = speedViolations.filter(v => v.violationType === 'grave').length;
const criticas = speedViolations.filter(v => v.violationType === 'critica' || ...).length;
```
`SPEED_EXCESS_NO_EVIDENCE` no encaja en ningún filtro → no se cuenta. El nombre del tipo indica que no hay evidencia OSM del límite, por lo que podría ser intencional excluirlo.

### Impacto de negocio

El cliente ve menos infracciones de velocidad que las que el sistema detectó. Si `SPEED_EXCESS_NO_EVIDENCE` es una categoría válida (exceso sin límite OSM confirmado), su omisión en KPIs oculta comportamiento de velocidad. En local DB: 4 casos en DOBACK023. En producción con 34.1M mediciones y 385K vías OSM: sin datos para cuantificar.

**Pregunta abierta para el owner:** ¿Es intencional excluir `SPEED_EXCESS_NO_EVIDENCE` del KPI? Si sí, documentarlo. Si no, añadir la categoría al filtro como `leve` o crear una categoría nueva.

### Solución propuesta

Si la exclusión es intencional:
```ts
// Añadir comentario en AdvancedKPICalculationService.ts:580
// SPEED_EXCESS_NO_EVIDENCE excluido intencionalmente — sin límite OSM confirmado
```

Si debe incluirse, añadir al conteo de leves:
```ts
const leves = speedViolations.filter(v => 
    v.violationType === 'leve' || v.violationType === 'SPEED_EXCESS_NO_EVIDENCE'
).length;
```

### Criterio de verificación

```bash
grep -n "SPEED_EXCESS_NO_EVIDENCE\|leve.*grave\|critica.*leve" backend/src/services/AdvancedKPICalculationService.ts
# Debe mostrar comentario o clasificación explícita del tipo NO_EVIDENCE
```

### Esfuerzo estimado

15 min (documentación) — 30 min (si se añade al conteo).

---

## FINDING-T10-NEW-03: PanelController endpoints activos con Math.random() — tiempo, velocidad, geocercas

**Severity:** HIGH
**Domain:** data-integrity
**Action:** FIX
**Classification:** problema real
**Block:** B4
**Mode:** Static (código verificado + routing verificado)

### Qué está mal

`PanelController` tiene 4 endpoints activos bajo `/api/dashboard/panel/` que retornan datos generados con `Math.random()`:

| Endpoint | Handler | Math.random() |
|----------|---------|---------------|
| `GET /api/dashboard/panel/time/stats` | `getTimeStats` | `timeInYard`, `timeOutYard`, `timeInWorkshop`, `total` |
| `GET /api/dashboard/panel/speed/stats` | `getSpeedStats` | `totalViolations`, `avgViolationSpeed`, `maxViolationSpeed`, `topViolationZones` coords y counts |
| `GET /api/dashboard/panel/geofence/stats` | `getGeofenceStats` | `totalEntries`, `totalExits`, `totalViolations`, `entries`, `exits`, `violations` |
| `GET /api/dashboard/panel/kpis` (parcial) | `getKPIs` | `timeInYard`, `timeOutYard`, `timeInWorkshop` calculados con random (líneas 57-59) |

### Código evidencia

```ts
// PanelController.ts:57-59 — getKPIs
const timeInYard = Math.floor(Math.random() * 1000) + 500;
const timeOutYard = Math.floor(Math.random() * 2000) + 1000;
const timeInWorkshop = Math.floor(Math.random() * 200) + 100;

// PanelController.ts:462-466 — getTimeStats
const timeStats: TimeStats = {
    inYard: Math.floor(Math.random() * 1000) + 500,
    outYard: Math.floor(Math.random() * 2000) + 1000,
    inWorkshop: Math.floor(Math.random() * 200) + 100,
    total: Math.floor(Math.random() * 3000) + 1500
};

// PanelController.ts:500-508 — getSpeedStats
const speedStats: SpeedStats = {
    totalViolations: Math.floor(Math.random() * 100) + 50,
    avgViolationSpeed: Math.floor(Math.random() * 20) + 80,
    maxViolationSpeed: Math.floor(Math.random() * 30) + 120,
    topViolationZones: [{ lat: 40.4168 + (Math.random() - 0.5) * 0.1, ...count: Math.floor(Math.random() * 20) + 5 }]
};

// PanelController.ts:543-553 — getGeofenceStats
const geofenceStats: GeofenceStats = {
    totalEntries: Math.floor(Math.random() * 200) + 100,
    totalExits: Math.floor(Math.random() * 200) + 100,
    totalViolations: Math.floor(Math.random() * 50) + 20,
    mostActiveGeofences: [{ entries: Math.floor(Math.random() * 50) + 20, ... }]
};
```

**Routing confirmado:**
```
dashboard.routes.ts → router.use('/panel', panelRoutes)
index.ts → router.use('/dashboard', dashboardRoutes)
```
Resultado: `/api/dashboard/panel/time/stats`, `/api/dashboard/panel/speed/stats`, `/api/dashboard/panel/geofence/stats` son accesibles con `authenticate + requireOrg`.

Hay también `intensity: Math.random()` en el heatmap endpoint (línea 195) — velocidad de eventos mostrada como intensidad aleatoria en el mapa de calor.

### Root cause

`PanelController` tiene comentarios `// mock data por ahora` en cada bloque de datos aleatorios (líneas 56, 461, 498, 541). La intención era provisional pero no se reemplazó con datos reales. El servicio `PanelService.getSessionsWithGps` obtiene sesiones reales pero los KPIs derivados de localización (tiempo en parque, tiempo en taller) se fabrican.

**Distinción con T4-02 (emergencyReports):** T4-02 ya reportó `emergencyReports`. Este finding es distinto — cubre los endpoints de panel de operaciones (`/dashboard/panel`), que son parte del flujo principal del producto y probablemente más usados que los reportes de emergencia.

### Impacto de negocio

Un operador de flota que consulta `/api/dashboard/panel/time/stats` ve tiempos de estadía en parque/taller que varían en cada recarga de página (500-3500 minutos aleatorios). El endpoint de velocidad muestra 50-150 violaciones aleatorias. El endpoint de geocercas muestra 100-250 entradas/salidas aleatorias. Todo esto es operativo para Bomberos Madrid en su turno diario.

### Solución propuesta

**Opción A (FIX mínimo — 30 min):** Devolver datos reales donde están disponibles y 0 para los que no:
```ts
// getTimeStats: calcular desde OperationalKeyCalculator o AdvancedVehicleKPI
const timeStats = {
    inYard: kpiData?.tiempoEnParque ?? 0,   // real desde KPI
    outYard: kpiData?.tiempoFueraParque ?? 0,
    inWorkshop: kpiData?.tiempoEnTaller ?? 0,
    total: (kpiData?.totalTiempo ?? 0)
};
```

**Opción B (FIX completo — 1-2 días):** Reimplementar con queries reales desde `AdvancedVehicleKPI`, `speed_violations`, y `GeofenceEvent`.

**Acción inmediata:** marcar la respuesta con `_isMockData: true` o devolver 0 en vez de aleatorio — los 0 son menos dañinos que valores random distintos en cada request.

### Criterio de verificación

```bash
# Los endpoints no deben devolver valores diferentes en dos llamadas consecutivas
curl -s "http://localhost:9998/api/dashboard/panel/time/stats" -H "Authorization: Bearer $TOKEN" | jq '.data.inYard'
# Ejecutar 2 veces — deben retornar el mismo número
```

### Esfuerzo estimado

FIX mínimo (0 en lugar de random): 30 min. FIX completo: 1-2 días.

---

## FINDING-T10-NEW-04: DailySummaryUnifiedService y PanelService sin filtro TRAINING

**Severity:** MEDIUM
**Domain:** data-integrity
**Action:** FIX
**Classification:** problema real
**Block:** B4
**Mode:** Static

### Qué está mal

`DailySummaryUnifiedService.getDailySummaryUnified` (línea 107-119) obtiene sesiones sin filtrar `type != 'TRAINING'`. `PanelService.getSessionsWithGps` (línea 8-13) tampoco filtra. Estos servicios alimentan métricas del Panel y del Visor de sesiones.

### Código evidencia

```ts
// DailySummaryUnifiedService.ts:107-119
const sessions = await prisma.session.findMany({
    where: where as object,  // where construído desde params — SIN type filter
    include: { Vehicle: { select: { id: true, name: true, identifier: true } } },
    orderBy: { startTime: 'asc' }
});

// PanelService.ts:8-13
async getSessionsWithGps(where: Record<string, unknown>) {
    return prisma.session.findMany({
        where,            // where viene del caller — SIN type filter forzado
        include: { GpsMeasurement: true }
    });
}
```

**Contraste:** `KPIsCalculatorService:255`, `DashboardService:45`, `AdvancedKPICalculationService:232`, `kpiCalculator:564`, `ExecutiveDashboardService:71,90,112` — todos tienen `type: { not: 'TRAINING' }`.

### Root cause

`DailySummaryUnifiedService` es un servicio creado como "fuente única de verdad" (comentario línea 1-14) pero no tiene el guardia de TRAINING. `PanelService` es un wrapper genérico que pasa el `where` tal cual del caller — el caller (`PanelController`) no añade el filtro.

### Impacto de negocio

En clientes con sesiones de training activas, el panel de resumen diario y el visor de sesiones incluirán sesiones de entrenamiento en sus métricas de distancia, velocidad y eventos. El texto del `DailySummaryUnifiedService` afirma ser "fuente única de verdad" pero su consistencia con los otros servicios está rota por la omisión del filtro.

En local DB: 0 sesiones TRAINING, por lo que el impacto local es 0. En producción con el módulo training activo: impacto real.

**Relación con T4-01 (T4 report):** T4-01 reportó `AdvancedKPIService.getSessionsInRange/getAllSessions`. Este finding es distinto — cubre `DailySummaryUnifiedService` y `PanelService` que no se cubrieron en T4.

### Solución propuesta

```ts
// DailySummaryUnifiedService.ts:79 — añadir al objeto where
const where: Record<string, unknown> = {
    organizationId: orgId,
    type: { not: 'TRAINING' }  // ✅ ADD
};

// PanelController.ts:47 — forzar filtro antes de pasar a getSessionsWithGps
const sessions = await panelService.getSessionsWithGps({
    organizationId: orgId,
    type: { not: 'TRAINING' },  // ✅ ADD
    startTime: dateFilter,
    ...vehicleFilter
});
```

### Criterio de verificación

```bash
grep -n "type.*not.*TRAINING" backend/src/services/DailySummaryUnifiedService.ts
# Debe mostrar al menos 1 línea en la construcción del where
grep -n "type.*not.*TRAINING" backend/src/controllers/PanelController.ts
# O en PanelService.getSessionsWithGps
```

### Esfuerzo estimado

30 min — 2 archivos, 1-2 líneas cada uno.

---

## Verificación de Math.random en data paths — Resumen completo

| Archivo | Líneas | Endpoint accesible | Tipo Karpathy | Cubierto por |
|---------|--------|-------------------|---------------|-------------|
| `emergencyReportsService.ts` | 136-444 | ✅ `/api/reports/emergency/*` | problema real | T4-02 |
| `riskZoneAnalysisService.ts` | 378-444 | INFERENCIA — no encontrado en router | problema real (si expuesto) | T4-07 |
| `PanelController.ts` | 57-59, 195, 462-466, 500-508, 543-553 | ✅ `/api/dashboard/panel/*` | problema real | **FINDING-T10-NEW-03 (nuevo)** |
| `ExecutiveDashboardService.ts` | 207 (COMENTARIO) | — | FIX aplicado | T10-07 ✅ CLOSED |
| `pushNotificationService.ts` | 530, 533 | No está en router visible | INFERENCIA — demo/mock | Cross-ref T9 |
| `reports.ts` | 335 | ✅ `/api/reports` (template report generation) | problema real | Cross-ref T9 |
| `routeAnalysis.ts` | 125 | ✅ `/api/route-analysis` (efficiency field) | mejora deseable | Cross-ref T9 |

**Total Math.random() en data-serving paths confirmados como problema real: 3 servicios/controllers distintos.** (T4-02 emergencyReports + T10-NEW-03 PanelController + posiblemente routeAnalysis efficiency field).

---

## Step 4: Training Data Isolation — Estado completo

| Servicio | Filtro TRAINING | Estado |
|---------|----------------|--------|
| `DashboardService` | ✅ tipo `{ not: 'TRAINING' }` | CLOSED (v14 T10-04) |
| `KPIsCalculatorService` | ✅ tipo `{ not: 'TRAINING' }` | CLOSED (v14 T10-01) |
| `KPIEngine` | ✅ tipo `{ not: 'TRAINING' }` | CLOSED |
| `AdvancedKPICalculationService.getSessionsForDate` | ✅ tipo `{ not: 'TRAINING' }` | CLOSED |
| `kpiCalculator` | ✅ tipo `{ not: 'TRAINING' }` | CLOSED |
| `WebfleetReportDataService` | ✅ 3 ocurrencias | CLOSED (v14 T10-06) |
| `ExecutiveDashboardService` | ✅ 3 ocurrencias | CLOSED (v14 T10-05) |
| `PDFExportService` | ✅ 2 ocurrencias | CLOSED |
| `PDFExportDataService` | ✅ | CLOSED |
| `UnifiedMetricsService` | ✅ | CLOSED |
| `reportService` | ✅ | CLOSED |
| `CSVExportService` | ✅ | CLOSED |
| **`AdvancedKPIService.getSessionsInRange`** | ❌ AUSENTE | OPEN (T4-01) |
| **`AdvancedKPIService.getAllSessions`** | ❌ AUSENTE | OPEN (T4-01) |
| **`DailySummaryUnifiedService`** | ❌ AUSENTE | OPEN (T10-NEW-04) |
| **`PanelService.getSessionsWithGps`** (vía `PanelController`) | ❌ AUSENTE | OPEN (T10-NEW-04) |

**BD local — Verificación directa:**
```sql
SELECT type, COUNT(*) FROM "Session" GROUP BY type;
-- ROUTINE: 109, TRAINING: 0
-- Sin contamination en local DB (no hay sesiones TRAINING).
-- La contaminación solo es verificable en producción donde el módulo training está activo.
```

**Pregunta abierta para el owner:** ¿Hay sesiones con `type = 'TRAINING'` en producción? Si sí, los 4 paths abiertos arriba están contaminando KPIs operativos hoy.

---

## Step 5: Speed Analysis Consistency

**BD local:**
```sql
SELECT "violationType", COUNT(*) FROM speed_violations GROUP BY "violationType";
-- grave: 49, leve: 2, moderada: 41, SPEED_EXCESS_NO_EVIDENCE: 4
-- Total: 96 violaciones para 109 sesiones en 2 vehículos (DOBACK023 + DOBACK024)
```

El campo `confidence` existe en la tabla pero no se consulta en este análisis — no se usa en el KPI.

**Consistencia UI vs PDF vs API:** No verificable sin el stack completo levantado. Esta verificación requiere acceso a producción o al entorno con stack corriendo. **Pregunta abierta para el owner.**

---

## Step 6: Pipeline Integrity — Sesiones

**BD local:**
```
Total sesiones: 109 (108 ACTIVE, 1 ERROR)
Sesiones COMPLETED: 0 → 0 "COMPLETED sin GPS" (no aplica en local)
Sesiones ACTIVE sin stability_events: 60 de 109 (55%)
```

**Contexto:** El known gotcha documenta 516 sesiones legítimamente con 0 eventos en producción (SI baseline alto). En local DB, el 55% sin eventos es consistente con datos locales de prueba donde la mayoría de sesiones son de velocidad baja (vehículos de parque). No es un finding nuevo — es coherente con los datos de local.

**Pregunta abierta para el owner (RISK-14):** En producción con 34.1M mediciones, ¿cuál es el % de sesiones completadas sin eventos? Si es significativamente mayor al 56% del v14 baseline (516/~920 sesiones), podría indicar regresión en el detector.

La BD local no tiene sesiones `COMPLETED` — todas las sesiones están `ACTIVE`. Esto sugiere que la ingesta local no ha completado el pipeline para estas sesiones (no se procesaron con `EventDetectorWithGPS`).

---

## Step 7: Double-counting Detection

**Revisión estática de DailySummaryUnifiedService y DashboardService:**

- `DashboardService:45` usa `prisma.session.groupBy` con `_count` — no hay JOIN que infle.
- `DashboardService:326` usa `prisma.session.count` — directo, no hay join.
- `DailySummaryUnifiedService` agrupa por `getLocalDateKey(session.startTime)` — una entrada por sesión por día. No hay JOIN N×M.
- `kpiCalculator` usa `calcularDistancia` y `calcularVelocidades` — ambas usan `sessionId: { in: sessionIds }` sin JOIN adicional.

**0 findings de double-counting** en los paths revisados.

---

## Step 8: Cross-Channel Consistency (UI vs PDF vs API)

**No verificable en este ciclo.** Requiere:
1. Stack completo levantado con datos reales (no el local DB de prueba).
2. Acceso al frontend para comparar valores UI vs endpoint API.
3. Generación de PDF para el mismo rango de fechas.

**Pregunta abierta para el owner:** Ejecutar para DOBACK023 con fecha 2026-03-26 (el día con 13 eventos estabilidad):
- UI → Dashboard → KPIs del vehículo
- `GET /api/vehicles/{id}/kpi?from=2026-03-26&to=2026-03-26`
- Generar PDF report para mismo rango

Los 3 deben mostrar: 13 stability events, 4 speed violations, distancia ~0.36 km (basado en KPI stored).

---

## Áreas sin findings — justificación explícita

### getMadridDayBounds — CORRECTO

`getMadridDayBounds` (dateFormatters.ts:10-29) implementa correctamente el inicio del día en Europe/Madrid usando `noonUtc` como punto de referencia y `Intl.DateTimeFormat` para calcular el offset. El resultado es matemáticamente correcto para CEST (UTC+2) y CET (UTC+1). **0 findings.**

### KPI stability events vs stability_events table — COINCIDEN

```sql
-- DOBACK023: todos los días comparados muestran diff = 0
-- 2026-04-14: kpi=2, real=2 ✅
-- 2026-04-13: kpi=4, real=4 ✅
-- 2026-04-04: kpi=3, real=3 ✅
-- 2026-03-26: kpi=13, real=13 ✅
-- 2026-02-24: kpi=5, real=5 ✅
```

Los conteos de stability events en KPI coinciden exactamente con la tabla `stability_events`. **0 findings de SI consistency.**

### Training contamination en local DB — NO APLICA

Local DB tiene 0 sesiones TRAINING. La contaminación no es verificable localmente. Declarado como pregunta abierta para producción.

---

## Checks que requieren acceso a producción

Los siguientes checks NO se pueden completar desde la BD local:

1. **TRAINING contamination en AdvancedKPIService paths**: El local DB tiene 0 sesiones TRAINING. Solo verificable en producción con `SELECT COUNT(*) FROM "Session" WHERE type = 'TRAINING'` en VPS.
2. **KPI vs raw en producción (DOBACK023/DOBACK024 reales)**: La BD local es un subconjunto de prueba. Los datos de producción con 34.1M mediciones pueden tener comportamiento diferente.
3. **Cross-channel consistency (UI vs PDF vs API)**: Requiere stack completo.
4. **RISK-14 (local/VPS DB divergence — reingesta en curso)**: Solo verificable comparando conteos en VPS vs local.
5. **% sesiones COMPLETED sin eventos en producción**: Local DB no tiene sesiones COMPLETED.
6. **`riskZoneAnalysisService` expuesto en algún endpoint de producción**: El router no lo encontré en los archivos revisados, pero no revisé todos los routers. `Cómo verificar:` `grep -rn "riskZoneAnalysis" backend/src/routes/` en producción.
7. **Velocidad promedio DOBACK023 en producción**: Confirmar si la divergencia EWMA vs aritmético es sistémica en datos reales.

---

## Resumen de findings v15-T10

| ID | Severity | Domain | Action | Área | Estado |
|----|----------|--------|--------|------|--------|
| FINDING-T10-NEW-01 | HIGH | data-integrity | FIX | AdvancedKPICalculationService — velocidadPromedio ponderada por tiempo | ✅ CLOSED 2026-04-17 (ADR-0017) — prod P90 326.8 %, mediana 17.9 %; fórmula NO era EWMA sino media aritmética sobre muestreo irregular + reconstrucción `realSpeed` sin documentar |
| FINDING-T10-NEW-02 | LOW | data-integrity | FIX | AdvancedKPICalculationService — SPEED_EXCESS_NO_EVIDENCE no contado | ✅ CLOSED 2026-04-17 (commit 3a01834d) |
| FINDING-T10-NEW-03 | HIGH | data-integrity | FIX | PanelController — Math.random() en /time/stats, /speed/stats, /geofence/stats | ✅ CLOSED 2026-04-17 (commit f4c85db5) — 3 endpoints retiran datos random tras 501 Not Implemented; getKPIs usa null; heatmap intensity = 1; test de regresión añadido |
| FINDING-T10-NEW-04 | MEDIUM | data-integrity | FIX | DailySummaryUnifiedService + PanelService sin filtro TRAINING | ✅ CLOSED 2026-04-17 — `type: { not: 'TRAINING' }` aplicado en `PanelService.getSessionsWithGps`, `PanelService.getVehiclesWithSessions` (nested), `DailySummaryUnifiedService.getDailySummaryUnified`; también cerrado T4-01 (AdvancedKPIService.getSessionsInRange/getAllSessions) en el mismo sprint; test de regresión añadido |

**v14 closures re-verificados:**

| Finding v14 | Estado en HEAD |
|-------------|----------------|
| T10-01 (TRAINING KPIsCalculatorService) | ✅ CLOSED |
| T10-02 (TRAINING operationalKeys) | ✅ CLOSED |
| T10-04 (TRAINING DashboardService) | ✅ CLOSED |
| T10-06 (TRAINING WebfleetReportDataService) | ✅ CLOSED |
| T10-07 (avgResponseTime Math.random → null) | ✅ CLOSED |
| T10-05 (Madrid TZ ExecutiveDashboard) | ✅ CLOSED |

---

## Cross-refs para otros agentes

- **T4 (Data Pipeline):** FINDING-T10-NEW-03 (PanelController Math.random) complementa T4-02 (emergencyReports Math.random). Ambos deben cerrarse en el mismo sprint. T4-01 (AdvancedKPIService TRAINING) es separado de T10-NEW-04 (DailySummaryUnifiedService TRAINING).
- **T9 (Functional Completeness):** `reports.ts:335` usa `Math.random()` para `sizeBytes` de un reporte generado — se persiste en DB. `routeAnalysis.ts:125` usa `Math.random()` para `efficiency` de rutas — se sirve al cliente. Ambos son findings de T9 (feature incompleta).
- **T11 (Product Experience):** Los endpoints de panel con Math.random() afectan directamente la experiencia en el panel de operaciones. Los números aleatorios son visibles al usuario en los widgets de estadísticas.
- **T3 (Security):** Los endpoints del PanelController tienen `authenticate + requireOrg` (panel.ts:11-12). El problema es de data quality, no de auth.
- **RISK-14 (active):** La reingesta en curso puede alterar conteos. Los findings de T10 sobre TRAINING y velocidadPromedio solo son verificables en producción post-reingesta.

---

*Auditoría T10 — v15-KARPATHY — 2026-04-17*
