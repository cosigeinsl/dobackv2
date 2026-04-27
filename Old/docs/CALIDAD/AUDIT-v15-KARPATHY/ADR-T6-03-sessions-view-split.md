# ADR T6-03 — Split de `SessionsAndRoutesView.tsx`

**Fecha:** 2026-04-20
**Status:** Proposed (no implementado)
**Contexto:** Audit v15-KARPATHY identificó `SessionsAndRoutesView.tsx` como god component. Este ADR fija scope real y orden de split para cuando se ataque.

---

## Scope medido (no estimado)

| Dato | Valor |
|---|---|
| Líneas | **3 275** |
| `useState` | 11 |
| `useEffect` | 23 |
| `useCallback` | 6 |
| `useMemo` | 12 |
| `useRef` | 9 |
| `useQuery` (React Query) | 1 |
| `toast` calls | 7 |
| `return` statements (JSX branches) | 24 |
| Imports totales | 47 |
| Consumidores en producción | **4 páginas** (`UnifiedDashboard`, `VisorPage`, `VisorOperativoPage`, `VisorFormacionPage`) |

**Estimación trabajo:** 3-5 días con tests E2E previos.

## Trabajo previo ya extraído

El componente NO está virgen — hay split parcial en curso. Subdirectorios `components/` y `hooks/` ya contienen:

- `components/FormacionModals.tsx`
- `components/NarrativeSection.tsx`
- `components/StabilityChartsSection.tsx`
- `TimelineSection.tsx`
- `DailyTimelineContainer.tsx`
- `hooks/useSessionMapEvents.ts`
- `hooks/useMapEventLoader.ts`
- `hooks/useLoadDailySummaries.ts`

El nuevo split **debe preservar estos contracts** — no re-arquitecturar lo ya extraído.

## Dependencias externas (contexts consumidos)

- `useAuth`
- `useGlobalFilters`
- `useFormacionContextOptional`
- `usePDFExportContext` + `usePDFExportOptions`
- `useVisorOperativo`
- `useNarratives`
- `useRouteExportFunction`
- `useSessionDaySync`
- `useVisorBootstrap` (+ hooks hermanos de `useUnifiedDataLoader`)
- `useVehicles`

Estos contexts YA son la API externa. El split no los toca.

## Boundaries candidatos (orden de extracción por riesgo creciente)

| # | Unidad | Rationale | Riesgo |
|---|---|---|---|
| 1 | **Modal orchestration** (`evaluateModalOpen`, `saveCaseModalOpen` + handlers) | State aislado, sin side-effects en otros panels. Ya existe `FormacionModals` — extenderlo. | Bajo |
| 2 | **Export handlers** (`handleExportListToExcel` L2858 + PDF export functions) | Funciones puras sobre `sessions`. Mover a `hooks/useSessionExports.ts`. | Bajo |
| 3 | **Ranking/Timeline data hooks orchestration** (wrappers alrededor de `useSessionsData`, `useSessionsRanking`, `useSessionsTimeline`) | Consolida los 5+ hooks de data en uno: `useSessionsViewData()`. | Medio |
| 4 | **Sessions list render** (paginación + filtros + Accordions) | La unidad más grande (estimado ~800 líneas). Mover a `SessionsListSection.tsx`. | Medio |
| 5 | **Formación state sync** (FORMACION_VEHICLE_KEY, FORMACION_DATE_KEY, formacionSyncDoneRef, useEffect de sincronización) | Mover a `hooks/useFormacionSessionSync.ts`. | Medio |
| 6 | **Orchestration final** del componente reducido | Root component solo layout + children. Target ≤ 400 líneas. | Alto (último paso) |

## Pre-requisito: E2E lock antes del split

El ADR audit exige tests E2E previos. Plan:

1. Agregar 2-3 tests a `tests/e2e/product-audit.spec.ts`:
   - navegar a `/inicio` + esperar `SessionsAndRoutesView` renderizado
   - click en sesión → evaluar modal abre
   - export Excel dispara download
2. Correr + verificar verde.
3. Cada extracción del split debe mantener esos tests verdes.

## Criterio de cierre de T6-03

- `SessionsAndRoutesView.tsx` ≤ 500 líneas
- Sin `any` nuevos
- E2E tests siguen verdes (≥18/19 baseline actual)
- Coverage ≥ jest thresholds actuales
- 4 páginas consumidoras renderizan sin cambio visual

## No-goals

- No re-arquitecturar los contexts existentes
- No migrar de useQuery a SWR (React Query ya en el stack)
- No cambiar el API del component (`onSessionDataChange` prop se preserva)
- No tocar los hooks `useUnifiedDataLoader` (son worse-tech-debt separado)

---

*Escrito durante auditoría v15-KARPATHY Sprint 3. Próximo owner: Antonio Hermoso.*
