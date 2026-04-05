# Risk Register — Audit Cycle v9.0-CLOSABLE v2

**Última actualización:** 2026-04-05

---

## Riesgos Aceptados

### RISK-01: Controllers Bypass Service Layer (273 Prisma calls)
**Severity original:** CRITICAL (T2-02)
**Domain:** architecture
**Razón de aceptación:** Refactor de 8-12 días requiere diseño previo de repository layer. No viable en sprint de cierre.
**Condiciones de re-apertura:** Cuando se inicie diseño de repository pattern; o si se detecta data leak por orgId faltante en controller query.
**Mitigación parcial:** requireOrg middleware valida orgId a nivel de request. Top-5 controllers documentados como prioridad.
**Owner:** Antonio Hermoso
**Fecha:** 2026-04-05

### RISK-02: God Files Frontend (SessionsAndRoutesView 3,313L + enhancedPDFExportService 4,556L)
**Severity original:** HIGH (T1-1, T6-01)
**Domain:** architecture
**Razón de aceptación:** Refactor de 3-5 días con riesgo alto de regresión visual. Refactored sibling existe pero swap no completado.
**Condiciones de re-apertura:** Sprint dedicado a frontend; o si se necesita modificar SessionsAndRoutesView.
**Mitigación parcial:** Sub-componentes extraídos. IngestionDashboard ya switcheado a versión refactorizada.
**Owner:** Antonio Hermoso
**Fecha:** 2026-04-05

### RISK-03: God Files Backend (IngestionService 3,432L + UnifiedFileProcessor 2,711L)
**Severity original:** HIGH (T2-01)
**Domain:** architecture
**Razón de aceptación:** 6,143L combinados. Refactor de meses. Funciona en producción.
**Condiciones de re-apertura:** Si alguno supera 4,000L; si se necesita test de ingestion pipeline.
**Mitigación parcial:** Redis lock en scanAndEnqueue. Transacción cubre sesión + primer batch GPS.
**Owner:** Antonio Hermoso
**Fecha:** 2026-04-05

### RISK-04: 4 KPI Implementations Duplicadas
**Severity original:** HIGH (T2-03)
**Domain:** architecture / data-integrity
**Razón de aceptación:** Consolidación requiere 3-4 días + validación numérica. Riesgo de romper cálculos en producción.
**Condiciones de re-apertura:** Cuando se detecte divergencia KPI entre endpoints; o antes de onboarding enterprise client.
**Mitigación parcial:** calculateVehicleKPI.ts tiene batch fix (CRITICAL-03 CLOSED).
**Owner:** Antonio Hermoso
**Fecha:** 2026-04-05

### RISK-05: strictNullChecks Revertido (580 errores)
**Severity original:** HIGH (T1-3)
**Domain:** architecture / type-safety
**Razón de aceptación:** 580 errores de tipo bloquearon CI. Sprint dedicado de ~1 semana.
**Condiciones de re-apertura:** Antes de onboarding de nuevo developer; o cuando se planifique type safety sprint.
**Mitigación parcial:** `:any` count ya reducido de 1,151 a ~154 en prod.
**Owner:** Antonio Hermoso
**Fecha:** 2026-04-05

### RISK-06: Test Coverage 22%
**Severity original:** HIGH (T5-1)
**Domain:** testing
**Razón de aceptación:** Incrementar coverage es esfuerzo continuo. No viable en sprint de cierre.
**Condiciones de re-apertura:** Permanente — cada sprint debería agregar +2 tests en paths críticos.
**Mitigación parcial:** 53 tests existentes cubren auth, websocket, stability básico.
**Owner:** Antonio Hermoso
**Fecha:** 2026-04-05

### RISK-07: JWT httpOnly Migration
**Severity original:** HIGH (T6-04 long-term)
**Domain:** security
**Razón de aceptación:** Cambio arquitectónico que requiere backend session changes + frontend auth rewrite. 2 semanas.
**Condiciones de re-apertura:** Si se detecta XSS; audit externo; o enterprise client requirement.
**Mitigación parcial:** Sprint 2 consolida las 2 token abstractions. CSP headers limitan surface XSS.
**Owner:** Antonio Hermoso
**Fecha:** 2026-04-05

---

## Riesgos Cerrados (desde v1)

| Risk | Fecha cierre | Cómo se cerró |
|------|-------------|--------------|
| IDOR NotificacionService | 2026-04-03 | userId filter en mutations |
| N+1 KPI sequential | 2026-04-03 | Promise.allSettled batch |
| Logout sin blocklist | 2026-04-03 | TokenBlocklistService + Redis |
| scanAndEnqueue sin lock | 2026-04-03 | Redis distributed lock |

---

*Actualizado: 2026-04-05 — Antonio Hermoso*
