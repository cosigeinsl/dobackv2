# Baseline — Full Audit v1: B1-B7

**Ciclo:** FULL-v1 | **Fecha:** 2026-04-03 | **Commit:** `89bd2e66`

## Scope

| Bloque | Modo | Baseline previa |
|--------|------|-----------------|
| B1: Auth & Multi-tenant | Delta (CERRADO en B1-v1) | `AUDIT-B1-v1/05-CLOSURE-REPORT.md` |
| B2: Ingestion Pipeline | Delta (findings abiertos en B2-v1) | `AUDIT-B2-v1/01-FINDINGS.md` |
| B3: API Surface | Discovery | Ninguna |
| B4: Data Layer | Discovery | Ninguna |
| B5: Frontend Core | Discovery | Ninguna |
| B6: AI & Integrations | Discovery | Ninguna |
| B7: Ops & CI | Discovery | Ninguna |

## Versiones

| Componente | Version |
|------------|---------|
| Node.js | v25.8.1 |
| @prisma/client | 6.19.2 |
| Express | ^4.18.2 |
| BullMQ | ^5.71.1 |
| ioredis | ^5.9.2 |
| OpenAI SDK | ^6.33.0 |
| jsonwebtoken | ^9.0.2 |
| TypeScript | 5.8 |
| PostgreSQL | 17 + PostGIS 3.5 |
| Redis | 7 |

## Baseline B1 (Cerrado)

5 findings, todos cerrados. Exit criteria cumplidos. Ver `AUDIT-B1-v1/05-CLOSURE-REPORT.md`.

## Baseline B2 (Abierto)

5 findings: 2 CRITICAL, 1 HIGH, 2 MEDIUM. Closure Plan existe pero Sprint 1 pendiente de verificacion.

| Finding | Severity | Action | Status |
|---------|----------|--------|--------|
| B2-01: Multi-tenant leak duplicados | CRITICAL | FIX | OPEN |
| B2-02: Session reads sin orgId | CRITICAL | REFACTOR | OPEN |
| B2-03: Borrado sin transaccion | HIGH | FIX | OPEN |
| B2-04: NaN en DRS | MEDIUM | FIX | OPEN |
| B2-05: Errores silenciados como 0 | MEDIUM | FIX | OPEN |

## Risk Register (Heredado de B1)

| Riesgo | Bloque | Severity |
|--------|--------|----------|
| TypeScript strict:false (898 archivos backend) | B3/B4 | MEDIUM |
| God Objects (IngestionService 3416L, ReportsController 2198L) | B2/B3 | MEDIUM |
| CI pipeline sin gates bloqueantes | B7 | MEDIUM |
| Test coverage 0% en ingestion pipeline | B2 | HIGH |
| ProtectedRoute duplicados en frontend | B5 | MEDIUM |

## Agentes Activos

| Agent | Bloques |
|-------|---------|
| T1: System Reconstruction | Todos |
| T2: Backend Code & Architecture | B2, B3, B4 |
| T3: Security & Multi-tenant | B1 (delta), B3 |
| T4: Data Pipeline & Integrity | B2, B4 |
| T5: Testing, CI & Operations | B7 |
| T6: Frontend Architecture | B5 |
| T7: AI & External Integrations | B6 |
| S1: Product Maturity | Todos |
| S2: Auditability & Traceability | Todos |
| S3: Risk & Value Assessment | Todos |
