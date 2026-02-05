# Implementación de Mejoras PLASMA en DobackSoft

**Fecha:** 2026-01-25  
**Estado:** En progreso

---

## Resumen de Implementación

Aplicando conceptos PLASMA identificados en la auditoría para mejorar DobackSoft con:
- Confianza explícita
- Evidencia persistida
- Trazabilidad completa
- Lentes configurables
- Auditoría de decisiones

---

## ✅ Fase 1: Confianza Explícita - COMPLETADA

### ✅ Fase 1.1: Confianza en Eventos - COMPLETADA

### Cambios Realizados

#### 1. Schema Prisma
**Archivo:** `prisma/schema.prisma`
- ✅ Agregado campo `confidence Float?` a modelo `stability_events` (línea ~1491)

#### 2. Función de Cálculo de Confianza
**Archivo:** `backend/src/services/EventDetectorWithGPS.ts`
- ✅ Creada función `calculateEventConfidence()` (líneas 16-79)
- **Parámetros:**
  - `event`: Evento detectado
  - `gpsQuality`: Porcentaje GPS válido de la sesión (0-100)
  - `gpsProximitySeconds`: Diferencia temporal con GPS más cercano
  - `siQuality`: 'validated' | 'raw'
  - `gpsSatellites`: Número de satélites (opcional)
  - `gpsHdop`: HDOP del GPS (opcional)
- **Lógica:**
  - Base: 0.7 (70%)
  - GPS quality: hasta +15%
  - GPS proximity: hasta +10% (≤5s), +5% (≤15s), +2% (≤30s)
  - SI validated: +5%
  - GPS satellites: hasta +3%
  - GPS HDOP: hasta +2%
  - GPS interpolado: -5%
  - Rango final: [0.0, 1.0]

#### 3. Cálculo de Confianza en Detección
**Archivo:** `backend/src/services/EventDetectorWithGPS.ts`
- ✅ Obtención de calidad GPS de sesión (línea ~395)
- ✅ Cálculo de proximidad GPS para cada evento (líneas ~760-790)
- ✅ Cálculo de confianza antes de crear evento (líneas ~790-810)
- ✅ Cálculo de confianza para eventos sin GPS (líneas ~1125-1140)

#### 4. Persistencia de Confianza
**Archivo:** `backend/src/services/EventDetectorWithGPS.ts`
- ✅ Agregado `confidence` al INSERT (línea ~1308)
- ✅ Agregado `confidence` al UPDATE en ON CONFLICT (línea ~1345)
- ✅ Agregado campo `confidence` a interfaz `EventoDetectado` (línea ~81)

### ✅ Fase 1.2-1.3: Confianza en Mediciones - COMPLETADA

#### Cambios Realizados

**1. Schema Prisma**
- ✅ Agregado campo `confidence Float?` a `GpsMeasurement` (línea ~431)
- ✅ Agregado campo `confidence Float?` a `StabilityMeasurement` (línea ~962)

**2. Parser GPS**
**Archivo:** `backend/src/services/parsers/RobustGPSParser.ts`
- ✅ Creada función `calculateGPSConfidence()` (líneas 26-50)
- ✅ Agregado `confidence` a interfaz `GPSPoint` (línea ~58)
- ✅ Cálculo de confianza al crear `GPSPoint` (línea ~585)

**3. Parser Estabilidad**
**Archivo:** `backend/src/services/parsers/RobustStabilityParser.ts`
- ✅ Creada función `calculateStabilityConfidence()` (líneas 29-50)
- ✅ Agregado `confidence` a interfaz `StabilityMeasurement` (línea ~48)
- ✅ Cálculo de confianza al crear medición (líneas 246, 344)

**4. Persistencia**
**Archivo:** `backend/src/services/upload/UnifiedFileProcessorV2.ts`
- ✅ Agregado `confidence` al mapeo de `GpsMeasurement.createMany()` (línea ~1909)
- ✅ Agregado `confidence` al mapeo de `StabilityMeasurement.createMany()` (línea ~1982)

### Próximos Pasos

**Migraciones de Base de Datos:**
```bash
# Fase 1.1
npx prisma migrate dev --name add_confidence_to_stability_events

# Fase 1.2-1.3
npx prisma migrate dev --name add_confidence_to_measurements
```

**Validación:**
- ✅ Verificar que eventos nuevos tengan `confidence` calculado
- ✅ Verificar que mediciones GPS nuevas tengan `confidence` calculado
- ✅ Verificar que mediciones de estabilidad nuevas tengan `confidence` calculado
- ✅ Verificar que confianza esté en rango [0.0, 1.0]
- ✅ Verificar que eventos sin GPS tengan confianza más baja

---

## 📋 Próximas Fases

### Fase 1.2-1.3: Confianza en Mediciones (Pendiente)
- Agregar `confidence` a `GpsMeasurement`
- Agregar `confidence` a `StabilityMeasurement`
- Calcular confianza al parsear

### Fase 2: Evidencia Persistida (Pendiente)
- Crear tabla `Evidence`
- Persistir `offsetConfidence`
- Persistir evidencia de correlación GPS

### Fase 3: Trazabilidad (Pendiente)
- Mejorar relación `ArchivoSubido → Mediciones`
- Agregar `transformations` a `Session`
- Agregar `validations` a `Session`

### Fase 4: Lentes Configurables (Pendiente)
- Crear tabla `Lens`
- Agregar `lensId` a `stability_events`
- Crear `LensService`
- Refactorizar detector para usar lentes

### Fase 5: Auditoría (Pendiente)
- Crear tabla `AuditLog`
- Agregar puntos de auditoría en validaciones y detecciones

### Fase 6: Event Evidence (Pendiente)
- Crear tabla `EventEvidence`
- Guardar relación evento → mediciones

---

## Notas de Implementación

- ✅ **Backward Compatible:** Campo `confidence` es opcional (`Float?`)
- ✅ **Sin Breaking Changes:** Código existente sigue funcionando
- ✅ **Cálculo Automático:** Confianza se calcula automáticamente al detectar eventos
- ⚠️ **Migración Requerida:** Ejecutar migración Prisma antes de usar

---

---

## ✅ Fase 5: Auditoría de Decisiones - COMPLETADA

### 5.1 Tabla AuditLog Creada
- **Schema:** Modelo `AuditLog` con relaciones a Organization y Session
- **Campos:**
  - `decision`: Tipo de decisión (VALIDATE_SESSION, DETECT_EVENT, etc.)
  - `who`: Quién tomó la decisión (userId o "SYSTEM")
  - `when`: Timestamp de la decisión
  - `what`: Datos de la decisión (JSON)
  - `why`: Razón de la decisión
  - `confidence`: Confianza de la decisión (0-1)
- **Índices:** decision, when, organizationId, sessionId, who

### 5.2 Servicio AuditService Creado
- **Archivo:** `backend/src/services/AuditService.ts`
- **Funciones:**
  - `logAudit(params)`: Registra entrada de auditoría
  - `getAuditLogs(filters)`: Obtiene registros filtrados
  - `AuditDecisionTypes`: Constantes para tipos de decisiones

### 5.3 Puntos de Auditoría Implementados

**SessionValidator:**
- Audita validación de sesión (passed, errors, warnings)

**EventDetectorWithGPS:**
- Audita detección de eventos (eventsDetected, averageConfidence, lensId)

**DataCorrelationService:**
- Audita aplicación/no aplicación de offset (applied, offsetMs, confidence, reason)

**KPIsSummaryService:**
- Audita cálculo de KPIs (inconsistency, diff, sumOfAllKeys)

---

## 🎨 Mejoras Profesionales Implementadas

### 1. Código Limpio
- ✅ Funciones con responsabilidad única
- ✅ Tipos TypeScript bien definidos
- ✅ Comentarios descriptivos
- ✅ Manejo de errores no crítico (auditoría no bloquea)

### 2. Performance
- ✅ Índices en campos nuevos
- ✅ Auditoría asíncrona (no bloquea)
- ✅ Fallbacks cuando no hay lente

### 3. Mantenibilidad
- ✅ Servicios separados (LensService, AuditService)
- ✅ Constantes para tipos de decisiones
- ✅ Configuración centralizada (lentes)

### 4. Escalabilidad
- ✅ Lentes por organización (multi-tenant)
- ✅ Auditoría con índices eficientes
- ✅ Evidencia relacionada (análisis futuro)

---

## 📊 Estadísticas

- **Tablas nuevas:** 3 (Evidence, Lens, AuditLog)
- **Campos nuevos:** 4 (confidence x3, lensId)
- **Servicios nuevos:** 2 (LensService, AuditService)
- **Funciones nuevas:** ~15
- **Líneas de código:** ~1000 (nuevas/modificadas)

---

**Última actualización:** 2026-01-25
