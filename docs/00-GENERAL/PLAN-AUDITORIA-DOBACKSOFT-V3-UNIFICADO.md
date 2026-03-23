# Plan unificado: auditoría y hoja de ruta DobackSoft V3

**Versión:** 1.0 (unificado)  
**Ámbito:** Contraste con informe externo Flask/SQLite, fortalezas, deuda técnica, fases de trabajo y criterios de hecho.  
**Stack mantenido:** Node/Express + PostgreSQL/PostGIS + Prisma + React (sin migración Flask/SQLite).

Este documento sustituye el uso de dos planes separados en Cursor; es la **referencia única** para el equipo.

**Subagentes (7: F0–F4 + UI §3.14 + opcional 3.15):** [2026-03-18-subagentes-fases-pendientes-v3.md](../plans/2026-03-18-subagentes-fases-pendientes-v3.md). **Ejecución paso a paso:** [Guía de ejecución](../plans/2026-03-18-ejecucion-plan-auditoria-v3.md). **Pipeline/capas:** [2026-03-18-pipeline-capas-datos-stabilsafe.md](../plans/2026-03-18-pipeline-capas-datos-stabilsafe.md). **KPI (borrador):** [fuente-verdad-kpi](../plans/2026-03-18-fuente-verdad-kpi-borrador.md). **Fase 2.1 subida:** [mapa consumidores](../plans/2026-03-18-fase2-map-consumidores-subida.md).

**Gobierno de dominio (SSOT, 2026-03-18):** [Invariantes](SSOT-INVARIANTES-DOMINIO-V3.md) · [Mapa dominios](MAPA-DOMINIOS-OWNERSHIP-V3.md) · [Matriz KPI consumidores](MATRIZ-KPI-CONSUMIDORES-V3.md) · [Estrategia Python](ESTRATEGIA-PYTHON-SUBSISTEMA-V3.md) · [Taxonomía API](TAXONOMIA-API-V3.md) · [Auditoría tenant](GUIA-AUDITORIA-TENANT-V3.md) · [Health funcional](HEALTH-FUNCIONAL-CHECKLIST-V3.md) · [Inventario PDF](INVENTARIO-PDF-FUENTES-V3.md) · [Módulos HTML reportes](REPORTES-HTML-MODULOS-TEMPLATES-V3.md).

---

## Índice

1. [Revisión del informe externo](#1-revisión-del-informe-externo-flask--sqlite)
2. [Fortalezas](#2-fortalezas-validar-y-preservar)
3. [Deuda técnica y riesgos](#3-deuda-técnica-y-riesgos)
4. [Orden de trabajo (fases + mini-sprint)](#4-orden-de-trabajo-fases--mini-sprint)
5. [Criterios de hecho](#5-criterios-de-hecho)
6. [Fuera de alcance](#6-fuera-de-alcance)
7. [Checklist de entregables](#7-checklist-de-entregables)

---

## 1. Revisión del informe externo (Flask + SQLite)

| Afirmación del informe | Veredicto | Evidencia en repo |
| ---------------------- | --------- | ----------------- |
| Arquitectura modular / motor analítico valioso | **Correcta** | Express + ~240 servicios; pipeline subida → procesamiento → PDF; parsers y eventos en TypeScript. |
| Deuda TS (`any`) y logging | **Parcialmente correcta** | `any` sigue siendo problema real (~181 archivos frontend). `console.log`: migración a `logger` muy avanzada; el dato “170 archivos” está desactualizado. |
| “Microservicios híbridos Node + Python” | **Imprecisa** | No hay API Flask en producción. Python: subprocesos puntuales (CAN, agrupación sesiones, procesador legacy). |
| PostgreSQL + Node “sobrecarga” para pocas flotas | **Cuestionable / errónea para el producto** | Multi-tenant, PostGIS, BullMQ, WebSockets, alto volumen de mediciones. |
| Migrar a Flask + SQLite “9.5/10” | **Errónea y riesgosa** | Sin PostGIS equivalente en SQLite; concurrencia limitada; reescritura masiva de `backend/src`, `prisma/schema.prisma`, jobs Redis. |

**Conclusión:** Mantener **Node + PostgreSQL/PostGIS + Prisma + React**. No planificar migración Flask/SQLite.

---

## 2. Fortalezas (validar y preservar)

| Punto | Revisión | Qué preservar |
| ----- | -------- | ------------- |
| Multi-tenant y auth | OK | `authenticate` + `requireOrg`, `req.orgId`. |
| Pipeline ingesta | OK | `UnifiedFileProcessorV2` y rutas de upload; flujo oficial único al consolidar. |
| BBDD y geo | OK | PostGIS (Geofence, GPS, stability_events, speed_limits_cache); `PostGISGeometryService`. |
| Infra prod | OK | `docker-compose.yml`: PostGIS, Redis, Valhalla, backend, frontend; healthchecks. |
| CI/CD | OK | `.github/workflows` (build, deploy, PR validation, guardrails). |
| Documentación | OK | `AGENTS.md`, `docs/`, agentes por ámbito. |

---

## 3. Deuda técnica y riesgos

### 3.1 Frontend: tipos `any`

- **Acción:** Priorizar 10–15 archivos con más `any`; tipar respuestas API (DTOs compartidos o inferidos).

### 3.2 Frontend: UI (MUI + Ant Design + Tailwind)

- **Acción:** Política a largo plazo **MUI + Tailwind**; reducir Ant Design; unificar familia de gráficos donde sea posible.

### 3.3 Backend: rutas de subida fragmentadas

- **Acción:** Documentar flujo **canónico** (`frontend/src/config/api.ts`); roadmap de deprecación tras mapear consumidores.

### 3.4 Backend: volumen de servicios y endpoints

- **Acción:** Mapa de dominios (ingesta, KPIs, alertas, informes) en un doc interno.

### 3.5 Python legacy y Docker producción (crítico)

- Scripts vía `spawn`/`exec` desde Node (CAN, `agrupar_sesiones`, procesador org). **Estado repo (2026-03):** `backend/Dockerfile.prod` **sí** incluye `python3`, pip (`cantools`, `psycopg2-binary`), copia de `legacy-python/` y scripts necesarios; healthcheck `GET /api/health`. Lo que **sigue pendiente** no es “meter Python en la imagen”, sino **evidencia operativa:** smoke en imagen (local o VPS) que valide CAN/agrupación/procesador y documentación de resultado.
- **A)** Mantener subsistema Python en imagen + rutas correctas (`legacy-python/` vs raíz); **B)** Reimplementar en TypeScript (largo plazo).
- Imprescindible **antes** de prometer CAN/agrupación masiva en VPS Docker: **checklist Fase 0 §7** (prueba imagen) cerrada con nota reproducible.

### 3.6 Modelo de datos: KPI y logs duplicados

- `VehicleKPI`, `AdvancedVehicleKPI`, `daily_kpi`; `ProcessingLog` / `processing_log`.
- **Acción:** Fuente de verdad por consumidor (dashboard/informes); consolidación o vistas; sin cambiar motor BBDD.

### 3.7 Índices y mantenimiento PostgreSQL

- **Acción:** `scripts/ejecutar-auditoria-bbdd.ps1`, `maintenance:analyze-stale`; corregir tras medir en entorno real.

### 3.8 Escalado tablas de mediciones

- Particionamiento u archivo cuando el volumen lo exija.

### 3.9 Observabilidad externa

- Sentry/APM opcional además de `/api/observability/*` y Winston.

### 3.10 Tests y CI

- Endurecer jobs críticos; evitar `continue-on-error` donde no toque.

### 3.11 Socket.IO vs `ws`

- Socket.IO no usado en arranque; evaluar eliminar dependencia muerta.

### 3.12 Estados de jobs y pipelines (async / idempotencia)

- Inventariar: ingesta (`IngestionJob` y similares), reprocess, cola informes (BullMQ), crons.
- Documentar transiciones (PENDING → FAILED, reintentos, duplicados); riesgos de carrera.
- Referencias: servicios de ingesta, `backend/src/workers/reportWorker.ts`, rutas `processing` / `reprocess` / `ingestion`.
- **Entregable:** tabla o diagrama de estados + lista de riesgos.

### 3.13 Capas de datos y trazabilidad

- Doc interno: **dato fuente → normalizado → eventos → KPI → snapshot de informe**.
- Clarificar qué se regenera y qué queda auditado al recalcular.

### 3.14 UI y verdad operativa

- Pantallas críticas (subida, procesamiento, sesión, regeneración): mostrar alineado con API (`errorDetails`, `blockedReason`, códigos).

### 3.15 Opción C: Python como worker con contrato

- Tras cerrar 3.5: si A sigue siendo frágil o el volumen lo exige, valorar **worker o microservicio interno** Python con I/O JSON versionado; Node orquesta, sin Flask como API principal del producto.

### 3.16 Validación API en upload/processing

- Checklist Zod/Joi y respuestas de error homogéneas en esos paths.

### 3.17 Reportes HTML→PDF (BullMQ) — datos reales

- [x] **`module=dashboard` + `template=executive_dashboard`:** datos reales con **KPIsSummaryService** (2026-03-18). Ver [REPORTES-HTML-MODULOS-TEMPLATES-V3.md](REPORTES-HTML-MODULOS-TEMPLATES-V3.md).
- [x] **telemetry/stability:** filtro obligatorio por `organizationId` + `reportJob.orgId` en HTML/PDF (2026-03-18).
- [x] **Mapa calor estabilidad:** `GET/GET export /api/stability/events/heatmap*` filtran siempre por `req.orgId` vía `Session.organizationId` (2026-03-18). Endpoints KPI `/api/kpis/heatmap` y `/speeding` ya filtraban por org.

---

## 4. Orden de trabajo (fases + mini-sprint)

```mermaid
flowchart LR
  phase0[Fase0_PythonDocker]
  mini[MiniSprint_Pipeline]
  phase1[Fase1_Tipado]
  phase2[Fase2_Subida]
  phase3[Fase3_KPI_BBDD]
  phase4[Fase4_Obs_CI]
  phase0 --> mini
  mini --> phase1
  phase1 --> phase2
  phase2 --> phase3
  phase3 --> phase4
```

| Orden | Fase | Contenido principal |
| ----- | ---- | -------------------- |
| 1 | **Fase 0** | Inventario Python/Docker; decisión A o B (3.5); criterio de hecho Fase 0. |
| 2 | **Mini-sprint pipeline** | 3.12 (estados/idempotencia) + inicio 3.13 (capas de datos). **Prioridad alta** tras Fase 0 por impacto operativo. En paralelo se puede avanzar 3.14 puntualmente. |
| 3 | **Fase 1** | Reducir `any` en módulos críticos (3.1). |
| 4 | **Fase 2** | Subida canónica + 3.16 validación upload/processing (3.3, 3.16). |
| 5 | **Fase 3** | KPI duplicados + auditoría BBDD (3.6, 3.7); completar 3.13 si quedó en borrador. |
| 6 | **Fase 4** | Sentry/APM, CI, Socket.IO (3.9, 3.10, 3.11). |
| — | **Opcional** | Tras Fase 0: 3.15 Python-worker si aplica. |

---

## 5. Criterios de hecho

- **Fase 0:** En Docker prod, CAN/agrupación/procesador funcionan con pruebas o están deshabilitados en UI con mensaje claro.
- **Mini-sprint pipeline:** Documento de estados de ingesta/reprocess/colas + borrador de capas de datos aprobado por responsable técnico.
- **Fase 1:** N archivos críticos (sesiones, informes) sin `any` en paths acordados.
- **Fase 2:** Flujo de subida documentado; legacy marcado deprecated; checklist validación upload/processing cerrado.
- **Fase 3:** Documento fuente de verdad KPI; auditoría BBDD sin hallazgos críticos nuevos (o plan de remediación fechado).
- **Fase 4:** Errores cliente trazables (herramienta externa si se adopta); CI verde en build + smoke mínimo; decisión Socket.IO documentada.
- **3.15 (si se abre):** Decisión escrita: permanece A/B o diseño worker/contrato.

---

## 6. Fuera de alcance

- Migración a SQLite o Flask.
- Cambio de puertos 9998 / 5174.
- Nuevos módulos fuera del menú V3 (`AGENTS.md`).

---

## 7. Checklist de entregables

Usar como seguimiento (marcar al cerrar cada ítem).

- [x] **Fase 0:** Cerrada operativamente (2026-03-19). Imagen `Dockerfile.prod` + Python en stack; **VPS en producción** como verificación efectiva. Criterios de hecho y smoke opcional local: [ESTRATEGIA-PYTHON-SUBSISTEMA-V3.md](ESTRATEGIA-PYTHON-SUBSISTEMA-V3.md) § «Criterios de hecho (Fase 0)».
- [x] **Mini-sprint:** [Pipeline v1.1](../plans/2026-03-18-pipeline-capas-datos-stabilsafe.md) — IngestionJob, BullMQ informes, reprocess, capas §4, **ProcessingLog vs processing_log**, huecos API §7, observabilidad §8, glosario §9. *Seguimiento código:* rutas `POST/DELETE /api/processing/files/:id/*` siguen **stub** (400); **UI:** `ProcessingTrackingDashboard` ya no muestra botones de reproceso/borrado por fila y enlaza a **Operaciones → Ingesta**; *pendiente backend real* si el producto lo exige.
- [ ] **Fase 1:** Hecho: `PDFExportButton`, `EventsSummaryTab`, `SessionsSimpleView`, `BlackSpotsTab`, **`SessionsAndRoutesView`**, **`SessionsAndRoutesViewRefactored`**, **`MonthlyReportGenerator`**, **`ManualUploadTab`** único en `components/upload/` (solo unified + enlaces Ingesta/Vehículos; duplicado `FileUploadManager/ManualUploadTab.tsx` **eliminado** 2026-03), **`ComparisonPage`** (payload PDF con `SessionsTimelinePayload`; props hacia `OperationalTimelinePlayer` / `SharedRouteMap` sin `any`), **`DualTimelineViewer`** (`SessionListRow`, `extractSessionsList`, `DualOTPProps`, overlay tipado). *Seguir:* resto de deuda `any` en dashboards y módulos secundarios — ver [informe paralelo](../plans/2026-03-19-informe-agentes-fases-1-4-paralelo.md); **re-`rg`** en `upload/ManualUploadTab.tsx` tras cambios.
- [ ] **Fase 2:** Flujo subida canónico + deprecación + validación homogénea upload/processing. *Avance:* mass-upload, `UPLOAD_ENDPOINTS`, 3.16 en rutas principales, UI `details`, DELETE sesión Zod. **Borrado canónico producto:** `DELETE` vía **`SESSION_ENDPOINTS.BY_ID`** en `sessionService.deleteSession` (wizard 4 archivos sigue en `/api/sesion` si se cablea). **Batch CMadrid / eventos (2026-03):** **`POST /api/admin/process-all-cmadrid`** y **`POST /api/admin/regenerate-all-events`** (`uploadOps.ts` vía `admin.ts`, Zod vía `uploadLegacySchemas`). Prefijo **`/api/upload`** sin estos handlers (scripts migrados a `/api/admin/*`). Rutas monolíticas antiguas (`GET /files`, `analyze-cmadrid`, `POST /multiple`, etc.) **eliminadas** con `upload.ts`. *Avance UI:* **`upload/ManualUploadTab.tsx`:** solo pipeline unificado + enlaces **Ingesta** / **Vehículos** (UI legacy CMadrid/files/recent-sessions y pestaña auto-CMadrid eliminadas); **`api.ts`:** sin **`UPLOAD_LEGACY_ENDPOINTS`** en frontend; **`SESION_UPLOAD`** / **`SESION_DELETE_SESSION`** ya retirados (JSDoc en `UPLOAD_ENDPOINTS`).
- [ ] **Fase 3:** [Borrador KPI](../plans/2026-03-18-fuente-verdad-kpi-borrador.md) — escritores + **ProcessingLog** documentado. *Avance 2026-03:* `daily_kpi` sync en **store + cache Advanced válido**; script **`npm run backfill:daily-kpi-from-advanced`**. *Pendiente:* ejecutar auditoría BBDD en entorno; verificar llamadas reales a `createProcessingLog`.
- [ ] **Fase 4:** **Sentry/APM** no adoptado (decisión diferida; sin bloque). CI + **guardrails fitness** sin `continue-on-error` en tests. **Socket.IO** [eliminado](ADR-2026-03-socket-io-backend.md). *Pendiente:* rate limit global en `server.ts` para `/api`; Sentry si se prioriza.
- [ ] **UI:** Subidas con `details`; **UnifiedVehicles** muestra `message`/`error` de API en update/delete sesión. *Pendiente:* ampliar a más pantallas (ingesta, reprocess, etc.).
- [x] **Opcional 3.15:** Sin abrir — **permanece opción A** (Python en imagen); revisitar worker JSON solo si prod exige.

#### Mapa compartido — ramas de trabajo (DobackSoft)

Coordinación entre **auditoría upload legacy / comparador** y **deuda `any` (dashboards / centro de mando)**. Revisar antes de asignar tareas a agentes o abrir PRs.

| Rama | Ámbito | Archivos / rutas típicas | Contrato HTTP / runtime |
| ---- | ------ | ------------------------ | ------------------------ |
| **A — Upload batch + comparador** | Backend **`/api/admin/*`** = **`uploadOps.ts`** (2 POST, vía `admin.ts`); comparación sesiones en UI | `uploadOps.ts`, `admin.ts`, `uploadLegacySchemas.ts`; **`upload/ManualUploadTab.tsx`**; `ComparisonPage.tsx`, `DualTimelineViewer.tsx` | Subida producto: **`/api/upload-unified/unified`**; batch/scripts: **`/api/admin/process-all-cmadrid`** / **`/api/admin/regenerate-all-events`** |
| **B — Fase 1 deuda `any` (dashboards / centro de mando)** | Tipado sin cambiar flujo salvo alineación con API | `useDashboardExport.ts`, `KPIsTab.tsx`, `useDashboardParks.ts`, `EventClusterMap.tsx`, `TrendsTab.tsx`, `ZoneList.tsx`, `BackButton.tsx`, `EventFilterToolbar.tsx`, … resto con búsqueda en `frontend/src` (patrones `: any` y `as any`) | **Casi no:** solo tipos; excepción si se corrige lectura de campos API (p. ej. `type` vs `event_type` en eventos de geocerca) |

**`ManualUploadTab`:** único archivo **`components/upload/ManualUploadTab.tsx`** (2026-03). **`FileUploadManager/index.tsx`** re-exporta **`FileUploadManager.tsx`**, que usa ese tab. **Rama A** centra en backend legacy + comparador; **Rama B** remata **`any`** en dashboards. **re-`rg`** en `upload/ManualUploadTab.tsx` si se toca subida.

**`ExecutiveDashboard`:** la afirmación de **0 × `any`** aplica **solo en el momento del último grep**; re-ejecutar búsqueda tras merges de otros.

##### Cola B — búsqueda de `any` (Markdown y comando)

En **chats y tablas Markdown**, para no romper celdas con el carácter `|`, referenciar: *patrones `: any` y `as any` en `frontend/src`* y pegar el comando en un **bloque aparte**. Desde la **raíz del repo**:

~~~text
rg ": any|as any" frontend/src
~~~

Tras merges ajenos, **re-ejecutar** la búsqueda (o filtrar por `frontend/src/components/Dashboard/ExecutiveDashboard`) antes de repetir «0 × `any`» en esa carpeta.

**Regla de coordinación:** antes de abrir PR, publicar **lista de archivos**; si un archivo aparece en A y B, **un solo responsable** o orden explícito entre ramas.

**Inicio del sistema:** no arrancar backend/frontend desde el agente; el usuario usa **`.\iniciar.ps1`** (puertos fijos 9998 / 5174).

---

*Documento generado por unificación de planes de auditoría DobackSoft V3. Actualizar este archivo al cerrar fases relevantes.*
