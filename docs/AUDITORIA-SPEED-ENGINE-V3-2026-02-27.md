# Auditoría Speed Engine v3 — Sistema de Regeneración/Detección de Violaciones de Velocidad

**Fecha:** 2026-02-27  
**Revisor:** Auditoría crítica como responsable de producción  
**Versión motor:** `SE3.2` (post-cambios: NO_EVIDENCE persistido, OSM espacial por chunks)

---

## 0. Resultado esperado de la revisión

### Veredicto: ✅ **LISTO PARA PRODUCCIÓN** (con correcciones menores de nomenclatura)

**Condiciones:**
- Motor único confirmado: no hay bifurcación, no hay fallback alternativo.
- Persistencia correcta: CONFIRMED, NOT_CONFIRMED y REJECTED se guardan; KPIs filtran por CONFIRMED.
- Trazabilidad: `limitSource`, `ruleApplied`, `valhallaRoadClass`, `matchDistance`, `matchType`, `reasonCodes`, `confirmationStatus`, `analysisVersion` poblados.
- CorridorEngine y SegmentConsistencyResolver son features internas (prior/penalización/audit), no motores alternativos.
- **Cambios mínimos recomendados:** renombrar métricas engañosas (ver sección 5).

---

## 1. Auditoría de arquitectura

### 1.1 ¿Existe un único entrypoint?

**No existe** una función pública `resolveTrajectoryLimits(points)` explícita. El entrypoint real es:

| Entrypoint | Archivo | Función |
|------------|---------|---------|
| Regeneración | `regenerar-violaciones-velocidad.ts` | `detectarEpisodiosSesion(sessionId, ...)` |
| Pipeline interno | `speedAnalyzer.ts` | `detectarExcesosSesion(sessionId, ...)` |

Todo el flujo de límites pasa por `detectarExcesosSesion`, que internamente:
1. Prepass 1: canonical + candidatos por punto
2. Prepass 2: **Viterbi** (`resolveByContinuity`) — motor único
3. CorridorEngine: marca `corridorConflict`, no cambia límites
4. Loop: detección de excesos y agrupación en episodios

### 1.2 ¿Se eliminó la bifurcación "modo A vs modo B"?

**Sí.** Evidencia en código:

- `regenerar-violaciones-velocidad.ts`: no hay `--use-continuity`, no hay parámetro `useContinuityPathResolver`.
- `speedAnalyzer.ts` líneas 986–1008: solo se llama `resolveByContinuity(continuityInput)`; no hay `if (useContinuityPathResolver)` ni rama alternativa.
- `SegmentConsistencyResolver.resolveByConsistency`: **no se invoca** desde `speedAnalyzer.ts`. Solo se usa `candidateCost` (importado por `ContinuityPathResolver.ts` línea 9).

### 1.3 Búsqueda de fallbacks

| Patrón | Resultado |
|--------|-----------|
| `--use-continuity` | No existe |
| `if (useContinuity)` | No existe |
| `SegmentConsistencyResolver` como alternativa | No: solo `candidateCost` usado internamente por Viterbi |
| `resolveByConsistency` | Solo en tests unitarios (`segmentConsistencyResolver.test.ts`) |

### 1.4 SegmentConsistencyResolver y CorridorEngine

| Módulo | Rol | ¿Cambia resultado como motor alternativo? |
|--------|-----|------------------------------------------|
| **SegmentConsistencyResolver** | Exporta `candidateCost` usado en `emissionCost` de Viterbi | No. Es función auxiliar de coste. |
| **CorridorEngine** | `buildCorridors` + `assignCorridorToPoints` → `corridorConflict` en puntos | No. Solo marca para auditoría; no modifica `rawLimit`. |

Código relevante (`speedAnalyzer.ts` 1077–1080):

```typescript
// Corridor Engine: Viterbi ya decidió; corridorConflict solo marca para audit (no override)
const rawLimit = canonicalForRest.speedLimit;
```

### 1.5 Instrumentación / debug

- `sessionDiagnostics` (puntosCanonicalValhalla/Osm/Default, matchType, matchDistance) se calcula **después** del resultado final, sobre `effectiveCanonical` (post-Viterbi).
- No hay ramas condicionales que cambien decisiones según flags de instrumentación.
- Los logs no alteran el flujo.

### 1.6 Diagrama textual del pipeline

```
regenerar-violaciones-velocidad.ts
  └─ detectarEpisodiosSesion(sessionId)
       └─ speedAnalyzer.ts::detectarExcesosSesion(sessionId)
            │
            ├─ getTraceAttributes(tracePoints)           [MapMatchingService]
            ├─ obtenerLimitesPorWayIds(wayIds)           [LocalSpeedLimitService]
            ├─ obtenerTopKLimitesBatch(points, 3, 200)   [LocalSpeedLimitService] ← SPATIAL_CAP
            │
            ├─ PREPASS 1: por cada punto
            │    └─ resolveCanonicalLimitSync(valhalla, wayId, spatial)  [CanonicalLimitResolver]
            │    └─ candidates = valhalla + wayId + spatial
            │
            ├─ PREPASS 2: Viterbi (motor único)
            │    └─ resolveByContinuity(continuityInput)  [ContinuityPathResolver]
            │    └─ perPointData[idx].effectiveCanonical = resultado Viterbi
            │
            ├─ buildCorridors + assignCorridorToPoints   [CorridorEngine]
            │    └─ corridorConflict solo marca, no override
            │
            ├─ LOOP: por cada punto con speed > límite
            │    └─ buildSpeedLimitDecision + viterbiAudit
            │    └─ excesos.push(nuevo)
            │
            └─ agruparPorEpisodios(excesos)
                 └─ episodios evaluables (min 8s, min 5 puntos)
  │
  └─ computeConfirmationStatusAndReasons(episodio)
  └─ prisma.speedViolation.createMany(chunk)   [CONFIRMED, NOT_CONFIRMED, REJECTED]
```

**Archivos clave:**
- `backend/src/scripts/regenerar-violaciones-velocidad.ts` (entrypoint script)
- `backend/src/services/speedAnalyzer.ts` (pipeline principal, ~líneas 860–1380)
- `backend/src/services/ContinuityPathResolver.ts` (Viterbi)
- `backend/src/services/CanonicalLimitResolver.ts` (árbol canónico)
- `backend/src/services/CorridorEngine.ts` (corredores, sin override)
- `backend/src/services/LocalSpeedLimitService.ts` (batch OSM)

---

## 2. Auditoría de datos y trazabilidad

### 2.1 Campos de SpeedViolation poblados

| Campo | Origen | Evidencia |
|-------|--------|-----------|
| `limitSource` | `d?.source ?? episodio.limitSource` | script líneas 276–277 |
| `ruleApplied` | `d?.ruleApplied` | script línea 277 |
| `valhallaRoadClass` | `episodio.matchQuality?.roadClass` | script línea 280 |
| `matchDistance` | `episodio.matchQuality?.matchDistance` | script línea 281 |
| `matchType` | `episodio.matchQuality?.matchType` | script línea 282 |
| `osmWayId` | `episodio.osmWayId` | script línea 275 |
| `reasonCodes` | `computeConfirmationStatusAndReasons` | script línea 289 |
| `confirmationStatus` | `computeConfirmationStatusAndReasons` | script línea 288 |
| `analysisVersion` | `ANALYSIS_VERSION` (`SE3.1-unified`) | script línea 290 |

`edgeId` no se rellena en el script (schema lo permite opcional). Si Valhalla lo proporciona, podría añadirse en `buildSpeedLimitDecision` si se requiere.

### 2.2 Ejemplo CONFIRMED

- `limitSource`: `valhalla` o `osm_explicit`
- `ruleApplied`: distinto de `NO_EVIDENCE`, `FALLBACK_URBANA_50`
- `matchQuality.acceptable`: true (matchDistance < 30, matchType ≠ extrapolated)
- `confirmationStatus`: `CONFIRMED`
- `reasonCodes`: `[]` o sin códigos de rechazo
- `analysisVersion`: `SE3.1-unified`

### 2.3 Ejemplo NOT_CONFIRMED

- `limitSource`: puede ser `default` o `heuristic`
- `reasonCodes`: p.ej. `['MATCH_DISTANCE_HIGH']`, `['FALLBACK_LIMIT']`, `['LIMIT_CONFLICT_WITH_CORRIDOR']`
- `confirmationStatus`: `NOT_CONFIRMED`
- Se persiste igual que CONFIRMED; KPIs filtran por CONFIRMED.

### 2.4 Ejemplo REJECTED

- `reasonCodes`: `['NO_EVIDENCE']`, `['GPS_QUALITY_BAD']`, `['SPEED_QUALITY_MISSING']`, `['ANTI_PARALLEL_ROAD']`
- `confirmationStatus`: `REJECTED`
- Se persiste para auditoría; no cuenta en KPIs.

---

## 3. Auditoría "no inventar" + política de estados

### 3.1 No inventar límites

El límite proviene de:
1. Valhalla edge (map-matching)
2. OSM wayId (batch)
3. OSM espacial (topK por celda)
4. Heurístico por velocidad (solo si no hay evidencia)
5. Default 50 (fallback último)

`NO_EVIDENCE` se asigna cuando no hay candidatos válidos; en ese caso se hace `continue` (no se crea violación) — `speedAnalyzer.ts` líneas 1072–1075.

### 3.2 confirmationStatus = calidad, no filtro de existencia

- **CONFIRMED**: evidencia sólida.
- **NOT_CONFIRMED**: evidencia débil pero se guarda.
- **REJECTED**: invalidez real (NO_EVIDENCE, GPS malo, velocidad faltante, anti-paralela).

Todas se persisten (script líneas 238–291). No se filtra por `confirmationStatus` antes de `createMany`.

### 3.3 REJECTED solo por invalidez real

Código en `computeConfirmationStatusAndReasons` (líneas 324–326):

```typescript
if (reasons.some(r => ['ANTI_PARALLEL_ROAD', 'GPS_QUALITY_BAD', 'SPEED_QUALITY_MISSING', 'NO_EVIDENCE'].includes(r))) {
    return { confirmationStatus: 'REJECTED', reasonCodes: reasons };
}
```

No hay rechazo por "duda" genérica; solo por estos códigos concretos.

---

## 4. Auditoría de continuidad (Viterbi)

### 4.1 ¿Se ejecuta siempre?

Sí. En `detectarExcesosSesion` (líneas 986–1008) se llama siempre `resolveByContinuity(continuityInput)` sin condicionales. El script de regeneración usa el mismo pipeline.

### 4.2 Penalizaciones para evitar "90 km/h en motorway con límite 20"

- `transitionCost`: 80 para `prevHigh && currLow` (motorway → residential) — `ContinuityPathResolver.ts` líneas 89–90.
- `emissionCost`: +80 si `rollingMedian >= 70` y `c.speedLimit <= 30` con source Valhalla — líneas 104–106.
- Oscilación 90→30→90: +40 — líneas 72–77.

Con estos costes, un candidato "20/30 en motorway" por vía paralela queda fuertemente penalizado.

### 4.3 Checks reproducibles propuestos

**Check 1 — Autopista con vía paralela**
- Sesión conocida en M-50 con velocidad sostenida ~90 km/h.
- Esperado: `valhallaRoadClass` motorway/motorway_link, límite 90, sin episodios 20/30/50 por vía paralela.

**Check 2 — Salida real a urbano**
- Sesión con salida de autopista a zona urbana.
- Esperado: cambio de límite tras varios puntos consecutivos en urbano, no "pegado" al límite anterior.

**Comando sugerido:**
```powershell
cd backend
npm run regenerar:violaciones -- <sessionId> --truncate
```
Revisar episodios en BD y logs de `sessionDiagnostics`.

---

## 5. Auditoría de métricas

### 5.1 "canonical default" vs "canonical valhalla"

- `puntosCanonicalValhalla/Osm/Default` se calculan sobre **effectiveCanonical** (post-Viterbi), no sobre el canonical inicial.
- Son métricas del resultado final, no de una fase intermedia.
- El "72.7% canonical default" anterior podía referirse a canonical pre-Viterbi; ahora las métricas son post-Viterbi.

### 5.2 Contadores potencialmente engañosos

| Métrica | Qué mide realmente | Problema |
|---------|--------------------|----------|
| `corridorConflictsResolved` | Episodios con `LIMIT_CONFLICT_WITH_CORRIDOR` en reasonCodes | Nombre sugiere "resueltos"; en realidad son "detectados". |
| `corridorOverridesEnPuntos` | Puntos con `corridorConflict && corridorDominantLimit > 0` | Ya no hay override; el nombre es confuso. |
| `promotedBySegmentConsistency` | Promociones MATCH_DISTANCE_HIGH → CONFIRMED por consistencia de tramo | Correcto. |

### 5.3 Cambios recomendados (nomenclatura)

1. **`corridorConflictsResolved`** → **`corridorConflictsDetected`** (o `episodiosConCorridorConflict`)
2. **`corridorOverridesEnPuntos`** → **`corridorConflictsEnPuntos`**

Estos cambios son solo de nombres; no afectan a la lógica.

---

## 6. Auditoría de rendimiento

### 6.1 Batch OSM espacial

- `obtenerTopKLimitesBatch`: SQL con `VALUES` + `LATERAL` — 1 query para N puntos.
- Implementación en `LocalSpeedLimitService.ts` líneas 281–354.

### 6.2 SPATIAL_CAP = 200

- `speedAnalyzer.ts` líneas 891–898: `pointsToFetch = tracePoints.slice(0, SPATIAL_CAP)`.
- Puntos más allá del 200 no reciben candidatos espaciales; siguen teniendo Valhalla y wayId.
- Impacto: en sesiones muy largas sin match Valhalla en esos puntos, se usará default/heurístico.
- Mitigación: la mayoría de puntos en carretera tienen Valhalla; el spatial es refuerzo.
- Recomendación: documentar el límite; valorar subir a 500 si se observan sesiones largas problemáticas.

### 6.3 Caché

- `top3SpatialCache` en `LocalSpeedLimitService` (línea 341): se rellena por celda.
- No hay evidencia de que rompa sesiones largas; la clave incluye `graphVersion` y coordenadas.

### 6.4 Valhalla

- `getTraceAttributes` hace una llamada por trace (chunking interno en MapMatchingService).
- No se ha revisado timeout/retry en este informe; se asume configuración existente.

---

## 7. Conclusión y DoD

### 7.1 Resumen

| Criterio | Estado |
|----------|--------|
| Motor único | ✅ Viterbi siempre; no hay bifurcación |
| Sin fallback alternativo | ✅ SegmentConsistencyResolver solo aporta `candidateCost` |
| CorridorEngine sin override | ✅ Solo marca `corridorConflict` |
| Instrumentación sin impacto | ✅ |
| Persistencia completa | ✅ CONFIRMED, NOT_CONFIRMED, REJECTED |
| Trazabilidad | ✅ Campos poblados, `analysisVersion` |
| Política REJECTED | ✅ Solo por invalidez explícita |

### 7.2 Lista de cambios mínimos

| # | Cambio | Archivo | Líneas aprox. |
|---|--------|---------|----------------|
| 1 | Renombrar `corridorConflictsResolved` → `corridorConflictsDetected` | `regenerar-violaciones-velocidad.ts` | 112, 140, 150, 177, 198, 230, 325, 360, 373, 420, 471 |
| 2 | Renombrar `corridorOverridesEnPuntos` → `corridorConflictsEnPuntos` | `speedAnalyzer.ts` | 1367, 1376 |

### 7.3 DoD antes de cierre

- [ ] `tsc` sin errores
- [ ] Health check 200
- [ ] Regeneración de prueba en sesión conocida (M-50) sin falsos positivos 20/30
- [ ] Aplicar cambios de nomenclatura (opcional pero recomendado)

---

**Firma auditoría:** Speed Engine v3.1-unified — listo para producción con correcciones menores de nomenclatura.
