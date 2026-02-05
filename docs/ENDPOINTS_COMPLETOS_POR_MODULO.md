# 📡 Endpoints Completos por Módulo - DobackSoft

**Fecha:** 2026-01-23  
**Versión:** 1.0  
**Objetivo:** Documentar todos los endpoints utilizados por cada módulo

---

## 📋 Índice

1. [Panel de Control](#panel-de-control)
2. [Puntos Negros](#puntos-negros)
3. [Velocidad](#velocidad)
4. [Visor Operativo](#visor-operativo)
5. [Formación](#formación)
6. [Autenticación](#autenticación)
7. [Upload](#upload)

---

## 🏠 Panel de Control

### GET /api/kpis/summary

**Descripción:** Resumen de KPIs ejecutivos

**Parámetros:**
- `organizationId` (query, requerido) - ID de organización
- `vehicleIds[]` (query, opcional) - Array de IDs de vehículos
- `startDate` (query, opcional) - Fecha inicio (YYYY-MM-DD)
- `endDate` (query, opcional) - Fecha fin (YYYY-MM-DD)
- `from` (query, opcional) - Alias de startDate
- `to` (query, opcional) - Alias de endDate

**Respuesta:**
```typescript
{
    data: {
        states: {
            clave_0: { total_seconds: number },
            clave_2: { total_seconds: number },
            clave_5: { total_seconds: number }
        },
        activity: {
            total_distance_km: number,
            total_duration_seconds: number
        },
        stability: {
            total_events: number,
            grave: number,
            moderada: number,
            leve: number
        },
        quality: {
            availability_percentage: number
        }
    }
}
```

**Uso en Frontend:**
- `frontend/src/hooks/useKPIs.ts`
- `frontend/src/components/kpi/NewExecutiveKPIDashboard.tsx`

---

### GET /api/dashboard/metrics

**Descripción:** Métricas generales del dashboard

**Parámetros:**
- `organizationId` (query, requerido)
- `vehicleIds[]` (query, opcional)
- `startDate` (query, opcional)
- `endDate` (query, opcional)

**Respuesta:**
```typescript
{
    data: {
        totalVehicles: number,
        activeVehicles: number,
        totalStabilitySessions: number,
        totalGPSSessions: number,
        totalAlerts: number,
        activeAlerts: number
    }
}
```

**Uso en Frontend:**
- `frontend/src/components/DashboardKPI.tsx`

---

### GET /api/kpis/calculate

**Descripción:** Calcular KPIs avanzados

**Parámetros:**
- `organizationId` (query, requerido)
- `vehicleIds[]` (query, opcional)
- `startDate` (query, opcional)
- `endDate` (query, opcional)

**Respuesta:**
```typescript
{
    data: {
        mainBoxes: KPICard[],
        speedBoxes: KPICard[],
        speedExcessBoxes: KPICard[],
        eventBoxes: KPICard[]
    }
}
```

**Uso en Frontend:**
- `frontend/src/components/AdvancedKPIDashboard.tsx`

---

### GET /api/kpis/operational

**Descripción:** KPIs operacionales

**Parámetros:**
- `organizationId` (query, requerido)
- `vehicleIds[]` (query, opcional)
- `startDate` (query, opcional)
- `endDate` (query, opcional)

**Respuesta:**
```typescript
{
    data: {
        km_total: number,
        rotativo_on_percentage: number,
        total_incidents: number,
        driving_hours_formatted: string
    }
}
```

**Uso en Frontend:**
- `frontend/src/components/Dashboard/ExecutiveDashboard/tabs/KPIsTab.tsx`

---

## 📍 Puntos Negros

### GET /api/hotspots/critical-points

**Descripción:** Clusters de eventos de estabilidad

**Parámetros:**
- `organizationId` (query, requerido)
- `vehicleIds[]` (query, opcional)
- `startDate` (query, opcional)
- `endDate` (query, opcional)
- `severity` (query, opcional) - 'all' | 'grave' | 'moderada' | 'leve'
- `rotativoOn` (query, opcional) - 'all' | 'on' | 'off'
- `clusterRadius` (query, opcional) - Radio en metros (default: 30)
- `mode` (query, opcional) - 'cluster' | 'single'
- `turnDirection` (query, opcional) - 'all' | 'derecha' | 'izquierda' | 'frontal'
- `eventType` (query, opcional) - 'all' | 'CURVA' | 'FRENADA' | 'ACELERACION' | 'VUELCO'

**Respuesta:**
```typescript
{
    clusters: Array<{
        id: string,
        lat: number,
        lng: number,
        totalEvents: number,
        severity: {
            grave: number,
            moderada: number,
            leve: number
        },
        dominantSeverity: 'grave' | 'moderada' | 'leve',
        events: StabilityEvent[]
    }>,
    ranking: Array<{
        id: string,
        lat: number,
        lng: number,
        totalEvents: number,
        grave: number,
        moderada: number,
        leve: number,
        frequency: number
    }>,
    statistics: {
        totalClusters: number,
        totalEvents: number,
        eventsBySeverity: {
            grave: number,
            moderada: number,
            leve: number
        }
    },
    totals: {
        totalEvents: number,
        eventsWithoutCoords: number
    }
}
```

**Uso en Frontend:**
- `frontend/src/hooks/useUnifiedDataLoader.ts` (useBlackSpotsData)
- `frontend/src/components/stability/BlackSpotsTab.tsx`

---

### GET /api/hotspots/ranking

**Descripción:** Ranking de zonas críticas

**Parámetros:**
- Mismos que `/api/hotspots/critical-points`

**Respuesta:**
```typescript
Array<{
    id: string,
    lat: number,
    lng: number,
    totalEvents: number,
    grave: number,
    moderada: number,
    leve: number,
    frequency: number,
    location?: string
}>
```

**Uso en Frontend:**
- `frontend/src/components/stability/BlackSpotsTab.tsx`

---

## 🚗 Velocidad

### GET /api/speed-analysis/violations

**Descripción:** Lista de violaciones de velocidad

**Parámetros:**
- `organizationId` (query, requerido)
- `vehicleIds[]` (query, opcional)
- `startDate` (query, opcional)
- `endDate` (query, opcional)
- `rotativoOn` (query, opcional) - 'all' | 'on' | 'off'
- `violationType` (query, opcional) - 'all' | 'grave' | 'moderada' | 'leve'
- `roadType` (query, opcional) - Tipo de vía

**Respuesta:**
```typescript
Array<{
    id: string,
    vehicleId: string,
    vehicleName: string,
    sessionId: string,
    timestamp: string,
    lat: number,
    lng: number,
    speed: number,
    speedLimit: number,
    excess: number,
    violationType: 'grave' | 'moderada' | 'leve' | 'correcto',
    rotativoOn: boolean,
    inPark: boolean,
    roadType: string
}>
```

**Uso en Frontend:**
- `frontend/src/hooks/useUnifiedDataLoader.ts` (useSpeedData)
- `frontend/src/components/speed/SpeedAnalysisTab.tsx`

---

### GET /api/speed-analysis/critical-zones

**Descripción:** Zonas críticas de velocidad

**Parámetros:**
- Mismos que `/api/speed-analysis/violations`

**Respuesta:**
```typescript
Array<{
    id: string,
    lat: number,
    lng: number,
    totalViolations: number,
    grave: number,
    moderada: number,
    leve: number,
    avgExcess: number,
    maxExcess: number
}>
```

**Uso en Frontend:**
- `frontend/src/components/speed/SpeedAnalysisTab.tsx`

---

### GET /api/speed-analysis/stats

**Descripción:** Estadísticas de velocidad

**Parámetros:**
- Mismos que `/api/speed-analysis/violations`

**Respuesta:**
```typescript
{
    total: number,
    graves: number,
    moderadas: number,
    leves: number,
    correctos: number,
    withRotativo: number,
    withoutRotativo: number,
    avgSpeedExcess: number
}
```

**Uso en Frontend:**
- `frontend/src/components/speed/SpeedAnalysisTab.tsx`

---

### GET /api/speed-analysis/summary

**Descripción:** Resumen de análisis de velocidad

**Parámetros:**
- Mismos que `/api/speed-analysis/violations`

**Respuesta:**
```typescript
{
    totalViolations: number,
    avgSpeed: number,
    maxSpeed: number,
    avgExcess: number,
    maxExcess: number
}
```

**Uso en Frontend:**
- `frontend/src/components/speed/SpeedAnalysisTab.tsx`

---

## 🗺️ Visor Operativo

### GET /api/telemetry-v2/sessions

**Descripción:** Listar sesiones

**Parámetros:**
- `organizationId` (query, requerido)
- `vehicleId` (query, opcional)
- `startDate` (query, opcional)
- `endDate` (query, opcional)
- `page` (query, opcional) - Número de página (default: 1)
- `limit` (query, opcional) - Elementos por página (default: 50)

**Respuesta:**
```typescript
{
    sessions: Array<{
        id: string,
        vehicleId: string,
        vehicleName: string,
        startTime: string,
        endTime: string,
        startDateIso: string,
        endDateIso: string,
        dateKey: string,
        duration: string,
        durationSeconds: number,
        distance: number,
        status: 'completed' | 'active' | 'interrupted',
        avgSpeed: number,
        maxSpeed: number
    }>,
    total: number,
    page: number,
    limit: number
}
```

**Uso en Frontend:**
- `frontend/src/hooks/useUnifiedDataLoader.ts` (useSessionsData)
- `frontend/src/components/sessions/SessionsAndRoutesView.tsx`

---

### GET /api/telemetry-v2/sessions/:id/route

**Descripción:** Ruta GPS completa de sesión

**Parámetros:**
- `id` (path, requerido) - ID de sesión

**Respuesta:**
```typescript
Array<{
    lat: number,
    lng: number,
    speed: number,
    timestamp: string,
    heading?: number,
    altitude?: number
}>
```

**Uso en Frontend:**
- `frontend/src/components/sessions/SessionsAndRoutesView.tsx`

---

### GET /api/telemetry-v2/sessions/:id/route/overview

**Descripción:** Ruta GPS simplificada (500-2000 puntos)

**Parámetros:**
- `id` (path, requerido) - ID de sesión

**Respuesta:**
```typescript
Array<{
    lat: number,
    lng: number,
    speed: number,
    timestamp: string
}>
```

**Uso en Frontend:**
- `frontend/src/components/maps/RouteMapComponent.tsx`

---

### GET /api/telemetry-v2/sessions/:id/route/range

**Descripción:** Ruta GPS por ventana temporal

**Parámetros:**
- `id` (path, requerido) - ID de sesión
- `from` (query, requerido) - Timestamp inicio
- `to` (query, requerido) - Timestamp fin

**Respuesta:**
```typescript
Array<{
    lat: number,
    lng: number,
    speed: number,
    timestamp: string
}>
```

**Uso en Frontend:**
- `frontend/src/components/formacion/DualTimelineViewer.tsx`

---

### GET /api/telemetry-v2/sessions/:id/events

**Descripción:** Eventos de sesión

**Parámetros:**
- `id` (path, requerido) - ID de sesión

**Respuesta:**
```typescript
{
    stabilityEvents: Array<StabilityEvent>,
    speedViolations: Array<SpeedViolation>
}
```

**Uso en Frontend:**
- `frontend/src/components/sessions/SessionsAndRoutesView.tsx`

---

### GET /api/telemetry-v2/sessions/:id/timeline

**Descripción:** Timeline completo de sesión

**Parámetros:**
- `id` (path, requerido) - ID de sesión

**Respuesta:**
```typescript
{
    timeline: Array<{
        lat: number,
        lng: number,
        speed: number,
        timestamp: string,
        stability?: {
            si: number,
            lateralAccel: number,
            longitudinalAccel: number
        }
    }>,
    stabilityEvents: Array<StabilityEvent>,
    metrics: {
        totalDurationSeconds: number,
        totalDistanceKm: number,
        avgSpeed: number,
        maxSpeed: number
    }
}
```

**Uso en Frontend:**
- `frontend/src/hooks/useUnifiedDataLoader.ts` (useSessionsTimeline)
- `frontend/src/components/formacion/DualTimelineViewer.tsx`

---

## 🎓 Formación

### GET /api/case-studies

**Descripción:** Listar casos de estudio

**Parámetros:**
- `organizationId` (query, requerido)
- `type` (query, opcional) - 'good_practice' | 'common_error' | 'critical_case'
- `tags` (query, opcional) - Array de tags
- `favorite` (query, opcional) - boolean
- `search` (query, opcional) - Búsqueda por texto

**Respuesta:**
```typescript
Array<{
    id: string,
    sessionId: string,
    vehicleId: string,
    vehicleName: string,
    date: string,
    title: string,
    description: string,
    category: 'good_practice' | 'common_error' | 'critical_case',
    tags: string[],
    score: number,
    favorite: boolean,
    metadata: {
        duration: number,
        distance: number,
        events: number
    },
    createdAt: string,
    updatedAt: string
}>
```

**Uso en Frontend:**
- `frontend/src/pages/formacion/CasosEstudioPage.tsx`

---

### POST /api/case-studies

**Descripción:** Crear caso de estudio

**Body:**
```typescript
{
    sessionId: string,
    vehicleId: string,
    vehicleName: string,
    date: string,
    title: string,
    description: string,
    category: 'good_practice' | 'common_error' | 'critical_case',
    tags: string[],
    score: number,
    metadata: {
        duration: number,
        distance: number,
        events: number
    }
}
```

**Respuesta:**
```typescript
{
    id: string,
    // ... mismo formato que GET
}
```

**Uso en Frontend:**
- `frontend/src/components/formacion/SaveCaseStudyModal.tsx`

---

### GET /api/case-studies/:id

**Descripción:** Obtener caso de estudio

**Parámetros:**
- `id` (path, requerido) - ID de caso

**Respuesta:**
```typescript
{
    id: string,
    // ... mismo formato que GET /api/case-studies
}
```

**Uso en Frontend:**
- `frontend/src/pages/formacion/CasosEstudioPage.tsx`

---

### PUT /api/case-studies/:id

**Descripción:** Actualizar caso de estudio

**Parámetros:**
- `id` (path, requerido) - ID de caso

**Body:**
```typescript
{
    title?: string,
    description?: string,
    category?: 'good_practice' | 'common_error' | 'critical_case',
    tags?: string[],
    score?: number,
    favorite?: boolean
}
```

**Respuesta:**
```typescript
{
    id: string,
    // ... caso actualizado
}
```

**Uso en Frontend:**
- `frontend/src/pages/formacion/CasosEstudioPage.tsx`

---

### DELETE /api/case-studies/:id

**Descripción:** Eliminar caso de estudio

**Parámetros:**
- `id` (path, requerido) - ID de caso

**Respuesta:**
```typescript
{
    success: boolean
}
```

**Uso en Frontend:**
- `frontend/src/pages/formacion/CasosEstudioPage.tsx`

---

## 🔐 Autenticación

### POST /api/auth/login

**Descripción:** Iniciar sesión

**Body:**
```typescript
{
    email: string,
    password: string
}
```

**Respuesta:**
```typescript
{
    token: string,
    user: {
        id: string,
        email: string,
        role: 'ADMIN' | 'MANAGER',
        organizationId: string
    }
}
```

---

### POST /api/auth/logout

**Descripción:** Cerrar sesión

**Respuesta:**
```typescript
{
    success: boolean
}
```

---

### GET /api/auth/me

**Descripción:** Obtener usuario actual

**Respuesta:**
```typescript
{
    id: string,
    email: string,
    role: 'ADMIN' | 'MANAGER',
    organizationId: string
}
```

---

## 📤 Upload

### POST /api/upload/unified

**Descripción:** Subir archivos (GPS, Rotativo, Estabilidad)

**Body:**
- `files` (FormData, requerido) - Array de archivos

**Respuesta:**
```typescript
{
    sessions: Array<{
        id: string,
        vehicleId: string,
        startTime: string,
        endTime: string
    }>,
    errors: Array<{
        file: string,
        message: string
    }>,
    warnings: Array<{
        file: string,
        message: string
    }>
}
```

**Uso en Frontend:**
- `frontend/src/pages/UploadPage.tsx`

---

## 📝 Notas

- Todos los endpoints requieren autenticación (excepto `/api/auth/login`)
- Todos los endpoints filtran por `organizationId` automáticamente
- Formatos de fecha: `YYYY-MM-DD` para fechas, ISO 8601 para timestamps
- Paginación: `page` y `limit` en queries

---

**Última actualización:** 2026-01-23
