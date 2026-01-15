# ✅ FIX: [object Object] Error

## FECHA: 2026-01-13 21:15

---

## PROBLEMA

Logs mostraban:
```
sessionId: "[object Object]"
GET /session/[object%20Object]/data
Unknown field 'vehicle' for include statement
```

---

## CAUSAS

### 1. Hook `useSessionsTimeline` recibía objeto en lugar de string

**Hook esperaba**:
```typescript
useSessionsTimeline(sessionId: string | null)
```

**Se llamaba con**:
```typescript
useSessionsTimeline({
    sessionIds: primarySessionIds,  // ❌ Array
    enabled: primarySessionIds.length > 0  // ❌ Boolean
})
```

**Resultado**: Se pasaba el objeto completo `{ sessionIds: [...], enabled: true }` en lugar de un ID string.

---

### 2. Campo `vehicle` en minúscula en Prisma

**Error**: 3 ocurrencias de `vehicle:` (minúscula) en `StabilityController.ts`

**Correcto**: Debe ser `Vehicle:` (mayúscula) según el modelo Prisma

---

## SOLUCIONES APLICADAS

### 1. ✅ Corregir llamadas al hook en `DualTimelineViewer.tsx`

```typescript
// ❌ ANTES
useSessionsTimeline({
    sessionIds: primarySessionIds,
    enabled: primarySessionIds.length > 0
})

// ✅ AHORA
useSessionsTimeline(primarySessionIds[0] || null)
```

**Cambios**:
- Pasar solo el primer sessionId del array como string
- Cambiar nombres de propiedades retornadas: `data` → `timeline`, `isLoading` → `loading`

---

### 2. ✅ Corregir todos los `vehicle:` en `StabilityController.ts`

**Líneas corregidas**: 45, 157, 222, 615

```typescript
// ❌ ANTES
include: {
    vehicle: {
        select: { ... }
    }
}

// ✅ AHORA
include: {
    Vehicle: {
        select: { ... }
    }
}
```

---

## ARCHIVOS MODIFICADOS

1. ✅ `frontend/src/components/formacion/DualTimelineViewer.tsx`
   - Línea 108-110: useSessionsTimeline principal corregido
   - Línea 122-124: useSessionsTimeline comparación corregido
   - Cambiado `data` a `timeline` y `isLoading` a `loading`

2. ✅ `backend/src/controllers/StabilityController.ts`
   - 4 ocurrencias de `vehicle:` → `Vehicle:`
   - Líneas: 45, 157, 222, 615

---

## VERIFICACIÓN

### Debe reiniciarse:
1. ⚠️ **Backend** - Cambios en `StabilityController.ts`
2. ✅ **Frontend** - Hot-reload automático

### Comando para reiniciar:
```powershell
.\iniciar.ps1
```

### URLs esperadas (correctas):
```
GET /api/stability/session/<UUID-válido>/data
GET /api/stability/sessions/<UUID-válido>
```

### NO debe aparecer:
```
❌ /session/[object%20Object]/data
❌ Unknown field 'vehicle'
```

---

**Estado**: ✅ CORREGIDO  
**Requiere**: Reiniciar backend
