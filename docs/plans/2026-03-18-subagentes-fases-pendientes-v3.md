# Subagentes por fase pendiente — StabilSafe V3 (auditoría unificada)

**Uso:** Cada bloque es un **brief independiente** para un chat o tarea dedicada (subagente). Copiar el bloque al iniciar el agente. **Referencia maestra:** [PLAN-AUDITORIA-STABILSAFE-V3-UNIFICADO.md](../00-GENERAL/PLAN-AUDITORIA-STABILSAFE-V3-UNIFICADO.md).

**Fases ya cerradas o avanzadas:** Mini-sprint pipeline (doc estados/capas). Fase 0 parcial (Docker/Python en imagen).

**Subagentes en este documento:** **7** — Fase 0 cierre, Fases 1–4, **UI §3.14**, **Opcional 3.15**.

**Ejecución exploratoria (tandas 4+3) + revisión uno a uno:** [2026-03-18-informe-subagentes-ejecucion.md](./2026-03-18-informe-subagentes-ejecucion.md).

---

## Dependencias y paralelización (resumen)

| Subagente | Puede arrancar en paralelo con | Depende de (ideal) |
| ----------- | ------------------------------ | ------------------- |
| 1 Fase 0    | 2, 4 parcial                     | — (infra propia)    |
| 2 Fase 1    | 1, 3, 4, 6                       | —                   |
| 3 Fase 2    | 2, 6                             | Coordinar con 6 en pantallas subida |
| 4 Fase 3    | 2                                | Datos reales útiles tras ingesta estable |
| 5 Fase 4    | 2                                | —                   |
| 6 UI        | 2, 3                             | API ya expone `errorDetails`/`blockedReason` donde se muestre |
| 7 Opcional  | —                                | **Tras cierre o decisión Fase 0** (3.15 del plan) |

---

## Subagente 1 — Fase 0 (cierre): Python + Docker en VPS

**Rol:** Especialista infra/Docker + subsistema Python (CAN, agrupación, procesador org).

**Objetivo del plan:** En Docker prod, CAN/agrupación/procesador funcionan con pruebas **o** están deshabilitados en UI con mensaje claro.

**Contexto obligatorio:** `AGENTS.md` raíz; [ESTRATEGIA-PYTHON-SUBSISTEMA-V3.md](../00-GENERAL/ESTRATEGIA-PYTHON-SUBSISTEMA-V3.md); `backend/Dockerfile.prod`; rutas `backendRoot` / `legacy-python`; variables de entorno que apunten a scripts Python.

**Tareas (detalladas):**
1. **Build:** `docker build` con `Dockerfile.prod` (o compose prod); registrar imagen y tag.
2. **Runtime:** Arranque junto a PostGIS/Redis según `docker-compose`; `GET /health` y `GET /api/health` → 200.
3. **Python:** Ejecutar flujo mínimo que invoque CAN parser / agrupación / procesador por org (según lo que producto exponga); capturar stdout/stderr y código salida.
4. **Paths:** Confirmar que Node resuelve rutas a `legacy-python/` o raíz documentada; fallos por `ENOENT` → corregir env o imagen.
5. **Degradación:** Si algo no es viable en plazo, listar qué botones/rutas UI deben mostrar mensaje explícito (“Procesamiento CAN no disponible en este despliegue”) y abrir tarea frontend/backend.
6. **Evidencia:** Comandos reproducibles, versión imagen, commit hash.

**Criterios de hecho:** Checklist §7 Fase 0: *probar imagen completa en VPS* marcado con resultado documentado.

**No hacer:** Cambiar puertos 9998/5174; sustituir Node por Flask; commitear secretos.

**Entregable:** Nota en plan §7 o `docs/04-auditorias/` anexo corto + actualización [ESTRATEGIA-PYTHON-SUBSISTEMA-V3.md](../00-GENERAL/ESTRATEGIA-PYTHON-SUBSISTEMA-V3.md) si cambia el procedimiento.

---

## Subagente 2 — Fase 1: Tipado frontend (`any`)

**Rol:** Frontend TypeScript (React + Vite).

**Objetivo:** Reducir `any` en módulos críticos (plan §3.1); priorizar archivos con más `: any` (sesiones, informes, subidas, panel).

**Contexto:** `frontend/AGENTS.md`; `frontend/src/config/api.ts`; `utils/logger`; diseño modular y menú V3.

**Tareas (detalladas):**
1. **Inventario:** `rg ": any" frontend/src --stats` o por carpeta (`components`, `pages`, `hooks` relacionados con sesiones, reportes, upload).
2. **Prioridad sugerida:** Tras los ya citados en §7 (`PDFExportButton`, `EventsSummaryTab`, …): vistas de sesiones/rutas, comparadores, wizard subida, hooks de datos masivos.
3. **Patrón:** Tipar respuestas API con interfaces compartidas o `z.infer` si hay schema compartido; `unknown` + narrow en fronteras externas.
4. **Regresión:** `npm run build` en `frontend`; tests existentes del área tocada.
5. **Lotes:** PRs pequeños (p. ej. 3–5 archivos relacionados) para revisión fácil.

**Criterios de hecho:** §7 Fase 1: nuevos archivos críticos sin `any` en paths acordados; lista “siguiente lote” actualizada en checklist si queda deuda.

**No hacer:** `console.log`; URLs hardcodeadas; nuevos módulos fuera del menú V3.

**Entregable:** PR(s) + una línea en §7 checklist Fase 1.

---

## Subagente 3 — Fase 2: Subida canónica + validación

**Rol:** API Express + frontend subida (upload-unified, mass-upload, sesión).

**Objetivo:** Cerrar flujo subida canónico, deprecación legacy documentada, validación homogénea (Zod/Multer, códigos error `{ message, code, error, details? }`). Alinear con §3.16.

**Contexto:** [2026-03-18-fase2-map-consumidores-subida.md](./2026-03-18-fase2-map-consumidores-subida.md); `UPLOAD_ENDPOINTS` / `SESION_*` en `api.ts`; `formatUploadApiErrorMessage` / códigos; `docs/agents/apiagents.md`.

**Tareas (detalladas):**
1. **Mapa:** Grep consumidores de URLs de subida no centralizadas; migrar a constantes `api.ts`.
2. **Legacy:** Tabla en doc: endpoint legacy → sustituto canónico → fecha deprecación o “mantener por X”.
3. **Sesión 4 archivos:** Evaluar unificar borrado en UI: `DELETE /api/sesion/:sessionId` vs `DELETE /api/sessions/:id` según flujo de producto; documentar cuándo usar cada uno.
4. **3.16:** Listar rutas upload/processing sin Zod (o sin códigos error homogéneos); cerrar o documentar excepción justificada.
5. **Límites:** Coherencia tamaños/MIME entre backend y mensajes UI.

**Criterios de hecho:** §7 Fase 2: checklist subida/validación cerrado o con ítems explícitamente pospuestos con fecha.

**No hacer:** `requireAuth` en rutas nuevas; `req.query.organizationId` en lógica de negocio.

**Entregable:** Diff + actualización mapa consumidores + §7.

---

## Subagente 4 — Fase 3: KPI + BBDD

**Rol:** Backend KPI + Postgres/Prisma + auditoría.

**Objetivo:** Fuente de verdad KPI operativa; **daily_kpi** con escritor o tendencias leyendo fuente única; **ProcessingLog** sin ambigüedad; auditoría BBDD sin críticos sin plan fechado.

**Contexto:** [2026-03-18-fuente-verdad-kpi-borrador.md](./2026-03-18-fuente-verdad-kpi-borrador.md) (tabla escritores); [MATRIZ-KPI-CONSUMIDORES-V3.md](../00-GENERAL/MATRIZ-KPI-CONSUMIDORES-V3.md); [2026-03-18-pipeline-capas-datos-stabilsafe.md](./2026-03-18-pipeline-capas-datos-stabilsafe.md); `scripts/ejecutar-auditoria-bbdd.ps1`; `npm run maintenance:analyze-stale` desde backend según AGENTS.

**Tareas (detalladas):**
1. **daily_kpi:** Opciones: (A) job post-ingesta que derive de VehicleKPI/Advanced, (B) vista/materialized view SQL, (C) deprecar tabla y cambiar `trends.ts` a otra fuente. Elegir, implementar o plan fechado.
2. **ProcessingLog:** Grep `processing_log` / `ProcessingLog`; un solo modelo de verdad por flujo (ingesta vs reprocess); doc una frase por consumidor.
3. **Auditoría:** Ejecutar script auditoría BBDD o checklist manual (FKs sin índice, estadísticas obsoletas); abrir issues P0/P1 con fecha.
4. **3.13:** Si el borrador de capas quedó incompleto, cerrar párrafo “KPI → informe PDF” vs regeneración.

**Criterios de hecho:** §7 Fase 3; borrador KPI actualizado; informe auditoría o plan remediación.

**No hacer:** Migración SQLite; cruce de datos entre orgs.

**Entregable:** Código y/o docs + §7 actualizado.

---

## Subagente 5 — Fase 4: Observabilidad + CI + Socket.IO

**Rol:** DevOps + backend/frontend observabilidad.

**Objetivo:** Errores cliente trazables (Sentry/APM u otra); CI con build + smoke fiables; **decisión Socket.IO** escrita (eliminar, mantener, o sustituir por `ws`).

**Contexto:** Plan §3.9–3.11; `.github/workflows`; `package.json` backend/frontend `socket.io` / `socket.io-client`; rutas `/api/observability/*`.

**Tareas (detalladas):**
1. **Sentry/APM:** Spike 1–2 h: DSN vía env, captura errores frontend + backend, sample rate; o documento “no adoptado en QX por …”.
2. **CI:** Listar jobs con `continue-on-error: true`; proponer cuáles deben fallar el PR; añadir job mínimo smoke (health) si no existe.
3. **Socket.IO:** `rg socket.io` en arranque y en cliente; si cero uso en runtime, ADR “eliminar dependencia” con PR de limpieza o “mantener por feature X”.
4. **Secretos:** Solo GitHub Secrets / env; nunca claves en YAML commiteado.

**Criterios de hecho:** §7 Fase 4; ADR o doc de 1 página en `docs/00-GENERAL/` o `docs/plans/`.

**No hacer:** Exponer tokens en repo.

**Entregable:** PR CI/Sentry/socket + doc decisión.

---

## Subagente 6 — UI operativa (plan §3.14 + checklist §7 UI)

**Rol:** Frontend UX + alineación con API (errores y estados bloqueados).

**Objetivo:** En **3–5 pantallas críticas** (subida, procesamiento, sesión, regeneración, cola informes si aplica), mostrar al usuario la **verdad operativa** que ya devuelve la API: `errorDetails`, `blockedReason`, códigos tipo `[CODE]`, mensajes homogéneos.

**Contexto:** Patrón ya usado: `formatUploadApiErrorMessage` / `formatUploadApiAxiosError` en subidas; replicar criterio donde la API devuelva `details` o `blockedReason`. `frontend/src/config/api.ts`. Plan §3.14.

**Pantallas candidatas (ajustar a producto):**
1. Subida manual / masiva / sesión (4 archivos) — mensaje + código + detalle expandible.
2. Lista o detalle de sesión — estado procesamiento, error de pipeline.
3. Regeneración / reprocess — razón de fallo o bloqueo.
4. Informes programados / cola BullMQ en UI — error de job si existe endpoint.
5. Panel u operaciones — solo si hay API con `blockedReason` en KPIs/alertas.

**Tareas (detalladas):**
1. **Inventario API:** Grep backend respuestas con `blockedReason`, `errorDetails`, `details`, `code` en rutas de ingesta/sesión/reportes.
2. **Gap:** Por pantalla, tabla “campo API → hoy en UI → acción”.
3. **Implementación:** Componente reutilizable opcional (`ErrorBanner`, `ApiErrorAlert`) con accesibilidad (aria-live para errores críticos).
4. **i18n:** Si el producto es solo ES, copy claro; si hay i18n, claves nuevas.
5. **No duplicar:** Reutilizar utilidades existentes de upload donde encaje.

**Criterios de hecho:** Checklist §7 *UI* marcado o lista explícita de pantallas cerradas.

**No hacer:** Inventar códigos que el backend no envía; `console.log`.

**Entregable:** PR UI + una línea en RESUMEN o plan §7.

---

## Subagente 7 — Opcional 3.15: Python como worker con contrato

**Rol:** Arquitectura backend + Python (solo tras Fase 0 estable).

**Objetivo del plan §3.15:** Si empaquetar Python en Docker (A) sigue siendo frágil o el volumen lo exige, valorar **worker o microservicio interno** Python con **I/O JSON versionado**; Node orquesta; sin Flask como API principal del producto.

**Prerrequisito:** Resultado documentado del **Subagente 1** (Fase 0). No iniciar diseño profundo si A/B aún no está cerrado.

**Contexto:** [ESTRATEGIA-PYTHON-SUBSISTEMA-V3.md](../00-GENERAL/ESTRATEGIA-PYTHON-SUBSISTEMA-V3.md); colas existentes (BullMQ, Redis); plan §5 criterio 3.15.

**Tareas (detalladas):**
1. **Trigger:** Checklist: ¿Fase 0 OK sin workarounds? ¿Volumen CAN > X sesiones/día? Documentar disparador.
2. **Contrato:** Esquema JSON entrada/salida v1 (version field); timeouts; idempotencia; códigos error.
3. **Orquestación:** Node publica job → worker Python consume → resultado en Redis/DB/archivo temporal según patrón actual.
4. **Seguridad:** Worker sin exposición pública; auth interna (shared secret o red Docker).
5. **Decisión:** Documento de 1–2 páginas: **permanece A (subproceso)** / **B (TS)** / **C (worker)** con fecha revisión.

**Criterios de hecho:** Plan §7 *Opcional* + §5 “3.15” con decisión escrita.

**No hacer:** Reescribir producto en Flask; exponer Python en internet sin auth.

**Entregable:** ADR o sección nueva en estrategia Python; sin código obligatorio si la decisión es “no por ahora”.

---

## Resumen rápido (7 subagentes)

| # | Subagente | Ámbito | Palanca principal |
|---|-----------|--------|-------------------|
| 1 | Fase 0 cierre | Infra | Imagen VPS + Python CAN/procesador |
| 2 | Fase 1 | Frontend | Tipado crítico (`any` → tipos) |
| 3 | Fase 2 | API + upload | Canónico, validación, sesión delete |
| 4 | Fase 3 | KPI + BBDD | daily_kpi, ProcessingLog, auditoría |
| 5 | Fase 4 | DevOps | Sentry/APM, CI, Socket.IO |
| 6 | UI §3.14 | Frontend | errorDetails, blockedReason, códigos |
| 7 | Opcional 3.15 | Arquitectura | Worker Python JSON tras Fase 0 |

*Actualizar este archivo si el plan §7 cambia el alcance de las fases.*
