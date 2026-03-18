# Fase 2.1 — Mapa de consumidores: subida e ingesta

**Referencia:** [PLAN-AUDITORIA-STABILSAFE-V3-UNIFICADO.md](../00-GENERAL/PLAN-AUDITORIA-STABILSAFE-V3-UNIFICADO.md) · Guía [2026-03-18-ejecucion-plan-auditoria-v3.md](2026-03-18-ejecucion-plan-auditoria-v3.md)  
**Objetivo:** una sola lectura de qué pantalla llama a qué ruta; base para subida **canónica**, deprecación y validación homogénea (3.3, 3.16 del plan).

---

## Propuesta de flujo canónico (producto principal StabilSafe)

| Caso de uso | Ruta principal recomendada | Config central |
|-------------|---------------------------|----------------|
| Subida manual de archivos (procesamiento unificado V2) | `POST /api/upload-unified/unified` | No está en `INGESTION_ENDPOINTS`; usar `API_CONFIG`/servicio que ya apunta aquí |
| Subida “por sesión” (stability + CAN + GPS + rotativo en un POST) | `POST /api/sesion/upload` | Documentar en `api.ts` cuando se consolide |
| Cola / FTP / lotes (admin uploads) | `POST/GET /api/uploads/...` | `frontend/src/api/uploads.ts` |
| Ingesta automática (jobs, scan, process) | `POST/GET /api/ingestion/...` | `INGESTION_ENDPOINTS` en `api.ts` |
| Subida automática (alias según backend) | `/api/automatic-upload/*` | Revisar y alinear naming con ingesta |

**Legacy explícito (backend ya marca deprecación en comentarios):**

- `/api/upload/*` → sustituir consumidores por `upload-unified` donde sea posible.
- `upload-simple` (si se monta) → mismo criterio.

---

## Tabla: frontend → método → ruta

| Origen (pantalla / hook) | Método | Ruta | Backend montado en `routes/index.ts` |
|--------------------------|--------|------|--------------------------------------|
| `useFileUpload.ts` | POST | `/api/upload-unified/unified` | Sí (`/upload-unified`) |
| `FileUploadManager/hooks/useFileUpload.ts` | POST | `/api/upload-unified/unified` | Sí |
| `ManualUploadTab.tsx` | GET | `/api/upload/files`, `/api/upload/analyze-cmadrid`, `/api/upload/recent-sessions` | Sí (`/upload`) |
| `AutoProcessTab.tsx` | GET | `/api/upload/recent-sessions` | Sí |
| `useFileProcessing.ts`, `useAutoProcess.ts` | POST | `/api/upload/process-all-cmadrid` | Sí (`/upload`) |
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
2. **Centralizar URLs en `frontend/src/config/api.ts`** (`UPLOAD_UNIFIED`, `MASS_UPLOAD`, `SESSION_UPLOAD`).
3. **Marcar `@deprecated`** en `/api/upload/*` donde queden consumidores.
4. **Checklist 3.16:** validación y errores homogéneos en rutas críticas de subida.

---

*Generado 2026-03-18 como paso ejecutable del plan unificado.*
