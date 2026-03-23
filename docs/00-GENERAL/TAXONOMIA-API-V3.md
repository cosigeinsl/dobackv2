# Taxonomía de API — StabilSafe V3

**Versión:** 1.0  
**Objetivo:** Clasificar superficie API (~600+ endpoints) por **dominio** y **estado** (oficial / deprecated / legacy / interno) para reducir deuda operacional sin borrar rutas de golpe.  
**Relacionado:** [Mapa de dominios](MAPA-DOMINIOS-OWNERSHIP-V3.md), `backend/src/routes/index.ts`.

---

## Leyenda de etiquetas

| Etiqueta | Significado |
| -------- | ----------- |
| **oficial** | Usar en nuevas integraciones y en frontend nuevo. |
| **deprecated** | Sigue activo; plan de sustitución documentado; no ampliar. |
| **legacy** | Compatibilidad histórica; evitar en código nuevo. |
| **interno** | Diagnósticos, debug, admin puntual; no exponer a clientes externos. |

---

## Dominio: Auth

| Prefijo / archivo | Etiqueta | Notas |
| ----------------- | -------- | ----- |
| `/api/auth/*` (login, register, refresh) | oficial | Públicos donde aplique. |
| OAuth Google | oficial | Según configuración. |

---

## Dominio: Ingesta / subida (crítico — dispersión)

| Prefijo / módulo | Etiqueta | Notas |
| ---------------- | -------- | ----- |
| **`/api/upload-unified`** | **oficial (objetivo)** | Flujo unificado; preferir para nuevas subidas tras validar consumidores. |
| **`/api/admin/*` (subset)** | **interno / batch** | `POST /process-all-cmadrid`, `POST /regenerate-all-events` (`uploadOps.ts`); JWT + ADMIN/MANAGER. |
| `/api/upload` | **retirado (2026-03)** | Router monolítico `upload.ts` eliminado; **no** hay montaje `/api/upload` en `index.ts`. |
| `/api/uploads` | legacy | Lista/gestión de uploads; no duplicar lógica de procesado. |
| `/api/sessionsUpload` | legacy | Subida por sesiones; consolidar hacia unified cuando sea posible. |
| `/api/ingestion/*` | oficial | Jobs, regeneración, backup DB, estado ingesta. |
| `/api/automaticUpload` | deprecated | Automático FTP/carpeta; mantener hasta migración. |
| `/api/massUpload`, `independentUpload`, `upload-simple` | legacy | Revisar consumidores antes de tocar. |
| `smartProcessing`, `bulkDataProcessor` | interno / legacy | Procesamiento masivo; ADMIN o técnico. |

**Regla:** Nuevas features de subida deben apuntar a **un solo handler canónico** acordado (recomendación: `upload-unified` + documentación en `frontend/src/config/api.ts`).

---

## Dominio: Sesiones y datos

| Prefijo | Etiqueta |
| ------- | -------- |
| `/api/sessions/*` | oficial |
| `/api/vehicles/*` | oficial |
| `/api/parks`, `/api/zones` | oficial |

---

## Dominio: Telemetría y estabilidad

| Prefijo | Etiqueta | Notas |
| ------- | -------- | ----- |
| `/api/telemetry`, `/api/telemetry-v2` | oficial + legacy | v2 preferible donde exista paridad. |
| `/api/stability/*` | oficial | |
| `/api/stability-events` | oficial | |
| `trajectory3d`, `speedAnalysis` | oficial | |

---

## Dominio: KPIs y panel

| Prefijo | Etiqueta | Notas |
| ------- | -------- | ----- |
| `/api/kpis/*` | oficial | Summary, states, heatmap, etc. |
| `/api/kpis-calculation/*` | deprecated / interno | Cálculo bajo demanda; no mezclar con summary sin criterio. |
| `/api/kpis-temp` | interno | Temporal. |
| `/api/trends` | oficial | **Ojo:** usa `daily_kpi` (ver matriz KPI). |
| `/api/park-kpi/*` | oficial | |
| `/api/panel/*` | oficial | |
| `/api/executive-dashboard/*` | oficial | Coherencia con kpis/summary. |

---

## Dominio: Geocercas y mapas

| Prefijo | Etiqueta |
| ------- | -------- |
| `/api/geofences/*` | oficial |
| `/api/geofence-*` | oficial |
| `/api/geocoding` | oficial |
| `/api/map/*`, `radar` | oficial |

---

## Dominio: Eventos y operaciones

| Prefijo | Etiqueta |
| ------- | -------- |
| `/api/events`, `/api/operations` | oficial |
| `/api/alerts`, `/api/alert-rules`, `/api/alertEscalation` | oficial |
| `/api/maintenance`, `/api/mantenimientos` | oficial |
| `/api/reprocess/*` | oficial | Regeneración; lock por org. |

---

## Dominio: Reportes y exportación

| Prefijo | Etiqueta | Notas |
| ------- | -------- | ----- |
| `/api/reports/*` | oficial | |
| `/api/scheduled-reports` | oficial | BullMQ. |
| `/api/pdf-export` | oficial | |
| `/api/simple-reports`, `reportsLab`, `professionalReports` | legacy / oficial mix | Inventariar por tipo de informe. |
| `/api/word-export`, `/api/csv-export` | oficial | |

---

## Dominio: IA y conocimiento

| Prefijo | Etiqueta |
| ------- | -------- |
| `/api/ai/*` | oficial |
| `/api/knowledge/*` | oficial (ADMIN) |

---

## Dominio: Formación y training

| Prefijo | Etiqueta |
| ------- | -------- |
| `/api/training/*` | oficial |
| `/api/case-studies`, conductores, evaluations | oficial |

---

## Dominio: Admin, sistema, observabilidad

| Prefijo | Etiqueta |
| ------- | -------- |
| `/api/users`, `/api/organizations` | oficial |
| `/api/admin/*` | oficial (ADMIN) |
| `/api/observability/*` | interno (ADMIN) |
| `/api/diagnostics`, `/api/debug/*` | interno |
| `/api/system*`, `maintenanceMode` | interno / oficial mix |

---

## Dominio: Procesamiento y organización

| Prefijo | Etiqueta | Notas |
| ------- | -------- | ----- |
| `/api/processing/*` | oficial | |
| `/api/organizationProcessor` | legacy | Python org processor. |
| `/api/sessionMatcher` | legacy | Python agrupar sesiones. |
| `/api/generate-events` | oficial | |

---

## Cómo mantener este documento

1. Al añadir ruta nueva: una línea en el dominio correspondiente con etiqueta **oficial**.
2. Al deprecar: cambiar etiqueta a **deprecated** y enlace al PR o issue de sustitución.
3. Cada trimestre: revisar dominio **Ingesta** hasta quedar con una sola ruta **oficial** de subida en código y en `api.ts`.

---

*Este inventario es deliberadamente por prefijos; el detalle exacto de cada `router.get` sigue en el código fuente.*
