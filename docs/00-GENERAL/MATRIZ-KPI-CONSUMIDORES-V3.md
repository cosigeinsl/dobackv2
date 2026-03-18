# Matriz consumidor → fuente KPI — StabilSafe V3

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
| Heatmap / excesos velocidad | `GET /api/kpis/heatmap`, `/speeding` | Repositorio KPIs / mediciones. | — | Revisar si usa eventos vs GPS. |
| Informe diario operativo (UI) | `/api/kpis/summary` | Igual que panel. | Cache | Igual que fila 1. |
| Executive / KPI dashboard (algunas vistas) | `GET /api/kpis/dashboard` (si expuesto) o `/api/executive-dashboard/*` | **Revisar** `executiveDashboard` routes + `KPIsRepository.advancedVehicleKPI` | — | **Alto** vs `/summary` si uno usa solo Advanced y otro calcula en vivo. |
| Tendencias temporales | `GET /api/trends` | **`daily_kpi`** (series por día). | — | **Alto** vs panel: panel usa summary desde sesiones/precomputed; trends usa **otra tabla**. |
| KPI por parque | `GET /api/park-kpi/*` | **`ParkKPI`** + servicio parque. | — | Coherencia con Advanced por vehículo no garantizada sin cruce manual. |
| Cálculo bajo demanda | `GET /api/kpis-calculation/calculate` | Scripts/servicio cálculo (puede escribir tablas KPI). | — | Puede desalinear con summary hasta próximo recálculo. |
| Data consistency checker (admin) | `/api/kpis/summary` | Mismo que panel. | — | Herramienta de comparación, no fuente. |
| PDF export (genérico) | `/api/pdf-export/*`, reportes | Depende del tipo de informe: puede leer sesiones, KPI snapshot o plantillas. | — | **Auditar por plantilla** (cada PDF puede tener fuente distinta). |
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

1. Grep en `backend/src/routes` y `frontend/src` por `daily_kpi`, `advancedVehicleKPI`, `vehicleKPI`, `parkKPI` y completar huecos marcados **Revisar**.
2. Decidir si **tendencias** (`/api/trends`) deben alinearse con **summary** (misma fuente) o mantenerse como vista explícitamente distinta (documentar en UI).
3. Inventariar cada **tipo de PDF** en `pdfExport` / `professionalReports` y anotar tabla origen.

---

*Actualizar esta matriz en cada cambio relevante de KPIs o nuevas pantallas ejecutivas.*
