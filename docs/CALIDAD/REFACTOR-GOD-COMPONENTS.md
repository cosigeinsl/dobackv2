# Refactor: God Components — Plan de Ejecución

## Estado actual

### SessionsAndRoutesView.tsx (3,439 líneas)
- **Ubicación:** `frontend/src/components/sessions/SessionsAndRoutesView.tsx`
- **Usado en:** 5 páginas (VisorPage, NewExecutiveKPIDashboard, ExecutiveDashboard, VisorFormacionPage, UnifiedDashboard)
- **96 hooks** (useState, useEffect, useCallback, useMemo, useRef, useQuery)
- **24 useState** en un solo componente
- **40 imports**

### Refactor parcial ya existente
- `SessionsAndRoutesViewRefactored.tsx` (335L) — estructura correcta pero incompleta (TODOs)
- `useSessionRouteData.ts` (228L) — hook de datos de ruta extraído
- `sessionsAndRoutesTypes.ts` (91L) — tipos extraídos
- Componentes extraídos: `SessionFilters`, `SessionActions`, `DailySummaryDisplay`, `DailyTimelineContainer`

### Qué NO se extrajo aún
- `loadDailySummaries` (~150L) — caché manual, retry con cooldown, range normalization
- Export PDF/Word (~400L) — generación de reportes, export mensual
- Gráficas de estabilidad (~300L) — StabilityChartsPanel integration
- Formación (~200L) — modales de evaluación, casos de estudio, DualTimelineViewer
- Mapa y eventos (~200L) — mapEvents, eventDisplayMode
- Vista avanzada 3D (~200L) — StabilityHUD3D, timeline player

## Secciones lógicas del componente

| Sección | Líneas aprox | useState | Dependencias externas |
|---------|-------------|----------|----------------------|
| Data loading (sesiones, rutas) | 60-350 | 4 | useSessionsData, useQuery, useVisorBootstrap |
| Filtros y paginación | 350-440 | 3 | useGlobalFilters, useSessionDaySync |
| Daily summaries (caché) | 440-950 | 3 | apiService, refs complejos |
| Selección de sesión + ruta | 950-1200 | 3 | routeCache ref, apiService |
| Export PDF | 1200-1600 | 2 | pdfExportService, usePDFExportContext |
| Ranking y eventos mapa | 756-810 | 5 | useSessionsRanking, TelemetryAPI |
| Gráficas estabilidad | 810-950 | 2 | useStabilityDataForSession |
| Narrativas | 467-480 | 2 | useNarratives |
| Modales formación | 364-400 | 2 | useFormacionContextOptional |
| JSX render | 2940-3439 | 0 | Todo lo anterior |

## Estrategia de extracción (orden seguro)

### Paso 1: Hooks puros (sin JSX, sin riesgo)
Extraer lógica que solo maneja estado + efectos:

1. **`useSessionExport.ts`** — exportingPDF, generatingAllReports, handleExportPDF, handleMonthlyExport
2. **`useDailySummariesLoader.ts`** — dailySummaries, loadDailySummaries, caché, retry
3. **`useSessionMapEvents.ts`** — eventDisplayMode, mapEvents, loadMapEvents

### Paso 2: Componentes de sección (JSX parcial)
Extraer bloques de JSX con su lógica:

4. **`StabilityChartsSection.tsx`** — acordeón de gráficas + datos
5. **`NarrativeSection.tsx`** — acordeón de narrativas
6. **`FormacionModals.tsx`** — SaveCaseStudyModal + EvaluateSessionModal

### Paso 3: Recomposición
7. Reemplazar secciones en `SessionsAndRoutesView` con los componentes extraídos
8. El componente principal queda como orquestador de ~500-800 líneas

### NO hacer
- NO intentar switchear a la versión Refactored de golpe — le falta lógica real
- NO extraer el bloque de selección de sesión + ruta — está demasiado acoplado con refs
- NO tocar el JSX render sin haber extraído primero los hooks
