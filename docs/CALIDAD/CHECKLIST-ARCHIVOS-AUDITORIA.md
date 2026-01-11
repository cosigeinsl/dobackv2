# 📋 CHECKLIST DE ARCHIVOS - AUDITORÍA DASHBOARD

## ARCHIVOS A REVISAR POR MÓDULO

---

# 🎛️ PANEL DE CONTROL (KPIs)

## Frontend
| Archivo | Qué Verificar | Estado |
|---------|---------------|--------|
| `frontend/src/components/Dashboard/KPIsTab.tsx` | Renderizado de KPIs, gráficas, filtros | ⬜ |
| `frontend/src/components/Dashboard/UnifiedDashboard.tsx` | Contenedor principal, tabs | ⬜ |
| `frontend/src/components/Dashboard/EstadosYTiemposTab.tsx` | Distribución de tiempos operativos | ⬜ |
| `frontend/src/hooks/useUnifiedDataLoader.ts` | Hook `useKPIsData`, `useTimeDistribution` | ⬜ |
| `frontend/src/hooks/useGlobalFilters.ts` | Filtros globales (fecha, vehículo) | ⬜ |
| `frontend/src/utils/kpiTransformers.ts` | Transformación de datos | ⬜ |
| `frontend/src/config/api.ts` | Configuración de endpoints | ⬜ |

## Backend
| Archivo | Qué Verificar | Estado |
|---------|---------------|--------|
| `backend/src/routes/kpis.ts` | Endpoint `/api/kpis/summary`, cálculos | ⬜ |
| `backend/src/routes/operationalKeys.ts` | Endpoint `/api/operational-keys/estados-summary` | ⬜ |
| `backend/src/services/UnifiedMetricsService.ts` | Cálculo unificado de métricas | ⬜ |
| `backend/src/services/KPICacheService.ts` | Caché de KPIs | ⬜ |
| `backend/src/utils/distanceCalculator.ts` | Cálculo de distancia GPS con smoothing | ⬜ |

---

# 🔴 PUNTOS NEGROS (Hotspots)

## Frontend
| Archivo | Qué Verificar | Estado |
|---------|---------------|--------|
| `frontend/src/components/stability/BlackSpotsTab.tsx` | Mapa, ranking, filtros | ⬜ |
| `frontend/src/hooks/useUnifiedDataLoader.ts` | Hook `useBlackSpotsData` | ⬜ |
| `frontend/src/components/maps/ClusterMap.tsx` | Componente de mapa con clusters | ⬜ |

## Backend
| Archivo | Qué Verificar | Estado |
|---------|---------------|--------|
| `backend/src/routes/hotspots.ts` | Endpoints `/api/hotspots/*`, clustering PostGIS | ⬜ |
| `backend/src/utils/severity.ts` | Clasificación de severidad | ⬜ |
| `backend/src/services/eventDetector.ts` | Generación de eventos de estabilidad | ⬜ |

---

# 🚗 VELOCIDAD (Speed Analysis)

## Frontend
| Archivo | Qué Verificar | Estado |
|---------|---------------|--------|
| `frontend/src/components/Dashboard/SpeedAnalysisTab.tsx` | Tabla, mapa, estadísticas | ⬜ |
| `frontend/src/hooks/useUnifiedDataLoader.ts` | Hook `useSpeedData` | ⬜ |
| `frontend/src/utils/kpiTransformers.ts` | `normalizeBackendViolations` | ⬜ |

## Backend
| Archivo | Qué Verificar | Estado |
|---------|---------------|--------|
| `backend/src/routes/speedAnalysis.ts` | Endpoint `/api/speed/violations`, episodios | ⬜ |
| `backend/src/services/speedAnalyzer.ts` | Detección de excesos, agrupación | ⬜ |
| `backend/src/services/TomTomSpeedLimitsService.ts` | API TomTom para límites | ⬜ |

---

# 📍 SESIONES Y RECORRIDOS

## Frontend
| Archivo | Qué Verificar | Estado |
|---------|---------------|--------|
| `frontend/src/components/sessions/SessionsAndRoutesView.tsx` | Vista principal | ⬜ |
| `frontend/src/components/debug/OperationalTimelinePlayer.tsx` | Reproductor | ⬜ |
| `frontend/src/components/debug/TimelineScrubber.tsx` | Barra de scrubbing | ⬜ |
| `frontend/src/components/debug/TimelineControls.tsx` | Controles play/pause | ⬜ |
| `frontend/src/components/debug/RouteMap.tsx` | Mapa en el reproductor | ⬜ |
| `frontend/src/components/maps/RouteMapComponent.tsx` | Mapa de ruta principal | ⬜ |
| `frontend/src/hooks/useUnifiedDataLoader.ts` | Hooks `useSessionsData`, `useSessionsTimeline`, `useDailyReport` | ⬜ |
| `frontend/src/api/telemetry-v2.ts` | API de telemetría | ⬜ |

## Backend
| Archivo | Qué Verificar | Estado |
|---------|---------------|--------|
| `backend/src/controllers/TelemetryV2Controller.ts` | `getSessions`, `getDailySummary` | ⬜ |
| `backend/src/services/TimelineGeneratorService.ts` | Generación de timeline | ⬜ |
| `backend/src/services/DailyMissionAnalyzer.ts` | Análisis de misiones | ⬜ |
| `backend/src/routes/index.ts` | Endpoints `/api/sessions/*` | ⬜ |

---

# 🔄 SUBIDA DE DATOS

## Backend
| Archivo | Qué Verificar | Estado |
|---------|---------------|--------|
| `backend/src/routes/unified.ts` | Endpoint de subida | ⬜ |
| `backend/src/services/upload/UnifiedFileProcessorV2.ts` | Procesador principal | ⬜ |
| `backend/src/services/upload/SessionDetectorV2.ts` | Detección de sesiones | ⬜ |
| `backend/src/services/upload/TemporalCorrelator.ts` | Correlación temporal | ⬜ |
| `backend/src/services/upload/UploadPostProcessor.ts` | Post-procesamiento | ⬜ |
| `backend/src/services/parsers/RobustGPSParser.ts` | Parser GPS | ⬜ |
| `backend/src/services/parsers/RobustRotativoParser.ts` | Parser Rotativo | ⬜ |
| `backend/src/services/parsers/RobustStabilityParser.ts` | Parser Estabilidad | ⬜ |

---

# 🛡️ SEGURIDAD Y AUTENTICACIÓN

| Archivo | Qué Verificar | Estado |
|---------|---------------|--------|
| `backend/src/middleware/auth.ts` | Autenticación JWT | ⬜ |
| `backend/src/middleware/validateOrganization.ts` | Filtro de organización | ⬜ |
| `backend/src/middleware/attachOrg.ts` | Adjuntar orgId a request | ⬜ |
| `frontend/src/hooks/useAuth.ts` | Hook de autenticación | ⬜ |
| `frontend/src/contexts/AuthContext.tsx` | Contexto de auth | ⬜ |

---

# ⚡ CACHÉ Y RENDIMIENTO

| Archivo | Qué Verificar | Estado |
|---------|---------------|--------|
| `backend/src/services/CacheService.ts` | Servicio de caché | ⬜ |
| `backend/src/middleware/optimization.ts` | Middleware de caché | ⬜ |
| `backend/src/services/KPICacheService.ts` | Caché específica de KPIs | ⬜ |

---

# 🗄️ BASE DE DATOS

| Archivo | Qué Verificar | Estado |
|---------|---------------|--------|
| `backend/prisma/schema.prisma` | Modelos, relaciones, índices | ⬜ |
| `backend/src/lib/prisma.ts` | Configuración Prisma | ⬜ |
| `backend/src/utils/db.ts` | Utilidades de BD | ⬜ |

---

# 📝 LOGGING

| Archivo | Qué Verificar | Estado |
|---------|---------------|--------|
| `backend/src/utils/logger.ts` | Configuración logger | ⬜ |
| `frontend/src/utils/logger.ts` | Logger frontend | ⬜ |

---

# 🧪 TESTS

| Archivo/Carpeta | Qué Verificar | Estado |
|-----------------|---------------|--------|
| `backend/src/__tests__/` | Tests unitarios backend | ⬜ |
| `frontend/src/test/` | Tests frontend | ⬜ |
| `scripts/analisis/` | Scripts de verificación | ⬜ |

---

# 📚 DOCUMENTACIÓN

| Archivo | Qué Verificar | Estado |
|---------|---------------|--------|
| `README.md` | Instrucciones generales | ⬜ |
| `docs/MODULOS/dashboard/` | Documentación del dashboard | ⬜ |
| `docs/MODULOS/sesiones-recorridos/` | Documentación de sesiones | ⬜ |
| `docs/API/` | Documentación de API | ⬜ |

---

# RESUMEN DE ARCHIVOS

| Categoría | Cantidad |
|-----------|----------|
| Frontend - Componentes | ~15 |
| Frontend - Hooks | ~5 |
| Frontend - Utils/Config | ~5 |
| Backend - Routes | ~8 |
| Backend - Services | ~15 |
| Backend - Middleware | ~5 |
| Backend - Utils | ~5 |
| Base de Datos | ~3 |
| Tests | ~3 carpetas |
| Documentación | ~5 |
| **TOTAL** | **~70 archivos** |

---

# ORDEN DE REVISIÓN RECOMENDADO

## Día 1: Fundamentos (8h)
1. `schema.prisma` - Entender modelo de datos
2. `auth.ts`, `validateOrganization.ts` - Seguridad
3. `CacheService.ts` - Caché
4. `severity.ts` - Reglas de severidad

## Día 2: Flujo de Subida (8h)
1. `UnifiedFileProcessorV2.ts`
2. `SessionDetectorV2.ts`
3. `TemporalCorrelator.ts`
4. `UploadPostProcessor.ts`
5. `eventDetector.ts`

## Día 3: Panel de Control (8h)
1. `kpis.ts` (backend)
2. `KPIsTab.tsx` (frontend)
3. `useKPIsData` (hook)
4. `distanceCalculator.ts`

## Día 4: Puntos Negros + Velocidad (8h)
1. `hotspots.ts` (backend)
2. `BlackSpotsTab.tsx` (frontend)
3. `speedAnalysis.ts` (backend)
4. `SpeedAnalysisTab.tsx` (frontend)

## Día 5: Sesiones y Reproductor (8h)
1. `TelemetryV2Controller.ts`
2. `TimelineGeneratorService.ts`
3. `SessionsAndRoutesView.tsx`
4. `OperationalTimelinePlayer.tsx`

## Día 6: Verificación y Documentación (8h)
1. Scripts de verificación de consistencia
2. Pruebas manuales
3. Documentación de hallazgos

