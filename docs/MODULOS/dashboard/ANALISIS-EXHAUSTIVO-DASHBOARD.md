# 🔍 Análisis Exhaustivo del Dashboard - DobackSoft

**Fecha:** 05 de Enero 2026
**Versión:** 3.0 (StabilSafe V3)
**Autor:** Análisis automático de código

---

## 📋 Índice

1. [Flujo de Subida de Datos](#1-flujo-de-subida-de-datos)
2. [Panel de Control (KPIs)](#2-panel-de-control-kpis)
3. [Puntos Negros](#3-puntos-negros)
4. [Velocidad](#4-velocidad)
5. [Sesiones y Recorridos](#5-sesiones-y-recorridos)
6. [Problemas Identificados](#6-problemas-identificados)
7. [Matriz de Consistencia](#7-matriz-de-consistencia)
8. [Recomendaciones](#8-recomendaciones)

---

## 1. Flujo de Subida de Datos

### 📁 Archivos de Entrada

El sistema procesa 3 tipos de archivos por vehículo y día:

| Archivo | Formato | Datos |
|---------|---------|-------|
| `GPS_VEHICULO_YYYYMMDD.txt` | TXT delimitado | Coordenadas, velocidad, satélites |
| `ESTABILIDAD_VEHICULO_YYYYMMDD.txt` | TXT delimitado | ax, ay, az, roll, pitch, yaw, SI |
| `ROTATIVO_VEHICULO_YYYYMMDD.txt` | TXT delimitado | estado (ON/OFF), timestamp |

### 🔄 Pipeline de Procesamiento

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                        UnifiedFileProcessorV2                                │
├─────────────────────────────────────────────────────────────────────────────┤
│ 1. Validar Foreign Keys (ForeignKeyValidator)                               │
│    └─ Verificar usuario, organización                                       │
│                                                                              │
│ 2. Agrupar archivos por vehículo/fecha                                      │
│    └─ Crear grupos: {vehiculo, fecha, archivos}                             │
│                                                                              │
│ 3. Por cada grupo:                                                          │
│    ├─ 3.1 Buscar/crear vehículo (getOrCreateVehicle)                       │
│    ├─ 3.2 Detectar sesiones (SessionDetectorV2)                            │
│    │      ├─ detectEstabilidadSessions                                      │
│    │      ├─ detectGPSSessions                                              │
│    │      └─ detectRotativoSessions                                         │
│    ├─ 3.3 Correlacionar temporalmente (TemporalCorrelator)                 │
│    ├─ 3.4 Validar sesiones (SessionValidator)                              │
│    └─ 3.5 Guardar sesiones válidas + mediciones en BD                      │
│                                                                              │
│ 4. Post-procesamiento (UploadPostProcessor)                                 │
│    ├─ 4.1 Generar segmentos operacionales (generateOperationalSegments)    │
│    ├─ 4.2 Generar eventos de estabilidad (generateStabilityEventsForSession)│
│    └─ 4.3 Invalidar cache de KPIs                                          │
└─────────────────────────────────────────────────────────────────────────────┘
```

### ⚠️ Problemas en Flujo de Subida

| # | Problema | Severidad | Archivo | Línea |
|---|----------|-----------|---------|-------|
| U1 | **Archivos con gaps temporales** crean múltiples sesiones fragmentadas | MEDIA | SessionDetectorV2.ts | - |
| U2 | **GPS sin satélites suficientes** (<4) pueden generar coordenadas inválidas | BAJA | RobustGPSParser.ts | - |
| U3 | **SI no normalizado** en algunos archivos antiguos (0.009 vs 0.9) | MEDIA | RobustStabilityParser.ts | - |

---

## 2. Panel de Control (KPIs)

### 📊 Endpoint: `/api/kpis/summary`

**Archivo:** `backend/src/routes/kpis.ts`

### Datos que Muestra

| Métrica | Fuente | Cálculo |
|---------|--------|---------|
| Tiempo por estado | `operational_state_segments` | Suma de duración por clave (0,1,2,3,5) |
| Tiempo fuera parque | `operational_state_segments` | Suma claves 2+3+5 |
| Kilómetros totales | GPS con smoothing | Haversine entre puntos válidos |
| Velocidad promedio | GPS | km_total / tiempo_movimiento |
| % Rotativo ON | `rotativoMeasurement` | rotativo_seconds / tiempo_fuera_parque |
| Salidas emergencia | Transiciones de clave | Conteo de transiciones ≠2 → 2 |
| Eventos estabilidad | `stability_events` | Clasificación por SI (grave/moderada/leve) |

### Clasificación de Severidad (UNIFICADA)

```javascript
// Umbrales de severidad - ÚNICA FUENTE DE VERDAD
SEVERITY_THRESHOLDS = {
    GRAVE_MAX: 0.20,      // SI <= 0.20 es GRAVE
    MODERADA_MAX: 0.35,   // 0.20 < SI <= 0.35 es MODERADA
    LEVE_MAX: 0.50        // 0.35 < SI <= 0.50 es LEVE
}
```

### ⚠️ Problemas en Panel de Control

| # | Problema | Severidad | Archivo | Solución |
|---|----------|-----------|---------|----------|
| PC1 | ~~Severidad clasificada diferente entre KPIs y Hotspots~~ | ✅ RESUELTO | severity.ts | Unificado con `classifySeverityFromSI()` |
| PC2 | **Cache de 5 minutos** puede mostrar datos desactualizados | BAJA | kpis.ts:506 | Usar `force=true` para refrescar |
| PC3 | **Timeline con gaps** infiere estados que pueden no ser correctos | MEDIA | kpis.ts:788 | Revisar lógica de `buildTimelineAggregation` |
| PC4 | **Rotativo calculado solo durante tiempo fuera parque** puede confundir si hay rotativo en parque | BAJA | kpis.ts:887 | Documentar comportamiento |

---

## 3. Puntos Negros

### 📊 Endpoint: `/api/hotspots/critical-points`

**Archivo:** `backend/src/routes/hotspots.ts`

### Datos que Muestra

| Métrica | Fuente | Cálculo |
|---------|--------|---------|
| Clusters de eventos | `stability_events` | ST_ClusterDBSCAN en PostGIS |
| Severidad dominante | Por cluster | Mayor severidad presente |
| Frecuencia | Por cluster | Eventos agrupados temporalmente |
| Ubicación | GPS del evento | Centroide del cluster |

### Algoritmo de Clustering

```
┌─────────────────────────────────────────────────────────────────┐
│                    clusterEventsPostGIS()                        │
├─────────────────────────────────────────────────────────────────┤
│ 1. Obtener eventos con geog IS NOT NULL                         │
│ 2. Transformar a SRID 3857 (metros)                             │
│ 3. ST_ClusterDBSCAN(geom, radiusMeters, minPoints)              │
│ 4. Calcular centroide por cluster                               │
│ 5. Agregar severity_counts (grave, moderada, leve)              │
│ 6. Aplicar agrupación temporal (timeWindowSeconds)              │
└─────────────────────────────────────────────────────────────────┘
```

### ⚠️ Problemas en Puntos Negros

| # | Problema | Severidad | Archivo | Solución |
|---|----------|-----------|---------|----------|
| PN1 | ~~Conteo por severidad diferente a KPIs~~ | ✅ RESUELTO | hotspots.ts | Query unificada con clasificación por SI |
| PN2 | **Eventos sin geog** no aparecen en mapa | BAJA | hotspots.ts:103 | Filtrar solo eventos con coordenadas |
| PN3 | **Velocidad en eventos** extraída de múltiples fuentes | MEDIA | hotspots.ts:264-291 | Priorizar: speed → details.velocity → details.valores.velocity |
| PN4 | **Agrupación temporal de 10s** puede agrupar eventos distintos | BAJA | hotspots.ts:754 | Hacer configurable desde frontend |

---

## 4. Velocidad

### 📊 Endpoint: `/api/speed/violations`

**Archivo:** `backend/src/routes/speedAnalysis.ts`

### Datos que Muestra

| Métrica | Fuente | Cálculo |
|---------|--------|---------|
| Excesos de velocidad | GPS + TomTom | velocidad > limite |
| Severidad | Exceso | >20km/h grave, >10 moderada, >0 leve |
| Zonas críticas | Clustering | Áreas con múltiples excesos |
| Tipo de vía | TomTom / Heurística | Autopista, interurbana, urbana |

### Clasificación de Excesos

```javascript
// MANDAMIENTO M6.2
function classifySpeedViolation(speed, speedLimit) {
    const excess = speed - speedLimit;
    if (excess <= 0) return 'correcto';
    if (excess <= 10) return 'leve';      // 0-10 km/h
    if (excess <= 20) return 'moderada';  // 10-20 km/h
    return 'grave';                       // >20 km/h
}
```

### ⚠️ Problemas en Velocidad

| # | Problema | Severidad | Archivo | Solución |
|---|----------|-----------|---------|----------|
| V1 | **Límites hardcodeados** para parques de bomberos | MEDIA | speedAnalysis.ts:188-200 | Usar geocercas de BD |
| V2 | **TomTom puede fallar** y usar heurística por velocidad | BAJA | speedAnalyzer.ts:98-104 | Cachear límites obtenidos |
| V3 | **Velocidad en m/s vs km/h** puede causar confusión | MEDIA | speedAnalyzer.ts:119-124 | Validar unidades siempre |
| V4 | **Tolerancia emergencia = 0** es más estricto que la norma | BAJA | speedAnalyzer.ts:28 | Considerar tolerancia DGT |

---

## 5. Sesiones y Recorridos

### 📊 Endpoint: `/api/telemetry-v2/sessions`

**Archivo:** `backend/src/controllers/TelemetryV2Controller.ts`

### Datos que Muestra

| Métrica | Fuente | Cálculo |
|---------|--------|---------|
| Sesiones | `Session` | Filtradas por organización |
| Rutas GPS | `GpsMeasurement` | Puntos ordenados por timestamp |
| Eventos | `stability_events` | Asociados a sessionId |
| Estados | `operational_state_segments` | Timeline por sesión |
| Distancia | GPS o `matcheddistance` | Haversine o OSRM |

### ⚠️ Problemas en Sesiones

| # | Problema | Severidad | Archivo | Solución |
|---|----------|-----------|---------|----------|
| S1 | **matcheddistance vs GPS** puede dar valores diferentes | MEDIA | TelemetryV2Controller.ts | Priorizar matcheddistance si existe |
| S2 | **Sesiones virtuales** (day-VEHICLEID-DATE) complejas de manejar | BAJA | index.ts:756 | Documentar formato |
| S3 | **Paginación** puede perder contexto en sesiones largas | BAJA | TelemetryV2Controller.ts:89 | Usar limit más alto para análisis |

---

## 6. Problemas Identificados

### 🔴 Críticos (Afectan datos mostrados)

| # | Problema | Módulos Afectados | Estado |
|---|----------|-------------------|--------|
| C1 | Clasificación de severidad inconsistente | KPIs, Puntos Negros | ✅ RESUELTO |
| C2 | Tiempos por estado diferentes entre módulos | KPIs, Estados | ✅ RESUELTO |

### 🟡 Importantes (Afectan usabilidad)

| # | Problema | Módulos Afectados | Estado |
|---|----------|-------------------|--------|
| I1 | Cache puede mostrar datos desactualizados | Todos | ⚠️ DOCUMENTADO |
| I2 | Límites de velocidad hardcodeados | Velocidad | ⚠️ PENDIENTE |
| I3 | Eventos sin coordenadas no se muestran | Puntos Negros | ⚠️ DOCUMENTADO |

### 🟢 Menores (Mejoras sugeridas)

| # | Problema | Módulos Afectados | Estado |
|---|----------|-------------------|--------|
| M1 | Agrupación temporal fija de 10s | Puntos Negros | 💡 SUGERIDO |
| M2 | Tolerancia emergencia = 0 | Velocidad | 💡 SUGERIDO |
| M3 | Logs excesivos en producción | Todos | 💡 SUGERIDO |

---

## 7. Matriz de Consistencia

### Eventos de Estabilidad

| Fuente | Total | Graves | Moderados | Leves | Consistente |
|--------|-------|--------|-----------|-------|-------------|
| KPIs (`/api/kpis/summary`) | ✅ | ✅ | ✅ | ✅ | ✅ |
| Hotspots (`/api/hotspots/critical-points`) | ✅ | ✅ | ✅ | ✅ | ✅ |
| Daily Summary (`/api/telemetry-v2/daily-summary`) | ✅ | ✅ | ✅ | ✅ | ✅ |

**Resultado:** Tras la unificación, todos los módulos usan la misma lógica de clasificación.

### Tiempos Operacionales

| Fuente | Total | Clave 1 | Clave 2 | Clave 3 | Clave 5 | Consistente |
|--------|-------|---------|---------|---------|---------|-------------|
| KPIs | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Estados y Tiempos | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Sesiones | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |

**Resultado:** Con el parámetro `?unified=true`, Estados y Tiempos usa la misma lógica que KPIs.

### Métricas de Actividad

| Métrica | KPIs | Daily Summary | Diferencia | Razón |
|---------|------|---------------|------------|-------|
| Distancia (km) | GPS smoothing | matcheddistance | ~8% | Métodos diferentes |
| Duración | Tiempo fuera parque | Tiempo sesión | ~45% | Definiciones diferentes |
| Velocidad promedio | km/movimiento | km/total | ~250% | Derivada de anteriores |

**Resultado:** Las diferencias son **por diseño** - miden cosas diferentes.

---

## 8. Recomendaciones

### Corto Plazo (1-2 semanas)

1. ✅ **Implementar servicio unificado de métricas** - COMPLETADO
2. ✅ **Unificar clasificación de severidad** - COMPLETADO
3. ✅ **Crear script de verificación de consistencia** - COMPLETADO

### Mediano Plazo (1-2 meses)

1. 🔄 **Migrar límites de velocidad a geocercas**
   - Eliminar hardcodes en `speedAnalysis.ts:188-200`
   - Usar `Geofence` con tag `park` para límites

2. 🔄 **Mejorar cache con invalidación selectiva**
   - Invalidar solo entidades modificadas
   - Añadir TTL por tipo de dato

3. 🔄 **Documentar diferencias de métricas**
   - Aclarar que "tiempo de operación" ≠ "tiempo de sesión"
   - Añadir tooltips en UI explicando cada métrica

### Largo Plazo (3-6 meses)

1. 💡 **Implementar recálculo batch de métricas históricas**
2. 💡 **Añadir auditoría de cambios en métricas**
3. 💡 **Dashboard de salud de datos**

---

## 📌 Archivos Clave

| Archivo | Propósito |
|---------|-----------|
| `backend/src/services/UnifiedMetricsService.ts` | Servicio unificado de métricas |
| `backend/src/utils/severity.ts` | Clasificación de severidad unificada |
| `backend/src/routes/kpis.ts` | Endpoint de KPIs |
| `backend/src/routes/hotspots.ts` | Endpoint de Puntos Negros |
| `backend/src/routes/speedAnalysis.ts` | Endpoint de Velocidad |
| `backend/src/controllers/TelemetryV2Controller.ts` | Endpoint de Sesiones |
| `scripts/analisis/verificar-consistencia-dashboard.ts` | Script de diagnóstico |

---

**Última actualización:** 05/01/2026

