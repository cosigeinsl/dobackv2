# 📚 Documentación Completa de Aplicación Unificada - DobackSoft

**Fecha:** 2026-01-23  
**Versión:** 1.0  
**Objetivo:** Documentar completamente la aplicación como una unidad funcional

---

## 📋 Índice

1. [Módulos Visibles al Usuario](#módulos-visibles-al-usuario)
2. [Flujos Completos](#flujos-completos)
3. [Sistema de Filtros](#sistema-de-filtros)
4. [Endpoints por Módulo](#endpoints-por-módulo)
5. [Plantillas y Exportación](#plantillas-y-exportación)
6. [Análisis de Integración](#análisis-de-integración)
7. [Problemas Identificados y Soluciones](#problemas-identificados-y-soluciones)

---

## 🎯 Módulos Visibles al Usuario

### 1. Panel de Control (Dashboard)

**Ruta:** `/dashboard` o `/dashboard/panel`  
**Componente Principal:** `frontend/src/pages/UnifiedDashboard.tsx`  
**Componente de KPIs:** `frontend/src/components/kpi/NewExecutiveKPIDashboard.tsx`

#### Elementos Visibles

- **KPIs Estratégicos:**
  - Disponibilidad de flota
  - Tiempos de operación
  - Tiempo con rotativo encendido
  - Número de incidencias
  - Kilómetros recorridos
  - Costes operacionales

- **Modo TV Wall:**
  - Activación automática
  - KPIs grandes y visuales
  - Sin menús ni distracciones
  - Rotación automática

- **Visualizaciones:**
  - Gráficas de tendencias
  - Alertas destacadas
  - Mapa de eventos
  - Estado de mantenimiento

#### Endpoints Utilizados

- `GET /api/kpis/summary` - Resumen de KPIs
- `GET /api/dashboard/metrics` - Métricas generales
- `GET /api/kpis/calculate` - Cálculo de KPIs
- `GET /api/kpis/operational` - KPIs operacionales

#### Filtros Aplicados

- **Globales:**
  - Vehículos (múltiple selección)
  - Rango de fechas (startDate, endDate)
  - Organización (automático desde usuario)

- **Locales:**
  - Ninguno (usa solo filtros globales)

#### Estado Actual

✅ **Funcional** - Integrado con filtros globales

---

### 2. Puntos Negros (Black Spots)

**Ruta:** `/dashboard/puntos-negros` o Tab 1/2 del Dashboard  
**Componente:** `frontend/src/components/stability/BlackSpotsTab.tsx`  
**Backend:** `backend/src/routes/hotspots.ts`

#### Elementos Visibles

- **Mapa Interactivo:**
  - Clustering de eventos por proximidad geográfica
  - Colores según severidad dominante (rojo/naranja/amarillo)
  - Popups informativos en clusters
  - Tooltips con información de eventos

- **Ranking de Zonas Críticas:**
  - Lista ordenada por frecuencia de eventos
  - Estadísticas por severidad
  - Click para centrar mapa en zona

- **Estadísticas:**
  - Total de clusters
  - Total de eventos
  - Eventos por severidad (grave, moderada, leve)
  - Eventos sin coordenadas (información adicional)

- **Filtros:**
  - Severidad (all, grave, moderada, leve)
  - Estado rotativo (all, on, off)
  - Dirección de giro (all, derecha, izquierda, frontal)
  - Tipo de evento (all, CURVA, FRENADA, ACELERACION, VUELCO)

#### Endpoints Utilizados

- `GET /api/hotspots/critical-points` - Clusters de eventos
  - Parámetros: `organizationId`, `vehicleIds[]`, `startDate`, `endDate`, `severity`, `rotativoOn`, `clusterRadius`, `mode`, `turnDirection`, `eventType`
  - Respuesta: `{ clusters: Cluster[], ranking: Ranking[], statistics: Statistics, totals: Totals }`

- `GET /api/hotspots/ranking` - Ranking de zonas críticas
  - Mismos parámetros que critical-points
  - Respuesta: `Ranking[]`

#### Filtros Aplicados

- **Globales:**
  - Vehículos (múltiple)
  - Rango de fechas
  - Organización

- **Locales:**
  - Severidad
  - Rotativo
  - Dirección de giro
  - Tipo de evento
  - Radio de clustering (fijo: 30m)
  - Modo (fijo: cluster)

#### Estado Actual

✅ **Funcional** - Integrado con filtros globales y locales

---

### 3. Velocidad (Speed Analysis)

**Ruta:** `/dashboard/velocidad` o Tab 2/3 del Dashboard  
**Componente:** `frontend/src/components/speed/SpeedAnalysisTab.tsx`  
**Backend:** `backend/src/routes/speedAnalysis.ts`

#### Elementos Visibles

- **Análisis de Violaciones:**
  - Clasificación DGT (leve/grave/moderada)
  - Exceso de velocidad por encima del límite
  - Justificación de excesos (emergencias)

- **Mapa con Trazas GPS:**
  - Puntos coloreados según tipo de violación
  - Popups con detalles de violación
  - Trazado de ruta completa

- **Ranking de Zonas Críticas:**
  - Tramos con mayor concentración de violaciones
  - Estadísticas por tipo de vía
  - Click para centrar mapa

- **Estadísticas Detalladas:**
  - Total de violaciones
  - Violaciones por tipo (grave, moderada, leve)
  - Velocidad máxima y promedio
  - Exceso promedio
  - Violaciones con/sin rotativo

- **Filtros:**
  - Rotativo (all, on, off)
  - Tipo de violación (all, grave, moderada, leve)
  - Tipo de vía (all, AUTOPISTA_AUTOVIA, etc.)

#### Endpoints Utilizados

- `GET /api/speed-analysis/violations` - Lista de violaciones
  - Parámetros: `organizationId`, `vehicleIds[]`, `startDate`, `endDate`, `rotativoOn`, `violationType`, `roadType`
  - Respuesta: `SpeedViolation[]`

- `GET /api/speed-analysis/critical-zones` - Zonas críticas
  - Mismos parámetros
  - Respuesta: `CriticalZone[]`

- `GET /api/speed-analysis/stats` - Estadísticas
  - Mismos parámetros
  - Respuesta: `{ total, graves, moderadas, leves, withRotativo, withoutRotativo, avgSpeedExcess }`

- `GET /api/speed-analysis/summary` - Resumen
  - Mismos parámetros
  - Respuesta: `Summary`

#### Filtros Aplicados

- **Globales:**
  - Vehículos (múltiple)
  - Rango de fechas
  - Organización

- **Locales:**
  - Rotativo
  - Tipo de violación
  - Tipo de vía

#### Estado Actual

✅ **Funcional** - Integrado con filtros globales y locales

---

### 4. Visor Operativo (Dashboard)

**Ruta:** `/dashboard/sesiones` o Tab 4/5 del Dashboard  
**Componente:** `frontend/src/components/sessions/SessionsAndRoutesView.tsx`

#### Elementos Visibles

- **Selector de Sesión:**
  - Lista de vehículos
  - Selector de fecha
  - Lista de sesiones del día seleccionado

- **Mapa GPS:**
  - Ruta completa de la sesión
  - Eventos sincronizados con la ruta
  - Marcadores de eventos de estabilidad y velocidad

- **Timeline Interactivo:**
  - Navegación por puntos GPS
  - Sincronización con mapa
  - Información de eventos en tiempo

- **Métricas Operativas:**
  - Duración total
  - Distancia recorrida
  - Velocidad promedio y máxima
  - Número de eventos

#### Endpoints Utilizados

- `GET /api/telemetry-v2/sessions` - Listar sesiones
  - Parámetros: `organizationId`, `vehicleId`, `startDate`, `endDate`, `page`, `limit`
  - Respuesta: `{ sessions: Session[], total: number, page: number, limit: number }`

- `GET /api/telemetry-v2/sessions/:id/route` - Ruta GPS completa
  - Respuesta: `GpsPoint[]`

- `GET /api/telemetry-v2/sessions/:id/route/overview` - Ruta simplificada (500-2000 puntos)
  - Respuesta: `GpsPoint[]`

- `GET /api/telemetry-v2/sessions/:id/route/range` - Ruta por ventana temporal
  - Parámetros: `from`, `to`
  - Respuesta: `GpsPoint[]`

- `GET /api/telemetry-v2/sessions/:id/events` - Eventos de sesión
  - Respuesta: `{ stabilityEvents: StabilityEvent[], speedViolations: SpeedViolation[] }`

#### Filtros Aplicados

- **Globales:**
  - Vehículo (único)
  - Fecha (única)
  - Organización

- **Locales:**
  - Ninguno (usa solo filtros globales)

#### Estado Actual

⚠️ **Parcial** - Visor operativo en formación separado del principal

---

### 5. Formación - Visor Operativo

**Ruta:** `/formacion/visor`  
**Componente:** `frontend/src/pages/formacion/VisorOperativoPage.tsx`  
**Componente Timeline:** `frontend/src/components/formacion/DualTimelineViewer.tsx`

#### Elementos Visibles

- **Timeline con Reproducción:**
  - Controles de play/pause
  - Velocidad de reproducción ajustable
  - Navegación por timeline
  - Sincronización con mapa

- **Mapa GPS en Tiempo Real:**
  - Ruta animada según reproducción
  - Posición actual del vehículo
  - Eventos visibles según tiempo actual

- **Métricas Operativas:**
  - Actualización en tiempo real
  - Velocidad actual
  - Aceleración
  - Distancia recorrida

- **Visualización 3D (HUD):**
  - Roll, pitch, yaw del vehículo
  - Indicadores de estabilidad
  - Visualización flotante

#### Endpoints Utilizados

- Mismos que Visor Operativo (Dashboard)
- `GET /api/telemetry-v2/sessions/:id/timeline` - Timeline completo
  - Respuesta: `{ timeline: TimelinePoint[], stabilityEvents: StabilityEvent[], metrics: Metrics }`

#### Filtros Aplicados

- **Globales:**
  - Vehículo (único)
  - Fecha (única)
  - Organización

- **Locales:**
  - Ninguno

#### Estado Actual

✅ **Funcional** pero separado del visor principal

---

### 6. Formación - Casos de Estudio

**Ruta:** `/formacion/casos-estudio`  
**Componente:** `frontend/src/pages/formacion/CasosEstudioPage.tsx`  
**Modal Guardar:** `frontend/src/components/formacion/SaveCaseStudyModal.tsx`  
**Backend:** `backend/src/routes/caseStudies.ts`

#### Elementos Visibles

- **Biblioteca de Casos:**
  - Vista de tarjetas con metadatos
  - Imagen de vista previa (mapa)
  - Categorización visual
  - Tags y favoritos

- **Filtros:**
  - Tipo de caso (Buena práctica / Error común / Caso crítico)
  - Tags
  - Favoritos
  - Búsqueda por texto

- **Acciones:**
  - Abrir caso en visor
  - Editar caso
  - Eliminar caso
  - Marcar/desmarcar favorito

#### Endpoints Utilizados

- `GET /api/case-studies` - Listar casos
  - Parámetros: `organizationId`, `type?`, `tags?`, `favorite?`, `search?`
  - Respuesta: `CaseStudy[]`

- `POST /api/case-studies` - Crear caso
  - Body: `{ sessionId, vehicleId, vehicleName, date, title, description, category, tags, score, metadata }`
  - Respuesta: `CaseStudy`

- `GET /api/case-studies/:id` - Obtener caso
  - Respuesta: `CaseStudy`

- `PUT /api/case-studies/:id` - Actualizar caso
  - Body: `{ title?, description?, category?, tags?, score?, favorite? }`
  - Respuesta: `CaseStudy`

- `DELETE /api/case-studies/:id` - Eliminar caso
  - Respuesta: `{ success: boolean }`

#### Filtros Aplicados

- **Globales:**
  - Organización (automático)

- **Locales:**
  - Tipo de caso
  - Tags
  - Favoritos
  - Búsqueda

#### Estado Actual

✅ **Funcional** - Conectado a backend real

---

### 7. Formación - Comparador

**Ruta:** `/formacion/comparacion`  
**Componente:** `frontend/src/pages/formacion/ComparisonPage.tsx`  
**Componente Dual:** `frontend/src/components/formacion/DualTimelineViewer.tsx`  
**Componente Comparación:** `frontend/src/components/formacion/ComparisonView.tsx`

#### Elementos Visibles

- **Dos Visores Lado a Lado:**
  - Visor A (sesión principal)
  - Visor B (sesión comparada)
  - Sincronización temporal opcional

- **Comparación Estadística:**
  - Tabla de métricas comparadas
  - Diferencias porcentuales
  - Indicadores visuales (mejor/peor)

- **Controles de Reproducción:**
  - Play/pause sincronizado
  - Velocidad ajustable
  - Intercambiar sesiones A ↔ B

#### Endpoints Utilizados

- Mismos que Visor Operativo (dos sesiones independientes)

#### Filtros Aplicados

- **Globales:**
  - Dos vehículos/fechas independientes
  - Organización

- **Locales:**
  - Sincronización temporal (on/off)

#### Estado Actual

✅ **Funcional** - Comparación lado a lado completa

---

## 🔄 Flujos Completos

### Flujo 1: Filtros Globales

**Archivo:** `frontend/src/hooks/useGlobalFilters.ts`

#### Proceso

1. **Usuario cambia filtro** en `GlobalFiltersBar`
2. **`updateFilters()`** actualiza estado en Context (`FiltersContext`)
3. **`filterVersion++`** y **`updateTrigger++`** se incrementan
4. **Componentes que usan `useGlobalFilters`** detectan cambio
5. **`useEffect`** se dispara y recarga datos
6. **Componentes se re-renderizan** con nuevos datos

#### Componentes que Reaccionan

- ✅ `NewExecutiveKPIDashboard` - KPIs
- ✅ `BlackSpotsTab` - Puntos negros
- ✅ `SpeedAnalysisTab` - Velocidad
- ✅ `SessionsAndRoutesView` - Visor operativo
- ✅ `VisorOperativoPage` - Visor formación

#### Problema Identificado

⚠️ Algunos componentes antiguos no reaccionan correctamente a cambios de filtros (requiere auditoría completa)

---

### Flujo 2: Subida → Visualización

**Archivos:**
- `backend/src/services/upload/UnifiedFileProcessorV2.ts`
- `backend/src/services/upload/UploadPostProcessor.ts`

#### Proceso

1. **Subida de Archivos:**
   - Usuario sube GPS, Rotativo, Estabilidad
   - Frontend: `POST /api/upload/unified`
   - Backend valida archivos

2. **Procesamiento Automático:**
   - `UnifiedFileProcessorV2` agrupa archivos por sesión
   - `SessionDetectorV2` detecta sesiones (1-62 por archivo)
   - Parsers validan y normalizan datos

3. **Correlación Temporal:**
   - `TemporalCorrelator` correlaciona archivos por tiempo (±5 min)
   - GPS es "ancla" (obligatorio)

4. **Persistencia en BD:**
   - Crea `Session` en BD
   - Inserta `GpsMeasurement` (lotes de 5000)
   - Inserta `StabilityMeasurement` (lotes de 5000)
   - Inserta `RotativoMeasurement` (lotes de 5000)

5. **Post-Procesamiento:**
   - `generateOperationalSegments()` → `operational_state_segments`
   - `generateStabilityEventsForSession()` → `stability_events`
   - `detectarExcesosSesion()` → `speed_violations`

6. **Visualización:**
   - Datos disponibles inmediatamente en dashboard
   - Eventos visibles en puntos negros
   - Violaciones visibles en velocidad

#### Estado

✅ **Funcional** - Flujo completo implementado

---

### Flujo 3: Exportación PDF

**Archivos:**
- `frontend/src/services/enhancedPDFExportService.ts`
- `backend/src/services/PDFExportService.ts`
- `backend/src/services/FormacionReportService.ts`

#### Flujos por Módulo

**Panel de Control:**
- `handleExportEnhancedPDF()` → `exportEnhancedTabToPDF()`
- Genera PDF con KPIs, gráficas, métricas

**Puntos Negros:**
- `handleExportPDF()` → `exportEnhancedTabToPDF()`
- Genera PDF con mapa, ranking, estadísticas

**Velocidad:**
- `handleExportPDF()` → `exportEnhancedTabToPDF()`
- Genera PDF con violaciones, mapa, estadísticas

**Visor Operativo:**
- `handleExportRoute()` → `generateRouteReport()`
- Genera PDF con ruta, eventos, métricas

**Formación:**
- `FormacionReportButton` → `FormacionReportService.generateReport()`
- Genera PDF con timeline, comparación, análisis

#### Estado

✅ **Funcional** pero con múltiples servicios (requiere unificación)

---

## 🎛️ Sistema de Filtros

### Filtros Globales

**Hook:** `useGlobalFilters()`  
**Context:** `FiltersContext`

#### Filtros Disponibles

- **Vehículos:** `string[]` (IDs de vehículos)
- **Rango de Fechas:** `{ start: string, end: string }` (YYYY-MM-DD)
- **Rotativo:** `'all' | 'on' | 'off'`
- **Clave:** `('0' | '2' | '5' | 'other')[]`
- **Severidad:** `('G' | 'M' | 'L')[]`
- **Tipo de Vía:** `string[]`
- **Tipo de Sesión:** `'stability' | 'telemetry' | 'all'`

#### Presets

- **Hoy:** Fecha actual
- **Esta Semana:** Últimos 7 días
- **Este Mes:** Últimos 30 días
- **Todo:** Sin filtros

#### Plantillas Guardadas

- Usuario puede guardar presets personalizados
- Almacenados en localStorage
- Compartidos entre módulos

---

### Filtros Locales

Cada módulo puede tener filtros adicionales específicos:

**Puntos Negros:**
- Severidad (all, grave, moderada, leve)
- Rotativo (all, on, off)
- Dirección de giro
- Tipo de evento

**Velocidad:**
- Rotativo (all, on, off)
- Tipo de violación (all, grave, moderada, leve)
- Tipo de vía

**Formación:**
- Tipo de caso
- Tags
- Favoritos

---

## 📡 Endpoints por Módulo

### Panel de Control

```
GET /api/kpis/summary
GET /api/dashboard/metrics
GET /api/kpis/calculate
GET /api/kpis/operational
```

### Puntos Negros

```
GET /api/hotspots/critical-points
GET /api/hotspots/ranking
```

### Velocidad

```
GET /api/speed-analysis/violations
GET /api/speed-analysis/critical-zones
GET /api/speed-analysis/stats
GET /api/speed-analysis/summary
```

### Visor Operativo

```
GET /api/telemetry-v2/sessions
GET /api/telemetry-v2/sessions/:id/route
GET /api/telemetry-v2/sessions/:id/route/overview
GET /api/telemetry-v2/sessions/:id/route/range
GET /api/telemetry-v2/sessions/:id/events
GET /api/telemetry-v2/sessions/:id/timeline
```

### Formación

```
GET /api/case-studies
POST /api/case-studies
GET /api/case-studies/:id
PUT /api/case-studies/:id
DELETE /api/case-studies/:id
```

---

## 📄 Plantillas y Exportación

### Servicios PDF Existentes

1. **`PDFExportService.ts`** (backend)
   - Generación básica de PDFs
   - Plantillas simples

2. **`enhancedPDFExportService.ts`** (frontend)
   - Exportación avanzada con jsPDF
   - Plantillas complejas con gráficas

3. **`FormacionReportService.ts`** (backend)
   - Reportes específicos de formación
   - Plantillas especializadas

### Plantillas Disponibles

- **Dashboard:** KPIs, gráficas, métricas
- **Puntos Negros:** Mapa, ranking, estadísticas
- **Velocidad:** Violaciones, mapa, estadísticas
- **Visor Operativo:** Ruta, eventos, métricas
- **Formación:** Timeline, comparación, análisis

### Problema Identificado

⚠️ Múltiples servicios con diferentes plantillas (requiere unificación)

---

## 🔍 Análisis de Integración

### Problema 1: Visor Operativo Duplicado

**Descripción:**
- `SessionsAndRoutesView` (en dashboard)
- `VisorOperativoPage` (en formación)

**Impacto:**
- Confusión para usuarios
- Código duplicado
- Mantenimiento difícil
- Inconsistencias de funcionalidad

**Solución Propuesta:**
- Crear componente base reutilizable
- Unificar funcionalidad
- Eliminar duplicación

---

### Problema 2: Filtros No Sincronizados

**Descripción:**
- Algunos componentes no reaccionan correctamente a cambios de filtros globales
- Inconsistencias en formato de fechas
- Algunos componentes usan filtros locales en lugar de globales

**Impacto:**
- Datos inconsistentes entre módulos
- Experiencia de usuario confusa
- Bugs difíciles de rastrear

**Solución Propuesta:**
- Auditar todos los componentes
- Asegurar uso de `useGlobalFilters`
- Estandarizar formato de fechas

---

### Problema 3: Endpoints Inconsistentes

**Descripción:**
- Algunos endpoints retornan `{ data: [...] }`
- Otros retornan directamente `[...]`
- Formatos de error diferentes

**Impacto:**
- Código frontend más complejo
- Manejo de errores inconsistente
- Difícil de mantener

**Solución Propuesta:**
- Estandarizar formato de respuesta
- Documentar todos los endpoints
- Actualizar frontend si es necesario

---

### Problema 4: Plantillas PDF No Unificadas

**Descripción:**
- Múltiples servicios de PDF
- Diferentes plantillas
- Código duplicado

**Impacto:**
- Mantenimiento difícil
- Inconsistencias visuales
- Bugs en exportación

**Solución Propuesta:**
- Crear sistema unificado de plantillas
- Servicio único de PDF
- Eliminar duplicación

---

## ✅ Problemas Identificados y Soluciones

### Prioridad P0 (Crítico)

1. **Unificar Visor Operativo**
   - Crear componente base
   - Eliminar duplicación
   - Asegurar consistencia

2. **Estandarizar Filtros**
   - Auditar todos los componentes
   - Asegurar uso de `useGlobalFilters`
   - Corregir formatos de fecha

### Prioridad P1 (Alto)

3. **Estandarizar Endpoints**
   - Revisar todos los endpoints
   - Estandarizar formato de respuesta
   - Actualizar frontend

4. **Unificar Sistema PDF**
   - Crear servicio unificado
   - Plantillas consistentes
   - Eliminar duplicación

### Prioridad P2 (Medio)

5. **Optimizaciones**
   - Mejorar rendimiento
   - Reducir código duplicado
   - Mejorar UX

---

## 📝 Notas Finales

Esta documentación es un mapa completo de la aplicación como unidad funcional. Todos los módulos están documentados con sus elementos visibles, endpoints, filtros y estado actual.

**Próximos Pasos:**
1. Implementar correcciones de integración (Fase 6)
2. Crear guía de usuario detallada
3. Optimizar rendimiento
4. Mejorar consistencia visual

---

**Última actualización:** 2026-01-23
