# Plan de Mejoras PLASMA en DobackSoft

**Fecha:** 2026-01-25  
**Objetivo:** Aplicar conceptos PLASMA identificados en la auditoría para mejorar DobackSoft

---

## Resumen Ejecutivo

Este plan implementa mejoras concretas en DobackSoft basadas en los conceptos PLASMA:

1. **Confianza Explícita:** Agregar campo `confidence` a eventos y mediciones
2. **Evidencia Persistida:** Guardar evidencia calculada (offsetConfidence, etc.)
3. **Trazabilidad Completa:** Mejorar relación archivo → medición, guardar transformaciones
4. **Lentes Configurables:** Mover umbrales de código a base de datos
5. **Auditoría de Decisiones:** Registrar quién/quién decidió qué

---

## Fase 1: Agregar Confianza Explícita

### 1.1 Agregar `confidence` a `stability_events`

**Archivo:** `prisma/schema.prisma`
- **Línea:** ~1491 (después de `severity`)
- **Cambio:** Agregar `confidence Float?`
- **Migración:** `npx prisma migrate dev --name add_confidence_to_stability_events`

**Archivo:** `backend/src/services/EventDetectorWithGPS.ts`
- **Función:** `detectarYGuardarEventos()` (línea ~381)
- **Cambio:** Calcular confianza antes de persistir evento
- **Cálculo basado en:**
  - Calidad GPS (satélites, HDOP, proximidad temporal)
  - Calidad SI (validado vs raw)
  - Proximidad temporal de GPS (ventana de 30s)

**Código a agregar:**
```typescript
function calculateEventConfidence(
  event: EventoDetectado,
  gpsQuality: number,        // porcentaje GPS válido de la sesión
  gpsProximitySeconds: number, // diferencia temporal con GPS más cercano
  siQuality: 'validated' | 'raw'
): number {
  let confidence = 0.7; // Base
  
  // GPS quality (0-1) - máximo 15% de confianza
  confidence += (gpsQuality / 100) * 0.15;
  
  // GPS proximity - más cercano = más confianza
  if (gpsProximitySeconds <= 5) confidence += 0.1;
  else if (gpsProximitySeconds <= 15) confidence += 0.05;
  
  // SI quality - validado es más confiable
  if (siQuality === 'validated') confidence += 0.05;
  
  return Math.min(1.0, confidence);
}
```

### 1.2 Agregar `confidence` a `GpsMeasurement`

**Archivo:** `prisma/schema.prisma`
- **Línea:** ~420 (después de `accuracy`)
- **Cambio:** Agregar `confidence Float?`

**Archivo:** `backend/src/services/parsers/RobustGPSParser.ts`
- **Línea:** ~200 (al crear `GPSPoint`)
- **Cambio:** Calcular confianza al parsear
- **Cálculo:**
  ```typescript
  confidence: calculateGPSConfidence(point.satellites, point.hdop, point.speed)
  
  function calculateGPSConfidence(satellites: number, hdop: number, speed: number): number {
    let confidence = 0.5; // Base
    
    // Satélites: más = mejor (máximo 0.3)
    if (satellites >= 8) confidence += 0.3;
    else if (satellites >= 6) confidence += 0.2;
    else if (satellites >= 4) confidence += 0.1;
    
    // HDOP: menor = mejor (máximo 0.15)
    if (hdop < 1.0) confidence += 0.15;
    else if (hdop < 2.0) confidence += 0.1;
    else if (hdop < 3.0) confidence += 0.05;
    
    // Velocidad razonable (máximo 0.05)
    if (speed >= 0 && speed <= 200) confidence += 0.05;
    
    return Math.min(1.0, confidence);
  }
  ```

### 1.3 Agregar `confidence` a `StabilityMeasurement`

**Archivo:** `prisma/schema.prisma`
- **Línea:** ~962 (después de `sif`)
- **Cambio:** Agregar `confidence Float?`

**Archivo:** `backend/src/services/parsers/RobustStabilityParser.ts`
- **Línea:** ~210 (al crear medición)
- **Cambio:** Calcular confianza basado en validación SI
- **Cálculo:**
  ```typescript
  confidence: si !== null && si >= 0 && si <= 1 ? 0.9 : 0.5
  ```

---

## Fase 2: Persistir Evidencia Calculada

### 2.1 Crear tabla `Evidence`

**Archivo:** `prisma/schema.prisma`
- **Ubicación:** Después de `DataQualityMetrics` (línea ~160)
- **Modelo:**
  ```prisma
  model Evidence {
    id              String   @id @default(gen_random_uuid())
    sessionId       String
    factId          String?  // GpsMeasurement.id o StabilityMeasurement.id
    eventId         String?  // stability_events.id
    type            String   // "TEMPORAL_CORRELATION", "GPS_QUALITY", "SI_VALIDATION", "GPS_CORRELATION"
    confidence      Float
    method          String   // "OFFSET_MEDIAN", "HAVERSINE", "TEMPORAL_WINDOW", etc.
    source          Json?    // { sensor: "GPS", calibration: "...", accuracy: "..." }
    validated       Json?    // { passed: true, validations: [...], timestamp: "..." }
    metadata        Json?    // Datos adicionales (offsetMs, proximitySeconds, etc.)
    createdAt       DateTime @default(now())
    
    Session         Session  @relation(fields: [sessionId], references: [id], onDelete: Cascade)
    GpsMeasurement  GpsMeasurement? @relation(fields: [factId], references: [id])
    StabilityMeasurement StabilityMeasurement? @relation(fields: [factId], references: [id])
    stability_events stability_events? @relation(fields: [eventId], references: [id])
    
    @@index([sessionId])
    @@index([eventId])
    @@index([factId])
    @@index([type])
  }
  ```

**Migración:** `npx prisma migrate dev --name create_evidence_table`

### 2.2 Persistir `offsetConfidence` en `DataCorrelationService`

**Archivo:** `backend/src/services/DataCorrelationService.ts`
- **Línea:** ~262 (después de calcular `offsetConfidence`)
- **Cambio:** Persistir evidencia si se aplica offset
- **Código:**
  ```typescript
  if (shouldApplyOffset) {
    // ... código existente ...
    
    // ✅ NUEVO: Persistir evidencia de offset
    await prisma.evidence.create({
      data: {
        sessionId,
        type: "TEMPORAL_CORRELATION",
        confidence: offsetConfidence,
        method: "OFFSET_MEDIAN",
        metadata: {
          offsetMs: appliedOffsetMs,
          offsetSec: appliedOffsetMs / 1000,
          offsetStability: offsetStability,
          estimatedOffsetMsMedian: estimatedOffsetMsMedian,
          deltasCount: deltas.length,
          closeDeltasCount: closeDeltas,
          umbralConfianza: umbralConfianza
        },
        validated: {
          passed: true,
          validations: [
            "OFFSET_SEVERO",
            "CONFIANZA_SUFICIENTE",
            "ESTABILIDAD_RAZONABLE"
          ],
          timestamp: new Date()
        }
      }
    });
  }
  ```

### 2.3 Persistir evidencia de correlación GPS con eventos

**Archivo:** `backend/src/services/EventDetectorWithGPS.ts`
- **Línea:** ~600-700 (al correlacionar GPS con eventos)
- **Cambio:** Crear `Evidence` para cada correlación GPS
- **Código:**
  ```typescript
  // Después de encontrar GPS más cercano para evento
  if (closestGPS) {
    const proximitySeconds = Math.abs(
      (closestGPS.timestamp.getTime() - event.timestamp.getTime()) / 1000
    );
    
    const correlationConfidence = calculateCorrelationConfidence(
      proximitySeconds,
      closestGPS.satellites || 0,
      closestGPS.hdop || 999
    );
    
    // Persistir evidencia
    await prisma.evidence.create({
      data: {
        sessionId,
        eventId: event.id,
        factId: closestGPS.id,
        type: "GPS_CORRELATION",
        confidence: correlationConfidence,
        method: "TEMPORAL_WINDOW",
        metadata: {
          proximitySeconds,
          gpsSatellites: closestGPS.satellites,
          gpsHdop: closestGPS.hdop,
          interpolated: event.interpolatedGPS
        }
      }
    });
  }
  ```

---

## Fase 3: Mejorar Trazabilidad

### 3.1 Mejorar relación `ArchivoSubido → Mediciones`

**Archivo:** `prisma/schema.prisma`
- **Verificar:** `ArchivoSubido.sessionId` ya existe (línea ~89)
- **Mejora:** Asegurar que se crea `ArchivoSubido` antes de persistir mediciones

**Archivo:** `backend/src/services/upload/UnifiedFileProcessorV2.ts`
- **Línea:** ~500-600 (al persistir mediciones)
- **Cambio:** Crear `ArchivoSubido` antes de persistir y vincular correctamente
- **Código:**
  ```typescript
  // Antes de persistir mediciones
  const archivoSubido = await prisma.archivoSubido.create({
    data: {
      nombre: fileName,
      tipo: fileType, // "GPS", "ESTABILIDAD", "ROTATIVO"
      sessionId: session.id,
      vehiculoId: vehicleId,
      fechaSubida: new Date(),
      lineasTotales: totalLines,
      lineasValidas: validLines,
      lineasInvalidas: invalidLines,
      porcentajeValido: (validLines / totalLines) * 100
    }
  });
  ```

### 3.2 Agregar campo `transformations` a `Session`

**Archivo:** `prisma/schema.prisma`
- **Línea:** ~857 (después de `processingversion`)
- **Cambio:** Agregar `transformations Json?`
- **Tipo:** Array de transformaciones aplicadas

**Archivo:** `backend/src/services/upload/UnifiedFileProcessorV2.ts`
- **Línea:** ~600-700 (al crear Session)
- **Cambio:** Guardar transformaciones aplicadas
- **Código:**
  ```typescript
  const transformations = [
    {
      type: "SI_NORMALIZATION",
      version: "1.0",
      appliedAt: new Date().toISOString(),
      description: "Convert SI from percentage to decimal (0-1)"
    },
    {
      type: "GPS_INTERPOLATION",
      version: "1.0",
      appliedAt: new Date().toISOString(),
      gapsInterpolated: gpsInterpolatedCount,
      description: "Interpolated GPS gaps < 30s"
    }
  ];
  
  await prisma.session.create({
    data: {
      // ... campos existentes ...
      transformations: transformations
    }
  });
  ```

### 3.3 Agregar campo `validations` a `Session`

**Archivo:** `prisma/schema.prisma`
- **Línea:** ~857 (después de `transformations`)
- **Cambio:** Agregar `validations Json?`
- **Tipo:** Array de validaciones pasadas/falladas

**Archivo:** `backend/src/services/upload/validators/SessionValidator.ts`
- **Línea:** ~18 (método `validate`)
- **Cambio:** Retornar validaciones para guardar en Session
- **Código:**
  ```typescript
  const validations = [
    {
      type: "GPS_PERCENTAGE",
      passed: gpsValidPercent >= 30,
      value: gpsValidPercent,
      threshold: 30,
      timestamp: new Date().toISOString()
    },
    {
      type: "MIN_DURATION",
      passed: session.durationSeconds >= 30,
      value: session.durationSeconds,
      threshold: 30,
      timestamp: new Date().toISOString()
    }
  ];
  
  return { isValid, errors, warnings, validations };
  ```

---

## Fase 4: Hacer Lentes Configurables

### 4.1 Crear tabla `Lens`

**Archivo:** `prisma/schema.prisma`
- **Ubicación:** Después de `Evidence` (nueva sección)
- **Modelo:**
  ```prisma
  model Lens {
    id            String   @id @default(gen_random_uuid())
    name          String   // "STABILITY_LENS_V1", "CONSERVATIVE_LENS", "AGGRESSIVE_LENS"
    version       String   @default("1.0")
    description   String?
    config        Json     // { thresholds: { event: 0.50, grave: 0.20, ... }, rules: [...] }
    isActive      Boolean  @default(true)
    isDefault     Boolean  @default(false)
    organizationId String?
    createdAt     DateTime @default(now())
    updatedAt     DateTime @updatedAt
    
    Organization  Organization? @relation(fields: [organizationId], references: [id])
    stability_events stability_events[]
    
    @@unique([name, version])
    @@index([organizationId])
    @@index([isActive])
    @@index([isDefault])
  }
  ```

**Migración:** `npx prisma migrate dev --name create_lens_table`

### 4.2 Agregar campo `lensId` a `stability_events`

**Archivo:** `prisma/schema.prisma`
- **Línea:** ~1500 (después de `dedupeKey`)
- **Cambio:** Agregar `lensId String?` y relación `Lens?`

**Migración:** `npx prisma migrate dev --name add_lens_to_stability_events`

### 4.3 Crear servicio `LensService`

**Archivo:** `backend/src/services/LensService.ts` (nuevo)
- **Funcionalidad:**
  ```typescript
  export class LensService {
    async getDefaultLens(organizationId?: string): Promise<Lens> {
      // Buscar lente por defecto (isDefault = true)
      // Si no existe, crear uno con valores actuales hardcodeados
    }
    
    async getLensById(lensId: string): Promise<Lens> {
      return prisma.lens.findUnique({ where: { id: lensId } });
    }
    
    async createLens(config: LensConfig): Promise<Lens> {
      // Crear nuevo lente
    }
    
    async updateLens(lensId: string, config: Partial<LensConfig>): Promise<Lens> {
      // Actualizar lente existente
    }
  }
  ```

### 4.4 Refactorizar `EventDetectorWithGPS` para usar lentes

**Archivo:** `backend/src/services/EventDetectorWithGPS.ts`
- **Línea:** ~376 (comentario de umbrales)
- **Cambio:** Reemplazar umbrales hardcodeados con lectura de `Lens.config`
- **Código:**
  ```typescript
  // ANTES:
  if (si < 0.50) { // detectar evento }
  if (si < 0.20) { severity = 'GRAVE' }
  
  // DESPUÉS:
  const lens = await lensService.getDefaultLens(organizationId);
  if (si < lens.config.thresholds.event) { // detectar evento }
  if (si < lens.config.thresholds.grave) { severity = 'GRAVE' }
  
  // Al guardar evento:
  await prisma.stability_events.create({
    data: {
      // ... campos existentes ...
      lensId: lens.id,
      confidence: calculateEventConfidence(...)
    }
  });
  ```

**Script de migración:** Crear lente por defecto con valores actuales
- **Archivo:** `backend/src/scripts/create-default-lens.ts`
- **Contenido:** Crear `Lens` con `isDefault = true` y config con valores hardcodeados actuales

---

## Fase 5: Agregar Auditoría de Decisiones

### 5.1 Crear tabla `AuditLog`

**Archivo:** `prisma/schema.prisma`
- **Ubicación:** Después de `Lens`
- **Modelo:**
  ```prisma
  model AuditLog {
    id            String   @id @default(gen_random_uuid())
    decision      String   // "VALIDATE_SESSION", "DETECT_EVENT", "APPLY_OFFSET", "CALCULATE_KPI"
    who           String?  // userId o "SYSTEM"
    when          DateTime  @default(now())
    what          Json     // { sessionId: "...", result: "...", details: {...} }
    why           String?  // Razón de la decisión
    confidence    Float?   // Confianza de la decisión
    organizationId String?
    sessionId     String?
    
    Organization  Organization? @relation(fields: [organizationId], references: [id])
    Session       Session? @relation(fields: [sessionId], references: [id])
    
    @@index([decision])
    @@index([when(sort: Desc)])
    @@index([organizationId, when(sort: Desc)])
    @@index([sessionId])
  }
  ```

**Migración:** `npx prisma migrate dev --name create_audit_log_table`

### 5.2 Crear servicio `AuditService`

**Archivo:** `backend/src/services/AuditService.ts` (nuevo)
- **Funcionalidad:**
  ```typescript
  export class AuditService {
    async log(params: {
      decision: string;
      who?: string;
      what: any;
      why?: string;
      confidence?: number;
      organizationId?: string;
      sessionId?: string;
    }): Promise<void> {
      await prisma.auditLog.create({
        data: {
          decision: params.decision,
          who: params.who || "SYSTEM",
          what: params.what,
          why: params.why,
          confidence: params.confidence,
          organizationId: params.organizationId,
          sessionId: params.sessionId
        }
      });
    }
  }
  ```

### 5.3 Agregar puntos de auditoría

**Archivo:** `backend/src/services/upload/validators/SessionValidator.ts`
- **Línea:** ~90 (después de validar)
- **Código:**
  ```typescript
  const isValid = errors.length === 0;
  
  // ✅ NUEVO: Auditar decisión
  await auditService.log({
    decision: "VALIDATE_SESSION",
    who: userId || "SYSTEM",
    what: {
      sessionId: session.id,
      sessionNumber: session.sessionNumber,
      passed: isValid,
      errors: errors,
      warnings: warnings,
      validations: validations
    },
    why: isValid ? "Session meets all criteria" : errors.join(", "),
    confidence: isValid ? 1.0 : 0.0,
    organizationId: session.organizationId,
    sessionId: session.id
  });
  ```

**Archivo:** `backend/src/services/EventDetectorWithGPS.ts`
- **Línea:** ~1350 (después de guardar eventos)
- **Código:**
  ```typescript
  // Después de detectar y guardar eventos
  await auditService.log({
    decision: "DETECT_EVENT",
    who: "SYSTEM",
    what: {
      sessionId,
      eventsDetected: events.length,
      eventsBySeverity: {
        grave: events.filter(e => e.severity === 'GRAVE').length,
        moderada: events.filter(e => e.severity === 'MODERADA').length,
        leve: events.filter(e => e.severity === 'LEVE').length
      },
      averageConfidence: events.reduce((sum, e) => sum + (e.confidence || 0), 0) / events.length
    },
    why: `Detected ${events.length} events using ${lens.name} v${lens.version}`,
    confidence: events.length > 0 ? 0.9 : 1.0,
    sessionId
  });
  ```

**Archivo:** `backend/src/services/DataCorrelationService.ts`
- **Línea:** ~310 (después de aplicar/no aplicar offset)
- **Código:**
  ```typescript
  if (shouldApplyOffset) {
    // ... código existente ...
    
    await auditService.log({
      decision: "APPLY_OFFSET",
      who: "SYSTEM",
      what: {
        sessionId,
        applied: true,
        offsetMs: appliedOffsetMs,
        offsetSec: appliedOffsetMs / 1000,
        confidence: offsetConfidence,
        stability: offsetStability
      },
      why: `Offset ${appliedOffsetMs/1000}s applied with ${(offsetConfidence*100).toFixed(1)}% confidence`,
      confidence: offsetConfidence,
      sessionId
    });
  } else {
    await auditService.log({
      decision: "APPLY_OFFSET",
      who: "SYSTEM",
      what: {
        sessionId,
        applied: false,
        reason: !offsetSeveroMedian ? "Offset not severe" :
                !confianzaSuficiente ? "Insufficient confidence" :
                !estabilidadRazonable ? "Poor stability" : "Unknown"
      },
      why: "Offset not applied due to criteria",
      confidence: 1.0,
      sessionId
    });
  }
  ```

**Archivo:** `backend/src/services/kpis/KPIsSummaryService.ts`
- **Línea:** ~256 (después de validar consistencia)
- **Código:**
  ```typescript
  if (diff > 1) {
    // ... código existente de warning ...
    
    await auditService.log({
      decision: "CALCULATE_KPI",
      who: "SYSTEM",
      what: {
        organizationId,
        sessionIds: sessionIds.length,
        inconsistency: true,
        diff,
        sumOfAllKeys,
        timelineTotal: timelineResult.totalSeconds
      },
      why: `Inconsistency detected: diff = ${diff}s`,
      confidence: 0.8, // Menor confianza si hay inconsistencia
      organizationId
    });
  }
  ```

---

## Fase 6: Mejorar Relación Event → Mediciones (Evidencia)

### 6.1 Crear tabla `EventEvidence`

**Archivo:** `prisma/schema.prisma`
- **Ubicación:** Después de `AuditLog`
- **Modelo:**
  ```prisma
  model EventEvidence {
    id              String   @id @default(gen_random_uuid())
    eventId         String
    measurementId   String
    measurementType String  // "STABILITY", "GPS", "ROTATIVO"
    role            String  // "TRIGGER", "CONTEXT", "CORRELATION"
    confidence      Float?
    createdAt       DateTime @default(now())
    
    stability_events stability_events @relation(fields: [eventId], references: [id], onDelete: Cascade)
    
    @@unique([eventId, measurementId, role])
    @@index([eventId])
    @@index([measurementId])
  }
  ```

**Migración:** `npx prisma migrate dev --name create_event_evidence_table`

### 6.2 Modificar `EventDetectorWithGPS` para guardar evidencia

**Archivo:** `backend/src/services/EventDetectorWithGPS.ts`
- **Línea:** ~600-700 (al detectar episodio y crear evento)
- **Cambio:** Identificar mediciones del episodio y guardar en `EventEvidence`
- **Código:**
  ```typescript
  // Al detectar episodio (ventana de mediciones con SI < 0.50)
  const episodeMeasurements = ventana; // Mediciones del episodio
  
  // Crear evento
  const evento = await prisma.stability_events.create({...});
  
  // ✅ NUEVO: Guardar evidencia - mediciones que causaron el evento
  for (const measurement of episodeMeasurements) {
    await prisma.eventEvidence.create({
      data: {
        eventId: evento.id,
        measurementId: measurement.id,
        measurementType: "STABILITY",
        role: "TRIGGER", // Estas mediciones causaron el evento
        confidence: measurement.confidence || 0.9
      }
    });
  }
  
  // Si hay GPS correlacionado
  if (closestGPS) {
    await prisma.eventEvidence.create({
      data: {
        eventId: evento.id,
        measurementId: closestGPS.id,
        measurementType: "GPS",
        role: "CORRELATION", // GPS correlacionado
        confidence: correlationConfidence
      }
    });
  }
  ```

---

## Orden de Implementación Recomendado

### Prioridad Alta (Crítico)
1. **Fase 1.1:** Agregar `confidence` a `stability_events` - Mejora inmediata de eventos
2. **Fase 2.1:** Crear tabla `Evidence` - Base para evidencia
3. **Fase 2.2:** Persistir `offsetConfidence` - Evidencia calculada más importante

### Prioridad Media (Importante)
4. **Fase 4.1-4.2:** Crear tabla `Lens` y agregar `lensId` - Hacer sistema configurable
5. **Fase 4.3-4.4:** Refactorizar detector para usar lentes - Eliminar hardcodeo
6. **Fase 1.2-1.3:** Agregar `confidence` a mediciones - Completar confianza

### Prioridad Baja (Mejoras)
7. **Fase 3.1-3.3:** Mejorar trazabilidad - Mejora de calidad
8. **Fase 5.1-5.2:** Agregar auditoría - Transparencia
9. **Fase 6.1-6.2:** Mejorar relación Event → Mediciones - Evidencia explícita

---

## Consideraciones de Implementación

### Migraciones
- Cada cambio de schema requiere migración: `npx prisma migrate dev --name <nombre>`
- Campos nuevos deben ser opcionales (`?`) para backward compatibility
- Migraciones incrementales (una fase a la vez)

### Backward Compatibility
- Todos los campos nuevos son opcionales inicialmente
- Código existente sigue funcionando sin cambios
- Nuevas funcionalidades se agregan sin romper lo existente

### Performance
- Agregar índices en campos nuevos para no afectar rendimiento
- `Evidence` y `AuditLog` pueden crecer mucho → considerar particionamiento futuro
- Lentes se cachean (no se leen de BD en cada detección)

### Testing
- Validar que cálculos existentes no se rompan
- Probar con datos reales (sesiones existentes)
- Verificar que confianza se calcula correctamente

---

## Scripts de Migración de Datos

### Script 1: Crear lente por defecto
**Archivo:** `backend/src/scripts/create-default-lens.ts`
- Crear `Lens` con valores hardcodeados actuales
- Marcar como `isDefault = true`

### Script 2: Calcular confianza retroactiva
**Archivo:** `backend/src/scripts/calculate-confidence-retroactive.ts`
- Calcular `confidence` para eventos existentes
- Basado en calidad GPS de la sesión y proximidad temporal

### Script 3: Crear evidencia retroactiva
**Archivo:** `backend/src/scripts/create-evidence-retroactive.ts`
- Para sesiones existentes, crear `Evidence` de correlaciones GPS
- Basado en datos históricos

---

## Métricas de Éxito

### Confianza Explícita
- ✅ 100% de eventos nuevos tienen `confidence`
- ✅ 100% de mediciones GPS nuevas tienen `confidence`
- ✅ Confianza retroactiva calculada para eventos existentes

### Evidencia Persistida
- ✅ `offsetConfidence` se persiste en 100% de correlaciones
- ✅ Evidencia GPS se persiste en 100% de eventos con GPS

### Lentes Configurables
- ✅ 0 umbrales hardcodeados en `EventDetectorWithGPS`
- ✅ Lente por defecto creado y funcionando
- ✅ Sistema permite crear nuevos lentes

### Auditoría
- ✅ 100% de validaciones de sesión auditadas
- ✅ 100% de detecciones de eventos auditadas
- ✅ 100% de aplicaciones de offset auditadas

---

**Próximo paso:** Empezar con Fase 1.1 (agregar confidence a stability_events)
