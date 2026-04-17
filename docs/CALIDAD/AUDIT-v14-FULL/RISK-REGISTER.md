# AUDIT-v14-FULL — Risk Register

**Ciclo:** v14 | **Fecha:** 2026-04-16

---

## Riesgos Heredados (v13)

### RISK-01: TypeScript strict:false
**Severity:** MEDIUM | **Domain:** architecture
**Razón:** `strictNullChecks` ON, `noImplicitAny` pendiente. `: any` bajó a 9 en prod.
**Owner:** Antonio Hermoso | **Desde:** 2026-04-05

### RISK-02: God files >1,000 LOC — ACTUALIZADO v14
**Severity:** HIGH | **Domain:** architecture
**v13:** 19 archivos. **v14:** 56 archivos (27 backend + 29 frontend, threshold ≥1000 LOC).
**Top:** enhancedPDFExportService.ts (4,556), SessionsAndRoutesView.tsx (3,313).
**Condiciones de re-apertura:** Si god file necesita cambio significativo → extract first.
**Owner:** Antonio Hermoso | **Actualizado:** 2026-04-16

### RISK-03: eval() en alarm_processor.py
**Severity:** MEDIUM (dead code) | **Domain:** security
**Owner:** Antonio Hermoso | **Desde:** 2026-04-12

### RISK-04: Bundle frontend
**Severity:** LOW | **Domain:** architecture
**Owner:** Antonio Hermoso | **Desde:** 2026-04-13

### RISK-05: Legacy /formacion paralelo
**Severity:** LOW | **Domain:** architecture
**Owner:** Antonio Hermoso | **Desde:** 2026-04-12

### RISK-06: Bus factor 1
**Severity:** HIGH | **Domain:** operations
**Mitigación v14:** 16 ADRs + RUNBOOK.md + GOTCHAS.md + AGENTS.md quick-start.
**Owner:** Antonio Hermoso | **Desde:** 2026-04-16

---

## Riesgos Nuevos v14

### RISK-07: Dual route system (transicional)
**Severity:** MEDIUM | **Domain:** architecture
**Finding:** T1-S01 — 104 flat route files + 17 consolidated modules coexisten.
**Razón:** Migración en progreso. Flat routes funcionan. Forzar migración completa ahora = riesgo sin beneficio.
**Condiciones de re-apertura:** Si un nuevo developer se confunde sobre cuál archivo es autoritativo.
**Owner:** Antonio Hermoso | **Desde:** 2026-04-16

### RISK-08: CAN WebSocket stub
**Severity:** MEDIUM | **Domain:** architecture
**Finding:** T1-S03 — CAN processing over WebSocket no implementado.
**Razón:** Feature no vendida actualmente. Solo file-based CAN processing está activo.
**Condiciones de re-apertura:** Si CAN live-streaming se convierte en feature requerida.
**Owner:** Antonio Hermoso | **Desde:** 2026-04-16

### RISK-09: Zero E2E Playwright tests
**Severity:** LOW | **Domain:** operations
**Finding:** T5-07 — Playwright configurado pero sin tests reales.
**Razón:** Esfuerzo alto vs prioridad de data integrity fixes.
**Condiciones de re-apertura:** Antes de refactorear god components (necesitan regression guard).
**Owner:** Antonio Hermoso | **Desde:** 2026-04-16

### RISK-10: BullMQ sin Dead Letter Queue
**Severity:** LOW | **Domain:** operations
**Finding:** T5-08 — Failed jobs after 3 retries silently expire in 7 days.
**Razón:** Report generation is not mission-critical. Pipeline failures are logged.
**Owner:** Antonio Hermoso | **Desde:** 2026-04-16

### RISK-11: Zustand/Query fetch duplication (INFERENCIA)
**Severity:** MEDIUM | **Domain:** architecture
**Finding:** T6-06 — Zustand stores may duplicate React Query fetch logic.
**Razón:** INFERENCIA, needs runtime investigation. Not confirmed.
**Owner:** Antonio Hermoso | **Desde:** 2026-04-16

### RISK-12: Out-of-transaction measurements (training merge)
**Severity:** MEDIUM | **Domain:** data-integrity
**Finding:** T4-06 — GPS measurements inserted outside transaction on training merge path.
**Razón:** Training-only impact. Retry mechanism handles partial state.
**Owner:** Antonio Hermoso | **Desde:** 2026-04-16

### RISK-13: ~~Archivos raw no ingiridos — pérdida masiva de datos~~ — RETRACTADO
**Severity:** RETRACTADO | **Domain:** data-integrity
**Finding:** DATA-08 — RETRACTADO (2026-04-17). Error de análisis: los identifiers de vehículo en BD son correctos. La aparente pérdida de datos se produjo al comparar la carpeta raw equivocada contra el vehículo equivocado. Situación real: 41.21 usa DOBACK023 (62 fechas raw — el dispositivo tiene menos uploads, no hay pérdida de datos). La carpeta `doback028/` (155 fechas) corresponde al vehículo 41.11 (DOBACK028). La reingesta completa desde cero se lanzó igualmente para garantizar un baseline limpio, pero no corrige una pérdida masiva — los datos estaban íntegros.
**Owner:** Antonio Hermoso | **Desde:** 2026-04-16 | **Retractado:** 2026-04-17

### RISK-14: Local y VPS con bases de datos divergentes
**Severity:** HIGH | **Domain:** data-integrity
**Finding:** DATA-08 — 0 sesiones en común entre local y VPS. Procesamientos completamente independientes.
**Razón:** Cada entorno procesó los archivos raw por separado generando UUIDs distintos. Local no tiene archivos raw actualmente (`datosDoback/CMadrid/` vacío).
**Mitigación:** Sync de archivos raw VPS → Local + reingesta desde cero en ambos. Protocolo de sync periódico.
**Nota (2026-04-17):** Reingesta desde cero en curso en ambos entornos para establecer un baseline idéntico. Los identifiers de vehículo son correctos — la divergencia es de UUIDs de sesión, no de mapeo de vehículos.
**Condiciones de cierre:** Post-reingesta, ambos entornos deben coincidir (±5% tolerancia).
**Owner:** Antonio Hermoso | **Desde:** 2026-04-16

---

*Risk Register v14 — 14 riesgos (6 heredados + 8 nuevos; RISK-13 retractado por error de análisis)*
*RISK-14 sigue abierto — reingesta en curso para establecer baseline idéntico en VPS y local.*
*Revisar al inicio del ciclo v15*
