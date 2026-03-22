# Plan unificado: auditoría y hoja de ruta DobackSoft V3

**Versión:** 1.0 (unificado)  
**Ámbito:** Contraste con informe externo Flask/SQLite, fortalezas, deuda técnica, fases de trabajo y criterios de hecho.  
**Stack mantenido:** Node/Express + PostgreSQL/PostGIS + Prisma + React (sin migración Flask/SQLite).

Este documento sustituye el uso de dos planes separados en Cursor; es la **referencia única** para el equipo.

**Ejecución paso a paso:** [Guía de ejecución](../plans/2026-03-18-ejecucion-plan-auditoria-v3.md). **Pipeline/capas:** [2026-03-18-pipeline-capas-datos-dobacksoft.md](../plans/2026-03-18-pipeline-capas-datos-dobacksoft.md). **KPI (borrador):** [fuente-verdad-kpi](../plans/2026-03-18-fuente-verdad-kpi-borrador.md). **Fase 2.1 subida:** [mapa consumidores](../plans/2026-03-18-fase2-map-consumidores-subida.md).

**Gobierno de dominio (SSOT, 2026-03-18):** [Invariantes](SSOT-INVARIANTES-DOMINIO-V3.md) · [Mapa dominios](MAPA-DOMINIOS-OWNERSHIP-V3.md) · [Matriz KPI consumidores](MATRIZ-KPI-CONSUMIDORES-V3.md) · [Estrategia Python](ESTRATEGIA-PYTHON-SUBSISTEMA-V3.md) · [Taxonomía API](TAXONOMIA-API-V3.md) · [Auditoría tenant](GUIA-AUDITORIA-TENANT-V3.md) · [Health funcional](HEALTH-FUNCIONAL-CHECKLIST-V3.md) · [Inventario PDF](INVENTARIO-PDF-FUENTES-V3.md).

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

- Scripts vía `spawn`/`exec`; `backend/Dockerfile.prod` puede no incluir Python ni scripts.
- **A)** Python + scripts en imagen y rutas correctas (`legacy-python/` vs raíz); **B)** Reimplementar en TypeScript.
- Imprescindible **antes** de prometer CAN/agrupación masiva en VPS Docker.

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

- [x] **Fase 0 (parcial):** Rutas Python + Docker con `psycopg2-binary` para procesador org. *Pendiente:* probar imagen completa en VPS.
- [x] **Mini-sprint:** [Pipeline + reprocess §3](../plans/2026-03-18-pipeline-capas-datos-dobacksoft.md).
- [ ] **Fase 1:** Hecho: `PDFExportButton`, `EventsSummaryTab`, `SessionsSimpleView`, `BlackSpotsTab`, **`SessionsAndRoutesView`** (sin `any` en ese archivo). Siguiente: otros TS con más `any` (priorizar por `rg ": any"`).
- [ ] **Fase 2:** Flujo subida canónico + deprecación planificada + validación/errores homogéneos upload/processing. *Avance:* [mapa consumidores](../plans/2026-03-18-fase2-map-consumidores-subida.md); **`/api/mass-upload` montado** en backend; `useStabilityUpload` → `upload-unified`.
- [ ] **Fase 3:** [Borrador KPI](../plans/2026-03-18-fuente-verdad-kpi-borrador.md) + ProcessingLog + auditoría BBDD.
- [ ] **Fase 4:** Sentry/APM (opcional), CI endurecido, Socket.IO resuelto.
- [ ] **UI:** 3–5 pantallas críticas alineadas con `errorDetails` / `blockedReason` donde exista API.
- [ ] **Opcional:** Evaluación 3.15 (worker Python con contrato) tras Fase 0.

---

*Documento generado por unificación de planes de auditoría DobackSoft V3. Actualizar este archivo al cerrar fases relevantes.*
