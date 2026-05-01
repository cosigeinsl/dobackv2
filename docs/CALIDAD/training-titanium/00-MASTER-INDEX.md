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
| `00-inventory-dobackv2-training.md` | Inventario del submódulo en dobackv2 (Agente Inventario-DB2). |
| `01-axes-findings.md` | Hallazgos por eje (código, datos, integración, seguridad, tests, ops, IA, valor, GH). |
| `02-cross-refutation.md` | **Doble juicio todos-contra-todos**: cada hallazgo evaluado por agente distinto (mantener / matizar / rechazar). |
| `03-survivors.md` | Hallazgos que sobreviven a la refutación. Esta es la verdad operativa. |
| `04-blueprint-titanium-v0.md` | Blueprint v0 del nuevo Training: arquitectura, dominio, contratos API, modelo de datos, auth, deployment, métricas de éxito, plan de migración. |
| `05-executive-closure.md` | Closure ejecutivo (semáforo, fortalezas, riesgos top, preguntas abiertas, plan 30/90 días). |

Inventarios de los repos hermanos viven en cada repo:
- `/home/user/training/docs/AUDIT-TITANIUM/00-inventory.md`
- `/home/user/training-ios/docs/AUDIT-TITANIUM/00-inventory.md`

---

## Estado de la auditoría

- [ ] Fase 1: Inventarios (3 paralelos)
- [ ] Fase 2: Auditoría por ejes con refutación cruzada
- [ ] Fase 3: Survivors consolidados
- [ ] Fase 4: Blueprint titanium v0
- [ ] Fase 5: Executive closure
- [ ] Fase 6: Commit + push + PRs en los 3 repos

(este índice se actualiza al completar cada fase)
