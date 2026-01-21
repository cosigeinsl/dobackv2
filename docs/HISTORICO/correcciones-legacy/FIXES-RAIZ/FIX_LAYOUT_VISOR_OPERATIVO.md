# 🔧 FIX: Layout del Visor Operativo

**Fecha**: 2026-01-13
**Problema**: El visor operativo no mostraba la columna derecha (mapa + HUD) correctamente

---

## 📋 Diagnóstico

### Síntomas:
- ✅ Datos cargando correctamente (timeline, rutas, eventos)
- ❌ Solo se veía la columna izquierda (timeline + controles)
- ❌ Columna derecha (mapa + HUD) no visible o colapsada

### Causa Raíz:
**Conflicto en propiedades CSS del Grid Container de MUI**

El `Grid container` en `OperationalTimelinePlayer.tsx` tenía propiedades CSS que interferían con el sistema de layout nativo de MUI Grid:

```typescript
// ❌ ANTES (CONFLICTIVO):
<Grid container spacing={0} sx={{ 
    gap: isMobile ? '2px' : '4px',        // ❌ Interfiere con spacing
    flexDirection: isMobile ? 'column' : 'row',  // ❌ Rompe Grid
    p: isMobile ? '2px' : '4px',
    '& > .MuiGrid-item': { p: 0, m: 0 }   // ❌ Sobrescribe Grid items
}}>

// Grid items con propiedades conflictivas:
<Grid item xs={12} md={6} sx={{
    order: isMobile ? 1 : 0,              // ❌ Puede causar problemas
    minHeight: isMobile ? '400px' : '600px'
}}>
```

Además, el Box contenedor del mapa tenía altura relativa (`height: '100%'`) que no se propagaba correctamente.

---

## ✅ Solución Aplicada

### 1. Grid Container Simplificado

**Archivo**: `frontend/src/components/debug/OperationalTimelinePlayer.tsx`

```typescript
// ✅ DESPUÉS (CORRECTO):
<Grid container spacing={2} sx={{ 
    width: '100%', 
    height: 'auto',
    m: 0,
    p: 1
}}>
```

**Cambios:**
- ✅ Eliminado `gap` manual (usar `spacing` nativo)
- ✅ Eliminado `flexDirection` manual (Grid lo maneja)
- ✅ Eliminado sobrescritura de Grid items
- ✅ `spacing={2}` para separación consistente
- ✅ `height: 'auto'` para que Grid se ajuste al contenido

### 2. Columnas Simplificadas

```typescript
// ✅ COLUMNA IZQUIERDA:
<Grid item xs={12} md={6} sx={{
    display: 'flex',
    flexDirection: 'column',
    gap: 1
}}>

// ✅ COLUMNA DERECHA:
<Grid item xs={12} md={6} sx={{ 
    display: 'flex', 
    flexDirection: 'column',
    gap: 1,
    height: '100%'
}}>
```

**Cambios:**
- ✅ Eliminado `order` (Grid maneja orden naturalmente)
- ✅ `gap: 1` consistente (8px) para espaciado interno
- ✅ Sin `minHeight` restrictivo

### 3. Box Contenedor del Mapa con Altura Fija

```typescript
// ✅ BOX DEL MAPA:
<Box
    sx={{
        flex: 1,
        minHeight: '400px',
        height: '500px',        // ✅ Altura fija en lugar de '100%'
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
        border: '1px solid #e0e0e0',  // ✅ Borde para visibilidad
        borderRadius: 1
    }}
>
    <RouteMap ... />
</Box>
```

**Cambios:**
- ✅ `height: '500px'` fija (no relativa)
- ✅ `minHeight: '400px'` como fallback
- ✅ Borde añadido para debugging visual

---

## 🎯 Resultado Esperado

### Layout Final:
```
┌──────────────────────────────────────────────────────────────┐
│  COLUMNA IZQUIERDA (50%)  │  COLUMNA DERECHA (50%)          │
├───────────────────────────┼─────────────────────────────────┤
│  • Timeline Scrubber      │  • Stabilometre HUD             │
│  • Controles Reproducción │  • Mapa (500px alto)            │
│  • Leyenda Estados        │                                 │
│  • CurrentInstantCard     │                                 │
│  • RealtimeStats          │                                 │
│  • UpcomingEvents         │                                 │
└───────────────────────────┴─────────────────────────────────┘
```

### Comportamiento Responsive:
- **Desktop (md+)**: 2 columnas lado a lado (50% cada una)
- **Mobile (xs)**: 1 columna (100% ancho, apiladas verticalmente)

---

## 📊 Verificación

### ✅ Checklist de Validación:
- [ ] Columna izquierda visible con timeline y controles
- [ ] Columna derecha visible con HUD
- [ ] Mapa renderizado con altura de 500px
- [ ] Ambas columnas lado a lado en desktop
- [ ] Columnas apiladas en mobile
- [ ] Datos cargando correctamente (logs confirman)
- [ ] Sin errores en consola

### 🔍 Comandos de Verificación:
```bash
# 1. Refrescar frontend (Ctrl + Shift + R)
# 2. Verificar en DevTools que Grid container tiene spacing correcto
# 3. Verificar que ambas columnas tienen width ~50% en desktop
# 4. Verificar que el mapa tiene height: 500px en Inspector
```

---

## 📝 Archivos Modificados

| Archivo | Cambios |
|---------|---------|
| `frontend/src/components/debug/OperationalTimelinePlayer.tsx` | Grid container, columnas, Box del mapa |

---

## 🚨 Problemas Pendientes

### ❌ Endpoint de Narrativas 404
```
Failed to load resource: http://localhost:9998/api/sessions/timeline/narratives?sessionIds=...
404 (Not Found)
```

**Causa**: El endpoint `/api/sessions/timeline/narratives` no existe en el backend

**Impacto**: 
- ⚠️ Las narrativas no se cargan
- ✅ No afecta el visor principal (mapa + timeline funcionan)

**Solución Recomendada**: Crear el endpoint en el backend o desactivar la llamada.

---

## 📚 Lecciones Aprendidas

1. **No mezclar propiedades CSS manuales con sistemas de layout de frameworks**
   - MUI Grid tiene su propio sistema de spacing/flexbox
   - Usar `spacing` nativo en lugar de `gap` manual
   - No sobrescribir `flexDirection` en Grid containers

2. **Altura relativa (`height: '100%'`) requiere contenedor padre con altura definida**
   - Si el padre tiene `height: 'auto'`, el hijo con `100%` no funciona
   - Mejor usar altura fija o `flex: 1` con contenedor flex

3. **Debugging visual**
   - Añadir bordes temporales ayuda a identificar problemas de layout
   - Usar DevTools Inspector para verificar dimensiones reales

---

## ✅ Próximos Pasos

1. **Usuario verifica que el layout funciona correctamente**
2. Si sigue sin verse bien:
   - Solicitar captura de pantalla completa
   - Verificar en DevTools las dimensiones reales
   - Revisar si hay CSS global que interfiera

3. **Arreglar endpoint de narrativas** (opcional, no crítico)

---

**Estado**: ✅ **LISTO PARA VERIFICAR**
**Próxima acción**: Usuario refresca y confirma que ve ambas columnas
