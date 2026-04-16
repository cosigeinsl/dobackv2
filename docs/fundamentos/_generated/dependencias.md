<!-- AUTOGENERADO — no editar a mano. Regenerar con:
     python3 docs/fundamentos/scripts/generate_dependencies.py
     Última regeneración: 2026-04-16 01:48 -->

# Mapa de dependencias del backend — autogenerado

**Fuente:** `backend/src/**/*.ts` (excluyendo tests) · **Commit:** `a039dbfb` · **Generado:** 2026-04-16 01:48

**Totales:** 66 controllers · 253 services · 48 middleware · 124 routes.

Este documento se construye analizando los `import ... from './...'` del código TypeScript, resolviendo solo rutas relativas. No detecta imports de paquetes externos (`@prisma/client`, `express`...) ni dinámicos.

Se utiliza para:
- Detectar controllers con demasiadas dependencias (candidatos a fragmentación)
- Identificar servicios "hub" (muy utilizados → cambios tienen gran impacto)
- Identificar servicios huérfanos (posible código muerto)
- Guiar decisiones de refactor (blast radius)

---

## 1. Controllers con mayor número de dependencias de servicio (potenciales god files)

*Ningún controller supera el umbral de 8 servicios importados directamente.*

---

## 2. Servicios más utilizados (hubs de acoplamiento)

Servicios importados desde el mayor número de otros módulos. Un cambio en estos servicios tiene gran blast radius.

| Servicio | Importado por |
|---|---|
| `redisService` | 14 módulos |
| `RedisPubSubService` | 10 módulos |
| `PostGISGeometryService` | 9 módulos |
| `speedAnalyzer` | 8 módulos |
| `KPICacheService` | 7 módulos |
| `CacheService` | 7 módulos |
| `IngestionService` | 7 módulos |
| `UnifiedFileProcessorV2` | 7 módulos |
| `StabilityEventService` | 6 módulos |
| `OperationalKeyCalculator` | 6 módulos |
| `EventDetectorWithGPS` | 6 módulos |
| `AuditService` | 6 módulos |
| `RobustGPSParser` | 6 módulos |
| `CorrelatedSession` | 6 módulos |
| `VehicleStateTracker` | 5 módulos |
| `NotificationService` | 5 módulos |
| `OrganizationService` | 5 módulos |
| `keyCalculator` | 5 módulos |
| `RobustRotativoParser` | 5 módulos |
| `KPITimelineService` | 5 módulos |

---

## 3. Servicios con mayor acoplamiento hacia fuera

Servicios que importan el mayor número de otros servicios. Candidatos a fragmentación o a introducción de abstracciones (patrón Facade).

| Servicio | Servicios que importa |
|---|---|
| `UnifiedFileProcessorV2` | 14 |
| `SmartDataProcessor` | 11 |
| `KPIsSummaryService` | 7 |
| `ProcessorDataPersistence` | 7 |
| `IngestionProcessor` | 6 |
| `speedAnalyzer` | 6 |
| `IngestionService` | 6 |
| `AutomatedReportsService` | 5 |
| `StabilityAnalysisService` | 5 |
| `RouteProcessorService` | 5 |
| `UploadPostProcessor` | 5 |
| `SessionDetectorV2` | 5 |
| `AutoSessionProcessor` | 4 |
| `AuthService` | 4 |
| `kpiCalculator` | 3 |

---

## 4. Servicios huérfanos (no importados desde ningún otro módulo del backend)

**36 servicios sin consumidores internos detectados.** Posibles causas:
- Se utilizan mediante mecanismos no detectables por imports estáticos (ej. factory, registro dinámico)
- Son código muerto candidato a eliminar
- Se utilizan solo desde tests (que hemos excluido)
- Son entry points invocados por scripts externos

| Servicio huérfano |
|---|
| `ContextualEngine` |
| `DailyMissionAnalyzer` |
| `DataValidationService` |
| `DatabaseService` |
| `EventSnapshotService` |
| `GeocodeCacheService` |
| `ImpactDetector` |
| `OptimalDataProcessor` |
| `ReportQueueService` |
| `SessionDeleteService` |
| `SessionVerificationService` |
| `StabilityProcessorService` |
| `StabilityValidationService` |
| `TemporalCorrelationService` |
| `TimelineGeneratorService` |
| `TomTomSpeedLimitsService` |
| `Trajectory3DService` |
| `UnifiedAlertsService` |
| `UsuarioService` |
| `ValidationService` |
| `CostGuard` |
| `index` |
| `KPIEngine` |
| `index` |
| `index` |
| `KPIsRepository` |
| `MultiSessionDetector` |
| `TrainingLiveService` |
| `riskZoneAnalysisService` |
| `VehicleConfigProvisioner` |
| `tomtomService` |
| `tomtomSpeedService` |
| `RfidUidResolver` |
| `WebfleetDriverResolver` |
| `PostProcessingValidator` |
| `SessionDetector` |

---

## Interpretación

- **Controllers god files** → revisar si sus responsabilidades pueden dividirse por sub-dominio
- **Services hub** → añadir tests de regresión defensivos; cualquier cambio afecta muchos consumidores
- **Services con alto acoplamiento saliente** → evaluar si pueden descomponerse en servicios más pequeños
- **Services huérfanos** → inspeccionar manualmente antes de considerar eliminación (puede ser uso dinámico)

---

*Limitación: el análisis es estático y estructural. No detecta dependencias transitivas completas ni imports dinámicos ni referencias vía strings.*
