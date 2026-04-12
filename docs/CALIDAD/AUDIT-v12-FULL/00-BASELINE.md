# AUDIT-v12-FULL — Baseline

**Commit:** `bd08383f`
**Fecha:** 2026-04-12
**Auditoría:** v12.0-FULL
**Modo:** Full Audit (con baseline v11-FULL)
**Skill:** audit-dobacksoft v9.0-CLOSABLE

---

## Scope

Todos los bloques (B1-B7). Auditoría end-to-end post-reingest de 6 meses.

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
| Node.js | v20.20.2 (producción) |
| npm | 10.8.2 |
| Prisma | 6.19.2 |
| TypeScript | ~5.9.3 |
| React | 18.x |
| Vite | 6.x |
| PostgreSQL | 17 + PostGIS |
| Redis | 7 |
| Valhalla | Activo (map matching habilitado) |
| Docker Compose | Producción |

---

## Delta vs v11

**Baseline anterior:** v11-FULL (2026-04-05, commit `91e684ae`)
**Commits entre auditorías:** ~30 commits
**Estado v11 al cierre:** 2 CRITICALs open, 6 HIGHs open

### Cambios significativos desde v11
- Full reingest from scratch (34.1M mediciones, 1,355 sesiones)
- Deploy pipeline desbloqueado (6 fixes CI/Docker/deps)
- OSM road_speed_limits importado (385,774 vías — antes 0)
- MIN_EPISODE_SAMPLES=5 en EventDetectorWithGPS (fix vehículo 11.11)
- Parser SI clamped a [0,1] (fix datos corruptos)
- Limpieza legacy: 220K líneas eliminadas (Python, CSV, prototipos)
- Documentación pipeline completa (docs/PIPELINE-INGESTA-PROCESAMIENTO.md)

---

## Métricas Codebase

| Métrica | v11 (abr 5) | v12 (abr 12) | Delta |
|---------|------------|-------------|-------|
| Archivos backend .ts | ~650 | ~600 | -50 (limpieza legacy) |
| Sesiones producción | ~1,787 | 1,355 | -432 (reingest limpio) |
| Mediciones estabilidad | ~38.2M | 34.1M | -4.1M (reingest limpio) |
| road_speed_limits | 0 | 385,774 | +385,774 |
| CI pipeline | ROTO | VERDE | FIXED |
| Deploy automático | ROTO | FUNCIONAL | FIXED |

---

## Producción (post-reingest 2026-04-12)

| Dato | Valor |
|------|-------|
| Sesiones | 1,355 |
| StabilityMeasurement | 34,128,904 |
| GpsMeasurement | 3,177,399 |
| RotativoMeasurement | 3,189,314 |
| SpeedViolations | 22,036 |
| StabilityEvents | 8,737 |
| GeofenceEvents | 7,028 |
| AdvancedVehicleKPI | 472 |
| road_speed_limits | 385,774 |
| Dispositivos activos | 4 de 8 (DOBACK023, 024, 027, 028) |

---

## Risk Register (heredado de v11 + actualizado)

### Riesgos Aceptados (no se re-reportan)

| ID | Severity | Domain | Descripción | Razón |
|----|----------|--------|-------------|-------|
| ACCEPT-01 | HIGH | data-integrity | CAN decoder stub | Documentado, no bloquea funcionalidad core |
| ACCEPT-02 | HIGH | multi-tenant | Raw queries sin orgId en algunos servicios | Defense-in-depth existente (requireOrg middleware) |
| ACCEPT-03 | MEDIUM | architecture | TypeScript strict:false | Migración de ~600 archivos, no viable en sprint |

---

*Baseline creada: 2026-04-12*
*Rúbrica congelada: v9.0-CLOSABLE scoring*
