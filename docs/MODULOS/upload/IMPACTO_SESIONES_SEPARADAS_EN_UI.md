# 🔍 Impacto de Crear Sesiones Separadas en la UI

## 📋 Resumen

Este documento analiza cómo afectaría crear **sesiones separadas en BD** (una por cada sesión del archivo) a la visualización en la página de **Sesiones y Recorridos**.

**Conclusión**: ✅ **El cambio es SEGURO y NO afecta la visualización**. El sistema ya está diseñado para agrupar múltiples sesiones por día.

---

## ✅ Cómo Funciona Actualmente

### **1. Backend: Agrupación por Día**

#### **Endpoint: `getDailySummary`** (`TelemetryV2Controller.ts`)

```typescript
// Líneas 1195-1221
// Agrupa sesiones por vehículo y fecha
for (const session of sessions) {
    const dateKey = session.startTime.toISOString().split('T')[0]; // "2025-01-15"
    const summaryKey = `${session.vehicleId}_${dateKey}`; // "veh123_2025-01-15"
    
    if (!summaryMap.has(summaryKey)) {
        summaryMap.set(summaryKey, {
            vehicleId: session.vehicleId,
            date: dateKey,
            sessionIds: [], // ✅ Array de IDs de sesiones
            // ...
        });
    }
    
    const summary = summaryMap.get(summaryKey)!;
    summary.sessionIds.push(session.id); // ✅ Añade TODAS las sesiones del día
}
```

**✅ Funciona con múltiples sesiones**: Agrupa todas las sesiones del mismo día en un solo resumen.

#### **DailyMissionAnalyzer: Análisis por Día**

```typescript
// Líneas 147-162
const sessions = await prisma.session.findMany({
    where: {
        vehicleId: vehicle.id,
        startTime: {
            gte: startOfDay,  // 00:00:00 del día
            lte: endOfDay,    // 23:59:59 del día
        },
    },
    orderBy: { startTime: 'asc' },
});

// Procesa CADA sesión por separado
for (const session of sessions) {
    const mission = await this.processSession(session);
    missions.push(mission);
}
```

**✅ Funciona con múltiples sesiones**: Busca TODAS las sesiones del día y las procesa individualmente.

---

### **2. Frontend: Visualización Agregada**

#### **SessionsAndRoutesView: Filtrado por Día**

```typescript
// Líneas 700-769
// Filtra sesiones del día seleccionado
sessionsForDay = sessions.filter(session =>
    summary.sessionIds.includes(session.id) && // ✅ Usa sessionIds del resumen
    session.vehicleId === selectedVehicleId
);

// O fallback a dateKey
sessionsForDay = sessions.filter(session => {
    const matchesVehicle = session.vehicleId === selectedVehicleId;
    const matchesDate = session.dateKey === selectedDay; // ✅ Filtra por fecha
    return matchesVehicle && matchesDate;
});
```

**✅ Funciona con múltiples sesiones**: Filtra todas las sesiones del día y las agrega.

#### **Agregación de Rutas**

```typescript
// Líneas 855-954
// Carga ruta de CADA sesión del día
for (const session of sessionsForDay) {
    const response = await apiService.get(`/api/session-route/${session.id}`);
    
    // Agrega puntos GPS de todas las sesiones
    aggregatedRoute.push(...sessionData.route);
    aggregatedEvents.push(...sessionData.events);
    
    // Suma estadísticas
    aggregatedStats.validRoutePoints += sessionData.stats?.validRoutePoints || 0;
    aggregatedStats.totalEvents += sessionData.stats?.totalEvents || 0;
    // ...
}
```

**✅ Funciona con múltiples sesiones**: Agrega rutas y eventos de todas las sesiones del día.

---

## 🔄 Escenario con Sesiones Separadas

### **Situación Actual (Problema)**

**Archivo**: `ESTABILIDAD_DOBACK001_20250115.txt`
```
ESTABILIDAD;15/01/2025 08:00:00;DOBACK001;Sesión:1;
[datos sesión 1]

ESTABILIDAD;15/01/2025 10:30:15;DOBACK001;Sesión:2;
[datos sesión 2]

ESTABILIDAD;15/01/2025 14:00:30;DOBACK001;Sesión:3;
[datos sesión 3]
```

**BD Actual**:
```
Session {
    id: "session-123",
    vehicleId: "veh-001",
    startTime: "2025-01-15T00:00:00",
    endTime: "2025-01-15T23:59:59",
    // Todas las mediciones de las 3 sesiones se guardan aquí
}
```

**Visualización**:
- ✅ Se muestra correctamente
- ⚠️ Pero se pierde información de que eran 3 sesiones separadas

---

### **Situación Propuesta (Mejora)**

**Mismo archivo con 3 sesiones**

**BD Propuesta**:
```
Session {
    id: "session-123",
    vehicleId: "veh-001",
    startTime: "2025-01-15T08:00:00",
    endTime: "2025-01-15T10:30:00",
    sessionNumber: 1  // ✅ Número de sesión del archivo
}

Session {
    id: "session-124",
    vehicleId: "veh-001",
    startTime: "2025-01-15T10:30:15",
    endTime: "2025-01-15T14:00:00",
    sessionNumber: 2  // ✅ Número de sesión del archivo
}

Session {
    id: "session-125",
    vehicleId: "veh-001",
    startTime: "2025-01-15T14:00:30",
    endTime: "2025-01-15T20:00:00",
    sessionNumber: 3  // ✅ Número de sesión del archivo
}
```

**Visualización** (NO cambia):

1. **Backend `getDailySummary`**:
   ```typescript
   // Busca TODAS las sesiones del día
   const sessions = await prisma.session.findMany({
       where: {
           vehicleId: "veh-001",
           startTime: {
               gte: "2025-01-15T00:00:00",
               lte: "2025-01-15T23:59:59"
           }
       }
   });
   
   // Encuentra: session-123, session-124, session-125
   // Agrupa en un solo resumen:
   {
       date: "2025-01-15",
       sessionIds: ["session-123", "session-124", "session-125"], // ✅ 3 sesiones
       totalDistanceKm: 150.5,  // Suma de las 3
       totalDurationSeconds: 43200,  // Suma de las 3
       // ...
   }
   ```

2. **Frontend `SessionsAndRoutesView`**:
   ```typescript
   // Filtra por sessionIds del resumen
   sessionsForDay = sessions.filter(session =>
       summary.sessionIds.includes(session.id) // ✅ Encuentra las 3 sesiones
   );
   
   // Agrega rutas de las 3 sesiones
   for (const session of sessionsForDay) {
       // Carga ruta de session-123
       // Carga ruta de session-124
       // Carga ruta de session-125
       aggregatedRoute.push(...sessionData.route); // ✅ Agrega todas
   }
   ```

3. **Resultado Visual**:
   - ✅ **Mismo mapa agregado** con todas las rutas del día
   - ✅ **Mismas estadísticas** (distancia, duración, eventos)
   - ✅ **Mismo informe diario** con todas las misiones
   - ✅ **Mismo ranking** por día

---

## 📊 Comparación Visual

### **Antes (Sesión Única)**

```
UI: Sesiones y Recorridos
├── Vehículo: DOBACK001
├── Día: 15/01/2025
├── Resumen Diario:
│   ├── Distancia: 150.5 km
│   ├── Duración: 12:00
│   ├── Eventos: 25
│   └── Sesiones: 1  ⚠️ (pero en realidad eran 3)
└── Mapa: Ruta completa del día ✅
```

### **Después (Sesiones Separadas)**

```
UI: Sesiones y Recorridos
├── Vehículo: DOBACK001
├── Día: 15/01/2025
├── Resumen Diario:
│   ├── Distancia: 150.5 km  ✅ (mismo)
│   ├── Duración: 12:00      ✅ (mismo)
│   ├── Eventos: 25          ✅ (mismo)
│   └── Sesiones: 3          ✅ (correcto)
└── Mapa: Ruta completa del día ✅ (mismo)
```

**✅ La visualización es IDÉNTICA**, pero ahora refleja correctamente que hay 3 sesiones.

---

## 🔍 Detalles Técnicos

### **1. Filtrado por Fecha**

**Backend**:
```typescript
// getDailySummary agrupa por dateKey
const dateKey = session.startTime.toISOString().split('T')[0];
// "2025-01-15T08:00:00" → "2025-01-15"
// "2025-01-15T10:30:15" → "2025-01-15"
// "2025-01-15T14:00:30" → "2025-01-15"
// ✅ Todas se agrupan en el mismo resumen
```

**Frontend**:
```typescript
// Filtra por dateKey
sessionsForDay = sessions.filter(session => {
    const matchesDate = session.dateKey === selectedDay; // "2025-01-15"
    return matchesVehicle && matchesDate;
});
// ✅ Encuentra todas las sesiones del día
```

### **2. Agregación de Métricas**

**Backend**:
```typescript
// Suma métricas de todas las sesiones
summary.totalDistanceKm += sessionData.distanceKm;  // Suma de las 3
summary.totalDurationSeconds += sessionData.durationSeconds;  // Suma de las 3
summary.sessionIds.push(session.id);  // ["session-123", "session-124", "session-125"]
```

**Frontend**:
```typescript
// Agrega rutas de todas las sesiones
for (const session of sessionsForDay) {
    aggregatedRoute.push(...sessionData.route);  // Concatena todas las rutas
    aggregatedEvents.push(...sessionData.events);  // Concatena todos los eventos
}
```

### **3. DailyMissionAnalyzer**

```typescript
// Busca TODAS las sesiones del día
const sessions = await prisma.session.findMany({
    where: {
        vehicleId: vehicle.id,
        startTime: {
            gte: startOfDay,  // 2025-01-15T00:00:00
            lte: endOfDay,    // 2025-01-15T23:59:59
        },
    },
});

// Procesa CADA sesión → crea una Mission por sesión
for (const session of sessions) {
    const mission = await this.processSession(session);
    missions.push(mission);  // ✅ 3 misiones (una por sesión)
}
```

**✅ El informe diario mostrará 3 trayectos** (uno por cada sesión), lo cual es más preciso.

---

## ✅ Ventajas del Cambio

### **1. Información Más Precisa**

**Antes**:
- UI muestra: "1 sesión" (incorrecto)
- Realidad: 3 sesiones separadas

**Después**:
- UI muestra: "3 sesiones" (correcto)
- Realidad: 3 sesiones separadas

### **2. Análisis Individual Posible**

**Antes**:
- No se puede analizar cada sesión por separado
- No se puede ver gaps temporales entre sesiones

**Después**:
- ✅ Se puede analizar cada sesión individualmente
- ✅ Se pueden ver gaps temporales (ej: 10:30-14:00 sin datos)
- ✅ Se puede filtrar por sesión específica si fuera necesario

### **3. Informe Diario Más Detallado**

**Antes**:
- Informe diario: 1 trayecto (todo el día)

**Después**:
- Informe diario: 3 trayectos (uno por sesión)
- ✅ Más preciso para análisis de misiones
- ✅ Mejor narrativa (ej: "Sesión 1: Salida del parque", "Sesión 2: Reanudación tras reinicio")

### **4. Compatibilidad con fire-truck-app**

**Antes**:
- Si fire-truck-app crea múltiples sesiones por reinicios, se pierde esa información

**Después**:
- ✅ Se preserva la información de sesiones separadas
- ✅ Se puede rastrear cuándo hubo reinicios del sistema

---

## ⚠️ Consideraciones

### **1. Performance**

**Impacto**: Mínimo
- El backend ya busca todas las sesiones del día
- El frontend ya agrega múltiples sesiones
- Solo cambia que habrá más sesiones en BD (pero el filtrado es por fecha, no por número)

### **2. Queries de BD**

**Antes**:
```sql
SELECT * FROM Session 
WHERE vehicleId = 'veh-001' 
AND startTime >= '2025-01-15T00:00:00' 
AND startTime <= '2025-01-15T23:59:59';
-- Resultado: 1 sesión
```

**Después**:
```sql
SELECT * FROM Session 
WHERE vehicleId = 'veh-001' 
AND startTime >= '2025-01-15T00:00:00' 
AND startTime <= '2025-01-15T23:59:59';
-- Resultado: 3 sesiones
```

**✅ Misma query, más resultados** (pero el sistema ya está preparado para esto).

### **3. Cálculo de Métricas**

**Antes**:
- Métricas calculadas desde una sesión única

**Después**:
- Métricas calculadas sumando múltiples sesiones
- ✅ Más preciso (refleja gaps temporales)

---

## 📝 Implementación Propuesta

### **Cambio en `MassUploadController.processFile()`**

```typescript
// ANTES (actual)
const parsedResult = parseStabilityFile(file.buffer, descartes);
parsedData = parsedResult.sessions.flatMap(s => s.data);  // ⚠️ Aplana todas las sesiones

// Buscar UNA sesión principal
const mainSession = await prisma.session.findFirst({
    where: {
        vehicleId: session.vehicleId,
        startTime: {
            gte: new Date(`${session.date}T00:00:00Z`),
            lt: new Date(`${session.date}T23:59:59Z`)
        }
    }
});

// Guardar todas las mediciones en la misma sesión
await this.saveStabilityData(parsedData, mainSession.id);

// DESPUÉS (propuesto)
const parsedResult = parseStabilityFile(file.buffer, descartes);

// ✅ Crear UNA sesión por cada sesión detectada en el archivo
for (const parsedSession of parsedResult.sessions) {
    // Buscar o crear sesión específica
    let dbSession = await prisma.session.findFirst({
        where: {
            vehicleId: vehicle.id,
            startTime: {
                gte: new Date(parsedSession.startTime.getTime() - 60000), // ±1 minuto
                lte: new Date(parsedSession.startTime.getTime() + 60000)
            },
            sessionNumber: parsedSession.sessionNumber  // ✅ Filtrar por número de sesión
        }
    });
    
    if (!dbSession) {
        // Crear nueva sesión
        dbSession = await prisma.session.create({
            data: {
                vehicleId: vehicle.id,
                startTime: parsedSession.startTime,
                endTime: parsedSession.endTime,
                sessionNumber: parsedSession.sessionNumber,  // ✅ Número de sesión del archivo
                status: 'COMPLETED',
                // ...
            }
        });
    }
    
    // Guardar mediciones en esta sesión específica
    await this.saveStabilityData(parsedSession.data, dbSession.id);
}
```

---

## ✅ Checklist de Compatibilidad

### **Backend**

- [x] `getDailySummary` agrupa por fecha → ✅ Funciona con múltiples sesiones
- [x] `DailyMissionAnalyzer` busca por rango de fecha → ✅ Funciona con múltiples sesiones
- [x] Queries filtran por `startTime` (rango) → ✅ Funciona con múltiples sesiones

### **Frontend**

- [x] `SessionsAndRoutesView` filtra por `dateKey` → ✅ Funciona con múltiples sesiones
- [x] `SessionsAndRoutesView` usa `sessionIds` del resumen → ✅ Funciona con múltiples sesiones
- [x] Agregación de rutas itera sobre todas las sesiones → ✅ Funciona con múltiples sesiones
- [x] Ranking muestra `sessionsCount` → ✅ Mostrará número correcto

### **Visualización**

- [x] Mapa muestra ruta agregada → ✅ No cambia
- [x] Estadísticas suman todas las sesiones → ✅ No cambia
- [x] Informe diario muestra misiones → ✅ Mejora (más detallado)

---

## 🎯 Conclusión

### **✅ El Cambio es SEGURO**

1. ✅ **La UI seguirá mostrando todas las sesiones del día juntas**
2. ✅ **El mapa seguirá mostrando la ruta completa agregada**
3. ✅ **Las estadísticas seguirán siendo correctas** (suma de todas las sesiones)
4. ✅ **El informe diario será más preciso** (mostrará múltiples trayectos)

### **✅ Ventajas del Cambio**

1. ✅ **Información más precisa**: Refleja correctamente el número de sesiones
2. ✅ **Análisis mejorado**: Se puede analizar cada sesión por separado
3. ✅ **Mejor trazabilidad**: Se puede rastrear reinicios del sistema
4. ✅ **Compatibilidad con fire-truck-app**: Preserva información de sesiones múltiples

### **📊 Impacto Visual**

**Antes**: 
- Mapa: ✅ Ruta completa
- Estadísticas: ✅ Correctas
- Sesiones: ⚠️ Muestra "1" (incorrecto)

**Después**:
- Mapa: ✅ Ruta completa (igual)
- Estadísticas: ✅ Correctas (igual)
- Sesiones: ✅ Muestra "3" (correcto)

**✅ La visualización NO cambia**, solo se vuelve más precisa.

---

**Fecha de análisis**: 15/01/2025  
**Componentes analizados**: 
- `SessionsAndRoutesView.tsx`
- `TelemetryV2Controller.getDailySummary()`
- `DailyMissionAnalyzer.analyzeDay()`
- `MassUploadController.processFile()`

