# Plan de implementación — Deuda técnica y multi-tenant

**Fecha:** 2026-03-11  
**Objetivo:** Cerrar brechas de seguridad multi-tenant, unificar logging y consolidar patrones de auth según análisis brainstorming del repo.

**Referencia:** Análisis previo en conversación; `docs/00-GENERAL/PROYECTO-REVISION-100.md`; `AGENTS.md` raíz.

---

## Resumen ejecutivo

| Fase | Alcance | Estimación |
|------|---------|------------|
| **Fase 1** | Seguridad multi-tenant (requireOrg, endpoint deprecado) | 1–2 sprints |
| **Fase 2** | Logging y consistencia (logger vs console.log) | 1 sprint |
| **Fase 3** | Unificación event.routes y rutas públicas sessionsUpload | 0.5 sprint |

---

## Fase 1 — Seguridad multi-tenant

### PR-1.1 — Eliminar código deprecado de executive-dashboard

**Archivos:** `backend/src/routes/index.ts`

**Estado actual:** El endpoint `/executive-dashboard` está **comentado** (líneas 2832–2895). El código usa `req.query.organizationId` sin validación. Ya no está activo.

**Tareas:**
1. Eliminar por completo el bloque comentado (líneas 2821–2895 aprox.) para reducir ruido y evitar reactivación accidental.
2. Dejar un comentario breve: `// executive-dashboard: eliminado 2026-03; usaba req.query.organizationId sin validación. Si se necesita mock, crear /api/dev/mock/executive-dashboard con requireOrg.`

**DoD:**
- [x] No existe código que lea `req.query.organizationId` en handlers de index.ts (2026-03-11)
- [ ] `npm run build` en backend sin errores
- [ ] Grep `req.query.organizationId` en `backend/src/routes/index.ts` → 0 resultados

---

### PR-1.2 — Añadir requireOrg a automaticUpload

**Archivos:** `backend/src/routes/automaticUpload.ts`

**Estado actual:** Solo `authenticate`; sin `requireOrg`. Rutas deprecadas (migrar a `/api/ingestion`), pero siguen activas.

**Tareas:**
1. Importar `requireOrg` desde `../middleware/requireOrg`.
2. Añadir `router.use(requireOrg)` después de `router.use(authenticate)`.
3. Verificar que `AutomaticUploadController` usa `req.orgId` (o `req.user?.organizationId`) en lugar de query/body. Si usa `organizationId` de otra fuente, migrar a `req.orgId`.

**DoD:**
- [x] Todas las rutas de `/api/automatic-upload/*` pasan por `requireOrg` (2026-03-11)
- [ ] Controller usa solo `req.orgId` para filtrar datos
- [ ] Tests manuales: ADMIN y MANAGER acceden solo a su org

---

### PR-1.3 — Proteger rutas públicas de sessionsUpload

**Archivos:** `backend/src/routes/sessionsUpload.ts`

**Estado actual:** Las rutas `/test`, `/search-related-files`, `/read-file-header`, `/download-file` **no requieren autenticación**. Riesgo: exposición de datos o abuso.

**Tareas:**
1. **Opción A (recomendada):** Añadir `authenticate` + `requireOrg` a estas rutas. Si el frontend las usa sin auth, actualizar el frontend para enviar credenciales.
2. **Opción B:** Si son solo para herramientas internas/debug, mover a `/api/debug/` o `/api/dev/` y proteger con `requireRole('ADMIN')`.
3. Documentar en el código la decisión tomada.

**DoD:**
- [x] Ninguna ruta de `/api/sesion/*` expone datos sin auth (2026-03-11)
- [ ] Frontend/tests actualizados si cambia el contrato

---

### PR-1.4 — Revisar rutas restantes sin requireOrg

**Archivos:** Varios (ver tabla abajo)

Según `PROYECTO-REVISION-100.md`, candidatas a revisión:

| Prefijo | Archivo | Acción |
|---------|---------|--------|
| `/organizations` | organizations.ts | Mantener sin requireOrg (ADMIN lista todas las orgs; es intencional) |
| `/radar` | radar.ts | Revisar si filtra por org; si sí, añadir requireOrg |
| `/alert-escalation` | alertEscalation.ts | Revisar y añadir requireOrg si aplica |
| `/pdf-export` | pdfExport.ts | Tiene `organizationMiddleware`; unificar con requireOrg |
| `/word-export` | wordExport.ts | Revisar y añadir requireOrg si aplica |
| `/geocoding` | geocoding.ts | Revisar (puede ser servicio sin org) |

**Tareas:**
1. Por cada archivo: leer handlers, comprobar si filtran por organización.
2. Si filtran por org y no usan `requireOrg`, añadirlo.
3. Si usan `organizationMiddleware` u otro patrón, documentar o unificar con `requireOrg`.

**DoD:**
- [ ] Lista de rutas sin requireOrg actualizada en PROYECTO-REVISION-100 o en este plan
- [ ] Rutas que manejan datos por org tienen requireOrg

---

## Fase 2 — Logging con logger

### PR-2.1 — Migrar console.log a logger en scripts críticos

**Archivos:** Scripts en `backend/scripts/`, `backend/` (raíz), que se ejecutan en entorno productivo o de auditoría.

**Tareas:**
1. Ejecutar `npm run guardrails:console-logs` (o equivalente) para listar archivos con `console.log`.
2. Priorizar: scripts de procesamiento, auditoría, migración, seed.
3. Sustituir `console.log` por `logger.info` / `logger.warn` / `logger.error` según nivel.
4. Añadir `import { logger } from '../utils/logger'` (o ruta correcta) donde falte.

**DoD:**
- [ ] Scripts en `backend/scripts/` que se usan en prod/auditoría no tienen `console.log`
- [ ] `guardrails:console-logs` sin violaciones en esos scripts (o excepciones documentadas)

---

### PR-2.2 — Documentar excepciones de console.log

**Archivos:** `.cursorrules`, `AGENTS.md` o `docs/00-GENERAL/`

**Tareas:**
1. Si algún script debe mantener `console.log` (ej. salida a stdout para piping), documentar la excepción.
2. Añadir en AGENTS.md o docs: "Scripts de CLI que requieren stdout puro pueden usar console.log; el resto usa logger."

**DoD:**
- [ ] Excepciones documentadas y justificadas

---

## Fase 3 — Unificación y limpieza

### PR-3.1 — Unificar event.routes con requireOrg

**Archivos:** `backend/src/routes/modules/events.routes.ts` (o `event.routes.ts` según estructura)

**Estado actual:** Si existe el patrón `req.query.organizationId = req.params.organizationId`, unificar con `requireOrg` + `req.orgId`.

**Tareas:**
1. Localizar asignaciones de `organizationId` desde params/query.
2. Eliminar y usar solo `req.orgId` (asignado por requireOrg).
3. Verificar que `requireOrg` está aplicado en el router.

**DoD:**
- [x] Handlers de events usan `req.orgId` (getEvents); ruta /organization/:id solo ADMIN override (2026-03-11)
- [ ] No hay `req.query.organizationId` ni `req.params.organizationId` en lógica de negocio

---

### PR-3.2 — Actualizar documento de cierre

**Archivos:** `docs/00-GENERAL/PLAN-EJECUTABLE-PRS.md` o `PROYECTO-REVISION-100.md`

**Tareas:**
1. Tras completar Fase 1–3, actualizar el mapa de rutas con el estado final.
2. Marcar como cerradas las deudas abordadas.
3. Registrar en documento de cierre si existe (ej. MES7-CIERRE-SISTEMA.md).

**DoD:**
- [ ] Documentación actualizada
- [ ] Estado de auth/requireOrg reflejado

---

## Orden recomendado de ejecución

1. **PR-1.1** — Eliminar código deprecado (quick win, sin riesgo)
2. **PR-1.2** — automaticUpload + requireOrg
3. **PR-1.3** — sessionsUpload rutas públicas
4. **PR-1.4** — Revisar resto de rutas
5. **PR-2.1** — Logger en scripts
6. **PR-3.1** — event.routes
7. **PR-2.2** y **PR-3.2** — Documentación

---

## Comandos de verificación

```powershell
# Desde raíz
cd backend
npm run build

# Grep de violaciones
rg "req\.query\.organizationId" backend/src/routes --type ts
# Esperado tras PR-1.1: 0 en index.ts

# Health
curl -s -o Nul -w "%{http_code}" http://localhost:9998/health
# Esperado: 200

# Guardrails console.log (si existe)
npm run guardrails:console-logs
```

---

## Ejecución 2026-03-11

| PR | Estado | Archivos modificados |
|----|--------|----------------------|
| PR-1.1 | ✅ | `backend/src/routes/index.ts` |
| PR-1.2 | ✅ | `backend/src/routes/automaticUpload.ts` |
| PR-1.3 | ✅ | `backend/src/routes/sessionsUpload.ts` |
| PR-1.4 | ✅ | `backend/src/routes/geocoding.ts`, `alertEscalation.ts`; `frontend/src/services/geocodingService.ts` (credentials) |
| PR-2.1 | ✅ | `backend/prisma/seed-training.ts`, `upload-simulation.ts` |
| PR-2.2 | ✅ | `backend/AGENTS.md` (excepciones documentadas) |
| PR-3.1 | ✅ | `backend/src/routes/event.routes.ts`, `EventController.ts` |
| PR-3.2 | ✅ | `docs/00-GENERAL/PROYECTO-REVISION-100.md`, `AGENTS.md` |

---

## Próximos pasos (fuera de este plan)

- **Consolidación de rutas:** Evaluar agrupación de ~133 archivos de rutas por dominio (largo plazo).
- **ProtectedRoute + allowedRoles:** Revisar si el componente debe aplicar filtro por rol en frontend (actualmente solo vía menú).
