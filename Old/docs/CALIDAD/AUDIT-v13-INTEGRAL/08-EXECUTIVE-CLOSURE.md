# Executive Closure — AUDIT v13-INTEGRAL

**Fecha:** 2026-04-16 | **Commit:** `a039dbfb` | **Skill:** v11.0-INTEGRAL
**Baseline:** v12-FULL (2026-04-13, score 5.9/10)
**Nuevas capas evaluadas:** Integración (T9), Datos (T10), Producto (T11), Documentation (T12), Git Archaeology (T1-7)

---

## 1. Semáforo por áreas

| Área | Estado | Score | Resumen |
|------|:------:|:-----:|---------|
| Seguridad & Multi-tenant | 🟢 | 7/10 | v12 cerró 5 CRITICALs security. 2 HIGHs pendientes (orgId parcial, FKs onDelete) |
| Ingesta & Pipeline | 🟢 | 7/10 | Pipeline documentado, reingest 34M exitoso, EventDetector canónico definido |
| Data Integrity | 🟡 | 5/10 | KPIEngine filtra training, PERO 8 servicios Session.findMany sin filtro verificable |
| Backend Architecture | 🟡 | 5/10 | 19 God files (4,556 LOC max), funcional pero frágil para cambios grandes |
| Frontend & Product | 🟡 | 5/10 | 348 archivos MUI, 15 con sx+className conflict, 8 con heights hardcoded para 1920 |
| AI & Integrations | 🟢 | 7/10 | FleetMind RAG conectado (v12), Valhalla activo, OSM 385K vías importadas |
| Testing & CI/CD | 🟢 | 7/10 | CI VERDE, deploy funcional, backup diario, 42 rutas con Zod validation |
| Operations / Infra | 🔴 | 3/10 | **SIN RUNBOOK** para producción activa. Bus factor 1. Logs sin documentar |
| Training Module | 🟢 | 7/10 | Auth separada, aislamiento mejorado v12, 13 admin pages training completas |
| Admin Panel | 🟢 | 7/10 | **13/15 módulos COMPLETOS en menú** (mejor de lo esperado, memoria obsoleta) |
| Documentation | 🟡 | 4/10 | CLAUDE.md tiene errores factuales, 0 API docs, 0 ADRs, 0 runbook, 6/15 onboarding |

---

## 2. Top 10 fortalezas reales

Cosas que están bien hechas HOY y hay que PROTEGER:

1. **Pipeline de ingesta documentado y funcional** — docs/PIPELINE-INGESTA-PROCESAMIENTO.md + reingest de 34.1M mediciones exitoso. Core del negocio sólido.
2. **EventDetectorWithGPS como canónico marcado** — decisión tomada y documentada. Legacy (StabilityEventService) identificado. No hay ambigüedad.
3. **Auth middleware chain sólida** — `authenticate + requireOrg` documentado en AGENTS.md, enforced en rutas. v12 cerró CSRF, path traversal, refresh token bypass.
4. **CI/CD verde y funcional** — deploy.yml evolucionó 75 veces pero ESTABILIZÓ. CI bloquea merges rotos.
5. **Backup automático diario** — pg_dump sidecar en docker-compose. No depende de intervención humana.
6. **Admin panel más completo de lo documentado** — 13/15 módulos accesibles desde menú. La memoria decía 40% — la realidad es ~87%.
7. **OSM road_speed_limits** — 385,774 vías de Madrid importadas. Speed analysis con datos reales, no límites estáticos.
8. **Training module con auth separada** — JWT independiente, kiosk RFID, 13 páginas admin training. Aislamiento de datos implementado en v12.
9. **Zod validation en 42 rutas críticas** — de 13 a 42 en v12. No es 100%, pero los endpoints sensibles están cubiertos.
10. **CLAUDE.md + AGENTS.md como base de conocimiento** — con errores (UI stack), pero la estructura está. Un dev nuevo puede arrancar en horas.

---

## 3. Top 10 riesgos reales

Priorizados por impacto de negocio, no por interés técnico:

1. **SIN RUNBOOK** (T12-01 CRITICAL) — Producción activa sin procedimiento documentado para ningún incident. Si algo falla a las 3AM y Antonio no responde, el sistema queda caído.
2. **Bus factor 1** (T1-01 HIGH) — 895 commits de una sola persona. Todo el conocimiento operacional está en una cabeza. Riesgo de continuidad empresarial.
3. **Training isolation incompleta** (T10-01 HIGH INFERENCIA) — KPIEngine filtra, pero 8 servicios de sesiones podrían NO filtrar. Un reporte con datos de training contamina decisiones de cliente.
4. **Heights hardcoded en viewport principal** (T11-02 HIGH INFERENCIA) — 8 componentes con mapas/dashboards en px fijo. El viewport del cliente (MacBook 14" = 1366x768) puede ver contenido cortado.
5. **CLAUDE.md con info errónea** (T9-01 MEDIUM) — Dice "AntD + shadcn/ui" que no existen. Cada agente AI, cada audit, cada onboarding usa info incorrecta como base. Efecto cascada.
6. **19 God files** (heredado RISK-02) — Creció de 10 a 19. Top: enhancedPDFExportService.ts (4,556 LOC). Cada cambio en estos archivos es un riesgo.
7. **~174 FKs Prisma sin onDelete** (heredado H-OPS-2) — Borrar un registro padre puede dejar huérfanos. Efecto cascada no controlado.
8. **GLOBAL_ADMIN orgId parcial** (heredado H-SEC-6) — Admin puede ver datos sin org scope en algunos listings.
9. **Specificity war CSS** (T11-03) — 600+ `!important`, MUI sx + Tailwind className en 15 archivos. Estilos impredecibles.
10. **Gotcha vehículo 11.11 solo en engram** (T12-02) — Contexto forense crítico que no sobrevive un reset de memoria AI.

---

## 4. Preguntas abiertas que el repositorio NO responde

1. **¿Cuál es el SLA del pipeline de ingesta?** No hay definición de cuánto downtime es aceptable ni alertas de fallo.
2. **¿Los reportes PDF para clientes deben excluir datos de training?** KPIEngine filtra, pero ¿PDFExportService y CSVExportService también?
3. **¿Qué pasa si Valhalla está caído >24h en producción?** ¿Los clientes ven datos degradados? ¿Se les avisa?
4. **¿La información de vehículo DOBACK024 (11.11) está en algún lugar fuera de engram?** Si engram se pierde, ¿cómo se reconstruye el contexto?
5. **¿Los 5 componentes de navegación son intencionales o legacy?** ¿Se está migrando a uno solo?
6. **¿Hay clientes enterprise con requerimientos de compliance/audit trail?** Eso cambiaría la prioridad de S2 (auditabilidad).
7. **¿El módulo de training se usa actualmente para decisiones sobre personas (bonus, sanciones)?** Si sí, los gaps de S2 (reconstrucción, explicabilidad) son urgentes.
8. **¿El vehículo 11.11 es el único con anomalías o hay otros?** ¿Hay un proceso de detección de anomalías por vehículo?

---

## 5. Quick wins de 1 semana

| # | Qué | Finding | Esfuerzo | Resultado |
|---|-----|---------|----------|-----------|
| 1 | Actualizar CLAUDE.md — eliminar AntD/shadcn, corregir UI stack | T9-01 | 30 min | Toda herramienta AI usa info correcta |
| 2 | Documentar gotcha vehículo 11.11 en docs/GOTCHAS.md | T12-02 | 1h | Contexto forense no depende de engram |
| 3 | Crear docs/RUNBOOK.md con 5 secciones básicas | T12-01 | 4h | Alguien más puede operar en emergencia |
| 4 | Grep 8 servicios Session.findMany → agregar filtro training | T10-01 | 3h | Datos de training no contaminan KPIs |
| 5 | Verificar heights hardcoded en 1366x768 → cambiar a vh/responsive | T11-02 | 4h | Viewport principal del cliente funciona |

**Total estimado: ~12h de trabajo = 1.5 días.**

---

## 6. Plan de 30 días

### Sprint 1 (semana 1-2)
- Quick wins 1-5 de arriba
- Verify H-SEC-6 (GLOBAL_ADMIN orgId) — si sigue OPEN, fixear
- Consolidar feature flags en un solo archivo (features.ts canónico)

### Sprint 2 (semana 3-4)
- Eliminar componentes de navegación redundantes (dejar Navigation.tsx como canónico)
- Resolver sx+className conflicts en los 15 archivos (migrar a solo Tailwind o solo MUI sx)
- Documentar top 10 endpoints API (no OpenAPI full, pero al menos README con ejemplos)
- Revisar eventCount vs StabilityEvent count para 100 sesiones sample

---

## 7. Plan de 90 días

### Mes 2
- Abordar God files — extraer enhancedPDFExportService.ts (4,556 LOC) en módulos
- Diseñar estrategia para FKs Prisma sin onDelete (~174 pendientes) — no fix-all, sino categorizar: cuáles necesitan Cascade, cuáles Restrict, cuáles SetNull
- Crear OpenAPI spec para los 20 endpoints más usados

### Mes 3
- Training auditability: si se usa para decisiones sobre personas, implementar EventSnapshot persistente + historial de Lens
- Eliminar CSS legacy (DobackSoft-v2.css, timeline-*.css) y consolidar en Tailwind
- Onboarding package: docs/GETTING-STARTED.md que cubra las 15 preguntas del onboarding test

---

## 8. Qué NO tocar todavía

1. **EventDetectorWithGPS.ts (1,927 LOC)** — Es el corazón de la detección de eventos. God file, sí, pero funciona, está documentado como canónico, y tiene fix del vehículo 11.11. Tocar esto sin tests E2E de cobertura completa es riesgo de regresión masiva.

2. **Schema Prisma (99 modelos, 58 changes)** — Evolucionó naturalmente. Las ~174 FKs sin onDelete son deuda conocida pero NO causan problemas activos (no hay operaciones de borrado masivo en producción). Arreglar sin plan puede romper cascadas existentes.

3. **Deploy pipeline (.github/workflows/deploy.yml)** — 75 cambios en 12 meses, pero ACABA de estabilizar. CI verde. Tocarlo ahora para "mejorar" podría romper lo que funciona.

---

## 9. Qué rediseñar sí o sí + Trabajo sólido vs Deuda heredada

### 9.A. Rediseños obligatorios

1. **Runbook operacional** — No es un refactor de código, es documentación de supervivencia. Sin esto, el sistema no pasa una due diligence.
2. **Training isolation propagada** — Si los 8 servicios restantes no filtran training, hay que fixearlos. No es opcional.

### 9.B. Trabajo sólido (PRESERVAR — no tocar en refactor oportunista)

| Área | Evidencia |
|------|-----------|
| Auth middleware chain | authenticate + requireOrg + AGENTS.md documentado. 5 CRITICALs security cerrados en v12 |
| Pipeline de ingesta | docs/PIPELINE documentado, UnifiedFileProcessorV2 estable, reingest 34M exitoso |
| Training module | Auth separada, 13 admin pages, aislamiento de datos implementado |
| CI/CD pipeline | 75 iteraciones pero ESTABILIZADO. CI verde. No tocar |
| Prisma schema | 99 modelos, 39 comments, evolución natural coherente |
| Backup automático | pg_dump sidecar, no depende de humano |

### 9.C. Deuda heredada / parche histórico

| Área | Evidencia | Candidata a |
|------|-----------|-------------|
| God files frontend (SessionsAndRoutesView 3,313L, BlackSpotsTab 1,941L) | Churn alto (43 y 41 edits), >1500 LOC, múltiples responsabilidades | Descomposición en 90 días |
| enhancedPDFExportService.ts (4,556 LOC) | Archivo más grande del proyecto. En FRONTEND. Lógica de export masiva | Migrar a backend o descomponer |
| CSS legacy (DobackSoft-v2.css 202 !important, timeline-*.css) | Estilos de versiones anteriores que causan specificity war | Eliminar en 90 días |
| 5 componentes de navegación | Legacy de intentos previos de UI | Consolidar a 1-2 |
| CLAUDE.md con info errónea | Escrito en un momento, nunca verificado vs estado real | Fix inmediato |

### 9.D. Responsabilidad de terceros

| Evidencia | Análisis |
|-----------|----------|
| "TU_NOMBRE" (291 commits) | Alias de git config sin configurar — es Antonio bajo otro setup (mismo email/patterns) |
| "root" (4 commits) | Commits desde servidor/container — no es una persona externa |
| "Claude" (4 commits) | AI assistant — no es un contributor humano |
| dependabot (27 commits) | Automático — dependency updates |

**No hay evidencia de contribuidores externos.** Todo el código es de Antonio. El bus factor 1 es real y total.

---

## Scores Consolidados v13

| Métrica | v12 | v13 | Delta |
|---------|:---:|:---:|:-----:|
| Score técnico (Capa 1 Código) | 5.9 | ~6.0 | +0.1 (estable, no hubo changes significativos) |
| Score Capa 2 Integración (T9) | — | **7/10** | NUEVO — admin panel mejor de lo esperado |
| Score Capa 3 Datos (T10) | — | **5/10** | NUEVO — training isolation incompleta (INFERENCIA) |
| Score Capa 4 Producto (T11) | — | **5/10** | NUEVO — responsive heights + specificity war |
| Score Documentation (T12) | — | **4/10** | NUEVO — sin runbook, 6/15 onboarding |
| CRITICALs open | 0 | **1** (T12-01 runbook) |
| HIGHs open | 2 | **5** (2 heredados + 3 nuevos) |
| **PONDERADO 4 CAPAS** | 5.9 | **~5.7** | -0.2 (las capas nuevas bajan el score por gaps previamente invisibles) |

**Interpretación:** El score BAJÓ ligeramente porque v13 evaluó capas que v12 no tocó (integración, datos, producto, docs). Los problemas estaban ahí — ahora son visibles. Eso es PROGRESO, no regresión.

---

*Executive Closure generado: 2026-04-16*
*Auditoría v13-INTEGRAL — primera ejecución con metodología v11.0*
*Siguiente paso: /remediation load docs/CALIDAD/AUDIT-v13-INTEGRAL/*
