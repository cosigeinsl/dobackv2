# Auditoría Técnica DobackSoft para Extracción de Conceptos PLASMA

**Fecha:** 2026-01-25  
**Objetivo:** Documentar el flujo real de datos, puntos de decisión, y pérdida de evidencia para extraer conceptos universales de PLASMA

---

## Fase 1: Flujo Real de Datos

### 1.1 Flujo de Ingesta (Archivo → Base de Datos)

#### Archivos Clave

- **`backend/src/services/upload/UnifiedFileProcessorV2.ts`** - Procesador principal (líneas 144-2563)
- **`backend/src/services/upload/SessionDetectorV2.ts`** - Detección de sesiones (líneas 1-161)
- **`backend/src/services/upload/TemporalCorrelator.ts`** - Correlación temporal (líneas 1-399)
- **`backend/src/services/parsers/RobustStabilityParser.ts`** - Parser de estabilidad (línea 210: normalización SI)
- **`backend/src/services/parsers/RobustGPSParser.ts`** - Parser de GPS (líneas 1-743)
- **`backend/src/services/parsers/RobustRotativoParser.ts`** - Parser de rotativo
- **`backend/src/services/upload/validators/SessionValidator.ts`** - Validación de sesiones (líneas 1-133)

#### Flujo Documentado (Paso a Paso)

**1. Entrada: Usuario sube archivos**
- **Frontend:** `frontend/src/components/FileUploadManager/FileUploadManager.tsx`
- **Endpoint:** HTTP POST `/api/sessions/upload`
- **Backend Route:** `backend/src/routes/sessionsUpload.ts`

**2. Validación de Foreign Keys**
- **Archivo:** `UnifiedFileProcessorV2.ts:206`
- **Función:** `ForeignKeyValidator.validateAll(userId, organizationId)`
- **Decisión:** Si falla → error inmediato, no procesa archivos

**3. Agrupación de Archivos**
- **Archivo:** `UnifiedFileProcessorV2.ts:246`
- **Función:** `this.agruparArchivos(archivos)`
- **Lógica:** Agrupa por vehículo (del nombre de archivo) y fecha (del nombre de archivo)
- **Resultado:** Array de `GrupoArchivos` con `{ vehiculo, fecha, archivos: { estabilidad?, gps?, rotativo? } }`

**4. Detección de Sesiones en Cada Archivo**
- **Archivo:** `SessionDetectorV2.ts`
- **Métodos:**
  - `detectEstabilidadSessions()` - Llama a `parseEstabilidadRobust()`
  - `detectGPSSessions()` - Llama a `parseGPSRobust()`
  - `detectRotativoSessions()` - Llama a `parseRotativoRobust()`
- **Lógica de Detección:**
  - **Archivo:** `SessionDetectorV2.ts:95-159`
  - **Umbral de Gap:** `OPERATIONAL_PERIOD_RULES.gapThresholdSeconds` (configurado en `SessionCorrelationRules.ts`)
  - **Mínimo de Mediciones:** `OPERATIONAL_PERIOD_RULES.minimumMeasurements`
  - **Proceso:** Ordena timestamps, agrupa por gaps temporales, crea `DetectedSession[]`

**5. Parsing de Archivos (Transformación Texto → Objetos)**

**5.1 Parser de Estabilidad**
- **Archivo:** `RobustStabilityParser.ts:210`
- **Transformación Crítica:**
  ```typescript
  si: valores[15] / 100  // ✅ Convierte % a decimal (0-1)
  ```
- **Validaciones:**
  - Timestamps válidos
  - Valores numéricos
  - Escala de aceleraciones (SCALE_FACTOR)

**5.2 Parser de GPS**
- **Archivo:** `RobustGPSParser.ts`
- **Validaciones:**
  - Coordenadas dentro de España (36-44°N, -10 a 5°E) - línea ~200
  - Velocidad < 200 km/h (filtra datos corruptos) - línea ~250
  - Detección de saltos GPS > 1km - línea ~300
  - Interpolación de gaps < 10s - línea ~350
- **Correcciones Automáticas:**
  - Años incompletos (`/202` → `/2025`)
  - Separadores dobles (`//` → `/`)
  - Caracteres inválidos eliminados

**5.3 Parser de Rotativo**
- **Archivo:** `RobustRotativoParser.ts`
- **Estados:** 0 (OFF), 1 (ON), 2 (desconocido)
- **Validación:** Timestamps válidos

**6. Correlación Temporal de Sesiones**
- **Archivo:** `TemporalCorrelator.ts:41`
- **Función:** `correlateSessions(estabilidadSessions, gpsSessions, rotativoSessions)`
- **Estrategia:**
  - ESTABILIDAD como base de referencia (más confiable)
  - Busca fragmentos GPS dentro del rango ESTABILIDAD ±5 minutos (línea 73-74)
  - Fusiona múltiples fragmentos GPS en una sesión virtual (líneas 88-120)
  - Busca fragmentos ROTATIVO dentro del rango ESTABILIDAD (líneas 122-179)
- **Tolerancia Temporal:** 300 segundos (5 minutos) - línea 73
- **Resultado:** `CorrelatedSession[]` con sesiones agrupadas

**7. Validación de Sesiones Correlacionadas**
- **Archivo:** `SessionValidator.ts:18`
- **Función:** `validate(session: CorrelatedSession)`
- **Criterios:**
  - ESTABILIDAD requerido (línea 30)
  - ROTATIVO requerido (línea 34)
  - GPS opcional (línea 40 - solo warning)
  - Duración mínima: `SESSION_VALIDITY_CRITERIA.minimumDurationSeconds` (30 segundos) - línea 45
  - Timestamps válidos (líneas 49-60)
  - Calidad GPS: warning si < 50% válido (línea 85)

**8. Persistencia en Base de Datos**
- **Archivo:** `UnifiedFileProcessorV2.ts` (método `procesarGrupo`)
- **Proceso:**
  - Crea `Session` en BD
  - Inserta `GpsMeasurement` en lotes de 5000
  - Inserta `StabilityMeasurement` en lotes de 5000
  - Inserta `RotativoMeasurement` en lotes de 5000
  - Inserta `CanMeasurement` en lotes de 5000 (si existe)
- **Post-procesamiento:**
  - Genera `operational_state_segments` (claves 0-5)
  - Genera `stability_events` (eventos de estabilidad)

#### Puntos de Decisión Identificados en Ingesta

1. **Umbral de Correlación Temporal:** 5 minutos (300 segundos)
   - **Archivo:** `TemporalCorrelator.ts:73`
   - **Configuración:** `SessionCorrelationRules.ts`
   - **Razón:** Permite manejar desfases de reloj entre sistemas

2. **Validación GPS:** Requiere >30% válido (implícito en SessionValidator)
   - **Archivo:** `SessionValidator.ts:85`
   - **Warning si:** GPS válido < 50%
   - **No bloquea:** GPS es opcional según SessionValidator

3. **Normalización SI:** Conversión implícita de % a decimal
   - **Archivo:** `RobustStabilityParser.ts:210`
   - **Código:** `si: valores[15] / 100`
   - **Problema:** Conversión implícita, no documentada explícitamente

4. **Duración Mínima Sesión:** 30 segundos
   - **Archivo:** `SessionValidator.ts:45`
   - **Configuración:** `SESSION_VALIDITY_CRITERIA.minimumDurationSeconds`

5. **Gap Threshold para Detección de Sesiones:**
   - **Archivo:** `SessionDetectorV2.ts:117`
   - **Configuración:** `OPERATIONAL_PERIOD_RULES.gapThresholdSeconds`
   - **Uso:** Si gap > threshold → nueva sesión

---

### 1.2 Flujo de Transformación (Mediciones → Eventos)

#### Archivos Clave

- **`backend/src/services/EventDetectorWithGPS.ts`** - Detector principal (líneas 1-1380)
- **`backend/src/utils/siValidator.ts`** - Validación y normalización de SI
- **`backend/src/utils/severity.ts`** - Clasificación de severidad
- **`backend/src/services/DataCorrelationService.ts`** - Correlación GPS con eventos (líneas 81-887)

#### Flujo Documentado

**1. Obtención de Mediciones**
- **Archivo:** `EventDetectorWithGPS.ts:381` (método `detectarYGuardarEventos`)
- **Query:** Obtiene `StabilityMeasurement` ordenados por timestamp
- **Filtro:** Solo mediciones de la sesión específica

**2. Validación y Normalización de SI**
- **Archivo:** `EventDetectorWithGPS.ts` (usa `validateAndNormalizeSI`)
- **Archivo de Validación:** `utils/siValidator.ts`
- **Proceso:**
  - Valida que SI no sea null/undefined
  - Maneja valores negativos
  - Maneja valores > 1 (asume porcentaje, divide por 100)
  - Clamp a rango [0, 1]
- **Resultado:** `si_clamped` (SI normalizado y validado)

**3. Detección de Episodios**
- **Archivo:** `EventDetectorWithGPS.ts:376-375` (comentarios de diseño)
- **Lógica:**
  - **Abre episodio:** Cuando SI < 0.50
  - **Cierra episodio:** Cuando SI ≥ 0.50 durante 700ms (`END_GAP_MS`)
  - **Duración máxima:** 10 segundos (`MAX_EPISODE_MS`)
- **Implementación:** Agrupa mediciones consecutivas con SI < 0.50

**4. Clasificación de Severidad**
- **Archivo:** `EventDetectorWithGPS.ts:363-367` (comentarios)
- **Función:** `classifySeverityFromSI(si_clamped)` - `utils/severity.ts`
- **Umbrales:**
  - **GRAVE:** SI < 0.20
  - **MODERADA:** 0.20 ≤ SI < 0.35
  - **LEVE:** 0.35 ≤ SI < 0.50
  - **NORMAL:** SI ≥ 0.50 (no se guarda evento)

**5. Determinación de Tipo de Evento**
- **Archivo:** `EventDetectorWithGPS.ts:113-200` (función `detectarTiposEvento`)
- **Lógica:**
  - Prioridad 1: Vuelco frontal (SI > SIF) - línea 123
  - Prioridad 2: Vuelco lateral (SI < SIF) - línea 131
  - Dirección según signo de ax (derecha/izquierda) - líneas 133-139
  - Umbrales críticos: SI < 0.17 → crítico - línea 154
  - Detección de deriva peligrosa: |gx| > 45 - línea 166
  - Frenadas/aceleraciones: |ay| > 3.0 m/s² - líneas 180-189

**6. Correlación con GPS**
- **Archivo:** `EventDetectorWithGPS.ts` (dentro del detector)
- **Proceso:**
  - Obtiene puntos GPS de la sesión
  - Para cada evento, busca GPS más cercano temporalmente
  - **Ventana de correlación:** 30 segundos (línea implícita en código)
  - Valida coordenadas GPS (no 0,0, dentro de rango)
- **Resultado:** Evento con `lat`, `lon`, `speed`, `interpolatedGPS`

**7. Generación de DedupeKey**
- **Archivo:** `EventDetectorWithGPS.ts` (función de generación)
- **Propósito:** Idempotencia (evitar eventos duplicados)
- **Método:** Hash de `sessionId + timestamp + si_clamped`
- **Constraint BD:** `unique_event_per_session` en `stability_events`

**8. Persistencia de Eventos**
- **Archivo:** `EventDetectorWithGPS.ts`
- **Tabla:** `stability_events`
- **Campos:** `session_id`, `timestamp`, `type`, `severity`, `lat`, `lon`, `dedupeKey`, etc.

#### Puntos de Decisión Identificados en Transformación

1. **Umbral de Evento:** SI < 0.50
   - **Archivo:** `EventDetectorWithGPS.ts:376` (comentario)
   - **Hardcodeado:** Sí, no configurable
   - **Razón:** Basado en análisis de datos reales

2. **Ventana de Correlación GPS:** 30 segundos
   - **Archivo:** `EventDetectorWithGPS.ts` (implícito en código)
   - **Uso:** Busca GPS más cercano dentro de ±30s del timestamp del evento

3. **Duración Mínima de Episodio:** 700ms
   - **Archivo:** `EventDetectorWithGPS.ts:372` (comentario `END_GAP_MS`)
   - **Uso:** Cierra episodio si SI ≥ 0.50 durante 700ms

4. **Duración Máxima de Episodio:** 10 segundos
   - **Archivo:** `EventDetectorWithGPS.ts:373` (comentario `MAX_EPISODE_MS`)
   - **Uso:** Limita duración de episodios para evitar eventos muy largos

5. **Umbrales de Severidad:**
   - **GRAVE:** SI < 0.20
   - **MODERADA:** 0.20 ≤ SI < 0.35
   - **LEVE:** 0.35 ≤ SI < 0.50
   - **Archivo:** `utils/severity.ts`

---

### 1.3 Flujo de Agregación (Mediciones → KPIs)

#### Archivos Clave

- **`backend/src/services/kpis/KPIsSummaryService.ts`** - Cálculo principal (líneas 82-676)
- **`backend/src/services/AdvancedKPICalculationService.ts`** - KPIs avanzados (líneas 79-818)
- **`backend/src/services/kpiCalculator.ts`** - Cálculos de distancia y tiempo (líneas 1-48+)
- **`backend/src/services/calculateVehicleKPI.ts`** - KPIs por vehículo

#### Flujo Documentado

**1. Obtención de Sesiones Filtradas**
- **Archivo:** `KPIsSummaryService.ts` (método principal)
- **Filtros:** `organizationId`, `vehicleIds`, `sessionIds`, `fechas`
- **Query:** Obtiene `Session[]` con relaciones

**2. Cálculo de Timeline**
- **Archivo:** `KPIsSummaryService.ts`
- **Fuente:** `operational_state_segments` (claves 0-5)
- **Proceso:**
  - Agrupa segmentos por clave
  - Suma `durationSeconds` por clave
  - Calcula gaps (tiempos sin segmentos)
  - Valida consistencia: suma de claves vs timeline total

**3. Cálculo de Distancia**
- **Archivo:** `kpiCalculator.ts`
- **Método:** Fórmula Haversine entre puntos GPS consecutivos
- **Filtros:**
  - Velocidad GPS > 200 km/h → descarta (datos corruptos)
  - Saltos GPS > 100m en 5s → descarta
- **Interpolación:** Cuando gap GPS > 30 segundos

**4. Cálculo de Tiempos**
- **Archivo:** `KPIsSummaryService.ts`
- **Fuente:** `operational_state_segments`
- **Cálculos:**
  - Tiempo en parque: SUM(durationSeconds) WHERE clave = 1
  - Tiempo en taller: SUM(durationSeconds) WHERE clave = 0
  - Tiempo fuera parque: Total - (parque + taller)
  - Tiempo con rotativo: SUM(durationSeconds) WHERE clave IN (2, 3)

**5. Cálculo de Eventos**
- **Archivo:** `KPIsSummaryService.ts`
- **Fuente:** `stability_events`
- **Agrupación:** Por severidad (GRAVE, MODERADA, LEVE)
- **Conteo:** Total de eventos por severidad

**6. Cálculo de Rotativo**
- **Archivo:** `KPIsSummaryService.ts`
- **Fuente:** `RotativoMeasurement`
- **Cálculo:** (Conteo de mediciones ON / Total de mediciones) * 100

**7. Validación de Consistencia**
- **Archivo:** `KPIsSummaryService.ts`
- **Validación:** Suma de claves vs timeline total
- **Tolerancia:** Diferencia > 1 segundo se marca como inconsistente
- **Log:** Warning si hay inconsistencia

**8. Retorno de Resultados**
- **Formato:** JSON estructurado
- **Campos:** `hoursDriving`, `km`, `timeInPark`, `timeOutPark`, `rotativoPct`, `incidents`, etc.

#### Puntos de Decisión Identificados en Agregación

1. **Fórmula de Distancia:** Haversine
   - **Archivo:** `kpiCalculator.ts`
   - **Asunción:** Tierra es esfera perfecta
   - **Precisión:** Suficiente para distancias < 100km

2. **Filtro de Velocidad GPS:** > 200 km/h
   - **Archivo:** `kpiCalculator.ts`
   - **Razón:** Datos corruptos de inicialización GPS
   - **Decisión:** Descartar punto completo

3. **Interpolación GPS:** Gap > 30 segundos
   - **Archivo:** `kpiCalculator.ts`
   - **Método:** Interpolación lineal entre puntos válidos
   - **Límite:** Máximo 30s de gap para interpolar

4. **Validación de Consistencia:** Diferencia > 1 segundo
   - **Archivo:** `KPIsSummaryService.ts`
   - **Uso:** Marca timeline como inconsistente si suma de claves ≠ timeline total ± 1s

---

### 1.4 Flujo de Presentación (Backend → Frontend)

#### Archivos Clave

- **`frontend/src/pages/UnifiedDashboard.tsx`** - Dashboard principal (líneas 67-371)
- **`frontend/src/pages/UnifiedEstabilidad.tsx`** - Módulo de estabilidad (líneas 136-1007)
- **`frontend/src/pages/UnifiedTelemetria.tsx`** - Módulo de telemetría (líneas 126-1307)
- **`frontend/src/hooks/useKPIs.ts`** - Hook para obtener KPIs
- **`frontend/src/hooks/useStabilityData.ts`** - Hook para datos de estabilidad

#### Flujo Documentado

**1. Llamada API desde Frontend**
- **Hook:** `useKPIs.ts` o `useStabilityData.ts`
- **Endpoint:** `/api/kpis/summary` o `/api/stability/events`
- **Filtros:** Construye query params desde estado React

**2. Backend Calcula y Retorna**
- **Proceso:** Ver sección 1.3 (Agregación)
- **Formato:** JSON estructurado

**3. Formateo en Frontend**
- **Números:** Redondeo a 2 decimales
  - Ejemplo: `2.567` → `"2.57 km"`
- **Tiempos:** Segundos → "HH:MM:SS"
  - Ejemplo: `3661` → `"01:01:01"`
- **Porcentajes:** Decimal → "XX%"
  - Ejemplo: `0.856` → `"85.6%"`

**4. Renderizado en Componentes**
- **Componentes:** Tarjetas, gráficas (Recharts), mapas (Leaflet)
- **NO calcula:** Solo formatea y visualiza
- **Cache:** React Query cachea resultados

#### Puntos de Decisión Identificados en Presentación

1. **Formateo Visual:** Puede ocultar precisión real
   - **Ejemplo:** `2.567 km` se muestra como `"2.57 km"`
   - **Pérdida:** Precisión de 0.003 km

2. **Cache en Frontend:** Puede mostrar datos desactualizados
   - **Librería:** React Query
   - **TTL:** Configurable (típicamente 5 minutos)

3. **Filtros:** Se aplican en backend
   - **Frontend:** Solo construye query params
   - **Backend:** Ejecuta filtros reales

---

## Fase 2: Puntos de Decisión

### 2.1 Decisiones Explícitas (con código y umbrales)

#### Umbrales de Validación

1. **GPS Válido:**
   - **Umbral:** Warning si < 50% válido
   - **Archivo:** `SessionValidator.ts:85`
   - **Código:** `if (gpsValidPercent < 50) { warnings.push(...) }`

2. **Duración Mínima Sesión:** 30 segundos
   - **Archivo:** `SessionValidator.ts:45`
   - **Configuración:** `SESSION_VALIDITY_CRITERIA.minimumDurationSeconds`

3. **Velocidad GPS Máxima:** 200 km/h
   - **Archivo:** `RobustGPSParser.ts` (línea ~250)
   - **Razón:** Filtra datos corruptos de inicialización

4. **Correlación Temporal:** ±5 minutos (300 segundos)
   - **Archivo:** `TemporalCorrelator.ts:73`
   - **Configuración:** `SessionCorrelationRules.ts`

#### Umbrales de Eventos

1. **Umbral de Evento:** SI < 0.50
   - **Archivo:** `EventDetectorWithGPS.ts:376` (comentario)
   - **Hardcodeado:** Sí

2. **Severidad GRAVE:** SI < 0.20
   - **Archivo:** `utils/severity.ts`

3. **Severidad MODERADA:** 0.20 ≤ SI < 0.35
   - **Archivo:** `utils/severity.ts`

4. **Severidad LEVE:** 0.35 ≤ SI < 0.50
   - **Archivo:** `utils/severity.ts`

#### Decisiones de Correlación

1. **Ventana GPS para Eventos:** 30 segundos
   - **Archivo:** `EventDetectorWithGPS.ts` (implícito)
   - **Uso:** Busca GPS más cercano dentro de ±30s

2. **Offset Temporal Máximo:** 120 segundos (con confianza ≥60%)
   - **Archivo:** `DataCorrelationService.ts:273`
   - **Código:** `offsetSeveroMedian = Math.abs(estimatedOffsetMsMedian) >= 120 * 1000`
   - **Confianza:** `offsetConfidence >= 0.60` (línea 282)

3. **Interpolación GPS:** Gap > 30 segundos
   - **Archivo:** `kpiCalculator.ts`
   - **Constante:** `GPS_INTERPOLATION_THRESHOLD: 30`

### 2.2 Decisiones Implícitas (sin evidencia explícita)

#### Asunciones de Dominio

1. **Vehículos de Emergencia (Bomberos):**
   - **Evidencia:** Nombres de vehículos (DOBACK028, etc.)
   - **Implícito:** Contexto de uso (rotativo = sirena)
   - **No documentado:** En código

2. **Rotativo = Sirena:**
   - **Conocimiento de dominio:** Estado 1 = sirena encendida
   - **No documentado:** En código explícitamente

3. **Claves 0-5 = Estados Operacionales:**
   - **Clave 0:** En taller
   - **Clave 1:** En parque
   - **Clave 2:** Rotativo ON, fuera parque, en movimiento
   - **Clave 3:** Rotativo ON, fuera parque, parado
   - **Clave 5:** Rotativo OFF, fuera parque
   - **Documentación:** Parcial en código, no completa

#### Asunciones Técnicas

1. **Frecuencia de Muestreo:** 10 Hz
   - **Asumida:** No validada explícitamente
   - **Evidencia:** Intervalos de ~100ms en datos
   - **No documentado:** En código

2. **Unidades:** Aceleraciones en m/s²
   - **Conversión:** Implícita en parsers
   - **Archivo:** `RobustStabilityParser.ts` (SCALE_FACTOR)
   - **No documentado:** Origen de unidades

3. **Coordenadas:** WGS84
   - **Asumido:** No documentado
   - **Evidencia:** Uso de fórmulas geográficas estándar

### 2.3 Pérdida de Evidencia

#### Confianza Calculada pero No Persistida

1. **Confianza de Correlación GPS:**
   - **Archivo:** `DataCorrelationService.ts:262`
   - **Cálculo:** `offsetConfidence = closeDeltas / deltas.length`
   - **Uso:** Solo para decisión de aplicar offset
   - **Pérdida:** No se guarda en BD

2. **Calidad de Datos GPS:**
   - **Archivo:** `DataQualityMetrics` (tabla)
   - **Guarda:** `porcentajeGPSValido`
   - **Problema:** Se guarda pero no se usa en decisiones de validación

3. **Offset Temporal:**
   - **Archivo:** `DataCorrelationService.ts:297`
   - **Cálculo:** `appliedOffsetMs = estimatedOffsetMsMedian`
   - **Pérdida:** Se aplica pero no se guarda como evidencia

#### Asunciones sin Validación Explícita

1. **Frecuencia de Muestreo:**
   - **Asumida:** 10 Hz
   - **No validada:** No hay verificación de intervalos reales

2. **Origen de Datos:**
   - **Pérdida:** No se guarda qué archivo generó qué medición
   - **Tabla:** `ArchivoSubido` existe pero relación no siempre se mantiene

3. **Transformaciones Aplicadas:**
   - **Pérdida:** No se guarda qué transformaciones se aplicaron
   - **Ejemplo:** Normalización SI, correcciones GPS, interpolaciones

---

## Fase 3: Mapeo DobackSoft → PLASMA

### 3.1 Conceptos que Existen (Mapeo Directo)

#### Trace (Huella Temporal)

**Existe:**
- `Session` con `startTime` y `endTime` (tabla `Session`)
- `operational_state_segments` con timeline de claves 0-5
- Mediciones ordenadas por `timestamp`

**Falta:**
- Trazabilidad explícita de origen (qué archivo generó qué medición)
- Versión de transformaciones aplicadas
- Historial de cambios en timeline

**Mapeo PLASMA:**
- `Session` → `Trace` (parcial)
- `operational_state_segments` → `Trace.segments` (parcial)
- Falta: `Trace.source`, `Trace.transformations`, `Trace.history`

#### Fact (Hecho Observado)

**Existe:**
- `GpsMeasurement`, `StabilityMeasurement`, `RotativoMeasurement`
- Campos: `timestamp`, `latitude`, `longitude`, `si`, `ax`, `ay`, `az`, etc.

**Falta:**
- Metadatos de calidad explícitos (confianza, fuente, validación)
- Evidencia de que el hecho es verdadero
- Trazabilidad de origen

**Mapeo PLASMA:**
- `GpsMeasurement` → `Fact` (parcial)
- Falta: `Fact.confidence`, `Fact.source`, `Fact.evidence`, `Fact.validated`

#### Event (Evento Detectado)

**Existe:**
- `stability_events` con `type`, `severity`, `timestamp`
- `dedupeKey` para idempotencia
- Campos: `lat`, `lon`, `speed`, `interpolatedGPS`

**Falta:**
- Evidencia explícita que justifica el evento (qué mediciones lo causaron)
- Confianza del evento
- Método de detección usado

**Mapeo PLASMA:**
- `stability_events` → `Event` (parcial)
- Falta: `Event.evidence[]`, `Event.confidence`, `Event.detectionMethod`

#### Evidence (Evidencia)

**Parcial:**
- `DataQualityMetrics` guarda `porcentajeGPSValido`
- `offsetConfidence` se calcula pero no se persiste
- Calidad de datos se calcula pero no siempre se usa

**Falta:**
- Sistema explícito de evidencia con confianza, fuente, validación
- Evidencia vinculada a eventos
- Evidencia vinculada a mediciones

**Mapeo PLASMA:**
- `DataQualityMetrics` → `Evidence` (muy parcial)
- Falta: `Evidence.confidence`, `Evidence.source`, `Evidence.method`, `Evidence.validated`

#### Timeline (Línea Temporal)

**Existe:**
- `operational_state_segments` con claves 0-5
- Mediciones ordenadas por timestamp
- Segmentos con `startTime`, `endTime`, `durationSeconds`

**Falta:**
- Timeline unificada con múltiples fuentes de datos
- Resolución de conflictos entre fuentes
- Versionado de timeline

**Mapeo PLASMA:**
- `operational_state_segments` → `Timeline.segments` (parcial)
- Falta: `Timeline.sources[]`, `Timeline.conflicts`, `Timeline.version`

#### Lens (Lente de Interpretación)

**Implícito:**
- Umbrales hardcodeados (SI < 0.50, etc.)
- Reglas de negocio en código (claves 0-5)
- Lógica de detección de eventos

**Falta:**
- Sistema explícito de lentes configurables
- Versionado de lentes
- Múltiples lentes para diferentes interpretaciones

**Mapeo PLASMA:**
- Umbrales hardcodeados → `Lens.rules` (implícito)
- Falta: `Lens.config`, `Lens.version`, `Lens.multiple`

### 3.2 Conceptos que Faltan (Necesarios para PLASMA)

#### 1. Evidence Explícita

**Necesario:**
- Cada evento debería tener `evidence[]` que apunte a las mediciones que lo justifican
- Cada medición debería tener `confidence` y `source`
- Cada correlación debería tener `confidence` y `method`

**Estado Actual:**
- ❌ No existe tabla `Evidence`
- ❌ No existe relación `Event.evidence[]`
- ❌ No existe campo `Measurement.confidence`

#### 2. Auditoría de Verdad

**Necesario:**
- Sistema de auditoría de decisiones
- Guardar quién/quién decidió qué
- Guardar cuándo se tomó la decisión

**Estado Actual:**
- ❌ No existe sistema de auditoría
- ❌ No se guarda quién decidió
- ❌ No se guarda cuándo se decidió

#### 3. Lentes Configurables

**Necesario:**
- Umbrales configurables (no hardcodeados)
- Sistema de lentes múltiples (diferentes interpretaciones)
- Versionado de lentes

**Estado Actual:**
- ❌ Umbrales hardcodeados
- ❌ No hay sistema de lentes
- ❌ No hay versionado

#### 4. Trazabilidad Completa

**Necesario:**
- Guardar qué archivo generó qué medición
- Guardar qué transformaciones se aplicaron
- Guardar qué validaciones pasaron/fallaron

**Estado Actual:**
- ⚠️ Parcial: `ArchivoSubido` existe pero relación no siempre se mantiene
- ❌ No se guardan transformaciones
- ❌ No se guardan validaciones

---

## Resumen de Hallazgos

### Flujos Documentados

✅ **Ingesta:** Archivo → Parser → Validación → Persistencia (completo)  
✅ **Transformación:** Mediciones → Eventos (completo)  
✅ **Agregación:** Mediciones → KPIs (completo)  
✅ **Presentación:** Backend → Frontend (completo)

### Puntos de Decisión Identificados

✅ **Explícitos:** 15+ umbrales y reglas documentados con archivos y líneas  
✅ **Implícitos:** 6+ asunciones de dominio y técnicas identificadas  
✅ **Pérdida de Evidencia:** 6+ lugares donde se calcula pero no se persiste

### Mapeo PLASMA

✅ **Existe (Parcial):** Trace, Fact, Event, Timeline  
⚠️ **Falta:** Evidence explícita, Auditoría, Lentes configurables, Trazabilidad completa

---

**Próximos Pasos:** Ver documento de mapeo conceptual PLASMA para recomendaciones de extracción.
