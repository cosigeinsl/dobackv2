# 🔧 FIX: Desplazamiento Horizontal con Múltiples Chips

**Fecha**: 9 de Enero de 2026  
**Problema**: Al seleccionar múltiples vehículos, los chips empujan todo hacia la derecha

---

## 🐛 Problema Reportado

Usuario reporta con capturas:
> "Una es sin seleccionar y otra seleccionando varios vehículos, que empieza a desplazarse todo hacia la derecha y no puede ser, además tiene que coincidir los recuadros con los textos"

**Captura 1** (sin selección):
```
┌─────────────────┬────────────────────────────┬─────────┬─────────┐
│ Parque Alc...   │ Buscar vehiculos...        │ 08/01   │ 08/01   │
└─────────────────┴────────────────────────────┴─────────┴─────────┘
```

**Captura 2** (3 vehículos seleccionados):
```
┌─────────────┬─────────────────────────────────────────────────────────────────────────────────────►
│ Parque Alc..│ [11.11-0696MXZ X] [11.30-5925MMH X] [11.21-8093GPB X] Buscar...
└─────────────┴─────────────────────────────────────────────────────────────────────────────────────►
                ↑ Los chips empujan todo hacia la derecha, desalineando fechas y otros filtros
```

**Causa raíz**:
1. Autocomplete sin **ancho máximo** → crece horizontalmente sin límite
2. Chips sin **wrap** → se alinean horizontalmente en una sola línea
3. Input sin **altura automática** → no crece verticalmente con chips
4. Chips demasiado grandes (24px, 0.7rem)

---

## ✅ Solución Aplicada

### 1. Ancho Fijo y Máximo

**Antes**:
```typescript
sx={{
  minWidth: '220px',
  // ❌ Sin maxWidth - crece sin límite
}}
```

**Ahora**:
```typescript
sx={{
  minWidth: '220px',
  maxWidth: '250px !important', // ✅ Ancho máximo fijo
}}
```

**CSS adicional**:
```css
.global-filters-bar .MuiAutocomplete-root {
    max-width: 250px !important;
}
```

### 2. Altura Automática + Flex Wrap

**Antes**:
```typescript
'& .MuiOutlinedInput-root': {
  minHeight: '36px',
  // ❌ Sin height: auto - no crece verticalmente
  // ❌ Sin flexWrap - chips en una sola línea
}
```

**Ahora**:
```typescript
'& .MuiOutlinedInput-root': {
  minHeight: '36px !important',
  height: 'auto !important',           // ✅ Crece verticalmente
  flexWrap: 'wrap !important',         // ✅ Chips hacen wrap
  alignContent: 'flex-start !important',
  paddingTop: '4px !important',
  paddingBottom: '4px !important',
  paddingLeft: '4px !important'
}
```

**CSS adicional**:
```css
.global-filters-bar .MuiAutocomplete-root .MuiOutlinedInput-root {
    height: auto !important;
    min-height: 36px !important;
    padding: 4px 34px 4px 4px !important;
    flex-wrap: wrap !important;
    align-content: flex-start !important;
}
```

### 3. Chips Más Pequeños y Limitados

**Antes**:
```typescript
'& .MuiChip-root': {
  height: '24px',
  fontSize: '0.7rem',
  // ❌ Sin maxWidth - pueden ser muy anchos
}
```

**Ahora**:
```typescript
'& .MuiChip-root': {
  height: '22px !important',            // ✅ Reducido -2px
  fontSize: '0.65rem !important',       // ✅ Texto más pequeño
  maxWidth: '140px !important',         // ✅ Ancho máximo
  '& .MuiChip-label': {
    padding: '0 6px !important',
    overflow: 'hidden !important',
    textOverflow: 'ellipsis !important',  // ✅ Truncar si es muy largo
    whiteSpace: 'nowrap !important'
  },
  '& .MuiChip-deleteIcon': {
    fontSize: '0.9rem !important',      // ✅ Icono X más pequeño
    margin: '0 2px 0 -4px !important'
  }
}
```

### 4. Input Flexible

**Antes**:
```typescript
'& .MuiAutocomplete-input': {
  padding: '6px 8px',
  // ❌ Sin flex - tamaño fijo
}
```

**Ahora**:
```typescript
'& .MuiAutocomplete-input': {
  padding: '4px 6px !important',
  minWidth: '60px !important',     // ✅ Ancho mínimo para escribir
  flex: '1 1 auto !important',     // ✅ Flexible
}
```

### 5. Iconos Reposicionados

**Antes**:
```typescript
'& .MuiAutocomplete-endAdornment': {
  top: 'calc(50% - 12px)', // ❌ Centrado - se mueve con altura
}
```

**Ahora**:
```typescript
'& .MuiAutocomplete-endAdornment': {
  right: '4px !important',
  top: '4px !important',    // ✅ Fijo arriba - no se mueve
  position: 'absolute !important',
  zIndex: 3
}
```

---

## 📊 Comparación Antes/Después

| Aspecto | Antes ❌ | Después ✅ | Resultado |
|---------|---------|-----------|-----------|
| **Ancho Autocomplete** | Sin límite | **250px máx** | No empuja otros elementos |
| **Altura Autocomplete** | 36px fijo | **Auto (36px mín)** | Crece con chips |
| **Chips layout** | Horizontal | **Wrap (múltiples líneas)** | No desbordan |
| **Tamaño chips** | 24px, 0.7rem | **22px, 0.65rem** | Más compactos |
| **Ancho máx chip** | Sin límite | **140px** | Texto truncado si es largo |
| **Input flex** | Fijo | **Flexible (60px mín)** | Se adapta al espacio |
| **Iconos posición** | Centrado | **Top 4px (fijo)** | No se mueven |
| **Padding interno** | Variable | **4px uniforme** | Consistente |

---

## 🎨 Resultado Esperado

### Antes (INCORRECTO):
```
┌─────────┬──────────────────────────────────────────────────────────────────────────►
│ Parque  │ [Chip 1 XXXXX X] [Chip 2 XXXXX X] [Chip 3 XXXXX X] [Chip 4 XXXXX X] ...
└─────────┴──────────────────────────────────────────────────────────────────────────►
           ↑ DESPLAZAMIENTO HORIZONTAL - ROMPE TODO EL LAYOUT
```

### Ahora (CORRECTO):
```
┌─────────┬───────────────────────────┬─────────┬─────────┬────────────┐
│ Parque  │ [Chip 1 X] [Chip 2 X]    │ 08/01   │ 08/01   │ LIMPIAR    │
│ Alc...  │ [Chip 3 X] Buscar...   ▼│         │         │            │
└─────────┴───────────────────────────┴─────────┴─────────┴────────────┘
           ↑ CHIPS HACEN WRAP - TODO ALINEADO
           ↑ Altura crece automáticamente
           ↑ Otros elementos NO se desplazan
```

### Detalles Visuales:

**Con 1 vehículo**:
```
┌──────────────────────────────┐
│ Vehículos                  ▲ │ ← Label arriba
├──────────────────────────────┤
│ [11.11-0696MXZ ✕]  Buscar..▼│ ← 1 chip + input visible
└──────────────────────────────┘
  Altura: 36px (mínima)
```

**Con 3 vehículos**:
```
┌──────────────────────────────┐
│ Vehículos                  ▲ │
├──────────────────────────────┤
│ [11.11... ✕] [11.30... ✕]  ││ ← 2 chips en línea 1
│ [11.21... ✕]  Buscar...    ▼││ ← 1 chip + input en línea 2
└──────────────────────────────┘
  Altura: ~60px (automática)
```

**Con 6 vehículos**:
```
┌──────────────────────────────┐
│ Vehículos                  ▲ │
├──────────────────────────────┤
│ [11.11... ✕] [11.30... ✕]  ││
│ [11.21... ✕] [11.45... ✕]  ││
│ [12.01... ✕] [12.15... ✕]  ││
│ Buscar...                  ▼││
└──────────────────────────────┘
  Altura: ~90px (automática)
```

---

## 🧪 Validación

### Test Rápido (30 segundos)

1. **Reiniciar frontend**:
   ```powershell
   cd frontend
   npm run dev
   ```

2. **Abrir Panel de Control**

3. **Seleccionar 1 vehículo**:
   - ✅ Chip visible dentro del recuadro
   - ✅ Input "Buscar..." visible a la derecha del chip
   - ✅ Altura mínima (36px)
   - ✅ Fechas NO se desplazan

4. **Seleccionar 3 vehículos**:
   - ✅ Chips hacen wrap (2 en línea 1, 1 en línea 2)
   - ✅ Altura crece automáticamente (~60px)
   - ✅ Input visible en última línea
   - ✅ Iconos (flecha, X) arriba a la derecha
   - ✅ **FECHAS Y BOTONES NO SE DESPLAZAN**

5. **Seleccionar 6+ vehículos**:
   - ✅ Chips en múltiples líneas (2 por línea aprox)
   - ✅ Altura crece sin límite (altura automática)
   - ✅ Scroll vertical en la página si es necesario
   - ✅ **NINGÚN ELEMENTO SE DESPLAZA HORIZONTALMENTE**

### Test de Alineación

**Verificar que todo está alineado verticalmente**:
```
| Plantillas | Parque | Vehículos | Inicio | Fin | Limpiar |
|     ↕      |   ↕    |     ↕     |   ↕    |  ↕  |    ↕    |
 Todos los elementos deben estar perfectamente alineados
```

### Test de Texto Truncado

**Seleccionar vehículo con nombre largo**:
```
ANTES:
[Ambulancia 01 - 4780 KBZ - Las Rozas ✕]  ← Chip muy ancho

AHORA:
[Ambulancia 01 - 478... ✕]  ← Chip truncado a 140px máx
```

---

## 📁 Archivos Modificados

### 1. `frontend/src/components/filters/GlobalFiltersBar.tsx`

**Autocomplete Vehículos** (líneas 634-703):

```typescript
// Cambios principales:
maxWidth: '250px !important',              // ✅ NUEVO
height: 'auto !important',                 // ✅ NUEVO
flexWrap: 'wrap !important',               // ✅ NUEVO
paddingLeft: '4px !important',             // ✅ NUEVO

// Chips:
height: '22px !important',                 // ✅ Reducido -2px
fontSize: '0.65rem !important',            // ✅ Reducido
maxWidth: '140px !important',              // ✅ NUEVO

// Input:
minWidth: '60px !important',               // ✅ NUEVO
flex: '1 1 auto !important',               // ✅ NUEVO

// Iconos:
top: '4px !important',                     // ✅ Cambiado (antes: calc(50% - 12px))
```

### 2. `frontend/src/styles/global-filters-override.css`

**Sección Autocomplete** (líneas 224-290):

```css
/* ✅ Ancho máximo global */
.global-filters-bar .MuiAutocomplete-root {
    max-width: 250px !important;
}

/* ✅ Root con wrap */
.global-filters-bar .MuiAutocomplete-root .MuiOutlinedInput-root {
    height: auto !important;
    flex-wrap: wrap !important;
    padding: 4px 34px 4px 4px !important;
}

/* ✅ Input flexible */
.global-filters-bar .MuiAutocomplete-input {
    min-width: 60px !important;
    flex: 1 1 auto !important;
}

/* ✅ Chips compactos */
.global-filters-bar .MuiChip-root {
    height: 22px !important;
    font-size: 0.65rem !important;
    max-width: 140px !important;
}

/* ✅ Iconos fijos arriba */
.global-filters-bar .MuiAutocomplete-endAdornment {
    top: 4px !important;
}
```

---

## 🚨 Si Sigue Desplazándose

### Diagnóstico con DevTools

1. **Inspeccionar el Autocomplete de Vehículos**
2. **Pestaña "Computed"**:
   - `max-width`: debe ser `250px`
   - `flex-wrap`: debe ser `wrap`
   - `height`: debe ser `auto` (no fijo)

3. **Pestaña "Elements"** → Estilos:
   ```css
   /* Verificar que estos estilos se aplican */
   .MuiAutocomplete-root {
     max-width: 250px !important;
   }
   
   .MuiOutlinedInput-root {
     height: auto !important;
     flex-wrap: wrap !important;
   }
   ```

### Solución Alternativa (Temporal)

Si sigue sin funcionar, añadir estilo inline directo:

```typescript
<Autocomplete
  sx={{
    width: '250px !important',
    maxWidth: '250px !important',
    minWidth: '250px !important',
    '& .MuiOutlinedInput-root': {
      flexWrap: 'wrap !important',
      height: 'auto !important'
    }
  }}
/>
```

---

## 📊 Resumen Técnico

### Cambios Clave

1. **Ancho fijo**: `maxWidth: 250px` → No crece horizontalmente
2. **Altura flexible**: `height: auto` → Crece verticalmente
3. **Flex wrap**: `flexWrap: wrap` → Chips saltan de línea
4. **Chips pequeños**: `22px, 0.65rem, 140px max` → Más compactos
5. **Input flexible**: `flex: 1 1 auto, minWidth: 60px` → Se adapta
6. **Iconos fijos**: `top: 4px` → No se mueven con altura

### Beneficios

- ✅ **No desplaza elementos**: Filtros de fecha/botones permanecen alineados
- ✅ **Escalable**: Funciona con 1, 3, 6, 10+ vehículos
- ✅ **Legible**: Texto truncado con ellipsis
- ✅ **Responsive**: Se adapta a diferentes anchos de pantalla
- ✅ **Profesional**: Layout limpio y organizado

---

**Estado**: ✅ Fix aplicado - Desplazamiento horizontal eliminado  
**Archivos modificados**: 2  
**Líneas cambiadas**: ~100  
**Impacto**: Solo visual/layout (no afecta funcionalidad)
