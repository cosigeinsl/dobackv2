# DOCUMENTACIÓN EXHAUSTIVA DEL SISTEMA DE SUBIDA
## Análisis Completo de Reglas, Filtros, Verificaciones y Flujos

**Fecha:** 2026-01-19  
**Método:** Análisis directo del código fuente  
**Objetivo:** Documentar exhaustivamente todas las reglas, filtros, verificaciones, umbrales y decisiones de diseño del sistema de subida

---

## ÍNDICE

1. [Reglas y Constantes](#1-reglas-y-constantes)
2. [Filtros y Validaciones](#2-filtros-y-validaciones)
3. [Flujos Completos](#3-flujos-completos)
4. [Verificaciones y Checks](#4-verificaciones-y-checks)
5. [Umbrales y Límites](#5-umbrales-y-límites)
6. [Decisiones de Diseño](#6-decisiones-de-diseño)
7. [Puntos de Parsing](#7-puntos-de-parsing)

---

## 1. REGLAS Y CONSTANTES

### 1.1 Reglas de Correlación de Sesiones

**Archivo:** `backend/src/services/upload/SessionCorrelationRules.ts`

#### CORRELATION_TIME_THRESHOLD_SECONDS
- **Valor:** `300` segundos (5 minutos)
- **Propósito:** Umbral máximo de diferencia de tiempo para correlacionar sesiones de diferentes tipos
- **Aplicación:** Dos sesiones (ESTABILIDAD, GPS, ROTATIVO) se consideran de la misma sesión operativa si la diferencia entre sus tiempos de inicio es ≤ 300s
- **Justificación:** Permite manejar desfases de reloj, GPS tardando en obtener señal, arranques rápidos

#### SESSION_VALIDITY_CRITERIA
```typescript
{
    requiresAllThreeTypes: true,        // Idealmente sí, pero GPS puede faltar
    allowMissingGPS: true,              // GPS es opcional
    minimumDurationSeconds: 1,         // Duración mínima de sesión
    requiredTypes: ['ESTABILIDAD', 'ROTATIVO'],
    optionalTypes: ['GPS']
}
```

#### OPERATIONAL_PERIOD_RULES
```typescript
{
    gapThresholdSeconds: 300,          // Gap > 300s → nueva sesión
    minimumMeasurements: 1,            // Mínimo 1 medición por sesión
    skipInvalidTimestamps: true         // Ignorar timestamps inválidos
}
```

#### TIMESTAMP_PRIORITY
- **Valor:** `['ESTABILIDAD', 'GPS', 'ROTATIVO']`
- **START_TIME_STRATEGY:** `'EARLIEST'` (timestamp más temprano)
- **END_TIME_STRATEGY:** `'LATEST'` (timestamp más tardío)

#### GPS_VALIDATION_RULES
```typescript
{
    rejectMissingGPS: false,             // No rechazar si falta GPS
    interpolateWhenMissing: true,        // Interpolar GPS cuando faltan puntos
    invalidCoordinates: {
        rejectZeroZero: true,
        validLatitudeRange: [-90, 90],
        validLongitudeRange: [-180, 180],
        spainLatitudeRange: [36, 44],    // Rango España (warning si fuera)
        spainLongitudeRange: [-10, 5]
    },
    maxJumpDistanceMeters: 1000         // Salto GPS > 1km = sospechoso
}
```

#### SPECIAL_CASES
```typescript
{
    acceptShortSessions: true,
    minShortSessionDuration: 10,        // Segundos
    multipleSessionsPerFile: true,
    acceptNocturnalSessions: true,
    acceptNoGPSSessions: true
}
```

### 1.2 Constantes de UnifiedFileProcessorV2

**Archivo:** `backend/src/services/upload/UnifiedFileProcessorV2.ts`

#### CONTINUITY_MAX_GAP_SECONDS
- **Valor:** `30 * 60` = 1800 segundos (30 minutos)
- **Propósito:** Gap máximo permitido para aplicar continuidad entre sesiones
- **Ubicación:** Línea 115

#### CONTINUITY_RESET_SECONDS
- **Valor:** `4 * 60 * 60` = 14400 segundos (4 horas)
- **Propósito:** Tiempo sin actividad que resetea la continuidad
- **Ubicación:** Línea 116

#### DISTANCIA_MINIMA_METROS
- **Valor:** `500` metros
- **Propósito:** Distancia mínima recorrida para considerar sesión válida
- **Ubicación:** Línea 2376
- **Justificación:** Elimina sesiones de estacionamiento o pruebas muy cortas

#### VELOCIDAD_MINIMA_KMH
- **Valor:** `8` km/h
- **Propósito:** Velocidad máxima mínima para considerar sesión válida
- **Ubicación:** Línea 2377
- **Justificación:** Elimina sesiones sin movimiento significativo

#### Salto GPS Máximo
- **Valor:** `10` km
- **Propósito:** Filtrar saltos GPS anormales entre puntos consecutivos
- **Ubicación:** Línea 2362

### 1.3 Constantes de DataCorrelationService

**Archivo:** `backend/src/services/DataCorrelationService.ts`

#### maxDiffMs (Ventana de Correlación GPS)
- **Valor:** `5000` milisegundos (5 segundos)
- **Propósito:** Ventana temporal para encontrar punto GPS más cercano a una muestra de estabilidad
- **Ubicación:** Línea 190 (parámetro por defecto), línea 117 (uso)
- **Aplicación:** `encontrarPuntoGPSMasCercano(timestamp, puntosGPS, 5000)`

#### Rango de Coordenadas Válidas (España)
- **Latitud:** `35` a `45` grados
- **Longitud:** `-10` a `5` grados
- **Ubicación:** Líneas 147-148 (filtro de muestras), líneas 159-160 (validación GPS)
- **Propósito:** Filtrar coordenadas fuera del rango geográfico de España

#### Satélites Mínimos GPS
- **Valor:** `4` satélites
- **Ubicación:** Línea 161
- **Propósito:** Considerar punto GPS válido solo si tiene al menos 4 satélites

### 1.4 Constantes de EventDetectorWithGPS

**Archivo:** `backend/src/services/EventDetectorWithGPS.ts`

#### Umbrales de Severidad SI
- **GRAVE:** `si < 0.20`
- **MODERADA:** `0.20 ≤ si < 0.35`
- **LEVE:** `0.35 ≤ si < 0.50`
- **NORMAL:** `si ≥ 0.50` (no se guarda evento)
- **Ubicación:** Líneas 117-120

#### Umbrales Críticos
- **VUELCO_CRITICO:** `si < 0.17` (activa señales de voz según firmware)
- **VUELCO_FRONTAL_CRITICO:** `sif < 0.17`
- **VUELCO_INMINENTE:** `si < 0.10` AND (`|roll| > 10` OR `|gx| > 30`)
- **RIESGO_VUELCO:** `si < 0.30`
- **Ubicación:** Líneas 404, 376, 410, 436

#### Umbrales de Diagnóstico
- **Alerta 100%:** Todas las mediciones con `si < 0.50`
- **Alerta 95%:** Más del 95% de mediciones con `si < 0.50`
- **Alerta az:** Diferencia de `az` promedio respecto a 9.81 m/s² > 3.0 m/s²
- **Ubicación:** Líneas 290-307, 298

### 1.5 Constantes de Upload Endpoint

**Archivo:** `backend/src/routes/upload-unified.ts`

#### Tamaño de Archivo Individual
- **Valor:** `200 * 1024 * 1024` = 200 MB
- **Ubicación:** Línea 16

#### Tamaño Total de Archivos
- **Valor:** `500 * 1024 * 1024` = 500 MB
- **Ubicación:** Línea 65

#### Límite de Archivos
- **Valor:** `20` archivos
- **Ubicación:** Línea 53 (`upload.array('files', 20)`)

#### Formato de Nombre de Archivo
- **Patrón:** `/^(ESTABILIDAD|GPS|ROTATIVO|CAN)_DOBACK\d{3}_(\d{8}(_\d+)?|RealTime)\.txt$/i`
- **Formatos válidos:**
  - `TIPO_DOBACK###_YYYYMMDD.txt`
  - `TIPO_DOBACK###_YYYYMMDD_###.txt`
  - `TIPO_DOBACK###_RealTime.txt`
- **Ubicación:** Línea 30

### 1.6 Constantes de Batch Processing

**Archivo:** `backend/src/services/upload/UnifiedFileProcessorV2.ts`

#### Batch Size Óptimo
- **Máximo:** `5000` registros por batch
- **Mínimo:** `100` registros por batch
- **Cálculo:** `Math.min(5000, Math.max(100, Math.ceil(totalRecords / 10)))`
- **Ubicación:** Líneas 1701, 1706-1707, 1712, 1718

---

## 2. FILTROS Y VALIDACIONES

### 2.1 Orden de Aplicación de Filtros

Los filtros se aplican en el siguiente orden:

1. **Filtros de Entrada** (upload-unified.ts)
2. **Filtros de Agrupación** (UnifiedFileProcessorV2.ts)
3. **Filtros de Detección de Sesiones** (SessionDetectorV2.ts)
4. **Filtros de Correlación** (TemporalCorrelator.ts)
5. **Filtros de Validación** (SessionValidator.ts)
6. **Filtro de GPS Válido** (UnifiedFileProcessorV2.ts:1204)
7. **Filtro Automático de Distancia/Velocidad** (UnifiedFileProcessorV2.ts:2306)
8. **Filtros de Correlación GPS** (DataCorrelationService.ts:144)
9. **Filtros de Detección de Eventos** (EventDetectorWithGPS.ts)

### 2.2 Filtros de Entrada

**Archivo:** `backend/src/routes/upload-unified.ts`

#### FILTRO 1: Extensión de Archivo
- **Ubicación:** Línea 20
- **Regla:** Solo archivos `.txt`
- **Acción:** Rechazar si no es `.txt`

#### FILTRO 2: Formato de Nombre
- **Ubicación:** Línea 30
- **Regla:** Debe cumplir patrón regex
- **Acción:** Rechazar si no cumple formato

#### FILTRO 3: Tamaño Individual
- **Ubicación:** Línea 16
- **Regla:** Máximo 200 MB por archivo
- **Acción:** Rechazar si excede

#### FILTRO 4: Tamaño Total
- **Ubicación:** Línea 65
- **Regla:** Máximo 500 MB total
- **Acción:** Rechazar si excede

#### FILTRO 5: Autenticación
- **Ubicación:** Línea 41
- **Regla:** Requiere `requireAuth` y `extractOrganizationId`
- **Acción:** Rechazar si no autenticado

### 2.3 Filtros de Agrupación

**Archivo:** `backend/src/services/upload/UnifiedFileProcessorV2.ts`

#### FILTRO 6: Agrupación por Vehículo y Fecha
- **Ubicación:** Línea 224 (`agruparArchivosPorVehiculoYFecha`)
- **Regla:** Agrupa archivos con mismo vehículo (DOBACK###) y fecha (YYYYMMDD)
- **Acción:** Archivos que no coinciden se procesan en grupos separados

#### FILTRO 7: Filtro de Vehículos Permitidos (Opcional)
- **Ubicación:** Línea 250
- **Regla:** Si `config.allowedVehicles` está definido, filtrar grupos
- **Acción:** Excluir grupos de vehículos no permitidos

#### FILTRO 8: Filtro de Fechas Permitidas (Opcional)
- **Ubicación:** Línea 276
- **Regla:** Si `config.allowedDates` está definido, filtrar grupos
- **Acción:** Excluir grupos de fechas no permitidas

### 2.4 Filtros de Detección de Sesiones

**Archivo:** `backend/src/services/upload/SessionDetectorV2.ts`

#### FILTRO 9: Gap Temporal para Nueva Sesión
- **Ubicación:** Línea 117
- **Regla:** Si gap > `OPERATIONAL_PERIOD_RULES.gapThresholdSeconds` (300s) → nueva sesión
- **Acción:** Separar mediciones en sesiones diferentes

#### FILTRO 10: Mínimo de Mediciones
- **Ubicación:** Línea 119, 142
- **Regla:** Sesión debe tener ≥ `OPERATIONAL_PERIOD_RULES.minimumMeasurements` (1)
- **Acción:** Descartar sesiones con menos de 1 medición

#### FILTRO 11: Archivo Sin Mediciones Válidas
- **Ubicación:** Líneas 31-34, 54-57, 77-80
- **Regla:** Si `result.mediciones.length === 0` o `result.puntos.length === 0`
- **Acción:** Retornar array vacío (no se detectan sesiones)

### 2.5 Filtros de Correlación

**Archivo:** `backend/src/services/upload/TemporalCorrelator.ts`

#### FILTRO 12: Tolerancia de Correlación Temporal
- **Ubicación:** Líneas 73-74
- **Regla:** GPS/ROTATIVO debe estar dentro de rango ESTABILIDAD ±300s
- **Acción:** Sesiones fuera del rango no se correlacionan

#### FILTRO 13: Sesiones Sin ESTABILIDAD ni ROTATIVO
- **Ubicación:** Línea 366
- **Regla:** Sesión sin ESTABILIDAD Y sin ROTATIVO → inválida
- **Acción:** Marcar como inválida

### 2.6 Filtros de Validación

**Archivo:** `backend/src/services/upload/validators/SessionValidator.ts`

#### FILTRO 14: Falta ESTABILIDAD
- **Ubicación:** Línea 30
- **Regla:** `!session.estabilidad`
- **Acción:** Error → sesión inválida

#### FILTRO 15: Falta ROTATIVO
- **Ubicación:** Línea 34
- **Regla:** `!session.rotativo`
- **Acción:** Error → sesión inválida

#### FILTRO 16: Duración Insuficiente
- **Ubicación:** Línea 45
- **Regla:** `durationSeconds < SESSION_VALIDITY_CRITERIA.minimumDurationSeconds` (1s)
- **Acción:** Error → sesión inválida

#### FILTRO 17: Timestamps Inválidos
- **Ubicación:** Líneas 50-59
- **Regla:** `isNaN(startTime)` OR `isNaN(endTime)` OR `startTime >= endTime`
- **Acción:** Error → sesión inválida

#### FILTRO 18: Warning Offset ESTABILIDAD-GPS > 120s
- **Ubicación:** Línea 65
- **Regla:** `estabilidadGpsDiff > 120`
- **Acción:** Warning (pero sesión válida)

#### FILTRO 19: Warning Offset ESTABILIDAD-ROTATIVO > 120s
- **Ubicación:** Línea 69
- **Regla:** `estabilidadRotativoDiff > 120`
- **Acción:** Warning (pero sesión válida)

#### FILTRO 20: Warning GPS con > 10 Saltos
- **Ubicación:** Línea 76
- **Regla:** `gpsJumps > 10`
- **Acción:** Warning (pero sesión válida)

#### FILTRO 21: Warning GPS Válido < 50%
- **Ubicación:** Línea 81
- **Regla:** `gpsValidPercent < 50`
- **Acción:** Warning (pero sesión válida)

### 2.7 Filtro de GPS Válido

**Archivo:** `backend/src/services/upload/UnifiedFileProcessorV2.ts`

#### FILTRO 22: Sin GPS y Sin Posición Previa
- **Ubicación:** Línea 1204
- **Regla:** `puntosGPS.length === 0 && !vehicleState.lastKnownPosition`
- **Acción:** Rechazar sesión (throw Error)

### 2.8 Filtro Automático de Distancia/Velocidad

**Archivo:** `backend/src/services/upload/UnifiedFileProcessorV2.ts`

#### FILTRO 23: Sin Archivo GPS
- **Ubicación:** Línea 2317
- **Regla:** `!session.gps || !grupo.archivos.gps`
- **Acción:** Retornar `{ valida: false, razon: 'Sin archivo GPS' }`

#### FILTRO 24: Menos de 2 Puntos GPS
- **Ubicación:** Línea 2332
- **Regla:** `puntosSesion.length < 2`
- **Acción:** Retornar `{ valida: false, razon: 'Menos de 2 puntos GPS' }`

#### FILTRO 25: Coordenadas Inválidas (0,0)
- **Ubicación:** Líneas 2348-2349
- **Regla:** `latitude === 0 && longitude === 0`
- **Acción:** Continuar (skip punto)

#### FILTRO 26: Coordenadas Fuera de Rango España
- **Ubicación:** Líneas 2350-2353
- **Regla:** `latitude < 35 || latitude > 45` OR `longitude < -10 || longitude > 5`
- **Acción:** Continuar (skip punto)

#### FILTRO 27: Salto GPS > 10 km
- **Ubicación:** Línea 2362
- **Regla:** `distanciaKm > 10`
- **Acción:** Continuar (skip punto, no cuenta para distancia)

#### FILTRO 28: Distancia < 500m
- **Ubicación:** Línea 2382
- **Regla:** `distanciaTotalMetros < DISTANCIA_MINIMA_METROS` (500)
- **Acción:** Retornar `{ valida: false, razon: 'Distancia < 500m' }`

#### FILTRO 29: Velocidad Máxima < 8 km/h
- **Ubicación:** Línea 2392
- **Regla:** `velocidadMaximaKmh < VELOCIDAD_MINIMA_KMH` (8)
- **Acción:** Retornar `{ valida: false, razon: 'Velocidad < 8 km/h' }`

### 2.9 Filtros de Correlación GPS

**Archivo:** `backend/src/services/DataCorrelationService.ts`

#### FILTRO 30: Muestra Sin GPS Válido (lat/lon = 0)
- **Ubicación:** Línea 146
- **Regla:** `muestra.lat === 0 || muestra.lon === 0`
- **Acción:** Filtrar muestra (no incluir en `estabilidadConGPS`)

#### FILTRO 31: Coordenadas Fuera de Rango España
- **Ubicación:** Líneas 147-148
- **Regla:** `lat < 35 || lat > 45` OR `lon < -10 || lon > 5`
- **Acción:** Filtrar muestra

#### FILTRO 32: GPS Fuera de Ventana Temporal
- **Ubicación:** Línea 199 (`encontrarPuntoGPSMasCercano`)
- **Regla:** `diff > maxDiffMs` (5000ms)
- **Acción:** Retornar `null` (muestra sin GPS)

#### FILTRO 33: GPS con < 4 Satélites
- **Ubicación:** Línea 161
- **Regla:** `g.satellites < 4`
- **Acción:** No contar como punto GPS válido

### 2.10 Filtros de Detección de Eventos

**Archivo:** `backend/src/services/EventDetectorWithGPS.ts`

#### FILTRO 34: SI ≥ 0.50 (Normal)
- **Ubicación:** Línea 349
- **Regla:** `!severidad` (SI ≥ 0.50)
- **Acción:** `continue` (no generar evento)

#### FILTRO 35: Muestra Sin GPS Válido
- **Ubicación:** Implícito (solo procesa `estabilidadConGPS` que ya está filtrado)
- **Regla:** Muestra debe estar en `estabilidadConGPS[]`
- **Acción:** Muestras sin GPS nunca llegan al detector

---

## 3. FLUJOS COMPLETOS

### 3.1 Flujo de Upload

```mermaid
flowchart TD
    A[POST /api/upload/unified] --> B{Validar Autenticación}
    B -->|No autenticado| C[Rechazar 400]
    B -->|Autenticado| D{Validar Archivos}
    D -->|Formato inválido| C
    D -->|Tamaño excede| C
    D -->|Válidos| E[UnifiedFileProcessorV2.procesarArchivos]
    E --> F[Validar Foreign Keys]
    F -->|FK inválidas| G[Error - Detener]
    F -->|FK válidas| H[Agrupar por Vehículo + Fecha]
    H --> I[Procesar Cada Grupo]
    I --> J[UploadPostProcessor.process]
    J --> K[Respuesta al Frontend]
```

### 3.2 Flujo de Detección de Sesiones

```mermaid
flowchart TD
    A[SessionDetectorV2] --> B[Parsear Archivo]
    B --> C{¿Mediciones válidas?}
    C -->|No| D[Retornar []]
    C -->|Sí| E[Ordenar Timestamps]
    E --> F[Agrupar por Gaps]
    F --> G{Gap > 300s?}
    G -->|Sí| H[Nueva Sesión]
    G -->|No| I[Continuar Sesión Actual]
    H --> J{¿Mediciones ≥ 1?}
    I --> J
    J -->|Sí| K[Agregar a Sesiones]
    J -->|No| L[Descartar]
    K --> M[Retornar Sesiones Detectadas]
```

### 3.3 Flujo de Correlación Temporal

```mermaid
flowchart TD
    A[TemporalCorrelator.correlateSessions] --> B[ESTABILIDAD como Base]
    B --> C[Buscar GPS dentro de ±300s]
    C --> D{¿GPS encontrado?}
    D -->|Sí| E[Fusionar Fragmentos GPS]
    D -->|No| F[GPS = null]
    E --> G[Buscar ROTATIVO dentro de ±300s]
    F --> G
    G --> H{¿ROTATIVO encontrado?}
    H -->|Sí| I[Fusionar Fragmentos ROTATIVO]
    H -->|No| J[ROTATIVO = null]
    I --> K[Crear CorrelatedSession]
    J --> K
    K --> L[Calcular startTime EARLIEST]
    L --> M[Calcular endTime LATEST]
    M --> N[Validar Sesión]
    N --> O[Retornar Sesiones Correlacionadas]
```

### 3.4 Flujo de Validación

```mermaid
flowchart TD
    A[SessionValidator.validateBatch] --> B[Para Cada Sesión]
    B --> C{¿Tiene ESTABILIDAD?}
    C -->|No| D[Error: Falta ESTABILIDAD]
    C -->|Sí| E{¿Tiene ROTATIVO?}
    E -->|No| D
    E -->|Sí| F{¿Duración ≥ 1s?}
    F -->|No| G[Error: Duración insuficiente]
    F -->|Sí| H{¿Timestamps válidos?}
    H -->|No| I[Error: Timestamps inválidos]
    H -->|Sí| J{¿Offset GPS > 120s?}
    J -->|Sí| K[Warning: Offset GPS]
    J -->|No| L{¿Offset ROTATIVO > 120s?}
    L -->|Sí| M[Warning: Offset ROTATIVO]
    L -->|No| N[Válida]
    K --> N
    M --> N
    D --> O[Inválida]
    G --> O
    I --> O
    N --> P[Agregar a Válidas]
    O --> Q[Agregar a Inválidas]
```

### 3.5 Flujo de Guardado de Sesión

```mermaid
flowchart TD
    A[guardarSesion] --> B{¿Sesión existe?}
    B -->|Sí| C[Retornar Sesión Existente]
    B -->|No| D[Parsear GPS]
    D --> E{¿Puntos GPS > 0?}
    E -->|No| F{¿Posición previa?}
    F -->|No| G[Rechazar: Sin GPS]
    F -->|Sí| H[Usar Posición Previa]
    E -->|Sí| I[Validar Distancia/Velocidad]
    H --> I
    I --> J{¿Válida?}
    J -->|No| K[Rechazar: Filtro Automático]
    J -->|Sí| L{¿Duplicado por timestamp?}
    L -->|Sí| C
    L -->|No| M[Crear Sesión en BD]
    M --> N[Parsear ESTABILIDAD]
    N --> O[Parsear ROTATIVO]
    O --> P[Insertar Mediciones en Lotes]
    P --> Q[Actualizar VehicleStateTracker]
    Q --> R[Retornar Resultado]
```

### 3.6 Flujo de Post-Procesamiento

```mermaid
flowchart TD
    A[UploadPostProcessor.process] --> B[Para Cada Sesión]
    B --> C[Generar Segmentos Operacionales]
    C --> D[EventDetectorWithGPS.detectarYGuardarEventos]
    D --> E[DataCorrelationService.correlacionarSesion]
    E --> F[Filtrar Muestras Sin GPS]
    F --> G[Para Cada Muestra]
    G --> H{¿SI < 0.50?}
    H -->|No| I[Skip]
    H -->|Sí| J[Categorizar Evento]
    J --> K[Guardar Evento]
    K --> L[Detectar Geocercas]
    L --> M[Detectar Violaciones Velocidad]
    M --> N[Calcular Distancia Sesión]
    N --> O[Invalidar Cache]
    O --> P[Siguiente Sesión]
```

### 3.7 Flujo de Detección de Eventos

```mermaid
flowchart TD
    A[EventDetectorWithGPS.detectarYGuardarEventos] --> B[Correlacionar Datos]
    B --> C{¿Hay estabilidadConGPS?}
    C -->|No| D[Retornar 0 eventos]
    C -->|Sí| E[Calcular Estadísticas SI]
    E --> F[Para Cada Muestra]
    F --> G[Validar y Normalizar SI]
    G --> H{¿SI < 0.50?}
    H -->|No| I[Skip - Normal]
    H -->|Sí| J[Clasificar Severidad]
    J --> K{¿SIF disponible?}
    K -->|Sí| L{¿SI > SIF?}
    L -->|Sí| M[VUELCO_FRONTAL]
    L -->|No| N{¿ax > 0?}
    N -->|Sí| O[VUELCO_LATERAL_DERECHA]
    N -->|No| P[VUELCO_LATERAL_IZQUIERDA]
    K -->|No| Q[Clasificar por SI]
    M --> R{¿SIF < 0.17?}
    R -->|Sí| S[VUELCO_FRONTAL_CRITICO]
    R -->|No| T[Continuar]
    O --> T
    P --> T
    Q --> T
    S --> T
    T --> U{¿SI < 0.17?}
    U -->|Sí| V[VUELCO_CRITICO]
    U -->|No| W{¿SI < 0.10 AND roll/gx?}
    W -->|Sí| X[VUELCO_INMINENTE]
    W -->|No| Y[Continuar]
    V --> Y
    X --> Y
    Y --> Z[Guardar Evento en BD]
    Z --> AA[Siguiente Muestra]
    I --> AA
    AA --> F
```

---

## 4. VERIFICACIONES Y CHECKS

### 4.1 Verificación de Foreign Keys

**Archivo:** `backend/src/services/upload/validators/ForeignKeyValidator.ts`

#### Verificación de Usuario
- **Método:** `validateUser(userId: string)`
- **Ubicación:** Línea 17
- **Check:** `prisma.user.findUnique({ where: { id: userId } })`
- **Acción si falla:** Retornar `false`, log error

#### Verificación de Organización
- **Método:** `validateOrganization(organizationId: string)`
- **Ubicación:** Línea 39
- **Check:** `prisma.organization.findUnique({ where: { id: organizationId } })`
- **Acción si falla:** Retornar `false`, log error

#### Verificación de Vehículo
- **Método:** `validateVehicle(vehicleId: string)`
- **Ubicación:** Línea 61
- **Check:** `prisma.vehicle.findUnique({ where: { id: vehicleId } })`
- **Acción si falla:** Retornar `false`, log error

#### Verificación de Formato de Identificador de Vehículo
- **Método:** `getOrCreateVehicle(identifier: string, organizationId: string)`
- **Ubicación:** Línea 134
- **Check:** `/^DOBACK\d{3}$/i.test(identifier)`
- **Acción si falla:** Throw Error con mensaje descriptivo

### 4.2 Verificación de Duplicados

**Archivo:** `backend/src/services/upload/UnifiedFileProcessorV2.ts`

#### Verificación 1: Por Vehículo, Número y Fecha
- **Ubicación:** Línea 1047
- **Check:** `prisma.session.findFirst({ where: { vehicleId, sessionNumber, startTime: [rango del día] } })`
- **Acción si existe:** Retornar sesión existente (omitida)

#### Verificación 2: Por Timestamp Exacto
- **Ubicación:** Línea 1255
- **Check:** `prisma.session.findFirst({ where: { vehicleId, startTime, endTime, sessionNumber } })`
- **Acción si existe:** Retornar sesión existente (omitida)

### 4.3 Verificación de GPS Válido

**Archivo:** `backend/src/services/upload/UnifiedFileProcessorV2.ts`

#### Verificación: Sin GPS y Sin Posición Previa
- **Ubicación:** Línea 1204
- **Check:** `puntosGPS.length === 0 && !vehicleState.lastKnownPosition`
- **Acción si falla:** Throw Error `'Sesión sin GPS válido - rechazada antes de crear'`

### 4.4 Verificación de Continuidad

**Archivo:** `backend/src/services/upload/UnifiedFileProcessorV2.ts`

#### Verificación: Gap > 4 horas
- **Ubicación:** Línea 1568 (aproximada, basado en CONTINUITY_RESET_SECONDS)
- **Check:** `gapSeconds > CONTINUITY_RESET_SECONDS` (4 horas)
- **Acción si falla:** Reiniciar continuidad (no aplicar)

#### Verificación: Gap > 30 minutos
- **Ubicación:** Línea 1575
- **Check:** `gapSeconds > CONTINUITY_MAX_GAP_SECONDS` (30 minutos)
- **Acción si falla:** No aplicar continuidad (hueco demasiado grande)

---

## 5. UMBRALES Y LÍMITES

### 5.1 Tabla Exhaustiva de Umbrales

| Categoría | Umbral | Valor | Unidad | Ubicación | Propósito |
|-----------|--------|-------|--------|-----------|-----------|
| **Tamaño de Archivos** |
| Tamaño individual | MAX_FILE_SIZE | 200 | MB | upload-unified.ts:16 | Límite por archivo |
| Tamaño total | MAX_TOTAL_SIZE | 500 | MB | upload-unified.ts:65 | Límite total upload |
| Límite archivos | MAX_FILES | 20 | archivos | upload-unified.ts:53 | Máximo archivos por request |
| **Detección de Sesiones** |
| Gap temporal | GAP_THRESHOLD | 300 | segundos | SessionCorrelationRules.ts:105 | Nueva sesión si gap > |
| Mínimo mediciones | MIN_MEASUREMENTS | 1 | mediciones | SessionCorrelationRules.ts:113 | Mínimo por sesión |
| **Correlación Temporal** |
| Umbral correlación | CORRELATION_THRESHOLD | 300 | segundos | SessionCorrelationRules.ts:37 | Offset máximo para correlacionar |
| Warning offset | WARNING_OFFSET | 120 | segundos | SessionValidator.ts:65 | Warning si offset > |
| **Validación de Sesiones** |
| Duración mínima | MIN_DURATION | 1 | segundos | SessionCorrelationRules.ts:69 | Duración mínima válida |
| **Filtro Automático** |
| Distancia mínima | MIN_DISTANCE | 500 | metros | UnifiedFileProcessorV2.ts:2376 | Distancia mínima válida |
| Velocidad mínima | MIN_SPEED | 8 | km/h | UnifiedFileProcessorV2.ts:2377 | Velocidad mínima válida |
| Mínimo puntos GPS | MIN_GPS_POINTS | 2 | puntos | UnifiedFileProcessorV2.ts:2332 | Mínimo puntos GPS |
| Salto GPS máximo | MAX_JUMP | 10 | km | UnifiedFileProcessorV2.ts:2362 | Filtrar saltos anormales |
| **Correlación GPS** |
| Ventana temporal | GPS_WINDOW | 5000 | ms | DataCorrelationService.ts:190 | Ventana ± para encontrar GPS |
| Satélites mínimos | MIN_SATELLITES | 4 | satélites | DataCorrelationService.ts:161 | GPS válido requiere |
| **Coordenadas** |
| Latitud mínima España | MIN_LAT | 35 | grados | DataCorrelationService.ts:147 | Rango válido España |
| Latitud máxima España | MAX_LAT | 45 | grados | DataCorrelationService.ts:147 | Rango válido España |
| Longitud mínima España | MIN_LON | -10 | grados | DataCorrelationService.ts:148 | Rango válido España |
| Longitud máxima España | MAX_LON | 5 | grados | DataCorrelationService.ts:148 | Rango válido España |
| **Detección de Eventos** |
| Umbral SI Normal | SI_NORMAL | 0.50 | adimensional | EventDetectorWithGPS.ts:120 | SI ≥ 0.50 = normal |
| Umbral SI Leve | SI_LEVE | 0.35 | adimensional | EventDetectorWithGPS.ts:119 | 0.35 ≤ SI < 0.50 = leve |
| Umbral SI Moderada | SI_MODERADA | 0.20 | adimensional | EventDetectorWithGPS.ts:118 | 0.20 ≤ SI < 0.35 = moderada |
| Umbral SI Grave | SI_GRAVE | 0.20 | adimensional | EventDetectorWithGPS.ts:117 | SI < 0.20 = grave |
| Umbral SI Crítico | SI_CRITICO | 0.17 | adimensional | EventDetectorWithGPS.ts:404 | SI < 0.17 = crítico |
| Umbral SIF Crítico | SIF_CRITICO | 0.17 | adimensional | EventDetectorWithGPS.ts:376 | SIF < 0.17 = vuelco frontal crítico |
| Umbral Vuelco Inminente SI | SI_INMINENTE | 0.10 | adimensional | EventDetectorWithGPS.ts:410 | SI < 0.10 AND condiciones |
| Umbral Riesgo Vuelco | SI_RIESGO | 0.30 | adimensional | EventDetectorWithGPS.ts:436 | SI < 0.30 = riesgo vuelco |
| Roll Inminente | ROLL_INMINENTE | 10 | grados | EventDetectorWithGPS.ts:410 | |roll| > 10 |
| Gx Inminente | GX_INMINENTE | 30 | grados/s | EventDetectorWithGPS.ts:410 | |gx| > 30 |
| Diferencia az Gravedad | AZ_GRAVITY_DIFF | 3.0 | m/s² | EventDetectorWithGPS.ts:298 | Alerta si diferencia > |
| **Continuidad** |
| Gap máximo continuidad | CONTINUITY_MAX_GAP | 1800 | segundos | UnifiedFileProcessorV2.ts:115 | 30 minutos |
| Reset continuidad | CONTINUITY_RESET | 14400 | segundos | UnifiedFileProcessorV2.ts:116 | 4 horas |
| **Batch Processing** |
| Batch size máximo | MAX_BATCH_SIZE | 5000 | registros | UnifiedFileProcessorV2.ts:1707 | Máximo por batch |
| Batch size mínimo | MIN_BATCH_SIZE | 100 | registros | UnifiedFileProcessorV2.ts:1708 | Mínimo por batch |
| **GPS Validation** |
| Salto GPS sospechoso | GPS_JUMP_THRESHOLD | 1000 | metros | SessionCorrelationRules.ts:231 | Salto > 1km = sospechoso |
| GPS válido mínimo | GPS_VALID_MIN | 50 | % | SessionValidator.ts:81 | Warning si < 50% |
| Saltos GPS máximo | GPS_JUMPS_MAX | 10 | saltos | SessionValidator.ts:76 | Warning si > 10 |

---

## 6. DECISIONES DE DISEÑO

### 6.1 Parsing Múltiple de Archivos

**Decisión:** Los archivos se parsean múltiples veces en diferentes etapas del proceso.

**Razón Identificada:**
- **Detección de sesiones:** Se parsea una vez para detectar cuántas sesiones hay (SessionDetectorV2)
- **Guardado de sesión:** Se vuelve a parsear para cada sesión para extraer las mediciones específicas de esa sesión
- **Validación:** Se parsea GPS una vez más solo para validar distancia/velocidad

**Ubicaciones:**
1. `SessionDetectorV2.ts:29, 52, 75` - Parsing para detección
2. `UnifiedFileProcessorV2.ts:1156, 1401, 1417` - Parsing para guardado
3. `UnifiedFileProcessorV2.ts:2326` - Parsing para validación

**Impacto:** Para un archivo con N sesiones, se parsea 1 + 2N veces (1 detección + N guardado ESTABILIDAD + N guardado ROTATIVO + N validación GPS)

### 6.2 Filtro Automático Después de Validación

**Decisión:** El filtro automático de distancia/velocidad se aplica DESPUÉS de que SessionValidator marca la sesión como válida.

**Razón Identificada:**
- SessionValidator valida la estructura básica (tiene ESTABILIDAD, ROTATIVO, duración válida)
- El filtro automático valida criterios de calidad operativa (movimiento real, distancia significativa)
- Se aplica en `guardarSesion` antes de crear la sesión en BD

**Ubicación:** `UnifiedFileProcessorV2.ts:1212` (después de validación, antes de crear sesión)

**Impacto:** Sesiones estructuralmente válidas pero sin movimiento suficiente son rechazadas en esta etapa

### 6.3 GPS Opcional en Correlación pero Requerido en Filtro

**Decisión:** GPS es opcional en la correlación temporal (permite sesiones sin GPS) pero es requerido en el filtro automático.

**Razón Identificada:**
- `SessionCorrelationRules.ts:63` - `allowMissingGPS: true` (GPS opcional)
- `SessionValidator.ts:40` - GPS no disponible es solo warning, no error
- `UnifiedFileProcessorV2.ts:2317` - Filtro automático rechaza si no hay GPS
- `UnifiedFileProcessorV2.ts:1204` - Rechaza si no hay GPS y no hay posición previa

**Impacto:** Sesiones pueden pasar correlación y validación sin GPS, pero son rechazadas en el filtro automático

### 6.4 Ventana de Correlación GPS ±5s vs Offset Permitido 300s

**Decisión:** La ventana de correlación GPS es ±5s pero el offset temporal permitido en correlación es 300s.

**Razón Identificada:**
- `TemporalCorrelator.ts:73` - Permite offset hasta 300s para correlacionar sesiones
- `DataCorrelationService.ts:190` - Ventana de correlación GPS es ±5000ms (5s)
- `SessionValidator.ts:65` - Warning si offset > 120s

**Impacto:** Sesiones con offset > 5s pueden pasar correlación pero muchas muestras no encuentran GPS en la correlación de datos

### 6.5 EARLIEST para startTime y LATEST para endTime

**Decisión:** Se usa el timestamp más temprano para startTime y el más tardío para endTime.

**Razón Identificada:**
- `SessionCorrelationRules.ts:146` - `START_TIME_STRATEGY = 'EARLIEST'`
- `SessionCorrelationRules.ts:151` - `END_TIME_STRATEGY = 'LATEST'`
- `TemporalCorrelator.ts:325-338` - Implementación de la estrategia

**Justificación:** Asegura que la sesión cubra todo el rango temporal de todos los archivos correlacionados

### 6.6 Batch Size Dinámico

**Decisión:** El tamaño de batch se calcula dinámicamente basado en el número total de registros.

**Razón Identificada:**
- `UnifiedFileProcessorV2.ts:1690` - Método `getOptimalBatchSize`
- Cálculo: `Math.min(5000, Math.max(100, Math.ceil(totalRecords / 10)))`
- Considera memoria disponible y número de registros

**Impacto:** Optimiza el rendimiento adaptándose al tamaño de los datos

### 6.7 Validación de Duplicados en Dos Puntos

**Decisión:** Se verifica duplicados en dos puntos diferentes del flujo.

**Razón Identificada:**
1. `UnifiedFileProcessorV2.ts:1047` - Verificación temprana por vehículo, número y fecha
2. `UnifiedFileProcessorV2.ts:1255` - Verificación final por timestamp exacto antes de crear

**Justificación:** Maneja race conditions y asegura idempotencia

---

## 7. PUNTOS DE PARSING

### 7.1 Resumen de Puntos de Parsing

| Etapa | Archivo | Método | Cuándo | Cuántas Veces |
|-------|---------|--------|--------|---------------|
| **Detección de Sesiones** |
| ESTABILIDAD | SessionDetectorV2.ts | `detectEstabilidadSessions` | Al detectar sesiones | 1 vez por archivo |
| GPS | SessionDetectorV2.ts | `detectGPSSessions` | Al detectar sesiones | 1 vez por archivo |
| ROTATIVO | SessionDetectorV2.ts | `detectRotativoSessions` | Al detectar sesiones | 1 vez por archivo |
| **Guardado de Sesión** |
| GPS | UnifiedFileProcessorV2.ts:1156 | `parseGPSRobust` | Por cada sesión válida | N veces (una por sesión) |
| ESTABILIDAD | UnifiedFileProcessorV2.ts:1401 | `parseEstabilidadRobust` | Por cada sesión válida | N veces (una por sesión) |
| ROTATIVO | UnifiedFileProcessorV2.ts:1417 | `parseRotativoRobust` | Por cada sesión válida | N veces (una por sesión) |
| **Validación** |
| GPS | UnifiedFileProcessorV2.ts:2326 | `parseGPSRobust` | Validar distancia/velocidad | N veces (una por sesión) |

### 7.2 Cálculo de Parsing Total

Para un archivo con **N sesiones detectadas**:

- **Detección:** 3 parses (ESTABILIDAD, GPS, ROTATIVO) - 1 vez total
- **Guardado:** 3N parses (una vez por sesión para cada tipo)
- **Validación:** N parses GPS (una vez por sesión)

**Total:** `3 + 4N` parses por archivo con N sesiones

**Ejemplo:** Archivo con 4 sesiones = 3 + 16 = **19 parses**

### 7.3 Post-Procesamiento

**No hay parsing en post-procesamiento:**
- `UploadPostProcessor.ts` lee datos directamente de BD
- `DataCorrelationService.ts` lee de BD (líneas 70-83)
- `EventDetectorWithGPS.ts` recibe datos ya correlacionados de BD

---

## CONCLUSIÓN

Este documento documenta exhaustivamente todas las reglas, filtros, verificaciones, umbrales y decisiones de diseño del sistema de subida mediante análisis directo del código fuente. Proporciona una referencia completa para entender el comportamiento del sistema sin necesidad de leer el código fuente.

**Última actualización:** 2026-01-19  
**Método:** Análisis directo del código fuente  
**Archivos analizados:** 10 archivos principales del sistema de subida
