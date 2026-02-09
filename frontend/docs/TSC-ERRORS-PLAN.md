# Plan de corrección de errores TypeScript (frontend)

**Generado:** a partir de `npx tsc --noEmit 2>&1 | Out-File tsc-errors-full.txt`

## Resumen

| Métrica | Valor |
|--------|--------|
| **Total de errores** | 430 |
| **Archivos con error** | 72 |
| **Archivo de salida completo** | `frontend/tsc-errors-full.txt` |

Para volver a generar la lista (después de hacer cambios):

```powershell
cd "c:\Users\Cosigein SL\Desktop\DobackSoft\frontend"
npx tsc --noEmit 2>&1 | Out-File -FilePath tsc-errors-full.txt -Encoding utf8
```

---

## Orden de ataque recomendado (por capas)

Corregir en este orden para no generar errores en cascada:

### 1. Tipos y configuración (base)

- `src/types/index.ts` (1) – conflicto export `Organization`
- `src/types/permissions.ts` (1) – falta `[UserRole.USER]` en `Record<UserRole, Permission[]>`
- `src/theme/colors.ts` (1) – propiedad `hint` en `TypeText`

### 2. API y tipos de respuesta

Definir o unificar **ApiResponse** y que los servicios devuelvan `response.data` (no el wrapper) o tipar bien el wrapper:

- `src/types/api.ts` (si existe) – forma de `ApiResponse<T>` y si incluye `data`, `success`, etc.
- Revisar contratos de backend (login devuelve `access_token` vs `accessToken`, etc.)

### 3. Servicios (usan tipos y API)

- `src/services/api.ts` (2) – interceptor y tipos
- `src/services/auth.ts` (14) – `access_token` / `accessToken`, `BackendResponse`, etc.
- `src/services/alert.service.ts` (4)
- `src/services/userService.ts` (7)
- `src/services/telemetryService.ts` (3)
- `src/services/fileService.ts` (1)
- `src/services/index.ts` (1) – `vehicleService.ts` no es módulo
- `src/services/ai.service.ts` (1) – `API_URL` no exportado en config
- `src/services/data.ts` (4)
- `src/services/dataService.ts` (4)
- `src/services/reportService.ts` (1)
- `src/services/sessions.ts` (1)
- `src/services/stabilityService.ts` (5)
- `src/services/evaluations.ts` (8)
- `src/services/students.ts` (13)
- `src/services/kpiService.ts` (6) – `KPIFilters` no definido
- `src/services/enhancedPDFExportService.ts` (11)
- `src/services/googleMaps/googleMapsService.ts` (8)
- `src/services/tomtomService.ts` (2)
- `src/services/websocket.ts` (9)

### 4. Store (dependen de servicios y tipos)

- `src/store/slices/alertSlice.ts` (10)
- `src/store/slices/stabilitySlice.ts` (5)
- `src/store/slices/telemetrySlice.ts` (1)
- `src/store/slices/vehicleSlice.ts` (1) – import de vehicleService

### 5. Hooks (dependen de servicios y tipos)

- `src/hooks/useUnifiedDataLoader.ts` (11)
- `src/hooks/useNarratives.ts` (5)
- `src/hooks/useSimulatedStabilityEvents.ts` (4)
- `src/hooks/useStabilitySession.ts` (3)
- `src/hooks/useTelemetryDashboard.ts` (2)
- `src/hooks/useVehicleData.ts` (2)
- `src/hooks/useRouteExportFunction.ts` (2)
- `src/hooks/useReports.ts` (2)
- `src/hooks/useOptimizedDashboard.ts` (2)
- Resto (1 error cada uno): useOverspeedEvents, useVehicleEvents, useSimulatedEvents, useSessionRouteData

### 6. Páginas y rutas

- `src/pages/formacion/ComparisonPage.tsx` (100) – mayor impacto
- `src/pages/UnifiedAI.tsx` (25)
- `src/pages/IngestionDashboard.tsx` (19)
- `src/pages/Perfil.tsx` (11)
- `src/pages/UnifiedTelemetria.tsx` (11)
- `src/pages/UnifiedEstabilidad.tsx` (6)
- `src/pages/UnifiedDashboard.tsx` (6)
- `src/pages/DebugDailyAnalysis.tsx` (9)
- `src/pages/formacion/CasosEstudioPage.tsx` (4)
- `src/pages/formacion/SubidaManualPage.tsx` (3)
- `src/pages/formacion/LoginFormacion.tsx` (2)
- `src/pages/ReportesUnificadosPage.tsx` (4)
- `src/pages/DataConsistencyChecker.tsx` (2)
- `src/routes.tsx` (3)
- Resto (1 cada uno): Alerts, Events, KnowledgeBase, ObservabilityDashboard, SystemStatusPage, UnifiedVehicles, UploadData

### 7. Utils y workers

- `src/utils/stabilityCalculations.ts` (26)
- `src/utils/bundleOptimizer.ts` (9)
- `src/utils/stabilitySimulation.ts` (5)
- `src/utils/eventTester.ts` (4)
- `src/utils/createSuperAdmin.ts` (3)
- `src/utils/rolloverCause.ts` (3)
- Resto (1 cada uno): exportData, stabilityDataMapper, mapCanvasRenderer, mapCaptureMethods
- `src/workers/stabilityWorker.ts` (1)

---

## Top 15 archivos por número de errores

| Errores | Archivo |
|--------|---------|
| 100 | src/pages/formacion/ComparisonPage.tsx |
| 26 | src/utils/stabilityCalculations.ts |
| 25 | src/pages/UnifiedAI.tsx |
| 19 | src/pages/IngestionDashboard.tsx |
| 14 | src/services/auth.ts |
| 13 | src/services/students.ts |
| 11 | src/pages/Perfil.tsx |
| 11 | src/services/enhancedPDFExportService.ts |
| 11 | src/pages/UnifiedTelemetria.tsx |
| 11 | src/hooks/useUnifiedDataLoader.ts |
| 10 | src/store/slices/alertSlice.ts |
| 9 | src/pages/DebugDailyAnalysis.tsx |
| 9 | src/utils/bundleOptimizer.ts |
| 9 | src/services/websocket.ts |
| 8 | src/services/evaluations.ts |

---

## Verificación después de cada tanda

Siempre que se corrijan varios archivos, ejecutar el chequeo **completo** y comprobar que el total baja:

```powershell
cd "c:\Users\Cosigein SL\Desktop\DobackSoft\frontend"
npx tsc --noEmit 2>&1 | Out-File tsc-errors-full.txt -Encoding utf8
# Revisar que no haya errores O que el número haya disminuido
Get-Content tsc-errors-full.txt | Select-String "error TS" | Measure-Object -Line
```

Solo dar por cerrado cuando:

```powershell
npx tsc --noEmit
# Salida: sin líneas "error TS" (exit code 0)
```
