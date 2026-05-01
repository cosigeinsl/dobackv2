# TRAINING TITANIUM — Auditoría Doble Juicio (todos contra todos)

**Objetivo:** reconstruir Training **desde cero** con bases de titanio. Para eso primero auditamos los **tres** activos existentes con un proceso adversarial (cada hallazgo refutado por agente distinto), y después emitimos un **blueprint v0** que solo retiene lo que sobrevive a la refutación.

**Activos auditados:**
- `cosigein/training` — backend Flask/Python (legacy, 19.4k LOC, 96 .py, 11 blueprints, 9 modelos, 56 sitios con SQL crudo).
- `cosigein/training-ios` — cliente iOS Swift (1.3k LOC, 24 .swift, 6 features, ~11 sitios `/api/`).
- `cosigein/dobackv2` — submódulo training dentro de la plataforma V3 (TS/Express/Prisma, ~25 archivos backend + ~34 frontend, 69 referencias `/api/training/`, modelos `Training*` en Prisma).

**Rama de trabajo (los 3 repos):** `claude/audit-system-titanium-base-H2wKo`

**Insumos previos relevantes:**
- `docs/CALIDAD/AUDIT-v15-KARPATHY/wave2-T8-training.md` (auditoría detallada del submódulo training en dobackv2 a HEAD 8c579120, 2026-04-17). **No se reaudita**, se cita y se refuta donde aplique.
- `docs/CALIDAD/AUDIT-v15-KARPATHY/08-EXECUTIVE-CLOSURE.md` y RISK-REGISTER.

---

## Estructura del entregable

| Archivo | Contenido |
|---|---|
| `00-MASTER-INDEX.md` | Este documento. Índice + estado. |
| `00-inventory-dobackv2-training.md` | Inventario del submódulo training en dobackv2 (47 endpoints, 10 modelos Prisma, 30 páginas frontend). |
| `01a-axis-CODE-ARCH.md` | Cluster A: Código + Arquitectura (~30 hallazgos). |
| `01b-axis-DATA-INTEG.md` | Cluster B: Datos + Integración (27 hallazgos, drift schema Flask vs Prisma). |
| `01c-axis-SEC-OPS.md` | Cluster C: Seguridad + Operaciones (36 hallazgos, semáforo por repo). |
| `01d-axis-PRODUCT-TESTS.md` | Cluster D: Producto + Tests + IA + Valor + GH (31 hallazgos). |
| `02-cross-refutation.md` | **Doble juicio todos-contra-todos**: 124 findings cruzados, veredictos sostenido/matizado/refutado/no-resuelto. |
| `03-survivors.md` | Hallazgos sobrevivientes (7 critical, 29 high) — verdad operativa. |
| `04-blueprint-titanium-v0.md` | Blueprint v0 (732 líneas): dominio, datos, API v1, auth+RBAC, eval rules, ingesta, frontend, infra, migración 30/06, tests, KPIs, riesgos. |
| `05-executive-closure.md` | Closure ejecutivo: semáforo, fortalezas, riesgos top, preguntas abiertas, plan 30/90 días, recomendación final. |

Inventarios de los repos hermanos viven en cada repo:
- `/home/user/training/docs/AUDIT-TITANIUM/00-inventory.md` — Flask, ~8 000 LOC, 13 blueprints, 9 modelos, ~5 % coverage.
- `/home/user/training-ios/docs/AUDIT-TITANIUM/00-inventory.md` — Swift 1.3k LOC, 6 features, ~11 endpoints `/api/v1/*` Flask, 0 % coverage.

---

## Decisión arquitectónica adoptada

- **Base canónica**: Flask 3 / Python (`cosigein/training`). Razón: el dominio legalmente cogente CMadrid (Convocatoria/Enrollment/Ranking/cierre/acta SHA-256/GDPR art. 22) vive sólo ahí, y el iOS oficial sólo lo consume.
- **Cliente único**: `cosigein/training-ios` apuntando a `/api/v1/*`.
- **Trasplantes desde dobackv2/TS**: (1) snapshot inmutable de reglas (`rulesSnapshot`+`inputSnapshot`), (2) middleware `g.org_id` derivado server-side desde JWT, (3) schemas Marshmallow/Pydantic obligatorios en POST/PUT.
- **Pre-demo (2026-05-11)**: aplicar RBAC-FIX-PLAN, eliminar mock data en manager y kiosko, Dockerfile gunicorn-eventlet productivo.
- **Deprecación**: `dobackv2/training/*` y `frontend/src/pages/{training,formacion}/*` con corte el 2026-06-30.

## Estado de la auditoría

- [x] Fase 1: Inventarios (3 paralelos).
- [x] Fase 2: Auditoría por ejes (4 clusters paralelos: A, B, C, D — 124 hallazgos).
- [x] Fase 3: Doble juicio cruzado + survivors consolidados.
- [x] Fase 4: Blueprint titanium v0.
- [x] Fase 5: Executive closure.
- [ ] Fase 6: Commit + push + PRs en los 3 repos.

## Métricas finales

- 3 inventarios + 4 dossiers de eje + 1 cross-refutation + 1 survivors + 1 blueprint + 1 closure = **10 entregables**.
- 124 hallazgos auditados → 100 sostenidos · 7 matizados · 2 refutados · 1 contradicción reconvertida en hipótesis · 14 pendientes de verificación.
- Severidad sobreviviente: **7 CRITICAL · 29 HIGH · 42 MEDIUM · 24 LOW · 15 INFO** (6 hallazgos positivos preservables).
- Coste estimado Q2: 65-75 días-persona. Riesgo principal: bus factor 1.
