# Integración Valhalla: origen del límite de velocidad

**Objetivo:** Documentar de dónde sale `episodio.speedLimit`, qué campos usa Valhalla y la cadena de prioridad.

---

## 1. Campos Valhalla trace_attributes

### Request
```json
POST /trace_attributes
{
  "shape": [{ "lat": 40.42, "lon": -3.70 }, ...],
  "costing": "auto",
  "shape_match": "map_snap",
  "filters": {
    "attributes": [
      "edge.speed_limit",
      "edge.way_id",
      "edge.road_class",
      "edge.speed",
      "matched.edge_index",
      "matched.distance_from_trace_point"
    ],
    "action": "include"
  }
}
```

### Response (edge items)
| Campo | Descripción | Uso |
|-------|-------------|-----|
| `edge.speed_limit` | Límite legal OSM (maxspeed) | **Usado como límite** si existe y > 0 |
| `edge.speed` | Velocidad de routing (NO usar como límite) | Solo debug |
| `edge.way_id` | OSM way ID | Persistido como `osmWayId` |
| `edge.road_class` | Clase de vía (motorway, residential, etc.) | Solo debug |

**Importante:** `speed_limit` es el límite legal. `speed` es la velocidad de routing (puede ser estimada). Solo usamos `speed_limit`.

**Nota:** `edge.speed_limit` puede ser `null` o `0` cuando OSM no tiene tag maxspeed en ese edge. En ese caso usamos `way_id` para consultar `road_speed_limits` por `osm_way_id` (OSM_FROM_VALHALLA_WAY) antes del fallback espacial.

---

## 2. Cadena de prioridad

```
1. Valhalla edge.speed_limit (si existe y > 0)  → limitSource: 'valhalla'
2. OSM road_speed_limits (LocalSpeedLimitService) → limitSource: 'osm'
3. Heurística por velocidad observada → limitSource: 'heuristic'
4. Default por tipo de vía → limitSource: 'default' | 'fallback'
```

En `speedAnalyzer.ts`:
```typescript
if (valhallaLimit != null && valhallaLimit > 0) {
    rawLimit = valhallaLimit;
    rawSource = 'valhalla';
} else if (valhallaWayId != null) {
    const wayLimit = await localSpeedLimitService.obtenerLimitePorWayId(valhallaWayId);
    if (wayLimit) {
        rawLimit = wayLimit.speedLimit;
        rawSource = 'osm';  // OSM_FROM_VALHALLA_WAY
    } else {
        limiteInfo = await obtenerLimiteVelocidadOptimizado(...);
        rawLimit = limiteInfo?.speedLimit ?? resolverLimiteVelocidad(...);
        rawSource = limiteInfo?.limitSource ?? 'fallback';
    }
} else {
    limiteInfo = await obtenerLimiteVelocidadOptimizado(...);
    rawLimit = limiteInfo?.speedLimit ?? resolverLimiteVelocidad(...);
    rawSource = limiteInfo?.limitSource ?? 'fallback';
}
```

---

## 3. Por qué aparece LocalSpeedLimit tras Valhalla

Valhalla devuelve `speed_limit` **solo cuando OSM tiene tag maxspeed** en ese edge. Si el edge no tiene maxspeed, Valhalla devuelve `null` o `0`. En ese caso usamos fallback OSM (road_speed_limits) o heurística.

**Patrón típico:** trace_attributes responde OK, pero muchos edges no tienen `speed_limit` (vías sin maxspeed en OSM). Para esos puntos usamos LocalSpeedLimit.

---

## 4. Debug (DEBUG_VALHALLA=true)

El log muestra:
- `wayId` / `osmWayId`
- `speed_limit` (límite legal)
- `edge_speed` (routing, no usar)
- `road_class`
- `matchDistance` (distancia del punto al edge)
- `limitSource`: `VALHALLA_SPEED_LIMIT` o `MISSING_OR_ZERO`

---

## 5. Fuentes finales (limitSource)

| Valor | Origen |
|-------|--------|
| `valhalla` | edge.speed_limit de Valhalla |
| `osm` | road_speed_limits (consulta espacial) |
| `heuristic` | Inferencia por velocidad observada |
| `default` | Límite por tipo de vía (ej. 50 urbana) |
| `fallback` | Cuando no hay info de OSM |

---

## 6. Invalidación de caché

Tras reimportar OSM (`npm run import:osm-madrid`) o regenerar tiles de Valhalla:

1. Actualizar `OSM_GRAPH_VERSION` en `.env` (ej. `2026-02` → `2026-03`).
2. Ejecutar `npm run speedlimit:invalidate-cache` (o reiniciar el backend).
3. La clave de caché incluye `graphVersion`, por lo que cambiar la versión invalida efectivamente las entradas antiguas.

---

## 7. Cómo generar los 5 casos Madrid centro (speedLimit=20)

Para documentar causa + decisión (EVALUABLE/DUDOSA):

1. Ejecutar regeneración con debug:
   ```bash
   DEBUG_VALHALLA=true npx ts-node src/scripts/regenerar-violaciones-velocidad.ts --sessionIds <id1>,<id2>,...
   ```

2. Filtrar sesiones en Madrid centro (lat ~40.41–40.43, lon ~-3.70–-3.68).

3. Para cada episodio con `speedLimit=20`:
   - **Causa:** `limitSource` (valhalla | osm | heuristic | default)
   - **Decisión:** `reviewStatus` (EVALUABLE | DUDOSA) según `computeConfidenceAndReview`

4. Documentar en tabla:
   | Sesión | Episodio | limitSource | speedLimit | reviewStatus | Notas |
   |--------|----------|-------------|------------|--------------|-------|
