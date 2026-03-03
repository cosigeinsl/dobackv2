# Auditoría completa: Sistema de límites de velocidad e infracciones

**Fecha:** 2026-02-27  
**Objetivo:** Documentar el flujo completo, fuentes de error y recomendaciones para garantizar precisión y trazabilidad ante reclamaciones.

---

## 1. Flujo completo (paso a paso)

```
┌─────────────────────────────────────────────────────────────────────────────────┐
│ FASE 0: PREPARACIÓN DE DATOS OSM                                                │
├─────────────────────────────────────────────────────────────────────────────────┤
│ 1. Descarga PBF (Geofabrik: Madrid o España)                                     │
│ 2. import-osm-madrid-speed-limits.ts:                                            │
│    - Parsea ways con tag highway                                                 │
│    - Mapea highway → road_type (AUTOPISTA_AUTOVIA, PLATAFORMA_UNICA, etc.)     │
│    - maxspeed: OSM tag o default 50                                              │
│    - Inserta en road_speed_limits (geom LINESTRING, maxspeed, road_type)         │
└─────────────────────────────────────────────────────────────────────────────────┘
                                    ↓
┌─────────────────────────────────────────────────────────────────────────────────┐
│ FASE 1: DETECCIÓN (por cada punto GPS de la sesión)                              │
├─────────────────────────────────────────────────────────────────────────────────┤
│ speedAnalyzer.detectarExcesosSesion()                                             │
│   → Carga GPS + Rotativo de la sesión                                            │
│   → Suaviza velocidades (opcional)                                               │
│   → Por cada punto:                                                              │
│       a) obtenerLimiteVelocidadOptimizado(lat, lon, speed)                        │
│       b) LocalSpeedLimitService.obtenerLimiteVelocidad():                         │
│          - Consulta road_speed_limits WHERE ST_DWithin(geom, punto, 200m)        │
│          - ORDER BY maxspeed DESC → elige segmento con mayor límite               │
│          - Si hay match: mapToRoadTypeCode + getSpeedLimitForRoadType → DGT      │
│          - Si NO hay match: heurística por velocidad o default 50                │
│       c) speed > limiteReal && !esOutlier() → ExcesoVelocidad                     │
│       d) Deduplicación (3s, ~50m)                                                │
└─────────────────────────────────────────────────────────────────────────────────┘
                                    ↓
┌─────────────────────────────────────────────────────────────────────────────────┐
│ FASE 2: PERSISTENCIA                                                             │
├─────────────────────────────────────────────────────────────────────────────────┤
│ regenerar-violaciones / UnifiedFileProcessorV2 / UploadPostProcessor               │
│   → Por cada exceso: puntoDentroAlgunaGeocerca() → si dentro, DESCARTA          │
│   → INSERT speed_violations (sessionId, timestamp, lat, lon, speed, speedLimit,   │
│      excess, violationType, roadType, rotativoOn, inPark, confidence, source)    │
│   → confidence: 'calculated' (fijo)                                              │
│   → source: 'speedAnalyzer' (fijo)                                                │
└─────────────────────────────────────────────────────────────────────────────────┘
                                    ↓
┌─────────────────────────────────────────────────────────────────────────────────┐
│ FASE 3: VISUALIZACIÓN / EXPORTACIÓN                                              │
├─────────────────────────────────────────────────────────────────────────────────┤
│ Frontend, PDF, reportes: muestran speedLimit y excess de speed_violations         │
└─────────────────────────────────────────────────────────────────────────────────┘
```

---

## 2. Fuentes de error y su impacto

| # | Fuente | Qué puede fallar | Impacto | Defendible ante reclamación |
|---|--------|------------------|---------|-----------------------------|
| 1 | **OSM desactualizado** | Límite cambiado (ej. zona 30 nueva) pero OSM antiguo | Falso positivo (marca exceso donde ya no aplica) | ❌ No: OSM no es fuente oficial |
| 2 | **OSM incompleto** | Vía sin geometría en OSM | Heurística o default 50 | ⚠️ Parcial: heurística es inferencia |
| 3 | **Geometría OSM imprecisa** | Autovía a 150m, residencial a 80m | Con radio 200m + ORDER BY maxspeed prioriza autovía | ✅ Sí: lógica documentada |
| 4 | **Varias vías en 200m** | Autovía 120 + rampa 80 + residencial 20 | ORDER BY maxspeed DESC → elige 120 | ✅ Sí |
| 5 | **Solo vía residencial en 200m** | GPS en autovía pero OSM no tiene segmento autovía cerca | Límite 20 o 50 (erróneo) | ❌ No: falso positivo grave |
| 6 | **maxspeed sin tag en OSM** | Default 50 para cualquier vía | Puede subestimar (autovía→50) o sobreestimar (zona 20→50) | ❌ No |
| 7 | **Heurística por velocidad** | Sin match OSM → inferir tipo por velocidad | 55 km/h → URBANA_2 (50). En autovía con tráfico = falso positivo | ⚠️ Parcial |
| 8 | **Default 50** | Sin OSM ni velocidad → 50 km/h | Arbitrario | ❌ No |
| 9 | **GPS impreciso** | Punto en calle paralela o desvío | Match a vía equivocada | ⚠️ Inherente a GPS |
| 10 | **Outlier de velocidad** | Pico aislado (error sensor) | Filtrado correctamente | ✅ Sí |
| 11 | **Geocercas** | Violación dentro de geocerca (parque, etc.) | Se descarta sin registrar motivo | ⚠️ Parcial: no hay trazabilidad |
| 12 | **Caché 7 días** | Mismo punto, límite antiguo en caché | Límite desactualizado si se reimportó OSM | ⚠️ Tras reimport, reiniciar backend |

---

## 3. Trazabilidad guardada

| Dato | ¿Se guarda? | Dónde |
|------|-------------|-------|
| Origen del límite (osm/heuristic/default/fallback) | ✅ Sí | `speed_violations.source` |
| Confianza (high/medium/low) | ✅ Sí | `speed_violations.confidence` |
| maxspeed raw de OSM | ❌ No | Solo límite DGT final |
| Distancia al segmento OSM | ❌ No | No sabemos si el match fue a 10m o 200m |
| ID del segmento OSM usado | ❌ No | No se puede verificar en OSM |
| Motivo de descarte por geocerca | ❌ No | Solo se descuenta, no se registra |
| Versión/fecha del extracto OSM | ❌ No | Documentar manualmente en operaciones |

---

## 4. Límites DGT para camiones (referencia)

| Tipo vía | Límite (km/h) |
|----------|---------------|
| AUTOPISTA_AUTOVIA | 90 |
| CONVENCIONAL_INTERURBANO | 80 |
| URBANA_2_CARRILES | 50 |
| URBANA_1_CARRIL | 30 |
| PLATAFORMA_UNICA | 20 |
| NO_PAVIMENTADA | 30 |
| En parque (geocerca) | 20 |

---

## 5. Recomendaciones para robustez y defensibilidad

### 5.1 Corto plazo (sin cambiar esquema)

1. **Regenerar siempre tras reimport OSM:** `npx tsx src/scripts/regenerar-violaciones-velocidad.ts`
2. **Reiniciar backend tras reimport:** limpia caché de límites (7 días TTL).
3. **Diagnóstico antes de reclamaciones:** `npm run diagnostico:limites -- <lat> <lon>` con coordenadas exactas de la violación.
4. **Documentar versión OSM:** anotar en operaciones qué extracto y fecha se usó (ej. spain-260226.osm.pbf, 2026-02-27).

### 5.2 Implementado (2026-02-27)

1. **`source` en speed_violations:** Ahora guarda 'osm' | 'heuristic' | 'default' | 'fallback' (origen del límite).
2. **`confidence` en speed_violations:** 'high' (osm), 'medium' (heuristic), 'low' (default/fallback).
3. **Uso ante reclamaciones:** Consultar `source` de la violación. Si source='osm' → más defendible. Si source='heuristic' o 'default' → requiere verificación manual.

### 5.3 Largo plazo (mayor precisión)

1. **Fuente oficial:** Integrar API DGT o base oficial de límites cuando exista.
2. **Tolerancia conservadora:** Considerar margen de error GPS (ej. ±5 km/h) para no sancionar en zona gris.
3. **Revisión humana:** Flujo para que un supervisor valide violaciones graves antes de que sean "firmes".

---

## 6. Checklist pre-producción

- [ ] Import OSM España completado (o Madrid si solo opera ahí).
- [ ] `npm run diagnostico:limites` muestra datos coherentes en zonas de operación.
- [ ] Regenerar violaciones tras cualquier cambio en OSM o lógica.
- [ ] Reiniciar backend tras reimport OSM.
- [ ] Documentar en operaciones: extracto OSM usado, fecha import, versión del código.
- [ ] Proceso definido para reclamaciones: ejecutar diagnóstico con coordenadas, revisar source del límite.

---

## 7. Resumen ejecutivo

**El sistema es una aproximación basada en OSM + heurísticas.** OSM no es fuente oficial; puede tener errores, desfases y huecos. Las violaciones con `source=osm` y match cercano son más defendibles; las que usan heurística o default, menos.

**Para minimizar riesgo ante reclamaciones:**
1. Usar extracto España completo (más cobertura).
2. Añadir trazabilidad (limitSource) para auditar cada caso.
3. Definir política: violaciones con source='heuristic' o 'default' requieren verificación manual antes de considerarse firmes.
4. Mantener registro de versiones OSM y fechas de import.
