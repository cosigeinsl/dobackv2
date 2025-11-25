# 🔧 PLAN DE CORRECCIÓN PARA PDFs INCOMPLETOS

## 🎯 PROBLEMAS IDENTIFICADOS

### 1. ❌ Puntos Negros muestra 0 eventos
**Ubicación**: `frontend/src/components/stability/BlackSpotsTab.tsx:529-530`
**Causa**: Los datos de `ranking` no se están pasando correctamente al PDF
**Impacto**: PDF muestra "0 zonas críticas" cuando deberían ser 13

### 2. ❌ Velocidad muestra "Invalid Date"
**Ubicación**: `frontend/src/components/speed/SpeedAnalysisTab.tsx:475-480, 504-510`
**Causa**: El timestamp no se está formateando correctamente
**Impacto**: Todas las fechas en el PDF aparecen como "Invalid Date"

### 3. ❌ Mapa no se centra en el parque del vehículo
**Ubicación**: `frontend/src/components/speed/SpeedAnalysisTab.tsx:619`
**Causa**: Centro del mapa hardcodeado a Madrid centro [40.5149, -3.7578]
**Impacto**: Mapa no muestra la zona correcta (Alcobendas)

### 4. ❌ Sesiones y Recorridos no exporta PDF
**Ubicación**: `frontend/src/components/sessions/SessionsAndRoutesView.tsx`
**Causa**: Falta verificar el flujo completo de exportación
**Impacto**: Botón de exportar no genera PDF

---

## 🔧 SOLUCIONES

### PROBLEMA 1: Puntos Negros - 0 eventos

**Archivo**: `frontend/src/components/stability/BlackSpotsTab.tsx`

#### Análisis del Flujo Actual:
```typescript
// Línea 529-530
const totalEvents = ranking.reduce((sum, spot) => sum + (spot.totalEvents || 0), 0);
const graveSpots = ranking.filter(spot => spot.grave > 0).length;
```

**Issue**: El estado `ranking` depende de `clusters` que se obtienen del backend.

#### Corrección Necesaria:
1. Verificar que `clusters` contenga datos antes de exportar
2. Agregar logging para debug
3. Usar `apiTotals` como fallback

**Código Corregido**:
```typescript
// Línea 526 - Agregar validación
const handleExportPDF = useCallback(async () => {
    try {
        // ✅ VALIDACIÓN: Verificar que hay datos antes de exportar
        if (!ranking || ranking.length === 0) {
            logger.warn('No hay datos de ranking para exportar', { 
                clusters: clusters.length, 
                ranking: ranking.length 
            });
            alert('No hay datos de puntos negros para exportar. Por favor, asegúrese de que los filtros no estén vacíos.');
            return;
        }
        
        logger.info('Exportando PDF de puntos negros', { 
            rankingLength: ranking.length,
            clustersLength: clusters.length 
        });
        
        const totalEvents = ranking.reduce((sum, spot) => sum + (spot.totalEvents || 0), 0);
        const graveSpots = ranking.filter(spot => spot.grave > 0).length;

        // ✅ LOG adicional
        logger.info('Datos calculados para PDF', { 
            totalEvents, 
            graveSpots, 
            rankingLength: ranking.length 
        });
```

---

### PROBLEMA 2: Velocidad - "Invalid Date"

**Archivo**: `frontend/src/components/speed/SpeedAnalysisTab.tsx`

#### Análisis del Problema:
```typescript
// Línea 475-480
const violationsData = violationsToInclude.map(v => ({
    timestamp: new Date(v.timestamp).toLocaleString('es-ES', {
        day: '2-digit',
        month: '2-digit',
        hour: '2-digit',
        minute: '2-digit'
    }), // ❌ Si v.timestamp no es válido → "Invalid Date"
```

**Issue**: `v.timestamp` puede estar en formato incorrecto o ser null/undefined.

#### Corrección Necesaria:
1. Validar que el timestamp existe
2. Parsear correctamente el timestamp
3. Fallback para valores inválidos

**Código Corregido**:
```typescript
// Función helper para formatear fechas (agregar al inicio del componente)
const formatTimestamp = (timestamp: string | number | Date | null | undefined): string => {
    if (!timestamp) return 'N/A';
    
    try {
        const date = new Date(timestamp);
        if (isNaN(date.getTime())) {
            logger.warn('Timestamp inválido', { timestamp });
            return 'N/A';
        }
        
        return date.toLocaleString('es-ES', {
            day: '2-digit',
            month: '2-digit',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit'
        });
    } catch (error) {
        logger.error('Error formateando timestamp', { timestamp, error });
        return 'N/A';
    }
};

// Línea 474-490 - CORREGIDO
const violationsData = violationsToInclude.map(v => ({
    timestamp: formatTimestamp(v.timestamp), // ✅ Usa función helper
    vehicleName: v.vehicleName || 'N/A',
    location: `${v.lat?.toFixed(4)}, ${v.lng?.toFixed(4)}`,
    speed: v.speed,
    speedLimit: v.speedLimit,
    excess: parseFloat((v.speed - v.speedLimit).toFixed(2)),
    violationType: v.violationType,
    rotativoOn: v.rotativoOn,
    roadType: v.roadType,
    coordinates: { lat: v.lat, lng: v.lng }
}));

// Línea 497-519 - CORREGIDO
const violationRows = violationsToInclude.map(v => [
    v.vehicleName || 'N/A',
    v.violationType || 'N/A',
    `${v.speed} km/h`,
    `${v.speedLimit} km/h`,
    `${(v.speed - v.speedLimit).toFixed(1)} km/h`,
    v.rotativoOn ? 'Sí' : 'No',
    formatTimestamp(v.timestamp) // ✅ Usa función helper
]);
```

---

### PROBLEMA 3: Mapa no se centra en parque

**Archivo**: `frontend/src/components/speed/SpeedAnalysisTab.tsx`

#### Análisis del Problema:
```typescript
// Línea 617-623
mapData: mapImage ? {
    type: 'speed' as const,
    center: [40.5149, -3.7578] as [number, number], // ❌ HARDCODEADO
    zoom: 12,
    points: violations.length,
    image: mapImage
} : undefined,
```

**Issue**: El centro está hardcodeado en lugar de calcularse dinámicamente.

#### Corrección Necesaria:
1. Calcular el centro basado en las violaciones
2. Si el vehículo tiene parque asignado, usar sus coordenadas
3. Fallback a Madrid centro solo si no hay datos

**Código Corregido**:
```typescript
// Función helper para calcular centro del mapa (agregar antes de handleExportPDF)
const calculateMapCenter = useCallback((): [number, number] => {
    // 1. Si hay violaciones, calcular centro basado en ellas
    if (violations.length > 0) {
        const validViolations = violations.filter(v => v.lat && v.lng);
        if (validViolations.length > 0) {
            const avgLat = validViolations.reduce((sum, v) => sum + v.lat, 0) / validViolations.length;
            const avgLng = validViolations.reduce((sum, v) => sum + v.lng, 0) / validViolations.length;
            logger.info('Centro calculado desde violaciones', { avgLat, avgLng });
            return [avgLat, avgLng];
        }
    }
    
    // 2. TODO: Si el vehículo tiene parque asignado, usar sus coordenadas
    // const vehicleData = vehicles.find(v => v.id === selectedVehicleId);
    // if (vehicleData?.parkLocation) {
    //     return [vehicleData.parkLocation.lat, vehicleData.parkLocation.lng];
    // }
    
    // 3. Fallback a Madrid centro
    logger.warn('Usando centro por defecto (Madrid)');
    return [40.5149, -3.7578];
}, [violations]);

// Línea 617-623 - CORREGIDO
mapData: mapImage ? {
    type: 'speed' as const,
    center: calculateMapCenter(), // ✅ Calcula dinámicamente
    zoom: violations.length > 0 ? 13 : 12, // Zoom más cercano si hay violaciones
    points: violations.length,
    image: mapImage
} : undefined,
```

---

### PROBLEMA 4: Sesiones y Recorridos no exporta

**Archivo**: `frontend/src/components/sessions/SessionsAndRoutesView.tsx`

#### Análisis Necesario:
1. Verificar que el botón "Exportar PDF" esté conectado correctamente
2. Verificar que `useRouteExportFunction` se llame correctamente
3. Verificar que los datos estén disponibles al momento de exportar

**Correcciones Necesarias**:
```typescript
// En SessionsAndRoutesView.tsx - Buscar el botón de exportar
// Agregar logging para debug
const handleExportClick = async () => {
    try {
        logger.info('Iniciando exportación de sesión/recorrido', {
            selectedSession: selectedSession?.id,
            hasRouteData: !!routeData
        });
        
        if (!selectedSession || !routeData) {
            alert('Por favor, seleccione una sesión con datos de recorrido para exportar.');
            return;
        }
        
        await exportRouteReport(selectedSession, routeData, viewMode, allSessions);
        
        logger.info('Exportación completada exitosamente');
    } catch (error) {
        logger.error('Error en exportación', { error });
        alert(`Error al exportar: ${error instanceof Error ? error.message : 'Error desconocido'}`);
    }
};
```

---

## 📋 ARCHIVOS A MODIFICAR

### 1. `frontend/src/components/stability/BlackSpotsTab.tsx`
- Línea 526: Agregar validación de datos antes de exportar
- Línea 529: Agregar logging de datos
- Agregar fallback para casos sin datos

### 2. `frontend/src/components/speed/SpeedAnalysisTab.tsx`
- Línea ~170: Agregar función `formatTimestamp`
- Línea ~400: Agregar función `calculateMapCenter`
- Línea 475: Usar `formatTimestamp` para timestamps
- Línea 504: Usar `formatTimestamp` en tabla
- Línea 619: Usar `calculateMapCenter()` para centro del mapa

### 3. `frontend/src/components/sessions/SessionsAndRoutesView.tsx`
- Verificar conexión del botón exportar
- Agregar logging en función de exportación
- Mejorar manejo de errores

---

## ✅ CHECKLIST DE VERIFICACIÓN

Después de aplicar las correcciones:

### Puntos Negros
- [ ] PDF muestra 13 eventos (no 0)
- [ ] Mapa se incluye en el PDF
- [ ] Ranking de puntos negros aparece completo
- [ ] Severidades clasificadas correctamente

### Velocidad
- [ ] Fechas aparecen como "20/11/2025, 11:07" (no "Invalid Date")
- [ ] Mapa centrado en zona de Alcobendas (no Madrid centro)
- [ ] 14 violaciones listadas correctamente
- [ ] Tabla de análisis por vehículo completa

### Sesiones y Recorridos
- [ ] Botón "Exportar PDF" funciona
- [ ] PDF se genera con mapa de recorrido
- [ ] Datos de sesión completos
- [ ] Eventos de estabilidad incluidos

---

## 🚀 ORDEN DE IMPLEMENTACIÓN

1. **Velocidad** (más crítico - "Invalid Date")
2. **Puntos Negros** (segunda prioridad - 0 eventos)
3. **Sesiones** (verificación de exportación)
4. **Pruebas completas** con datos reales del 20/11/2025

