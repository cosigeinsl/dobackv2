# Resumen Ejecutivo: Auditoría DobackSoft para PLASMA

**Fecha:** 2026-01-25  
**Objetivo:** Resumen ejecutivo de la auditoría técnica realizada para extraer conceptos universales de PLASMA

---

## Resumen General

Se ha completado una auditoría exhaustiva del repositorio DobackSoft, documentando:

1. ✅ **Flujo real de datos** desde archivos hasta visualización
2. ✅ **Puntos de decisión** con código específico y umbrales
3. ✅ **Pérdida de evidencia** donde se calcula pero no se persiste
4. ✅ **Mapeo conceptual** DobackSoft → PLASMA

**Documentos generados:**
- `AUDITORIA_TECNICA_DOBACKSOFT.md` - Auditoría técnica completa
- `MAPA_CONCEPTUAL_PLASMA.md` - Mapeo conceptual y recomendaciones

---

## Hallazgos Principales

### 1. Flujos Documentados

#### ✅ Ingesta (Archivo → Base de Datos)
- **Archivos procesados:** GPS, Estabilidad, Rotativo, CAN
- **Proceso:** Parser → Detección de sesiones → Correlación temporal → Validación → Persistencia
- **Puntos críticos:** Normalización SI (implícita), correlación ±5 min, validación GPS >30%

#### ✅ Transformación (Mediciones → Eventos)
- **Proceso:** Validación SI → Detección de episodios → Clasificación severidad → Correlación GPS
- **Puntos críticos:** Umbral SI < 0.50 (hardcodeado), ventana GPS 30s, dedupeKey para idempotencia

#### ✅ Agregación (Mediciones → KPIs)
- **Proceso:** Timeline desde segmentos → Cálculo distancia (Haversine) → Agregación tiempos → Validación consistencia
- **Puntos críticos:** Filtro velocidad >200 km/h, interpolación GPS gap >30s, validación diferencia >1s

#### ✅ Presentación (Backend → Frontend)
- **Proceso:** API → Formateo → Visualización
- **Puntos críticos:** Formateo puede ocultar precisión, cache puede mostrar datos desactualizados

### 2. Puntos de Decisión Identificados

#### Decisiones Explícitas (15+)
- Umbrales de validación (GPS >30%, duración mínima 30s, velocidad máxima 200 km/h)
- Umbrales de eventos (SI < 0.50, SI < 0.20 para GRAVE, etc.)
- Decisiones de correlación (ventana GPS 30s, offset máximo 120s con confianza ≥60%)

#### Decisiones Implícitas (6+)
- Asunciones de dominio (vehículos de emergencia, rotativo = sirena, claves 0-5)
- Asunciones técnicas (frecuencia 10 Hz, unidades m/s², coordenadas WGS84)

### 3. Pérdida de Evidencia Identificada

#### Confianza Calculada pero No Persistida (3+)
1. **offsetConfidence:** Se calcula en `DataCorrelationService.ts:262` pero no se guarda
2. **Calidad GPS:** `DataQualityMetrics` existe pero no se usa en decisiones
3. **Offset temporal:** Se aplica pero no se guarda como evidencia

#### Asunciones sin Validación Explícita (3+)
1. **Frecuencia de muestreo:** Asumida 10 Hz, no validada
2. **Origen de datos:** No se guarda qué archivo generó qué medición
3. **Transformaciones:** No se guarda qué transformaciones se aplicaron

---

## Mapeo DobackSoft → PLASMA

### Estado por Concepto PLASMA

| Concepto | Estado | Completitud |
|----------|--------|-------------|
| **Trace** | ✅ Parcial | 60% - Existe Session y segmentos, falta trazabilidad completa |
| **Fact** | ✅ Parcial | 70% - Existen mediciones, falta confianza y fuente explícita |
| **Event** | ✅ Parcial | 65% - Existen eventos, falta evidencia explícita |
| **Evidence** | ⚠️ Muy Parcial | 20% - Se calcula pero no se persiste como entidad |
| **Timeline** | ✅ Parcial | 50% - Existen segmentos, falta unificación con múltiples fuentes |
| **Lens** | ⚠️ Implícito | 30% - Umbrales hardcodeados, no como entidad explícita |

### Qué Existe

✅ **Trace:** `Session` con `startTime`/`endTime`, `operational_state_segments` con timeline  
✅ **Fact:** `GpsMeasurement`, `StabilityMeasurement`, `RotativoMeasurement` con datos  
✅ **Event:** `stability_events` con tipo, severidad, timestamp, `dedupeKey`  
✅ **Timeline:** Segmentos ordenados por timestamp

### Qué Falta

❌ **Evidence explícita:** Tabla `Evidence` con relaciones a `Fact` y `Event`  
❌ **Auditoría de verdad:** Sistema de auditoría de decisiones  
❌ **Lentes configurables:** Sistema explícito de lentes con versionado  
❌ **Trazabilidad completa:** Relación explícita `Measurement → ArchivoSubido`, transformaciones guardadas

### Qué Está Implícito

⚠️ **Lens:** Umbrales y reglas en código pero no como entidad explícita  
⚠️ **Evidence:** Se calcula confianza pero no se persiste como entidad  
⚠️ **Trazabilidad:** Relaciones existen pero no están completamente documentadas

---

## Recomendaciones de Extracción para PLASMA

### 1. Extraer Núcleo de Trace
- ✅ Concepto de sesión con `startTime`/`endTime`
- ✅ Concepto de segmentos temporales
- ✅ Ordenamiento por timestamp
- ➕ Agregar: Trazabilidad de origen explícita, versionado de transformaciones, historial de cambios

### 2. Extraer Núcleo de Fact
- ✅ Concepto de medición con `timestamp` y datos
- ✅ Validaciones de datos (coordenadas, velocidad, etc.)
- ✅ Parsers como transformadores de texto → objetos
- ➕ Agregar: Campo `confidence` explícito, campo `source` explícito, campo `validated` explícito

### 3. Extraer Núcleo de Event
- ✅ Concepto de detección de eventos desde mediciones
- ✅ Clasificación de severidad
- ✅ Idempotencia con `dedupeKey`
- ➕ Agregar: Relación explícita `Event.evidence[]`, campo `confidence` explícito, campo `detectionMethod` explícito

### 4. Extraer Núcleo de Evidence
- ✅ Concepto de calidad de datos (`DataQualityMetrics`)
- ✅ Cálculos de confianza (aunque no se persistan)
- ➕ Agregar: Tabla `Evidence` explícita, relaciones `Evidence → Fact`, `Evidence → Event`, persistencia de confianza

### 5. Extraer Núcleo de Timeline
- ✅ Concepto de segmentos temporales
- ✅ Ordenamiento por timestamp
- ➕ Agregar: Unificación de múltiples fuentes, resolución de conflictos, versionado

### 6. Extraer Núcleo de Lens
- ✅ Concepto de umbrales y reglas
- ✅ Lógica de detección (aunque esté en código)
- ➕ Agregar: Sistema explícito de lentes, configurabilidad, versionado

---

## Puntos Críticos para PLASMA

### 1. Evidence Explícita (CRÍTICO)

**Problema actual:**
- Confianza se calcula pero no se persiste
- No existe relación explícita entre eventos y mediciones que los causaron
- No existe sistema de evidencia vinculada

**Solución PLASMA:**
- Tabla `Evidence` con `factId`, `eventId`, `confidence`, `method`, `validated`
- Relaciones explícitas `Event.evidence[]`, `Fact.evidence[]`
- Persistencia de todas las confianzas calculadas

### 2. Auditoría de Verdad (CRÍTICO)

**Problema actual:**
- No existe sistema de auditoría de decisiones
- No se guarda quién/quién decidió qué
- No se guarda cuándo se tomó la decisión

**Solución PLASMA:**
- Tabla `AuditLog` con `decision`, `who`, `when`, `what`, `why`
- Vinculación a todas las decisiones (validaciones, transformaciones, detecciones)

### 3. Lentes Configurables (IMPORTANTE)

**Problema actual:**
- Umbrales hardcodeados (SI < 0.50, etc.)
- No hay sistema de lentes múltiples
- No hay versionado de lentes

**Solución PLASMA:**
- Tabla `Lens` con `config`, `version`, `history`
- Sistema de múltiples lentes para diferentes interpretaciones
- Versionado y configurabilidad

### 4. Trazabilidad Completa (IMPORTANTE)

**Problema actual:**
- No se guarda qué archivo generó qué medición (relación parcial)
- No se guardan transformaciones aplicadas
- No se guardan validaciones pasadas/falladas

**Solución PLASMA:**
- Relación explícita `Measurement → ArchivoSubido`
- Tabla `Transformation` con `type`, `version`, `appliedAt`
- Tabla `Validation` con `type`, `passed`, `timestamp`

---

## Conclusión

DobackSoft es un **caso real exitoso** que demuestra que los conceptos PLASMA son viables:

✅ **Trace, Fact, Event, Timeline** existen parcialmente  
⚠️ **Evidence, Lens** están implícitos pero no explícitos  
❌ **Auditoría de verdad, Trazabilidad completa** faltan completamente

**Próximos pasos:**
1. Diseñar esquema PLASMA universal basado en estos hallazgos
2. Extraer núcleo neutral de DobackSoft
3. Formalizar conceptos implícitos
4. Agregar sistemas faltantes (Evidence, Auditoría, Lentes)

**DobackSoft sirve como:**
- ✅ Prueba de concepto de que PLASMA es posible
- ✅ Caso real con datos reales y errores reales
- ✅ Base para extraer conceptos universales

---

**Documentos de referencia:**
- `AUDITORIA_TECNICA_DOBACKSOFT.md` - Auditoría técnica completa con código
- `MAPA_CONCEPTUAL_PLASMA.md` - Mapeo conceptual y recomendaciones detalladas
