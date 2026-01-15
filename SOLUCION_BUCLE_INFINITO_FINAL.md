# 🚨 SOLUCIÓN BUCLE INFINITO - APLICADA

## FECHA: 2026-01-13 21:27

---

## 🔴 PROBLEMA IDENTIFICADO

**Archivo culpable**: `frontend/src/components/formacion/EvaluationPanel.tsx` línea 128

```typescript
// ❌ INCORRECTO (causaba bucle infinito)
const { data: timelineData } = useSessionsTimeline({
    sessionIds,
    enabled: sessionIds.length > 0
});
```

**Hook esperaba**: `useSessionsTimeline(sessionId: string | null)`
**Recibía**: Un OBJETO `{ sessionIds: [...], enabled: true }`

Esto causaba que el backend recibiera:
```
sessionId: "[object Object]"
```

---

## ✅ SOLUCIÓN APLICADA

**Archivo**: `frontend/src/components/formacion/EvaluationPanel.tsx`

```typescript
// ✅ CORRECTO
const { timeline: timelineData } = useSessionsTimeline(sessionIds[0] || null);
```

---

## 🔧 ARCHIVOS CORREGIDOS

1. ✅ `frontend/src/pages/formacion/VisorFormacionPage.tsx` - DualTimelineViewer deshabilitado (temporal)
2. ✅ `frontend/src/components/formacion/DualTimelineViewer.tsx` - Hook corregido
3. ✅ `frontend/src/components/formacion/EvaluationPanel.tsx` - **Hook corregido (causa del bucle)**
4. ✅ `backend/src/controllers/StabilityController.ts` - Nombres Prisma corregidos

---

## ⚠️ ACCIÓN INMEDIATA REQUERIDA

### **PASO 1: REFRESCAR NAVEGADOR COMPLETAMENTE**

**IMPORTANTE**: Debes hacer un **hard refresh** para limpiar la caché:

```
Windows/Linux: Ctrl + F5
Mac: Cmd + Shift + R
```

O **cierra completamente el navegador** y ábrelo de nuevo.

---

### **PASO 2: VERIFICAR QUE EL BUCLE SE DETUVO**

Después de refrescar, el bucle debe detenerse **inmediatamente**.

---

## 📊 DIAGNÓSTICO DEL PROBLEMA

### Por qué seguía el bucle:

1. **DualTimelineViewer** estaba deshabilitado en `VisorFormacionPage.tsx` ✅
2. **PERO** `EvaluationPanel.tsx` TAMBIÉN usaba `useSessionsTimeline` ❌
3. `EvaluationPanel` está siendo renderizado en **otra parte** del código
4. Por eso el bucle continuaba aunque deshabilitamos `DualTimelineViewer`

### Archivos que usan `useSessionsTimeline`:

| Archivo | Estado |
|---------|--------|
| `DualTimelineViewer.tsx` | ✅ Corregido |
| `EvaluationPanel.tsx` | ✅ Corregido (era la causa) |
| `useUnifiedDataLoader.ts` | ✅ Hook definición correcta |

---

## 🎯 RESULTADO ESPERADO

Después del **hard refresh** (Ctrl+F5):

✅ **NO más** `sessionId: "[object Object]"`
✅ **NO más** requests infinitos
✅ **NO más** 404 errors en loop
✅ Backend deja de recibir cientos de requests por segundo

---

## 📝 NOTA TÉCNICA

El hook `useSessionsTimeline` tiene esta firma:

```typescript
export function useSessionsTimeline(sessionId: string | null) {
    // Devuelve: { timeline, loading, error }
}
```

**Usos CORRECTOS**:
```typescript
// ✅ Pasar string
const { timeline } = useSessionsTimeline("session-uuid-123");

// ✅ Pasar null
const { timeline } = useSessionsTimeline(null);

// ✅ Pasar primer elemento de array
const { timeline } = useSessionsTimeline(sessionIds[0] || null);
```

**Usos INCORRECTOS**:
```typescript
// ❌ Pasar objeto
const { data } = useSessionsTimeline({ sessionIds, enabled: true });

// ❌ Pasar array
const { data } = useSessionsTimeline(sessionIds);

// ❌ Destructurar 'data' en lugar de 'timeline'
const { data: timelineData } = useSessionsTimeline(sessionId);
```

---

## 🚀 PRÓXIMOS PASOS

1. **AHORA**: Hacer hard refresh (Ctrl+F5) en el navegador
2. **Verificar**: Bucle detenido, consola sin errores
3. **Probar**: `/formacion/visor` debe cargar sin errores
4. **Si sigue el bucle**: Cerrar completamente Chrome y volver a abrir

---

**Estado**: ✅ CÓDIGO CORREGIDO - Esperando refresh del navegador
**Urgencia**: 🔴 CRÍTICA - Refrescar navegador AHORA
