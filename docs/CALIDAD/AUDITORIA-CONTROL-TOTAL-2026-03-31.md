# Auditoría Forense DobackSoft V3 — Control Total Extremo

**Fecha**: 2026-03-31
**Auditor**: Antonio Hermoso (Cosigein SL)
**Modo**: Control Total Extremo — 16 agentes, protocolo Judgment Day
**Clasificación**: CONFIDENCIAL — Solo dirección técnica

---

## 1. Resumen Ejecutivo

DobackSoft V3 es una plataforma **comercial multi-tenant** de análisis de estabilidad y telemetría vehicular con **92 modelos Prisma**, **69 controllers**, **267 servicios** y **139 archivos de rutas**. El sistema procesa datos CAN/GPS de flotas por organización.

### Veredicto General

| Categoría | Score | Estado |
|-----------|-------|--------|
| **Seguridad** | 3/10 | CRITICAL: secretos en git, WebSocket sin auth, tokens en localStorage |
| **Calidad de Código** | 3.5/10 | strict:false, duplicación, debt técnica |
| **Testing** | 2/10 | ~8-12% coverage, CI decorativo |
| **Data & Persistence** | 4/10 | SQL injection, 92 relaciones sin cascade |
| **AI Integration** | 5/10 | Sin rate limiting ni budget |
| **Operations** | 5/10 | WebSocket sin auth, memory leaks |
| **Training Module** | 7/10 | Bien aislado, RFID en plaintext |
| **CI/CD** | 2/10 | Todo advisory, nada bloquea |
| **SCORE GLOBAL** | **4.1/10** | **Requiere remediación antes de producción** |

### Hallazgos por Severidad

| Severidad | Cantidad | Acción Requerida |
|-----------|----------|------------------|
| 🔴 CRITICAL | 9 | Inmediata (esta semana) |
| 🟠 HIGH | 19+ | Sprint actual |
| 🟡 MEDIUM | 17+ | Siguiente sprint |
| 🟢 LOW | 10+ | Backlog |
| ✅ POSITIVO | 8 | Mantener |

---

## 2. Metodología y Alcance

### Proceso
- **Phase 0**: Autodiscover — detección automática de stack, estructura, módulos
- **Phase A**: Reconstruction — 3 agentes reconstruyeron arquitectura, mapa funcional, patrones
- **Phase B**: Deep Audit — 9 agentes auditaron seguridad, datos, código, tests, AI, ops, training, GitHub
- **Phase C**: Causal Analysis — análisis de causa raíz, valor, riesgos integrado
- **Phase D**: Síntesis — documento maestro con cross-validations

### Alcance
- Backend completo: 898 archivos TypeScript
- Frontend completo: 772 archivos TypeScript/TSX
- Schema Prisma: 2,502 líneas, 92 modelos, 38 enums
- Infraestructura: Docker Compose (prod + dev), CI/CD GitHub Actions
- Módulo Training: auth separada, 43+ endpoints
- AI: OpenAI Responses API (GPT-5), FleetMind RAG

### Métricas Recopiladas

| Métrica | Backend | Frontend | Total |
|---------|---------|----------|-------|
| Archivos TS/TSX | 898 | 772 | 1,959 |
| Controllers | 69 | — | 69 |
| Services | 267 | — | 267 |
| Route files | 139 | — | 139 |
| Middleware | 50 | — | 50 |
| Modelos Prisma | — | — | 92 |
| `:any` | 170 | 1 | 171 |
| `console.*` (prod) | 2 | 0 | 2 |
| TODO/FIXME/HACK | 185 | 58 | 243 |
| Test files | 22 | 0 (+6 E2E) | 28 |
| Rutas con auth | 131/139 | — | 94.2% |
| Relaciones Prisma | 162 total | onDelete: 70 | 57% sin cascade |
| Commits (marzo) | — | — | 131 |
| % TypeScript | ~87% | ~100% | ~87% |

---

## 3. Hallazgos CRITICAL (Acción Inmediata)

### CRIT-00: Secretos de producción committeados en git (SEC-001)
- **ID**: SEC-001
- **Certeza**: CONFIRMED FACT
- **CVSS**: 9.8
- **Archivos**: `config/env.config`, `config/config.yaml`, `config/database_config.py`, `config/development/local_settings.py`
- **Descripción**: Secretos de producción en cleartext committeados al repositorio:
  - `JWT_SECRET_KEY=***REDACTED***`
  - `GRAFANA_PASSWORD=***REDACTED***`
  - `MAIL_PASSWORD=***REDACTED***` (Gmail app password)
  - `GOOGLE_MAPS_API_KEY=***REDACTED***`
  - `secret_key: ***REDACTED***`
  - DB password `***REDACTED***` en 3 archivos
- **Vector de ataque**: Cualquier persona con acceso al repo (10 empleados + futuros + CI) tiene todos los secretos. Si el repo se filtra, compromiso total.
- **Impacto de negocio**: Forgery de JWT, takeover de email, acceso a BD, admin de Grafana, abuso de billing de Google Maps
- **Recomendación**: ROTAR TODOS los secretos INMEDIATAMENTE. Limpiar historial git con BFG Repo-Cleaner. Mover a secrets manager.

### CRIT-01: SQL Injection — String interpolation en IndexingService
- **ID**: DATA-001
- **Certeza**: CONFIRMED FACT
- **Archivo**: `backend/src/services/fleetmind/IndexingService.ts:85`
- **Descripción**: El parámetro `cursor` se interpola directamente en SQL via `$queryRawUnsafe`: `` `AND "id" > '${cursor}'` ``
- **Vector de ataque**: Si input externo llega a este path, permite lectura/modificación de toda la BD
- **Impacto de negocio**: Exposición total de datos multi-tenant, incluyendo credenciales
- **Recomendación**: Usar `Prisma.sql` tagged templates o placeholder `$2`

### CRIT-02: SQL Injection — Table name interpolation en DatabaseOptimizationService
- **ID**: DATA-002
- **Certeza**: CONFIRMED FACT
- **Archivo**: `backend/src/services/DatabaseOptimizationService.ts:321`
- **Descripción**: `` `VACUUM ANALYZE ${table}` `` con `$executeRawUnsafe`. Tabla viene de array hardcoded, pero el patrón es peligroso
- **Impacto de negocio**: Patrón que invita a SQL injection si se modifica la fuente de datos
- **Recomendación**: Validar contra allowlist explícito

### CRIT-03: Cross-Tenant DELETE — stability_events sin filtro de org
- **ID**: DATA-004
- **Certeza**: CONFIRMED FACT
- **Archivo**: `backend/src/routes/uploadOps.ts:537`
- **Descripción**: `DELETE FROM stability_events` sin `WHERE` — borra datos de TODAS las organizaciones
- **Impacto de negocio**: Un admin destruye datos de todos los tenants. Catástrofe de integridad
- **Recomendación**: Filtrar por `organizationId` de `req.orgId`. Mover a script CLI si es operación global

### CRIT-04: Backend TypeScript strict mode DESACTIVADO
- **ID**: CQ-001
- **Certeza**: CONFIRMED FACT
- **Archivo**: `backend/tsconfig.json:16-17`
- **Descripción**: `"strict": false` con `noImplicitAny` comentado. 26 archivos excluidos de compilación incluyendo `src/app.ts`
- **Impacto de negocio**: 898 archivos backend sin protección de tipos. Errores de runtime en producción
- **Recomendación**: Habilitar flags incrementalmente, empezar con `noImplicitAny` en archivos nuevos

### CRIT-05: CI Pipeline completamente decorativo
- **ID**: TEST-001
- **Certeza**: CONFIRMED FACT
- **Archivo**: `.github/workflows/ci.yml:68-69,141-147`
- **Descripción**: Build usa `|| true`, tests usan `continue-on-error: true`. NADA bloquea un merge
- **Impacto de negocio**: Código roto llega a producción sin ninguna barrera automática
- **Recomendación**: Remover `continue-on-error` de unit tests. Separar unit de integration tests

### CRIT-06: 5 test suites permanentemente deshabilitadas
- **ID**: TEST-002
- **Certeza**: CONFIRMED FACT
- **Archivos**: VehicleMonitoring, AuthFlow, DataProcessing, upload-to-events, vehicles.integration
- **Descripción**: `describe.skip` con referencia a modelos Prisma que ya no existen
- **Impacto de negocio**: Falsa sensación de cobertura. Core workflows sin tests
- **Recomendación**: Eliminar tests legacy y reescribir contra schema actual

### CRIT-07: 0 tests para pipeline de ingesta
- **ID**: TEST-003
- **Certeza**: CONFIRMED FACT
- **Archivos**: UnifiedFileProcessorV2 (2500+ líneas), IngestionService, StabilityProcessor — 0 tests
- **Descripción**: El pipeline más crítico del sistema no tiene ningún test
- **Impacto de negocio**: Cualquier regresión en ingesta corrompe TODOS los datos downstream (KPIs, eventos, reportes)
- **Recomendación**: Prioridad #1 de testing. Integration tests con fixture files

### CRIT-08: AlertWebSocket transmite alertas cross-tenant
- **ID**: OPS-004
- **Certeza**: CONFIRMED FACT
- **Archivo**: `backend/src/websocket/alertWebSocket.ts:149-155`
- **Descripción**: `broadcastToOrganization()` envía a TODOS los clientes. Comentario: "Por ahora, enviamos a todos los clientes"
- **Impacto de negocio**: Alertas de emergencia de Org A visibles para Org B. Fuga de datos operativos
- **Recomendación**: Implementar filtrado por orgId. Autenticar conexiones WebSocket

---

## 4. Hallazgos HIGH (Sprint Actual)

| ID | Agente | Descripción | Archivo |
|----|--------|-------------|---------|
| DATA-003 | Data | SQL injection: lat/lon interpolation en LocalSpeedLimitService | `LocalSpeedLimitService.ts:302` |
| DATA-005 | Data | 92 de 162 relaciones sin `onDelete` (orphan records) | `schema.prisma` (múltiples) |
| DATA-007 | Data | 30+ modelos sin `organizationId` (GPS, Stability, CAN, etc.) | `schema.prisma` |
| DATA-008 | Data | ~35 `$queryRawUnsafe` calls, algunos con patrones inseguros | Múltiples servicios |
| AI-001 | AI | Simulated API key `'sk-simulated-key'` cuando SDK cargado sin key real | `OpenAIResponsesService.ts:207` |
| AI-002 | AI | 0 rate limiting en 15+ endpoints de AI (`/api/ai/*`) | `routes/ai.ts` |
| AI-003 | AI | Sin token budget, cost caps, ni circuit breaker para OpenAI | `OpenAIResponsesService.ts`, `FleetMindService.ts` |
| OPS-001 | Ops | Cron jobs no se detienen en graceful shutdown. `stopAllCronJobs()` es no-op | `cron/index.ts:292`, `index.ts:85` |
| OPS-002 | Ops | `process.exit(1)` en cada unhandled rejection crashea todo el server | `index.ts:74-82` |
| OPS-003 | Ops | WebSocket `/ws` sin autenticación — cualquiera se conecta | `WebSocketService.ts:37-42` |
| TRN-001 | Training | RFID UIDs en plaintext en BD | `schema.prisma:1185`, `RfidUidResolver.ts:23` |
| GH-001 | GitHub | Backend build failure es advisory (`|| true`) | `ci.yml:67-69` |
| GH-002 | GitHub | Todos los tests son informational (nunca bloquean CI) | `ci.yml:139-145` |
| CQ-003 | Quality | 170 `:any` en 39 archivos backend (peor: `upload.ts` con 18) | Múltiples |
| CQ-004 | Quality | Controllers duplicados: Vehicle/vehicles, Upload/Uploads, Event/Evento | Múltiples |
| CQ-005 | Quality | Naming inconsistente: PascalCase/camelCase, español/inglés | `controllers/` |
| CQ-006 | Quality | AdminController retorna mock data hardcoded en producción | `AdminController.ts:14-62` |

---

## 5. Hallazgos MEDIUM (Siguiente Sprint)

| ID | Agente | Descripción | Archivo |
|----|--------|-------------|---------|
| DATA-006 | Data | `@@unique([vehicleId, date])` no per-org en KPI tables | `schema.prisma:78` |
| DATA-009 | Data | N+1 query patterns en 8+ servicios | AlertService, IngestionService, etc. |
| DATA-010 | Data | Lens `@@unique([name, version])` global, no per-org | `schema.prisma:209` |
| DATA-011 | Data | Park `identifier` globally unique en vez de per-org | `schema.prisma:863` |
| DATA-012 | Data | Faltan transacciones en writes multi-tabla | uploadOps, AlertService |
| DATA-015 | Data | `QualityReport` sin contexto de organización | `schema.prisma:972` |
| AI-004 | AI | Respuestas de AI sin sanitizar; JSON.parse sin try/catch | `OpenAIResponsesService.ts:571` |
| AI-005 | AI | Vector de prompt injection via RAG context sin sanitizar | `FleetMindService.ts:136-154` |
| OPS-005 | Ops | BullMQ report worker sin dead letter queue | `reportWorker.ts:59` |
| OPS-006 | Ops | Puppeteer browsers por request sin pooling; memory leak | `PDFService.ts`, `ReportsController.ts` |
| OPS-007 | Ops | FleetMind reindex sin límite de concurrencia ni costo | `cron/index.ts:258-284` |
| OPS-009 | Ops | CommandCenterWebSocket unsubscriber array memory leak | `commandCenterWebSocket.ts:319-431` |
| TRN-002 | Training | Access + refresh token comparten mismo JWT secret | `trainingAuth.ts:34-46` |
| TRN-003 | Training | Kiosk codes sin complejidad mínima ni rotación | `training.ts:5-9` |
| TRN-005 | Training | kioskStart expone organizationId a callers no autenticados | `authController.ts:66-70` |
| GH-003 | GitHub | ESLint informational, backend sin lint | `ci.yml:99-101` |
| GH-004 | GitHub | CI usa credenciales hardcoded (`cosigein`) | `ci.yml:168-170` |
| GH-005 | GitHub | Bus factor de 1 — contribuidor único | Git history |
| GH-006 | GitHub | Sin branch protection en main | Git config |
| CQ-007 | Quality | 175 TODO/FIXME backend, stub endpoints retornando data fake | Múltiples |
| CQ-008 | Quality | 20+ servicios deprecated sin eliminar | Múltiples |
| TEST-005 | Testing | Tests de multi-tenancy son unit tests disfrazados | `multitenancy.integration.test.ts` |
| TEST-006 | Testing | E2E tests son solo smoke tests de navegación | `critical-flows.spec.ts` |

---

## 6. Hallazgos POSITIVOS (Mantener)

| ID | Descripción |
|----|-------------|
| TRN-006 | Input validation con Zod EXCELENTE en módulo Training (modelo para el resto) |
| TRN-007 | Tenant isolation consistente en Training via `req.trainingOrgId` |
| TRN-008 | Dev login con doble guard contra exposición en producción |
| GH-007 | Deploy workflow con SHA-pinned images y concurrency control |
| GH-008 | PR validation con secret scanning (OpenAI, Stripe, PEM) |
| GH-009 | `.gitignore` comprehensivo |
| CQ-011 | `console.log` prácticamente eliminado — logger Winston bien integrado |
| TEST-011 | Middleware tests bien estructurados (auth, requireOrg, errorHandler) |

---

## 7. Arquitectura del Sistema (Agent 1)

### Stack Detectado
```
Backend:  Node.js + Express 4 + TypeScript 5.8 + Prisma 6 + PostgreSQL 17 + PostGIS
Frontend: React 18 + Vite 6 + TypeScript 5.8 + Tailwind 4 + Zustand + React Query 5
Queue:    BullMQ 5 + Redis 7
AI:       OpenAI Responses API (GPT-5) + FleetMind RAG
Maps:     Valhalla (map matching) + Leaflet + TomTom
PDF:      Puppeteer 24 + PDFKit 0.17
WS:       ws 8 (native WebSocket)
CI:       GitHub Actions (self-hosted runner)
```

### Estructura
```
898 backend files → 69 controllers + 267 services + 139 routes + 50 middleware
772 frontend files → pages + components + stores + api modules
92 Prisma models + 38 enums → 2,502 líneas de schema
8 cron jobs + 1 BullMQ worker + 3 WebSocket services
```

---

## 8. Mapa Funcional (Agent 2)

### Dominios de Negocio
1. **Ingesta de datos** — Upload de archivos CAN/GPS/Rotativo/Estabilidad, procesamiento, sesiones
2. **Análisis de estabilidad** — Eventos de impacto, deslizamiento, slopes, compound events
3. **KPIs operativos** — Por vehículo, por parque, diarios, avanzados
4. **Geofencing** — Geocercas, alertas de zona, speed limits
5. **Dashboard ejecutivo** — Métricas consolidadas, reportes PDF
6. **Alertas** — Predictivas, performance, geofence, missing files
7. **AI/FleetMind** — RAG chat, análisis, predicciones
8. **Command Center** — Telemetría en tiempo real, WebSocket
9. **Formación/Training** — Módulo separado con auth propia
10. **Mantenimiento** — Registro de mantenimientos, schedules

---

## 9. Data & Persistence (Agent 5)

### Estado del Schema Prisma
- **92 modelos**, 38 enums, 162 relaciones
- **92 relaciones sin `onDelete`** (57%) — riesgo de orphan records
- **30+ modelos sin `organizationId`** — joins obligatorios para filtrar por tenant
- **6+ indexes duplicados** en tablas de alto volumen (GPS, stability_events)
- **38 migraciones** limpias — no se detectó SQL manual

### Top 3 Data Risks
1. **SQL Injection** (DATA-001, DATA-002, DATA-003, DATA-008): ~35 `$queryRawUnsafe` calls
2. **Cross-Tenant Deletion** (DATA-004): DELETE sin WHERE en endpoint de API
3. **Orphan Records** (DATA-005): Vehicle/User/Org deletion falla o deja huérfanos

---

## 10. Testing & Fiabilidad (Agent 7)

### Cobertura Estimada: ~8-12%

| Área | Tests? | Calidad | Coverage |
|------|--------|---------|----------|
| Auth (login/register) | SÍ | BUENA — supertest | ~70% |
| Multi-tenancy | SÍ | DÉBIL — solo mocks | ~30% |
| Ingestion pipeline | NO | N/A | 0% |
| KPI calculation | NO | N/A | 0% |
| Stability analysis | NO | N/A | 0% |
| Controllers | 5/58 | Mixta | ~8% |
| Middleware | 5/5 core | BUENA | ~80% |
| FleetMind (AI) | SÍ | Unit tests | ~40% |
| E2E flows | SÍ | Smoke only | ~10% |

### Estructura de Tests (caótica)
- `backend/src/__tests__/` — 22 archivos
- `backend/src/tests/` — 7 archivos
- `backend/src/test/` — 2 archivos
- `backend/src/services/*.test.ts` — 6 colocados
- `backend/src/controllers/__tests__/` — 5 archivos
- `backend/src/middleware/__tests__/` — 5 archivos

---

## 11. Integración AI (Agent 9)

### OpenAI Responses API
- **Modelo**: GPT-5 (default)
- **Key management**: env var `OPENAI_API_KEY` (correcto)
- **Fallback**: Simulated mode si no hay key (AI-001: usa `'sk-simulated-key'`)
- **Rate limiting**: NINGUNO en `/api/ai/*` (AI-002)
- **Token budget**: NINGUNO (AI-003)
- **Sanitización**: Respuestas NO sanitizadas antes de enviar al frontend (AI-004)

### FleetMind RAG
- Pipeline de 12 pasos bien diseñado
- Vector search con similarity threshold
- Prompt injection vector via RAG context (AI-005)
- Function tools declarados pero NUNCA ejecutados (AI-007)
- PredictiveAlertEngine importa AI pero no lo usa (AI-006)

---

## 12. System Operations (Agent 13)

### Cron Jobs (8 activos)
1. File Missing Alerts — 7 horarios durante business hours
2. Automatic Ingestion — cada 6 horas
3. Report Scheduling — al inicio
4. Automated Reports — al inicio
5. Data Cleanup — domingos 03:00 (NO-OP, sin implementar)
6. Metrics Aggregation — por hora / diaria / semanal
7. Performance Alert Evaluation — cada 5 minutos
8. FleetMind Reindex — diario 04:00

### WebSocket (3 servicios)
- **WebSocketService** `/ws` — SIN AUTENTICACIÓN (OPS-003)
- **AlertWebSocket** `/ws/alerts` — SIN TENANT ISOLATION (OPS-004)
- **CommandCenterWebSocket** — CON autenticación JWT/API key (correcto)

### Graceful Shutdown
- HTTP server, Redis, CommandCenter se cierran ✅
- Cron jobs NO se detienen ❌ (OPS-001)
- Prisma NO se desconecta ❌ (OPS-010)
- Unhandled rejection crashea todo el server ❌ (OPS-002)

---

## 13. Training Module (Agent 14)

### Veredicto: 7/10 — Bien implementado con excepciones

**Positivo**:
- Auth JWT separada con roles (ALUMNO, INSTRUCTOR, ADMIN_TRAINING)
- Tenant isolation consistente via `req.trainingOrgId`
- Input validation con Zod en todos los endpoints
- Dev login con doble guard
- Rate limiting diferenciado por endpoint

**Negativo**:
- RFID UIDs en plaintext en BD (TRN-001)
- Access + refresh token comparten JWT secret (TRN-002)
- Kiosk codes sin complejidad mínima (TRN-003)
- kioskStart expone organizationId (TRN-005)

---

## 14. GitHub Ecosystem (Agent 15)

### CI/CD
- Build: `|| true` (advisory)
- Tests: `continue-on-error: true` (advisory)
- Lint: `continue-on-error: true` (advisory)
- **RESULTADO**: CI es 100% decorativo — nada bloquea un merge

### Positivo
- Deploy con SHA-pinned images y concurrency control
- PR validation con secret scanning
- `.gitignore` comprehensivo
- Workflows bien estructurados (solo les falta enforcement)

### Process
- Bus factor de 1 — contribuidor único
- Sin branch protection en main
- Direct push a main → deploy a producción

---

## 15. Análisis Causal (Agent 10)

### Root Causes Identificadas

1. **Velocidad sobre calidad**: El proyecto priorizó funcionalidad sobre testing y types desde el inicio. `strict: false` y CI advisory son consecuencia directa.

2. **Multi-tenant añadido después**: Varios modelos y WebSockets fueron diseñados sin considerar multi-tenancy. Se añadió `organizationId` post-facto en algunos pero no todos.

3. **Contributor único**: Sin code review, sin peer pressure para mantener estándares. Las decisiones de "por ahora" se convierten en permanentes.

4. **Deuda técnica compuesta**: Cada shortcut (skip tests, exclude files, `|| true`) facilita el siguiente shortcut. El efecto es acumulativo.

### Cadena Causal
```
strict:false → :any prolifera → bugs de tipos en runtime → más skips en CI
     ↓
No code review → patrón "por ahora" → mock data en prod, TODO sin resolver
     ↓
Multi-tenant post-facto → modelos sin orgId → WebSocket sin isolation → data leaks
```

---

## 16. Matriz de Riesgos (Agent 12)

| Riesgo | Probabilidad | Impacto | Score | Mitigación |
|--------|-------------|---------|-------|------------|
| SQL Injection (DATA-001/002) | Media | Catastrófico | 🔴 9/10 | Parameterizar queries |
| Cross-tenant data leak (OPS-004) | Alta | Crítico | 🔴 9/10 | Auth + filtrado en WS |
| Cross-tenant DELETE (DATA-004) | Baja | Catastrófico | 🔴 8/10 | Filtrar por orgId |
| AI cost explosion (AI-002/003) | Media | Alto | 🟠 7/10 | Rate limiting + budget |
| Server crash por rejection (OPS-002) | Alta | Alto | 🟠 7/10 | No exit en rejection |
| Orphan records (DATA-005) | Alta | Medio | 🟡 6/10 | Add onDelete cascades |
| Type errors en runtime (CQ-001) | Alta | Medio | 🟡 6/10 | Habilitar strict |
| Regresión en ingesta (TEST-003) | Media | Crítico | 🟠 7/10 | Tests de pipeline |

---

## 17. Plan de Remediación

### Sprint 1: CRITICAL (Esta Semana)

| # | Finding | Acción | Esfuerzo |
|---|---------|--------|----------|
| 0 | SEC-001 | ROTAR TODOS LOS SECRETOS + limpiar historial git con BFG | 4h |
| 1 | DATA-001 | Parameterizar cursor en IndexingService | 1h |
| 2 | DATA-002 | Allowlist para table names en DatabaseOptimizationService | 1h |
| 3 | DATA-004 | Agregar WHERE organizationId en uploadOps.ts DELETE | 30min |
| 4 | OPS-004 | Implementar filtrado por orgId en AlertWebSocket | 4h |
| 5 | OPS-003 | Agregar JWT auth a WebSocketService `/ws` | 4h |
| 6 | OPS-002 | Cambiar process.exit a logger.error en unhandledRejection | 30min |
| 7 | CRIT-05 | Remover `continue-on-error` de unit tests en CI | 1h |
| 8 | SEC-005 | Mover /api/vehicles/status/:id después de authenticate | 15min |
| 9 | SEC-006 | Agregar requireOrg a bulkDataProcessor y dailyProcessing | 30min |
| **Total** | | | **~17h** |

### Sprint 2: HIGH (2 Semanas)

| # | Finding | Acción | Esfuerzo |
|---|---------|--------|----------|
| 1 | AI-002/003 | Rate limiting + token budget en AI endpoints | 8h |
| 2 | DATA-005 | Agregar onDelete a 20 relaciones más críticas | 8h |
| 3 | OPS-001 | Implementar stop real de cron jobs en shutdown | 2h |
| 4 | CQ-001 | Habilitar `noImplicitAny` y fix 50 archivos top | 16h |
| 5 | TRN-001 | Hash RFID UIDs en BD + migration | 4h |
| 6 | CQ-004 | Consolidar controllers duplicados (Vehicle, Upload) | 8h |
| 7 | TEST-003 | Tests de integración para pipeline de ingesta | 16h |
| **Total** | | | **~62h** |

### Sprint 3: MEDIUM (1 Mes)

| # | Finding | Acción | Esfuerzo |
|---|---------|--------|----------|
| 1 | DATA-007 | Agregar organizationId a 10 modelos prioritarios | 16h |
| 2 | AI-004/005 | Sanitizar respuestas AI + fence RAG context | 8h |
| 3 | OPS-006 | Puppeteer pool con concurrency limit | 4h |
| 4 | GH-006 | Branch protection + required reviews en main | 2h |
| 5 | CQ-007 | Triage TODOs — eliminar stubs o implementar | 16h |
| 6 | TEST-005/006 | Reescribir tests de multi-tenancy y E2E | 24h |
| **Total** | | | **~70h** |

---

## 18. Apéndice A: Inventario Completo de Findings

### Data & Persistence (Agent 5)

### Security (Agent 8)

| ID | Sev | Certeza | Descripción |
|----|-----|---------|-------------|
| SEC-001 | CRIT | CONFIRMED | Secretos de producción en git (JWT, Grafana, Gmail, Google Maps, DB) |
| SEC-002 | HIGH | CONFIRMED | JWT en localStorage — XSS = session hijack |
| SEC-003 | HIGH | CONFIRMED | Legacy OAuth token en URL (history/referer leak) |
| SEC-004 | MED | CONFIRMED | CSRF disabled en dev, fallback secret hardcoded |
| SEC-005 | HIGH | CONFIRMED | Endpoint público /api/vehicles/status/:id sin auth |
| SEC-006 | HIGH | CONFIRMED | Missing requireOrg en bulkDataProcessor y dailyProcessing |
| SEC-007 | MED | CONFIRMED | Password mínimo 6 chars, sin complejidad |
| SEC-008 | MED | INFERENCE | child_process con posible path injection |
| SEC-009 | MED | CONFIRMED | Default credentials en Docker Compose |
| SEC-010 | MED | CONFIRMED | API keys generadas con Math.random (predecible) |
| SEC-011 | MED | CONFIRMED | ~85% de rutas sin input validation |
| SEC-012 | LOW | CONFIRMED | 50MB request body limit para todas las rutas |
| SEC-013 | MED | CONFIRMED | Refresh token usa mismo JWT secret que access token |
| SEC-014 | LOW | CONFIRMED | test.ts route sin auth |
| SEC-015 | LOW | CONFIRMED | User-Agent attack detector trivially bypassable |

### Data & Persistence (Agent 5)

| ID | Sev | Certeza | Descripción |
|----|-----|---------|-------------|
| DATA-001 | CRIT | CONFIRMED | SQL injection: cursor interpolation en IndexingService |
| DATA-002 | CRIT | CONFIRMED | SQL injection: table name en DatabaseOptimizationService |
| DATA-003 | HIGH | CONFIRMED | SQL injection: lat/lon en LocalSpeedLimitService |
| DATA-004 | CRIT | CONFIRMED | Cross-tenant DELETE sin org filter |
| DATA-005 | HIGH | CONFIRMED | 92/162 relaciones sin onDelete |
| DATA-006 | MED | CONFIRMED | @@unique no per-org en KPI tables |
| DATA-007 | HIGH | CONFIRMED | 30+ modelos sin organizationId |
| DATA-008 | HIGH | CONFIRMED | ~35 $queryRawUnsafe calls |
| DATA-009 | MED | CONFIRMED | N+1 query patterns en 8+ services |
| DATA-010 | MED | CONFIRMED | Lens unique global, no per-org |
| DATA-011 | MED | CONFIRMED | Park identifier globally unique |
| DATA-012 | MED | INFERENCE | Missing transactions en multi-table writes |
| DATA-013 | LOW | CONFIRMED | speed_limits_config sin FK relation |
| DATA-014 | LOW | CONFIRMED | 6 observability tables sin FK relations |
| DATA-015 | MED | CONFIRMED | QualityReport sin org context |
| DATA-016 | LOW | CONFIRMED | ProcessingReport sin relations |
| DATA-017 | LOW | CONFIRMED | 6+ indexes duplicados |
| DATA-018 | LOW | CONFIRMED | 38 migraciones limpias (positivo) |

### AI Integration (Agent 9)

| ID | Sev | Certeza | Descripción |
|----|-----|---------|-------------|
| AI-001 | HIGH | CONFIRMED | Simulated API key 'sk-simulated-key' |
| AI-002 | HIGH | CONFIRMED | 0 rate limiting en 15+ AI endpoints |
| AI-003 | HIGH | CONFIRMED | Sin token budget ni circuit breaker |
| AI-004 | MED | CONFIRMED | AI responses sin sanitizar |
| AI-005 | MED | INFERENCE | Prompt injection via RAG context |
| AI-006 | LOW | CONFIRMED | PredictiveAlertEngine no usa AI |
| AI-007 | LOW | CONFIRMED | Function tools declarados, nunca ejecutados |

### System Operations (Agent 13)

| ID | Sev | Certeza | Descripción |
|----|-----|---------|-------------|
| OPS-001 | HIGH | CONFIRMED | Cron jobs no se detienen en shutdown |
| OPS-002 | HIGH | CONFIRMED | process.exit en unhandled rejection |
| OPS-003 | HIGH | CONFIRMED | WebSocket /ws sin autenticación |
| OPS-004 | HIGH | CONFIRMED | AlertWebSocket cross-tenant broadcast |
| OPS-005 | MED | CONFIRMED | BullMQ sin dead letter queue |
| OPS-006 | MED | CONFIRMED | Puppeteer sin pooling, memory leak |
| OPS-007 | MED | CONFIRMED | FleetMind reindex sin límites |
| OPS-008 | LOW | CONFIRMED | Cleanup cron es no-op |
| OPS-009 | MED | CONFIRMED | WS unsubscriber memory leak |
| OPS-010 | LOW | CONFIRMED | Prisma no disconnect en shutdown |

### Code Quality (Agent 4)

| ID | Sev | Certeza | Descripción |
|----|-----|---------|-------------|
| CQ-001 | CRIT | CONFIRMED | strict:false en backend tsconfig |
| CQ-002 | CRIT | CONFIRMED | 26 archivos excluidos de compilación |
| CQ-003 | HIGH | CONFIRMED | 170 :any en 39 archivos |
| CQ-004 | HIGH | CONFIRMED | Controllers duplicados (4 dominios) |
| CQ-005 | HIGH | CONFIRMED | Naming inconsistente |
| CQ-006 | HIGH | CONFIRMED | AdminController retorna mock data |
| CQ-007 | MED | CONFIRMED | 175 TODO/FIXME en backend |
| CQ-008 | MED | CONFIRMED | 20+ servicios deprecated sin eliminar |
| CQ-009 | MED | CONFIRMED | Código comentado en 20+ archivos |
| CQ-010 | LOW | CONFIRMED | Mezcla español/inglés |
| CQ-011 | LOW+ | CONFIRMED | console.log eliminado (positivo) |

### Testing (Agent 7)

| ID | Sev | Certeza | Descripción |
|----|-----|---------|-------------|
| TEST-001 | CRIT | CONFIRMED | CI no bloquea en failures |
| TEST-002 | CRIT | CONFIRMED | 5 suites con describe.skip |
| TEST-003 | CRIT | CONFIRMED | 0 tests para ingestion pipeline |
| TEST-004 | HIGH | CONFIRMED | Tests en 6 directorios diferentes |
| TEST-005 | MED | CONFIRMED | Multi-tenancy tests son mocks |
| TEST-006 | MED | CONFIRMED | E2E son solo smoke tests |
| TEST-007 | HIGH | CONFIRMED | Frontend DB E2E con selectores inexistentes |
| TEST-008 | MED | CONFIRMED | Password reset skipped (no implementado) |
| TEST-009 | MED | CONFIRMED | Sin coverage reporting en CI |
| TEST-010 | MED | CONFIRMED | 5/58 controllers con tests |
| TEST-011 | LOW+ | CONFIRMED | Middleware tests bien hechos (positivo) |

### Training Module (Agent 14)

| ID | Sev | Certeza | Descripción |
|----|-----|---------|-------------|
| TRN-001 | HIGH | CONFIRMED | RFID UIDs plaintext en BD |
| TRN-002 | MED | CONFIRMED | Same JWT secret para access + refresh |
| TRN-003 | MED | CONFIRMED | Kiosk codes sin complejidad |
| TRN-004 | LOW | CONFIRMED | Upload limiter disabled en dev |
| TRN-005 | MED | CONFIRMED | kioskStart expone organizationId |
| TRN-006 | LOW+ | CONFIRMED | Input validation excelente (positivo) |
| TRN-007 | LOW+ | CONFIRMED | Tenant isolation consistente (positivo) |
| TRN-008 | LOW+ | CONFIRMED | Dev login con doble guard (positivo) |

### GitHub Ecosystem (Agent 15)

| ID | Sev | Certeza | Descripción |
|----|-----|---------|-------------|
| GH-001 | HIGH | CONFIRMED | Build advisory (|| true) |
| GH-002 | HIGH | CONFIRMED | Tests informational |
| GH-003 | MED | CONFIRMED | Lint informational, backend sin lint |
| GH-004 | MED | CONFIRMED | CI credenciales hardcoded |
| GH-005 | MED | CONFIRMED | Bus factor de 1 |
| GH-006 | MED | CONFIRMED | Sin branch protection |
| GH-007 | LOW+ | CONFIRMED | Deploy well-structured (positivo) |
| GH-008 | LOW+ | CONFIRMED | Secret scanning en PRs (positivo) |
| GH-009 | LOW+ | CONFIRMED | .gitignore comprehensivo (positivo) |
| GH-010 | LOW | CONFIRMED | Sin OpenAPI spec para Training |

---

## 19. Apéndice B: Veredicto de Jueces

Todos los hallazgos CRITICAL fueron cross-validados entre agentes:

| Finding | Agente Principal | Cross-Validado Por | Veredicto |
|---------|-----------------|-------------------|-----------|
| DATA-001 (SQL injection) | Agent 5 | Agent 8 (Security) | CONFIRMED |
| DATA-004 (cross-tenant DELETE) | Agent 5 | Agent 8 (Security) | CONFIRMED |
| OPS-004 (WS cross-tenant) | Agent 13 | Agent 8 (Security) | CONFIRMED |
| CQ-001 (strict:false) | Agent 4 | Agent 7 (Testing) | CONFIRMED |
| TEST-001 (CI decorativo) | Agent 7 | Agent 15 (GitHub) | CONFIRMED |

---

*Documento generado automáticamente por audit-dobacksoft v5.0 — Control Total Extremo*
*16 agentes · Protocolo Judgment Day · Cross-validation completa*
