# Diagnóstico forense: speedLimit=20 en AUTOPISTA_AUTOVIA

**Fecha:** 2026-03-02  
**Coordenada:** lat=40.478301, lon=-3.879957 (Madrid/Alcobendas)

---

## 1. Registro en DB

**Query ejecutada:**

```sql
SELECT id, "sessionId", timestamp, lat, lon, speed, "speedLimit",
       source, "limitSource", confidence, "confidenceScore", "reviewStatus",
       "roadType", "vehicleId", "organizationId",
       "startTime", "endTime", "osmWayId", "valhallaSnippet"
FROM speed_violations
WHERE lat BETWEEN 40.468301 AND 40.488301
  AND lon BETWEEN -3.889957 AND -3.869957
ORDER BY timestamp DESC
LIMIT 50;
```

**Nota:** En el estado actual de la BD no hay registros con speedLimit=20 en esa zona (posible regeneración previa). El diagnóstico se basa en la reproducción con Valhalla y el análisis del flujo de código.

---

## 2. Reproducción Valhalla trace_attributes

**Comando ejecutado (PowerShell):**

```powershell
$body = @{
    shape = @(
        @{ lat = 40.478251; lon = -3.879907 },
        @{ lat = 40.478301; lon = -3.879957 },
        @{ lat = 40.478351; lon = -3.880007 }
    )
    costing = "auto"
    shape_match = "map_snap"
    filters = @{
        attributes = @("edge.id", "edge.way_id", "edge.speed_limit", "edge.road_class", "edge.use", "edge.name", "matched.distance_from_trace_point", "matched.type")
        action = "include"
    }
} | ConvertTo-Json -Depth 5

Invoke-RestMethod -Uri "http://localhost:8002/trace_attributes" -Method Post -ContentType "application/json" -Body $body
```

**Respuesta Valhalla (evidencia):**

```json
{
  "units": "kilometers",
  "edges": [
    {
      "speed_limit": 20,
      "way_id": 307790003,
      "id": 8999908649730,
      "use": "road",
      "road_class": "residential"
    }
  ],
  "matched_points": [
    { "type": "matched", "distance_from_trace_point": 21.98512 },
    { "type": "interpolated", "distance_from_trace_point": 14.755865 },
    { "type": "matched", "distance_from_trace_point": 8.15829 }
  ],
  "alternate_paths": []
}
```

---

## 3. Verificación OSM way_id

**Way 307790003:** [Avenida Guadarrama](https://www.openstreetmap.org/way/307790003)

- **Tipo:** vía residencial/urbana
- **maxspeed:** 20 km/h (según Valhalla)
- **Ubicación:** zona Alcobendas/San Sebastián de los Reyes, paralela a A-1/M-40

---

## 4. Diagnóstico (causa raíz)

### Hallazgo principal

| Fuente | speed_limit | road_class | roadType (en violación) |
|--------|-------------|------------|--------------------------|
| Valhalla | 20 | **residential** | — |
| Sistema (velocity) | — | — | **AUTOPISTA_AUTOVIA** |

**Causa raíz:** El sistema usa dos fuentes distintas para límite y tipo de vía:

1. **speedLimit:** viene de Valhalla `edge.speed_limit` (20) → correcto para el edge matcheado.
2. **roadType:** viene de `detectarTipoVia(speed)` basado en **velocidad observada** → si el vehículo iba a 95+ km/h, devuelve `AUTOPISTA_AUTOVIA`.

**Consecuencia:** El vehículo circulaba por la autovía (velocidad alta), pero Valhalla matcheó a una vía paralela residencial (Avenida Guadarrama) con límite 20. El sistema combina:
- Límite 20 (edge residencial)
- roadType AUTOPISTA_AUTOVIA (por velocidad)

→ **Inconsistencia:** speedLimit=20 + roadType=AUTOPISTA_AUTOVIA es imposible en la realidad.

### Evidencias adicionales

- **distance_from_trace_point:** 8–22 m → el trace está a cierta distancia del edge matcheado.
- **road_class:** residential → no es autopista.
- **way_id 307790003:** Avenida Guadarrama, vía urbana con maxspeed=20.

---

## 5. Plan de fix exhaustivo

### 5.1 Reglas duras de consistencia (SpeedResolver / speedAnalyzer)

| Regla | Ubicación | Acción |
|-------|-----------|--------|
| **R1:** Si `road_class` Valhalla ∈ {motorway, trunk} y `speed_limit` < 50 | `speedAnalyzer.ts` | Rechazar Valhalla, usar fallback por velocidad |
| **R2:** Si `road_class` Valhalla = residential y velocidad > 70 | `speedAnalyzer.ts` | Inconsistencia: match a vía paralela → rechazar o marcar DESCARTADA |
| **R3:** Si `roadType` (velocity) = AUTOPISTA_AUTOVIA y `speedLimit` (Valhalla) < 50 | `computeConfidenceAndReview` | Forzar `reviewStatus=DESCARTADA` |
| **R4:** Si `distance_from_trace_point` > 25 m | `speedAnalyzer.ts` | Reducir confianza o rechazar match |

### 5.2 Usar road_class de Valhalla para roadType

**Problema:** `tipoVia` se calcula solo con `detectarTipoVia(speed)`.

**Solución:** Cuando Valhalla devuelve `road_class`, usarlo para derivar `roadType`:

```typescript
// En detectarExcesosSesion, al construir pointExceso:
const valhallaRoadClass = valhallaResult?.roadClass;
const tipoVia = valhallaRoadClass
    ? mapValhallaRoadClassToTipoVia(valhallaRoadClass, speed)
    : detectarTipoVia(speed);
```

`mapValhallaRoadClassToTipoVia`: motorway/trunk → AUTOPISTA_AUTOVIA; primary/secondary → CONVENCIONAL; residential/living_street → URBANA_* o PLATAFORMA_UNICA.

### 5.3 Detección de match a vía paralela

Cuando `valhallaRoadClass` indica vía de baja jerarquía (residential, service) y la velocidad es alta (>70), considerar:
- Match a vía de servicio/rampa paralela a autovía.
- **Acción:** No usar `speed_limit` de Valhalla; usar fallback por velocidad o marcar DESCARTADA.

### 5.4 MapMatching: preferir edge de mayor jerarquía

**Limitación:** Valhalla trace_attributes no devuelve candidatos alternativos en el formato actual.

**Opciones:**
- Aumentar `search_radius` para ver si hay edges de mayor jerarquía (riesgo de peor matching).
- Si `distance_from_trace_point` > X y `road_class` es bajo: marcar match dudoso.
- Evaluar `matched.type === 'extrapolated'` como baja confianza (ya contemplado).

### 5.5 Observabilidad

**Persistir en speed_violations (o log estructurado):**

- `osmWayId` (ya existe)
- `valhallaSnippet` (ya existe) → asegurar que incluya:
  - `way_id`
  - `road_class`
  - `matchDistance` (distance_from_trace_point)
  - `matchType` (matched/ interpolated/extrapolated)

**Nuevo campo sugerido:** `valhalla_road_class` para auditoría y reglas.

---

## 6. PRs sugeridos

| # | Título | Archivos | Descripción |
|---|--------|----------|-------------|
| 1 | Regla R3: DESCARTADA si AUTOPISTA_AUTOVIA + speedLimit<50 | `speedAnalyzer.ts` | En `computeConfidenceAndReview`, añadir condición que fuerce DESCARTADA |
| 2 | Usar road_class Valhalla para tipoVia | `speedAnalyzer.ts` | `mapValhallaRoadClassToTipoVia` y uso en `detectarExcesosSesion` |
| 3 | Rechazar Valhalla cuando road_class/velocidad inconsistentes | `speedAnalyzer.ts` | Si residential + speed>70, no usar speed_limit de Valhalla |
| 4 | Umbral distance_from_trace_point | `speedAnalyzer.ts`, `MapMatchingService.ts` | Si matchDistance > 25 m, reducir confianza o rechazar |
| 5 | Persistir valhalla_road_class en violaciones | `prisma/schema.prisma`, `regenerar-violaciones-velocidad.ts` | Campo opcional para auditoría |

---

## 7. Comandos de reproducción

```powershell
# Valhalla trace_attributes (desde backend/)
powershell -ExecutionPolicy Bypass -File scripts/valhalla-trace-test.ps1

# Diagnóstico forense completo (cuando existan datos en DB)
npm run diagnostico:forense
```

---

## 8. Resumen ejecutivo

| Aspecto | Valor |
|---------|-------|
| **Causa raíz** | roadType por velocidad, speedLimit por Valhalla → inconsistencia cuando el match es a vía paralela |
| **Edge matcheado** | way_id 307790003 (Avenida Guadarrama, residential, maxspeed=20) |
| **Vehículo real** | Probablemente en A-1/M-40 (velocidad alta) |
| **Fix inmediato** | Regla R3: DESCARTADA si roadType=AUTOPISTA_AUTOVIA y speedLimit<50 |
| **Fix estructural** | Usar road_class de Valhalla para roadType; rechazar matches inconsistentes |
