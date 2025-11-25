# 🔴 PLAN DE CORRECCIÓN EXHAUSTIVA - SISTEMA DOBACKSOFT

## TODOS LOS PROBLEMAS Y SUS SOLUCIONES

---

## 1. PANEL DE CONTROL - KPIS MOSTRANDO 0

### VERIFICACIONES A REALIZAR:

1. ¿El endpoint `/api/kpis/summary` está respondiendo?
2. ¿Hay sesiones en el rango de fechas?
3. ¿Los `operational_state_segments` existen?
4. ¿Las duraciones se calculan correctamente?

### ACCIONES:

#### Acción 1.1: Añadir logging detallado en el cálculo de KPIs

**ARCHIVO:** `backend/src/routes/kpis.ts` línea 906-920

**AÑADIR ANTES DEL CÁLCULO:**
```typescript
logger.info('🔍 DEBUG: Estados operacionales', {
    totalStates: KPI_KEYS.length,
    durations: {
        clave0: durations[0],
        clave1: durations[1],
        clave2: durations[2],
        clave3: durations[3],
        clave5: durations[5]
    },
    durationsFormatted: {
        clave0: formatDuration(durations[0]),
        clave1: formatDuration(durations[1]),
        clave2: formatDuration(durations[2]),
        clave3: formatDuration(durations[3]),
        clave5: formatDuration(durations[5])
    },
    counts: {
        clave0: counts[0],
        clave1: counts[1],
        clave2: counts[2],
        clave3: counts[3],
        clave5: counts[5]
    },
    sessionIds_count: sessionIds.length
});
```

#### Acción 1.2: Verificar que `getStateDuration` no esté fallando

**ARCHIVO:** `frontend/src/hooks/useKPIs.ts` línea 138-141

**CAMBIAR:**
```typescript
const getStateDuration = useCallback((key: number): string => {
    const state = getStateByKey(key);
    const duration = state?.duration_formatted || '0d:00h:00m';
    
    // Debug temporal
    if (key === 1 || key === 2) {
        logger.debug(`getStateDuration(${key})`, { state, duration });
    }
    
    return duration;
}, [getStateByKey]);
```

#### Acción 1.3: Verificar respuesta del backend

**ARCHIVO:** `frontend/src/services/kpiService.ts`

**AÑADIR LOGGING:**
```typescript
// Después de recibir respuesta
logger.info('✅ Respuesta KPI Summary', {
    success: response.success,
    hasStates: !!response.data?.states,
    statesCount: response.data?.states?.states?.length || 0,
    firstState: response.data?.states?.states?.[0],
    hasActivity: !!response.data?.activity,
    activity: response.data?.activity
});
```

---

## 2. SESIONES Y RECORRIDOS NO FUNCIONAN

### VERIFICACIONES:

1. ¿El endpoint `/api/sessions` responde?
2. ¿Las sesiones tienen datos completos?
3. ¿La exportación PDF tiene todos los datos necesarios?

### ACCIONES:

#### Acción 2.1: Verificar carga de sesiones

**ARCHIVO:** `frontend/src/components/sessions/SessionsAndRoutesView.tsx` línea 400-450

**AÑADIR LOGGING:**
```typescript
logger.info('📊 Sesiones cargadas', {
    totalSessions: sessionsData?.length || 0,
    firstSession: sessionsData?.[0],
    hasData: Array.isArray(sessionsData) && sessionsData.length > 0
});
```

#### Acción 2.2: Verificar datos para exportación

**ARCHIVO:** `frontend/src/components/sessions/SessionsAndRoutesView.tsx` línea 70-75

**MEJORAR VALIDACIÓN:**
```typescript
if (!selectedSession || !routeData) {
    logger.error('❌ Faltan datos para exportar', {
        hasSession: !!selectedSession,
        sessionKeys: selectedSession ? Object.keys(selectedSession) : [],
        hasRouteData: !!routeData,
        routeKeys: routeData ? Object.keys(routeData) : [],
        routePoints: routeData?.route?.length || 0,
        events: routeData?.events?.length || 0
    });
    alert('No hay sesión o ruta seleccionada para exportar. Por favor selecciona una sesión de la lista.');
    return;
}
```

---

## 3. RANKINGS HAN DEJADO DE FUNCIONAR

### VERIFICACIONES:

1. ¿El endpoint `/api/hotspots/ranking` responde?
2. ¿El frontend está procesando correctamente la respuesta?
3. ¿Hay datos de eventos para generar rankings?

### ACCIONES:

#### Acción 3.1: Verificar endpoint de ranking de puntos negros

**ARCHIVO:** `backend/src/routes/hotspots.ts`

**BUSCAR ENDPOINT:** `/api/hotspots/ranking`

**AÑADIR LOGGING:**
```typescript
logger.info('📊 Ranking de puntos negros solicitado', {
    params: req.query,
    organizationId,
    vehicleIds,
    dateRange: { from, to }
});

// Después de obtener datos
logger.info('✅ Ranking generado', {
    totalZones: ranking.length,
    totalEvents: ranking.reduce((sum, z) => sum + z.totalEvents, 0),
    firstZone: ranking[0]
});
```

#### Acción 3.2: Verificar procesamiento en frontend

**ARCHIVO:** `frontend/src/components/stability/BlackSpotsTab.tsx` línea 268-300

**MEJORAR LOGGING:**
```typescript
logger.info('📊 Procesando ranking response', {
    success: rankingResponse.success,
    hasData: !!rankingResponse.data,
    dataKeys: rankingResponse.data ? Object.keys(rankingResponse.data) : [],
    rawData: rankingResponse.data
});

// Después de parsear
logger.info('✅ Ranking parseado', {
    rankingLength: rankingData.length,
    firstZone: rankingData[0],
    allZones: rankingData.slice(0, 3)
});
```

---

## 4. PDFS INCOMPLETOS

### VERIFICACIONES:

1. ¿Los datos se están capturando correctamente?
2. ¿Las imágenes se generan?
3. ¿El servicio PDF funciona?

### ACCIONES:

#### Acción 4.1: Verificar captura de datos

**ARCHIVOS:**
- `frontend/src/components/stability/BlackSpotsTab.tsx` - exportación puntos negros
- `frontend/src/components/speed/SpeedAnalysisTab.tsx` - exportación velocidad
- `frontend/src/components/sessions/SessionsAndRoutesView.tsx` - exportación sesiones

**AÑADIR EN CADA UNO:**
```typescript
logger.info('📄 Preparando exportación PDF', {
    tabName: 'NOMBRE_TAB',
    hasData: !!data,
    dataCount: data?.length || 0,
    kpis: kpis.length,
    hasTables: tables.length > 0,
    hasCharts: charts.length > 0,
    hasMap: !!mapImage
});
```

---

## RESUMEN DE CAMBIOS A REALIZAR

### ✅ COMPLETADOS:
1. Revertido formato de duración al original
2. Validación de coordenadas en mapas (esto está bien)
3. Descripciones de KPIs (esto está bien)
4. Manejo de errores en exportación (esto está bien)

### 🔧 PENDIENTES (CRÍTICOS):
1. Añadir logging detallado en cálculo de KPIs
2. Verificar por qué los datos están en 0
3. Verificar endpoints de ranking
4. Verificar carga de sesiones
5. Verificar generación de PDFs

### 📋 PASOS SIGUIENTES:

1. **Ejecutar backend con logging activado**
2. **Abrir panel de control y ver logs**
3. **Verificar respuesta de `/api/kpis/summary`**
4. **Verificar base de datos**:
   - ¿Hay sesiones?
   - ¿Hay operational_state_segments?
   - ¿Las duraciones son correctas?
5. **Probar cada endpoint individualmente**
6. **Corregir problemas uno por uno**

---

## 🎯 PRIORIDADES

### PRIORIDAD 1 (URGENTE):
- Verificar por qué los KPIs muestran 0
- Añadir logging para diagnóstico

### PRIORIDAD 2 (ALTA):
- Corregir rankings
- Corregir sesiones

### PRIORIDAD 3 (MEDIA):
- Verificar PDFs
- Mejorar mensajes de error

