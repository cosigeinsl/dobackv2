# Matriz consumidor → fuente KPI — DobackSoft V3

**Versión:** 1.0  
**Objetivo:** Evitar que dashboard, informes y PDF muestren cifras distintas por leer tablas o rutas distintas sin saberlo.  
**Relacionado:** [fuente-verdad-kpi borrador](../plans/2026-03-18-fuente-verdad-kpi-borrador.md), [SSOT invariantes](SSOT-INVARIANTES-DOMINIO-V3.md).

---

## Tablas KPI en Prisma (recordatorio)

| Tabla | Rol |
| ----- | --- |
| **AdvancedVehicleKPI** | Agregado rico por vehículo + día; usado por cálculos batch y precomputados. |
| **VehicleKPI** | Legado / compatibilidad; solapa con Advanced en varias métricas. |
| **daily_kpi** | Agregación diaria simplificada (clave0–5, tiempos parque). |
| **ParkKPI** | Agregación por parque + fecha. |

---

## Matriz por consumidor (HTTP / pantalla)

| Consumidor (UI o API) | Endpoint / entrada principal | Fuente de datos efectiva (2026-03) | Cache | Riesgo divergencia |
| ----------------------- | ---------------------------- | ------------------------------------ | ----- | ------------------ |
| Panel / tarjetas KPI resumen | `GET /api/kpis/summary` | **Sesiones** del rango → `KPIsSummaryService` orquesta timeline, actividad, estabilidad, calidad. Si `KPI_USE_PRECOMPUTED=true`, mezcla **`KPIsPrecomputedService`** → lee **`AdvancedVehicleKPI`**. | Redis `kpiCacheService` (TTL ~5 min) | Alto si precomputado desactualizado vs sesiones en vivo. |
| Estados clave 0–5 | `GET /api/kpis/states` | Misma base que summary: sesiones + `kpiTimelineService`. | No en ruta (recalcula) | Medio vs summary si no comparten misma ventana. |
| Actividad / estabilidad parcial | `GET /api/kpis/activity`, `/stability` | Servicios KPI sobre sesiones/medidas. | Variable | Bajo si mismos filtros. |
| Heatmap / excesos velocidad | `GET /api/kpis/heatmap`, `/speeding` | **Stubs:** [kpiController.ts](../../backend/src/controllers/kpiController.ts) devuelve `data: []` (no consulta BD en esas rutas). | — | Riesgo: pantallas vacías; no hay divergencia numérica hasta implementar. |
| Informe diario operativo (UI) | `/api/kpis/summary` | Igual que panel. | Cache | Igual que fila 1. |
| Dashboard ejecutivo (KPI “rico”) | `GET /api/kpis/dashboard` | **`stability_events` + `Session` + `operationalStateSegment`** en [executiveDashboardController.ts](../../backend/src/controllers/executiveDashboardController.ts) (no lee `AdvancedVehicleKPI`). | — | **Alto** vs `/api/kpis/summary`: otro pipeline (segmentos + eventos vs timeline/KPIsSummaryService/precomputed). |
| Salud flota ejecutiva (widgets) | `GET /api/executive-dashboard/fleet-health`, `/roi` | **`Session`** (conteos por día) en [ExecutiveDashboardService.ts](../../backend/src/services/ExecutiveDashboardService.ts). | — | **Medio/alto** vs panel: distintas agregaciones temporales y heurísticas (p. ej. fallback `totalVehicles = 15` si falla count). |
| Tendencias temporales | `GET /api/trends` | **`daily_kpi`** (series por día). | — | **Alto** vs panel: panel usa summary desde sesiones/precomputed; trends usa **otra tabla**. |
| KPI por parque | `GET /api/park-kpi/*` | **`ParkKPI`** + servicio parque. | — | Coherencia con Advanced por vehículo no garantizada sin cruce manual. |
| Cálculo bajo demanda | `GET /api/kpis-calculation/calculate` | Scripts/servicio cálculo (puede escribir tablas KPI). | — | Puede desalinear con summary hasta próximo recálculo. |
| Data consistency checker (admin) | `/api/kpis/summary` | Mismo que panel. | — | Herramienta de comparación, no fuente. |
| PDF export (genérico) | Ver [INVENTARIO-PDF-FUENTES-V3.md](INVENTARIO-PDF-FUENTES-V3.md) | Dashboard/KPIs PDF → **`calcularKPIsCompletos`**; velocidad → **`speed_violations`**; eventos → **`stability_events`**. | — | **Alto** vs panel en PDFs de KPI; bajo en PDF de eventos/velocidad (otro propósito). |
| Reportes programados BullMQ | Worker informes | Snapshot al generar + `Report` / archivos. | Cola | Debe documentarse qué tabla usa cada `reportType`. |
| Scripts regeneración (`runRegeneration`) | Interno | Recalcula **AdvancedVehicleKPI**, violaciones, etc. | — | Tras regenerar, alinear cache KPI (`force=true` en summary). |

---

## Reglas de gobierno (objetivo)

| ID | Regla |
| -- | ----- |
| G-1 | Para **un mismo vehículo + día + métrica**, definir **una fila canónica** en esta matriz tras auditoría de código. |
| G-2 | Si dos pantallas muestran “km del día”, deben documentar aquí si ambas usan `/api/kpis/summary` o una usa `daily_kpi`. |
| G-3 | Tras **regeneración masiva**, invalidar caché KPI org y documentar orden de scripts (ver pipeline). |
| G-4 | Nuevo endpoint KPI: añadir fila a esta tabla en el mismo PR. |

---

## Acciones recomendadas (Fase 3)

1. ~~Grep rutas KPI~~ Filas principales cerradas en código (2026-03-18); mantener al día con nuevos endpoints.
2. **Prioridad:** alinear o documentar en UI que **dashboard ejecutivo** (`/api/kpis/dashboard`) y **panel** (`/api/kpis/summary`) usan **fuentes distintas**.
3. Decidir si **tendencias** (`/api/trends` → `daily_kpi`) se muestran como “vista diaria agregada” explícitamente distinta del panel.
4. Inventariar cada método en `PDFExportController` / reportes que no pasen por `calcularKPIsCompletos`.
5. Implementar heatmap/speeding en `kpiController` o redirigir a endpoints que ya tengan datos reales.

---

*Actualizar esta matriz en cada cambio relevante de KPIs o nuevas pantallas ejecutivas.*
