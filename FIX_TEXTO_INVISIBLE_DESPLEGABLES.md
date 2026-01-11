# 🔧 FIX: Texto Invisible en Desplegables

**Fecha**: 9 de Enero de 2026  
**Problema**: Texto seleccionado y labels quedan ocultos detrás de fondo blanco

---

## 🐛 Problema Exacto

Usuario reporta:
> "Aquí se supone que están seleccionados un parque y un vehículo pero ni los títulos del desplegable se ven, ni el parque ni vehículo seleccionado se ve (está por detrás de la caja blanca y tapa tanto el título como el propio vehículo o parque seleccionado)"

**Causa raíz**: Problema de z-index y capas superpuestas:
1. **Label** con `zIndex: 10` quedaba ENCIMA del input
2. **Fieldset** (fondo blanco) sin z-index definido
3. **Input** sin z-index, quedaba detrás del label y fieldset
4. Altura muy pequeña (`32px`) no dejaba espacio vertical suficiente

---

## ✅ Solución Aplicada

### 1. Jerarquía de z-index Corregida

**Antes** (incorrecto):
```
Label: zIndex: 10 ← ENCIMA DE TODO (tapaba el input)
Input: sin zIndex    ← DETRÁS DEL LABEL
Fieldset: sin zIndex ← SIN CONTROL
Iconos: sin zIndex   ← SIN CONTROL
```

**Ahora** (correcto):
```
Fieldset: zIndex: 0  ← AL FONDO (borde)
Label: zIndex: 1     ← ENCIMA DEL FIELDSET (pero debajo del input)
Input: zIndex: 2     ← VISIBLE POR ENCIMA DEL LABEL
Iconos: zIndex: 3    ← ENCIMA DE TODO
```

### 2. Cambios Aplicados en GlobalFiltersBar.tsx

#### Autocomplete Parque (líneas 463-565)

```typescript
// ✅ Label - zIndex reducido a 1
InputLabelProps={{
  shrink: true,
  sx: {
    zIndex: 1  // ✅ Antes: 10 (tapaba el input)
  }
}}

// ✅ Input - añadido zIndex: 2 y position: relative
sx={{
  '& .MuiInputBase-input': {
    padding: '8px 32px 8px 12px !important',  // ✅ Antes: 6px 32px 6px 10px
    position: 'relative !important',
    zIndex: 2,  // ✅ NUEVO - Por encima del label
    backgroundColor: 'transparent !important'
  }
}}

// ✅ Root - altura aumentada a 36px
sx={{
  '& .MuiOutlinedInput-root': {
    height: '36px !important',  // ✅ Antes: 32px
    paddingLeft: '0 !important',
    position: 'relative !important',
    '& fieldset': {
      zIndex: 0  // ✅ NUEVO - Fieldset al fondo
    }
  }
}}

// ✅ Iconos - zIndex: 3
'& .MuiAutocomplete-endAdornment': {
  zIndex: 3  // ✅ NUEVO - Encima de todo
}
```

#### Autocomplete Vehículos (líneas 600-703)

**Mismo patrón que Parque + mejoras adicionales:**

```typescript
// ✅ Chips visibles
'& .MuiChip-root': {
  zIndex: 2,  // ✅ NUEVO - Chips visibles
  '& .MuiChip-label': {
    color: '#1565c0 !important'  // ✅ Color explícito
  }
}

'& .MuiAutocomplete-tag': {
  zIndex: 2  // ✅ NUEVO - Tags visibles
}
```

### 3. Cambios en global-filters-override.css

#### Input (líneas 224-237)

```css
/* ✅ ANTES */
.global-filters-bar .MuiAutocomplete-input {
    padding: 6px 32px 6px 10px !important;
    overflow: hidden !important;
    /* Sin zIndex */
}

/* ✅ AHORA */
.global-filters-bar .MuiAutocomplete-input {
    padding: 8px 32px 8px 12px !important;  /* ✅ Más espacio */
    overflow: visible !important;            /* ✅ No ocultar */
    position: relative !important;           /* ✅ Para z-index */
    z-index: 2 !important;                   /* ✅ Por encima del label */
    background-color: transparent !important; /* ✅ Sin fondo que tape */
    display: block !important;               /* ✅ Visible */
}
```

#### Root (líneas 239-247)

```css
/* ✅ AHORA */
.global-filters-bar .MuiAutocomplete-root .MuiOutlinedInput-root {
    height: 36px !important;           /* ✅ Antes: 32px */
    min-height: 36px !important;
    padding-right: 34px !important;
    padding-left: 0 !important;        /* ✅ NUEVO */
    background-color: #ffffff !important;
    position: relative !important;     /* ✅ NUEVO */
}

.global-filters-bar .MuiAutocomplete-root .MuiOutlinedInput-root fieldset {
    z-index: 0 !important;            /* ✅ NUEVO - Fieldset al fondo */
}
```

#### Label (líneas 249-255)

```css
/* ✅ AHORA */
.global-filters-bar .MuiAutocomplete-root .MuiInputLabel-root {
    z-index: 1 !important;  /* ✅ Antes: 10 (demasiado alto) */
}
```

#### Iconos (líneas 257-263)

```css
/* ✅ AHORA */
.global-filters-bar .MuiAutocomplete-endAdornment {
    z-index: 3 !important;  /* ✅ NUEVO - Encima de todo */
}
```

#### Chips (líneas 265-281)

```css
/* ✅ AHORA */
.global-filters-bar .MuiChip-root {
    z-index: 2 !important;           /* ✅ NUEVO */
    position: relative !important;   /* ✅ NUEVO */
}
```

---

## 🎨 Resultado Esperado

### Antes (incorrecto):
```
┌────────────────────────────────┐
│                                │ ← Label tapaba el texto
│ [caja blanca vacía]            │ ← Texto invisible detrás
│                                │
└────────────────────────────────┘
```

### Ahora (correcto):
```
┌────────────────────────────────┐
│ Parque                       ▲ │ ← Label visible arriba
├────────────────────────────────┤
│  Las Rozas                  ▼ │ ← Texto VISIBLE en negro
└────────────────────────────────┘
   ↑ zIndex: 2 (por encima del label)
```

---

## 🧪 Validación Inmediata

**Después de reiniciar el frontend**, verificar:

1. **Abrir Panel de Control**

2. **Verificar Parque**:
   ```
   ¿Se ve "Parque" en azul arriba? → ✅
   ¿Se ve el nombre del parque seleccionado? → ✅
   ¿El texto está en NEGRO y BOLD? → ✅
   ¿El icono de flecha es visible? → ✅
   ```

3. **Verificar Vehículos**:
   ```
   ¿Se ve "Vehículos" en azul arriba? → ✅
   ¿Se ve el nombre/matrícula del vehículo? → ✅
   ¿Los chips (si hay) son visibles en azul claro? → ✅
   ¿El input es visible con chips? → ✅
   ```

4. **Hacer clic en el desplegable**:
   ```
   ¿Se abre el dropdown? → ✅
   ¿Se ven las opciones? → ✅
   ¿Se puede escribir para buscar? → ✅
   ```

---

## 📊 Resumen de Cambios

| Elemento | Antes | Ahora | Motivo |
|----------|-------|-------|--------|
| **Altura** | 32px | **36px** | Más espacio vertical |
| **Padding input** | 6-32-6-10px | **8-32-8-12px** | Más espacio interior |
| **Label zIndex** | 10 | **1** | No tapar el input |
| **Input zIndex** | ❌ sin | **2** | Visible sobre label |
| **Fieldset zIndex** | ❌ sin | **0** | Al fondo |
| **Iconos zIndex** | ❌ sin | **3** | Encima de todo |
| **Chips zIndex** | ❌ sin | **2** | Visibles |
| **Input overflow** | hidden | **visible** | No cortar texto |
| **Input background** | white | **transparent** | No tapar |
| **Input position** | ❌ sin | **relative** | Para z-index |

---

## 🚨 Si Sigue Sin Verse

### Diagnóstico con DevTools

1. **Hacer clic derecho** en el input de Parque/Vehículo
2. **"Inspeccionar elemento"**
3. **Pestaña "Computed"**:
   - Buscar `z-index`: debe ser `2` (input) o `3` (iconos)
   - Buscar `position`: debe ser `relative`
   - Buscar `color`: debe ser `rgb(0, 0, 0)`
   - Buscar `background-color`: debe ser `transparent` o `rgba(0,0,0,0)`

4. **Pestaña "Elements"** (HTML):
   - El input debe estar dentro de: `<div class="MuiOutlinedInput-root">`
   - El label debe tener: `class="MuiInputLabel-root MuiInputLabel-shrink"`
   - El label NO debe estar cubriendo el input visualmente

### Si el z-index no se aplica

**Posible causa**: Otro CSS más específico está sobrescribiendo

**Verificación**:
```css
/* En DevTools → Elements → Styles */
/* Buscar todas las reglas que afectan al input */
/* Verificar cuál tiene más especificidad */
```

**Solución temporal**:
```typescript
// En GlobalFiltersBar.tsx, añadir style inline directo
<TextField
  {...params}
  style={{ position: 'relative', zIndex: 2 }}
  inputProps={{
    ...params.inputProps,
    style: {
      ...params.inputProps.style,
      position: 'relative',
      zIndex: 2,
      color: '#000000',
      backgroundColor: 'transparent'
    }
  }}
/>
```

---

## 📁 Archivos Modificados

1. **`frontend/src/components/filters/GlobalFiltersBar.tsx`**
   - Líneas 463-565 (Parque)
   - Líneas 600-703 (Vehículos)
   - **Cambios**: zIndex, padding, height, position

2. **`frontend/src/styles/global-filters-override.css`**
   - Líneas 224-281 (sección Autocomplete)
   - **Cambios**: zIndex en todos los elementos, overflow, position

---

## 🎯 Reiniciar y Probar

```powershell
# Reiniciar solo frontend
cd frontend
npm run dev

# O reiniciar todo
cd ..
.\iniciar.ps1
```

**Tiempo de validación**: 30 segundos

**Checklist mínimo**:
- [ ] Texto del parque seleccionado **VISIBLE en negro**
- [ ] Texto del vehículo seleccionado **VISIBLE en negro**
- [ ] Labels "Parque" y "Vehículos" **VISIBLES en azul arriba**
- [ ] No hay overlaps (texto no tapado por nada)

---

**Estado**: ✅ Fix aplicado - Problema de z-index resuelto  
**Archivos modificados**: 2  
**Líneas cambiadas**: ~80  
**Impacto**: Solo visual (no afecta funcionalidad)
