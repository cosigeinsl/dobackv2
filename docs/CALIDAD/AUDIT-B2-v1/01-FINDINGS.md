# Findings — B2: Ingestion Pipeline

**Ciclo:** B2-v1 | **Commit:** `0993d016` | **Fecha:** 2026-04-03

## Resumen

| Total | CRITICAL | HIGH | MEDIUM | LOW |
|-------|----------|------|--------|-----|
| **5** | 2 | 1 | 2 | 0 |

## Findings

### B2-01: Multi-tenant leak en deteccion de duplicados de sesion
**Severity:** CRITICAL | **Domain:** multi-tenant | **Action:** FIX
**Files:** `backend/src/services/upload/UnifiedFileProcessorV2.ts` (lines 1488-1495, 1585-1591)

Duplicate detection query busca por `vehicleId + startTime + endTime` SIN filtrar por `organizationId`. Si dos orgs tienen un vehiculo con el mismo ID y suben datos con timestamps similares, la segunda org no puede crear su sesion (o se asocia a la sesion de la primera org).

### B2-02: Session reads sin organizationId
**Severity:** CRITICAL | **Domain:** multi-tenant | **Action:** REFACTOR
**Files:** `backend/src/repositories/SessionRepository.ts` (lines 42, 61, 313)

`findSessionById(id)`, `findActiveSession(id)` y `getSessionStability(sessionId)` no requieren organizationId. Cualquier caller que use estos metodos puede leer sesiones de otra org.

### B2-03: Borrado de sesion sin transaccion
**Severity:** HIGH | **Domain:** data-integrity | **Action:** FIX
**Files:** `backend/src/repositories/SessionRepository.ts` (lines 140-179)

`deleteSession()` borra 7 tablas hijas en queries separados sin `$transaction`. Si falla a mitad, quedan mediciones huerfanas.

### B2-04: NaN/Infinity en calculo DRS sin validacion
**Severity:** MEDIUM | **Domain:** data-integrity | **Action:** FIX
**Files:** `backend/src/services/StabilityProcessor.ts` (lines 94-100)

`calculateDRS()` no valida que el input sea un numero valido ni que el output este en rango. Datos corruptos del CSV producen NaN que se guarda en la DB.

### B2-05: Errores de estabilidad silenciados como ceros
**Severity:** MEDIUM | **Domain:** data-integrity | **Action:** FIX
**Files:** `backend/src/services/StabilityProcessor.ts` (lines 61-77)

`processMeasurements()` retorna todos los valores en 0 si cualquier calculo falla. Un vehiculo con datos corruptos aparece como "perfectamente estable".
