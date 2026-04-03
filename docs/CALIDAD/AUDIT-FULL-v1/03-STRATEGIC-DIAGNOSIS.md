# Strategic Diagnosis — Full Audit v1

**Ciclo:** FULL-v1 | **Fecha:** 2026-04-03

---

## S1 — Product Maturity (Score por Subsistema)

| # | Subsistema | Score | Estado |
|---|------------|-------|--------|
| 1 | Dashboard | 3/5 | Producción con deuda. No caching, no trends. |
| 2 | Ingesta/Upload | 3/5 | Pipeline completo. T4-04 (partial sessions) es el gap. |
| 3 | Eventos de estabilidad | 3/5 | StabilityProcessor v2 sólido. GPS (0,0) contamina. |
| 4 | **KPIs** | **2/5** | T4-01 N+1 (28K queries/sesión). T4-02 cross-tenant. |
| 5 | Geocercas | 3/5 | CRUD completo, PostGIS, real-time engine. |
| 6 | Alertas | 3/5 | Multi-trigger, Redis pubsub. Escalation in-memory. |
| 7 | Reportes/PDF | 3/5 | PDFKit completo. Monolito sin tests. |
| 8 | **AI/FleetMind** | **2/5** | RAG pipeline coherente. Schema missing (prisma as any). GDPR. |
| 9 | Command Center | 3/5 | WebSocket + Redis sólido. WS auth regression (T3-01). |
| 10 | Análisis de velocidad | 3/5 | OverspeedProcessor maduro. TomTom deshabilitado → estático. |
| 11 | Lens/Umbrales | 3/5 | Runtime-configurable, org-scoped. No rollback visible. |
| 12 | Training | 3/5 | RFID auth, audit log, separate JWT. Schema divergence. |
| 13 | Admin/Usuarios | 3/5 | Pagination, search, role-based. Audit trail roto (T3-02). |

**Promedio: 2.85/5**

### Interpretación
- **11 de 13 subsistemas en nivel 3** ("producción con deuda conocida") — el core funciona
- **2 subsistemas en nivel 2** (KPIs y AI) — funcionalidad comprometida por bugs activos
- **0 subsistemas en nivel 4-5** — ningún área está "excelente"
- El cuello de botella para subir es **data integrity** (KPIs) y **compliance** (AI)

---

## S2 — Auditability & Traceability (Score: 5.0/10)

| # | Dimensión | Score | Max | Gap principal |
|---|-----------|-------|-----|---------------|
| 1 | Reconstrucción de eventos | 1 | 2 | Partial sessions (T4-04), GPS 0,0 (T4-05) |
| 2 | Separación raw/calculado | **2** | 2 | **CLEAN** — mejor dimensión |
| 3 | Versionado de reglas | 1 | 2 | StabilityProcessingMeta no se persiste en DB |
| 4 | Trazabilidad E2E | 1 | 2 | No hay FK directa measurement→event |
| 5 | **Audit log de configuración** | **0** | 2 | **CRÍTICO**: VehicleConfig sin changelog, Lens audit types declarados pero nunca llamados, GLOBAL_ADMIN trail roto |
| 6 | Explicabilidad IA | 1 | 2 | Prompts no logueados, store:true (GDPR) |

### Interpretación
- **Dimensión 2 (raw/calculated) es excelente** — el diseño del schema es correcto
- **Dimensión 5 (config audit log) es 0** — este es el gap más peligroso para el caso de uso judicial
- Para auditorías judiciales, un bombero necesita demostrar: "este umbral estaba vigente cuando se generó este evento". Hoy eso NO es posible.

---

## S3 — Risk & Value Assessment

### 4 Capas de Riesgo

| Capa | Nivel | Evidencia clave |
|------|-------|-----------------|
| **1. Estructural** | HIGH | 4 API base URLs, god components (3400L), FiltersContext reimplementa React Query |
| **2. Funcional** | **CRITICAL** | T6-02 tenant isolation failure LIVE, T4-01 N+1 28K queries, T4-05 GPS 0,0 |
| **3. Auditoría** | HIGH | Config audit log = 0/2, GLOBAL_ADMIN trail broken, store:true GDPR |
| **4. Valor bloqueado** | HIGH | FleetMind no-deployable, KPI dashboard muestra datos de otra org |

### Top 3 — Máximo valor en 30 días

1. **Fix T6-02 + T6-01 (30min + 2h)** → KPI dashboard funcional para todas las orgs. Desbloquea el entregable más visible del producto.

2. **store:false + FleetMind schema (30min + 3h)** → AI feature se vuelve deployable sin riesgo GDPR. Desbloquea demos a clientes enterprise.

3. **T4-01 batch zone query (4h)** → KPI calculation deja de ser un cuello de botella. Desbloquea recalculación nocturna de flotas grandes.

### Quick Wins (< 1 día, alto impacto)

| Fix | Esfuerzo | Impacto |
|-----|----------|---------|
| T6-02 org UUID | 30min | Tenant isolation restaurada |
| T7-03 store:false | 30min | GDPR compliance |
| T3-02 prisma import | 1min | Audit trail funcional |
| T3-01 WS hash | 15min | B1 regression cerrada |
| T4-02 orgId en queries | 30min | Multi-tenant leak cerrada |
| T3-05 authLimiter | 2min | Defense in depth |

**Total quick wins: ~2h de trabajo, cierra 6 findings incluyendo 1 CRITICAL.**

---

## Score Técnico (Rúbrica v9.0)

```
Score = Σ (peso × score_área) / Σ pesos

  Security          (peso 3) → 6.0/10  [auth sólido, WS regression, GDPR]
  Architecture      (peso 2) → 4.5/10  [god files, duplicate URLs, dead code]
  Data Pipeline     (peso 2) → 5.0/10  [pipeline funciona, partial sessions, GPS 0,0]
  Backend Code      (peso 1) → 5.5/10  [type safety OK en paths críticos, duplicación]
  Frontend          (peso 1) → 3.5/10  [token mismatch, hardcoded UUID, god components]
  Testing/CI        (peso 1) → 4.0/10  [81 test files reales, PLASMA non-blocking]
  Operations        (peso 1) → 5.0/10  [Docker health OK, cron mutex OK, Redis silent]
  AI/Integrations   (peso 1) → 4.0/10  [RAG pipeline OK, schema missing, store:true]

Score = (3×6.0 + 2×4.5 + 2×5.0 + 1×5.5 + 1×3.5 + 1×4.0 + 1×5.0 + 1×4.0) / 12
Score = (18.0 + 9.0 + 10.0 + 5.5 + 3.5 + 4.0 + 5.0 + 4.0) / 12
Score = 59.0 / 12
Score = 4.92 / 10
```

**SCORE TÉCNICO: 4.9/10** — "Funcional pero con gaps importantes"

---

## Lo que funciona BIEN (reconocimiento honesto)

- **StabilityProcessor v2** — Diseño judicial correcto con snapshots inmutables y VehicleConfiguration
- **Multi-tenant middleware** — `requireOrg` bien aplicado en todas las rutas HTTP
- **Raw/calculated separation** — Schema limpio, mejor dimensión de auditabilidad
- **Command Center** — WebSocket + Redis pub/sub bien implementado
- **CI deployment gate** — Backend tests SÍ bloquean deploy
- **Logger integration** — Console.log debt resuelto, Winston consistente
- **BullMQ workers** — Retry, backoff, graceful degradation
- **TypeScript en paths críticos** — 0 `:any` en calculadores de KPI y estabilidad
