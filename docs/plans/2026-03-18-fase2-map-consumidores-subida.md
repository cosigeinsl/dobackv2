# Fase 2.1 — Mapa de consumidores: subida e ingesta

**Referencia:** [PLAN-AUDITORIA-STABILSAFE-V3-UNIFICADO.md](../00-GENERAL/PLAN-AUDITORIA-STABILSAFE-V3-UNIFICADO.md) · Guía [2026-03-18-ejecucion-plan-auditoria-v3.md](2026-03-18-ejecucion-plan-auditoria-v3.md)  
**Objetivo:** una sola lectura de qué pantalla llama a qué ruta; base para subida **canónica**, deprecación y validación homogénea (3.3, 3.16 del plan).

---

## Propuesta de flujo canónico (producto principal StabilSafe)

| Caso de uso | Ruta principal recomendada | Config central |
|-------------|---------------------------|----------------|
| Subida manual de archivos (procesamiento unificado V2) | `POST /api/upload-unified/unified` | No está en `INGESTION_ENDPOINTS`; usar `API_CONFIG`/servicio que ya apunta aquí |
| Subida “por sesión” (stability + CAN + GPS + rotativo en un POST) | `POST /api/sesion/upload` | JSDoc en `UPLOAD_ENDPOINTS` (`api.ts`); sin constante dedicada hasta que haya consumidor en UI — entonces reexportar URL explícita |
| Cola / FTP / lotes (admin uploads) | `POST/GET /api/uploads/...` | `frontend/src/api/uploads.ts` |
| Ingesta automática (jobs, scan, process) | `POST/GET /api/ingestion/...` | `INGESTION_ENDPOINTS` en `api.ts` |
| Subida automática (alias según backend) | `/api/automatic-upload/*` | Revisar y alinear naming con ingesta |

**Batch CMadrid / regenerar eventos (2026-03):** `POST /api/admin/process-all-cmadrid`, `POST /api/admin/regenerate-all-events` — **`uploadOps.ts`** montado desde **`admin.ts`** (scripts/admin; JWT + rol ADMIN/MANAGER). El prefijo **`/api/upload`** ya no expone estos handlers; el router monolítico `upload.ts` fue **eliminado**.

- `upload-simple` → no montado en `routes/index.ts` principal; deprecado.

---

## Tabla: frontend → método → ruta

| Origen (pantalla / hook) | Método | Ruta | Backend montado en `routes/index.ts` |
|--------------------------|--------|------|--------------------------------------|
| `useFileUpload.ts` | POST | `/api/upload-unified/unified` | Sí (`/upload-unified`) |
| `FileUploadManager/hooks/useFileUpload.ts` | POST | `/api/upload-unified/unified` | Sí |
| `components/upload/ManualUploadTab.tsx` (`/upload`) | POST | `/api/upload-unified/unified` vía `useFileUpload` | Sí — **sin** GET legacy |
| ~~`AutoProcessTab` / `useFileProcessing` / `useAutoProcess`~~ | — | — | **Eliminados del repo (2026-03)** |
| `MassUpload.tsx`, `UploadData.tsx`, `formacion/SubidaManualPage.tsx` | POST | `/api/mass-upload/upload-multiple` | **Montado** en `index.ts` como `router.use('/mass-upload', massUploadRoutes)` + `authenticate` + `requireOrg` |
| `useStabilityUpload.ts` | POST | `/api/upload-unified/unified` | Alineado al pipeline canónico (campo `files`; nombre fichero formato Doback) |
| `api/uploads.ts` (batches, patterns, FTP, scan-local) | varios | `/api/uploads/*` | Sí (`/uploads`) |
| `KnowledgeBase.tsx` | POST | `/api/knowledge/upload` | Sí (`/knowledge`) |
| Training admin | POST | `/api/training/admin/upload` | Sí (`TRAINING_ENDPOINTS.ADMIN_UPLOAD`) |
| Ingesta / dashboards | varios | `/api/ingestion/*` | Sí |
| Dispositivos | (según uso) | `/api/devices/file-uploads` | `DEVICE_ENDPOINTS.FILE_UPLOADS` |

---

## Acciones siguientes (Fase 2.2–2.3)

1. ~~**Mass-upload:**~~ montado en `index.ts`. Opcional a futuro: unificar UI solo en `upload-unified` si se quiere un solo endpoint.
2. ~~**Centralizar URLs:**~~ `UPLOAD_ENDPOINTS` en `frontend/src/config/api.ts` (`UNIFIED`, `MASS_MULTIPLE`, `SESION_*`); consumidores principales migrados.
3. ~~**Legacy `/api/upload/*` (batch):**~~ **Migrado (2026-03):** batch solo bajo **`/api/admin/*`**; actualizar scripts/docs que aún citen `/api/upload/process-all-cmadrid` o `regenerate-all-events`.
4. **Checklist 3.16 (subida principal):** **upload-unified**, **mass-upload**, **`POST /api/sesion/upload`** (`sesionUploadSchemas.ts`, códigos `SESION_UPLOAD_*`, Multer disco + Zod body/archivos). Joi previo en sesión sustituido por Zod en esa ruta.
5. **`UPLOADS_API_ENDPOINTS`:** cola `/api/uploads/*` centralizada en `api.ts`; `UploadsAPI` consume solo constantes.

---

*Generado 2026-03-18 como paso ejecutable del plan unificado.*
