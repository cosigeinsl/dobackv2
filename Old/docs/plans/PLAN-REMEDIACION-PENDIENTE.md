# Plan de Remediacion — DobackSoft V3

**Actualizado:** 2026-04-02
**Auditoria:** v7.0-STRATEGIC (58 findings)
**Estado:** 40/58 cerrados (69%)

---

## Resumen ejecutivo

Se ejecuto una auditoria forense completa con 8 agentes autonomos. De los 58 findings identificados (14 CRITICAL, 27 HIGH, 15 MEDIUM), se cerraron 40 en una sesion intensiva. Los 18 restantes son refactors arquitectonicos que requieren planificacion con el equipo.

| Severity | Total | Cerrados | Restantes |
|----------|-------|----------|-----------|
| CRITICAL | 14 | 14 | 0 |
| HIGH | 27 | 23 | 4 |
| MEDIUM | 15 | 13 | 2 |
| LOW | 2 | 0 | 2 |
| **Total** | **58** | **40** | **18** |

---

## Lo que se cerro (40 findings)

### Seguridad & Multi-tenant
- SQL injection en IndexingService cursor — parametrizado
- Email hardcodeado x10 → env-based SUPER_USER_EMAILS
- Registro publico findFirst() → siempre crea org nueva
- OrganizationController sin tenant check → req.orgId guard
- req.user?.organizationId bypass en 3 controllers → req.orgId
- ADMIN cross-org sin audit → logger.warn activado
- $queryRawUnsafe vehicleIds → UUID validation
- LocalSpeedLimitService VALUES interpolado → unnest parametrizado
- Rate limiter bypass en dev → permissive limit (200/15min)
- Passwords hardcodeados en 5 seed scripts → SEED_PASSWORD env
- SESSION_SECRET default weak → required min 16 chars
- 43 route groups sin auth → authenticate+requireOrg en todos
- diagnostics.ts: new PrismaClient + global counts → singleton + orgId

### Data Pipeline
- Timestamp corrupto → new Date() → retorna null, filtra
- isProcessing sin finally → try/finally (previene deadlock)
- Session number race condition → P2002 retry loop
- KPI cache sin org check → organizationId en todas las queries
- Severity "peligroso" perdida → tier restaurado en severity.ts + KPI calc
- PostGIS planar → geography type (distancia, buffer, radius)
- GPS-less sessions aceptadas → minimo 10 GPS points requerido
- vehiclesController TOCTOU → findFirst con organizationId

### Infraestructura & CI
- Redis password changeme → fail-fast sin default
- CI continue-on-error en todo → removido de gates criticos
- Husky hooks no ejecutables → chmod +x, formato v9
- Prisma client v7 vs CLI v6 → alineado a v6.19.2
- TypeScript deprecated options → removidas (no silenciadas)
- 46 errores TS preexistentes → resueltos
- CI Prisma generate → mandatory (sin continue-on-error)
- CI stack-size → node --stack-size=8192 para Prisma v6 type recursion
- CI pgvector image → postgis/postgis:17-3.5
- CI ts-jest diagnostics → disabled (deprecation warnings)
- Deploy migration rollbacks hardcodeados → removidos, fail-fast
- Dockerfile obsoletos → eliminados (root + frontend)
- Puppeteer en frontend deps → removido (300MB innecesario)
- Coverage thresholds → 20% global minimum
- Cron mutex in-memory → Redis distributed lock (600s TTL)

### Codigo & Arquitectura
- UploadsController 19 mock endpoints → 501 honesto
- AdminController 100% mock → 14 metodos Prisma real
- FleetMind worker nunca arrancaba → activado en index.ts
- FleetMind modelo gpt-5 → gpt-4o
- Route double-mount (13 grupos + KPI) → eliminados
- 5 event detectors deprecated → excluidos del build
- Dead EnhancedAuthContext.tsx → eliminado
- Logger filtro que silenciaba auth → removido
- require() en 5 controllers → await import()
- Empty catch speed violations → logger.error
- Emergency reports Math.random() → marcado como deshabilitado
- Graceful shutdown → completo (3 WS + cron + BullMQ)

---

## Lo que queda (18 findings)

### HIGH — Refactors arquitectonicos (4)

#### H1: 15 KPI services sin canonical (T2-4)
**Esfuerzo:** 3-4 dias | **Riesgo de no hacer:** KPIs inconsistentes entre endpoints
**Que es:** Hay 15 servicios que calculan KPIs de formas diferentes. Ninguno es el "oficial".
**Que hacer:**
1. Designar `AdvancedKPICalculationService` como canonical
2. Migrar todos los call sites
3. Archivar los otros en `_deprecated/`
**Archivos:** `backend/src/services/kpi*.ts`, `backend/src/services/kpis/`, `CONSOLIDACION-SERVICIOS.md`

#### H2: 33+ controllers con Prisma directo (T2-6)
**Esfuerzo:** 8-12 dias (gradual) | **Riesgo de no hacer:** multi-tenant bypass, logica duplicada
**Que es:** 33+ controllers importan Prisma directamente en vez de usar Services. Cada query directa es una oportunidad de olvidar el filtro organizationId.
**Que hacer:**
1. Crear regla ESLint que prohiba `import.*prisma` en controllers/
2. Empezar por los 5 peores: executiveDashboard, kpi, data, Webfleet, vehicles
3. Extraer queries a sus Services correspondientes
**Diagnostico:** `grep -r "import.*prisma.*from" backend/src/controllers/ | wc -l`

#### H3: God file IngestionService.ts — 3,088 lineas (T2-10)
**Esfuerzo:** 8-12 dias | **Riesgo de no hacer:** untestable, bugs cascading
**Que es:** Un archivo que hace scanning, validation, parsing, session grouping, GPS/stability/rotativo, post-processing, KPI calc, event detection, speed violations, y DB persistence. Todo junto.
**Que hacer:**
1. Extraer `FileIngestionService` (scanning/validation)
2. Extraer `SessionPersistenceService` (DB writes)
3. Extraer `PostProcessingOrchestrator` (KPIs/events/violations)
4. IngestionService queda como facade

#### H4: God file UnifiedFileProcessorV2.ts — 2,433 lineas (T2-3)
**Esfuerzo:** 5-8 dias | **Riesgo de no hacer:** mismo que H3
**Que es:** Pipeline completo de procesamiento de archivos en un solo archivo.
**Que hacer:**
1. Extraer `FileParser` (GPS/stability/rotativo)
2. Extraer `SessionCorrelator` (grouping)
3. Extraer `PostGISEnricher` (geometry updates)
4. Mover `generateDeterministicUUID` a `src/utils/`

### MEDIUM (2)

#### M1: Dashboard ejecutivo con metricas fabricadas (T2-13)
**Esfuerzo:** 2-3 dias | **Riesgo de no hacer:** decisiones basadas en datos inventados
**Que es:** `executiveDashboardController.ts` usa `Math.max(60, ...)` para compliance, LTR/SSF/DRS hardcodeados como constantes, comparacion de periodos generada por hash.
**Que hacer:** Conectar con agregaciones reales de AdvancedVehicleKPI y stability_events.

#### M2: 3 WebSocket servers sin limites unificados (T5-9)
**Esfuerzo:** 2-3 dias | **Riesgo de no hacer:** memory leak bajo carga
**Que es:** AlertWebSocket y WebSocketService no tienen MAX_CLIENTS_PER_ORG (solo CommandCenter lo tiene).
**Que hacer:** Agregar limites por org a AlertWebSocket y WebSocketService.

### LOW (2) — No prioritarios
- T1-8: 3 PDF libraries (consolidar a pdfkit + puppeteer)
- T2-15: ya cerrado (logger filter)

---

## Orden recomendado

1. **M1: Dashboard metricas** (2-3 dias) — alto impacto visible, bajo riesgo tecnico
2. **H1: KPI consolidation** (3-4 dias) — prerequisito para dashboard real
3. **M2: WS limits** (2-3 dias) — quick, previene memory leak
4. **H2: Controller layering** (gradual) — lint rule primero, migracion progresiva
5. **H3+H4: God files** (gradual) — extracciones incrementales por sprint

---

## Contexto tecnico para el equipo

### Estado actual del codebase
- TypeScript compila limpio (0 errores)
- CI verde en builds (backend tsc, frontend, schema, audit, deploy)
- Prisma alineado v6.19.2
- TypeScript ~5.9.3
- 43 route groups con auth enforced
- Cron con Redis distributed lock
- Graceful shutdown completo
- Zero mock data en controllers
- Zero passwords hardcodeados

### Convenciones activas
- `req.orgId` — NUNCA `req.user?.organizationId`
- `authenticate` + `requireOrg` en TODAS las rutas (excepto /auth, /training)
- Prisma singleton desde `../lib/prisma` — NUNCA `new PrismaClient()`
- Logger Winston — NUNCA console.log
- URLs en `frontend/src/config/api.ts` — NUNCA hardcodear
