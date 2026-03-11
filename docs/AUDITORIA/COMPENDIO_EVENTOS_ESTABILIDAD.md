# Compendio completo: Eventos de estabilidad en DobackSoft

**Objetivo:** Documento maestro para comprender a fondo todo el flujo de eventos de estabilidad, desde el firmware hasta la visualización.

**Fecha:** 2026-03-11

---

## Índice

1. [Visión general del flujo](#1-visión-general-del-flujo)
2. [Origen de los datos: firmware Doback](#2-origen-de-los-datos-firmware-doback)
3. [Parser: RobustStabilityParser](#3-parser-robuststabilityparser)
4. [Correlación: DataCorrelationService](#4-correlación-datacorrelationservice)
5. [Detección: EventDetectorWithGPS](#5-detección-eventdetectorwithgps)
6. [Almacenamiento: stability_events](#6-almacenamiento-stability_events)
7. [Cuándo se ejecuta el detector](#7-cuándo-se-ejecuta-el-detector)
8. [API y consumo](#8-api-y-consumo)
9. [Visualización frontend](#9-visualización-frontend)
10. [Glosario y referencias](#10-glosario-y-referencias)

---

## 1. Visión general del flujo

```
┌─────────────────────────────────────────────────────────────────────────────┐
│  FLUJO COMPLETO: FIRMWARE → BD → EVENTOS → UI                                │
└─────────────────────────────────────────────────────────────────────────────┘

  [Dispositivo Doback]     [Backend]                    [Frontend]
  ESP32 + IMU ISM330
         │
         ▼
  Archivo TXT ESTABILIDAD (19 campos, 10 Hz)
         │
         ▼
  RobustStabilityParser ──► StabilityMeasurement (PostgreSQL)
         │                         │
         │                         ▼
         │                  DataCorrelationService
         │                  (Estabilidad + GPS + Rotativo)
         │                         │
         │                         ▼
         │                  EventDetectorWithGPS
         │                  (Episodios, tipos, canonicalizer)
         │                         │
         │                         ▼
         │                  stability_events (PostgreSQL)
         │                         │
         │                         ▼
         └────────────────► API /api/stability-events
                                   /api/sessions/timeline
                                   │
                                   ▼
                            StabilityMapWithFilters
                            DailyTimelineContainer
                            BlackSpotsTab
```

**Regla fundamental (M3.1):** Solo se genera evento cuando **SI < 0.50**. Si SI ≥ 0.50, no hay evento.

---

## 2. Origen de los datos: firmware Doback

### 2.1 Dispositivo físico

- **Hardware:** ESP32 + IMU ISM330 (acelerómetro + giroscopio)
- **Frecuencia:** 10 Hz (100 ms por muestra)
- **Formato salida:** CSV TXT con 19 campos separados por `;`

### 2.2 Campos del archivo ESTABILIDAD

| Campo | Unidad firmware | Conversión parser | Uso en detección |
|-------|-----------------|-------------------|------------------|
| ax | mg | ÷100 → m/s² | Dirección (ax>0=derecha), lateralAccel |
| ay | mg | ÷100 → m/s² | Frenada/aceleración, SIF |
| az | mg | ÷100 → m/s² | SIF (phi1F), validación física |
| gx | °/s | sin cambio | DERIVA_PELIGROSA, VUELCO_INMINENTE |
| gy | °/s | sin cambio | Fórmula SI en firmware |
| gz | °/s | sin cambio | ZONA_INESTABLE |
| roll | ° | sin cambio | Dirección, VUELCO_INMINENTE |
| pitch, yaw | ° | sin cambio | Almacenado, poco usado |
| si | 0-1 o % | validateAndNormalizeSI | **Base de toda la detección** |
| sif | — | calculateSIF(ay,az) | VUELCO_FRONTAL vs LATERAL |
| accmag | mg | ÷100 | Coherencia, export |

### 2.3 Fórmula del SI (firmware)

```
SI = 1 - k1*(phi1/phi1crit) - k2*(gyavg/wcrit)²
```

- **phi1:** Ángulo de inclinación lateral actual
- **phi1crit:** Ángulo crítico de vuelco
- **gyavg:** Media móvil de velocidad angular (roll rate)
- **wcrit:** Velocidad angular crítica

**Interpretación:** SI bajo = cercanía al vuelco. SI = 1.0 = estable. SI = 0.0 = vuelco inminente.

### 2.4 SIF (Índice de Estabilidad Frontal)

- **Origen:** No viene del CSV; se calcula en backend con `calculateSIF(ay, az)`
- **Fórmula:** `SIF = 1 - k1 * (phi1F / phi1critF)` donde `phi1F = atan(ay/az)`
- **Uso:** Si SI > SIF → riesgo **frontal**. Si SI < SIF → riesgo **lateral** (derecha/izquierda por signo de ax)

---

## 3. Parser: RobustStabilityParser

### 3.1 Ubicación

`backend/src/services/parsers/RobustStabilityParser.ts`

### 3.2 Conversiones aplicadas

- **ax, ay, az:** `valor / 100` (mg → m/s²)
- **gx, gy, gz:** Sin conversión (°/s)
- **roll, pitch, yaw:** Sin conversión (°)
- **si:** Puede venir como 0.84 o 84; el parser no normaliza aquí (lo hace siValidator después)
- **Timestamps:** Interpolación a 10 Hz exactos entre marcadores HH:MM:SS

### 3.3 Salida

- **Tabla:** `StabilityMeasurement` (Prisma)
- **Campos:** 19 del firmware + `sif` (calculado) + `confidence` (opcional)

### 3.4 Validación física

- **az ≈ 9.81** en reposo (gravedad)
- Alertas si `accmag` fuera de rango
- Auto-diagnóstico cada 100 muestras

---

## 4. Correlación: DataCorrelationService

### 4.1 Ubicación

`backend/src/services/DataCorrelationService.ts`

### 4.2 Qué hace

1. **GPS + Rotativo:** Asigna estado de sirena (rotativo on/off) a cada punto GPS
2. **Estabilidad + GPS:** Para cada medición de estabilidad, busca el punto GPS más cercano en ventana ±5 s
3. **Interpolación:** Si no hay GPS exacto, interpola lat/lon/speed entre puntos cercanos
4. **Offset temporal:** Detecta y compensa desfases entre reloj estabilidad y GPS (hasta ~24 min)

### 4.3 Salida

- **estabilidadConGPS:** Muestras con lat, lon, speed, interpolatedGPS
- **estabilidadSinGPS:** Muestras sin GPS en ventana (no se usan para eventos con coordenadas)
- **gpsConRotativo:** GPS con estado rotativo para correlacionar con eventos

### 4.4 Regla crítica

**Solo las muestras con GPS correlacionado** pasan al detector. Las que no tienen GPS en ±5 s no generan eventos con coordenadas (el detector puede guardar eventos sin GPS en modo fallback, con confidence más baja).

---

## 5. Detección: EventDetectorWithGPS

### 5.1 Ubicación

`backend/src/services/EventDetectorWithGPS.ts`

### 5.2 Flujo interno

```
1. correlacionarSesion(sessionId)
2. buildEpisodes(measurements)     → Agrupa por episodios
3. Para cada episodio:
   - detectarTiposEvento(muestra)   → Tipos por muestra
   - canonicalizeTypes(tipos)        → Elimina redundancias
   - pickPrimaryType(tipos)         → Tipo principal
   - classifySeverityFromSI(si)     → GRAVE/MODERADA/LEVE
   - calculateEventConfidence(...)  → 0-1
4. Upsert en stability_events (dedupeKey para idempotencia)
```

### 5.3 Episodios (buildEpisodes)

- **Apertura:** SI < 0.50 (umbral del lente, por defecto)
- **Cierre:** SI ≥ 0.50 durante **700 ms** consecutivos (END_GAP_MS)
- **Máximo:** 30 s por episodio (MAX_EPISODE_MS)
- **Resultado:** 1 evento por episodio (no 1 por muestra)

### 5.4 Tipos detectados (detectarTiposEvento)

| Tipo | Condición |
|------|-----------|
| VUELCO_FRONTAL | SI > SIF |
| VUELCO_FRONTAL_CRITICO | SI > SIF y SIF < 0.17 |
| VUELCO_LATERAL_DERECHA | SI < SIF y ax > 0 |
| VUELCO_LATERAL_IZQUIERDA | SI < SIF y ax < 0 |
| VUELCO_CRITICO | SI < 0.17 |
| VUELCO_INMINENTE | SI < 0.10 y (|roll|>10 o |gx|>30) |
| DERIVA_PELIGROSA | |gx| > 45 °/s |
| FRENADA_SEVERA/BRUSCA | ay < -3.0 (o -5.0) m/s² |
| ACELERACION_SEVERA/FUERTE | ay > 3.0 (o 5.0) m/s² |
| RIESGO_VUELCO | SI < 0.30 |
| ZONA_INESTABLE | |gz| > 50 °/s |
| CURVA_RAPIDA_DERECHA/IZQUIERDA | Clasificación descriptiva + turnDirection |

### 5.5 Severidad (classifySeverityFromSI)

| SI (si_clamped) | Severidad |
|-----------------|-----------|
| < 0.20 | GRAVE |
| 0.20 – 0.35 | MODERADA |
| 0.35 – 0.50 | LEVE |
| ≥ 0.50 | Sin evento (no se guarda) |

### 5.6 Canonicalizer (eventTypeCanonicalizer)

- **Familias:** Solo un nivel por familia (ej. VUELCO_FRONTAL_CRITICO excluye VUELCO_FRONTAL)
- **Contradicciones:** LATERAL_DERECHA vs IZQUIERDA; FRONTAL vs LATERAL (añadido 2026-03)
- **Salida:** Tipos canónicos sin redundancias

### 5.7 Confianza (calculateEventConfidence)

- **Base:** 0.7 (0.6 sin GPS)
- **+GPS quality:** hasta 0.15
- **+GPS proximity:** ≤5s +0.1, ≤15s +0.05, ≤30s +0.02
- **+SI validated:** +0.05
- **+Satélites/HDOP:** hasta +0.05
- **-GPS interpolado:** -0.05

**Importante:** Confianza = calidad de datos, NO probabilidad de que el evento sea real.

### 5.8 Dirección (calcularDireccionManiobra)

- **Prioridad 1:** roll (|roll| > 5° → derecha/izquierda por signo)
- **Prioridad 2:** ax (|ax| > umbral)
- **Prioridad 3:** ay alto sin lateral → frontal
- **Fallback:** recto

---

## 6. Almacenamiento: stability_events

### 6.1 Schema (Prisma)

```prisma
model stability_events {
  id                 String
  session_id         String
  timestamp          DateTime
  lat, lon           Float?
  type               String      // Tipos separados por coma
  details            Json?
  severity           String?     // GRAVE, MODERADA, LEVE
  confidence         Float?      // 0-1
  rotativoState      Int?
  speed              Float?
  turn_direction     String?     // derecha, izquierda, frontal, recto
  lateral_accel      Float?
  longitudinal_accel Float?
  vertical_accel     Float?
  angular_velocity    Float?
  geog               geography?
  dedupeKey          String?     // Idempotencia
  lensId             String?
  interpolatedGPS    Boolean?
  ...
}
```

### 6.2 Constraint único

`@@unique([session_id, dedupeKey])` — evita duplicados en reprocesamiento.

### 6.3 Índices relevantes

- session_id, timestamp
- severity, timestamp
- type
- geog (GIST para consultas espaciales)

---

## 7. Cuándo se ejecuta el detector

El **EventDetectorWithGPS** se invoca en estos puntos:

| Punto de invocación | Archivo | Momento |
|--------------------|---------|---------|
| Post-procesamiento de subida | `UploadPostProcessor.ts` | Tras parsear ESTABILIDAD y correlacionar datos |
| Subida unificada | `UnifiedFileProcessorV2.ts` | Tras crear sesión y cargar datos |
| Subida sesiones | `SessionsUploadController.ts` | Tras sincronizar datos de estabilidad |
| Procesamiento masivo | `BulkProcessingService.ts` | En jobs de procesamiento por lotes |
| Auto-procesador | `AutoSessionProcessor.ts` | Fallback si UploadPostProcessor no generó eventos |
| Regeneración manual | `regenerar-datos-sesiones.ts` | Script para reprocesar sesiones |
| API explícita | `generateEvents.ts` | `POST /api/generate-events` o por sesión |

**EventDetectorFactory:** Devuelve siempre `EventDetectorWithGPS` (detector canónico). Los detectores legacy (`eventDetector.ts`, `eventDetectorV2.ts`) están deprecados.

---

## 8. API y consumo

### 8.1 Endpoints principales

| Endpoint | Uso |
|----------|-----|
| GET /api/stability-events | Lista eventos con filtros (minSeverity, sessionId, etc.) |
| GET /api/sessions/timeline | Timeline unificado con eventos, minSeverity |
| GET /api/hotspots/critical-points | Puntos negros en mapa |

### 8.2 Parámetros de filtrado

- **minSeverity:** 'leve' | 'moderada' | 'grave' — filtra por severidad mínima
- **sessionId, organizationId:** Filtros de ámbito
- **dateFrom, dateTo:** Rango temporal

---

## 9. Visualización frontend

### 9.1 Componentes

- **StabilityMapWithFilters:** Mapa con eventos, filtros por severidad y tipo
- **DailyTimelineContainer:** Timeline diario con selector de severidad (Solo importantes, Solo graves, Incl. leves, Todos)
- **BlackSpotsTab:** Puntos negros con filtros por dirección y tipo
- **StabilometreHUD:** HUD con LEDs según roll/SI (debug/visor)

### 9.2 Hook useUnifiedDataLoader

- `useSessionsTimeline(minSeverity?)` — por defecto 'leve' (muestra todos)
- `useStabilityEvents(...)` — eventos con filtros

---

## 10. Glosario y referencias

### 10.1 Glosario

| Término | Significado |
|---------|-------------|
| **SI** | Stability Index, índice compuesto 0-1 del firmware. Bajo = riesgo. |
| **SIF** | Stability Index Frontal, calculado en backend desde ay/az. |
| **Episodio** | Ventana temporal de muestras con SI < 0.50, separada por gaps de 700 ms. |
| **Lente (Lens)** | Configuración de umbrales por organización (grave, moderada, leve). |
| **dedupeKey** | Hash para idempotencia: mismo episodio → mismo evento en reprocesamiento. |
| **confidence** | Calidad de datos (GPS, SI), no veracidad del evento. |

### 10.2 Archivos clave

| Archivo | Rol |
|---------|-----|
| `RobustStabilityParser.ts` | Parseo ESTABILIDAD → StabilityMeasurement |
| `DataCorrelationService.ts` | Estabilidad + GPS + Rotativo |
| `EventDetectorWithGPS.ts` | Detección, episodios, persistencia |
| `eventTypeCanonicalizer.ts` | Reducción de tipos redundantes |
| `siValidator.ts` | validateAndNormalizeSI, formatSIForStorage |
| `sifCalculator.ts` | calculateSIF, isFrontalRolloverRisk |
| `severity.ts` | classifySeverityFromSI, resolveStabilitySeverityForEvent |
| `stabilityEvents.ts` (routes) | API GET /api/stability-events |
| `TimelineGeneratorService.ts` | Generación de timeline con minSeverity |

### 10.3 Documentos relacionados

- `docs/DEFINICIONES_EVENTOS_ESTABILIDAD.md` — Condiciones por tipo
- `docs/MODULOS/estabilidad/FLUJO_DATOS_FIRMWARE_APP.md` — Flujo técnico
- `docs/MODULOS/estabilidad/USO_ACTUAL_CAMPOS_FIRMWARE.md` — Uso de campos
- `docs/AUDITORIA/INVESTIGACION_REALISMO_CATALOGACION_EVENTOS.md` — Realismo y validación
- `docs/HISTORICO/otros-legacy/SINTESIS_FIRMWARE_BACKEND_EVENTOS.md` — Síntesis firmware-backend
