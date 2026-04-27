# AUDIT-v12-FULL — Delta Report (vs v11)

**Baseline:** v11-FULL (2026-04-05, commit `91e684ae`)  
**Current:** v12-FULL (2026-04-12, commit `98aecda2`)

---

## Score Delta

| Área | v11 | v12 | Delta | Razón |
|------|:---:|:---:|:-----:|-------|
| Security | 3/10 | 4/10 | **+1** | 4 CRITICALs cerrados (refresh token, path traversal, port, SI norm) |
| Architecture | 5/10 | 5/10 | 0 | God files persisten, dead code sigue |
| Data Pipeline | 6/10 | 7/10 | **+1** | OSM import (385K vías), MIN_EPISODE_SAMPLES, parser SI clamp |
| Backend Code | 5/10 | 5/10 | 0 | Sin cambio significativo |
| Frontend | 4/10 | 4/10 | 0 | Sin cambio significativo |
| Testing/CI | 2/10 | 3/10 | **+1** | CI desbloqueado, env vars fix, tests pasando |
| Operations | 4/10 | 5/10 | **+1** | Deploy automático restaurado, OSM import |
| AI/Integrations | 6/10 | 6/10 | 0 | FleetMind existe pero sigue sin conectar |
| **TOTAL** | **4.2/10** | **4.9/10** | **+0.7** | |

---

## Findings por Estado

### FIXED (cerrados desde v11) — 7

| Finding v11 | Evidencia de cierre |
|-------------|---------------------|
| CI pipeline roto (env.ts process.exit) | `ci.yml` — env vars agregadas, CI verde |
| Deploy automático roto | Dockerfile.prod + typescript + dotenv fixes, deploy SUCCESS |
| road_speed_limits vacía (0 filas) | 385,774 vías importadas de OSM Madrid |
| Datos corruptos SI > 1.0 (4 filas) | Parser SI clamped + filas corregidas en prod |
| Puerto 9998 expuesto 0.0.0.0 | `docker-compose.yml` → `127.0.0.1:9998:9998` |
| Refresh token bypass blocklist | `AuthService.ts` — isUserBlocked check añadido |
| Training contamina KPIs | `AdvancedKPICalculationService.ts` — `type: { not: 'TRAINING' }` |

### NEW (no existían en v11) — 8

| Finding | Severity | Razón es NEW |
|---------|----------|-------------|
| Path traversal vehicleId | CRITICAL → CLOSED | No detectado en v11 (L3 insuficiente) |
| Doble normalización SI | CRITICAL → CLOSED | Descubierto por pipeline de datos v12 |
| SpeedLimitCorrection altera límites | HIGH | Descubierto al investigar 90% REJECTED |
| MIN_EPISODE_SAMPLES faltante en EventDetectorWithGPS | HIGH → CLOSED | Forense vehículo 11.11 |
| auditTrailController sin ruta (training) | LOW | Nuevo bloque B8 |
| WebfleetDriverResolver throw | LOW | Nuevo bloque B8 |
| Training 3 FKs sin onDelete | MEDIUM | Nuevo bloque B8 |
| Legacy /formacion paralelo | LOW | Nuevo bloque B8 |

### RECURRING (existían en v11, siguen abiertos) — 12

| Finding | Severity | ¿Cambió algo? |
|---------|----------|---------------|
| Sin backup automático BD | CRITICAL | Sin cambio |
| God files (10 archivos > 1,400L) | HIGH | Sin cambio |
| `as any` (169 ocurrencias) | HIGH | Sin cambio |
| Servicios huérfanos (15 archivos) | HIGH | Sin cambio — legacy-python eliminado pero 15 .ts persisten |
| 295/308 POST/PUT sin body validation | HIGH | Sin cambio |
| Prisma 180 relations 0 onDelete | HIGH | Sin cambio |
| N+1 en IngestionProcessor | MEDIUM | Sin cambio |
| Error handler no atrapa Prisma errors | MEDIUM | Sin cambio |
| 12.7% test coverage | MEDIUM | Leve mejora (multitenancy test corregido) |
| SSL renovación manual | MEDIUM | Sin cambio |
| Sin APM/error tracking | MEDIUM | Sin cambio |
| Tests integración disabled en CI | MEDIUM | Sin cambio (PLASMA sigue `if: false`) |

### REGRESSED — 0

Ningún finding cerrado en v11 volvió a aparecer.

---

## Métricas de Progreso

| Métrica | v11 | v12 | Trend |
|---------|:---:|:---:|:-----:|
| CRITICALs open | 2 | **1** | Mejorando |
| HIGHs open | 6 | **9** | Empeoró (más descubiertos, no regresiones) |
| Findings totales open | ~15 | **30** | Más descubiertos por B8 + T3 profundo |
| Findings CLOSED este ciclo | 0 | **7** | Sprint 1 efectivo |
| FALSE POSITIVES detectados | 0 | **3** | Judgment Day funcionando |
| Score técnico | 4.2 | **4.9** | +0.7 |
| Madurez producto | ~3.0 | **3.3** | +0.3 |
| Auditabilidad | ~7/12 | **9/12** | +2 puntos |

---

## Análisis

Los HIGHs subieron de 6 a 9 no por regresiones sino porque esta auditoría fue más profunda:
- T3 (Security) con L3 real descubrió body validation y SpeedLimitCorrection
- B8 (Training) es un bloque NUEVO que no existía en v11

La tendencia real es positiva: 7 findings cerrados, 0 regresiones, score +0.7.

El **único CRITICAL abierto** (backup automático) es el mismo desde v9. Es el finding más antiguo del proyecto.

---

*Delta Report generado: 2026-04-12*  
*Comparación v11 → v12 con Judgment Day validado*
