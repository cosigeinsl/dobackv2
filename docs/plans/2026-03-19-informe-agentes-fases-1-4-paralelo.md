# Informe — 4 agentes en paralelo (Fases 1–4)

**Fecha:** 2026-03-19  
**Modo:** exploración solo lectura (sin ediciones concurrentes en código).  
**Referencia plan:** [PLAN-AUDITORIA-STABILSAFE-V3-UNIFICADO.md](../00-GENERAL/PLAN-AUDITORIA-STABILSAFE-V3-UNIFICADO.md) §7.

---

## Fase 1 — Tipado frontend (`any`)

- **Top densidad:** `ComparisonPage.tsx` (~54), `DualTimelineViewer.tsx` (~45), luego `UnifiedAI`, `RouteMapComponent`, `NewExecutiveKPIDashboardReal`, `DailyTimelineContainer`, etc.
- **§7 “hecho”:** PDFExportButton, EventsSummaryTab, SessionsSimpleView, BlackSpotsTab, SessionsAndRoutesView — **no** coinciden con el top; **`SessionsAndRoutesViewRefactored.tsx`** aún tiene `any` (~4).
- **3 PRs sugeridos:**
  1. Formación: `ComparisonPage` + `DualTimelineViewer` + `EvaluationPanel`
  2. Panel/export/reportes: `NewExecutiveKPIDashboardReal` + `useDashboardExport` + `ReportesUnificadosPage` + `mapCaptureMethods`
  3. Mapa/timeline/IA/debug: `RouteMapComponent` + `DailyTimelineContainer` + `UnifiedAI` + `DataConsistencyChecker` + `DebugDailyAnalysis`
- **Tipos:** reutilizar `frontend/src/types` (`session`, `ai`, `reports`, `pdfExport`, `common`) — cuidado con colisión de nombre `Event` entre `session` y `events`.

---

## Fase 2 — Subida / borrado / legacy

- **`SESION_UPLOAD` / `SESION_DELETE_SESSION`:** sin consumidores fuera de `api.ts`. `sessionsUpload.ts` (search/download) **no importado** por el resto del árbol.
- **Borrado:** `DELETE /api/sessions/:id` vía `services/sessions.ts` → **`UnifiedVehicles.tsx`**. **`DELETE /api/sesion`** sin uso en frontend.
- **Legacy (frontend):** **cerrado 2026-03** — retirados `AutoProcessTab`, `useAutoProcess`, `useFileProcessing` y GET legacy en `ManualUploadTab`; sin `UPLOAD_LEGACY_ENDPOINTS` en `api.ts`. Queda Zod/backend en `upload.ts` hasta apagado de rutas.
- **Zod:** huecos en `upload.ts` legacy, `upload-simple`, y validación manual en `fileSearchController` vs contrato `sessionsUpload.ts`.
- **Tareas restantes:** unificar borrado en UI donde aplique; Zod en `upload.ts` o apagado backend; Zod en search/download sesión alineado con frontend.

---

## Fase 3 — KPI / BBDD

- **Sync `daily_kpi`:** integrado en `storeKPIData` tras Advanced.
- **Huecos:** si Advanced existe con `isValid` y hay **early return**, **no** se llama sync → posible desalineación hasta recalcular; errores en upsert se tragan.
- **Backfill:** script que `findMany` `advancedVehicleKPI` + `upsertDailyKpiFromAdvanced` por lotes (`orgId`, rango fechas, `--dry-run`). Alternativa pesada: `npm run recalcular:kpis`.
- **Logs:** `ProcessingLog` (Prisma) — escritor principal `PostProcessingValidator`; `processing_log` — `RouteProcessorService` raw SQL; `ProcessingLogger` = ficheros, no tabla.
- **Auditoría:** `.\scripts\ejecutar-auditoria-bbdd.ps1`; `audit:bbdd-completa`, `audit:schema-consistency`, `audit:case-studies-org`, `maintenance:analyze-stale`.

---

## Fase 4 — Observabilidad / CI

- **`socket.io`:** confirmado ausente en backend.
- **Sentry:** no integrado; pasos mínimos si se adopta (DSN env, `@sentry/node`, handler Express, frontend `@sentry/react`).
- **`ci.yml`:** estricto en build + Prisma + PLASMA + training-env; blando en lint frontend, tests genéricos, coverage PLASMA.
- **`guardrails.yml`:** fitness tests con `continue-on-error` sin fallo explícito → **recomendación:** alinear con patrón del scan (fallar job si tests fallan).
- **`/api/observability/errors`:** `authenticate` + `requireOrg`; **sin** rate limit dedicado en `config/server.ts`; CSRF puede aplicar en POST.

**4 acciones priorizadas:** (1) endurecer fitness en CI, (2) decisión Sentry, (3) rate limit coherente en servidor real, (4) endurecer lint/tests cuando baje deuda.

---

*Los agentes pueden reanudarse por ID en Cursor Task (`resume`) si se necesita profundizar en una fase.*
