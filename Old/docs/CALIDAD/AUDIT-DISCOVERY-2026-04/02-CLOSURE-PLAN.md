# 02-CLOSURE-PLAN.md — Plan de Cierre

**Ciclo:** AUDIT-DISCOVERY-2026-04  
**Fecha:** 2026-04-06

---

## Exit Criteria

```
✅ 0 hallazgos CRITICAL con estado OPEN
✅ ≤3 hallazgos HIGH con estado OPEN (cada uno con plan + fecha documentados)
✅ Todos los hallazgos del Closure Set tienen estado final asignado
✅ Risk Register actualizado con los ACCEPTED
```

---

## Hallazgos por Accionabilidad

### Columna 1: CERRAR AHORA (Sprint 1)

| # | Finding ID | Severity | Domain | Action | Files | Esfuerzo | Dependencias |
|---|-----------|----------|--------|--------|-------|----------|-------------|
| 1 | FINDING-T3-01 | CRITICAL | security | FIX | routes/index.ts | 2h | Ninguna |
| 2 | FINDING-T4-03 | CRITICAL | multi-tenant | FIX | servicios/*.ts | 8h | Ninguna |
| 3 | FINDING-T3-02 | HIGH | security | FIX | config/env.ts | 1h | Ninguna |
| 4 | FINDING-T7-01 | HIGH | ai | FIX | OpenAIResponsesService.ts | 2h | Ninguna |
| 5 | FINDING-T5-01 | HIGH | operations | FIX | workflows/*.yml | 2h | Ninguna |
| 6 | FINDING-T4-04 | HIGH | data-integrity | FIX | PostProcessingValidator.ts | 2h | Ninguna |

**Total Sprint 1:** 6 hallazgos (3 CRITICAL + 3 HIGH)

---

### Columna 2: CERRAR DESPUÉS (Sprint 2+)

| # | Finding ID | Severity | Domain | Action | Files | Esfuerzo |
|---|-----------|----------|--------|--------|-------|----------|
| 1 | FINDING-T4-01 | MEDIUM | data-integrity | FIX | ProcessingTrackingService.ts | 4h |
| 2 | FINDING-T4-02 | MEDIUM | data-integrity | REFACTOR | parsers/*.ts | 8h |
| 3 | FINDING-T2-01 | MEDIUM | architecture | REFACTOR | middleware/*.ts | 16h |
| 4 | FINDING-T2-02 | MEDIUM | architecture | FIX | routes/*.ts | 3h |
| 5 | FINDING-T6-01 | MEDIUM | architecture | REFACTOR | frontend/src/store/*.ts | 12h |
| 6 | FINDING-T5-02 | LOW | operations | FIX | docker-compose.yml | 1h |

**Total Sprint 2+:** 6 hallazgos

---

### Columna 3: ACEPTAR (Risk Register)

Por ahora, NO hay hallazgos para ACCEPT. Todos los encontrados son accionables.

---

## Prioridad de Implementación

### Sprint 1 (Esta semana)

**Día 1-2: Seguridad CRITICAL**
- FINDING-T3-01: Verificar uso de req.orgId en todas las rutas
- FINDING-T4-03: Añadir organizationId a TODAS las queries

**Día 3-4: Operaciones y AI**
- FINDING-T3-02: Validación de secrets en startup
- FINDING-T7-01: Error si OPENAI_API_KEY falta en producción
- FINDING-T5-01: Coverage gate en CI

**Día 5: Data Integrity**
- FINDING-T4-04: DataQualityMetrics obligatorio

---

## Verificación Post-Cierre

Para cada fix:
1. Verificar código cambió
2. Verificar root cause abordado
3. Verificar no hay regresiones
4. Asignar estado: CLOSED / CLOSED-UNTESTED / OPEN

---

## Tracking

| Finding | Estado | Fecha cierre | Verificado por |
|---------|--------|--------------|----------------|
| | | | |

---

*Documento generado automáticamente.*
