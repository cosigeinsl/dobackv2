# AUDIT-v12-FULL — Closure Plan

**Fecha:** 2026-04-12 | **Target:** 0 CRITICALs, ≤3 HIGHs

---

## Exit Criteria

| Criterio | Target | Actual |
|----------|:------:|:------:|
| 0 CRITICALs open | 0 | **8** |
| ≤3 HIGHs open | ≤3 | **14** |
| Risk Register actualizado | Si | Pendiente |
| Verify ejecutado | Si | Pendiente |

---

## Sprint 1 — CERRAR AHORA (esta semana)

Ratio máximo impacto/esfuerzo. Solo FIX, no REFACTOR.

| # | ID | Sev | Dominio | Hallazgo | Esfuerzo |
|---|-----|-----|---------|----------|----------|
| 1 | C-T3-2 | CRITICAL | security | Path traversal vehicleId — regex + startsWith + orgId check | 2h |
| 2 | C-T3-1 | CRITICAL | security | Refresh token bypass blocklist — agregar isUserBlocked check | 1h |
| 3 | C-INF-3 | CRITICAL | operations | Puerto 9998 → `127.0.0.1:9998:9998` | 5min |
| 4 | C-DATA-5 | CRITICAL | data-integrity | Doble normalización SI — eliminar re-norm en UnifiedMetricsService | 2h |
| 5 | C-S3-1 | CRITICAL | security | `eval()` en alarm_processor.py → safe evaluator | 4h |
| 6 | H-T3-3 | HIGH | security | upload-simple.ts sin auth — unmount o agregar authenticate | 30min |
| 7 | H-T3-6 | HIGH | multi-tenant | GLOBAL_ADMIN orgId=undefined → requerir x-organization-id | 2h |
| 8 | H-INF-5 | HIGH | operations | .env secrets — rotar + verificar git history | 1h |

**Total Sprint 1: ~13 horas, 8 findings cerrados**

---

## Sprint 2 — CERRAR DESPUÉS (próximas 2 semanas)

| # | ID | Sev | Dominio | Hallazgo | Esfuerzo |
|---|-----|-----|---------|----------|----------|
| 9 | C-INF-4 | CRITICAL | operations | Backup automático BD — cron + pg_dump + offsite | 4h |
| 10 | C-BE-2 | CRITICAL | security | geofences.ts auth — router.use(authenticate, requireOrg) | 30min |
| 11 | H-T3-4 | HIGH | security | CSRF exempt list demasiado amplia | 2h |
| 12 | H-T3-5 | HIGH | security | 280/299 routes sin body validation | 3-5 días |
| 13 | H-BE-1 | HIGH | architecture | 20+ async handlers sin try/catch | 1 día |
| 14 | H-INF-6 | HIGH | operations | Secret scanning en CI (Gitleaks) | 2h |
| 15 | H-DATA-9 | HIGH | multi-tenant | Speed violations sin orgId | 2h |
| 16 | H-DATA-10 | HIGH | data-integrity | SpeedLimitCorrection altera límites válidos | 4h |
| 17 | H-INF-8 | HIGH | operations | CORS hardcoded localhost | 30min |

---

## Sprint 3 — ROADMAP (mes siguiente)

| # | ID | Sev | Dominio | Hallazgo | Esfuerzo |
|---|-----|-----|---------|----------|----------|
| 18 | M-* | MEDIUM | varios | N+1 ingestion, error handler, timestamp drift, dual detectors | 2 semanas |
| 19 | F-* | FRONTEND | architecture | God components, estado fragmentado, bundle, a11y | Roadmap |
| 20 | FEAT-1 | — | product | Conectar FleetMind al dashboard AI | 1 semana |
| 21 | FEAT-2 | — | product | Missing file alerts widget | 3 días |
| 22 | FEAT-3 | — | product | Reportes programados (activar ruta deshabilitada) | 1 semana |

---

## ACCEPT → Risk Register

| ID | Sev | Dominio | Razón |
|----|-----|---------|-------|
| ACCEPT-01 | HIGH | data-integrity | CAN decoder stub — documentado, no bloquea |
| ACCEPT-02 | MEDIUM | architecture | TypeScript strict:false — migración 600 archivos |
| ACCEPT-03 | MEDIUM | architecture | God files (refactor de meses) — riesgo controlado |
| ACCEPT-04 | MEDIUM | performance | Bundle frontend inflado (dual libs) — funcional |

---

## Timeline

| Sprint | Semana | Findings | Horas |
|--------|--------|----------|-------|
| Sprint 1 | 1 | 8 CRITICALs + HIGHs | ~13h |
| Sprint 2 | 2-3 | 9 HIGHs | ~5 días |
| Sprint 3 | 4-6 | MEDIUMs + Features | ~2 semanas |
| Verify | 7 | Re-auditoría Closure Set | 4h |

**Target post-Sprint 1:** 0 CRITICALs open, ~9 HIGHs open  
**Target post-Sprint 2:** 0 CRITICALs, ≤3 HIGHs → EXIT CRITERIA MET

---

*Closure Plan creado: 2026-04-12*  
*Ejecutar modo Verify después de Sprint 1 + Sprint 2*
