# 🚨 FIX CRÍTICO: BUCLE INFINITO DETENIDO

## FECHA: 2026-01-13 21:30

---

## PROBLEMA CRÍTICO

**Bucle infinito** de requests causando cientos de llamadas al backend por segundo.

### Síntomas:
```
sessionId: "[object Object]"  ← Objeto en lugar de string
GET /session/[object%20Object]/data ← 404
Unknown field 'stabilityMeasurements' ← Error Prisma
[Se repite infinitamente]
```

---

## CAUSAS IDENTIFICADAS

### 1. **Hook recibe tipo incorrecto**
`useSessionsTimeline` espera `string | null` pero recibía un objeto `{ sessionIds: [...], enabled: true }`

### 2. **Nombres incorrectos en Prisma _count**
```typescript
// ❌ ANTES (camelCase)
_count: {
    select: {
        stabilityMeasurements: true,  // NO EXISTE
        gpsMeasurements: true,        // NO EXISTE
        stability_events: true
    }
}

// ✅ AHORA (PascalCase para relaciones)
_count: {
    select: {
        StabilityMeasurement: true,  // CORRECTO
        GpsMeasurement: true,        // CORRECTO
        stability_events: true       // CORRECTO (snake_case)
    }
}
```

---

## SOLUCIONES APLICADAS

### 1. ✅ DETENER BUCLE (Temporal)

**Archivo**: `frontend/src/pages/formacion/VisorFormacionPage.tsx`

```typescript
// Deshabilitar temporalmente DualTimelineViewer
{false && selectedVehicleId && selectedDate ? (
    <DualTimelineViewer ... />
) : (
    <Box>Selecciona un vehículo y una fecha</Box>
)}
```

**Resultado**: Bucle detenido inmediatamente ✅

---

### 2. ✅ CORREGIR LLAMADAS AL HOOK

**Archivo**: `frontend/src/components/formacion/DualTimelineViewer.tsx`

```typescript
// ❌ ANTES
useSessionsTimeline({
    sessionIds: primarySessionIds,
    enabled: primarySessionIds.length > 0
})

// ✅ AHORA
useSessionsTimeline(primarySessionIds[0] || null)
```

---

### 3. ✅ CORREGIR NOMBRES PRISMA

**Archivo**: `backend/src/controllers/StabilityController.ts`

**Línea 232-234**: Corregidos nombres en `_count`

```typescript
_count: {
    select: {
        StabilityMeasurement: true,  // Cambiado
        GpsMeasurement: true,        // Cambiado
        stability_events: true
    }
}
```

---

## ARCHIVOS MODIFICADOS

1. ✅ `frontend/src/pages/formacion/VisorFormacionPage.tsx`
   - DualTimelineViewer deshabilitado temporalmente

2. ✅ `frontend/src/components/formacion/DualTimelineViewer.tsx`
   - Corregidas llamadas a useSessionsTimeline
   - Simplificado acceso a datos del timeline

3. ✅ `backend/src/controllers/StabilityController.ts`
   - `vehicle` → `Vehicle` (4 ocurrencias)
   - `stabilityMeasurements` → `StabilityMeasurement`
   - `gpsMeasurements` → `GpsMeasurement`

---

## ESTADO ACTUAL

| Componente | Estado |
|------------|--------|
| Bucle Infinito | ✅ DETENIDO |
| Backend Prisma | ✅ CORREGIDO |
| Frontend Hook | ✅ CORREGIDO |
| DualTimelineViewer | ⚠️ DESHABILITADO (temporal) |

---

## PRÓXIMO PASO

**REINICIAR BACKEND**:
```powershell
.\iniciar.ps1
```

Una vez reiniciado el backend:
1. ✅ Verificar que no hay errores Prisma
2. ✅ Probar `/formacion/visor` sin el DualTimelineViewer
3. ✅ Re-habilitar DualTimelineViewer gradualmente

---

## PROBLEMA DE FONDO

El componente `DualTimelineViewer` tiene una **incompatibilidad de interfaz** con `useSessionsTimeline`.

**Opciones**:
1. **Opción A**: Adaptar `DualTimelineViewer` para usar correctamente el hook (✅ Ya hecho)
2. **Opción B**: Usar `SessionsAndRoutesView` que SÍ funciona
3. **Opción C**: Crear un visor nuevo desde cero basándose en componentes que funcionan

---

**Estado**: ⚠️ BUCLE DETENIDO - Requiere reinicio backend  
**Recomendación**: Reiniciar con `.\iniciar.ps1`
