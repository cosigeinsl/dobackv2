# Regeneración de violaciones de velocidad

**Objetivo:** Regenerar violaciones de velocidad para sesiones existentes con pipeline Valhalla + episodios + reglas anti-falsos positivos.

---

## 1. Qué hace el script

`backend/src/scripts/regenerar-violaciones-velocidad.ts`:

1. Carga sesiones (todas o por `organizationId`)
2. Para cada sesión: `detectarEpisodiosSesion()` → episodios de exceso
3. Filtra episodios dentro de geocercas (parques, etc.)
4. Calcula `confidenceScore` y `reviewStatus` por episodio
5. **No guarda** episodios `DESCARTADA` (contaminarían KPIs)
6. Borra violaciones previas de la sesión y crea nuevas (por chunks de 2000)

**Uso:**
```powershell
npx tsx src/scripts/regenerar-violaciones-velocidad.ts [organizationId] [--truncate]
```

---

## 2. Origen de `episodio.speedLimit`

El límite llega al episodio desde el **punto con máximo exceso** (`maxExceso`):

| Origen | Campo Valhalla | Descripción |
|--------|----------------|-------------|
| **Valhalla** | `edge.speed_limit` | Límite legal OSM (`maxspeed`). **NO** es routing speed ni estimación. |
| OSM | `road_speed_limits` | Consulta espacial a tabla OSM Madrid |
| Heurística | — | Inferencia por velocidad observada |
| Default | — | Fallback por tipo de vía |

**Valhalla:** `MapMatchingService.getTraceAttributes()` llama a `POST /trace_attributes` con el trace GPS ordenado. La respuesta incluye `edges[].speed_limit` (límite legal) y `edges[].way_id` (OSM way). Ver [Valhalla speeds](https://valhalla.github.io/valhalla/speeds/).

---

## 3. Cálculo de `confidenceScore` y `reviewStatus`

`computeConfidenceAndReview(episodio)` en `speedAnalyzer.ts`:

### Fórmula
- **sourceScore:** valhalla/osm = 1.0, heuristic = 0.5, default/fallback = 0.2
- **temporalScore:** duración ≥8s y ≥5 puntos = 1.0, si no 0.5
- **viaScore:** con `osmWayId` = 0.8, sin = 0.5
- `confidenceScore = 0.4×source + 0.3×temporal + 0.3×via`

### Regla anti-20
Si `speedLimit === 20` y:
- `limitSource` no es valhalla/osm, **o**
- duración < 12s, **o**
- puntos < 8  
→ `confidenceScore` se limita a 0.5 y `reviewStatus = DUDOSA`.

### reviewStatus
| Condición | reviewStatus |
|-----------|--------------|
| maxExcess < 5 km/h o confidenceScore < 0.4 | DESCARTADA |
| Límite 20 sospechoso (regla anti-20) | DUDOSA |
| confidenceScore ≥ 0.7, duración ≥ 8s, puntos ≥ 5 | EVALUABLE |
| Resto | DUDOSA |

---

## 4. Condiciones para episodio EVALUABLE

Un episodio se considera **evaluable** (apto para KPIs y evaluación) si:

1. `reviewStatus === 'EVALUABLE'`
2. No está dentro de geocerca
3. `confidenceScore >= 0.7`
4. `durationSeconds >= 8` y `totalViolations >= 5`
5. Límite **no** es 20 dudoso

Los episodios `DUDOSA` se guardan pero deben filtrarse en UI/KPIs cuando se quiera solo evaluables.

---

## 5. Campos en `speed_violations`

| Campo | Origen |
|-------|--------|
| `timestamp` | `episodio.peakTime` (punto de máximo exceso) o `startTime` |
| `lat`, `lon` | Punto con máximo exceso |
| `speedLimit` | `maxExceso.limite` (Valhalla edge.speed_limit si disponible) |
| `reviewStatus` | EVALUABLE \| DUDOSA |
| `confidenceScore` | 0–1 |
| `osmWayId` | OSM way_id del segmento (Valhalla edge) |
| `startTime`, `endTime` | Inicio y fin del episodio |

---

## 6. Map-matching (Valhalla)

- **Endpoint:** `POST /trace_attributes`
- **shape:** trace GPS ordenado temporalmente
- **shape_match:** `map_snap` (no nearest road)
- **Atributos:** `edge.speed_limit`, `edge.way_id`, `matched.edge_index`

`map_snap` hace map-matching real en ciudad (Madrid centro). `way_id` permite identificar el tramo y auditar límites.

---

## 7. Política de guardado

- **EVALUABLE:** se guarda
- **DUDOSA:** se guarda (para revisión manual)
- **DESCARTADA:** no se guarda

Las queries de KPIs deben filtrar por `reviewStatus = 'EVALUABLE'` cuando se quieran solo violaciones evaluables.

---

## 8. Diagnóstico Madrid centro (límite 20)

Para auditar falsos positivos con `speedLimit=20`:

```powershell
# Listar violaciones con límite 20 en Madrid centro
npx tsx scripts/listar-violaciones-speedlimit-20.ts

# Con DEBUG_VALHALLA para inspeccionar request/response Valhalla
$env:DEBUG_VALHALLA="true"; $env:ENABLE_VALHALLA_MAP_MATCHING="true"; npx tsx src/scripts/regenerar-violaciones-velocidad.ts <organizationId>
```

El script `listar-violaciones-speedlimit-20.ts` muestra: `source`, `reviewStatus`, `confidenceScore`, `osmWayId` para cada caso.

---

## 9. Rendimiento

- **Valhalla:** 4 GB RAM asignados al contenedor (`mem_limit` en docker-compose).
- **road_speed_limits:** Índice GIST sobre `(geom::geography)` para acelerar consultas ST_DWithin.

---

## 10. Acciones tras alineación de reportes (startTime/endTime)

Tras la alineación de `VehicleReportFichaService` y `OrgVehiclesIncidentsReportService` (filtro `startTime`/`endTime` NOT NULL, sin fallback a `timestamp`):

1. **Regenerar violaciones** para que todas las filas tengan `startTime` y `endTime` correctos:
   ```powershell
   cd backend
   npm run regenerar:violaciones -- <organizationId>
   # O para todas las orgs:
   npx tsx src/scripts/regenerar-violaciones-velocidad.ts
   ```

2. **Probar con rango corto:** Validar el reporte org-vehicles-incidents con 1 semana para comprobar si las horas son coherentes.

3. **Laboratorio de métodos:** Usar el botón "Ver laboratorio de métodos" en el diálogo de generación del reporte. **Método G (conservador)** es el más fiable: suma solo los intervalos entre puntos GPS consecutivos que superaron el límite — no interpola ni extrapola.

4. **Reportes en producción:** El reporte organizacional de vehículos e incidencias (PDF) usa **Método G** para la duración de exceso de velocidad. Ver [docs/DURACION-EXCESO-VELOCIDAD-METODOS.md](DURACION-EXCESO-VELOCIDAD-METODOS.md).
