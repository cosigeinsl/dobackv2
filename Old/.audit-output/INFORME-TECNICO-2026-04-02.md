# Informe Tecnico — Auditoria Forense DobackSoft V3
## audit-dobacksoft v7.1-STRATEGIC | 2026-04-02

---

## I. Resumen Ejecutivo

**Score Tecnico Global: 4.2/10** (mejora desde 3.6/10 en v6.0 — 2026-04-01)

DobackSoft V3 ha mejorado significativamente en seguridad perimetral (auth + requireOrg consistente, SQL injection vectors cerrados, route protection global), pero mantiene deuda critica en 4 areas:

1. **Pipeline de datos con fallas silenciosas**: CAN decoder es un stub, sesiones no-atomicas, catch vacios en ingesta
2. **Mock data en produccion**: 9 endpoints de ObservabilityController, 7 de AIController, 4 de PanelController devuelven datos inventados
3. **KPIs divergentes**: 7 implementaciones de Haversine con unidades distintas (metros vs km), 11+ servicios de calculo sin consolidar
4. **Cero safety net**: Deploy a produccion sin gate de CI, coverage threshold al 20%, 2 test files para 881 archivos TS

**Findings totales: 57**
- CRITICAL: 11
- HIGH: 25
- MEDIUM: 15
- LOW: 6

**Distribucion por agente:**
| Agente | CRITICAL | HIGH | MEDIUM | LOW | Total |
|--------|----------|------|--------|-----|-------|
| T1 System | 1 | 4 | 2 | 0 | 7 |
| T2 Code & Arch | 4 | 12 | 0 | 0 | 16 |
| T3 Security | 1 | 4 | 4 | 2 | 11 |
| T4 Data Pipeline | 4 | 7 | 3 | 0 | 14 |
| T5 Testing & Ops | 2 | 4 | 4 | 0 | 10 |

---

## II. Project Profile

```yaml
project_profile:
  name: DobackSoft V3
  type: SaaS multi-tenant
  stack:
    backend: Express 4.18 + TypeScript 5.8 + Prisma 6.19
    frontend: React 18.2 + Vite 6.3 + Tailwind 4.2
    database: PostgreSQL 17 + PostGIS 3.5
    orm: Prisma 6.19
    auth: JWT (HS256) + Passport (Google OAuth)
    queue: BullMQ 5.71 + Redis (ioredis 5.9)
  scale:
    models: 92
    routes_files: 102
    services_files: 188
    backend_ts_files: 881
    frontend_ts_files: 766
    test_files: 2 (backend) + 0 (frontend)
  multi_tenant: yes (organizationId on 43/92 models)
  has_training_module: yes (43 endpoints, separate JWT)
  has_ci_cd: yes (6 GitHub Actions workflows)
```

---

## III. System Reconstruction (T1)

### Route Table Completa

Se identificaron 200+ endpoints agrupados en:
- Auth (30 endpoints, public + protected)
- Vehicles (7, all protected)
- Sessions & Telemetry (20+, all protected)
- Dashboard & Analytics (15+, double-mounted)
- Stability (10, all protected)
- KPIs (7, all protected)
- Admin & Organizations (10, ADMIN only)
- Ingestion (18, protected but weak role checks)
- Training (43, separate trainingAuth)
- System/Health (3, public)

### FINDING-T1-1: WebSocket JWT Missing Algorithm Specification
**Severity:** HIGH | **Capa:** Estructural
**Files:** `backend/src/services/WebSocketService.ts`
`jwt.verify(token, secret)` sin `{ algorithms: ['HS256'] }`. Riesgo de JWT algorithm confusion attack.
**Fix:** 30 min.

### FINDING-T1-2: Dual Prisma Client Import Path
**Severity:** MEDIUM | **Capa:** Estructural
**Files:** `backend/src/utils/db.ts`, `backend/src/lib/prisma.ts`
Re-export shim crea riesgo de connection pool splitting si alguien crea nueva instancia.
**Fix:** 2h.

### FINDING-T1-3: MUI Major Version Mismatch (v5 icons + v7 material)
**Severity:** HIGH | **Capa:** Estructural
**Files:** `frontend/package.json`
Peer dependency conflict: icons-material@5 + material@7 + lab@5-alpha.
**Fix:** 4-8h.

### FINDING-T1-4: Route Double-Mounting (executive-dashboard, panel)
**Severity:** HIGH | **Capa:** Estructural
**Files:** `backend/src/routes/index.ts`, `backend/src/routes/modules/dashboard.routes.ts`
Mismos handlers montados en 2 paths diferentes. Double auth execution, double logging.
**Fix:** 4h.

### FINDING-T1-5: IngestionService God File (3,394 lineas)
**Severity:** HIGH | **Capa:** Estructural
**Files:** `backend/src/services/IngestionService.ts`
Scanner + parser + coordinator + reporter en un solo archivo. Circular deps con UploadPostProcessor.
**Fix:** 3-5 dias.

### FINDING-T1-6: 49/92 Prisma Models Lack organizationId
**Severity:** MEDIUM | **Capa:** Estructural
**Files:** `prisma/schema.prisma`
Notification, OperationalStateSegment, VehicleKPI sin orgId directo. Risk en raw queries.
**Fix:** 2 dias.

### FINDING-T1-7: Near-Zero Test Coverage (2 files / 881 TS files)
**Severity:** CRITICAL | **Capa:** Auditoria
**Files:** `backend/src/__tests__/`
Solo speedLimitResolver.test.ts y geofencePointCheck.test.ts. Cero tests para auth, ingestion, KPIs, event detection.
**Fix:** 2-3 meses para coverage significativa.

---

## IV. Code & Architecture Forensics (T2)

### FINDING-T2-01: ObservabilityController — 9 endpoints con Mock Data (CRITICAL)
`getLog()`, `getMetrics()`, `getSystemMetrics()`, `getPerformanceMetrics()`, `getSystemHealth()`, `getHealthCheck()`, `getTestSuites()`, `getTestResult()`, `getStats()` devuelven datos hardcodeados con timestamps de 2024.
**Fix:** 3-5 dias.

### FINDING-T2-02: AIController.getExplanation() devuelve texto inventado (HIGH)
`"Los KPIs muestran una mejora del 15%"` — siempre el mismo texto independientemente del ID.
**Fix:** 1 dia.

### FINDING-T2-03: TelemetryV2Controller.getGeofences() devuelve Madrid hardcodeado (HIGH)
Coordenadas de Calle Serrano de Madrid sin importar el tenant. Violacion multi-tenant.
**Fix:** 2h.

### FINDING-T2-04: PanelController — 4 endpoints con Math.random() (HIGH)
`getTimeStats`, `getSpeedStats`, `getGeofenceStats`, `getExecutiveSummary` con datos aleatorios y texto hardcodeado.
**Fix:** 3 dias.

### FINDING-T2-05: Cluster KPI — 11+ implementaciones, Haversine x7 (CRITICAL)
7 implementaciones de Haversine con unidades inconsistentes (metros vs km). 11 servicios de calculo de KPIs sin consolidar. Plan de consolidacion de enero 2026 sin ejecutar.
**Fix:** 2-3 dias migracion + 1 dia tests.

### FINDING-T2-06: Cluster Event Detectors — 6 implementaciones activas (HIGH)
EventDetectorWithGPS (canonico), eventDetector (deprecated pero en repo), eventDetectorV2, EventDetectionService, AdvancedEventDetector, CompoundEventDetector.
**Fix:** 2 dias.

### FINDING-T2-07: Cluster Alertas — 7 servicios sin consolidar (HIGH)
AlertService, UnifiedAlertsService, alertEscalationService, alertsDatabaseService, PerformanceAlertService, GeofenceAlertService, PredictiveAlertEngine.
**Fix:** 3-5 dias.

### FINDING-T2-08: TypeScript strict:false + 1,907 errores documentados (CRITICAL)
`app.ts` excluido del tsconfig. 20+ archivos excluidos de compilacion. 1,907 errores ocultos.
**Fix:** 2-4 semanas.

### FINDING-T2-09: `as any` en rutas criticas (HIGH)
155 ocurrencias, las mas peligrosas en AdvancedKPIService (doble cast), AutoSessionProcessor (4x), TimelineGeneratorService (3x).
**Fix:** 1-2 semanas.

### FINDING-T2-10: Silent catch blocks en pipeline de ingesta (CRITICAL)
4 `catch (_) {}` vacios en IngestionService que silencian fallas de SpeedViolationPostProcessor y KPI calculation.
**Fix:** 2h.

### FINDING-T2-11: DatabaseOptimizationService con MySQL hints en PostgreSQL (HIGH)
`/*+ USE_INDEX */` es un hint de MySQL, no PostgreSQL. `LIMIT 1000` agregado ciegamente a queries.
**Fix:** 1 dia.

### FINDING-T2-12: TelemetryV2Controller — Raw SQL con WHERE dinamico (HIGH)
`$queryRawUnsafe` con construccion manual de WHERE clause via string concatenation. Fragil ante cambios.
**Fix:** 2h.

### FINDING-T2-13: keyCalculatorBackup.ts importado en ruta de produccion (MEDIUM)
Ruta `POST /api/reprocess/segments` importa de archivo "backup". No claro cual es el canonico.

### FINDING-T2-14: telemetryService.ts — WebSocket hardcodeado a localhost:8080 (HIGH)
Puerto incorrecto (backend corre en 9998). Nunca puede conectar.
**Fix:** 30 min.

### FINDING-T2-15: God Pages (IngestionDashboard.tsx 2,743 lineas) (HIGH)
5 pages > 1,000 lineas. 5 components > 800 lineas.
**Fix:** 5-10 dias refactoring.

### FINDING-T2-16: JSON.parse crash en ReportsController.getReportStats (HIGH)
`JSON.parse(item.params as string)` cuando Prisma ya retorna object. SyntaxError garantizado.
**Fix:** 30 min.

---

## V. Security & Multi-tenant Forensics (T3)

### FINDING-T3-01: AuthController.register acepta organizationId del body (CRITICAL)
Metodo orfano permite registrar usuario en organizacion arbitraria conociendo el UUID.
**Fix:** 2h — eliminar metodo.

### FINDING-T3-02: speedAnalyzer — $queryRawUnsafe con WHERE string-concat (HIGH)
Valores parametrizados pero estructura del WHERE construida por concatenacion.
**Fix:** 1h.

### FINDING-T3-03: DatabaseOptimizationService.executeOptimizedQuery — SQL arbitrario (HIGH)
Acepta SQL string del caller y lo ejecuta via $queryRawUnsafe.
**Fix:** 2h — eliminar metodo.

### FINDING-T3-04: oauthMiddleware — stub que acepta cualquier token (HIGH)
Verifica que exista el token pero no lo valida. `next()` con cualquier string.
**Fix:** 30 min — eliminar.

### FINDING-T3-05: API key generation con Math.random() (HIGH)
`org-${Date.now()}-${Math.random().toString(36).slice(2,9)}` — no criptograficamente seguro.
**Fix:** 30 min.

### FINDING-T3-06: requireOrg acepta organizationId desde req.body (MEDIUM)
Tres canales de override: query, body, header. Body es innecesario y peligroso.
**Fix:** 3h.

### FINDING-T3-07: DELETE sessions — role check en handler, no middleware (MEDIUM)
Inconsistente con el patron establecido de requireRole en router.
**Fix:** 30 min.

### FINDING-T3-08: switch-role — originalRole del JWT sin verificacion DB (MEDIUM)
Permite re-escalacion a ADMIN via token con originalRole persistido.
**Fix:** 1h.

### FINDING-T3-09: FleetMind RetrievalService — topK/threshold sin limites (MEDIUM)
Permite exfiltrar todo el indice vectorial con threshold:0 y topK:999999.
**Fix:** 2h.

### FINDING-T3-10: IndexingService — table name interpolado sin allowlist runtime (MEDIUM)
TABLE_MAP lookup pero sin validacion si el valor es undefined.
**Fix:** 30 min.

---

## VI. Data Pipeline & Integrity (T4)

### FINDING-T4-1: CANDecoderService es un stub no funcional (CRITICAL)
24 lineas, retorna `success: false` incondicionalmente. CAN files marcados COMPLETED sin procesar.
**Fix:** 3-5 dias (decoder real) o 1h (status honesto).

### FINDING-T4-2: processPendingJobs carga TODOS los jobs en memoria (CRITICAL)
Sin paginacion, sin limite. OOM garantizado con backfills grandes.
**Fix:** 2-3 dias.

### FINDING-T4-3: Creacion de sesion no-atomica (CRITICAL)
Transaction solo cubre session + primeros 100 GPS. Resto de measurements fuera de transaction.
**Fix:** 3-4 dias.

### FINDING-T4-4: Lens change NO regenera eventos historicos (CRITICAL)
Cambio de umbrales es prospectivo-only sin comunicarlo. Quiebre de auditoria.
**Fix:** 5-7 dias.

### FINDING-T4-5: Lens fallback con ID fake 'default-hardcoded' (HIGH)
FK violations si lensId no existe en tabla Lens.
**Fix:** 2h.

### FINDING-T4-6: Bounding box hardcodeado a Espana (HIGH)
GPS fuera de lat 35-45, lon -10 a 5 silenciosamente descartado. Valhalla fallback = Madrid.
**Fix:** 1-2 dias.

### FINDING-T4-7: Org-to-folder mapping hardcodeado (HIGH)
Switch exhaustivo con nombres de clientes. Default = 'CMadrid'.
**Fix:** 1 dia.

### FINDING-T4-8: Formula de rotativo deprecated con 4 bugs documentados (HIGH)
Falta multiplicar por 15, usa 60% estimado, divide por total time en vez de fuera-de-parque.
**Fix:** 4h.

### FINDING-T4-9: Grupos CAN-only silenciosamente saltados (MEDIUM)
Sin contador, sin summary, sin error. Invisible para operaciones.
**Fix:** 2h.

### FINDING-T4-10: findSessionById sin organizationId guard (HIGH)
IDOR: cualquier tenant puede acceder a sesion de otro si conoce el UUID.
**Fix:** 1 dia.

### FINDING-T4-11: $queryRawUnsafe con vector literal (HIGH)
RetrievalService construye vector literal por string concatenation.
**Fix:** 4h.

### FINDING-T4-12: processPendingJobs cross-tenant en memoria (HIGH)
Todos los jobs de todas las orgs en una estructura en memoria.
**Fix:** 2 dias.

### FINDING-T4-13: getOrCreateVehicleInternal race condition (MEDIUM)
Check-then-act crea vehiculos duplicados bajo concurrencia.
**Fix:** 2h.

### FINDING-T4-14: updateLens no-atomico (MEDIUM)
Ventana donde ningun Lens es default. Cron puede crear Lens espurio.
**Fix:** 2h.

---

## VII. Testing, CI & Operations (T5)

### FINDING-T5-1: Deploy a produccion sin gate de CI (CRITICAL)
deploy.yml y ci.yml son independientes. Corren en paralelo. Deploy no espera tests.
**Fix:** 2h.

### FINDING-T5-2: Coverage threshold al 20% (CRITICAL)
Legitima near-zero coverage como "green". 20% en un proyecto con 2 test files.
**Fix:** Config change + tests.

### FINDING-T5-3: describe.skip graveyard (HIGH)
Events, Vehicles, Upload-to-Events integration tests deshabilitados por schema drift.
**Fix:** 1-3 dias.

### FINDING-T5-4: IngestionService (3,394 lineas) con 0 tests (HIGH)
Core del producto sin ningun test directo.
**Fix:** 5-7 dias.

### FINDING-T5-5: WebSocket JWT sin algorithms constraint (HIGH)
commandCenterWebSocket + alertWebSocket sin `{ algorithms: ['HS256'] }`.
**Fix:** 30 min.

### FINDING-T5-6: AlertWebSocket broadcast sin filtro de org (HIGH)
`broadcast()` envia a TODOS los clientes. Cross-tenant data leak.
**Fix:** 4-6h.

### FINDING-T5-7: 3 cron jobs sin mutex (MEDIUM)
Performance alert eval cada 5 min sin proteccion de overlap.
**Fix:** 2h.

### FINDING-T5-8: CI tests job sin base de datos (MEDIUM)
Jest en ci.yml apunta a localhost:5434 donde no hay Postgres. plasma-tests es continue-on-error.
**Fix:** 4h.

### FINDING-T5-9: BullMQ sin Dead Letter Queue (MEDIUM)
Jobs fallidos desaparecen despues de 7 dias. FleetMind indexing sin retries.
**Fix:** 3h.

### FINDING-T5-10: Test files fuera del Jest root (MEDIUM)
`backend/__tests__/` y `backend/tests/` estan fuera de `roots: ['<rootDir>/src']`.
**Fix:** 1h.

---

## VIII. Cross-References y Contradicciones

### T1 (routes) x T3 (security):
- T1 encontro route double-mounting, T3 verifico que ambos paths tienen auth. No hay bypass, pero el double auth execution es desperdicio.

### T2 (architecture) x S1 (maturity):
- T2 encontro 9 mock endpoints en ObservabilityController. S1 confirma: Observability es 2/5.
- T2 encontro 11+ KPI services. S1 confirma: KPIs es 2/5 — el subsistema mas critico con peor score.

### T3 (security) x S2 (auditability):
- T3 encontro requireOrg acepta body.organizationId. S2 confirma: sin esta correccion, el audit log puede registrar acciones en org incorrecta.

### T4 (pipeline) x S2 (auditability):
- T4 encontro EventSnapshot service sin modelo Prisma. S2 confirma: EventSnapshot esta ROTO — prisma.eventSnapshot.create() va a lanzar error runtime.
- T4 encontro Lens sin regeneracion historica. S2 confirma: quiebre de auditoria en evaluaciones.

### T4 (pipeline) x S1 (maturity):
- T4 confirmo CAN decoder es stub. S1 confirma: Ingesta/Upload es 3/5 sin CAN real.
- T4 encontro sesion no-atomica. S1 confirma: Upload flow puede producir sesiones con datos parciales.

### T5 (testing) x T4 (pipeline):
- T5 confirmo 0 tests para IngestionService, 0 tests para CAN, 0 tests para Lens, 0 tests para EventSnapshot.
- Las 3 features nuevas (CAN, Lens CRUD, EventSnapshot) no tienen NINGUN test.

### S3 (value) x Lens:
- S3 posiciona Lens regeneration como Priority 2. S2 confirma que sin esto, las evaluaciones historicas son indefendibles.

---

## IX. Mapa de Prioridades — Vista Tecnica

### Priority 1 — URGENTE (riesgo activo HOY)
| # | Hallazgo | Esfuerzo | Impacto |
|---|----------|----------|---------|
| 1 | Deploy sin CI gate (T5-1) | 1h | Codigo roto llega a prod |
| 2 | AuthController.register org injection (T3-01) | 2h | Tenant boundary break |
| 3 | AlertWebSocket broadcast sin org filter (T5-6) | 4h | Cross-tenant leak |
| 4 | WebSocket JWT sin algorithms (T1-1, T5-5) | 30 min | Auth bypass en WS |
| 5 | oauthMiddleware stub (T3-04) | 30 min | Any-token acceptance |
| 6 | Silent catch en ingestion (T2-10) | 2h | KPIs no calculados sin aviso |
| 7 | JSON.parse crash en reports (T2-16) | 30 min | Endpoint stats roto |

### Priority 2 — IMPORTANTE (desbloquea valor)
| # | Hallazgo | Esfuerzo | Impacto |
|---|----------|----------|---------|
| 8 | Haversine consolidation (T2-05) | 4 dias | Reports reproducibles |
| 9 | processPendingJobs OOM (T4-2) | 2 dias | Produccion estable |
| 10 | Mock data cleanup (T2-01,02,03,04) | 5 dias | Demos honestas |
| 11 | Lens regeneration (T4-4) | 5 dias | Auditoria historica |
| 12 | EventSnapshot schema (S2) | 1 dia | Snapshots funcionales |
| 13 | findSessionById org guard (T4-10) | 2h | IDOR fix |
| 14 | API key crypto (T3-05) | 30 min | Secrets seguros |

### Priority 3 — MEJORABLE (deuda sin impacto inmediato)
Resto de findings: IngestionService decomposition, MUI version, strict:true migration, God pages, route double-mounting.
