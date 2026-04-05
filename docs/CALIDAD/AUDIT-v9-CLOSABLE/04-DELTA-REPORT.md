# AUDIT v9.0-CLOSABLE — Delta Report (v1 → v2)

**Baseline:** Full Audit v1 (2026-04-03) — 50 findings, score ~5.5/10
**Current:** Full Audit v2 (2026-04-05) — 46 findings, score 4.6/10
**Commits between:** 15 (5c9ec836 → 1346e3f4)

---

## Score Delta

| Área | Score v1 | Score v2 | Delta | Trend |
|------|----------|----------|-------|-------|
| Security | 5.0 | 5.5 | +0.5 | Mejoró (IDOR fix, blocklist) |
| Architecture | 4.0 | 3.5 | -0.5 | Empeoró (prisma 145→273) |
| Data Pipeline | 5.0 | 5.0 | 0 | Estable |
| Backend Code | 4.0 | 5.0 | +1.0 | Mejoró (any: 1151→154) |
| Frontend | 4.0 | 4.0 | 0 | Estable |
| Testing/CI | 3.0 | 3.0 | 0 | Sin cambio |
| Operations | 5.0 | 5.5 | +0.5 | Mejoró (graceful shutdown, health) |
| AI/Integrations | 5.0 | 4.0 | -1.0 | Empeoró (TomTom key reclasificada) |
| **WEIGHTED TOTAL** | **~5.5** | **4.6** | **-0.9** | Regresión neta |

**Nota:** La caída de score se debe principalmente a:
1. TomTom API key reclasificada de "server-side only" a "frontend-exposed" (T7-01)
2. Prisma en controllers creció de 145 a 273 (T2-02 expanded)
3. strictNullChecks revertido (T1-3 NEW)
4. Nuevo hallazgo: 4 KPI services (antes se contaban 3)

**No es que el código empeoró dramáticamente — es que esta auditoría fue MÁS rigurosa** en descubrir lo que la anterior subestimó.

---

## Findings Cerrados (FIXED)

| Finding v1 | Severity | Evidencia de cierre |
|------------|----------|-------------------|
| CRITICAL-01: IDOR NotificacionService | CRITICAL | userId filter en todas las mutations — CLOSED-UNTESTED |
| CRITICAL-03: N+1 KPI batch | CRITICAL | Promise.allSettled con BATCH_SIZE=10 — CLOSED-UNTESTED |
| HIGH-01: logout() no blocklist | HIGH | TokenBlocklistService + Redis + middleware check — CLOSED-UNTESTED |
| HIGH-03: scanAndEnqueue sin lock | HIGH | Redis SET NX + TTL + finally release — CLOSED-UNTESTED |
| HIGH-08: FleetMind shutdown | HIGH | False finding confirmado — CLOSED-UNTESTED |
| HIGH-14: ObservabilityController mock | HIGH | Real DB query con orgId scope — CLOSED-UNTESTED |

**Total FIXED: 6 findings (2 CRITICAL + 4 HIGH)**

---

## Findings Mitigados (MITIGATED)

| Finding v1 | Severity | Estado actual |
|------------|----------|--------------|
| HIGH-02: VehicleState en memoria | HIGH | updatePosition usa Redis; updateStateFromSession y markInferredState siguen in-memory |
| HIGH-12: Math.random() para IDs | HIGH | secureId.ts utility creado; 2 real-ID uses remain en alertEscalationService y optimizationMiddleware |
| HIGH-13: CAN decoder stub | HIGH | Pipeline no se bloquea en decode failure; stub sigue como stub |

**Total MITIGATED: 3 findings**

---

## Findings Abiertos (OPEN from Closure Set)

| Finding v1 | Severity | Estado |
|------------|----------|--------|
| HIGH-07: Redis dev healthcheck | HIGH | Fix NO aplicado — docker-compose.dev.yml sin healthcheck |

---

## Findings Recurrentes (RECURRING)

| Finding v1 | Severity v1 | Severity v2 | ¿Cambió algo? |
|------------|-------------|-------------|----------------|
| CRITICAL-02: Orphan sessions | CRITICAL | HIGH (T4-04) | Parcialmente mitigado — transacción cubre sesión + primer batch, pero mediciones ERROR no se limpian |
| CRITICAL-04: God files frontend | CRITICAL | HIGH (T6-01) | IngestionDashboard switcheado ✅ pero SessionsAndRoutesView 3,313L sigue activo |
| CRITICAL-05: Controllers bypass service | CRITICAL | CRITICAL (T2-02) | EMPEORÓ: 145 → 273 prisma calls |
| CRITICAL-06: God files backend | CRITICAL | HIGH (T2-01) | EMPEORÓ: 3,416 → 3,432L |
| HIGH-04: Raw queries sin orgId | HIGH | LOW (T4-05) | Mitigado en report services; queda en admin services |
| HIGH-05: 3 KPI implementations | HIGH | HIGH (T2-03) | EMPEORÓ: 3 → 4 servicios confirmados |
| HIGH-06: JWT localStorage | HIGH | HIGH (T6-04) | Sin cambio; se descubrió 2 abstractions paralelas |
| HIGH-09: Controllers error handling | HIGH | HIGH (T2-04) | Sin cambio; 361 inline 500s, 0 next(error) |
| HIGH-10: TomTom API key | HIGH | HIGH (T7-01) | RECLASIFICADO: era "server-side only" → ahora confirmado frontend-exposed |
| HIGH-11: Prisma en controllers | HIGH | merged into T2-02 | Absorbido por CRITICAL T2-02 |

---

## Findings Nuevos (NEW)

| Finding | Severity | Domain | Agente |
|---------|----------|--------|--------|
| T1-3: strictNullChecks revertido | HIGH | architecture | T1 |
| T1-4: debug.ts 2,999L | MEDIUM | architecture | T1 |
| T3-01: scheduledReports missing requireOrg | HIGH | multi-tenant | T3 |
| T3-02: Telemetry INSERT sin orgId | MEDIUM | multi-tenant | T3 |
| T3-05: CORS localhost env risk | LOW | security | T3 |
| T3-06: Input validation ausente | MEDIUM | security | T3 |
| T3-07: checkOrganization deprecated | LOW | security | T3 |
| T4-01: N+1 notification fan-out | HIGH | performance | T4 |
| T4-02: N+1 GeofenceEvent fan-out | MEDIUM | performance | T4 |
| T4-03: N+1 AlertService vehicle loop | MEDIUM | performance | T4 |
| T4-06: KPI bounding-box fallback incorrecto | MEDIUM | data-integrity | T4 |
| T4-08: saveVehicleKPI race condition | LOW | data-integrity | T4 |
| T4-09: DatabaseService backup sin LIMIT | MEDIUM | data-integrity | T4 |
| T5-2: Backend test gate ambiguo | MEDIUM | operations | T5 |
| T5-5: Cron timezone + mutex | LOW | operations | T5 |
| T5-6: Alert crons sin mutex | LOW | operations | T5 |
| T5-7: Container memory limits | LOW | operations | T5 |
| T5-8: stopAllCronJobs stub | LOW | operations | T5 |
| T6-03: Dual API config + raw fetch | HIGH | architecture | T6 |
| T6-05: State fragmentation | MEDIUM | architecture | T6 |
| T6-06: MUI sprawl + dead antd | LOW | architecture | T6 |
| T6-07: Hook god files | MEDIUM | architecture | T6 |
| T7-01: TomTom key en frontend | HIGH | security | T7 |
| T7-02: No prompt injection protection | MEDIUM | security | T7 |
| T7-03: CostGuard soft daily limit | LOW | operations | T7 |
| T7-04: FleetMind LLM sin timeout | MEDIUM | performance | T7 |
| T7-05: web_search + code_interpreter sin scope | LOW | security | T7 |
| T7-06: EmbeddingService uncaught throw | LOW | operations | T7 |
| T7-07: Valhalla no per-chunk retry | LOW | operations | T7 |
| T7-08: AIUsageLog sin cost column | INFO | observability | T7 |
| INCIDENTAL: crearNotificacion sin userId injection | HIGH | security | Verify |

**Total NEW: 31 findings**

---

## Regresiones (REGRESSED)

| Finding | Era | Ahora | Razón |
|---------|-----|-------|-------|
| T2-02: Controllers bypass service layer | CRITICAL (145) | CRITICAL (273) | +88% crecimiento. Nuevos controllers agregaron prisma calls directos. |
| T2-01: IngestionService god file | HIGH (3,416L) | HIGH (3,432L) | +16 líneas. Creció en vez de reducirse. |
| T2-03: KPI implementations | HIGH (3) | HIGH (4) | Se descubrió AdvancedKPICalculationService como 4to servicio. |

---

## Resumen

| Categoría | Count |
|-----------|-------|
| FIXED | 6 |
| MITIGATED | 3 |
| RECURRING (sin cambio) | 7 |
| REGRESSED | 3 |
| NEW | 31 |
| OPEN (del Closure Set) | 1 |
| **Total findings activos** | **46** |

---

*Generado: 2026-04-05 — audit-dobacksoft v9.0-CLOSABLE*
