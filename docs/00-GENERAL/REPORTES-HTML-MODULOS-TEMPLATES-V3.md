# Reportes HTML → PDF (ReportsController): módulos y plantillas

**Versión:** 1.0  
**Código:** [ReportsController.ts](../../backend/src/controllers/ReportsController.ts) — `generateReportHTML`, usado por **`generatePDF`** (Puppeteer) y por el worker [reportWorker.ts](../../backend/src/workers/reportWorker.ts).

**Parámetros típicos del job:** `reportJob.input.module`, `template`, `params`, `options` (desde `Report.params` en BD).

---

## Resumen por `module`

| module | template (relevante) | Fuente de datos en código | Coherencia panel / KPIs |
| ------ | -------------------- | ------------------------- | ------------------------ |
| **dashboard** | **`executive_dashboard`** | **`getDashboardDataForReport`** → **`kpisSummaryService.getSummary`** sobre sesiones del rango (misma línea que **`GET /api/kpis/summary`**). Org desde `reportJob.orgId` (BullMQ) o `req.orgId` (HTML directo). | Alineado con panel para el rango elegido. |
| **telemetry** | `telemetry-executive` u otras | **`Session`** con **`organizationId` obligatorio** (`reportJob.orgId` o `params.organizationId`). Filtros opcionales: `from`, `to`, `vehicleId`, `sessionId` (siempre dentro de la org). | Distinta de `/api/kpis/summary`. |
| **stability** | (única rama) | Igual: **`organizationId` obligatorio** en `where` de sesiones. | Agregados sobre mediciones de estabilidad. |
| **panel** | (template ignorado en lógica) | **`Session` + `Vehicle`**; org desde **`reportOrgId`** si falta en `params`. | Aproximación por sesiones; **no** KPIsSummaryService. |
| **comparative** | — | **`compareOrgIds`**: sesiones y vehículos por cada org listada. | Uso multi-org explícito (típico ADMIN). |
| **otro** | — | HTML: “Módulo no soportado”. | — |

---

## Detalle: `dashboard` + `executive_dashboard`

- Rango: `filters.from`/`to` (Madrid-aware vía `parseDateRangeForFilter`) o `timePreset` day | week | month.
- **Implementado (2026-03-18):** datos reales vía `kpisRepository.fetchSessions` + `kpisSummaryService.getSummary` en [ReportsController.ts](../../backend/src/controllers/ReportsController.ts).

---

## Detalle: `telemetry` / `stability`

- **Multi-tenant (2026-03-18):** sin `organizationId` (desde job o params) el informe muestra mensaje de error; las consultas incluyen siempre `Session.organizationId`.
- Límite `take: 100` (telemetry) / `50` (stability).

---

## Detalle: `panel`

- Requiere **`params.organizationId`** alineado con la org del reporte (el worker usa `report.organizationId` en `reportJob` — verificar que al crear el `Report` se inyecte en `params`).

---

## Opciones HTML (`options`)

- **`includeAI`:** bloque de texto **genérico** (no llama a OpenAI en el fragmento revisado).

---

## Plantillas listadas en API (referencia)

Los templates disponibles para UI suelen listarse vía endpoint que filtra por `module` (p. ej. `templates.filter(t => t.module === module)` en el mismo controlador). Tras cambios en código, validar que la lista expuesta coincida con ramas implementadas arriba.

---

**Relacionado:** [INVENTARIO-PDF-FUENTES-V3.md](INVENTARIO-PDF-FUENTES-V3.md) §C.

*Actualizar este documento si se añade un `case` en `generateReportHTML` o se sustituye `getDashboardDataForReport` por datos reales.*
