# 🔍 PLAN DE AUDITORÍA EXHAUSTIVA - DASHBOARD DOBACKSOFT

## CONTEXTO
**Objetivo**: Auditar completamente las páginas del dashboard (Panel de Control, Puntos Negros, Velocidad, Sesiones y Recorridos) como si fuera un desarrollador nuevo sin conocimiento previo del sistema.

**Alcance**: Funcionamiento, rendimiento, reglas de negocio, caché, seguridad, consistencia de datos, manejo de errores, y calidad del código.

---

# FASE 1: RECONOCIMIENTO Y MAPEO

## 1.1 Mapeo de Arquitectura General

### Tareas:
- [ ] **1.1.1** Identificar estructura de carpetas del proyecto
  - `frontend/src/` - Componentes, hooks, servicios, tipos
  - `backend/src/` - Routes, controllers, services, utils
  - Verificar: ¿Sigue convención establecida? ¿Hay archivos fuera de lugar?

- [ ] **1.1.2** Identificar tecnologías y versiones
  - Frontend: React version, TypeScript, UI library (MUI, Tailwind)
  - Backend: Node/Express version, Prisma version, PostgreSQL
  - Mapas: Leaflet, TomTom
  - Verificar: `package.json` de frontend y backend

- [ ] **1.1.3** Documentar endpoints utilizados por cada página
  ```
  Panel de Control → /api/kpis/summary
  Puntos Negros   → /api/hotspots/critical-points, /api/hotspots/ranking
  Velocidad       → /api/speed/violations, /api/speed/critical-zones
  Sesiones        → /api/telemetry-v2/sessions, /api/sessions/timeline
  ```

- [ ] **1.1.4** Identificar tablas de BD utilizadas
  - Session, GpsMeasurement, RotativoMeasurement, StabilityMeasurement
  - stability_events, speed_violations, operational_state_segments
  - Vehicle, Organization, Geofence
  - Verificar: `prisma/schema.prisma`

---

## 1.2 Mapeo de Componentes por Página

### 1.2.1 Panel de Control (KPIsTab)
- [ ] Archivo principal: `frontend/src/components/Dashboard/KPIsTab.tsx`
- [ ] Sub-componentes utilizados
- [ ] Hooks de datos: `useKPIsData`, `useTimeDistribution`
- [ ] Props recibidas y estado interno
- [ ] Gráficas y librerías de visualización

### 1.2.2 Puntos Negros (BlackSpotsTab)
- [ ] Archivo principal: `frontend/src/components/stability/BlackSpotsTab.tsx`
- [ ] Mapa: componente de Leaflet utilizado
- [ ] Clustering: ¿cómo se agrupan los puntos?
- [ ] Hooks de datos: `useBlackSpotsData`
- [ ] Filtros disponibles (severidad, frecuencia, rotativo)

### 1.2.3 Velocidad (SpeedAnalysisTab)
- [ ] Archivo principal: `frontend/src/components/Dashboard/SpeedAnalysisTab.tsx`
- [ ] Mapa de violaciones
- [ ] Tabla de excesos
- [ ] Hooks de datos: `useSpeedData`
- [ ] Clasificación de excesos (grave, moderada, leve)

### 1.2.4 Sesiones y Recorridos (SessionsAndRoutesView)
- [ ] Archivo principal: `frontend/src/components/sessions/SessionsAndRoutesView.tsx`
- [ ] Reproductor: `OperationalTimelinePlayer.tsx`
- [ ] Mapa de ruta: `RouteMapComponent.tsx`
- [ ] Hooks: `useSessionsData`, `useSessionsTimeline`, `useDailyReport`
- [ ] Selector de vehículo y fecha

---

# FASE 2: ANÁLISIS DE FLUJO DE DATOS

## 2.1 Flujo de Subida de Archivos

### Tareas:
- [ ] **2.1.1** Examinar endpoint de subida
  - Archivo: `backend/src/routes/upload.ts` o `unified.ts`
  - ¿Qué validaciones se hacen al archivo?
  - ¿Cómo se detecta el tipo de archivo (GPS, Rotativo, Estabilidad)?

- [ ] **2.1.2** Examinar procesador de archivos
  - Archivo: `backend/src/services/upload/UnifiedFileProcessorV2.ts`
  - Parsers: `RobustGPSParser`, `RobustRotativoParser`, `RobustStabilityParser`
  - ¿Cómo se manejan errores de parsing?
  - ¿Qué pasa con líneas mal formadas?

- [ ] **2.1.3** Examinar detección de sesiones
  - Archivo: `backend/src/services/upload/SessionDetectorV2.ts`
  - ¿Cuál es el criterio para iniciar/terminar una sesión?
  - ¿Qué pasa si hay gaps en los datos?

- [ ] **2.1.4** Examinar correlación temporal
  - Archivo: `backend/src/services/upload/TemporalCorrelator.ts`
  - ¿Cómo se correlacionan archivos de GPS con Rotativo y Estabilidad?
  - ¿Qué tolerancia temporal se usa?

- [ ] **2.1.5** Examinar post-procesamiento
  - Archivo: `backend/src/services/upload/UploadPostProcessor.ts`
  - Generación de `operational_state_segments`
  - Generación de `stability_events`
  - Generación de `speed_violations`
  - ¿En qué orden se ejecutan?

---

## 2.2 Flujo de Consulta de Datos

### 2.2.1 Panel de Control - KPIs
- [ ] **Endpoint**: `GET /api/kpis/summary`
- [ ] **Archivo**: `backend/src/routes/kpis.ts`
- [ ] **Verificar**:
  - ¿De dónde viene cada métrica?
  - Distancia total → ¿GPS con smoothing? ¿matchedDistance?
  - Horas conducción → ¿endTime-startTime? ¿suma de GPS?
  - Eventos estabilidad → ¿query a stability_events?
  - % Rotativo ON → ¿cómo se calcula?
  - Salidas emergencia → ¿transiciones a clave 2?

### 2.2.2 Puntos Negros - Hotspots
- [ ] **Endpoint**: `GET /api/hotspots/critical-points`
- [ ] **Archivo**: `backend/src/routes/hotspots.ts`
- [ ] **Verificar**:
  - ¿Cómo se hace el clustering? ¿PostGIS ST_ClusterDBSCAN?
  - ¿Cuál es el radio de clustering?
  - ¿Cómo se clasifica la severidad del cluster?
  - ¿Qué pasa con eventos sin coordenadas?

### 2.2.3 Velocidad - Violations
- [ ] **Endpoint**: `GET /api/speed/violations`
- [ ] **Archivo**: `backend/src/routes/speedAnalysis.ts`
- [ ] **Verificar**:
  - ¿De dónde vienen los límites de velocidad? ¿BD o TomTom?
  - ¿Cómo se agrupan por episodios?
  - ¿Qué es un "episodio"?
  - ¿Cómo afecta el rotativo ON?
  - ¿Cómo se determina si está en parque?

### 2.2.4 Sesiones - Timeline
- [ ] **Endpoint**: `GET /api/sessions/timeline`
- [ ] **Archivo**: `backend/src/services/TimelineGeneratorService.ts`
- [ ] **Verificar**:
  - ¿Qué datos se cargan? (GPS, Rotativo, Estabilidad, Velocidad)
  - ¿Cómo se determina la clave operativa por punto?
  - ¿Cómo se sincronizan los eventos con el timeline?
  - ¿Qué pasa si no hay datos de rotativo?

---

# FASE 3: REGLAS DE NEGOCIO

## 3.1 Clasificación de Severidad (Estabilidad)

### Tareas:
- [ ] **3.1.1** Verificar umbrales de SI
  - Archivo: `backend/src/utils/severity.ts`
  - GRAVE: SI ≤ 0.20
  - MODERADA: 0.20 < SI ≤ 0.35
  - LEVE: 0.35 < SI ≤ 0.50
  - Sin evento: SI > 0.50

- [ ] **3.1.2** Verificar que se usan los mismos umbrales en:
  - `eventDetector.ts` (generación)
  - `hotspots.ts` (consulta)
  - `UnifiedMetricsService.ts` (KPIs)
  - `TelemetryV2Controller.ts` (daily-summary)

- [ ] **3.1.3** Verificar normalización de SI
  - ¿Qué pasa si SI viene como porcentaje (90 vs 0.90)?
  - ¿Qué pasa si SI viene como fracción pequeña (0.009)?

---

## 3.2 Clasificación de Velocidad

### Tareas:
- [ ] **3.2.1** Verificar umbrales de exceso
  - Archivo: `backend/src/services/speedAnalyzer.ts`
  - GRAVE: exceso > X km/h o > Y%
  - MODERADA: exceso entre A y B
  - LEVE: exceso entre C y D

- [ ] **3.2.2** Verificar fuente de límites de velocidad
  - ¿Se guardan en BD? Tabla `speed_violations.speedLimit`
  - ¿Se consultan a TomTom en tiempo real?
  - ¿Hay caché de límites?

- [ ] **3.2.3** Verificar tolerancia de emergencia
  - ¿Hay tolerancia para vehículos con rotativo ON?
  - Archivo: `backend/src/routes/speedAnalysis.ts`
  - Valor actual: TOLERANCIA_EMERGENCIA = 0

---

## 3.3 Claves Operativas

### Tareas:
- [ ] **3.3.1** Verificar definición de claves
  - Archivo: `backend/src/services/OperationalKeyCalculator.ts`
  - Clave 0: TALLER (dentro de geocerca tipo TALLER)
  - Clave 1: PARQUE (dentro de geocerca tipo PARQUE)
  - Clave 2: EMERGENCIA (fuera + rotativo ON + movimiento)
  - Clave 3: INCENDIO (fuera + rotativo ON + parado)
  - Clave 5: REGRESO (fuera + rotativo OFF)

- [ ] **3.3.2** Verificar detección de geocercas
  - ¿Cómo se determina si un punto está dentro de una geocerca?
  - ¿Se usa PostGIS o cálculo manual?
  - ¿Qué radio se usa para geocercas circulares?

- [ ] **3.3.3** Verificar transiciones de estado
  - ¿Cómo se detecta una "salida de emergencia"?
  - ¿Qué duración mínima tiene un segmento?

---

## 3.4 Cálculo de Distancia

### Tareas:
- [ ] **3.4.1** Verificar método de cálculo
  - Archivo: `backend/src/utils/distanceCalculator.ts`
  - ¿Se usa Haversine?
  - ¿Hay smoothing? ¿Qué alpha?

- [ ] **3.4.2** Verificar consistencia entre endpoints
  - `/api/kpis/summary` → ¿Mismo método?
  - `/api/telemetry-v2/sessions/daily-summary` → ¿Mismo método?
  - Sesión individual → ¿matchedDistance o cálculo GPS?

- [ ] **3.4.3** Verificar filtros de puntos GPS
  - ¿Se filtran puntos fuera de zona (España)?
  - ¿Se filtran saltos grandes (>10km)?
  - ¿Se filtran velocidades irreales (>160 km/h)?

---

# FASE 4: RENDIMIENTO

## 4.1 Análisis de Queries

### Tareas:
- [ ] **4.1.1** Identificar queries N+1
  - Buscar bucles que hacen queries dentro
  - Verificar uso de `include` en Prisma
  - Verificar uso de `Promise.all` para batch

- [ ] **4.1.2** Verificar índices en tablas críticas
  ```sql
  -- Verificar en PostgreSQL:
  SELECT indexname, indexdef FROM pg_indexes WHERE tablename = 'Session';
  SELECT indexname, indexdef FROM pg_indexes WHERE tablename = 'stability_events';
  SELECT indexname, indexdef FROM pg_indexes WHERE tablename = 'GpsMeasurement';
  ```

- [ ] **4.1.3** Verificar uso de límites en queries
  - ¿Hay `take: 10000` o similar en queries de GPS?
  - ¿Qué pasa con sesiones con >100K puntos?

- [ ] **4.1.4** Medir tiempos de respuesta de endpoints
  ```bash
  # Ejemplo con curl
  time curl -s "http://localhost:9998/api/kpis/summary?from=2025-01-01&to=2025-01-31" -H "Authorization: Bearer TOKEN"
  ```

---

## 4.2 Análisis de Caché

### Tareas:
- [ ] **4.2.1** Identificar servicios de caché
  - Archivo: `backend/src/services/CacheService.ts`
  - Tipos: `dashboardCache`, `processingCache`, `mapDataCache`, `aiCache`

- [ ] **4.2.2** Verificar TTL de cada caché
  - ¿Cuánto tiempo se mantienen los datos?
  - ¿Es apropiado para cada tipo de dato?

- [ ] **4.2.3** Verificar invalidación de caché
  - ¿Cuándo se invalida? ¿Tras subida de datos?
  - Archivo: `backend/src/services/CacheService.ts` → `invalidateCachesByOrganization`

- [ ] **4.2.4** Verificar caché en middleware
  - Archivo: `backend/src/middleware/optimization.ts`
  - `unifiedCacheMiddleware` → ¿En qué endpoints se usa?

- [ ] **4.2.5** Verificar caché en frontend (React Query)
  - `staleTime`, `gcTime` en cada hook
  - ¿Son valores apropiados?

---

## 4.3 Análisis de Rendimiento Frontend

### Tareas:
- [ ] **4.3.1** Verificar lazy loading
  - ¿Se usa `React.lazy()` para componentes pesados?
  - ¿Se usa `Suspense` correctamente?

- [ ] **4.3.2** Verificar memoización
  - ¿Se usa `useMemo` para cálculos costosos?
  - ¿Se usa `useCallback` para funciones pasadas como props?
  - ¿Se usa `React.memo` para componentes puros?

- [ ] **4.3.3** Verificar re-renders innecesarios
  - Usar React DevTools Profiler
  - Identificar componentes que re-renderizan frecuentemente

- [ ] **4.3.4** Verificar tamaño de bundle
  - ¿Hay dependencias muy grandes?
  - ¿Se hace tree-shaking correctamente?

---

# FASE 5: SEGURIDAD

## 5.1 Autenticación y Autorización

### Tareas:
- [ ] **5.1.1** Verificar middleware de autenticación
  - Archivo: `backend/src/middleware/auth.ts`
  - ¿Qué método se usa? JWT? Session?
  - ¿Dónde se almacena el token? Cookies? LocalStorage?

- [ ] **5.1.2** Verificar filtro de organización
  - ¿Todos los endpoints filtran por `organizationId`?
  - ¿Es posible acceder a datos de otra organización?
  - Buscar queries sin filtro de organización

- [ ] **5.1.3** Verificar roles
  - ¿Qué roles existen? ADMIN, MANAGER
  - ¿Qué permisos tiene cada rol?
  - ¿Dónde se verifican los permisos?

---

## 5.2 Validación de Entrada

### Tareas:
- [ ] **5.2.1** Verificar validación de parámetros
  - ¿Se validan tipos de parámetros?
  - ¿Se validan rangos de fechas?
  - ¿Se sanitizan strings?

- [ ] **5.2.2** Verificar protección contra inyección SQL
  - ¿Se usan queries parametrizadas?
  - ¿Se usa Prisma correctamente?
  - Buscar uso de `$queryRaw` con strings concatenados

---

# FASE 6: MANEJO DE ERRORES

## 6.1 Backend

### Tareas:
- [ ] **6.1.1** Verificar try-catch en endpoints
  - ¿Todos los endpoints tienen manejo de errores?
  - ¿Se loggean los errores correctamente?
  - ¿Se devuelven mensajes apropiados al cliente?

- [ ] **6.1.2** Verificar manejo de errores en servicios
  - ¿Qué pasa si Prisma falla?
  - ¿Qué pasa si TomTom API falla?
  - ¿Hay reintentos automáticos?

- [ ] **6.1.3** Verificar middleware de error global
  - Archivo: `backend/src/middleware/errorHandler.ts` (si existe)

---

## 6.2 Frontend

### Tareas:
- [ ] **6.2.1** Verificar manejo de errores en hooks
  - ¿Los hooks devuelven estado de error?
  - ¿Se muestra feedback al usuario?

- [ ] **6.2.2** Verificar Error Boundaries
  - ¿Hay componentes ErrorBoundary?
  - ¿Qué pasa si un componente falla?

- [ ] **6.2.3** Verificar estados de carga
  - ¿Se muestra loading mientras se cargan datos?
  - ¿El loading es informativo?

---

# FASE 7: LOGGING Y DEBUGGING

## 7.1 Sistema de Logging

### Tareas:
- [ ] **7.1.1** Verificar configuración de logger
  - Archivo: `backend/src/utils/logger.ts`
  - ¿Qué niveles existen? (info, warn, error, debug)
  - ¿Se escribe a archivo o solo consola?

- [ ] **7.1.2** Verificar uso de logger en lugar de console.log
  - Buscar `console.log` en código de producción
  - Verificar que se usa `logger` en su lugar

- [ ] **7.1.3** Verificar información en logs
  - ¿Se incluye contexto suficiente?
  - ¿Se incluye organizationId, userId, sessionId?

---

## 7.2 Herramientas de Debug

### Tareas:
- [ ] **7.2.1** Identificar endpoints de debug
  - Archivo: `backend/src/routes/debug.ts`
  - ¿Están protegidos? ¿Solo para ADMIN?

- [ ] **7.2.2** Verificar scripts de diagnóstico
  - Carpeta: `scripts/analisis/`
  - ¿Qué scripts existen?
  - ¿Están documentados?

---

# FASE 8: CONSISTENCIA DE DATOS

## 8.1 Verificación Cross-Módulo

### Tareas:
- [ ] **8.1.1** Comparar eventos de estabilidad
  ```
  KPIs → X eventos graves
  Puntos Negros → ¿Mismo X eventos graves?
  Sesiones Timeline → ¿Mismo X eventos graves?
  ```

- [ ] **8.1.2** Comparar distancias
  ```
  KPIs → Y km totales
  Daily-Summary → ¿Mismo Y km?
  Sesión individual → ¿Suma = Y?
  ```

- [ ] **8.1.3** Comparar tiempos operativos
  ```
  KPIs → Z horas en emergencia
  Estados y Tiempos → ¿Mismo Z horas?
  ```

- [ ] **8.1.4** Comparar excesos de velocidad
  ```
  Velocidad → N episodios
  Timeline → ¿Mismos eventos (aunque agrupación diferente)?
  ```

---

## 8.2 Script de Verificación Automática

- [ ] **8.2.1** Crear script que compare métricas entre endpoints
- [ ] **8.2.2** Ejecutar script con datos de prueba
- [ ] **8.2.3** Documentar discrepancias encontradas

---

# FASE 9: PRUEBAS

## 9.1 Tests Existentes

### Tareas:
- [ ] **9.1.1** Identificar tests unitarios
  - Carpeta: `backend/src/__tests__/` o `tests/`
  - ¿Qué cobertura tienen?

- [ ] **9.1.2** Identificar tests de integración
  - ¿Hay tests de endpoints?
  - ¿Hay tests de servicios?

- [ ] **9.1.3** Ejecutar tests existentes
  ```bash
  cd backend && npm test
  cd frontend && npm test
  ```

---

## 9.2 Tests Faltantes

- [ ] **9.2.1** Identificar funciones críticas sin tests
- [ ] **9.2.2** Priorizar tests a crear

---

# FASE 10: DOCUMENTACIÓN

## 10.1 Documentación Existente

### Tareas:
- [ ] **10.1.1** Revisar README.md
- [ ] **10.1.2** Revisar carpeta `docs/`
- [ ] **10.1.3** Revisar comentarios en código
- [ ] **10.1.4** Revisar tipos TypeScript (¿están bien documentados?)

---

## 10.2 Documentación Faltante

- [ ] **10.2.1** Identificar funciones sin documentación
- [ ] **10.2.2** Identificar flujos complejos sin documentar
- [ ] **10.2.3** Crear documentación faltante

---

# FASE 11: EJECUCIÓN PRÁCTICA

## 11.1 Pruebas Manuales

### Tareas:
- [ ] **11.1.1** Probar subida de archivos
  - Subir archivo GPS válido
  - Subir archivo con errores
  - Verificar que se procesan correctamente

- [ ] **11.1.2** Probar Panel de Control
  - Cambiar filtros de fecha
  - Cambiar filtros de vehículo
  - Verificar que los KPIs se actualizan

- [ ] **11.1.3** Probar Puntos Negros
  - Hacer zoom en el mapa
  - Cambiar filtro de severidad
  - Verificar clustering

- [ ] **11.1.4** Probar Velocidad
  - Verificar tabla de excesos
  - Verificar mapa de violaciones
  - Verificar estadísticas

- [ ] **11.1.5** Probar Sesiones y Recorridos
  - Seleccionar un día/vehículo
  - Usar el reproductor
  - Verificar sincronización de datos

---

## 11.2 Pruebas de Carga

- [ ] **11.2.1** Probar con datos de 1 día
- [ ] **11.2.2** Probar con datos de 1 mes
- [ ] **11.2.3** Probar con datos de 1 año
- [ ] **11.2.4** Medir tiempos de respuesta en cada caso

---

# CHECKLIST FINAL

## Entregables de la Auditoría

- [ ] Documento de arquitectura actualizado
- [ ] Lista de inconsistencias encontradas
- [ ] Lista de problemas de rendimiento
- [ ] Lista de problemas de seguridad
- [ ] Lista de tests faltantes
- [ ] Recomendaciones de mejora priorizadas
- [ ] Scripts de verificación de consistencia

---

# ESTIMACIÓN DE TIEMPO

| Fase | Tiempo Estimado |
|------|-----------------|
| 1. Reconocimiento y Mapeo | 4-6 horas |
| 2. Análisis de Flujo de Datos | 6-8 horas |
| 3. Reglas de Negocio | 4-6 horas |
| 4. Rendimiento | 4-6 horas |
| 5. Seguridad | 2-4 horas |
| 6. Manejo de Errores | 2-3 horas |
| 7. Logging y Debugging | 1-2 horas |
| 8. Consistencia de Datos | 4-6 horas |
| 9. Pruebas | 4-6 horas |
| 10. Documentación | 2-4 horas |
| 11. Ejecución Práctica | 4-6 horas |
| **TOTAL** | **37-57 horas** |

---

# PRIORIZACIÓN

## Crítico (Hacer primero)
1. Fase 5: Seguridad (filtros de organización)
2. Fase 8: Consistencia de datos
3. Fase 3: Reglas de negocio

## Alto (Hacer segundo)
4. Fase 2: Análisis de flujo de datos
5. Fase 4: Rendimiento
6. Fase 6: Manejo de errores

## Medio (Hacer tercero)
7. Fase 1: Reconocimiento
8. Fase 11: Ejecución práctica
9. Fase 9: Pruebas

## Bajo (Hacer último)
10. Fase 7: Logging
11. Fase 10: Documentación

