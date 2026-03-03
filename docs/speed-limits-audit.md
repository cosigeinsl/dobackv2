# Auditoría del Sistema de Límites de Velocidad

**Fecha:** 2026-02-27  
**Objetivo:** Documentar el flujo actual, módulos, puntos de fallo y evidencia para el sistema de detección/regeneración de violaciones de velocidad en contexto de evaluación de bomberos.

---

## 1. Diagrama del Flujo Actual

```mermaid
flowchart TB
    subgraph Import [Import OSM]
        PBF[PBF Spain/Madrid]
        ImportScript[import-osm-madrid-speed-limits.ts]
        RSL[(road_speed_limits)]
        PBF --> ImportScript
        ImportScript --> RSL
    end

    subgraph Detection [Detección]
        GPS[GpsMeasurement]
        SA[speedAnalyzer.detectarExcesosSesion]
        LSL[LocalSpeedLimitService]
        SA --> LSL
        GPS --> SA
        RSL --> LSL
        LSL -->|mapToRoadTypeCode| DGT[getSpeedLimitForRoadType]
        DGT --> Limit[limite 20/30/50/80/90]
        SA -->|speed > limite| Exceso[ExcesoVelocidad]
    end

    subgraph Persist [Persistencia]
        Regenerar[regenerar-violaciones-velocidad.ts]
        Geofence[puntoDentroAlgunaGeocerca]
        SV[(speed_violations)]
        Exceso --> Regenerar
        Regenerar --> Geofence
        Geofence -->|fuera| SV
    end

    Import --> Detection
    Detection --> Persist
```

---

## 2. Módulos y Archivos

| Componente | Archivo | Función | Rol |
|------------|---------|---------|-----|
| Límite por punto | `backend/src/services/LocalSpeedLimitService.ts` | `obtenerLimiteVelocidad` | Consulta `road_speed_limits` (200 m), `mapToRoadTypeCode` + `getSpeedLimitForRoadType` |
| Detección excesos | `backend/src/services/speedAnalyzer.ts` | `detectarExcesosSesion` | Por cada punto GPS: `obtenerLimiteVelocidadOptimizado` → `limiteReal`; si `speed > limiteReal` y no outlier → ExcesoVelocidad |
| Persistencia | `backend/src/scripts/regenerar-violaciones-velocidad.ts` | `regenerarViolacionesVelocidad` | `detectarExcesosSesion` → por cada exceso: `puntoDentroAlgunaGeocerca` → si fuera, INSERT `speed_violations` |
| Import OSM | `backend/scripts/import-osm-madrid-speed-limits.ts` | `runImport`, `mapHighwayToRoadType`, `parseMaxspeed` | Parsea PBF, mapea highway → road_type, maxspeed (tag o default 50) |
| Config DGT | `backend/src/config/speedLimits.ts` | `getSpeedLimitForRoadType` | Límites camiones: AUTOPISTA 90, CONVENCIONAL 80, URBANA_2 50, URBANA_1 30, PLATAFORMA 20 |
| Diagnóstico | `backend/scripts/diagnostico-limites-velocidad.ts` | `main` | Verifica road_speed_limits y simula LocalSpeedLimitService en un punto |
| Geocercas | `backend/src/utils/geofencePointCheck.ts` | `puntoDentroAlgunaGeocerca` | Descarta violaciones dentro de geocercas (parques, etc.) |

---

## 3. Dónde se calcula speedLimit y excess

### 3.1 Cálculo del límite

1. **LocalSpeedLimitService.obtenerLimiteVelocidad(lat, lon, observedVelocity)**
   - Query: `SELECT maxspeed, road_type FROM road_speed_limits WHERE ST_DWithin(geom, punto, 200) ORDER BY maxspeed DESC, ST_Distance LIMIT 5`
   - Toma el primer resultado (mayor maxspeed, luego más cercano)
   - `mapToRoadTypeCode(road_type, maxspeed)` → RoadTypeCode
   - `getSpeedLimitForRoadType(roadType)` → límite DGT (20/30/50/80/90)
   - Si no hay match OSM: heurística por `observedVelocity` o default 50

2. **mapToRoadTypeCode (BUG identificado)**
   - Si `road_type` incluye PLATAFORMA o LIVING_STREET → devuelve PLATAFORMA_UNICA (20) **ignorando maxspeed**
   - Aunque OSM tenga `maxspeed=30` o `maxspeed=50`, se fuerza 20 km/h

### 3.2 Cálculo del exceso

- En `detectarExcesosSesion`: `exceso = speed - limiteReal` si `speed > limiteReal` y no es outlier
- Outlier: pico aislado sin puntos anteriores/posteriores con velocidad similar (±30%)
- Deduplicación: 3 s y ~50 m entre excesos consecutivos

---

## 4. Matching punto GPS ↔ vía

| Aspecto | Estado actual |
|---------|---------------|
| Método | Proximidad espacial con PostGIS |
| Query | `ST_DWithin(geom::geography, punto, 200)` |
| Orden | `ORDER BY maxspeed DESC, ST_Distance` |
| Map-matching | No hay Valhalla, OSRM ni trace_route |

**Problema:** En ciudad (calles paralelas, túneles, rebote GPS) el segmento más cercano puede ser una vía equivocada. Sin map-matching real, no se garantiza que el punto GPS esté asignado a la vía correcta.

---

## 5. Campos en speed_violations

| Campo | Origen | Notas |
|-------|--------|-------|
| speed, speedLimit, excess | speedAnalyzer | Por punto |
| roadType | `exceso.tipoVia` (detectarTipoVia por velocidad) | No siempre coherente con OSM |
| source | `exceso.limitSource` | osm \| heuristic \| default \| fallback |
| confidence | high (osm), medium (heuristic), low (default) | Categórico, no numérico |

**Falta:** `reviewStatus`, `confidenceScore`, `segmentId`/`osmWayId`, `startTime`/`endTime` (episodios agregados).

---

## 6. limitSource

| Valor | Origen |
|-------|--------|
| osm | Match en `road_speed_limits` con `maxspeed > 0` |
| heuristic | Sin match OSM; inferido por `inferRoadTypeFromVelocity(observedVelocity)` |
| default | Sin match OSM ni velocidad; 50 km/h (URBANA_2_CARRILES) |
| fallback | `limiteInfo` null; `resolverLimiteVelocidad(detectarTipoVia(speed), ...)` |

---

## 7. Puntos de fallo

| # | Fuente | Qué puede fallar | Impacto |
|---|--------|------------------|---------|
| 1 | **mapToRoadTypeCode** | PLATAFORMA_UNICA ignora maxspeed 30/50 | Falso positivo: límite 20 en calle 30/50 |
| 2 | **OSM desactualizado** | Límite cambiado pero OSM antiguo | Falso positivo |
| 3 | **OSM incompleto** | Vía sin geometría | Heurística o default 50 |
| 4 | **Matching por proximidad** | Calles paralelas, túneles, rebote GPS | Segmento equivocado |
| 5 | **maxspeed sin tag** | Default 50 en import; road_type domina | living_street → 20 aunque default 50 |
| 6 | **Violaciones por punto** | Un matching erróneo genera N violaciones | Amplifica el error |
| 7 | **Geocercas** | Violación dentro de geocerca se descarta | Sin trazabilidad del motivo |

---

## 8. Por qué falla el límite 20 en Madrid centro

### Causa (A): OSM con maxspeed=20 real
- Zona 20 real en OSM (correcto) o dato erróneo en OSM.

### Causa (B): road_type domina sobre maxspeed (principal)
- `mapToRoadTypeCode` prioriza `road_type` sobre `maxspeed`
- living_street/pedestrian → PLATAFORMA_UNICA en import
- Aunque OSM tenga `maxspeed=30` o `maxspeed=50`, se devuelve 20 km/h

**Evidencia en código** (`LocalSpeedLimitService.ts` líneas 40-42):
```typescript
if (rt.includes('PLATAFORMA') || rt.includes('LIVING_STREET')) {
    return 'PLATAFORMA_UNICA';  // Siempre 20, ignora maxspeed
}
```

### Causa (C): Matching erróneo
- Punto en calle 30/50, pero segmento más cercano es living_street a 150 m
- Calles paralelas, geometría OSM imprecisa

---

## 9. Reproducción del fallo

### Script de diagnóstico existente
```bash
npm run diagnostico:limites -- <lat> <lon>
```

### Script para listar violaciones con speedLimit=20
```bash
cd backend && npm run listar:violaciones-20
# Con coordenadas custom: npm run listar:violaciones-20 -- 40.40 40.45 -3.72 -3.65
```

### Query evidencia (Madrid centro: 40.40-40.45, -3.72 a -3.65)
```sql
SELECT sv.id, sv."sessionId", sv.lat, sv.lon, sv.timestamp, sv.speed, sv."speedLimit", sv.excess, sv.source, sv."roadType"
FROM speed_violations sv
WHERE sv."speedLimit" = 20
  AND sv.lat BETWEEN 40.40 AND 40.45
  AND sv.lon BETWEEN -3.72 AND -3.65
ORDER BY sv.timestamp DESC LIMIT 20;
```

### Ejemplos reales (plantilla para documentar tras ejecución)
| lat | lon | timestamp | speed | speedLimit | excess | source | roadType | Clasificación |
|-----|-----|-----------|-------|------------|--------|--------|----------|---------------|
| — | — | — | — | 20 | — | osm | — | A/B/C |

**Clasificación:**
- **(A)** OSM tiene maxspeed=20 en esa vía (dato malo o zona 20 real)
- **(B)** Vía sin maxspeed; default por tipo (living_street) → 20
- **(C)** Vía paralela errónea (matching malo)

---

## 10. Diagnóstico técnico

1. **OSM incompleto/incorrecto:** `maxspeed` ausente → default 50 en import; pero `road_type` de highway domina y fuerza 20 para living_street.

2. **Matching por proximidad:** En ciudad, 200 m pueden incluir varias vías; `ORDER BY maxspeed DESC` prioriza la de mayor límite, pero si todas son residenciales/living_street, se elige la más cercana con límite bajo.

3. **Violaciones por punto:** Amplifica el error: un matching erróneo genera N violaciones en vez de un episodio descartable.

4. **Sin map-matching real:** En Madrid centro NO se garantiza precisión alta sin Valhalla u otro motor de map-matching.
