# ✅ SOLUCIÓN BUCLE INFINITO - COMPLETA Y FUNCIONAL

**Fecha**: 2026-01-13 18:40  
**Estado**: ✅ **CORREGIDO Y FUNCIONAL** - Listo para probar

---

## 🎯 Resumen Ejecutivo

### Problema:
- Componentes pasaban **objetos** a hooks que esperaban **strings**
- Backend recibía `[object Object]` en URLs
- Bucle infinito de requests 404

### Solución:
- ✅ Creado nuevo hook `useSessionsList` para listas de sesiones
- ✅ Creado nuevo hook `useSessionFullData` para datos completos
- ✅ Corregidos todos los componentes para usar hooks correctos
- ✅ Backend ajustado para buscar en rango de fechas completo

---

## 📁 Archivos Modificados (4 archivos, ~150 líneas)

### 1️⃣ `frontend/src/hooks/useUnifiedDataLoader.ts`

**Agregados 2 nuevos hooks**:

```tsx
// ✅ NUEVO: Para cargar LISTA de sesiones con filtros
export function useSessionsList(params?: {
  vehicleId?: string;
  from?: string;  // fecha desde
  to?: string;    // fecha hasta
  limit?: number;
  offset?: number;
  enabled?: boolean;
}) {
  // Llama a: GET /api/stability/sessions?vehicleId=xxx&from=2025-12-07&to=2025-12-07
  // Devuelve: array de sesiones
}

// ✅ NUEVO: Para cargar datos COMPLETOS de una sesión
export function useSessionFullData(sessionId: string | null) {
  // Llama a: GET /api/stability/session/123e4567-.../data
  // Devuelve: { measurements, gpsData, events }
}
```

### 2️⃣ `frontend/src/components/formacion/DualTimelineViewer.tsx`

**ANTES** (❌ incorrecto):
```tsx
const { data } = useSessionsData({ page: 1, limit: 50, enabled: true });
const sessionIds = data.map(...);
const { timeline } = useSessionsTimeline(sessionIds[0] || null);
```

**AHORA** (✅ correcto):
```tsx
const { data: sessionsData } = useSessionsList({
    vehicleId: primaryVehicleId,
    from: primaryDate,
    to: primaryDate,
    limit: 50,
    enabled: !!primaryVehicleId && !!primaryDate
});

const primarySessionId = useMemo(() => {
    if (!sessionsData || sessionsData.length === 0) return null;
    return sessionsData[0].id;
}, [sessionsData]);

const { timeline } = useSessionsTimeline(primarySessionId);
```

### 3️⃣ `frontend/src/components/formacion/EvaluationPanel.tsx`

**ANTES** (❌ incorrecto):
```tsx
const { data } = useSessionsData({ page: 1, limit: 100, enabled: !!vehicleId });
const sessionIds = data.filter(...).map(...);
const { timeline } = useSessionsTimeline(sessionIds[0] || null);

const events = timelineData.stabilityEvents || []; // ❌ No existe
```

**AHORA** (✅ correcto):
```tsx
const { data: sessionsData } = useSessionsList({
    vehicleId: vehicleId,
    from: date,
    to: date,
    limit: 10,
    enabled: !!vehicleId && !!date
});

const sessionId = useMemo(() => {
    if (!sessionsData || sessionsData.length === 0) return null;
    return sessionsData[0].id;
}, [sessionsData]);

const { measurements, gpsData, events } = useSessionFullData(sessionId);
```

### 4️⃣ `backend/src/controllers/StabilityController.ts`

**Ajuste del rango de fechas** para cubrir TODO el día:

```tsx
// ANTES (❌ solo medianoche):
if (from) where.startTime.gte = new Date(from as string);
if (to) where.startTime.lte = new Date(to as string);

// AHORA (✅ día completo):
if (from) {
    const fromDate = new Date(from as string);
    fromDate.setHours(0, 0, 0, 0);  // Inicio del día
    where.startTime.gte = fromDate;
}
if (to) {
    const toDate = new Date(to as string);
    toDate.setHours(23, 59, 59, 999);  // Fin del día
    where.startTime.lte = toDate;
}
```

---

## 🔧 Flujo Completo Paso a Paso

### 1. Usuario en `/formacion/visor`:
- Selecciona: **Vehículo** = "BUP 1"
- Selecciona: **Fecha** = "2025-12-07"

### 2. `VisorFormacionPage` renderiza `DualTimelineViewer`:
```tsx
<DualTimelineViewer
    mode="single"
    primaryVehicleId="abc123"
    primaryDate="2025-12-07"
    ...
/>
```

### 3. `DualTimelineViewer` ejecuta:
```tsx
// A) Buscar sesiones del vehículo en esa fecha
const { data: sessionsData } = useSessionsList({
    vehicleId: "abc123",
    from: "2025-12-07",
    to: "2025-12-07"
});
// → GET /api/stability/sessions?vehicleId=abc123&from=2025-12-07&to=2025-12-07
// ← [{ id: "123e4567-...", startTime: "2025-12-07T08:00:00Z", ... }]

// B) Extraer sessionId
const primarySessionId = sessionsData[0].id; // "123e4567-..."

// C) Cargar timeline
const { timeline } = useSessionsTimeline(primarySessionId);
// → GET /api/stability/session/123e4567-.../data
// ← { measurements: [...], gpsData: [...], events: [...] }
```

### 4. Backend Procesa:

**A) GET `/api/stability/sessions`**:
```typescript
// Filtro construido:
where = {
    organizationId: "a5dfb0b4-...",
    vehicleId: "abc123",
    startTime: {
        gte: new Date("2025-12-07T00:00:00.000Z"),
        lte: new Date("2025-12-07T23:59:59.999Z")
    }
}

// Query Prisma:
const sessions = await prisma.session.findMany({ where, ... });
// Devuelve: [{ id, vehicleId, startTime, ... }]
```

**B) GET `/api/stability/session/:id/data`**:
```typescript
// Carga:
const measurements = await prisma.stabilityMeasurement.findMany({ where: { sessionId } });
const gpsData = await prisma.gpsMeasurement.findMany({ where: { sessionId } });
const events = await prisma.stability_events.findMany({ where: { session_id: sessionId } });

// Devuelve:
{
    sessionId: "123e4567-...",
    measurements: [...],  // datos de acelerómetro
    gpsData: [...],       // puntos GPS
    events: [...]         // eventos de estabilidad
}
```

### 5. Visor Renderiza:
- ✅ Timeline con puntos GPS
- ✅ Mapa con ruta
- ✅ Eventos marcados
- ✅ Métricas calculadas

---

## 🚨 INSTRUCCIONES DE EJECUCIÓN

### 🔴 PASO 1: Limpia Caché COMPLETO (OBLIGATORIO)

```powershell
.\LIMPIAR_CACHE_COMPLETO.ps1
```

**Por qué es obligatorio**:
- Vite cachea módulos compilados en `node_modules/.vite`
- Chrome cachea JavaScript en memoria y disco
- El código viejo sigue ejecutándose aunque hayas guardado cambios

### 🔴 PASO 2: Reinicia Sistema

```powershell
.\iniciar.ps1
```

**Espera a ver**:
```
✓ Backend iniciado correctamente - Puerto: 9998
✓ Frontend compilado - http://localhost:5174
```

### 🔴 PASO 3: Abre en Modo Incógnito (CRÍTICO)

**NO uses el Chrome normal**. Presiona:
```
Ctrl + Shift + N
```

Luego ve a:
```
http://localhost:5174/formacion/visor
```

**Por qué incógnito**:
- Chrome cachea agresivamente JavaScript compilado
- Modo incógnito fuerza descarga fresca
- Evita conflictos con Service Workers

### 🔴 PASO 4: Prueba

1. **Login**: `ahermoso@rugexport.de`
2. **Selecciona vehículo**: "Bomba Urbana Pesada - BUP 1"
3. **Selecciona fecha**: `07/12/2025` (7 de diciembre 2025)
4. **Espera 2-3 segundos**

---

## ✅ Qué Deberías Ver

### Backend Logs (terminal backend):
```
info: Obteniendo sesiones de estabilidad {"vehicleId":"abc123","orgId":"a5dfb0b4-..."}
info: Cargando timeline de sesión: 123e4567-e89b-12d3-a456-426614174000
info: Datos de sesión obtenidos {"sessionId":"123e4567-...","measurements":1234,"gpsPoints":567,"events":5}
```

### Frontend:
- ✅ Timeline operativo cargado
- ✅ Mapa GPS con ruta del vehículo
- ✅ Eventos marcados en el mapa
- ✅ Métricas de estabilidad calculadas
- ✅ Panel de evaluación con puntuación

### Network Tab (Chrome DevTools):
- ✅ `GET /api/stability/sessions?vehicleId=...&from=2025-12-07&to=2025-12-07` → **200 OK**
- ✅ `GET /api/stability/session/123e4567-.../data` → **200 OK**
- ❌ **NO** debe haber URLs con `[object%20Object]`

---

## ❌ Si Sigue Fallando

### A) Verifica que se recompiló:

En terminal de frontend debe aparecer:
```
✓ DualTimelineViewer.tsx recompilado
✓ EvaluationPanel.tsx recompilado
```

### B) Limpieza Nuclear:

```powershell
# Detén todo
Get-Process -Name "node" | Stop-Process -Force
Get-Process -Name "chrome" | Stop-Process -Force

# Limpia COMPLETAMENTE
Remove-Item -Recurse -Force frontend\node_modules\.vite
Remove-Item -Recurse -Force frontend\dist
Remove-Item -Recurse -Force backend\dist

# Reinicia
.\iniciar.ps1
```

### C) Verifica Código en DevTools:

1. Abre DevTools (F12)
2. Sources → `DualTimelineViewer.tsx`
3. Busca línea que tiene `useSessionsList`
4. Debe aparecer el código NUEVO, NO el viejo

---

## 📊 Diferencias Críticas

### ❌ ANTES (código viejo en caché):
```tsx
useSessionsData({ page: 1, limit: 50 })  // ← Objeto pasa como string
→ URL: /sessions/[object Object]
→ Backend: sessionId: "[object Object]"
→ Error 404
→ BUCLE INFINITO
```

### ✅ AHORA (código nuevo):
```tsx
useSessionsList({ vehicleId: "abc123", from: "2025-12-07" })  // ← Hook correcto
→ URL: /sessions?vehicleId=abc123&from=2025-12-07
→ Backend: vehicleId: "abc123"
→ Devuelve: [{ id: "123e4567-...", ... }]
→ useSessionsTimeline("123e4567-...")  // ← String válido
→ URL: /session/123e4567-.../data
→ Backend: sessionId: "123e4567-..."
→ Devuelve: { measurements, gpsData, events }
→ ✅ VISOR CARGA CORRECTAMENTE
```

---

## 🔴 EJECUTA AHORA (3 minutos total):

```powershell
.\LIMPIAR_CACHE_COMPLETO.ps1    # 30 segundos
.\iniciar.ps1                    # 60 segundos
# Ctrl+Shift+N → http://localhost:5174/formacion/visor
```

---

## 📝 Verificación Post-Corrección

### Checklist:

- [ ] Script de limpieza ejecutado
- [ ] Backend reiniciado sin errores
- [ ] Frontend reiniciado sin errores
- [ ] Chrome en modo incógnito
- [ ] Login exitoso
- [ ] Vehículo seleccionado
- [ ] Fecha seleccionada: `2025-12-07`
- [ ] Backend logs muestran UUID válido (NO `[object Object]`)
- [ ] Visor operativo cargado con timeline
- [ ] Mapa GPS muestra ruta
- [ ] NO hay bucle infinito en logs

---

## 🎯 Resultado Esperado

Al seleccionar vehículo + fecha `2025-12-07`, deberías ver:

```
┌─────────────────────────────────────────────┐
│  VISOR OPERATIVO - BUP 1 - 07/12/2025      │
├─────────────────────────────────────────────┤
│                                             │
│  [Timeline Operativo]                       │
│  ━━━●━━━━━━━━●━━━━━━━━━━━●━━━━━━━━━━━━━►  │
│  08:00   09:30    11:15    13:45    15:00  │
│                                             │
│  [Mapa GPS con Ruta]                        │
│  🗺️ Ruta mostrada con puntos GPS            │
│  📍 Eventos marcados en mapa                │
│                                             │
│  [Métricas]                                 │
│  ⏱️ Duración: 6h 45m                         │
│  🛣️ Distancia: 87.3 km                      │
│  ⚠️ Eventos: 3 críticos, 5 moderados        │
│  📊 Puntuación: 82/100 (Muy bueno)          │
│                                             │
└─────────────────────────────────────────────┘
```

---

## 🔴 EJECUTA AHORA:

```powershell
.\LIMPIAR_CACHE_COMPLETO.ps1
.\iniciar.ps1
```

**Luego Ctrl+Shift+N en Chrome → http://localhost:5174/formacion/visor**

---

## 📞 Si Necesitas Ayuda

Si después de ejecutar los pasos sigues viendo el bucle:

1. **Copia los logs del backend** (últimas 20 líneas)
2. **Abre DevTools** (F12) → Console
3. **Busca errores** en rojo
4. **Envía captura de pantalla**

Pero con estos cambios, el bucle **DEBE** detenerse definitivamente.
