# Plan de Remediacion Pendiente — DobackSoft V3

**Fecha:** 2026-04-01
**Contexto:** Auditoria forense v7.0-STRATEGIC completa. 14 CRITICALs y 16 HIGHs cerrados.
**Documento de auditoria:** `docs/CALIDAD/AUDITORIA-FORENSE-COMPLETA.md`
**Engram topic:** `audit/forensic-v7-2026-04-01`

---

## Estado actual del codebase

- TypeScript compila limpio (`npx tsc --noEmit` = 0 errores)
- CI verde en builds (backend, frontend, schema, audit, guardrails, deploy)
- CI tests: unit tests pasan, integration tests requieren DB (infraestructura pendiente)
- Prisma alineado en v6.19.2 (client + CLI)
- TypeScript pineado a ~5.9.3
- Husky hooks funcionales (pre-commit: tsc check, pre-push: lightweight)
- Zero passwords hardcodeados en código
- Zero mock data en controllers (AdminController reescrito, UploadsController retorna 501)
- PostGIS usa geography type para distancias correctas
- FleetMind worker activado con modelo gpt-4o
- Graceful shutdown completo (3 WS servers + cron + BullMQ workers)

---

## Findings pendientes por prioridad

### HIGH — Semana 1-2 (~15 dias de trabajo)

#### H1: 15 KPI services sin canonical (T2-4)
**Esfuerzo:** 3-4 dias
**Archivos clave:**
- `backend/src/services/AdvancedKPICalculationService.ts` — candidato a canonical
- `backend/src/services/kpiService.ts`
- `backend/src/services/KPICalculationService.ts`
- `backend/src/services/AdvancedKPIService.ts`
- `backend/src/services/KPIsCalculatorService.ts`
- `backend/src/services/calculateVehicleKPI.ts`
- `backend/src/services/kpiCalculator.ts`
- `backend/src/services/kpis/` (6 archivos)
- `backend/src/services/CONSOLIDACION-SERVICIOS.md` — el equipo ya documento el problema
**Plan:**
1. Designar `AdvancedKPICalculationService` como canonical
2. Migrar call sites de los otros servicios al canonical
3. Archivar los servicios deprecated (no borrar, mover a `_deprecated/`)
4. Verificar que KPI routes solo usen el canonical

#### H2: KPI routes double-mount (T2-5)
**Esfuerzo:** 1 dia
**Archivos:**
- `backend/src/routes/index.ts` — monta `/kpis-calculation` y `/kpis-temp` directamente
- `backend/src/routes/modules/kpis.routes.ts` — ya monta los mismos como sub-rutas de `/kpis`
**Plan:**
1. Eliminar mounts directos de `/kpis-calculation` y `/kpis-temp` en index.ts
2. Actualizar frontend hooks que usen `/api/kpis-calculation/` → `/api/kpis/calculation/`
3. Verificar: `grep -r "kpis-calculation\|kpis-temp" frontend/src/`

#### H3: 33+ controllers con Prisma directo (T2-6)
**Esfuerzo:** 8-12 dias (gradual)
**Diagnostico:** `grep -r "import.*prisma.*from" backend/src/controllers/ | wc -l`
**Plan:**
1. Crear regla ESLint custom o architectural test que falle si un controller importa prisma
2. Los 5 peores ofensores (por cantidad de queries directas):
   - `executiveDashboardController.ts` — 6 queries directas
   - `kpiController.ts`
   - `dataController.ts`
   - `WebfleetReportController.ts`
   - `vehiclesController.ts`
3. Para cada uno: extraer queries a su Service correspondiente
4. Enforcement: la regla ESLint previene nuevas violaciones

#### H4: God files (T2-3, T2-10)
**Esfuerzo:** 5-8 dias cada uno
**Archivos:**
- `backend/src/services/IngestionService.ts` — 3,088 lineas
- `backend/src/services/upload/UnifiedFileProcessorV2.ts` — 2,433 lineas
**Plan para IngestionService:**
1. Extraer `FileIngestionService` (scanning/validation)
2. Extraer `SessionPersistenceService` (DB writes)
3. Extraer `PostProcessingOrchestrator` (KPIs/events/violations)
4. IngestionService se convierte en facade que orquesta los 3
**Plan para UnifiedFileProcessorV2:**
1. Extraer `FileParser` (GPS/stability/rotativo parsing)
2. Extraer `SessionCorrelator` (session grouping)
3. Extraer `PostGISEnricher` (geometry updates)
4. Mover `generateDeterministicUUID` a `src/utils/`

#### H5: 298 `any`/`as any` en produccion (T2-2)
**Esfuerzo:** 3-5 dias (gradual)
**Diagnostico:**
```bash
grep -rn ": any" backend/src/services/ --include="*.ts" | wc -l
grep -rn "as any" backend/src/services/ --include="*.ts" | wc -l
```
**Plan:**
1. Reemplazar `as any` con `as unknown as TargetType` donde el tipo target es conocido
2. Reemplazar `: any` con `unknown` + type guards en boundaries
3. Foco: archivos con 3+ any primero (DataCorrelationService, AutoSessionProcessor, TimelineGenerator)
4. NO hacer bulk — archivo por archivo con verificacion

#### H6: LocalSpeedLimitService coordinate interpolation (T4-6)
**Esfuerzo:** 3-5 horas
**Archivo:** `backend/src/services/LocalSpeedLimitService.ts` (L302-315)
**Problema:** `$queryRawUnsafe` con coordenadas interpoladas como string en VALUES clause
**Plan:**
1. Reemplazar VALUES clause con `unnest($1::float[], $2::float[])` 
2. Pasar arrays de lat/lon como parametros posicionales
3. O usar `Prisma.$queryRaw` con tagged template

#### H7: GPS-less sessions aceptadas como validas (T4-7)
**Esfuerzo:** 2-4 horas
**Archivo:** `backend/src/services/AutoSessionProcessor.ts` (L393-462)
**Plan:**
1. Despues de parsear todos los archivos de un grupo, validar minimos:
   - >= 10 GPS points requeridos
   - Si GPS vacio pero stability tiene datos → log warning, crear sesion con flag `gpsAvailable: false`
2. No crear sesiones para grupos data-insuficientes
3. Emitir evento `sessionSkipped` para observabilidad

---

### MEDIUM — Mes 2 (no urgente, mejora incremental)

| # | Finding | Archivo | Esfuerzo |
|---|---------|---------|----------|
| T2-11 | Dead EnhancedAuthContext.tsx | `frontend/src/contexts/EnhancedAuthContext.tsx` | Borrar |
| T2-12 | 7 event detectors sin factory unificada | `services/EventDetector*.ts` | 1 dia |
| T2-13 | Dashboard ejecutivo metricas fabricadas | `executiveDashboardController.ts` | 2-3 dias |
| T2-14 | `require()` en controllers TS | `SessionsUploadController.ts:756` | 1-2 dias |
| T2-15 | Logger silencia endpoints auth/dashboard | `utils/logger.ts:284-295` | 30 min |
| T3-6 | OAuth JWT bypasea blocklist | `auth.routes.ts:157-169` | 2 horas |
| T3-8 | SESSION_SECRET con default weak | `config/env.ts:116` | 15 min |
| T3-9 | diagnostics.ts: new PrismaClient + global counts | `routes/diagnostics.ts` | 30 min |
| T3-10 | updateVehicle TOCTOU findUnique sin org | `vehiclesController.ts:111-128` | 10 min |
| T4-11 | GPS interpolados sin flag isInterpolated | `parsers/RobustGPSParser.ts:746-788` | 4-6h |
| T4-12 | eventosPeligrosos — YA ARREGLADO en severity.ts | — | Done |
| T5-9 | 3 WebSocket servers sin limites unificados | `index.ts:32-34` | 2-3 dias |
| T5-10 | Cron mutex in-memory, cleanup es no-op | `cron/index.ts:22-35` | 1 dia |
| T5-11 | Migration rollbacks hardcodeados en deploy | `.github/workflows/deploy.yml` | 1-2 dias |

---

## Quick wins para el proximo agente (< 30 min cada uno)

Estos se pueden cerrar inmediatamente sin riesgo:

```bash
# T2-11: Borrar dead EnhancedAuthContext
rm frontend/src/contexts/EnhancedAuthContext.tsx

# T2-15: Quitar filtro de logger que silencia auth
# En backend/src/utils/logger.ts lineas 284-295, eliminar el isCommonRequest filter

# T3-8: Quitar default de SESSION_SECRET
# En backend/src/config/env.ts linea 116, cambiar .default('...') por solo .string()

# T3-9: diagnostics.ts — usar singleton prisma + agregar orgId filter
# Reemplazar new PrismaClient() con import { prisma } from '../lib/prisma'
# Agregar where: { organizationId: req.orgId } a todos los count()

# T3-10: vehiclesController findUnique sin org
# Cambiar findUnique({ where: { id } }) por findFirst({ where: { id, organizationId } })
```

---

## Contexto tecnico para el agente

### Convenciones del proyecto
- Multi-tenant: SIEMPRE filtrar por `req.orgId` (nunca `req.user?.organizationId`)
- Auth: `authenticate` + `requireOrg` en rutas protegidas
- Prisma: schema en `prisma/schema.prisma` (raiz), client se genera en `backend/`
- Logger: `import { logger } from '../utils/logger'` — nunca console.log
- URLs frontend: `frontend/src/config/api.ts` — nunca hardcodear
- Puertos: backend 9998, frontend 5174

### Estado de CI
- Backend build: usa `node --stack-size=8192 tsc.js --noEmitOnError`
- Prisma generate: obligatorio (sin continue-on-error)
- Tests unit: pasan, pero integration requiere DB service container
- PLASMA tests: imagen `postgis/postgis:17-3.5`, necesita CREATE EXTENSION vector
- Pre-commit: tsc check (informativo, no bloquea por errores preexistentes)
- Pre-push: lightweight echo (no corre tsc — era muy lento)

### Archivos criticos
- `backend/src/routes/index.ts` — router principal (limpiado de double-mounts)
- `backend/src/routes/registry/mountReportingUploadAdminStack.ts` — stack de rutas
- `backend/src/services/AdvancedKPICalculationService.ts` — KPI canonical candidate
- `backend/src/services/AutoSessionProcessor.ts` — pipeline de ingesta principal
- `backend/src/services/PostGISGeometryService.ts` — ya usa geography type
- `backend/src/middleware/requireOrg.ts` — tiene ADMIN audit trail
- `backend/src/controllers/AdminController.ts` — reescrito con Prisma real
- `backend/src/index.ts` — boot sequence con graceful shutdown completo

### Engram memories relevantes
- `audit/forensic-v7-2026-04-01` — resultados completos de la auditoria
- `architecture/training-auditability-pipeline` — diseño del pipeline de auditabilidad Training

---

## Orden recomendado de ejecucion

1. **Quick wins** (30 min) — los 5 listados arriba
2. **H2: KPI routes double-mount** (1 dia) — simple, reduce confusion
3. **H6: LocalSpeedLimitService** (3-5h) — seguridad
4. **H7: GPS-less sessions** (2-4h) — integridad de datos
5. **H1: KPI consolidation** (3-4 dias) — el refactor mas impactante
6. **H3: Controllers → Service layer** (gradual) — empezar con los 5 peores
7. **H4: God files** (gradual) — IngestionService primero, UnifiedFileProcessor despues
8. **H5: any cleanup** (gradual) — archivo por archivo

---

*Generado post-sesion 2026-04-01. 29 findings cerrados, 24 pendientes.*
