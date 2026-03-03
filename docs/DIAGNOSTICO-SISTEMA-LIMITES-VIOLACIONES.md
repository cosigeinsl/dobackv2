# Diagnóstico técnico exhaustivo: Sistema de límites/violaciones determinista

**Fecha:** 2026-02-27  
**Objetivo:** Verificar que el sistema está blindado y no hay grietas.

---

## 1. Validación funcional obligatoria

### Comandos a ejecutar (requieren DATABASE_URL y Valhalla activo)

```powershell
cd backend

# A) Sesión "buena" - usar un ID de sesión con muchos puntos GPS y cobertura Valhalla
npx tsx src/scripts/regenerar-violaciones-velocidad.ts --audit-session <id_sesion_buena>

# B) Sesión "mala" - usar un ID de sesión con pocos puntos o fuera de Madrid
npx tsx src/scripts/regenerar-violaciones-velocidad.ts --audit-session <id_sesion_mala>
```

**Obtener IDs de sesión:**
```sql
-- Sesiones recientes de la org 9d91c088
SELECT id FROM "Session" 
WHERE "organizationId" = '9d91c088-5941-40d7-8ff0-7bcd104fd563' 
ORDER BY "startTime" DESC LIMIT 10;
```

### Verificaciones esperadas (según código)

| Verificación | Estado en código |
|--------------|------------------|
| Puntos con `ruleApplied = VALHALLA_EDGE_SPEED_LIMIT` | ✅ CanonicalLimitResolver línea 59-65: prioridad 1 |
| Puntos con `OSM_FROM_VALHALLA_WAY` | ✅ Prioridad 2 cuando wayIdMap tiene hit |
| Puntos con `OSM_MAXSPEED_EXPLICIT` / `OSM_ZONE_MAXSPEED` | ✅ Prioridad 3 desde spatialCache |
| `speedLimit` nunca 0 en CONFIRMED | ✅ NO_EVIDENCE hace `continue` (línea 842); excesos solo con límite > 0 |
| CONFIRMED con NO_EVIDENCE | ❌ **Imposible**: puntos NO_EVIDENCE se skipean antes de crear exceso |
| Sesión mala: NO_EVIDENCE → REJECTED | ✅ computeConfirmationStatusAndReasons línea 245-246 |
| Sesión mala: 0 episodios CONFIRMED | ✅ Si todos los puntos son NO_EVIDENCE, no hay excesos → 0 episodios |

---

## 2. Validación de performance

### Comandos

```powershell
cd backend

# Con concurrency 2
$start = Get-Date
npx tsx src/scripts/regenerar-violaciones-velocidad.ts 9d91c088-5941-40d7-8ff0-7bcd104fd563 --truncate --concurrency 2 --limit 50
$end = Get-Date
Write-Host "Tiempo total: $(($end - $start).TotalSeconds) segundos"

# Con concurrency 4
$start = Get-Date
npx tsx src/scripts/regenerar-violaciones-velocidad.ts 9d91c088-5941-40d7-8ff0-7bcd104fd563 --truncate --concurrency 4 --limit 50
$end = Get-Date
Write-Host "Tiempo total: $(($end - $start).TotalSeconds) segundos"
```

### Métricas a extraer del log

- Tiempo total
- "Sesiones procesadas" / "Total violaciones guardadas"
- Distribución limitSource (valhalla, osm_explicit, etc.)
- % DUDOSA, % speedLimit=20
- Errores en la salida

---

## 3. Verificación de batch y consultas

### Análisis de código (speedAnalyzer.ts líneas 773-842)

| Verificación | Resultado |
|--------------|-----------|
| ¿Consultas DB por punto dentro del loop? | **NO** ✅ |
| wayIds deduplicados con Set | **SÍ** ✅ `[...new Set(...)]` línea 774-776 |
| obtenerLimitesPorWayIds usa chunks de 500 | **SÍ** ✅ `BATCH_WAY_IDS_CHUNK_SIZE = 500` en LocalSpeedLimitService |
| OSM espacial cacheado por celda | **SÍ** ✅ `cellsToFetch` (Set), `spatialCache` (Map), `Promise.all` antes del loop |

### Flujo confirmado

1. **Antes del loop:** `getTraceAttributes` → `wayIdMap = obtenerLimitesPorWayIds(wayIds)` (1 o N queries por chunks)
2. **Antes del loop:** `cellsToFetch` = celdas únicas sin wayId hit; `Promise.all` llama `obtenerLimiteVelocidadOSM` por celda
3. **Dentro del loop:** solo `resolveCanonicalLimitSync`, `wayIdMap.get()`, `spatialCache.get()` — **cero await, cero prisma**

### Excepción (fuera del flujo principal)

- `obtenerLimiteVelocidadOptimizado` (línea 552) usa `obtenerLimiteVelocidad` — **solo en `processGPSArrayForSpeedAnalysis`**, no en `detectarExcesosSesion`.

---

## 4. Índices críticos

### Verificación en BD

```sql
SELECT indexname, indexdef 
FROM pg_indexes 
WHERE tablename = 'road_speed_limits';
```

### Índices creados por import-osm-madrid-speed-limits.ts (líneas 87-88)

```sql
CREATE INDEX IF NOT EXISTS idx_road_speed_limits_geom ON road_speed_limits USING GIST (geom);
CREATE INDEX IF NOT EXISTS idx_road_speed_limits_osm_way_id ON road_speed_limits (osm_way_id) WHERE osm_way_id IS NOT NULL;
```

**Nota:** La consulta espacial usa `geom::geography`. El GIST sobre `geom` (geometry) ayuda; para óptimo rendimiento con geography, considerar:

```sql
-- Opcional: índice explícito para geography (si las consultas son lentas)
CREATE INDEX IF NOT EXISTS idx_road_speed_limits_geog 
ON road_speed_limits USING GIST (geom::geography);
```

---

## 5. ConfirmationStatus blindado

### Reglas en computeConfirmationStatusAndReasons (speedAnalyzer.ts 211-259)

| Condición | → Estado |
|-----------|----------|
| `ruleApplied === 'NO_EVIDENCE'` | REJECTED ✅ |
| `antiParallelRejected` | REJECTED ✅ |
| `gpsQuality === 'BAD'` | REJECTED ✅ |
| `speedQuality === 'MISSING'` | REJECTED ✅ |
| `matchType === 'extrapolated'` | reasonCodes, luego NOT_CONFIRMED si no REJECTED |
| `matchDistance > 30` | reasonCodes, NOT_CONFIRMED |
| CONFIRMED requiere: source in {valhalla, osm_explicit, osm_zone}, matchOk, gpsOk, speedOk, ruleOk | ✅ |

### Casos que NO pueden ser CONFIRMED

- `ruleApplied = NO_EVIDENCE` → REJECTED (línea 245)
- `matchType = extrapolated` → reasonCodes incluye MATCH_EXTRAPOLATED; matchOk = false → NOT_CONFIRMED
- `matchDistance > 30` → matchOk = false (acceptable requiere < 30)
- `gpsQuality = BAD` → REJECTED
- `speedQuality = MISSING` → REJECTED

### Protección en cascada

Los puntos con NO_EVIDENCE **nunca generan exceso** (línea 842 `continue`). Por tanto, no pueden formar episodio ni llegar a `computeConfirmationStatusAndReasons` con NO_EVIDENCE. La comprobación en computeConfirmationStatusAndReasons es defensiva.

---

## 6. Informe final

### Estado general del sistema

| Aspecto | Valoración |
|---------|------------|
| **Determinismo** | ✅ Alto. Árbol canónico fijo: Valhalla → OSM wayId → OSM espacial → NO_EVIDENCE. Sin heurística en flujo principal. |
| **Auditabilidad** | ✅ Buena. decision, ruleApplied, rawOsmTags, valhallaSnippet, confirmationStatus, reasonCodes persistidos. |
| **Performance** | ✅ Batch por sesión. Sin consultas DB en el loop. |
| **Chunking Valhalla** | ✅ CHUNK_SIZE=500, OVERLAP=30. |

### ¿Dónde podría parecer que "adivina"?

1. **Histeresis (líneas 856-894):** Si el límite cambia, se mantiene el anterior 5 s. El `effectiveRuleApplied` puede ser de un punto previo. **Riesgo bajo:** el límite "pegado" viene de evidencia previa.
2. **resolveLimit20WithEvidence:** Puede cambiar 20 → 30 en calles primary/secondary/residential sin maxspeed=20. **Correcto:** evita falsos 20.
3. **obtenerLimiteVelocidadOptimizado:** Usado en `processGPSArrayForSpeedAnalysis` (debug/otro flujo) — sigue usando `obtenerLimiteVelocidad` (deprecated) con heurística. **No afecta** a `detectarExcesosSesion`.

### Riesgo de falsos positivos

- **Bajo.** CONFIRMED solo con source valhalla/osm_explicit, matchQuality OK, gps OK, speed OK, ruleApplied ≠ NO_EVIDENCE.
- Default 50 y heurística eliminados del flujo principal.
- NO_EVIDENCE no genera excesos.

### Riesgo de falsos negativos

- **Moderado.** Si hay muchos puntos sin cobertura OSM (fuera de Madrid) y Valhalla sin speed_limit, todos serán NO_EVIDENCE → 0 excesos.
- **Esperado:** sin evidencia no se sanciona.
- Posible mejora: modo "auditoría" que guarde NOT_CONFIRMED con heurística para revisión humana.

### Recomendaciones antes de cerrar

1. **Ejecutar auditorías reales** con `--audit-session` en sesión buena y mala y validar los JSON generados.
2. **Añadir confirmationStatus y reasonCodes al payload de audit** en `runAuditSession` para episodios.
3. **Métricas de distribución** en el resumen: % CONFIRMED, % NOT_CONFIRMED, % REJECTED.
4. **Verificar índices** con el SQL de la sección 4.
5. **Probar concurrency 4** frente a 2 para comprobar estabilidad y tiempos.

---

## 7. Resumen ejecutivo

El sistema está **correctamente implementado** según el plan determinista:

- OSM separado de heurística.
- NO_EVIDENCE cuando no hay evidencia; no se generan excesos.
- Batch por sesión sin consultas en el loop.
- Chunking con solape en Valhalla.
- ConfirmationStatus con reglas estrictas.
- CONFIRMED solo con evidencia sólida.

**Pendiente:** ejecutar las pruebas funcionales y de rendimiento con BD y Valhalla activos para validar en entorno real.
