# 📋 Plan de Consolidación de Rutas Backend

## Estado Actual

**Total de archivos de rutas:** ~88 archivos en `backend/src/routes/`

## Objetivo

Reducir a **15-20 módulos consolidados** agrupando funcionalidades relacionadas.

## Estructura Propuesta

### 1. **auth.routes.ts** - Autenticación
- `auth.ts` ✅

### 2. **dashboard.routes.ts** - Dashboard y KPIs
- `dashboard.ts`
- `executiveDashboard.ts`
- `emergencyDashboard.ts`
- `panel.ts`
- `kpis.ts`
- `kpiRoutes.ts`
- `kpis-temp.ts` (eliminar si es temporal)
- `advancedKPI.ts`
- `parkKPI.ts`

### 3. **sessions.routes.ts** - Sesiones y Telemetría
- `telemetry-v2.ts` ✅ (canónico)
- `telemetry.ts` (deprecar)
- `telemetryRoutes.ts` (deprecar)
- `sessionsUpload.ts`
- `sessionMatcher.ts`
- `sessionVerification.ts`

### 4. **events.routes.ts** - Eventos de Estabilidad
- `events.ts`
- `event.ts`
- `event.routes.ts`
- `eventos.ts` (deprecar)
- `stabilityEvents.ts`
- `gestorDeEventos.ts` (deprecar)
- `generateEvents.ts` ✅
- `stability.ts`
- `stabilityFilters.ts`
- `hotspots.ts`

### 5. **upload.routes.ts** - Subida de Archivos
- `upload-unified.ts` ✅ (canónico)
- `upload.ts` (deprecar)
- `upload-simple.ts` (deprecar)
- `massUpload.ts`
- `independentUpload.ts`
- `automaticUpload.ts`
- `uploads.ts` (deprecar)
- `sessionsUpload.ts` (mover a sessions)

### 6. **geofences.routes.ts** - Geocercas
- `geofences.ts` ✅
- `geofencesAPI.ts` (consolidar)
- `geofence-alerts.ts`
- `geofenceRules.ts`
- `realTimeGeofence.ts`
- `geoprocessing.ts`
- `zones.ts` (consolidar)

### 7. **vehicles.routes.ts** - Vehículos
- `vehicles.ts` ✅
- `vehicleRoutes.ts` (consolidar)
- `vehicleData.ts` (consolidar)
- `devices.ts` (consolidar)

### 8. **reports.routes.ts** - Reportes
- `reports.ts`
- `reportRoutes.ts` (consolidar)
- `pdfExport.ts`
- `csvExport.ts`
- `simple-reports.ts`
- `professionalReports.ts`
- `emergencyReports.ts`
- `automatedReports.ts`
- `scheduledReports.ts`
- `webfleetReports.ts`
- `processing-reports.ts`

### 9. **operations.routes.ts** - Operaciones
- `operations.ts` ✅
- `operationalKeys.ts`
- `operationalCosts.ts`
- `operationalEfficiency.ts`
- `mantenimientos.ts`
- `responseTime.ts`

### 10. **alerts.routes.ts** - Alertas
- `alerts.ts` ✅
- `alertEscalation.ts`
- `intelligentAlerts.ts`
- `notificaciones.ts` (consolidar)
- `pushNotifications.ts`

### 11. **processing.routes.ts** - Procesamiento
- `processing.ts` ✅
- `processingTracking.ts`
- `processing-stats.ts`
- `bulkDataProcessor.ts`
- `smartProcessing.ts`
- `dailyProcessing.ts`
- `reprocess.ts`
- `ingestion.ts`

### 12. **ai.routes.ts** - Inteligencia Artificial
- `ai.ts` ✅

### 13. **admin.routes.ts** - Administración
- `admin.ts` ✅
- `admin/migrateOperationalKeys.ts`
- `users.ts`
- `userProfile.ts`
- `organizations.ts`
- `organizationProcessor.ts`

### 14. **geospatial.routes.ts** - Análisis Geoespacial
- `mapRoutes.ts`
- `geocoding.ts`
- `trajectory3d.ts`
- `riskZoneAnalysis.ts`
- `radar.ts`

### 15. **system.routes.ts** - Sistema y Diagnósticos
- `health.ts` ✅
- `systemStatus.ts`
- `diagnostics.ts`
- `observability.ts`
- `cache.ts`
- `test.ts` (solo desarrollo)

### 16. **data.routes.ts** - Datos y Exportación
- `dataRoutes.ts`
- `speedAnalysis.ts`
- `caseStudies.ts`
- `evaluations.ts`

### 17. **training.routes.ts** - Formación (si aplica)
- `students.ts`
- `studentExercises.ts`
- `fireStations.ts`

## Plan de Ejecución

### Fase 1: Consolidar Rutas Críticas (Prioridad Alta)
1. ✅ `telemetry-v2.ts` (ya es canónico)
2. ✅ `upload-unified.ts` (ya es canónico)
3. ✅ `generateEvents.ts` (ya es canónico)
4. Consolidar `dashboard.routes.ts`
5. Consolidar `events.routes.ts`

### Fase 2: Consolidar Rutas Secundarias
6. Consolidar `reports.routes.ts`
7. Consolidar `geofences.routes.ts`
8. Consolidar `vehicles.routes.ts`
9. Consolidar `operations.routes.ts`

### Fase 3: Limpiar y Deprecar
10. Marcar rutas legacy como `@deprecated`
11. Eliminar rutas duplicadas
12. Actualizar imports en frontend

## Notas

- **Rutas canónicas:** Mantener `telemetry-v2.ts`, `upload-unified.ts`, `generateEvents.ts` como referencia
- **Deprecación gradual:** Marcar rutas legacy con `@deprecated` antes de eliminar
- **Tests:** Actualizar tests después de cada consolidación
- **Documentación:** Actualizar `docs/API/openapi.yaml` con nuevos endpoints

## Estado

- ✅ Plan documentado
- ⏳ Pendiente ejecución (requiere refactorización extensa)
