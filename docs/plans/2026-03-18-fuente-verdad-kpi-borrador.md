# Fuente de verdad KPI — borrador (Fase 3)

**Objetivo:** Evitar dudas entre `VehicleKPI`, `AdvancedVehicleKPI` y `daily_kpi` al interpretar dashboards e informes.

| Tabla / vista | Uso principal (revisar en código) | Notas |
| ------------- | --------------------------------- | ----- |
| **AdvancedVehicleKPI** | Panel ejecutivo, KPIs “ricos” por vehículo/día | Muchos campos; alineado con analítica avanzada |
| **VehicleKPI** | Vistas legacy / compatibilidad | Solapa con Advanced en métricas |
| **daily_kpi** | Agregación diaria simplificada (clave0–5, tiempos en parque) | Otro cálculo paralelo |
| **ParkKPI** | Agregación por parque + fecha | — |

**Matriz consumidores (viva):** [MATRIZ-KPI-CONSUMIDORES-V3.md](../00-GENERAL/MATRIZ-KPI-CONSUMIDORES-V3.md).

**Próximo paso:** Completar filas marcadas “Revisar” en esa matriz; grep `advancedVehicleKPI`, `vehicleKPI`, `daily_kpi` en `backend/src`. Consolidar una fila canónica por métrica cuando el producto lo permita.

---

## Inventario rápido backend (`backend/src`, marzo 2026)

| Destino | Archivos TS con referencias (indicativo) | Eje principal |
|--------|------------------------------------------|---------------|
| **AdvancedVehicleKPI** | ~12 (servicios Advanced*, KPIsPrecomputed, Ingestion, controllers, repos) | Escritura/lectura KPI “rico” |
| **VehicleKPI** | ~18 (calculateVehicleKPI, ParkKPIService, dashboard, upload, validators) | Legacy + muchos cálculos/parques |
| **daily_kpi** | trends, `DailyKpiSyncService`, limpieza | **Tendencias** + sync desde Advanced al guardar KPI |
| **ParkKPI** | ~8 (ParkKPIService, rutas parque, auditoría) | Agregado por parque |

*Los scripts en `backend/src/scripts/` cuentan para limpieza/migración, no para UI.*

---

## Orden sugerido de trabajo (sin romper producción)

1. **Documentar escritores:** por cada job/cron/upload (`calculateVehicleKPI`, `AdvancedKPICalculationService`, regeneración ingesta, etc.) anotar qué tablas toca y en qué orden.
2. **Congelar consumidores UI:** Panel/dashboard → confirmar si leen **Advanced** o **VehicleKPI** vía `dashboard.ts` / servicios; no mezclar fuentes en la misma tarjeta sin criterio.
3. **daily_kpi:** mantener como agregado ligero para **trends** hasta decidir vista materializada o lectura directa desde Advanced.
4. **Consolidación (fase tardía):** vista SQL o job único que alimente una tabla canónica; deprecar la redundante solo tras paridad de tests y una org piloto.

---

## Tabla de escritores (código TypeScript backend)

*Actualizado por barrido en repo (marzo 2026). No incluye posibles ETL/SQL externos.*

### AdvancedVehicleKPI (create / update)

| Servicio / archivo | Rol |
| ------------------ | --- |
| **`AdvancedKPICalculationService`** (`services/AdvancedKPICalculationService.ts`) | Único escritor Prisma `create`/`update` de filas **AdvancedVehicleKPI**. |

**Quién invoca el cálculo y persistencia (inductores):**

- `IngestionService` (varios puntos del pipeline de ingesta).
- `AutoSessionProcessor`, `OptimalDataProcessor`.
- `postProcessSessions.ts` (script).
- `AdvancedKPIService.calculateAdvancedVehicleKPI` → delega en `AdvancedKPICalculationService`.
- Tests y scripts puntuales (`KPIsRepository`, etc.).

### VehicleKPI (create / update)

| Servicio / archivo | Rol |
| ------------------ | --- |
| **`calculateVehicleKPI`** (`services/calculateVehicleKPI.ts` → `KPIService.saveVehicleKPI`) | `vehicleKPI.create` / `update` por vehículo + día. |
| **`AdvancedKPIService`** (`services/AdvancedKPIService.ts`, ~714–720) | También escribe **VehicleKPI** (paralelo al flujo avanzado). |

**Inductores:**

- `SessionsUploadController` tras subida sesión (4 archivos): llama `calculateVehicleKPI`.
- `IndependentDataProcessor`.
- Script `calculateAllKPI.ts`.
- Flujos que pasan por `AdvancedKPIService` según ruta de código.

### ParkKPI (create / update)

| Servicio / archivo | Rol |
| ------------------ | --- |
| **`ParkKPIService`** (`services/ParkKPIService.ts`) | `parkKPI.create` / `update`. |
| API: **`ParkKPIController`** + rutas `parkKPI` | Disparo bajo demanda / admin. |

### daily_kpi

| Escritor | Rol |
| -------- | --- |
| **`DailyKpiSyncService`** (`services/DailyKpiSyncService.ts`) | `upsert` desde payload alineado con **Advanced** (tiempos parque/taller/fuera+zona sensible, distancia, eventos por severidad, clave2/5). |
| **Inductor** | Tras cada `create`/`update` en **`storeKPIData`**, y cuando **`calculateAndStoreDailyKPIs`** reutiliza un Advanced **válido** (early return), para alinear `daily_kpi` sin recalcular. |

**Lectura / borrado:** `routes/trends.ts` (`findMany`); limpieza en `VehicleDataDeletionService` y scripts (sin cambio).

**Notas:** `clave0`–`clave1`–`clave3`–`clave4` quedan en **0** (no vienen del modelo Advanced). **Histórico:** filas antiguas sin recalcular avanzado siguen vacías hasta **backfill** (recalcular KPI avanzado por org/fecha o script dedicado).

### Borrados (mantenimiento)

- `VehicleDataDeletionService`, `clean-all-org-data`, `clean-all-sessions-global`, `borrar-vehiculo-*`, `restore-vehicles-parks-*`: eliminan filas KPI al purgar org/vehículo/sesiones.

### ProcessingLog (Prisma) vs `processing_log` (SQL)

| Tabla | Uso | Escritura principal |
| ----- | --- | ------------------- |
| **ProcessingLog** | Estadísticas/API `processing-stats`, dashboard procesamiento | `PostProcessingValidator.createProcessingLog` (verificar invocación en runtime). |
| **processing_log** | Trazas geoprocesado rutas | `RouteProcessorService` (`$queryRaw` INSERT/UPDATE). |
| **ProcessingLogger** (fichero) | Logs archivo en upload/postProcess | No es ninguna de las tablas anteriores. |

**Referencias:** auditorías en `docs/04-auditorias/`, schema [prisma/schema.prisma](../../prisma/schema.prisma). Backfill `daily_kpi`: `npm run backfill:daily-kpi-from-advanced` en `backend` (ver script).
