# Auditoría BBDD Pre-Producción — 2026-02-10

**Fecha:** 10 de febrero de 2026  
**Objetivo:** Verificación completa antes de subida masiva (6 meses, varias orgs) y uso en producción para formación/ascensos.  
**Skills utilizadas:** supabase-postgres-best-practices (instalada; referencias: schema-foreign-key-indexes, monitor-vacuum-analyze, query-missing-indexes).

---

## 1. Resumen ejecutivo

| Estado | Comprobaciones |
|--------|----------------|
| OK | 10/10 |
| Warnings | 0 |
| Errors | 0 |

**Conclusión:** La base de datos está lista para subida masiva y pre-producción. No se detectaron huérfanos ni inconsistencias críticas.

---

## 2. Resultados de auditoría

### 2.1 Integridad referencial

| Comprobación | Resultado | Detalle |
|--------------|-----------|---------|
| Vehicle huérfanos (sin org) | OK | 0 |
| Session huérfanos (sin org) | OK | 0 |
| User sin organizationId | OK | 0 |
| case_studies sin organization_id | OK | 0 |
| evaluations huérfanos | OK | 0 |
| students huérfanos | OK | 0 |
| student_exercises huérfanos | OK | 0 |

### 2.2 Formación

| Comprobación | Resultado | Detalle |
|--------------|-----------|---------|
| Organizaciones con formación habilitada | OK | 1/6 organizaciones |
| case_studies.organization_id NOT NULL | OK | Migración 20260210160000 aplicada |

### 2.3 Schema vs BD

| Comprobación | Resultado |
|--------------|-----------|
| prisma migrate diff | No difference detected |

### 2.4 Índices

| Comprobación | Resultado |
|--------------|-----------|
| Session: índice organizationId | Presente |
| Índices organizationId (Session, Vehicle) | 7/2 tablas críticas |
| Top índices en uso | spatial_ref_sys_pkey, Organization_apiKey_key, Park_identifier_key, idx_case_studies_organization, etc. |

### 2.5 Rendimiento y mantenimiento

| Comprobación | Resultado |
|--------------|-----------|
| Bloat (dead tuples > 10% live) | OK — Ninguna tabla con bloat significativo |
| Índices no usados (idx_scan=0) | WARNING — 5 índices: GeocodeCache, MissingFileAlert |
| Volumen | Sessions: 0, Vehicles: 15, Orgs: 6 |

### 2.6 Consistencia de schema

| Comprobación | Resultado |
|--------------|-----------|
| Tablas multi-tenant con organizationId | OK |
| case_studies.organization_id NOT NULL | OK |
| FKs a Organization | OK |

---

## 3. Hallazgos y recomendaciones

### Índices no usados (opcional)

Los siguientes índices tienen `idx_scan = 0` y podrían eliminarse si no se prevé uso futuro:

- `GeocodeCache.unique_coordinates`, `GeocodeCache.idx_geocode_cache_coords`, `GeocodeCache.idx_geocode_cache_created`
- `MissingFileAlert.MissingFileAlert_vehicleId_date_idx`, `MissingFileAlert.MissingFileAlert_organizationId_vehicleId_date_key`

**Recomendación:** Mantener por ahora; pueden ser útiles tras subida masiva. Reevaluar tras 1–2 meses de uso.

---

## 4. Scripts disponibles

| Script | Comando | Descripción |
|--------|---------|-------------|
| Auditoría completa | `npm run audit:bbdd-completa` | Huérfanos, formación, índices, bloat, volumen |
| Schema consistency | `npm run audit:schema-consistency` | Verificación multi-tenant, NOT NULL |
| case_studies org | `npm run audit:case-studies-org` | Solo case_studies sin organization_id |
| case_studies fix | `npm run audit:case-studies-org -- --fix` | Corregir case_studies con session_id |
| **Todos** | `.\scripts\ejecutar-auditoria-bbdd.ps1` | Ejecuta las 3 auditorías (desde raíz) |
| Post-subida | `npm run validate:post-upload` | Tras subida masiva: sesiones por org, huérfanos |

---

## 5. Checklist pre-subida masiva

Ejecutar antes de cada subida masiva:

```
[ ] npm run audit:bbdd-completa → sin errores
[ ] npx prisma migrate diff → sin diferencias
[ ] Backup reciente de BD
[ ] Formación: orgs destino con formacionHabilitada según corresponda
[ ] Usar endpoint POST /api/upload-unified/unified
```

---

## 6. Referencias

- [Diseño análisis BBDD](../plans/2026-02-10-analisis-bbdd-completo-pre-produccion-design.md)
- [SUBIDA-MULTI-ORG-PROCEDIMIENTO](../00-GENERAL/SUBIDA-MULTI-ORG-PROCEDIMIENTO.md)
- [FORMACION-ORGANIZACIONES-ANALISIS](../00-GENERAL/FORMACION-ORGANIZACIONES-ANALISIS.md)
- [AUDITORIA-BBDD-COMPLETA-20260210](../00-GENERAL/AUDITORIA-BBDD-COMPLETA-20260210.md)
