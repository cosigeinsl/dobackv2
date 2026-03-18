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
| `MassUpload.tsx`, `UploadData.tsx`, `formacion/SubidaManualPage.tsx` | POST | `/api/mass-upload/upload-multiple` | **No aparece en `index.ts`** (router existe en `massUpload.ts`, integrado solo en `modules/upload.routes.ts` no usado por el app principal) → **verificar en despliegue o corregir montaje** |
| `useStabilityUpload.ts` | POST | `/api/stability/upload` | **No localizado en rutas stability** → verificar si proxy/legacy o endpoint muerto |
| `api/uploads.ts` (batches, patterns, FTP, scan-local) | varios | `/api/uploads/*` | Sí (`/uploads`) |
| `KnowledgeBase.tsx` | POST | `/api/knowledge/upload` | Sí (`/knowledge`) |
| Training admin | POST | `/api/training/admin/upload` | Sí (`TRAINING_ENDPOINTS.ADMIN_UPLOAD`) |
| Ingesta / dashboards | varios | `/api/ingestion/*` | Sí |
| Dispositivos | (según uso) | `/api/devices/file-uploads` | `DEVICE_ENDPOINTS.FILE_UPLOADS` |

---

## Acciones siguientes (Fase 2.2–2.3)

1. **Decisión mass-upload:** montar `massUpload` en `index.ts` como `/mass-upload` (o unificar esas pantallas en `upload-unified`) y cerrar el gap documentado en `docs/MODULOS/upload/AUDITORIA-SISTEMA-SUBIDA.md`.
2. **Centralizar URLs nuevas en `frontend/src/config/api.ts`** (p. ej. `UPLOAD_UNIFIED`, `SESSION_UPLOAD`) para evitar strings sueltos.
3. **Marcar `@deprecated` en routers legacy** ya alineado en `upload.ts`; repetir en respuestas HTTP si hace falta para clientes externos.
4. **Checklist 3.16:** Zod/Joi + cuerpo de error homogéneo en `upload-unified`, `sesion/upload`, `uploads/batches` críticos.

---

*Generado 2026-03-18 como paso ejecutable del plan unificado.*
