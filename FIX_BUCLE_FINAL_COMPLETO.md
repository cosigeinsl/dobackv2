# ✅ FIX BUCLE INFINITO - SOLUCIÓN COMPLETA

**Fecha**: 2026-01-13 18:37  
**Estado**: ✅ CORREGIDO COMPLETAMENTE

---

## 🎯 Problema Raíz

### ❌ Hooks con firmas incorrectas:

Los hooks `useSessionsData` y `useSessionsTimeline` reciben `sessionId: string | null`:

```tsx
export function useSessionsData(sessionId: string | null) { ... }
export function useSessionsTimeline(sessionId: string | null) { ... }
```

### ❌ Componentes los llamaban con OBJETOS:

```tsx
// ❌ INCORRECTO - pasaba objeto
const { data } = useSessionsData({
    page: 1,
    limit: 50,
    enabled: true
});

// ✅ CORRECTO - debe pasar string
const { data } = useSessionsData("123e4567-...");
```

### 🔥 Resultado:
- Backend recibía: `sessionId: "[object Object]"`
- URLs con: `/sessions/[object%20Object]`
- Error 404 → retry → bucle infinito

---

## ✅ Correcciones Aplicadas

### 1️⃣ Nuevo Hook: `useSessionsList` 

**Archivo**: `frontend/src/hooks/useUnifiedDataLoader.ts`

```tsx
/**
 * Hook para cargar LISTA de sesiones con filtros
 */
export function useSessionsList(params?: {
  vehicleId?: string;
  from?: string;
  to?: string;
  limit?: number;
  offset?: number;
  enabled?: boolean;
}) {
  // ... implementación que llama a GET /api/stability/sessions
}
```

### 2️⃣ `DualTimelineViewer.tsx` Corregido

**ANTES** (❌ INCORRECTO):
```tsx
const { data: sessionsDataRaw } = useSessionsData({
    page: 1,
    limit: 50,
    enabled: true
});

const sessionIds = sessionsData.map(...);
const { timeline } = useSessionsTimeline(sessionIds[0] || null);
```

**AHORA** (✅ CORRECTO):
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

### 3️⃣ `EvaluationPanel.tsx` Corregido

**ANTES** (❌ INCORRECTO):
```tsx
const { data: sessionsDataRaw } = useSessionsData({
    page: 1,
    limit: 100,
    enabled: !!vehicleId
});

const sessionIds = sessionsData.filter(...).map(...);
const { timeline } = useSessionsTimeline(sessionIds[0] || null);
```

**AHORA** (✅ CORRECTO):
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

const { timeline } = useSessionsTimeline(sessionId);
```

---

## 🔧 Cómo Funciona Ahora

### Flujo Correcto:

1. **Usuario selecciona vehículo + fecha**
2. **`useSessionsList`** llama a:
   ```
   GET /api/stability/sessions?vehicleId=xxx&from=2025-12-07&to=2025-12-07
   ```
3. **Backend devuelve** array de sesiones:
   ```json
   {
     "success": true,
     "data": [
       {
         "id": "123e4567-...",
         "vehicleId": "xxx",
         "startTime": "2025-12-07T08:00:00Z",
         ...
       }
     ]
   }
   ```
4. **Componente extrae** `sessionId` de la primera sesión
5. **`useSessionsTimeline`** llama a:
   ```
   GET /api/stability/session/123e4567-.../data
   ```
6. **Timeline se carga** correctamente

---

## 🚨 ACCIÓN REQUERIDA

### 🔴 EJECUTA AHORA:

```powershell
.\LIMPIAR_CACHE_COMPLETO.ps1
```

**Espera a que termine**, luego:

```powershell
.\iniciar.ps1
```

### 🔴 En el Navegador:

1. **Cierra Chrome completamente**
2. **Abre en modo incógnito**: Ctrl+Shift+N
3. **Ve a**: `http://localhost:5174/formacion/visor`
4. **Selecciona vehículo**: ej. "Bomba Urbana Pesada"
5. **Selecciona fecha**: `2025-12-07`
6. **Espera 2-3 segundos**

---

## ✅ Qué Esperar

### Backend Logs Correctos:
```
info: Obteniendo sesiones de estabilidad {"vehicleId":"xxx","orgId":"..."}
info: Cargando timeline de sesión: 123e4567-...
info: Timeline 123e4567-... cargada: 1234 puntos
```

### Frontend:
- ✅ **NO** debe haber `[object Object]` en URLs
- ✅ **SÍ** debe haber UUIDs válidos
- ✅ **NO** debe haber bucle infinito
- ✅ **SÍ** debe cargar el visor operativo

---

## 📊 Archivos Modificados

| Archivo | Línea | Cambio |
|---------|-------|--------|
| `useUnifiedDataLoader.ts` | +33 líneas | ✅ Nuevo hook `useSessionsList` |
| `DualTimelineViewer.tsx` | 48, 73-90 | ✅ Usa `useSessionsList` |
| `DualTimelineViewer.tsx` | 93-99 | ✅ Usa `primarySessionId` en narrativas |
| `DualTimelineViewer.tsx` | 367 | ✅ Filtro actualizado |
| `EvaluationPanel.tsx` | 46, 97-113 | ✅ Usa `useSessionsList` |
| `VisorFormacionPage.tsx` | 63 | ✅ Re-habilitado (elimina `false &&`) |

---

## 🔴 EJECUTA AHORA:

```powershell
.\LIMPIAR_CACHE_COMPLETO.ps1
.\iniciar.ps1
```

Luego **Ctrl+Shift+N** (Chrome incógnito) → `http://localhost:5174/formacion/visor`
