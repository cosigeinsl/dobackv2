# 01 — Findings Consolidados

**Audit Cycle:** 2026-04-13  
**Agentes ejecutados:** T1, T3, T8, S1  
**Total hallazgos:** 14 (0 CRITICAL, 0 HIGH, 14 MEDIUM/LOW)

---

## Hallazgos por Severidad

### MEDIUM (5)

| ID | Agente | Descripción | Archivo | Estado |
|----|--------|-------------|---------|--------|
| M-001 | T3 | Login no valida formato email/contraseña antes de query DB | `backend/src/routes/auth.ts` | OPEN |
| M-002 | T3 | Script dev con API key hardcodeada (`create-dev-organization.ts`) | `backend/src/scripts/create-dev-organization.ts` | OPEN |
| M-003 | S1 | 15 servicios KPI consolidar a 1 (deuda técnica conocida) | `backend/src/services/kpi/` | OPEN |
| M-004 | S1 | Dashboard ejecutivo parcial (score 2/5) — falta ROI, FleetHealth | `frontend/src/pages/` | OPEN |
| M-005 | T8 | Archivos training no se guardan en `uploads/training/` (solo DB) | `backend/src/services/training/` | OPEN |

### LOW (9)

| ID | Agente | Descripción | Archivo | Estado |
|----|--------|-------------|---------|--------|
| L-001 | T3 | CSRF secret fallback en desarrollo (genera temporal por restart) | `backend/src/middleware/csrf.ts` | OPEN |
| L-002 | S1 | Lens/Umbrales no implementado como UI (score 1/5) | `frontend/src/` | OPEN |
| L-003 | S1 | UI Admin limitada — sin auditoría de cambios, permisos granulares | `frontend/src/components/admin/` | OPEN |
| L-004 | S1 | No hay refresh automático de datos en dashboard | `frontend/src/pages/UnifiedDashboard.tsx` | OPEN |
| L-005 | S1 | KPIs calculados en frontend (deberían ser backend) | `frontend/src/hooks/` | OPEN |
| L-006 | S1 | No hay explicación de cálculo de KPIs para usuarios finales | `frontend/src/` | OPEN |
| L-007 | S1 | Generación síncrona de reportes puede bloquear servidor | `backend/src/services/pdf/` | OPEN |
| L-008 | S1 | No hay exportación a Excel/CSV | `backend/src/services/reports/` | OPEN |
| L-009 | S1 | Interface AI/FleetMind limitada (solo texto, sin gráficos) | `frontend/src/pages/` | OPEN |

---

## Hallazgos por Agente

### T3 — Security & Multi-tenant (2 hallazgos)

| ID | Severidad | Descripción |
|----|-----------|-------------|
| M-001 | MEDIUM | Login no valida formato email/contraseña antes de query DB |
| M-002 | MEDIUM | Script dev con API key hardcodeada |
| L-001 | LOW | CSRF secret fallback en desarrollo |

### S1 — Product Maturity (8 hallazgos)

| ID | Severidad | Descripción |
|----|-----------|-------------|
| M-003 | MEDIUM | 15 servicios KPI consolidar a 1 |
| M-004 | MEDIUM | Dashboard ejecutivo parcial |
| L-002 | LOW | Lens/Umbrales no implementado como UI |
| L-003 | LOW | UI Admin limitada |
| L-004 | LOW | No hay refresh automático de datos |
| L-005 | LOW | KPIs calculados en frontend |
| L-006 | LOW | No hay explicación de cálculo de KPIs |
| L-007 | LOW | Generación síncrona de reportes |
| L-008 | LOW | No hay exportación a Excel/CSV |
| L-009 | LOW | Interface AI/FleetMind limitada |

### T8 — Training Module (1 hallazgo)

| ID | Severidad | Descripción |
|----|-----------|-------------|
| M-005 | MEDIUM | Archivos training no se guardan en `uploads/training/` |

### T1 — System Reconstruction (0 hallazgos)

Sin hallazgos — solo mapeo estructural.

---

## Resumen por Categoría

| Categoría | MEDIUM | LOW | Total |
|-----------|--------|-----|-------|
| Security | 2 | 1 | 3 |
| Architecture | 0 | 0 | 0 |
| Data Pipeline | 1 | 3 | 4 |
| Frontend | 1 | 4 | 5 |
| Training | 1 | 0 | 1 |
| **TOTAL** | **5** | **8** | **13** |

---

## Observaciones Clave

1. **Sin hallazgos CRITICAL o HIGH** — Sistema bien implementado en seguridad y multi-tenant.
2. **Deuda técnica en UI/UX** — Dashboard ejecutivo, Admin, Lens/Umbrales requieren trabajo.
3. **Consolidación de código** — 15 servicios KPI deben consolidarse.
4. **Training bien integrado** — 9/10 checklist satisfecho, solo gap en almacenamiento de archivos.

---

## Próximos Pasos

1. **Verify ejecutado** — Verificar cierre de hallazgos MEDIUM.
2. **Sprint 1** — Cerrar hallazgos MEDIUM (M-001 a M-005).
3. **Sprint 2+** — Cerrar hallazgos LOW según prioridad.
