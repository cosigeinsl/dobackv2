# AUDIT-v13-INTEGRAL — Findings

**Fecha:** 2026-04-16 | **Commit:** `a039dbfb` | **Skill:** v11.0-INTEGRAL (4 capas, 4 ejes)
**Baseline previa:** v12-FULL (2026-04-13, score 5.9/10, 0 CRITICAL / 2 HIGH open)

---

## Scope v13

Esta auditoría cubre las **capas nuevas v11.0** que v12 NO evaluó:
- Capa 2 Integración (T9), Capa 3 Datos (T10), Capa 4 Producto (T11)
- T12 Documentation & Maintainability (nuevo)
- T1 Step 7 Git Archaeology (nuevo)
- Los agentes T2-T8 no se relanzaron — sus findings de v12-FULL se heredan como baseline.

---

## Part T1 — Git Archaeology (Step 7)

### Churn Hotspots (archivos más modificados, 12 meses)

| # | Archivo | Changes | Categoría |
|---|---------|:-------:|-----------|
| 1 | .github/workflows/deploy.yml | 75 | Infra — alta volatilidad (desplegable) |
| 2 | backend/package.json | 71 | Dependencias |
| 3 | backend/src/routes/index.ts | 59 | Routing — God file router |
| 4 | prisma/schema.prisma | 58 | Schema — evolución natural |
| 5 | frontend/src/components/sessions/SessionsAndRoutesView.tsx | 43 | **God component (3,313 LOC)** |
| 6 | frontend/src/components/stability/BlackSpotsTab.tsx | 41 | **God component (1,941 LOC)** |
| 7 | frontend/src/routes.tsx | 39 | Routing |
| 8 | backend/src/services/upload/UnifiedFileProcessorV2.ts | 37 | Pipeline core |
| 9 | backend/src/services/IngestionService.ts | 35 | Pipeline core |
| 10 | frontend/src/components/Navigation.tsx | 33 | Navegación principal |

### God Files (>1,000 LOC) — 19 archivos

| Archivo | LOC | Función |
|---------|:---:|---------|
| frontend/src/services/enhancedPDFExportService.ts | **4,556** | PDF export completo |
| frontend/src/components/sessions/SessionsAndRoutesView.tsx | **3,313** | Sesiones + rutas (God component) |
| backend/src/services/speedAnalyzer.ts | **2,287** | Análisis de velocidad |
| backend/src/routes/debug.ts | **2,247** | Rutas debug (God route file) |
| backend/src/services/PDFExportService.ts | **2,246** | PDF backend |
| backend/src/services/FormacionReportService.ts | **2,102** | Reportes formación |
| backend/src/routes/ingestion.ts | **1,995** | Rutas ingesta |
| frontend/src/components/stability/BlackSpotsTab.tsx | **1,941** | Puntos negros |
| backend/src/services/EventDetectorWithGPS.ts | **1,927** | Detector eventos (CORE) |
| backend/src/controllers/ReportsController.ts | **1,895** | Reports controller (God controller) |

*RISK-02 (God files) en Risk Register v12 — NO se re-reporta. Se registra CRECIMIENTO.*
*v12 reportó 10 archivos >1,400 LOC. Ahora hay 19 archivos >1,000 LOC. La deuda creció, no decreció.*

### Bus Factor

**FINDING-T1-01: Bus factor 1 — proyecto entero**
**Severity:** HIGH | **Domain:** operations | **Action:** DESIGN | **Classification:** problema real
**Files:** todo el repositorio

**Todos los commits (895 totales) son de una sola persona** (Antonio Hermoso bajo 4+ aliases: "Antonio Hermoso" 417, "TU_NOMBRE" 291, "hermoso92" 100, "Antonio Hermoso González" 30, + root 4, Claude 4, dependabot 27).

Esto es un riesgo de continuidad operativa para un sistema en producción con clientes pagando. Si Antonio no puede trabajar 1 semana, nadie puede operar/arreglar el sistema. Sin embargo, ES UN HALLAZGO ESPERADO — DobackSoft es un producto de un solo fundador.

**Root cause:** Sistema construido por un solo fundador. Acumulación natural.
**Impacto:** Si el fundador no está disponible, el sistema no tiene mantenimiento. Riesgo empresarial alto para clientes que dependen del uptime.
**Criterio de verificación:** Al menos 1 persona adicional puede arrancar el stack + desplegar + diagnosticar un incident.

### TODO/FIXME Debt: 192 totales

Concentrados en GeofenceRuleEngine.ts (10), mapCaptureMethods.ts (13), generar-reportes-cma.ts (8). No es alarma — es deuda esperada en un sistema de esta escala.

### Tabla Git Archaeology

| Área | Archivos | Churn | TODOs | Bus factor | Categoría |
|------|:--------:|:-----:|:-----:|:----------:|-----------|
| Auth middleware | 3 | bajo | 0 | 1 (Antonio) | 🟢 Trabajo sólido |
| Ingestion pipeline | 12 | **alto** | 8 | 1 | 🟡 Deuda acumulada (churn activo) |
| Event detection | 2 | medio | 2 | 1 | 🟢 Estable (canónico documentado) |
| Routes/controllers | 20+ | **alto** | 12 | 1 | 🟡 God files (routing, reports) |
| Frontend God components | 5 | **alto** | 15 | 1 | 🔴 3,000+ LOC churning |
| Deploy/CI | 4 | **MUY alto (75)** | 0 | 1 | 🟡 Estabilizándose (CI verde) |
| Schema Prisma | 1 | alto (58) | 0 | 1 | 🟢 Evolución natural |
| Frontend navigation | 5 | medio-alto | 3 | 1 | 🟠 Fragmentado (5 componentes nav) |
| Training module | 18 | medio | 4 | 1 | 🟢 Estable post-v12 |
| PDF/Export | 3 | medio | 6 | 1 | 🔴 enhancedPDFExport 4,556 LOC |

---

## Part T9 — Functional Completeness (Capa 2 Integración)

### FINDING-T9-01: CLAUDE.md documenta UI library sprawl que NO existe en código
**Severity:** MEDIUM | **Domain:** auditability | **Action:** FIX | **Classification:** problema real
**Files:** CLAUDE.md (línea ~10), frontend/package.json

CLAUDE.md dice: "UI libs: MUI 5, Ant Design 5, Leaflet/react-leaflet, Chart.js, Recharts, D3 v7"
El SKILL.md heredó: "MUI 5 + AntD 5 + shadcn/ui — UI library sprawl conocido"

**Realidad verificada:** `rg "antd|ant-design" frontend/package.json` → 0 results. `rg "radix-ui|shadcn" frontend/package.json` → 0 results. Solo MUI está presente (**348 archivos lo importan**). AntD y shadcn/radix NO están en el proyecto.

**Root cause:** CLAUDE.md fue escrito cuando se evaluaron esas librerías pero nunca se importaron, o fueron limpiadas sin actualizar la documentación.
**Impacto:** Auditorías futuras y agentes AI toman decisiones basadas en un stack inexistente. El Risk Register v12 aceptó RISK-04 "Bundle frontend inflado (dual libs)" que probablemente no es tan grave como pensaba — hay UNA lib UI, no tres.
**Criterio de verificación:** `rg "antd|ant-design|radix-ui|shadcn" frontend/package.json` → 0 results. Actualizar CLAUDE.md.

### FINDING-T9-02: 5 componentes de navegación sin canónico claro
**Severity:** MEDIUM | **Domain:** architecture | **Action:** DESIGN | **Classification:** mejora deseable
**Files:** frontend/src/components/Navigation.tsx, DashboardNavigation.tsx, HorizontalNav.tsx, Layout/Sidebar.tsx, Sidebar.tsx

Existen 5 componentes relacionados con navegación. No es evidente cuál es el canónico, cuál es legacy, cuál usa cuál.

**Root cause:** Evolución del UI — se probaron diferentes layouts sin eliminar los anteriores.
**Impacto:** Un developer nuevo no sabe cuál editar cuando quiere agregar un menú item. Navigation.tsx parece ser el principal (33 edits en 12 meses).
**Criterio de verificación:** Solo 1-2 componentes de navegación activos. Los demás marcados como deprecated o eliminados.

### FINDING-T9-03: Feature flags dispersos en 3+ archivos de config
**Severity:** LOW | **Domain:** architecture | **Action:** REFACTOR | **Classification:** mejora deseable
**Files:** frontend/src/config/features.ts, featureFlags.ts, constants.ts

3 archivos separados para features/flags. No hay una fuente única de verdad.

### Admin Panel Coverage (tabla 15 módulos)

Basado en Navigation.tsx y routes.tsx:

| # | Módulo | Backend | Frontend | En menú? | Estado |
|---|--------|:-------:|:--------:|:--------:|--------|
| 1 | Users | ✅ | ✅ | ✅ /admin | COMPLETO |
| 2 | Organizations | ✅ | ✅ | ✅ /admin | COMPLETO |
| 3 | Vehicles | ✅ | ✅ | ✅ /admin | COMPLETO |
| 4 | Devices | ✅ | ✅ | ✅ /admin | COMPLETO |
| 5 | Ingestion | ✅ | ✅ | ✅ /ingestion | COMPLETO |
| 6 | Pipeline monitor | ✅ | ✅ | ✅ /operations | COMPLETO |
| 7 | Geofences | ✅ | ✅ | ✅ /geofences | COMPLETO |
| 8 | Alerts | ✅ | ✅ | ✅ /alerts | COMPLETO |
| 9 | Reports/PDF | ✅ | ✅ | ✅ /reports | COMPLETO |
| 10 | Training admin | ✅ | ✅ | ✅ /training/admin | COMPLETO |
| 11 | AI/FleetMind | ✅ | ✅ | ✅ /ai | COMPLETO |
| 12 | System health | ✅ | ✅ | ✅ /observability | COMPLETO |
| 13 | Backup/Maintenance | ✅ (sidecar) | ⚠️ | ❌ | **BACKEND-ONLY** |
| 14 | Audit logs | ✅ | ✅ | ✅ /training/admin/audit-log | PARCIAL (solo training) |
| 15 | Speed analysis | ✅ | ✅ | ✅ /dashboard/velocidad | COMPLETO |

**Resultado: 13/15 COMPLETO. 1 PARCIAL (audit log solo training). 1 BACKEND-ONLY (backup).**

Esto es **mucho mejor de lo esperado**. La memoria decía "~60% solo por URL directa" — eso parece obsoleto. El admin panel evolucionó significativamente.

---

## Part T10 — Data Consistency (Capa 3 Datos)

**Modo:** C (Análisis estático) — sin acceso SSH a producción. Todos los findings son `INFERENCIA:` hasta verificar con queries reales.

### Training Data Isolation — CHECK

**KPIEngine.ts** (línea 57): `type: { not: 'TRAINING' }` — ✅ FILTRA correctamente.

`INFERENCIA:` Hay **15 servicios con Session.findMany** pero solo **7 referencian TRAINING explícitamente**. Los otros 8 servicios podrían estar incluyendo training sessions en sus queries:
- UnifiedMetricsService.ts, KPIsCalculatorService.ts, CSVExportService.ts, PDFExportDataService.ts, reportService.ts, ExecutiveDashboardService.ts, PDFExportService.ts, SessionVerificationService.ts

### FINDING-T10-01: 8 servicios con Session.findMany sin filtro training verificable
**Severity:** HIGH | **Domain:** data-integrity | **Action:** FIX | **Classification:** problema real
**Mode:** Static → `INFERENCIA:` — verificar con queries reales
**Block:** B4

Hay 15 servicios que hacen `Session.findMany`. Solo 7 tienen referencia explícita a filtro `TRAINING`. Los otros 8 podrían estar mezclando datos operativos y de training en:
- KPIs de dashboard
- Exportación CSV
- Reportes PDF
- Métricas ejecutivas

**Root cause:** El fix de training isolation (v12 H-TRAIN-1) se aplicó en KPIEngine pero podría no haberse propagado a todos los servicios que consumen sesiones.
**Impacto:** Datos de training inflan KPIs operativos, reports para clientes incluyen sesiones de práctica.
**Criterio de verificación:** `rg 'Session.*findMany' backend/src/services/ -A 10 | rg 'TRAINING'` debe retornar match para CADA servicio que consume sesiones.
**Cómo verificar con certeza:** Modo A (queries directas a BD) comparando counts con/sin filtro training.

### FINDING-T10-02: Dual event detectors — drift risk entre eventCount almacenado y count real
**Severity:** MEDIUM | **Domain:** data-integrity | **Action:** FIX | **Classification:** problema real
**Mode:** Static → `INFERENCIA:`
**Block:** B2

10 servicios usan `eventCount`. Si `Session.eventCount` se almacena en un momento y después se regeneran eventos con `EventDetectorWithGPS`, el count almacenado diverge del count real en `StabilityEvent`.

**Root cause:** Dual detectors (canónico + legacy) + count almacenado vs derivado.
**Impacto:** Dashboards, PDFs y KPIs que usan Session.eventCount podrían mostrar números distintos a los reales.
**Criterio de verificación:** Query `SELECT s.id, s."eventCount", (SELECT COUNT(*) FROM "StabilityEvent" WHERE "sessionId" = s.id) FROM "Session" s WHERE ABS(s."eventCount" - (...)) > 0` debe retornar 0 rows.

---

## Part T11 — Product Experience (Capa 4 Producto)

**Modo:** Static (Opción B) — stack no está corriendo. Todos los findings son `INFERENCIA:` — no se observó runtime.

### FINDING-T11-01: 15 archivos con MUI `sx` + Tailwind `className` en el mismo componente
**Severity:** MEDIUM | **Domain:** architecture | **Action:** REFACTOR | **Classification:** mejora deseable
**Mode:** Static → `INFERENCIA:`
**Viewport affected:** ALL
**Block:** B5

15 archivos mezclan MUI `sx={}` prop con Tailwind `className=`. Esto crea conflictos de especificidad donde los estilos inline de MUI compiten con las utilities de Tailwind.

Archivos afectados: OperationalTimelinePlayer.tsx, SessionDetailPage.tsx, StudentDetailPage.tsx, GlobalFiltersBar.tsx, KioskPage.tsx, PipelineAuditPage.tsx, y 9 más.

**Root cause:** Migración parcial de MUI puro a Tailwind. No se completó.
**Impacto:** Estilos impredecibles, ~600+ `!important` en CSS confirman specificity wars activas.
**Criterio de verificación:** Para cada archivo, solo usar UN sistema de estilos (sx O className, no ambos).

### FINDING-T11-02: 8 archivos con alturas hardcoded >600px — breakage en 1366x768
**Severity:** HIGH | **Domain:** operations | **Action:** FIX | **Classification:** problema real
**Mode:** Static → `INFERENCIA:`
**Viewport affected:** 1366x768 (MacBook Pro 14" — viewport principal del cliente)
**Block:** B5

Archivos: FleetMindChat.tsx, SpeedAnalysisTab.tsx, VelocityMapWithDGTFilters.tsx, ExecutiveKPIDashboard.tsx, HeatmapView.tsx, StabilityMapWithFilters.tsx, BlackSpotsTab.tsx, SessionsSimpleView.tsx.

Estos componentes con mapas y dashboards tienen alturas en px que en viewport 1366x768 pueden hacer que el contenido inferior quede cortado o requiera scroll vertical excesivo.

**Root cause:** Desarrollo en pantalla 1920x1080. No se verificó en 1366x768.
**Criterio de verificación:** Abrir cada página en 1366x768 → todo el contenido principal visible sin scroll heroico.

### FINDING-T11-03: ~600+ `!important` en CSS — specificity war
**Severity:** MEDIUM | **Domain:** architecture | **Action:** REFACTOR | **Classification:** mejora deseable
**Files:** GlobalStyles.css (74), training-layout.css (130), DobackSoft-v2.css (202), timeline-*.css (~148)

**Root cause:** Conflictos entre estilos base, MUI theme, Tailwind utilities y CSS legacy.

---

## Part T12 — Documentation & Maintainability

### Onboarding Test (15 preguntas — ¿respondibles desde el repo?)

| # | Pregunta | Respondible? | Dónde |
|---|----------|:------------:|-------|
| Q1 | ¿Cómo arranco el sistema? | ✅ | iniciar.sh, CLAUDE.md |
| Q2 | ¿Cómo arranco tests? | ⚠️ | package.json scripts existen, falta guía de qué correr |
| Q3 | ¿Puertos backend/frontend? | ✅ | CLAUDE.md: 9998/5174 |
| Q4 | ¿Dónde está el schema Prisma? | ✅ | CLAUDE.md: prisma/schema.prisma (raíz) |
| Q5 | ¿Cómo se autentica un request? | ✅ | AGENTS.md, CLAUDE.md |
| Q6 | ¿Qué es multi-tenant y cómo se enforce? | ✅ | AGENTS.md (detallado) |
| Q7 | ¿Cómo despliego a producción? | ⚠️ | CI/CD existe pero sin runbook explícito |
| Q8 | ¿Flujo de datos ingesta → dashboard? | ✅ | docs/PIPELINE-INGESTA-PROCESAMIENTO.md |
| Q9 | ¿Dónde están los logs en prod? | ❌ | No documentado |
| Q10 | ¿Qué hacer si pipeline se bloquea? | ❌ | Sin incident playbook |
| Q11 | ¿Cómo creo un backup BD? | ⚠️ | Docker sidecar existe pero sin doc de restore |
| Q12 | ¿Cómo regenero KPIs para un vehículo? | ❌ | Hay scripts pero sin guía |
| Q13 | ¿Qué es el vehículo 11.11? | ❌ | Solo en engram (memoria AI) — NO en el repo |
| Q14 | ¿Cómo se detectan eventos de estabilidad? | ✅ | docs/PIPELINE + EventDetectorWithGPS documentado |
| Q15 | ¿Cuál es el rol de Valhalla? | ⚠️ | Mencionado en CLAUDE.md pero sin guía de troubleshooting |

**Score: 6/15 respondibles completamente, 5 parcialmente, 4 NO respondibles.**

### FINDING-T12-01: Sin runbook para producción activa
**Severity:** CRITICAL | **Domain:** operations | **Action:** FIX | **Classification:** problema real
**Block:** B7

Sistema en producción con clientes pagando. 0 documentos de tipo:
- Incident playbook (qué hacer si X falla)
- Restore procedure (cómo restaurar backup)
- Pipeline troubleshooting (qué hacer si ingesta se cuelga)
- Logs (dónde están, cómo leerlos en prod)
- KPI regeneration (scripts existen pero sin guía)

**Root cause:** Sole builder — todo el conocimiento operacional está en la cabeza de Antonio.
**Impacto:** Si Antonio no puede actuar, nadie puede operar el sistema. Un incident a las 3AM sin runbook = downtime indefinido.
**Criterio de verificación:** Existe `docs/RUNBOOK.md` con al menos: arranque stack, deploy, restore backup, pipeline stuck, log access, KPI regen.

### FINDING-T12-02: Gotcha vehículo 11.11 solo en engram — no en el repo
**Severity:** MEDIUM | **Domain:** auditability | **Action:** FIX | **Classification:** problema real
**Block:** B7

El vehículo DOBACK024 (11.11) tiene baseline SI anómalo (~0.87) y fix MIN_EPISODE_SAMPLES=5. Esta información está SOLO en engram (memoria del agente AI) — no en ningún archivo del repo.

Si la base de datos de engram se pierde, el contexto forense del vehículo 11.11 desaparece.

**Criterio de verificación:** Info del vehículo 11.11 documentada en `docs/GOTCHAS.md` o similar.

### FINDING-T12-03: CLAUDE.md tiene información errónea sobre stack UI
**Severity:** MEDIUM | **Domain:** auditability | **Action:** FIX | **Classification:** problema real
**Block:** B7

Ya cubierto en FINDING-T9-01. CLAUDE.md dice "AntD 5, shadcn/ui" pero no están en el proyecto.

### FINDING-T12-04: 0 API documentation (OpenAPI/Swagger)
**Severity:** MEDIUM | **Domain:** auditability | **Action:** DESIGN | **Classification:** mejora deseable
**Block:** B7

99 modelos Prisma, ~50+ endpoints, 0 documentación de API formal. Hay un `backend/src/openapi.json` que referencia feature flags, pero no es un spec funcional.

**Criterio de verificación:** OpenAPI spec generada desde código o manual que cubra al menos los 20 endpoints más usados.

### FINDING-T12-05: Schema Prisma con 39 comentarios para 99 modelos
**Severity:** LOW | **Domain:** auditability | **Action:** FIX | **Classification:** detalle cosmético
**Block:** B4

39 comentarios `///` para 99 modelos = ~0.4 por modelo. Un developer nuevo no puede entender las relaciones sin leer todo el schema.

---

## Findings Heredados de v12 (VERIFY)

### H-SEC-6: GLOBAL_ADMIN orgId parcial
**Status v13:** `INFERENCIA:` — No se verificó code change desde v12. **PRESUMIDO OPEN.**

### H-OPS-2: Prisma ~177 FKs sin onDelete
**Status v13:** `INFERENCIA:` — 3 training FKs resueltos en v12. ~174 pendientes. **PRESUMIDO OPEN.**

---

## Resumen de Findings v13

| Severity | Count | IDs |
|----------|:-----:|-----|
| CRITICAL | **1** | T12-01 (sin runbook producción) |
| HIGH | **3** | T1-01 (bus factor 1), T10-01 (training isolation incompleta), T11-02 (heights 1366) |
| MEDIUM | **6** | T9-01 (docs drift UI), T9-02 (5 nav components), T10-02 (eventCount drift), T11-01 (sx+className), T11-03 (!important), T12-02 (11.11 solo engram) |
| LOW | **2** | T9-03 (flags dispersos), T12-05 (schema comments) |
| DESIGN | 3 (de los anteriores) | T1-01, T9-02, T12-04 |
| **TOTAL** | **12** nuevos + 2 heredados OPEN |

---

*v13 findings document generated: 2026-04-16*
*Skill: audit-dobacksoft v11.0-INTEGRAL*
*Rúbrica: 4 ejes × 4 capas*
