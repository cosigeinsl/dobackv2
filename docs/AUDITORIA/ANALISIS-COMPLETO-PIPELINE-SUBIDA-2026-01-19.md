# 🔍 ANÁLISIS COMPLETO DEL PIPELINE DE SUBIDA
## Verificación de Reglas, Filtros y Flujos

**Fecha:** 2026-01-19  
**Objetivo:** Analizar exhaustivamente el pipeline de subida para verificar si el análisis de ChatGPT es correcto

---

## 📋 ÍNDICE

1. [Flujo Completo del Pipeline](#flujo-completo-del-pipeline)
2. [Filtros y Validaciones](#filtros-y-validaciones)
3. [Parsing Múltiple de Archivos](#parsing-múltiple-de-archivos)
4. [Detección de Eventos](#detección-de-eventos)
5. [Análisis de Reglas en Conflicto](#análisis-de-reglas-en-conflicto)
6. [Conclusiones](#conclusiones)

---

## 1. FLUJO COMPLETO DEL PIPELINE

### 1.1 Entrada: Upload de Archivos

**Archivo:** `backend/src/routes/upload-unified.ts`

**Flujo:**
```
POST /api/upload/unified
  ↓
1. Validar autenticación (requireAuth, extractOrganizationId)
2. Validar archivos (extensión .txt, formato nombre)
3. Validar tamaño total (máx 500MB)
4. Llamar a unifiedFileProcessorV2.procesarArchivos()
```

**Límites:**
- Tamaño por archivo: 200 MB
- Tamaño total: 500 MB
- Máximo archivos: 20

---

### 1.2 Procesamiento Principal: UnifiedFileProcessorV2

**Archivo:** `backend/src/services/upload/UnifiedFileProcessorV2.ts`

**Flujo Detallado:**

#### PASO 1: Validación de Foreign Keys
```typescript
ForeignKeyValidator.validateAll(userId, organizationId)
```
- ✅ Valida usuario existe
- ✅ Valida organización existe
- ❌ Si falla → **TODO el proceso se detiene**

#### PASO 2: Agrupación por Vehículo y Fecha
```typescript
agruparArchivosPorVehiculoYFecha(archivos)
```
- Agrupa archivos con mismo vehículo (DOBACK###) y fecha (YYYYMMDD)
- Filtra archivos con formato inválido

#### PASO 3: Procesamiento por Grupo

Para cada grupo (vehículo + fecha):

##### 3.1 Detección de Sesiones Individuales
```typescript
SessionDetectorV2.detectEstabilidadSessions(buffer, baseDate)
SessionDetectorV2.detectGPSSessions(buffer, baseDate)
SessionDetectorV2.detectRotativoSessions(buffer, baseDate)
```

**⚠️ PARSING #1:** Aquí se parsean los archivos por primera vez para detectar sesiones.

**Reglas de Detección:**
- Gap temporal > 300s (5 min) → Nueva sesión
- Mínimo 1 medición por sesión
- Timestamps inválidos se saltan

**Resultado:** Lista de `DetectedSession[]` por tipo de archivo

##### 3.2 Correlación Temporal
```typescript
TemporalCorrelator.correlateSessions(estSessions, gpsSessions, rotSessions)
```

**Reglas de Correlación:**
- Tolerancia: 300s (5 minutos) entre inicios
- ESTABILIDAD es base de referencia
- GPS y ROTATIVO se fusionan si caen dentro del rango ESTABILIDAD ±300s
- Si GPS/ROTATIVO no se correlacionan → sesión marcada con `sin_gps` pero **se procesa**

**⚠️ PROBLEMA IDENTIFICADO:**
- Si ESTABILIDAD y GPS tienen offset > 300s pero < 120s (warning), la sesión se correlaciona
- Pero luego `SessionValidator` marca warning si diferencia > 120s
- Esto crea sesiones "válidas con warnings" que pueden tener datos desalineados

**Resultado:** `CorrelatedSession[]` con:
- `isValid: boolean`
- `correlationStats.estabilidadGpsDiff` (puede ser > 120s)
- `correlationStats.estabilidadRotativoDiff` (puede ser > 120s)

##### 3.3 Validación de Sesiones
```typescript
SessionValidator.validateBatch(correlatedSessions)
```

**Archivo:** `backend/src/services/upload/validators/SessionValidator.ts`

**Reglas de Validación:**

**Errores (sesión inválida):**
- ❌ Falta archivo ESTABILIDAD (requerido)
- ❌ Falta archivo ROTATIVO (requerido)
- ❌ Duración < 1 segundo
- ❌ Timestamp de inicio >= timestamp de fin

**Warnings (sesión válida pero con problemas):**
- ⚠️ GPS no disponible
- ⚠️ Diferencia ESTABILIDAD-GPS > 120s
- ⚠️ Diferencia ESTABILIDAD-ROTATIVO > 120s
- ⚠️ GPS con > 10 saltos
- ⚠️ GPS válido < 50%

**⚠️ PROBLEMA IDENTIFICADO:**
- `SessionValidator` marca sesiones como **válidas** aunque tengan warnings de offset > 120s
- Estas sesiones pasan al siguiente paso aunque los datos estén desalineados

**Resultado:** 
- `validSessions: CorrelatedSession[]` (solo las que pasan validación)
- `invalidSessions: CorrelatedSession[]` (las que tienen errores)

##### 3.4 Guardado de Sesiones

Para cada sesión válida:

```typescript
guardarSesion(session, vehicleId, userId, organizationId, grupo, baseDate)
```

**⚠️ PARSING #2:** Aquí se vuelven a parsear los archivos para extraer las mediciones.

**Flujo de guardado:**

1. **Verificar duplicados:**
   ```typescript
   prisma.session.findFirst({
     where: { vehicleId, sessionNumber, startTime, endTime }
   })
   ```
   - Si existe → retornar sesión existente (omitida)

2. **Parsear GPS:**
   ```typescript
   parseGPSRobust(grupo.archivos.gps, baseDate)
   ```
   - ⚠️ **PARSING #2 de GPS**
   - Filtra puntos dentro del rango de la sesión
   - Interpola GPS si hay gaps

3. **Validar GPS:**
   ```typescript
   if (puntosGPS.length === 0 && !vehicleState.lastKnownPosition) {
     throw new Error('Sesión sin GPS válido - rechazada antes de crear')
   }
   ```
   - ❌ Si no hay GPS y no hay posición previa → **RECHAZADA**

4. **Validar Distancia/Velocidad (FILTRO AUTOMÁTICO):**
   ```typescript
   validarDistanciaVelocidad(session, grupo, baseDate)
   ```
   
   **⚠️ PARSING #3:** Se vuelve a parsear GPS solo para validar.
   
   **Reglas del Filtro Automático:**
   - ❌ Sin GPS → INVALIDA
   - ❌ < 2 puntos GPS → INVALIDA
   - ❌ Distancia < 500m → INVALIDA
   - ❌ Velocidad máxima < 8 km/h → INVALIDA
   
   **⚠️ PROBLEMA CRÍTICO:**
   - Este filtro se aplica **DESPUÉS** de que `SessionValidator` ya marcó la sesión como válida
   - Sesiones con warnings de offset temporal pueden ser rechazadas aquí
   - Esto crea el patrón: "sesión válida → filtro automático → rechazada"

5. **Crear Sesión en BD:**
   ```typescript
   prisma.session.create({ ... })
   ```

6. **Parsear y Guardar Mediciones:**
   ```typescript
   // Parsear ESTABILIDAD
   parseEstabilidadRobust(grupo.archivos.estabilidad, baseDate)
   // ⚠️ PARSING #2 de ESTABILIDAD
   
   // Parsear ROTATIVO
   parseRotativoRobust(grupo.archivos.rotativo, baseDate)
   // ⚠️ PARSING #2 de ROTATIVO
   ```

7. **Guardar en BD:**
   - `GpsMeasurement` (lotes de 5000)
   - `StabilityMeasurement` (lotes de 5000)
   - `RotativoMeasurement` (lotes de 5000)

---

### 1.3 Post-Procesamiento

**Archivo:** `backend/src/services/upload/UploadPostProcessor.ts`

**Flujo:**

Para cada sesión creada:

1. **Generar Segmentos Operacionales:**
   ```typescript
   generateOperationalSegments(sessionId)
   ```
   - Lee mediciones de BD
   - Calcula claves operacionales (0-5)
   - Guarda en `operational_state_segments`

2. **Generar Eventos de Estabilidad:**
   ```typescript
   EventDetectorWithGPS.detectarYGuardarEventos(sessionId)
   ```
   
   **⚠️ PROBLEMA CRÍTICO:** Aquí es donde se detectan los eventos, pero:
   - Los datos ya fueron filtrados múltiples veces
   - Las sesiones con offset temporal pueden tener datos desalineados
   - El detector requiere GPS válido para correlacionar

3. **Detectar Eventos de Geocerca:**
   ```typescript
   geofenceDetectorService.detectGeofenceEvents(sessionId)
   ```

4. **Detectar Violaciones de Velocidad:**
   ```typescript
   speedAnalyzer.detectarExcesosSesion(sessionId)
   ```

---

## 2. FILTROS Y VALIDACIONES

### 2.1 Filtros en Cascada

#### FILTRO 1: SessionDetectorV2
**Ubicación:** `backend/src/services/upload/SessionDetectorV2.ts`

**Filtra:**
- Mediciones con timestamps inválidos
- Sesiones con gap < 300s (se fusionan)
- Sesiones con duración 0

**Resultado:** Sesiones detectadas (pueden ser muchas)

#### FILTRO 2: TemporalCorrelator
**Ubicación:** `backend/src/services/upload/TemporalCorrelator.ts`

**Filtra:**
- Sesiones GPS/ROTATIVO que no caen dentro de rango ESTABILIDAD ±300s
- Sesiones sin ESTABILIDAD ni ROTATIVO

**Resultado:** Sesiones correlacionadas (menos que detectadas)

#### FILTRO 3: SessionValidator
**Ubicación:** `backend/src/services/upload/validators/SessionValidator.ts`

**Filtra (Errores):**
- ❌ Sin ESTABILIDAD
- ❌ Sin ROTATIVO
- ❌ Duración < 1s
- ❌ Timestamps inválidos

**Marca Warnings (pero válida):**
- ⚠️ Sin GPS
- ⚠️ Offset ESTABILIDAD-GPS > 120s
- ⚠️ Offset ESTABILIDAD-ROTATIVO > 120s

**Resultado:** Sesiones válidas (menos que correlacionadas)

#### FILTRO 4: Validación GPS en guardarSesion
**Ubicación:** `UnifiedFileProcessorV2.ts:1204`

**Filtra:**
- ❌ Sin GPS y sin posición previa → RECHAZADA

**Resultado:** Sesiones con GPS (menos que válidas)

#### FILTRO 5: Filtro Automático de Distancia/Velocidad
**Ubicación:** `UnifiedFileProcessorV2.ts:2306`

**Filtra:**
- ❌ Sin GPS
- ❌ < 2 puntos GPS
- ❌ Distancia < 500m
- ❌ Velocidad máxima < 8 km/h

**⚠️ PROBLEMA CRÍTICO:**
- Este filtro se aplica **DESPUÉS** de que la sesión ya fue marcada como válida
- Sesiones con muchos datos de ESTABILIDAD pero poca distancia GPS son rechazadas
- Esto elimina sesiones que podrían tener eventos de estabilidad válidos

**Resultado:** Sesiones que pasan filtro automático (muchas menos que válidas)

#### FILTRO 6: DataCorrelationService
**Ubicación:** `backend/src/services/DataCorrelationService.ts:144`

**Filtra:**
- Muestras de estabilidad sin GPS válido (lat=0, lon=0, fuera de rango España)
- Ventana de correlación: ±5000ms (5 segundos)

**⚠️ PROBLEMA CRÍTICO:**
- Si hay offset temporal > 5s entre ESTABILIDAD y GPS, las muestras se descartan
- Con offset de 120s, muchas muestras quedan sin GPS
- Esto reduce drásticamente las muestras disponibles para detección de eventos

**Resultado:** `estabilidadConGPS[]` (muchas menos muestras que las originales)

---

### 2.2 Reglas de Offset Temporal

**Problema Identificado:**

1. **TemporalCorrelator** permite offset hasta 300s (5 min)
2. **SessionValidator** marca warning si offset > 120s (2 min)
3. **DataCorrelationService** requiere GPS dentro de ±5s para correlacionar

**Consecuencia:**
- Sesión con offset de 150s:
  - ✅ Pasa TemporalCorrelator (≤ 300s)
  - ⚠️ Warning en SessionValidator (> 120s)
  - ✅ Sesión marcada como válida
  - ❌ Pero en DataCorrelationService, muchas muestras no encuentran GPS (gap > 5s)
  - ❌ Resultado: 0 eventos detectados

---

## 3. PARSING MÚLTIPLE DE ARCHIVOS

### 3.1 Puntos de Parsing Identificados

#### PARSING #1: Detección de Sesiones
**Ubicación:** `UnifiedFileProcessorV2.ts:549-562`

```typescript
const estSessions = SessionDetectorV2.detectEstabilidadSessions(
    grupo.archivos.estabilidad, baseDate, fileName
);
const gpsSessions = SessionDetectorV2.detectGPSSessions(
    grupo.archivos.gps, baseDate, fileName
);
const rotSessions = SessionDetectorV2.detectRotativoSessions(
    grupo.archivos.rotativo, baseDate, fileName
);
```

**Propósito:** Detectar cuántas sesiones hay en cada archivo

#### PARSING #2: Guardado de Sesión
**Ubicación:** `UnifiedFileProcessorV2.ts:1156-1200`

```typescript
// Para cada sesión válida:
const result = parseGPSRobust(grupo.archivos.gps, baseDate);
// ... filtrar puntos de la sesión
// ... interpolar GPS

// Luego en guardarSesion (líneas 1347-1515):
parseEstabilidadRobust(grupo.archivos.estabilidad, baseDate);
parseRotativoRobust(grupo.archivos.rotativo, baseDate);
```

**Propósito:** Extraer mediciones para guardar en BD

**⚠️ PROBLEMA:** Si hay 4 sesiones en un archivo, se parsea 4 veces

#### PARSING #3: Validación de Distancia/Velocidad
**Ubicación:** `UnifiedFileProcessorV2.ts:2326`

```typescript
const result = parseGPSRobust(grupo.archivos.gps, baseDate);
const puntosSesion = result.puntos.filter(p =>
    p.timestamp >= session.startTime && p.timestamp <= session.endTime
);
```

**Propósito:** Validar que la sesión cumple filtro automático

**⚠️ PROBLEMA:** Se parsea GPS una vez más solo para validar

#### PARSING #4: Post-Procesamiento (Eventos)
**Ubicación:** `DataCorrelationService.ts:70-83`

```typescript
const [gps, estabilidad, rotativo] = await Promise.all([
    prisma.gpsMeasurement.findMany({ where: { sessionId } }),
    prisma.stabilityMeasurement.findMany({ where: { sessionId } }),
    prisma.rotativoMeasurement.findMany({ where: { sessionId } })
]);
```

**Propósito:** Leer datos de BD para correlacionar y detectar eventos

**⚠️ NOTA:** Este no es parsing de archivos, es lectura de BD (más eficiente)

---

### 3.2 Resumen de Parsing Múltiple

**Para un archivo con N sesiones:**

1. **Detección:** 1 vez (compartido para todas las sesiones)
2. **Guardado:** N veces (una por cada sesión)
3. **Validación:** N veces (una por cada sesión, solo GPS)
4. **Post-procesamiento:** 0 veces (lee de BD)

**Total:** 1 + 2N parses por archivo

**Ejemplo:** Archivo con 4 sesiones = 1 + 8 = **9 parses**

---

## 4. DETECCIÓN DE EVENTOS

### 4.1 Flujo de Detección

**Archivo:** `backend/src/services/EventDetectorWithGPS.ts`

**Flujo:**

1. **Correlación de Datos:**
   ```typescript
   DataCorrelationService.correlacionarSesion(sessionId)
   ```
   - Lee GPS, ESTABILIDAD, ROTATIVO de BD
   - Correlaciona ESTABILIDAD con GPS (ventana ±5s)
   - **Filtra muestras sin GPS válido**

2. **Análisis de Cada Muestra:**
   ```typescript
   for (const muestra of estabilidadConGPS) {
       // Validar SI
       const siValidation = validateAndNormalizeSI(muestra.si);
       const severidad = classifySeverityFromSI(siValidation.si_clamped);
       
       // Si SI >= 0.50 → continue (no generar evento)
       if (!severidad) continue;
       
       // Categorizar evento
       // Guardar evento
   }
   ```

3. **Guardado de Eventos:**
   ```typescript
   await prisma.$executeRaw`
       INSERT INTO stability_events (...)
       ON CONFLICT (session_id, timestamp, type) DO UPDATE ...
   `;
   ```

---

### 4.2 Requisitos para Detectar Eventos

**Requisitos del Detector:**

1. ✅ Muestra de ESTABILIDAD con SI < 0.50
2. ✅ GPS válido dentro de ±5s de la muestra
3. ✅ Muestra no descartada por filtros previos

**Problemas Identificados:**

#### PROBLEMA 1: Filtro de GPS en DataCorrelationService
```typescript
// DataCorrelationService.ts:144
.filter(muestra => {
    const tieneGPSValido = muestra.lat !== 0 && muestra.lon !== 0 &&
        muestra.lat >= 35 && muestra.lat <= 45 &&
        muestra.lon >= -10 && muestra.lon <= 5;
    return tieneGPSValido;
});
```

**Consecuencia:**
- Si hay offset temporal > 5s, muchas muestras no encuentran GPS
- Muestras con SI < 0.50 pero sin GPS → **descartadas**
- Resultado: 0 eventos aunque haya muchas muestras con SI bajo

#### PROBLEMA 2: Dependencia de GPS Perfecto
- El detector **requiere** GPS para cada muestra
- Si la sesión tiene offset temporal, muchas muestras quedan sin GPS
- No hay fallback para detectar eventos sin GPS

#### PROBLEMA 3: Umbral Conservador
- SI < 0.50 es el umbral
- Pero el detector también requiere:
  - GPS válido
  - Correlación temporal precisa
  - Datos no filtrados previamente

---

## 5. ANÁLISIS DE REGLAS EN CONFLICTO

### 5.1 Conflicto 1: Offset Temporal

**Regla 1 (TemporalCorrelator):**
- Permite offset hasta 300s (5 min)

**Regla 2 (SessionValidator):**
- Marca warning si offset > 120s (2 min)
- Pero **no rechaza** la sesión

**Regla 3 (DataCorrelationService):**
- Requiere GPS dentro de ±5s para correlacionar

**Consecuencia:**
- Sesión con offset 150s:
  - ✅ Pasa correlación (≤ 300s)
  - ⚠️ Warning pero válida (> 120s)
  - ❌ Pero muestras no encuentran GPS (gap > 5s)
  - ❌ Resultado: 0 eventos

**¿Es correcto el análisis de ChatGPT?** ✅ **SÍ**

---

### 5.2 Conflicto 2: Filtro Automático vs Detección de Eventos

**Regla 1 (SessionValidator):**
- Sesión con ESTABILIDAD y ROTATIVO → **válida**

**Regla 2 (Filtro Automático):**
- Sesión sin GPS o distancia < 500m → **rechazada**

**Regla 3 (EventDetectorWithGPS):**
- Requiere GPS para cada muestra

**Consecuencia:**
- Sesión con muchas muestras de ESTABILIDAD pero sin GPS:
  - ✅ Pasa SessionValidator (tiene ESTABILIDAD)
  - ❌ Rechazada por filtro automático (sin GPS)
  - ❌ Nunca llega al detector de eventos

**¿Es correcto el análisis de ChatGPT?** ✅ **SÍ**

---

### 5.3 Conflicto 3: Parsing Múltiple

**Regla Actual:**
- Parsear archivo para detectar sesiones
- Parsear archivo N veces para guardar N sesiones
- Parsear GPS N veces para validar N sesiones

**Consecuencia:**
- Archivo de 16MB con 4 sesiones:
  - 1 parse completo (detección)
  - 4 parses completos (guardado)
  - 4 parses GPS (validación)
  - **Total: 9 parses del mismo archivo**

**¿Es correcto el análisis de ChatGPT?** ✅ **SÍ**

---

## 6. CONCLUSIONES

### 6.1 Verificación del Análisis de ChatGPT

#### ✅ CORRECTO: El detector NO está roto
- El detector funciona correctamente cuando recibe datos bien alineados
- El problema es que los datos llegan filtrados/desalineados

#### ✅ CORRECTO: Pipeline demasiado estricto
- Múltiples filtros en cascada eliminan sesiones válidas
- Filtro automático elimina sesiones con datos de ESTABILIDAD pero sin GPS suficiente

#### ✅ CORRECTO: Offset temporal rompe ventanas
- TemporalCorrelator permite hasta 300s
- SessionValidator marca warning > 120s pero no rechaza
- DataCorrelationService requiere ±5s → muchas muestras sin GPS

#### ✅ CORRECTO: Parsing múltiple
- Archivos se parsean múltiples veces (1 + 2N para N sesiones)
- No hay caché de parsing por grupo

#### ✅ CORRECTO: Detector conservador
- Requiere GPS válido para cada muestra
- No hay fallback para eventos sin GPS
- Con offset temporal, muchas muestras quedan sin GPS

---

### 6.2 Problemas Confirmados

1. **Filtro automático elimina contexto:**
   - Sesiones con ESTABILIDAD válida pero GPS insuficiente son rechazadas
   - El detector nunca ve estas sesiones

2. **Offset temporal rompe correlación:**
   - Offset > 5s → muestras sin GPS
   - Offset > 120s → warning pero sesión válida
   - Resultado: sesión válida pero 0 eventos

3. **Parsing ineficiente:**
   - Mismo archivo parseado múltiples veces
   - No hay reutilización de datos parseados

4. **Dependencia de GPS perfecto:**
   - Detector requiere GPS para cada muestra
   - No hay detección de eventos sin GPS

---

### 6.3 Recomendaciones del Análisis de ChatGPT

#### P0.1: Separar validez de sesión de detección de eventos
**Estado Actual:** ❌ No implementado
- Sesiones con warnings son rechazadas por filtro automático
- Detector nunca ve sesiones con gaps/offset

**Recomendación:** ✅ Correcta
- Aceptar sesiones con warnings
- Marcar eventos con `quality: LOW | MEDIUM | HIGH`

#### P0.2: Detector no debe depender de GPS perfecto
**Estado Actual:** ❌ No implementado
- `DataCorrelationService` filtra muestras sin GPS
- Detector requiere GPS para cada muestra

**Recomendación:** ✅ Correcta
- Detectar eventos en ESTABILIDAD primero
- GPS solo para enriquecer

#### P0.3: Rebajar umbral canónico inicial
**Estado Actual:** ⚠️ Parcialmente implementado
- Umbral SI < 0.50 está bien
- Pero requiere GPS válido (muy restrictivo)

**Recomendación:** ✅ Correcta
- Aceptar eventos cortos/con huecos
- Agrupar después

#### P0.4: Cachear parsing por grupo
**Estado Actual:** ❌ No implementado
- Cada sesión parsea archivos independientemente

**Recomendación:** ✅ Correcta
- Parsear una vez por grupo
- Reutilizar datos parseados

---

## 7. RESUMEN EJECUTIVO

### 7.1 ¿Tiene razón ChatGPT?

**✅ SÍ, el análisis es correcto en todos los puntos:**

1. ✅ El detector NO está roto
2. ✅ El pipeline es demasiado estricto
3. ✅ Los filtros en cascada eliminan sesiones válidas
4. ✅ El offset temporal rompe las ventanas del detector
5. ✅ Se parsean archivos múltiples veces sin reutilización
6. ✅ El detector depende demasiado de GPS perfecto

### 7.2 Problemas Confirmados

1. **Filtro automático elimina sesiones con datos válidos de ESTABILIDAD**
2. **Offset temporal > 5s elimina muestras del detector**
3. **Parsing múltiple sin caché (ineficiencia)**
4. **Dependencia de GPS perfecto bloquea detección de eventos**

### 7.3 Próximos Pasos

1. Documentar todas las reglas y filtros (✅ Este documento)
2. Analizar impacto de cada filtro
3. Proponer cambios específicos
4. Implementar mejoras priorizadas

---

**Fin del Análisis**
