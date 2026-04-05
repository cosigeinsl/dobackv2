# AUDIT v9.0-CLOSABLE — Diagnóstico Estratégico

**Fecha:** 2026-04-05
**Agentes:** S1 (Maturity), S2 (Auditability), S3 (Risk & Value)

---

## S1 — Product Maturity: 2.8/5

| Subsistema | Score | Estado | Riesgo Principal |
|------------|-------|--------|------------------|
| Dashboard | 3.0 | Producción con deuda | SessionsAndRoutesView 3,313L no-lazy |
| Ingesta/Upload | 2.5 | Happy path + gaps | IngestionService 3,432L, no retry/dead-letter |
| Eventos Estabilidad | 3.5 | El más sofisticado | 1,897L sin unit tests para SI reconstruction |
| KPIs | **2.0** | Peor subsistema | 4-5 servicios duplicados, resultados pueden divergir |
| Geocercas | 3.0 | Producción con deuda | Geometría como `Record<string, unknown>`, sin validación |
| Alertas | 2.5 | Happy path + gaps | N+1 O(orgs × vehicles × types), timeout a escala |
| Reportes/PDF | 2.5 | Happy path + gaps | 6,795L combinadas backend+frontend, sin timeout |
| AI/FleetMind | 2.5 | Proof-of-concept+ | Sin timeout LLM, sin prompt injection protection |
| Command Center | 3.0 | Funcional, frágil | Max 3 retries → UI silenciosamente deja de recibir |
| Análisis Velocidad | 3.5 | Sofisticado | Viterbi + Valhalla, pero god file 2,242L |
| Lens/Umbrales | 3.0 | Producción con deuda | Return type `any`, cache sin type safety |
| Training | 3.5 | Separado, funcional | Schema divergence (6 onDelete mismatches) |
| Admin/Usuarios | 2.5 | Stub-level | 69L service, 18 prisma calls en routes |

**Interpretación:** El producto funciona — ingesta, detección de eventos y velocidad son genuinamente sofisticados. Pero la capa de datos es frágil: KPIs duplicados, N+1 en alertas, god files acumulando complejidad. Puede manejar demos y producción supervisada. No es self-healing ni auditable a escala.

---

## S2 — Auditability: 8/12

| Dimensión | Score | Evidencia |
|-----------|-------|-----------|
| **Event Reconstruction** | **2/2** | Session con GPS/Stability/Rotativo/CAN/Events completo. SessionProcessingReport. DataQualityMetrics. |
| **Raw/Calculated Separation** | **2/2** | Raw measurements → derived events → aggregated KPI. Correctamente separado. |
| **Rule Versioning** | **1/2** | Lens tiene version chain completo. GeofenceRule, AlertRule, GestorDeEvento: solo createdAt/updatedAt, sin history. |
| **E2E Traceability** | **1/2** | IngestionJob.sessionIds[] → Sessions (forward trace). Pero no hay FK bidireccional. Sin traceId en BullMQ workers. |
| **Config Audit Log** | **1/2** | AuditLog + ZoneAudit + auditSensitiveChanges middleware. Pero GeofenceRule, AlertRule, OrganizationConfig sin audit trail. |
| **AI Explainability** | **1/2** | AIUsageLog (tokens, model, endpoint). Citations en FleetMind. Pero RAG context no persistido, conversation models no en Prisma schema. |

**Gaps principales:**
1. Rule versioning incompleto (3 tipos de regla sin history)
2. IngestionJob → Session link es String[], no FK
3. AI context window no se persiste (no se puede responder "por qué FleetMind dijo X")

---

## S3 — Risk & Value Assessment

### Layer 1: Structural Risk — CRITICAL

- **Service layer collapse se ACELERA.** 273 prisma calls en controllers (era 145 — +88%). Cada feature nueva construida contra el patrón roto. El costo de arreglarlo se compone semanalmente.
- **God files dominan paths críticos.** IngestionService 3,432L + enhancedPDFExportService 4,556L son riesgo de deployment, no solo de mantenimiento.
- **4 implementaciones KPI garantizan drift.** Lógica de negocio desde 4 code paths produce números sutilmente diferentes. Esto surface en demos, reportes de cliente, o auditorías.

### Layer 2: Functional Risk — HIGH

- **Orphan sessions son corrupción silenciosa.** Mediciones parciales en estado ERROR. Todo análisis histórico puede incluir datos fantasma.
- **N+1 en notificaciones es vector de outage.** A medida que crece la flota, el volumen escala linealmente. Bajo carga, satura connection pool.
- **Bounding-box KPI fallback da valores incorrectos.** Clientes pueden tomar decisiones operacionales sobre KPIs erróneos sin saberlo.

### Layer 3: Audit Risk — HIGH

- **22% test coverage en plataforma multi-tenant comercial es indefensible en contexto de compliance.** Los 6 CLOSED-UNTESTED del Verify lo confirman.
- **T3-01 scheduledReports sin requireOrg es un leak multi-tenant ACTIVO.** No teórico — es un proceso corriendo.
- **361 inline 500s = telemetría de errores ciega.** No podés auditar lo que no podés observar.

### Layer 4: Value Unlock — 30-Day Focus

| Rank | Action | Effort | Impact | Why |
|------|--------|--------|--------|-----|
| **1** | T3-01 — requireOrg en scheduledReports | 5 min | CRITICAL | Multi-tenant leak activo. 1 línea cierra riesgo existencial. |
| **2** | T4-04 — Orphan session guard + migration | MEDIUM | HIGH | Restaura integridad de datos para todo analytics downstream. |
| **3** | T2-02 — Service layer: top 5 controllers | MEDIUM | CRITICAL | Arresta la regresión arquitectónica. Sin esto, cada sprint empeora. |

**Lo que NO entra en 30 días:** strictNullChecks, god file splits, test coverage expansion. Son multiplicadores sobre una base estable — y la base todavía no es estable. Parar la hemorragia antes de la reconstrucción.

---

*Generado: 2026-04-05 — audit-dobacksoft v9.0-CLOSABLE*
