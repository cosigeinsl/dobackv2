# AUDIT-v14-FULL — Executive Closure

**Fecha:** 2026-04-16 | **Commit:** `3e7c6c73` | **Score:** 5.4/10
**Auditoría anterior:** v13-INTEGRAL (5.9/10 heredado de v12)
**Metodología:** v11.0-INTEGRAL (4 capas, 16 agentes, Judgment Day, 4 ejes)

---

## 1. Semáforo por Áreas

| Área | Score | Estado | Blocking Issue |
|------|:-----:|:------:|----------------|
| Seguridad | 7/10 | 🟢 | Multi-tenant sólido. ADMIN audit gap (MEDIUM). |
| Ingesta | 5/10 | 🟡 | Pipeline funcional pero ingestion.ts es monolito 2K LOC. forceRescan sin lock. |
| Data Integrity | 3/10 | 🔴 | TRAINING contamination en 7+ servicios. Dual speed-check diverge. Math.random KPI. |
| Backend | 6/10 | 🟡 | `: any` bajó a 9. Fat routes con lógica de negocio. 3 KPI layers deprecated activos. |
| Frontend | 5/10 | 🟡 | AuthContext race condition. God components. Cache invalidation rota. |
| AI/FleetMind | 7/10 | 🟢 | CostGuard + AIUsageLog. Prompt injection no bloqueada. GPS coords a OpenAI. |
| Testing/CI | 3/10 | 🔴 | Integration tests skip silencioso. Coverage 15%/30%. Zero E2E. |
| Operations | 4/10 | 🔴 | Docker 7GB en 2GB VPS. Backup sin alerting. Sin monitoring. |
| Training | 8/10 | 🟢 | Auth separada verificada. Schema clean. 2 filtros TRAINING faltantes (legacy). |
| Admin Panel | 4/10 | 🔴 | handleDeleteVehicle FAKE. 8 URL-only routes. Pipeline monitoring sin menú. |
| Documentation | 7/10 | 🟢 | 16 ADRs. Runbook. GOTCHAS. Onboarding 8/15. OpenAPI skeleton exists. |

---

## 2. Top 10 Fortalezas Reales

1. **Multi-tenant isolation sólido** — `authenticate` + `requireOrg` en 794/802 endpoints. `req.orgId` es la única fuente de verdad. T3 verificó chain completa. Cero IDOR encontrados.

2. **Training module completamente aislado** — JWT separado (`TRAINING_JWT_SECRET`), middleware separado (`trainingAuth`), 43 endpoints protegidos. RFID UID hasheado SHA-256. T8 pasó clean.

3. **16 ADRs documentados** — Decisiones arquitectónicas desde Prisma ORM hasta JWT httpOnly, pasando por Valhalla y experimental detector elimination. Excelente para un solo developer.

4. **Type safety mejorada drásticamente** — `: any` de 1,151 ocurrencias (v11) a **9** en producción. `strictNullChecks` ON. Limpieza masiva.

5. **Rule versioning real (Lens)** — `LensVersioningService.ts` con `lensId` en 51 referencias. Se puede trazar qué regla produjo qué resultado. Raro en sistemas de esta escala.

6. **AI cost control production-ready** — CostGuard (50 req/hr org, 20 user, $10/día), AIUsageLog persiste tokens, 30s timeout con AbortController, embeddings con exponential backoff.

7. **Event detection canónico documentado** — `EventDetectorWithGPS` es la fuente única. Dual detector eliminado. GOTCHAS.md documenta la regla.

8. **Runbook + incident playbooks** — `docs/RUNBOOK.md` (8 secciones operativas) + `RECUPERACION-INCIDENTES.md` (5 escenarios con comandos CLI reales).

9. **802 endpoints, 794 protegidos** — Solo 8 endpoints públicos (health + auth). Route consolidation en progreso (17 modules). CORS restrictivo.

10. **Ingestion pipeline funcional** — FTP → parse → sessions → events → KPIs funciona end-to-end. Redis mutex para concurrencia. Hash-based dedup evita reproceso.

---

## 3. Top 10 Riesgos Reales

1. **KPI contamination por TRAINING sessions** (T10-01, T4-03, T10-02, T10-04) — 7 servicios sirven datos mezclados a clientes pagando. PDFs, dashboard, claves operacionales contaminados. Impacto: decisiones de flota basadas en datos incorrectos.

2. **Docker mem_limits 7GB en VPS 2GB** (T5-01) — Root cause de OOM events documentados. Valhalla declara 4GB solo. Un restart de Valhalla puede tumbar todo el stack.

3. **Admin delete vehicle es FAKE** (T9-01) — `setTimeout(500)` sin API call. Admin cree que borró, vehículo sigue en BD. Erosiona confianza en el panel.

4. **Integration tests no corren en CI** (T5-02) — `continue-on-error: true` + `if: false`. Regresiones en KPI, auth, ingestion llegan a producción sin detectar.

5. **forceRescan sin Redis lock** (T4-02) — Race condition con scan automático. Window de data loss: jobs PROCESSING eliminados mid-flight.

6. **AuthContext triple refresh-profile** (T6-01) — 3 POST concurrentes en cada page load. Race condition: último setState gana, puede revertir datos frescos.

7. **Dual speed-check diverge** (T10-03) — KPIs usan límites estáticos hardcoded (80km/h). Speed analysis usa OSM/Valhalla reales. Dashboard y reportes dan números diferentes para la misma ruta.

8. **Math.random() como KPI de producción** (T10-07) — `avgResponseTime` es un random 20-30 cada request. Decisiones de SLA basadas en ruido.

9. **Bus factor 1** (RISK-06) — 902 commits, 1 persona. Mitigado con 16 ADRs + runbook + GOTCHAS, pero sigue siendo riesgo empresarial alto.

10. **Coverage thresholds decorativos** (T5-03) — 15% branches, 30% lines. CI verde no significa código correcto.

---

## 4. Preguntas Abiertas que el Repositorio No Responde

1. **¿Cuál es el SLA del pipeline?** — No hay documentación de "las sesiones deben procesarse en X horas". ¿Cuánto delay es aceptable para los clientes?

2. **¿Los clientes ven los PDFs con datos de training?** — kpiCalculator contamination existe en código. ¿Algún cliente ha reportado números "raros" en sus reportes?

3. **¿Se usa CAN live-streaming o solo file-based?** — WebSocket handler tiene TODO stub para CAN. ¿Es feature vendida o planificada?

4. **¿Qué pasa si Valhalla no arranca en 600s?** — El start_period es 600s. Si OSM data de Madrid es corrupta, ¿hay fallback documentado?

5. **¿El avgResponseTime se muestra en algún dashboard visible al cliente?** — Si es solo interno, el Math.random es cosmético. Si es visible al cliente, es un problema de credibilidad.

6. **¿Cuántas organizaciones activas hay hoy?** — T4-01 (all-orgs-in-memory) importa más con 50 orgs que con 3.

7. **¿PanelController (/panel) se usa en producción?** — Si es legacy sin tráfico, el TRAINING leak es irrelevante.

---

## 5. Quick Wins de 1 Semana

| # | Fix | Finding | Esfuerzo | Resultado |
|---|-----|---------|----------|-----------|
| 1 | Docker mem_limits reducir | T5-01 | 30min | Elimina OOM events |
| 2 | TRAINING filter en 7 servicios | T10-01 + 5 more | 2h total | KPIs correctos para todos los clientes |
| 3 | UnifiedAdmin delete → API real | T9-01 | 1h | Admin panel funciona de verdad |
| 4 | forceRescan acquire lock | T4-02 | 30min | Elimina data loss window |
| 5 | avgResponseTime → null/"N/A" | T10-07 | 15min | No más KPIs inventados |
| 6 | EventsSummaryTab responsive | T11-01 | 15min | Usable en laptop 14" |
| 7 | Auth guard extraction | T2-02 | 1h | 10 copy-pastes → 1 middleware |
| 8 | Block prompt injection | T7-01 | 30min | Defense in depth |

**Total: ~6h → cierra 1 CRITICAL + 7 HIGHs + 2 MEDIUMs**

---

## 6. Plan de 30 Días

**Semana 1:** Quick wins (items 1-8 arriba). Deploy. Verify.

**Semana 2:** AuthContext triple-refresh fix (T6-01). Integration tests fix en CI (T5-02 — Docker PostgreSQL service). Coverage thresholds subir a 40/60 (T5-03).

**Semana 3:** Speed-check convergence decision (T10-03 — decidir si KPIs usan OSM o estático). Deprecated KPI layers cleanup (T2-04). React Query keys standardization (T6-03).

**Semana 4:** Verify Sprint 1. Delta report. Risk Register update.

---

## 7. Plan de 90 Días

**Mes 1:** Sprint 1 + 2 del Closure Plan. 17 + 14 findings cerrados.

**Mes 2:** ingestion.ts refactor (T2-01 — extraer IngestionController/Service). SessionsAndRoutesView split (T6-02). Nav consolidation (T11-04).

**Mes 3:** API docs top 20 endpoints (T12-04). Guardrails enforcement (T5-06). MUI+Tailwind !important cleanup (T11-05). Raise coverage paths críticos al 60%.

**Target mes 3:** Score técnico 7.0/10 (vs 5.4 actual). 0 CRITICAL, 0 HIGH, ≤10 MEDIUM open.

---

## 8. Qué NO Tocar Todavía

1. **SessionsAndRoutesView.tsx (3,313 LOC)** — Es un god component, sí. Pero es el componente más churned (44 changes). Tocarlo sin tests es garantía de regresión. Primero: subir coverage, agregar E2E para el dashboard, DESPUÉS split.

2. **Prisma schema (98 models)** — La deuda de comments (46/115) no justifica un sprint de documentación ahora. Los modelos tienen nombres descriptivos y relaciones visibles.

3. **UI library consolidation (MUI + Tailwind)** — 3,567 `sx=` across 250 files. No se migra a Tailwind-only en un sprint. Primero: resolver los !important conflicts (T11-05) que causan breakage real, dejar la migración completa para cuando haya E2E tests.

4. **Legacy flat routes (104 archivos)** — La consolidation a modules está en progreso y va bien (17 modules). Los flat routes funcionan. Forzar la migración completa ahora es riesgo sin beneficio inmediato.

5. **BullMQ DLQ + monitoring stack** — Important pero no urgent. El sistema tiene logging (Winston), health checks, y el pipeline es monitoreado manualmente. Un stack de monitoring formal (Prometheus/Grafana) es un proyecto propio.

---

## 9. Qué Rediseñar Sí o Sí + Trabajo Sólido vs Deuda Heredada

### 9.A. Rediseños Obligatorios

1. **TRAINING filter pattern** — Necesita un approach centralizado. Hoy son 15+ servicios que individualmente deciden filtrar o no. Propuesta: middleware o repository-level default that ALWAYS excludes TRAINING unless explicitly requested. Decisión arquitectónica necesaria.

2. **Speed limit source of truth** — Dos paths (estático vs OSM/Valhalla) no pueden coexistir. El KPI path DEBE usar la misma fuente que el speed analyzer. Decisión: ¿OSM siempre, estático como fallback? O viceversa.

3. **ingestion.ts decomposition** — 1,995 LOC route file con 49 Prisma queries directas y 10× auth guard copy-paste. Es el #1 maintenance risk del backend. Extract a controller + service + middleware.

### 9.B. Trabajo Sólido a Preservar

| Área | Evidencia | Proteger |
|------|-----------|----------|
| Auth middleware chain | `authenticate` + `requireOrg` — estable, bajo churn, 0 findings | No refactorear |
| Event detection | `EventDetectorWithGPS` — canónico, documentado en GOTCHAS | No crear detectores alternativos |
| AI cost control | CostGuard + AIUsageLog + rate limits | No simplificar |
| Route consolidation | 17 modules en `/routes/modules/` | Seguir migrando, no revertir |
| ADRs | 16 documentos en `docs/fundamentos/adr/` | Seguir escribiendo para decisiones nuevas |
| Training auth | JWT separado + RFID hash — T8 verified clean | No fusionar con main auth |

### 9.C. Deuda Heredada

| Área | LOC | Prioridad de reescritura |
|------|:---:|--------------------------|
| `enhancedPDFExportService.ts` | 4,556 | Mes 3 — cuando E2E tests existan |
| `SessionsAndRoutesView.tsx` | 3,313 | Mes 3 — después de split plan |
| `kpiCalculator.ts` (deprecated) | 840 | Sprint 2 — migrar callers a AdvancedKPICalc |
| `routes/debug.ts` | 2,247 | Baja — ADMIN-only, env-gated |
| `routes/ingestion.ts` | 1,995 | Sprint 3 — extract controller |
| 3 deprecated KPI files | 1,194 | Sprint 2 — delete after migration |

### 9.D. Responsabilidad de Terceros

No aplica — proyecto de un solo developer. Toda la deuda es acumulación orgánica propia.
Los 27 commits de dependabot son actualizaciones automáticas de dependencias, no contribuciones de código.

---

## Score Técnico v14

```
CAPA 1: CÓDIGO (peso 4)
  Security          (3): 7/10
  Architecture      (2): 5/10
  Data Pipeline     (2): 4/10
  Backend Code      (1): 6/10
  Frontend          (1): 5/10
  Testing/CI        (1): 3/10
  Operations        (1): 4/10
  AI/Integrations   (1): 7/10

CAPA 2: INTEGRACIÓN (peso 3)
  Backend↔Frontend wiring (2): 6/10
  Admin panel coverage    (2): 4/10
  Mock data / fake buttons(1): 3/10

CAPA 3: DATOS (peso 3)
  Pipeline correctness    (2): 5/10
  KPI consistency         (2): 3/10
  Training data isolation (1): 4/10
  Speed limits accuracy   (1): 4/10

CAPA 4: PRODUCTO (peso 2)
  Responsive (3 viewports)(2): 5/10
  UX / navigation         (1): 5/10
  Visual consistency      (1): 5/10

SCORE PONDERADO: 5.4/10
```

**Delta vs v13 baseline (5.9):** -0.5 puntos. La caída se explica porque v14 evaluó 3 capas nuevas (Integración, Datos, Producto) que v13 heredó sin re-auditar de v12. Los problemas de data integrity (TRAINING contamination, Math.random KPI, dual speed-check) no existían en el scoring de v12 porque la Capa 3 no se evaluaba.

**Proyección post-Sprint 1:** 6.8/10 (cierra CRITICAL + 10 HIGHs + 6 MEDIUMs).
**Proyección post-90 días:** 7.5/10 (asumiendo Sprint 1-3 ejecutados).

---

*Executive Closure v14-FULL — 2026-04-16*
*Auditor: Claude Code (Opus 4.6) — 16 agentes, Judgment Day validated*
*Próximo paso: Sprint 1 (6h), deploy, Verify*
