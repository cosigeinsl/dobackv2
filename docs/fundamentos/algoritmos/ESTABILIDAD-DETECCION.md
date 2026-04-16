# Algoritmos de detección de estabilidad

> Documento vivo. Explica **qué** detecta cada componente del pipeline de análisis y **con qué umbrales**. Todos los valores literales están extraídos del código real (con referencia a fichero y línea). Si el código cambia, este documento queda desactualizado — la referencia última es siempre el código.

**Fecha de esta versión:** 2026-04-16
**Origen:** exploración automática del repo (agente Explore) + revisión manual
**Estado:** primera versión; quedan `[pendiente]` marcados

## Índice

1. [Resumen del pipeline](#1-resumen-del-pipeline)
2. [StabilityProcessor v2.0.0 — orquestador central](#2-stabilityprocessor-v200--orquestador-central)
3. [ImpactDetector — impactos verticales](#3-impactdetector--impactos-verticales)
4. [SlopeDetector — pendientes anómalas](#4-slopedetector--pendientes-anómalas)
5. [ContextualEngine — ajuste por contexto](#5-contextualengine--ajuste-por-contexto)
6. [EventDetectorWithGPS — detector canónico](#6-eventdetectorwithgps--detector-canónico)
7. [CorridorEngine — construcción de corredores viales](#7-corridorengine--construcción-de-corredores-viales)
8. [OverspeedProcessorService — excesos de velocidad](#8-overspeedprocessorservice--excesos-de-velocidad)
9. [Componentes deprecated o experimentales](#9-componentes-deprecated-o-experimentales)
10. [Notas transversales](#10-notas-transversales)

---

## 1. Resumen del pipeline

El análisis de estabilidad sobre una sesión sigue este flujo:

```
Sesión cargada
    ↓
Parser (CAN + GPS → StabilityMeasurement[])
    ↓
StabilityProcessor.process()    ← métricas agregadas (LTR, SSF, DRS, RSC)
    ↓
Detectores en paralelo:
  • ImpactDetector        (impactos verticales por aceleración Z)
  • SlopeDetector         (pendientes y maniobras en pendiente)
  • EventDetectorWithGPS  (canónico: orquesta resto + reconstrucción SI)
  • OverspeedProcessor    (excesos de velocidad contra road_speed_limits)
    ↓
ContextualEngine.adjust()       ← ajuste de severidad por contexto
    ↓
Persistencia en BD (Event, StabilityMeasurement, VehicleKPI)
```

El **detector canónico usado en producción es `EventDetectorWithGPS`**. Los módulos `CompoundEventDetector`, `AdvancedEventDetector` y `EventDetectorFactory` son experimentales y actualmente no integrados (ver §9).

---

## 2. StabilityProcessor v2.0.0 — orquestador central

**Archivo:** `backend/src/services/StabilityProcessor.ts`
**Versión en código:** `'2.0.0'` (línea 67)

### Responsabilidad

Calcula métricas agregadas de estabilidad vehicular (LTR, SSF, DRS, RSC, ángulos de inclinación, aceleraciones) sobre **ventanas deslizantes** de mediciones para robustez frente a outliers. Devuelve un resultado con metadatos de trazabilidad y calidad.

### Entrada

- Array `StabilityMeasurement[]` — campos `usciclo1..4` (cargas de rueda), `roll/pitch/yaw`, `ax/ay/az` (aceleraciones)
- Velocidad GPS opcional
- Parámetros físicos del vehículo (si hay `VehicleConfiguration`)

### Salida

```ts
StabilityResult = {
    metrics: StabilityMetrics,
    meta:    StabilityProcessingMeta  // versión, parámetros, calidad, notas
}
```

Calidad posible: `FULL` / `DEGRADED` / `FAILED`.

### Umbrales y constantes literales (tal como aparecen en código)

| Constante | Valor | Línea |
|---|---|---|
| Versión algoritmo | `'2.0.0'` | 67 |
| Tamaño ventana deslizante (muestras) | `10` | 74 |
| `trackWidth` por defecto | `1.8` m | 36 |
| `cgHeight` por defecto | `0.6` m | 37 |
| Gravedad | `9.81` m/s² | 66 |

### Fórmulas (tal como están codificadas)

- **LTR** (Load Transfer Ratio) — `|rightLoad − leftLoad| / totalLoad`, rango `[0, 1]` — línea 207
- **SSF** (Static Stability Factor) — `trackWidth / (2 * cgHeight)`, ahora parametrizable por vehículo — línea 224
- **DRS** (Dynamic Rollover Stability) — `1 − |lateralAcc / (SSF * g)|`, rango `[0, 1]` — línea 240
- **RSC** (Rollover Safety Coefficient) — `SSF * (1 − |LTR|)` — línea 252

### Robustez

- Todas las métricas usan `median()` (O(n log n) filtrando NaN) antes de calcular — evita que un outlier puntual contamine la ventana
- Cada cálculo valida `isFinite()` y maneja `denominador = 0` devolviendo `NaN` con nota explicativa en la metadata

### Dependencias

- `MeasurementSanitizer` (saneado previo de mediciones)
- `logger` (Winston)

### Tests que lo protegen

- `StabilityProcessor.test.ts` — pruebas unitarias del algoritmo
- `StabilityProcessor.golden.test.ts` — pruebas de regresión sobre conjunto de entradas canónicas (ver `FUNDAMENTOS-PROYECTO.md` §9 — ADR-0010)

---

## 3. ImpactDetector — impactos verticales

**Archivo:** `backend/src/services/ImpactDetector.ts`
**Singleton exportado:** `impactDetector`

### Responsabilidad

Detecta impactos verticales (baches, badenes, golpes) analizando la aceleración vertical `az`. Incluye **deduplicación temporal** para evitar múltiples eventos por un único impacto físico.

### Entrada/Salida

- **Entrada:** `verticalAccel` (m/s²), `speed` (km/h), `timestamp`, coordenadas opcionales
- **Salida:** `ImpactEvent | null`

Tipos de evento posibles:
- `IMPACTO_BACHE_LEVE`
- `IMPACTO_BACHE_MODERADO`
- `IMPACTO_BACHE_SEVERO`

### Umbrales (literales)

| Umbral | Valor | Referencia | Línea |
|---|---|---|---|
| Impacto leve | `14.7 m/s²` (= 1.5 g) | `IMPACT_THRESHOLDS_MS2.LEVE` | 45 |
| Impacto moderado | `19.6 m/s²` (= 2.0 g) | `IMPACT_THRESHOLDS_MS2.MODERADO` | 46 |
| Impacto severo | `24.5 m/s²` (= 2.5 g) | `IMPACT_THRESHOLDS_MS2.SEVERO` | 47 |
| Ventana deduplicación | `1000 ms` | — | 48 |
| Velocidad mínima para evaluar | `5 km/h` | — | 49 |

Los umbrales están centralizados en `unitsConfig` (módulo de configuración de unidades).

### Tests

- `ImpactDetector.test.ts` ✓

---

## 4. SlopeDetector — pendientes anómalas

**Archivo:** `backend/src/services/SlopeDetector.ts`
**Singleton exportado:** `slopeDetector`

### Responsabilidad

Detecta situaciones peligrosas relacionadas con pendientes pronunciadas (subida/bajada) y maniobras críticas realizadas **en pendiente** (frenadas bruscas en bajada, aceleraciones excesivas en subida).

### Entrada/Salida

- **Entrada:** `pitch` (grados), `longitudinalAccel` (m/s²), `speed` (km/h), `timestamp`
- **Salida:** `SlopeEvent[]`

Tipos de evento:
- `PENDIENTE_PRONUNCIADA`
- `FRENADA_BAJADA_PELIGROSA`
- `ACELERACION_SUBIDA_EXCESIVA`

### Umbrales (literales)

| Concepto | Valor | Línea |
|---|---|---|
| Pendiente pronunciada subida | `12°` | 49 |
| Pendiente pronunciada bajada | `−8°` | 50 |
| Pendiente extrema subida | `18°` | 51 |
| Pendiente extrema bajada | `−12°` | 52 |
| Frenada moderada | `−3.0 m/s²` | 53 |
| Frenada fuerte | `−5.0 m/s²` | 54 |
| Aceleración moderada | `3.0 m/s²` | 55 |
| Aceleración fuerte | `5.0 m/s²` | 56 |
| Velocidad mínima para evaluar | `10 km/h` | 57 |

### Factor de riesgo por pendiente

Interpolación lineal `[0, 1]` entre el umbral pronunciado y el extremo (líneas 289-292). Esto permite graduar la severidad de forma continua en vez de por saltos bruscos.

### Tests

- `SlopeDetector.test.ts` ✓

---

## 5. ContextualEngine — ajuste por contexto

**Archivo:** `backend/src/services/ContextualEngine.ts`

### Responsabilidad

Motor unificado de análisis contextual que **ajusta la severidad** de los eventos detectados según factores externos:

- Fatiga del conductor (derivada de la duración de la sesión)
- Condiciones de la vía (tipo, velocidad máxima)
- Datos de sesión (hora del día, duración acumulada)

### Entrada/Salida

- **Entrada:** `baseSeverity: NormalizedSeverity`, `context: EnrichedEventContext`
- **Salida:** `ContextualAnalysisResult` con severidad ajustada, factores de riesgo identificados y recomendaciones

### Umbrales (literales)

| Concepto | Valor | Línea |
|---|---|---|
| TTL caché de sesiones | `300_000 ms` (5 min) | 14 |
| Tamaño máximo caché sesiones | `100` | 15 |

### Función de fatiga por duración de sesión

| Duración | Fatiga |
|---|---|
| < 2 h | `0` |
| 2–4 h | `0.3` |
| 4–6 h | `0.6` |
| > 6 h | `0.9` |

Líneas 17-21.

### Dependencias

- `ContextualSeverityAdjuster` (utilidad para aplicar el ajuste)
- `SlopeDetector` (para evaluar si la vía está en pendiente al momento del evento)

### Tests

- `ContextualEngine.test.ts` ✓

---

## 6. EventDetectorWithGPS — detector canónico

**Archivo:** `backend/src/services/EventDetectorWithGPS.ts`

**Este es el detector usado en producción.** Orquesta al resto y añade un mecanismo crítico: **reconstrucción del índice de estabilidad (SI) desde acelerómetros** cuando detecta anomalías de sensor.

### Responsabilidad

1. Ejecutar los detectores base sobre el batch de mediciones
2. Detectar anomalías en los sensores (sensor DOBACK024)
3. Ante anomalía, **reconstruir el SI a partir de aceleraciones** usando una regresión entrenada
4. Enriquecer cada evento con contexto geoespacial (coordenadas, área, tipo de vía)

### Detección de anomalías de sensor (DOBACK024)

Señales que activan el mecanismo de reconstrucción:

| Señal | Umbral | Significado |
|---|---|---|
| `SI_STDDEV` | `> 0.12` | Desviación del SI demasiado alta |
| `ROLL_EXTREME_COUNT` | `> 1500` | Demasiadas mediciones con `|roll| > 10.000°` |
| `ROLL_MAX_ABS` | `> 50.000°` | Máximo absoluto de roll indica corrupción |
| `SAMPLE_SIZE` | `10.000` mediciones | Tamaño mínimo para evaluar |
| `ROLL_FILTER_DEG` | `1000°` | Filtro para rolls físicamente imposibles |

### Reconstrucción del SI desde acelerómetros

Fórmula empírica **entrenada sobre 332.232 muestras limpias**:

```
SI_rec = 0.94002 − 0.001108·|ax| + 0.0000037·|ay| + 0.0000614·az
```

- RMSE de validación: `0.00373`
- Correlación Pearson SI ↔ |ax|: `−0.995`

### Suavizado del SI

Se aplica **EMA smoothing** (Exponential Moving Average) cuando:
- Se detecta anomalía de sensor
- El parámetro `sensorAnomalyMitigation = 'always'`

Fórmula: `alpha = 2 / (window + 1)` (estándar EMA).

### Tests que lo protegen

`EventDetectorWithGPS.test.ts` (400+ líneas) — cubre:
- Clasificación de SI = 0 (severidad GRAVE) — líneas 134-166
- Conversión de porcentaje a decimal (85 → 0.85) — líneas 202-233
- Clasificación con SI = 0.18 (umbral GRAVE) — líneas 235-267
- Idempotencia mediante `UPSERT ... ON CONFLICT` — líneas 271-306
- Detección de `turnDirection` (ángulo roll y fallback por ax) — líneas 309-376

---

## 7. CorridorEngine — construcción de corredores viales

**Archivo:** `backend/src/services/CorridorEngine.ts`
**Clasificación:** Speed Engine v3.0 · motor **topológico puro** (sin I/O)

### Responsabilidad

A partir de una traza GPS, construye **corredores viales** agrupando puntos consecutivos por:

- Mismo `wayId` de OpenStreetMap
- Misma clase de vía
- Rumbo (heading) consistente
- Persistencia temporal/espacial suficiente

Útil para aplicar análisis agregado por tramo (ej. velocidad media en un corredor, número de maniobras en una vía concreta).

### Entrada/Salida

- **Entrada:** `TrajectoryPoint[]` — `timestamp, lat, lon, speed, wayId, roadClass, heading`
- **Salida:** `Corridor[]` con límite velocidad dominante, distancia, tiempo, puntos, puntos de transición

### Umbrales (literales)

| Parámetro | Valor | Línea |
|---|---|---|
| Distancia mínima para considerar corredor | `200 m` | 8 |
| Tiempo mínimo para considerar corredor | `20 s` | 9 |
| Tolerancia de rumbo | `30°` | 10 |
| Umbral de conflicto de velocidad | `30 km/h` | 11 |
| Umbral para considerar vía principal | `60 km/h` | 12 |
| Umbral de rumbo para detectar giro | `45°` | 13 |
| Persistencia de giro (muestras) | `5` puntos | 14 |
| Puntos mínimos en transición | `10` | 15 |
| Metros mínimos en transición | `150 m` | 16 |

### Familias de clase de vía

`motorway`, `convencional`, `urbana`, `no_pavimentada` (líneas 24-27).

### Dependencias

- `haversineDistance` (`src/utils/geo.ts`)

### Tests

- `corridorEngine.test.ts` ✓ (ubicado en `backend/src/__tests__/unit/`)

---

## 8. OverspeedProcessorService — excesos de velocidad

**Archivo:** `backend/src/services/OverspeedProcessorService.ts`

### Responsabilidad

Detecta y registra infracciones de límites de velocidad aplicando **correcciones según normas españolas de tráfico**.

### Entrada/Salida

- **Entrada:** `sessionId` o `vehicleId` + puntos GPS (`timestamp, lat, lon, speed`)
- **Salida:** eventos de estabilidad registrados en BD con `type = 'limite_superado_velocidad'` y detalles de velocidad/límite

### Umbrales y parámetros (literales)

| Parámetro | Valor | Línea |
|---|---|---|
| Tolerancia de velocidad | `3 km/h` | 10 |
| Radio de búsqueda inicial | `50 m` | 11 |
| Progresión de radios (m) | `[50, 100, 150, 200]` | 147 |
| Velocidad mínima para procesar | `5 km/h` | 61 |

El **radio progresivo** busca el tramo vial más cercano al punto GPS: primero a 50 m, si no encuentra extiende a 100 m, etc. Esto mitiga errores de GPS en zonas densas.

### Dependencias

- `PrismaClient`
- `SpeedLimitCorrectionService` (aplica correcciones por norma española)
- Tabla PostGIS `road_speed_limits` (indexada espacialmente)

### Tests

⚠️ **No existe archivo de test para `OverspeedProcessorService`**. El servicio procesa sesiones GPS contra `road_speed_limits` y registra eventos de estabilidad con tipo `'limite_superado_velocidad'`, pero esta lógica no está protegida por ningún test automatizado en el repositorio. **Candidato prioritario para añadir cobertura de pruebas** (ver pendientes §11).

---

## 9. Componentes deprecated o experimentales — historial

> **Estado (2026-04-16):** el subsistema experimental completo fue eliminado conforme a ADR-0015 Opción A. Esta sección se conserva para trazabilidad histórica; los archivos ya no existen en el repositorio.

**Archivos eliminados en 2026-04-16:**

| Archivo eliminado | Propósito histórico | Observaciones |
|---|---|---|
| `ImprovedStabilityCalculator.ts` | Stub de tipos (`VehiclePhysicalConfig`, `ImprovedStabilityMetrics`) | Sin implementación |
| `AdvancedEventDetector.ts` | Detectar 8 tipos de evento incluyendo vuelco; regla `≥3 de 5` (LTR>0.80, Roll>15°, Speed>40 km/h, asymmetry suspensión >70%, riesgo vuelco >0.75) | Excluido de `tsconfig.json`, nunca integrado en producción |
| `CompoundEventDetector.ts` + test | Correlacionar salidas de detectores simples (dedup espacial 10 m, temporal 2000 ms, pesos severidad 0.6 / velocidad 0.2 / contextual 0.2) | Tests en verde pero no integrados |
| `EventDetectorFactory.ts` + test | Factory que elegía entre detector de producción y experimental | Exportaba el tipo `DetectionResult`, trasladado a `EventDetectorWithGPS.ts` antes de eliminar |

**Rescate si se retoma la línea experimental en el futuro:** el `git log` del repositorio preserva íntegramente los archivos y sus tests. Las ideas y los parámetros codificados quedan documentados en esta tabla.

---

## 10. Notas transversales

### Robustez numérica

Todas las métricas del pipeline aplican:
- `median()` antes de calcular (filtrando NaN)
- `isFinite()` en cada resultado intermedio
- Manejo explícito de `denominador = 0` → NaN con nota

### Trazabilidad

`StabilityProcessor` devuelve metadatos con:
- Versión del algoritmo (`'2.0.0'`)
- Parámetros del vehículo usados
- Número de mediciones procesadas
- Calidad (`FULL` / `DEGRADED` / `FAILED`)
- Notas explicativas cuando aplica

### Patrón singleton vs módulo puro

- **Singletons con estado:** `ImpactDetector` (`impactDetector`), `SlopeDetector` (`slopeDetector`)
- **Módulos puros sin estado:** `ContextualEngine`, `CorridorEngine`, `StabilityProcessor`

### Detector canónico

`EventDetectorWithGPS` es el único detector integrado en las rutas de producción. Los demás (Compound, Advanced, Factory) son código experimental.

### Unidades

- Aceleraciones siempre en **m/s²** (las conversiones a `g` usan `G_MS2 = 9.81` desde `unitsConfig`)
- Velocidades en **km/h** para las APIs de detectores, en **m/s** para cálculos físicos internos
- Ángulos en **grados** para interfaces de entrada, en **radianes** para cálculos internos cuando aplica

---

## 11. Hallazgos detectados durante la documentación

Durante la redacción de este documento (exploración programática del código) se encontraron **tres elementos que merecen atención**:

### 11.1 Tests faltantes para `OverspeedProcessorService`

El servicio procesa excesos de velocidad contra la tabla PostGIS `road_speed_limits`, genera eventos de tipo `'limite_superado_velocidad'` y aplica correcciones por normas españolas (`SpeedLimitCorrectionService`). Es funcionalidad crítica sin cobertura de pruebas automatizadas.

**Acción propuesta:** añadir al menos un test que cubra la progresión de radios de búsqueda (50 → 100 → 150 → 200 m) y la tolerancia de 3 km/h.

### 11.2 Subsistema experimental eliminado (cerrado 2026-04-16)

Al intentar cerrar `ImprovedStabilityCalculator` como código muerto se detectó que `AdvancedEventDetector` lo consumía (type-only). Tras análisis se confirmó que los 4 archivos formaban un subsistema experimental acoplado nunca integrado en producción. **Decisión ejecutada (ADR-0015 Opción A):** eliminación completa preservando el trabajo en `git log`. El tipo `DetectionResult` se trasladó a `EventDetectorWithGPS.ts` antes de eliminar los archivos, conforme a la instrucción que dejaba el propio `EventDetectorFactory.ts`.

### 11.3 Coeficientes `k2` y `k3` de `VehicleConfiguration` no se usan

El schema Prisma define `k1`, `k2`, `k3`, `k4` como Float con valores por defecto en `VehicleConfiguration`. Solo **k1 y k4 se leen realmente** (en `sifCalculator.ts`, líneas 22-86), y además **no desde la BD sino con valores hardcoded por defecto**. `k2` y `k3` existen como columnas pero **no se usan en ningún cálculo del sistema**.

**Acción propuesta:** decidir si eliminar `k2`/`k3` del schema (migración de BD) o integrarlos en el cálculo que estaba previsto. Ver detalle en `parametrizacion/ADMIN-PARAMETROS.md` §6.

## Pendientes

- [ ] Documentar el mecanismo concreto de `SpeedLimitCorrectionService` (correcciones por norma española)
- [ ] Añadir diagrama de flujo visual del pipeline (complementario al de la sección 1)
- [ ] Decidir destino de los hallazgos §11 y registrar acción tomada en el ADR correspondiente
