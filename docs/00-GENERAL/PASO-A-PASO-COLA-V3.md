# Paso a paso — cola de trabajo StabilSafe V3

**Propósito:** Orden recomendado para cerrar la cola del [plan unificado](PLAN-AUDITORIA-STABILSAFE-V3-UNIFICADO.md) sin saltarse dependencias.  
**Inicio app:** siempre `.\iniciar.ps1` (no arrancar backend/frontend a mano).  
**Última actualización:** 2026-03-18.

---

## Cómo usar esta lista

1. Ejecuta los **pasos en orden**; dentro de cada paso, los subpasos **1 → 2 → 3**.
2. Marca en el plan unificado §7 el ítem cuando el **criterio de hecho** se cumpla.
3. Si un paso está bloqueado (sin VPS, sin Redis), documéntalo y pasa al siguiente **permitido**.

---

### Paso 1 — Fase 0: Python en Docker / VPS

| Subpaso | Acción | Criterio de hecho |
| ------- | ------ | ----------------- |
| 1.1 | Confirmar que **producción** construye con `backend/Dockerfile.prod` (no solo `Dockerfile.dev`). | Imagen desplegada documentada en runbook. |
| 1.2 | Dentro del contenedor: `python3 -V`, `python3 -c "import cantools, psycopg2"`. | Comandos OK. |
| 1.3 | Smoke **decodificador CAN**: mismo patrón que `OptimalDataProcessor` / `BulkProcessingService` (ruta al `.py` bajo `data/DECODIFICADOR CAN/`). | Salida esperada, exit 0. |
| 1.4 | Smoke **`agrupar_sesiones.py`** con `--base-path` real (datos de prueba). | Exit 0; logs coherentes. |
| 1.5 | **Procesador org** (`legacy-python/complete_processor_flexible.py`): revisar alineación **BD / DATA_DIR** con entorno (hoy hay riesgo de paths/credenciales fijas). | Decisión escrita: OK en VPS, deshabilitado en UI, o backlog con issue. |

**Referencias:** [ESTRATEGIA-PYTHON-SUBSISTEMA-V3.md](ESTRATEGIA-PYTHON-SUBSISTEMA-V3.md), `backend/Dockerfile.prod`, `backend/Dockerfile.dev`.

**Opcional paralelo (no bloquea 1):** valorar paridad Python en stage prod de `Dockerfile.dev` para dev/staging.

---

### Paso 2 — Mini-sprint pipeline (cierre en código)

| Subpaso | Acción | Criterio de hecho |
| ------- | ------ | ----------------- |
| 2.1 | Leer doc pipeline **v1.1**: [2026-03-18-pipeline-capas-datos-stabilsafe.md](../plans/2026-03-18-pipeline-capas-datos-stabilsafe.md) §7 (huecos). | Equipo sabe qué falta. |
| 2.2 | **Cruce:** `ProcessingTrackingDashboard` → `POST /api/processing/files/:fileId/reprocess`. Buscar en `backend/src/routes` / `index.ts` si existe o con otro prefijo. | Lista: implementar ruta, cambiar URL en frontend, o eliminar botón. |
| 2.3 | **Cruce:** `stabilityService` → reprocess por sesión. Misma decisión. | Misma lista. |
| 2.4 | Actualizar doc §7 marcando “resuelto” o “WONTFIX + motivo”. | PR o commit en el mismo doc. |

---

### Paso 3 — Fase 1: Tipado frontend (`any`)

| Subpaso | Acción | Criterio de hecho |
| ------- | ------ | ----------------- |
| 3.1 | Prioridad 1: `frontend/src/pages/IngestionDashboard.tsx` — DTOs para jobs/listados; reducir `: any`. | `npm run build` / `build:check` OK en frontend. |
| 3.2 | Prioridad 2: `DailyOperativeReportTab.tsx`. | Mismo criterio. |
| 3.3 | Prioridad 3: `FiltersContext.tsx` (alto fan-out). | Mismo criterio. |
| 3.4 | Seguir lista del plan §7 (archivos ya hechos + nuevos por `rg ": any"`). | Checklist Fase 1 actualizado en plan. |

---

### Paso 4 — Fase 2: Subida canónica y validación homogénea

| Subpaso | Acción | Criterio de hecho |
| ------- | ------ | ----------------- |
| 4.1 | ~~Inventario legacy frontend~~ **Hecho (2026-03):** sin `UPLOAD_LEGACY_ENDPOINTS` en `api.ts`; `/upload` solo unified + Ingesta/Vehículos. Opcional: grep backend/scripts por URLs antiguas; batch debe usar `/api/admin/process-all-cmadrid` y `/api/admin/regenerate-all-events`. | Criterio: 0 imports legacy en `frontend/src`. |
| 4.2 | Backend: unificar respuestas de error en legacy **o** marcar rutas legacy como 410/redirect documentado (sin lógica nueva en legacy salvo seguridad). | Política escrita en PR. |
| 4.3 | Valida **Zod** en `/api/uploads` (batches) si sigue en uso productivo, o documentar como flujo distinto. | Esquema o exención documentada. |
| 4.4 | UI: extender `formatUploadApiAxiosError` / `formatUploadApiErrorBody` a **AdminUpload** y demás subidas activas (AutoProcess/CMadrid **retirados** de UI en 2026-03). | Pantallas muestran código/mensaje API. |

---

### Paso 5 — Fase 3: KPI, logs, BBDD

| Subpaso | Acción | Criterio de hecho |
| ------- | ------ | ----------------- |
| 5.1 | Leer [fuente-verdad-kpi borrador](../plans/2026-03-18-fuente-verdad-kpi-borrador.md); completar **daily_kpi** (origen de escritura o “solo lectura/ETL”). | Una fila en tabla fuente verdad. |
| 5.2 | Runbook: **ProcessingLog** vs **processing_log** (quién escribe; ya en pipeline §5). | Enlace desde runbook interno o doc ops. |
| 5.3 | Desde raíz: `.\scripts\ejecutar-auditoria-bbdd.ps1` (o comandos individuales en `backend/package.json`). | Informe sin hallazgos críticos nuevos o plan de remediación fechado. |
| 5.4 | Tras subidas masivas: `npm run maintenance:analyze-stale` en backend si aplica. | Ejecutado y registrado. |

---

### Paso 6 — Fase 4: Observabilidad, CI, realtime

| Subpaso | Acción | Criterio de hecho |
| ------- | ------ | ----------------- |
| 6.1 | Decisión **Socket.IO** vs **`ws`**: eliminar dependencia muerta o montar `SocketServer` en `index.ts`. | ADR corto o sección en plan. |
| 6.2 | CI: quitar `continue-on-error` / `\|\| true` donde el plan exija rigor (`.github/workflows/ci.yml`, fitness en `guardrails.yml`). | Job rojo si lint/build falla; lista de exclusiones explícitas si hace falta. |
| 6.3 | Sentry (opcional): DSN por env, backend + frontend, sin PII; o posponer con motivo. | Activo o “no ahora” documentado. |

---

### Paso 7 — UI crítica (errores alineados con API)

| Subpaso | Acción | Criterio de hecho |
| ------- | ------ | ----------------- |
| 7.1 | `IngestionDashboard`: sustituir Snackbars genéricos por mensaje con `error`/`code` del cuerpo API cuando exista. | Revisión manual 1 flujo fallido. |
| 7.2 | ~~`useFileProcessing` / AutoProcess~~ **N/A (2026-03):** componentes eliminados. **Sustituir por:** otras pantallas de subida/ingesta que aún no usen `uploadApiErrorMessage.ts` (p. ej. tramos de `IngestionDashboard`, `UploadData`). | Mismo criterio donde aplique. |
| 7.3 | `training/admin/AdminUploadPage.tsx`: mismo patrón. | Mismo criterio. |

---

### Paso 8 — Opcional (después de Fase 0)

| Subpaso | Acción | Criterio de hecho |
| ------- | ------ | ----------------- |
| 8.1 | Diseño worker Python: contrato JSON versionado Node ↔ Python (org processor, luego CAN/agrupación si aplica). | `docs/contracts/` o similar + versión en payload. |
| 8.2 | Sustituir parseo por regex de stdout en `OrganizationProcessorController` por JSON estructurado. | Tests o smoke documentado. |

---

### Paso 9 — Verificación final (DoD habitual)

| Subpaso | Acción | Criterio de hecho |
| ------- | ------ | ----------------- |
| 9.1 | `tsc` backend y/o frontend según ámbito del PR. | Sin errores. |
| 9.2 | Sin secretos en diff. | Grep / revisión. |
| 9.3 | Health backend `GET /health` → 200 (o 503 solo si diseño). | Manual o script. |
| 9.4 | `npx prisma migrate status` limpio si el PR toca schema. | OK. |

---

## Mapa rápido de documentos

| Documento | Uso |
| --------- | --- |
| [PLAN-AUDITORIA-STABILSAFE-V3-UNIFICADO.md](PLAN-AUDITORIA-STABILSAFE-V3-UNIFICADO.md) | Checklist §7 maestro |
| [2026-03-18-pipeline-capas-datos-stabilsafe.md](../plans/2026-03-18-pipeline-capas-datos-stabilsafe.md) | Estados, capas, huecos API |
| [SSOT-INVARIANTES-DOMINIO-V3.md](SSOT-INVARIANTES-DOMINIO-V3.md) | Reglas de dominio |
| [RESUMEN-PROYECTO-STABILSAFE-V3.md](RESUMEN-PROYECTO-STABILSAFE-V3.md) | Contexto producto |

---

*Este archivo no sustituye el plan unificado: es la secuencia operativa recomendada.*
