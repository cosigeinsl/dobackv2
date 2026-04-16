# AUDIT-v13-INTEGRAL — Baseline

**Commit:** `a039dbfb057ae76c0fb0403fd7500b297b35bdfe`
**Fecha:** 2026-04-16
**Auditoría:** v13.0-INTEGRAL
**Modo:** Full incremental (con baseline v12-FULL)
**Skill:** audit-dobacksoft **v11.0-INTEGRAL** (4 capas, 16 agentes, 4 ejes, Executive Closure)

---

## Contexto

Esta auditoría es la primera en usar la metodología **v11.0-INTEGRAL** (4 capas técnicas).
La auditoría previa (v12-FULL, 2026-04-13) usó **v9.0-CLOSABLE** (solo Capa 1 Código).

**Valor incremental de v13 sobre v12:**
- Nueva **Capa 2 Integración** (T9) — backend↔frontend wiring, admin panel coverage, fake/mock
- Nueva **Capa 3 Datos** (T10) — data consistency, KPI vs BD, training isolation
- Nueva **Capa 4 Producto** (T11) — Playwright 3 viewports, responsive, UX
- Nuevo agente **T12 Documentation & Maintainability**
- **Git Archaeology** (T1 Step 7) — trabajo sólido vs deuda heredada vs bus factor 1
- **4º eje Classification** (problema real / mejora deseable / detalle cosmético)
- Reglas nuevas: INFERENCIA marcada + "si el repo no lo dice, dilo"
- **Executive Closure** con las 9 secciones obligatorias

**Agentes T2-T8 no se relanzan** — su output de v12-FULL está fresco (3 días).
Se consumen como baseline y se aplica delta tracking a sus findings.

---

## Scope v13

| Bloque | Cobertura v13 | Fuente |
|--------|--------------|--------|
| B1 Auth & Multi-tenant | INCREMENTAL (verify H-SEC-6) | v12 + Verify |
| B2 Ingestion Pipeline | Capa 3 (T10 new) | v12 + T10 |
| B3 API Surface | INHERITED de v12 | v12-FULL |
| B4 Data Layer | Capa 3 (T10 new) | v12 + T10 |
| B5 Frontend Core | Capas 2+4 (T9+T11 new) | v12 + T9 + T11 |
| B6 AI & Integrations | INHERITED de v12 | v12-FULL |
| B7 Ops & CI + Docs | INHERITED + T12 new | v12 + T12 |
| B8 Training Module | INHERITED de v12 | v12-FULL (v12 ya tuvo T8) |
| B9 Admin Panel | Capa 2 (T9 new) | T9 |

---

## Stack Detectado (a039dbfb)

| Componente | Versión/Estado |
|------------|---------------|
| Node.js | v20.20.2 (producción) |
| Prisma | 6.19.2 (`prisma-client-js` generator) |
| TypeScript | ~5.9.3 |
| React | 18.x |
| Vite | 6.x |
| Tailwind CSS | 4.x |
| PostgreSQL | 17 + PostGIS |
| Redis | 7 |
| UI libs | MUI 5 + Ant Design 5 + shadcn/ui + Leaflet |
| AI | OpenAI SDK 4 + FleetMind RAG |
| Maps | Valhalla + TomTom SDK |
| Deploy | GitHub Actions → VPS (CI verde) |

---

## Scale Real (commit a039dbfb)

| Métrica | v12 | v13 | Delta |
|---------|:---:|:---:|:-----:|
| Backend TS files | ~600 | **913** | +313 (incluye scripts y tests) |
| Frontend TS/TSX files | — | **793** | — |
| Routes files | — | **104** | — |
| Controllers | — | **59** | — |
| Services | — | **182** | — |
| Middleware | — | **48** | — |
| Pages (frontend) | — | **97** | — |
| Components (frontend) | — | **355** | — |
| Prisma models | ~94 (memoria) | **99** | +5 (drift — verificar) |

---

## Baseline Heredada de v12-FULL

### Exit criteria v12 (2026-04-13): MET
- 0 CRITICAL open
- 2 HIGH open (H-SEC-6, H-OPS-2)
- Score técnico: **5.9/10**

### Findings v12 que v13 debe VERIFICAR

| ID | Sev | Hallazgo | Plan v12 | v13 Verify |
|----|-----|----------|----------|-----------|
| H-SEC-6 | HIGH | GLOBAL_ADMIN orgId parcial — permite undefined en listing | Pending | **Verificar en v13** |
| H-OPS-2 | HIGH | Prisma ~177 relations sin onDelete (3 training ya done) | Pending | **Verificar + scope** |

---

## Risk Register Heredado (v12)

| ID | Severity | Dominio | Aceptado por | Condición re-apertura |
|----|----------|--------|---|---|
| RISK-01 | MEDIUM | architecture | Antonio Hermoso | Si se adopta strict mode progresivamente |
| RISK-02 | HIGH | architecture | Antonio Hermoso | Si god file necesita cambio → extract first |
| RISK-03 | MEDIUM | security (dead) | Antonio Hermoso | Si algún script Python importa alarm_processor |
| RISK-04 | MEDIUM | performance | Antonio Hermoso | Si bundle > 5MB o mobile lento |
| RISK-05 | LOW | architecture | Antonio Hermoso | Si /formacion confunde o duplica data |

**Los agentes v13 IGNORAN findings que coincidan con estos riesgos.**

---

## Producción (heredado v12, no re-verificado en v13)

- VPS `srv844849.hstgr.cloud` (2GB RAM)
- CI VERDE, Deploy FUNCIONAL
- 1,355 sesiones, 34.1M mediciones, 385K vías OSM
- Backup automático diario activo

---

## Agentes v13 a ejecutar (8 agents en paralelo)

### Wave 3 — Capas 2+3+4 (NUEVO v11.0)
- **T9** — Functional Completeness (backend↔frontend, admin panel 15 módulos, fake/mock detection)
- **T10** — Data Consistency (KPIs vs BD, training isolation, double-counting)
- **T11** — Product Experience (Playwright 3 viewports o static, responsive, UX)

### Wave 2 — NUEVO v11.0
- **T12** — Documentation & Maintainability (onboarding, ADRs, runbook, bus factor)

### Wave 1 — Step 7 nuevo
- **T1-archaeology** — Git Archaeology (churn, bus factor, trabajo sólido vs deuda heredada)

### Wave 4 — Estratégica (update con findings nuevos)
- **S1** — Product Maturity update (alimentado por T11)
- **S2** — Auditability update (alimentado por T10 + T12)
- **S3** — Risk & Value update + 30/90 day plan

---

*Baseline creada: 2026-04-16*
*Rúbrica congelada: v11.0-INTEGRAL scoring (4 capas ponderadas)*
*Próximo paso: lanzar 8 agentes en paralelo, consolidar en Executive Closure*
