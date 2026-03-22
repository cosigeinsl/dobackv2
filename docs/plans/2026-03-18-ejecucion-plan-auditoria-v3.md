# Guía de ejecución — Plan auditoría DobackSoft V3

**Referencia estratégica:** [PLAN-AUDITORIA-DOBACKSOFT-V3-UNIFICADO.md](../00-GENERAL/PLAN-AUDITORIA-DOBACKSOFT-V3-UNIFICADO.md)  
**Uso:** ejecutar por fases; marcar checklist del plan unificado al cerrar cada bloque.

---

## Prerrequisitos

- Repo actualizado; rama por fase o por PR atómico.
- Verificación local con `.\iniciar.ps1` solo cuando haga falta probar (no dejar servicios corriendo por defecto en esta guía).
- Backend: `cd backend && npm run build` tras cambios TS.
- Documento de seguimiento: anotar decisiones (ADR breve en `docs/plans/` o comentario en PR).

---

## Fase 0 — Python / Docker y subprocesos

**Objetivo:** Saber qué falla en imagen prod y decidir A (Python en imagen + rutas) o B (portar a TS / desactivar con mensaje claro).

### Paso 0.1 — Inventario de `child_process`

Desde la raíz del repo (PowerShell):

```powershell
rg "spawn\(|spawnSync|exec\(" backend\src --glob "*.ts"
```

**Puntos de entrada conocidos (actualizar si el grep muestra más):**

| Archivo | Comando | Script / notas |
| -------- | ------- | ---------------- |
| [BulkProcessingService.ts](../../backend/src/services/BulkProcessingService.ts) | `python` + `spawnSync` | Decodificador CAN (ruta bajo `DECODIFICADOR CAN`) |
| [OptimalDataProcessor.ts](../../backend/src/services/OptimalDataProcessor.ts) | `python` | Mismo eje CAN |
| [sessionMatcher.ts](../../backend/src/routes/sessionMatcher.ts) | `python` | `backend/agrupar_sesiones.py` |
| [OrganizationProcessorController.ts](../../backend/src/controllers/OrganizationProcessorController.ts) | `exec` | Busca `complete_processor_flexible.py` en **raíz de backend**; el archivo real puede estar en `backend/legacy-python/` → riesgo "procesador no encontrado" |
| [processing.ts](../../backend/src/routes/processing.ts), [ingestion.ts](../../backend/src/routes/ingestion.ts), [run-regeneration.ts](../../backend/src/scripts/run-regeneration.ts) | `node` | No dependen de Python |

### Paso 0.2 — Imagen de producción

Leer [backend/Dockerfile.prod](../../backend/Dockerfile.prod):

- Stage **production** (`node:20-alpine`): **no** instala `python3` (el builder sí, solo para compilar).
- Consecuencia: cualquier `spawn('python', ...)` **no funcionará** en contenedor tal cual.

### Paso 0.3 — Decisión por eje

Para cada uso de Python:

- **A:** Añadir en stage production: `python3`, dependencias pip necesarias, `COPY` de scripts y datos; corregir rutas (`legacy-python/`, `agrupar_sesiones.py`, decodificador).
- **B:** Sustituir por lógica TS o marcar endpoint/feature como no disponible en Docker con respuesta HTTP clara y UI alineada.

**Entregable Fase 0:** tabla decisión A/B firmada + PR mínimo que implemente la opción elegida o deshabilitación explícita.

**Verificación:** build imagen local `docker build -f backend/Dockerfile.prod ...` y probar un flujo CAN o session-matcher si aplica; o test manual documentado en PR.

---

## Mini-sprint — Pipeline (estados + capas de datos)

**Objetivo:** Documento operativo que el equipo use al depurar ingesta/reprocesos/informes.

### M.1 — Estados e idempotencia

1. En [prisma/schema.prisma](../../prisma/schema.prisma): localizar `IngestionJob` (y modelos relacionados con cola/estado).
2. Revisar servicios de ingesta y rutas: [ingestion.ts](../../backend/src/routes/ingestion.ts), procesamiento/reprocess según prefijos en `backend/src/routes/`.
3. Revisar cola informes: [reportWorker.ts](../../backend/src/workers/reportWorker.ts), `ReportQueueService`.
4. **Salida:** tabla Markdown — Estado | Quién escribe | Transiciones válidas | Riesgo (reintentos, duplicados).

### M.2 — Capas de datos

Crear **un** documento (puede ser `docs/plans/2026-03-18-capas-datos-dobacksoft.md`) con:

1. Dato fuente (archivos subidos / bruto).
2. Normalizado (sesiones, mediciones).
3. Eventos detectados.
4. KPI agregados (qué tablas).
5. Snapshot informe PDF/programado.

Indicar qué se **regenera** al recalcular y qué implica para auditoría.

**Entregable:** archivo enlazado desde el plan unificado o desde SSOT cuando cierre la mini-sprint.

---

## Fase 1 — Reducir `any` en frontend

### Paso 1.1 — Priorización

```powershell
cd frontend
rg ": any" src -g "*.tsx" -g "*.ts" -c
```

Ordenar por número de coincidencias (manual o script); tomar **10–15 archivos** peores.

### Paso 1.2 — Ejecución

- Un archivo o un dominio por PR.
- Tipar respuestas desde tipos compartidos o interfaces junto al hook que llama al API.
- Criterio de hecho: los archivos acordados sin `: any` nuevo; `npm run build` en frontend OK.

---

## Fase 2 — Subida canónica + validación API

### Paso 2.1 — Mapa de consumidores

- Buscar en `frontend/src` referencias a `/api/upload`, `upload-unified`, `ingestion`, `sessionsUpload`, etc.
- Tabla: **pantalla o hook → método HTTP → ruta**.

### Paso 2.2 — Canónico y deprecación

- Elegir **una** ruta principal por tipo de flujo (manual vs automático si aplica).
- Marcar rutas legacy en comentario o header de ruta: `@deprecated usar ...`.
- **Checklist 3.16:** en rutas upload/processing críticas, confirmar validación (Zod/Joi) y forma homogénea de errores `{ message, code?, details? }` según patrón del proyecto.

---

## Fase 3 — KPI y BBDD

1. Ejecutar auditoría según proyecto: `.\scripts\ejecutar-auditoria-bbdd.ps1` (desde raíz) y/o scripts en `backend/package.json` (`audit:bbdd-completa`, etc.).
2. Redactar **fuente de verdad KPI**: qué tabla alimenta cada dashboard/informe (`VehicleKPI` vs `AdvancedVehicleKPI` vs `daily_kpi`).
3. Plan de remediación solo para hallazgos críticos (índices FK, bloat) con PR acotado.

---

## Fase 4 — Observabilidad, CI, Socket.IO

1. **Sentry (opcional):** configurar DSN por env; frontend ErrorBoundary + backend captura si aplica.
2. **CI:** en `.github/workflows`, identificar jobs con `continue-on-error` en build/test; endurecer solo los que bloqueen regresiones obvias.
3. **Socket.IO:** `rg "socket\.io|SocketServer" backend/src frontend/src`; si no hay uso en arranque, issue o PR para eliminar dependencia o documentar explícitamente.

---

## Paralelo — UI verdad operativa (3–5 pantallas)

- Identificar pantallas: subida, procesamiento/ingesta, detalle sesión con error, regeneración.
- Para cada una: mapear campos del API (`errorDetails`, `blockedReason`, códigos) y mostrarlos en UI sin rediseño mayor.
- Puede repartirse en PRs junto a Fase 1 o 2.

---

## Opcional post–Fase 0 — Python como worker (3.15)

Solo si A sigue siendo frágil o el volumen analítico lo exige:

- Diseñar contrato JSON versionado entrada/salida.
- Node encola job; worker Python consume (misma red Docker o proceso separado).
- Documentar en `docs/plans/` antes de implementar.

---

## Orden temporal recomendado

1. Fase 0 completa.  
2. Mini-sprint (M.1 + M.2).  
3. Fase 1 en paralelo con “UI verdad operativa” donde encaje.  
4. Fase 2 → Fase 3 → Fase 4.  
5. Opcional 3.15 según decisión.

Al cerrar cada bloque, actualizar el checklist §7 del [plan unificado](../00-GENERAL/PLAN-AUDITORIA-DOBACKSOFT-V3-UNIFICADO.md).
