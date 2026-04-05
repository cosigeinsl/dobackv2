# AUDIT-v11-FULL — Baseline

**Commit:** `91e684ae`
**Fecha:** 2026-04-05
**Auditoría:** v11.0-FULL
**Modo:** Full Audit (con baseline v10-FULL)

---

## Scope

| Bloque | Descripción | Agentes |
|--------|-------------|---------|
| B1 | Auth & Multi-tenant | T3 |
| B2 | Ingestion Pipeline | T2, T4 |
| B3 | API Surface | T2, T3 |
| B4 | Data Layer | T2, T4 |
| B5 | Frontend Core | T6 |
| B6 | AI & Integrations | T7 |
| B7 | Ops & CI | T5 |
| ALL | System Reconstruction | T1 |

---

## Stack Detectado

| Componente | Versión |
|------------|---------|
| Node.js | v25.8.1 |
| npm | 11.11.0 |
| Prisma | 6.19.2 |
| TypeScript (backend) | ~5.9.3 |
| React (frontend) | 18.x |
| PostgreSQL | 17 |
| Redis | 7 |

---

## Delta vs v10

**Archivos cambiados:** 224
**Commits:** 1346e3f4 → 91e684ae

---

## Métricas Codebase

| Métrica | Valor |
|---------|-------|
| Archivos backend .ts | ~650 |
| Archivos frontend .tsx | ~400 |
| Líneas backend | ~180K |
| Líneas frontend | ~120K |
| Rutas API | ~200 |
| Controladores | ~57 |
| Servicios | ~80 |

---

## Baseline creada: 2026-04-05