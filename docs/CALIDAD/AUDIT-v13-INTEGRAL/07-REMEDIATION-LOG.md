# AUDIT-v13-INTEGRAL — Remediation Log

**Sprint 1 ejecutado:** 2026-04-16
**Executor:** Claude Code (Opus 4.6)

---

## Fixes Aplicados

### FIX-1: docs/RUNBOOK.md — Runbook operativo para producción
**Finding:** T12-01 (CRITICAL — sin runbook para producción activa)
**Archivo creado:** `docs/RUNBOOK.md` (8 secciones: arranque, deploy, BD, pipeline, logs, KPI regen, Valhalla, OOM)
**Estado:** CLOSED

### FIX-2: CLAUDE.md — Eliminar UI libs inexistentes
**Finding:** T9-01 (MEDIUM — CLAUDE.md documenta AntD + shadcn que no están en package.json)
**Cambio:** `- **UI libs:** MUI 5, Ant Design 5, Leaflet/react-leaflet, Chart.js, Recharts, D3 v7` → `- **UI libs:** MUI 5, Leaflet/react-leaflet, Chart.js, Recharts`
**Estado:** CLOSED

### FIX-3: docs/GOTCHAS.md — Documentar gotchas operativos
**Finding:** T12-02 (MEDIUM — gotcha vehículo 11.11 solo en engram)
**Archivo creado:** `docs/GOTCHAS.md` (7 gotchas: vehículo 11.11, env.ts, scripts, ts-node, Redis lock, uid mismatch, detectores duales, training isolation)
**Estado:** CLOSED

### FIX-4: Heights responsive — h-[600px] → h-[60vh] / lg:min-h-[600px] → lg:min-h-[50vh]
**Finding:** T11-02 (HIGH — 8 archivos con alturas hardcoded para 1920, breakage en 1366x768)
**Archivos modificados (8):**
- `FleetMindChat.tsx` — h-[600px] → h-[60vh]
- `VelocityMapWithDGTFilters.tsx` — h-[600px] → h-[60vh]
- `ExecutiveKPIDashboard.tsx` — h-[600px] → h-[60vh]
- `HeatmapView.tsx` — h-[600px] → h-[60vh]
- `StabilityMapWithFilters.tsx` — h-[600px] → h-[60vh]
- `SpeedAnalysisTab.tsx` — lg:min-h-[600px] → lg:min-h-[50vh] (3 ocurrencias)
- `BlackSpotsTab.tsx` — lg:min-h-[600px] → lg:min-h-[50vh] (3 ocurrencias)
- `SessionsSimpleView.tsx` — lg:min-h-[600px] → lg:min-h-[50vh] (3 ocurrencias)
**Verificación:** `rg 'h-\[600px\]' frontend/src/` → 0 results
**Estado:** CLOSED

### FIX-5: Training isolation — filtro `type: { not: 'TRAINING' }` en servicios client-facing
**Finding:** T10-01 (HIGH — servicios Session.findMany sin filtro training)
**Archivos modificados (6 servicios, 8 queries):**
- `ExecutiveDashboardService.ts` — 3 queries (today, yesterday, lastWeek)
- `CSVExportService.ts` — 1 query (export completo)
- `PDFExportDataService.ts` — 1 query (datos para PDF)
- `PDFExportService.ts` — 2 queries (generación PDF)
- `reportService.ts` — 1 query (reportes estabilidad)
- `KPIsCalculatorService.ts` — 1 query (cálculo KPIs defensivo)
**Cobertura post-fix:** 11/43 servicios con filtro TRAINING explícito. Los client-facing (dashboard, PDFs, exports, reportes, KPIs) están cubiertos. Los restantes son internos/debug/ingesta/training-propio.
**Estado:** CLOSED (canales client-facing). Servicios internos quedan como Sprint 2.

---

## Resumen Sprint 1

| Finding | Severity | Status | Fix |
|---------|----------|:------:|-----|
| T12-01 | CRITICAL | **CLOSED** | docs/RUNBOOK.md creado |
| T10-01 | HIGH | **CLOSED** (client-facing) | 6 servicios, 8 queries con filtro |
| T11-02 | HIGH | **CLOSED** | 8 archivos responsive |
| T9-01 | MEDIUM | **CLOSED** | CLAUDE.md corregido |
| T12-02 | MEDIUM | **CLOSED** | docs/GOTCHAS.md creado |

**Exit criteria check:**
- CRITICAL open: **0** (target: 0) ✅
- HIGH open: **3** (T1-01 bus factor ACCEPTED, H-SEC-6 heredado, H-OPS-2 heredado) → target ≤3 ✅
- Sprint 1 items cerrados: **5/5** ✅

**EXIT CRITERIA MET.**

---

## Archivos tocados en Sprint 1 (14 total)

**Nuevos (3):**
- docs/RUNBOOK.md
- docs/GOTCHAS.md
- docs/CALIDAD/AUDIT-v13-INTEGRAL/ (5 entregables audit)

**Modificados (11):**
- CLAUDE.md (UI libs corregido)
- frontend/src/components/fleetmind/FleetMindChat.tsx
- frontend/src/components/telemetry/VelocityMapWithDGTFilters.tsx
- frontend/src/components/kpi/ExecutiveKPIDashboard.tsx
- frontend/src/components/kpi/HeatmapView.tsx
- frontend/src/components/stability/StabilityMapWithFilters.tsx
- frontend/src/components/speed/SpeedAnalysisTab.tsx
- frontend/src/components/stability/BlackSpotsTab.tsx
- frontend/src/components/sessions/SessionsSimpleView.tsx
- backend/src/services/ExecutiveDashboardService.ts
- backend/src/services/CSVExportService.ts
- backend/src/services/PDFExportDataService.ts
- backend/src/services/PDFExportService.ts
- backend/src/services/reportService.ts
- backend/src/services/KPIsCalculatorService.ts
