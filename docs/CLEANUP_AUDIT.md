# DobackSoft V3 - Cleanup Audit

**Fecha de auditoría:** 2026-03-22  
**Alcance:** backend/src/ (128 archivos de servicios, utils, routes, controllers)

---

## 1. DUPLICATED CODE

### 1.1 Haversine Distance (Found 30+ instances)

La fórmula de Haversine aparece implementada en múltiples lugares con variaciones menores:

| File | Line | Function | Notes |
|------|------|----------|-------|
| `src/utils/kpisTime.ts` | 153 | `haversineDistance()` | Retorna metros |
| `src/services/parsers/gpsUtils.ts` | 21 | `haversineDistance()` | Retorna metros |
| `src/utils/distanceCalculator.ts` | 58 | `haversineKm()` | Retorna km |
| `src/services/speedAnalyzer.ts` | 560 | `haversineKm()` | Retorna km |
| `src/services/kpiCalculator.ts` | 55 | `haversineDistance()` | Retorna metros |
| `src/services/geoprocessing/OSRMService.ts` | 203 | `haversineDistance()` (private) | Retorna metros |
| `src/services/keyCalculatorBackup.ts` | 11 | `haversineDistance()` | Retorna metros |
| `src/services/emergencyDetector.ts` | 9 | Import from kpiCalculator | Usa la función |
| `src/services/TimelineGeneratorService.ts` | 14 | Import from gpsUtils | Usa la función |
| `src/services/WebfleetStyleReportService.ts` | 564 | `haversineDistance()` (private) | Retorna metros |
| `src/services/StabilityEventService.ts` | 2,526 | `haversine()` from npm package | Librería externa |
| `src/services/PDFExportService.ts` | 2131 | `haversineDistance()` (private) | Retorna metros |
| `src/services/UnifiedMetricsService.ts` | 198 | `haversineDistanceKm()` | Retorna km |
| `src/services/OperationalKeyCalculator.ts` | 19,473,682 | Import from gpsUtils | Usa la función |
| `src/services/KPIsCalculatorService.ts` | 320 | `haversineKm()` (inline) | Función anónima |
| `src/services/KPICalculationService.ts` | 548 | `haversineDistance()` (static private) | Retorna metros |
| `src/services/FormacionReportService.ts` | 716 | `haversineDistance()` (static private) | Retorna metros |
| `src/services/DailyMissionAnalyzer.ts` | 1053 | `haversine()` (private) | Retorna metros |
| `src/services/CorridorEngine.ts` | 147 | `haversineM()` (inline) | Función anónima |
| `src/routes/modules/sessions.routes.ts` | 46 | `haversineDistance()` | Función local |
| **Scripts de auditoría (15+ archivos)** | Various | `haversineDistance/haversineKm` | Scripts one-off |

**PROBLEMA:** Cada archivo tiene su propia implementación o copia de la fórmula. No existe una función canónica unificada.

**SOLUCIÓN RECOMENDADA:** Crear `src/utils/geo.ts` con función unificada:
```typescript
export function calculateDistance(lat1: number, lon1: number, lat2: number, lon2: number, unit: 'm' | 'km' = 'm'): number
```

### 1.2 GPS Validation Functions (Found 8+ instances)

Validaciones de coordenadas hardcodeadas dispersas por el codebase:

| File | Function | Hardcoded Values |
|------|----------|------------------|
| `src/services/parsers/gpsUtils.ts` | `isValidCoordinate()` | lat: -90 a 90, lon: -180 a 180 |
| `src/services/parsers/gpsUtils.ts` | `isInSpain()` | lat: 36-44, lon: -10 a 5 |
| `src/services/parsers/RobustGPSParser.ts` | Inline validation | lat: 36-44, lon: -10 a 5 |
| `src/services/kpiCalculator.ts` | Inline validation | lat > 40.15, lat < 40.80, lon > -4.10, lon < -3.30 (Madrid) |
| `src/utils/distanceCalculator.ts` | Inline validation | lat: 40.15-40.80, lon: -4.10 a -3.30 (Madrid) |
| `src/services/DailyMissionAnalyzer.ts` | `isValidCoordinate()` / `isCoordinateInSpain()` | lat: 36-44, lon: -10 a 5 |
| `src/routes/modules/sessions.routes.ts` | `isValidCoordinate()` | Validación básica |
| `src/services/DataCorrelationService.ts` | Inline validation | g.longitude > -5 && g.longitude < -1 (rango estricto) |
| `src/services/debug/RouteBuilder.ts` | Inline validation | lon >= -10 && lon <= 5 |

**INCONSISTENCIA:** 
- Algunos usan rango España (36-44, -10 a 5)
- Otros usan rango Madrid específico (40.15-40.80, -4.10 a -3.30)
- Others use "rango estricto" (-5 a -1) para la Comunidad de Madrid

### 1.3 SIF Calculation (Found 2 instances)

| File | Lines | Notes |
|------|-------|-------|
| `src/utils/sifCalculator.ts` | 52-84 | Función principal `calculateSIF()` |
| `src/services/parsers/RobustStabilityParser.ts` | 214, 318, 570 | Llama directamente a calculateSIF |

**PROBLEMA:** La función está en utils/parsers, pero se usa correctamente. No hay duplicación real.

---

## 2. HARDCODED VALUES

### 2.1 GPS Validations (Coordinate Bounds)

| File | Line | Value | Should be |
|------|------|-------|-----------|
| `src/services/parsers/gpsUtils.ts` | 58 | `lat >= 36 && lat <= 44 && lon >= -10 && lon <= 5` | Config: SPAIN_BOUNDS |
| `src/services/parsers/RobustGPSParser.ts` | 477, 487 | `lat < 36 \|\| lat > 44`, `lon < -10 \|\| lon > 5` | Config: SPAIN_BOUNDS |
| `src/services/kpiCalculator.ts` | 147-172 | `lat > 40.15 && lat < 40.80 && lon > -4.10 && lon < -3.30` | Config: MADRID_BOUNDS |
| `src/utils/distanceCalculator.ts` | 109-112 | `minLat=40.15, maxLat=40.80, minLon=-4.10, maxLon=-3.30` | Config: MADRID_BOUNDS |
| `src/services/speedAnalyzer.ts` | 567 | `velocidadMaximaRazonable = 69.4` (250 km/h) | Config: MAX_REASONABLE_SPEED_MS |
| `src/routes/modules/sessions.routes.ts` | 665 | `isValidCoordinate` function | Config |
| `src/services/upload/UnifiedFileProcessorV2.ts` | 2580-2581 | `longitude < -10 \|\| longitude > 5` | Config: SPAIN_BOUNDS |
| `src/services/upload/UploadPostProcessor.ts` | 409-410 | `longitude < -10 \|\| longitude > 5` | Config: SPAIN_BOUNDS |
| `src/services/DataCorrelationService.ts` | 552, 624, 633 | Diferentes rangos (-10 a 5 vs -5 a -1) | Config con constantes |
| `src/scripts/verificacion-critica-gps-rotativo.ts` | 83, 121, 133 | `lat > 35 && lat < 45 && lon > -5 && lon < -1` | Config |
| `src/scripts/test-filtro-gps-mejorado.ts` | 38, 57 | `lat > 35 && lat < 45 && lon > -5 && lon < -1` | Config |

### 2.2 SI/SIF Thresholds

| File | Line | Value | Context |
|------|------|-------|---------|
| `src/utils/sifCalculator.ts` | 17, 90, 93 | `SIF < 0.17` | Riesgo crítico de vuelco frontal |
| `src/utils/severity.ts` | 8-10, 38-40 | `0.35 = MODERADA_MAX`, `0.50 = LEVE_MAX` | Clasificación de eventos |
| `src/utils/eventTypePrioritizer.ts` | 47, 50, 74 | `SI < 0.17`, `SI < 0.30` | Priorización de eventos |
| `src/routes/modules/sessions.routes.ts` | 517 | `si <= 0.35` | Severity assignment |

### 2.3 Speed Limits (Various contexts)

| File | Line | Value | Context |
|------|------|-------|---------|
| `src/utils/distanceCalculator.ts` | 115 | `maxReasonableSpeedKmh = 160` | Filtrado rebotes GPS |
| `src/services/speedAnalyzer.ts` | 588-595 | Multiple checks | Validación de límites plausibles |
| `src/services/speedAnalyzer.ts` | 602-618 | `limit === 20` special handling | 20 km/h rules |
| Various scripts | Multiple | `100m`, `200 km/h` as jump thresholds | Filtrado de saltos GPS |

### 2.4 Other Hardcoded Values

| File | Line | Value | Should be |
|------|------|-------|-----------|
| `src/services/kpiCalculator.ts` | 40-45 | `ROTATIVO_SAMPLE_INTERVAL = 15`, `MAX_JUMP_METERS = 100`, `MIN_GPS_SATELLITES = 4` | Config |
| `src/utils/distanceCalculator.ts` | 108, 114-115 | `smoothingAlpha = 0.3`, `maxJumpKm = 10` | Config |
| `src/utils/kpisTime.ts` | 14, 20-25 | `KPI_CONTINUITY_TTL_SECONDS = 7200`, various `KPI_KEY_TTLS` | Config |
| `src/services/parsers/RobustGPSParser.ts` | 567 | `velocidadMaximaRazonable = 69.4` m/s | Config |

---

## 3. DEAD CODE

### 3.1 Deprecated Files/Functions (标记为 deprecated pero aún referenciados)

| File | Status | Notes |
|------|--------|-------|
| `src/services/UsuarioService.ts` | DEPRECATED | Marcado como legacy, no usar |
| `src/services/eventDetector.ts` | DEPRECATED | Legacy, redirigir a EventDetectorWithGPS |
| `src/services/eventDetectorV2.ts` | DEPRECATED | No usado |
| `src/services/AutomaticDataUploadService.ts` | DEPRECATED | Usar IngestionService |
| `src/services/GeocodeCacheService.ts` | DEPRECATED | Usar UnifiedCacheService |
| `src/services/AICacheService.ts` | DEPRECATED | Usar UnifiedCacheService |
| `src/services/CacheService.ts` | DEPRECATED | Funciones redirigen a UnifiedCacheService |
| `src/routes/upload.ts` | DEPRECATED | Usar /api/upload-unified/unified |
| `src/routes/upload-simple.ts` | DEPRECATED | Usar procesamiento completo |
| `src/routes/dashboard.ts` | DEPRECATED | No usado por frontend actual |
| `src/routes/automaticUpload.ts` | DEPRECATED | Usar /api/ingestion |
| `src/middleware/validateOrganization.ts` | DEPRECATED | Usar requireOrg |
| `src/middleware/attachOrg.ts` | DEPRECATED | Usar requireOrg |
| `src/middleware/optimization.ts` | DEPRECATED | Usar unifiedCacheMiddleware |
| `src/routes/speedAnalysis.ts` | Lines 1759, 1773 | Endpoints legacy no usados |

### 3.2 KeyCalculator Backup

| File | Still Used? | Notes |
|------|-------------|-------|
| `src/services/keyCalculator.ts` | YES | Principal |
| `src/services/keyCalculatorBackup.ts` | YES | Usado en scripts y routes |

**PROBLEMA:** Ambos archivos están en uso activo. keyCalculatorBackup parece ser una versión alternativa para cálculos offline.

### 3.3 Unused Imports (Possibles)

Buscar `import` sin usar requiere análisis más profundo con TypeScript. Esta lista muestra archivos con múltiples imports que podrían no usarse todos:

- `src/services/kpiCalculator.ts` - 31 líneas de imports
- `src/services/kpis/KPIsSummaryService.ts` - 22 líneas de imports  
- `src/routes/debug.ts` - 50+ imports
- `src/services/DailyMissionAnalyzer.ts` - 30+ imports

### 3.4 TODO Comments (145 found)

Cantidad de TODOs por categoría:
- Funcionalidad incompleta: ~60
- Configuración/Valores hardcoded: ~30
- Optimización/Mejora de performance: ~25
- Migración/Limpieza de legacy: ~20
- Otros: ~10

---

## 4. INCONSISTENCIAS

### 4.1 GPS Coordinate Validation - Multiple Standards

**PROBLEMA CRÍTICO:** El proyecto usa diferentes estándares de validación de coordenadas:

1. **Rango España completo:** lat: 36-44, lon: -10 a 5
2. **Rango Madrid estricto:** lat: 40.15-40.80, lon: -4.10 a -3.30  
3. **Rango Comunidad Madrid:** lat: 35-45, lon: -5 a -1 (scripts)
4. **Rango estricto para correlación:** lon: -5 a -1 (DataCorrelationService)

**Archivos afectados:** ~15 archivos con validaciones inconsistentes.

### 4.2 Distance Units - Inconsistent Return Types

| Function | Returns | Should Return |
|----------|---------|---------------|
| `utils/kpisTime.ts:haversineDistance` | metros (6371000) | metros |
| `services/parsers/gpsUtils.ts:haversineDistance` | metros (6371*1000) | metros |
| `utils/distanceCalculator.ts:haversineKm` | km | km |
| `services/speedAnalyzer.ts:haversineKm` | km (6371) | km |
| `services/kpiCalculator.ts:haversineDistance` | metros (6371000) | metros |
| Various inline implementations | Mixto | Estandarizar |

**PROBLEMA:** Algunos usan radio 6371 km (retornando km), otros multiplican por 1000 (retornando metros). Posibles bugs sutiles.

### 4.3 Event Severity Classification

Múltiples implementaciones de clasificación de severidad:
- `utils/severity.ts` - Clasificación principal (MODERADA_MAX: 0.35, LEVE_MAX: 0.50)
- `utils/eventTypePrioritizer.ts` - Priorización con umbrales diferentes (0.17, 0.30)
- `services/StabilityEventService.ts` - Clasificación M3
- `routes/modules/sessions.routes.ts` - Clasificación inline (si <= 0.35)

### 4.4 Multiple Parsers with Overlapping Logic

- `src/services/parsers/RobustGPSParser.ts`
- `src/services/parsers/RobustStabilityParser.ts`
- `src/services/parsers/RobustRotativoParser.ts`
- `src/services/parsers/MultiSessionDetector.ts`

Cada parser tiene lógica de validación independiente (GPS bounds, satellite counts, etc.) duplicada.

---

## 5. RECOMMENDED CLEANUP PLAN

### Phase 1: Critical (Do First)

1. **Crear `src/config/geoBounds.ts`** - Centralizar coordenadas hardcodeadas
   ```typescript
   export const SPAIN_BOUNDS = { minLat: 36, maxLat: 44, minLon: -10, maxLon: 5 };
   export const MADRID_BOUNDS = { minLat: 40.15, maxLat: 40.80, minLon: -4.10, maxLon: -3.30 };
   export const COMUNITY_MADRID_BOUNDS = { minLat: 35, maxLat: 45, minLon: -5, maxLon: -1 };
   ```

2. **Crear `src/utils/geo.ts`** - Función Haversine canónica
   ```typescript
   export function calculateDistance(lat1, lon1, lat2, lon2, unit: 'm' | 'km' = 'm'): number
   ```

3. **Crear `src/config/thresholds.ts`** - Centralizar umbrales SI/SIF
   ```typescript
   export const SIF_CRITICAL_THRESHOLD = 0.17;
   export const SEVERITY_MODERADA_MAX = 0.35;
   export const SEVERITY_LEVE_MAX = 0.50;
   ```

4. **Actualizar los 15+ archivos** que usan GPS validation hardcoded para usar los nuevos configs.

### Phase 2: Important

1. **Consolidar imports de Haversine** - Unificar todos los archivos para importar desde `utils/geo.ts`

2. **Limpiar código deprecated** - Marcar claramente qué archivos pueden eliminarse después de verificación:
   - `UsuarioService.ts` → ¿ya migrate a UserService?
   - `eventDetector.ts` → ¿ya migrate a EventDetectorWithGPS?
   - `eventDetectorV2.ts` → ¿se puede eliminar?

3. **Verificar uso de keyCalculatorBackup** - Si es realmente necesario o puede eliminarse

4. **Consolidar validación de severidad** - Unificar clasificación de eventos

### Phase 3: Nice to Have

1. **Documentar TODOs pendientes** - Crear tickets en lugar de comentarios

2. **Eliminar scripts de auditoría uno-off** - Muchos parecen ser para debugging específico

3. **Consolidar parsers** - Extraer validación GPS/Coordenadas a utilities compartidas

---

## 6. FILES TO MODIFY

### Priority 1 - Create New Config Files

| File | Action | Notes |
|------|--------|-------|
| `src/config/geoBounds.ts` | CREATE | España/Madrid bounds constants |
| `src/config/thresholds.ts` | CREATE | SI/SIF thresholds |
| `src/utils/geo.ts` | CREATE | Unified haversine function |

### Priority 2 - Update to Use New Configs

| File | Changes | Lines |
|------|---------|-------|
| `src/services/parsers/gpsUtils.ts` | Import from geoBounds | 50-60 |
| `src/services/parsers/RobustGPSParser.ts` | Import from geoBounds | 477, 487 |
| `src/services/kpiCalculator.ts` | Import from geoBounds | 147-172 |
| `src/utils/distanceCalculator.ts` | Import from geoBounds + thresholds | 109-115 |
| `src/services/speedAnalyzer.ts` | Import from geoBounds + thresholds | 560-570 |
| `src/services/DailyMissionAnalyzer.ts` | Import from geoBounds | 1041-1050 |
| `src/routes/modules/sessions.routes.ts` | Import from geoBounds | 665 |
| `src/services/upload/UnifiedFileProcessorV2.ts` | Import from geoBounds | 2580-2581 |
| `src/services/upload/UploadPostProcessor.ts` | Import from geoBounds | 409-410 |
| `src/services/DataCorrelationService.ts` | Import from geoBounds | 552, 624 |
| `src/utils/severity.ts` | Import from thresholds | 38-40 |
| `src/utils/eventTypePrioritizer.ts` | Import from thresholds | 47, 50, 74 |
| `src/utils/sifCalculator.ts` | Import from thresholds | 17, 93 |
| `src/routes/modules/sessions.routes.ts` | Import from thresholds | 517 |

### Priority 3 - Haversine Consolidation

| File | Changes |
|------|---------|
| `src/utils/kpisTime.ts` | Re-export from utils/geo.ts |
| `src/utils/distanceCalculator.ts` | Import from utils/geo.ts |
| `src/services/speedAnalyzer.ts` | Import from utils/geo.ts |
| `src/services/kpiCalculator.ts` | Import from utils/geo.ts |
| `src/services/geoprocessing/OSRMService.ts` | Import from utils/geo.ts |
| `src/services/keyCalculatorBackup.ts` | Import from utils/geo.ts |
| `src/services/WebfleetStyleReportService.ts` | Import from utils/geo.ts |
| `src/services/PDFExportService.ts` | Import from utils/geo.ts |
| `src/services/UnifiedMetricsService.ts` | Import from utils/geo.ts |
| `src/services/KPICalculationService.ts` | Import from utils/geo.ts |
| `src/services/FormacionReportService.ts` | Import from utils/geo.ts |
| `src/services/DailyMissionAnalyzer.ts` | Import from utils/geo.ts |
| `src/services/CorridorEngine.ts` | Import from utils/geo.ts |

### Priority 4 - Deprecated Code (Requiere Análisis Adicional)

| File | Recommended Action |
|------|-------------------|
| `src/services/UsuarioService.ts` | Verificar uso y eliminar si no hay referencias |
| `src/services/eventDetector.ts` | Verificar uso y migrar a EventDetectorWithGPS |
| `src/services/eventDetectorV2.ts` | Eliminar si no hay referencias |
| `src/services/AutomaticDataUploadService.ts` | Eliminar, usar IngestionService |
| `src/services/GeocodeCacheService.ts` | Eliminar, usar UnifiedCacheService |
| `src/services/AICacheService.ts` | Eliminar, usar UnifiedCacheService |
| `src/services/CacheService.ts` | Mantener solo retrocompatibilidad, limpiar después |
| `src/routes/upload.ts` | Eliminar, usar nuevas rutas |
| `src/routes/upload-simple.ts` | Eliminar |
| `src/routes/dashboard.ts` | Eliminar si no usado |
| `src/routes/automaticUpload.ts` | Eliminar |
| `src/middleware/validateOrganization.ts` | Eliminar |
| `src/middleware/attachOrg.ts` | Eliminar |
| `src/middleware/optimization.ts` | Eliminar |

---

## Summary

- **Duplicated Haversine:** 30+ implementations → need 1 canonical function
- **Hardcoded GPS bounds:** ~15 files with inconsistent values → need centralized config
- **Hardcoded thresholds:** SI/SIF scattered → need centralized config  
- **Deprecated code:** 14+ marked as deprecated → need cleanup after verification
- **TODO comments:** 145 → need tracking in project management

**Estimated effort:** 
- Phase 1: 2-3 hours (create configs, update critical files)
- Phase 2: 3-4 hours (consolidate imports, verify deprecated)
- Phase 3: 2-3 hours (cleanup, documentation)

Total: ~8-10 hours de trabajo de refactorización.
