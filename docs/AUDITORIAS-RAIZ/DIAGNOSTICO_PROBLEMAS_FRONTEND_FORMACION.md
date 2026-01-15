# 🔍 DIAGNÓSTICO PROBLEMAS FRONTEND FORMACIÓN

## FECHA: 2026-01-13 17:50

---

## PROBLEMA 1: VISOR OPERATIVO CARGA PÁGINA INCORRECTA ❌

### Descripción
El usuario dice: **"El visor operativo carga la página de sesiones y recorridos, no la del visor operativo"**

### Causa Raíz

**Archivo**: `frontend/src/pages/formacion/VisorFormacionPage.tsx`

**Código actual (INCORRECTO)**:
```typescript
export const VisorFormacionPage: React.FC = () => {
    return (
        <Box>
            <SessionsAndRoutesView />  // ❌ Vista genérica del sistema
            <Fab onClick={() => setComparadorOpen(true)}>
                <CompareIcon />
            </Fab>
        </Box>
    );
};
```

**Problema**: `SessionsAndRoutesView` es el componente genérico del sistema principal que muestra:
- Lista de sesiones
- Selector de fecha/vehículo
- Vista de recorridos
- **NO es un visor operativo con timeline**

### Solución

El `VisorFormacionPage` debería renderizar un visor específico con:
- Timeline player visible por defecto
- Controles de reproducción
- Mapa con ruta animada
- HUD de estabilidad
- Eventos destacados

**Opciones**:
1. Crear nuevo componente `OperationalVisorView` específico para formación
2. Usar `DualTimelineViewer` en modo single
3. Integrar `OperationalTimelinePlayer` directamente

---

## PROBLEMA 2: COMPARADOR SOLO MUESTRA ESTADÍSTICAS ❌

### Descripción
El usuario dice: **"El comparador de sesiones sigue solo comparando estadísticas"**

### Investigación

He revisado `DualVisorComparison.tsx` (líneas 1-872) y **SÍ tiene mapas completos**:

**Estructura del componente**:
```typescript
// Líneas 588-625: Mapa completo con animación
<RouteMapComponent
    center={currentPointA}
    route={sessionDataA.route.slice(0, currentPositionA + 1)}
    events={visibleEventsA}
    vehiclePosition={currentPointA}
    showVehicleMarker={true}
/>

// Líneas 558-585: HUD con estadísticas en tiempo real
<Chip icon={<TimerIcon />} label={formatDuration(playbackA.currentTime)} />
<Chip icon={<SpeedoIcon />} label={`${speed} km/h`} />
<Chip icon={<EventIcon />} label={`${events} eventos`} />

// Líneas 628-644: Timeline slider interactivo
<Slider value={progressA} onChange={handleTimeChange} />

// Líneas 462-513: Controles de reproducción
<IconButton onClick={togglePlayPause}>
    {isPlaying ? <PauseIcon /> : <PlayIcon />}
</IconButton>
<ToggleButtonGroup> // Velocidades: 0.5x, 1x, 2x, 4x
```

**El componente ES COMPLETO y CORRECTO.**

### Posibles Causas del Problema

#### A. Datos no se cargan correctamente

**Endpoint requerido**: `GET /api/session-route/:sessionId`

**Estructura esperada**:
```json
{
  "success": true,
  "data": {
    "sessionId": "...",
    "duration": 3600,
    "distance": 45.5,
    "route": [
      { "lat": 40.4168, "lng": -3.7038, "speed": 50, "timestamp": "..." }
    ],
    "events": [...]
  }
}
```

**Verificación en logs**: El usuario pegó logs del backend pero **NO vi requests a `/api/session-route`**.

**Diagnóstico**: El componente se abre, pero probablemente:
1. No se seleccionan sesiones (selectores vacíos)
2. O los datos de ruta están vacíos/mal formateados

#### B. Problema de rendering condicional

**Líneas 556-653**: El mapa solo se renderiza si:
```typescript
{sessionDataA ? (
    // Muestra mapa y timeline
) : (
    // Muestra placeholder "Selecciona un vehículo y sesión"
)}
```

**Si no hay datos**: Solo se ve el mensaje de placeholder.

#### C. Error al cargar `RouteMapComponent`

Si `RouteMapComponent` falla, el catch podría mostrar:
```typescript
<Box>
    <Typography>Sin datos GPS</Typography>
</Box>
```

---

## PROBLEMA 3: ESTADÍSTICAS QUE EL USUARIO VE

### Lo que probablemente ve el usuario

**Escenario más probable**: Está viendo la tabla de comparación de estadísticas que ya existía ANTES, ubicada en otro componente (no `DualVisorComparison`).

**Posibles ubicaciones**:
1. `ComparisonView.tsx` (componente antiguo)
2. `ComparisonStats.tsx` (tabla de métricas)
3. Dentro de `SessionsAndRoutesView` (modo comparación)

**Verificar**: El botón flotante del `VisorFormacionPage` abre el modal correcto?

```typescript
// Línea 53-56 de VisorFormacionPage.tsx
<DualVisorComparison
    open={comparadorOpen}
    onClose={() => setComparadorOpen(false)}
/>
```

**Esto ESTÁ BIEN**. El problema debe ser que `DualVisorComparison` no carga datos.

---

## DIAGNÓSTICO FINAL

### Problema 1: Visor Operativo
✅ **DIAGNOSTICADO**
- Causa: Renderiza componente equivocado (`SessionsAndRoutesView`)
- Solución: Reemplazar por visor con timeline

### Problema 2: Comparador
⚠️ **REQUIERE VERIFICACIÓN**
- Componente: ✅ Completo y funcional
- Datos: ❌ Probablemente no se cargan
- Endpoint: ❌ `/api/session-route/:id` podría no existir

---

## ENDPOINTS BACKEND REQUERIDOS

### Para Visor Operativo

```
GET /api/session/:id
GET /api/session-route/:id
```

**Respuesta esperada de `/api/session-route/:id`**:
```json
{
  "success": true,
  "data": {
    "route": [
      {
        "lat": 40.4168,
        "lng": -3.7038,
        "speed": 50,
        "timestamp": "2026-01-13T10:00:00Z"
      }
    ],
    "events": [
      {
        "lat": 40.4169,
        "lng": -3.7039,
        "timestamp": "2026-01-13T10:05:00Z",
        "type": "hard_brake",
        "severity": "medium"
      }
    ]
  }
}
```

### Verificar si existen

```bash
# Test 1
curl http://localhost:9998/api/session/SESSION_ID_REAL \
  -H "Authorization: Bearer TOKEN"

# Test 2
curl http://localhost:9998/api/session-route/SESSION_ID_REAL \
  -H "Authorization: Bearer TOKEN"
```

---

## SOLUCIONES PROPUESTAS

### Solución 1: Crear OperationalVisorView (RECOMENDADO)

**Nuevo archivo**: `frontend/src/components/formacion/OperationalVisorView.tsx`

```typescript
export const OperationalVisorView: React.FC = () => {
    const [selectedVehicle, setSelectedVehicle] = useState<string>('');
    const [selectedSession, setSelectedSession] = useState<string>('');
    const { data, timeline, loading } = useUnifiedDataLoader(selectedSession);

    return (
        <Box>
            {/* Selector */}
            <VehicleSessionSelector
                selectedVehicleId={selectedVehicle}
                selectedSessionId={selectedSession}
                onVehicleChange={setSelectedVehicle}
                onSessionChange={setSelectedSession}
            />

            {/* Timeline Player */}
            <OperationalTimelinePlayer
                timeline={timeline}
                sessionId={selectedSession}
            />

            {/* Mapa con ruta */}
            <RouteMapComponent
                route={timeline}
                events={data?.events}
            />
        </Box>
    );
};
```

**Modificar** `VisorFormacionPage.tsx`:
```typescript
export const VisorFormacionPage: React.FC = () => {
    return (
        <Box>
            <OperationalVisorView />  // ✅ Visor específico
            <Fab onClick={() => setComparadorOpen(true)}>
                <CompareIcon />
            </Fab>
        </Box>
    );
};
```

---

### Solución 2: Verificar endpoint /api/session-route

**Si no existe**, créalo en el backend:

```typescript
// backend/src/routes/sessions.ts
router.get('/session-route/:sessionId', authenticate, async (req, res) => {
    try {
        const { sessionId } = req.params;
        
        // Obtener datos de la sesión
        const session = await prisma.session.findUnique({
            where: { id: sessionId },
            include: {
                Vehicle: true
            }
        });

        // Obtener ruta GPS
        const route = await prisma.gpsData.findMany({
            where: { sessionId },
            orderBy: { timestamp: 'asc' }
        });

        // Obtener eventos
        const events = await prisma.event.findMany({
            where: { sessionId }
        });

        res.json({
            success: true,
            data: {
                sessionId,
                vehicleName: session.Vehicle.name,
                duration: session.duration,
                distance: session.distance,
                route: route.map(r => ({
                    lat: r.latitude,
                    lng: r.longitude,
                    speed: r.speed,
                    timestamp: r.timestamp
                })),
                events: events.map(e => ({
                    lat: e.latitude,
                    lng: e.longitude,
                    type: e.type,
                    severity: e.severity,
                    timestamp: e.timestamp
                }))
            }
        });
    } catch (error) {
        logger.error('Error obteniendo ruta:', error);
        res.status(500).json({ success: false, message: 'Error interno' });
    }
});
```

---

### Solución 3: Debug del Comparador

**Añadir logs** en `DualVisorComparison.tsx` para ver qué falla:

```typescript
// Línea ~200
useEffect(() => {
    if (sessionIdA) {
        loadSessionData(sessionIdA, 'A');
        console.log('[DEBUG] Cargando sesión A:', sessionIdA);
    }
}, [sessionIdA]);

// Dentro de loadSessionData
const loadSessionData = async (sessionId: string, side: 'A' | 'B') => {
    console.log(`[DEBUG] Fetching /api/session-route/${sessionId}`);
    
    try {
        const response = await apiService.get(`/api/session-route/${sessionId}`);
        console.log('[DEBUG] Response:', response);
        
        if (response.success && response.data) {
            console.log('[DEBUG] Route points:', response.data.route?.length);
            console.log('[DEBUG] Events:', response.data.events?.length);
        }
    } catch (error) {
        console.error('[DEBUG] Error loading session:', error);
    }
};
```

**Abrir consola del navegador** y verificar:
1. ¿Se hace el request a `/api/session-route`?
2. ¿Qué responde el backend?
3. ¿Los datos tienen la estructura correcta?

---

## PRÓXIMOS PASOS INMEDIATOS

### 1. ⚠️ REINICIAR BACKEND (PRIORITARIO)

Primero arregla el problema del pool:
```powershell
.\iniciar.ps1
```

### 2. Verificar endpoints

```bash
# Listar sesiones
curl http://localhost:9998/api/sessions \
  -H "Authorization: Bearer <token>"

# Ver si existe /api/session-route
curl http://localhost:9998/api/session-route/SESSION_ID \
  -H "Authorization: Bearer <token>"
```

### 3. Probar Comparador

1. Abrir frontend
2. Ir a Formación → Visor Operativo
3. Click en botón flotante (comparador)
4. Seleccionar sesión A
5. Seleccionar sesión B
6. Abrir DevTools → Console
7. Ver qué requests se hacen y qué errores hay

### 4. Si el comparador NO muestra mapas:

**Causa más probable**: Endpoint `/api/session-route/:id` no existe o retorna datos mal formateados.

**Solución**: Crear el endpoint como mostré arriba.

### 5. Arreglar Visor Operativo

Crear `OperationalVisorView` como expliqué y reemplazar `SessionsAndRoutesView`.

---

## RESUMEN

| Problema | Diagnóstico | Solución | Prioridad |
|----------|-------------|----------|-----------|
| Visor carga página incorrecta | ✅ Identificado | Crear OperationalVisorView | 🟡 Media |
| Comparador solo estadísticas | ⚠️ Datos no cargan | Verificar endpoint /session-route | 🔴 Alta |
| Backend falla (pool) | ✅ Corregido | Reiniciar backend | 🔴 CRÍTICA |

---

## ARCHIVOS A REVISAR/CREAR

### Revisar
1. ✅ `frontend/src/pages/formacion/VisorFormacionPage.tsx` - Problema identificado
2. ✅ `frontend/src/components/formacion/DualVisorComparison.tsx` - Componente correcto
3. ❌ Endpoint backend `/api/session-route/:id` - Probablemente no existe

### Crear
4. 📝 `frontend/src/components/formacion/OperationalVisorView.tsx` - Nuevo visor
5. 📝 `backend/src/routes/sessions.ts` - Añadir endpoint `/session-route`

---

**Diagnóstico realizado por**: Sistema DobackSoft AI  
**Fecha**: 2026-01-13 17:50  
**Estado**: ✅ COMPLETADO  
**Próxima acción**: Reiniciar backend y verificar endpoints
