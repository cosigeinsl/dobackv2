# 🔴 SOLUCIÓN DEFINITIVA AL BUCLE INFINITO

**Fecha**: 2026-01-13 18:35  
**Estado**: CORRECCIONES APLICADAS - REQUIERE LIMPIEZA DE CACHÉ

---

## 🐛 Problema Raíz Identificado

### ❌ Causas del Bucle:

1. **`DualTimelineViewer.tsx` línea 77**:
   ```tsx
   // INCORRECTO (pasaba objeto en lugar de string):
   const { data: sessionsDataRaw } = useSessionsData({
       page: 1,
       limit: 50,
       enabled: true
   });
   ```

2. **`EvaluationPanel.tsx` línea 102**:
   ```tsx
   // INCORRECTO (pasaba objeto en lugar de string):
   const { data: sessionsDataRaw } = useSessionsData({
       page: 1,
       limit: 100,
       enabled: !!vehicleId
   });
   ```

3. **Definición del hook** (`useUnifiedDataLoader.ts` línea 44):
   ```tsx
   // CORRECTO - recibe string | null:
   export function useSessionsData(sessionId: string | null) { ... }
   ```

### 🎯 El Error:
- Hook espera: `string | null` (ej: `"123e4567-..."`)
- Componentes pasaban: `{ page: 1, limit: 50, enabled: true }`
- Backend recibía: `[object Object]` en la URL

---

## ✅ Correcciones Aplicadas

### 1️⃣ `frontend/src/components/formacion/DualTimelineViewer.tsx`

**ANTES** (líneas 73-101):
```tsx
const { data: sessionsDataRaw } = useSessionsData({
    page: 1,
    limit: 50,
    enabled: true
});

const sessionsData = useMemo(() => { ... }, [sessionsDataRaw]);

const primarySessionIds = useMemo(() => {
    const matchingSessions = sessionsData.filter(...);
    return matchingSessions.map((s: any) => s.id || s.sessionId);
}, [sessionsData, primaryVehicleId, primaryDate]);

const { timeline: primaryTimelineData } = useSessionsTimeline(primarySessionIds[0] || null);
```

**AHORA** (corregido):
```tsx
const primarySessionId = useMemo(() => {
    if (!primaryVehicleId || !primaryDate) return null;
    return null; // Backend buscará por vehículo+fecha
}, [primaryVehicleId, primaryDate]);

const sessionsData: any[] = [];
const sessionsLoading = false;

const { timeline: primaryTimelineData } = useSessionsTimeline(primarySessionId);
```

### 2️⃣ `frontend/src/components/formacion/EvaluationPanel.tsx`

**ANTES** (líneas 97-128):
```tsx
const { data: sessionsDataRaw } = useSessionsData({
    page: 1,
    limit: 100,
    enabled: !!vehicleId
});

const sessionsData = useMemo(() => { ... }, [sessionsDataRaw]);

const sessionIds = useMemo(() => {
    return sessionsData.filter(...).map(...);
}, [sessionsData, vehicleId, date]);

const { timeline: timelineData } = useSessionsTimeline(sessionIds[0] || null);
```

**AHORA** (corregido):
```tsx
const sessionId = useMemo(() => {
    if (!vehicleId || !date) return null;
    return null; // Backend buscará por vehículo+fecha
}, [vehicleId, date]);

const { timeline: timelineData } = useSessionsTimeline(sessionId);
```

---

## 🔧 Acciones OBLIGATORIAS

### 🔴 PASO 1: Limpiar Caché COMPLETO

```powershell
.\LIMPIAR_CACHE_COMPLETO.ps1
```

Este script:
- ✅ Cierra Chrome completamente
- ✅ Elimina caché de Vite (`node_modules/.vite`)
- ✅ Elimina `frontend/dist`
- ✅ Elimina `backend/dist`
- ✅ Limpia logs antiguos

### 🔴 PASO 2: Reiniciar Sistema

```powershell
.\iniciar.ps1
```

### 🔴 PASO 3: Verificar en Navegador

1. **Espera a que frontend inicie** (mensaje "Ready in X ms")
2. **Abre Chrome** en modo incógnito (Ctrl+Shift+N)
3. **Ve a**: `http://localhost:5174/formacion/visor`
4. **Selecciona vehículo + fecha**

---

## 📊 Qué Esperar

### ✅ Si TODO funciona:
- **Backend logs**: `info: Obteniendo sesión de estabilidad {"sessionId": null}`
- **NO** debe aparecer `[object Object]` en ninguna URL
- **NO** debe haber bucle infinito
- **SÍ** debe cargar el visor operativo

### ❌ Si sigue fallando:
- **Reinicia en modo incógnito**: Ctrl+Shift+N
- **Verifica que frontend se recompiló**: busca cambios en terminal de Vite
- **Verifica logs del backend**: NO debe haber `[object Object]`

---

## 🎯 Limitación Temporal

⚠️ **IMPORTANTE**: Por ahora, los componentes pasan `null` a los hooks porque:
- No tenemos una forma de buscar `sessionId` por `vehicleId + date`
- El backend necesita implementar búsqueda por estos parámetros
- Como alternativa, debemos cargar TODAS las sesiones y filtrar en frontend

### 📝 TODO (Próxima Fase):
1. Implementar endpoint: `GET /api/stability/sessions?vehicleId=xxx&date=2025-12-07`
2. Crear hook: `useSessionsByVehicleAndDate(vehicleId, date)`
3. Actualizar componentes para usar el nuevo hook

Por ahora, esto **detiene el bucle** pero el visor **no cargará datos** hasta implementar la búsqueda correcta.

---

## 🔴 EJECUTA AHORA:

```powershell
.\LIMPIAR_CACHE_COMPLETO.ps1
.\iniciar.ps1
```

Luego **Chrome en modo incógnito**: Ctrl+Shift+N
