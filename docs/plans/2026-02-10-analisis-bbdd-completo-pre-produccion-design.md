# Diseño: Análisis Completo BBDD Pre-Producción

**Fecha:** 2026-02-10  
**Objetivo:** Análisis exhaustivo de la base de datos DobackSoft antes de subida masiva (6 meses, varias orgs) y uso en producción para formación/ascensos.  
**Skills utilizadas:** supabase-postgres-best-practices (instalada en `.agents/skills/`).

---

## 1. Alcance del análisis

El análisis cubre cuatro dimensiones:

| Dimensión | Qué verifica | Skills aplicables |
|-----------|--------------|-------------------|
| **Subida masiva** | Modelo soporta carga multi-org; índices, constraints, FKs; no huérfanos | supabase-postgres-best-practices |
| **Auditoría técnica** | Consistencia, tipos, nullability, índices, rendimiento | supabase-postgres-best-practices |
| **Formación** | students, evaluations, case_studies, student_exercises; integridad por org | audit-schema-consistency |
| **Pre-producción** | Seguridad, conexiones, mantenimiento, backups | supabase-postgres-best-practices |

---

## 2. Fases del análisis

### Fase 1: Consistencia de schema (schema-consistency-checker)

- **Naming:** Tablas, columnas, índices, FKs (PascalCase vs snake_case; Prisma usa ambos).
- **Tipos:** IDs uniformes (UUID vs TEXT); FKs coherentes con tipos referenciados.
- **Nullability:** Campos que deben ser NOT NULL pero no lo son.
- **Constraints:** FKs faltantes, CHECKs para enums.

**Output:** Lista de violaciones por severidad (error, warning, info).

**Ejecución:** Script de auditoría con Prisma (inspirado en schema-consistency-checker) o queries SQL manuales.

---

### Fase 2: Integridad referencial y huérfanos

- **Registros huérfanos:** Vehicle, User, Session, Organization, etc. sin referencias válidas.
- **Multi-tenant:** Todos los datos sensibles tienen `organizationId`; no hay fugas entre orgs.
- **Formación:** `case_studies`, `evaluations`, `students`, `student_exercises` con `organization_id` obligatorio.

**Ejecución:** Scripts (ej. `audit-case-studies-org.ts`) ya existentes; ampliar para otras tablas.

---

### Fase 3: Índices y rendimiento (postgresql-best-practices)

- **Índices existentes:** `pg_stat_user_indexes` para uso real.
- **Índices faltantes:** Queries frecuentes por `organizationId`, `startTime`, `vehicleId`, etc.
- **Índices no usados:** Eliminar si `idx_scan = 0`.

**Ejecución:** `EXPLAIN (ANALYZE, BUFFERS)` en queries críticas; revisar `pg_stat_statements`.

---

### Fase 4: Conexiones, seguridad y mantenimiento (database-expert)

- **Conexiones:** Pool de Prisma; `max_connections` vs uso real.
- **Seguridad:** Credenciales en env; no SQL injection; parámetros.
- **Mantenimiento:** VACUUM, ANALYZE; `n_dead_tup`; bloat.

**Ejecución:** Revisión de config y queries de diagnóstico.

---

## 3. Entregables

1. **Informe de auditoría:** [docs/04-auditorias/AUDITORIA-BBDD-PRE-PRODUCCION-2026-02-10.md](../04-auditorias/AUDITORIA-BBDD-PRE-PRODUCCION-2026-02-10.md) ✅
2. **Scripts consolidados:** `backend/scripts/audit-bbdd-completa.ts`, `audit-case-studies-org.ts` ✅
3. **Checklist de verificación:** Incluido en el informe ✅

---

## 4. Uso de las skills

| Skill | Cuándo invocar |
|-------|----------------|
| **supabase-postgres-best-practices** | Índices en FKs (schema-foreign-key-indexes), VACUUM/ANALYZE (monitor-vacuum-analyze), missing indexes (query-missing-indexes) |

Las skills están disponibles en Cursor; el agente las usará automáticamente al abordar tareas relacionadas.

---

## 5. Checklist de verificación pre-subida

```
[ ] Schema vs BD: prisma migrate diff sin diferencias
[ ] case_studies: audit-case-studies-org.ts sin NULL
[ ] Huérfanos: 0 en Vehicle, User, Session, Organization
[ ] Índices: organizationId en tablas multi-tenant
[ ] Formación: formacionHabilitada en orgs de destino
[ ] Backup: backup reciente antes de subida masiva
```

---

## 6. Referencias

- [AUDITORIA-BBDD-COMPLETA-20260210.md](../00-GENERAL/AUDITORIA-BBDD-COMPLETA-20260210.md)
- [FORMACION-ORGANIZACIONES-ANALISIS.md](../00-GENERAL/FORMACION-ORGANIZACIONES-ANALISIS.md)
- [SUBIDA-MULTI-ORG-PROCEDIMIENTO.md](../00-GENERAL/SUBIDA-MULTI-ORG-PROCEDIMIENTO.md)
