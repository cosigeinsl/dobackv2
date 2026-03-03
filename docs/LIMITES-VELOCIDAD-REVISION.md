# Revisión completa: Sistema de límites de velocidad

**Fecha:** 2026-02-27  
**Objetivo:** Documentar el flujo completo y puntos de fallo para excesos de velocidad incorrectos (ej. 20 km/h en Autovía del Norte).

---

## 1. Flujo de datos (resumen)

```
GPS (lat, lon, speed) 
    → speedAnalyzer.detectarExcesosSesion()
    → obtenerLimiteVelocidadOptimizado(lat, lon, speed)
    → LocalSpeedLimitService.obtenerLimiteVelocidad(lat, lon, speed)
    → [1] road_speed_limits (OSM) o [2] heurística o [3] default 50
    → getSpeedLimitForRoadType(roadType) → límite DGT camiones
    → speed > limite → violación
```

**Fuentes de violaciones:** `UnifiedFileProcessorV2`, `UploadPostProcessor`, `regenerar-violaciones-velocidad.ts`, `speedAnalysis` (tiempo real).

---

## 2. Componentes clave

### 2.1 LocalSpeedLimitService
- **Archivo:** `backend/src/services/LocalSpeedLimitService.ts`
- **Función:** Obtener límite DGT para camiones en (lat, lon).
- **Orden de prioridad:**
  1. Consulta `road_speed_limits` (radio 100 m, ORDER BY maxspeed DESC).
  2. Si no hay match OSM: heurística por velocidad observada.
  3. Si no hay velocidad: default 50 (URBANA_2_CARRILES).

### 2.2 road_speed_limits (tabla OSM)
- **Creación:** `scripts/import-osm-madrid-speed-limits.ts` o `SpeedLimitCorrectionService.createDefaultSpeedLimitsTable`.
- **Fuente OSM:** `madrid-latest.osm.pbf` (Geofabrik, Comunidad de Madrid).
- **Columnas:** `geom` (LINESTRING), `maxspeed`, `road_type`.
- **No está en schema Prisma** → se crea con SQL raw.

### 2.3 speedLimits.ts (DGT camiones)
- **Archivo:** `backend/src/config/speedLimits.ts`
- **Límites:** AUTOPISTA_AUTOVIA 90, CONVENCIONAL 80, URBANA_2 50, URBANA_1 30, PLATAFORMA_UNICA 20, NO_PAVIMENTADA 30.

### 2.4 Import OSM
- **Mapeo highway → road_type:** motorway/trunk → AUTOPISTA_AUTOVIA; living_street/pedestrian → PLATAFORMA_UNICA; residential/service → URBANA_*.
- **maxspeed:** Si OSM no tiene tag, default 50.

---

## 3. Puntos de fallo identificados

| # | Problema | Causa probable | Solución |
|---|----------|----------------|----------|
| 1 | Límite 20 en autovía | Segmento más cercano es living_street/residencial (rampa, zona servicio) | ORDER BY maxspeed DESC (ya aplicado) |
| 2 | Tabla vacía o inexistente | No se ejecutó import OSM o falló | Ejecutar import, verificar con script diagnóstico |
| 3 | Extracto OSM incorrecto | Madrid no incluye la zona o archivo corrupto | Usar madrid-latest.osm.pbf de Geofabrik |
| 4 | Radio 100 m insuficiente | Autovía a 120 m, residencial a 80 m | Radio aumentado a 200 m |
| 5 | Caché desactualizada | Violaciones antiguas con límites erróneos | Regenerar violaciones + reiniciar backend |
| 6 | ST_DWithin con geometry | SpeedLimitCorrectionService usa geom sin cast a geography | Solo afecta a TomTom fallback, no flujo principal |

---

## 4. Comandos de verificación

```powershell
# 1. Verificar que road_speed_limits existe y tiene datos
cd backend
npm run diagnostico:limites

# 2. Probar un punto concreto (San Agustín de Guadalix, A-1)
npm run diagnostico:limites -- 40.67 -3.61

# 3. Reimportar OSM (si hace falta)
# Madrid:  https://download.geofabrik.de/europe/spain/madrid-latest.osm.pbf
# España: https://download.geofabrik.de/europe/spain-latest.osm.pbf  (más cobertura, ~2 GB)
# Opción A - Script todo-en-uno (descarga + import):
npm run import:osm-spain:script
# Opción B - Manual: guardar en backend/scripts/data/ y luego:
npm run import:osm-madrid   # Madrid
npm run import:osm-spain    # España

# 4. Regenerar violaciones
npx tsx src/scripts/regenerar-violaciones-velocidad.ts [organizationId]

# 5. Reiniciar backend (limpiar caché)
.\iniciar.ps1
```

---

## 5. Cambios aplicados (2026-02-27)

1. **ORDER BY maxspeed DESC:** Priorizar vías con mayor límite cuando hay varios segmentos dentro del radio.
2. **Radio de búsqueda 100 → 200 m:** Cubrir autovías cuando OSM tiene geometría alejada del punto GPS.
3. **Eliminada validación de coherencia** (OSM bajo + velocidad alta → heurística): podía ocultar violaciones reales en zonas 20/30.
4. **Script de diagnóstico** para verificar datos OSM en un punto.

---

## 6. Próximos pasos si persiste el problema

1. Ejecutar `diagnostico-limites-velocidad.ts` con las coordenadas del punto problemático.
2. Si la tabla está vacía o no existe: ejecutar import OSM.
3. Si el diagnóstico muestra solo segmentos residenciales: valorar aumentar `SEARCH_RADIUS_M` a 150 m.
4. Si el extracto Madrid no cubre la zona: usar extracto España completo (`npm run import:osm-spain` tras descargar spain-latest.osm.pbf).
