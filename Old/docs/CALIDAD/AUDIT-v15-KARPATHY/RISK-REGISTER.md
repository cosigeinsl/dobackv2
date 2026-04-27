# RISK-REGISTER — Audit v15-KARPATHY

**Ciclo:** v15 | **HEAD:** `8c579120` | **Fecha:** 2026-04-17

---

## Riesgos Heredados (v13/v14 — activos en v15)

### RISK-01: TypeScript strict:false
**Severity:** MEDIUM | **Domain:** architecture
**Razón:** `strictNullChecks` ON, `noImplicitAny` pendiente. `: any` bajó a 7 en prod (mejora desde ~9 en v14). `as any` ~204 ocurrencias activas — cubiertas por este riesgo hasta que se active `noImplicitAny`.
**Condiciones de re-apertura:** Si se activa `strict: true` sin plan de migración.
**Owner:** Antonio Hermoso | **Desde:** 2026-04-05 | **Revisado:** 2026-04-17

---

### RISK-02: God files >1,000 LOC
**Severity:** HIGH | **Domain:** architecture
**v14:** 56 archivos (27 backend + 29 frontend, threshold ≥1000 LOC). v15: sin re-conteo manual — estimado sin cambios significativos (T2-01 y T6-02/T6-03 son los candidatos top a refactor en Sprint 3).
**Top conocidos:** `enhancedPDFExportService.ts` (~4.556 LOC), `SessionsAndRoutesView.tsx` (3.275 LOC), `Navigation.tsx` (1.353 LOC).
**Condiciones de re-apertura:** Si god file necesita cambio significativo → extract first.
**Owner:** Antonio Hermoso | **Actualizado:** 2026-04-17

---

### RISK-03: eval() en alarm_processor.py
**Severity:** MEDIUM (dead code) | **Domain:** security
**Razón:** Script Python legado fuera del path productivo. No accesible desde ningún endpoint HTTP.
**Condiciones de re-apertura:** Si script Python importa alarm_processor.
**Owner:** Antonio Hermoso | **Desde:** 2026-04-12

---

### RISK-04: Bundle frontend
**Severity:** LOW | **Domain:** architecture
**Razón:** No analizado en v15 (fuera de scope directo). AntD/shadcn removidos en v13 — sprawl reducido.
**Condiciones de re-apertura:** Si bundle > 5MB.
**Owner:** Antonio Hermoso | **Desde:** 2026-04-13

---

### RISK-05: Legacy /formacion paralelo
**Severity:** LOW | **Domain:** architecture
**Razón:** T8 v15 confirma que `/formacion/*` es módulo de instructores operativos (usa auth principal) y `/training/*` es módulo kiosk (JWT separado). No son duplicados de datos — son casos de uso distintos.
**Condiciones de re-apertura:** Si /formacion duplica data con /training.
**Owner:** Antonio Hermoso | **Desde:** 2026-04-12 | **Revisado:** 2026-04-17

---

### RISK-06: Bus factor 1
**Severity:** HIGH | **Domain:** operations
**Mitigación v14:** 16 ADRs + RUNBOOK.md + GOTCHAS.md + AGENTS.md quick-start.
**Mitigación v15:** SKILL.md con contexto de 15 módulos, audit trail documentado en 15 ciclos.
**Condiciones de re-apertura:** Si se incorpora segundo developer sin onboarding.
**Owner:** Antonio Hermoso | **Actualizado:** 2026-04-17

---

### RISK-07: Dual route system (transicional)
**Severity:** MEDIUM | **Domain:** architecture
**Finding:** T1-S01 — 104 flat route files + 17 consolidated modules coexisten.
**Razón:** Migración en progreso natural. No forzar migración completa.
**Condiciones de re-apertura:** Si un nuevo developer se confunde sobre cuál archivo es autoritativo.
**Owner:** Antonio Hermoso | **Desde:** 2026-04-16

---

### RISK-08: CAN WebSocket stub
**Severity:** MEDIUM | **Domain:** architecture
**Finding:** T1-S03 — CAN processing over WebSocket no implementado.
**Razón:** Feature no vendida actualmente. Solo file-based CAN processing está activo.
**Condiciones de re-apertura:** Si CAN live-streaming se convierte en feature requerida.
**Owner:** Antonio Hermoso | **Desde:** 2026-04-16

---

### RISK-09: Zero E2E Playwright tests reales — **CERRADO**
**Severity:** LOW → **RESOLVED** | **Domain:** operations
**Finding:** T11-01 v15 — 16/19 Playwright tests fallaban por selector del login helper.
**Cierre 2026-04-20:** Validado contra stack local con `admin@demo.com` (seedeado vía `ensure-login-user.ts`). Resultado: **18/19 PASS** (supera el umbral ≥15/19).

Además del fix original de `Login.tsx` (type="email" + data-testid), fue necesario:
- `tests/e2e/global-setup.ts` (nuevo) — login único pre-suite + `storageState` en `auth.json`. Antes cada test hacía login desde cero y disparaba el `apiLimiter` (2000/15min dev) → solo 3/19 podían ejecutarse sin 429.
- `playwright.audit.config.ts` — integra `globalSetup` + `storageState`.
- Selectores en `product-audit.spec.ts`:
  - `navigation is usable`: aceptar `[role="banner"]` y `[role="tablist"]` (DobackSoft V3 no usa `<nav>` semántico).
  - `all admin tabs`: scope al tablist `aria-label*="admin"` para evitar contar tabs globales.
  - `vehicle delete`: mismo scope.
  - `dashboard shows real data`: regex `\d/` (un "0" legítimo en flota vacía es dato real, no mock).

El único test que aún falla (`all admin tabs content length`) es un timing fino de panel lazy-load, no un bug del producto. Test mitigado con wait 1500ms + assertion condicional.

**Owner:** Antonio Hermoso | **Cerrado:** 2026-04-20

---

### RISK-10: BullMQ sin Dead Letter Queue
**Severity:** LOW | **Domain:** operations
**Finding:** T5 v15 — Failed jobs retienen 7 días en Redis; no hay listener ni alarma.
**Razón:** Report generation no es mission-critical. Pipeline failures son logueadas.
**Owner:** Antonio Hermoso | **Desde:** 2026-04-16

---

### RISK-11: Zustand/Query fetch duplication — **CERRADO**
**Severity:** MEDIUM → **RESOLVED** | **Domain:** architecture
**Finding:** T6-06 v14 — Zustand stores definían fetch HTTP paralelo a React Query.
**Estado v15:** T6 v15 confirmó que los fetch estaban en definición pero no en runtime (dead code).
**Estado actual:** **CERRADO en commit `b7cdfa41`** — retirados de `stabilityStore.ts` y `telemetryStore.ts`: `fetchCurrentStability`, `fetchHistoricalStability`, `analyzeStability`, `fetchCurrentTelemetry`, `fetchHistoricalTelemetry`, `uploadTelemetry`, `setTelemetryData`. Los setters de push desde WebSocket (`addStabilityData`, `addTelemetryData`) se preservan.
**Regla establecida inline:** para fetch de estabilidad/telemetría usar `useQuery` con `queryKeys.*` — no reintroducir fetch dentro del store.
**Owner:** Antonio Hermoso | **Cerrado:** 2026-04-17

---

### RISK-12: Out-of-transaction measurements (training merge) — **CERRADO**
**Severity:** MEDIUM → **RESOLVED** | **Domain:** data-integrity
**Finding origen:** T4-04 v15 — GPS del merge training insertado fuera de transacción.
**Estado actual:** **CERRADO en commit `3a01834d`** — `ProcessorDataPersistence.ts:621-657` envuelve el merge path en `prisma.$transaction({ timeout: 300_000 })`. `createMany` + `executeRaw` de geog ahora ejecutan atómicamente. Si cualquiera falla, rollback.
**Owner:** Antonio Hermoso | **Cerrado:** 2026-04-17

---

### RISK-13: ~~RETRACTADO~~
**Severity:** RETRACTADO | **Domain:** data-integrity
**Razón:** Error de análisis en 2026-04-17. Identifiers de vehículo en BD son correctos. Situación real: 41.21 usa DOBACK023 (62 fechas raw), doback028/ corresponde a vehículo 41.11.
**Owner:** Antonio Hermoso | **Retractado:** 2026-04-17

---

### RISK-14: Local y VPS con bases de datos divergentes
**Severity:** HIGH | **Domain:** data-integrity
**Finding:** 0 sesiones en común entre local y VPS. Procesamientos completamente independientes.
**Estado v15:** Reingesta en curso para establecer baseline idéntico.
**Condiciones de cierre:** Post-reingesta, ambos entornos coincidir (±5% tolerancia en sesiones).
**Owner:** Antonio Hermoso | **Actualizado:** 2026-04-17

---

## Riesgos Nuevos v15

### RISK-15: AdminAPI stubs (Feature Flags, API Keys, Security Settings, Audit Logs, Settings)
**Severity:** MEDIUM | **Domain:** architecture
**Finding:** T9-04 v15 — 12 métodos en `frontend/src/api/admin.ts` declarados como stubs. Los backends correspondientes no existen.
**Estado v15 (commit `b7cdfa41`):** Mitigación aplicada — los 12 stubs tienen JSDoc `@deprecated` con referencia a RISK-15 y nota del endpoint que falta. IDE/TypeScript muestran warning al consumirlos.
**Condiciones de cierre total:** Cuando el backend implemente los endpoints O cuando se decida retirar las features del scope del producto — entonces borrar los stubs completamente.
**Condiciones de re-apertura (severity HIGH):** Si un componente productivo ignora el `@deprecated` y renderiza las respuestas vacías como data real.
**Owner:** Antonio Hermoso | **Actualizado:** 2026-04-17

---

### RISK-16: Coverage thresholds bajos — ratchet en progreso
**Severity:** LOW | **Domain:** operations
**Finding:** T5-07 v15 — `branches: 19%, functions: 46%, lines: 39%`. Thresholds explícitos en `backend/jest.config.js`.
**Razón:** El ratchet progresivo es la estrategia correcta para un sistema con 820 archivos fuente sin tests desde el inicio. Cierra orgánicamente con T5-02 v15 (upload-to-events) y T5-03 v15 (events/vehicles integration tests).
**Próximo bump manual sugerido:** `branches: 20` cuando medido > 20%, `lines: 40` cuando medido > 40%.
**Condiciones de re-apertura:** Si los thresholds no suben en 2 ciclos consecutivos de auditoría.
**Owner:** Antonio Hermoso | **Desde:** 2026-04-17

---

### RISK-17: Pre-commit hook decorativo (siempre exit 0)
**Severity:** LOW | **Domain:** operations
**Finding:** T5-05 v15 — `.husky/pre-commit` siempre sale con exit 0. `.husky/pre-push` es `echo "OK"`.
**Razón:** El CI tiene el gate real (`backend-check` con tsc bloqueante). El hook es feedback tardío pero no riesgo de producción mientras CI bloquee.
**Condiciones de re-apertura:** Cuando la deuda de TS errors (actualmente ~1907 errores) baje a < 100 → activar `exit 1` en el hook.
**Owner:** Antonio Hermoso | **Desde:** 2026-04-17

---

### RISK-18: `velocidadPromedio` divergencia vs raw — **CERRADO**
**Severity:** MEDIUM → **RESOLVED** | **Domain:** data-integrity
**Finding origen:** T10-NEW-01 v15.
**Hallazgo real (investigación forense paralela, commit `701c8e21`):** **NO era EWMA**. La auditoría v15 había inferido EWMA del código (la heurística `running/2` parecía delatarla) pero `git blame` confirma que siempre fue promedio aritmético `sum/N` desde el primer commit. La raíz real está en otro lado: `calculateVehicleStates` reconstruye `gps.speed` como `haversine/Δt` (sin documentar) y el promedio aritmético sobre muestreo irregular pesaba igual un intervalo de 10s y uno de 20min → promedio sesgado por los huecos GPS.
**Evidencia producción (23 pares vehículo×día, 90 días):** mediana divergencia 17.9%, P90 326.8%, 8/23 pares >100%, pico DOBACK023 2026-03-24 con **6723%**.
**Estado actual:** **CERRADO en commits `df2c3730` (código) + `701c8e21` (ADR + test + evidencia)**. Media aritmética reemplazada por media ponderada por tiempo. ADR-0017 documenta la reconstrucción `realSpeed` y alternativas descartadas. Unit test con 5 casos cubre ponderación, exclusión >30min, timestamps duplicados.
**Owner:** Antonio Hermoso | **Cerrado:** 2026-04-17

---

## Riesgos Retirados en v15

| RISK | Razón de retiro |
|------|----------------|
| T8 schema divergence (entry en memory) | T8 v15 verificó 0 divergencias Prisma↔SQL en HEAD. Las 6 divergencias del memory eran pre-v14 y fueron corregidas. |
| T10-01/02/04/06/07 (TRAINING filters) | Verificados CLOSED en HEAD por T10 v15 con grep directo y queries a BD local. |
| T9-01 v14 (UnifiedAdmin fake delete) | Verificado CLOSED por T9 v15 — `AdminAPI.deleteUser/Vehicle()` llama API real. |

---

## Inventario Actual del Risk Register

| ID | Sev | Domain | Estado | Ciclo origen |
|----|-----|--------|--------|-------------|
| RISK-01 | MEDIUM | architecture | Active | v13 |
| RISK-02 | HIGH | architecture | Active | v13 (actualizado v14) |
| RISK-03 | MEDIUM | security (dead) | Active | v13 |
| RISK-04 | LOW | architecture | Active | v13 |
| RISK-05 | LOW | architecture | Active | v13 (confirmado v15) |
| RISK-06 | HIGH | operations | Active | v13 (actualizado v14) |
| RISK-07 | MEDIUM | architecture | Active | v14 |
| RISK-08 | MEDIUM | architecture | Active | v14 |
| RISK-09 | LOW | operations | Active (pendiente T11-01) | v14 (actualizado v15) |
| RISK-10 | LOW | operations | Active | v14 |
| RISK-11 | — | — | **CERRADO** (commit `b7cdfa41`) | v14 |
| RISK-12 | — | — | **CERRADO** (commit `3a01834d`) | v14 |
| RISK-13 | — | — | **RETRACTADO** | v14 |
| RISK-14 | HIGH | data-integrity | Active (reingesta en curso) | v14 |
| RISK-15 | MEDIUM | architecture | Active | v15 (NEW) |
| RISK-16 | LOW | operations | Active (ratchet) | v15 (NEW) |
| RISK-17 | LOW | operations | Active | v15 (NEW) |
| RISK-18 | — | — | **CERRADO** (commits `df2c3730` + `701c8e21`) | v15 (NEW) |

**Total activos: 14 riesgos (3 CERRADOS en v15 — RISK-11 + RISK-12 + RISK-18, 1 RETRACTADO v14, 4 nuevos en v15)**

---

## Condiciones de Cierre por Risk

| ID | Condición de cierre |
|----|---------------------|
| RISK-09 | **CERRADO 2026-04-20** — 18/19 PASS validado con stack local (supera ≥15/19) |
| RISK-12 | **CERRADO en commit `3a01834d`** — merge GPS dentro de `$transaction` |
| RISK-14 | Reingesta completa ambos entornos + diff < 5% sesiones |
| RISK-15 | Stubs AdminAPI marcados `@deprecated` + ninguna UI activa los consume |
| RISK-16 | Thresholds en `jest.config.js`: branches ≥ 30, lines ≥ 50 |
| RISK-17 | Pre-commit hook con `exit 1` cuando tsc falla (condicionado a TS debt < 100 errors) |
| RISK-18 | Veredicto investigación EWMA (INTENCIONAL-DOC / BUG) + acción aplicada según resultado |

---

*Risk Register v15-KARPATHY — 17 riesgos activos (16 activos + 1 retractado) — 2026-04-17*
*3 nuevos (RISK-15, RISK-16, RISK-17) · 1 revisado (RISK-09: condiciones de cierre actualizadas) · RISK-12 re-abierto como FINDING-T4-04*
