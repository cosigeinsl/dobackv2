# Health funcional y observabilidad — checklist (StabilSafe V3)

**Versión:** 1.0  
**Contexto:** `GET /health` y `GET /api/health` comprueban BD, Redis (si configurado), disco y uptime. Eso **no** equivale a salud del negocio (ingesta, colas, coherencia KPI).  
**Relacionado:** [PLAN-AUDITORIA-STABILSAFE-V3-UNIFICADO.md](PLAN-AUDITORIA-STABILSAFE-V3-UNIFICADO.md) §3.9.

---

## 1. Qué cubre hoy el health HTTP

| Check | Típicamente |
| ----- | ----------- |
| Database | Conexión / query simple |
| Redis | Ping si `REDIS_URL` |
| Disk | Espacio en volumen de datos |
| Uptime | Tiempo proceso Node |

**503** cuando el estado es `unhealthy` (p. ej. BD caída).

---

## 2. Comprobaciones funcionales recomendadas (no sustituyen /health)

Estas pueden vivir en **panel observabilidad** (`/api/observability/*`), cron interno o runbook manual.

| # | Comprobación | Indicador / acción |
| - | ------------ | ------------------ |
| F-1 | Cola BullMQ `reports` atascada | Jobs `waiting` o `active` > umbral de tiempo; alerta ops. |
| F-2 | Redis caído + informes programados | Ya reflejado en degraded; documentar que PDFs programados no se generan. |
| F-3 | Retraso ingesta | `IngestionJob` en PENDING antiguos (> N horas) por org; dashboard o query. |
| F-4 | Jobs PROCESSING huérfanos | Ver [pipeline-capas §1](../plans/2026-03-18-pipeline-capas-datos-stabilsafe.md); limpieza manual o job domingo. |
| F-5 | Drift KPI (muestra) | Tras regeneración, comparar una métrica entre `/api/kpis/summary?force=true` y `daily_kpi` para vehículo test (ver [MATRIZ-KPI](MATRIZ-KPI-CONSUMIDORES-V3.md)). |
| F-6 | Cron ejecutado | Log estructurado con `job=cron_missing_files` etc.; revisar última ejecución en observabilidad. |
| F-7 | Worker Node único | Si hay varias réplicas, lock de regeneración no es distribuido → documentar riesgo. |

---

## 3. Evolución opcional

- Endpoint **read-only** `/api/observability/functional-health` (ADMIN) que agregue F-1, F-3, F-4 sin mezclarlos en el contrato público de `/api/health`.
- Integración Sentry/APM para errores 5xx y latencia por ruta crítica (upload, summary KPI).

---

## 4. Criterio de hecho (fase posterior)

- [ ] Al menos **dos** comprobaciones de la tabla §2 expuestas o documentadas en runbook con query/SQL o panel.
- [ ] Runbook enlazado desde `docs/INFRAESTRUCTURA/` o observabilidad.

---

*No modificar el contrato 503 de `/api/health` sin consenso; ampliar en rutas internas.*
