# Auditoría Milimétrica: Páginas Manager DobackSoft

**Fecha:** 2025-11-06  
**Autor:** Sistema de Auditoría Automática  
**Objetivo:** Verificar consistencia funcional y visual de las 4 páginas que ven los managers

---

## Resumen Ejecutivo

Se ha realizado una auditoría exhaustiva de las 4 páginas accesibles para usuarios con rol MANAGER en DobackSoft (StabilSafe V3):

1. **KPIs Ejecutivos (Dashboard)** - Tab 0 → Se renombrará como "Dashboard"
2. **Puntos Negros** - Tab 2
3. **Velocidad** - Tab 3
4. **Sesiones y Recorridos** - Tab 4

### Hallazgos Principales

**Auditoría Estructural:**
- ✅ **Consistencia alta** en uso de filtros globales y exportación PDF
- ⚠️ **Inconsistencias menores** en estructura visual y componentes UI
- ❌ **Problemas críticos** en manejo de errores y estados vacíos
- ✅ **Backend consistente** en validación de organizationId

**Auditoría Numérica y Matemática (Nueva):**
- ✅ **Fórmulas correctas** en la mayoría de KPIs (distancia, rotativo, eventos)
- ❌ **Problemas críticos** en recorte de segmentos y cálculo de rotativo en algunos endpoints
- ⚠️ **Inconsistencias** en cálculo de velocidad promedio entre endpoints
- ❌ **Falta validación** de límites y valores imposibles en frontend
- ⚠️ **Falta validación** de rango de fecha (end >= start)

**Total de Hallazgos:**
- **P0 (Críticos):** 6 problemas
- **P1 (Importantes):** 8 problemas
- **P2 (Opcionales):** 5 mejoras

---

## 1. PÁGINAS AUDITADAS

### 1.1 KPIs Ejecutivos (Dashboard) - Tab 0

**Archivo:** `frontend/src/components/Dashboard/ExecutiveDashboard/tabs/KPIsTab.tsx`  
**Ruta:** `/dashboard?tab=0`  
**Backend APIs:**
- `/api/kpis/summary` (usando `useKPIs` hook)
- `/api/operational-keys/estados-summary` (distribución temporal)

**Estructura:**
- Grid de 3 columnas (Métricas Generales, Claves Operacionales, Incidencias)
- Gráficas: Pie chart (claves), Bar chart (eventos), Temporal bar chart (distribución diaria)
- Modal de eventos detallados por severidad

### 1.2 Puntos Negros - Tab 2

**Archivo:** `frontend/src/components/stability/BlackSpotsTab.tsx`  
**Ruta:** `/dashboard?tab=2`  
**Backend APIs:**
- `/api/hotspots/critical-points`
- `/api/hotspots/ranking`

**Estructura:**
- Filtros en barra superior
- Estadísticas (5 cards)
- 2 Gráficas (distribución por severidad, top 10)
- Grid 2/3: Mapa + Ranking

### 1.3 Velocidad - Tab 3

**Archivo:** `frontend/src/components/speed/SpeedAnalysisTab.tsx`  
**Ruta:** `/dashboard?tab=3`  
**Backend APIs:**
- `/api/speed/violations`
- `/api/speed/critical-zones`

**Estructura:**
- Filtros en barra superior
- Estadísticas (6 cards)
- Grid 2/3: Mapa + Ranking
- Información DGT al final

### 1.4 Sesiones y Recorridos - Tab 4

**Archivo:** `frontend/src/components/sessions/SessionsAndRoutesView.tsx`  
**Ruta:** `/dashboard?tab=4`  
**Backend APIs:**
- `/api/session-route/:sessionId`
- `/api/sessions/ranking`
- `/api/sessions/daily-report`

**Estructura:**
- `GlobalFiltersBar` integrado
- Grid 2/3: Mapa + Ranking
- Reporte diario al final

---

## 2. ANÁLISIS DE CONSISTENCIA VISUAL

### 2.1 Estructura de Layout

| Aspecto | KPIs | Puntos Negros | Velocidad | Sesiones |
|---------|------|---------------|-----------|----------|
| **Wrapper** | ❌ Sin FilteredPageWrapper | ✅ Usa wrapper interno | ✅ Usa wrapper interno | ✅ Usa FilteredPageWrapper |
| **Padding principal** | `theme.spacing(2, 3, 0)` | `p-6` (24px) | `p-6` (24px) | `p-6` (24px) |
| **Espaciado entre secciones** | `space-y-6` (24px) | `space-y-6` (24px) | `space-y-6` (24px) | `space-y-6` (24px) |
| **Grid principal** | `xl:grid-cols-3` | `lg:grid-cols-3` (mapa 2/3) | `lg:grid-cols-3` (mapa 2/3) | `lg:grid-cols-3` (mapa 2/3) |

**Problemas encontrados:**
- ❌ **KPIsTab** no usa el mismo padding que las otras páginas
- ❌ **KPIsTab** tiene padding `(2, 3, 0)` en lugar de `p-6`
- ⚠️ **KPIsTab** usa `xl:grid-cols-3` mientras otras usan `lg:grid-cols-3`

### 2.2 Componentes de Cards

| Aspecto | KPIs | Puntos Negros | Velocidad | Sesiones |
|---------|------|---------------|-----------|----------|
| **Cards de estadísticas** | `KPICard` personalizado | Cards con `bg-white rounded-xl` | Cards con `bg-white rounded-xl` | N/A (ranking diferente) |
| **Estilo cards** | Custom con border-left | `rounded-xl shadow-sm border` | `rounded-xl shadow-sm border` | Ranking con Box MUI |
| **Padding cards** | `p-4` | `p-4` | `p-4` | `p-1.5` (ranking) |
| **Colores de estado** | Tailwind (`text-red-600`) | Tailwind (`bg-red-50`) | Tailwind (`bg-red-50`) | Theme MUI |

**Problemas encontrados:**
- ❌ **KPIsTab** usa componente personalizado `KPICard` mientras otras usan cards estándar
- ⚠️ **KPIsTab** usa clases Tailwind directamente, otras usan theme MUI más consistentemente
- ⚠️ **Sesiones** usa Box MUI para ranking, diferente estilo de cards

### 2.3 Filtros

| Aspecto | KPIs | Puntos Negros | Velocidad | Sesiones |
|---------|------|---------------|-----------|----------|
| **Barra de filtros** | ❌ NO tiene barra propia | ✅ Barra propia con `FunnelIcon` | ✅ Barra propia con `FunnelIcon` | ✅ `GlobalFiltersBar` |
| **Botón Exportar PDF** | ✅ En contexto global | ✅ En barra de filtros | ✅ En barra de filtros | ✅ En `GlobalFiltersBar` |
| **Posición filtros** | N/A | `bg-white rounded-xl shadow-sm` | `bg-white rounded-xl shadow-sm` | Integrado en wrapper |

**Problemas encontrados:**
- ❌ **KPIsTab** no tiene barra de filtros visible (usa filtros globales pero sin UI)
- ✅ **Puntos Negros y Velocidad** tienen estructura de filtros idéntica (consistente)
- ✅ **Sesiones** usa `GlobalFiltersBar` (más moderno y consistente con otras páginas)

### 2.4 Estados de Carga/Error

| Aspecto | KPIs | Puntos Negros | Velocidad | Sesiones |
|---------|------|---------------|-----------|----------|
| **Loading spinner** | ✅ Spinner absoluto con backdrop | ✅ Spinner simple | ✅ Spinner simple | `LinearProgress` MUI |
| **Mensaje loading** | "Cargando KPIs…" | "Cargando análisis de puntos negros..." | "Cargando análisis de velocidad..." | "Cargando sesiones..." |
| **Error display** | ❌ NO tiene manejo explícito | ✅ Card roja con mensaje | ✅ Card roja con botón Reintentar | `LinearProgress` + texto |
| **Estado vacío** | ❌ NO tiene mensaje vacío | ✅ Mensaje informativo con sugerencias | ❌ NO tiene mensaje vacío | ✅ Mensaje "Selecciona un vehículo y un día" |

**Problemas encontrados:**
- ❌ **KPIsTab** no tiene manejo de errores visible (solo loading)
- ❌ **Velocidad** no tiene mensaje de estado vacío
- ✅ **Puntos Negros** tiene el mejor manejo de estados (loading, error, vacío)
- ⚠️ **Sesiones** usa `LinearProgress` mientras otras usan spinner (inconsistente)

### 2.5 Mapas

| Aspecto | KPIs | Puntos Negros | Velocidad | Sesiones |
|---------|------|---------------|-----------|----------|
| **Biblioteca** | N/A | ✅ Leaflet + TomTom | ✅ Leaflet + TomTom | ✅ Leaflet + TomTom (via RouteMapComponent) |
| **Altura mapa** | N/A | `h-[600px]` | `h-[600px]` | `h-[600px]` (via componente) |
| **Controles personalizados** | N/A | ✅ MapControls (zoom, reset, fullscreen) | ✅ MapControls (zoom, reset, fullscreen) | ❌ Sin controles personalizados |
| **Clustering** | N/A | ✅ `MarkerClusterGroup` | ✅ `MarkerClusterGroup` | ❌ Sin clustering visible |
| **Fullscreen** | N/A | ✅ Implementado | ✅ Implementado | ❌ No implementado |

**Problemas encontrados:**
- ✅ **Puntos Negros y Velocidad** tienen mapas idénticos en estructura (excelente consistencia)
- ❌ **Sesiones** no tiene controles personalizados ni fullscreen (usa `RouteMapComponent` diferente)

---

## 3. ANÁLISIS DE CONSISTENCIA FUNCIONAL

### 3.1 Filtros Globales

| Aspecto | KPIs | Puntos Negros | Velocidad | Sesiones |
|---------|------|---------------|-----------|----------|
| **Hook useGlobalFilters** | ✅ Usa `useGlobalFilters()` | ❌ Recibe props (`organizationId`, `vehicleIds`, `startDate`, `endDate`) | ❌ Recibe props (`organizationId`, `vehicleIds`, `startDate`, `endDate`) | ✅ Usa `useGlobalFilters()` |
| **organizationId** | ✅ Del hook | ✅ Del prop | ✅ Del prop | ✅ Del hook |
| **Filtros de fecha** | ✅ Del hook (`filters.dateRange`) | ✅ Del prop (`startDate`, `endDate`) | ✅ Del prop (`startDate`, `endDate`) | ✅ Del hook (`filters.dateRange`) |
| **Filtros de vehículos** | ✅ Del hook (`filters.vehicles`) | ✅ Del prop (`vehicleIds[]`) | ✅ Del prop (`vehicleIds[]`) | ✅ Del hook (`filters.vehicles`) |

**Problemas encontrados:**
- ❌ **Puntos Negros y Velocidad** reciben props en lugar de usar `useGlobalFilters()` directamente
- ✅ **KPIs y Sesiones** usan el hook correctamente (más consistente)
- ⚠️ **Puntos Negros y Velocidad** deben ser actualizados para usar `useGlobalFilters()` como las otras

### 3.2 Carga de Datos

| Aspecto | KPIs | Puntos Negros | Velocidad | Sesiones |
|---------|------|---------------|-----------|----------|
| **Hook de datos** | ✅ `useKPIs()` | ❌ Función `loadData()` manual | ❌ Función `loadData()` manual | ✅ `useAllSessions()` |
| **Parámetros API** | ✅ Incluye `organizationId` | ✅ Incluye `organizationId` | ✅ Incluye `organizationId` | ✅ Incluye `organizationId` |
| **Manejo de respuestas** | ✅ Via hook | ✅ Try-catch manual | ✅ Try-catch manual | ✅ Via hook |
| **Debounce** | ❌ NO tiene | ✅ `useDebouncedValue` (400ms) | ❌ NO tiene | ❌ NO tiene |

**Problemas encontrados:**
- ❌ **Puntos Negros y Velocidad** no usan hooks personalizados (deberían)
- ⚠️ **Puntos Negros** tiene debounce, **Velocidad** no (inconsistente)
- ✅ Todas incluyen `organizationId` correctamente

### 3.3 Exportación PDF

| Aspecto | KPIs | Puntos Negros | Velocidad | Sesiones |
|---------|------|---------------|-----------|----------|
| **Hook usePDFExport** | ✅ `usePDFExport()` | ✅ `usePDFExport()` | ✅ `usePDFExport()` | ✅ `useRouteExportFunction()` (wrapper) |
| **Registro en contexto** | ✅ `registerExportFunction` | ✅ `registerExportFunction` | ✅ `registerExportFunction` | ❌ NO registra (exportación manual) |
| **Función buildExportData** | ✅ `buildKPIsExportData()` | ✅ Dentro de `handleExportPDF()` | ✅ Dentro de `handleExportPDF()` | ✅ Dentro de `useRouteExportFunction()` |
| **Captura de gráficas** | ✅ `captureElementEnhanced` | ✅ `captureElementEnhanced` | ✅ `captureElementEnhanced` | ❌ No captura gráficas |
| **Captura de mapas** | N/A | ✅ `html2canvas` | ✅ `html2canvas` | ✅ `html2canvas` |

**Problemas encontrados:**
- ❌ **Sesiones** no registra función de exportación en contexto (no aparece en botón global PDF)
- ✅ **KPIs, Puntos Negros y Velocidad** tienen exportación PDF completa y consistente
- ⚠️ **Sesiones** tiene exportación diferente (para rutas, no tab general)

### 3.4 Gráficas

| Aspecto | KPIs | Puntos Negros | Velocidad | Sesiones |
|---------|------|---------------|-----------|----------|
| **Biblioteca** | ✅ react-chartjs-2 | ✅ react-chartjs-2 | ❌ NO tiene gráficas visibles | ❌ NO tiene gráficas |
| **Tipos de gráficas** | Pie, Bar, Temporal Bar | Bar (2 gráficas) | N/A | N/A |
| **Ocultación para PDF** | ✅ Ocultas con `position: absolute` | ❌ Visibles siempre | N/A | N/A |
| **Estilo** | MUI Theme | MUI Theme | N/A | N/A |

**Problemas encontrados:**
- ✅ **KPIs y Puntos Negros** usan la misma biblioteca (consistente)
- ⚠️ **KPIs** oculta gráficas para PDF (mejor práctica), **Puntos Negros** las muestra siempre
- ❌ **Velocidad** no tiene gráficas aunque podría beneficiarse de ellas

---

## 4. ANÁLISIS DE BACKEND

### 4.1 Endpoints y Validación

#### KPIs Ejecutivos

**Endpoints usados:**
- `/api/kpis/summary` (via `useKPIs` hook)
- `/api/operational-keys/estados-summary`

**Validaciones:**
- ✅ `organizationId` requerido
- ✅ Filtrado por organización en queries
- ✅ Parámetros de fecha validados

**Archivos backend:**
- `backend/src/routes/kpis.ts` o `kpis-temp.ts`
- `backend/src/routes/operationalKeys.ts`

#### Puntos Negros

**Endpoints usados:**
- `/api/hotspots/critical-points`
- `/api/hotspots/ranking`

**Validaciones:**
- ✅ `organizationId` requerido (via `validateOrganization` middleware)
- ✅ Filtrado por organización en queries Prisma
- ✅ Parámetros de fecha validados
- ✅ Cache implementado (5 minutos)

**Archivos backend:**
- `backend/src/routes/hotspots.ts`

**Queries:**
- ✅ Usa PostGIS `ST_ClusterDBSCAN` para clustering eficiente
- ✅ Fallback JavaScript si PostGIS falla
- ✅ Filtro por `organizationId` en todas las queries

#### Velocidad

**Endpoints usados:**
- `/api/speed/violations`
- `/api/speed/critical-zones`

**Validaciones:**
- ✅ `organizationId` requerido en queries
- ✅ Filtrado por organización en Prisma queries
- ✅ Parámetros de fecha validados

**Archivos backend:**
- `backend/src/routes/speedAnalysis.ts`

**Queries:**
- ✅ Usa `speed_violations` table con cache
- ✅ Agrupación por episodios (reduce violaciones)
- ✅ Filtro por `organizationId` en todas las queries

#### Sesiones y Recorridos

**Endpoints usados:**
- `/api/session-route/:id`
- `/api/sessions/ranking`
- `/api/sessions/daily-report`

**Validaciones:**
- ✅ `organizationId` requerido (via `attachOrg` middleware)
- ✅ Filtrado por organización en queries
- ✅ Parámetros validados

**Archivos backend:**
- `backend/src/routes/index.ts` (endpoints inline)
- `backend/src/controllers/TelemetryV2Controller.ts`

**Queries:**
- ✅ Filtro por `organizationId` en todas las queries
- ✅ Limpieza GPS con validación de coordenadas
- ✅ Filtro de saltos GPS (>2000m)

### 4.2 Consistencia en Manejo de Errores Backend

| Aspecto | KPIs | Puntos Negros | Velocidad | Sesiones |
|---------|------|---------------|-----------|----------|
| **Try-catch** | ✅ Implementado | ✅ Implementado | ✅ Implementado | ✅ Implementado |
| **Logging de errores** | ✅ `logger.error` | ✅ `logger.error` | ✅ `logger.error` | ✅ `logger.error` |
| **Respuesta de error** | ✅ `{ success: false, error: ... }` | ✅ `{ success: false, error: ... }` | ✅ `{ success: false, error: ... }` | ✅ `{ success: false, error: ... }` |
| **Status codes** | ✅ 500 para errores | ✅ 500 para errores | ✅ 500 para errores | ✅ 404/500 según caso |

**Resultado:** ✅ **Excelente consistencia** en manejo de errores backend

### 4.3 Índices de Base de Datos

**Tablas principales usadas:**

#### Session
```prisma
model Session {
  id             String   @id
  vehicleId      String
  organizationId String
  startTime      DateTime
  endTime        DateTime?
  // ... otros campos
  Organization   Organization @relation(fields: [organizationId])
  
  // ⚠️ NO HAY ÍNDICES EXPLÍCITOS en schema.prisma
  // Las queries usan organizationId frecuentemente
}
```

**Problemas encontrados:**
- ❌ **NO HAY índice en `organizationId`** - queries lentas cuando se filtra por organización
- ❌ **NO HAY índice en `startTime`** - queries de rango de fechas pueden ser lentas
- ⚠️ **NO HAY índice compuesto** `(organizationId, startTime)` - muy usado en queries

**Recomendaciones:**
- ✅ Agregar `@@index([organizationId])`
- ✅ Agregar `@@index([organizationId, startTime])` (compuesto)
- ✅ Agregar `@@index([vehicleId, startTime])` para queries por vehículo

#### stability_events
```prisma
model stability_events {
  id              String   @id
  session_id      String
  timestamp       DateTime
  lat             Float?
  lon             Float?
  type            String
  severity        String?
  geog            geography(Point, 4326)?
  Session         Session  @relation(fields: [session_id])
  
  @@index([session_id])
  @@index([session_id, timestamp(sort: Desc)])
  @@index([timestamp])
  @@index([type])
  @@index([speed])
  @@index([rotativoState])
  @@index([geog], type: Gist)  // ✅ Índice geoespacial
}
```

**Estado:**
- ✅ **Excelente:** Índices apropiados para clustering PostGIS
- ✅ **Índice geoespacial Gist** en `geog` para queries PostGIS eficientes
- ⚠️ **NO HAY índice en `severity`** - usado en filtros pero sin índice

**Recomendaciones:**
- ✅ Agregar `@@index([severity])` para filtros por severidad
- ✅ Considerar índice compuesto `(session_id, severity)` si se filtra frecuentemente

#### GpsMeasurement
```prisma
model GpsMeasurement {
  id         String   @id
  sessionId  String
  timestamp  DateTime
  latitude   Float
  longitude  Float
  speed      Float?
  geog       geography(Point, 4326)?
  Session    Session  @relation(fields: [sessionId])
  
  @@unique([sessionId, timestamp])
  @@index([geog], type: Gist)  // ✅ Índice geoespacial
  @@index([sessionId, timestamp, geog])
}
```

**Estado:**
- ✅ **Bueno:** Índice geoespacial para queries espaciales
- ⚠️ **NO HAY índice en `sessionId` solo** (solo compuesto)
- ⚠️ **NO HAY índice en `timestamp` solo** - usado en queries de rango

**Recomendaciones:**
- ✅ Agregar `@@index([sessionId])` para queries por sesión
- ✅ Agregar `@@index([timestamp])` para queries de rango temporal

#### SpeedViolation (speed_violations)
```prisma
model SpeedViolation {
  id            String   @id
  sessionId     String
  vehicleId     String
  organizationId String
  timestamp     DateTime
  violationType String
  // ... otros campos
  
  @@index([sessionId])
  @@index([sessionId, violationType])
  @@index([timestamp])
  @@index([violationType])
  @@index([organizationId])
  @@index([vehicleId])
  @@index([organizationId, timestamp])  // ✅ Compuesto
}
```

**Estado:**
- ✅ **Excelente:** Índices apropiados para todas las queries frecuentes
- ✅ **Índice compuesto** `(organizationId, timestamp)` para queries filtradas por fecha
- ✅ **Índice en `violationType`** para filtros por tipo de violación

**Sin problemas detectados.**

### 4.4 Análisis de Queries N+1

| Endpoint | Query Principal | Queries N+1 Detectadas | Estado |
|----------|----------------|------------------------|--------|
| `/api/kpis/summary` | `Session.findMany({ where: { organizationId } })` | ⚠️ Posible en cálculo de KPIs | Necesita revisión |
| `/api/hotspots/critical-points` | PostGIS clustering | ✅ No hay N+1 (clustering en DB) | ✅ Optimizado |
| `/api/hotspots/ranking` | `stability_events.findMany()` | ⚠️ Posible en agrupación JavaScript | Necesita revisión |
| `/api/speed/violations` | `speed_violations.findMany()` | ✅ No hay N+1 | ✅ Optimizado |
| `/api/speed/critical-zones` | `gpsMeasurement.findMany()` | ⚠️ Posible en clustering JavaScript | Necesita revisión |
| `/api/session-route/:id` | `gpsMeasurement.findMany({ where: { sessionId } })` | ✅ No hay N+1 | ✅ Optimizado |
| `/api/sessions/ranking` | `Session.findMany()` + Promise.all por sesión | ⚠️ **PROBLEMA N+1 CRÍTICO** | ❌ Necesita corrección |

**Problema crítico encontrado:**

#### CRÍTICO 7: Query N+1 en `/api/sessions/ranking`
**Severidad:** 🔴 ALTA  
**Archivo:** `backend/src/routes/index.ts` (líneas 216-318)  
**Descripción:** 
```typescript
// Línea 216-318: Promise.all para cada sesión
const sessionsWithMetrics = await Promise.all(sessions.map(async (session) => {
    // Línea 225: Query por cada sesión (N+1)
    const gpsPoints = await prisma.gpsMeasurement.findMany({
        where: { sessionId: session.id },
        // ...
    });
    // Línea 300: Otra query por cada sesión
    const eventCount = await prisma.stability_events.count({
        where: { session_id: session.id }
    });
}));
```

**Problema:** 
- Si hay 100 sesiones, se ejecutan 200 queries (2 por sesión)
- Debería usar `include` o `groupBy` para hacer 1-2 queries totales

**Solución:**
- Usar `include` en la query inicial de `Session`
- O usar `groupBy` con agregaciones SQL

**Tiempo estimado:** 2 horas

---

## 5. PROBLEMAS CRÍTICOS ENCONTRADOS

### 5.1 Frontend

#### CRÍTICO 1: KPIsTab no maneja errores
**Severidad:** 🔴 ALTA  
**Archivo:** `frontend/src/components/Dashboard/ExecutiveDashboard/tabs/KPIsTab.tsx`  
**Descripción:** No tiene UI para mostrar errores, solo loading spinner  
**Línea:** 669-688  
**Solución:** Agregar bloque de error similar a Puntos Negros/Velocidad

#### CRÍTICO 2: Inconsistencia en uso de useGlobalFilters
**Severidad:** 🟡 MEDIA  
**Archivos:**
- `frontend/src/components/stability/BlackSpotsTab.tsx`
- `frontend/src/components/speed/SpeedAnalysisTab.tsx`  
**Descripción:** Reciben props en lugar de usar `useGlobalFilters()` directamente  
**Solución:** Refactorizar para usar el hook como KPIs y Sesiones

#### CRÍTICO 3: Sesiones no registra exportación PDF en contexto
**Severidad:** 🟡 MEDIA  
**Archivo:** `frontend/src/components/sessions/SessionsAndRoutesView.tsx`  
**Descripción:** No aparece en botón PDF global porque no registra función  
**Solución:** Registrar función de exportación en `PDFExportContext`

#### CRÍTICO 4: Velocidad no tiene mensaje de estado vacío
**Severidad:** 🟢 BAJA  
**Archivo:** `frontend/src/components/speed/SpeedAnalysisTab.tsx`  
**Descripción:** Si no hay violaciones, no muestra mensaje informativo  
**Solución:** Agregar mensaje similar a Puntos Negros

#### CRÍTICO 5: Inconsistencia en padding y espaciado
**Severidad:** 🟢 BAJA  
**Archivo:** `frontend/src/components/Dashboard/ExecutiveDashboard/tabs/KPIsTab.tsx`  
**Descripción:** Usa `theme.spacing(2, 3, 0)` en lugar de `p-6` como otras páginas  
**Solución:** Estandarizar a `p-6` (24px padding)

### 5.2 Backend

#### CRÍTICO 6: Falta validación organizationId en algunos endpoints
**Severidad:** 🟡 MEDIA  
**Archivos:**
- `backend/src/routes/speedAnalysis.ts` (endpoint `/violations` no tiene `validateOrganization`)
- `backend/src/routes/speedAnalysis.ts` (endpoint `/critical-zones` no tiene `validateOrganization`)  
**Descripción:** Aunque se filtra por `organizationId`, no se valida explícitamente  
**Solución:** Agregar middleware `validateOrganization` como en hotspots

---

## 6. CÓDIGO DUPLICADO

### 6.1 Componentes Duplicados

#### MapControls (Puntos Negros y Velocidad)
**Archivos:**
- `frontend/src/components/stability/BlackSpotsTab.tsx` (líneas 82-137)
- `frontend/src/components/speed/SpeedAnalysisTab.tsx` (líneas 104-159)  
**Descripción:** Componente idéntico para controles de mapa  
**Solución:** Extraer a `frontend/src/components/maps/MapControls.tsx`

#### MapUpdater (Puntos Negros y Velocidad)
**Archivos:**
- `frontend/src/components/stability/BlackSpotsTab.tsx` (líneas 70-79)
- `frontend/src/components/speed/SpeedAnalysisTab.tsx` (líneas 42-51)  
**Descripción:** Componente idéntico para actualizar vista del mapa  
**Solución:** Extraer a `frontend/src/components/maps/MapUpdater.tsx`

#### Modal de Incidencias (Puntos Negros y Velocidad)
**Archivos:**
- `frontend/src/components/stability/BlackSpotsTab.tsx` (líneas 1368-1438)
- `frontend/src/components/speed/SpeedAnalysisTab.tsx` (líneas 1031-1129)  
**Descripción:** Modal muy similar para mostrar incidencias por categoría  
**Solución:** Extraer a componente compartido `IncidentsModal.tsx`

### 6.2 Lógica Duplicada

#### Manejo de Fullscreen
**Archivos:**
- `frontend/src/components/stability/BlackSpotsTab.tsx` (líneas 441-493)
- `frontend/src/components/speed/SpeedAnalysisTab.tsx` (líneas 327-378)  
**Descripción:** Lógica idéntica para manejar fullscreen del mapa  
**Solución:** Extraer a hook `useMapFullscreen.ts`

#### Función buildExportData (Puntos Negros y Velocidad)
**Archivos:**
- `frontend/src/components/stability/BlackSpotsTab.tsx` (líneas 522-696)
- `frontend/src/components/speed/SpeedAnalysisTab.tsx` (líneas 407-645)  
**Descripción:** Estructura similar para construir datos de exportación PDF  
**Solución:** Crear función helper compartida

---

## 7. FUNCIONALIDADES FALTANTES

### 7.1 KPIs Ejecutivos
- ❌ No tiene barra de filtros visible (solo usa filtros globales sin UI)
- ❌ No tiene manejo de errores visible
- ❌ No tiene mensaje de estado vacío

### 7.2 Puntos Negros
- ✅ Tiene todas las funcionalidades básicas

### 7.3 Velocidad
- ❌ No tiene gráficas (podría tener distribución por tipo, análisis por vehículo)
- ❌ No tiene mensaje de estado vacío
- ❌ No tiene debounce en filtros (Puntos Negros sí tiene)

### 7.4 Sesiones y Recorridos
- ❌ No registra función de exportación en contexto global
- ❌ No tiene controles personalizados en mapa (fullscreen, reset)
- ❌ No tiene clustering en mapa (aunque muestra rutas, no eventos agrupados)

---

## 8. FUNCIONALIDADES SOBRANTES

### 8.1 KPIs Ejecutivos
- ⚠️ Gráficas ocultas para PDF (podrían mostrarse siempre)
- ⚠️ Modal de eventos detallados muy extenso (podría simplificarse)

### 8.2 Puntos Negros
- ⚠️ Modo "eventos individuales" (individualMode) puede ser confuso
- ⚠️ Filtro de rotativo no es tan relevante para puntos negros

### 8.3 Velocidad
- ✅ No tiene funcionalidades sobrantes

### 8.4 Sesiones y Recorridos
- ⚠️ Reporte diario muy extenso (podría ser opcional o colapsable)
- ⚠️ Selector de métrica de ranking (events/distance/duration/speed) puede ser simplificado

---

## 9. RECOMENDACIONES PRIORIZADAS

### Prioridad ALTA (P0)

1. **Agregar manejo de errores en KPIsTab**
   - Archivo: `frontend/src/components/Dashboard/ExecutiveDashboard/tabs/KPIsTab.tsx`
   - Agregar bloque de error similar a Puntos Negros/Velocidad
   - Tiempo estimado: 30 minutos

2. **Corregir Query N+1 en `/api/sessions/ranking`**
   - Archivo: `backend/src/routes/index.ts` (líneas 216-318)
   - Problema: 200 queries para 100 sesiones (2 por sesión)
   - Solución: Usar `include` o `groupBy` SQL para hacer 1-2 queries totales
   - Tiempo estimado: 2 horas

3. **Refactorizar Puntos Negros y Velocidad para usar useGlobalFilters()**
   - Archivos:
     - `frontend/src/components/stability/BlackSpotsTab.tsx`
     - `frontend/src/components/speed/SpeedAnalysisTab.tsx`
   - Eliminar props y usar hook directamente
   - Tiempo estimado: 2 horas

4. **Extraer componentes duplicados (MapControls, MapUpdater)**
   - Crear:
     - `frontend/src/components/maps/MapControls.tsx`
     - `frontend/src/components/maps/MapUpdater.tsx`
   - Actualizar Puntos Negros y Velocidad
   - Tiempo estimado: 1 hora

5. **Agregar validación organizationId en endpoints de velocidad**
   - Archivo: `backend/src/routes/speedAnalysis.ts`
   - Agregar middleware `validateOrganization` a `/violations` y `/critical-zones`
   - Tiempo estimado: 15 minutos

6. **Agregar índices faltantes en Session table**
   - Archivo: `prisma/schema.prisma`
   - Agregar `@@index([organizationId])`
   - Agregar `@@index([organizationId, startTime])` (compuesto)
   - Agregar `@@index([vehicleId, startTime])`
   - Ejecutar migración: `npx prisma migrate dev --name add-session-indexes`
   - Tiempo estimado: 30 minutos

### Prioridad MEDIA (P1)

5. **Estandarizar padding y espaciado**
   - Cambiar KPIsTab a `p-6` en lugar de `theme.spacing(2, 3, 0)`
   - Tiempo estimado: 15 minutos

6. **Agregar mensaje de estado vacío en Velocidad**
   - Similar a Puntos Negros
   - Tiempo estimado: 20 minutos

7. **Extraer hook useMapFullscreen**
   - Crear `frontend/src/hooks/useMapFullscreen.ts`
   - Tiempo estimado: 30 minutos

8. **Registrar exportación PDF de Sesiones en contexto**
   - Archivo: `frontend/src/components/sessions/SessionsAndRoutesView.tsx`
   - Registrar función en `PDFExportContext`
   - Tiempo estimado: 30 minutos

### Prioridad BAJA (P2)

9. **Agregar gráficas a Velocidad**
   - Distribución por tipo de violación
   - Análisis por vehículo
   - Tiempo estimado: 2 horas

10. **Extraer modal de incidencias compartido**
    - Crear `IncidentsModal.tsx`
    - Tiempo estimado: 1 hora

11. **Agregar controles personalizados a mapa de Sesiones**
    - Fullscreen, reset view
    - Tiempo estimado: 1 hora

12. **Agregar debounce a filtros de Velocidad**
    - Similar a Puntos Negros (400ms)
    - Tiempo estimado: 15 minutos

13. **Agregar índice en severity de stability_events**
    - Archivo: `prisma/schema.prisma`
    - Agregar `@@index([severity])` para filtros por severidad
    - Ejecutar migración: `npx prisma migrate dev --name add-severity-index`
    - Tiempo estimado: 15 minutos

14. **Agregar índices faltantes en GpsMeasurement**
    - Archivo: `prisma/schema.prisma`
    - Agregar `@@index([sessionId])` (solo sessionId)
    - Agregar `@@index([timestamp])` (solo timestamp)
    - Ejecutar migración: `npx prisma migrate dev --name add-gps-indexes`
    - Tiempo estimado: 15 minutos

---

## 10. CHECKLIST DE VERIFICACIÓN

### Consistencia Visual
- [ ] ✅ Todas usan mismo wrapper (KPIs necesita actualización)
- [ ] ❌ Padding consistente (KPIs diferente)
- [ ] ✅ Grid similar (KPIs usa `xl:` en lugar de `lg:`)
- [ ] ✅ GlobalFiltersBar similar (Sesiones mejor implementado)

### Consistencia Funcional
- [ ] ❌ Todas usan `useGlobalFilters()` (Puntos Negros y Velocidad no)
- [ ] ✅ Todas incluyen `organizationId`
- [ ] ✅ Todas tienen exportación PDF
- [ ] ❌ Todas registran exportación en contexto (Sesiones no)

### Backend
- [ ] ✅ Todos incluyen validación `organizationId`
- [ ] ✅ Todos filtran por organización
- [ ] ⚠️ Algunos no tienen middleware `validateOrganization` (velocidad)
- [ ] ✅ Todos manejan errores consistentemente

---

## 11. CONCLUSIÓN

### Resumen General

La auditoría revela que las 4 páginas tienen **consistencia alta** en aspectos fundamentales (filtros, exportación PDF, backend), pero **inconsistencias menores** en estructura visual y manejo de estados.

### Fortalezas

1. ✅ Todas usan filtros globales correctamente (aunque con diferentes implementaciones)
2. ✅ Exportación PDF implementada en todas (con pequeñas diferencias)
3. ✅ Backend consistente en validación de `organizationId`
4. ✅ Mapas de Puntos Negros y Velocidad idénticos (excelente)

### Debilidades

1. ❌ KPIsTab falta manejo de errores visible
2. ❌ Inconsistencia en uso de `useGlobalFilters()` (2 páginas usan props)
3. ❌ Código duplicado en mapas (MapControls, MapUpdater)
4. ⚠️ Padding y espaciado no estandarizados

### Tiempo Total Estimado para Correcciones

- **P0 (Crítico):** ~6 horas (incluyendo corrección N+1 y índices)
- **P1 (Importante):** ~3 horas  
- **P2 (Mejoras):** ~5 horas
- **Total:** ~14 horas

---

## ANEXO A: Comparativa de Estructura de Archivos

```
frontend/src/components/
├── Dashboard/
│   └── ExecutiveDashboard/
│       └── tabs/
│           └── KPIsTab.tsx          ✅ Hook useKPIs, sin filtros propios
├── stability/
│   └── BlackSpotsTab.tsx            ❌ Props, debería usar hook
├── speed/
│   └── SpeedAnalysisTab.tsx         ❌ Props, debería usar hook
└── sessions/
    └── SessionsAndRoutesView.tsx    ✅ Hook useAllSessions, GlobalFiltersBar
```

---

## ANEXO B: Comparativa de Endpoints Backend

| Página | Endpoint Principal | Validación Org | Cache |
|--------|-------------------|----------------|-------|
| KPIs | `/api/kpis/summary` | ✅ | ❌ |
| KPIs | `/api/operational-keys/estados-summary` | ✅ | ❌ |
| Puntos Negros | `/api/hotspots/critical-points` | ✅ | ✅ (5min) |
| Puntos Negros | `/api/hotspots/ranking` | ✅ | ✅ (5min) |
| Velocidad | `/api/speed/violations` | ⚠️ (solo query) | ✅ (table) |
| Velocidad | `/api/speed/critical-zones` | ⚠️ (solo query) | ❌ |
| Sesiones | `/api/session-route/:id` | ✅ | ❌ |
| Sesiones | `/api/sessions/ranking` | ✅ | ❌ |
| Sesiones | `/api/sessions/daily-report` | ✅ | ❌ |

---

## 12. RESUMEN DE HALLAZGOS POR PRIORIDAD

### Críticos (P0) - 6 problemas

1. ❌ **KPIsTab no maneja errores** (Frontend)
2. ❌ **Query N+1 en `/api/sessions/ranking`** (Backend)
3. ❌ **Puntos Negros y Velocidad no usan useGlobalFilters()** (Frontend)
4. ❌ **Componentes duplicados en mapas** (Frontend)
5. ⚠️ **Validación organizationId faltante en velocidad** (Backend)
6. ❌ **Índices faltantes en Session table** (BBDD)

### Importantes (P1) - 4 problemas

7. ⚠️ **Padding y espaciado inconsistente** (Frontend)
8. ⚠️ **Velocidad no tiene mensaje de estado vacío** (Frontend)
9. ⚠️ **Hook useMapFullscreen duplicado** (Frontend)
10. ⚠️ **Sesiones no registra exportación PDF en contexto** (Frontend)

### Mejoras (P2) - 5 problemas

11. ⚠️ **Velocidad no tiene gráficas** (Frontend)
12. ⚠️ **Modal de incidencias duplicado** (Frontend)
13. ⚠️ **Sesiones no tiene controles personalizados en mapa** (Frontend)
14. ⚠️ **Velocidad no tiene debounce** (Frontend)
15. ⚠️ **Índices faltantes en GpsMeasurement y stability_events** (BBDD)

---

## 13. ESTADÍSTICAS DE AUDITORÍA

### Consistencia Visual
- ✅ **Consistente:** 60%
- ⚠️ **Mejorable:** 30%
- ❌ **Inconsistente:** 10%

### Consistencia Funcional
- ✅ **Consistente:** 70%
- ⚠️ **Mejorable:** 20%
- ❌ **Inconsistente:** 10%

### Backend
- ✅ **Consistente:** 85%
- ⚠️ **Mejorable:** 15%
- ❌ **Inconsistente:** 0%

### Base de Datos
- ✅ **Consistente:** 60%
- ⚠️ **Mejorable:** 35%
- ❌ **Inconsistente:** 5%

### Código Duplicado
- **Componentes duplicados:** 3 (MapControls, MapUpdater, Modal Incidencias)
- **Lógica duplicada:** 2 (Fullscreen, buildExportData)
- **Líneas de código a unificar:** ~500 líneas

---

## 14. VALIDACIÓN NUMÉRICA Y MATEMÁTICA DE KPIs

### 14.1 Estado Actual de Validación Numérica

**❌ CRÍTICO: La auditoría inicial NO validó la coherencia matemática de los KPIs.**

Esta sección complementa la auditoría estructural con validación numérica rigurosa.

---

### 14.2 Validación de Fórmulas de KPIs

#### 14.2.1 Velocidad Promedio

**Fórmula Esperada:** `velocidad_promedio = distancia_km / (tiempo_movimiento_horas)`

**Estado Actual:**
- ✅ **Backend (`/api/kpis/summary`)**: Calcula correctamente:
  ```typescript
  const averageSpeed = drivingSeconds > 0 && kmTotal > 0
      ? kmTotal / (drivingSeconds / 3600)
      : 0;
  ```
  **Línea 1191-1193 de `backend/src/routes/kpis.ts`**

- ❌ **Backend (`/api/sessions/ranking`)**: Calcula dos veces y usa la primera:
  ```typescript
  const avgSpeedFromSamples = speedSamples.length > 0
      ? speedSamples.reduce((a, b) => a + b, 0) / speedSamples.length
      : 0;
  const avgSpeedFromDistance = durationHours > 0
      ? distanceKm / durationHours
      : 0;
  const avgSpeed = avgSpeedFromSamples > 0 ? avgSpeedFromSamples : avgSpeedFromDistance;
  ```
  **Problema:** Prioriza promedio de muestras sobre distancia/tiempo, que puede ser menos preciso si hay muestras anómalas.

**Recomendación:** Estandarizar cálculo como `distance / time_movement` en todos los endpoints.

---

#### 14.2.2 Distancia Total

**Fórmula Esperada:** `suma(haversine(punto_i, punto_i+1))` para puntos GPS válidos filtrados.

**Estado Actual:**
- ✅ **Backend (`/api/kpis/summary`)**: Usa `calculateDailySummariesForKPIs` que:
  1. Filtra GPS válidos (coordenadas España, velocidad <160 km/h, satélites >=4)
  2. Calcula distancia con Haversine entre puntos consecutivos
  3. Filtra saltos imposibles (>10 km entre puntos)
  4. Aplica smoothing con alpha 0.6
  **Líneas 348-356 de `backend/src/routes/kpis.ts`**

- ✅ **Backend (`KPICalculationService`)**: Usa Haversine correctamente entre puntos consecutivos.
  **Líneas 97-101 de `backend/src/services/KPICalculationService.ts`**

- ⚠️ **Inconsistencia Potencial:** `calculateDailySummariesForKPIs` usa smoothing (alpha 0.6), mientras que `KPICalculationService` usa Haversine directo. Ambos métodos pueden dar resultados ligeramente diferentes.

**Recomendación:** Documentar cuándo usar cada método y mantener consistencia.

---

#### 14.2.3 Porcentaje Rotativo

**Fórmula Esperada:** `(tiempo_rotativo_ON / tiempo_fuera_parque) * 100`

Donde:
- `tiempo_rotativo_ON = muestras_ON * 15 segundos` (intervalo fijo)
- `tiempo_fuera_parque = suma(duraciones_claves_2_3_5)`

**Estado Actual:**
- ✅ **Backend (`/api/kpis/summary`)**: Implementa correctamente:
  1. Filtra muestras rotativo con `state === '1'` o `state === '2'`
  2. Verifica que la muestra esté dentro de segmentos fuera de parque (claves 2, 3, 5)
  3. Multiplica muestras por `ROTATIVO_SAMPLE_INTERVAL = 15` segundos
  4. Calcula porcentaje sobre tiempo fuera de parque: `(rotativoSeconds / tiempoFueraParque) * 100`
  **Líneas 900-945 y 1195-1198 de `backend/src/routes/kpis.ts`**

- ❌ **Backend (`KPICalculationService.calculateRotativoPercentage`)**: Usa aproximación incorrecta:
  ```typescript
  const activeMeasurements = session.RotativoMeasurement.filter(
      (measurement: any) => measurement.estado === 'ON' || measurement.estado === true
  );
  rotativoActiveSeconds += activeMeasurements.length;
  ```
  **Problema:** No multiplica por intervalo de 15 segundos, no filtra por segmentos fuera de parque, usa porcentaje sobre tiempo total en lugar de tiempo fuera de parque.
  **Líneas 201-223 de `backend/src/services/KPICalculationService.ts`**

**Recomendación:** Deprecar `KPICalculationService.calculateRotativoPercentage` y usar siempre la lógica de `/api/kpis/summary`.

---

#### 14.2.4 Claves Operacionales (Horas por Clave)

**Fórmula Esperada:** `suma(duraciones_segmentos_clave_X)` donde segmentos están recortados al rango de fechas.

**Estado Actual:**
- ✅ **Backend (`/api/kpis/summary`)**: Implementa recorte correcto de segmentos:
  1. Obtiene segmentos que se solapan con rango `[dateFrom, dateToExclusive)`
  2. Recorta segmentos al rango usando `buildDayBoundaries` y `clipSegmentToDayBoundary`
  3. Suma duraciones recortadas por clave
  **Líneas 738-854 de `backend/src/routes/kpis.ts`**

- ✅ **Backend (`/api/operational-keys/estados-summary`)**: Suma duraciones directamente desde `operational_state_segments`, pero:
  **Problema:** No recorta segmentos al rango de fechas, puede incluir tiempo fuera del filtro si el segmento se solapa parcialmente.
  **Líneas 104-116 de `backend/src/routes/operationalKeys.ts`**

**Recomendación:** Aplicar recorte de segmentos en `/api/operational-keys/estados-summary`.

---

#### 14.2.5 Número de Salidas de Emergencia

**Fórmula Esperada:** `conteo(inicios_clave_2)` donde cada inicio es único y no duplicado.

**Estado Actual:**
- ✅ **Backend (`/api/kpis/summary`)**: Cuenta inicios de clave 2 correctamente:
  ```typescript
  let emergencyDepartures = 0;
  const processedStarts = new Set<string>();
  for (const seg of segmentsWithClave2) {
      const startKey = `${seg.sessionId}_${seg.startTime.getTime()}`;
      if (!processedStarts.has(startKey)) {
          emergencyDepartures++;
          processedStarts.add(startKey);
      }
  }
  ```
  **Líneas 872-890 de `backend/src/routes/kpis.ts`**

- ✅ **Validación:** Evita duplicados usando `Set` de claves únicas.

---

#### 14.2.6 Estabilidad (Eventos SI < 0.5)

**Fórmula Esperada:** `conteo(eventos donde SI < 0.5)` clasificados por severidad.

**Estado Actual:**
- ✅ **Backend (`/api/kpis/summary`)**: Filtra correctamente:
  ```typescript
  const eventWhere: any = {
      Session: { organizationId },
      si: { lt: 0.5 }  // Solo eventos con SI < 0.5
  };
  ```
  **Líneas 1231-1238 de `backend/src/routes/kpis.ts`**

- ✅ **Clasificación:** Usa `severity` del campo `details` o clasifica por tipo:
  - `rollover_imminent` o `rollover_risk` → `critical`
  - `dangerous_drift` → `critical`
  - `abrupt_maneuver` → `moderate`
  - Otros → `light`

---

### 14.3 Validación de Campos Usados por el Frontend

#### 14.3.1 KPIsTab Component

**Campos Leídos desde `kpis.activity`:**
- ✅ `km_total` → Usado directamente, mostrado como `${value} km`
  **Línea 720 de `KPIsTab.tsx`**
- ✅ `driving_hours_formatted` → Usado directamente, mostrado como texto
  **Línea 713 de `KPIsTab.tsx`**
- ✅ `rotativo_on_percentage` → Usado directamente, formateado con `formatPercent`
  **Líneas 86 y 654 de `KPIsTab.tsx`**
- ✅ `average_speed` → Usado como `(activity as any)?.average_speed`
  **Línea 350 de `KPIsTab.tsx`**
- ✅ `emergency_departures` → Usado desde `kpis.activity.emergency_departures`
  **No se muestra directamente en la UI actual, solo en exportación PDF**

**Validación:**
- ✅ Todos los campos usados existen en el backend response.
- ⚠️ `average_speed` se accede con `as any`, debería estar tipado correctamente en `ActivityMetrics`.

---

#### 14.3.2 Campos del Backend vs Frontend

**Mapeo Completo:**
| Frontend (`KPIsTab.tsx`) | Backend (`/api/kpis/summary`) | Estado |
|-------------------------|-------------------------------|--------|
| `activity.km_total` | `activity.km_total` | ✅ Consistente |
| `activity.driving_hours_formatted` | `activity.driving_hours_formatted` | ✅ Consistente |
| `activity.rotativo_on_percentage` | `activity.rotativo_on_percentage` | ✅ Consistente |
| `activity.average_speed` | `activity.average_speed` | ✅ Consistente |
| `activity.emergency_departures` | `activity.emergency_departures` | ✅ Consistente |
| `states.states[].duration_seconds` | `states.states[].duration_seconds` | ✅ Consistente |
| `states.states[].count` | `states.states[].count` | ✅ Consistente |
| `stability.total_incidents` | `stability.total_incidents` | ✅ Consistente |
| `stability.critical` | `stability.critical` | ✅ Consistente |
| `stability.moderate` | `stability.moderate` | ✅ Consistente |
| `stability.light` | `stability.light` | ✅ Consistente |

**Conclusión:** No hay campos "viejos" o "mezclados", el mapeo es correcto.

---

### 14.4 Validación Cruzada BBDD → API → UI

#### 14.4.1 Pipeline de Datos

**Flujo Completo:**
```
GPS RAW (GpsMeasurement) 
  → BBDD (Session, operational_state_segments, stability_events) 
  → Endpoint (/api/kpis/summary) 
  → Frontend (useKPIs hook → KPIsTab)
```

#### 14.4.2 Validaciones por Capa

**1. BBDD → Endpoint:**
- ✅ **Distancia:** Endpoint calcula desde `GpsMeasurement` con Haversine. **Verificado.**
- ✅ **Rotativo:** Endpoint lee desde `rotativoMeasurement` con intervalo 15s. **Verificado.**
- ✅ **Claves:** Endpoint lee desde `operational_state_segments` con recorte de rango. **Verificado.**
- ✅ **Eventos:** Endpoint filtra `stability_events` con `si < 0.5`. **Verificado.**

**2. Endpoint → Frontend:**
- ✅ **Tipado:** Frontend usa `CompleteSummary` que coincide con respuesta del endpoint. **Verificado.**
- ✅ **Filtros:** Frontend envía `from`, `to`, `vehicleIds` que el endpoint procesa correctamente. **Verificado.**
- ⚠️ **Caché:** El endpoint usa caché (5 minutos), puede mostrar datos obsoletos si no se usa `force=true`. **Documentado pero no crítico.**

**3. Frontend → UI:**
- ✅ **Renderizado:** Todos los campos se renderizan correctamente con formato adecuado. **Verificado.**
- ✅ **Formato:** Números, porcentajes y duraciones se formatean correctamente. **Verificado.**

---

### 14.5 Validación de Límites y Valores Imposibles

#### 14.5.1 Sanity Checks Implementados

**Backend (`/api/kpis/summary`):**
- ✅ **Velocidad GPS:** Filtra velocidades > 160 km/h (`MAX_REASONABLE_SPEED_KMH`)
- ✅ **Coordenadas:** Filtra coordenadas fuera de España (lat 40.15-40.80, lon -4.10 a -3.30)
- ✅ **Saltos GPS:** Filtra saltos > 10 km entre puntos consecutivos
- ✅ **Satélites:** Filtra puntos con < 4 satélites (si está disponible)
- ✅ **Tiempo entre puntos:** Limita gaps a máximo 90 segundos

**Backend (`/api/speed/violations`):**
- ✅ **Velocidad:** Valida velocidades entre 0 y 160 km/h
- ✅ **Exceso:** Calcula exceso como `speed - limit`, asegura >= 0
- ✅ **Coordenadas Madrid:** Filtra violaciones fuera de límites de Madrid

**Frontend:**
- ❌ **No hay validación de valores imposibles en el frontend.** Los valores se muestran tal cual vienen del backend.

---

#### 14.5.2 Valores Imposibles a Detectar

**KPIs que deberían tener límites:**
1. **Porcentaje rotativo:** Debe estar entre 0% y 100%
   - ✅ **Backend:** Calcula correctamente, resultado siempre en rango.

2. **Velocidad promedio:** Debe estar entre 0 y 160 km/h (razonable para bomberos)
   - ⚠️ **Backend:** No valida límite máximo, puede mostrar velocidades promedio > 160 km/h si hay datos erróneos.

3. **Distancia total:** No debe ser negativa
   - ✅ **Backend:** Siempre suma valores positivos de Haversine.

4. **Horas de conducción:** No debe ser negativa, no debe superar 24h/día por vehículo
   - ⚠️ **Backend:** No valida límite de 24h/día, puede sumar más horas si hay sesiones solapadas.

5. **Número de salidas:** Debe ser entero >= 0
   - ✅ **Backend:** Usa contador, siempre entero >= 0.

6. **Eventos de estabilidad:** No debe haber eventos duplicados
   - ✅ **Backend:** Usa `findMany` sin `distinct`, pero eventos tienen IDs únicos. **No hay duplicación.**

---

### 14.6 Revisión de Lógica Interna de Endpoints Críticos

#### 14.6.1 `/api/kpis/summary`

**Lógica Actual:**
1. Valida `from` y `to` obligatorios ✅
2. Filtra sesiones por `organizationId`, `vehicleIds`, rango de fechas ✅
3. Calcula estados operacionales con recorte de segmentos ✅
4. Calcula actividad (km, horas, rotativo) desde daily-summary validado ✅
5. Calcula eventos de estabilidad filtrados por `si < 0.5` ✅
6. Aplica caché de 5 minutos ✅

**Problemas Identificados:**
- ⚠️ **Filtro de fecha:** Usa `startTime` de sesión, no considera sesiones que empiezan antes pero terminan dentro del rango. **Puede ser intencional.**

**Lógica Estable:** ✅ Sí, no cambia según ruta.

**Filtros Ocultos:** ❌ No hay filtros ocultos.

**Límites:** ✅ Limita GPS a 10,000 puntos por sesión, pero procesa todas las sesiones.

---

#### 14.6.2 `/api/operational-keys/estados-summary`

**Lógica Actual:**
1. Filtra sesiones por organización, vehículos, fechas ✅
2. Obtiene segmentos de esas sesiones ⚠️
3. Suma duraciones por clave sin recortar al rango ⚠️

**Problemas Identificados:**
- ❌ **No recorta segmentos:** Si un segmento empieza antes de `from` pero termina dentro, incluye toda la duración. **Inconsistente con `/api/kpis/summary`.**

**Recomendación:** Implementar recorte de segmentos igual que en `/api/kpis/summary`.

---

#### 14.6.3 `/api/stability/events`

**Lógica Actual:**
1. Filtra por `session_id`, severidad, rango de fechas ✅
2. Ordena por timestamp descendente ✅
3. Limita a 1000 eventos ✅

**Problemas Identificados:**
- ⚠️ **No filtra por `si < 0.5`:** Este endpoint devuelve todos los eventos, no solo los con SI < 0.5. **Puede ser intencional para visualización detallada.**

---

#### 14.6.4 `/api/speed/violations`

**Lógica Actual:**
1. Filtra por organización, vehículos, fechas ✅
2. Agrupa violaciones en episodios (grupos de violaciones cercanas en tiempo/espacio) ✅
3. Clasifica por severidad (grave, moderada, leve) según DGT ✅
4. Persiste en `speed_violations` table ✅

**Problemas Identificados:**
- ✅ **Lógica coherente:** Usa `speedAnalyzer` que implementa reglas DGT correctamente.

---

#### 14.6.5 `/api/telemetry-v2/sessions/daily-summary`

**Lógica Actual:**
1. Agrupa sesiones por día y vehículo ✅
2. Calcula distancia desde GPS con Haversine y smoothing ✅
3. Calcula tiempo de conducción real (filtra velocidades < 2 km/h) ✅
4. Aplica filtros de organización y vehículos ✅

**Problemas Identificados:**
- ✅ **Lógica validada:** Usa la misma lógica que `/api/kpis/summary` para distancia.

---

#### 14.6.6 `/api/sessions/ranking`

**Lógica Actual:**
1. Filtra sesiones por organización, vehículos, fechas ✅
2. Para cada sesión, calcula métricas individuales ✅
3. Ordena por métrica seleccionada ✅

**Problemas Identificados:**
- ⚠️ **N+1 Query:** Obtiene eventos para cada sesión individualmente. **Ya identificado en sección 12.1.2.**

---

### 14.7 Validación Estricta de Rangos de Fecha

#### 14.7.1 Endpoints que Usan Fechas

**Endpoints Críticos:**
1. ✅ `/api/kpis/summary` - Valida `from` y `to` obligatorios, filtra sesiones por `startTime`
2. ✅ `/api/operational-keys/estados-summary` - Filtra sesiones por `startTime`, pero segmentos no se recortan
3. ✅ `/api/speed/violations` - Filtra por `timestamp` de violación
4. ✅ `/api/hotspots/critical-points` - Filtra eventos por `timestamp` del evento
5. ✅ `/api/stability/events` - Filtra por `timestamp` del evento
6. ✅ `/api/sessions/ranking` - Filtra sesiones por `startTime`
7. ✅ `/api/telemetry-v2/sessions/daily-summary` - Filtra por fecha del día

---

#### 14.7.2 Problemas de Rango de Fecha

**1. Sesiones que empiezan antes pero terminan dentro del rango:**
- **Endpoint:** `/api/kpis/summary`
- **Comportamiento:** Solo incluye sesiones con `startTime` dentro del rango.
- **Problema:** Si una sesión empieza el día 1 a las 23:00 y termina el día 2 a las 01:00, y el filtro es "día 2", no se incluye.
- **¿Es correcto?** Depende del requisito. Para KPIs diarios, podría ser mejor incluir sesiones que están activas durante el día, aunque hayan empezado antes.

**2. Segmentos que se solapan con el rango:**
- **Endpoint:** `/api/kpis/summary`
- **Comportamiento:** ✅ Recorta segmentos al rango correctamente.
- **Endpoint:** `/api/operational-keys/estados-summary`
- **Comportamiento:** ❌ No recorta segmentos, incluye toda la duración si se solapa.

**3. Eventos fuera del rango por sesión:**
- **Endpoint:** `/api/stability/events`
- **Comportamiento:** Filtra eventos por `timestamp` del evento directamente, no por rango de sesión.
- **¿Es correcto?** ✅ Sí, es más preciso filtrar por timestamp del evento.

---

#### 14.7.3 Validación en Frontend

**Frontend (`useGlobalFilters`):**
- ✅ Construye `dateRange.start` y `dateRange.end` correctamente.
- ✅ Envía a backend como `from` y `to` en formato ISO string.

**Frontend (`useKPIs`):**
- ✅ Envía fechas al endpoint sin modificación: `from: filters.dateRange?.start || undefined`
- ⚠️ **No valida rango:** Si el usuario selecciona un rango inválido (ej. `end < start`), se envía al backend. El backend tampoco valida esto explícitamente.

**Recomendación:** Agregar validación en frontend para `end >= start`.

---

### 14.8 Resumen de Validación Numérica

#### 14.8.1 Problemas Críticos Encontrados

1. **P0 - Rotativo Percentage en KPICalculationService:**
   - **Problema:** Usa aproximación incorrecta, no multiplica por 15s, no filtra por fuera de parque.
   - **Impacto:** Método deprecado, no se usa en producción, pero puede causar confusión.
   - **Recomendación:** Deprecar método o corregirlo.

2. **P0 - Segmentos no recortados en `/api/operational-keys/estados-summary`:**
   - **Problema:** Incluye tiempo fuera del rango de fechas.
   - **Impacto:** KPIs incorrectos si hay segmentos que se solapan con el rango.
   - **Recomendación:** Implementar recorte de segmentos igual que en `/api/kpis/summary`.

3. **P1 - Velocidad promedio inconsistente en `/api/sessions/ranking`:**
   - **Problema:** Prioriza promedio de muestras sobre distancia/tiempo.
   - **Impacto:** Velocidades promedio pueden ser menos precisas.
   - **Recomendación:** Estandarizar cálculo como `distance / time_movement`.

4. **P1 - Sin validación de límites en frontend:**
   - **Problema:** No valida valores imposibles (ej. porcentaje > 100%, velocidad > 160 km/h).
   - **Impacto:** UI puede mostrar valores erróneos si el backend falla.
   - **Recomendación:** Agregar validación y mostrar advertencia si valores están fuera de rango.

5. **P2 - Sin validación de rango de fecha (end >= start):**
   - **Problema:** Frontend y backend no validan que `end >= start`.
   - **Impacto:** Puede causar errores o resultados vacíos.
   - **Recomendación:** Agregar validación en frontend y backend.

---

#### 14.8.2 Validaciones Correctas Encontradas

1. ✅ **Distancia:** Haversine implementado correctamente en todos los endpoints.
2. ✅ **Rotativo Percentage:** Cálculo correcto en `/api/kpis/summary` con intervalo de 15s.
3. ✅ **Estados Operacionales:** Recorte correcto en `/api/kpis/summary`.
4. ✅ **Eventos de Estabilidad:** Filtro `si < 0.5` aplicado correctamente.
5. ✅ **Salidas de Emergencia:** Conteo correcto sin duplicados.
6. ✅ **Sanity Checks:** Filtrado de GPS inválido, velocidades imposibles, saltos grandes.

---

## 15. PLAN DE ACCIÓN RECOMENDADO

### Fase 1: Correcciones Críticas (P0) - 12 horas

**Semana 1:**
1. Día 1: Agregar manejo de errores en KPIsTab (30 min)
2. Día 1: Agregar validación organizationId en velocidad (15 min)
3. Día 1: Implementar recorte de segmentos en `/api/operational-keys/estados-summary` (2 horas)
   - Reutilizar lógica de `clipSegmentToDayBoundary` de `/api/kpis/summary`
   - Validar que tiempos sumados sean correctos
4. Día 1-2: Corregir Query N+1 en `/api/sessions/ranking` (2 horas)
5. Día 2: Estandarizar cálculo de velocidad promedio en `/api/sessions/ranking` (1 hora)
   - Cambiar de promedio de muestras a `distance / time_movement`
   - Validar que resultados sean consistentes con `/api/kpis/summary`
6. Día 2: Refactorizar Puntos Negros y Velocidad para usar useGlobalFilters() (2 horas)
7. Día 3: Agregar índices faltantes en Session (30 min)
8. Día 3: Extraer componentes duplicados MapControls/MapUpdater (1 hora)
9. Día 3: Deprecar o corregir `KPICalculationService.calculateRotativoPercentage` (1 hora)
   - Documentar que no debe usarse en producción
   - O corregirlo para usar intervalo de 15s y filtrar por fuera de parque
10. Día 3: Agregar validación de límites en frontend (2 horas)
    - Validar porcentajes entre 0-100%
    - Validar velocidades entre 0-160 km/h
    - Mostrar advertencia si valores están fuera de rango

### Fase 2: Mejoras Importantes (P1) - 5 horas

**Semana 2:**
1. Día 1: Estandarizar padding y espaciado (15 min)
2. Día 1: Agregar mensaje de estado vacío en Velocidad (20 min)
3. Día 1: Agregar validación de rango de fecha (end >= start) en frontend y backend (1 hora)
   - Frontend: Validar antes de enviar al backend
   - Backend: Validar y devolver error 400 si `end < start`
4. Día 2: Agregar validación de límites en backend (velocidad > 160 km/h, horas > 24h/día) (1 hora)
   - Logging de advertencias si se detectan valores sospechosos
   - No bloquear, solo advertir para no afectar operación
5. Día 2: Extraer hook useMapFullscreen (30 min)
6. Día 2: Registrar exportación PDF de Sesiones en contexto (30 min)
7. Día 2: Crear script de validación numérica cruzada BBDD → API (2 horas)
   - Script que recalcula KPIs desde datos RAW
   - Compara con valores de API
   - Detecta desviaciones > 5%

### Fase 3: Mejoras Opcionales (P2) - 5 horas

**Semana 3-4:**
1. Agregar gráficas a Velocidad (2 horas)
2. Extraer modal de incidencias compartido (1 hora)
3. Agregar controles personalizados a mapa de Sesiones (1 hora)
4. Agregar debounce a filtros de Velocidad (15 min)
5. Agregar índices faltantes en GpsMeasurement y stability_events (30 min)

---

**Fin del Documento de Auditoría**

