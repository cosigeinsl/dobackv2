# 📋 Plan de Consolidación de Servicios Backend

**Fecha**: 2026-01-13  
**Objetivo**: Reducir servicios backend de 150+ a ~30-40 servicios core mediante consolidación de duplicados

## 📊 Estado Actual

**Total de servicios identificados**: ~125 archivos `.ts` en `backend/src/services/`

## 🔍 Servicios Duplicados Identificados

### 1. **Servicios de Usuarios** ✅ CONSOLIDADO
- ❌ `UsuarioService.ts` - **LEGACY, marcado como deprecated**
- ✅ `UserService.ts` - **CANÓNICO** (usado en AuthService, UserController, tests)

**Acción**: `UsuarioService` marcado como deprecated. Migrar cualquier uso a `UserService`.

---

### 2. **Servicios de Eventos** ⚠️ PENDIENTE
- ✅ `EventDetectorWithGPS.ts` - **CANÓNICO** (usado en producción)
- ❌ `eventDetector.ts` - **LEGACY** (marcado como deprecated)
- ❌ `eventDetectorV2.ts` - **LEGACY** (marcado como deprecated, no usado)
- ✅ `EventService.ts` - **ACTIVO** (obtiene eventos de sesiones)
- ⚠️ `EventoService.ts` - **DIFERENTE** (gestión de acciones/reglas de eventos)
- ⚠️ `EventDetectionService.ts` - **REVISAR** (verificar uso)
- ⚠️ `AdvancedEventDetector.ts` - **EXPERIMENTAL** (usado solo con feature flag)

**Recomendación**: 
- Mantener `EventDetectorWithGPS` como detector canónico
- `EventService` para consultas de eventos
- `EventoService` parece tener propósito diferente (gestión de reglas)
- Revisar `EventDetectionService` y `AdvancedEventDetector` para consolidar si es posible

---

### 3. **Servicios de Alertas** ⚠️ PENDIENTE
- ⚠️ `AlertService.ts` - **REVISAR**
- ⚠️ `alertsDatabaseService.ts` - **REVISAR**
- ⚠️ `alerts/AlertsService.ts` - **REVISAR**
- ⚠️ `UnifiedAlertsService.ts` - **REVISAR**
- ⚠️ `intelligentAlertsService.ts` - **REVISAR**
- ⚠️ `alertEscalationService.ts` - **REVISAR**
- ⚠️ `GeofenceAlertService.ts` - **REVISAR**

**Recomendación**: Analizar diferencias y consolidar en 1-2 servicios core.

---

### 4. **Servicios de KPIs** ⚠️ PENDIENTE
- ✅ `AdvancedKPICalculationService.ts` - **ACTIVO** (usado en AutoSessionProcessor)
- ⚠️ `KPICalculationService.ts` - **REVISAR**
- ⚠️ `AdvancedKPIService.ts` - **REVISAR**
- ⚠️ `kpiService.ts` - **REVISAR**
- ⚠️ `KPIsCalculatorService.ts` - **REVISAR**
- ⚠️ `calculateVehicleKPI.ts` - **REVISAR**
- ⚠️ `kpiCalculator.ts` - **REVISAR**
- ⚠️ `kpis/KPIActivityService.ts` - **REVISAR**
- ⚠️ `kpis/KPITimelineService.ts` - **REVISAR**
- ⚠️ `kpis/KPIsPrecomputedService.ts` - **REVISAR**
- ⚠️ `kpis/KPIsSummaryService.ts` - **REVISAR**
- ⚠️ `kpis/KPIStabilityService.ts` - **REVISAR**
- ⚠️ `kpis/KPIQualityService.ts` - **REVISAR**
- ⚠️ `ParkKPIService.ts` - **REVISAR**

**Recomendación**: Consolidar en 2-3 servicios core:
- `AdvancedKPICalculationService` para cálculos avanzados
- Servicio unificado para KPIs precomputados
- Servicio para KPIs específicos (Park, Activity, etc.)

---

### 5. **Servicios de TomTom** ⚠️ PENDIENTE
- ⚠️ `tomtomService.ts` - **REVISAR**
- ⚠️ `tomtomSpeedService.ts` - **REVISAR**
- ⚠️ `TomTomSpeedLimitsService.ts` - **REVISAR**
- ⚠️ `geoprocessing/TomTomSpeedLimitService.ts` - **REVISAR**

**Recomendación**: Consolidar en 1 servicio unificado de TomTom.

---

### 6. **Servicios de Geofences** ⚠️ PENDIENTE
- ✅ `GeofenceService.ts` - **ACTIVO**
- ✅ `geofenceDatabaseService.ts` - **ACTIVO** (usado en procesamiento)
- ⚠️ `RealTimeGeofenceService.ts` - **REVISAR**
- ⚠️ `WebSocketGeofenceService.ts` - **REVISAR**
- ⚠️ `GeofenceAlertService.ts` - **REVISAR**
- ⚠️ `geoprocessing/GeofenceDetectorService.ts` - **REVISAR**

**Recomendación**: Mantener `GeofenceService` y `geofenceDatabaseService` si tienen propósitos distintos. Consolidar servicios de tiempo real.

---

### 7. **Servicios de Notificaciones** ⚠️ PENDIENTE
- ⚠️ `NotificationService.ts` - **ACTIVO** (envío de notificaciones)
- ⚠️ `NotificacionService.ts` - **ACTIVO** (usado en NotificacionController)
- ⚠️ `pushNotificationService.ts` - **REVISAR**

**Recomendación**: Consolidar `NotificationService` y `NotificacionService` en uno solo.

---

### 8. **Servicios de Reportes** ⚠️ PENDIENTE
- ⚠️ `reportService.ts` - **REVISAR**
- ⚠️ `ScheduledReportService.ts` - **REVISAR**
- ⚠️ `AutomatedReportsService.ts` - **REVISAR**
- ~~`emergencyReportsService.ts`~~ — **ELIMINADO v15 T4-02** (era Math.random() sobre data fake; router también retirado)
- ⚠️ `ProfessionalReportService.ts` - **REVISAR**
- ⚠️ `WebfleetStyleReportService.ts` - **REVISAR**

**Recomendación**: Consolidar en 2-3 servicios:
- Servicio unificado de reportes
- Servicio de reportes automatizados
- Servicio de reportes especializados (emergencias, profesionales)

---

### 9. **Servicios de Estabilidad** ⚠️ PENDIENTE
- ⚠️ `StabilityProcessor.ts` - **REVISAR**
- ⚠️ `StabilityProcessorService.ts` - **REVISAR**
- ⚠️ `StabilityAnalysisService.ts` - **REVISAR**
- ⚠️ `StabilityEventService.ts` - **REVISAR**
- ⚠️ `StabilityValidationService.ts` - **REVISAR**
- ⚠️ `optimizedStabilityService.ts` - **REVISAR**

**Recomendación**: Consolidar en 1-2 servicios core.

---

### 10. **Servicios de PDF** ⚠️ PENDIENTE
- ✅ `PDFService.ts` - **ACTIVO** (usado en AutomatedReportsService)
- ✅ `PDFExportService.ts` - **ACTIVO** (usado en PDFExportController)

**Recomendación**: Analizar diferencias. Si `PDFExportService` es solo para exportación y `PDFService` es más general, mantener ambos. Si hay solapamiento, consolidar.

---

## ✅ Acciones Completadas

1. ✅ `UsuarioService.ts` marcado como deprecated
2. ✅ `eventDetectorV2.ts` marcado como deprecated
3. ✅ Documento de análisis creado

## 📝 Próximos Pasos Recomendados

1. **Fase 1**: Consolidar servicios de notificaciones (NotificationService + NotificacionService)
2. **Fase 2**: Analizar y consolidar servicios de alertas (7 servicios → 1-2)
3. **Fase 3**: Consolidar servicios de KPIs (15 servicios → 2-3)
4. **Fase 4**: Consolidar servicios de TomTom (4 servicios → 1)
5. **Fase 5**: Consolidar servicios de reportes (6 servicios → 2-3)
6. **Fase 6**: Consolidar servicios de estabilidad (6 servicios → 1-2)

## 🎯 Meta Final

**Servicios objetivo**: 30-40 servicios core bien organizados y documentados.

---

**Nota**: Este documento debe actualizarse conforme se vayan consolidando servicios.
