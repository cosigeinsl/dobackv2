# Análisis Exhaustivo: Inconsistencias de Datos entre Panel, Visor y Exportación PDF

**Fecha:** 2026-02-13  
**Organización de prueba:** formación  
**Día de prueba:** 07/12/2025  
**Estado:** Análisis completado, corrección PDF aplicada

---

## 1. Resumen de Inconsistencias Detectadas

| Área | Panel de Control | Visor Operativo | Puntos Negros | Velocidad |
|------|------------------|-----------------|---------------|-----------|
| **Horas/tiempo** | 1h 27m | 3h 18min | — | — |
| **Kilómetros** | 23.0 km | 37.96 km | — | — |
| **Velocidad promedio** | 15.8 km/h | 11.5 km/h | — | — |
| **Eventos estabilidad** | 13 graves, 52 mod, 144 leves | 18 graves, 66 mod, 172 leves | 13 graves, 62 mod, 133 leves | — |
| **Incidencias (claves)** | Clave 2: 35m, Clave 3: 1h 25m | Clave 2: 06:30, Clave 3: 01:09:07, Clave 5: 01:44:28 | — | — |
| **Velocidad excesos** | 10 total (2 graves, 2 mod, 6 leves) | "Muchísimas más" visibles | — | — |
| **PDF** | — | Error: "No hay puntos GPS válidos" | — | — |

---

## 2. Fuentes de Datos Identificadas

### 2.1 Panel de Control (Métricas Generales + Incidencias)

- **Endpoint:** `GET /api/kpis/summary`
- **Servicio:** `KPIsSummaryService` → `kpisSummaryService.getSummary()`
- **Componentes:** `KPIsTab`, `EstadosYTiemposTab`
- **Cálculos:**
  - **Horas de conducción:** `kpiActivityService` → `timeOutside` (tiempo fuera parque) o `calculateDailySummariesForKPIs`
  - **Kilómetros:** `calculateDailySummariesForKPIs` o `calculateDistanceFromGPS` con smoothing
  - **Estados (claves):** `kpiTimelineService.getOperationalTimelineAggregation` → `operational_state_segments`
  - **Estabilidad:** `kpiStabilityService` → tabla `stability_events` con clasificación por SI
  - **Velocidad promedio:** `km_total / driving_hours`

### 2.2 Visor Operativo (Resumen del Día)

- **Endpoint:** `GET /api/telemetry-v2/visor/bootstrap`
- **Servicio:** `TelemetryV2Controller.getVisorBootstrap` → `getDailySummaryPayload`
- **Componente:** `DailySummaryPanel` (recibe `currentDailySummary` de `bootstrapDailySummary`)
- **Cálculos:**
  - **Distancia:** `calculateDistanceFromGPS` directo desde `GpsMeasurement` (batch)
  - **Duración:** `session.endTime - session.startTime` por sesión, sumado
  - **Eventos:** `stability_events` agrupados por severidad (grave/moderada/leve)
  - **Velocidad:** calculada desde puntos GPS

### 2.3 Puntos Negros (Incidencias de Estabilidad)

- **Endpoint:** `GET /api/hotspots/critical-points`, `GET /api/hotspots/ranking`
- **Servicio:** `HotspotsService` / clustering
- **Componente:** `BlackSpotsTab`
- **Cálculos:** Clustering espacial-temporal de `stability_events`, clasificación por SI

### 2.4 Velocidad (Excesos)

- **Endpoint:** `GET /api/speed/violations`
- **Servicio:** `SpeedViolationsService` con `agruparPorEpisodios`
- **Componente:** `SpeedAnalysisTab`, mapa en Visor
- **Cálculos:** Excesos desde `speed_violations`, agrupados por episodios

### 2.5 Mapa del Visor (puntos GPS)

- **Fuente 1 (mapa):** `GET /api/sessions/timeline` → `generateTimelineFromSessions` → `ruta.puntos`
- **Fuente 2 (export PDF):** `loadDailyRoute` → `TelemetryAPI.getRouteOverview` o `/api/session-route/{id}`

---

## 3. Causas Raíz de las Inconsistencias

### 3.0 ⚠️ CRÍTICO: Diferente zona horaria para filtrar sesiones

| Fuente | Filtro de sesiones |
|--------|--------------------|
| **Panel KPIs** | UTC: `startTime >= 2025-12-07 00:00 UTC` AND `startTime < 2025-12-08 00:00 UTC` |
| **Visor** | Madrid: `startTime >= 2025-12-06 23:00 UTC` AND `startTime <= 2025-12-07 22:59 UTC` (día 7 en Madrid) |

Una sesión que empieza a las 23:30 del día 6 (UTC) es **día 7 en Madrid** (00:30). El Panel la excluía; el Visor la incluía. **Conjuntos de sesiones distintos → métricas distintas.**

**Corrección aplicada:** `parseDates` en KPIs usa `getMadridDayBounds` cuando `from === to` (un solo día). Tras el cambio, hacer clic en "Actualizar" en el Panel para invalidar caché y obtener datos frescos.

### 3.1 Diferentes definiciones de "tiempo de operación"

| Fuente | Definición |
|--------|------------|
| **Panel KPIs** | `timeOutside` = suma de claves 2+3+5 desde `operational_state_segments` (inferido desde GPS+rotativo+geocercas) |
| **Visor** | `session.endTime - session.startTime` (duración bruta de la sesión) |

El Panel usa tiempo **inferido** por estados operacionales. El Visor usa duración **bruta** de la sesión. Si hay periodos sin cobertura o el procesamiento de estados difiere, los valores no coinciden.

### 3.2 Diferentes cálculos de distancia

| Fuente | Método |
|--------|--------|
| **Panel** | `calculateDailySummariesForKPIs` (puede usar `matcheddistance` de Session o GPS con smoothing) |
| **Visor** | `calculateDistanceFromGPS` directo desde `GpsMeasurement` con `enableSmoothing: true` |

Posibles diferencias en parámetros de smoothing, filtrado de saltos o uso de `matcheddistance` vs cálculo en tiempo real.

### 3.3 Diferentes clasificaciones de severidad

- **Panel / Puntos Negros:** Usan `classifySeverityFromSI()` con umbrales (≤0.20 grave, 0.20–0.35 moderada, 0.35–0.50 leve)
- **Visor:** `getDailySummaryPayload` agrupa por `severity` de `stability_events` (campo en BD)

Si el campo `severity` en BD no se actualiza con la misma lógica que `classifySeverityFromSI`, los conteos divergen.

### 3.4 Diferentes fuentes para claves operacionales

| Fuente | Origen |
|--------|--------|
| **Panel Estados** | `operational_state_segments` (procesamiento de archivos) o `kpiTimelineService` |
| **Visor** | `segments` del timeline (`/api/sessions/timeline`) |

El Panel puede usar `operational_state_segments` mientras el Visor usa los segmentos generados por `generateTimelineFromSessions`. Si no comparten la misma lógica de inferencia, los tiempos por clave difieren.

### 3.5 PDF: routeData vacío vs mapa con datos

- **Mapa:** Usa `timelineData.ruta.puntos` de `useSessionsTimeline` (mismo endpoint que el timeline)
- **Export PDF:** Usaba solo `routeData` de `loadDailyRoute` (getRouteOverview por sesión)

Si `loadDailyRoute` falla, tarda o devuelve vacío (p. ej. sesiones virtuales, IDs no encontrados), `routeData` queda vacío aunque el mapa muestre puntos desde el timeline.

**Corrección aplicada:** Usar `timelineData.ruta.puntos` como fallback cuando `routeData` está vacío.

### 3.6 Velocidad: filtros y agrupación

- **Panel Velocidad:** Puede aplicar filtros (rotativo, inPark, minSpeed) y agrupar por episodios
- **Mapa Visor:** Carga con `rotativoOn: 'all'`, `violationType: 'all'`, `inPark: 'all'`, `minSpeed: '0'`

Si el Panel aplica filtros más restrictivos, mostrará menos excesos que el mapa del Visor.

---

## 4. Recomendaciones de Unificación

### 4.1 Prioridad Alta

1. **Unificar cálculo de resumen diario**
   - Crear un servicio único `DailySummaryService` usado por:
     - Panel KPIs (cuando el rango es un solo día)
     - Visor bootstrap (`getDailySummaryPayload`)
   - Misma lógica para: distancia, duración, velocidad, eventos por severidad

2. **Unificar clasificación de severidad**
   - Garantizar que `stability_events.severity` se persista con `classifySeverityFromSI()`
   - O que todos los consumidores usen la clasificación en tiempo de lectura desde `si`/`details`

3. **Unificar tiempos por clave**
   - Una sola fuente: `operational_state_segments` o segmentos del timeline
   - Documentar cuál es la fuente de verdad y que Panel y Visor la usen

### 4.2 Prioridad Media

4. **Revisar parámetros de distancia**
   - Alinear `calculateDistanceFromGPS` entre Panel y Visor (smoothing, maxJumpKm, etc.)
   - Decidir si usar `matcheddistance` de Session o siempre recalcular desde GPS

5. **Revisar filtros de velocidad**
   - Documentar filtros por defecto en Panel vs Visor
   - Si el usuario espera ver "todos" los excesos, asegurar que ambos usen los mismos parámetros

### 4.3 Prioridad Baja

6. **Cache y force refresh**
   - El Panel usa cache de 5 min; el Visor puede tener cache distinto
   - Considerar `force=true` o invalidación cuando el usuario cambie filtros críticos

---

## 5. Correcciones Aplicadas

### 5.1 PDF (frontend)


**Archivo:** `frontend/src/components/sessions/SessionsAndRoutesView.tsx`

**Cambio:** En `handleExport`, cuando `routeData` está vacío pero `timelineData.ruta.puntos` tiene datos (los mismos que muestra el mapa), se construye un `routeData` de fallback desde el timeline para permitir la exportación PDF.

**Efecto:** El usuario puede exportar PDF aunque `loadDailyRoute` no haya poblado `routeData`, siempre que el timeline esté cargado y el mapa muestre la ruta.

### 5.2 Severidad y distancia (backend)

**Archivo:** `backend/src/controllers/TelemetryV2Controller.ts`

**Cambios:**
1. **Clasificación de severidad:** `getDailySummaryPayload` ahora usa `normalizeSI` + `classifySeverityFromSILower` (misma lógica que Panel y Puntos Negros). Solo cuenta eventos con SI ≤ 0.50.
2. **Distancia:** Parámetros de `calculateDistanceFromGPS` alineados con Panel (smoothingAlpha: 0.6, zona Madrid por defecto).

### 5.3 Unificación de filtrado de fechas (2026-02-13)

**Problema:** Estados y Tiempos, Puntos Negros, Velocidad y summary-by-session usaban UTC para interpretar fechas; Panel, Sesiones y Visor usaban Madrid. Conjuntos de sesiones distintos para el mismo día.

**Solución:** Función compartida `parseDateRangeForFilter` en `backend/src/utils/dateFormatters.ts`:
- Un solo día (from === to, sin 'T') → Europe/Madrid
- Rango multi-día o con hora → UTC

**Archivos modificados:**

| Archivo | Cambio |
|---------|--------|
| `backend/src/utils/dateFormatters.ts` | Nueva función `parseDateRangeForFilter` |
| `backend/src/routes/kpis/helpers.ts` | `parseDates` delega en `parseDateRangeForFilter` |
| `backend/src/routes/operationalKeys.ts` | estados-summary usa `parseDateRangeForFilter` |
| `backend/src/routes/hotspots.ts` | clusterEventsPostGIS usa `parseDateRangeForFilter` |
| `backend/src/routes/speedAnalysis.ts` | speed/summary usa `parseDateRangeForFilter` |
| `backend/src/routes/index.ts` | sessions/summary-by-session usa `parseDateRangeForFilter` |

**Efecto:** Todas las pestañas del dashboard (Panel, Estados y Tiempos, Puntos Negros, Velocidad, Sesiones, Visor) filtran por el mismo conjunto de sesiones cuando el usuario selecciona un solo día.

### 5.4 Corrección adicional - Rutas restantes (2026-02-13)

**Problema:** La corrección 5.3 dejó sin corregir 6 rutas/ramas que seguían usando UTC o `new Date()`.

**Archivos modificados:**

| Archivo | Ruta/Rama | Cambio |
|---------|-----------|--------|
| `backend/src/routes/index.ts` | /sessions/ranking | parseDateRangeForFilter para sesiones y eventos |
| `backend/src/routes/operationalKeys.ts` | /summary, /timeline | parseDateRangeForFilter |
| `backend/src/routes/speedAnalysis.ts` | /violations | parseDateRangeForFilter |
| `backend/src/routes/hotspots.ts` | critical-points (fallback JS) | parseDateRangeForFilter, lt en lugar de lte |
| `backend/src/routes/hotspots.ts` | ranking (fallback cuando PostGIS devuelve 0) | parseDateRangeForFilter, lt en lugar de lte |

---

## 6. Próximos Pasos Sugeridos

1. Validar la corrección del PDF con la organización "formación" y día 07/12/2025
2. Crear tareas para unificar `DailySummaryService` (backend)
3. Auditar `stability_events.severity` vs clasificación por SI
4. Revisar `operational_state_segments` vs segmentos del timeline para claves
